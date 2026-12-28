/**
 * Campa Cola Can hero upgrades:
 * - Printed clearcoat label (clearcoat 0.6, clearcoatRoughness 0.15) with crisp tier-scaled texture
 * - Condensation droplet normal/roughness/opacity maps driven by `coldness` (0.65 default)
 * - 3–5 animated vertical drip trails restarting every 20–40 s
 * - Subtle carbonation mist + 20–40 instanced rising fizz bubbles originating from the
 *   REAL drinking opening beside the pull tab: (0, 1.342, 0.14)
 */

import * as THREE from 'three';
import { CAMPA_CAN_MODEL_SPEC } from './config';
import {
  createStudioCampaLabelTexture,
  createStudioCondensationMaps,
  type CondensationTextureSet,
} from './textures';

export interface CanUpgradeHandle {
  fxGroup: THREE.Group;
  applyToCanRoot: (canRoot: THREE.Group, labelRes: 1024 | 2048 | 4096, maxAniso: number) => void;
  restoreOriginalMaterials: () => void;
  setColdness: (coldness: number) => void;
  update: (dtSec: number, elapsedSec: number, reduceEffects: boolean) => void;
  dispose: () => void;
}

interface DripState {
  mesh: THREE.Mesh;
  azim: number;
  y: number;
  speed: number;
  restartDelay: number;
  length: number;
}

interface FizzBubble {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
}

const _dummy = new THREE.Object3D();

export function createCanUpgrade(
  fizzCount: number,
  dripCount: number,
  maxAnisotropy: number
): CanUpgradeHandle {
  const fxGroup = new THREE.Group();
  fxGroup.name = 'StudioCanFX';

  let condensation: CondensationTextureSet = createStudioCondensationMaps(512, maxAnisotropy);
  let activeLabelTex: THREE.CanvasTexture | null = null;
  let upgradedBodyMat: THREE.MeshPhysicalMaterial | null = null;
  let originalBodyMesh: THREE.Mesh | null = null;
  let originalBodyMat: THREE.Material | THREE.Material[] | null = null;
  let coldness = 0.65;

  // 1) Animated condensation drip trails hugging the cylinder sleeve (r = 0.562)
  const dripGeo = new THREE.CapsuleGeometry(0.011, 0.14, 4, 8);
  const dripMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef4ff,
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.58 * coldness,
    ior: 1.33,
    depthWrite: false,
  });

  const drips: DripState[] = [];
  const count = Math.max(0, Math.min(5, dripCount));
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(dripGeo, dripMat);
    const azim = -0.78 + i * 0.42 + (i % 2 === 0 ? 0.1 : -0.06);
    const y = 0.95 - (i * 0.45) % 1.4;
    const len = 0.75 + (i % 3) * 0.25;
    m.scale.set(0.8, len, 0.45);
    m.position.set(Math.sin(azim) * 0.563, y, Math.cos(azim) * 0.563);
    m.rotation.y = azim;
    fxGroup.add(m);
    drips.push({
      mesh: m,
      azim,
      y,
      speed: 0.045 + (i % 3) * 0.016,
      restartDelay: 20 + i * 4.5, // restarts every 20–40 s
      length: len,
    });
  }

  // 2) Instanced rising carbonation fizz bubbles strictly from the REAL drinking opening
  const [ox, oy, oz] = CAMPA_CAN_MODEL_SPEC.opening.center;
  const opRx = CAMPA_CAN_MODEL_SPEC.opening.baseRadius * CAMPA_CAN_MODEL_SPEC.opening.scaleX;
  const opRz = CAMPA_CAN_MODEL_SPEC.opening.baseRadius * CAMPA_CAN_MODEL_SPEC.opening.scaleZ;

  const bubbleGeo = new THREE.SphereGeometry(0.014, 8, 8);
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4edff,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.54,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const bubbleMesh = new THREE.InstancedMesh(bubbleGeo, bubbleMat, Math.max(1, fizzCount));
  bubbleMesh.count = fizzCount;
  bubbleMesh.frustumCulled = false;
  bubbleMesh.renderOrder = 5;
  if (fizzCount > 0) fxGroup.add(bubbleMesh);

  const bubbles: FizzBubble[] = [];
  for (let i = 0; i < fizzCount; i++) {
    const ang = (i / Math.max(1, fizzCount)) * Math.PI * 2;
    const rr = ((i * 37) % 100) / 100;
    bubbles.push({
      pos: new THREE.Vector3(
        ox + Math.cos(ang) * opRx * rr * 0.72,
        oy + ((i * 0.045) % 0.36),
        oz + Math.sin(ang) * opRz * rr * 0.72
      ),
      vel: new THREE.Vector3(
        Math.cos(ang * 2.1) * 0.038,
        0.22 + (i % 5) * 0.035,
        Math.sin(ang * 1.7) * 0.038
      ),
      age: (i * 0.14) % 1.35,
      maxAge: 1.05 + (i % 4) * 0.22,
      baseScale: 0.45 + (i % 5) * 0.18,
    });
  }

  // 3) Subtle feathered carbonation mist puff directly above the real drinking opening (no hard edges)
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = mistCanvas.height = 128;
  const mctx = mistCanvas.getContext('2d')!;
  const mg = mctx.createRadialGradient(64, 92, 4, 64, 68, 56);
  mg.addColorStop(0.0, 'rgba(240, 226, 255, 0.34)');
  mg.addColorStop(0.45, 'rgba(224, 200, 255, 0.14)');
  mg.addColorStop(1.0, 'rgba(224, 200, 255, 0.0)');
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 128, 128);
  const mistTex = new THREE.CanvasTexture(mistCanvas);
  const mistMat = new THREE.SpriteMaterial({
    map: mistTex,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mistCone = new THREE.Sprite(mistMat);
  mistCone.position.set(ox, oy + 0.13, oz);
  mistCone.scale.set(opRx * 3.1, 0.28, 1);
  if (fizzCount > 0) fxGroup.add(mistCone);

  const applyToCanRoot = (
    canRoot: THREE.Group,
    labelRes: 1024 | 2048 | 4096,
    maxAniso: number
  ) => {
    restoreOriginalMaterials();
    // Locate the lathe body sleeve mesh (largest mesh with a map texture inside createCoffeeCanRig)
    canRoot.traverse((child) => {
      if (originalBodyMesh) return;
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshPhysicalMaterial) {
        if (child.material.map) {
          originalBodyMesh = child;
          originalBodyMat = child.material;
        }
      }
    });
    if (!originalBodyMesh) return;

    activeLabelTex?.dispose();
    activeLabelTex = createStudioCampaLabelTexture(labelRes, maxAniso);

    upgradedBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: activeLabelTex,
      normalMap: condensation.normalMap,
      normalScale: new THREE.Vector2(0.18 * coldness, 0.18 * coldness),
      roughnessMap: condensation.roughnessMap,
      roughness: 0.38,
      metalness: 0.28,
      clearcoat: 0.6,
      clearcoatRoughness: 0.15,
      envMapIntensity: 0.92,
    });
    originalBodyMesh.material = upgradedBodyMat;
    if (fxGroup.parent !== canRoot) {
      canRoot.add(fxGroup);
    }
  };

  const restoreOriginalMaterials = () => {
    fxGroup.visible = false;
    if (originalBodyMesh && originalBodyMat) {
      originalBodyMesh.material = originalBodyMat;
    }
    upgradedBodyMat?.dispose();
    upgradedBodyMat = null;
    originalBodyMesh = null;
    originalBodyMat = null;
  };

  const setColdness = (next: number) => {
    coldness = Math.max(0, Math.min(1, next));
    dripMat.opacity = 0.58 * coldness;
    if (upgradedBodyMat) {
      upgradedBodyMat.normalScale.set(0.18 * coldness, 0.18 * coldness);
    }
  };

  const update = (dtSec: number, elapsedSec: number, reduceEffects: boolean) => {
    fxGroup.visible = !reduceEffects;
    if (reduceEffects) {
      mistCone.visible = false;
      bubbleMesh.visible = false;
      return;
    }
    mistCone.visible = fizzCount > 0;
    bubbleMesh.visible = fizzCount > 0;
    mistMat.opacity = 0.18 + 0.05 * Math.sin(elapsedSec * 1.4);

    // Drip trails glide slowly down cylinder sleeve & restart on 20–40 s cycles
    for (let i = 0; i < drips.length; i++) {
      const d = drips[i];
      d.y -= d.speed * dtSec * (0.4 + 0.8 * coldness);
      if (d.y < -1.08) {
        d.y = 1.04 + ((i * 0.11) % 0.12);
        d.speed = (2.12 / d.restartDelay) * (0.9 + ((i * 19) % 10) * 0.02);
      }
      const r = d.y > 1.06 ? 0.542 : 0.562;
      d.mesh.position.set(Math.sin(d.azim) * r, d.y, Math.cos(d.azim) * r);
    }

    // Rising fizz bubbles from the real drinking opening
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      b.age += dtSec;
      if (b.age >= b.maxAge) {
        b.age = 0;
        const ang = (elapsedSec * 3.1 + i * 2.399) % (Math.PI * 2);
        const rr = ((i * 53 + Math.floor(elapsedSec * 17)) % 100) / 100;
        b.pos.set(
          ox + Math.cos(ang) * opRx * rr * 0.72,
          oy + 0.015,
          oz + Math.sin(ang) * opRz * rr * 0.72
        );
      } else {
        b.pos.addScaledVector(b.vel, dtSec);
        b.pos.x += Math.sin(elapsedSec * 4.2 + i) * 0.04 * dtSec;
        b.pos.z += Math.cos(elapsedSec * 3.6 + i) * 0.04 * dtSec;
      }
      const lifeFrac = b.age / b.maxAge;
      const heightFade = Math.max(0, Math.min(1, 1 - (b.pos.y - (oy + 0.18)) / 0.22));
      const sc = b.baseScale * Math.sin(lifeFrac * Math.PI) * heightFade;
      _dummy.position.copy(b.pos);
      _dummy.scale.setScalar(sc > 0.015 ? sc : 0.0001);
      _dummy.updateMatrix();
      bubbleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (bubbles.length > 0) {
      bubbleMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    restoreOriginalMaterials();
    fxGroup.removeFromParent();
    activeLabelTex?.dispose();
    condensation.dispose();
    dripGeo.dispose();
    dripMat.dispose();
    bubbleGeo.dispose();
    bubbleMat.dispose();
    mistTex.dispose();
    mistMat.dispose();
  };

  return {
    fxGroup,
    applyToCanRoot,
    restoreOriginalMaterials,
    setColdness,
    update,
    dispose,
  };
}
