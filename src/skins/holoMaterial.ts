/**
 * Custom HOLO foil `MeshPhysicalMaterial` extended via `onBeforeCompile`.
 * Features:
 * - Native Three.js iridescence (IOR 1.3, thickness 120..480 nm) + clearcoat
 * - View-angle thin-film hue shift
 * - Smooth moving horizontal scan band (0.012 m width, 6 s period — <= 0.2 Hz)
 * - Micro-sparkle twinkle from tileable procedural noise texture (<= 2 Hz)
 * - #FFD9E4 Fresnel rim highlight
 * - Noise-threshold dissolve crossfade with warm sakura edge glow
 * - Optional cel-shade flag (default false)
 */

import * as THREE from 'three';
import {
  SCENE_UNITS_PER_METER,
  SKIN_FREQUENCIES_HZ,
  SKIN_PALETTE,
  SKIN_TIMING,
  SODA_CAN_MAX_Y_SCENE,
  SODA_CAN_MIN_Y_SCENE,
} from './config';

export interface HoloMaterialUniforms {
  uTime: { value: number };
  uDissolve: { value: number };
  uScanProgress: { value: number };
  uReduceEffects: { value: number };
  uSparkleEnable: { value: number };
  uSparkleOmega: { value: number };
  uThinFilmSpeed: { value: number };
  uCelShade: { value: number };
  uBandWidthScene: { value: number };
  uRimColor: { value: THREE.Color };
  uHoloTex: { value: THREE.Texture | null };
  uOpacityScale: { value: number };
}

export interface HoloMaterialHandle {
  material: THREE.MeshPhysicalMaterial;
  uniforms: HoloMaterialUniforms;
  dispose: () => void;
}

export function createHoloFoilMaterial(options: {
  holoTex: THREE.Texture | null;
  baseColorHex?: string;
  opacity?: number;
  celShade?: boolean;
  cacheKey?: string;
}): HoloMaterialHandle {
  const uniforms: HoloMaterialUniforms = {
    uTime: { value: 0 },
    uDissolve: { value: 1 },
    uScanProgress: { value: 0 },
    uReduceEffects: { value: 0 },
    uSparkleEnable: { value: 1 },
    uSparkleOmega: { value: Math.PI * 2 * SKIN_FREQUENCIES_HZ.sparkleTwinkle },
    uThinFilmSpeed: { value: Math.PI * 2 * SKIN_FREQUENCIES_HZ.thinFilmDrift },
    uCelShade: { value: options.celShade ? 1 : 0 },
    uBandWidthScene: { value: SKIN_TIMING.scanBandWidthM * SCENE_UNITS_PER_METER },
    uRimColor: { value: new THREE.Color(SKIN_PALETTE.holoRim) },
    uHoloTex: { value: options.holoTex },
    uOpacityScale: { value: options.opacity ?? 0.9 },
  };

  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.baseColorHex ?? '#d4e2ff'),
    metalness: 0.9,
    roughness: 0.18,
    iridescence: 1.0,
    iridescenceIOR: 1.3,
    iridescenceThicknessMinimum: 120,
    iridescenceThicknessMaximum: 480,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: options.opacity ?? 0.9,
    depthWrite: false,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    envMapIntensity: 1.45,
  });

  const key = options.cacheKey ?? 'holo-foil-v2';
  material.customProgramCacheKey = () => key;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uDissolve = uniforms.uDissolve;
    shader.uniforms.uScanProgress = uniforms.uScanProgress;
    shader.uniforms.uReduceEffects = uniforms.uReduceEffects;
    shader.uniforms.uSparkleEnable = uniforms.uSparkleEnable;
    shader.uniforms.uSparkleOmega = uniforms.uSparkleOmega;
    shader.uniforms.uThinFilmSpeed = uniforms.uThinFilmSpeed;
    shader.uniforms.uCelShade = uniforms.uCelShade;
    shader.uniforms.uBandWidthScene = uniforms.uBandWidthScene;
    shader.uniforms.uRimColor = uniforms.uRimColor;
    shader.uniforms.uHoloTex = uniforms.uHoloTex;
    shader.uniforms.uOpacityScale = uniforms.uOpacityScale;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vHoloLocalPos;
        varying vec2 vHoloUv;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vHoloLocalPos = position;
        vHoloUv = uv;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uDissolve;
        uniform float uScanProgress;
        uniform float uReduceEffects;
        uniform float uSparkleEnable;
        uniform float uSparkleOmega;
        uniform float uThinFilmSpeed;
        uniform float uCelShade;
        uniform float uBandWidthScene;
        uniform vec3 uRimColor;
        uniform sampler2D uHoloTex;
        uniform float uOpacityScale;
        varying vec3 vHoloLocalPos;
        varying vec2 vHoloUv;

        float holoHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        vec3 thinFilmPalette(float t) {
          return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        // Bottom-to-top dissolve sweep with subtle noise edge and glowing scan ring
        float holoNoise = holoHash(floor(vHoloUv * 64.0) + floor(vHoloLocalPos.y * 12.0));
        float normY = clamp((vHoloLocalPos.y - (${SODA_CAN_MIN_Y_SCENE.toFixed(3)})) / ${(SODA_CAN_MAX_Y_SCENE - SODA_CAN_MIN_Y_SCENE).toFixed(3)}, 0.0, 1.0);
        float sweepCoord = normY + (holoNoise - 0.5) * 0.08;
        float dissolveMask = clamp(uDissolve, 0.0, 1.0);
        if (dissolveMask < 0.999 && sweepCoord > dissolveMask) {
          discard;
        }
        float edgeGlow = (dissolveMask < 0.999 && dissolveMask > 0.001)
          ? smoothstep(0.065, 0.0, abs(sweepCoord - dissolveMask))
          : 0.0;

        vec3 holoN = normalize(vNormal);
        vec3 holoV = normalize(vViewPosition);
        float ndotv = clamp(abs(dot(holoN, holoV)), 0.0, 1.0);
        float fresnel = pow(max(0.0, 1.0 - ndotv), 2.6);

        // View-angle thin-film shift (strictly static when uReduceEffects = 1)
        float motionFlag = 1.0 - clamp(uReduceEffects, 0.0, 1.0);
        float filmPhase = (1.0 - ndotv) * 1.45 + vHoloUv.x * 0.8 + uTime * uThinFilmSpeed * motionFlag;
        vec3 filmCol = thinFilmPalette(filmPhase);

        // Optional crisp stepped band cel-shading (off by default)
        if (uCelShade > 0.5) {
          float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
          float stepped = floor(lum * 3.0 + 0.25) / 3.0;
          gl_FragColor.rgb *= (stepped / max(lum, 0.001));
        }

        // Slow horizontal scan band (period 6s -> ~0.17 Hz, photosensitive-safe)
        float scanCenterY = mix(${SODA_CAN_MIN_Y_SCENE.toFixed(3)}, ${SODA_CAN_MAX_Y_SCENE.toFixed(3)}, uScanProgress);
        float distScan = abs(vHoloLocalPos.y - scanCenterY);
        float scanBand = exp(-(distScan * distScan) / max(0.0005, uBandWidthScene * uBandWidthScene * 0.45)) * motionFlag;

        // Micro-sparkle twinkle from procedural atlas (~0.51 Hz, strictly < 3 Hz; step-down toggleable)
        vec3 detailSample = texture2D(uHoloTex, vHoloUv * vec2(4.0, 1.5)).rgb;
        float twinklePhase = sin(uTime * uSparkleOmega * motionFlag + detailSample.g * 24.0) * 0.5 + 0.5;
        float sparkle = step(0.84, detailSample.r) * pow(max(0.0, twinklePhase), 4.0) * motionFlag * clamp(uSparkleEnable, 0.0, 1.0);

        vec3 extraGlow = filmCol * (0.28 + fresnel * 0.55)
          + uRimColor * (fresnel * 0.62 + edgeGlow * 1.55)
          + vec3(1.0, 0.94, 0.98) * (scanBand * 0.58 + sparkle * 0.85);

        gl_FragColor.rgb = min(gl_FragColor.rgb + extraGlow, vec3(2.2));
        gl_FragColor.a = clamp(uOpacityScale * (0.45 + fresnel * 0.55 + scanBand * 0.35 + edgeGlow), 0.0, 1.0);
        #include <dithering_fragment>`
      );
  };

  return {
    material,
    uniforms,
    dispose() {
      material.dispose();
    },
  };
}
