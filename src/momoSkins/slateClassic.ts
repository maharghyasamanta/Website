/**
 * COMMON Skin 1 for "Chicken Pan Fried Momo" (`momo`): Slate Classic
 * Tier budget: <= 2 draw calls, <= 2k triangles, 1 procedural texture.
 *
 * Strictly adheres to TIER_FEATURES.COMMON:
 * - Recolor existing plate, glaze, and bowl interior (cleanly restored on dispose/unequip).
 * - Brushed gold foil lathe ring along plate rim + bowl lip sampled verbatim from MOMO_PLATE.
 * - Subtle emissive brightness pulse on selectPulse (0.45 s) & cartPulse (0.40 s, x1.4).
 * - Zero particles, zero custom scene shaders, zero allocations inside update().
 */
import * as THREE from 'three';
import { MOMO_PLATE } from '../skins/config';
import { createSeededRng } from '../skins/particles';
import type {
  BuiltSkinHandle,
  SkinAnimationName,
  SkinFrameInput,
  SkinQualityTier,
  SkinStepDownLevel,
} from '../skins/types';
import { getSlatePlateEdgeFactor, type MomoPlateRig } from '../three/proceduralModels';

function createBrushedGoldTexture(seed: number): THREE.CanvasTexture {
  const rng = createSeededRng(seed);
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, '#b8863a');
  grad.addColorStop(0.28, '#e3b35c');
  grad.addColorStop(0.52, '#e6d3a0'); // capped below 0.90 linear white
  grad.addColorStop(0.76, '#cfa04c');
  grad.addColorStop(1.0, '#b8863a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine horizontal anisotropic brushed scratches
  for (let i = 0; i < 240; i++) {
    const y = rng() * h;
    const x0 = rng() * w;
    const len = 18 + rng() * 90;
    const bright = rng() > 0.45;
    ctx.strokeStyle = bright ? 'rgba(232, 210, 160, 0.22)' : 'rgba(130, 88, 30, 0.24)';
    ctx.lineWidth = 0.6 + rng() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + len, y + (rng() - 0.5) * 1.1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export interface MomoSkinBuildOptions {
  rig: MomoPlateRig;
  quality: SkinQualityTier;
  reduceEffects: boolean;
  seed?: number;
}

export function buildSlateClassicSkin(
  options: MomoSkinBuildOptions
): BuiltSkinHandle<THREE.Group, THREE.PerspectiveCamera> {
  const { rig, seed = 4109 } = options;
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

  // Single procedural brushed gold texture shared by both foil rings (2 draw calls total)
  const goldTex = createBrushedGoldTexture(seed);
  const foilMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: goldTex,
    metalness: 0.92,
    roughness: 0.30,
    emissive: new THREE.Color('#d89a3c'),
    emissiveIntensity: 0.04,
    transparent: true,
    opacity: 1.0,
    envMapIntensity: 1.15,
  });

  // Ring 1: Brushed gold foil hugging thick hand-cleaved MOMO_PLATE.rimPoints + 4 chipped notches
  const rimPts = [
    new THREE.Vector2(MOMO_PLATE.rimPoints[6].r - 0.01, MOMO_PLATE.rimPoints[6].y + 0.004),
    new THREE.Vector2(MOMO_PLATE.rimPoints[5].r + 0.005, MOMO_PLATE.rimPoints[5].y + 0.005),
    new THREE.Vector2(MOMO_PLATE.rimPoints[4].r + 0.007, MOMO_PLATE.rimPoints[4].y + 0.003),
    new THREE.Vector2(MOMO_PLATE.rimPoints[3].r + 0.007, MOMO_PLATE.rimPoints[3].y),
  ];
  const rimFoilGeo = new THREE.LatheGeometry(rimPts, 96);
  const rimFoilMesh = new THREE.Mesh(rimFoilGeo, foilMat);
  rimFoilMesh.name = 'slate-classic-plate-foil';
  // Mirror exact chipped cleavage & notches from base slate plate so foil sits flush without z-fighting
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
  const lipFoilMesh = new THREE.Mesh(lipFoilGeo, foilMat);
  lipFoilMesh.name = 'slate-classic-bowl-foil';
  lipFoilMesh.position.set(MOMO_PLATE.bowlPos.x, MOMO_PLATE.bowlPos.y, MOMO_PLATE.bowlPos.z);

  root.add(rimFoilMesh, lipFoilMesh);

  const triCount =
    ((rimFoilGeo.index?.count ?? 0) + (lipFoilGeo.index?.count ?? 0)) / 3;

  let dissolve = 1.0;
  let pulseKind: Exclude<SkinAnimationName, 'idle'> | null = null;
  let pulseT = 0;
  let disposed = false;

  const setDissolve = (value: number) => {
    dissolve = Math.max(0, Math.min(1, value));
    foilMat.opacity = dissolve;
    root.visible = dissolve > 0.005;
  };

  const triggerPulse = (anim: Exclude<SkinAnimationName, 'idle'>) => {
    pulseKind = anim;
    pulseT = 0;
  };

  const update = (frame: SkinFrameInput) => {
    if (disposed) return;

    // Follow bowl & plate explode transforms cleanly
    lipFoilMesh.position.copy(rig.bowlGroup.position);

    let boost = 0;
    if (pulseKind === 'selectPulse') {
      pulseT += Math.min(frame.dt, 0.05);
      const dur = 0.45;
      if (pulseT >= dur) {
        pulseKind = null;
        goldTex.offset.x = 0;
      } else {
        const p = pulseT / dur;
        boost = Math.sin(p * Math.PI) * 0.42;
        if (!frame.reduceEffects) {
          goldTex.offset.x = p;
        }
      }
    } else if (pulseKind === 'cartPulse') {
      pulseT += Math.min(frame.dt, 0.05);
      const dur = 0.40;
      if (pulseT >= dur) {
        pulseKind = null;
      } else {
        boost = Math.sin((pulseT / dur) * Math.PI) * 0.58; // ~1.4x brighter sweep
      }
      goldTex.offset.x = 0;
    } else {
      goldTex.offset.x = 0;
    }

    const effectiveOpacity = frame.dissolve * dissolve;
    foilMat.opacity = effectiveOpacity;
    foilMat.emissiveIntensity = frame.reduceEffects ? 0.04 : 0.04 + boost;
    if (frame.reduceEffects) {
      foilMat.emissive.set('#d89a3c');
    } else {
      foilMat.emissive.set('#f5c46b');
    }
    root.visible = effectiveOpacity > 0.005;
  };

  return {
    root,
    portraitCamera,
    stats: {
      geometries: 2,
      materials: 1,
      textures: 1,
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
      // Cleanly restore original base item materials
      rig.plateMaterial.color.copy(origPlateColor);
      rig.bowlInnerMat.color.copy(origBowlInnerColor);
      for (let i = 0; i < rig.momoMaterials.length; i++) {
        rig.momoMaterials[i].color.copy(origMomoColors[i]);
        rig.momoMaterials[i].clearcoat = origMomoClearcoat[i];
      }
      rimFoilGeo.dispose();
      lipFoilGeo.dispose();
      foilMat.dispose();
      goldTex.dispose();
      root.removeFromParent();
    },
  };
}
