/**
 * Composite Three.js scene rig for "Dynasty Lantern" (`momos-dynasty-lantern`).
 * Combines:
 * - Far sumi-e ink-wash winter mountains & misty pagoda silhouette backdrop
 * - Carved geometric wooden lattice window screen (merged geometry, zero text)
 * - Hanging vermilion silk palace lanterns with translucent ribbed glow & Verlet cords
 * - Kyoto stone garden lantern (tōrō) seated on raked karesansui gravel bank
 * - Bronze tripod incense-burner form releasing warm gentle wisps
 * - Glossy black-and-red urushi lacquer serving tray (clearcoat 1.0, seigaiha/asanoha trim)
 * - Exact base Veg Steamed Momos bamboo steamer, lettuce, 5 pleated momos, chili dip & chopsticks
 * - Drifting cherry blossom & winter plum petals (InstancedMesh, settled without tunneling)
 * - Warm-tinted serpentine dragon-curl steam (Shot 4) transitioning to calm wisps
 * - Dual contact shadows and shared ~2700K lantern key / cool mist fill / gold rim lighting
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  DYNASTY_FREQUENCIES_HZ,
  DYNASTY_PALETTE,
  DYNASTY_PHYSICS,
  DYNASTY_TABLE_TOP_Y_SCENE,
  type DynastyTierSpec,
} from './config';
import type { DynastyPhysicsSimulation, DynastyTimelineSnapshot } from './simulation';
import { createDynastyTexturePack, type DynastyTexturePack } from './textures';
import { createMomosTexturePack, type MomosPbrTexturePack } from '../three/proceduralTextures';
import {
  createBambooBasketGroup,
  createChiliDishGroup,
  createChopsticksGroup,
  createLettuceLeafGeometry,
  createPleatedMomoGeometry,
} from '../three/proceduralModels';

export interface DynastySceneRigOptions {
  spec: DynastyTierSpec;
  isSoftwareGl: boolean;
  maxAniso: number;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

function normalizeForMerge(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  // Strip tangent/uv2 if mismatched
  for (const attr of Object.keys(out.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      out.deleteAttribute(attr);
    }
  }
  return out;
}

function buildSafeMerged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map(normalizeForMerge);
  const merged = mergeGeometries(normalized, false);
  for (const n of normalized) n.dispose();
  for (const p of parts) p.dispose();
  if (!merged) {
    return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  }
  return merged;
}

export class DynastySceneRig {
  public readonly root = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly texPack: DynastyTexturePack;
  private readonly momosTexPack: MomosPbrTexturePack;

  // Dynamic hierarchy nodes
  private readonly trayGroup: THREE.Group;
  private readonly trayWideShadow: THREE.Mesh;
  private readonly trayTightShadow: THREE.Mesh;
  private readonly lidGroup: THREE.Group;
  private readonly lidShadowMesh: THREE.Mesh;
  private readonly emberOrb: THREE.Mesh;
  private readonly emberMat: THREE.MeshBasicMaterial;
  private readonly toroCoreMat: THREE.MeshBasicMaterial;

  // Shared lights synced every frame
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly lanternLightL: THREE.PointLight;
  private readonly lanternLightR: THREE.PointLight;
  private readonly toroPointLight: THREE.PointLight;

  // Instanced lanterns (body silk + lacquer caps/tassels)
  private readonly lanternBodyInst: THREE.InstancedMesh;
  private readonly lanternBodyMat: THREE.ShaderMaterial;
  private readonly lanternGlowAttr: THREE.InstancedBufferAttribute;
  private readonly lanternTrimInst: THREE.InstancedMesh;
  private readonly lanternCordLines: THREE.LineSegments;
  private readonly lanternCordPosAttr: THREE.BufferAttribute;

  // Instanced petals
  private readonly petalInst: THREE.InstancedMesh;
  private readonly petalCount: number;

  // Instanced steam
  private readonly steamInst: THREE.InstancedMesh;
  private readonly steamMat: THREE.ShaderMaterial;
  private readonly steamOffsetAttr: THREE.InstancedBufferAttribute;
  private readonly steamScaleAttr: THREE.InstancedBufferAttribute;
  private readonly steamOpacAttr: THREE.InstancedBufferAttribute;
  private readonly steamSeedAttr: THREE.InstancedBufferAttribute;
  private readonly steamLifeAttr: THREE.InstancedBufferAttribute;
  private readonly steamRotAttr: THREE.InstancedBufferAttribute;
  private readonly steamCount: number;

  constructor(opts: DynastySceneRigOptions) {
    const { spec, isSoftwareGl, maxAniso } = opts;
    this.texPack = createDynastyTexturePack(spec.textureMaxSize, maxAniso);
    this.momosTexPack = createMomosTexturePack(maxAniso);
    this.petalCount = spec.petalCount;
    this.steamCount = spec.steamCount;

    const stage = new THREE.Group();
    stage.position.y = DYNASTY_TABLE_TOP_Y_SCENE;
    this.root.add(stage);

    // ------------------------------------------------------------------
    // 1. Far sumi-e ink-wash mountains + misty Japanese pagoda backdrop
    // ------------------------------------------------------------------
    const bgGeo = new THREE.PlaneGeometry(24, 12.2);
    const bgMat = new THREE.MeshBasicMaterial({
      map: this.texPack.inkBackdrop,
      depthWrite: true,
      fog: false,
    });
    const bgMesh = new THREE.Mesh(bgGeo, bgMat);
    bgMesh.position.set(0, 3.05, -8.2);
    stage.add(bgMesh);
    this.disposables.push(bgGeo, bgMat);

    // ------------------------------------------------------------------
    // 2. Dark aged cedar banquet table & karesansui raked gravel edge
    // ------------------------------------------------------------------
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.texPack.woodTable.map,
      normalMap: this.texPack.woodTable.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: this.texPack.woodTable.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.42,
    });
    const tableGeo = new THREE.PlaneGeometry(18, 12);
    tableGeo.rotateX(-Math.PI / 2);
    const tableMesh = new THREE.Mesh(tableGeo, woodMat);
    tableMesh.position.set(0, -0.002, 0.2);
    tableMesh.receiveShadow = !isSoftwareGl;
    stage.add(tableMesh);
    this.disposables.push(woodMat, tableGeo);

    // Raked gravel (karesansui) garden bank framing foreground lip + rear garden apron
    const gravelMat = new THREE.MeshStandardMaterial({
      color: 0x8e8d88,
      map: this.texPack.gravel.map,
      normalMap: this.texPack.gravel.normalMap,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughnessMap: this.texPack.gravel.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.16,
    });
    const gravelParts: THREE.BufferGeometry[] = [];
    const fgGravel = new THREE.PlaneGeometry(16, 2.2);
    fgGravel.rotateX(-Math.PI / 2);
    fgGravel.translate(0, 0.002, 2.82);
    gravelParts.push(fgGravel);
    const rearGravel = new THREE.PlaneGeometry(16, 4.4);
    rearGravel.rotateX(-Math.PI / 2);
    rearGravel.translate(0, 0.002, -3.1);
    gravelParts.push(rearGravel);
    const gravelGeo = buildSafeMerged(gravelParts);
    const gravelMesh = new THREE.Mesh(gravelGeo, gravelMat);
    gravelMesh.receiveShadow = !isSoftwareGl;
    stage.add(gravelMesh);
    this.disposables.push(gravelMat, gravelGeo);

    // Dual shadow shared materials
    const wideShadowMat = new THREE.MeshBasicMaterial({
      map: this.texPack.wideShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.86,
    });
    const tightShadowMat = new THREE.MeshBasicMaterial({
      map: this.texPack.tightShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
    });
    this.disposables.push(wideShadowMat, tightShadowMat);

    const addDualShadow = (
      parent: THREE.Object3D,
      x: number,
      y: number,
      z: number,
      wideX: number,
      wideZ: number,
      tightX: number,
      tightZ: number
    ): [THREE.Mesh, THREE.Mesh] => {
      const wg = new THREE.PlaneGeometry(wideX, wideZ);
      wg.rotateX(-Math.PI / 2);
      const wm = new THREE.Mesh(wg, wideShadowMat);
      wm.position.set(x + 0.08, y, z + 0.08);
      const tg = new THREE.PlaneGeometry(tightX, tightZ);
      tg.rotateX(-Math.PI / 2);
      const tm = new THREE.Mesh(tg, tightShadowMat);
      tm.position.set(x + 0.03, y + 0.002, z + 0.03);
      parent.add(wm, tm);
      this.disposables.push(wg, tg);
      return [wm, tm];
    };

    // ------------------------------------------------------------------
    // 3. Carved Chinese lattice wooden window screen (merged dark wood)
    // ------------------------------------------------------------------
    const latticeParts: THREE.BufferGeometry[] = [];
    const buildLatticePanel = (centerX: number, panelW: number, panelH: number) => {
      // Outer stiles/rails
      const leftStile = new THREE.BoxGeometry(0.11, panelH, 0.08);
      leftStile.translate(centerX - panelW * 0.5, panelH * 0.5, -5.2);
      const rightStile = new THREE.BoxGeometry(0.11, panelH, 0.08);
      rightStile.translate(centerX + panelW * 0.5, panelH * 0.5, -5.2);
      const topRail = new THREE.BoxGeometry(panelW + 0.11, 0.11, 0.08);
      topRail.translate(centerX, panelH, -5.2);
      const botRail = new THREE.BoxGeometry(panelW + 0.11, 0.16, 0.08);
      botRail.translate(centerX, 0.08, -5.2);
      latticeParts.push(leftStile, rightStile, topRail, botRail);
      // Inner geometric stepped fretwork bars (no calligraphy)
      for (let ix = -1; ix <= 1; ix++) {
        const vBar = new THREE.BoxGeometry(0.04, panelH - 0.14, 0.04);
        vBar.translate(centerX + ix * (panelW * 0.25), panelH * 0.5, -5.2);
        latticeParts.push(vBar);
      }
      for (let iy = 1; iy <= 3; iy++) {
        const hBar = new THREE.BoxGeometry(panelW - 0.08, 0.04, 0.04);
        hBar.translate(centerX, iy * (panelH * 0.25), -5.2);
        latticeParts.push(hBar);
      }
    };
    buildLatticePanel(-4.2, 2.1, 4.4);
    buildLatticePanel(4.2, 2.1, 4.4);
    const latticeGeo = buildSafeMerged(latticeParts);
    const latticeMat = new THREE.MeshStandardMaterial({
      color: 0x261510,
      roughness: 0.72,
      metalness: 0.05,
      envMapIntensity: 0.32,
    });
    const latticeMesh = new THREE.Mesh(latticeGeo, latticeMat);
    stage.add(latticeMesh);
    this.disposables.push(latticeGeo, latticeMat);

    // ------------------------------------------------------------------
    // 4. Japanese Stone Garden Lantern (tōrō) on rear-left gravel bank
    // ------------------------------------------------------------------
    const toroGroup = new THREE.Group();
    toroGroup.position.set(DYNASTY_PHYSICS.toroPosXScene, 0.0, DYNASTY_PHYSICS.toroPosZScene);
    const stoneParts: THREE.BufferGeometry[] = [];
    const basePlinth = new THREE.CylinderGeometry(0.46, 0.54, 0.16, 6);
    basePlinth.translate(0, 0.08, 0);
    const shaft = new THREE.CylinderGeometry(0.18, 0.24, 0.58, 6);
    shaft.translate(0, 0.45, 0);
    const platform = new THREE.CylinderGeometry(0.42, 0.28, 0.16, 6);
    platform.translate(0, 0.80, 0);
    // Corner pillars framing hollow glowing firebox
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const pil = new THREE.BoxGeometry(0.08, 0.38, 0.08);
      pil.translate(Math.cos(a) * 0.22, 1.06, Math.sin(a) * 0.22);
      stoneParts.push(pil);
    }
    // Wide curved hexagonal roof (kasa) & lotus jewel finial (hōju)
    const roofLower = new THREE.CylinderGeometry(0.32, 0.68, 0.20, 6);
    roofLower.translate(0, 1.34, 0);
    const roofCap = new THREE.CylinderGeometry(0.14, 0.32, 0.14, 6);
    roofCap.translate(0, 1.50, 0);
    const finial = new THREE.SphereGeometry(0.095, 10, 8);
    finial.scale(1, 1.25, 1);
    finial.translate(0, 1.66, 0);
    stoneParts.push(basePlinth, shaft, platform, roofLower, roofCap, finial);

    const stoneGeo = buildSafeMerged(stoneParts);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.texPack.stone.map,
      normalMap: this.texPack.stone.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.texPack.stone.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.34,
    });
    const toroStone = new THREE.Mesh(stoneGeo, stoneMat);
    toroStone.castShadow = !isSoftwareGl;
    toroStone.receiveShadow = !isSoftwareGl;
    toroGroup.add(toroStone);

    // Warm inner firebox glow chamber
    const coreGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.32, 8);
    this.toroCoreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(DYNASTY_PALETTE.toroGlow).multiplyScalar(1.8),
      transparent: true,
      opacity: 0.92,
    });
    const coreMesh = new THREE.Mesh(coreGeo, this.toroCoreMat);
    coreMesh.position.y = 1.05;
    toroGroup.add(coreMesh);
    stage.add(toroGroup);
    addDualShadow(stage, DYNASTY_PHYSICS.toroPosXScene, 0.004, DYNASTY_PHYSICS.toroPosZScene, 1.52, 1.52, 1.08, 1.08);
    this.disposables.push(stoneGeo, stoneMat, coreGeo, this.toroCoreMat);

    // ------------------------------------------------------------------
    // 5. Bronze tripod incense-burner form (rear-right subtle accent prop)
    // ------------------------------------------------------------------
    const burnerParts: THREE.BufferGeometry[] = [];
    const lathePts = [
      new THREE.Vector2(0.0, 0.10),
      new THREE.Vector2(0.24, 0.10),
      new THREE.Vector2(0.32, 0.24),
      new THREE.Vector2(0.29, 0.38),
      new THREE.Vector2(0.33, 0.42),
      new THREE.Vector2(0.25, 0.42),
      new THREE.Vector2(0.22, 0.34),
      new THREE.Vector2(0.0, 0.34),
    ];
    burnerParts.push(new THREE.LatheGeometry(lathePts, 18));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = new THREE.CylinderGeometry(0.036, 0.024, 0.14, 8);
      leg.translate(Math.cos(a) * 0.20, 0.07, Math.sin(a) * 0.20);
      burnerParts.push(leg);
    }
    const burnerGeo = buildSafeMerged(burnerParts);
    const burnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(DYNASTY_PALETTE.bronzeAged),
      roughness: 0.42,
      metalness: 0.86,
      envMapIntensity: 0.9,
    });
    const burnerMesh = new THREE.Mesh(burnerGeo, burnerMat);
    burnerMesh.position.set(DYNASTY_PHYSICS.burnerPosXScene, 0, DYNASTY_PHYSICS.burnerPosZScene);
    burnerMesh.castShadow = !isSoftwareGl;
    stage.add(burnerMesh);
    addDualShadow(stage, DYNASTY_PHYSICS.burnerPosXScene, 0.004, DYNASTY_PHYSICS.burnerPosZScene, 0.96, 0.96, 0.68, 0.68);
    this.disposables.push(burnerGeo, burnerMat);

    // ------------------------------------------------------------------
    // 6. Sliding Black-and-Red Glossy Urushi Lacquer Serving Tray + Hero Momos
    // ------------------------------------------------------------------
    this.trayGroup = new THREE.Group();
    this.trayGroup.position.set(DYNASTY_PHYSICS.traySlideStartXScene, 0, DYNASTY_PHYSICS.trayRestZScene);
    stage.add(this.trayGroup);

    const tw = DYNASTY_PHYSICS.trayWidthScene;
    const td = DYNASTY_PHYSICS.trayDepthScene;
    const tt = DYNASTY_PHYSICS.trayThicknessScene;
    const rh = DYNASTY_PHYSICS.trayRimHeightScene;

    const lacquerFloorMat = new THREE.MeshPhysicalMaterial({
      color: 0xd0c4c0,
      map: this.texPack.lacquerTray.map,
      normalMap: this.texPack.lacquerTray.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: this.texPack.lacquerTray.roughnessMap,
      roughness: 0.56,
      metalness: 0.05,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
      reflectivity: 0.55,
      envMapIntensity: 0.45,
    });
    const floorGeo = new THREE.BoxGeometry(tw, tt, td);
    const floorMesh = new THREE.Mesh(floorGeo, lacquerFloorMat);
    floorMesh.position.y = tt * 0.5;
    floorMesh.receiveShadow = !isSoftwareGl;
    floorMesh.castShadow = !isSoftwareGl;
    this.trayGroup.add(floorMesh);

    const rimWallMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.texPack.lacquerTrim,
      roughness: 0.24,
      metalness: 0.32,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.15,
    });
    const wallT = 0.09;
    const rimParts: THREE.BufferGeometry[] = [];
    const frontRim = new THREE.BoxGeometry(tw + wallT * 2, rh, wallT);
    frontRim.translate(0, rh * 0.5, td * 0.5 + wallT * 0.5);
    const backRim = new THREE.BoxGeometry(tw + wallT * 2, rh, wallT);
    backRim.translate(0, rh * 0.5, -(td * 0.5 + wallT * 0.5));
    const leftRim = new THREE.BoxGeometry(wallT, rh, td);
    leftRim.translate(-(tw * 0.5 + wallT * 0.5), rh * 0.5, 0);
    const rightRim = new THREE.BoxGeometry(wallT, rh, td);
    rightRim.translate(tw * 0.5 + wallT * 0.5, rh * 0.5, 0);
    rimParts.push(frontRim, backRim, leftRim, rightRim);
    const rimGeo = buildSafeMerged(rimParts);
    const rimMesh = new THREE.Mesh(rimGeo, rimWallMat);
    rimMesh.castShadow = !isSoftwareGl;
    rimMesh.receiveShadow = !isSoftwareGl;
    this.trayGroup.add(rimMesh);

    const [tWide, tTight] = addDualShadow(
      stage,
      DYNASTY_PHYSICS.traySlideStartXScene,
      0.002,
      DYNASTY_PHYSICS.trayRestZScene,
      tw + 1.15,
      td + 0.92,
      tw + 0.32,
      td + 0.28
    );
    this.trayWideShadow = tWide;
    this.trayTightShadow = tTight;
    this.disposables.push(lacquerFloorMat, floorGeo, rimWallMat, rimGeo);

    // Mount hero steamer + momos + chili dip + chopsticks flush on tray floor
    const trayStage = new THREE.Group();
    trayStage.position.y = tt;
    this.trayGroup.add(trayStage);

    const basket = createBambooBasketGroup(
      this.momosTexPack,
      1.04,
      0.56,
      0.068,
      false,
      isSoftwareGl,
      this.disposables
    );
    trayStage.add(basket);
    addDualShadow(trayStage, 0, 0.002, 0, 2.75, 2.75, 2.28, 2.28);

    // Crisp romaine lettuce bed
    const lettuceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.momosTexPack.lettuce.map,
      bumpMap: this.momosTexPack.lettuce.bumpMap,
      bumpScale: 0.022,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.52,
      metalness: 0.0,
      envMapIntensity: 0.58,
    });
    const leafGeoA = createLettuceLeafGeometry(0.76, 1.02, 0.28, 0.4);
    const leafGeoB = createLettuceLeafGeometry(0.72, 0.96, 0.26, 1.9);
    const floorLeafGeo = new THREE.CircleGeometry(0.95, 28);
    floorLeafGeo.rotateX(-Math.PI / 2);
    const floorLeafMat = new THREE.MeshStandardMaterial({
      color: 0x3b761c,
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    this.disposables.push(lettuceMat, leafGeoA, leafGeoB, floorLeafGeo, floorLeafMat);

    const lettuceGroup = new THREE.Group();
    const floorLeaf = new THREE.Mesh(floorLeafGeo, floorLeafMat);
    floorLeaf.position.y = 0.078;
    lettuceGroup.add(floorLeaf);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.14;
      const leaf = new THREE.Mesh(i % 2 === 0 ? leafGeoA : leafGeoB, lettuceMat);
      const rad = i % 2 === 0 ? 0.48 : 0.40;
      leaf.position.set(Math.cos(a) * rad, 0.10 + (i % 3) * 0.02, Math.sin(a) * rad);
      leaf.rotation.y = -a + Math.PI * 0.5;
      leaf.rotation.x = 0.34 + (i % 2) * 0.14;
      leaf.rotation.z = Math.sin(i * 2.1) * 0.16;
      leaf.scale.setScalar(1.02 + (i % 3) * 0.07);
      leaf.castShadow = !isSoftwareGl;
      leaf.receiveShadow = !isSoftwareGl;
      lettuceGroup.add(leaf);
    }
    trayStage.add(lettuceGroup);

    // 5 crescent-shaped hand-pleated steamed momos (sharpest focal element)
    const momoMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.momosTexPack.momoDough.map,
      normalMap: this.momosTexPack.momoDough.normalMap,
      normalScale: new THREE.Vector2(0.84, 0.84),
      roughnessMap: this.momosTexPack.momoDough.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      clearcoat: 0.32,
      clearcoatRoughness: 0.34,
      sheen: 0.28,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color('#fff0db'),
      envMapIntensity: 0.92,
    });
    this.disposables.push(momoMat);
    for (let i = 0; i < 5; i++) {
      const geo = createPleatedMomoGeometry(0.74, 0.36, 0.34, spec.momoUSegs, spec.momoVSegs, i * 1.37);
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, momoMat);
      const angle = -Math.PI * 0.5 + (i / 5) * Math.PI * 2 + (i === 0 ? -0.05 : 0);
      const rad = 0.45;
      mesh.position.set(Math.cos(angle) * rad, 0.168, Math.sin(angle) * rad);
      mesh.rotation.y = -angle;
      mesh.rotation.z = Math.sin(i * 2.7) * 0.04;
      const sc = 0.96 + (i % 3) * 0.045;
      mesh.scale.set(sc, 1.0 + (i % 2) * 0.04, sc);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = !isSoftwareGl;
      trayStage.add(mesh);
    }

    // Animated bamboo steamer lid (lifts on high clearing arc to rear-left perch on tray)
    this.lidGroup = createBambooBasketGroup(
      this.momosTexPack,
      1.045,
      0.50,
      0.062,
      true,
      isSoftwareGl,
      this.disposables
    );
    trayStage.add(this.lidGroup);
    const [, lidTight] = addDualShadow(trayStage, 0, 0.002, 0, 2.25, 2.25, 1.85, 1.85);
    this.lidShadowMesh = lidTight;

    // Lower-left chili dish & lower-right chopsticks resting cleanly inside tray rim
    const chiliDish = createChiliDishGroup(this.momosTexPack, isSoftwareGl, this.disposables);
    chiliDish.position.set(-1.38, 0, 0.78);
    chiliDish.rotation.y = 0.56;
    trayStage.add(chiliDish);
    addDualShadow(trayStage, -1.38, 0.002, 0.78, 1.38, 1.38, 1.02, 1.02);

    const chopsticks = createChopsticksGroup(this.momosTexPack, isSoftwareGl, this.disposables);
    chopsticks.position.set(1.18, 0, 0.92);
    chopsticks.rotation.y = 0.58;
    trayStage.add(chopsticks);

    // ------------------------------------------------------------------
    // 7. Single quiet opening ember orb (Shot 1 anticipation beat)
    // ------------------------------------------------------------------
    const emberGeo = new THREE.SphereGeometry(0.16, 12, 10);
    this.emberMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff8e38').multiplyScalar(2.4),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.emberOrb = new THREE.Mesh(emberGeo, this.emberMat);
    this.emberOrb.position.set(-0.2, 0.48, -1.2);
    stage.add(this.emberOrb);
    this.disposables.push(emberGeo, this.emberMat);

    // ------------------------------------------------------------------
    // 8. Hanging Red Silk Palace Lanterns (InstancedMesh + Verlet cords)
    // ------------------------------------------------------------------
    const lCount = spec.lanternCount;
    const bodyProfile = [
      new THREE.Vector2(0.08, -0.34),
      new THREE.Vector2(0.24, -0.28),
      new THREE.Vector2(0.32, -0.10),
      new THREE.Vector2(0.33, 0.04),
      new THREE.Vector2(0.30, 0.18),
      new THREE.Vector2(0.20, 0.30),
      new THREE.Vector2(0.08, 0.34),
    ];
    const bodyGeo = new THREE.LatheGeometry(bodyProfile, 16);
    const glows = new Float32Array(lCount);
    this.lanternGlowAttr = new THREE.InstancedBufferAttribute(glows, 1);
    bodyGeo.setAttribute('aGlow', this.lanternGlowAttr);

    // Translucent ribbed silk lantern paper shader (thickness-based warm inner glow)
    this.lanternBodyMat = new THREE.ShaderMaterial({
      uniforms: {
        uSilk: { value: this.texPack.lanternSilk },
        uMask: { value: this.texPack.lanternMask },
      },
      vertexShader: /* glsl */ `
        attribute float aGlow;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        varying float vGlow;
        void main() {
          vUv = uv;
          vGlow = aGlow;
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalV = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uSilk;
        uniform sampler2D uMask;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        varying float vGlow;
        void main() {
          vec3 silkCol = texture2D(uSilk, vUv).rgb;
          float thick = texture2D(uMask, vUv).r; // dark bamboo ribs block inner flame
          vec3 n = normalize(vNormalV);
          vec3 v = normalize(vViewPos);
          float coreFacing = clamp(dot(n, v), 0.0, 1.0);
          // Warm inner candle transmission strongest through center & thin paper panels
          float trans = pow(coreFacing, 0.65) * thick * (0.45 + 0.55 * sin(vUv.y * 3.14159));
          vec3 ambientSilk = silkCol * 0.14;
          vec3 litSilk = silkCol * (0.35 + trans * 2.15) + vec3(1.0, 0.62, 0.22) * (trans * 0.92);
          vec3 col = mix(ambientSilk, litSilk, clamp(vGlow, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.lanternBodyInst = new THREE.InstancedMesh(bodyGeo, this.lanternBodyMat, lCount);
    this.lanternBodyInst.frustumCulled = false;
    stage.add(this.lanternBodyInst);

    // Merged lacquer top/bottom caps + hanging antique-gold tassel cone
    const trimParts: THREE.BufferGeometry[] = [];
    const topCap = new THREE.CylinderGeometry(0.11, 0.14, 0.08, 12);
    topCap.translate(0, 0.36, 0);
    const botCap = new THREE.CylinderGeometry(0.14, 0.11, 0.08, 12);
    botCap.translate(0, -0.36, 0);
    const tassel = new THREE.ConeGeometry(0.055, 0.34, 8);
    tassel.rotateX(Math.PI);
    tassel.translate(0, -0.57, 0);
    trimParts.push(topCap, botCap, tassel);
    const trimGeo = buildSafeMerged(trimParts);
    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(DYNASTY_PALETTE.antiqueGold),
      roughness: 0.32,
      metalness: 0.85,
      envMapIntensity: 1.0,
    });
    this.lanternTrimInst = new THREE.InstancedMesh(trimGeo, trimMat, lCount);
    this.lanternTrimInst.frustumCulled = false;
    stage.add(this.lanternTrimInst);

    // Thin dark silk cord LineSegments tracking Verlet nodes
    const cordCount = lCount * DYNASTY_PHYSICS.lanternCordSegments * 2 * 3;
    const cordArr = new Float32Array(cordCount);
    this.lanternCordPosAttr = new THREE.BufferAttribute(cordArr, 3);
    const cordGeo = new THREE.BufferGeometry();
    cordGeo.setAttribute('position', this.lanternCordPosAttr);
    const cordMat = new THREE.LineBasicMaterial({ color: 0x241612 });
    this.lanternCordLines = new THREE.LineSegments(cordGeo, cordMat);
    this.lanternCordLines.frustumCulled = false;
    stage.add(this.lanternCordLines);
    this.disposables.push(bodyGeo, this.lanternBodyMat, trimGeo, trimMat, cordGeo, cordMat);

    // ------------------------------------------------------------------
    // 9. Instanced Cherry Blossom & Winter Plum Petals
    // ------------------------------------------------------------------
    const petalGeo = new THREE.PlaneGeometry(1, 1.15);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      alphaMap: this.texPack.petalAlpha,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.58,
      metalness: 0.0,
      envMapIntensity: 0.65,
    });
    this.petalInst = new THREE.InstancedMesh(petalGeo, petalMat, this.petalCount);
    this.petalInst.frustumCulled = false;
    const cCherry = new THREE.Color(DYNASTY_PALETTE.cherryPetal);
    const cPlum = new THREE.Color(DYNASTY_PALETTE.plumPetal);
    for (let i = 0; i < this.petalCount; i++) {
      _color.copy(i % 5 === 0 ? cPlum : cCherry);
      this.petalInst.setColorAt(i, _color);
    }
    if (this.petalInst.instanceColor) this.petalInst.instanceColor.needsUpdate = true;
    stage.add(this.petalInst);
    this.disposables.push(petalGeo, petalMat);

    // ------------------------------------------------------------------
    // 10. Warm Lantern-Tinted Steam (serpentine dragon curl + burst + wisps)
    // ------------------------------------------------------------------
    const steamGeo = new THREE.PlaneGeometry(1, 1);
    this.steamOffsetAttr = new THREE.InstancedBufferAttribute(new Float32Array(this.steamCount * 3), 3);
    this.steamScaleAttr = new THREE.InstancedBufferAttribute(new Float32Array(this.steamCount), 1);
    this.steamOpacAttr = new THREE.InstancedBufferAttribute(new Float32Array(this.steamCount), 1);
    this.steamSeedAttr = new THREE.InstancedBufferAttribute(new Float32Array(this.steamCount), 1);
    this.steamLifeAttr = new THREE.InstancedBufferAttribute(new Float32Array(this.steamCount), 1);
    this.steamRotAttr = new THREE.InstancedBufferAttribute(new Float32Array(this.steamCount), 1);

    steamGeo.setAttribute('aOffset', this.steamOffsetAttr);
    steamGeo.setAttribute('aScale', this.steamScaleAttr);
    steamGeo.setAttribute('aOpacity', this.steamOpacAttr);
    steamGeo.setAttribute('aSeed', this.steamSeedAttr);
    steamGeo.setAttribute('aLife', this.steamLifeAttr);
    steamGeo.setAttribute('aRot', this.steamRotAttr);

    this.steamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uTex: { value: this.texPack.steamPuff },
        uTint: { value: new THREE.Color(DYNASTY_PALETTE.steamLanternTint) },
        uDim: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aOffset;
        attribute float aScale;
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
          vec2 rPos = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * vec2(aScale, aScale * 1.16);
          vec4 mvCenter = modelViewMatrix * vec4(aOffset, 1.0);
          mvCenter.xy += rPos;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        uniform vec3 uTint;
        uniform float uTime;
        uniform float uDim;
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
            p *= 2.02;
            a *= 0.5;
          }
          return s;
        }
        void main() {
          if (vOpacity <= 0.004) discard;
          float r = length(vUv - 0.5) * 2.0;
          if (r >= 1.0) discard;
          float radial = pow(clamp(1.0 - r, 0.0, 1.0), 1.05);
          vec2 nUv = vUv * 2.1 + vec2(vSeed * 4.1 + sin(uTime * 0.28 + vSeed) * 0.24, -uTime * 0.24 - vLife * 1.1);
          float erode = smoothstep(0.02, 0.48, fbm(nUv));
          float texA = texture2D(uTex, vUv).a;
          float alpha = clamp(radial * erode * texA * vOpacity, 0.0, 0.88);
          if (alpha <= 0.002) discard;
          // Warm lantern-key illumination bias from upper-left
          float warmSide = clamp(1.08 - vUv.x * 0.32 + (1.0 - vUv.y) * 0.14, 0.78, 1.24);
          vec3 col = uTint * warmSide * (1.0 - uDim * 0.45);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.steamInst = new THREE.InstancedMesh(steamGeo, this.steamMat, this.steamCount);
    this.steamInst.frustumCulled = false;
    this.steamInst.renderOrder = 9;
    stage.add(this.steamInst);
    this.disposables.push(steamGeo, this.steamMat);

    // ------------------------------------------------------------------
    // 11. Shared Lighting Plan (2700K key upper-left + cool mist fill + gold rim)
    // ------------------------------------------------------------------
    this.keyLight = new THREE.DirectionalLight(DYNASTY_PALETTE.lanternWarmKey, 2.35);
    this.keyLight.position.set(-3.8, 5.0, 2.8);
    if (!isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(spec.shadowMapSize, spec.shadowMapSize);
      this.keyLight.shadow.camera.near = 1.0;
      this.keyLight.shadow.camera.far = 16;
      const d = 4.2;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0006;
      this.keyLight.shadow.normalBias = 0.025;
    }

    this.hemiLight = new THREE.HemisphereLight('#5c769c', '#20100d', 0.64);
    this.rimLight = new THREE.DirectionalLight(DYNASTY_PALETTE.goldRim, 0.78);
    this.rimLight.position.set(3.2, 3.6, -4.6);

    this.lanternLightL = new THREE.PointLight('#ff6a3c', 1.25, 13, 1.6);
    this.lanternLightL.position.set(-2.9, 3.2, -2.9);
    this.lanternLightR = new THREE.PointLight('#ff9a48', 1.05, 13, 1.6);
    this.lanternLightR.position.set(2.9, 3.3, -2.9);

    this.toroPointLight = new THREE.PointLight(DYNASTY_PALETTE.toroGlow, 1.65, 8.0, 1.8);
    this.toroPointLight.position.set(DYNASTY_PHYSICS.toroPosXScene, 1.15, DYNASTY_PHYSICS.toroPosZScene);

    stage.add(
      this.keyLight,
      this.hemiLight,
      this.rimLight,
      this.lanternLightL,
      this.lanternLightR,
      this.toroPointLight
    );
  }

  sync(sim: DynastyPhysicsSimulation, snap: DynastyTimelineSnapshot, elapsedSec: number): void {
    const dimMult = 1 - snap.outroDim * 0.62;
    const lGlow = snap.avgLanternGlow;

    // 1. Quiet opening ember pulse
    const emberW = DYNASTY_FREQUENCIES_HZ.emberBreatheHz * Math.PI * 2;
    const emberBreath = 0.8 + 0.2 * Math.sin(elapsedSec * emberW);
    this.emberMat.opacity = snap.emberAlpha * emberBreath;
    this.emberOrb.visible = snap.emberAlpha > 0.008;

    // 2. Sync stone lantern (tōrō) warm flicker (< 3 Hz) to BOTH firebox emissive AND point light in same frame!
    const fA = Math.sin(elapsedSec * DYNASTY_FREQUENCIES_HZ.toroFlickerAHz * Math.PI * 2);
    const fB = Math.cos(elapsedSec * DYNASTY_FREQUENCIES_HZ.toroFlickerBHz * Math.PI * 2);
    const flicker = 0.90 + 0.07 * fA + 0.05 * fB;
    const toroLevel = snap.toroGlow * flicker * dimMult;
    this.toroPointLight.intensity = 2.6 * toroLevel;
    this.toroCoreMat.opacity = Math.min(1, 0.12 + toroLevel * 0.92);

    // 3. Shared lighting responds in lockstep with lantern ignition & outro dimming
    this.keyLight.intensity = (0.18 + lGlow * 2.25) * dimMult;
    this.hemiLight.intensity = (0.28 + lGlow * 0.42) * dimMult;
    this.rimLight.intensity = (0.20 + lGlow * 1.25 + snap.dragonCurlAlpha * 0.55) * dimMult;
    this.lanternLightL.intensity = 2.6 * (snap.lanternGlows[0] ?? lGlow) * dimMult;
    this.lanternLightR.intensity =
      2.4 * (snap.lanternGlows[Math.max(0, snap.lanternGlows.length - 1)] ?? lGlow) * dimMult;

    // 4. Sliding lacquer tray + dynamic dual contact shadows
    this.trayGroup.position.set(sim.trayX, 0, sim.trayZ);
    this.trayWideShadow.position.set(sim.trayX + 0.10, 0.002, sim.trayZ + 0.10);
    this.trayTightShadow.position.set(sim.trayX + 0.03, 0.004, sim.trayZ + 0.03);

    // 5. Steamer lid weighted clearing arc relative to tray floor
    this.lidGroup.position.set(sim.lidX, sim.lidY, sim.lidZ);
    this.lidGroup.rotation.set(sim.lidTiltX, sim.lidYaw, sim.lidTiltZ);
    const lidScale = THREE.MathUtils.lerp(1.0, 0.86, sim.lidProgress);
    this.lidGroup.scale.setScalar(lidScale);
    this.lidShadowMesh.position.set(sim.lidX + 0.02, 0.004, sim.lidZ + 0.02);
    this.lidShadowMesh.visible = sim.lidY < 0.72;

    // 6. Hanging Verlet red silk lanterns + cords
    const glows = this.lanternGlowAttr.array as Float32Array;
    const cordArr = this.lanternCordPosAttr.array as Float32Array;
    let cIdx = 0;
    for (let i = 0; i < sim.lanterns.length; i++) {
      const L = sim.lanterns[i];
      _pos.set(L.bobX, L.bobY - 0.34 * L.scale, L.bobZ);
      _euler.set(L.tiltX, L.yaw, L.tiltZ);
      _quat.setFromEuler(_euler);
      _scale.setScalar(L.scale);
      _mat4.compose(_pos, _quat, _scale);
      this.lanternBodyInst.setMatrixAt(i, _mat4);
      this.lanternTrimInst.setMatrixAt(i, _mat4);
      glows[i] = L.glow * flicker * dimMult;

      for (let s = 0; s < L.nodes.length - 1; s++) {
        const a = L.nodes[s];
        const b = L.nodes[s + 1];
        cordArr[cIdx++] = a.x;
        cordArr[cIdx++] = a.y;
        cordArr[cIdx++] = a.z;
        cordArr[cIdx++] = b.x;
        cordArr[cIdx++] = b.y;
        cordArr[cIdx++] = b.z;
      }
    }
    this.lanternBodyInst.instanceMatrix.needsUpdate = true;
    this.lanternTrimInst.instanceMatrix.needsUpdate = true;
    this.lanternGlowAttr.needsUpdate = true;
    this.lanternCordPosAttr.needsUpdate = true;

    // 7. Instanced cherry & plum petals
    for (let i = 0; i < this.petalCount; i++) {
      const pt = sim.petals[i];
      if (!pt.active) {
        _scale.setScalar(0.0001);
        _pos.set(0, -10, 0);
      } else {
        _pos.set(pt.x, pt.y, pt.z);
        _euler.set(pt.rotX, pt.rotY, pt.rotZ);
        _quat.setFromEuler(_euler);
        _scale.setScalar(pt.scale);
      }
      _mat4.compose(_pos, _quat, _scale);
      this.petalInst.setMatrixAt(i, _mat4);
    }
    this.petalInst.instanceMatrix.needsUpdate = true;

    // 8. Warm-tinted serpentine dragon-curl & ambient steam
    this.steamMat.uniforms.uTime.value = elapsedSec;
    this.steamMat.uniforms.uDim.value = snap.outroDim;
    const offsets = this.steamOffsetAttr.array as Float32Array;
    const scales = this.steamScaleAttr.array as Float32Array;
    const opacs = this.steamOpacAttr.array as Float32Array;
    const seeds = this.steamSeedAttr.array as Float32Array;
    const lives = this.steamLifeAttr.array as Float32Array;
    const rots = this.steamRotAttr.array as Float32Array;
    for (let i = 0; i < this.steamCount; i++) {
      const sp = sim.steamParticles[i];
      offsets[i * 3] = sp.x;
      offsets[i * 3 + 1] = sp.y;
      offsets[i * 3 + 2] = sp.z;
      scales[i] = sp.scale;
      opacs[i] = sp.active ? sp.opacity : 0;
      seeds[i] = sp.seed;
      lives[i] = sp.life;
      rots[i] = sp.rot;
    }
    this.steamOffsetAttr.needsUpdate = true;
    this.steamScaleAttr.needsUpdate = true;
    this.steamOpacAttr.needsUpdate = true;
    this.steamSeedAttr.needsUpdate = true;
    this.steamLifeAttr.needsUpdate = true;
    this.steamRotAttr.needsUpdate = true;
  }

  dispose(): void {
    this.texPack.dispose();
    this.momosTexPack.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}
