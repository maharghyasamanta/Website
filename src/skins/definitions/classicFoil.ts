/**
 * "Classic Foil" — COMMON tier skin for Zero Lime (`id: 'blue'`), v2.
 * Strictly adheres to TIER_FEATURES.COMMON:
 * - Anisotropic 4-stop brushed silver-cobalt foil from shared `skins/kit`
 * - Micro-scratch roughness map (0.22..0.44), yaw-responsive specular sweep
 * - Spring-smoothed selectPulse / cartPulse response (no linear tweens)
 * - 2 draw calls, zero particles, zero custom geometry outside label-safe zone.
 */

import * as THREE from 'three';
import {
  LABEL_SAFE_ZONE,
  SODA_CAN_BODY_POINTS,
  ZERO_LIME_FLAVOR_ID,
} from '../config';
import {
  createBrushedFoilMaterial,
  createSpringPulseState,
  stepSpringPulse,
  triggerSpringPulse,
} from '../kit';
import type { BuiltSkinHandle, SkinDefinition } from '../types';

function createFoilBandGeometry(
  yMin: number,
  yMax: number,
  radialOffset = 0.008
): THREE.LatheGeometry {
  const sampleR = (y: number) => {
    for (let i = 0; i < SODA_CAN_BODY_POINTS.length - 1; i++) {
      const a = SODA_CAN_BODY_POINTS[i];
      const b = SODA_CAN_BODY_POINTS[i + 1];
      if (y >= a.y && y <= b.y) {
        const t = (y - a.y) / Math.max(1e-6, b.y - a.y);
        return a.r + (b.r - a.r) * t;
      }
    }
    return 0.67;
  };
  const pts = [
    new THREE.Vector2(sampleR(yMin) + radialOffset, yMin),
    new THREE.Vector2(sampleR((yMin + yMax) * 0.5) + radialOffset, (yMin + yMax) * 0.5),
    new THREE.Vector2(sampleR(yMax) + radialOffset, yMax),
  ];
  return new THREE.LatheGeometry(pts, 48, -Math.PI, Math.PI * 2);
}

export const CLASSIC_FOIL_SKIN: SkinDefinition<THREE.Group, THREE.PerspectiveCamera> = {
  id: 'zero-lime-classic-foil',
  version: 2,
  name: 'Classic Foil',
  subtitle: 'Brushed silver-cobalt collar & punt trim',
  targetItemId: ZERO_LIME_FLAVOR_ID,
  tier: 'COMMON',
  accentHex: '#93c5fd',
  previewSwatch: ['#93c5fd', '#dbeafe', '#1d4ed8'],

  build(options): BuiltSkinHandle<THREE.Group, THREE.PerspectiveCamera> {
    const root = new THREE.Group();
    root.name = 'skin-zero-lime-classic-foil';

    const foil = createBrushedFoilMaterial({
      seed: options.seed ?? 771,
      gradientStops: ['#8cb8ff', '#eaf2ff', '#5f98f5', '#c8defe'],
      baseEmissiveHex: '#93c5fd',
      width: 512,
      height: 128,
      maxAniso: options.quality === 'high' ? 8 : 2,
    });
    const pulse = createSpringPulseState();

    // Strictly outside the label-safe vertical band (LABEL_SAFE_ZONE.minYScene..maxYScene)
    const lowerGeo = createFoilBandGeometry(-1.08, LABEL_SAFE_ZONE.minYScene - 0.18, 0.008);
    const upperGeo = createFoilBandGeometry(LABEL_SAFE_ZONE.maxYScene + 0.18, 1.07, 0.008);
    const lowerBand = new THREE.Mesh(lowerGeo, foil.material);
    const upperBand = new THREE.Mesh(upperGeo, foil.material);
    root.add(lowerBand, upperBand);

    const portraitCamera = new THREE.PerspectiveCamera(34, 512 / 640, 0.1, 30);
    portraitCamera.position.set(0.35, 0.15, 4.9);
    portraitCamera.lookAt(0, 0.02, 0);

    const tris =
      ((lowerGeo.index?.count ?? lowerGeo.attributes.position.count) +
        (upperGeo.index?.count ?? upperGeo.attributes.position.count)) /
      3;

    let localDissolve = 1;
    let disposed = false;

    return {
      root,
      portraitCamera,
      stats: {
        geometries: 2,
        materials: 1,
        textures: 2,
        triangles: Math.round(tris),
        drawCalls: 2,
      },
      update(frame) {
        if (disposed) return;
        const boost = stepSpringPulse(pulse, frame.dt, frame.reduceEffects);
        const effDissolve = Math.max(0, Math.min(1, frame.dissolve * localDissolve));
        foil.applyYawAndPulse({
          canYawRad: frame.canYawRad,
          pulseBoost: boost,
          pulseSweep: pulse.sweep,
          dissolve: effDissolve,
          baseOpacity: 0.94,
          reduceEffects: frame.reduceEffects,
        });
        root.visible = effDissolve > 0.002;
      },
      setQuality() {
        // Common foil stays lightweight across tiers
      },
      setStepDown() {
        // Common foil has zero dynamic particles/strands/sparkle
      },
      setDissolve(v) {
        localDissolve = Math.max(0, Math.min(1, v));
        foil.material.opacity = 0.94 * localDissolve;
        root.visible = localDissolve > 0.002;
      },
      setVisible(vis) {
        root.visible = vis;
      },
      triggerPulse(anim) {
        triggerSpringPulse(pulse, anim);
      },
      skipIntro() {
        return false;
      },
      isIntroActive() {
        return false;
      },
      getActiveParticleCount() {
        return 0;
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        lowerGeo.dispose();
        upperGeo.dispose();
        foil.dispose();
      },
    };
  },
};
