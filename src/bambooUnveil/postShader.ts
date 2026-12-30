/**
 * Single-pass GPU optical finish for "Bamboo Unveil":
 * - Soft shallow-DOF outer falloff keeping the 5-dumpling bamboo steamer tack sharp
 * - Moody warm-slate studio grade matching the product photo
 * - Subtle edge-only vignette & fine organic grain (zero grain over hero subject)
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const BAMBOO_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uDofAmount: { value: 0.36 },
    uDim: { value: 0 },
    uFocusBox: { value: new THREE.Vector4(0.28, 0.24, 0.72, 0.80) },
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
    uniform float uDofAmount;
    uniform float uDim;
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
      float feather = 0.09;
      float mx = smoothstep(uFocusBox.x - feather, uFocusBox.x, uv.x) *
                 (1.0 - smoothstep(uFocusBox.z, uFocusBox.z + feather, uv.x));
      float my = smoothstep(uFocusBox.y - feather, uFocusBox.y, uv.y) *
                 (1.0 - smoothstep(uFocusBox.w, uFocusBox.w + feather, uv.y));
      return clamp(mx * my * uFocusProtect, 0.0, 1.0);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float r2 = dot(center, center);
      float outerWeight = 1.0 - focusMask(vUv);

      vec3 baseCol = texture2D(tDiffuse, vUv).rgb;

      // Shallow food-photography DOF softening backdrop slate, resting lid edge & corners
      float edgeBlur = smoothstep(0.06, 0.34, r2) * uDofAmount * outerWeight;
      if (edgeBlur > 0.01) {
        vec2 o = vec2(0.0024 * edgeBlur);
        vec3 s1 = texture2D(tDiffuse, clamp(vUv + vec2(o.x, o.y), 0.001, 0.999)).rgb;
        vec3 s2 = texture2D(tDiffuse, clamp(vUv + vec2(-o.x, o.y), 0.001, 0.999)).rgb;
        vec3 s3 = texture2D(tDiffuse, clamp(vUv + vec2(o.x, -o.y), 0.001, 0.999)).rgb;
        vec3 s4 = texture2D(tDiffuse, clamp(vUv + vec2(-o.x, -o.y), 0.001, 0.999)).rgb;
        baseCol = mix(baseCol, (s1 + s2 + s3 + s4) * 0.25, 0.50 * edgeBlur);
      }

      // Warm-brown food-editorial color balance (softens subtly on 20 s idle outro)
      vec3 grade = mix(vec3(1.02, 0.99, 0.95), vec3(0.86, 0.82, 0.78), uDim * 0.65);
      baseCol *= grade;

      // Subtle vignette keeping steamer center luminous
      float vig = 1.0 - smoothstep(0.22, 0.76, r2) * 0.32 * outerWeight;
      baseCol *= vig;

      // Edge-only film grain so steamed dough stays silky clean
      float g = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * 0.012;
      baseCol += g * outerWeight;

      gl_FragColor = vec4(clamp(baseCol, 0.0, 1.0), 1.0);
    }
  `,
};

export class BambooPostComposer {
  private readonly composer: EffectComposer;
  private readonly gradePass: ShaderPass;
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.gradePass = new ShaderPass(BAMBOO_GRADE_SHADER);
    this.composer.addPass(this.gradePass);
  }

  setSize(width: number, height: number, dpr: number): void {
    if (this.disposed) return;
    this.composer.setPixelRatio(Math.min(dpr, 2));
    this.composer.setSize(Math.max(1, width), Math.max(1, height));
  }

  updateUniforms(
    timeSec: number,
    dofAmount: number,
    dim: number,
    focusProtect: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): void {
    this.gradePass.uniforms.uTime.value = timeSec;
    this.gradePass.uniforms.uDofAmount.value = dofAmount;
    this.gradePass.uniforms.uDim.value = dim;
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
