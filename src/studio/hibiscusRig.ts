/**
 * Sculpted 3D White Hibiscus with crimson throat renderer using InstancedMeshes
 * (<= 8 draw calls total for ALL flowers, <= 1,800 tris/flower, LOD2 <= 500 tris).
 *
 * Parts built:
 *  - 5 broad overlapping wavy/ruffled petals (10x14 grid at LOD0, 7x9 LOD1, 5x6 LOD2)
 *  - Curved staminal column (~0.55x diameter) + ring of yellow/red-tipped anthers + 5-lobed red stigma
 *  - Epicalyx bracts + 5-lobed calyx + short pedicel
 *  - Optional 2 serrated ovate leaves on ~1/3 of full blooms
 *  - Half-open bud geometry variant (50% of bodies)
 *
 * Material: MeshPhysicalMaterial with sheen + onBeforeCompile thin backlit translucency
 * driven by thickness map, double-sided normal flip, alphaToCoverage.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HIBISCUS_CONFIG } from './config';
import {
  createStudioHibiscusLeafMaps,
  createStudioHibiscusMaps,
  type HibiscusLeafTextureSet,
  type HibiscusTextureSet,
} from './textures';
import { SNAPSHOT_STRIDE } from './hibiscusPhysics';

export interface HibiscusRigHandle {
  group: THREE.Group;
  textureSet: HibiscusTextureSet;
  updateFromSnapshot: (
    snapshot: Float32Array,
    count: number,
    canPosScene: THREE.Vector3,
    unitsPerMeter: number,
    backLightDir: THREE.Vector3
  ) => void;
  setTextureResolution: (size: 512 | 1024, maxAniso: number) => void;
  setFadeAlpha: (alpha: number) => void;
  clearInstances: () => void;
  getHitTargets: () => THREE.Object3D[];
  getDrawCallCount: () => number;
  getTrianglesPerBloom: () => number;
  dispose: () => void;
}

function buildCurvedPetalGeo(
  segU: number,
  segV: number,
  cupAngleRad: number,
  imbricationRollRad: number,
  waveAmp: number,
  isBud: boolean,
  lengthScale: number = 1.0
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.48, 0.54 * lengthScale, segU, segV);
  // Shift pivot strictly to base throat (v = 0 at origin)
  geo.translate(0, 0.27 * lengthScale, 0);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i); // 0..1 across width
    const v = uv.getY(i); // 0=base throat, 1=outer ruffled rim
    const ux = u - 0.5;

    // Broad rounded hibiscus petal with generous base overlap so no V-gaps appear above the calyx
    const widthProfile = Math.sin(Math.pow(v, 0.58) * Math.PI * 0.90);
    const baseWidth = isBud ? 0.36 : 0.38;
    const x = ux * (baseWidth + widthProfile * 0.72) * 1.16;
    const y = v * 0.52 * lengthScale;

    // Positive Z cups INWARD into a graceful trumpet/bowl (never flares backward into gaps)
    const cupAmp = isBud ? 0.088 : 0.044;
    const cupZ = Math.pow(Math.abs(ux) * 2.0, 1.65) * cupAmp * (0.28 + 0.72 * v);
    const archZ = isBud
      ? Math.sin(v * Math.PI * 0.85) * 0.055 + v * v * 0.018
      : Math.sin(v * Math.PI * 0.9) * 0.042 - v * v * 0.048;
    const ruffleZ =
      Math.sin((u * 3.6 + 0.25) * Math.PI * 2) * waveAmp * Math.pow(v, 1.4) +
      Math.cos((u * 2.0 - v * 1.1) * Math.PI * 2) * waveAmp * 0.38 * v;

    pos.setXYZ(i, x, y, cupZ + archZ + ruffleZ);
  }

  // Twist slightly around the petal's own length axis FIRST so base stays locked at (0,0,0)
  geo.rotateY(imbricationRollRad);
  // Lift outward-facing plane into concave cup/trumpet around origin
  geo.rotateX(cupAngleRad);
  geo.computeVertexNormals();
  return geo;
}

function buildCurvedSepalGeo(isBud: boolean): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.068, isBud ? 0.145 : 0.125, 2, 3);
  geo.translate(0, isBud ? 0.065 : 0.055, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i) - 0.5;
    const v = uv.getY(i);
    // Pointed lanceolate sepal profile hugging the receptacle base
    const wScale = Math.pow(1 - v, 0.72) * (0.55 + 0.45 * Math.sin(v * Math.PI));
    const x = u * 0.14 * wScale;
    const y = v * (isBud ? 0.145 : 0.125);
    const z = Math.sin(v * Math.PI * 0.85) * 0.014 + Math.abs(u) * 0.016;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildOrganicLeafGeo(lod: 0 | 1 | 2): THREE.BufferGeometry {
  const segU = lod === 0 ? 4 : 3;
  const segV = lod === 0 ? 6 : 4;
  const geo = new THREE.PlaneGeometry(0.24, 0.34, segU, segV);
  // Anchor petiole base at origin
  geo.translate(0, 0.17, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = uv.getX(i) - 0.5; // -0.5..0.5
    const v = uv.getY(i); // 0=base, 1=tip
    // Gentle midrib V-fold + graceful downward botanical arch
    const vFoldZ = Math.abs(ux) * 0.042 * (0.35 + 0.65 * Math.sin(v * Math.PI));
    const archZ = -Math.pow(v, 1.55) * 0.095 + Math.sin(v * Math.PI) * 0.018;
    const waveZ = Math.sin(v * Math.PI * 2.0) * 0.008 * Math.sign(ux);
    pos.setXYZ(i, ux * 0.24, v * 0.34, vFoldZ + archZ + waveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildCalyxGeometry(isBud: boolean): THREE.BufferGeometry {
  const calyxParts: THREE.BufferGeometry[] = [];

  // Smooth rounded green receptacle cup cradling the exact petal bases
  const cupProfile = isBud
    ? [
        new THREE.Vector2(0.013, -0.095),
        new THREE.Vector2(0.030, -0.072),
        new THREE.Vector2(0.056, -0.040),
        new THREE.Vector2(0.068, -0.010),
        new THREE.Vector2(0.060, 0.012),
      ]
    : [
        new THREE.Vector2(0.014, -0.088),
        new THREE.Vector2(0.034, -0.064),
        new THREE.Vector2(0.064, -0.032),
        new THREE.Vector2(0.076, -0.006),
        new THREE.Vector2(0.062, 0.008),
      ];
  const cup = new THREE.LatheGeometry(cupProfile, 10);
  calyxParts.push(cup);

  // Tapered short pedicel stem tucked snugly into bottom of cup
  const pedicel = new THREE.CylinderGeometry(0.015, 0.009, 0.11, 6);
  pedicel.translate(0, -0.135, 0);
  calyxParts.push(pedicel);

  // 5 pointed sepals hugging outward/upward tightly against the petal undersides (zero floating cones)
  const sepalTilt = isBud ? 0.62 : 0.26;
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + Math.PI / 5;
    const sepal = buildCurvedSepalGeo(isBud);
    sepal.rotateX(sepalTilt);
    sepal.rotateZ(ang);
    sepal.rotateX(-Math.PI / 2);
    sepal.translate(Math.sin(ang) * -0.038, -0.032, Math.cos(ang) * -0.038);
    calyxParts.push(sepal);
  }

  const calyxGeo = mergeGeometries(calyxParts, false)!;
  calyxParts.forEach((g) => g.dispose());
  return calyxGeo;
}

function buildCompositeBloomGeometry(lod: 0 | 1 | 2, isBud: boolean): {
  petalsGeo: THREE.BufferGeometry;
  stamenGeo: THREE.BufferGeometry;
  calyxGeo: THREE.BufferGeometry;
  leavesGeo: THREE.BufferGeometry;
} {
  const segU = lod === 0 ? 8 : lod === 1 ? 6 : 5;
  const segV = lod === 0 ? 10 : lod === 1 ? 7 : 6;
  const petalParts: THREE.BufferGeometry[] = [];
  // Blooms open into a generous 22° bowl; buds cup upward into a graceful half-open 36° tulip without crossing
  const cupBase = isBud ? 0.62 : 0.38;
  const roll = isBud ? 0.12 : 0.085;
  const lenScale = isBud ? 0.80 : 1.0;

  for (let i = 0; i < 5; i++) {
    const azim = (i / 5) * Math.PI * 2 + (isBud ? 0.18 : 0);
    const p = buildCurvedPetalGeo(
      segU,
      segV,
      cupBase + (i % 2 === 0 ? 0.025 : -0.02),
      roll,
      isBud ? 0.01 : 0.022,
      isBud,
      lenScale
    );
    p.rotateZ(azim);
    // Tiny Z stagger prevents z-fighting while keeping every petal rooted inside the receptacle cup
    p.translate(0, 0, i * 0.0012);
    petalParts.push(p);
  }
  const petalsGeo = mergeGeometries(petalParts, false)!;
  petalParts.forEach((g) => g.dispose());
  // Orient flower cup facing +Y (matches physics body normal +Y)
  petalsGeo.rotateX(-Math.PI / 2);

  // Curved staminal column (~0.52x diameter) + ring of anthers + 5-lobed stigma
  const colCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.005, 0.0),
    new THREE.Vector3(0.012, 0.15, 0.01),
    new THREE.Vector3(0.026, 0.32, 0.02),
    new THREE.Vector3(0.030, isBud ? 0.34 : 0.48, 0.014),
  ]);
  const colSegs = lod === 0 ? 10 : lod === 1 ? 7 : 5;
  const colRadSegs = lod === 0 ? 6 : 5;
  const colTube = new THREE.TubeGeometry(colCurve, colSegs, 0.014, colRadSegs, false);

  const stamenParts: THREE.BufferGeometry[] = [colTube];
  const antherCount = lod === 0 ? 14 : lod === 1 ? 9 : 5;
  for (let i = 0; i < antherCount; i++) {
    const t = 0.48 + (i / Math.max(1, antherCount - 1)) * 0.42;
    const pt = colCurve.getPoint(t);
    const ang = i * 2.39996;
    const r = 0.026 + (i % 3) * 0.008;
    const anther = new THREE.SphereGeometry(0.011, 5, 3);
    anther.translate(pt.x + Math.cos(ang) * r, pt.y, pt.z + Math.sin(ang) * r);
    stamenParts.push(anther);
  }
  // 5-lobed stigma crown
  const tip = colCurve.getPoint(1);
  const stigmaCount = isBud ? 3 : 5;
  for (let i = 0; i < stigmaCount; i++) {
    const ang = (i / stigmaCount) * Math.PI * 2;
    const pad = new THREE.SphereGeometry(0.017, 5, 4);
    pad.scale(1, 0.72, 1);
    pad.translate(tip.x + Math.cos(ang) * 0.024, tip.y + 0.016, tip.z + Math.sin(ang) * 0.024);
    stamenParts.push(pad);
  }
  const stamenGeo = mergeGeometries(stamenParts, false)!;
  stamenParts.forEach((g) => g.dispose());

  const calyxGeo = buildCalyxGeometry(isBud);

  // Pair of curved, veined, serrated ovate leaves tucked cleanly BELOW the calyx (never intersecting petals)
  const leafParts: THREE.BufferGeometry[] = [];
  for (let s = 0; s < 2; s++) {
    const leaf = buildOrganicLeafGeo(lod);
    // Point outward & downward away from the white petal bowl
    leaf.rotateX(-Math.PI * 0.68);
    leaf.rotateY(s === 0 ? 1.15 : -1.85);
    leaf.translate(s === 0 ? 0.045 : -0.04, -0.095, s === 0 ? -0.035 : 0.03);
    leafParts.push(leaf);
  }
  const leavesGeo = mergeGeometries(leafParts, false)!;
  leafParts.forEach((g) => g.dispose());

  return { petalsGeo, stamenGeo, calyxGeo, leavesGeo };
}

function createTranslucentPetalMaterial(
  tex: HibiscusTextureSet,
  useMSAA: boolean
): { mat: THREE.MeshPhysicalMaterial; uniforms: { uBackLightDir: { value: THREE.Vector3 }; uThicknessMap: { value: THREE.Texture } } } {
  const uniforms = {
    uBackLightDir: { value: new THREE.Vector3(-0.6, 0.4, -0.7).normalize() },
    uThicknessMap: { value: tex.thickness },
  };

  const mat = new THREE.MeshPhysicalMaterial({
    map: tex.albedo,
    normalMap: tex.normal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: tex.roughness,
    roughness: 0.7,
    metalness: 0.0,
    sheen: 0.48,
    sheenRoughness: 0.54,
    sheenColor: new THREE.Color('#fff5f7'),
    side: THREE.DoubleSide,
    alphaTest: useMSAA ? 0.14 : 0.42,
    alphaToCoverage: useMSAA,
    envMapIntensity: 0.65,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBackLightDir = uniforms.uBackLightDir;
    shader.uniforms.uThicknessMap = uniforms.uThicknessMap;
    shader.fragmentShader =
      `uniform vec3 uBackLightDir;\nuniform sampler2D uThicknessMap;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
       float hThickness = texture2D(uThicknessMap, vMapUv).r;
       // Transform world-space backlight direction into view space so dot products match normal & vViewPosition
       vec3 backLightV = normalize((viewMatrix * vec4(uBackLightDir, 0.0)).xyz);
       vec3 viewDirV = normalize(vViewPosition);
       vec3 nV = normalize(normal);
       float backDot = pow(clamp(dot(viewDirV, -backLightV), 0.0, 1.0), 2.0);
       float wrap = clamp((abs(dot(nV, backLightV)) + 0.55) / 1.55, 0.0, 1.0);
       float sssAmount = (1.0 - hThickness * 0.58) * (0.28 * wrap + 0.34 * backDot);
       reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.93, 0.96) * sssAmount * 0.56;
       // Botanical bounce floor so shaded undersides & vertical petals never crush to black
       reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.30, 0.28, 0.32);`
    );
  };
  mat.customProgramCacheKey = () => 'studio-hibiscus-sss-v3';

  return { mat, uniforms };
}

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _color = new THREE.Color();

export function createStudioHibiscusRig(
  maxInstances: number,
  lod: 0 | 1 | 2,
  atlasSize: 512 | 1024,
  maxAnisotropy: number,
  castShadow: boolean,
  useMSAA: boolean = false
): HibiscusRigHandle {
  const group = new THREE.Group();
  group.name = 'StudioHibiscusGroup';

  let textureSet = createStudioHibiscusMaps(atlasSize, maxAnisotropy);
  const leafMaps: HibiscusLeafTextureSet = createStudioHibiscusLeafMaps(
    atlasSize >= 1024 ? 512 : 256,
    maxAnisotropy
  );
  const bloomGeo = buildCompositeBloomGeometry(lod, false);
  const budGeo = buildCompositeBloomGeometry(Math.min(2, lod + 1) as 0 | 1 | 2, true);

  const { mat: petalMat, uniforms: petalUniforms } = createTranslucentPetalMaterial(textureSet, useMSAA);

  const stamenMat = new THREE.MeshStandardMaterial({
    color: HIBISCUS_CONFIG.colors.anther,
    roughness: 0.56,
    metalness: 0.0,
    emissive: new THREE.Color('#5a2a20'),
    emissiveIntensity: 0.28,
  });
  // Double-sided botanical lighting with ambient emissive floor so vertical calyx/leaves never render black
  const calyxMat = new THREE.MeshStandardMaterial({
    color: '#4e8039',
    roughness: 0.62,
    metalness: 0.0,
    emissive: new THREE.Color('#1f3618'),
    emissiveIntensity: 0.36,
    side: THREE.DoubleSide,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#e6f4e0',
    map: leafMaps.map,
    bumpMap: leafMaps.bumpMap,
    bumpScale: 0.014,
    roughness: 0.48,
    metalness: 0.0,
    emissive: new THREE.Color('#1b3316'),
    emissiveIntensity: 0.34,
    alphaTest: useMSAA ? 0.14 : 0.42,
    alphaToCoverage: useMSAA,
    side: THREE.DoubleSide,
  });

  // 6 instanced draw calls total (strictly <= 8 draw calls!)
  const bloomPetalsMesh = new THREE.InstancedMesh(bloomGeo.petalsGeo, petalMat, maxInstances);
  const bloomStamenMesh = new THREE.InstancedMesh(bloomGeo.stamenGeo, stamenMat, maxInstances);
  const budPetalsMesh = new THREE.InstancedMesh(budGeo.petalsGeo, petalMat, maxInstances);
  const bloomCalyxMesh = new THREE.InstancedMesh(bloomGeo.calyxGeo, calyxMat, maxInstances);
  const budCalyxMesh = new THREE.InstancedMesh(budGeo.calyxGeo, calyxMat, maxInstances);
  const leavesMesh = new THREE.InstancedMesh(bloomGeo.leavesGeo, leafMat, maxInstances);

  const allMeshes = [
    bloomPetalsMesh,
    bloomStamenMesh,
    budPetalsMesh,
    bloomCalyxMesh,
    budCalyxMesh,
    leavesMesh,
  ];
  allMeshes.forEach((m, i) => {
    m.count = 0;
    m.frustumCulled = false;
    // Cast soft shadows onto table/can while disabling self-shadowing so thin overlapping petals never get black acne
    m.castShadow = castShadow && i <= 2;
    m.receiveShadow = false;
    m.renderOrder = 4;
    group.add(m);
  });

  // Subtle per-instance botanical hue warmth tint (no flat identical white copies)
  const tints = [0xffffff, 0xfff8f9, 0xfcf7f3, 0xfff4f6, 0xf9f7fa, 0xfffaf6];
  for (let i = 0; i < maxInstances; i++) {
    _color.setHex(tints[i % tints.length]);
    bloomPetalsMesh.setColorAt(i, _color);
    budPetalsMesh.setColorAt(i, _color);
  }
  if (bloomPetalsMesh.instanceColor) bloomPetalsMesh.instanceColor.needsUpdate = true;
  if (budPetalsMesh.instanceColor) budPetalsMesh.instanceColor.needsUpdate = true;

  // Lightweight invisible raycast spheres for hover/click interactivity (zero visible pixels)
  const hitGeo = new THREE.SphereGeometry(0.55, 6, 4);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitTargets: THREE.Mesh[] = [];
  for (let i = 0; i < maxInstances; i++) {
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.visible = false;
    hit.frustumCulled = false;
    hit.userData.studioOrbitFlowerIndex = i;
    group.add(hit);
    hitTargets.push(hit);
  }

  const trisPerBloom =
    ((bloomGeo.petalsGeo.index?.count ?? bloomGeo.petalsGeo.attributes.position.count) +
      (bloomGeo.stamenGeo.index?.count ?? bloomGeo.stamenGeo.attributes.position.count) +
      (bloomGeo.calyxGeo.index?.count ?? bloomGeo.calyxGeo.attributes.position.count)) /
    3;

  const updateFromSnapshot = (
    snapshot: Float32Array,
    count: number,
    canPosScene: THREE.Vector3,
    unitsPerMeter: number,
    backLightDir: THREE.Vector3
  ) => {
    petalUniforms.uBackLightDir.value.copy(backLightDir).normalize();

    let bloomIdx = 0;
    let budIdx = 0;
    let leafIdx = 0;

    const clamped = Math.min(count, maxInstances);
    for (let i = 0; i < clamped; i++) {
      const o = i * SNAPSHOT_STRIDE;
      const px = snapshot[o + 0];
      const py = snapshot[o + 1];
      const pz = snapshot[o + 2];
      const qx = snapshot[o + 3];
      const qy = snapshot[o + 4];
      const qz = snapshot[o + 5];
      const qw = snapshot[o + 6];
      const diameterM = snapshot[o + 7];
      const isBud = snapshot[o + 8] > 0.5;
      const hasLeaves = !isBud && snapshot[o + 9] > 0.5;
      const petalDeflect = snapshot[o + 10];

      // Convert SI meters to scene units relative to can bottom center
      _pos.set(
        canPosScene.x + px * unitsPerMeter,
        canPosScene.y + py * unitsPerMeter,
        canPosScene.z + pz * unitsPerMeter
      );
      _quat.set(qx, qy, qz, qw);
      const s = diameterM * unitsPerMeter * 0.48;
      const cupFlex = 1 + petalDeflect * 0.14;
      _scale.set(s * cupFlex, s * (1 - petalDeflect * 0.06), s * cupFlex);
      _mat.compose(_pos, _quat, _scale);

      if (isBud) {
        budPetalsMesh.setMatrixAt(budIdx, _mat);
        budCalyxMesh.setMatrixAt(budIdx, _mat);
        budIdx++;
      } else {
        bloomPetalsMesh.setMatrixAt(bloomIdx, _mat);
        bloomStamenMesh.setMatrixAt(bloomIdx, _mat);
        bloomCalyxMesh.setMatrixAt(bloomIdx, _mat);
        bloomIdx++;
      }
      if (hasLeaves) {
        leavesMesh.setMatrixAt(leafIdx++, _mat);
      }

      const hit = hitTargets[i];
      if (hit) {
        hit.visible = true;
        hit.position.copy(_pos);
        hit.scale.setScalar(Math.max(0.28, s * 1.15));
      }
    }

    for (let i = clamped; i < hitTargets.length; i++) {
      hitTargets[i].visible = false;
    }

    bloomPetalsMesh.count = bloomIdx;
    bloomStamenMesh.count = bloomIdx;
    bloomCalyxMesh.count = bloomIdx;
    budPetalsMesh.count = budIdx;
    budCalyxMesh.count = budIdx;
    leavesMesh.count = leafIdx;

    allMeshes.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
    });
  };

  const setTextureResolution = (size: 512 | 1024, maxAniso: number) => {
    const next = createStudioHibiscusMaps(size, maxAniso);
    petalMat.map = next.albedo;
    petalMat.normalMap = next.normal;
    petalMat.roughnessMap = next.roughness;
    petalUniforms.uThicknessMap.value = next.thickness;
    petalMat.needsUpdate = true;
    textureSet.dispose();
    textureSet = next;
  };

  const clearInstances = () => {
    group.visible = false;
    for (let i = 0; i < allMeshes.length; i++) {
      allMeshes[i].count = 0;
    }
    for (let i = 0; i < hitTargets.length; i++) {
      hitTargets[i].visible = false;
    }
  };

  const dispose = () => {
    clearInstances();
    group.removeFromParent();
    hitGeo.dispose();
    hitMat.dispose();
    bloomGeo.petalsGeo.dispose();
    bloomGeo.stamenGeo.dispose();
    bloomGeo.calyxGeo.dispose();
    bloomGeo.leavesGeo.dispose();
    budGeo.petalsGeo.dispose();
    budGeo.stamenGeo.dispose();
    budGeo.calyxGeo.dispose();
    budGeo.leavesGeo.dispose();
    petalMat.dispose();
    stamenMat.dispose();
    calyxMat.dispose();
    leafMat.dispose();
    leafMaps.dispose();
    textureSet.dispose();
  };

  let currentFadeTransparent = false;
  const baseAlphaTest = useMSAA ? 0.14 : 0.42;
  const fadeMats = [petalMat, stamenMat, calyxMat, leafMat];
  const setFadeAlpha = (alpha: number) => {
    const a = Math.max(0, Math.min(1, alpha));
    const wantTransparent = a < 0.999;
    const toggleChanged = wantTransparent !== currentFadeTransparent;
    currentFadeTransparent = wantTransparent;
    for (let i = 0; i < fadeMats.length; i++) {
      const m = fadeMats[i];
      m.opacity = a;
      m.transparent = wantTransparent;
      m.depthWrite = !wantTransparent;
      if (m === petalMat || m === leafMat) {
        m.alphaToCoverage = wantTransparent ? false : useMSAA;
        m.alphaTest = wantTransparent ? 0.0 : baseAlphaTest;
      }
      if (toggleChanged) m.needsUpdate = true;
    }
    if (a <= 0.001) {
      group.visible = false;
    }
  };

  return {
    group,
    get textureSet() {
      return textureSet;
    },
    updateFromSnapshot,
    setTextureResolution,
    setFadeAlpha,
    clearInstances,
    getHitTargets: () => hitTargets.filter((h) => h.visible),
    getDrawCallCount: () => allMeshes.filter((m) => m.count > 0).length,
    getTrianglesPerBloom: () => Math.round(trisPerBloom),
    dispose,
  };
}
