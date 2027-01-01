/**
 * Shared anisotropic brushed-metal foil material builder for COMMON & RARE skins.
 * - 4-stop metallic gradient albedo map
 * - Micro-scratch roughness map (0.20..0.44)
 * - Soft yaw-responsive specular sweep helper (`applyFoilYawSweep`)
 * - Safe disposal helper returning owned GPU resources
 */
import * as THREE from 'three';
import { createSeededRng } from '../particles';

export interface BrushedFoilOptions {
  readonly seed: number;
  readonly gradientStops: readonly [string, string, string, string];
  readonly baseEmissiveHex?: string;
  readonly width?: number;
  readonly height?: number;
  readonly maxAniso?: number;
}

export interface BrushedFoilBundle {
  readonly material: THREE.MeshPhysicalMaterial;
  readonly albedoMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly applyYawAndPulse: (opts: {
    canYawRad: number;
    pulseBoost: number;
    pulseSweep: number;
    dissolve: number;
    baseOpacity?: number;
    reduceEffects?: boolean;
  }) => void;
  readonly dispose: () => void;
}

export function createBrushedFoilMaterial(opts: BrushedFoilOptions): BrushedFoilBundle {
  const w = opts.width ?? 512;
  const h = opts.height ?? 128;
  const rng = createSeededRng(opts.seed);

  // 1. 4-stop anisotropic brushed metallic gradient albedo
  const aCanvas = document.createElement('canvas');
  aCanvas.width = w;
  aCanvas.height = h;
  const actx = aCanvas.getContext('2d')!;
  const grad = actx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, opts.gradientStops[0]);
  grad.addColorStop(0.32, opts.gradientStops[1]);
  grad.addColorStop(0.58, opts.gradientStops[2]);
  grad.addColorStop(0.84, opts.gradientStops[3]);
  grad.addColorStop(1.0, opts.gradientStops[0]);
  actx.fillStyle = grad;
  actx.fillRect(0, 0, w, h);

  // Horizontal micro-brushed lines + faint diagonal sheen streaks
  for (let i = 0; i < 320; i++) {
    const y = rng() * h;
    const x0 = rng() * w;
    const len = 24 + rng() * 120;
    actx.strokeStyle =
      rng() > 0.45 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(24, 28, 38, 0.16)';
    actx.lineWidth = 0.5 + rng() * 1.1;
    actx.beginPath();
    actx.moveTo(x0, y);
    actx.lineTo(x0 + len, y + (rng() - 0.5) * 1.2);
    actx.stroke();
  }

  const albedoMap = new THREE.CanvasTexture(aCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.ClampToEdgeWrapping;
  albedoMap.anisotropy = Math.min(16, Math.max(1, opts.maxAniso ?? 4));
  albedoMap.generateMipmaps = true;
  albedoMap.needsUpdate = true;

  // 2. Micro-scratch roughness map in [0.22..0.44] (linear 56..112)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rctx = rCanvas.getContext('2d')!;
  rctx.fillStyle = 'rgb(76,76,76)'; // ~0.30 base metal roughness
  rctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 280; i++) {
    const y = rng() * h;
    const x0 = rng() * w;
    const len = 18 + rng() * 96;
    const v = 56 + Math.floor(rng() * 58); // 0.22..0.44
    rctx.strokeStyle = `rgb(${v},${v},${v})`;
    rctx.lineWidth = 0.6 + rng() * 1.0;
    rctx.beginPath();
    rctx.moveTo(x0, y);
    rctx.lineTo(x0 + len, y + (rng() - 0.5) * 1.1);
    rctx.stroke();
  }

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = Math.min(16, Math.max(1, opts.maxAniso ?? 4));
  roughnessMap.generateMipmaps = true;
  roughnessMap.needsUpdate = true;

  const baseEmissive = new THREE.Color(opts.baseEmissiveHex ?? opts.gradientStops[1]);
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: albedoMap,
    roughnessMap,
    roughness: 1.0, // roughnessMap carries 0.22..0.44
    metalness: 0.94,
    clearcoat: 0.32,
    clearcoatRoughness: 0.20,
    emissive: baseEmissive,
    emissiveIntensity: 0.03,
    transparent: true,
    opacity: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    envMapIntensity: 1.38,
  });

  const applyYawAndPulse: BrushedFoilBundle['applyYawAndPulse'] = ({
    canYawRad,
    pulseBoost,
    pulseSweep,
    dissolve,
    baseOpacity = 0.94,
    reduceEffects = false,
  }) => {
    const safeDissolve = Math.max(0, Math.min(1, dissolve));
    material.opacity = baseOpacity * safeDissolve;
    if (reduceEffects) {
      albedoMap.offset.x = 0;
      roughnessMap.offset.x = 0;
      material.emissiveIntensity = 0.03;
      return;
    }
    // Yaw-responsive anisotropic sweep wraps smoothly around cylinder/ring
    const yawShift = ((canYawRad / (Math.PI * 2)) * 0.45 + pulseSweep) % 1;
    albedoMap.offset.x = yawShift;
    roughnessMap.offset.x = yawShift;
    material.emissiveIntensity = 0.03 + Math.max(0, pulseBoost) * 0.46;
  };

  return {
    material,
    albedoMap,
    roughnessMap,
    applyYawAndPulse,
    dispose: () => {
      material.dispose();
      albedoMap.dispose();
      roughnessMap.dispose();
    },
  };
}
