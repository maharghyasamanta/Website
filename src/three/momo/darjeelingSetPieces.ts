import * as THREE from 'three';
import type { DarjeelingTexturePack } from './darjeelingTextures';
import { momoFbm2, momoMulberry32, sampleLogNormal } from './momoPiece';

/** Scale constant: 1 scene unit = 100 mm. Board top floor height above plank table: */
export const DARJEELING_BOARD = {
  bodyWidth: 3.0, // 300 mm
  bodyDepth: 1.5, // 150 mm
  thickness: 0.14, // 14 mm
  wellTopY: 0.112, // recessed ~3 mm routed inner lip
  rimTopY: 0.14,
  bowlPos: { x: -0.96, y: 0.112, z: 0.12 },
  bowlOuterRadius: 0.35, // 70 mm diameter
  planksWidthUnits: 1.8, // 180 mm dark painted plank width
} as const;

export function createDualShadowHelper(
  texPack: DarjeelingTexturePack,
  disposables: Array<{ dispose: () => void }>
) {
  const tightMat = new THREE.MeshBasicMaterial({
    map: texPack.tightShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.90,
  });
  const wideMat = new THREE.MeshBasicMaterial({
    map: texPack.wideShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  });
  const unitGeo = new THREE.PlaneGeometry(1, 1);
  unitGeo.rotateX(-Math.PI / 2);
  disposables.push(tightMat, wideMat, unitGeo);

  return (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    sx: number,
    sz: number,
    rotY: number = 0
  ) => {
    const wide = new THREE.Mesh(unitGeo, wideMat);
    wide.position.set(x + 0.03, y, z + 0.025);
    wide.rotation.y = rotY;
    wide.scale.set(sx * 1.38, 1, sz * 1.38);

    const tight = new THREE.Mesh(unitGeo, tightMat);
    tight.position.set(x, y + 0.001, z);
    tight.rotation.y = rotY;
    tight.scale.set(sx, 1, sz);
    parent.add(wide, tight);
  };
}

/**
 * Walnut paddle serving board (~300 × 150 × 14 mm body + tapered handle w/ hang hole)
 * with subtle 3 mm routed perimeter lip groove and clean planar UVs aligned along length.
 */
export function createWalnutPaddleBoard(
  texPack: DarjeelingTexturePack,
  isSoftwareGl: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();

  const hw = DARJEELING_BOARD.bodyWidth * 0.5; // 1.50
  const hd = DARJEELING_BOARD.bodyDepth * 0.5; // 0.75
  const handleTipX = -2.28; // total paddle ~3.78 units including 0.78 tapered neck & handle

  const shape = new THREE.Shape();
  // Start upper-right rounded corner, trace clockwise around body & tapered handle
  shape.moveTo(hw - 0.18, hd);
  shape.absarc(hw - 0.18, hd - 0.18, 0.18, Math.PI * 0.5, 0, true);
  shape.lineTo(hw, -(hd - 0.18));
  shape.absarc(hw - 0.18, -(hd - 0.18), 0.18, 0, -Math.PI * 0.5, true);
  shape.lineTo(-hw + 0.24, -hd);
  // Smooth S-curve shoulder into handle bottom
  shape.bezierCurveTo(-hw - 0.05, -hd, -hw - 0.14, -0.18, -hw - 0.34, -0.16);
  shape.lineTo(handleTipX + 0.14, -0.13);
  shape.absarc(handleTipX + 0.14, 0, 0.13, -Math.PI * 0.5, Math.PI * 0.5, true);
  shape.lineTo(-hw - 0.34, 0.16);
  // Smooth S-curve shoulder back to upper board edge
  shape.bezierCurveTo(-hw - 0.14, 0.18, -hw - 0.05, hd, -hw + 0.24, hd);
  shape.closePath();

  // Rounded hang hole near tip of paddle handle
  const hole = new THREE.Path();
  hole.absarc(handleTipX + 0.15, 0, 0.058, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const depth = DARJEELING_BOARD.thickness - 0.032; // account for bevelThickness top & bottom
  const boardGeo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.018,
    bevelSegments: isSoftwareGl ? 2 : 4,
    curveSegments: isSoftwareGl ? 16 : 32,
  });
  // Extrude runs along +Z; rotate -90 deg on X so paddle lies flat on XZ plane with +Y upward
  boardGeo.rotateX(-Math.PI / 2);

  // Shift vertically so lowest resting underside sits cleanly at y = 0 and sculpt subtle 3mm routed dish recess
  boardGeo.computeBoundingBox();
  const minY = boardGeo.boundingBox?.min.y ?? 0;
  boardGeo.translate(0, -minY, 0);

  const pos = boardGeo.attributes.position as THREE.BufferAttribute;
  const uv = boardGeo.attributes.uv as THREE.BufferAttribute;
  const uSpan = hw - handleTipX + 0.06;
  const vSpan = DARJEELING_BOARD.bodyDepth + 0.06;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);

    // Subtle 3 mm routed inner recess inside the board body (leaving raised warm walnut lip edge)
    if (y > DARJEELING_BOARD.rimTopY - 0.024 && x > -hw + 0.16 && x < hw - 0.08) {
      const dx = Math.max(0, Math.abs(x - 0.08) - (hw - 0.24));
      const dz = Math.max(0, Math.abs(z) - (hd - 0.13));
      const lipT = Math.min(1, Math.hypot(dx / 0.10, dz / 0.09));
      const smooth = lipT * lipT * (3 - 2 * lipT);
      const recess = (1 - smooth) * 0.028; // ~3 mm routed recess
      y -= recess;
    }
    pos.setY(i, y);

    // Normalize UVs directly in planar board coordinates so grain runs straight with ZERO stretching
    uv.setXY(i, (x - handleTipX + 0.03) / uSpan, (z + hd + 0.03) / vSpan);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  boardGeo.computeVertexNormals();

  const boardMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texPack.boardMap,
    normalMap: texPack.boardNormalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: texPack.boardRoughnessMap,
    roughness: 1.0, // roughnessMap centered around ~0.50
    metalness: 0.0,
    clearcoat: 0.10,
    clearcoatRoughness: 0.45,
    envMapIntensity: 0.56,
  });

  const boardMesh = new THREE.Mesh(boardGeo, boardMat);
  boardMesh.castShadow = !isSoftwareGl;
  boardMesh.receiveShadow = !isSoftwareGl;
  group.add(boardMesh);
  disposables.push(boardGeo, boardMat);
  return group;
}

/**
 * Turned dark wood sauce bowl (~70 mm outer diameter, thick rim, roughness ~0.55)
 * filled with lumpy displaced chunky tomato-chilli dip + instanced pulp bits.
 */
export function createDarjeelingSauceBowl(
  texPack: DarjeelingTexturePack,
  isSoftwareGl: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();
  const rng = momoMulberry32(4321);
  const segs = isSoftwareGl ? 32 : 52;
  const rOut = DARJEELING_BOARD.bowlOuterRadius; // 0.35 -> 70mm diameter

  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(rOut * 0.58, 0.0),
    new THREE.Vector2(rOut * 0.72, 0.025),
    new THREE.Vector2(rOut * 0.94, 0.115),
    new THREE.Vector2(rOut, 0.215),
    new THREE.Vector2(rOut * 0.975, 0.252),
    new THREE.Vector2(rOut * 0.86, 0.258), // thick turned hardwood lip
    new THREE.Vector2(rOut * 0.82, 0.232),
    new THREE.Vector2(rOut * 0.73, 0.095),
    new THREE.Vector2(rOut * 0.52, 0.052),
    new THREE.Vector2(0.0, 0.048),
  ];
  const bowlGeo = new THREE.LatheGeometry(pts, segs);
  const bowlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.bowlMap,
    normalMap: texPack.bowlNormalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.55,
    metalness: 0.0,
    envMapIntensity: 0.50,
  });
  const bowlMesh = new THREE.Mesh(bowlGeo, bowlMat);
  bowlMesh.castShadow = !isSoftwareGl;
  bowlMesh.receiveShadow = !isSoftwareGl;
  group.add(bowlMesh);

  // Mounded chunky tomato-chilli sauce surface inside bowl
  const sauceGeo = new THREE.CircleGeometry(rOut * 0.80, isSoftwareGl ? 24 : 40);
  sauceGeo.rotateX(-Math.PI / 2);
  // Tessellate dome via Lathe/Cylinder-like radial sub-rings: use Sphere cap for plump bumpy dome
  const domeGeo = new THREE.SphereGeometry(rOut * 0.81, isSoftwareGl ? 24 : 38, isSoftwareGl ? 10 : 16, 0, Math.PI * 2, 0, Math.PI * 0.44);
  const dPos = domeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < dPos.count; i++) {
    const x = dPos.getX(i);
    const y = dPos.getY(i);
    const z = dPos.getZ(i);
    const r = Math.hypot(x, z);
    const lump = momoFbm2(x * 14.0, z * 14.0, 4441) * 0.018;
    const ny = Math.max(0.005, (y - rOut * 0.16) * 0.36 + lump * (1 - r / (rOut * 0.85)));
    dPos.setY(i, ny);
  }
  domeGeo.computeVertexNormals();
  const sauceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texPack.sauceMap,
    normalMap: texPack.sauceNormalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: texPack.sauceRoughnessMap,
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.62,
  });
  const sauceMesh = new THREE.Mesh(domeGeo, sauceMat);
  sauceMesh.position.y = 0.168;
  group.add(sauceMesh);

  // Coarse tomato/chilli chunks seated across the sauce surface
  const chunkCount = isSoftwareGl ? 24 : 44;
  const chunkGeo = new THREE.IcosahedronGeometry(0.018, 0);
  const chunkMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.26,
    clearcoat: 0.68,
    clearcoatRoughness: 0.20,
    envMapIntensity: 0.56,
  });
  const chunks = new THREE.InstancedMesh(chunkGeo, chunkMat, chunkCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const cRed = new THREE.Color('#c82e14');
  const cBright = new THREE.Color('#eb5f1c');
  const cDarkSeed = new THREE.Color('#6b1307');

  for (let i = 0; i < chunkCount; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * rOut * 0.68;
    const domeLift = Math.max(0, 1 - Math.pow(rad / (rOut * 0.78), 2)) * 0.055;
    dummy.position.set(Math.cos(a) * rad, 0.195 + domeLift + rng() * 0.008, Math.sin(a) * rad);
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    const sc = sampleLogNormal(rng, 0.32, 0.55, 1.45);
    dummy.scale.set(sc * 1.15, sc * 0.62, sc * 0.95);
    dummy.updateMatrix();
    chunks.setMatrixAt(i, dummy.matrix);
    cTmp.copy(cRed).lerp(rng() > 0.35 ? cBright : cDarkSeed, rng());
    chunks.setColorAt(i, cTmp);
  }
  chunks.instanceMatrix.needsUpdate = true;
  if (chunks.instanceColor) chunks.instanceColor.needsUpdate = true;
  group.add(chunks);

  disposables.push(bowlGeo, bowlMat, sauceGeo, domeGeo, sauceMat, chunkGeo, chunkMat);
  return group;
}

/**
 * 2–3 layered curved ruffled lettuce leaves tucked behind the sauce bowl.
 */
export function createLettuceCluster(
  texPack: DarjeelingTexturePack,
  isSoftwareGl: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();
  const leafCount = 3;
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texPack.lettuceMap,
    normalMap: texPack.lettuceNormalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    alphaMap: texPack.lettuceAlphaMap,
    alphaTest: 0.25,
    roughness: 0.44,
    metalness: 0.0,
    sheen: 0.35,
    sheenColor: new THREE.Color('#c8e08a'),
    sheenRoughness: 0.62,
    clearcoat: 0.16,
    clearcoatRoughness: 0.36,
    side: THREE.DoubleSide,
    envMapIntensity: 0.52,
  });

  const configs = [
    { x: -0.08, y: 0.018, z: -0.10, rx: -0.20, ry: 0.42, rz: -0.14, sx: 0.84, sz: 0.74, seed: 101 },
    { x: 0.10, y: 0.032, z: -0.02, rx: -0.12, ry: -0.35, rz: 0.10, sx: 0.78, sz: 0.70, seed: 202 },
    { x: -0.18, y: 0.038, z: 0.10, rx: 0.06, ry: 1.05, rz: -0.20, sx: 0.72, sz: 0.64, seed: 303 },
  ];

  const segs = isSoftwareGl ? 10 : 18;
  for (let l = 0; l < leafCount; l++) {
    const cfg = configs[l];
    const geo = new THREE.PlaneGeometry(cfg.sx, cfg.sz, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const u = px / cfg.sx + 0.5;
      const v = pz / cfg.sz + 0.5;
      const cup = (Math.pow(u - 0.5, 2) + Math.pow(v - 0.5, 2)) * 0.24;
      const frillWave =
        Math.sin(u * 18.0 + cfg.seed) * Math.cos(v * 14.0) * 0.028 * Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2.2);
      const veinFold = momoFbm2(u * 6.0, v * 6.0, cfg.seed) * 0.025;
      pos.setY(i, Math.max(0.0, cup + frillWave + veinFold));
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, leafMat);
    mesh.position.set(cfg.x, cfg.y, cfg.z);
    mesh.rotation.set(cfg.rx, cfg.ry, cfg.rz);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    group.add(mesh);
    disposables.push(geo);
  }
  disposables.push(leafMat);
  return group;
}

/**
 * 3 hollow curved spring onion stalks (~200 mm = 2.0 units long) lying naturally across the board.
 */
export function createSpringOnionStalks(
  texPack: DarjeelingTexturePack,
  isSoftwareGl: boolean,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();
  const stalkMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texPack.onionMap,
    normalMap: texPack.onionNormalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.52,
  });

  const lumenMat = new THREE.MeshStandardMaterial({
    color: 0xcfe39b,
    roughness: 0.54,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const specs = [
    {
      pts: [
        new THREE.Vector3(-1.26, 0.024, -0.32),
        new THREE.Vector3(-0.68, 0.028, -0.45),
        new THREE.Vector3(-0.04, 0.022, -0.49),
        new THREE.Vector3(0.48, 0.020, -0.35),
      ],
      radius: 0.022,
    },
    {
      pts: [
        new THREE.Vector3(-1.05, 0.038, -0.22),
        new THREE.Vector3(-0.46, 0.034, -0.33),
        new THREE.Vector3(0.18, 0.024, -0.39),
        new THREE.Vector3(0.84, 0.020, -0.52),
      ],
      radius: 0.019,
    },
    {
      pts: [
        new THREE.Vector3(-0.88, 0.022, -0.46),
        new THREE.Vector3(-0.28, 0.028, -0.55),
        new THREE.Vector3(0.24, 0.022, -0.47),
        new THREE.Vector3(0.62, 0.019, -0.32),
      ],
      radius: 0.017,
    },
  ];

  const tubularSegs = isSoftwareGl ? 24 : 44;
  const radialSegs = isSoftwareGl ? 8 : 14;

  for (const sp of specs) {
    const curve = new THREE.CatmullRomCurve3(sp.pts);
    const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, sp.radius, radialSegs, false);
    const pos = tubeGeo.attributes.position as THREE.BufferAttribute;
    const uv = tubeGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i);
      const center = curve.getPointAt(Math.max(0, Math.min(1, u)));
      const bulbTaper = u < 0.14 ? 1.18 - u * 1.2 : 1.0 - (u - 0.14) * 0.42;
      const dx = (pos.getX(i) - center.x) * bulbTaper;
      const dy = (pos.getY(i) - center.y) * bulbTaper;
      const dz = (pos.getZ(i) - center.z) * bulbTaper;
      pos.setXYZ(i, center.x + dx, Math.max(0.002, center.y + dy), center.z + dz);
    }
    tubeGeo.computeVertexNormals();
    const mesh = new THREE.Mesh(tubeGeo, stalkMat);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    group.add(mesh);

    const endPos = sp.pts[sp.pts.length - 1];
    const endTan = curve.getTangentAt(1);
    const tipGeo = new THREE.RingGeometry(sp.radius * 0.34, sp.radius * 0.56, 12);
    const tipMesh = new THREE.Mesh(tipGeo, lumenMat);
    tipMesh.position.copy(endPos);
    tipMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), endTan);
    group.add(tipMesh);

    disposables.push(tubeGeo, tipGeo);
  }

  // Scattered diagonal cut green onion rings beside the stalks for authentic kitchen prep detail
  const cutRingGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.026, 12, 1, true);
  const cutRings: ReadonlyArray<{ x: number; z: number; rx: number; ry: number; rz: number }> = [
    { x: 0.66, z: -0.26, rx: 0.38, ry: 0.4, rz: 1.42 },
    { x: 0.78, z: -0.21, rx: -0.32, ry: 1.1, rz: 1.38 },
    { x: 0.54, z: -0.18, rx: 0.52, ry: -0.6, rz: 1.46 },
    { x: 0.90, z: -0.34, rx: -0.45, ry: 0.85, rz: 1.44 },
  ];
  for (const cr of cutRings) {
    const ring = new THREE.Mesh(cutRingGeo, lumenMat);
    ring.position.set(cr.x, 0.020, cr.z);
    ring.rotation.set(cr.rx, cr.ry, cr.rz);
    ring.castShadow = !isSoftwareGl;
    group.add(ring);
  }

  disposables.push(stalkMat, lumenMat, cutRingGeo);
  return group;
}

/**
 * Dark painted plank wood tabletop (#111214 w/ subtle warm-brown undertone, ~1.80 unit plank width)
 * displayed exclusively underneath `darjeelingFried` and `darjeelingSteamed`.
 */
export function createDarjeelingPlankTable(
  texPack: DarjeelingTexturePack,
  isSoftwareGl: boolean
): {
  mesh: THREE.Mesh;
  dispose: () => void;
} {
  const geo = new THREE.PlaneGeometry(20, 15);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.plankTableMap,
    normalMap: texPack.plankTableNormalMap,
    normalScale: new THREE.Vector2(0.92, 0.92),
    roughnessMap: texPack.plankTableRoughnessMap,
    roughness: 1.0,
    metalness: 0.03,
    envMapIntensity: 0.38,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, -1.164, 0);
  mesh.receiveShadow = !isSoftwareGl;
  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
