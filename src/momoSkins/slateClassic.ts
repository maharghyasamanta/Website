/**
 * COMMON Skin 1 for "Chicken Pan Fried Momo" (`momo`): Slate Classic (v2)
 * Tier budget: <= 2 draw calls, <= 2k triangles.
 *
 * Strictly adheres to TIER_FEATURES.COMMON:
 * - Recolor existing plate, glaze, and bowl interior (cleanly restored on dispose/unequip).
 * - Anisotropic brushed gold foil lathe rings using shared `skins/kit` (micro-scratch roughness + yaw sweep).
 * - Spring-smoothed selectPulse / cartPulse brightness & sweep (zero allocations inside update()).
 */
import * as THREE from 'three';
import { MOMO_PLATE } from '../skins/config';
import {
  createBrushedFoilMaterial,
  createSpringPulseState,
  stepSpringPulse,
  triggerSpringPulse,
} from '../skins/kit';
import type {
  BuiltSkinHandle,
  SkinAnimationName,
  SkinFrameInput,
  SkinQualityTier,
  SkinStepDownLevel,
} from '../skins/types';
import { getSlatePlateEdgeFactor, type MomoPlateRig } from '../three/proceduralModels';

export interface MomoSkinBuildOptions {
  rig: MomoPlateRig;
  quality: SkinQualityTier;
  reduceEffects: boolean;
  seed?: number;
}

export function buildSlateClassicSkin(
  options: MomoSkinBuildOptions
): BuiltSkinHandle<THREE.Group, THREE.PerspectiveCamera> {
  const { rig, seed = 4109, quality } = options;
  const root = new THREE.Group();
  root.name = 'momo-slate-classic-overlay';

  const portraitCamera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
  portraitCamera.position.set(0.3, 2.9, 3.2);
  portraitCamera.lookAt(0, 0.12, 0);

  // Snapshot original material colors so unequip/dispose restores the base item verbatim
  const origPlateColor = rig.plateMaterial.color.clone();
  const origBowlInnerColor = rig.bowlInnerMat.color.clone();
  const origMomoColors = rig.momoMaterials.map((m) => m.color.clone());
  const origMomoClearcoat = rig.momoMaterials.map((m) => m.clearcoat);

  // Apply Slate Classic subtle recolor: deeper blue-black slate, warmer glaze, richer teal dip interior
  rig.plateMaterial.color.setRGB(0.76, 0.80, 0.88);
  rig.bowlInnerMat.color.setRGB(0.84, 1.04, 1.06);
  const warmGlazeTint = new THREE.Color('#d1421c').lerp(new THREE.Color('#ffffff'), 0.68);
  for (let i = 0; i < rig.momoMaterials.length; i++) {
    const m = rig.momoMaterials[i];
    m.color.copy(origMomoColors[i]).multiply(warmGlazeTint);
    m.clearcoat = Math.min(0.42, origMomoClearcoat[i] + 0.08);
  }

  // Shared anisotropic brushed gold foil material with micro-scratch roughness (0.22..0.44)
  const foil = createBrushedFoilMaterial({
    seed,
    gradientStops: ['#b8863a', '#e3b35c', '#e6d3a0', '#cfa04c'],
    baseEmissiveHex: '#d89a3c',
    width: 512,
    height: 128,
    maxAniso: quality === 'high' ? 8 : 2,
  });
  const pulse = createSpringPulseState();

  // Ring 1: Brushed gold foil hugging thick hand-cleaved MOMO_PLATE.rimPoints + 4 chipped notches
  const rimPts = [
    new THREE.Vector2(MOMO_PLATE.rimPoints[6].r - 0.01, MOMO_PLATE.rimPoints[6].y + 0.004),
    new THREE.Vector2(MOMO_PLATE.rimPoints[5].r + 0.005, MOMO_PLATE.rimPoints[5].y + 0.005),
    new THREE.Vector2(MOMO_PLATE.rimPoints[4].r + 0.007, MOMO_PLATE.rimPoints[4].y + 0.003),
    new THREE.Vector2(MOMO_PLATE.rimPoints[3].r + 0.007, MOMO_PLATE.rimPoints[3].y),
  ];
  const rimFoilGeo = new THREE.LatheGeometry(rimPts, 96);
  const rimFoilMesh = new THREE.Mesh(rimFoilGeo, foil.material);
  rimFoilMesh.name = 'slate-classic-plate-foil';
  const rPos = rimFoilGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const x = rPos.getX(i);
    const y = rPos.getY(i);
    const z = rPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 1.28) {
      const a = Math.atan2(z, x);
      const { deltaR, deltaY } = getSlatePlateEdgeFactor(a);
      const edgeBlend = Math.min(1, (r - 1.28) / 0.30);
      const nr = r + deltaR * edgeBlend;
      const factor = nr / Math.max(1e-5, r);
      const ny = y > 0.015 ? y + deltaY * edgeBlend : y;
      rPos.setXYZ(i, x * factor, ny, z * factor);
    }
  }
  rimFoilGeo.computeVertexNormals();

  // Ring 2: Brushed gold foil band hugging bowl lip (MOMO_PLATE.bowlLipPoints)
  const lipPts = MOMO_PLATE.bowlLipPoints.map(
    (p) => new THREE.Vector2(p.r + 0.004, p.y + 0.005)
  );
  const lipFoilGeo = new THREE.LatheGeometry(lipPts, 40);
  const lipFoilMesh = new THREE.Mesh(lipFoilGeo, foil.material);
  lipFoilMesh.name = 'slate-classic-bowl-foil';
  lipFoilMesh.position.set(MOMO_PLATE.bowlPos.x, MOMO_PLATE.bowlPos.y, MOMO_PLATE.bowlPos.z);

  root.add(rimFoilMesh, lipFoilMesh);

  const triCount =
    ((rimFoilGeo.index?.count ?? 0) + (lipFoilGeo.index?.count ?? 0)) / 3;

  let dissolve = 1.0;
  let disposed = false;

  const setDissolve = (value: number) => {
    dissolve = Math.max(0, Math.min(1, value));
    foil.material.opacity = dissolve;
    root.visible = dissolve > 0.005;
  };

  const triggerPulse = (anim: Exclude<SkinAnimationName, 'idle'>) => {
    triggerSpringPulse(pulse, anim);
  };

  const update = (frame: SkinFrameInput) => {
    if (disposed) return;
    lipFoilMesh.position.copy(rig.bowlGroup.position);
    const boost = stepSpringPulse(pulse, frame.dt, frame.reduceEffects);
    const effectiveOpacity = frame.dissolve * dissolve;
    foil.applyYawAndPulse({
      canYawRad: frame.canYawRad,
      pulseBoost: boost,
      pulseSweep: pulse.sweep,
      dissolve: effectiveOpacity,
      baseOpacity: 1.0,
      reduceEffects: frame.reduceEffects,
    });
    root.visible = effectiveOpacity > 0.005;
  };

  return {
    root,
    portraitCamera,
    stats: {
      geometries: 2,
      materials: 1,
      textures: 2,
      triangles: Math.round(triCount),
      drawCalls: 2,
    },
    update,
    setQuality: (_q: SkinQualityTier) => {},
    setStepDown: (_lvl: SkinStepDownLevel) => {},
    setDissolve,
    setVisible: (visible: boolean) => {
      root.visible = visible;
    },
    triggerPulse,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      rig.plateMaterial.color.copy(origPlateColor);
      rig.bowlInnerMat.color.copy(origBowlInnerColor);
      for (let i = 0; i < rig.momoMaterials.length; i++) {
        rig.momoMaterials[i].color.copy(origMomoColors[i]);
        rig.momoMaterials[i].clearcoat = origMomoClearcoat[i];
      }
      rimFoilGeo.dispose();
      lipFoilGeo.dispose();
      foil.dispose();
      root.removeFromParent();
    },
  };
}
