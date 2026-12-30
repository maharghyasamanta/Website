/**
 * Single-pass GPU post-processing composite for "Emerald Sovereign":
 * - Cool dark throne-room grade + subtle emerald rim aura wash during arcane ignition
 * - Faint warm spark-orange edge lift strictly during forging plate slam impacts
 * - Soft peripheral DOF blur, subtle edge chromatic aberration, vignette, and one fine film grain
 * - ALL grain, blur, CA, and vignette STRICTLY ZEROED inside LABEL_SAFE_ZONE so the can label stays razor sharp!
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const EMERALD_COMPOSITE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uCrackGlow: { value: 0 },
    uSparkFlash: { value: 0 },
    uGrainIntensity: { value: 0.014 },
    uFocusBox: { value: new THREE.Vector4(0.35, 0.24, 0.65, 0.72) },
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
    uniform float uCrackGlow;
    uniform float uSparkFlash;
    uniform float uGrainIntensity;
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
      float feather = 0.065;
      float mx = smoothstep(uFocusBox.x - feather, uFocusBox.x, uv.x) *
                 (1.0 - smoothstep(uFocusBox.z, uFocusBox.z + feather, uv.x));
      float my = smoothstep(uFocusBox.y - feather, uFocusBox.y, uv.y) *
                 (1.0 - smoothstep(uFocusBox.w, uFocusBox.w + feather, uv.y));
      return clamp(mx * my * uFocusProtect, 0.0, 1.0);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float r2 = dot(center, center);

      // Zero grain/blur/CA/vignette inside front LABEL_SAFE_ZONE
      float sharpMask = focusMask(vUv);
      float outerWeight = 1.0 - sharpMask;

      // Subtle edge-only chromatic aberration
      vec2 caVec = center * (0.0024 * r2 * outerWeight);
      vec3 col = vec3(
        texture2D(tDiffuse, clamp(vUv + caVec, 0.001, 0.999)).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, clamp(vUv - caVec, 0.001, 0.999)).b
      );

      // Soft peripheral DOF falloff keeping the central can label crisp
      float edgeBlur = smoothstep(0.09, 0.40, r2) * 0.30 * outerWeight;
      if (edgeBlur > 0.01) {
        vec2 o = vec2(0.0022 * edgeBlur);
        vec3 b1 = texture2D(tDiffuse, clamp(vUv + vec2(o.x, o.y), 0.001, 0.999)).rgb;
        vec3 b2 = texture2D(tDiffuse, clamp(vUv + vec2(-o.x, o.y), 0.001, 0.999)).rgb;
        vec3 b3 = texture2D(tDiffuse, clamp(vUv + vec2(o.x, -o.y), 0.001, 0.999)).rgb;
        vec3 b4 = texture2D(tDiffuse, clamp(vUv + vec2(-o.x, -o.y), 0.001, 0.999)).rgb;
        col = mix(col, (b1 + b2 + b3 + b4) * 0.25, 0.42 * edgeBlur);
      }

      // Cool dark throne-room grade + deep emerald outer mood (label untouched)
      vec3 coolGrade = mix(vec3(1.0), vec3(0.93, 0.98, 0.97), 0.45 * outerWeight);
      col *= coolGrade;

      // Subtle emerald atmosphere vignette bloom around periphery
      float edgeGlow = smoothstep(0.14, 0.65, r2) * outerWeight;
      col += vec3(0.02, 0.14, 0.09) * edgeGlow * (0.18 + 0.32 * uCrackGlow);

      // Brief hot spark-orange flare lift strictly during forging impacts
      col += vec3(0.24, 0.10, 0.02) * edgeGlow * uSparkFlash * 0.45;

      // Throne-room vignette framing the centered can
      float vig = 1.0 - smoothstep(0.22, 0.78, r2) * 0.42 * outerWeight;
      col *= vig;

      // Single fine organic film grain strictly outside LABEL_SAFE_ZONE
      float grain = (hash12(gl_FragCoord.xy + fract(uTime * 19.1) * 90.0) - 0.5) * uGrainIntensity;
      col += grain * outerWeight;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export class EmeraldPostComposer {
  private readonly composer: EffectComposer;
  private readonly pass: ShaderPass;
  private disposed = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera
  ) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.pass = new ShaderPass(EMERALD_COMPOSITE_SHADER);
    this.composer.addPass(this.pass);
  }

  setSize(width: number, height: number, dpr: number): void {
    if (this.disposed) return;
    this.composer.setPixelRatio(Math.min(dpr, 2));
    this.composer.setSize(Math.max(1, width), Math.max(1, height));
  }

  updateUniforms(params: {
    timeSec: number;
    crackGlow: number;
    sparkFlash: number;
    grainIntensity: number;
    focusProtect: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }): void {
    const u = this.pass.uniforms;
    u.uTime.value = params.timeSec;
    u.uCrackGlow.value = params.crackGlow;
    u.uSparkFlash.value = params.sparkFlash;
    u.uGrainIntensity.value = params.grainIntensity;
    u.uFocusProtect.value = params.focusProtect;
    (u.uFocusBox.value as THREE.Vector4).set(
      params.minX,
      params.minY,
      params.maxX,
      params.maxY
    );
  }

  render(): void {
    if (!this.disposed) {
      this.composer.render();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pass.dispose();
    this.composer.dispose();
  }
}
