import * as THREE from 'three';
import {
  CAMPA_BOTANICAL_CONFIG,
  type BotanicalBody,
  type BotanicalResourceAdapter,
} from './botanicals';
import {
  createCornflowerPetalTexture,
  createForgetMeNotPetalTexture,
} from './proceduralTextures';

export interface BotanicalSceneGpuHandle {
  group: THREE.Group;
  cornflowerPetals: THREE.InstancedMesh;
  forgetMeNotPetals: THREE.InstancedMesh;
  forgetMeNotEyes: THREE.InstancedMesh;
  calyces: THREE.InstancedMesh;
  instancedMeshes: readonly THREE.InstancedMesh[];
  syncBodies: (bodies: readonly BotanicalBody[], fadeAlpha: number) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

function mergeNonIndexedGeometries(
  parts: readonly THREE.BufferGeometry[]
): THREE.BufferGeometry {
  let totalVerts = 0;
  const nonIndexedParts = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of nonIndexedParts) {
    totalVerts += g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of nonIndexedParts) {
    const posAttr = g.attributes.position;
    const normAttr = g.attributes.normal;
    const uvAttr = g.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const vi = offset + i;
      positions[vi * 3] = posAttr.getX(i);
      positions[vi * 3 + 1] = posAttr.getY(i);
      positions[vi * 3 + 2] = posAttr.getZ(i);

      if (normAttr) {
        normals[vi * 3] = normAttr.getX(i);
        normals[vi * 3 + 1] = normAttr.getY(i);
        normals[vi * 3 + 2] = normAttr.getZ(i);
      } else {
        normals[vi * 3 + 1] = 1;
      }

      if (uvAttr) {
        uvs[vi * 2] = uvAttr.getX(i);
        uvs[vi * 2 + 1] = uvAttr.getY(i);
      }
    }
    offset += posAttr.count;
    if (g !== parts[nonIndexedParts.indexOf(g)]) {
      g.dispose();
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}

function createCurvedPetalStrip(
  width: number,
  length: number,
  tiltAngleRad: number,
  cupDepth: number,
  radialOffset: number,
  azimuthRad: number
): THREE.BufferGeometry {
  const segX = 4;
  const segY = 5;
  const geo = new THREE.PlaneGeometry(width, length, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i) + length * 0.5; // 0..length from base to tip
    const t = Math.max(0, Math.min(1, py / Math.max(1e-5, length)));
    const u = px / Math.max(1e-5, width * 0.5); // -1..1 across petal width

    // Gentle outward arch toward tip and subtle lateral cupping
    const bowZ = Math.sin(t * Math.PI * 0.85) * cupDepth;
    const cupZ = -u * u * width * 0.12;
    pos.setXYZ(i, px, py, bowZ + cupZ);
  }
  // Positive X rotation tips +Y outward toward +Z (radially away from flower center)
  geo.rotateX(tiltAngleRad);
  geo.translate(0, 0, radialOffset);
  geo.rotateY(azimuthRad);
  geo.computeVertexNormals();
  return geo;
}

function buildCornflowerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Outer whorl of 12 sculpted ruffled ray florets flaring cleanly outward
  const outerCount = 12;
  for (let i = 0; i < outerCount; i++) {
    const az = (i / outerCount) * Math.PI * 2;
    const tilt = 1.12 + ((i % 3) - 1) * 0.08;
    const len = 0.118 + (i % 2) * 0.015;
    parts.push(createCurvedPetalStrip(0.068, len, tilt, 0.018, 0.014, az));
  }
  // Inner tufted whorl of 8 cupped florets
  const innerCount = 8;
  for (let i = 0; i < innerCount; i++) {
    const az = ((i + 0.5) / innerCount) * Math.PI * 2;
    parts.push(createCurvedPetalStrip(0.052, 0.084, 0.6 + (i % 2) * 0.1, 0.012, 0.007, az));
  }
  const merged = mergeNonIndexedGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

function buildForgetMeNotPetalGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lobeCount = 5;
  for (let i = 0; i < lobeCount; i++) {
    const az = (i / lobeCount) * Math.PI * 2;
    parts.push(createCurvedPetalStrip(0.086, 0.094, 1.34, 0.012, 0.011, az));
  }
  const merged = mergeNonIndexedGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

function buildForgetMeNotEyeGeometry(): THREE.BufferGeometry {
  const eyeRing = new THREE.TorusGeometry(0.017, 0.0075, 8, 16);
  eyeRing.rotateX(Math.PI / 2);
  eyeRing.translate(0, 0.015, 0);

  const eyeCup = new THREE.SphereGeometry(0.015, 10, 8);
  eyeCup.scale(1, 0.55, 1);
  eyeCup.translate(0, 0.012, 0);

  const merged = mergeNonIndexedGeometries([eyeRing, eyeCup]);
  eyeRing.dispose();
  eyeCup.dispose();
  return merged;
}

function buildSharedCalyxGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const sepalCount = 5;
  for (let i = 0; i < sepalCount; i++) {
    const az = ((i + 0.5) / sepalCount) * Math.PI * 2;
    const sepal = new THREE.ConeGeometry(0.01, 0.036, 4);
    sepal.scale(1.05, 1, 0.35);
    sepal.translate(0, 0.018, 0);
    sepal.rotateX(Math.PI * 0.68);
    sepal.translate(0, -0.008, 0.006);
    sepal.rotateY(az);
    parts.push(sepal);
  }
  const receptacle = new THREE.ConeGeometry(0.014, 0.02, 7);
  receptacle.rotateX(Math.PI);
  receptacle.translate(0, -0.016, 0);
  parts.push(receptacle);

  const merged = mergeNonIndexedGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

function applySelfLitPetalContrastShader(
  mat: THREE.MeshStandardMaterial,
  boost: number
): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${boost.toFixed(
        3
      )};`
    );
  };
  mat.customProgramCacheKey = () => `botanical-petal-lit-${boost.toFixed(3)}`;
}

export function createThreeBotanicalAdapter(
  scene: THREE.Scene,
  maxAnisotropy: number
): BotanicalResourceAdapter<BotanicalSceneGpuHandle> {
  return {
    allocate: (maxCornflowers: number, maxForgetMeNots: number): BotanicalSceneGpuHandle => {
      const group = new THREE.Group();
      group.name = 'CampaBotanicals';
      group.renderOrder = 6;

      const cornTex = createCornflowerPetalTexture(maxAnisotropy);
      const fmnTex = createForgetMeNotPetalTexture(maxAnisotropy);

      const cornGeo = buildCornflowerGeometry();
      const fmnGeo = buildForgetMeNotPetalGeometry();
      const eyeGeo = buildForgetMeNotEyeGeometry();
      const calyxGeo = buildSharedCalyxGeometry();

      const cornMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: cornTex,
        roughness: 0.42,
        metalness: 0.02,
        transparent: true,
        alphaTest: 0.14,
        depthWrite: true,
        side: THREE.DoubleSide,
      });
      applySelfLitPetalContrastShader(cornMat, 0.4);

      const fmnMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: fmnTex,
        roughness: 0.38,
        metalness: 0.02,
        transparent: true,
        alphaTest: 0.14,
        depthWrite: true,
        side: THREE.DoubleSide,
      });
      applySelfLitPetalContrastShader(fmnMat, 0.38);

      const eyeMat = new THREE.MeshStandardMaterial({
        color: CAMPA_BOTANICAL_CONFIG.palette.forgetMeNotEye,
        emissive: 0xffc824,
        emissiveIntensity: 0.44,
        roughness: 0.36,
        metalness: 0.02,
        transparent: true,
        opacity: 1,
      });

      const calyxMat = new THREE.MeshStandardMaterial({
        color: CAMPA_BOTANICAL_CONFIG.palette.calyxGreen,
        emissive: 0x163d19,
        emissiveIntensity: 0.22,
        roughness: 0.52,
        metalness: 0.02,
        transparent: true,
        opacity: 1,
      });

      const totalMax = Math.max(1, maxCornflowers + maxForgetMeNots);
      const cornflowerPetals = new THREE.InstancedMesh(
        cornGeo,
        cornMat,
        Math.max(1, maxCornflowers)
      );
      const forgetMeNotPetals = new THREE.InstancedMesh(
        fmnGeo,
        fmnMat,
        Math.max(1, maxForgetMeNots)
      );
      const forgetMeNotEyes = new THREE.InstancedMesh(
        eyeGeo,
        eyeMat,
        Math.max(1, maxForgetMeNots)
      );
      const calyces = new THREE.InstancedMesh(calyxGeo, calyxMat, totalMax);

      const instancedMeshes = [
        cornflowerPetals,
        forgetMeNotPetals,
        forgetMeNotEyes,
        calyces,
      ] as const;

      for (const m of instancedMeshes) {
        m.count = 0;
        m.frustumCulled = false;
        m.castShadow = false;
        m.receiveShadow = false;
        m.renderOrder = 6;
        group.add(m);
      }
      _tmpColor.set('#ffffff');
      cornflowerPetals.setColorAt(0, _tmpColor);
      forgetMeNotPetals.setColorAt(0, _tmpColor);

      scene.add(group);

      const syncBodies = (bodies: readonly BotanicalBody[], fadeAlpha: number) => {
        const clampedFade = Math.max(0, Math.min(1, fadeAlpha));
        if (bodies.length === 0 || clampedFade <= 0.005) {
          group.visible = false;
          cornflowerPetals.count = 0;
          forgetMeNotPetals.count = 0;
          forgetMeNotEyes.count = 0;
          calyces.count = 0;
          return;
        }

        group.visible = true;
        const opaquePass = clampedFade > 0.96;
        cornMat.opacity = clampedFade;
        cornMat.depthWrite = opaquePass;
        fmnMat.opacity = clampedFade;
        fmnMat.depthWrite = opaquePass;
        eyeMat.opacity = clampedFade;
        calyxMat.opacity = clampedFade;

        let cornIdx = 0;
        let fmnIdx = 0;
        let calyxIdx = 0;

        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i];
          _dummy.position.set(b.x, b.y, b.z);
          _dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
          _dummy.scale.setScalar(b.visualScale * (0.78 + 0.22 * clampedFade));
          _dummy.updateMatrix();

          if (b.species === 'cornflower' && cornIdx < maxCornflowers) {
            cornflowerPetals.setMatrixAt(cornIdx, _dummy.matrix);
            _tmpColor.set(b.colorHex);
            cornflowerPetals.setColorAt(cornIdx, _tmpColor);
            cornIdx += 1;
          } else if (b.species === 'forgetMeNot' && fmnIdx < maxForgetMeNots) {
            forgetMeNotPetals.setMatrixAt(fmnIdx, _dummy.matrix);
            _tmpColor.set(b.colorHex);
            forgetMeNotPetals.setColorAt(fmnIdx, _tmpColor);
            forgetMeNotEyes.setMatrixAt(fmnIdx, _dummy.matrix);
            fmnIdx += 1;
          }

          if (calyxIdx < totalMax) {
            calyces.setMatrixAt(calyxIdx, _dummy.matrix);
            calyxIdx += 1;
          }
        }

        cornflowerPetals.count = cornIdx;
        forgetMeNotPetals.count = fmnIdx;
        forgetMeNotEyes.count = fmnIdx;
        calyces.count = calyxIdx;

        cornflowerPetals.instanceMatrix.needsUpdate = true;
        if (cornflowerPetals.instanceColor) cornflowerPetals.instanceColor.needsUpdate = true;
        forgetMeNotPetals.instanceMatrix.needsUpdate = true;
        if (forgetMeNotPetals.instanceColor) forgetMeNotPetals.instanceColor.needsUpdate = true;
        forgetMeNotEyes.instanceMatrix.needsUpdate = true;
        calyces.instanceMatrix.needsUpdate = true;
      };

      const dispose = () => {
        scene.remove(group);
        cornflowerPetals.dispose();
        forgetMeNotPetals.dispose();
        forgetMeNotEyes.dispose();
        calyces.dispose();
        cornGeo.dispose();
        fmnGeo.dispose();
        eyeGeo.dispose();
        calyxGeo.dispose();
        cornMat.dispose();
        fmnMat.dispose();
        eyeMat.dispose();
        calyxMat.dispose();
        cornTex.dispose();
        fmnTex.dispose();
      };

      return {
        group,
        cornflowerPetals,
        forgetMeNotPetals,
        forgetMeNotEyes,
        calyces,
        instancedMeshes,
        syncBodies,
        dispose,
      };
    },

    dispose: (handle: BotanicalSceneGpuHandle) => {
      handle.dispose();
    },
  };
}
