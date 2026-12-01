import * as THREE from 'three';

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
  // Remap V proportional to physical Y height so canvas artwork never stretches vertically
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
  bodyGeo.computeVertexNormals();
  disposables.push(bodyGeo);

  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: initialLabelMap,
    bumpMap: condensationMaps.bumpMap,
    bumpScale: 0.008,
    roughnessMap: condensationMaps.roughnessMap,
    roughness: 0.28,
    metalness: 0.72,
    clearcoat: 0.55,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.25,
  });
  disposables.push(bodyMaterial);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMaterial);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = !isSoftwareGl;
  root.add(bodyMesh);

  // Shared brushed & chrome aluminum materials with varied roughness >= 0.25 delta
  const brushedAluminumMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    metalness: 0.92,
    roughness: 0.24,
    envMapIntensity: 1.3,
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
  });
  disposables.push(brushedAluminumMat, satinRimMat, matteLidMat);

  // 2. Top Tapered Aluminum Neck Collar
  const shoulderPoints = [
    new THREE.Vector2(0.57, 1.12),
    new THREE.Vector2(0.53, 1.22),
    new THREE.Vector2(0.54, 1.27),
  ];
  const shoulderGeo = new THREE.LatheGeometry(shoulderPoints, 48);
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

  // 4. Recessed Lid Plate with Score Groove
  const lidPoints = [
    new THREE.Vector2(0.0, 1.215),
    new THREE.Vector2(0.32, 1.215),
    new THREE.Vector2(0.36, 1.205),
    new THREE.Vector2(0.46, 1.225),
    new THREE.Vector2(0.535, 1.265),
  ];
  const lidGeo = new THREE.LatheGeometry(lidPoints, 48);
  disposables.push(lidGeo);
  const lidPlate = new THREE.Mesh(lidGeo, matteLidMat);
  root.add(lidPlate);

  // 5. Beveled Pull-Tab (ExtrudeGeometry with finger loop hole)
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
  disposables.push(bottomGeo);
  const bottomChime = new THREE.Mesh(bottomGeo, brushedAluminumMat);
  root.add(bottomChime);

  // 8. Instanced Condensation Water Droplets clinging to body
  const dropletGeo = new THREE.SphereGeometry(0.015, 8, 8);
  dropletGeo.scale(1, 1.25, 0.65);
  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 1.5,
  });
  disposables.push(dropletGeo, dropletMat);

  const dropletCount = 60;
  const droplets = new THREE.InstancedMesh(dropletGeo, dropletMat, dropletCount);
  const dummy = new THREE.Object3D();
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < dropletCount; i++) {
    const angle = rand() * Math.PI * 2;
    const y = -0.82 + rand() * 1.64;
    const r = 0.672;
    const s = 0.6 + rand() * 1.15;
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

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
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
    dispose,
  };
}

export interface BiriyaniHandiRig {
  root: THREE.Group;
  setExplodedAmount: (t: number) => void;
  dispose: () => void;
}

/**
 * Builds an 8-part composite 3D Copper Dum Biriyani Handi pot with saffron basmati rice dome,
 * instanced grains, mint/spice garnish crown, brass handles, and turned dum lid.
 */
export function createBiriyaniHandiRig(
  riceTex: THREE.Texture,
  copperMaps: { bumpMap: THREE.Texture; roughnessMap: THREE.Texture },
  isSoftwareGl: boolean
): BiriyaniHandiRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Shared materials with >= 0.25 roughness contrast between shiny metal and matte rice
  const copperMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97736,
    bumpMap: copperMaps.bumpMap,
    bumpScale: 0.012,
    roughnessMap: copperMaps.roughnessMap,
    roughness: 0.28,
    metalness: 0.9,
    clearcoat: 0.3,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.4,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    metalness: 0.94,
    roughness: 0.14,
    envMapIntensity: 1.5,
  });
  const riceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: riceTex,
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.6,
  });
  const mintMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    roughness: 0.48,
    metalness: 0.03,
  });
  const saffronMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.52,
    metalness: 0.02,
  });
  disposables.push(copperMat, brassMat, riceMat, mintMat, saffronMat);

  // 1. Copper Handi Vessel (SplineCurve + LatheGeometry)
  const potCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.0, -0.78),
    new THREE.Vector2(0.42, -0.77),
    new THREE.Vector2(0.78, -0.58),
    new THREE.Vector2(0.95, -0.22),
    new THREE.Vector2(0.88, 0.14),
    new THREE.Vector2(0.75, 0.34),
    new THREE.Vector2(0.82, 0.42),
  ]);
  const potGeo = new THREE.LatheGeometry(potCurve.getPoints(24), 48);
  potGeo.computeVertexNormals();
  disposables.push(potGeo);
  const copperPot = new THREE.Mesh(potGeo, copperMat);
  copperPot.castShadow = !isSoftwareGl;
  copperPot.receiveShadow = !isSoftwareGl;
  root.add(copperPot);

  // 2. Rolled Polished Brass Collar Rim
  const rimGeo = new THREE.TorusGeometry(0.82, 0.042, 14, 48);
  rimGeo.rotateX(Math.PI / 2);
  disposables.push(rimGeo);
  const brassRim = new THREE.Mesh(rimGeo, brassMat);
  brassRim.position.y = 0.42;
  root.add(brassRim);

  // 3. Turned Brass Pedestal Foot Ring
  const footPoints = [
    new THREE.Vector2(0.36, -0.86),
    new THREE.Vector2(0.48, -0.86),
    new THREE.Vector2(0.45, -0.76),
    new THREE.Vector2(0.38, -0.76),
  ];
  const footGeo = new THREE.LatheGeometry(footPoints, 36);
  disposables.push(footGeo);
  const baseFoot = new THREE.Mesh(footGeo, brassMat);
  root.add(baseFoot);

  // 4. Twin Forged Brass Loop Handles
  const handleGeo = new THREE.TorusGeometry(0.18, 0.032, 12, 24, Math.PI * 1.15);
  disposables.push(handleGeo);
  const handlesGroup = new THREE.Group();
  const leftHandle = new THREE.Mesh(handleGeo, brassMat);
  leftHandle.position.set(-0.92, -0.02, 0);
  leftHandle.rotation.z = Math.PI * 0.42;
  const rightHandle = new THREE.Mesh(handleGeo, brassMat);
  rightHandle.position.set(0.92, -0.02, 0);
  rightHandle.rotation.z = -Math.PI * 0.58;
  handlesGroup.add(leftHandle, rightHandle);
  root.add(handlesGroup);

  // 5. Steamed Saffron Basmati Rice Mound
  const riceCluster = new THREE.Group();
  const riceCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.0, 0.72),
    new THREE.Vector2(0.28, 0.69),
    new THREE.Vector2(0.55, 0.56),
    new THREE.Vector2(0.73, 0.36),
    new THREE.Vector2(0.75, 0.12),
    new THREE.Vector2(0.0, 0.12),
  ]);
  const riceGeo = new THREE.LatheGeometry(riceCurve.getPoints(20), 40);
  riceGeo.computeVertexNormals();
  disposables.push(riceGeo);
  const riceMound = new THREE.Mesh(riceGeo, riceMat);
  riceCluster.add(riceMound);

  // 6. Instanced Individual Basmati Grains + Birista on Dome Surface (80 instances)
  const grainGeo = new THREE.CapsuleGeometry(0.015, 0.055, 4, 6);
  const grainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.75,
    metalness: 0.02,
  });
  disposables.push(grainGeo, grainMat);

  const grainCount = 80;
  const grains = new THREE.InstancedMesh(grainGeo, grainMat, grainCount);
  const dummy = new THREE.Object3D();
  const grainPalette = [
    new THREE.Color(0xfffbeb),
    new THREE.Color(0xfbbf24),
    new THREE.Color(0xf59e0b),
    new THREE.Color(0x92400e),
    new THREE.Color(0xdc2626),
  ];
  let seed = 404;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < grainCount; i++) {
    const theta = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 0.66;
    const domeY = 0.71 - rad * rad * 0.78;
    dummy.position.set(Math.cos(theta) * rad, domeY, Math.sin(theta) * rad);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.setScalar(0.8 + rand() * 0.55);
    dummy.updateMatrix();
    grains.setMatrixAt(i, dummy.matrix);
    grains.setColorAt(i, grainPalette[i % grainPalette.length]);
  }
  grains.instanceMatrix.needsUpdate = true;
  if (grains.instanceColor) grains.instanceColor.needsUpdate = true;
  grains.computeBoundingSphere();
  riceCluster.add(grains);
  root.add(riceCluster);

  // 7. Crown Garnish Cluster (Mint Sprig + Cinnamon Quill + Saffron Strands)
  const garnishGroup = new THREE.Group();
  const mintShape = new THREE.Shape();
  mintShape.moveTo(0, 0);
  mintShape.bezierCurveTo(0.11, 0.08, 0.13, 0.25, 0, 0.38);
  mintShape.bezierCurveTo(-0.13, 0.25, -0.11, 0.08, 0, 0);
  const mintLeafGeo = new THREE.ExtrudeGeometry(mintShape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  const cinGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.34, 12);
  disposables.push(mintLeafGeo, cinGeo);

  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(mintLeafGeo, mintMat);
    const a = (i * Math.PI) / 2 + 0.3;
    leaf.position.set(Math.cos(a) * 0.05, 0.71, Math.sin(a) * 0.05);
    leaf.rotation.set(0.95, a, 0.15);
    garnishGroup.add(leaf);
  }
  const cinnamon = new THREE.Mesh(cinGeo, saffronMat);
  cinnamon.position.set(-0.08, 0.76, 0.12);
  cinnamon.rotation.set(1.1, 0.4, 0.8);
  garnishGroup.add(cinnamon);
  root.add(garnishGroup);

  // 8. Hovering Hammered Copper Dum Lid with Turned Brass Finial Knob
  const lidGroup = new THREE.Group();
  const lidCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.0, 0.22),
    new THREE.Vector2(0.24, 0.2),
    new THREE.Vector2(0.58, 0.1),
    new THREE.Vector2(0.79, 0.0),
    new THREE.Vector2(0.84, -0.03),
  ]);
  const dumLidGeo = new THREE.LatheGeometry(lidCurve.getPoints(16), 44);
  const knobGeo = new THREE.SphereGeometry(0.095, 16, 16);
  const knobStemGeo = new THREE.CylinderGeometry(0.035, 0.05, 0.1, 16);
  disposables.push(dumLidGeo, knobGeo, knobStemGeo);

  const dumLidMesh = new THREE.Mesh(dumLidGeo, copperMat);
  const knobStem = new THREE.Mesh(knobStemGeo, brassMat);
  knobStem.position.y = 0.24;
  const knobBall = new THREE.Mesh(knobGeo, brassMat);
  knobBall.position.y = 0.32;
  lidGroup.add(dumLidMesh, knobStem, knobBall);

  // Floating slightly tilted above the rice mound so the biriyani interior stays showcased
  lidGroup.position.set(0.18, 1.05, -0.08);
  lidGroup.rotation.z = -0.26;
  root.add(lidGroup);

  const setExplodedAmount = (t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    lidGroup.position.y = 1.05 + clamped * 0.62;
    lidGroup.rotation.z = -0.26 * (1 - clamped);
    lidGroup.position.x = 0.18 * (1 - clamped);
    garnishGroup.position.y = clamped * 0.56;
    riceCluster.position.y = clamped * 0.32;
    brassRim.position.y = 0.42 + clamped * 0.14;
    baseFoot.position.y = -clamped * 0.28;
  };

  return {
    root,
    setExplodedAmount,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export interface SharedBerryResources {
  cherryBodyGeo: THREE.BufferGeometry;
  cherryBodyMat: THREE.MeshPhysicalMaterial;
  cherryCalyxGeo: THREE.BufferGeometry;
  cherryStemGeo: THREE.BufferGeometry;
  stemMat: THREE.MeshStandardMaterial;
  leafBladeGeo: THREE.BufferGeometry;
  leafMat: THREE.MeshStandardMaterial;
  blueberryBodyGeo: THREE.BufferGeometry;
  blueberryMat: THREE.MeshStandardMaterial;
  blueberryCrownGeo: THREE.BufferGeometry;
  blueberryCrownMat: THREE.MeshStandardMaterial;
  anisePetalGeo: THREE.BufferGeometry;
  aniseSeedGeo: THREE.BufferGeometry;
  anisePodMat: THREE.MeshStandardMaterial;
  aniseSeedMat: THREE.MeshPhysicalMaterial;
  saffronFilamentMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Creates shared geometries and materials for composite 3D cherries, blueberries, star anise spices, and leaves.
 */
export function createSharedBerryResources(blueberryBloomTex: THREE.Texture): SharedBerryResources {
  // Smooth Cherry heart-dimpled profile via SplineCurve + LatheGeometry
  const cherryCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.0, -0.44),
    new THREE.Vector2(0.24, -0.42),
    new THREE.Vector2(0.45, -0.22),
    new THREE.Vector2(0.49, 0.08),
    new THREE.Vector2(0.4, 0.34),
    new THREE.Vector2(0.22, 0.44),
    new THREE.Vector2(0.06, 0.35),
    new THREE.Vector2(0.0, 0.31),
  ]);
  const cherryBodyGeo = new THREE.LatheGeometry(cherryCurve.getPoints(28), 36);
  cherryBodyGeo.computeVertexNormals();

  const cherryBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x9f0d2b,
    roughness: 0.1,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
  });

  // Calyx cup at cherry stem base
  const cherryCalyxGeo = new THREE.ConeGeometry(0.11, 0.09, 10);
  cherryCalyxGeo.rotateX(Math.PI);

  // Curved TubeGeometry cherry stem
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.32, 0),
    new THREE.Vector3(0.05, 0.62, 0.04),
    new THREE.Vector3(0.18, 0.92, -0.02),
    new THREE.Vector3(0.28, 1.06, -0.06),
  ]);
  const cherryStemGeo = new THREE.TubeGeometry(stemCurve, 16, 0.026, 8, false);

  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x4d7c0f,
    roughness: 0.68,
    metalness: 0.02,
  });

  // Botanical leaf blade via beveled ExtrudeGeometry
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.24, 0.18, 0.28, 0.56, 0, 0.88);
  leafShape.bezierCurveTo(-0.28, 0.56, -0.24, 0.18, 0, 0);

  const leafBladeGeo = new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  leafBladeGeo.center();

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x15803d,
    roughness: 0.45,
    metalness: 0.04,
    envMapIntensity: 0.9,
  });

  // Smooth Blueberry profile via SplineCurve + LatheGeometry
  const blueCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.0, -0.42),
    new THREE.Vector2(0.26, -0.4),
    new THREE.Vector2(0.45, -0.2),
    new THREE.Vector2(0.48, 0.06),
    new THREE.Vector2(0.41, 0.32),
    new THREE.Vector2(0.24, 0.43),
    new THREE.Vector2(0.14, 0.41),
    new THREE.Vector2(0.0, 0.38),
  ]);
  const blueberryBodyGeo = new THREE.LatheGeometry(blueCurve.getPoints(28), 36);
  blueberryBodyGeo.computeVertexNormals();

  const blueberryMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: blueberryBloomTex,
    roughness: 0.76,
    metalness: 0.04,
    envMapIntensity: 0.7,
  });

  // 5-pointed star calyx crown on top of blueberry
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

  // Star Anise pointed boat-pod geometry (for Biriyani spice theme)
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0);
  petalShape.quadraticCurveTo(0.14, 0.12, 0.11, 0.34);
  petalShape.quadraticCurveTo(0.04, 0.48, 0, 0.52);
  petalShape.quadraticCurveTo(-0.04, 0.48, -0.11, 0.34);
  petalShape.quadraticCurveTo(-0.14, 0.12, 0, 0);

  const anisePetalGeo = new THREE.ExtrudeGeometry(petalShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  anisePetalGeo.rotateX(-Math.PI / 2);

  const aniseSeedGeo = new THREE.SphereGeometry(0.068, 12, 12);
  aniseSeedGeo.scale(1.1, 0.72, 0.85);

  const anisePodMat = new THREE.MeshStandardMaterial({
    color: 0x7c2d12,
    roughness: 0.65,
    metalness: 0.08,
    envMapIntensity: 1.0,
  });
  const aniseSeedMat = new THREE.MeshPhysicalMaterial({
    color: 0x290e05,
    roughness: 0.16,
    metalness: 0.1,
    clearcoat: 0.85,
    envMapIntensity: 1.4,
  });
  const saffronFilamentMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.4,
    metalness: 0.2,
    emissive: 0x78350f,
    emissiveIntensity: 0.35,
  });

  return {
    cherryBodyGeo,
    cherryBodyMat,
    cherryCalyxGeo,
    cherryStemGeo,
    stemMat,
    leafBladeGeo,
    leafMat,
    blueberryBodyGeo,
    blueberryMat,
    blueberryCrownGeo,
    blueberryCrownMat,
    anisePetalGeo,
    aniseSeedGeo,
    anisePodMat,
    aniseSeedMat,
    saffronFilamentMat,
    dispose: () => {
      cherryBodyGeo.dispose();
      cherryBodyMat.dispose();
      cherryCalyxGeo.dispose();
      cherryStemGeo.dispose();
      stemMat.dispose();
      leafBladeGeo.dispose();
      leafMat.dispose();
      blueberryBodyGeo.dispose();
      blueberryMat.dispose();
      blueberryCrownGeo.dispose();
      blueberryCrownMat.dispose();
      anisePetalGeo.dispose();
      aniseSeedGeo.dispose();
      anisePodMat.dispose();
      aniseSeedMat.dispose();
      saffronFilamentMat.dispose();
    },
  };
}

/**
 * Builds a composite 3D floating orbiter Group containing Cherry, Blueberry,
 * and Star Anise Spice child sub-groups so theme swaps are instant and GC-free.
 */
export function createCompositeBerryGroup(res: SharedBerryResources): {
  group: THREE.Group;
  cherrySub: THREE.Group;
  blueberrySub: THREE.Group;
  starAniseSub: THREE.Group;
} {
  const group = new THREE.Group();

  // Cherry sub-assembly (4 parts)
  const cherrySub = new THREE.Group();
  const cBody = new THREE.Mesh(res.cherryBodyGeo, res.cherryBodyMat);
  const cCalyx = new THREE.Mesh(res.cherryCalyxGeo, res.stemMat);
  cCalyx.position.set(0, 0.34, 0);
  const cStem = new THREE.Mesh(res.cherryStemGeo, res.stemMat);
  const cLeaf = new THREE.Mesh(res.leafBladeGeo, res.leafMat);
  cLeaf.scale.setScalar(0.32);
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

  // Star Anise & Saffron Spice sub-assembly (8-petal wooden pod + glossy seeds + saffron crown)
  const starAniseSub = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const petal = new THREE.Mesh(res.anisePetalGeo, res.anisePodMat);
    petal.rotation.y = a;
    starAniseSub.add(petal);

    const seed = new THREE.Mesh(res.aniseSeedGeo, res.aniseSeedMat);
    seed.position.set(Math.sin(a) * 0.25, 0.075, Math.cos(a) * 0.25);
    starAniseSub.add(seed);
  }
  const hubAccent = new THREE.Mesh(res.cherryCalyxGeo, res.saffronFilamentMat);
  hubAccent.scale.setScalar(1.3);
  hubAccent.position.set(0, 0.08, 0);
  starAniseSub.add(hubAccent);
  starAniseSub.rotation.x = 0.65;
  starAniseSub.visible = false;

  group.add(cherrySub, blueberrySub, starAniseSub);
  return { group, cherrySub, blueberrySub, starAniseSub };
}

/**
 * Builds a 3-part composite botanical leaf for background parallax layers.
 */
export function createCompositeLeafGroup(res: SharedBerryResources): THREE.Group {
  const leafGroup = new THREE.Group();
  const blade = new THREE.Mesh(res.leafBladeGeo, res.leafMat);
  blade.rotation.x = 0.25;

  const midrib = new THREE.Mesh(res.cherryStemGeo, res.stemMat);
  midrib.scale.set(0.35, 0.72, 0.35);
  midrib.position.set(-0.02, -0.45, 0.02);

  const tipAccent = new THREE.Mesh(res.leafBladeGeo, res.stemMat);
  tipAccent.scale.set(0.25, 0.25, 0.5);
  tipAccent.position.set(0.06, -0.35, 0.03);
  tipAccent.rotation.z = -0.5;

  leafGroup.add(blade, midrib, tipAccent);
  return leafGroup;
}
