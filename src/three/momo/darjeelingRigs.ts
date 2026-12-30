import * as THREE from 'three';
import type { DarjeelingTexturePack } from './darjeelingTextures';
import {
  DARJEELING_BOARD,
  createDarjeelingSauceBowl,
  createDualShadowHelper,
  createLettuceCluster,
  createSpringOnionStalks,
  createWalnutPaddleBoard,
} from './darjeelingSetPieces';
import {
  createMomoPiece,
  createSteamedSssMaterial,
  momoFbm2,
  momoMulberry32,
  sampleLogNormal,
} from './momoPiece';

export interface DarjeelingRig {
  root: THREE.Group;
  stageGroup: THREE.Group;
  momoMeshes: THREE.Mesh[];
  setExplodedAmount: (amount: number) => void;
  setTableModeAmount: (amount: number) => void;
  updateSteam: (elapsedSec: number, cameraQuat?: THREE.Quaternion) => void;
  dispose: () => void;
}

interface ExplodableNode {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRotY: number;
  offsetPos: THREE.Vector3;
  offsetRotY: number;
}

const _steamParentWorldQuat = new THREE.Quaternion();
const _steamLocalQuat = new THREE.Quaternion();

interface SteamParticleSpec {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  driftX: number;
  driftZ: number;
  baseScale: number;
  baseOpacity: number;
}

function createGlazePoolMesh(
  isSoftwareGl: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Mesh {
  const radialSegs = isSoftwareGl ? 24 : 44;
  const ringSegs = isSoftwareGl ? 8 : 14;
  const geo = new THREE.PlaneGeometry(1.56, 1.06, radialSegs, ringSegs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cols: number[] = [];
  const cPoolDeep = new THREE.Color('#7a1106');
  const cPoolMid = new THREE.Color('#b8280b');
  const cPoolEdge = new THREE.Color('#db4b16');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / 0.78;
    const nz = z / 0.53;
    const warp = momoFbm2(nx * 2.8 + 1.1, nz * 2.8 - 0.9, 6101) * 0.22;
    const dist = Math.hypot(nx, nz) + warp;
    const inside = Math.max(0, 1 - dist);
    // Subtle raised surface tension meniscus near pool perimeter
    const meniscus = Math.exp(-Math.pow((dist - 0.88) / 0.12, 2)) * 0.0055;
    const ripple = momoFbm2(nx * 7.2, nz * 7.2, 6133) * 0.0022 * inside;
    const height = Math.max(0, inside * 0.0075 + meniscus + ripple);
    pos.setY(i, dist > 1.06 ? -0.003 : height);

    const edgeBlend = Math.min(1, Math.max(0, dist / 1.02));
    tmp.copy(cPoolDeep).lerp(cPoolMid, edgeBlend * 0.7).lerp(cPoolEdge, Math.pow(edgeBlend, 2.2) * 0.55);
    cols.push(tmp.r, tmp.g, tmp.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.14,
    metalness: 0.0,
    clearcoat: 0.86,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    envMapIntensity: 0.72,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0.42, DARJEELING_BOARD.wellTopY + 0.002, 0.03);
  mesh.receiveShadow = !isSoftwareGl;
  disposables.push(geo, mat);
  return mesh;
}

function createHerbFleckInstances(
  raycastMeshes: THREE.Object3D[],
  boardY: number,
  boardBounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  onPieceCount: number,
  onBoardCount: number,
  seed: number,
  disposables: Array<{ dispose: () => void }>
): { group: THREE.Group; onPieceMesh: THREE.InstancedMesh; onBoardMesh: THREE.InstancedMesh } {
  const rng = momoMulberry32(seed);
  const group = new THREE.Group();

  const geo = new THREE.PlaneGeometry(0.022, 0.015);
  geo.rotateX(-Math.PI / 2);
  // Subtle organic curl across the chopped herb blade
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    pos.setY(i, Math.abs(px) * 0.16);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const onPieceMesh = new THREE.InstancedMesh(geo, mat, onPieceCount);
  const onBoardMesh = new THREE.InstancedMesh(geo, mat, onBoardCount);

  const raycaster = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const hitNormal = new THREE.Vector3();
  const qAlign = new THREE.Quaternion();
  const qSpin = new THREE.Quaternion();
  const cTmp = new THREE.Color();
  const cCoriander = new THREE.Color('#3d8532');
  const cScallion = new THREE.Color('#86b83c');
  const cInner = new THREE.Color('#b6d67a');

  raycastMeshes.forEach((m) => m.updateMatrixWorld(true));

  // Raycast flecks cleanly onto momo tops & sauce mound
  let placed = 0;
  let attempts = 0;
  while (placed < onPieceCount && attempts < onPieceCount * 10) {
    attempts++;
    const targetObj = raycastMeshes[attempts % raycastMeshes.length];
    const box = new THREE.Box3().setFromObject(targetObj);
    const rx = box.min.x + rng() * (box.max.x - box.min.x);
    const rz = box.min.z + rng() * (box.max.z - box.min.z);
    origin.set(rx, box.max.y + 0.5, rz);
    raycaster.set(origin, down);
    const hits = raycaster.intersectObject(targetObj, true);
    if (hits.length > 0) {
      const hit = hits[0];
      hitNormal.copy(hit.face ? hit.face.normal : up);
      hitNormal.transformDirection(hit.object.matrixWorld).normalize();
      if (hitNormal.y < 0.25) continue;

      dummy.position.copy(hit.point).addScaledVector(hitNormal, 0.004);
      qAlign.setFromUnitVectors(up, hitNormal);
      qSpin.setFromAxisAngle(up, rng() * Math.PI * 2);
      dummy.quaternion.multiplyQuaternions(qAlign, qSpin);
      const sc = sampleLogNormal(rng, 0.34, 0.55, 1.65);
      dummy.scale.set(sc * (0.85 + rng() * 0.5), sc, sc * (0.8 + rng() * 0.5));
      dummy.updateMatrix();
      onPieceMesh.setMatrixAt(placed, dummy.matrix);

      cTmp.copy(rng() > 0.45 ? cCoriander : cScallion).lerp(cInner, rng() * 0.35);
      onPieceMesh.setColorAt(placed, cTmp);
      placed++;
    }
  }
  onPieceMesh.count = placed;
  onPieceMesh.instanceMatrix.needsUpdate = true;
  if (onPieceMesh.instanceColor) onPieceMesh.instanceColor.needsUpdate = true;

  // Scatter flecks sparingly across walnut board margins
  for (let i = 0; i < onBoardCount; i++) {
    const bx = boardBounds.minX + rng() * (boardBounds.maxX - boardBounds.minX);
    const bz = boardBounds.minZ + rng() * (boardBounds.maxZ - boardBounds.minZ);
    dummy.position.set(bx, boardY + 0.003, bz);
    dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
    const sc = sampleLogNormal(rng, 0.32, 0.58, 1.5);
    dummy.scale.set(sc, sc, sc * (0.8 + rng() * 0.4));
    dummy.updateMatrix();
    onBoardMesh.setMatrixAt(i, dummy.matrix);
    cTmp.copy(rng() > 0.4 ? cCoriander : cScallion).lerp(cInner, rng() * 0.32);
    onBoardMesh.setColorAt(i, cTmp);
  }
  onBoardMesh.instanceMatrix.needsUpdate = true;
  if (onBoardMesh.instanceColor) onBoardMesh.instanceColor.needsUpdate = true;

  group.add(onPieceMesh, onBoardMesh);
  disposables.push(geo, mat);
  return { group, onPieceMesh, onBoardMesh };
}

function createSteamedCondensationDroplets(
  momoMeshes: THREE.Mesh[],
  maxCount: number,
  seed: number,
  disposables: Array<{ dispose: () => void }>
): THREE.InstancedMesh {
  const rng = momoMulberry32(seed);
  // Subtle flattened wet water bead hemisphere (~0.4–0.8 mm radius)
  const dropGeo = new THREE.SphereGeometry(0.006, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const dropMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0.0,
    transmission: 0.72,
    ior: 1.33,
    thickness: 0.012,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.74,
    envMapIntensity: 0.9,
  });

  const droplets = new THREE.InstancedMesh(dropGeo, dropMat, maxCount);
  const raycaster = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const hitNormal = new THREE.Vector3();

  momoMeshes.forEach((m) => m.updateMatrixWorld(true));

  let placed = 0;
  let attempts = 0;
  while (placed < maxCount && attempts < maxCount * 10) {
    attempts++;
    const target = momoMeshes[attempts % momoMeshes.length];
    const box = new THREE.Box3().setFromObject(target);
    const rx = box.min.x + rng() * (box.max.x - box.min.x);
    const rz = box.min.z + rng() * (box.max.z - box.min.z);
    origin.set(rx, box.max.y + 0.4, rz);
    raycaster.set(origin, down);
    const hits = raycaster.intersectObject(target, false);
    if (hits.length > 0) {
      const hit = hits[0];
      hitNormal.copy(hit.face ? hit.face.normal : up);
      hitNormal.transformDirection(target.matrixWorld).normalize();
      if (hitNormal.y < 0.45) continue;

      dummy.position.copy(hit.point).addScaledVector(hitNormal, -0.0005);
      dummy.quaternion.setFromUnitVectors(up, hitNormal);
      const rScale = 0.65 + rng() * 0.68; // 0.4–0.8 mm
      dummy.scale.set(rScale, rScale * 0.56, rScale);
      dummy.updateMatrix();
      droplets.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
  }
  droplets.count = placed;
  droplets.instanceMatrix.needsUpdate = true;

  disposables.push(dropGeo, dropMat);
  return droplets;
}

function buildSteamWisps(
  steamPuffTex: THREE.Texture,
  centers: Array<{ x: number; y: number; z: number }>,
  baseOpacity: number,
  seed: number,
  disposables: Array<{ dispose: () => void }>
): { group: THREE.Group; specs: SteamParticleSpec[] } {
  const group = new THREE.Group();
  const rng = momoMulberry32(seed);
  const geo = new THREE.PlaneGeometry(0.42, 0.42);
  const specs: SteamParticleSpec[] = [];

  for (let i = 0; i < centers.length; i++) {
    const c = centers[i];
    for (let j = 0; j < 2; j++) {
      const mat = new THREE.MeshBasicMaterial({
        map: steamPuffTex,
        color: 0xfff5e8,
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      group.add(mesh);
      disposables.push(mat);
      specs.push({
        mesh,
        baseX: c.x + (rng() - 0.5) * 0.14,
        baseY: c.y + 0.14,
        baseZ: c.z + (rng() - 0.5) * 0.14,
        phase: rng() * Math.PI * 2,
        speed: 0.22 + rng() * 0.12,
        driftX: (rng() - 0.5) * 0.08,
        driftZ: (rng() - 0.5) * 0.08,
        baseScale: 0.65 + rng() * 0.45,
        baseOpacity,
      });
    }
  }

  disposables.push(geo);
  return { group, specs };
}

/**
 * Shared factory logic for Darjeeling walnut-paddle-board momo items.
 */
function createDarjeelingRigInternal(
  variant: 'darjeelingFried' | 'darjeelingSteamed',
  texPack: DarjeelingTexturePack,
  steamPuffTex: THREE.Texture,
  isSoftwareGl: boolean,
  compact: boolean
): DarjeelingRig {
  const root = new THREE.Group();
  const stageGroup = new THREE.Group();
  root.add(stageGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const explodables: ExplodableNode[] = [];
  const useCompact = compact || isSoftwareGl;
  const wellY = DARJEELING_BOARD.wellTopY;

  // Board angled gently so paddle handle extends toward upper-left & food fills center-right
  const boardGroup = new THREE.Group();
  boardGroup.rotation.y = -0.34;
  stageGroup.add(boardGroup);

  const addShadow = createDualShadowHelper(texPack, disposables);
  // Contact shadow grounding walnut paddle board onto dark plank table
  addShadow(boardGroup, -0.18, 0.002, 0.0, 3.65, 1.85, 0);

  const paddleBoard = createWalnutPaddleBoard(texPack, isSoftwareGl, disposables);
  boardGroup.add(paddleBoard);

  // Turned dark wood dip bowl seated on left shoulder of paddle board
  const bowlGroup = createDarjeelingSauceBowl(texPack, isSoftwareGl, disposables);
  const bowlBase = new THREE.Vector3(DARJEELING_BOARD.bowlPos.x, wellY, DARJEELING_BOARD.bowlPos.z);
  bowlGroup.position.copy(bowlBase);
  boardGroup.add(bowlGroup);
  addShadow(boardGroup, bowlBase.x, wellY + 0.001, bowlBase.z, 0.78, 0.78, 0);
  explodables.push({
    obj: bowlGroup,
    basePos: bowlBase.clone(),
    baseRotY: 0,
    offsetPos: new THREE.Vector3(-0.52, 0.18, 0.14),
    offsetRotY: -0.18,
  });

  // Ruffled crisp lettuce cluster tucked naturally behind/underneath left side of bowl
  const lettuceGroup = createLettuceCluster(texPack, isSoftwareGl, disposables);
  const lettuceBase = new THREE.Vector3(-0.78, wellY + 0.006, -0.26);
  lettuceGroup.position.copy(lettuceBase);
  boardGroup.add(lettuceGroup);
  addShadow(boardGroup, lettuceBase.x, wellY + 0.001, lettuceBase.z, 1.02, 0.84, 0.18);
  explodables.push({
    obj: lettuceGroup,
    basePos: lettuceBase.clone(),
    baseRotY: 0,
    offsetPos: new THREE.Vector3(-0.18, 0.62, -0.22),
    offsetRotY: 0.15,
  });

  // 3 long curved hollow spring onion stalks resting diagonally along upper edge
  const onionGroup = createSpringOnionStalks(texPack, isSoftwareGl, disposables);
  const onionBase = new THREE.Vector3(0.08, wellY + 0.004, -0.02);
  onionGroup.position.copy(onionBase);
  onionGroup.rotation.y = -0.06;
  boardGroup.add(onionGroup);
  explodables.push({
    obj: onionGroup,
    basePos: onionBase.clone(),
    baseRotY: -0.06,
    offsetPos: new THREE.Vector3(0.06, 0.72, -0.28),
    offsetRotY: 0.08,
  });

  const momoMeshes: THREE.Mesh[] = [];
  const momoOffsets =
    variant === 'darjeelingFried'
      ? [
          { x: -0.22, z: 0.18, ry: 0.42, ex: -0.26, ey: 0.34, ez: 0.24, ery: 0.25, seed: 2101 },
          { x: 0.18, z: -0.06, ry: -0.24, ex: -0.02, ey: 0.44, ez: -0.18, ery: -0.18, seed: 2203 },
          { x: 0.44, z: 0.28, ry: 0.76, ex: 0.12, ey: 0.30, ez: 0.32, ery: 0.22, seed: 2309 },
          { x: 0.76, z: -0.02, ry: -0.48, ex: 0.34, ey: 0.38, ez: -0.16, ery: -0.24, seed: 2411 },
          { x: 1.02, z: 0.24, ry: 0.22, ex: 0.52, ey: 0.28, ez: 0.22, ery: 0.30, seed: 2521 },
        ]
      : [
          // Tidy overlapping fan of 5 pale steamed crescents: 3 front arc + 2 nestled behind
          { x: -0.16, z: 0.24, ry: 0.36, ex: -0.24, ey: 0.30, ez: 0.26, ery: 0.18, seed: 3101 },
          { x: 0.42, z: 0.29, ry: 0.06, ex: 0.06, ey: 0.36, ez: 0.30, ery: 0.05, seed: 3203 },
          { x: 0.98, z: 0.22, ry: -0.32, ex: 0.38, ey: 0.28, ez: 0.24, ery: -0.22, seed: 3309 },
          { x: 0.14, z: -0.12, ry: 0.20, ex: -0.08, ey: 0.44, ez: -0.22, ery: 0.16, seed: 3411 },
          { x: 0.74, z: -0.10, ry: -0.22, ex: 0.26, ey: 0.42, ez: -0.20, ery: -0.18, seed: 3521 },
        ];

  let friedDoughMat: THREE.MeshPhysicalMaterial | null = null;
  let friedGlazeMat: THREE.MeshPhysicalMaterial | null = null;
  let steamedMat: THREE.MeshPhysicalMaterial | null = null;

  if (variant === 'darjeelingFried') {
    const glazePool = createGlazePoolMesh(isSoftwareGl, disposables);
    boardGroup.add(glazePool);

    friedDoughMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: texPack.doughSearedMap,
      normalMap: texPack.doughSearedNormalMap,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughnessMap: texPack.doughSearedRoughnessMap,
      roughness: 0.95,
      metalness: 0.0,
      sheen: 0.32,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#f4c78c'),
      envMapIntensity: 0.50,
    });
    friedGlazeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: texPack.glazeMap,
      normalMap: texPack.glazeNormalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: texPack.glazeRoughnessMap,
      roughness: 0.25,
      alphaMap: texPack.glazeAlphaMap,
      alphaTest: 0.12,
      transparent: true,
      opacity: 0.92,
      metalness: 0.0,
      clearcoat: 0.60,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.66,
    });
    disposables.push(friedDoughMat, friedGlazeMat);
  } else {
    steamedMat = createSteamedSssMaterial({
      map: texPack.doughSteamedMap,
      normalMap: texPack.doughSteamedNormalMap,
      roughnessMap: texPack.doughSteamedRoughnessMap,
    });
    disposables.push(steamedMat);
  }

  for (let i = 0; i < momoOffsets.length; i++) {
    const spec = momoOffsets[i];
    const pieceGroup = new THREE.Group();
    const baseY = wellY - (variant === 'darjeelingFried' ? 0.005 : 0.004);
    const basePos = new THREE.Vector3(spec.x, baseY, spec.z);
    pieceGroup.position.copy(basePos);
    pieceGroup.rotation.y = spec.ry;
    boardGroup.add(pieceGroup);

    const built = createMomoPiece(variant, spec.seed, { compact: useCompact });
    const doughMat = variant === 'darjeelingFried' ? friedDoughMat! : steamedMat!;
    const doughMesh = new THREE.Mesh(built.doughGeo, doughMat);
    doughMesh.castShadow = !isSoftwareGl;
    doughMesh.receiveShadow = !isSoftwareGl;
    pieceGroup.add(doughMesh);
    momoMeshes.push(doughMesh);
    disposables.push(built.doughGeo);

    if (built.glazeGeo && friedGlazeMat) {
      const glazeMesh = new THREE.Mesh(built.glazeGeo, friedGlazeMat);
      glazeMesh.castShadow = false;
      glazeMesh.receiveShadow = !isSoftwareGl;
      pieceGroup.add(glazeMesh);
      disposables.push(built.glazeGeo);
    }

    addShadow(boardGroup, spec.x, wellY + 0.001, spec.z, 0.78, 0.42, spec.ry);

    explodables.push({
      obj: pieceGroup,
      basePos: basePos.clone(),
      baseRotY: spec.ry,
      offsetPos: new THREE.Vector3(spec.ex, spec.ey, spec.ez),
      offsetRotY: spec.ery,
    });
  }

  // Finely chopped green herbs (heavier on panfried momos + dip dome, lighter on steamed)
  const herbCounts =
    variant === 'darjeelingFried'
      ? { pieces: useCompact ? 65 : 120, board: useCompact ? 16 : 32 }
      : { pieces: useCompact ? 34 : 64, board: useCompact ? 12 : 24 };
  const raycastTargets: THREE.Object3D[] = [...momoMeshes, bowlGroup];
  const { group: herbGroup, onPieceMesh: herbOnPiece } = createHerbFleckInstances(
    raycastTargets,
    wellY,
    { minX: -0.58, maxX: 1.24, minZ: -0.52, maxZ: 0.56 },
    herbCounts.pieces,
    herbCounts.board,
    variant === 'darjeelingFried' ? 7717 : 8821,
    disposables
  );
  boardGroup.add(herbGroup);
  explodables.push({
    obj: herbOnPiece,
    basePos: new THREE.Vector3(0, 0, 0),
    baseRotY: 0,
    offsetPos: new THREE.Vector3(0.06, 0.58, 0),
    offsetRotY: 0,
  });

  // Steamed-only surface condensation micro-droplets on momo bellies & flanks
  if (variant === 'darjeelingSteamed') {
    const droplets = createSteamedCondensationDroplets(
      momoMeshes,
      useCompact ? 56 : 112,
      9109,
      disposables
    );
    boardGroup.add(droplets);
    explodables.push({
      obj: droplets,
      basePos: new THREE.Vector3(0, 0, 0),
      baseRotY: 0,
      offsetPos: new THREE.Vector3(0.08, 0.36, 0),
      offsetRotY: 0,
    });
  }

  // Subtle low-contrast rising steam wisps over the hot dumplings
  const steamCenters = momoOffsets.map((m) => ({ x: m.x, y: wellY + 0.12, z: m.z }));
  const { group: steamGroup, specs: steamSpecs } = buildSteamWisps(
    steamPuffTex,
    steamCenters,
    variant === 'darjeelingSteamed' ? 0.14 : 0.11,
    variant === 'darjeelingFried' ? 5011 : 6019,
    disposables
  );
  boardGroup.add(steamGroup);

  let currentExplode = 0;

  const setExplodedAmount = (amount: number) => {
    currentExplode = Math.max(0, Math.min(1, amount));
    for (let i = 0; i < explodables.length; i++) {
      const node = explodables[i];
      node.obj.position.set(
        node.basePos.x + node.offsetPos.x * currentExplode,
        node.basePos.y + node.offsetPos.y * currentExplode,
        node.basePos.z + node.offsetPos.z * currentExplode
      );
      node.obj.rotation.y = node.baseRotY + node.offsetRotY * currentExplode;
    }
  };

  const setTableModeAmount = (amount: number) => {
    const tbl = Math.max(0, Math.min(1, amount));
    stageGroup.position.y = THREE.MathUtils.lerp(-0.14, -0.034, tbl);
  };

  const updateSteam = (elapsedSec: number, cameraQuat?: THREE.Quaternion) => {
    const explodeFade = Math.max(0, 1 - currentExplode * 1.4);
    steamGroup.visible = explodeFade > 0.02;
    if (!steamGroup.visible) return;
    if (cameraQuat) {
      steamGroup.getWorldQuaternion(_steamParentWorldQuat);
      _steamLocalQuat.copy(_steamParentWorldQuat).invert().multiply(cameraQuat);
    }
    for (let i = 0; i < steamSpecs.length; i++) {
      const s = steamSpecs[i];
      const life = ((elapsedSec * s.speed + s.phase) % 1 + 1) % 1;
      const bell = Math.sin(life * Math.PI);
      s.mesh.position.set(
        s.baseX + Math.sin(life * 4.2 + s.phase) * s.driftX,
        s.baseY + life * 0.44,
        s.baseZ + Math.cos(life * 3.8 + s.phase) * s.driftZ
      );
      const sc = s.baseScale * (0.65 + life * 0.85);
      s.mesh.scale.set(sc, sc * 1.15, sc);
      if (cameraQuat) {
        s.mesh.quaternion.copy(_steamLocalQuat);
      }
      const mat = s.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = s.baseOpacity * bell * explodeFade;
    }
  };

  const dispose = () => {
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  };

  return {
    root,
    stageGroup,
    momoMeshes,
    setExplodedAmount,
    setTableModeAmount,
    updateSteam,
    dispose,
  };
}

export function createDarjeelingFriedRig(
  texPack: DarjeelingTexturePack,
  steamPuffTex: THREE.Texture,
  isSoftwareGl: boolean,
  compact: boolean
): DarjeelingRig {
  return createDarjeelingRigInternal('darjeelingFried', texPack, steamPuffTex, isSoftwareGl, compact);
}

export function createDarjeelingSteamedRig(
  texPack: DarjeelingTexturePack,
  steamPuffTex: THREE.Texture,
  isSoftwareGl: boolean,
  compact: boolean
): DarjeelingRig {
  return createDarjeelingRigInternal('darjeelingSteamed', texPack, steamPuffTex, isSoftwareGl, compact);
}
