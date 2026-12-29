/**
 * Single-pass camera optical finish for "Orchard Storm" (GPU path only).
 * Applies:
 * - Subtle optical focus soften + highlight light wrap toward peripheral edges
 * - Slight lens barrel edge distortion & chromatic fringing
 * - Warm sunlit film grade, vignette, and fine grain
 * Strictly protects the center Campa Orange can label box (`uLabelBox`) so
 * typography, logo, and UI remain razor-sharp with zero grain or distortion.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const ORCHARD_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uDofAmount: { value: 0.35 },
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
    uniform float uTime;
    uniform float uDofAmount;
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
      float maskSharp = labelMask(vUv);
      float outerWeight = 1.0 - maskSharp;

      // Slight barrel lens curvature near outer frame only
      vec2 lensUv = 0.5 + center * (1.0 + 0.022 * r2 * outerWeight);
      vec2 safeUv = clamp(lensUv, vec2(0.001), vec2(0.999));

      // Subtle edge chromatic fringing
      vec2 caVec = center * (0.0032 * r2 * outerWeight);
      float colR = texture2D(tDiffuse, clamp(safeUv + caVec, 0.001, 0.999)).r;
      float colG = texture2D(tDiffuse, safeUv).g;
      float colB = texture2D(tDiffuse, clamp(safeUv - caVec, 0.001, 0.999)).b;
      vec3 baseCol = vec3(colR, colG, colB);

      // Gentle optical peripheral DOF + highlight light wrap
      float edgeBlur = smoothstep(0.08, 0.34, r2) * uDofAmount * outerWeight;
      if (edgeBlur > 0.01) {
        vec2 o = vec2(0.0022 * edgeBlur);
        vec3 s1 = texture2D(tDiffuse, clamp(safeUv + vec2(o.x, o.y), 0.001, 0.999)).rgb;
        vec3 s2 = texture2D(tDiffuse, clamp(safeUv + vec2(-o.x, o.y), 0.001, 0.999)).rgb;
        vec3 s3 = texture2D(tDiffuse, clamp(safeUv + vec2(o.x, -o.y), 0.001, 0.999)).rgb;
        vec3 s4 = texture2D(tDiffuse, clamp(safeUv + vec2(-o.x, -o.y), 0.001, 0.999)).rgb;
        vec3 avg = (s1 + s2 + s3 + s4) * 0.25;
        baseCol = mix(baseCol, avg, 0.52 * edgeBlur);
        // Bright sunlit wrap bleed near edges
        float luma = dot(avg, vec3(0.299, 0.587, 0.114));
        baseCol += max(0.0, luma - 0.72) * vec3(0.24, 0.15, 0.05) * edgeBlur;
      }

      // Single warm cohesive sunlit grade (deepens softly toward sunset)
      vec3 warmLift = mix(vec3(1.03, 1.00, 0.94), vec3(1.08, 0.91, 0.74), uSunsetWeight);
      baseCol *= warmLift;

      // Natural optical vignette
      float vig = 1.0 - smoothstep(0.24, 0.78, r2) * 0.28 * outerWeight;
      baseCol *= vig;

      // Fine organic film grain (strictly zeroed over center can label)
      float g = (hash12(gl_FragCoord.xy + fract(uTime * 19.7) * 100.0) - 0.5) * 0.017;
      baseCol += g * outerWeight;

      gl_FragColor = vec4(clamp(baseCol, 0.0, 1.0), 1.0);
    }
  `,
};

export class OrchardPostComposer {
  private readonly composer: EffectComposer;
  private readonly gradePass: ShaderPass;
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.gradePass = new ShaderPass(ORCHARD_GRADE_SHADER);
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
    sunsetWeight: number,
    labelProtect: number,
    labelMinX: number,
    labelMinY: number,
    labelMaxX: number,
    labelMaxY: number
  ): void {
    this.gradePass.uniforms.uTime.value = timeSec;
    this.gradePass.uniforms.uDofAmount.value = dofAmount;
    this.gradePass.uniforms.uSunsetWeight.value = sunsetWeight;
    this.gradePass.uniforms.uLabelProtect.value = labelProtect;
    (this.gradePass.uniforms.uLabelBox.value as THREE.Vector4).set(
      labelMinX,
      labelMinY,
      labelMaxX,
      labelMaxY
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
    this.gradePass.dispose();
    this.composer.dispose();
  }
}
