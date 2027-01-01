import * as THREE from 'three';
import type { FlavorId } from '../data/flavors';
import { MOMO_PLATE } from '../skins/config';
import type { MomoPlateTexturePack } from './momoPlateTextures';
import type { MomosPbrTexturePack } from './proceduralTextures';
import {
  CAMPA_CAN_TABLE_HIBISCUS_ANCHORS,
  COFFEE_TABLE_FLOWER_ANCHORS,
  computeSeatWorldTransform,
  computeTablePlacement,
  createHibiscusSpringState,
  evaluateCampaCanHibiscusFloat,
  evaluateCoffeeFlowerFloat,
  stepHibiscusSpring,
  stepLiquidSlosh,
  TABLE_TURN_CONSTANTS,
  triggerHibiscusBloomImpulse,
  type CampaCanHibiscusAnchor,
  type HibiscusSpringState,
  type LiquidSloshState,
} from './sodaPhysics';
import {
  buildPlateMomoPair,
  momoFbm2,
  momoHash2,
  momoMulberry32,
  sampleLogNormal,
} from './momo';

/**
 * Averages vertex normals along the 0 <-> 2*PI wrap seam of a LatheGeometry
 * so curved metallic and organic surfaces shade seamlessly with zero vertical crease.
 */
function smoothLatheSeamNormals(
  geo: THREE.BufferGeometry,
  radialSegments: number,
  profileCount: number
) {
  geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  if (!norm) return;
  for (let p = 0; p < profileCount; p++) {
    const i0 = p;
    const i1 = radialSegments * profileCount + p;
    if (i1 >= norm.count) break;
    const nx = (norm.getX(i0) + norm.getX(i1)) * 0.5;
    const ny = (norm.getY(i0) + norm.getY(i1)) * 0.5;
    const nz = (norm.getZ(i0) + norm.getZ(i1)) * 0.5;
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / len, ny / len, nz / len);
    norm.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
}

/**
 * Builds an organically arched, tapering, midrib-creased botanical leaf geometry
 * for mint sprigs, cherry stems, and background foliage.
 */
function createCurvedLeafGeometry(width: number = 0.44, length: number = 0.88): THREE.BufferGeometry {
  const segX = 6;
  const segY = 10;
  const geo = new THREE.PlaneGeometry(width, length, segX, segY);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (width * 0.5); // -1..1 across width
    const v = Math.max(0, Math.min(1, (pos.getY(i) + length * 0.5) / length)); // 0..1 base to tip

    // Taper width to pointed leaf outline
    const profile = Math.sin(Math.pow(v, 0.72) * Math.PI);
    const x = u * (width * 0.5) * profile;
    const y = v * length - length * 0.25;

    // Gentle arch along length + V-fold trough along central midrib
    const archZ = Math.sin(v * Math.PI) * (length * 0.14) - v * v * (length * 0.08);
    const midribFold = Math.abs(u) * (width * 0.14) * profile;
    pos.setXYZ(i, x, y, archZ + midribFold);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export interface SodaCanRig {
  root: THREE.Group;
  bodyMesh: THREE.Mesh;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  parts: {
    body: THREE.Mesh;
    shoulder: THREE.Mesh;
    topRim: THREE.Mesh;
    lidPlate: THREE.Mesh;
    pullTab: THREE.Mesh;
    rivet: THREE.Mesh;
    bottomChime: THREE.Mesh;
    droplets: THREE.InstancedMesh;
  };
  setExplodedAmount: (t: number) => void;
  dispose: () => void;
}

/**
 * Builds an 8-part composite 3D aluminum soda can with LatheGeometry,
 * beveled ExtrudeGeometry pull-tab, and instanced condensation droplets.
 */
export function createSodaCanRig(
  initialLabelMap: THREE.Texture,
  condensationMaps: { bumpMap: THREE.Texture; roughnessMap: THREE.Texture },
  isSoftwareGl: boolean
): SodaCanRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Main Cylindrical Body (LatheGeometry with phiStart = -PI so u=0.5 faces +Z)
  const bodyPoints = [
    new THREE.Vector2(0.56, -1.16),
    new THREE.Vector2(0.66, -1.04),
    new THREE.Vector2(0.67, -0.96),
    new THREE.Vector2(0.67, 0.88),
    new THREE.Vector2(0.65, 0.98),
    new THREE.Vector2(0.57, 1.12),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPoints, 56, -Math.PI, Math.PI * 2);
  const posAttr = bodyGeo.attributes.position;
  const uvAttr = bodyGeo.attributes.uv;
  const minY = -1.16;
  const maxY = 1.12;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const v = (y - minY) / (maxY - minY);
    uvAttr.setY(i, v);
  }
  uvAttr.needsUpdate = true;
  smoothLatheSeamNormals(bodyGeo, 56, bodyPoints.length);
  disposables.push(bodyGeo);

  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: initialLabelMap,
    bumpMap: condensationMaps.bumpMap,
    bumpScale: 0.008,
    roughnessMap: condensationMaps.roughnessMap,
    roughness: 0.26,
    metalness: 0.74,
    clearcoat: 0.65,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.3,
  });
  disposables.push(bodyMaterial);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMaterial);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = !isSoftwareGl;
  root.add(bodyMesh);

  const brushedAluminumMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    metalness: 0.94,
    roughness: 0.22,
    envMapIntensity: 1.35,
  });
  const satinRimMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    metalness: 0.96,
    roughness: 0.1,
    envMapIntensity: 1.5,
  });
  const matteLidMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.82,
    roughness: 0.38,
    envMapIntensity: 1.1,
    side: THREE.DoubleSide,
  });
  disposables.push(brushedAluminumMat, satinRimMat, matteLidMat);

  // 2. Top Tapered Aluminum Neck Collar
  const shoulderPoints = [
    new THREE.Vector2(0.57, 1.12),
    new THREE.Vector2(0.53, 1.22),
    new THREE.Vector2(0.54, 1.27),
  ];
  const shoulderGeo = new THREE.LatheGeometry(shoulderPoints, 48);
  smoothLatheSeamNormals(shoulderGeo, 48, shoulderPoints.length);
  disposables.push(shoulderGeo);
  const shoulder = new THREE.Mesh(shoulderGeo, brushedAluminumMat);
  root.add(shoulder);

  // 3. Rolled Top Chine Rim
  const topRimGeo = new THREE.TorusGeometry(0.545, 0.028, 14, 48);
  topRimGeo.rotateX(Math.PI / 2);
  disposables.push(topRimGeo);
  const topRim = new THREE.Mesh(topRimGeo, satinRimMat);
  topRim.position.y = 1.28;
  root.add(topRim);

  // 4. Recessed Lid Plate with Score Groove (ordered outer -> center so normals point +Y upward)
  const lidPoints = [
    new THREE.Vector2(0.535, 1.265),
    new THREE.Vector2(0.46, 1.225),
    new THREE.Vector2(0.36, 1.205),
    new THREE.Vector2(0.32, 1.215),
    new THREE.Vector2(0.0, 1.215),
  ];
  const lidGeo = new THREE.LatheGeometry(lidPoints, 48);
  smoothLatheSeamNormals(lidGeo, 48, lidPoints.length);
  disposables.push(lidGeo);
  const lidPlate = new THREE.Mesh(lidGeo, matteLidMat);
  root.add(lidPlate);

  // 5. Beveled Pull-Tab
  const tabShape = new THREE.Shape();
  tabShape.moveTo(-0.08, -0.22);
  tabShape.quadraticCurveTo(-0.1, 0.12, -0.06, 0.24);
  tabShape.quadraticCurveTo(0, 0.28, 0.06, 0.24);
  tabShape.quadraticCurveTo(0.1, 0.12, 0.08, -0.22);
  tabShape.quadraticCurveTo(0, -0.26, -0.08, -0.22);

  const tabHole = new THREE.Path();
  tabHole.absellipse(0, 0.11, 0.045, 0.068, 0, Math.PI * 2, true, 0);
  tabShape.holes.push(tabHole);

  const tabGeo = new THREE.ExtrudeGeometry(tabShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  tabGeo.rotateX(-Math.PI / 2);
  disposables.push(tabGeo);

  const pullTab = new THREE.Mesh(tabGeo, satinRimMat);
  pullTab.position.set(0, 1.23, -0.06);
  root.add(pullTab);

  // 6. Center Pull-Tab Rivet
  const rivetGeo = new THREE.CylinderGeometry(0.036, 0.042, 0.032, 20);
  disposables.push(rivetGeo);
  const rivet = new THREE.Mesh(rivetGeo, satinRimMat);
  rivet.position.set(0, 1.238, -0.02);
  root.add(rivet);

  // 7. Bottom Aluminum Chime & Concave Punt
  const bottomPoints = [
    new THREE.Vector2(0.0, -1.16),
    new THREE.Vector2(0.32, -1.21),
    new THREE.Vector2(0.49, -1.28),
    new THREE.Vector2(0.54, -1.25),
    new THREE.Vector2(0.56, -1.16),
  ];
  const bottomGeo = new THREE.LatheGeometry(bottomPoints, 48);
  smoothLatheSeamNormals(bottomGeo, 48, bottomPoints.length);
  disposables.push(bottomGeo);
  const bottomChime = new THREE.Mesh(bottomGeo, brushedAluminumMat);
  root.add(bottomChime);

  // 8. Instanced Condensation Water Droplets
  const dropletGeo = new THREE.SphereGeometry(0.014, 10, 10);
  dropletGeo.scale(1, 1.32, 0.58);
  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.03,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    ior: 1.33,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 1.8,
  });
  disposables.push(dropletGeo, dropletMat);

  const dropletCount = 72;
  const droplets = new THREE.InstancedMesh(dropletGeo, dropletMat, dropletCount);
  const dummy = new THREE.Object3D();
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < dropletCount; i++) {
    const angle = rand() * Math.PI * 2;
    const y = -0.85 + rand() * 1.68;
    const r = 0.671;
    const s = 0.55 + rand() * 1.1;
    dummy.position.set(Math.sin(angle) * r, y, Math.cos(angle) * r);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    droplets.setMatrixAt(i, dummy.matrix);
  }
  droplets.instanceMatrix.needsUpdate = true;
  droplets.computeBoundingSphere();
  root.add(droplets);

  const setExplodedAmount = (t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    pullTab.position.y = 1.23 + clamped * 0.75;
    rivet.position.y = 1.238 + clamped * 0.52;
    topRim.position.y = 1.28 + clamped * 0.38;
    lidPlate.position.y = clamped * 0.28;
    shoulder.position.y = clamped * 0.14;
    bottomChime.position.y = -clamped * 0.34;
  };

  return {
    root,
    bodyMesh,
    bodyMaterial,
    parts: {
      body: bodyMesh,
      shoulder,
      topRim,
      lidPlate,
      pullTab,
      rivet,
      bottomChime,
      droplets,
    },
    setExplodedAmount,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export interface CoffeeCanRig {
  root: THREE.Group;
  bodyMesh: THREE.Mesh;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  pullTab: THREE.Mesh;
  setExplodedAmount: (t: number) => void;
  dispose: () => void;
}

/**
 * Builds a sleek slim 300ml aluminum can rig for Paper Boat Zero — Sparkling Coffee
 * (Dark Roast): satin-matte espresso sleeve, brushed silver 202 top lid with scored
 * drinking oval, dark opening shadow, beveled stay-on pull tab, rivet, bottom chime,
 * and fine chilled condensation droplets.
 */
export function createCoffeeCanRig(
  labelTex: THREE.Texture,
  condensationMaps: { bumpMap: THREE.Texture; roughnessMap: THREE.Texture },
  isSoftwareGl: boolean,
  finish: 'matte' | 'metallic' = 'matte'
): CoffeeCanRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Sleek slim 300ml cylinder (narrower & taller than the 350ml Diet Soda cans)
  const bodyPoints = [
    new THREE.Vector2(0.47, -1.3),
    new THREE.Vector2(0.55, -1.19),
    new THREE.Vector2(0.558, -1.1),
    new THREE.Vector2(0.558, 1.06),
    new THREE.Vector2(0.542, 1.15),
    new THREE.Vector2(0.482, 1.25),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPoints, 56, -Math.PI, Math.PI * 2);
  const posAttr = bodyGeo.attributes.position;
  const uvAttr = bodyGeo.attributes.uv;
  const minY = -1.3;
  const maxY = 1.25;
  for (let i = 0; i < posAttr.count; i++) {
    uvAttr.setY(i, (posAttr.getY(i) - minY) / (maxY - minY));
  }
  uvAttr.needsUpdate = true;
  smoothLatheSeamNormals(bodyGeo, 56, bodyPoints.length);
  disposables.push(bodyGeo);

  // Satin-matte dark espresso wrap for Paper Boat Coffee, vibrant metallic aluminum for Campa cans
  const isMetallic = finish === 'metallic';
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: labelTex,
    bumpMap: condensationMaps.bumpMap,
    bumpScale: isMetallic ? 0.0055 : 0.0035,
    roughness: isMetallic ? 0.42 : 0.88,
    metalness: isMetallic ? 0.24 : 0.05,
    clearcoat: isMetallic ? 0.22 : 0.06,
    clearcoatRoughness: isMetallic ? 0.34 : 0.68,
    envMapIntensity: isMetallic ? 0.58 : 0.48,
  });
  disposables.push(bodyMaterial);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMaterial);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = !isSoftwareGl;
  root.add(bodyMesh);

  const brushedAluminumMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ec,
    metalness: 0.94,
    roughness: 0.22,
    envMapIntensity: 1.4,
  });
  const satinRimMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fa,
    metalness: 0.96,
    roughness: 0.1,
    envMapIntensity: 1.55,
  });
  const matteLidMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.84,
    roughness: 0.34,
    envMapIntensity: 1.15,
    side: THREE.DoubleSide,
  });
  const apertureShadowMat = new THREE.MeshStandardMaterial({
    color: 0x1a0e08,
    metalness: 0.2,
    roughness: 0.45,
  });
  disposables.push(brushedAluminumMat, satinRimMat, matteLidMat, apertureShadowMat);

  // 2. Tapered silver 202 neck collar
  const shoulderPoints = [
    new THREE.Vector2(0.482, 1.25),
    new THREE.Vector2(0.448, 1.34),
    new THREE.Vector2(0.458, 1.39),
  ];
  const shoulderGeo = new THREE.LatheGeometry(shoulderPoints, 48);
  smoothLatheSeamNormals(shoulderGeo, 48, shoulderPoints.length);
  disposables.push(shoulderGeo);
  const shoulder = new THREE.Mesh(shoulderGeo, brushedAluminumMat);
  root.add(shoulder);

  // 3. Rolled top chine rim
  const topRimGeo = new THREE.TorusGeometry(0.462, 0.025, 14, 48);
  topRimGeo.rotateX(Math.PI / 2);
  disposables.push(topRimGeo);
  const topRim = new THREE.Mesh(topRimGeo, satinRimMat);
  topRim.position.y = 1.4;
  root.add(topRim);

  // 4. Recessed aluminum top lid plate + scored drinking aperture oval
  const lidPoints = [
    new THREE.Vector2(0.452, 1.388),
    new THREE.Vector2(0.39, 1.348),
    new THREE.Vector2(0.31, 1.33),
    new THREE.Vector2(0.27, 1.338),
    new THREE.Vector2(0.0, 1.338),
  ];
  const lidGeo = new THREE.LatheGeometry(lidPoints, 48);
  smoothLatheSeamNormals(lidGeo, 48, lidPoints.length);
  disposables.push(lidGeo);
  const lidGroup = new THREE.Group();
  const lidPlate = new THREE.Mesh(lidGeo, matteLidMat);
  lidGroup.add(lidPlate);

  // Dark subtle scored drinking oval matching the video close-up lid angle
  const apertureGeo = new THREE.CircleGeometry(0.11, 24);
  apertureGeo.scale(0.84, 1.18, 1);
  apertureGeo.rotateX(-Math.PI / 2);
  disposables.push(apertureGeo);
  const apertureOval = new THREE.Mesh(apertureGeo, apertureShadowMat);
  apertureOval.position.set(0, 1.342, 0.14);
  lidGroup.add(apertureOval);

  const scoreRingGeo = new THREE.TorusGeometry(0.118, 0.008, 8, 28);
  scoreRingGeo.scale(0.86, 1.2, 1);
  scoreRingGeo.rotateX(Math.PI / 2);
  disposables.push(scoreRingGeo);
  const scoreRing = new THREE.Mesh(scoreRingGeo, satinRimMat);
  scoreRing.position.set(0, 1.344, 0.14);
  lidGroup.add(scoreRing);
  root.add(lidGroup);

  // 5. Beveled stay-on pull tab
  const tabShape = new THREE.Shape();
  tabShape.moveTo(-0.068, -0.19);
  tabShape.quadraticCurveTo(-0.088, 0.1, -0.052, 0.21);
  tabShape.quadraticCurveTo(0, 0.245, 0.052, 0.21);
  tabShape.quadraticCurveTo(0.088, 0.1, 0.068, -0.19);
  tabShape.quadraticCurveTo(0, -0.225, -0.068, -0.19);

  const tabHole = new THREE.Path();
  tabHole.absellipse(0, 0.095, 0.038, 0.058, 0, Math.PI * 2, true, 0);
  tabShape.holes.push(tabHole);

  const tabGeo = new THREE.ExtrudeGeometry(tabShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  tabGeo.rotateX(-Math.PI / 2);
  disposables.push(tabGeo);

  const pullTab = new THREE.Mesh(tabGeo, satinRimMat);
  pullTab.position.set(0, 1.352, -0.055);
  root.add(pullTab);

  // 6. Center rivet
  const rivetGeo = new THREE.CylinderGeometry(0.031, 0.037, 0.028, 20);
  disposables.push(rivetGeo);
  const rivet = new THREE.Mesh(rivetGeo, satinRimMat);
  rivet.position.set(0, 1.36, -0.018);
  root.add(rivet);

  // 7. Bottom aluminum chime & concave punt
  const bottomPoints = [
    new THREE.Vector2(0.0, -1.3),
    new THREE.Vector2(0.28, -1.35),
    new THREE.Vector2(0.415, -1.42),
    new THREE.Vector2(0.455, -1.39),
    new THREE.Vector2(0.47, -1.3),
  ];
  const bottomGeo = new THREE.LatheGeometry(bottomPoints, 48);
  smoothLatheSeamNormals(bottomGeo, 48, bottomPoints.length);
  disposables.push(bottomGeo);
  const bottomChime = new THREE.Mesh(bottomGeo, brushedAluminumMat);
  root.add(bottomChime);

  // 8. Fine subtle chilled condensation micro-droplets (kept delicate so label stays crisp)
  const dropletGeo = new THREE.SphereGeometry(0.0095, 10, 10);
  dropletGeo.scale(1, 1.24, 0.52);
  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.04,
    clearcoat: 0.85,
    clearcoatRoughness: 0.06,
    ior: 1.33,
    transparent: true,
    opacity: 0.42,
    envMapIntensity: 1.15,
  });
  disposables.push(dropletGeo, dropletMat);

  const dropletCount = 42;
  const droplets = new THREE.InstancedMesh(dropletGeo, dropletMat, dropletCount);
  const dummy = new THREE.Object3D();
  let seed = 8219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < dropletCount; i++) {
    const angle = rand() * Math.PI * 2;
    const y = -0.98 + rand() * 1.92;
    const r = 0.559;
    const s = 0.55 + rand() * 0.95;
    dummy.position.set(Math.sin(angle) * r, y, Math.cos(angle) * r);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    droplets.setMatrixAt(i, dummy.matrix);
  }
  droplets.instanceMatrix.needsUpdate = true;
  droplets.computeBoundingSphere();
  root.add(droplets);

  const setExplodedAmount = (t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    pullTab.position.y = 1.352 + clamped * 0.76;
    rivet.position.y = 1.36 + clamped * 0.56;
    topRim.position.y = 1.4 + clamped * 0.42;
    lidGroup.position.y = clamped * 0.3;
    shoulder.position.y = clamped * 0.16;
    bottomChime.position.y = -clamped * 0.34;
  };

  return {
    root,
    bodyMesh,
    bodyMaterial,
    pullTab,
    setExplodedAmount,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export interface CampaBottleRig {
  root: THREE.Group;
  labelMesh: THREE.Mesh;
  setExplodedAmount: (t: number) => void;
  updateLiquid: (dt: number, elapsedSec: number, impulseX?: number, impulseZ?: number) => void;
  dispose: () => void;
}

export interface BottleProfilePoint {
  r: number;
  y: number;
}

export const CAMPA_BOTTLE_PET_CONTROL_POINTS: ReadonlyArray<BottleProfilePoint> = [
  { r: 0.0, y: -1.43 },
  { r: 0.24, y: -1.52 },
  { r: 0.385, y: -1.44 },
  { r: 0.425, y: -1.2 },
  { r: 0.405, y: -0.98 },
  { r: 0.355, y: -0.74 },
  { r: 0.428, y: -0.39 },
  { r: 0.444, y: 0.38 },
  { r: 0.436, y: 0.68 },
  { r: 0.388, y: 0.92 },
  { r: 0.245, y: 1.18 },
  { r: 0.195, y: 1.32 },
  { r: 0.238, y: 1.335 },
  { r: 0.195, y: 1.355 },
  { r: 0.195, y: 1.44 },
];

export const CAMPA_BOTTLE_LABEL_POINTS: ReadonlyArray<BottleProfilePoint> = [
  { r: 0.431, y: -0.37 },
  { r: 0.445, y: -0.18 },
  { r: 0.447, y: 0.18 },
  { r: 0.444, y: 0.39 },
];

export const CAMPA_BOTTLE_MODEL_SPEC = {
  physicalHeightM: 0.2,
  petControlPoints: CAMPA_BOTTLE_PET_CONTROL_POINTS,
  labelPoints: CAMPA_BOTTLE_LABEL_POINTS,
  labelEnvelope: {
    minY: CAMPA_BOTTLE_LABEL_POINTS[0].y,
    maxY: CAMPA_BOTTLE_LABEL_POINTS[CAMPA_BOTTLE_LABEL_POINTS.length - 1].y,
    maxRadius: Math.max(...CAMPA_BOTTLE_LABEL_POINTS.map((p) => p.r)),
  },
  cap: {
    tamperRingCenterY: 1.365,
    tamperRingMajorRadius: 0.216,
    tamperRingTubeRadius: 0.017,
    bodyCenterY: 1.465,
    bodyHeight: 0.19,
    topRadius: 0.214,
    bottomRadius: 0.22,
    topChamferScale: 0.965,
    knurlScaleMax: 1.02,
  },
  mouthTopLocalY:
    CAMPA_BOTTLE_PET_CONTROL_POINTS[CAMPA_BOTTLE_PET_CONTROL_POINTS.length - 1].y,
  neckRadiusLocal:
    CAMPA_BOTTLE_PET_CONTROL_POINTS[CAMPA_BOTTLE_PET_CONTROL_POINTS.length - 1].r,
} as const;

/**
 * Builds a photorealistic 200ml Campa Cola PET bottle:
 * ribbed royal-purple screw cap & tamper collar, frosted clear PET shoulder with horizontal grip ribs,
 * carbonated foam bubble meniscus, dark caramel-black cola liquid, pinched lower waist with 5-lobed petaloid feet,
 * wrap-around "CAMPA COLA · CELEBRATING 50 YEARS · MRP ₹20" sleeve, and chilled condensation droplets.
 */
export function createCampaBottleRig(
  labelTex: THREE.Texture,
  foamTex: THREE.Texture,
  foamBandTex: THREE.Texture,
  condensationMaps: { bumpMap: THREE.Texture; roughnessMap: THREE.Texture },
  isSoftwareGl: boolean
): CampaBottleRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. High-Fill Warm Reddish-Mahogany Caramel Cola Volume extended into conical collar (y = -1.46 .. +1.29)
  //    so tilted & sloshing liquid naturally rises up the lower neck side and drops on the upper side.
  const colaCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.0, -1.42),
    new THREE.Vector2(0.26, -1.46),
    new THREE.Vector2(0.4, -1.28),
    new THREE.Vector2(0.39, -1.04),
    new THREE.Vector2(0.34, -0.74),
    new THREE.Vector2(0.415, -0.4),
    new THREE.Vector2(0.432, 0.36),
    new THREE.Vector2(0.422, 0.7),
    new THREE.Vector2(0.378, 0.94),
    new THREE.Vector2(0.305, 1.07),
    new THREE.Vector2(0.238, 1.18),
    new THREE.Vector2(0.188, 1.29),
    new THREE.Vector2(0.0, 1.29),
  ]);
  const colaProfile = colaCurve.getPoints(54);
  const colaGeo = new THREE.LatheGeometry(colaProfile, 52, -Math.PI, Math.PI * 2);
  const cPos = colaGeo.attributes.position;
  const cColors = new Float32Array(cPos.count * 3);
  const cMidMahogany = new THREE.Color(0x280a04);
  const cDarkBase = new THREE.Color(0x0c0201);
  const cTmp = new THREE.Color();

  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.01) {
      const a = Math.atan2(z, x);
      let dr = 0;
      if (y > 0.4 && y < 1.02) {
        const ribEnv = Math.sin(((y - 0.4) / 0.62) * Math.PI);
        const crossA = Math.sin(a * 5 + y * 13);
        const crossB = Math.sin(a * 5 - y * 13);
        dr += (crossA + crossB) * 0.0042 * ribEnv;
      } else if (y < -0.42 && y > -1.38) {
        const swirlEnv = Math.sin(((-0.42 - y) / 0.96) * Math.PI);
        dr += Math.cos((a - (y + 0.5) * 1.25) * 5) * 0.012 * swirlEnv;
      }
      const sr = (r + dr) / r;
      cPos.setXYZ(i, x * sr, y, z * sr);
    }
    const shadowBlend = y < -1.16 ? 0.8 : Math.max(0.15, (0.85 - y) * 0.25);
    cTmp.copy(cMidMahogany).lerp(cDarkBase, Math.min(1, shadowBlend));
    cColors[i * 3] = cTmp.r;
    cColors[i * 3 + 1] = cTmp.g;
    cColors[i * 3 + 2] = cTmp.b;
  }
  colaGeo.setAttribute('color', new THREE.BufferAttribute(cColors, 3));
  smoothLatheSeamNormals(colaGeo, 52, colaProfile.length);

  const colaClipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.07);
  const colaMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.78,
    clippingPlanes: [colaClipPlane],
  });
  disposables.push(colaGeo, colaMat);
  const colaCore = new THREE.Mesh(colaGeo, colaMat);
  colaCore.castShadow = !isSoftwareGl;
  colaCore.renderOrder = 0;
  root.add(colaCore);

  // Inner bottle radius helper for the upper shoulder & conical collar (y = 0.36..1.29)
  const getColaInnerRadiusAtY = (targetY: number): number => {
    const clampedY = Math.max(0.36, Math.min(1.29, targetY));
    for (let i = 0; i < colaProfile.length - 2; i++) {
      const a = colaProfile[i];
      const b = colaProfile[i + 1];
      if (b.y >= a.y && clampedY >= a.y && clampedY <= b.y) {
        const span = b.y - a.y || 1e-4;
        const frac = Math.max(0, Math.min(1, (clampedY - a.y) / span));
        return THREE.MathUtils.lerp(a.x, b.x, frac);
      }
    }
    return 0.305;
  };

  // 2. Dynamic Gravity-Leveled + Sloshing Liquid Meniscus Disc & Effervescent Rim Foam Ring
  const radialSegs = 48;
  const meniscusVertexCount = 1 + (radialSegs + 1) * 2;
  const meniscusPositions = new Float32Array(meniscusVertexCount * 3);
  const meniscusUvs = new Float32Array(meniscusVertexCount * 2);
  const meniscusIndices: number[] = [];

  meniscusUvs[0] = 0.5;
  meniscusUvs[1] = 0.5;
  for (let i = 0; i <= radialSegs; i++) {
    const theta = (i / radialSegs) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const midIdx = 1 + i;
    const outIdx = 1 + (radialSegs + 1) + i;
    meniscusUvs[midIdx * 2] = 0.5 + 0.3 * cos;
    meniscusUvs[midIdx * 2 + 1] = 0.5 + 0.3 * sin;
    meniscusUvs[outIdx * 2] = 0.5 + 0.5 * cos;
    meniscusUvs[outIdx * 2 + 1] = 0.5 + 0.5 * sin;
  }
  for (let i = 0; i < radialSegs; i++) {
    const midA = 1 + i;
    const midB = 1 + i + 1;
    const outA = 1 + (radialSegs + 1) + i;
    const outB = 1 + (radialSegs + 1) + i + 1;
    meniscusIndices.push(0, midB, midA);
    meniscusIndices.push(midA, midB, outA);
    meniscusIndices.push(midB, outB, outA);
  }
  const foamDiscGeo = new THREE.BufferGeometry();
  foamDiscGeo.setAttribute('position', new THREE.BufferAttribute(meniscusPositions, 3));
  foamDiscGeo.setAttribute('uv', new THREE.BufferAttribute(meniscusUvs, 2));
  foamDiscGeo.setIndex(meniscusIndices);

  const foamMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: foamTex,
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
    side: THREE.DoubleSide,
  });
  const foamCollar = new THREE.Mesh(foamDiscGeo, foamMat);
  foamCollar.renderOrder = 1;

  // Dynamic 48-sector foam collar band hugging the curved PET inner wall along the moving liquid rim
  const bandVertCount = (radialSegs + 1) * 2;
  const bandPositions = new Float32Array(bandVertCount * 3);
  const bandUvs = new Float32Array(bandVertCount * 2);
  const bandIndices: number[] = [];
  for (let i = 0; i <= radialSegs; i++) {
    const u = i / radialSegs;
    const botIdx = i * 2;
    const topIdx = i * 2 + 1;
    bandUvs[botIdx * 2] = u;
    bandUvs[botIdx * 2 + 1] = 0;
    bandUvs[topIdx * 2] = u;
    bandUvs[topIdx * 2 + 1] = 1;
  }
  for (let i = 0; i < radialSegs; i++) {
    const b0 = i * 2;
    const t0 = i * 2 + 1;
    const b1 = (i + 1) * 2;
    const t1 = (i + 1) * 2 + 1;
    bandIndices.push(b0, b1, t0);
    bandIndices.push(b1, t1, t0);
  }
  const foamBandGeo = new THREE.BufferGeometry();
  foamBandGeo.setAttribute('position', new THREE.BufferAttribute(bandPositions, 3));
  foamBandGeo.setAttribute('uv', new THREE.BufferAttribute(bandUvs, 2));
  foamBandGeo.setIndex(bandIndices);

  const foamBandMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: foamBandTex,
    roughness: 0.35,
    metalness: 0.04,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const foamBand = new THREE.Mesh(foamBandGeo, foamBandMat);
  foamBand.renderOrder = 2;

  disposables.push(foamDiscGeo, foamMat, foamBandGeo, foamBandMat);
  root.add(foamCollar, foamBand);

  // 3. Sculpted Chilled Clear PET Bottle Shell with Criss-Cross Embossed Shoulder & Diagonal Lower S-Flutes
  const petCurve = new THREE.SplineCurve(
    CAMPA_BOTTLE_MODEL_SPEC.petControlPoints.map((pt) => new THREE.Vector2(pt.r, pt.y))
  );
  const petProfile = petCurve.getPoints(68);
  const petGeo = new THREE.LatheGeometry(petProfile, 60, -Math.PI, Math.PI * 2);
  const pPos = petGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const x = pPos.getX(i);
    const y = pPos.getY(i);
    const z = pPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.01) continue;
    const angle = Math.atan2(z, x);

    let dr = 0;
    let dy = 0;
    // Authentic diamond criss-cross embossed PET ribs on upper shoulder (y = 0.40..1.04)
    if (y > 0.4 && y < 1.04) {
      const ribEnv = Math.sin(((y - 0.4) / 0.64) * Math.PI);
      const waveA = Math.sin(angle * 5 + y * 13);
      const waveB = Math.sin(angle * 5 - y * 13);
      const stepHoriz = Math.sin((y - 0.4) * 32) * 0.004;
      dr += ((waveA + waveB) * 0.0065 + stepHoriz) * ribEnv;
    }
    // Deep swirling 5-groove diagonal lower waist channels (y = -0.42..-1.38)
    if (y < -0.42 && y > -1.38) {
      const swirlEnv = Math.sin(((-0.42 - y) / 0.96) * Math.PI);
      dr += Math.cos((angle - (y + 0.5) * 1.25) * 5) * 0.017 * swirlEnv;
    }
    // 5-lobe petaloid feet at bottom (y < -1.12)
    if (y < -1.12) {
      const baseBlend = Math.min(1, (-1.12 - y) / 0.4);
      const lobe = Math.cos(angle * 5);
      dr += lobe * 0.022 * baseBlend;
      dy = -Math.max(0, -lobe) * 0.032 * baseBlend;
    }
    const scaleR = (r + dr) / r;
    pPos.setXYZ(i, x * scaleR, Math.max(-1.52, y + dy), z * scaleR);
  }
  smoothLatheSeamNormals(petGeo, 60, petProfile.length);

  const petShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    bumpMap: condensationMaps.bumpMap,
    bumpScale: 0.006,
    roughnessMap: condensationMaps.roughnessMap,
    roughness: 0.03,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    envMapIntensity: 2.8,
  });

  disposables.push(petGeo, petShellMat);
  const petShell = new THREE.Mesh(petGeo, petShellMat);
  petShell.renderOrder = 3;
  root.add(petShell);

  // 4. Wrap-Around Royal Purple CAMPA COLA Label Sleeve (y = -0.37 .. +0.39)
  const labelPoints = CAMPA_BOTTLE_MODEL_SPEC.labelPoints.map(
    (pt) => new THREE.Vector2(pt.r, pt.y)
  );
  const { minY: labelMinY, maxY: labelMaxY } = CAMPA_BOTTLE_MODEL_SPEC.labelEnvelope;
  const labelGeo = new THREE.LatheGeometry(labelPoints, 60, -Math.PI, Math.PI * 2);
  const lPos = labelGeo.attributes.position;
  const lUv = labelGeo.attributes.uv;
  for (let i = 0; i < lPos.count; i++) {
    lUv.setY(i, (lPos.getY(i) - labelMinY) / (labelMaxY - labelMinY));
  }
  lUv.needsUpdate = true;
  smoothLatheSeamNormals(labelGeo, 60, labelPoints.length);

  const labelMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: labelTex,
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.22,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.65,
  });
  disposables.push(labelGeo, labelMat);
  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.castShadow = !isSoftwareGl;
  labelMesh.renderOrder = 1;
  root.add(labelMesh);

  // 5. Fine-Ribbed Indigo-Violet Screw Cap & Tamper Collar (y = 1.35 .. 1.56)
  const capMat = new THREE.MeshPhysicalMaterial({
    color: 0x462a94,
    roughness: 0.32,
    metalness: 0.04,
    clearcoat: 0.48,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.0,
  });
  const capSpec = CAMPA_BOTTLE_MODEL_SPEC.cap;
  const capGeo = new THREE.CylinderGeometry(
    capSpec.topRadius,
    capSpec.bottomRadius,
    capSpec.bodyHeight,
    64,
    2,
    false
  );
  const capPos = capGeo.attributes.position;
  for (let i = 0; i < capPos.count; i++) {
    const x = capPos.getX(i);
    const y = capPos.getY(i);
    const z = capPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.185) {
      const a = Math.atan2(z, x);
      const ribZone = y > -0.075 && y < 0.075 ? 1 : 0.25;
      const knurl = 1 + Math.cos(a * 54) * (capSpec.knurlScaleMax - 1) * ribZone;
      const chamfer = y > 0.075 ? capSpec.topChamferScale : 1;
      capPos.setXYZ(i, x * knurl * chamfer, y, z * knurl * chamfer);
    }
  }
  capGeo.computeVertexNormals();

  const tamperRingGeo = new THREE.TorusGeometry(
    capSpec.tamperRingMajorRadius,
    capSpec.tamperRingTubeRadius,
    10,
    44
  );
  tamperRingGeo.rotateX(Math.PI / 2);
  disposables.push(capMat, capGeo, tamperRingGeo);

  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.y = capSpec.bodyCenterY;
  capMesh.castShadow = !isSoftwareGl;
  const tamperRing = new THREE.Mesh(tamperRingGeo, capMat);
  tamperRing.position.y = capSpec.tamperRingCenterY;
  root.add(capMesh, tamperRing);

  // 6. Crisp Chilled Condensation Water Droplets hugging PET shoulder, lower waist & label edge
  const getPetRadiusAtY = (targetY: number): number => {
    for (let i = 0; i < petProfile.length - 1; i++) {
      const a = petProfile[i];
      const b = petProfile[i + 1];
      if ((targetY >= a.y && targetY <= b.y) || (targetY <= a.y && targetY >= b.y)) {
        const span = b.y - a.y || 1e-4;
        const frac = Math.max(0, Math.min(1, (targetY - a.y) / span));
        return THREE.MathUtils.lerp(a.x, b.x, frac);
      }
    }
    return 0.42;
  };

  const dropletGeo = new THREE.SphereGeometry(0.0075, 8, 8);
  dropletGeo.scale(1, 1.35, 0.45);
  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.02,
    metalness: 0.14,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    envMapIntensity: 2.1,
  });
  disposables.push(dropletGeo, dropletMat);
  const dropletCount = 76;
  const droplets = new THREE.InstancedMesh(dropletGeo, dropletMat, dropletCount);
  const dummy = new THREE.Object3D();
  let seed = 7771;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < dropletCount; i++) {
    const a = rand() * Math.PI * 2;
    const upper = rand() > 0.48;
    const y = upper ? 0.41 + rand() * 0.62 : -1.16 + rand() * 0.72;
    const baseR = getPetRadiusAtY(y) + 0.001;
    dummy.position.set(Math.sin(a) * baseR, y, Math.cos(a) * baseR);
    dummy.rotation.set(0, a, 0);
    dummy.scale.setScalar(0.55 + rand() * 0.95);
    dummy.updateMatrix();
    droplets.setMatrixAt(i, dummy.matrix);
  }
  droplets.instanceMatrix.needsUpdate = true;
  droplets.renderOrder = 4;
  root.add(droplets);

  let explodedOffsetY = 0;
  const setExplodedAmount = (t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    capMesh.position.y = capSpec.bodyCenterY + clamped * 0.78;
    tamperRing.position.y = capSpec.tamperRingCenterY + clamped * 0.5;
    petShell.position.y = clamped * 0.24;
    labelMesh.scale.set(1 + clamped * 0.14, 1, 1 + clamped * 0.14);
    explodedOffsetY = -clamped * 0.18;
    colaCore.position.y = explodedOffsetY;
    foamCollar.position.y = explodedOffsetY;
    foamBand.position.y = explodedOffsetY;
  };

  // Scratch objects & state for zero-GC liquid slosh simulation
  const sloshState: LiquidSloshState = { slopeX: 0, slopeZ: 0, velX: 0, velZ: 0 };
  let liquidInitialized = false;
  const _wPos = new THREE.Vector3();
  const _wQuat = new THREE.Quaternion();
  const _wScale = new THREE.Vector3();
  const _invQuat = new THREE.Quaternion();
  const _localUp = new THREE.Vector3();
  const _worldDownNormal = new THREE.Vector3();
  const _worldSurfacePoint = new THREE.Vector3();

  const _localAccel = new THREE.Vector3();

  const updateLiquid = (
    dt: number,
    elapsedSec: number,
    impulseX: number = 0,
    impulseZ: number = 0
  ) => {
    root.updateWorldMatrix(true, false);
    root.matrixWorld.decompose(_wPos, _wQuat, _wScale);
    _invQuat.copy(_wQuat).invert();
    _localUp.set(0, 1, 0).applyQuaternion(_invQuat);
    _localAccel.set(impulseX, 0, impulseZ).applyQuaternion(_invQuat);

    const safeUpY = Math.max(0.35, _localUp.y);
    const targetSlopeX = THREE.MathUtils.clamp(_localUp.x / safeUpY, -1.1, 1.1);
    const targetSlopeZ = THREE.MathUtils.clamp(_localUp.z / safeUpY, -1.1, 1.1);

    if (!liquidInitialized) {
      sloshState.slopeX = targetSlopeX;
      sloshState.slopeZ = targetSlopeZ;
      liquidInitialized = true;
    } else {
      stepLiquidSlosh(sloshState, targetSlopeX, targetSlopeZ, dt, _localAccel.x, _localAccel.z);
    }

    const sx = sloshState.slopeX;
    const sz = sloshState.slopeZ;
    const tiltSq = Math.min(1, sx * sx + sz * sz);
    const y0 = 1.07 - 0.026 * tiltSq;

    const sloshEnergy = Math.min(1.2, (Math.abs(sloshState.velX) + Math.abs(sloshState.velZ)) * 0.24);
    const rippleAmp = 0.002 + sloshEnergy * 0.026;

    const discPosAttr = foamDiscGeo.attributes.position as THREE.BufferAttribute;
    const bandPosAttr = foamBandGeo.attributes.position as THREE.BufferAttribute;

    discPosAttr.setXYZ(0, 0, y0 + Math.sin(elapsedSec * 8.2) * rippleAmp * 0.45, 0);

    for (let i = 0; i <= radialSegs; i++) {
      const theta = (i / radialSegs) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      let edgeY = y0;
      let r = getColaInnerRadiusAtY(edgeY);
      for (let iter = 0; iter < 3; iter++) {
        edgeY = y0 - (sx * cos + sz * sin) * r;
        edgeY = THREE.MathUtils.clamp(edgeY, 0.48, 1.28);
        r = getColaInnerRadiusAtY(edgeY);
      }

      const wave =
        (Math.sin(theta * 2 - elapsedSec * 9.0) + 0.45 * Math.cos(theta * 3 + elapsedSec * 13.0)) *
        rippleAmp;
      const clampedEdgeY = THREE.MathUtils.clamp(edgeY + wave, 0.48, 1.28);
      const rEdge = getColaInnerRadiusAtY(clampedEdgeY);

      const midY = THREE.MathUtils.lerp(y0, clampedEdgeY, 0.58) - wave * 0.4;
      const midR = rEdge * 0.58;

      discPosAttr.setXYZ(1 + i, midR * cos, midY, midR * sin);
      discPosAttr.setXYZ(1 + (radialSegs + 1) + i, rEdge * 0.996 * cos, clampedEdgeY, rEdge * 0.996 * sin);

      const bandBotR = rEdge * 1.003;
      const bandTopY = Math.min(1.29, clampedEdgeY + 0.044 + sloshEnergy * 0.018);
      const bandTopR = getColaInnerRadiusAtY(bandTopY) * 1.003;
      bandPosAttr.setXYZ(i * 2, bandBotR * cos, clampedEdgeY - 0.004, bandBotR * sin);
      bandPosAttr.setXYZ(i * 2 + 1, bandTopR * cos, bandTopY, bandTopR * sin);
    }

    discPosAttr.needsUpdate = true;
    bandPosAttr.needsUpdate = true;
    foamDiscGeo.computeVertexNormals();
    foamBandGeo.computeVertexNormals();

    _worldDownNormal.set(-sx, -1, -sz).normalize().applyQuaternion(_wQuat);
    _worldSurfacePoint.set(0, y0 + explodedOffsetY, 0).applyMatrix4(root.matrixWorld);
    colaClipPlane.setFromNormalAndCoplanarPoint(_worldDownNormal, _worldSurfacePoint);
  };

  // Initialize liquid geometry upright on construction
  updateLiquid(0, 0);

  return {
    root,
    labelMesh,
    setExplodedAmount,
    updateLiquid,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export interface BiriyaniHandiRig {
  root: THREE.Group;
  setExplodedAmount: (t: number) => void;
  setTableModeAmount: (t: number) => void;
  updateSteam: (elapsedSec: number) => void;
  dispose: () => void;
}

const _steamDummy = new THREE.Object3D();

/**
 * Evaluates the organic steamed dum-biriyani mound height at (x, z) so rice geometry,
 * 3D grains, birista, cashews, and herbs sit flush with zero floating gaps.
 */
function getBiriyaniMoundY(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const maxR = 0.99;
  const t = Math.min(1, r / maxR);
  // Generous overflowing dome rising cleanly from the wide copper kadai rim (y ≈ 0.07) to peak (y ≈ 0.41)
  const dome = 0.41 - Math.pow(t, 1.85) * 0.34;
  const falloff = Math.max(0, 1 - t * t);
  const lump =
    (Math.sin(x * 6.2 + 0.5) * Math.cos(z * 5.8 - 0.3) * 0.022 +
      Math.sin((x + z) * 11.4) * 0.011 +
      Math.cos((x - z) * 15.8) * 0.005) *
    falloff;
  return dome + lump;
}

/**
 * Builds a sculpted, planar-UV-mapped biriyani rice mound (zero radial center pinch)
 * with subtle vertex-color rim ambient occlusion inside the wide hammered copper kadai.
 */
function createRiceMoundGeometry(): THREE.BufferGeometry {
  const rings = 36;
  const segs = 60;
  const maxR = 0.99;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const pushVertex = (x: number, y: number, z: number, ao: number) => {
    positions.push(x, y, z);
    uvs.push(0.5 + x / (maxR * 2.02), 0.5 - z / (maxR * 2.02));
    colors.push(ao, ao * 0.98, ao * 0.94);
  };

  // Center peak vertex (index 0)
  pushVertex(0, getBiriyaniMoundY(0, 0), 0, 1.0);

  // Concentric sculpted rings out to maxR
  for (let ri = 1; ri <= rings; ri++) {
    const r = (ri / rings) * maxR;
    const ao = ri / rings > 0.78 ? 1.0 - ((ri / rings - 0.78) / 0.22) * 0.36 : 1.0;
    for (let si = 0; si <= segs; si++) {
      const theta = (si / segs) * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      pushVertex(x, getBiriyaniMoundY(x, z), z, ao);
    }
  }

  // Center fan triangles (top dome)
  const ringStride = segs + 1;
  for (let si = 0; si < segs; si++) {
    indices.push(0, 1 + si + 1, 1 + si);
  }

  // Concentric quad strips (top dome)
  for (let ri = 1; ri < rings; ri++) {
    const r0 = 1 + (ri - 1) * ringStride;
    const r1 = 1 + ri * ringStride;
    for (let si = 0; si < segs; si++) {
      const a = r0 + si;
      const b = r0 + si + 1;
      const c = r1 + si;
      const d = r1 + si + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  // Softly rounded cylindrical-UV lower pillow + tucked underside so exploding the rice layer
  // reveals a solid, grain-textured bed of basmati rice with zero stretched vertical UV stripes.
  const sideBands: ReadonlyArray<{ rScale: number; y: number; v: number; ao: number }> = [
    { rScale: 1.0, y: 0.072, v: 0.14, ao: 0.72 },
    { rScale: 0.992, y: 0.025, v: 0.24, ao: 0.68 },
    { rScale: 0.945, y: -0.028, v: 0.36, ao: 0.6 },
    { rScale: 0.84, y: -0.075, v: 0.48, ao: 0.5 },
    { rScale: 0.64, y: -0.105, v: 0.62, ao: 0.42 },
  ];
  const sideStart = positions.length / 3;
  for (let bi = 0; bi < sideBands.length; bi++) {
    const band = sideBands[bi];
    const r = maxR * band.rScale;
    for (let si = 0; si <= segs; si++) {
      const uFrac = si / segs;
      const theta = uFrac * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      // Gentle organic height undulation along top seam matching dome edge
      const seamLump =
        bi === 0
          ? getBiriyaniMoundY(Math.cos(theta) * maxR, Math.sin(theta) * maxR) - band.y
          : Math.sin(theta * 5.0 + bi) * 0.004;
      positions.push(x, band.y + seamLump, z);
      // Cylindrical wrap UV tiled seamlessly across rice texture (zero vertical pixel smear)
      uvs.push(uFrac * 2.5, band.v);
      colors.push(band.ao, band.ao * 0.96, band.ao * 0.9);
    }
  }

  for (let bi = 0; bi < sideBands.length - 1; bi++) {
    const r0 = sideStart + bi * ringStride;
    const r1 = sideStart + (bi + 1) * ringStride;
    for (let si = 0; si < segs; si++) {
      const a = r0 + si;
      const b = r0 + si + 1;
      const c = r1 + si;
      const d = r1 + si + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  // Close bottom cap cleanly
  const bottomCenterIdx = positions.length / 3;
  positions.push(0, -0.115, 0);
  uvs.push(0.5, 0.5);
  colors.push(0.36, 0.34, 0.31);
  const lastBandStart = sideStart + (sideBands.length - 1) * ringStride;
  for (let si = 0; si < segs; si++) {
    indices.push(bottomCenterIdx, lastBandStart + si, lastBandStart + si + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a flaky, curled, crinkled caramelized onion sliver (Birista) geometry.
 */
function createCrispyBiristaGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.115, 0.02, 10, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / 0.0575; // -1..1 along length
    const v = pos.getY(i) / 0.01; // -1..1 across width
    const taper = Math.max(0.1, Math.cos(u * Math.PI * 0.48));
    const arcAngle = u * 1.24;
    const radius = 0.044 + v * 0.0085 * taper;
    const x = Math.sin(arcAngle) * radius;
    const z = (Math.cos(arcAngle) - 0.68) * radius;
    const crinkleY =
      Math.sin(u * 10.5) * 0.0055 + v * 0.004 * Math.cos(u * 4.4) + (1 - taper) * 0.006;
    pos.setXYZ(i, x, crinkleY, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a plump, kidney-curved toasted split cashew (Kaju) with roasted edge vertex colors.
 */
function createCashewGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.036, 16, 12);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cLight = new THREE.Color(0xfef3d4);
  const cGold = new THREE.Color(0xdfa14e);
  const cRoast = new THREE.Color(0x8c3a14);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ox = pos.getX(i) / 0.036; // -1..1
    const oy = pos.getY(i) / 0.036; // -1..1
    const oz = pos.getZ(i) / 0.036; // -1..1

    const u = ox * 1.28;
    const pinch = 0.86 + 0.22 * Math.sin(Math.abs(ox) * Math.PI);
    const arc = 0.042;
    const theta = u * 1.18;
    const rad = arc + oz * 0.017 * pinch;
    const x = Math.sin(theta) * rad;
    const z = (Math.cos(theta) - 0.64) * rad;
    const y = (oy < 0 ? oy * 0.45 : oy * 0.82) * 0.019 * pinch;
    pos.setXYZ(i, x, y, z);

    const roastFactor = Math.max(0, Math.min(1, Math.abs(ox) * 0.52 + Math.max(0, oz) * 0.48));
    if (roastFactor < 0.62) {
      tmp.copy(cLight).lerp(cGold, roastFactor / 0.62);
    } else {
      tmp.copy(cGold).lerp(cRoast, (roastFactor - 0.62) / 0.38);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a serrated, crinkled, arched botanical mint leaf geometry.
 */
function createSerratedMintLeafGeometry(width: number = 0.145, length: number = 0.265): THREE.BufferGeometry {
  const segX = 8;
  const segY = 14;
  const geo = new THREE.PlaneGeometry(width, length, segX, segY);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (width * 0.5);
    const v = Math.max(0, Math.min(1, (pos.getY(i) + length * 0.5) / length));
    const serration = 1 + Math.abs(u) * Math.sin(v * Math.PI * 11) * 0.10;
    // Fuller rounded ovate mint leaf silhouette (less pointy triangle) matching reference photo
    const profile = Math.pow(Math.sin(Math.pow(v, 0.52) * Math.PI), 0.72) * serration;
    const x = u * (width * 0.58) * profile;
    const y = v * length;
    const archZ =
      Math.sin(v * Math.PI) * (length * 0.15) -
      v * v * (length * 0.11) +
      Math.sin(v * Math.PI * 6) * 0.004 * Math.abs(u);
    const midribFold = Math.abs(u) * (width * 0.18) * profile;
    pos.setXYZ(i, x, y, archZ + midribFold);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Restored helper for the Kolkata Bengali platter drumstick (keeps createBengaliPlatterRig unchanged).
 */
function createChickenLegGeometry(): THREE.BufferGeometry {
  const segY = 34;
  const segPhi = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color(0xffffff);
  const cChar = new THREE.Color(0x2a0f06);
  const tmp = new THREE.Color();

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const y = v * 0.54;
    let r = 0;
    if (iy === 0 || iy === segY) {
      r = 0.002;
    } else if (v < 0.55) {
      const k = v / 0.55;
      r = 0.142 * Math.sin(Math.pow(k, 0.72) * Math.PI * 0.68);
    } else {
      const k = (v - 0.55) / 0.45;
      r = 0.044 + 0.076 * Math.pow(Math.cos(k * Math.PI * 0.5), 1.35);
    }

    for (let ip = 0; ip <= segPhi; ip++) {
      const u = ip / segPhi;
      const phi = u * Math.PI * 2;
      const lobe = 1 + 0.08 * Math.sin(phi * 2 + v * 3.5) + 0.04 * Math.cos(phi * 3 - v * 5.0);
      const px = Math.cos(phi) * r * lobe * 0.94;
      const pz = Math.sin(phi) * r * lobe * 1.06;
      positions.push(px, y, pz);
      uvs.push(u, v * 1.6);

      const sear = Math.max(0, Math.sin(v * 18 + phi * 2.4) * 0.6);
      tmp.copy(cBase).lerp(cChar, sear * 0.38);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = segPhi + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ip = 0; ip < segPhi; ip++) {
      const a = iy * stride + ip;
      const b = a + 1;
      const c = (iy + 1) * stride + ip;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Restored helper for the exposed roasted bone knuckle on the Kolkata Bengali platter drumstick.
 */
function createChickenBoneGeometry(): THREE.BufferGeometry {
  const segY = 18;
  const segPhi = 18;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const y = 0.42 + v * 0.22;
    let r = 0.032;
    if (iy === 0 || iy === segY) {
      r = 0.002;
    } else if (v > 0.66) {
      const k = (v - 0.66) / 0.34;
      r = 0.032 + Math.sin(k * Math.PI) * 0.034;
    } else {
      r = 0.028 + (1 - v) * 0.008;
    }

    for (let ip = 0; ip <= segPhi; ip++) {
      const phi = (ip / segPhi) * Math.PI * 2;
      const condyle = v > 0.66 ? 1 + 0.28 * Math.cos(phi * 2) : 1;
      positions.push(Math.cos(phi) * r * condyle, y, Math.sin(phi) * r * (2 - condyle * 0.6) * 0.72);
    }
  }

  const stride = segPhi + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ip = 0; ip < segPhi; ip++) {
      const a = iy * stride + ip;
      const b = a + 1;
      const c = (iy + 1) * stride + ip;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a continuous sculpted charred Tandoori Chicken Leg Quarter (plump thigh + sweeping drumstick + roasted ankle knuckle)
 * resting horizontally-diagonally across the biryani mound just like the reference image.
 */
function createChickenLegQuarterGeometry(): THREE.BufferGeometry {
  const segU = 72;
  const segPhi = 44;

  // Distinct two-part anatomical silhouette: broad plump thigh on left,
  // crisp angled knee bend saddle, full teardrop drumstick sweeping up-right, taut ankle & knuckle
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.56, -0.02, 0.055),
    new THREE.Vector3(-0.37, 0.065, 0.045),
    new THREE.Vector3(-0.16, 0.05, 0.02),
    new THREE.Vector3(0.01, -0.018, 0.015), // knee saddle bend dipping gently into rice
    new THREE.Vector3(0.18, 0.045, 0.01),   // plump drumstick calf dome
    new THREE.Vector3(0.39, 0.145, -0.005), // tapering drumstick shaft
    new THREE.Vector3(0.55, 0.27, -0.015),  // narrow ankle neck
    new THREE.Vector3(0.62, 0.34, -0.018),  // charred bilobed knuckle tip
  ]);
  const worldFront = new THREE.Vector3(0, 0, 1);
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cRichGlaze = new THREE.Color(0xffffff);
  const cCharRidge = new THREE.Color(0x280c04);
  const cMahogany = new THREE.Color(0xba4514);
  const cGoldenMeat = new THREE.Color(0xffce74);
  const cAnkleChar = new THREE.Color(0x240b04);
  const tmpColor = new THREE.Color();

  // Three explicit diagonal chef score cuts across the thigh & upper drumstick
  const slashCenters = [0.22, 0.38, 0.56];

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU; // 0 = outer thigh .. 0.43 = knee crease .. 0.62 = calf .. 0.88 = ankle .. 1 = knuckle
    const pt = spine.getPointAt(u);
    spine.getTangentAt(u, T).normalize();
    B.copy(worldFront).addScaledVector(T, -worldFront.dot(T)).normalize();
    N.crossVectors(B, T).normalize();

    let ry = 0;
    let rz = 0;
    if (iu === 0 || iu === segU) {
      ry = 0;
      rz = 0;
    } else if (u < 0.40) {
      // Broad, plump fleshy chicken thigh mound
      const k = u / 0.40;
      const env = Math.pow(Math.sin(Math.pow(k, 0.56) * Math.PI * 0.78), 0.85);
      ry = 0.025 + env * 0.195;
      rz = 0.025 + env * 0.275;
    } else if (u < 0.51) {
      // Crisp knee crease / anatomical saddle separating thigh from drumstick
      const k = (u - 0.40) / 0.11;
      const notch = Math.sin(k * Math.PI);
      const s = k * k * (3 - 2 * k);
      ry = THREE.MathUtils.lerp(0.172, 0.155, s) - notch * 0.036;
      rz = THREE.MathUtils.lerp(0.225, 0.185, s) - notch * 0.042;
    } else if (u < 0.85) {
      // Full teardrop drumstick calf muscle tapering sharply to taut ankle shaft
      const k = (u - 0.51) / 0.34;
      const calfBulge = Math.sin(Math.pow(k, 0.65) * Math.PI) * Math.pow(1 - k, 0.72) * 0.048;
      ry = 0.034 + 0.118 * Math.pow(Math.cos(k * Math.PI * 0.5), 1.32) + calfBulge;
      rz = 0.036 + 0.142 * Math.pow(Math.cos(k * Math.PI * 0.5), 1.38) + calfBulge * 1.15;
    } else {
      // Charred bilobed ankle knuckle crown (double condyle)
      const k = (u - 0.85) / 0.15;
      const knob = Math.sin(k * Math.PI);
      const close = Math.cos(Math.pow(k, 2.0) * Math.PI * 0.5);
      ry = (0.034 + knob * 0.038) * Math.max(0.02, close);
      rz = (0.036 + knob * 0.044) * Math.max(0.02, close);
    }

    for (let ip = 0; ip <= segPhi; ip++) {
      const v = ip / segPhi;
      const phi = v * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      // Natural organic muscle lobing + crispy blistered skin undulations
      const lobe =
        1.0 +
        0.085 * Math.sin(phi * 2 + u * 4.2) +
        0.055 * Math.cos(phi * 3 - u * 7.0) +
        0.032 * Math.sin(u * 29 + phi * 5);

      // Gently flatten underside so the leg quarter sits naturally cradled in the biryani rice
      const undersideFlat = cosP < -0.15 ? 1.0 - Math.min(0.28, (-cosP - 0.15) * 0.36) : 1.0;

      // Double-condyle shaping on the exposed roasted knuckle tip
      const condyle = u > 0.85 ? 1.0 + 0.24 * Math.cos(phi * 2) * Math.sin(((u - 0.85) / 0.15) * Math.PI) : 1.0;

      // Crisp diagonal tandoori chef slash cuts across top/front face
      let slashCarve = 0;
      let slashRim = 0;
      if (sinP > -0.18 || cosP > 0.05) {
        const diagCoord = u + sinP * 0.058 + cosP * 0.025;
        for (let sc = 0; sc < slashCenters.length; sc++) {
          const dist = Math.abs(diagCoord - slashCenters[sc]);
          if (dist < 0.026) {
            const normD = dist / 0.026;
            const d = Math.pow(1 - normD * normD, 1.5);
            slashCarve = Math.max(slashCarve, d * 0.028);
          } else if (dist < 0.044) {
            slashRim = Math.max(slashRim, 1 - (dist - 0.026) / 0.018);
          }
        }
      }

      // Irregular tandoor sear crust patches concentrated on raised rims & left thigh edge
      const searNoise =
        Math.sin(u * 23.0 + phi * 3.1) * Math.cos(u * 15.0 - phi * 2.2) +
        (u < 0.14 ? 0.35 : 0) +
        (u > 0.41 && u < 0.49 && cosP > 0.1 ? 0.22 : 0);
      const charPatch = searNoise > 0.24 ? Math.min(1, (searNoise - 0.24) * 2.2) : 0;

      const localN = cosP * Math.max(0.001, ry * lobe * undersideFlat * condyle - slashCarve);
      const localB = sinP * Math.max(0.001, rz * lobe * condyle - slashCarve * 0.85);

      const px = pt.x + N.x * localN + B.x * localB;
      const py = pt.y + N.y * localN + B.y * localB;
      const pz = pt.z + N.z * localN + B.z * localB;

      positions.push(px, py, pz);
      uvs.push(u * 2.0, v * 1.5);

      if (u > 0.84) {
        tmpColor.copy(cMahogany).lerp(cAnkleChar, Math.min(1, ((u - 0.84) / 0.16) * 0.88));
      } else if (slashCarve > 0.009) {
        // Warm golden-amber roasted interior flesh inside the chef slashes
        tmpColor.copy(cMahogany).lerp(cGoldenMeat, Math.min(1, (slashCarve - 0.009) / 0.018));
      } else if (slashRim > 0.15) {
        // Crisp dark charred edge lip flanking each slash
        tmpColor.copy(cRichGlaze).lerp(cCharRidge, slashRim * 0.72);
      } else if (charPatch > 0.05) {
        tmpColor.copy(cRichGlaze).lerp(cCharRidge, charPatch * 0.68);
      } else {
        tmpColor.copy(cRichGlaze);
      }
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }

  const stride = segPhi + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let ip = 0; ip < segPhi; ip++) {
      const a = iu * stride + ip;
      const b = a + 1;
      const c = (iu + 1) * stride + ip;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const nAttr = geo.attributes.normal;
  for (let iu = 0; iu <= segU; iu++) {
    const i0 = iu * stride;
    const i1 = i0 + segPhi;
    const nx = (nAttr.getX(i0) + nAttr.getX(i1)) * 0.5;
    const ny = (nAttr.getY(i0) + nAttr.getY(i1)) * 0.5;
    const nz = (nAttr.getZ(i0) + nAttr.getZ(i1)) * 0.5;
    const len = Math.hypot(nx, ny, nz) || 1;
    nAttr.setXYZ(i0, nx / len, ny / len, nz / len);
    nAttr.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  nAttr.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds the reference-matched composite 3D Hammered Copper Kadai Chicken Biryani:
 * wide antique hammered copper bowl with twin tall curved loop handles, overflowing white & saffron
 * basmati dome with 3,000+ crisp 3D grains, glossy charred tandoori chicken leg quarter, bright
 * emerald mint sprigs, caramelized birista ribbons, whole roasted cashews, hovering copper dum lid,
 * and tall wispy curling steam ribbons.
 */
/**
 * Builds a slightly bent 10-sided tapered basmati rice grain geometry.
 */
function createBentBasmatiGrainGeo(lengthScale: number = 1.0): THREE.BufferGeometry {
  const halfLen = 0.036 * lengthScale;
  const pts = [
    new THREE.Vector2(0.0, -halfLen),
    new THREE.Vector2(0.0046, -halfLen * 0.66),
    new THREE.Vector2(0.0072, -halfLen * 0.25),
    new THREE.Vector2(0.0078, 0.0),
    new THREE.Vector2(0.0072, halfLen * 0.25),
    new THREE.Vector2(0.0046, halfLen * 0.66),
    new THREE.Vector2(0.0, halfLen),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const t = z / Math.max(1e-4, halfLen);
    pos.setX(i, pos.getX(i) + (1 - t * t) * 0.0032);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a crisp pinnate leaf vein normal map for mint & coriander leaves.
 */
function createHerbVeinNormalMap(): THREE.DataTexture {
  const s = 128;
  const heights = new Float32Array(s * s);
  for (let y = 0; y < s; y++) {
    const ny = y / s;
    for (let x = 0; x < s; x++) {
      const nx = (x / s - 0.5) * 2;
      const midrib = Math.exp(-Math.pow(nx * 20, 2)) * (1 - ny * 0.4) * 0.7;
      const vCoord = ny * 7.0 - Math.abs(nx) * 2.1;
      const vein =
        Math.pow(Math.max(0, Math.cos(vCoord * Math.PI * 2)), 9) *
        (1 - Math.min(1, Math.abs(nx))) *
        0.38;
      heights[y * s + x] = -midrib - vein;
    }
  }
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    const yU = Math.max(0, y - 1);
    const yD = Math.min(s - 1, y + 1);
    for (let x = 0; x < s; x++) {
      const xL = Math.max(0, x - 1);
      const xR = Math.min(s - 1, x + 1);
      const dx = (heights[y * s + xR] - heights[y * s + xL]) * 2.4;
      const dy = (heights[yD * s + x] - heights[yU * s + x]) * 2.4;
      const inv = 1 / Math.hypot(-dx, dy, 1.0);
      const off = (y * s + x) * 4;
      data[off] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      data[off + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      data[off + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      data[off + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates golden-brown crispy Birista ribbon texture (#c98a2c center, crisp darker edge).
 */
function createBiristaRibbonTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 48;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < h; y++) {
    const v = Math.abs(y / h - 0.5) * 2;
    const crisp = Math.pow(v, 1.7);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const tip = Math.pow(Math.abs(u - 0.5) * 2, 2.2);
      const char = Math.min(1, crisp * 0.72 + tip * 0.42 + Math.sin(u * 26 + v * 3) * 0.08);
      const r = Math.round(201 * (1 - char) + 78 * char);
      const g = Math.round(138 * (1 - char) + 36 * char);
      const b = Math.round(44 * (1 - char) + 12 * char);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates soft radial contact shadow / warm bounce texture.
 */
function createSoftDiscTexture(rgbaInner: string, rgbaOuter: string): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
  g.addColorStop(0, rgbaInner);
  g.addColorStop(0.55, rgbaOuter);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Applies two-sided leaf shading: darker glossy top face & paler slightly translucent underside.
 */
function applyTwoSidedLeafShader(mat: THREE.MeshStandardMaterial): void {
  mat.transparent = true;
  mat.opacity = 0.96;
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       if (!gl_FrontFacing) {
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.64, 0.36), 0.35);
       } else {
         diffuseColor.rgb *= 0.88;
       }`
    );
  };
}

/**
 * Builds a true view-space camera-facing ShaderMaterial steam particle system (48 / 28 particles):
 * noise-eroded soft alpha, curl turbulence, fast-rise-then-slow life curve, warm-white key tint,
 * opacity 0.10-0.20, zero visible quad edges from ANY viewing angle.
 */
function createBiryaniSteamSystem(
  steamPuffTex: THREE.Texture,
  isSoftwareGl: boolean,
  baseY: number,
  maxRise: number,
  spreadX: number,
  peakOpacity: number,
  disposables: Array<{ dispose: () => void }>
): { mesh: THREE.InstancedMesh; updateSteam: (elapsedSec: number) => void } {
  const count = isSoftwareGl ? 28 : 54;
  const geo = new THREE.PlaneGeometry(1, 1);
  const offsets = new Float32Array(count * 3);
  const scales = new Float32Array(count * 2);
  const opacities = new Float32Array(count);
  const seeds = new Float32Array(count);
  const lives = new Float32Array(count);
  const rots = new Float32Array(count);

  const offsetAttr = new THREE.InstancedBufferAttribute(offsets, 3);
  const scaleAttr = new THREE.InstancedBufferAttribute(scales, 2);
  const opacAttr = new THREE.InstancedBufferAttribute(opacities, 1);
  const seedAttr = new THREE.InstancedBufferAttribute(seeds, 1);
  const lifeAttr = new THREE.InstancedBufferAttribute(lives, 1);
  const rotAttr = new THREE.InstancedBufferAttribute(rots, 1);

  geo.setAttribute('aOffset', offsetAttr);
  geo.setAttribute('aScale', scaleAttr);
  geo.setAttribute('aOpacity', opacAttr);
  geo.setAttribute('aSeed', seedAttr);
  geo.setAttribute('aLife', lifeAttr);
  geo.setAttribute('aRot', rotAttr);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTex: { value: steamPuffTex },
      uTint: { value: new THREE.Color('#fff1de') },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec2 aScale;
      attribute float aOpacity;
      attribute float aSeed;
      attribute float aLife;
      attribute float aRot;
      varying vec2 vUv;
      varying float vOpacity;
      varying float vSeed;
      varying float vLife;
      void main() {
        vUv = uv;
        vOpacity = aOpacity;
        vSeed = aSeed;
        vLife = aLife;
        float c = cos(aRot);
        float s = sin(aRot);
        vec2 rPos = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * aScale;
        // True camera-facing billboarding in view space — zero edge-on quad planes from any angle!
        vec4 mvCenter = modelViewMatrix * vec4(aOffset, 1.0);
        mvCenter.xy += rPos;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      uniform vec3 uTint;
      uniform float uTime;
      varying vec2 vUv;
      varying float vOpacity;
      varying float vSeed;
      varying float vLife;

      float h21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
          mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float s = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          s += a * vnoise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return s;
      }

      void main() {
        if (vOpacity <= 0.004) discard;
        float r = length(vUv - 0.5) * 2.0;
        if (r >= 1.0) discard;
        float radial = pow(clamp(1.0 - r, 0.0, 1.0), 1.9);
        vec2 nUv = vUv * 2.9 + vec2(vSeed * 4.1 + sin(uTime * 0.28 + vSeed) * 0.24, -uTime * 0.24 - vLife * 1.3);
        float erode = smoothstep(0.18, 0.78, fbm(nUv));
        float texA = texture2D(uTex, vUv).a;
        float alpha = radial * erode * texA * vOpacity;
        if (alpha <= 0.002) discard;
        // Cheap directional key-side scatter gradient inspired by volumetric steam scattering
        float keyScatter = dot(normalize(vUv - 0.5 + 1e-4), normalize(vec2(-0.62, 0.78))) * 0.5 + 0.5;
        vec3 col = uTint * (0.86 + 0.22 * keyScatter * (1.0 - vUv.y * 0.35));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  disposables.push(geo, mat);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;

  const pSeeds = Array.from({ length: count }, (_, i) => ({
    phase: (i / count) + (((i * 29) % 100) / 100) * 0.08,
    ox: ((((i * 37) % 100) / 100) - 0.5) * spreadX,
    oz: -0.06 + ((((i * 53) % 100) / 100) - 0.5) * (spreadX * 0.55),
    speed: 0.14 + ((i * 19) % 7) * 0.018,
    seed: (i * 1.618) % 10,
    rotDir: i % 2 === 0 ? 1 : -1,
    rotBase: ((i * 47) % 628) * 0.01,
    sizeMult: 0.78 + ((i * 31) % 100) / 100 * 0.44,
  }));

  const updateSteam = (elapsedSec: number) => {
    mat.uniforms.uTime.value = elapsedSec;
    for (let i = 0; i < count; i++) {
      const s = pSeeds[i];
      const life = (elapsedSec * s.speed + s.phase) % 1;
      // Rise fast then decelerate organically with gentle curl drift
      const riseEase = 1 - Math.pow(1 - life, 1.75);
      const y = baseY + riseEase * maxRise;
      const swayX = s.ox + Math.sin(elapsedSec * 0.85 + s.seed * 2.1 + life * 3.0) * (0.08 + life * 0.14);
      const swayZ = s.oz + Math.cos(elapsedSec * 0.68 + s.seed * 1.7 + life * 2.6) * (0.06 + life * 0.10);
      const sc = (0.34 + Math.pow(life, 0.72) * 0.66) * s.sizeMult;
      const fadeIn = Math.min(1, life / 0.18);
      const fadeOut = Math.pow(Math.max(0, 1 - Math.max(0, (life - 0.25) / 0.75)), 1.5);
      offsets[i * 3] = swayX;
      offsets[i * 3 + 1] = y;
      offsets[i * 3 + 2] = swayZ;
      scales[i * 2] = sc;
      scales[i * 2 + 1] = sc * 1.18;
      opacities[i] = peakOpacity * fadeIn * fadeOut;
      seeds[i] = s.seed;
      lives[i] = life;
      rots[i] = s.rotBase + life * 0.45 * s.rotDir;
    }
    offsetAttr.needsUpdate = true;
    scaleAttr.needsUpdate = true;
    opacAttr.needsUpdate = true;
    lifeAttr.needsUpdate = true;
    rotAttr.needsUpdate = true;
  };

  updateSteam(0.4);
  return { mesh, updateSteam };
}

export function createBiriyaniHandiRig(
  riceMaps: { map: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture },
  copperMaps: {
    map: THREE.Texture;
    bumpMap: THREE.Texture;
    roughnessMap: THREE.Texture;
    normalMap?: THREE.Texture;
  },
  steamPuffTex: THREE.Texture,
  isSoftwareGl: boolean,
  mintMaps?: { map: THREE.Texture; bumpMap: THREE.Texture },
  chickenMaps?: { map: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture }
): BiriyaniHandiRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const herbVeinNorm = createHerbVeinNormalMap();
  const biristaRibbonTex = createBiristaRibbonTexture();
  const contactDiscTex = createSoftDiscTexture('rgba(6,3,1,0.78)', 'rgba(8,4,2,0.34)');
  const copperBounceTex = createSoftDiscTexture('rgba(204,112,48,0.22)', 'rgba(182,88,34,0.08)');
  disposables.push(herbVeinNorm, biristaRibbonTex, contactDiscTex, copperBounceTex);

  // Hand-hammered antique copper (#b87333, metalness 1.0, roughness remapped 0.22-0.50, fine normalMap/low bumpScale)
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: copperMaps.map,
    normalMap: copperMaps.normalMap ?? null,
    normalScale: new THREE.Vector2(0.28, 0.28),
    bumpMap: copperMaps.normalMap ? null : copperMaps.bumpMap,
    bumpScale: 0.016,
    roughnessMap: copperMaps.roughnessMap,
    roughness: 1.0,
    metalness: 1.0,
    envMapIntensity: 1.15,
  });
  const handleCopperMat = new THREE.MeshStandardMaterial({
    color: 0xb87333,
    normalMap: copperMaps.normalMap ?? null,
    normalScale: new THREE.Vector2(0.16, 0.16),
    bumpMap: copperMaps.normalMap ? null : copperMaps.bumpMap,
    bumpScale: 0.012,
    roughness: 0.34,
    metalness: 1.0,
    envMapIntensity: 1.12,
  });
  const rivetPatinaMat = new THREE.MeshStandardMaterial({
    color: 0x56321b,
    roughness: 0.56,
    metalness: 0.85,
    envMapIntensity: 0.72,
  });
  // Authentic silver-grey tin-lined (kalai) interior wall
  const innerRimMat = new THREE.MeshStandardMaterial({
    color: 0xc2c8d0,
    metalness: 0.78,
    roughness: 0.36,
    envMapIntensity: 0.96,
    side: THREE.DoubleSide,
  });
  [riceMaps.map, riceMaps.bumpMap, riceMaps.roughnessMap].forEach((tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
  });
  const riceMat = new THREE.MeshPhysicalMaterial({
    color: 0xefe6d0,
    map: riceMaps.map,
    bumpMap: riceMaps.bumpMap,
    bumpScale: 0.058,
    roughnessMap: riceMaps.roughnessMap,
    roughness: 0.58,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xfff5e4),
    vertexColors: true,
    envMapIntensity: 0.28,
  });
  const mintMat = new THREE.MeshStandardMaterial({
    color: mintMaps ? 0xdeebd8 : 0x268238,
    map: mintMaps?.map ?? null,
    normalMap: herbVeinNorm,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.56,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });
  applyTwoSidedLeafShader(mintMat);
  const mintStemMat = new THREE.MeshStandardMaterial({
    color: 0x2f6820,
    roughness: 0.66,
    metalness: 0.0,
  });
  const saffronStrandMat = new THREE.MeshStandardMaterial({
    color: 0xd44b1a,
    roughness: 0.44,
    metalness: 0.0,
    transparent: true,
    opacity: 0.88,
  });
  const cashewMat = new THREE.MeshStandardMaterial({
    color: 0xebd2a2,
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.0,
    envMapIntensity: 0.52,
  });
  const chickenMeatMat = new THREE.MeshPhysicalMaterial({
    color: chickenMaps ? 0xffffff : 0xc86416,
    map: chickenMaps?.map ?? null,
    bumpMap: chickenMaps?.bumpMap ?? null,
    bumpScale: 0.068,
    roughnessMap: chickenMaps?.roughnessMap ?? null,
    roughness: 0.56,
    metalness: 0.0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.36,
    vertexColors: true,
    envMapIntensity: 0.46,
  });
  disposables.push(
    copperMat,
    handleCopperMat,
    rivetPatinaMat,
    innerRimMat,
    riceMat,
    mintMat,
    mintStemMat,
    saffronStrandMat,
    cashewMat,
    chickenMeatMat
  );

  // 1. Wide Low-Slung Hammered Copper Kadai/Handi Bowl (128 lathe segs, bottom sits flush at y = -0.86)
  const potProfile = new THREE.SplineCurve([
    new THREE.Vector2(0.0, -0.86),
    new THREE.Vector2(0.56, -0.855),
    new THREE.Vector2(0.84, -0.74),
    new THREE.Vector2(0.99, -0.52),
    new THREE.Vector2(1.05, -0.26),
    new THREE.Vector2(1.01, -0.04),
    new THREE.Vector2(1.05, 0.08),
  ]).getPoints(44);
  const potGeo = new THREE.LatheGeometry(potProfile, 128, -Math.PI, Math.PI * 2);
  smoothLatheSeamNormals(potGeo, 128, potProfile.length);
  disposables.push(potGeo);
  const copperPot = new THREE.Mesh(potGeo, copperMat);
  copperPot.castShadow = !isSoftwareGl;
  copperPot.receiveShadow = !isSoftwareGl;
  root.add(copperPot);

  // Subtle dark contact shadow + warm copper table bounce right beneath pot base
  const groundDiscGeo = new THREE.PlaneGeometry(2.8, 2.8);
  groundDiscGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactDiscTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const copperBounceMat = new THREE.MeshBasicMaterial({
    map: copperBounceTex,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(groundDiscGeo, contactShadowMat, copperBounceMat);
  const contactShadowMesh = new THREE.Mesh(groundDiscGeo, contactShadowMat);
  contactShadowMesh.position.y = -0.859;
  const copperBounceMesh = new THREE.Mesh(groundDiscGeo, copperBounceMat);
  copperBounceMesh.position.set(-0.18, -0.858, 0.16);
  copperBounceMesh.scale.setScalar(1.25);
  root.add(copperBounceMesh, contactShadowMesh);

  // 2. Rolled Hammered Copper Rim Lip (24 x 128) + Silver-Grey Tin-Lined (kalai) Inner Wall Band
  const innerRimGeo = new THREE.TorusGeometry(0.985, 0.036, 20, 128);
  innerRimGeo.rotateX(Math.PI / 2);
  const innerWallPts = potProfile.map((p, idx) =>
    idx === 0 ? new THREE.Vector2(0, -0.82) : new THREE.Vector2(Math.max(0.02, p.x - 0.018), p.y)
  );
  const innerWallGeo = new THREE.LatheGeometry(innerWallPts, 128, -Math.PI, Math.PI * 2);
  smoothLatheSeamNormals(innerWallGeo, 128, innerWallPts.length);
  disposables.push(innerRimGeo, innerWallGeo);
  const innerRim = new THREE.Mesh(innerRimGeo, innerRimMat);
  innerRim.position.y = 0.056;
  const innerWall = new THREE.Mesh(innerWallGeo, innerRimMat);
  root.add(innerRim, innerWall);

  const rimGeo = new THREE.TorusGeometry(1.04, 0.046, 24, 128);
  rimGeo.rotateX(Math.PI / 2);
  disposables.push(rimGeo);
  const copperRim = new THREE.Mesh(rimGeo, copperMat);
  copperRim.position.y = 0.08;
  root.add(copperRim);

  // 3. Subtle Rounded Copper Base Foot Ring (96 segs, sits strictly at y = -0.86)
  const footPoints = [
    new THREE.Vector2(0.46, -0.86),
    new THREE.Vector2(0.62, -0.86),
    new THREE.Vector2(0.66, -0.81),
    new THREE.Vector2(0.5, -0.81),
  ];
  const footGeo = new THREE.LatheGeometry(footPoints, 96);
  smoothLatheSeamNormals(footGeo, 96, footPoints.length);
  disposables.push(footGeo);
  const baseFoot = new THREE.Mesh(footGeo, handleCopperMat);
  root.add(baseFoot);

  // 4. Twin Tall Graceful Upright Hammered Copper Loop Handles with darker rivet patina collars
  const buildHandleCurve = (side: 1 | -1) =>
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 1.0, -0.28, 0),
      new THREE.Vector3(side * 1.18, -0.18, 0),
      new THREE.Vector3(side * 1.28, 0.14, 0),
      new THREE.Vector3(side * 1.19, 0.5, 0),
      new THREE.Vector3(side * 1.06, 0.42, 0),
      new THREE.Vector3(side * 1.02, 0.06, 0),
    ]);
  const rightHandleGeo = new THREE.TubeGeometry(buildHandleCurve(1), 32, 0.038, 16, false);
  const leftHandleGeo = new THREE.TubeGeometry(buildHandleCurve(-1), 32, 0.038, 16, false);
  const rivetPadGeo = new THREE.CylinderGeometry(0.056, 0.066, 0.032, 18);
  rivetPadGeo.rotateZ(Math.PI / 2);
  const patinaRingGeo = new THREE.CylinderGeometry(0.074, 0.078, 0.012, 18);
  patinaRingGeo.rotateZ(Math.PI / 2);
  disposables.push(rightHandleGeo, leftHandleGeo, rivetPadGeo, patinaRingGeo);

  const handlesGroup = new THREE.Group();
  const rightHandle = new THREE.Mesh(rightHandleGeo, handleCopperMat);
  const leftHandle = new THREE.Mesh(leftHandleGeo, handleCopperMat);
  rightHandle.castShadow = !isSoftwareGl;
  leftHandle.castShadow = !isSoftwareGl;

  const padCoords: Array<[number, number]> = [
    [-1.02, -0.28],
    [1.02, -0.28],
    [-1.04, 0.06],
    [1.04, 0.06],
  ];
  padCoords.forEach(([px, py]) => {
    const collar = new THREE.Mesh(patinaRingGeo, rivetPatinaMat);
    collar.position.set(px + (px > 0 ? -0.01 : 0.01), py, 0);
    const pad = new THREE.Mesh(rivetPadGeo, copperMat);
    pad.position.set(px, py, 0);
    handlesGroup.add(collar, pad);
  });
  handlesGroup.add(leftHandle, rightHandle);
  root.add(handlesGroup);

  // 5. Sculpted Planar-Mapped Overflowing Steamed Basmati Rice Mound
  const riceCluster = new THREE.Group();
  const riceGeo = createRiceMoundGeometry();
  disposables.push(riceGeo);
  const riceMound = new THREE.Mesh(riceGeo, riceMat);
  riceCluster.add(riceMound);

  // 6a. 6,000 (3,000 softwareGL) Bent 10-Sided Basmati Grains — pearl #efe6d0 ±6% HSL + soft saffron streaks
  const grainGeo = createBentBasmatiGrainGeo(1.0);
  const grainMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.0,
    sheen: 0.30,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xfff5e4),
    clearcoat: 0.06,
    clearcoatRoughness: 0.44,
    envMapIntensity: 0.34,
  });
  disposables.push(grainGeo, grainMat);

  const totalTargetGrains = isSoftwareGl ? 3000 : 6000;
  const collarGrainCount = isSoftwareGl ? 300 : 580;
  const domeGrainCount = totalTargetGrains - collarGrainCount;
  const grainCount = totalTargetGrains;
  const grains = new THREE.InstancedMesh(grainGeo, grainMat, grainCount);
  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);
  const surfNorm = new THREE.Vector3();
  const alignQuat = new THREE.Quaternion();
  const localQuat = new THREE.Quaternion();
  const localEuler = new THREE.Euler();

  const whitePal = [new THREE.Color(0xefe6d0), new THREE.Color(0xf3ebda), new THREE.Color(0xe6d9bf)];
  const goldPal = [new THREE.Color(0xf0b43c), new THREE.Color(0xe8a832), new THREE.Color(0xe2982a)];
  const saffronPal = [new THREE.Color(0xd9822b), new THREE.Color(0xcf7622), new THREE.Color(0xe29232)];

  let seed = 404;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const eps = 0.016;
  const innerWallClamp = 0.942;
  for (let i = 0; i < grainCount; i++) {
    let x: number;
    let z: number;
    let extraY = rand() * 0.014;
    let rad: number;

    if (i < domeGrainCount) {
      const theta = rand() * Math.PI * 2;
      rad = Math.sqrt(rand()) * innerWallClamp;
      x = Math.cos(theta) * rad;
      z = Math.sin(theta) * rad;
    } else {
      const ringTheta = rand() * Math.PI * 2;
      const spreadX = 0.34 + rand() * 0.24;
      const spreadZ = 0.19 + rand() * 0.14;
      x = -0.06 + Math.cos(ringTheta) * spreadX;
      z = 0.02 + Math.sin(ringTheta) * spreadZ;
      rad = Math.hypot(x, z);
      if (rad > innerWallClamp) {
        const s = innerWallClamp / rad;
        x *= s;
        z *= s;
        rad = innerWallClamp;
      }
      extraY += 0.012 + rand() * 0.016;
    }
    const y = getBiriyaniMoundY(x, z);

    const dydx = (getBiriyaniMoundY(x + eps, z) - getBiriyaniMoundY(x - eps, z)) / (2 * eps);
    const dydz = (getBiriyaniMoundY(x, z + eps) - getBiriyaniMoundY(x, z - eps)) / (2 * eps);
    surfNorm.set(-dydx, 1, -dydz).normalize();
    alignQuat.setFromUnitVectors(upVec, surfNorm);

    // Fully random orientation (no top-down pinwheel!)
    localEuler.set((rand() - 0.5) * 0.65, rand() * Math.PI * 2, (rand() - 0.5) * 0.42);
    localQuat.setFromEuler(localEuler);

    dummy.position.set(x, y + 0.002 + extraY, z);
    dummy.quaternion.copy(alignQuat).multiply(localQuat);
    const thick = 0.86 + rand() * 0.28;
    const len = 0.8 + rand() * 0.5;
    dummy.scale.set(thick, thick, len);
    dummy.updateMatrix();
    grains.setMatrixAt(i, dummy.matrix);

    // Mostly pearl #efe6d0 ±6% HSL jitter with soft continuous saffron gradient streaks
    const nx = x / innerWallClamp;
    const ny = -z / innerWallClamp;
    const streak =
      Math.sin(nx * 2.6 + Math.cos(ny * 2.2) * 1.1) * 0.52 +
      Math.cos(ny * 3.0 - Math.sin(nx * 2.1) * 0.8) * 0.48 +
      (rand() - 0.5) * 0.28;
    const pal = streak > 0.52 ? saffronPal : streak > 0.16 ? goldPal : whitePal;
    const chosen = pal[Math.floor(rand() * pal.length)].clone();
    const jitter = (rand() - 0.5) * 0.06;
    chosen.offsetHSL(jitter * 0.25, jitter * 0.6, jitter * 0.9);
    // Deeper mound AO darkening near inner copper wall
    if (rad > 0.68) {
      chosen.multiplyScalar(1 - ((rad - 0.68) / 0.28) * 0.30);
    }
    grains.setColorAt(i, chosen);
  }
  grains.instanceMatrix.needsUpdate = true;
  if (grains.instanceColor) grains.instanceColor.needsUpdate = true;
  grains.computeBoundingSphere();
  riceCluster.add(grains);

  // 6b. Flattened Curled Golden-Brown Birista Ribbons (fewer, grouped in appetizing clumps, roughness 0.60)
  const biristaGeo = createCrispyBiristaGeometry();
  const biristaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: biristaRibbonTex,
    roughness: 0.60,
    metalness: 0.0,
    envMapIntensity: 0.28,
    side: THREE.DoubleSide,
  });
  disposables.push(biristaGeo, biristaMat);

  const biristaCount = 46;
  const birista = new THREE.InstancedMesh(biristaGeo, biristaMat, biristaCount);
  const biristaPal = [
    new THREE.Color(0xf2d9ae),
    new THREE.Color(0xe6c38c),
    new THREE.Color(0xd5a86c),
    new THREE.Color(0xf6e2bf),
  ];
  const biristaClumps: Array<[number, number]> = [
    [-0.22, 0.24],
    [0.32, 0.14],
    [-0.36, -0.22],
    [0.24, -0.34],
  ];
  for (let i = 0; i < biristaCount; i++) {
    let x: number;
    let z: number;
    let y: number;
    if (i < 16) {
      x = -0.36 + rand() * 0.56;
      z = 0.16 + rand() * 0.26;
      y = getBiriyaniMoundY(x, z) + 0.055 + rand() * 0.045;
    } else {
      const cc = biristaClumps[i % biristaClumps.length];
      x = cc[0] + (rand() - 0.5) * 0.34;
      z = cc[1] + (rand() - 0.5) * 0.30;
      const r = Math.hypot(x, z);
      if (r > 0.84) {
        x *= 0.84 / r;
        z *= 0.84 / r;
      }
      y = getBiriyaniMoundY(x, z) + 0.022 + rand() * 0.018;
    }

    const dydx = (getBiriyaniMoundY(x + eps, z) - getBiriyaniMoundY(x - eps, z)) / (2 * eps);
    const dydz = (getBiriyaniMoundY(x, z + eps) - getBiriyaniMoundY(x, z - eps)) / (2 * eps);
    surfNorm.set(-dydx, 1, -dydz).normalize();
    alignQuat.setFromUnitVectors(upVec, surfNorm);
    localEuler.set((rand() - 0.5) * 0.65, rand() * Math.PI * 2, (rand() - 0.5) * 0.5);
    localQuat.setFromEuler(localEuler);

    dummy.position.set(x, y, z);
    dummy.quaternion.copy(alignQuat).multiply(localQuat);
    dummy.scale.set(0.88 + rand() * 0.72, 1.0, 0.92 + rand() * 0.68);
    dummy.updateMatrix();
    birista.setMatrixAt(i, dummy.matrix);
    birista.setColorAt(i, biristaPal[Math.floor(rand() * biristaPal.length)]);
  }
  birista.instanceMatrix.needsUpdate = true;
  if (birista.instanceColor) birista.instanceColor.needsUpdate = true;
  birista.computeBoundingSphere();
  riceCluster.add(birista);

  // 6c. Chopped Fresh Coriander & Mint Leaf Flecks scattered across rice (54 instances)
  const herbFleckGeo = createSerratedMintLeafGeometry(0.032, 0.052);
  const herbFleckMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });
  disposables.push(herbFleckGeo, herbFleckMat);
  const herbFleckCount = 54;
  const herbFlecks = new THREE.InstancedMesh(herbFleckGeo, herbFleckMat, herbFleckCount);
  const herbPal = [new THREE.Color(0x28993b), new THREE.Color(0x1e7a2f), new THREE.Color(0x45bd52)];
  for (let i = 0; i < herbFleckCount; i++) {
    const theta = rand() * Math.PI * 2;
    const rad = 0.14 + Math.sqrt(rand()) * 0.72;
    const x = Math.cos(theta) * rad;
    const z = Math.sin(theta) * rad;
    const y = getBiriyaniMoundY(x, z);
    dummy.position.set(x, y + 0.014, z);
    dummy.rotation.set(-Math.PI * 0.42 + (rand() - 0.5) * 0.5, rand() * Math.PI * 2, (rand() - 0.5) * 0.5);
    dummy.scale.setScalar(0.72 + rand() * 0.65);
    dummy.updateMatrix();
    herbFlecks.setMatrixAt(i, dummy.matrix);
    herbFlecks.setColorAt(i, herbPal[Math.floor(rand() * herbPal.length)]);
  }
  herbFlecks.instanceMatrix.needsUpdate = true;
  if (herbFlecks.instanceColor) herbFlecks.instanceColor.needsUpdate = true;
  herbFlecks.computeBoundingSphere();
  riceCluster.add(herbFlecks);

  root.add(riceCluster);

  // 7. Crown Showcase Cluster: Full Charred Tandoori Chicken Leg Quarter + 3 Mint Sprigs + Cashews + Saffron
  const garnishGroup = new THREE.Group();
  const chickenQuarterGeo = createChickenLegQuarterGeometry();

  const mintLeafGeo = createSerratedMintLeafGeometry(0.155, 0.285);
  const mintStemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.01, 0.055, 0.008),
    new THREE.Vector3(-0.006, 0.115, 0.012),
  ]);
  const mintStemGeo = new THREE.TubeGeometry(mintStemCurve, 8, 0.0065, 6, false);
  const cashewGeo = createCashewGeometry();
  const saffronCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.042, 0.002, 0),
    new THREE.Vector3(-0.012, 0.012, 0.014),
    new THREE.Vector3(0.02, 0.007, -0.006),
    new THREE.Vector3(0.045, 0.001, 0.008),
  ]);
  const saffronGeo = new THREE.TubeGeometry(saffronCurve, 12, 0.005, 8, false);
  disposables.push(chickenQuarterGeo, mintLeafGeo, mintStemGeo, cashewGeo, saffronGeo);

  // Hero Charred Tandoori Chicken Leg Quarter (thigh left, drumstick angled up-right)
  const chickenLegGroup = new THREE.Group();
  const meatMesh = new THREE.Mesh(chickenQuarterGeo, chickenMeatMat);
  meatMesh.castShadow = !isSoftwareGl;
  meatMesh.receiveShadow = !isSoftwareGl;
  chickenLegGroup.add(meatMesh);

  const legNestY = getBiriyaniMoundY(-0.08, 0.09);
  chickenLegGroup.position.set(-0.02, legNestY + 0.006, 0.105);
  chickenLegGroup.rotation.set(0.08, -0.05, -0.02);
  chickenLegGroup.scale.setScalar(0.94);
  garnishGroup.add(chickenLegGroup);

  // Crisp golden-brown curly caramelized onion ribbons (birista) draped directly across the thigh & knee saddle
  const chickenBiristaPlacements = [
    { x: -0.34, y: 0.18, z: 0.15, rx: 0.55, ry: 0.4, rz: 0.35, s: 1.85 },
    { x: -0.22, y: 0.19, z: 0.18, rx: 0.72, ry: -0.5, rz: -0.25, s: 1.95 },
    { x: -0.10, y: 0.14, z: 0.19, rx: 0.45, ry: 1.1, rz: 0.2, s: 1.75 },
    { x: -0.02, y: 0.09, z: 0.21, rx: 0.85, ry: 0.2, rz: -0.4, s: 2.05 },
    { x: 0.08, y: 0.12, z: 0.18, rx: 0.62, ry: -0.9, rz: 0.3, s: 1.68 },
    { x: -0.28, y: 0.14, z: 0.23, rx: 0.95, ry: 0.7, rz: 0.15, s: 1.92 },
    { x: -0.16, y: 0.16, z: 0.22, rx: 0.38, ry: -1.3, rz: 0.48, s: 1.72 },
    { x: -0.40, y: 0.11, z: 0.19, rx: 0.78, ry: 1.8, rz: -0.32, s: 1.65 },
    { x: 0.02, y: 0.15, z: 0.15, rx: 0.50, ry: 0.95, rz: -0.15, s: 1.58 },
    { x: 0.16, y: 0.16, z: 0.12, rx: 0.68, ry: -0.25, rz: 0.42, s: 1.55 },
  ];
  const heroBiristaPal = [0xf2d9ae, 0xe8c58e, 0xd8aa6e, 0xf6e2bf, 0xe0b97e];
  for (let i = 0; i < Math.min(8, chickenBiristaPlacements.length); i++) {
    const bp = chickenBiristaPlacements[i];
    const m = new THREE.MeshStandardMaterial({
      color: heroBiristaPal[i % heroBiristaPal.length],
      map: biristaRibbonTex,
      roughness: 0.60,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    disposables.push(m);
    const strand = new THREE.Mesh(biristaGeo, m);
    strand.position.set(bp.x, bp.y, bp.z);
    strand.rotation.set(bp.rx, bp.ry, bp.rz);
    strand.scale.setScalar(bp.s * 0.92);
    chickenLegGroup.add(strand);
  }

  // Helper to spawn crisp fresh emerald mint leaf sprigs at exact reference positions
  const buildMintSprig = (
    px: number,
    pz: number,
    extraY: number,
    rot: [number, number, number],
    leaves: Array<{ y: number; yaw: number; tilt: number; scale: number; roll: number }>
  ) => {
    const sGroup = new THREE.Group();
    sGroup.position.set(px, getBiriyaniMoundY(px, pz) + extraY, pz);
    sGroup.rotation.set(...rot);
    sGroup.add(new THREE.Mesh(mintStemGeo, mintStemMat));
    for (const lc of leaves) {
      const lp = new THREE.Group();
      lp.position.set(0, lc.y, 0);
      lp.rotation.set(0, lc.yaw, 0);
      const leaf = new THREE.Mesh(mintLeafGeo, mintMat);
      leaf.rotation.set(lc.tilt, 0, lc.roll);
      leaf.scale.setScalar(lc.scale);
      lp.add(leaf);
      sGroup.add(lp);
    }
    return sGroup;
  };

  // (a) Main fanned center mint sprig draped organically beside the chicken leg quarter
  garnishGroup.add(
    buildMintSprig(-0.08, -0.18, 0.022, [0.46, 0.14, 0.10], [
      { y: 0.024, yaw: -1.05, tilt: 1.32, scale: 0.86, roll: 0.24 },
      { y: 0.028, yaw: 1.02, tilt: 1.28, scale: 0.88, roll: -0.22 },
      { y: 0.036, yaw: 0.12, tilt: 1.18, scale: 0.76, roll: 0.08 },
      { y: 0.018, yaw: 2.1, tilt: 1.36, scale: 0.70, roll: 0.14 },
    ])
  );

  // (b) Left mint leaf pair peeking out behind the rounded left thigh shoulder
  garnishGroup.add(
    buildMintSprig(-0.56, -0.02, 0.028, [0.32, -0.45, 0.74], [
      { y: 0.016, yaw: -0.35, tilt: 1.22, scale: 0.96, roll: 0.14 },
      { y: 0.026, yaw: 0.65, tilt: 1.30, scale: 0.78, roll: -0.12 },
    ])
  );

  // (c) Right foreground mint sprig draping clearly across the golden saffron rice
  garnishGroup.add(
    buildMintSprig(0.46, 0.42, 0.026, [0.42, 0.58, -0.48], [
      { y: 0.014, yaw: 0.18, tilt: 1.36, scale: 1.10, roll: 0.12 },
      { y: 0.022, yaw: 1.38, tilt: 1.32, scale: 0.90, roll: -0.12 },
      { y: 0.028, yaw: -0.68, tilt: 1.24, scale: 0.76, roll: 0.08 },
    ])
  );

  // Whole Plump Toasted Split Cashews (prominent hero placement on the front rice slope!)
  const cashewPlacements = [
    { x: -0.34, z: 0.62, rotY: 0.85, s: 1.95 },
    { x: 0.28, z: 0.58, rotY: -0.95, s: 1.88 },
    { x: 0.02, z: 0.68, rotY: 2.15, s: 1.54 },
    { x: -0.64, z: 0.36, rotY: 1.4, s: 1.48 },
    { x: 0.6, z: 0.22, rotY: 2.9, s: 1.46 },
    { x: -0.48, z: -0.38, rotY: 0.4, s: 1.28 },
    { x: 0.46, z: -0.42, rotY: 3.1, s: 1.28 },
    { x: 0.18, z: -0.58, rotY: 1.8, s: 1.22 },
    { x: -0.16, z: 0.74, rotY: 0.5, s: 1.34 },
  ];
  for (const cp of cashewPlacements) {
    const nut = new THREE.Mesh(cashewGeo, cashewMat);
    const y = getBiriyaniMoundY(cp.x, cp.z);
    nut.position.set(cp.x, y + 0.056, cp.z);
    nut.rotation.set(0.42, cp.rotY, 0.18);
    nut.scale.setScalar(cp.s);
    garnishGroup.add(nut);
  }

  // 10 Delicate Translucent Crimson-Orange Saffron Strands draped across rice (#c8371a-#e0601a)
  const saffronColors = [0xc8371a, 0xd44b1a, 0xe0601a];
  for (let i = 0; i < 10; i++) {
    const sm = new THREE.MeshStandardMaterial({
      color: saffronColors[i % saffronColors.length],
      roughness: 0.42,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    });
    disposables.push(sm);
    const strand = new THREE.Mesh(saffronGeo, sm);
    const a = (i / 10) * Math.PI * 2 + 0.18;
    const rad = 0.28 + (i % 3) * 0.18;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const y = getBiriyaniMoundY(x, z);
    strand.position.set(x, y + 0.014, z);
    strand.rotation.set(0.14, a * 1.6, (i % 2 === 0 ? 1 : -1) * 0.16);
    strand.scale.setScalar(0.95 + (i % 3) * 0.22);
    garnishGroup.add(strand);
  }
  root.add(garnishGroup);

  // 8. Hovering Hammered Copper Dum Lid (128 segs matching wide kadai rim cleanly)
  const lidGroup = new THREE.Group();
  const lidProfile = new THREE.SplineCurve([
    new THREE.Vector2(0.0, 0.21),
    new THREE.Vector2(0.32, 0.185),
    new THREE.Vector2(0.74, 0.08),
    new THREE.Vector2(1.03, -0.042),
    new THREE.Vector2(1.05, -0.025),
    new THREE.Vector2(1.0, 0.0),
    new THREE.Vector2(0.74, 0.11),
    new THREE.Vector2(0.32, 0.215),
    new THREE.Vector2(0.0, 0.238),
  ]).getPoints(34);
  const dumLidGeo = new THREE.LatheGeometry(lidProfile, 128, -Math.PI, Math.PI * 2);
  smoothLatheSeamNormals(dumLidGeo, 128, lidProfile.length);
  const knobGeo = new THREE.SphereGeometry(0.102, 28, 22);
  const knobStemGeo = new THREE.CylinderGeometry(0.036, 0.052, 0.11, 24);
  disposables.push(dumLidGeo, knobGeo, knobStemGeo);

  const dumLidMesh = new THREE.Mesh(dumLidGeo, copperMat);
  const knobStem = new THREE.Mesh(knobStemGeo, handleCopperMat);
  knobStem.position.y = 0.255;
  const knobBall = new THREE.Mesh(knobGeo, handleCopperMat);
  knobBall.position.y = 0.34;
  lidGroup.add(dumLidMesh, knobStem, knobBall);

  lidGroup.position.set(0.22, 0.78, -0.08);
  lidGroup.rotation.z = -0.22;
  root.add(lidGroup);

  // 9. 48 (28 softwareGL) Camera-Facing ShaderMaterial Steam Particles (zero quad edges from any angle)
  const { mesh: steamMesh, updateSteam } = createBiryaniSteamSystem(
    steamPuffTex,
    isSoftwareGl,
    0.34,
    1.18,
    0.72,
    0.30,
    disposables
  );
  root.add(steamMesh);

  let currentExploded = 0;
  let currentTableMode = 0;

  const applyPartTransforms = () => {
    const clamped = Math.max(0, Math.min(1, currentExploded));
    const tableClamp = Math.max(0, Math.min(1, currentTableMode));
    const lidOpacityScale = Math.max(0.001, 1 - tableClamp * (1 - clamped));

    // Keep lid comfortably framed above the chicken leg & steam in both studio and exploded views
    lidGroup.position.y = 0.8 + clamped * 0.4 - tableClamp * (1 - clamped) * 0.14;
    lidGroup.rotation.z = -0.22 * (1 - clamped);
    lidGroup.position.x = 0.22 * (1 - clamped);
    lidGroup.scale.setScalar(lidOpacityScale);
    lidGroup.visible = lidOpacityScale > 0.02;

    garnishGroup.position.y = clamped * 0.28;
    riceCluster.position.y = clamped * 0.16;
    // Rolled rim stays forged onto the copper kadai wall (no floating detached rim ring)
    copperRim.position.y = 0.08;
    innerRim.position.y = 0.056;
    baseFoot.position.y = -clamped * 0.14;
  };

  const setExplodedAmount = (t: number) => {
    currentExploded = t;
    applyPartTransforms();
  };

  const setTableModeAmount = (t: number) => {
    currentTableMode = t;
    applyPartTransforms();
  };

  return {
    root,
    setExplodedAmount,
    setTableModeAmount,
    updateSteam,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export interface BengaliBiryaniRig {
  root: THREE.Group;
  setExplodedAmount: (t: number) => void;
  setTableModeAmount: (t: number) => void;
  updateSteam: (elapsedSec: number) => void;
  dispose: () => void;
}

const BENGALI_OVAL_X = 1.24;
const BENGALI_OVAL_Z = 0.88;

/**
 * Evaluates the dome surface of an oval Bengal/Kolkata Biryani serving platter rice pile at (x, z).
 */
function getBengaliRicePlateY(x: number, z: number): number {
  const rx = 0.88 * BENGALI_OVAL_X;
  const rz = 0.87 * BENGALI_OVAL_Z;
  const t = Math.min(1, Math.hypot(x / rx, z / rz));
  const dome = 0.215 - Math.pow(t, 1.85) * 0.185;
  const falloff = Math.max(0, 1 - t * t);
  const fluff =
    (Math.sin(x * 7.6 + 0.4) * Math.cos(z * 7.4 - 0.3) * 0.017 +
      Math.sin((x - z) * 13.5) * 0.008) *
    falloff;
  return dome + fluff;
}

/**
 * Builds a glazed ivory-white oval scalloped 30-flute porcelain serving platter with outward-facing normals.
 */
function createScallopedPlateGeometry(): THREE.BufferGeometry {
  const segR = 26;
  const segTheta = 150;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= segR; ir++) {
    const t = ir / segR;
    let r: number;
    let y: number;
    let fluteAmp = 0;

    if (t <= 0.44) {
      const k = t / 0.44;
      r = k * 1.1;
      if (k < 0.6) {
        y = -0.068;
      } else {
        const lift = (k - 0.6) / 0.4;
        y = -0.068 + Math.pow(lift, 1.3) * 0.118;
        fluteAmp = Math.max(0, (lift - 0.48) / 0.52) * 0.022;
      }
    } else if (t <= 0.54) {
      const k = (t - 0.44) / 0.1;
      const lipAng = k * Math.PI;
      r = 1.09 + Math.sin(lipAng) * 0.022 - k * 0.022;
      y = 0.05 + Math.sin(lipAng) * 0.016 + k * 0.004;
      fluteAmp = 0.022;
    } else {
      const k = (t - 0.54) / 0.46;
      r = (1 - k) * 1.068;
      if (k < 0.24) {
        const drop = k / 0.24;
        y = 0.054 - drop * 0.096;
        fluteAmp = (1 - drop) * 0.018;
      } else {
        const floorK = (k - 0.24) / 0.76;
        y = -0.042 - floorK * 0.008;
        fluteAmp = 0;
      }
    }

    for (let it = 0; it <= segTheta; it++) {
      const theta = (it / segTheta) * Math.PI * 2;
      const scallop = fluteAmp * (0.55 + 0.45 * Math.sin(theta * 15)) * Math.abs(Math.sin(theta * 15));
      const rf = Math.max(0, r + scallop);
      const ry = y + (fluteAmp > 0.004 ? scallop * 0.22 : 0);
      positions.push(Math.sin(theta) * rf * BENGALI_OVAL_X, ry, Math.cos(theta) * rf * BENGALI_OVAL_Z);
    }
  }

  const stride = segTheta + 1;
  for (let ir = 0; ir < segR; ir++) {
    for (let it = 0; it < segTheta; it++) {
      const a = ir * stride + it;
      const b = a + 1;
      const c = (ir + 1) * stride + it;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  for (let ir = 0; ir <= segR; ir++) {
    const i0 = ir * stride;
    const i1 = i0 + segTheta;
    const nx = (norm.getX(i0) + norm.getX(i1)) * 0.5;
    const ny = (norm.getY(i0) + norm.getY(i1)) * 0.5;
    const nz = (norm.getZ(i0) + norm.getZ(i1)) * 0.5;
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / len, ny / len, nz / len);
    norm.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds the oval rice pillow surface + closed rounded underside matching getBengaliRicePlateY
 * so both assembled platter views and exploded views look lush from every angle.
 */
function createBengaliRiceBedGeometry(): THREE.BufferGeometry {
  const rings = 32;
  const segs = 64;
  const rx = 0.88 * BENGALI_OVAL_X;
  const rz = 0.87 * BENGALI_OVAL_Z;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const pushVertex = (x: number, y: number, z: number, shade: number) => {
    positions.push(x, y, z);
    uvs.push(0.5 + x / (rx * 2.02), 0.5 - z / (rz * 2.02));
    colors.push(shade, shade * 0.99, shade * 0.95);
  };

  pushVertex(0, getBengaliRicePlateY(0, 0), 0, 1.0);
  for (let ri = 1; ri <= rings; ri++) {
    const f = ri / rings;
    const shade = f > 0.78 ? 1.0 - ((f - 0.78) / 0.22) * 0.22 : 1.0;
    for (let si = 0; si <= segs; si++) {
      const theta = (si / segs) * Math.PI * 2;
      const x = Math.cos(theta) * rx * f;
      const z = Math.sin(theta) * rz * f;
      pushVertex(x, getBengaliRicePlateY(x, z), z, shade);
    }
  }

  const ringStride = segs + 1;
  for (let si = 0; si < segs; si++) {
    indices.push(0, 1 + si + 1, 1 + si);
  }
  for (let ri = 1; ri < rings; ri++) {
    const r0 = 1 + (ri - 1) * ringStride;
    const r1 = 1 + ri * ringStride;
    for (let si = 0; si < segs; si++) {
      const a = r0 + si;
      const b = r0 + si + 1;
      const c = r1 + si;
      const d = r1 + si + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  // Rounded underside edge band with cylindrical wrap UVs (zero stretched vertical stripes when exploded)
  const underBands: ReadonlyArray<{ s: number; y: number; v: number; ao: number }> = [
    { s: 1.0, y: 0.032, v: 0.14, ao: 0.76 },
    { s: 0.95, y: -0.008, v: 0.26, ao: 0.64 },
    { s: 0.82, y: -0.036, v: 0.4, ao: 0.5 },
  ];
  const underStart = positions.length / 3;
  for (let bi = 0; bi < underBands.length; bi++) {
    const b = underBands[bi];
    for (let si = 0; si <= segs; si++) {
      const uFrac = si / segs;
      const theta = uFrac * Math.PI * 2;
      const x = Math.cos(theta) * rx * b.s;
      const z = Math.sin(theta) * rz * b.s;
      const y = bi === 0 ? getBengaliRicePlateY(x, z) : b.y;
      positions.push(x, y, z);
      uvs.push(uFrac * 2.5, b.v);
      colors.push(b.ao, b.ao * 0.96, b.ao * 0.9);
    }
  }
  for (let bi = 0; bi < underBands.length - 1; bi++) {
    const r0 = underStart + bi * ringStride;
    const r1 = underStart + (bi + 1) * ringStride;
    for (let si = 0; si < segs; si++) {
      const a = r0 + si;
      const b = r0 + si + 1;
      const c = r1 + si;
      const d = r1 + si + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }
  const bottomIdx = positions.length / 3;
  positions.push(0, -0.044, 0);
  uvs.push(0.5, 0.5);
  colors.push(0.4, 0.37, 0.32);
  const lastBand = underStart + (underBands.length - 1) * ringStride;
  for (let si = 0; si < segs; si++) {
    indices.push(bottomIdx, lastBand + si, lastBand + si + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds an organically lumpy saffron-braised Bengali Chandramukhi Potato (Aloo).
 */
function createGoldenAlooGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.24, 34, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump =
      1 +
      0.065 * Math.sin(x * 11 + z * 9) +
      0.045 * Math.cos(y * 14 - x * 7) +
      0.03 * Math.sin(z * 16);
    pos.setXYZ(i, x * 1.06 * bump, y * 0.78 * bump, z * 0.96 * bump);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds an authentic Kolkata / Bengali Chicken Biryani oval platter matching the reference:
 * scalloped ivory-white oval porcelain serving dish, fluffy ivory & golden-saffron marbled
 * long-grain basmati dome, golden braised Chandramukhi Aloo (left-front), masala-braised chicken
 * piece (center-right) + back meat morsel, smooth glossy whole boiled egg (right), bright green
 * mint & cilantro leaves, crispy caramelized birista ribbons, and soft wispy vertical steam.
 */
export function createBengaliBiryaniRig(
  riceMaps: { map: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture },
  chickenMaps: { map: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture },
  alooMaps: { map: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture },
  steamPuffTex: THREE.Texture,
  isSoftwareGl: boolean,
  mintMaps?: { map: THREE.Texture; bumpMap: THREE.Texture }
): BengaliBiryaniRig {
  const root = new THREE.Group();
  const plateTiltGroup = new THREE.Group();
  root.add(plateTiltGroup);
  const disposables: Array<{ dispose: () => void }> = [];

  [riceMaps.map, riceMaps.bumpMap, riceMaps.roughnessMap].forEach((tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
  });

  const bHerbVeinNorm = createHerbVeinNormalMap();
  const bBiristaTex = createBiristaRibbonTexture();
  disposables.push(bHerbVeinNorm, bBiristaTex);

  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f0e7,
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.92,
    side: THREE.DoubleSide,
  });
  const riceMat = new THREE.MeshPhysicalMaterial({
    color: 0xefe6d0,
    map: riceMaps.map,
    bumpMap: riceMaps.bumpMap,
    bumpScale: 0.056,
    roughnessMap: riceMaps.roughnessMap,
    roughness: 0.56,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xfff5e4),
    vertexColors: true,
    envMapIntensity: 0.28,
  });
  const alooMat = new THREE.MeshPhysicalMaterial({
    color: 0xecc07b,
    map: alooMaps.map,
    bumpMap: alooMaps.bumpMap,
    bumpScale: 0.036,
    roughnessMap: alooMaps.roughnessMap,
    roughness: 0.42,
    metalness: 0.0,
    clearcoat: 0.16,
    clearcoatRoughness: 0.34,
    envMapIntensity: 0.62,
  });
  const eggMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4ead2,
    roughness: 0.32,
    metalness: 0.0,
    clearcoat: 0.16,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.62,
  });
  const chickenMat = new THREE.MeshPhysicalMaterial({
    color: 0xa86434,
    map: chickenMaps.map,
    bumpMap: chickenMaps.bumpMap,
    bumpScale: 0.062,
    roughnessMap: chickenMaps.roughnessMap,
    roughness: 0.54,
    metalness: 0.0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.36,
    vertexColors: true,
    envMapIntensity: 0.48,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.7,
    metalness: 0.01,
    envMapIntensity: 0.5,
  });
  const herbMat = new THREE.MeshStandardMaterial({
    color: mintMaps ? 0xdcead4 : 0x2e8536,
    map: mintMaps?.map ?? null,
    normalMap: bHerbVeinNorm,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.56,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });
  applyTwoSidedLeafShader(herbMat);
  const herbStemMat = new THREE.MeshStandardMaterial({
    color: 0x356e22,
    roughness: 0.68,
    metalness: 0.0,
  });
  const biristaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: bBiristaTex,
    roughness: 0.60,
    metalness: 0.0,
    envMapIntensity: 0.28,
    side: THREE.DoubleSide,
  });
  disposables.push(porcelainMat, riceMat, alooMat, eggMat, chickenMat, boneMat, herbMat, herbStemMat, biristaMat);

  // 1. Oval Scalloped White Porcelain Platter
  const plateGeo = createScallopedPlateGeometry();
  disposables.push(plateGeo);
  const plateMesh = new THREE.Mesh(plateGeo, porcelainMat);
  plateMesh.castShadow = !isSoftwareGl;
  plateMesh.receiveShadow = !isSoftwareGl;
  plateTiltGroup.add(plateMesh);

  // 2. Lush Oval Ivory & Golden-Saffron Basmati Rice Pillow + 3,200 Instanced Long Grains
  const riceCluster = new THREE.Group();
  const riceGeo = createBengaliRiceBedGeometry();
  disposables.push(riceGeo);
  const riceBed = new THREE.Mesh(riceGeo, riceMat);
  riceBed.receiveShadow = !isSoftwareGl;
  riceCluster.add(riceBed);

  const grainGeo = createBentBasmatiGrainGeo(0.92);
  const grainMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.0,
    sheen: 0.30,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xfff5e4),
    clearcoat: 0.06,
    clearcoatRoughness: 0.44,
    envMapIntensity: 0.34,
  });
  disposables.push(grainGeo, grainMat);

  const clingingGrainCount = 24;
  const plateGrainCount = (isSoftwareGl ? 3000 : 6000) - clingingGrainCount;
  const totalGrains = plateGrainCount + clingingGrainCount;
  const grains = new THREE.InstancedMesh(grainGeo, grainMat, totalGrains);

  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);
  const surfNorm = new THREE.Vector3();
  const alignQuat = new THREE.Quaternion();
  const localQuat = new THREE.Quaternion();
  const localEuler = new THREE.Euler();

  const ivoryPal = [new THREE.Color(0xefe6d0), new THREE.Color(0xf3ebda), new THREE.Color(0xe6d9bf)];
  const goldPal = [new THREE.Color(0xf0b43c), new THREE.Color(0xe8a832), new THREE.Color(0xe2982a)];
  const saffronPal = [new THREE.Color(0xd9822b), new THREE.Color(0xcf7622), new THREE.Color(0xe29232)];

  let seed = 919;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const eps = 0.016;
  const rxMax = 0.86 * BENGALI_OVAL_X;
  const rzMax = 0.85 * BENGALI_OVAL_Z;
  for (let i = 0; i < plateGrainCount; i++) {
    const theta = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand());
    const x = Math.cos(theta) * rxMax * rad;
    const z = Math.sin(theta) * rzMax * rad;
    const y = getBengaliRicePlateY(x, z);

    const dydx = (getBengaliRicePlateY(x + eps, z) - getBengaliRicePlateY(x - eps, z)) / (2 * eps);
    const dydz = (getBengaliRicePlateY(x, z + eps) - getBengaliRicePlateY(x, z - eps)) / (2 * eps);
    surfNorm.set(-dydx, 1, -dydz).normalize();
    alignQuat.setFromUnitVectors(upVec, surfNorm);

    // Fully random orientation (zero pinwheel pattern)
    localEuler.set((rand() - 0.5) * 0.65, rand() * Math.PI * 2, (rand() - 0.5) * 0.42);
    localQuat.setFromEuler(localEuler);

    dummy.position.set(x, y + 0.002 + rand() * 0.015, z);
    dummy.quaternion.copy(alignQuat).multiply(localQuat);
    const thick = 0.86 + rand() * 0.28;
    const len = 0.8 + rand() * 0.5;
    dummy.scale.set(thick, thick, len);
    dummy.updateMatrix();
    grains.setMatrixAt(i, dummy.matrix);

    const nx = x / rxMax;
    const ny = -z / rzMax;
    const streak =
      Math.sin(nx * 2.5 + Math.cos(ny * 2.1) * 1.1) * 0.52 +
      Math.cos(ny * 2.9 - Math.sin(nx * 2.2) * 0.9) * 0.48 +
      (rand() - 0.5) * 0.28;
    const pal = streak > 0.54 ? saffronPal : streak > 0.16 ? goldPal : ivoryPal;
    const chosen = pal[Math.floor(rand() * pal.length)].clone();
    const jitter = (rand() - 0.5) * 0.06;
    chosen.offsetHSL(jitter * 0.25, jitter * 0.6, jitter * 0.9);
    if (rad > 0.72) {
      chosen.multiplyScalar(1 - ((rad - 0.72) / 0.28) * 0.24);
    }
    grains.setColorAt(i, chosen);
  }
  riceCluster.add(grains);
  plateTiltGroup.add(riceCluster);

  // 3. Reference-Matched Bengali Trio: Golden Aloo (left), Braised Chicken (center-right), Boiled Egg (right)
  const showcaseGroup = new THREE.Group();

  // 3a. Signature Golden Saffron-Braised Whole Chandramukhi Aloo (left-front hero)
  const alooGeo = createGoldenAlooGeometry();
  disposables.push(alooGeo);
  const alooMesh = new THREE.Mesh(alooGeo, alooMat);
  alooMesh.castShadow = !isSoftwareGl;
  alooMesh.receiveShadow = !isSoftwareGl;
  alooMesh.scale.set(1.18, 1.06, 1.02);
  const alooX = -0.34;
  const alooZ = 0.14;
  const alooBaseY = getBengaliRicePlateY(alooX, alooZ) + 0.088;
  alooMesh.position.set(alooX, alooBaseY, alooZ);
  alooMesh.rotation.set(0.16, -0.32, -0.18);
  showcaseGroup.add(alooMesh);

  // 3b. Glossy Creamy-White Whole Hard-Boiled Egg (right shoulder hero)
  const eggGeo = new THREE.SphereGeometry(0.165, 30, 24);
  const ePos = eggGeo.attributes.position;
  for (let i = 0; i < ePos.count; i++) {
    const x = ePos.getX(i);
    const y = ePos.getY(i);
    const z = ePos.getZ(i);
    const taper = 1 - Math.max(0, y / 0.165) * 0.14;
    ePos.setXYZ(i, x * 0.94 * taper, y * 1.24, z * 0.94 * taper);
  }
  eggGeo.computeVertexNormals();
  disposables.push(eggGeo);
  const eggMesh = new THREE.Mesh(eggGeo, eggMat);
  eggMesh.castShadow = !isSoftwareGl;
  eggMesh.receiveShadow = !isSoftwareGl;
  const eggX = 0.62;
  const eggZ = -0.04;
  const eggBaseY = getBengaliRicePlateY(eggX, eggZ) + 0.095;
  eggMesh.position.set(eggX, eggBaseY, eggZ);
  eggMesh.rotation.set(0.32, 0.25, -0.36);
  showcaseGroup.add(eggMesh);

  // 3c. Masala-Braised Chicken Leg Piece nestled right between Aloo & Egg
  const chickenGeo = createChickenLegGeometry();
  const boneGeo = createChickenBoneGeometry();
  disposables.push(chickenGeo, boneGeo);
  const legGroup = new THREE.Group();
  const legMeat = new THREE.Mesh(chickenGeo, chickenMat);
  legMeat.rotation.y = Math.PI;
  legMeat.castShadow = !isSoftwareGl;
  legMeat.receiveShadow = !isSoftwareGl;
  const legBone = new THREE.Mesh(boneGeo, boneMat);
  legBone.rotation.y = Math.PI;
  legBone.scale.set(0.8, 0.66, 0.8);
  legBone.position.y = 0.05;
  legBone.castShadow = !isSoftwareGl;
  legGroup.add(legMeat, legBone);
  const legX = 0.18;
  const legZ = 0.14;
  const legY = getBengaliRicePlateY(legX, legZ) + 0.036;
  legGroup.position.set(legX, legY, legZ);
  legGroup.rotation.order = 'YXZ';
  legGroup.rotation.set(Math.PI * 0.5, -0.52, 0.08);
  legGroup.scale.set(1.16, 1.24, 0.94);
  showcaseGroup.add(legGroup);

  // 3d. Smaller tender roasted masala meat morsel peeking behind center (matches reference composition)
  const morselGeo = new THREE.SphereGeometry(0.115, 18, 14);
  const mPos = morselGeo.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    const mx = mPos.getX(i);
    const my = mPos.getY(i);
    const mz = mPos.getZ(i);
    const lump = 1 + 0.14 * Math.sin(mx * 18 + mz * 14) + 0.08 * Math.cos(my * 20);
    mPos.setXYZ(i, mx * 1.15 * lump, my * 0.88 * lump, mz * 0.95 * lump);
  }
  morselGeo.computeVertexNormals();
  disposables.push(morselGeo);
  const backMorsel = new THREE.Mesh(morselGeo, chickenMat);
  const morselX = -0.04;
  const morselZ = -0.34;
  const morselY = getBengaliRicePlateY(morselX, morselZ) + 0.058;
  backMorsel.position.set(morselX, morselY, morselZ);
  backMorsel.rotation.set(0.24, 0.6, -0.18);
  showcaseGroup.add(backMorsel);

  // Clinging loose grains resting lightly on potato dome & chicken flank
  for (let i = 0; i < clingingGrainCount; i++) {
    const idx = plateGrainCount + i;
    if (i < 12) {
      const a = rand() * Math.PI * 2;
      const d = rand() * 0.14;
      const dx = Math.cos(a) * d;
      const dz = Math.sin(a) * d;
      const domeOffsetY = Math.sqrt(Math.max(0.01, 0.25 * 0.25 - dx * dx - dz * dz)) * 0.78;
      dummy.position.set(alooX + dx, alooBaseY + domeOffsetY + 0.004, alooZ + dz);
      dummy.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI * 2, (rand() - 0.5) * 0.35);
    } else {
      const alongT = ((i - 12) / 12) * 0.26 - 0.04;
      const side = (rand() - 0.5) * 0.1;
      dummy.position.set(legX + alongT, legY + 0.11 + rand() * 0.03, legZ + side);
      dummy.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4);
    }
    dummy.scale.set(0.92, 0.92, 0.95);
    dummy.updateMatrix();
    grains.setMatrixAt(idx, dummy.matrix);
    grains.setColorAt(idx, i % 3 === 0 ? goldPal[0] : ivoryPal[i % ivoryPal.length]);
  }
  grains.instanceMatrix.needsUpdate = true;
  if (grains.instanceColor) grains.instanceColor.needsUpdate = true;
  grains.computeBoundingSphere();

  plateTiltGroup.add(showcaseGroup);

  // 4. Fresh Vibrant Mint Crown, Scattered Cilantro/Mint Leaves & Crispy Birista Ribbons
  const garnishGroup = new THREE.Group();
  const herbLeafGeo = createSerratedMintLeafGeometry(0.145, 0.24);
  const herbStemGeo = new THREE.CylinderGeometry(0.007, 0.01, 0.16, 6);
  const biristaGeo = createCrispyBiristaGeometry();
  disposables.push(herbLeafGeo, herbStemGeo, biristaGeo);

  // Crispy Golden-Brown Caramelized Onion Ribbons (Birista — fewer, clumped)
  const biristaCount = 34;
  const birista = new THREE.InstancedMesh(biristaGeo, biristaMat, biristaCount);
  const biristaPal = [
    new THREE.Color(0xf2d9ae),
    new THREE.Color(0xe6c38c),
    new THREE.Color(0xd5a86c),
    new THREE.Color(0xf6e2bf),
  ];
  const bClumps: Array<[number, number]> = [
    [-0.24, 0.24],
    [0.34, 0.14],
    [-0.18, -0.26],
  ];
  for (let i = 0; i < biristaCount; i++) {
    const cc = bClumps[i % bClumps.length];
    const bx = cc[0] + (rand() - 0.5) * 0.36;
    const bz = cc[1] + (rand() - 0.5) * 0.28;
    const by = getBengaliRicePlateY(bx, bz) + 0.024 + rand() * 0.018;

    const dydx = (getBengaliRicePlateY(bx + eps, bz) - getBengaliRicePlateY(bx - eps, bz)) / (2 * eps);
    const dydz = (getBengaliRicePlateY(bx, bz + eps) - getBengaliRicePlateY(bx, bz - eps)) / (2 * eps);
    surfNorm.set(-dydx, 1, -dydz).normalize();
    alignQuat.setFromUnitVectors(upVec, surfNorm);
    localEuler.set((rand() - 0.5) * 0.45, rand() * Math.PI * 2, (rand() - 0.5) * 0.45);
    localQuat.setFromEuler(localEuler);

    dummy.position.set(bx, by, bz);
    dummy.quaternion.copy(alignQuat).multiply(localQuat);
    dummy.scale.set(0.88 + rand() * 0.52, 1.0, 0.9 + rand() * 0.48);
    dummy.updateMatrix();
    birista.setMatrixAt(i, dummy.matrix);
    birista.setColorAt(i, biristaPal[Math.floor(rand() * biristaPal.length)]);
  }
  birista.instanceMatrix.needsUpdate = true;
  if (birista.instanceColor) birista.instanceColor.needsUpdate = true;
  garnishGroup.add(birista);

  // 10 Delicate Translucent Saffron Strands draped on Bengali biryani rice
  const bSaffronCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 0.002, 0),
    new THREE.Vector3(-0.012, 0.012, 0.014),
    new THREE.Vector3(0.018, 0.006, -0.006),
    new THREE.Vector3(0.044, 0.001, 0.008),
  ]);
  const bSaffronGeo = new THREE.TubeGeometry(bSaffronCurve, 12, 0.005, 8, false);
  disposables.push(bSaffronGeo);
  const bSaffronCols = [0xc8371a, 0xd44b1a, 0xe0601a];
  for (let i = 0; i < 10; i++) {
    const sm = new THREE.MeshStandardMaterial({
      color: bSaffronCols[i % bSaffronCols.length],
      roughness: 0.42,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    });
    disposables.push(sm);
    const st = new THREE.Mesh(bSaffronGeo, sm);
    const ang = (i / 10) * Math.PI * 2 + 0.25;
    const rad = 0.28 + (i % 3) * 0.16;
    const sx = Math.cos(ang) * rad * 1.1;
    const sz = Math.sin(ang) * rad * 0.78;
    st.position.set(sx, getBengaliRicePlateY(sx, sz) + 0.014, sz);
    st.rotation.set(0.14, ang * 1.5, (i % 2 === 0 ? 1 : -1) * 0.15);
    st.scale.setScalar(0.95 + (i % 3) * 0.18);
    garnishGroup.add(st);
  }

  // Central lush 3-leaf mint sprig draped horizontally over the rice dome
  const centerSprig = new THREE.Group();
  const csX = -0.05;
  const csZ = -0.04;
  const csY = getBengaliRicePlateY(csX, csZ) + 0.024;
  centerSprig.position.set(csX, csY, csZ);
  const sprigStem = new THREE.Mesh(herbStemGeo, herbStemMat);
  sprigStem.scale.set(1, 0.45, 1);
  sprigStem.rotation.x = 0.62;
  sprigStem.position.set(0, 0.008, 0);
  centerSprig.add(sprigStem);
  [
    { rotX: 1.24, rotY: -1.18, rotZ: -0.22, s: 1.02 },
    { rotX: 1.28, rotY: 1.12, rotZ: 0.22, s: 0.98 },
    { rotX: 1.36, rotY: 0.04, rotZ: 0.04, s: 0.88 },
  ].forEach((lf) => {
    const leaf = new THREE.Mesh(herbLeafGeo, herbMat);
    leaf.rotation.set(lf.rotX, lf.rotY, lf.rotZ);
    leaf.scale.setScalar(lf.s);
    leaf.position.set(0, 0.014, 0);
    centerSprig.add(leaf);
  });
  garnishGroup.add(centerSprig);

  // Scattered fresh mint & cilantro leaves resting flush against the rice slope
  const herbSpots: ReadonlyArray<{ x: number; z: number; rotY: number; s: number }> = [
    { x: -0.62, z: 0.24, rotY: -0.9, s: 0.82 },
    { x: -0.72, z: -0.08, rotY: -1.6, s: 0.74 },
    { x: -0.44, z: -0.32, rotY: -0.4, s: 0.80 },
    { x: 0.32, z: -0.36, rotY: 0.75, s: 0.78 },
    { x: 0.66, z: 0.20, rotY: 1.35, s: 0.80 },
    { x: 0.02, z: 0.40, rotY: 2.35, s: 0.78 },
    { x: 0.40, z: 0.34, rotY: 1.95, s: 0.72 },
  ];
  herbSpots.forEach((sp) => {
    const leaf = new THREE.Mesh(herbLeafGeo, herbMat);
    const hy = getBengaliRicePlateY(sp.x, sp.z) + 0.014;
    leaf.position.set(sp.x, hy, sp.z);
    leaf.rotation.set(0.14, sp.rotY, 0.08);
    leaf.scale.setScalar(sp.s);
    garnishGroup.add(leaf);
  });

  plateTiltGroup.add(garnishGroup);

  // 5. 48 (28 softwareGL) Camera-Facing ShaderMaterial Steam Particles
  const { mesh: steamMesh, updateSteam } = createBiryaniSteamSystem(
    steamPuffTex,
    isSoftwareGl,
    0.26,
    1.18,
    0.64,
    0.28,
    disposables
  );
  root.add(steamMesh);

  let currentExploded = 0;
  let currentTableMode = 0;

  const applyPartTransforms = () => {
    const clamped = Math.max(0, Math.min(1, currentExploded));
    const tableClamp = Math.max(0, Math.min(1, currentTableMode));

    // In Studio View, tilt toward viewer to showcase plating volume; flatten flush on table coaster
    plateTiltGroup.rotation.x = THREE.MathUtils.lerp(0.58, 0, tableClamp);

    riceCluster.position.y = clamped * 0.24;
    garnishGroup.position.y = clamped * 0.48;
    alooMesh.position.y = alooBaseY + clamped * 0.52;
    eggMesh.position.y = eggBaseY + clamped * 0.64;
    legGroup.position.y = legY + clamped * 0.58;
    backMorsel.position.y = morselY + clamped * 0.46;
  };

  const setExplodedAmount = (t: number) => {
    currentExploded = t;
    applyPartTransforms();
  };

  const setTableModeAmount = (t: number) => {
    currentTableMode = t;
    applyPartTransforms();
  };

  return {
    root,
    setExplodedAmount,
    setTableModeAmount,
    updateSteam,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

// =============================================================================
// VEG STEAMED MOMOS — Bamboo Steamer Basket, 5 Crescent Pleated Momos,
// Romaine Lettuce Bed, Black Ceramic Chili Dip Dish & Light Wood Chopsticks
// Reusable geometry builders shared by base showcase rig and Bamboo Unveil skin
// =============================================================================

export interface MomosSteamerRig {
  root: THREE.Group;
  setExplodedAmount: (t: number) => void;
  setTableModeAmount: (t: number) => void;
  updateSteam: (elapsedSec: number) => void;
  dispose: () => void;
}

/**
 * Builds a single hand-pleated crescent steamed momo dumpling geometry.
 * - u in [0, 1] along curved crescent spine (tapered tip -> plump belly -> tapered tip)
 * - v in [0, 1] around cross-section (bottom flat pad -> plump sides -> pinched pleated top seam ridge)
 * Physical 3D pleats along the crest catch top-left directional key light even before normal mapping.
 */
export function createPleatedMomoGeometry(
  length: number = 0.62,
  maxWidth: number = 0.25,
  height: number = 0.27,
  uSegs: number = 36,
  vSegs: number = 22,
  seed: number = 0
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const arcBend = 0.14 + Math.sin(seed * 2.3) * 0.02;
  const pleatCount = 8 + Math.round(Math.abs(Math.sin(seed * 4.1)) * 2);

  for (let iu = 0; iu <= uSegs; iu++) {
    const u = iu / uSegs;
    // Slight asymmetry: inner converging tip (u=0) slightly sharper than outer rounded tail (u=1)
    const sinU = Math.max(0, Math.sin(u * Math.PI));
    const taper = Math.pow(sinU, 0.78) * (0.86 + 0.22 * u);
    const spineX = (u - 0.5) * length;
    const spineZ = -sinU * arcBend + (u - 0.5) * 0.02;
    const localHalfW = Math.max(0.014, maxWidth * 0.5 * taper);
    const localH = Math.max(0.022, height * (0.28 + 0.72 * taper));
    const endPinch = sinU;

    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      // theta goes from 0 (top crest) -> PI (bottom center) -> 2*PI (back to top crest)
      const theta = v * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Belly profile: flattened base so dumpling seats flush on lettuce, plump rounded shoulders
      let yNorm = (cosT + 1) * 0.5; // 1 at top crest, 0 at bottom
      if (cosT < -0.25) {
        yNorm = Math.max(0, yNorm * 0.35);
      }

      // Softly pinched folded pleated seam crest along theta near 0 / 2*PI (plump, rounded — never jagged spikes)
      const crestFactor = Math.pow(Math.max(0, cosT), 2.2);
      const ridgePinch = 1 - crestFactor * 0.56;
      const pleatWave = Math.sin(u * Math.PI * 2 * pleatCount + seed * 1.9);
      const pleatDispZ = pleatWave * crestFactor * endPinch * 0.015 * (sinT >= 0 ? 1 : -0.6);
      const pleatDispY = pleatWave * crestFactor * endPinch * 0.007;
      // Slight S-curve ruffle along top seam
      const seamSwayZ = Math.sin(u * Math.PI * 2.0 + seed) * crestFactor * 0.012;

      // Cross-section width
      const zWidth = sinT * localHalfW * ridgePinch + pleatDispZ + seamSwayZ;
      const xPos = spineX + Math.sin(u * Math.PI * 2) * crestFactor * 0.005;
      const yPos =
        yNorm * localH +
        crestFactor * endPinch * 0.028 +
        pleatDispY;

      positions.push(xPos, yPos, spineZ + zWidth);
      // Map v so v=0.5 aligns with top crest seam (matching momoDough texture pleat band!)
      const texV = (v + 0.5) % 1;
      uvs.push(u, texV);
    }
  }

  const ring = vSegs + 1;
  for (let iu = 0; iu < uSegs; iu++) {
    for (let iv = 0; iv < vSegs; iv++) {
      const a = iu * ring + iv;
      const b = (iu + 1) * ring + iv;
      const c = (iu + 1) * ring + (iv + 1);
      const d = iu * ring + (iv + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeTangents();
  return geo;
}

/**
 * Builds a single cupped, ruffled romaine lettuce leaf geometry for lining the bamboo basket.
 */
export function createLettuceLeafGeometry(
  width: number = 0.56,
  length: number = 0.72,
  curlUp: number = 0.14,
  seed: number = 0
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 10, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.max(-1, Math.min(1, x / (width * 0.5))); // -1..1
    const v = Math.max(0, Math.min(1, (y + length * 0.5) / length)); // 0 base -> 1 ruffled tip
    // Gently cup upward along width and curl tip upward against the basket wall
    const cup = (u * u) * 0.048 + Math.pow(v, 1.9) * curlUp;
    const ruffle = Math.sin(v * 14.0 + u * 5.0 + seed) * 0.022 * Math.abs(u) * v;
    const crinkle = Math.cos(u * 6.0 + v * 9.0 + seed * 1.3) * 0.012 * v;
    pos.setZ(i, cup + ruffle + crinkle);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a honey-tan woven bamboo steamer tier (open basket OR topped with woven lid).
 */
export function createBambooBasketGroup(
  texPack: MomosPbrTexturePack,
  outerRadius: number,
  wallHeight: number,
  thickness: number,
  hasLid: boolean,
  isSoftwareGl: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();
  const innerRadius = outerRadius - thickness;
  const segs = isSoftwareGl ? 40 : 64;

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.bambooWall.map,
    bumpMap: texPack.bambooWall.bumpMap,
    bumpScale: 0.018,
    roughnessMap: texPack.bambooWall.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.58,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xc99c62,
    bumpMap: texPack.bambooWall.bumpMap,
    bumpScale: 0.01,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.52,
  });

  const innerWallMat = new THREE.MeshStandardMaterial({
    color: 0xa67943,
    bumpMap: texPack.bambooWall.bumpMap,
    bumpScale: 0.012,
    roughness: 0.80,
    metalness: 0.0,
    side: THREE.BackSide,
    envMapIntensity: 0.36,
  });

  // Lathe wall profile: double-band rim chamfer so highlight catches both outer rim & upper lip
  const wallProfile = [
    new THREE.Vector2(innerRadius, 0.02),
    new THREE.Vector2(outerRadius, 0.0),
    new THREE.Vector2(outerRadius + 0.008, wallHeight * 0.48),
    new THREE.Vector2(outerRadius - 0.002, wallHeight * 0.51),
    new THREE.Vector2(outerRadius + 0.006, wallHeight * 0.53),
    new THREE.Vector2(outerRadius + 0.004, wallHeight - 0.016),
    new THREE.Vector2(outerRadius - thickness * 0.35, wallHeight),
    new THREE.Vector2(innerRadius + thickness * 0.25, wallHeight),
    new THREE.Vector2(innerRadius, wallHeight - 0.018),
    new THREE.Vector2(innerRadius, 0.02),
  ];
  const wallGeo = new THREE.LatheGeometry(wallProfile, segs);
  // Rotate so front vertical staple stitch (u = 0.5) faces camera (+Z)
  wallGeo.rotateY(-Math.PI * 0.5);
  wallGeo.computeVertexNormals();
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.castShadow = !isSoftwareGl;
  wallMesh.receiveShadow = !isSoftwareGl;
  group.add(wallMesh);

  // Subtle recessed inner liner band for authentic double-ply bamboo depth
  const innerRimGeo = new THREE.CylinderGeometry(innerRadius - 0.002, innerRadius - 0.002, wallHeight * 0.94, segs, 1, true);
  innerRimGeo.translate(0, wallHeight * 0.49, 0);
  const innerRim = new THREE.Mesh(innerRimGeo, innerWallMat);
  group.add(innerRim);

  // Top bevelled reinforcement hoop strip
  const topHoopGeo = new THREE.TorusGeometry(outerRadius - thickness * 0.48, thickness * 0.44, 10, segs);
  topHoopGeo.rotateX(Math.PI / 2);
  topHoopGeo.translate(0, wallHeight - 0.004, 0);
  const topHoop = new THREE.Mesh(topHoopGeo, rimMat);
  topHoop.castShadow = !isSoftwareGl;
  group.add(topHoop);

  // Slatted bamboo interior floor seated closer to the table contact plane
  const floorGeo = new THREE.CylinderGeometry(innerRadius + 0.01, innerRadius + 0.01, 0.026, segs);
  floorGeo.translate(0, 0.044, 0);
  const slatMat = new THREE.MeshStandardMaterial({
    color: 0x9b6d3c,
    map: texPack.bambooLid.map,
    bumpMap: texPack.bambooLid.bumpMap,
    bumpScale: 0.016,
    roughness: 0.78,
    metalness: 0.0,
  });
  const floorMesh = new THREE.Mesh(floorGeo, slatMat);
  floorMesh.receiveShadow = !isSoftwareGl;
  group.add(floorMesh);

  disposables.push(wallMat, rimMat, innerWallMat, wallGeo, innerRimGeo, topHoopGeo, floorGeo, slatMat);

  if (hasLid) {
    const lidMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texPack.bambooLid.map,
      bumpMap: texPack.bambooLid.bumpMap,
      bumpScale: 0.022,
      roughnessMap: texPack.bambooLid.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.56,
    });
    const lidDiskGeo = new THREE.CylinderGeometry(outerRadius - thickness * 0.25, outerRadius - thickness * 0.25, 0.04, segs);
    lidDiskGeo.translate(0, wallHeight - 0.024, 0);
    const lidDisk = new THREE.Mesh(lidDiskGeo, lidMat);
    lidDisk.castShadow = !isSoftwareGl;
    lidDisk.receiveShadow = !isSoftwareGl;

    // Arched woven bamboo lid handle strap
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24, wallHeight - 0.008, 0),
      new THREE.Vector3(-0.14, wallHeight + 0.11, 0),
      new THREE.Vector3(0, wallHeight + 0.135, 0),
      new THREE.Vector3(0.14, wallHeight + 0.11, 0),
      new THREE.Vector3(0.24, wallHeight - 0.008, 0),
    ]);
    const handleGeo = new THREE.TubeGeometry(handleCurve, 20, 0.026, 8, false);
    const handleMesh = new THREE.Mesh(handleGeo, rimMat);
    handleMesh.castShadow = !isSoftwareGl;
    group.add(lidDisk, handleMesh);

    disposables.push(lidMat, lidDiskGeo, handleGeo);
  }

  return group;
}

/**
 * Builds the small black glazed ceramic square dipping dish with glossy dark-red chili-garlic chutney
 * and bright green scallion garnish corner (lower-left in reference photo).
 */
export function createChiliDishGroup(
  texPack: MomosPbrTexturePack,
  isSoftwareGl: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();

  const dishMat = new THREE.MeshPhysicalMaterial({
    color: 0x161414,
    roughness: 0.26,
    metalness: 0.04,
    clearcoat: 0.62,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.95,
  });

  // Outer chamfered rounded-square stoneware body
  const outerShape = new THREE.Shape();
  const s = 0.38;
  const r = 0.075;
  outerShape.moveTo(-s + r, -s);
  outerShape.lineTo(s - r, -s);
  outerShape.quadraticCurveTo(s, -s, s, -s + r);
  outerShape.lineTo(s, s - r);
  outerShape.quadraticCurveTo(s, s, s - r, s);
  outerShape.lineTo(-s + r, s);
  outerShape.quadraticCurveTo(-s, s, -s, s - r);
  outerShape.lineTo(-s, -s + r);
  outerShape.quadraticCurveTo(-s, -s, -s + r, -s);

  const wellHole = new THREE.Path();
  const ws = 0.31;
  const wr = 0.05;
  wellHole.moveTo(-ws + wr, -ws);
  wellHole.lineTo(ws - wr, -ws);
  wellHole.quadraticCurveTo(ws, -ws, ws, -ws + wr);
  wellHole.lineTo(ws, ws - wr);
  wellHole.quadraticCurveTo(ws, ws, ws - wr, ws);
  wellHole.lineTo(-ws + wr, ws);
  wellHole.quadraticCurveTo(-ws, ws, -ws, ws - wr);
  wellHole.lineTo(-ws, -ws + wr);
  wellHole.quadraticCurveTo(-ws, -ws, -ws + wr, -ws);
  outerShape.holes.push(wellHole);

  const rimGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.145,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.018,
    bevelThickness: 0.018,
  });
  rimGeo.rotateX(-Math.PI / 2);
  rimGeo.translate(0, 0.018, 0);
  const rimMesh = new THREE.Mesh(rimGeo, dishMat);
  rimMesh.castShadow = !isSoftwareGl;
  rimMesh.receiveShadow = !isSoftwareGl;

  // Solid base slab inside dish
  const baseGeo = new THREE.BoxGeometry(0.70, 0.055, 0.70);
  baseGeo.translate(0, 0.028, 0);
  const baseMesh = new THREE.Mesh(baseGeo, dishMat);

  // Subtle ceramic inner divider ridge separating chili dip & small scallion corner (matches photo!)
  const divGeo = new THREE.BoxGeometry(0.62, 0.088, 0.032);
  divGeo.translate(0, 0.088, -0.17);
  const divMesh = new THREE.Mesh(divGeo, dishMat);

  // Glossy dark-red chili-garlic chutney pool filling main square well
  const dipMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texPack.chiliDip.map,
    bumpMap: texPack.chiliDip.bumpMap,
    bumpScale: 0.018,
    roughnessMap: texPack.chiliDip.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    clearcoat: 0.90,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.15,
  });
  const dipGeo = new THREE.PlaneGeometry(0.62, 0.48, 12, 12);
  const dipPos = dipGeo.attributes.position;
  for (let i = 0; i < dipPos.count; i++) {
    const px = dipPos.getX(i);
    const py = dipPos.getY(i);
    dipPos.setZ(i, Math.sin(px * 14 + py * 10) * 0.009 + Math.cos(px * 22 - py * 18) * 0.005);
  }
  dipGeo.rotateX(-Math.PI / 2);
  dipGeo.computeVertexNormals();
  dipGeo.translate(0, 0.118, 0.08);
  const dipMesh = new THREE.Mesh(dipGeo, dipMat);
  dipMesh.receiveShadow = !isSoftwareGl;

  // Chopped green spring onion rings in rear corner compartment
  const scallionMat = new THREE.MeshStandardMaterial({
    color: 0x5aa42d,
    roughness: 0.48,
    metalness: 0.0,
  });
  const scallionGeo = new THREE.TorusGeometry(0.034, 0.013, 6, 12);
  const scallionOffsets = [
    [-0.16, 0.092, -0.24, 0.25],
    [-0.07, 0.096, -0.23, -0.4],
    [0.02, 0.094, -0.25, 0.6],
    [0.11, 0.095, -0.23, -0.2],
    [-0.11, 0.106, -0.255, 0.9],
    [0.06, 0.104, -0.24, -0.7],
  ];
  for (const [sx, sy, sz, rot] of scallionOffsets) {
    const sc = new THREE.Mesh(scallionGeo, scallionMat);
    sc.position.set(sx, sy, sz);
    sc.rotation.set(Math.PI * 0.46 + rot * 0.2, rot, 0.15);
    group.add(sc);
  }

  group.add(rimMesh, baseMesh, divMesh, dipMesh);
  disposables.push(dishMat, rimGeo, baseGeo, divGeo, dipMat, dipGeo, scallionMat, scallionGeo);
  return group;
}

/**
 * Builds the pair of light honey wood chopsticks with white-and-blue ceramic handle bands
 * resting diagonally at lower-right (matching reference photo).
 */
export function createChopsticksGroup(
  texPack: MomosPbrTexturePack,
  isSoftwareGl: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();
  const stickMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.chopstick.map,
    bumpMap: texPack.chopstick.bumpMap,
    bumpScale: 0.008,
    roughness: 0.44,
    metalness: 0.0,
    envMapIntensity: 0.62,
  });

  const stickGeo = new THREE.CylinderGeometry(0.036, 0.017, 2.35, 8);
  // Lay flat along X axis with thick decorative band end at +X (pointing upper-right matching reference photo)
  stickGeo.rotateZ(-Math.PI / 2);

  const stickA = new THREE.Mesh(stickGeo, stickMat);
  stickA.position.set(0, 0.028, -0.055);
  stickA.rotation.y = -0.022;
  stickA.castShadow = !isSoftwareGl;
  stickA.receiveShadow = !isSoftwareGl;

  const stickB = new THREE.Mesh(stickGeo, stickMat);
  stickB.position.set(0.03, 0.028, 0.085);
  stickB.rotation.y = 0.038;
  stickB.castShadow = !isSoftwareGl;
  stickB.receiveShadow = !isSoftwareGl;

  group.add(stickA, stickB);
  disposables.push(stickMat, stickGeo);
  return group;
}

export function createMomosSteamerRig(
  texPack: MomosPbrTexturePack,
  steamPuffTex: THREE.Texture,
  isSoftwareGl: boolean
): MomosSteamerRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Steamer base sits at y = -0.34 in studio showcase (centered visually), shifts to y = 0 in table mode
  const basketGroup = new THREE.Group();
  const basketMeshGroup = createBambooBasketGroup(texPack, 1.04, 0.44, 0.068, false, isSoftwareGl, disposables);
  basketGroup.add(basketMeshGroup);

  // Subtle dark contact AO disc under basket
  const contactDiscTex = createSoftDiscTexture('rgba(8,4,2,0.82)', 'rgba(8,4,2,0.34)');
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactDiscTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });
  const basketShadowGeo = new THREE.PlaneGeometry(2.38, 2.38);
  basketShadowGeo.rotateX(-Math.PI / 2);
  const basketShadow = new THREE.Mesh(basketShadowGeo, shadowMat);
  basketShadow.position.set(0.04, 0.002, 0.06);
  disposables.push(contactDiscTex, shadowMat, basketShadowGeo);

  // Resting second bamboo tier/lid upper-left behind/beside the open basket (exact photo placement!)
  const sideLidGroup = createBambooBasketGroup(texPack, 0.88, 0.52, 0.058, true, isSoftwareGl, disposables);
  sideLidGroup.position.set(-1.58, 0, -1.24);
  sideLidGroup.rotation.y = 0.52;
  const lidShadowGeo = new THREE.PlaneGeometry(2.15, 2.15);
  lidShadowGeo.rotateX(-Math.PI / 2);
  const lidShadow = new THREE.Mesh(lidShadowGeo, shadowMat);
  lidShadow.position.set(-1.56, 0.002, -1.22);
  disposables.push(lidShadowGeo);

  // Romaine lettuce leaf bed lining the bamboo basket
  const lettuceGroup = new THREE.Group();
  const lettuceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.lettuce.map,
    bumpMap: texPack.lettuce.bumpMap,
    bumpScale: 0.022,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.52,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });
  const lettuceGeos = [
    createLettuceLeafGeometry(0.76, 1.02, 0.28, 0.4),
    createLettuceLeafGeometry(0.72, 0.96, 0.26, 1.9),
  ];
  // Full dark-green lettuce cushion disc under leaves so no bare brown floor slats peek through
  const floorLeafGeo = new THREE.CircleGeometry(0.95, 28);
  floorLeafGeo.rotateX(-Math.PI / 2);
  const floorLeafMat = new THREE.MeshStandardMaterial({
    color: 0x3b761c,
    roughness: 0.62,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });
  const floorLeaf = new THREE.Mesh(floorLeafGeo, floorLeafMat);
  floorLeaf.position.y = 0.086;
  lettuceGroup.add(floorLeaf);
  disposables.push(lettuceMat, floorLeafGeo, floorLeafMat, ...lettuceGeos);

  const leafCount = 14;
  for (let i = 0; i < leafCount; i++) {
    const angle = (i / leafCount) * Math.PI * 2 + 0.14;
    const leaf = new THREE.Mesh(lettuceGeos[i % 2], lettuceMat);
    const rad = i % 2 === 0 ? 0.48 : 0.40;
    leaf.position.set(Math.cos(angle) * rad, 0.10 + (i % 3) * 0.02, Math.sin(angle) * rad);
    leaf.rotation.y = -angle + Math.PI * 0.5;
    leaf.rotation.x = 0.34 + (i % 2) * 0.14;
    leaf.rotation.z = Math.sin(i * 2.1) * 0.16;
    leaf.scale.setScalar(1.02 + (i % 3) * 0.07);
    leaf.castShadow = !isSoftwareGl;
    leaf.receiveShadow = !isSoftwareGl;
    lettuceGroup.add(leaf);
  }

  // Savory veg filling ring (visible in Explode mode matching 'veg-filling' callout!)
  const fillingGroup = new THREE.Group();
  const cabbageMat = new THREE.MeshStandardMaterial({ color: 0xd9e0b8, roughness: 0.58 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xde6e24, roughness: 0.54 });
  const onionMat = new THREE.MeshStandardMaterial({ color: 0x4f8e2e, roughness: 0.52 });
  const cubeGeo = new THREE.BoxGeometry(0.068, 0.044, 0.058);
  disposables.push(cabbageMat, carrotMat, onionMat, cubeGeo);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 0.24 + (i % 3) * 0.16;
    const mat = i % 4 === 0 ? carrotMat : i % 3 === 0 ? onionMat : cabbageMat;
    const bit = new THREE.Mesh(cubeGeo, mat);
    bit.position.set(Math.cos(a) * r, 0.21 + (i % 2) * 0.028, Math.sin(a) * r);
    bit.rotation.set(i * 0.7, i * 1.1, i * 0.4);
    fillingGroup.add(bit);
  }
  fillingGroup.visible = false;

  // 5 crescent-shaped, hand-pleated steamed dumplings in a radial flower/star pattern
  // Matching exact reference photo layout (starting at 12 o'clock pointing inward toward center!)
  const momosGroup = new THREE.Group();
  const momoMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texPack.momoDough.map,
    normalMap: texPack.momoDough.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: texPack.momoDough.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    clearcoat: 0.26,
    clearcoatRoughness: 0.40,
    sheen: 0.26,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color('#f7ecda'),
    envMapIntensity: 0.78,
  });
  disposables.push(momoMat);

  const momoCount = 5;
  const momoEntries: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; angle: number }> = [];
  for (let i = 0; i < momoCount; i++) {
    const geo = createPleatedMomoGeometry(0.74, 0.36, 0.34, 38, 24, i * 1.37);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, momoMat);
    const angle = -Math.PI * 0.5 + (i / momoCount) * Math.PI * 2 + (i === 0 ? -0.05 : 0);
    const rad = 0.45;
    const baseX = Math.cos(angle) * rad;
    const baseZ = Math.sin(angle) * rad;
    const baseY = 0.188;
    mesh.position.set(baseX, baseY, baseZ);
    // Point inner crescent tip straight toward the center flower axis
    mesh.rotation.y = -angle;
    mesh.rotation.z = Math.sin(i * 2.7) * 0.04;
    const scaleJitter = 0.96 + (i % 3) * 0.045;
    mesh.scale.set(scaleJitter, 1.0 + (i % 2) * 0.04, scaleJitter);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    momosGroup.add(mesh);
    momoEntries.push({ mesh, baseX, baseY, baseZ, angle });
  }

  // Lower-left black square ceramic chili-garlic chutney dish
  const chiliDish = createChiliDishGroup(texPack, isSoftwareGl, disposables);
  chiliDish.position.set(-1.38, 0, 0.86);
  chiliDish.rotation.y = 0.56;
  const dishShadowGeo = new THREE.PlaneGeometry(1.16, 1.16);
  dishShadowGeo.rotateX(-Math.PI / 2);
  const dishShadow = new THREE.Mesh(dishShadowGeo, shadowMat);
  dishShadow.position.set(-1.36, 0.002, 0.88);
  disposables.push(dishShadowGeo);

  // Lower-right diagonal honey wood chopsticks with white-blue handle band
  const chopsticks = createChopsticksGroup(texPack, isSoftwareGl, disposables);
  chopsticks.position.set(1.06, 0, 1.12);
  chopsticks.rotation.y = 0.62;

  // Soft warm steam wisps tinted by the top-left key light (kept subtle so dumplings stay razor sharp)
  const { mesh: steamMesh, updateSteam } = createBiryaniSteamSystem(
    steamPuffTex,
    isSoftwareGl,
    0.42,
    1.15,
    0.82,
    0.10,
    disposables
  );

  // Subtle dark slate ground disc visible only in showcase (hidden on the dining walnut table)
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.slate.map,
    bumpMap: texPack.slate.bumpMap,
    bumpScale: 0.015,
    roughnessMap: texPack.slate.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });
  const slateGeo = new THREE.CircleGeometry(5.6, 48);
  slateGeo.rotateX(-Math.PI / 2);
  const slatePlane = new THREE.Mesh(slateGeo, slateMat);
  slatePlane.position.y = -0.003;
  slatePlane.receiveShadow = !isSoftwareGl;
  disposables.push(slateMat, slateGeo);

  const stageGroup = new THREE.Group();
  stageGroup.add(
    slatePlane,
    basketShadow,
    lidShadow,
    dishShadow,
    basketGroup,
    sideLidGroup,
    lettuceGroup,
    fillingGroup,
    momosGroup,
    chiliDish,
    chopsticks,
    steamMesh
  );
  root.add(stageGroup);

  let currentExploded = 0;
  let currentTableMode = 0;

  const applyTransforms = () => {
    const exp = Math.max(0, Math.min(1, currentExploded));
    const tbl = Math.max(0, Math.min(1, currentTableMode));

    // Studio showcase drops slightly so steamer centers cleanly in viewport; table mode rests flush at y = 0
    stageGroup.position.y = THREE.MathUtils.lerp(-0.34, 0.0, tbl);
    slatePlane.visible = tbl < 0.85;

    basketGroup.position.y = -exp * 0.22;
    lettuceGroup.position.y = exp * 0.14;
    fillingGroup.visible = exp > 0.06;
    fillingGroup.position.y = exp * 0.36;
    momosGroup.position.y = exp * 0.62;
    for (const m of momoEntries) {
      const spread = 1 + exp * 0.22;
      m.mesh.position.set(m.baseX * spread, m.baseY, m.baseZ * spread);
    }
    steamMesh.visible = exp < 0.35;
  };

  applyTransforms();

  return {
    root,
    setExplodedAmount: (t: number) => {
      currentExploded = t;
      applyTransforms();
    },
    setTableModeAmount: (t: number) => {
      currentTableMode = t;
      applyTransforms();
    },
    updateSteam,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export interface MomoPlateRig {
  root: THREE.Group;
  stageGroup: THREE.Group;
  plateGroup: THREE.Group;
  plateMesh: THREE.Mesh;
  plateMaterial: THREE.MeshStandardMaterial;
  momoMeshes: THREE.Mesh[];
  momoMaterials: THREE.MeshPhysicalMaterial[];
  bowlGroup: THREE.Group;
  bowlOuterMat: THREE.MeshStandardMaterial;
  bowlInnerMat: THREE.MeshPhysicalMaterial;
  sauceMesh: THREE.Mesh;
  setExplodedAmount: (t: number) => void;
  setTableModeAmount: (t: number) => void;
  updateSteam: (elapsedSec: number, cameraQuat?: THREE.Quaternion) => void;
  dispose: () => void;
}

/**
 * Builds a hollow curved diagonal-cut spring-onion tube segment with two-tone vertex colors
 * (outer dark green wall, pale green-yellow inner lumen #cfe39b and cut bevels).
 */
function createDiagonalSpringOnionGeometry(): THREE.BufferGeometry {
  const segR = 14;
  const outerR = 0.052;
  const innerR = 0.036;
  const halfLen = 0.042;
  const slope = 0.022; // ~30 deg diagonal knife cut

  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const cOuter = new THREE.Color('#5a8f28');
  const cMid = new THREE.Color('#86b83c');
  const cInner = new THREE.Color('#cfe39b');

  // Rings: 0=outer-bottom, 1=outer-top, 2=inner-top, 3=inner-bottom
  const pushRing = (rad: number, signY: number, col: THREE.Color, vCoord: number, bend: number) => {
    for (let i = 0; i <= segR; i++) {
      const a = (i / segR) * Math.PI * 2;
      const oval = 1.0 + Math.sin(a * 2) * 0.08;
      const x = Math.cos(a) * rad * oval;
      const z = Math.sin(a) * rad * 0.88 + bend;
      const y = signY * halfLen + Math.cos(a) * slope;
      positions.push(x, y, z);
      colors.push(col.r, col.g, col.b);
      uvs.push(i / segR, vCoord);
    }
  };

  pushRing(outerR, -1, cOuter, 0.0, 0.0);
  pushRing(outerR * 0.96, 1, cMid, 1.0, 0.008);
  pushRing(innerR * 0.96, 1, cInner, 1.0, 0.008);
  pushRing(innerR, -1, cInner, 0.0, 0.0);

  const row = segR + 1;
  const stitch = (r0: number, r1: number) => {
    for (let i = 0; i < segR; i++) {
      const a = r0 * row + i;
      const b = a + 1;
      const c = r1 * row + i;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  };
  stitch(0, 1); // outer wall
  stitch(1, 2); // top diagonal cut rim
  stitch(2, 3); // inner hollow wall
  stitch(3, 0); // bottom diagonal cut rim

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.rotateZ(Math.PI * 0.42); // lie naturally on side/angled rather than standing straight up
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a flat slightly-curled 3-lobed serrated coriander leaf cluster with petiole stem.
 * Textured via corianderMap + corianderNormalMap (alphaTest serrated cutout).
 */
function createCorianderClusterGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.18, 0.18, 4, 4);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    // Gentle natural wilted curl so leaves lie flat hugging momo curves
    const y = Math.pow(r / 0.11, 2) * 0.016 + Math.sin(x * 32) * 0.005 - z * 0.03;
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Evaluates irregular hand-cleaved slate rim radius & notched chips.
 * Shared so slate plate & Skin 1 (Slate Classic) foil ring match identically.
 */
export function getSlatePlateEdgeFactor(angle: number): { deltaR: number; deltaY: number } {
  const natural =
    Math.sin(angle * 5 + 0.35) * 0.032 +
    Math.sin(angle * 11 + 1.85) * 0.022 +
    Math.cos(angle * 19 - 0.72) * 0.014 +
    Math.sin(angle * 29 + 0.90) * 0.007;
  // 4 distinct hand-cleaved chipped notches around perimeter
  const notches = [0.42, 1.85, 3.45, 5.02];
  let chip = 0;
  for (let i = 0; i < notches.length; i++) {
    const d = Math.atan2(Math.sin(angle - notches[i]), Math.cos(angle - notches[i]));
    chip -= Math.exp(-Math.pow(d / 0.16, 2)) * (0.045 + (i % 2) * 0.022);
  }
  const deltaR = natural + chip;
  const deltaY = Math.sin(angle * 9 + 1.7) * 0.007 + chip * 0.14;
  return { deltaR, deltaY };
}

/**
 * Creates the procedural "Chicken Pan Fried Momo" (`momo`) plate rig.
 * Photoreal rebuild: thick irregular notched cleaved slate plate, 6 plump pleated
 * dumplings (4 crescents + 2 purses) with dual dough + patchy satin chilli-garlic glaze
 * shells, raycasted diagonal hollow spring-onion segments, flat serrated coriander clusters,
 * instanced dark-red chilli flecks, terracotta+teal bowl with chunky mounded chilli-crisp
 * paste & irregular minced chunks, weathered knotted chopsticks, frayed crumpled burlap,
 * and subtle warm steam wisps.
 */
export function createMomoPlateRig(
  texPack: MomoPlateTexturePack,
  steamPuffTex: THREE.Texture,
  isSoftwareGl: boolean
): MomoPlateRig {
  const root = new THREE.Group();
  const stageGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const rng = momoMulberry32(7717);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // Soft + tight contact shadow helper (two-layer grounding rule)
  const tightShadowTex = createSoftDiscTexture('rgba(6,5,5,0.92)', 'rgba(6,5,5,0.36)');
  const wideShadowTex = createSoftDiscTexture('rgba(6,5,5,0.58)', 'rgba(6,5,5,0.0)');
  const tightShadowMat = new THREE.MeshBasicMaterial({
    map: tightShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
  });
  const wideShadowMat = new THREE.MeshBasicMaterial({
    map: wideShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  });
  const unitShadowGeo = new THREE.PlaneGeometry(1, 1);
  unitShadowGeo.rotateX(-Math.PI / 2);
  disposables.push(tightShadowTex, wideShadowTex, tightShadowMat, wideShadowMat, unitShadowGeo);

  const addDualShadow = (parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sz: number) => {
    const tight = new THREE.Mesh(unitShadowGeo, tightShadowMat);
    tight.position.set(x, y + 0.001, z);
    tight.scale.set(sx, 1, sz);
    const wide = new THREE.Mesh(unitShadowGeo, wideShadowMat);
    wide.position.set(x + 0.03, y, z + 0.025);
    wide.scale.set(sx * 1.38, 1, sz * 1.38);
    parent.add(wide, tight);
  };

  // 1. Thick hand-cleaved dark slate plate with lighter dusty chipped bevel
  const plateGroup = new THREE.Group();
  const plateSegs = isSoftwareGl ? 64 : 96;
  const platePts = MOMO_PLATE.rimPoints.map((p) => new THREE.Vector2(p.r, p.y));
  const plateGeo = new THREE.LatheGeometry(platePts, plateSegs);
  const pPos = plateGeo.attributes.position as THREE.BufferAttribute;
  const pColors = new Float32Array(pPos.count * 3);
  const cSlateTop = new THREE.Color('#8e929b');
  const cSlateChip = new THREE.Color('#c8ccd4'); // lighter rougher cleaved bevel
  for (let i = 0; i < pPos.count; i++) {
    const x = pPos.getX(i);
    const y = pPos.getY(i);
    const z = pPos.getZ(i);
    const r = Math.hypot(x, z);
    let edgeBlend = 0;
    if (r > 1.28) {
      const a = Math.atan2(z, x);
      const { deltaR, deltaY } = getSlatePlateEdgeFactor(a);
      edgeBlend = Math.min(1, (r - 1.28) / 0.30);
      const nr = r + deltaR * edgeBlend;
      const factor = nr / Math.max(1e-5, r);
      const ny = y > 0.015 ? y + deltaY * edgeBlend : y;
      pPos.setXYZ(i, x * factor, ny, z * factor);
    }
    // Lighter dusty cleavage tone along vertical/chipped bevel
    const bevelTone = r > 1.44 && y > 0.008 && y < 0.145 ? Math.min(1, edgeBlend * 0.9) : 0;
    tmpColor.copy(cSlateTop).lerp(cSlateChip, bevelTone * 0.78);
    pColors[i * 3] = tmpColor.r;
    pColors[i * 3 + 1] = tmpColor.g;
    pColors[i * 3 + 2] = tmpColor.b;
  }
  plateGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
  smoothLatheSeamNormals(plateGeo, plateSegs, platePts.length);
  const plateMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: texPack.slateMap,
    normalMap: texPack.slateNormalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: texPack.slateRoughnessMap,
    roughness: 1.0, // map spans ~0.75–0.90
    metalness: 0.05,
    envMapIntensity: 0.44,
  });
  const plateMesh = new THREE.Mesh(plateGeo, plateMaterial);
  plateMesh.castShadow = !isSoftwareGl;
  plateMesh.receiveShadow = !isSoftwareGl;
  plateGroup.add(plateMesh);
  addDualShadow(plateGroup, 0, -0.002, 0, MOMO_PLATE.radius * 2.18, MOMO_PLATE.radius * 2.18);
  disposables.push(plateGeo, plateMaterial);

  // Subtle dark oil smudges on slate under/around the momo cluster
  const smudgeGeo = new THREE.CircleGeometry(0.42, 24);
  smudgeGeo.rotateX(-Math.PI / 2);
  const smudgeMat = new THREE.MeshPhysicalMaterial({
    color: 0x260c07,
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const smudgeCoords: Array<[number, number, number, number]> = [
    [0.24, -0.18, 1.35, 1.05],
    [-0.12, 0.28, 0.92, 0.78],
    [0.62, 0.32, 0.85, 0.72],
  ];
  for (const [sx, sz, rx, rz] of smudgeCoords) {
    const sm = new THREE.Mesh(smudgeGeo, smudgeMat);
    sm.position.set(sx, MOMO_PLATE.topY + 0.002, sz);
    sm.scale.set(rx, 1, rz);
    sm.rotation.y = rng() * Math.PI * 2;
    plateGroup.add(sm);
  }
  disposables.push(smudgeGeo, smudgeMat);

  // 2. Six large clustered pan-fried momos (4 crescents + 2 purses)
  // Each momo = dough mesh (golden seared PhysicalMat) + separate glaze shell (~1.012x satin patchy red)
  const momosGroup = new THREE.Group();
  const momoGroups: THREE.Group[] = [];
  const momoMeshes: THREE.Mesh[] = []; // dough meshes (for raycast & compatibility)
  const momoMaterials: THREE.MeshPhysicalMaterial[] = []; // glaze shell materials (so skins modulate glaze cleanly)
  const momoBaseTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];

  for (let i = 0; i < MOMO_PLATE.momoPositions.length; i++) {
    const spec = MOMO_PLATE.momoPositions[i];
    const style = spec.style ?? 'crescent';
    const { doughGeo, glazeGeo } = buildPlateMomoPair(style, spec.pleatCount, spec.charSeed, isSoftwareGl);

    const doughTint = 0.93 + rng() * 0.14;
    const doughMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(doughTint, doughTint * 0.97, doughTint * 0.93),
      vertexColors: true,
      map: texPack.momoDoughMap,
      normalMap: texPack.momoDoughNormalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      bumpMap: texPack.momoBumpMap,
      bumpScale: 0.008,
      roughnessMap: texPack.momoRoughnessMap,
      roughness: 0.62,
      metalness: 0.0,
      sheen: 0.40,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color('#f0bc82'),
      clearcoat: 0.06,
      clearcoatRoughness: 0.58,
      envMapIntensity: 0.52,
    });
    const doughMesh = new THREE.Mesh(doughGeo, doughMat);
    doughMesh.castShadow = !isSoftwareGl;
    doughMesh.receiveShadow = !isSoftwareGl;

    const glazeTint = 0.94 + rng() * 0.12;
    const glazeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(glazeTint, glazeTint * 0.96, glazeTint * 0.95),
      vertexColors: true,
      map: texPack.glazeMap,
      normalMap: texPack.glazeNormalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: texPack.glazeRoughnessMap,
      alphaMap: texPack.glazeAlphaMap,
      transparent: true,
      alphaTest: 0.14,
      depthWrite: false,
      roughness: 0.52, // satin chilli-garlic paste (0.45–0.60, NO mirror streak!)
      metalness: 0.0,
      clearcoat: 0.25,
      clearcoatRoughness: 0.35,
      ior: 1.46,
      envMapIntensity: 0.50,
    });
    const glazeMesh = new THREE.Mesh(glazeGeo, glazeMat);
    glazeMesh.renderOrder = 2;

    const mGroup = new THREE.Group();
    const yBase = MOMO_PLATE.topY - 0.008 + (spec.yOffset ?? 0);
    mGroup.position.set(spec.x, yBase, spec.z);
    mGroup.rotation.set(
      spec.tiltX ?? (rng() - 0.5) * 0.05,
      spec.rotY,
      spec.tiltZ ?? (rng() - 0.5) * 0.05
    );
    mGroup.scale.setScalar(spec.scale);
    mGroup.add(doughMesh, glazeMesh);
    momosGroup.add(mGroup);

    addDualShadow(
      momosGroup,
      spec.x,
      MOMO_PLATE.topY + 0.001,
      spec.z,
      (style === 'purse' ? 0.72 : 0.86) * spec.scale,
      (style === 'purse' ? 0.68 : 0.58) * spec.scale
    );

    momoGroups.push(mGroup);
    momoMeshes.push(doughMesh);
    momoMaterials.push(glazeMat);
    momoBaseTransforms.push({ x: spec.x, y: yBase, z: spec.z, rotY: spec.rotY });
    disposables.push(doughGeo, doughMat, glazeGeo, glazeMat);
  }

  // Update world matrices once so raycasts land accurately on the dough surfaces
  momosGroup.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  const rayOrigin = new THREE.Vector3();
  const rayDown = new THREE.Vector3(0, -1, 0);
  const hitNormal = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const hitQuat = new THREE.Quaternion();
  const yawQuat = new THREE.Quaternion();
  const momoInverse = new THREE.Matrix4();

  const sampleMomoSurface = (targetIdx: number): { pos: THREE.Vector3; normal: THREE.Vector3 } | null => {
    const spec = MOMO_PLATE.momoPositions[targetIdx];
    const targetMesh = momoMeshes[targetIdx];
    for (let attempt = 0; attempt < 6; attempt++) {
      const ox = spec.x + (rng() - 0.5) * 0.52;
      const oz = spec.z + (rng() - 0.5) * 0.44;
      rayOrigin.set(ox, 1.4, oz);
      raycaster.set(rayOrigin, rayDown);
      const hits = raycaster.intersectObject(targetMesh, false);
      if (hits.length > 0 && hits[0].face) {
        const hit = hits[0];
        if (!hit.face) continue;
        hitNormal.copy(hit.face.normal).transformDirection(targetMesh.matrixWorld).normalize();
        if (hitNormal.y > 0.25) {
          momoInverse.copy(momosGroup.matrixWorld).invert();
          const localPos = hit.point.clone().applyMatrix4(momoInverse);
          return { pos: localPos, normal: hitNormal.clone() };
        }
      }
    }
    return null;
  };

  // 2b. Instanced coarse dark-red chilli flecks raycast onto momo glaze shells
  const chilliFleckGeo = new THREE.IcosahedronGeometry(0.015, 0);
  chilliFleckGeo.scale(1.25, 0.42, 0.92);
  const chilliFleckMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });
  const chilliFleckCount = isSoftwareGl ? 90 : 180;
  const chilliFleckInst = new THREE.InstancedMesh(chilliFleckGeo, chilliFleckMat, chilliFleckCount);
  const cFleckDark = new THREE.Color('#5a0b06');
  const cFleckBright = new THREE.Color('#a41e0d');
  const cGarlicBit = new THREE.Color('#c99452');
  for (let i = 0; i < chilliFleckCount; i++) {
    const idx = i % MOMO_PLATE.momoPositions.length;
    const hit = sampleMomoSurface(idx);
    if (hit) {
      dummy.position.copy(hit.pos).addScaledVector(hit.normal, 0.009);
      hitQuat.setFromUnitVectors(upVec, hit.normal);
      yawQuat.setFromAxisAngle(upVec, rng() * Math.PI * 2);
      dummy.quaternion.copy(hitQuat).multiply(yawQuat);
    } else {
      const sp = MOMO_PLATE.momoPositions[idx];
      dummy.position.set(sp.x + (rng() - 0.5) * 0.3, MOMO_PLATE.topY + 0.16, sp.z + (rng() - 0.5) * 0.25);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    }
    const sc = sampleLogNormal(rng, 0.35, 0.52, 1.55);
    dummy.scale.set(sc, sc * (0.65 + rng() * 0.55), sc * (0.75 + rng() * 0.45));
    dummy.updateMatrix();
    chilliFleckInst.setMatrixAt(i, dummy.matrix);
    const roll = rng();
    tmpColor.copy(roll > 0.88 ? cGarlicBit : roll > 0.45 ? cFleckBright : cFleckDark);
    chilliFleckInst.setColorAt(i, tmpColor);
  }
  chilliFleckInst.instanceMatrix.needsUpdate = true;
  if (chilliFleckInst.instanceColor) chilliFleckInst.instanceColor.needsUpdate = true;
  // Attach chilli flecks directly into garnishGroup so explode lifts cleanly
  disposables.push(chilliFleckGeo, chilliFleckMat);

  // 3. Garnish layer: diagonal hollow spring-onion segments + flat serrated coriander clusters
  const garnishGroup = new THREE.Group();
  garnishGroup.add(chilliFleckInst);

  const onionGeo = createDiagonalSpringOnionGeometry();
  const onionMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.0,
    envMapIntensity: 0.52,
  });
  const onionCount = 44;
  const onionInst = new THREE.InstancedMesh(onionGeo, onionMat, onionCount);
  const cOnionModA = new THREE.Color('#d8e6b4');
  const cOnionModB = new THREE.Color('#b6d476');
  const cOnionModC = new THREE.Color('#9ac05c');

  for (let i = 0; i < onionCount; i++) {
    const onPlate = i >= 24;
    const sc = sampleLogNormal(rng, 0.30, 0.68, 1.44);
    if (onPlate) {
      // Cluster loosely on slate around momos & near bowl edge
      const a = -0.85 + rng() * 4.4;
      const r = 0.68 + rng() * 0.68;
      const ox = Math.cos(a) * r + 0.12;
      const oz = Math.sin(a) * r + 0.08;
      dummy.position.set(ox, MOMO_PLATE.topY + 0.022 * sc, oz);
      dummy.rotation.set((rng() - 0.5) * 0.22, rng() * Math.PI * 2, (rng() - 0.5) * 0.22);
    } else {
      const idx = i % MOMO_PLATE.momoPositions.length;
      const hit = sampleMomoSurface(idx);
      if (hit) {
        dummy.position.copy(hit.pos).addScaledVector(hit.normal, 0.022 * sc);
        hitQuat.setFromUnitVectors(upVec, hit.normal);
        yawQuat.setFromAxisAngle(upVec, rng() * Math.PI * 2);
        dummy.quaternion.copy(hitQuat).multiply(yawQuat);
      } else {
        const sp = MOMO_PLATE.momoPositions[idx];
        dummy.position.set(sp.x + (rng() - 0.5) * 0.32, MOMO_PLATE.topY + 0.25, sp.z + (rng() - 0.5) * 0.25);
        dummy.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI * 2, (rng() - 0.5) * 0.3);
      }
    }
    dummy.scale.set(sc, sc * (0.85 + rng() * 0.32), sc * (0.88 + rng() * 0.28));
    dummy.updateMatrix();
    onionInst.setMatrixAt(i, dummy.matrix);
    const roll = rng();
    onionInst.setColorAt(i, roll > 0.66 ? cOnionModA : roll > 0.32 ? cOnionModB : cOnionModC);
  }
  onionInst.instanceMatrix.needsUpdate = true;
  if (onionInst.instanceColor) onionInst.instanceColor.needsUpdate = true;
  garnishGroup.add(onionInst);

  // Flat 3-lobed serrated coriander leaf clusters raycast onto momo normals & slate
  const corGeo = createCorianderClusterGeometry();
  const corMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texPack.corianderMap,
    normalMap: texPack.corianderNormalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    alphaTest: 0.34,
    roughness: 0.56,
    metalness: 0.0,
    sheen: 0.22,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#80c458'),
    side: THREE.DoubleSide,
    envMapIntensity: 0.45,
  });
  const corCount = 32;
  const corInst = new THREE.InstancedMesh(corGeo, corMat, corCount);
  const cCorA = new THREE.Color('#ffffff');
  const cCorB = new THREE.Color('#d2e4c2');
  const cCorC = new THREE.Color('#e2f0d4');
  for (let i = 0; i < corCount; i++) {
    const onPlate = i >= 22;
    const sc = sampleLogNormal(rng, 0.32, 0.68, 1.48);
    if (onPlate) {
      const a = rng() * Math.PI * 2;
      const r = 0.72 + rng() * 0.64;
      dummy.position.set(Math.cos(a) * r + 0.08, MOMO_PLATE.topY + 0.009, Math.sin(a) * r);
      dummy.rotation.set((rng() - 0.5) * 0.08, rng() * Math.PI * 2, (rng() - 0.5) * 0.08);
    } else {
      const idx = i % MOMO_PLATE.momoPositions.length;
      const hit = sampleMomoSurface(idx);
      if (hit) {
        dummy.position.copy(hit.pos).addScaledVector(hit.normal, 0.012);
        hitQuat.setFromUnitVectors(upVec, hit.normal);
        yawQuat.setFromAxisAngle(upVec, rng() * Math.PI * 2);
        dummy.quaternion.copy(hitQuat).multiply(yawQuat);
      } else {
        const sp = MOMO_PLATE.momoPositions[idx];
        dummy.position.set(sp.x + (rng() - 0.5) * 0.32, MOMO_PLATE.topY + 0.25, sp.z + (rng() - 0.5) * 0.25);
        dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
      }
    }
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    corInst.setMatrixAt(i, dummy.matrix);
    const roll = rng();
    corInst.setColorAt(i, roll > 0.66 ? cCorA : roll > 0.32 ? cCorB : cCorC);
  }
  corInst.instanceMatrix.needsUpdate = true;
  if (corInst.instanceColor) corInst.instanceColor.needsUpdate = true;
  garnishGroup.add(corInst);
  disposables.push(onionGeo, onionMat, corGeo, corMat);

  // Subtle scattered green flecks on outer slate edge
  const plateFleckGeo = new THREE.PlaneGeometry(0.044, 0.028);
  plateFleckGeo.rotateX(-Math.PI / 2);
  const plateFleckMat = new THREE.MeshStandardMaterial({
    color: 0x3b7d30,
    roughness: 0.58,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const plateFleckInst = new THREE.InstancedMesh(plateFleckGeo, plateFleckMat, 18);
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 0.62 + rng() * 0.78;
    const sc = sampleLogNormal(rng, 0.34, 0.52, 1.45);
    dummy.position.set(Math.cos(a) * rad, MOMO_PLATE.topY + 0.004, Math.sin(a) * rad);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(sc, 1, sc * (0.65 + rng() * 0.55));
    dummy.updateMatrix();
    plateFleckInst.setMatrixAt(i, dummy.matrix);
  }
  plateFleckInst.instanceMatrix.needsUpdate = true;
  plateGroup.add(plateFleckInst);
  disposables.push(plateFleckGeo, plateFleckMat);

  // 4. Terracotta bowl with glossy teal glazed interior + chunky mounded chilli-crisp sauce
  const bowlGroup = new THREE.Group();
  bowlGroup.position.set(MOMO_PLATE.bowlPos.x, MOMO_PLATE.bowlPos.y, MOMO_PLATE.bowlPos.z);

  const outerBowlPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.32, 0.04),
    new THREE.Vector2(0.40, 0.14),
    new THREE.Vector2(MOMO_PLATE.bowlOuterRadius, MOMO_PLATE.bowlHeight - 0.015),
    new THREE.Vector2(MOMO_PLATE.bowlOuterRadius - 0.02, MOMO_PLATE.bowlHeight),
  ];
  const bowlOuterGeo = new THREE.LatheGeometry(outerBowlPts, 48);
  const bOPos = bowlOuterGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bOPos.count; i++) {
    const x = bOPos.getX(i);
    const z = bOPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.1) {
      const a = Math.atan2(z, x);
      const wob = 1.0 + Math.sin(a * 3 + 0.7) * 0.006 + Math.cos(a * 5) * 0.004;
      bOPos.setX(i, x * wob);
      bOPos.setZ(i, z * wob);
    }
  }
  smoothLatheSeamNormals(bowlOuterGeo, 48, outerBowlPts.length);
  const bowlOuterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.bowlOuterMap,
    normalMap: texPack.bowlOuterNormalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughness: 0.80,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });
  const bowlOuterMesh = new THREE.Mesh(bowlOuterGeo, bowlOuterMat);
  bowlOuterMesh.castShadow = !isSoftwareGl;
  bowlOuterMesh.receiveShadow = !isSoftwareGl;

  const innerBowlPts = [
    new THREE.Vector2(MOMO_PLATE.bowlOuterRadius - 0.02, MOMO_PLATE.bowlHeight),
    new THREE.Vector2(MOMO_PLATE.bowlInnerRadius + 0.008, MOMO_PLATE.bowlHeight - 0.006),
    new THREE.Vector2(MOMO_PLATE.bowlInnerRadius - 0.018, 0.21),
    new THREE.Vector2(0.28, 0.09),
    new THREE.Vector2(0.0, 0.06),
  ];
  const bowlInnerGeo = new THREE.LatheGeometry(innerBowlPts, 48);
  smoothLatheSeamNormals(bowlInnerGeo, 48, innerBowlPts.length);
  const bowlInnerMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texPack.bowlInnerMap,
    roughness: 0.16,
    metalness: 0.02,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    ior: 1.5,
    envMapIntensity: 0.90,
  });
  const bowlInnerMesh = new THREE.Mesh(bowlInnerGeo, bowlInnerMat);
  bowlInnerMesh.receiveShadow = !isSoftwareGl;

  // Mounded chunky chilli-crisp sauce dome (NOT a flat disc!)
  const sauceGeo = new THREE.SphereGeometry(MOMO_PLATE.bowlInnerRadius - 0.010, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.46);
  sauceGeo.scale(1, 0.24, 1);
  const sPos = sauceGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const sx = sPos.getX(i);
    const sy = sPos.getY(i);
    const sz = sPos.getZ(i);
    const sr = Math.hypot(sx, sz) / Math.max(1e-5, MOMO_PLATE.bowlInnerRadius);
    const env = Math.max(0, 1 - sr * sr * 0.65);
    const lump = momoFbm2(sx * 11.5 + 3.2, sz * 11.5 - 1.4, 9123) * 0.036 * env;
    const fine = momoFbm2(sx * 24.0, sz * 24.0, 9241) * 0.012 * env;
    sPos.setY(i, Math.max(0, sy + lump + fine));
  }
  sauceGeo.computeVertexNormals();
  const sauceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texPack.sauceMap,
    normalMap: texPack.sauceNormalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: texPack.sauceRoughnessMap,
    roughness: 0.90, // multiplied by map (~0.28–0.46 satin-wet paste)
    metalness: 0.0,
    clearcoat: 0.42,
    clearcoatRoughness: 0.30,
    ior: 1.46,
    envMapIntensity: 0.68,
  });
  const sauceMesh = new THREE.Mesh(sauceGeo, sauceMat);
  sauceMesh.position.y = 0.205;

  // Irregular deformed minced chilli/garlic pebbles nestled across sauce dome (NO square confetti!)
  const chunkGeo = new THREE.IcosahedronGeometry(0.024, 0);
  const chPos = chunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < chPos.count; i++) {
    const vx = chPos.getX(i);
    const vy = chPos.getY(i);
    const vz = chPos.getZ(i);
    const n = 0.72 + Math.abs(momoHash2(Math.round(vx * 100), Math.round(vz * 100 + vy * 70), 331)) * 0.56;
    chPos.setXYZ(i, vx * n * 1.15, vy * n * 0.78, vz * n);
  }
  chunkGeo.computeVertexNormals();
  const chunkMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.38,
    metalness: 0.0,
    clearcoat: 0.28,
    clearcoatRoughness: 0.34,
    envMapIntensity: 0.58,
  });
  const chunkCount = isSoftwareGl ? 80 : 160;
  const chunkInst = new THREE.InstancedMesh(chunkGeo, chunkMat, chunkCount);
  const cChilliDeep = new THREE.Color('#5a0c06');
  const cChilliRed = new THREE.Color('#a31b0d');
  const cGarlicChunk = new THREE.Color('#c9924c');
  for (let i = 0; i < chunkCount; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * (MOMO_PLATE.bowlInnerRadius - 0.042);
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const domeY = Math.sqrt(Math.max(0.01, 1 - (r / MOMO_PLATE.bowlInnerRadius) ** 2)) * 0.088;
    const env = Math.max(0, 1 - (r / MOMO_PLATE.bowlInnerRadius) ** 2 * 0.65);
    const lump = momoFbm2(cx * 11.5 + 3.2, cz * 11.5 - 1.4, 9123) * 0.036 * env;
    const sc = sampleLogNormal(rng, 0.34, 0.58, 1.65);
    dummy.position.set(cx, 0.205 + domeY + lump + 0.004, cz);
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    dummy.scale.set(sc * (0.8 + rng() * 0.5), sc * (0.6 + rng() * 0.5), sc * (0.8 + rng() * 0.5));
    dummy.updateMatrix();
    chunkInst.setMatrixAt(i, dummy.matrix);
    const roll = rng();
    tmpColor.copy(roll > 0.87 ? cGarlicChunk : roll > 0.36 ? cChilliRed : cChilliDeep);
    chunkInst.setColorAt(i, tmpColor);
  }
  chunkInst.instanceMatrix.needsUpdate = true;
  if (chunkInst.instanceColor) chunkInst.instanceColor.needsUpdate = true;

  bowlGroup.add(bowlOuterMesh, bowlInnerMesh, sauceMesh, chunkInst);
  addDualShadow(bowlGroup, 0, 0.002, 0, MOMO_PLATE.bowlOuterRadius * 2.15, MOMO_PLATE.bowlOuterRadius * 2.15);
  disposables.push(bowlOuterGeo, bowlOuterMat, bowlInnerGeo, bowlInnerMat, sauceGeo, sauceMat, chunkGeo, chunkMat);

  // 5. Dark weathered round tapered wooden chopsticks with organic knot bumps (partly off plate)
  const chopstickGroup = new THREE.Group();
  const csMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.chopstickMap,
    normalMap: texPack.chopstickNormalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.68,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });
  const csGeo = new THREE.CylinderGeometry(0.022, 0.044, 2.55, 16, 20);
  csGeo.rotateZ(Math.PI / 2);
  const csPos = csGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < csPos.count; i++) {
    const x = csPos.getX(i);
    const y = csPos.getY(i);
    const z = csPos.getZ(i);
    const knot = 1.0 + Math.exp(-Math.pow((x - 0.38) / 0.14, 2)) * 0.06 + Math.sin(x * 7.2) * 0.02;
    const bow = Math.sin(((x + 1.275) / 2.55) * Math.PI) * 0.012;
    csPos.setXYZ(i, x, y * knot, z * knot + bow);
  }
  csGeo.computeVertexNormals();
  const stickA = new THREE.Mesh(csGeo, csMat);
  stickA.position.set(0, 0.036, -0.052);
  stickA.rotation.y = 0.026;
  stickA.castShadow = !isSoftwareGl;
  const stickB = new THREE.Mesh(csGeo, csMat);
  stickB.position.set(0.05, 0.036, 0.072);
  stickB.rotation.y = -0.034;
  stickB.castShadow = !isSoftwareGl;
  chopstickGroup.add(stickA, stickB);
  chopstickGroup.position.set(-1.26, MOMO_PLATE.topY + 0.012, -0.46);
  chopstickGroup.rotation.set(0.025, 1.32, -0.035);
  addDualShadow(chopstickGroup, 0, -0.002, 0.01, 2.48, 0.34);
  disposables.push(csGeo, csMat);

  // 6. Crumpled woven jute burlap corner with frayed alpha edge underneath bottom-right plate edge
  const burlapGeo = new THREE.PlaneGeometry(1.72, 1.38, 22, 18);
  burlapGeo.rotateX(-Math.PI / 2);
  const bPos = burlapGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const bx = bPos.getX(i);
    const bz = bPos.getZ(i);
    const fold =
      Math.sin(bx * 4.4 + bz * 2.8) * 0.018 +
      momoFbm2(bx * 2.6, bz * 2.6, 5171) * 0.022;
    bPos.setY(i, fold);
  }
  burlapGeo.computeVertexNormals();
  const burlapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.burlapMap,
    normalMap: texPack.burlapNormalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    alphaMap: texPack.burlapAlphaMap,
    bumpMap: texPack.burlapBumpMap,
    bumpScale: 0.022,
    alphaTest: 0.28,
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.28,
  });
  const burlapMesh = new THREE.Mesh(burlapGeo, burlapMat);
  burlapMesh.position.set(1.22, -0.003, 1.06);
  burlapMesh.rotation.y = 0.56;
  burlapMesh.receiveShadow = !isSoftwareGl;
  disposables.push(burlapGeo, burlapMat);

  // 7. Subtle warm camera-facing steam wisps
  const steamGroup = new THREE.Group();
  const steamMat = new THREE.MeshBasicMaterial({
    map: steamPuffTex,
    color: new THREE.Color('#ffdcb8'),
    transparent: true,
    opacity: 0.10,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const steamGeo = new THREE.PlaneGeometry(0.95, 0.95);
  const steamPlanes: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number; speed: number }> = [];
  const steamCount = isSoftwareGl ? 3 : 6;
  for (let i = 0; i < steamCount; i++) {
    const sp = new THREE.Mesh(steamGeo, steamMat.clone());
    const px = 0.08 + (rng() - 0.5) * 0.95;
    const pz = (rng() - 0.5) * 0.78;
    sp.position.set(px, 0.35, pz);
    steamGroup.add(sp);
    steamPlanes.push({
      mesh: sp,
      baseX: px,
      baseZ: pz,
      phase: i / steamCount,
      speed: 0.16 + rng() * 0.08,
    });
    disposables.push(sp.material as THREE.Material);
  }
  disposables.push(steamGeo, steamMat);

  const updateSteam = (elapsedSec: number, cameraQuat?: THREE.Quaternion) => {
    for (let i = 0; i < steamPlanes.length; i++) {
      const s = steamPlanes[i];
      const u = (elapsedSec * s.speed + s.phase) % 1;
      s.mesh.position.set(
        s.baseX + Math.sin(elapsedSec * 0.75 + i * 1.4) * 0.10,
        0.28 + u * 1.05,
        s.baseZ + Math.cos(elapsedSec * 0.55 + i * 1.9) * 0.07
      );
      const sc = 0.62 + u * 0.95;
      s.mesh.scale.set(sc, sc, sc);
      if (cameraQuat) {
        s.mesh.quaternion.copy(cameraQuat);
      }
      const fade = Math.sin(u * Math.PI);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.11;
    }
  };

  stageGroup.add(burlapMesh, plateGroup, momosGroup, garnishGroup, bowlGroup, chopstickGroup, steamGroup);
  root.add(stageGroup);

  let currentExploded = 0;
  let currentTableMode = 0;

  const applyTransforms = () => {
    const exp = Math.max(0, Math.min(1, currentExploded));
    const tbl = Math.max(0, Math.min(1, currentTableMode));

    stageGroup.position.y = THREE.MathUtils.lerp(-0.18, 0.0, tbl);

    garnishGroup.position.y = exp * 0.80;
    for (let i = 0; i < momoGroups.length; i++) {
      const bt = momoBaseTransforms[i];
      const spread = 1 + exp * 0.34;
      momoGroups[i].position.set(bt.x * spread, bt.y + exp * (0.28 + (i % 3) * 0.07), bt.z * spread);
    }
    bowlGroup.position.set(
      MOMO_PLATE.bowlPos.x - exp * 0.62,
      MOMO_PLATE.bowlPos.y + exp * 0.12,
      MOMO_PLATE.bowlPos.z + exp * 0.24
    );
    chopstickGroup.position.set(
      -1.26 - exp * 0.44,
      MOMO_PLATE.topY + 0.012 + exp * 0.24,
      -0.46 - exp * 0.18
    );
    steamGroup.visible = exp < 0.35;
  };

  applyTransforms();

  return {
    root,
    stageGroup,
    plateGroup,
    plateMesh,
    plateMaterial,
    momoMeshes,
    momoMaterials,
    bowlGroup,
    bowlOuterMat,
    bowlInnerMat,
    sauceMesh,
    setExplodedAmount: (t: number) => {
      currentExploded = t;
      applyTransforms();
    },
    setTableModeAmount: (t: number) => {
      currentTableMode = t;
      applyTransforms();
    },
    updateSteam,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export interface SharedBerryResources {
  cherryBodyGeo: THREE.BufferGeometry;
  cherryBodyMat: THREE.MeshPhysicalMaterial;
  cherryCalyxGeo: THREE.BufferGeometry;
  cherryStemGeo: THREE.BufferGeometry;
  stemMat: THREE.MeshStandardMaterial;
  leafBladeGeo: THREE.BufferGeometry;
  leafPetioleGeo: THREE.BufferGeometry;
  leafMat: THREE.MeshStandardMaterial;
  bayLeafMat: THREE.MeshStandardMaterial;
  blueberryBodyGeo: THREE.BufferGeometry;
  blueberryMat: THREE.MeshStandardMaterial;
  blueberryCrownGeo: THREE.BufferGeometry;
  blueberryCrownMat: THREE.MeshStandardMaterial;
  aniseArmGeo: THREE.BufferGeometry;
  aniseHubGeo: THREE.BufferGeometry;
  aniseTwigGeo: THREE.BufferGeometry;
  aniseSeedGeo: THREE.BufferGeometry;
  anisePodMat: THREE.MeshStandardMaterial;
  aniseSeedMat: THREE.MeshPhysicalMaterial;
  cardamomBodyGeo: THREE.BufferGeometry;
  cardamomMat: THREE.MeshStandardMaterial;
  cloveStemGeo: THREE.BufferGeometry;
  cloveHeadGeo: THREE.BufferGeometry;
  cloveStemMat: THREE.MeshStandardMaterial;
  cloveHeadMat: THREE.MeshStandardMaterial;
  iceCubeGeo: THREE.BufferGeometry;
  iceCubeMat: THREE.MeshPhysicalMaterial;
  iceInnerWallMat: THREE.MeshPhysicalMaterial;
  iceFresnelMat: THREE.ShaderMaterial;
  iceFrostPlaneGeo: THREE.BufferGeometry;
  iceFrostMat: THREE.MeshStandardMaterial;
  iceAirBubbleGeo: THREE.BufferGeometry;
  iceAirBubbleMat: THREE.MeshPhysicalMaterial;
  icePuddleGeo: THREE.BufferGeometry;
  icePuddleMat: THREE.MeshPhysicalMaterial;
  hibiscusPetalGeo: THREE.BufferGeometry;
  hibiscusPetalMat: THREE.MeshStandardMaterial;
  hibiscusColumnGeo: THREE.BufferGeometry;
  hibiscusColumnMat: THREE.MeshStandardMaterial;
  hibiscusBranchGeo: THREE.BufferGeometry;
  hibiscusStigmaGeo: THREE.BufferGeometry;
  hibiscusStigmaMat: THREE.MeshStandardMaterial;
  hibiscusAntherGeo: THREE.BufferGeometry;
  hibiscusAntherMat: THREE.MeshStandardMaterial;
  hibiscusSepalGeo: THREE.BufferGeometry;
  hibiscusStemGeo: THREE.BufferGeometry;
  hibiscusCalyxMat: THREE.MeshStandardMaterial;
  hibiscusHitGeo: THREE.BufferGeometry;
  hibiscusHitMat: THREE.MeshBasicMaterial;
  coffeeFlowerPetalGeo: THREE.BufferGeometry;
  coffeeFlowerPetalMat: THREE.MeshStandardMaterial;
  coffeeFlowerTubeGeo: THREE.BufferGeometry;
  coffeeFlowerTubeMat: THREE.MeshStandardMaterial;
  coffeeFlowerFilamentGeo: THREE.BufferGeometry;
  coffeeFlowerAntherGeo: THREE.BufferGeometry;
  coffeeFlowerAntherMat: THREE.MeshStandardMaterial;
  coffeeFlowerStyleGeo: THREE.BufferGeometry;
  coffeeFlowerStigmaGeo: THREE.BufferGeometry;
  coffeeFlowerCalyxGeo: THREE.BufferGeometry;
  coffeeFlowerCalyxMat: THREE.MeshStandardMaterial;
  coffeeBeanGeo: THREE.BufferGeometry;
  coffeeBeanMat: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

/**
 * Builds a hollowed boat-shaped Star Anise follicle carpel with curled woody lips,
 * concave seed pocket, upturned beak tip, and interior crevice AO vertex colors.
 */
function createStarAniseCarpelGeometry(): THREE.BufferGeometry {
  const segT = 22;
  const segPhi = 24;
  const length = 0.56;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cHull = new THREE.Color(0xffffff);
  const cLip = new THREE.Color(0xdba57b);
  const cCavity = new THREE.Color(0x2e0f05);
  const tmpColor = new THREE.Color();

  for (let it = 0; it <= segT; it++) {
    const t = it / segT; // 0 (center hub) .. 1 (pointed tip)
    const z = t * length;
    const width = 0.032 + Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.112;
    const height = 0.042 + Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.068;
    const keelLift = -0.025 * Math.sin(t * Math.PI) + t * t * 0.055;

    // Split open follicle window between t=0.14 and t=0.74
    const open =
      t > 0.14 && t < 0.74 ? Math.pow(Math.sin(((t - 0.14) / 0.6) * Math.PI), 0.72) : 0;

    for (let ip = 0; ip <= segPhi; ip++) {
      const phi = (ip / segPhi) * Math.PI * 2; // 0 = top center ridge, PI = bottom keel
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);

      let x = sinP * width;
      let y = cosP * height + keelLift;

      // Carve deep concave boat hollow at the top ridge and curl woody lips outward
      if (open > 0 && cosP > 0) {
        if (cosP > 0.34) {
          const depthFrac = Math.pow((cosP - 0.34) / 0.66, 1.25);
          y -= open * 0.128 * depthFrac;
          x *= 1 - open * 0.25 * depthFrac;
        } else {
          const lipFlare = Math.sin((cosP / 0.34) * Math.PI);
          x *= 1 + open * 0.18 * lipFlare;
          y += open * 0.022 * lipFlare;
        }
      }

      // Pinch tip cleanly to sharp point
      if (t > 0.92) {
        const tipPinch = 1 - (t - 0.92) / 0.08;
        x *= tipPinch;
        y = keelLift + (y - keelLift) * tipPinch;
      }

      positions.push(x, y, z);
      uvs.push((ip / segPhi) * 1.4, t * 1.6);

      if (open > 0.15 && cosP > 0.4) {
        const ao = Math.min(1, open * ((cosP - 0.4) / 0.6));
        tmpColor.copy(cLip).lerp(cCavity, ao);
      } else if (open > 0.12 && cosP > 0.02) {
        tmpColor.copy(cHull).lerp(cLip, open * 0.85);
      } else {
        tmpColor.copy(cHull);
      }
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }

  const stride = segPhi + 1;
  for (let it = 0; it < segT; it++) {
    for (let ip = 0; ip < segPhi; ip++) {
      const a = it * stride + ip;
      const b = a + 1;
      const c = (it + 1) * stride + ip;
      const d = c + 1;
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Creates shared geometries and materials for realistic 3D Bing cherries, dusty blueberries,
 * hollowed fibrous Star Anise & ribbed Green Cardamom pods, whole Cloves, and veined leaves.
 */
export function createSharedBerryResources(
  cherrySkinTex: THREE.Texture,
  blueberryBloomTex: THREE.Texture,
  spiceMaps?: {
    aniseMaps: { map: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture };
    cardamomMaps: { map: THREE.Texture; bumpMap: THREE.Texture };
    leafMaps: { map: THREE.Texture; bumpMap: THREE.Texture };
    iceMaps?: { bumpMap: THREE.Texture; roughnessMap: THREE.Texture; frostCoreMap: THREE.Texture };
    coffeeBeanMaps?: { map: THREE.Texture; bumpMap: THREE.Texture };
    hibiscusMaps?: { map: THREE.Texture; bumpMap: THREE.Texture };
    coffeeFlowerMaps?: { map: THREE.Texture; bumpMap: THREE.Texture };
  }
): SharedBerryResources {
  // Smooth Bing Cherry profile via SplineCurve + LatheGeometry + seam normal smoothing
  const cherryPoints = new THREE.SplineCurve([
    new THREE.Vector2(0.0, -0.44),
    new THREE.Vector2(0.24, -0.42),
    new THREE.Vector2(0.45, -0.22),
    new THREE.Vector2(0.49, 0.08),
    new THREE.Vector2(0.4, 0.34),
    new THREE.Vector2(0.22, 0.44),
    new THREE.Vector2(0.06, 0.35),
    new THREE.Vector2(0.0, 0.31),
  ]).getPoints(30);
  const cherryBodyGeo = new THREE.LatheGeometry(cherryPoints, 40, -Math.PI, Math.PI * 2);
  smoothLatheSeamNormals(cherryBodyGeo, 40, cherryPoints.length);

  const cherryBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: cherrySkinTex,
    roughness: 0.09,
    metalness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.55,
  });

  const cherryCalyxGeo = new THREE.ConeGeometry(0.1, 0.09, 12);
  cherryCalyxGeo.rotateX(Math.PI);

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.32, 0),
    new THREE.Vector3(0.05, 0.62, 0.04),
    new THREE.Vector3(0.18, 0.92, -0.02),
    new THREE.Vector3(0.28, 1.06, -0.06),
  ]);
  const cherryStemGeo = new THREE.TubeGeometry(stemCurve, 18, 0.024, 8, false);

  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x3f6212,
    roughness: 0.76,
    metalness: 0.02,
  });

  // Curved arched botanical leaf blade with veined texture + anchored petiole curve
  const leafBladeGeo = createCurvedLeafGeometry(0.46, 0.92);
  const leafPetioleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.18, 0.01),
    new THREE.Vector3(0.005, -0.29, 0.004),
    new THREE.Vector3(0.022, -0.4, -0.018),
  ]);
  const leafPetioleGeo = new THREE.TubeGeometry(leafPetioleCurve, 8, 0.013, 6, false);

  const leafMat = new THREE.MeshPhysicalMaterial({
    color: spiceMaps ? 0xffffff : 0x15803d,
    map: spiceMaps?.leafMaps.map ?? null,
    bumpMap: spiceMaps?.leafMaps.bumpMap ?? null,
    bumpScale: 0.014,
    roughness: 0.72,
    metalness: 0.0,
    clearcoat: 0.06,
    clearcoatRoughness: 0.65,
    side: THREE.DoubleSide,
    envMapIntensity: 0.55,
  });

  const bayLeafMat = new THREE.MeshStandardMaterial({
    color: 0x365314,
    roughness: 0.58,
    metalness: 0.02,
    side: THREE.DoubleSide,
    envMapIntensity: 0.8,
  });

  // Smooth Blueberry profile with seam normal smoothing
  const bluePoints = new THREE.SplineCurve([
    new THREE.Vector2(0.0, -0.42),
    new THREE.Vector2(0.26, -0.4),
    new THREE.Vector2(0.45, -0.2),
    new THREE.Vector2(0.48, 0.06),
    new THREE.Vector2(0.41, 0.32),
    new THREE.Vector2(0.24, 0.43),
    new THREE.Vector2(0.14, 0.41),
    new THREE.Vector2(0.0, 0.38),
  ]).getPoints(30);
  const blueberryBodyGeo = new THREE.LatheGeometry(bluePoints, 40, -Math.PI, Math.PI * 2);
  smoothLatheSeamNormals(blueberryBodyGeo, 40, bluePoints.length);

  const blueberryMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: blueberryBloomTex,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.7,
  });

  const crownShape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? 0.16 : 0.07;
    const a = (i * Math.PI) / points;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) crownShape.moveTo(x, y);
    else crownShape.lineTo(x, y);
  }
  crownShape.closePath();

  const blueberryCrownGeo = new THREE.ExtrudeGeometry(crownShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  blueberryCrownGeo.rotateX(-Math.PI / 2);

  const blueberryCrownMat = new THREE.MeshStandardMaterial({
    color: 0x172554,
    roughness: 0.92,
    metalness: 0.0,
  });

  // Hollowed Fibrous 3D Star Anise Boat-Carpel, Central Disk, Crooked Twig, & Glossy Chestnut Seed
  const aniseArmGeo = createStarAniseCarpelGeometry();
  const aniseHubGeo = new THREE.CylinderGeometry(0.12, 0.09, 0.08, 16);
  const twigCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(0.02, -0.1, 0.01),
    new THREE.Vector3(-0.015, -0.19, 0.025),
  ]);
  const aniseTwigGeo = new THREE.TubeGeometry(twigCurve, 8, 0.026, 7, false);

  const aniseSeedGeo = new THREE.SphereGeometry(0.058, 14, 12);
  aniseSeedGeo.scale(0.82, 0.64, 1.32);

  const anisePodMat = new THREE.MeshStandardMaterial({
    color: spiceMaps ? 0xffffff : 0x7a3114,
    map: spiceMaps?.aniseMaps.map ?? null,
    bumpMap: spiceMaps?.aniseMaps.bumpMap ?? null,
    bumpScale: 0.024,
    roughnessMap: spiceMaps?.aniseMaps.roughnessMap ?? null,
    roughness: 0.86,
    metalness: 0.03,
    vertexColors: true,
    envMapIntensity: 0.72,
  });
  const aniseSeedMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b1306,
    roughness: 0.14,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });

  // Pleated 3D Green Cardamom Pod (ribbed 3-lobed spindle with fibrous husk map)
  const cardPoints = new THREE.SplineCurve([
    new THREE.Vector2(0.0, -0.44),
    new THREE.Vector2(0.07, -0.36),
    new THREE.Vector2(0.22, -0.14),
    new THREE.Vector2(0.24, 0.05),
    new THREE.Vector2(0.16, 0.28),
    new THREE.Vector2(0.045, 0.42),
    new THREE.Vector2(0.0, 0.46),
  ]).getPoints(18);
  const cardamomBodyGeo = new THREE.LatheGeometry(cardPoints, 20);
  const cardPos = cardamomBodyGeo.attributes.position;
  for (let i = 0; i < cardPos.count; i++) {
    const x = cardPos.getX(i);
    const z = cardPos.getZ(i);
    const angle = Math.atan2(z, x);
    const flute = 1 + Math.cos(angle * 3) * 0.13 + Math.cos(angle * 9) * 0.04;
    cardPos.setX(i, x * flute);
    cardPos.setZ(i, z * flute);
  }
  cardamomBodyGeo.computeVertexNormals();

  const cardamomMat = new THREE.MeshStandardMaterial({
    color: spiceMaps ? 0xffffff : 0x7c9a37,
    map: spiceMaps?.cardamomMaps.map ?? null,
    bumpMap: spiceMaps?.cardamomMaps.bumpMap ?? null,
    bumpScale: 0.018,
    roughness: 0.78,
    metalness: 0.02,
    envMapIntensity: 0.78,
  });

  // Whole Clove Bud (fluted woody stem + plump spherical cinnamon flower head)
  const cloveStemGeo = new THREE.CylinderGeometry(0.036, 0.018, 0.34, 6);
  const cloveHeadGeo = new THREE.SphereGeometry(0.056, 12, 10);
  const cloveStemMat = new THREE.MeshStandardMaterial({
    color: 0x2f1207,
    roughness: 0.84,
    metalness: 0.02,
  });
  const cloveHeadMat = new THREE.MeshStandardMaterial({
    color: 0x6b3218,
    roughness: 0.7,
    metalness: 0.03,
  });

  // Sculpted Crystal Ice Cube: chiseled-yet-melted bar ice with chamfered edges & gentle concave melt faces
  const iceCubeGeo = new THREE.BoxGeometry(0.32, 0.28, 0.32, 16, 16, 16);
  const icePos = iceCubeGeo.attributes.position;
  for (let i = 0; i < icePos.count; i++) {
    const ix = icePos.getX(i);
    const iy = icePos.getY(i);
    const iz = icePos.getZ(i);

    const ux = ix / 0.16;
    const uy = iy / 0.14;
    const uz = iz / 0.16;

    // Superellipsoid (p = 5.4) with 0.50 blend creates crisp beveled cube edges that catch specular glints
    const p = 5.4;
    const lp = Math.pow(Math.pow(Math.abs(ux), p) + Math.pow(Math.abs(uy), p) + Math.pow(Math.abs(uz), p), 1 / p) || 1;
    const rx = (ux / lp) * 0.16;
    const ry = (uy / lp) * 0.14;
    const rz = (uz / lp) * 0.16;

    const blend = 0.52;
    let mx = THREE.MathUtils.lerp(ix, rx, blend);
    let my = THREE.MathUtils.lerp(iy, ry, blend);
    let mz = THREE.MathUtils.lerp(iz, rz, blend);

    // Subtle freezer-tray concave melt dish on top & bottom faces
    const r2XZ = ux * ux + uz * uz;
    if (Math.abs(uy) > 0.78) {
      const hollow = Math.max(0, 1 - r2XZ * 0.65) * 0.015;
      my -= Math.sign(uy) * hollow;
    }

    // Gentle trapezoidal ice-tray taper and organic wet surface undulations
    const taper = 1 - uy * 0.075;
    const waveX = Math.sin(uy * 3.8 + uz * 3.2) * 0.004;
    const waveZ = Math.cos(ux * 3.5 - uy * 3.7) * 0.004;
    const waveY = Math.sin(ux * 3.1 + uz * 2.9) * 0.003;
    mx = mx * taper + waveX;
    mz = mz * taper + waveZ;
    my += waveY;

    icePos.setXYZ(i, mx, my, mz);
  }
  iceCubeGeo.computeVertexNormals();

  const iceMaps = spiceMaps?.iceMaps;
  const iceCubeMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    bumpMap: iceMaps?.bumpMap ?? null,
    bumpScale: 0.007,
    roughnessMap: iceMaps?.roughnessMap ?? null,
    roughness: 0.016,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.01,
    ior: 1.31,
    reflectivity: 0.96,
    specularIntensity: 1.0,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.FrontSide,
    envMapIntensity: 4.5,
  });

  // BackSide inner refractive rim wall gives secondary internal facet edge glints
  const iceInnerWallMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.05,
    metalness: 0.08,
    clearcoat: 0.95,
    clearcoatRoughness: 0.02,
    ior: 1.31,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    side: THREE.BackSide,
    envMapIntensity: 3.2,
  });

  // Fresnel Rim + Directional Key Glint Shader: clear in center, gleaming bright icy edges
  const iceFresnelMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float ndotv = clamp(abs(dot(n, v)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.35);

        // Crisp upper-right key highlight + secondary cool cyan rim catch
        vec3 lightDir1 = normalize(vec3(0.55, 0.72, 0.65));
        vec3 halfVec1 = normalize(lightDir1 + v);
        float spec1 = pow(max(dot(n, halfVec1), 0.0), 42.0);

        vec3 lightDir2 = normalize(vec3(-0.65, 0.35, 0.3));
        vec3 halfVec2 = normalize(lightDir2 + v);
        float spec2 = pow(max(dot(n, halfVec2), 0.0), 28.0) * 0.55;

        // Sharp edge highlight at normal breaks / beveled ribs
        float ridge = smoothstep(0.18, 0.85, fresnel);
        vec3 iceTint = mix(vec3(0.84, 0.95, 1.0), vec3(1.0), clamp(ridge + spec1, 0.0, 1.0));
        float alpha = clamp(fresnel * 0.72 + spec1 * 0.85 + spec2 * 0.45, 0.02, 0.88);
        gl_FragColor = vec4(iceTint, alpha);
      }
    `,
  });

  const iceFrostPlaneGeo = new THREE.PlaneGeometry(0.24, 0.24);
  const iceFrostMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: iceMaps?.frostCoreMap ?? null,
    roughness: 0.4,
    metalness: 0.02,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 1.8,
  });

  const iceAirBubbleGeo = new THREE.SphereGeometry(0.01, 10, 8);
  const iceAirBubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0.04,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    envMapIntensity: 3.0,
  });

  // Irregular glossy condensation puddle beneath tabletop ice cubes
  const icePuddleGeo = new THREE.CircleGeometry(0.24, 24);
  const puddlePos = icePuddleGeo.attributes.position;
  for (let i = 1; i < puddlePos.count; i++) {
    const px = puddlePos.getX(i);
    const py = puddlePos.getY(i);
    const ang = Math.atan2(py, px);
    const wobble = 1 + Math.sin(ang * 3 + 0.6) * 0.1 + Math.cos(ang * 5 - 0.4) * 0.06;
    puddlePos.setXY(i, px * wobble, py * wobble);
  }
  icePuddleGeo.rotateX(-Math.PI / 2);
  icePuddleGeo.computeVertexNormals();

  const icePuddleMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.02,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.01,
    ior: 1.33,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    envMapIntensity: 2.5,
  });

  // Sculpted 3D roasted Arabica coffee bean (plump convex dome + gentle flat-side S-crease)
  const coffeeBeanGeo = new THREE.SphereGeometry(0.24, 28, 22);
  const cbPos = coffeeBeanGeo.attributes.position;
  for (let i = 0; i < cbPos.count; i++) {
    const x = cbPos.getX(i) * 1.32;
    let y = cbPos.getY(i);
    const z = cbPos.getZ(i) * 0.96;
    if (y < 0) {
      // Slightly flattened ventral face with a clean, shallow curved roasting seam
      y *= 0.48;
      const creaseCenter = Math.sin(x * 6.5) * 0.022;
      const dist = Math.abs(z - creaseCenter);
      const halfWidth = 0.055;
      if (dist < halfWidth) {
        const groove = Math.cos((dist / halfWidth) * Math.PI * 0.5);
        y += groove * groove * 0.036;
      }
    } else {
      // Plump smooth rounded dorsal dome
      y *= 0.72;
    }
    cbPos.setXYZ(i, x, y, z);
  }
  coffeeBeanGeo.computeVertexNormals();
  coffeeBeanGeo.computeBoundingSphere();

  // Sculpted 3D White Hibiscus resources matching reference photograph
  // Petal plane spans from base (y=0, v=0) outward to broad ruffled margin (y=0.62, v=1)
  const hibiscusPetalGeo = new THREE.PlaneGeometry(0.62, 0.62, 8, 10);
  const hpPos = hibiscusPetalGeo.attributes.position;
  for (let i = 0; i < hpPos.count; i++) {
    const px = hpPos.getX(i); // -0.31 .. +0.31
    const py = hpPos.getY(i) + 0.31; // 0 (base) .. 0.62 (outer tip)
    const u = Math.max(-1, Math.min(1, px / 0.31)); // -1 .. +1
    const v = Math.max(0, Math.min(1, py / 0.62)); // clamp prevents Math.pow(-eps, 0.85) === NaN

    // Shallow sculpted hibiscus trumpet cup opening cleanly toward +Z viewer
    const archZ = -Math.pow(v, 0.85) * 0.11 + Math.pow(Math.max(0, v - 0.42), 1.5) * 0.22;
    // Slight spoon cupping + delicate pinwheel diagonal twist so petals overlap organically
    const cupZ = u * u * (0.038 + v * 0.048);
    const twistZ = u * v * 0.048;
    // Fine radial pleat ripples + ruffled scalloped outer margin wave
    const pleatZ = Math.sin(u * Math.PI * 5.2) * 0.015 * Math.pow(v, 1.35);
    const edgeRuffleZ = Math.sin(u * Math.PI * 3.0 + 0.4) * 0.021 * Math.pow(v, 2.2);

    hpPos.setXYZ(i, px, py, archZ + cupZ + twistZ + pleatZ + edgeRuffleZ);
  }
  hibiscusPetalGeo.computeVertexNormals();
  hibiscusPetalGeo.computeBoundingSphere();

  const hibiscusPetalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: spiceMaps?.hibiscusMaps?.map ?? null,
    bumpMap: spiceMaps?.hibiscusMaps?.bumpMap ?? null,
    bumpScale: 0.018,
    alphaTest: 0.42,
    roughness: 0.52,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.72,
  });

  // Slender curving ivory staminal column rising prominently from the crimson throat
  const colCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, 0.0),
    new THREE.Vector3(0.018, 0.05, 0.14),
    new THREE.Vector3(0.048, 0.11, 0.3),
    new THREE.Vector3(0.078, 0.18, 0.45),
    new THREE.Vector3(0.095, 0.24, 0.56),
  ]);
  const hibiscusColumnGeo = new THREE.TubeGeometry(colCurve, 12, 0.021, 7, false);
  const hibiscusColumnMat = new THREE.MeshStandardMaterial({
    color: 0xf9f5eb,
    roughness: 0.62,
    metalness: 0.0,
    envMapIntensity: 0.6,
  });

  // 5 tiny branching ivory arms at apex supporting the crimson stigma pads
  const hibiscusBranchGeo = new THREE.CylinderGeometry(0.008, 0.011, 0.095, 5);
  const hibiscusStigmaGeo = new THREE.SphereGeometry(0.036, 8, 6);
  hibiscusStigmaGeo.scale(1.05, 0.72, 1.05);
  const hibiscusStigmaMat = new THREE.MeshStandardMaterial({
    color: 0x9f1224,
    roughness: 0.74,
    metalness: 0.0,
    emissive: new THREE.Color(0x3a040c),
    emissiveIntensity: 0.25,
    envMapIntensity: 0.4,
  });

  // Cream-yellow velvety pollen anthers wrapped around the upper staminal column
  const hibiscusAntherGeo = new THREE.SphereGeometry(0.02, 6, 5);
  const hibiscusAntherMat = new THREE.MeshStandardMaterial({
    color: 0xf4e39b,
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });

  // Sculpted green pointed calyx sepals cupping the back of the bloom + short curved stem
  const hibiscusSepalGeo = createCurvedLeafGeometry(0.16, 0.28);
  const hibiscusStemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.02),
    new THREE.Vector3(0.012, -0.02, -0.14),
    new THREE.Vector3(0.03, -0.06, -0.26),
  ]);
  const hibiscusStemGeo = new THREE.TubeGeometry(hibiscusStemCurve, 6, 0.022, 6, false);
  const hibiscusCalyxMat = new THREE.MeshStandardMaterial({
    color: 0x3f6e28,
    roughness: 0.68,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.55,
  });

  // Invisible hit-proxy sphere for snappy low-cost raycasting on hover & click
  const hibiscusHitGeo = new THREE.SphereGeometry(0.58, 12, 10);
  const hibiscusHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  // Sculpted 3D Coffea arabica (Coffee Flower) resources matching the 3 reference photos
  // Narrow lance-shaped waxy white petal spanning base (y=0, v=0) to pointed tip (y=0.72, v=1)
  const coffeeFlowerPetalGeo = new THREE.PlaneGeometry(0.48, 0.72, 6, 8);
  const cfpPos = coffeeFlowerPetalGeo.attributes.position;
  for (let i = 0; i < cfpPos.count; i++) {
    const px = cfpPos.getX(i); // -0.24 .. +0.24
    const py = cfpPos.getY(i) + 0.36; // 0 (base) .. 0.72 (tip)
    const u = Math.max(-1, Math.min(1, px / 0.24));
    const v = Math.max(0, Math.min(1, py / 0.72));
    // Gently rises at base then arches gracefully back at tip like a star blossom
    const archZ = Math.pow(v, 0.85) * 0.055 - Math.pow(Math.max(0, v - 0.34), 1.65) * 0.2;
    // Soft waxy spoon concavity along width + subtle star twist
    const cupZ = u * u * (0.018 + (1 - v) * 0.022);
    const twistZ = u * v * 0.024;
    cfpPos.setXYZ(i, px, py, archZ + cupZ + twistZ);
  }
  coffeeFlowerPetalGeo.computeVertexNormals();
  coffeeFlowerPetalGeo.computeBoundingSphere();

  const coffeeFlowerPetalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: spiceMaps?.coffeeFlowerMaps?.map ?? null,
    bumpMap: spiceMaps?.coffeeFlowerMaps?.bumpMap ?? null,
    bumpScale: 0.012,
    alphaTest: 0.42,
    roughness: 0.44,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.78,
  });

  // Slender pale ivory-cream center corolla tube & nectar core
  const coffeeFlowerTubeGeo = new THREE.CylinderGeometry(0.058, 0.036, 0.14, 8);
  coffeeFlowerTubeGeo.rotateX(Math.PI / 2);
  const coffeeFlowerTubeMat = new THREE.MeshStandardMaterial({
    color: 0xf0f0df,
    roughness: 0.56,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });

  // 5 slender curving cream filaments alternating between the petals
  const cfFilCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.015, 0.05, 0.12),
    new THREE.Vector3(0.035, 0.12, 0.22),
  ]);
  const coffeeFlowerFilamentGeo = new THREE.TubeGeometry(cfFilCurve, 7, 0.0085, 5, false);

  // Elongated narrow warm tan-cream/brown pollen anthers curving outward at stamen tips
  const cfAntherCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.06),
    new THREE.Vector3(0.012, 0.02, 0.01),
    new THREE.Vector3(0.006, 0.055, 0.095),
  ]);
  const coffeeFlowerAntherGeo = new THREE.TubeGeometry(cfAntherCurve, 6, 0.014, 5, false);
  const coffeeFlowerAntherMat = new THREE.MeshStandardMaterial({
    color: 0xb39359,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });

  // Iconic longer central white forked pistil (style) with 2 gracefully curled stigma arms
  const cfStyleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.012, 0.01, 0.18),
    new THREE.Vector3(0.03, 0.04, 0.34),
    new THREE.Vector3(0.045, 0.07, 0.44),
  ]);
  const coffeeFlowerStyleGeo = new THREE.TubeGeometry(cfStyleCurve, 10, 0.013, 6, false);

  const cfStigmaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.028, 0.042, 0.045),
    new THREE.Vector3(0.068, 0.065, 0.04),
    new THREE.Vector3(0.09, 0.038, 0.01),
  ]);
  const coffeeFlowerStigmaGeo = new THREE.TubeGeometry(cfStigmaCurve, 7, 0.0095, 5, false);

  // Subtle pale yellow-green floral calyx tube & short pedicel tucked behind the star petals
  const coffeeFlowerCalyxGeo = new THREE.CylinderGeometry(0.044, 0.022, 0.16, 7);
  coffeeFlowerCalyxGeo.rotateX(Math.PI / 2);
  const coffeeFlowerCalyxMat = new THREE.MeshStandardMaterial({
    color: 0x8ea04e,
    roughness: 0.65,
    metalness: 0.0,
    envMapIntensity: 0.5,
  });

  const coffeeBeanMat = new THREE.MeshPhysicalMaterial({
    color: spiceMaps?.coffeeBeanMaps ? 0xffffff : 0x4b2412,
    map: spiceMaps?.coffeeBeanMaps?.map,
    bumpMap: spiceMaps?.coffeeBeanMaps?.bumpMap,
    bumpScale: 0.025,
    roughness: 0.42,
    metalness: 0.04,
    clearcoat: 0.24,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1.0,
  });

  return {
    cherryBodyGeo,
    cherryBodyMat,
    cherryCalyxGeo,
    cherryStemGeo,
    stemMat,
    leafBladeGeo,
    leafPetioleGeo,
    leafMat,
    bayLeafMat,
    blueberryBodyGeo,
    blueberryMat,
    blueberryCrownGeo,
    blueberryCrownMat,
    aniseArmGeo,
    aniseHubGeo,
    aniseTwigGeo,
    aniseSeedGeo,
    anisePodMat,
    aniseSeedMat,
    cardamomBodyGeo,
    cardamomMat,
    cloveStemGeo,
    cloveHeadGeo,
    cloveStemMat,
    cloveHeadMat,
    iceCubeGeo,
    iceCubeMat,
    iceInnerWallMat,
    iceFresnelMat,
    iceFrostPlaneGeo,
    iceFrostMat,
    iceAirBubbleGeo,
    iceAirBubbleMat,
    icePuddleGeo,
    icePuddleMat,
    hibiscusPetalGeo,
    hibiscusPetalMat,
    hibiscusColumnGeo,
    hibiscusColumnMat,
    hibiscusBranchGeo,
    hibiscusStigmaGeo,
    hibiscusStigmaMat,
    hibiscusAntherGeo,
    hibiscusAntherMat,
    hibiscusSepalGeo,
    hibiscusStemGeo,
    hibiscusCalyxMat,
    hibiscusHitGeo,
    hibiscusHitMat,
    coffeeFlowerPetalGeo,
    coffeeFlowerPetalMat,
    coffeeFlowerTubeGeo,
    coffeeFlowerTubeMat,
    coffeeFlowerFilamentGeo,
    coffeeFlowerAntherGeo,
    coffeeFlowerAntherMat,
    coffeeFlowerStyleGeo,
    coffeeFlowerStigmaGeo,
    coffeeFlowerCalyxGeo,
    coffeeFlowerCalyxMat,
    coffeeBeanGeo,
    coffeeBeanMat,
    dispose: () => {
      cherryBodyGeo.dispose();
      cherryBodyMat.dispose();
      cherryCalyxGeo.dispose();
      cherryStemGeo.dispose();
      stemMat.dispose();
      leafBladeGeo.dispose();
      leafPetioleGeo.dispose();
      leafMat.dispose();
      bayLeafMat.dispose();
      blueberryBodyGeo.dispose();
      blueberryMat.dispose();
      blueberryCrownGeo.dispose();
      blueberryCrownMat.dispose();
      aniseArmGeo.dispose();
      aniseHubGeo.dispose();
      aniseTwigGeo.dispose();
      aniseSeedGeo.dispose();
      anisePodMat.dispose();
      aniseSeedMat.dispose();
      cardamomBodyGeo.dispose();
      cardamomMat.dispose();
      cloveStemGeo.dispose();
      cloveHeadGeo.dispose();
      cloveStemMat.dispose();
      cloveHeadMat.dispose();
      iceCubeGeo.dispose();
      iceCubeMat.dispose();
      iceInnerWallMat.dispose();
      iceFresnelMat.dispose();
      iceFrostPlaneGeo.dispose();
      iceFrostMat.dispose();
      iceAirBubbleGeo.dispose();
      iceAirBubbleMat.dispose();
      icePuddleGeo.dispose();
      icePuddleMat.dispose();
      hibiscusPetalGeo.dispose();
      hibiscusPetalMat.dispose();
      hibiscusColumnGeo.dispose();
      hibiscusColumnMat.dispose();
      hibiscusBranchGeo.dispose();
      hibiscusStigmaGeo.dispose();
      hibiscusStigmaMat.dispose();
      hibiscusAntherGeo.dispose();
      hibiscusAntherMat.dispose();
      hibiscusSepalGeo.dispose();
      hibiscusStemGeo.dispose();
      hibiscusCalyxMat.dispose();
      hibiscusHitGeo.dispose();
      hibiscusHitMat.dispose();
      coffeeFlowerPetalGeo.dispose();
      coffeeFlowerPetalMat.dispose();
      coffeeFlowerTubeGeo.dispose();
      coffeeFlowerTubeMat.dispose();
      coffeeFlowerFilamentGeo.dispose();
      coffeeFlowerAntherGeo.dispose();
      coffeeFlowerAntherMat.dispose();
      coffeeFlowerStyleGeo.dispose();
      coffeeFlowerStigmaGeo.dispose();
      coffeeFlowerCalyxGeo.dispose();
      coffeeFlowerCalyxMat.dispose();
      coffeeBeanGeo.dispose();
      coffeeBeanMat.dispose();
    },
  };
}

function populateCrystalIceCube(targetGroup: THREE.Group, res: SharedBerryResources, variantSeed: number) {
  // Subtle organic proportion variation so each ice cube has unique melt dimensions
  const sx = 0.96 + Math.sin(variantSeed * 1.9) * 0.07;
  const sy = 0.94 + Math.cos(variantSeed * 2.3) * 0.06;
  const sz = 0.96 - Math.sin(variantSeed * 1.4) * 0.06;
  targetGroup.scale.set(sx, sy, sz);

  // 1. Intersecting feathered frost-fissure planes + scattered frozen air bubbles inside
  const planeAngles: Array<[number, number, number, number]> = [
    [0.24 + variantSeed * 0.15, 0.35 + variantSeed * 0.55, 0.12, 0.88],
    [1.18 - variantSeed * 0.12, -0.52 + variantSeed * 0.35, 0.65, 0.78],
  ];
  for (const [rx, ry, rz, sc] of planeAngles) {
    const plane = new THREE.Mesh(res.iceFrostPlaneGeo, res.iceFrostMat);
    plane.rotation.set(rx, ry, rz);
    plane.scale.setScalar(sc);
    plane.position.set(
      Math.sin(variantSeed * 2.1 + rx) * 0.014,
      Math.cos(variantSeed * 1.7 + ry) * 0.01,
      Math.sin(variantSeed * 3.1 + rz) * 0.014
    );
    targetGroup.add(plane);
  }

  // Spread tiny frozen micro-bubbles naturally inside the crystal block
  for (let i = 0; i < 4; i++) {
    const a = variantSeed * 1.7 + i * 1.55;
    const b = new THREE.Mesh(res.iceAirBubbleGeo, res.iceAirBubbleMat);
    b.position.set(
      Math.cos(a) * (0.025 + i * 0.012),
      Math.sin(a * 1.3) * 0.032,
      Math.sin(a * 0.8) * (0.022 + i * 0.011)
    );
    const bs = 0.55 + ((i * 7 + variantSeed) % 4) * 0.22;
    b.scale.set(bs, bs * 1.45, bs);
    targetGroup.add(b);
  }

  // 2. BackSide inner rim + FrontSide wet clear crystal + Fresnel edge sheen pass
  const innerWall = new THREE.Mesh(res.iceCubeGeo, res.iceInnerWallMat);
  innerWall.scale.setScalar(0.925);
  innerWall.renderOrder = 2;

  const outerShell = new THREE.Mesh(res.iceCubeGeo, res.iceCubeMat);
  outerShell.renderOrder = 3;

  const fresnelRim = new THREE.Mesh(res.iceCubeGeo, res.iceFresnelMat);
  fresnelRim.scale.setScalar(1.002);
  fresnelRim.renderOrder = 4;

  targetGroup.add(innerWall, outerShell, fresnelRim);
}

/**
 * Builds a composite sculpted 3D White Hibiscus flower matching the reference photograph:
 * 5 pinwheel-overlapping ruffled ivory petals with radial veins & deep crimson-burgundy eye,
 * protruding ivory staminal column draped with cream-yellow pollen anthers, 5 velvety crimson
 * stigma tips on slender radiating arms, 5 green calyx sepals, and a curved stem.
 */
export function createWhiteHibiscusGroup(
  res: SharedBerryResources,
  variantSeed: number = 0
): { group: THREE.Group; blossomHead: THREE.Group; hitTarget: THREE.Mesh } {
  const group = new THREE.Group();
  const blossomHead = new THREE.Group();
  group.add(blossomHead);

  // 1. Five overlapping ruffled ivory-white petals arranged in a pinwheel spiral
  for (let i = 0; i < 5; i++) {
    const petalPivot = new THREE.Group();
    const angle = (i * Math.PI * 2) / 5 + variantSeed * 0.25;
    petalPivot.rotation.z = angle;
    // Slight forward Z stagger so consecutive petals overlap seamlessly without Z-fighting
    petalPivot.position.z = i * 0.008;

    const petal = new THREE.Mesh(res.hibiscusPetalGeo, res.hibiscusPetalMat);
    const petalScale = 1.06 + Math.sin(variantSeed * 1.7 + i * 2.1) * 0.05;
    petal.scale.set(petalScale * 1.06, petalScale, 1);
    petal.position.y = -0.025;
    // Open trumpet/funnel angle facing viewer along +Z with tight pinwheel overlap
    petal.rotation.x = 0.08 + (i % 2 === 0 ? 0.035 : -0.02);
    petal.rotation.y = 0.09;
    petalPivot.add(petal);
    blossomHead.add(petalPivot);
  }

  // Deep velvety crimson-burgundy throat core closing the exact center around the column base
  const throatCore = new THREE.Mesh(res.hibiscusStigmaGeo, res.hibiscusStigmaMat);
  throatCore.position.set(0, 0, 0.012);
  throatCore.rotation.x = Math.PI / 2;
  throatCore.scale.set(2.35, 0.55, 2.35);
  blossomHead.add(throatCore);

  // 2. Central projecting ivory staminal column rising from the crimson throat
  const stamenGroup = new THREE.Group();
  stamenGroup.position.z = 0.02;
  const colMesh = new THREE.Mesh(res.hibiscusColumnGeo, res.hibiscusColumnMat);
  stamenGroup.add(colMesh);

  // 3. Clustered fluffy cream-yellow pollen anthers wrapped spirally along upper half of column
  const colSamples: Array<[number, number, number]> = [
    [0.036, 0.088, 0.24],
    [0.054, 0.125, 0.33],
    [0.068, 0.16, 0.41],
    [0.082, 0.195, 0.48],
  ];
  let seed = 313 + variantSeed * 37;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let r = 0; r < 12; r++) {
    const ringIdx = Math.min(colSamples.length - 1, Math.floor((r / 12) * colSamples.length));
    const [cx, cy, cz] = colSamples[ringIdx];
    const theta = r * 2.39996 + rand() * 0.35; // Golden-angle spiral around column
    const rad = 0.044 + rand() * 0.028;
    const anther = new THREE.Mesh(res.hibiscusAntherGeo, res.hibiscusAntherMat);
    anther.position.set(
      cx + Math.cos(theta) * rad,
      cy + Math.sin(theta) * rad,
      cz + (rand() - 0.5) * 0.035
    );
    const aScale = 0.72 + rand() * 0.55;
    anther.scale.setScalar(aScale);
    stamenGroup.add(anther);
  }

  // 4. Five velvety deep crimson-red stigma pads fanning out from the apex
  const apexX = 0.095;
  const apexY = 0.24;
  const apexZ = 0.56;
  for (let s = 0; s < 5; s++) {
    const ang = (s * Math.PI * 2) / 5 + 0.35;
    const dx = Math.cos(ang) * 0.068;
    const dy = Math.sin(ang) * 0.068;
    const dz = 0.055;

    const branch = new THREE.Mesh(res.hibiscusBranchGeo, res.hibiscusColumnMat);
    branch.position.set(apexX + dx * 0.5, apexY + dy * 0.5, apexZ + dz * 0.5);
    branch.lookAt(apexX + dx, apexY + dy, apexZ + dz);
    branch.rotateX(Math.PI / 2);
    stamenGroup.add(branch);

    const stigma = new THREE.Mesh(res.hibiscusStigmaGeo, res.hibiscusStigmaMat);
    stigma.position.set(apexX + dx * 1.08, apexY + dy * 1.08, apexZ + dz * 1.08);
    stigma.rotation.set(ang, 0.3, 0);
    stamenGroup.add(stigma);
  }
  blossomHead.add(stamenGroup);

  // 5. Five olive-emerald green calyx sepals cradling the rear base + curved short stem
  const calyxGroup = new THREE.Group();
  calyxGroup.position.z = -0.14;
  for (let k = 0; k < 5; k++) {
    const sepPivot = new THREE.Group();
    sepPivot.rotation.z = (k * Math.PI * 2) / 5 + Math.PI / 5;
    const sep = new THREE.Mesh(res.hibiscusSepalGeo, res.hibiscusCalyxMat);
    sep.position.y = 0.06;
    sep.rotation.x = -0.78;
    sepPivot.add(sep);
    calyxGroup.add(sepPivot);
  }
  const stem = new THREE.Mesh(res.hibiscusStemGeo, res.hibiscusCalyxMat);
  calyxGroup.add(stem);
  blossomHead.add(calyxGroup);

  // 6. Invisible generous raycast hit target for effortless interactive hover & click
  const hitTarget = new THREE.Mesh(res.hibiscusHitGeo, res.hibiscusHitMat);
  hitTarget.position.set(0, 0, 0.1);
  hitTarget.userData.hibiscusHit = true;
  group.add(hitTarget);

  return { group, blossomHead, hitTarget };
}

/**
 * Builds a single detached ruffled White Hibiscus petal for swirling interactive burst particles.
 */
export function createLooseHibiscusPetalMesh(res: SharedBerryResources): THREE.Mesh {
  const mesh = new THREE.Mesh(res.hibiscusPetalGeo, res.hibiscusPetalMat);
  mesh.visible = false;
  return mesh;
}

/**
 * Builds a sculpted 3D Coffea arabica (Coffee Flower) matching the 3 reference photos:
 * 5 slender lance-shaped waxy white star petals, pale sage-cream corolla tube core,
 * 5 curving filaments tipped with narrow tan-cream anthers alternating between petals,
 * protruding central white forked pistil with 2 gracefully curled stigma arms,
 * and a tiny pale yellow-green calyx tucked behind the petals.
 */
export function createCoffeeFlowerGroup(
  res: SharedBerryResources,
  variantSeed: number = 0
): { group: THREE.Group; blossomHead: THREE.Group; hitTarget: THREE.Mesh } {
  const group = new THREE.Group();
  const blossomHead = new THREE.Group();
  group.add(blossomHead);

  // 1. Five slender lance-shaped pure white star petals
  for (let i = 0; i < 5; i++) {
    const petalPivot = new THREE.Group();
    const angle = (i * Math.PI * 2) / 5 + variantSeed * 0.28;
    petalPivot.rotation.z = angle;
    petalPivot.position.z = i * 0.004;

    const petal = new THREE.Mesh(res.coffeeFlowerPetalGeo, res.coffeeFlowerPetalMat);
    const pScale = 0.94 + Math.sin(variantSeed * 1.9 + i * 2.3) * 0.07;
    petal.scale.set(pScale, pScale * (0.98 + Math.cos(i * 1.7 + variantSeed) * 0.05), 1);
    petal.position.y = -0.025;
    petal.rotation.x = 0.06 + (i % 2 === 0 ? 0.03 : -0.03);
    petal.rotation.y = 0.06;
    petalPivot.add(petal);
    blossomHead.add(petalPivot);
  }

  // 2. Narrow pale cream-sage corolla throat tube joining the petals cleanly
  const tube = new THREE.Mesh(res.coffeeFlowerTubeGeo, res.coffeeFlowerTubeMat);
  tube.position.z = -0.03;
  blossomHead.add(tube);

  // 3. Five slender curving stamens tipped with narrow tan-cream anthers between the petals
  for (let i = 0; i < 5; i++) {
    const stPivot = new THREE.Group();
    stPivot.rotation.z = (i * Math.PI * 2) / 5 + Math.PI / 5 + variantSeed * 0.28;
    const fil = new THREE.Mesh(res.coffeeFlowerFilamentGeo, res.coffeeFlowerTubeMat);
    fil.position.set(0, 0.02, 0.01);
    stPivot.add(fil);

    const anther = new THREE.Mesh(res.coffeeFlowerAntherGeo, res.coffeeFlowerAntherMat);
    anther.position.set(0.035, 0.14, 0.23);
    anther.rotation.set(0.28, 0.22, -0.35 + Math.sin(variantSeed + i) * 0.18);
    stPivot.add(anther);

    blossomHead.add(stPivot);
  }

  // 4. Iconic protruding central white forked pistil (style) with 2 gracefully curled stigma arms
  const styleMesh = new THREE.Mesh(res.coffeeFlowerStyleGeo, res.coffeeFlowerTubeMat);
  styleMesh.position.z = 0.015;
  blossomHead.add(styleMesh);

  for (let side = 0; side < 2; side++) {
    const stigmaArm = new THREE.Mesh(res.coffeeFlowerStigmaGeo, res.coffeeFlowerTubeMat);
    stigmaArm.position.set(0.045, 0.07, 0.45);
    stigmaArm.rotation.z = side === 0 ? 0.35 + variantSeed * 0.12 : Math.PI + 0.35 + variantSeed * 0.12;
    blossomHead.add(stigmaArm);
  }

  // 5. Tiny pale olive-green floral calyx tucked neatly behind the star petals
  const calyx = new THREE.Mesh(res.coffeeFlowerCalyxGeo, res.coffeeFlowerCalyxMat);
  calyx.position.z = -0.145;
  blossomHead.add(calyx);

  // 6. Invisible generous raycast hit target for effortless interactive hover & click
  const hitTarget = new THREE.Mesh(res.hibiscusHitGeo, res.hibiscusHitMat);
  hitTarget.position.set(0, 0, 0.1);
  hitTarget.userData.coffeeFlowerHit = true;
  group.add(hitTarget);

  return { group, blossomHead, hitTarget };
}

/**
 * Builds a single detached narrow waxy white Coffee Flower petal for click burst particles.
 */
export function createLooseCoffeePetalMesh(res: SharedBerryResources): THREE.Mesh {
  const mesh = new THREE.Mesh(res.coffeeFlowerPetalGeo, res.coffeeFlowerPetalMat);
  mesh.visible = false;
  return mesh;
}

/**
 * Builds a composite 3D floating orbiter Group containing Cherry, Blueberry,
 * Crystal Ice (for Campa Cola), and Star Anise / Cardamom + Clove sub-groups.
 */
export function createCompositeBerryGroup(
  res: SharedBerryResources,
  variantIndex: number = 0
): {
  group: THREE.Group;
  cherrySub: THREE.Group;
  blueberrySub: THREE.Group;
  iceSub: THREE.Group;
  starAniseSub: THREE.Group;
  coffeeBeanSub: THREE.Group;
} {
  const group = new THREE.Group();

  // Cherry sub-assembly (4 parts)
  const cherrySub = new THREE.Group();
  const cBody = new THREE.Mesh(res.cherryBodyGeo, res.cherryBodyMat);
  const cCalyx = new THREE.Mesh(res.cherryCalyxGeo, res.stemMat);
  cCalyx.position.set(0, 0.34, 0);
  const cStem = new THREE.Mesh(res.cherryStemGeo, res.stemMat);
  const cLeaf = new THREE.Mesh(res.leafBladeGeo, res.leafMat);
  cLeaf.scale.setScalar(0.34);
  cLeaf.position.set(0.24, 0.96, -0.02);
  cLeaf.rotation.set(0.4, 0.3, -0.9);
  cherrySub.add(cBody, cCalyx, cStem, cLeaf);

  // Blueberry sub-assembly (3 parts)
  const blueberrySub = new THREE.Group();
  const bBody = new THREE.Mesh(res.blueberryBodyGeo, res.blueberryMat);
  const bCrown = new THREE.Mesh(res.blueberryCrownGeo, res.blueberryCrownMat);
  bCrown.position.set(0, 0.39, 0);
  const bNub = new THREE.Mesh(res.cherryCalyxGeo, res.blueberryCrownMat);
  bNub.scale.setScalar(0.55);
  bNub.position.set(0, -0.41, 0);
  blueberrySub.add(bBody, bCrown, bNub);
  blueberrySub.visible = false;

  // Biriyani Spice sub-assembly: alternates hollowed Star Anise & Ribbed Cardamom + Whole Cloves
  const starAniseSub = new THREE.Group();
  if (variantIndex % 3 === 1) {
    // Twin ribbed green cardamom pods + realistic whole clove bud
    const podA = new THREE.Mesh(res.cardamomBodyGeo, res.cardamomMat);
    podA.position.set(-0.14, 0.04, 0.05);
    podA.rotation.set(0.4, 0.3, 0.55);
    const podB = new THREE.Mesh(res.cardamomBodyGeo, res.cardamomMat);
    podB.scale.setScalar(0.84);
    podB.position.set(0.18, -0.08, -0.04);
    podB.rotation.set(-0.35, -0.4, -0.75);

    const cloveGroup = new THREE.Group();
    const cloveStem = new THREE.Mesh(res.cloveStemGeo, res.cloveStemMat);
    const cloveHead = new THREE.Mesh(res.cloveHeadGeo, res.cloveHeadMat);
    cloveHead.position.set(0, 0.19, 0);
    cloveGroup.add(cloveStem, cloveHead);
    cloveGroup.position.set(0.02, -0.18, 0.14);
    cloveGroup.rotation.set(0.8, 0.2, 0.3);
    starAniseSub.add(podA, podB, cloveGroup);
  } else {
    // Sculpted 8-carpel hollowed Star Anise pod with nestled chestnut seeds + gnarled stem hub
    const hub = new THREE.Mesh(res.aniseHubGeo, res.anisePodMat);
    hub.position.set(0, -0.01, 0);
    const twig = new THREE.Mesh(res.aniseTwigGeo, res.cloveStemMat);
    starAniseSub.add(hub, twig);

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8 + ((i * 5) % 3 - 1) * 0.045;
      const carpelScale = i === 6 ? 0.78 : 0.92 + ((i * 7) % 3) * 0.06;
      const carpel = new THREE.Mesh(res.aniseArmGeo, res.anisePodMat);
      carpel.rotation.y = a;
      carpel.rotation.x = ((i % 3) - 1) * 0.035;
      carpel.scale.setScalar(carpelScale);
      starAniseSub.add(carpel);

      // Leave 1 carpel open & empty for authentic dried botanical character
      if (i !== 5) {
        const seedDist = 0.23 * carpelScale;
        const seed = new THREE.Mesh(res.aniseSeedGeo, res.aniseSeedMat);
        seed.position.set(Math.sin(a) * seedDist, 0.008, Math.cos(a) * seedDist);
        seed.rotation.y = a;
        seed.scale.setScalar(carpelScale);
        starAniseSub.add(seed);
      }
    }
    starAniseSub.rotation.x = 0.72;
  }
  starAniseSub.visible = false;

  // Chilled Crystal Ice Cube sub-assembly for Campa Cola
  const iceSub = new THREE.Group();
  const iceCluster = new THREE.Group();
  populateCrystalIceCube(iceCluster, res, variantIndex + 1);
  iceCluster.rotation.set(0.42 + variantIndex * 0.34, 0.65 + variantIndex * 0.48, 0.24);
  iceSub.scale.setScalar(0.92);
  iceSub.add(iceCluster);
  iceSub.visible = false;

  // Roasted coffee bean sub-assembly for Paper Boat Zero Sparkling Coffee (clean plump single bean)
  const coffeeBeanSub = new THREE.Group();
  const beanMesh = new THREE.Mesh(res.coffeeBeanGeo, res.coffeeBeanMat);
  beanMesh.scale.setScalar(0.88);
  beanMesh.rotation.set(0.45 + variantIndex * 0.25, variantIndex * 0.65, 0.22);
  coffeeBeanSub.add(beanMesh);
  coffeeBeanSub.visible = false;

  group.add(cherrySub, blueberrySub, iceSub, starAniseSub, coffeeBeanSub);
  return { group, cherrySub, blueberrySub, iceSub, starAniseSub, coffeeBeanSub };
}

/**
 * Builds a composite curved botanical leaf with delicate stem petiole for background parallax layers.
 */
export function createCompositeLeafGroup(res: SharedBerryResources): THREE.Group {
  const leafGroup = new THREE.Group();
  const blade = new THREE.Mesh(res.leafBladeGeo, res.leafMat);
  blade.rotation.x = 0.25;

  const petiole = new THREE.Mesh(res.leafPetioleGeo, res.stemMat);
  petiole.rotation.x = 0.25;

  leafGroup.add(blade, petiole);
  return leafGroup;
}

export interface CarouselSeatPose {
  id: FlavorId;
  localAngle: number;
  scale: number;
  visible: boolean;
  stepAngleRad?: number;
}

export interface TableEnvironmentRig {
  root: THREE.Group;
  turntablePivot: THREE.Group;
  setTurntableAngle: (angleRad: number) => void;
  configureSeats: (
    activeFlavor: FlavorId,
    activeSeatAngle: number,
    outgoingFlavor?: FlavorId | null,
    outgoingSeatAngle?: number,
    outScale?: number,
    inScale?: number
  ) => void;
  configureCarouselSeats: (seats: CarouselSeatPose[]) => void;
  getCampaCanHibiscusHitTargets: () => THREE.Object3D[];
  triggerTableHibiscusImpulse: (index?: number, radialKick?: number) => THREE.Vector3[];
  updateCampaCanHibiscus: (
    elapsedSec: number,
    dt: number,
    windX?: number,
    windY?: number,
    hoveredIndex?: number
  ) => void;
  getCoffeeFlowerHitTargets: () => THREE.Object3D[];
  triggerTableCoffeeFlowerImpulse: (index?: number, radialKick?: number) => THREE.Vector3[];
  updateCoffeeFlowers: (
    elapsedSec: number,
    dt: number,
    windX?: number,
    windY?: number,
    hoveredIndex?: number
  ) => void;
  setFlavor: (flavor: FlavorId) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

/**
 * Builds a sculptural rotating circular oiled-walnut dining tabletop scene with brass inlay detailing,
 * woven cork-and-brass coasters,
 * copper dum lid, and resting real-size botanical garnishes mounted per rotating table seat.
 */
export function createTableEnvironmentRig(
  walnutMaps: { map: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture },
  coasterMaps: { map: THREE.Texture; bumpMap: THREE.Texture; normalMap?: THREE.Texture; roughnessMap?: THREE.Texture },
  copperMaps: { map: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture; normalMap?: THREE.Texture },
  contactShadowTex: THREE.CanvasTexture,
  sharedRes: SharedBerryResources,
  isSoftwareGl: boolean,
  tableTopY: number = -1.16
): TableEnvironmentRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const { PIVOT_Z, SEAT_RADIUS } = TABLE_TURN_CONSTANTS;

  // Rotating turntable pivot centered behind the hero seat so active seat sits at exact world (0, tableTopY, 0)
  const turntablePivot = new THREE.Group();
  turntablePivot.position.set(0, 0, PIVOT_Z);
  root.add(turntablePivot);

  // 1. Rustic Reclaimed Wooden Plank Bar Table (planks run straight toward camera along Z)
  // Stationary wide tabletop extends edge-to-edge while turntablePivot smoothly carries items across it.
  const plankDeckGroup = new THREE.Group();
  root.add(plankDeckGroup);

  const plankThickness = 0.56;
  const plankDepth = 10.4; // z: -8.0 (rear) to +2.4 (front edge)
  const plankCenterZ = -2.8;
  const frontBevelH = 0.04;

  // Slightly varied plank tints & textures drawn from the weathered taupe-walnut reference
  const plankTints = [0xf6efe6, 0xddd0bf, 0xcab8a2, 0xe8dccb];
  const plankMats = plankTints.map(
    (tint) =>
      new THREE.MeshStandardMaterial({
        color: tint,
        map: walnutMaps.map,
        bumpMap: walnutMaps.bumpMap,
        bumpScale: 0.088,
        roughnessMap: walnutMaps.roughnessMap,
        roughness: 0.88,
        metalness: 0.02,
        envMapIntensity: 0.34,
      })
  );
  // Rough dark end-grain / shadowed vertical sides & front faces for thick plank slabs
  const plankEndGrainMat = new THREE.MeshStandardMaterial({
    color: 0x3b2f25,
    map: walnutMaps.map,
    bumpMap: walnutMaps.bumpMap,
    bumpScale: 0.11,
    roughnessMap: walnutMaps.roughnessMap,
    roughness: 0.94,
    metalness: 0.01,
    envMapIntensity: 0.18,
  });
  // Deep charcoal-shadow sub-apron sitting inside plank seam gaps so seams read as real crevices
  const subDeckMat = new THREE.MeshStandardMaterial({
    color: 0x0f0b08,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.05,
  });
  // Aged blackened-bronze coaster bezel to complement the rustic weathered timber
  const brassInlayMat = new THREE.MeshStandardMaterial({
    color: 0x62503e,
    metalness: 0.72,
    roughness: 0.42,
    envMapIntensity: 0.72,
  });

  const subDeckGeo = new THREE.BoxGeometry(18.6, 0.34, plankDepth - 0.18);
  const subDeckMesh = new THREE.Mesh(subDeckGeo, subDeckMat);
  subDeckMesh.position.set(0, tableTopY - 0.31, plankCenterZ - 0.06);
  plankDeckGroup.add(subDeckMesh);

  disposables.push(...plankMats, plankEndGrainMat, subDeckMat, brassInlayMat, subDeckGeo);

  // Build 15 individual wide weathered planks running front-to-back across ~18.4 units
  const plankWidths = [
    1.18, 1.06, 1.24, 1.12, 1.22, 1.08, 1.26, 1.16, 1.2, 1.08, 1.24, 1.14, 1.18, 1.06, 1.2,
  ];
  const gapSeed = [
    0.068, 0.052, 0.074, 0.058, 0.066, 0.054, 0.072, 0.062, 0.068, 0.056, 0.07, 0.058, 0.064, 0.052,
  ];
  const heightOffsets = [
    -0.005, -0.001, -0.007, -0.002, -0.006, 0.0, -0.004, -0.001, -0.006, -0.002, -0.005, 0.0,
    -0.004, -0.002, -0.006,
  ];

  const totalWidth =
    plankWidths.reduce((sum, w) => sum + w, 0) + gapSeed.reduce((sum, g) => sum + g, 0);
  let cursorX = -totalWidth * 0.5;

  for (let i = 0; i < plankWidths.length; i++) {
    const pw = plankWidths[i];
    const px = cursorX + pw * 0.5;
    const pyOffset = heightOffsets[i % heightOffsets.length];
    const pGeo = new THREE.BoxGeometry(pw, plankThickness - frontBevelH, plankDepth);
    // Flip UV randomly on alternate planks so every single board reads uniquely
    const uvAttr = pGeo.attributes.uv;
    const flipU = i % 2 === 1;
    const flipV = i % 3 === 0;
    const vShift = ((i * 0.37) % 1) * 0.65;
    for (let uIdx = 0; uIdx < uvAttr.count; uIdx++) {
      let u = uvAttr.getX(uIdx);
      let v = uvAttr.getY(uIdx);
      if (flipU) u = 1 - u;
      if (flipV) v = 1 - v;
      uvAttr.setXY(uIdx, u, v + vShift);
    }
    uvAttr.needsUpdate = true;

    const topMat = plankMats[(i * 3 + (i % 2)) % plankMats.length];
    // BoxGeometry material order: +X, -X, +Y (top), -Y (bottom), +Z (front face), -Z (back)
    const slabMats = [
      plankEndGrainMat,
      plankEndGrainMat,
      topMat,
      plankEndGrainMat,
      plankEndGrainMat,
      plankEndGrainMat,
    ];
    const plank = new THREE.Mesh(pGeo, slabMats);
    plank.position.set(px, tableTopY - frontBevelH - (plankThickness - frontBevelH) * 0.5 + pyOffset, plankCenterZ);
    plank.receiveShadow = !isSoftwareGl;
    plankDeckGroup.add(plank);
    disposables.push(pGeo);

    // Subtle top weathered plank cap so the front chamfer catches overhead light cleanly
    const capGeo = new THREE.BoxGeometry(pw - 0.04, frontBevelH, plankDepth - 0.03);
    const capUv = capGeo.attributes.uv;
    for (let uIdx = 0; uIdx < capUv.count; uIdx++) {
      let u = capUv.getX(uIdx);
      let v = capUv.getY(uIdx);
      if (flipU) u = 1 - u;
      if (flipV) v = 1 - v;
      capUv.setXY(uIdx, u, v + vShift);
    }
    capUv.needsUpdate = true;
    const capMesh = new THREE.Mesh(capGeo, slabMats);
    capMesh.position.set(px, tableTopY - frontBevelH * 0.5 + pyOffset, plankCenterZ - 0.01);
    capMesh.receiveShadow = !isSoftwareGl;
    plankDeckGroup.add(capMesh);
    disposables.push(capGeo);

    cursorX += pw + (gapSeed[i] ?? 0.06);
  }

  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.50,
    depthWrite: false,
  });
  const shadowPlaneGeo = new THREE.PlaneGeometry(1, 1);
  shadowPlaneGeo.rotateX(-Math.PI / 2);
  disposables.push(shadowMat, shadowPlaneGeo);

  const addContactShadow = (parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sz: number) => {
    const decal = new THREE.Mesh(shadowPlaneGeo, shadowMat);
    decal.position.set(x, y, z);
    decal.scale.set(sx, 1, sz);
    parent.add(decal);
    return decal;
  };

  // Shared coaster geometries & materials
  const coasterThickness = 0.036;
  const coasterGeo = new THREE.CylinderGeometry(0.84, 0.87, coasterThickness, 48);
  const coasterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: coasterMaps.map,
    normalMap: coasterMaps.normalMap ?? null,
    normalScale: new THREE.Vector2(0.32, 0.32),
    bumpMap: coasterMaps.normalMap ? null : coasterMaps.bumpMap,
    bumpScale: 0.014,
    roughnessMap: coasterMaps.roughnessMap ?? null,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.52,
  });
  const bezelGeo = new THREE.TorusGeometry(0.865, 0.016, 10, 48);
  bezelGeo.rotateX(Math.PI / 2);

  disposables.push(coasterGeo, coasterMat, bezelGeo);

  const buildSeatPlaceSetting = (flavor: FlavorId) => {
    const seatGroup = new THREE.Group();
    const placement = computeTablePlacement(flavor, tableTopY, coasterThickness);

    const coasterGroup = new THREE.Group();
    coasterGroup.position.set(0, tableTopY, 0);
    coasterGroup.scale.set(placement.coasterScale, 1, placement.coasterScale);

    const coasterMesh = new THREE.Mesh(coasterGeo, coasterMat);
    coasterMesh.position.y = coasterThickness * 0.5;
    coasterMesh.receiveShadow = !isSoftwareGl;
    coasterMesh.castShadow = !isSoftwareGl;

    const bezelMesh = new THREE.Mesh(bezelGeo, brassInlayMat);
    bezelMesh.position.y = 0.016;

    addContactShadow(coasterGroup, 0.03, 0.0015, 0.04, 2.08, 2.08);
    const innerShadowSize =
      flavor === 'bengali'
        ? 1.18
        : flavor === 'momos' || flavor === 'momo' || flavor === 'darjeelingFried' || flavor === 'darjeelingSteamed'
          ? 1.28
          : 1.36;
    addContactShadow(
      coasterGroup,
      0.015,
      coasterThickness + 0.0015,
      0.015,
      innerShadowSize,
      innerShadowSize
    );
    coasterGroup.add(coasterMesh, bezelMesh);
    seatGroup.add(coasterGroup);

    turntablePivot.add(seatGroup);
    return seatGroup;
  };

  // 4. Independent Rotating Table Seats (each holding its coaster and garnishes)
  const seatMounts: Record<FlavorId, THREE.Group> = {
    classic: buildSeatPlaceSetting('classic'),
    blue: buildSeatPlaceSetting('blue'),
    campa: buildSeatPlaceSetting('campa'),
    campaLemon: buildSeatPlaceSetting('campaLemon'),
    campaColaCan: buildSeatPlaceSetting('campaColaCan'),
    campaOrange: buildSeatPlaceSetting('campaOrange'),
    coffee: buildSeatPlaceSetting('coffee'),
    biriyani: buildSeatPlaceSetting('biriyani'),
    bengali: buildSeatPlaceSetting('bengali'),
    momos: buildSeatPlaceSetting('momos'),
    momo: buildSeatPlaceSetting('momo'),
    darjeelingFried: buildSeatPlaceSetting('darjeelingFried'),
    darjeelingSteamed: buildSeatPlaceSetting('darjeelingSteamed'),
    spirit: buildSeatPlaceSetting('spirit'),
  };

  const classicProps = new THREE.Group();
  const blueProps = new THREE.Group();
  const campaProps = new THREE.Group();
  const campaLemonProps = new THREE.Group();
  const campaColaCanProps = new THREE.Group();
  const campaOrangeProps = new THREE.Group();
  const coffeeProps = new THREE.Group();
  const biriyaniProps = new THREE.Group();
  const bengaliProps = new THREE.Group();
  const momosProps = new THREE.Group();
  const momoProps = new THREE.Group();
  const darjeelingFriedProps = new THREE.Group();
  const darjeelingSteamedProps = new THREE.Group();
  const spiritProps = new THREE.Group();
  seatMounts.classic.add(classicProps);
  seatMounts.blue.add(blueProps);
  seatMounts.campa.add(campaProps);
  seatMounts.campaLemon.add(campaLemonProps);
  seatMounts.campaColaCan.add(campaColaCanProps);
  seatMounts.campaOrange.add(campaOrangeProps);
  seatMounts.coffee.add(coffeeProps);
  seatMounts.biriyani.add(biriyaniProps);
  seatMounts.bengali.add(bengaliProps);
  seatMounts.momos.add(momosProps);
  seatMounts.momo.add(momoProps);
  seatMounts.darjeelingFried.add(darjeelingFriedProps);
  seatMounts.darjeelingSteamed.add(darjeelingSteamedProps);
  seatMounts.spirit.add(spiritProps);

  const spawnCherryOnTable = (x: number, z: number, scale: number, rotY: number) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(sharedRes.cherryBodyGeo, sharedRes.cherryBodyMat);
    const calyx = new THREE.Mesh(sharedRes.cherryCalyxGeo, sharedRes.stemMat);
    calyx.position.set(0, 0.34, 0);
    const stem = new THREE.Mesh(sharedRes.cherryStemGeo, sharedRes.stemMat);
    body.castShadow = !isSoftwareGl;
    g.add(body, calyx, stem);
    g.scale.setScalar(scale);
    g.rotation.set(0.14, rotY, -0.1);
    g.position.set(x, tableTopY + 0.43 * scale, z);
    classicProps.add(g);
    addContactShadow(classicProps, x + 0.02, tableTopY + 0.0015, z + 0.02, scale * 1.45, scale * 1.45);
  };

  spawnCherryOnTable(-1.26, 0.92, 0.3, 0.6);
  spawnCherryOnTable(-1.58, 0.68, 0.28, 2.2);
  spawnCherryOnTable(-0.78, 1.38, 0.29, -0.8);

  const spawnBlueberryOnTable = (x: number, z: number, scale: number, tiltZ: number) => {
    const g = new THREE.Group();
    const bBody = new THREE.Mesh(sharedRes.blueberryBodyGeo, sharedRes.blueberryMat);
    const bCrown = new THREE.Mesh(sharedRes.blueberryCrownGeo, sharedRes.blueberryCrownMat);
    bCrown.position.set(0, 0.39, 0);
    bBody.castShadow = !isSoftwareGl;
    g.add(bBody, bCrown);
    g.scale.setScalar(scale);
    g.rotation.set(0.24, x * 2.5, tiltZ);
    g.position.set(x, tableTopY + 0.41 * scale, z);
    blueProps.add(g);
    addContactShadow(blueProps, x + 0.015, tableTopY + 0.0015, z + 0.015, scale * 1.35, scale * 1.35);
  };

  spawnBlueberryOnTable(-1.22, 0.98, 0.195, 0.2);
  spawnBlueberryOnTable(-1.46, 0.74, 0.18, -0.3);
  spawnBlueberryOnTable(-0.98, 1.24, 0.19, 0.15);
  spawnBlueberryOnTable(-0.62, 1.38, 0.185, -0.2);

  const tableLeaf = createCompositeLeafGroup(sharedRes);
  tableLeaf.scale.setScalar(0.42);
  tableLeaf.rotation.set(-Math.PI * 0.48, 0.1, 0.65);
  tableLeaf.position.set(-1.52, tableTopY + 0.035, 1.22);
  blueProps.add(tableLeaf);
  addContactShadow(blueProps, -1.52, tableTopY + 0.0015, 1.22, 0.48, 0.32);

  // Stationary Hammered Copper Dum Lid resting cleanly on the walnut table behind-left of the Handi
  const tableCopperMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: copperMaps.map,
    ...(copperMaps.normalMap
      ? { normalMap: copperMaps.normalMap, normalScale: new THREE.Vector2(0.32, 0.32) }
      : { bumpMap: copperMaps.bumpMap, bumpScale: 0.014 }),
    roughnessMap: copperMaps.roughnessMap,
    roughness: 1.0,
    metalness: 1.0,
    envMapIntensity: 1.12,
  });
  const tableLidKnobMat = new THREE.MeshStandardMaterial({
    color: 0xb87333,
    roughness: 0.34,
    metalness: 1.0,
    envMapIntensity: 1.10,
  });
  const tableLidProfile = new THREE.SplineCurve([
    new THREE.Vector2(0.0, 0.192),
    new THREE.Vector2(0.24, 0.172),
    new THREE.Vector2(0.58, 0.072),
    new THREE.Vector2(0.825, -0.042),
    new THREE.Vector2(0.84, -0.025),
    new THREE.Vector2(0.79, 0.0),
    new THREE.Vector2(0.58, 0.1),
    new THREE.Vector2(0.24, 0.2),
    new THREE.Vector2(0.0, 0.22),
  ]).getPoints(28);
  const tableLidGeo = new THREE.LatheGeometry(tableLidProfile, 128, -Math.PI, Math.PI * 2);
  smoothLatheSeamNormals(tableLidGeo, 128, tableLidProfile.length);
  const tableLidStemGeo = new THREE.CylinderGeometry(0.035, 0.05, 0.1, 20);
  const tableLidKnobGeo = new THREE.SphereGeometry(0.095, 24, 18);
  disposables.push(tableCopperMat, tableLidKnobMat, tableLidGeo, tableLidStemGeo, tableLidKnobGeo);

  const tableLidGroup = new THREE.Group();
  const tableLidMesh = new THREE.Mesh(tableLidGeo, tableCopperMat);
  tableLidMesh.castShadow = !isSoftwareGl;
  const tableLidStem = new THREE.Mesh(tableLidStemGeo, tableLidKnobMat);
  tableLidStem.position.y = 0.24;
  const tableLidKnob = new THREE.Mesh(tableLidKnobGeo, tableLidKnobMat);
  tableLidKnob.position.y = 0.32;
  tableLidGroup.add(tableLidMesh, tableLidStem, tableLidKnob);
  tableLidGroup.scale.setScalar(1.18);
  tableLidGroup.position.set(-1.55, tableTopY + 0.042 * 1.18, -1.95);
  biriyaniProps.add(tableLidGroup);
  addContactShadow(biriyaniProps, -1.53, tableTopY + 0.0015, -1.93, 2.35, 2.35);

  // Real-size whole biriyani spices resting cleanly in open left-center wood foreground
  const spawnStarAniseOnTable = (x: number, z: number, scale: number, yaw: number) => {
    const pod = new THREE.Group();
    const hub = new THREE.Mesh(sharedRes.aniseHubGeo, sharedRes.anisePodMat);
    pod.add(hub);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const carpelScale = 0.9 + (i % 3) * 0.06;
      const carpel = new THREE.Mesh(sharedRes.aniseArmGeo, sharedRes.anisePodMat);
      carpel.rotation.y = a;
      carpel.scale.setScalar(carpelScale);
      pod.add(carpel);
      if (i !== 5) {
        const seed = new THREE.Mesh(sharedRes.aniseSeedGeo, sharedRes.aniseSeedMat);
        seed.position.set(Math.sin(a) * 0.23 * carpelScale, 0.008, Math.cos(a) * 0.23 * carpelScale);
        seed.rotation.y = a;
        seed.scale.setScalar(carpelScale);
        pod.add(seed);
      }
    }
    pod.scale.setScalar(scale);
    pod.rotation.set(0.05, yaw, 0.04);
    pod.position.set(x, tableTopY + 0.14 * scale, z);
    biriyaniProps.add(pod);
    addContactShadow(biriyaniProps, x, tableTopY + 0.0015, z, scale * 1.5, scale * 1.5);
  };

  spawnStarAniseOnTable(-1.52, 1.24, 0.35, 0.45);
  spawnStarAniseOnTable(-0.48, 1.62, 0.32, 1.85);

  const cardamomPositions = [
    { x: -1.1, z: 1.42, yaw: 0.65, scale: 0.24 },
    { x: -1.24, z: 1.58, yaw: -0.45, scale: 0.22 },
  ];
  for (const cp of cardamomPositions) {
    const card = new THREE.Mesh(sharedRes.cardamomBodyGeo, sharedRes.cardamomMat);
    card.scale.setScalar(cp.scale);
    card.rotation.set(Math.PI * 0.5, cp.yaw, 0.35);
    card.position.set(cp.x, tableTopY + 0.22 * cp.scale, cp.z);
    biriyaniProps.add(card);
    addContactShadow(biriyaniProps, cp.x, tableTopY + 0.0015, cp.z, 0.24, 0.16);
  }

  const clovePositions = [
    { x: -1.36, z: 1.48, yaw: 1.1 },
    { x: -0.78, z: 1.56, yaw: -0.75 },
  ];
  for (const cl of clovePositions) {
    const cg = new THREE.Group();
    const stem = new THREE.Mesh(sharedRes.cloveStemGeo, sharedRes.cloveStemMat);
    const head = new THREE.Mesh(sharedRes.cloveHeadGeo, sharedRes.cloveHeadMat);
    head.position.set(0, 0.19, 0);
    cg.add(stem, head);
    cg.scale.setScalar(0.29);
    cg.rotation.set(Math.PI * 0.48, cl.yaw, 0.22);
    cg.position.set(cl.x, tableTopY + 0.032, cl.z);
    biriyaniProps.add(cg);
    addContactShadow(biriyaniProps, cl.x, tableTopY + 0.0015, cl.z, 0.16, 0.1);
  }

  // Chilled crystal ice cubes resting on the wooden table for Campa Cola + wet melt puddles
  const iceTablePositions = [
    { x: -1.3, z: 0.96, scale: 0.9, rotY: 0.42 },
    { x: -1.6, z: 1.24, scale: 0.76, rotY: 1.18 },
    { x: -0.92, z: 1.38, scale: 0.82, rotY: -0.62 },
  ];
  iceTablePositions.forEach((ic, idx) => {
    const iceGroup = new THREE.Group();
    const iceBody = new THREE.Group();
    populateCrystalIceCube(iceBody, sharedRes, idx + 4);
    iceGroup.add(iceBody);
    iceGroup.scale.setScalar(ic.scale);
    iceGroup.rotation.set(0.03, ic.rotY, -0.02);
    iceGroup.position.set(ic.x, tableTopY + 0.132 * ic.scale, ic.z);
    campaProps.add(iceGroup);

    const puddle = new THREE.Mesh(sharedRes.icePuddleGeo, sharedRes.icePuddleMat);
    puddle.position.set(ic.x + 0.01, tableTopY + 0.0022, ic.z + 0.01);
    puddle.rotation.y = ic.rotY * 0.7;
    puddle.scale.set(ic.scale * 1.15, 1, ic.scale * 0.94);
    campaProps.add(puddle);

    addContactShadow(campaProps, ic.x + 0.012, tableTopY + 0.0015, ic.z + 0.012, ic.scale * 0.48, ic.scale * 0.48);
  });

  // Add chilled ice cubes & melt puddles around the three new sleek Campa cans
  for (const canProps of [campaLemonProps, campaColaCanProps, campaOrangeProps]) {
    iceTablePositions.forEach((ic, idx) => {
      const iceGroup = new THREE.Group();
      const iceBody = new THREE.Group();
      populateCrystalIceCube(iceBody, sharedRes, idx + 7);
      iceGroup.add(iceBody);
      iceGroup.scale.setScalar(ic.scale * 0.88);
      iceGroup.rotation.set(0.03, ic.rotY + 0.35, -0.02);
      iceGroup.position.set(ic.x, tableTopY + 0.132 * ic.scale * 0.88, ic.z);
      canProps.add(iceGroup);

      const puddle = new THREE.Mesh(sharedRes.icePuddleGeo, sharedRes.icePuddleMat);
      puddle.position.set(ic.x + 0.01, tableTopY + 0.0022, ic.z + 0.01);
      puddle.rotation.y = ic.rotY * 0.7;
      puddle.scale.set(ic.scale * 0.98, 1, ic.scale * 0.82);
      canProps.add(puddle);

      addContactShadow(canProps, ic.x + 0.012, tableTopY + 0.0015, ic.z + 0.012, ic.scale * 0.42, ic.scale * 0.42);
    });
  }

  // Two hand-cut crystal ice cubes & wet puddles flanking the spirit coaster in Table View
  [
    { x: -1.62, z: 1.18, scale: 0.86, rotY: 0.48 },
    { x: -1.32, z: 1.48, scale: 0.78, rotY: -0.52 },
  ].forEach((ic, idx) => {
    const iceGroup = new THREE.Group();
    const iceBody = new THREE.Group();
    populateCrystalIceCube(iceBody, sharedRes, idx + 10);
    iceGroup.add(iceBody);
    iceGroup.scale.setScalar(ic.scale);
    iceGroup.rotation.set(0.02, ic.rotY, -0.02);
    iceGroup.position.set(ic.x, tableTopY + 0.132 * ic.scale, ic.z);
    spiritProps.add(iceGroup);

    const puddle = new THREE.Mesh(sharedRes.icePuddleGeo, sharedRes.icePuddleMat);
    puddle.position.set(ic.x + 0.01, tableTopY + 0.0022, ic.z + 0.01);
    puddle.rotation.y = ic.rotY * 0.7;
    puddle.scale.set(ic.scale * 0.96, 1, ic.scale * 0.82);
    spiritProps.add(puddle);

    addContactShadow(spiritProps, ic.x + 0.012, tableTopY + 0.0015, ic.z + 0.012, ic.scale * 0.42, ic.scale * 0.42);
  });

  // Interactive sculpted 3D White Hibiscus flowers hovering around Campa Cola Can in Table View
  const campaCanHibiscusItems: Array<{
    group: THREE.Group;
    blossomHead: THREE.Group;
    hitTarget: THREE.Mesh;
    anchor: CampaCanHibiscusAnchor;
    spring: HibiscusSpringState;
  }> = [];
  const campaCanHibiscusHitTargets: THREE.Object3D[] = [];

  CAMPA_CAN_TABLE_HIBISCUS_ANCHORS.forEach((anchor, idx) => {
    const { group, blossomHead, hitTarget } = createWhiteHibiscusGroup(sharedRes, idx + 11);
    hitTarget.userData.tableHibiscusIndex = idx;
    group.scale.setScalar(anchor.scale);
    const pose0 = evaluateCampaCanHibiscusFloat(anchor, 0);
    group.position.set(pose0.x, tableTopY + pose0.y, pose0.z);
    group.rotation.set(pose0.rotX, pose0.rotY, pose0.rotZ);
    campaColaCanProps.add(group);
    campaCanHibiscusItems.push({
      group,
      blossomHead,
      hitTarget,
      anchor,
      spring: createHibiscusSpringState(anchor.phase),
    });
    campaCanHibiscusHitTargets.push(hitTarget);
  });

  const getCampaCanHibiscusHitTargets = (): THREE.Object3D[] =>
    seatMounts.campaColaCan.visible ? campaCanHibiscusHitTargets : [];

  const triggerTableHibiscusImpulse = (targetIndex?: number, radialKick: number = 2.6): THREE.Vector3[] => {
    const burstOrigins: THREE.Vector3[] = [];
    campaCanHibiscusItems.forEach((item, idx) => {
      if (targetIndex !== undefined && idx !== targetIndex) return;
      const len = Math.hypot(item.anchor.x, item.anchor.z) || 1;
      const nx = item.anchor.x / len;
      const nz = item.anchor.z / len;
      triggerHibiscusBloomImpulse(
        item.spring,
        nx * radialKick,
        1.15 + (idx % 3) * 0.25,
        nz * radialKick * 0.65,
        targetIndex !== undefined ? 9.5 : 5.8 + (idx % 3) * 1.2,
        targetIndex !== undefined ? 4.6 : 3.2
      );
      const wp = new THREE.Vector3();
      item.group.getWorldPosition(wp);
      burstOrigins.push(wp);
    });
    return burstOrigins;
  };

  const updateCampaCanHibiscus = (
    elapsedSec: number,
    dt: number,
    windX: number = 0,
    windY: number = 0,
    hoveredIndex: number = -1
  ) => {
    if (!seatMounts.campaColaCan.visible) return;
    for (let i = 0; i < campaCanHibiscusItems.length; i++) {
      const item = campaCanHibiscusItems[i];
      const hovered = i === hoveredIndex;
      stepHibiscusSpring(
        item.spring,
        dt,
        windX * (0.6 + (i % 3) * 0.22),
        windY * 0.35,
        0,
        hovered
      );
      const pose = evaluateCampaCanHibiscusFloat(item.anchor, elapsedSec);
      item.group.position.set(
        pose.x + item.spring.ox,
        tableTopY + pose.y + item.spring.oy,
        pose.z + item.spring.oz
      );
      item.group.rotation.set(
        pose.rotX + Math.sin(item.spring.flutterPhase) * 0.08 * (1 + item.spring.hoverBlend),
        pose.rotY + item.spring.ox * 0.32,
        pose.rotZ + item.spring.ox * -0.18
      );
      item.blossomHead.rotation.z = item.spring.spinAngle;
      item.group.scale.setScalar(
        Math.max(0.15, item.anchor.scale * (1 + item.spring.scaleOffset))
      );
    }
  };

  // Resting dark-roast coffee beans & fresh green leaf garnish for Paper Boat Zero Sparkling Coffee
  const coffeeBeanCoords = [
    { x: -1.18, z: 0.96, yaw: 0.45, scale: 0.62 },
    { x: -1.46, z: 0.78, yaw: -0.78, scale: 0.56 },
    { x: -0.92, z: 1.24, yaw: 1.15, scale: 0.58 },
    { x: -1.34, z: 1.18, yaw: 0.18, scale: 0.54 },
    { x: -0.68, z: 1.38, yaw: -0.35, scale: 0.52 },
  ];
  for (const cb of coffeeBeanCoords) {
    const bean = new THREE.Mesh(sharedRes.coffeeBeanGeo, sharedRes.coffeeBeanMat);
    bean.scale.setScalar(cb.scale);
    bean.rotation.set(Math.PI, cb.yaw, 0.08);
    bean.position.set(cb.x, tableTopY + 0.115 * cb.scale, cb.z);
    bean.castShadow = !isSoftwareGl;
    coffeeProps.add(bean);
    addContactShadow(coffeeProps, cb.x + 0.01, tableTopY + 0.0015, cb.z + 0.01, cb.scale * 0.62, cb.scale * 0.46);
  }
  const coffeeTableLeaf = createCompositeLeafGroup(sharedRes);
  coffeeTableLeaf.scale.setScalar(0.38);
  coffeeTableLeaf.rotation.set(-Math.PI * 0.48, 0.08, 0.52);
  coffeeTableLeaf.position.set(-1.54, tableTopY + 0.032, 1.04);
  coffeeProps.add(coffeeTableLeaf);
  addContactShadow(coffeeProps, -1.54, tableTopY + 0.0015, 1.04, 0.44, 0.28);

  // Interactive sculpted 3D Coffea arabica (Coffee Flowers) hovering around Sparkling Coffee in Table View
  const coffeeFlowerItems: Array<{
    group: THREE.Group;
    blossomHead: THREE.Group;
    hitTarget: THREE.Mesh;
    anchor: CampaCanHibiscusAnchor;
    spring: HibiscusSpringState;
  }> = [];
  const coffeeFlowerHitTargets: THREE.Object3D[] = [];

  COFFEE_TABLE_FLOWER_ANCHORS.forEach((anchor, idx) => {
    const { group, blossomHead, hitTarget } = createCoffeeFlowerGroup(sharedRes, idx + 31);
    hitTarget.userData.tableCoffeeFlowerIndex = idx;
    group.visible = false;
    group.scale.setScalar(anchor.scale);
    const pose0 = evaluateCoffeeFlowerFloat(anchor, 0);
    group.position.set(pose0.x, tableTopY + pose0.y, pose0.z);
    group.rotation.set(pose0.rotX, pose0.rotY, pose0.rotZ);
    coffeeProps.add(group);
    coffeeFlowerItems.push({
      group,
      blossomHead,
      hitTarget,
      anchor,
      spring: createHibiscusSpringState(anchor.phase),
    });
    coffeeFlowerHitTargets.push(hitTarget);
  });

  const getCoffeeFlowerHitTargets = (): THREE.Object3D[] => [];

  const triggerTableCoffeeFlowerImpulse = (targetIndex?: number, radialKick: number = 2.6): THREE.Vector3[] => {
    const burstOrigins: THREE.Vector3[] = [];
    coffeeFlowerItems.forEach((item, idx) => {
      if (targetIndex !== undefined && idx !== targetIndex) return;
      const len = Math.hypot(item.anchor.x, item.anchor.z) || 1;
      const nx = item.anchor.x / len;
      const nz = item.anchor.z / len;
      triggerHibiscusBloomImpulse(
        item.spring,
        nx * radialKick,
        1.15 + (idx % 3) * 0.25,
        nz * radialKick * 0.65,
        targetIndex !== undefined ? 9.5 : 5.8 + (idx % 3) * 1.2,
        targetIndex !== undefined ? 4.6 : 3.2
      );
      const wp = new THREE.Vector3();
      item.group.getWorldPosition(wp);
      burstOrigins.push(wp);
    });
    return burstOrigins;
  };

  const updateCoffeeFlowers = (
    elapsedSec: number,
    dt: number,
    windX: number = 0,
    windY: number = 0,
    hoveredIndex: number = -1
  ) => {
    if (!seatMounts.coffee.visible) return;
    // Botanicals are strictly scoped to the Campa Cola can; keep coffee flowers hidden.
    for (let i = 0; i < coffeeFlowerItems.length; i++) {
      coffeeFlowerItems[i].group.visible = false;
    }
    return;
    for (let i = 0; i < coffeeFlowerItems.length; i++) {
      const item = coffeeFlowerItems[i];
      const hovered = i === hoveredIndex;
      stepHibiscusSpring(
        item.spring,
        dt,
        windX * (0.6 + (i % 3) * 0.22),
        windY * 0.35,
        0,
        hovered
      );
      const pose = evaluateCoffeeFlowerFloat(item.anchor, elapsedSec);
      item.group.position.set(
        pose.x + item.spring.ox,
        tableTopY + pose.y + item.spring.oy,
        pose.z + item.spring.oz
      );
      item.group.rotation.set(
        pose.rotX + Math.sin(item.spring.flutterPhase) * 0.08 * (1 + item.spring.hoverBlend),
        pose.rotY + item.spring.ox * 0.32,
        pose.rotZ + item.spring.ox * -0.18
      );
      item.blossomHead.rotation.z = item.spring.spinAngle;
      item.group.scale.setScalar(
        Math.max(0.15, item.anchor.scale * (1 + item.spring.scaleOffset))
      );
    }
  };

  // Rolled cassia cinnamon bark sticks + green cardamom for Bengali Biryani tabletop spread
  const cinnMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a26,
    roughness: 0.78,
    metalness: 0.02,
  });
  const cinnStickGeo = new THREE.CylinderGeometry(0.042, 0.046, 0.85, 14);
  cinnStickGeo.rotateZ(Math.PI / 2);
  disposables.push(cinnMat, cinnStickGeo);
  const cinnConfigs = [
    { x: -1.52, z: 1.06, yaw: 0.42 },
    { x: -1.36, z: 1.24, yaw: 0.22 },
  ];
  for (const cc of cinnConfigs) {
    const stick = new THREE.Mesh(cinnStickGeo, cinnMat);
    stick.position.set(cc.x, tableTopY + 0.044, cc.z);
    stick.rotation.y = cc.yaw;
    stick.castShadow = !isSoftwareGl;
    bengaliProps.add(stick);
    addContactShadow(bengaliProps, cc.x, tableTopY + 0.0015, cc.z, 0.82, 0.2);
  }
  const bengaliCardPos = [
    { x: -0.92, z: 1.48, yaw: 0.8 },
    { x: -1.1, z: 1.56, yaw: -0.35 },
  ];
  for (const cp of bengaliCardPos) {
    const card = new THREE.Mesh(sharedRes.cardamomBodyGeo, sharedRes.cardamomMat);
    card.scale.setScalar(0.23);
    card.rotation.set(Math.PI * 0.5, cp.yaw, 0.28);
    card.position.set(cp.x, tableTopY + 0.22 * 0.23, cp.z);
    bengaliProps.add(card);
    addContactShadow(bengaliProps, cp.x, tableTopY + 0.0015, cp.z, 0.22, 0.15);
  }

  const positionSeat = (
    seat: THREE.Group,
    localAngle: number,
    scale: number,
    stepAngleRad: number = TABLE_TURN_CONSTANTS.STEP_ANGLE_RAD
  ) => {
    const safeScale = Math.max(0.001, scale);
    const world = computeSeatWorldTransform(
      localAngle,
      currentTurntableAngle,
      PIVOT_Z,
      SEAT_RADIUS,
      stepAngleRad
    );
    // Keep seat children (authored around local y = tableTopY) anchored flush on the plank tabletop at every scale
    seat.position.set(world.x, tableTopY * (1 - safeScale), -PIVOT_Z + world.z);
    seat.rotation.y = 0;
    seat.scale.setScalar(safeScale);
  };

  let currentTurntableAngle = 0;

  const setTurntableAngle = (angleRad: number) => {
    currentTurntableAngle = angleRad;
    // Keep table mount stationary; seats slide cleanly straight sideways along X
    turntablePivot.rotation.y = 0;
  };

  const configureSeats = (
    activeFlavor: FlavorId,
    activeSeatAngle: number,
    outgoingFlavor: FlavorId | null = null,
    outgoingSeatAngle: number = 0,
    outScale: number = 1,
    inScale: number = 1
  ) => {
    (Object.keys(seatMounts) as FlavorId[]).forEach((id) => {
      const seat = seatMounts[id];
      if (id === activeFlavor) {
        seat.visible = true;
        positionSeat(seat, activeSeatAngle, inScale);
      } else if (outgoingFlavor && id === outgoingFlavor && outScale > 0.002) {
        seat.visible = true;
        positionSeat(seat, outgoingSeatAngle, outScale);
      } else {
        seat.visible = false;
      }
    });
  };

  const configureCarouselSeats = (seats: CarouselSeatPose[]) => {
    const map = new Map(seats.map((s) => [s.id, s]));
    (Object.keys(seatMounts) as FlavorId[]).forEach((id) => {
      const seat = seatMounts[id];
      const spec = map.get(id);
      if (spec && spec.visible && spec.scale > 0.015) {
        seat.visible = true;
        positionSeat(seat, spec.localAngle, spec.scale, spec.stepAngleRad);
      } else {
        seat.visible = false;
      }
    });
  };

  const setFlavor = (flavor: FlavorId) => {
    configureSeats(flavor, -currentTurntableAngle, null, 0, 0, 1);
  };

  setFlavor('classic');

  return {
    root,
    turntablePivot,
    setTurntableAngle,
    configureSeats,
    configureCarouselSeats,
    getCampaCanHibiscusHitTargets,
    triggerTableHibiscusImpulse,
    updateCampaCanHibiscus,
    getCoffeeFlowerHitTargets,
    triggerTableCoffeeFlowerImpulse,
    updateCoffeeFlowers,
    setFlavor,
    setVisible: (visible: boolean) => {
      root.visible = visible;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

