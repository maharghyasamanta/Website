/**
 * Optical finish for "Orchard Storm" (GPU path only; bypassed cleanly on LOW & software GL):
 * - Half-resolution directional velocity motion-blur pass composited behind/under sharp fruit
 *   (no geometry velocity stretching)
 * - Focus-plane depth-of-field centered on the can label plane (keeping uLabelBox razor sharp)
 * - Slight barrel distortion & chromatic fringing at outer frame edges
 * - Neutral-warm filmic grade with gentle sunset lift (<= 1.05 / 0.95 / 0.84),
 *   soft highlight rolloff shoulder (< 0.97), vignette, and label-protected fine grain.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const ORCHARD_MAX_BLUR_BODIES = 12;

export interface OrchardMotionBlurItem {
  uvX: number;
  uvY: number;
  radiusUv: number;
  velUvX: number;
  velUvY: number;
}

const HALF_RES_MOTION_BLUR_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uBlurCount: { value: 0 },
    uBlurCenters: {
      value: Array.from({ length: ORCHARD_MAX_BLUR_BODIES }, () => new THREE.Vector4(0, 0, 0, 0)),
    },
    uBlurVels: {
      value: Array.from({ length: ORCHARD_MAX_BLUR_BODIES }, () => new THREE.Vector2(0, 0)),
    },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform int uBlurCount;
    uniform vec4 uBlurCenters[${ORCHARD_MAX_BLUR_BODIES}];
    uniform vec2 uBlurVels[${ORCHARD_MAX_BLUR_BODIES}];
    varying vec2 vUv;

    void main() {
      vec2 accumVel = vec2(0.0);
      float trailMask = 0.0;

      for (int i = 0; i < ${ORCHARD_MAX_BLUR_BODIES}; i++) {
        if (i >= uBlurCount) break;
        vec4 c = uBlurCenters[i];
        vec2 vel = uBlurVels[i];
        float speed = length(vel);
        if (speed < 0.002 || c.z <= 0.001) continue;

        vec2 dir = vel / speed;
        vec2 rel = vUv - c.xy;
        float along = dot(rel, dir);
        float perp = length(rel - dir * along);

        // Trail extends behind moving fruit (along in [-speed*1.35 .. +c.z*0.45])
        float trailLen = clamp(speed * 1.4, 0.008, 0.085);
        float backWeight = smoothstep(-trailLen - c.z, -c.z * 0.25, along) *
                           (1.0 - smoothstep(c.z * 0.15, c.z * 0.95, along));
        float radialWeight = 1.0 - smoothstep(c.z * 0.45, c.z * 1.35, perp);
        // Zero out interior leading core so blur stays strictly under/behind sharp fruit
        float outsideCore = smoothstep(c.z * 0.72, c.z * 1.05, length(rel));
        float w = backWeight * radialWeight * outsideCore * clamp(c.w, 0.0, 1.0);
        if (w > trailMask) {
          trailMask = w;
          accumVel = vel;
        }
      }

      if (trailMask < 0.01) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
        return;
      }

      vec3 col = vec3(0.0);
      float totalW = 0.0;
      float trailLen = clamp(length(accumVel) * 1.35, 0.006, 0.075);
      vec2 stepDir = accumVel / max(1e-5, length(accumVel));
      for (int s = 0; s < 6; s++) {
        float t = float(s) / 5.0;
        vec2 sampleUv = clamp(vUv + stepDir * (t * trailLen), vec2(0.002), vec2(0.998));
        float w = 1.0 - t * 0.65;
        col += texture2D(tDiffuse, sampleUv).rgb * w;
        totalW += w;
      }
      gl_FragColor = vec4(col / max(1e-4, totalW), clamp(trailMask * 0.72, 0.0, 0.72));
    }
  `,
};

class HalfResMotionBlurPass extends Pass {
  readonly target: THREE.WebGLRenderTarget;
  readonly material: THREE.ShaderMaterial;
  private readonly fsQuad: FullScreenQuad;
  motionEnabled = true;

  constructor(width: number, height: number) {
    super();
    this.needsSwap = false;
    this.target = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * 0.5)),
      Math.max(1, Math.floor(height * 0.5)),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: false,
        stencilBuffer: false,
      }
    );
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(HALF_RES_MOTION_BLUR_SHADER.uniforms),
      vertexShader: HALF_RES_MOTION_BLUR_SHADER.vertexShader,
      fragmentShader: HALF_RES_MOTION_BLUR_SHADER.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }

  setSize(width: number, height: number): void {
    this.target.setSize(
      Math.max(1, Math.floor(width * 0.5)),
      Math.max(1, Math.floor(height * 0.5))
    );
  }

  render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget
  ): void {
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    if (this.motionEnabled && (this.material.uniforms.uBlurCount.value as number) > 0) {
      this.material.uniforms.tDiffuse.value = readBuffer.texture;
      this.fsQuad.render(renderer);
    }
    renderer.setRenderTarget(prevTarget);
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

const ORCHARD_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tMotionBlur: { value: null as THREE.Texture | null },
    uHasMotionBlur: { value: 0 },
    uTime: { value: 0 },
    uDofAmount: { value: 0.30 },
    uFocusUv: { value: new THREE.Vector2(0.5, 0.5) },
    uSunsetWeight: { value: 0 },
    uAlpha: { value: 1 },
    // Normalized [minX, minY, maxX, maxY] UV bounds of front can label
    uLabelBox: { value: new THREE.Vector4(0.41, 0.30, 0.59, 0.72) },
    uLabelProtect: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tMotionBlur;
    uniform float uHasMotionBlur;
    uniform float uTime;
    uniform float uDofAmount;
    uniform vec2 uFocusUv;
    uniform float uSunsetWeight;
    uniform float uAlpha;
    uniform vec4 uLabelBox;
    uniform float uLabelProtect;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float labelMask(vec2 uv) {
      if (uLabelProtect <= 0.01) return 0.0;
      float feather = 0.045;
      float mx = smoothstep(uLabelBox.x - feather, uLabelBox.x, uv.x) *
                 (1.0 - smoothstep(uLabelBox.z, uLabelBox.z + feather, uv.x));
      float my = smoothstep(uLabelBox.y - feather, uLabelBox.y, uv.y) *
                 (1.0 - smoothstep(uLabelBox.w, uLabelBox.w + feather, uv.y));
      return clamp(mx * my * uLabelProtect, 0.0, 1.0);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float r2 = dot(center, center);
      vec2 focusDelta = vUv - uFocusUv;
      float focusDist2 = dot(focusDelta, focusDelta);
      float maskSharp = labelMask(vUv);
      float outerWeight = 1.0 - maskSharp;

      // Slight barrel lens curvature near outer frame only
      vec2 lensUv = 0.5 + center * (1.0 + 0.018 * r2 * outerWeight);
      vec2 safeUv = clamp(lensUv, vec2(0.001), vec2(0.999));

      // Subtle edge chromatic fringing
      vec2 caVec = center * (0.0026 * r2 * outerWeight);
      float colR = texture2D(tDiffuse, clamp(safeUv + caVec, 0.001, 0.999)).r;
      float colG = texture2D(tDiffuse, safeUv).g;
      float colB = texture2D(tDiffuse, clamp(safeUv - caVec, 0.001, 0.999)).b;
      vec3 baseCol = vec3(colR, colG, colB);

      // Composite half-res velocity motion-blur wake behind/under sharp fruit
      if (uHasMotionBlur > 0.5) {
        vec4 mb = texture2D(tMotionBlur, safeUv);
        if (mb.a > 0.005) {
          baseCol = mix(baseCol, mb.rgb, mb.a * outerWeight);
        }
      }

      // Smooth focus-plane DOF falloff around uFocusUv (can label stays 100% sharp)
      float edgeBlur = smoothstep(0.055, 0.30, focusDist2) * uDofAmount * outerWeight;
      if (edgeBlur > 0.01) {
        vec2 o = vec2(0.0021 * edgeBlur);
        vec3 s1 = texture2D(tDiffuse, clamp(safeUv + vec2(o.x, o.y), 0.001, 0.999)).rgb;
        vec3 s2 = texture2D(tDiffuse, clamp(safeUv + vec2(-o.x, o.y), 0.001, 0.999)).rgb;
        vec3 s3 = texture2D(tDiffuse, clamp(safeUv + vec2(o.x, -o.y), 0.001, 0.999)).rgb;
        vec3 s4 = texture2D(tDiffuse, clamp(safeUv + vec2(-o.x, -o.y), 0.001, 0.999)).rgb;
        vec3 avg = (s1 + s2 + s3 + s4) * 0.25;
        baseCol = mix(baseCol, avg, 0.50 * edgeBlur);
        float luma = dot(avg, vec3(0.299, 0.587, 0.114));
        baseCol += max(0.0, luma - 0.74) * vec3(0.18, 0.13, 0.05) * edgeBlur;
      }

      // Neutral daylight balance -> gentle cohesive sunset lift (<= 1.05 / 0.95 / 0.84)
      vec3 warmLift = mix(vec3(1.005, 1.00, 0.992), vec3(1.05, 0.95, 0.84), uSunsetWeight);
      baseCol *= warmLift;

      // Natural optical vignette
      float vig = 1.0 - smoothstep(0.26, 0.80, r2) * 0.24 * outerWeight;
      baseCol *= vig;

      // Filmic highlight rolloff shoulder keeping peak luminance < 0.97
      baseCol = baseCol / (1.0 + max(vec3(0.0), baseCol - 0.74) * 0.68);
      baseCol = min(baseCol, vec3(0.945));

      // Fine organic film grain (strictly zeroed over center can label)
      float g = (hash12(gl_FragCoord.xy + fract(uTime * 19.7) * 100.0) - 0.5) * 0.014;
      baseCol += g * outerWeight;

      gl_FragColor = vec4(clamp(baseCol, 0.0, 0.948), 1.0);
    }
  `,
};

export class OrchardPostComposer {
  private readonly composer: EffectComposer;
  private readonly motionBlurPass: HalfResMotionBlurPass;
  private readonly gradePass: ShaderPass;
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.motionBlurPass = new HalfResMotionBlurPass(256, 256);
    this.composer.addPass(this.motionBlurPass);
    this.gradePass = new ShaderPass(ORCHARD_GRADE_SHADER);
    this.gradePass.uniforms.tMotionBlur.value = this.motionBlurPass.target.texture;
    this.composer.addPass(this.gradePass);
  }

  setMotionBlurEnabled(enabled: boolean): void {
    this.motionBlurPass.motionEnabled = enabled;
    this.gradePass.uniforms.uHasMotionBlur.value = enabled ? 1.0 : 0.0;
  }

  setSize(width: number, height: number, dpr: number): void {
    if (this.disposed) return;
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.composer.setPixelRatio(Math.min(dpr, 2));
    this.composer.setSize(w, h);
    this.motionBlurPass.setSize(w, h);
  }

  updateUniforms(
    timeSec: number,
    dofAmount: number,
    sunsetWeight: number,
    labelProtect: number,
    labelMinX: number,
    labelMinY: number,
    labelMaxX: number,
    labelMaxY: number,
    focusUvX: number = 0.5,
    focusUvY: number = 0.5,
    motionBlurItems: readonly OrchardMotionBlurItem[] = []
  ): void {
    this.gradePass.uniforms.uTime.value = timeSec;
    this.gradePass.uniforms.uDofAmount.value = dofAmount;
    this.gradePass.uniforms.uSunsetWeight.value = sunsetWeight;
    this.gradePass.uniforms.uLabelProtect.value = labelProtect;
    (this.gradePass.uniforms.uFocusUv.value as THREE.Vector2).set(focusUvX, focusUvY);
    (this.gradePass.uniforms.uLabelBox.value as THREE.Vector4).set(
      labelMinX,
      labelMinY,
      labelMaxX,
      labelMaxY
    );

    const mbCount = this.motionBlurPass.motionEnabled
      ? Math.min(ORCHARD_MAX_BLUR_BODIES, motionBlurItems.length)
      : 0;
    this.motionBlurPass.material.uniforms.uBlurCount.value = mbCount;
    const centers = this.motionBlurPass.material.uniforms.uBlurCenters.value as THREE.Vector4[];
    const vels = this.motionBlurPass.material.uniforms.uBlurVels.value as THREE.Vector2[];
    for (let i = 0; i < mbCount; i++) {
      const it = motionBlurItems[i];
      const spd = Math.hypot(it.velUvX, it.velUvY);
      centers[i].set(it.uvX, it.uvY, it.radiusUv, Math.min(1, spd * 24));
      vels[i].set(it.velUvX, it.velUvY);
    }
    this.gradePass.uniforms.uHasMotionBlur.value =
      this.motionBlurPass.motionEnabled && mbCount > 0 ? 1.0 : 0.0;
  }

  render(): void {
    if (!this.disposed) {
      this.composer.render();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.motionBlurPass.dispose();
    this.gradePass.dispose();
    this.composer.dispose();
  }
}
