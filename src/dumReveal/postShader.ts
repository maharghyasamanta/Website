/**
 * Single-pass GPU optical finish for "Dum Reveal":
 * - Subtle heat shimmer distortion above the sealed rim during Shot 4 (6.0-7.5s)
 * - Soft peripheral optical DOF keeping the central copper handi sharpest & brightest
 * - Warm hearth color grade, gentle vignette, and fine organic grain
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const DUM_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uHeatShimmer: { value: 0 },
    uDofAmount: { value: 0.34 },
    uEmberDim: { value: 0 },
    uFocusBox: { value: new THREE.Vector4(0.32, 0.24, 0.68, 0.78) },
    uFocusProtect: { value: 1.0 },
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
    uniform float uTime;
    uniform float uHeatShimmer;
    uniform float uDofAmount;
    uniform float uEmberDim;
    uniform vec4 uFocusBox;
    uniform float uFocusProtect;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float focusMask(vec2 uv) {
      if (uFocusProtect <= 0.01) return 0.0;
      float feather = 0.08;
      float mx = smoothstep(uFocusBox.x - feather, uFocusBox.x, uv.x) *
                 (1.0 - smoothstep(uFocusBox.z, uFocusBox.z + feather, uv.x));
      float my = smoothstep(uFocusBox.y - feather, uFocusBox.y, uv.y) *
                 (1.0 - smoothstep(uFocusBox.w, uFocusBox.w + feather, uv.y));
      return clamp(mx * my * uFocusProtect, 0.0, 1.0);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float r2 = dot(center, center);
      float maskSharp = focusMask(vUv);
      float outerWeight = 1.0 - maskSharp;

      // Subtle rising heat convection shimmer above pot rim during quiet tension beat
      vec2 shimmerUv = vUv;
      if (uHeatShimmer > 0.01) {
        float plumeBand = exp(-pow((vUv.x - 0.52) * 3.8, 2.0)) * smoothstep(0.32, 0.82, vUv.y);
        float w1 = sin(vUv.y * 42.0 - uTime * 7.5 + sin(vUv.x * 18.0)) * 0.0028;
        float w2 = cos(vUv.y * 68.0 - uTime * 11.2) * 0.0016;
        shimmerUv.x += (w1 + w2) * plumeBand * uHeatShimmer;
      }

      vec2 safeUv = clamp(shimmerUv, vec2(0.001), vec2(0.999));

      // Subtle chromatic nuance toward extreme edges
      vec2 caVec = center * (0.0024 * r2 * outerWeight);
      float colR = texture2D(tDiffuse, clamp(safeUv + caVec, 0.001, 0.999)).r;
      float colG = texture2D(tDiffuse, safeUv).g;
      float colB = texture2D(tDiffuse, clamp(safeUv - caVec, 0.001, 0.999)).b;
      vec3 baseCol = vec3(colR, colG, colB);

      // Gentle outer DOF blur leaving pot razor sharp
      float edgeBlur = smoothstep(0.07, 0.36, r2) * uDofAmount * outerWeight;
      if (edgeBlur > 0.01) {
        vec2 o = vec2(0.0022 * edgeBlur);
        vec3 s1 = texture2D(tDiffuse, clamp(safeUv + vec2(o.x, o.y), 0.001, 0.999)).rgb;
        vec3 s2 = texture2D(tDiffuse, clamp(safeUv + vec2(-o.x, o.y), 0.001, 0.999)).rgb;
        vec3 s3 = texture2D(tDiffuse, clamp(safeUv + vec2(o.x, -o.y), 0.001, 0.999)).rgb;
        vec3 s4 = texture2D(tDiffuse, clamp(safeUv + vec2(-o.x, -o.y), 0.001, 0.999)).rgb;
        vec3 avg = (s1 + s2 + s3 + s4) * 0.25;
        baseCol = mix(baseCol, avg, 0.48 * edgeBlur);
      }

      // Warm culinary amber lift (softens subtly as embers dim on outro)
      vec3 grade = mix(vec3(1.03, 0.99, 0.94), vec3(0.95, 0.90, 0.88), uEmberDim * 0.65);
      baseCol *= grade;

      // Subtle hearth vignette
      float vig = 1.0 - smoothstep(0.24, 0.78, r2) * 0.30 * outerWeight;
      baseCol *= vig;

      // Fine film grain
      float g = (hash12(gl_FragCoord.xy + fract(uTime * 19.7) * 100.0) - 0.5) * 0.014;
      baseCol += g * outerWeight;

      gl_FragColor = vec4(clamp(baseCol, 0.0, 1.0), 1.0);
    }
  `,
};

export class DumPostComposer {
  private readonly composer: EffectComposer;
  private readonly gradePass: ShaderPass;
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.gradePass = new ShaderPass(DUM_GRADE_SHADER);
    this.composer.addPass(this.gradePass);
  }

  setSize(width: number, height: number, dpr: number): void {
    if (this.disposed) return;
    this.composer.setPixelRatio(Math.min(dpr, 2));
    this.composer.setSize(Math.max(1, width), Math.max(1, height));
  }

  updateUniforms(
    timeSec: number,
    heatShimmer: number,
    dofAmount: number,
    emberDim: number,
    focusProtect: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): void {
    this.gradePass.uniforms.uTime.value = timeSec;
    this.gradePass.uniforms.uHeatShimmer.value = heatShimmer;
    this.gradePass.uniforms.uDofAmount.value = dofAmount;
    this.gradePass.uniforms.uEmberDim.value = emberDim;
    this.gradePass.uniforms.uFocusProtect.value = focusProtect;
    (this.gradePass.uniforms.uFocusBox.value as THREE.Vector4).set(minX, minY, maxX, maxY);
  }

  render(): void {
    if (!this.disposed) {
      this.composer.render();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.gradePass.dispose();
    this.composer.dispose();
  }
}
