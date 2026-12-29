/**
 * Single tier-gated EffectComposer post-processing stack for the Campa Cola Can studio.
 * Includes: RenderPass, optional BokehPass (DOF locked to label plane), UnrealBloomPass
 * (threshold 1.15, intensity 0.14), custom purple-shadow / warm-highlight grade + vignette (0.25)
 * + subtle edge chromatic aberration (<= 0.6 px) + dither + 1.5% film grain, and OutputPass.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { StudioTuning, TierSpec } from './config';

const StudioGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uVignette: { value: 0.25 },
    uChromaticPx: { value: 0.6 },
    uGrain: { value: 0.015 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uVignette;
    uniform float uChromaticPx;
    uniform float uGrain;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      // Keep center hero can-label, product name, price and controls razor-sharp (zero grain/distortion)
      float edgeWeight = smoothstep(0.18, 0.52, dist);

      // Slight peripheral optical barrel distortion (zero at center can label)
      vec2 distUv = vUv + centered * (dist * dist * 0.014 * edgeWeight);

      // Edge-only subtle chromatic aberration (<= 0.6 px)
      vec2 caOffset = centered * dist * (uChromaticPx / max(1.0, uResolution.x)) * 2.2 * edgeWeight;
      float r = texture2D(tDiffuse, clamp(distUv + caOffset, 0.0, 1.0)).r;
      vec4 base = texture2D(tDiffuse, clamp(distUv, 0.0, 1.0));
      float b = texture2D(tDiffuse, clamp(distUv - caOffset, 0.0, 1.0)).b;
      vec3 col = vec3(r, base.g, b);

      // Procedural purple-shadow / warm-highlight film LUT grade
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.025, -0.008, 0.042);
      vec3 highlightTint = vec3(0.022, 0.014, -0.006);
      col += mix(shadowTint, highlightTint, smoothstep(0.12, 0.88, luma)) * 0.55;

      // Soft photographic vignette
      float vig = 1.0 - smoothstep(0.42, 0.96, dist * 1.35) * uVignette;
      col *= vig;

      // Dither + 1.5% subtle grain attenuated in the sharp center label zone
      float n = hash12(vUv * uResolution + fract(uTime * 0.17) * 97.0) - 0.5;
      col += n * uGrain * (0.12 + 0.88 * edgeWeight);

      gl_FragColor = vec4(max(col, 0.0), base.a);
    }
  `,
};

export interface StudioPostStack {
  render: (dtSec: number, reduceEffects: boolean, focusDistance?: number) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  applyTuning: (tuning: StudioTuning) => void;
  hasDOF: () => boolean;
  dispose: () => void;
}

export function createStudioPostStack(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  spec: TierSpec,
  width: number,
  height: number
): StudioPostStack {
  const renderTarget = new THREE.WebGLRenderTarget(
    Math.max(1, width),
    Math.max(1, height),
    {
      type: THREE.HalfFloatType,
      samples: spec.useMSAA ? 4 : 0,
    }
  );
  const composer = new EffectComposer(renderer, renderTarget);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  let bokehPass: BokehPass | null = null;
  if (spec.enableDOF) {
    bokehPass = new BokehPass(scene, camera, {
      focus: Math.max(1.0, camera.position.length()),
      aperture: 0.00014,
      maxblur: 0.004,
    });
    composer.addPass(bokehPass);
  }

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
    0.1,  // intensity
    0.38, // radius
    1.25  // threshold
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(StudioGradeShader);
  gradePass.uniforms.uResolution.value.set(Math.max(1, width), Math.max(1, height));
  composer.addPass(gradePass);

  let smaaPass: SMAAPass | null = null;
  if (!spec.useMSAA) {
    smaaPass = new SMAAPass();
    composer.addPass(smaaPass);
  }

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  let timeAcc = 0;

  return {
    render: (dtSec: number, reduceEffects: boolean, focusDistance?: number) => {
      if (!reduceEffects) {
        timeAcc += dtSec;
      }
      if (bokehPass) {
        bokehPass.enabled = !reduceEffects;
        if (focusDistance !== undefined && Number.isFinite(focusDistance)) {
          (bokehPass.uniforms as Record<string, { value: number }>).focus.value = Math.max(0.5, focusDistance);
        }
      }
      gradePass.uniforms.uTime.value = timeAcc;
      gradePass.uniforms.uGrain.value = reduceEffects ? 0 : 0.015;
      gradePass.uniforms.uChromaticPx.value = reduceEffects ? 0 : 0.6;
      composer.render(dtSec);
    },
    resize: (w: number, h: number, pr: number) => {
      composer.setPixelRatio(pr);
      composer.setSize(Math.max(1, w), Math.max(1, h));
      bloomPass.resolution.set(Math.max(1, w), Math.max(1, h));
      gradePass.uniforms.uResolution.value.set(Math.max(1, w) * pr, Math.max(1, h) * pr);
    },
    applyTuning: (tuning: StudioTuning) => {
      bloomPass.strength = tuning.bloomIntensity;
      gradePass.uniforms.uVignette.value = tuning.vignetteStrength;
      gradePass.uniforms.uChromaticPx.value = Math.min(0.6, tuning.chromaticAberrationPx);
      gradePass.uniforms.uGrain.value = tuning.grainStrength;
      if (bokehPass) {
        const u = bokehPass.uniforms as Record<string, { value: number }>;
        u.aperture.value = 0.00024 * Math.max(0, Math.min(1, tuning.dofStrength));
        u.maxblur.value = 0.0065 * Math.max(0, Math.min(1, tuning.dofStrength));
      }
    },
    hasDOF: () => Boolean(bokehPass),
    dispose: () => {
      renderTarget.dispose();
      bokehPass?.dispose();
      bloomPass.dispose();
      smaaPass?.dispose();
      composer.dispose();
    },
  };
}
