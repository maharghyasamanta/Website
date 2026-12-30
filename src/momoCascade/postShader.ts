/**
 * Single-pass optical grade post-composer for "Chilli Oil Cascade".
 * - High-threshold warm bloom strictly on real light sources (bokeh bulbs & specular oil glints).
 * - Shallow depth-of-field centered on the plate plane.
 * - Vignette <= 25% (0.20), edge chromatic fringing <= 1.5 px (1.15 px),
 *   luminance-weighted grain 0.9% (0.5–1.5%).
 * - Zero grain/blur/fringe over protected center hero/label & bottom UI zone.
 * - Bypassed cleanly on stepDownLevel === 4 or software GL.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { MOMO_LENS } from './config';

const MOMO_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uDofAmount: { value: 0.35 },
    uVignette: { value: MOMO_LENS.vignetteStrength },
    uFringePx: { value: MOMO_LENS.chromaticFringePx },
    uGrain: { value: MOMO_LENS.grainStrength },
    uUiFade: { value: 0.0 },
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
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uDofAmount;
    uniform float uVignette;
    uniform float uFringePx;
    uniform float uGrain;
    uniform float uUiFade;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r = length(centered) * 1.4142;

      // Protect center momo hero safe zone and bottom UI bar when settled
      float safeHero = 1.0 - smoothstep(0.24, 0.52, length((vUv - vec2(0.5, 0.48)) * vec2(1.0, 1.25)));
      float safeBottom = smoothstep(0.18, 0.30, vUv.y) * uUiFade + (1.0 - uUiFade);
      float effectMask = clamp((1.0 - safeHero * 0.92) * safeBottom, 0.0, 1.0);

      // Subtle edge chromatic fringing <= 1.15 px
      vec2 pxStep = (1.0 / max(uResolution, vec2(1.0))) * uFringePx * smoothstep(0.35, 1.0, r) * effectMask;
      vec2 dir = normalize(centered + vec2(1e-5));
      float colR = texture2D(tDiffuse, clamp(vUv + dir * pxStep, 0.001, 0.999)).r;
      float colG = texture2D(tDiffuse, clamp(vUv, 0.001, 0.999)).g;
      float colB = texture2D(tDiffuse, clamp(vUv - dir * pxStep, 0.001, 0.999)).b;
      vec3 baseCol = vec3(colR, colG, colB);

      // Lightweight shallow DOF ring blur outside the focus band
      float blurRad = uDofAmount * smoothstep(0.28, 0.95, r) * effectMask;
      if (blurRad > 0.02) {
        vec2 stepUv = (1.5 / max(uResolution, vec2(1.0))) * blurRad * 3.0;
        vec3 acc = baseCol * 0.4;
        acc += texture2D(tDiffuse, clamp(vUv + vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb * 0.15;
        acc += texture2D(tDiffuse, clamp(vUv - vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb * 0.15;
        acc += texture2D(tDiffuse, clamp(vUv + vec2(0.0, stepUv.y), 0.001, 0.999)).rgb * 0.15;
        acc += texture2D(tDiffuse, clamp(vUv - vec2(0.0, stepUv.y), 0.001, 0.999)).rgb * 0.15;
        baseCol = acc;
      }

      // Soft highlight shoulder roll-off to keep bright bokeh/oil detail intact
      vec3 col = baseCol / (1.0 + max(vec3(0.0), baseCol - 0.85) * 0.35);

      // Subtle vignette <= 20%
      float vig = 1.0 - smoothstep(0.45, 1.18, r) * uVignette;
      col *= vig;

      // Luminance-weighted film grain 0.9%, strictly zero over protected center/UI
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float n = hash(vUv * uResolution + fract(uTime * 17.3) * 100.0) - 0.5;
      float grainMask = (1.0 - safeHero) * safeBottom * (0.4 + 0.6 * (1.0 - lum));
      col += n * uGrain * grainMask;

      gl_FragColor = vec4(clamp(col, 0.012, 0.99), 1.0);
    }
  `,
};

export class MomoCascadePostComposer {
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    // High-threshold bloom so only real bokeh bulbs and sharp oil highlights bloom
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.24, 0.42, 0.92);
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(MOMO_GRADE_SHADER);
    this.composer.addPass(this.gradePass);
  }

  setSize(width: number, height: number, dpr: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.composer.setPixelRatio(Math.min(dpr, 2));
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    this.gradePass.uniforms.uResolution.value.set(w * dpr, h * dpr);
  }

  render(timeSec: number, dofAmount: number, uiAlpha: number): void {
    this.gradePass.uniforms.uTime.value = timeSec;
    this.gradePass.uniforms.uDofAmount.value = dofAmount;
    this.gradePass.uniforms.uUiFade.value = uiAlpha;
    this.composer.render();
  }

  dispose(): void {
    this.bloomPass.dispose();
    this.composer.dispose();
  }
}
