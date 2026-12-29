/**
 * Photorealistic Three.js scene rig for "Orchard Storm":
 * - Aspect-correct full-frame golden-hour citrus orchard bokeh photo backdrop
 *   (upper-left sun rays + 20 s idle sunset grade, seamless procedural fallback on frame 0)
 * - Weathered rustic golden-walnut oak plank table with bump & roughness maps
 * - Organic sculpted Nagpur mandarins with macro pitted oil-gland peel + 3D star calyx crown
 * - Thin 4.4 mm fresh-cut orange slices with glistening wet juice vesicles + bright peel rim
 * - Glossy veined citrus leaves + glistening amber juice droplets beside fruit & can
 * - Dual directional contact shadows (tight dark AO + softer cast shadow) on can, fruit,
 *   slices, and leaves — all obeying one unified upper-left sun direction.
 */
import * as THREE from 'three';
import {
  ORCHARD_CAN_BOTTOM_Y_SCENE,
  ORCHARD_CAN_RADIUS_M,
  ORCHARD_ORANGE_RADIUS_M,
  ORCHARD_PHYSICS,
  ORCHARD_TABLE_TOP_Y_M,
  ORCHARD_UNITS_PER_METER,
  orchardCanYMToSceneY,
  orchardMetersToScene,
  type OrchardTierSpec,
} from './config';
import type { OrchardPhysicsSimulation, OrchardTimelineSnapshot } from './simulation';
import {
  createJuiceSplashSheetTex,
  createOrchardLeafMaps,
  createOrchardPeelMaps,
  createOrchardShadowMap,
  createOrchardSliceMaps,
  createOrchardTableMaps,
  loadOrchardPhotoPack,
  type OrchardLeafMaps,
  type OrchardPeelMaps,
  type OrchardPhotoPack,
  type OrchardSliceMaps,
  type OrchardTableMaps,
} from './textures';

export interface OrchardSceneRigOptions {
  spec: OrchardTierSpec;
  isSoftwareGl: boolean;
  wordmarkTexture?: THREE.Texture | null;
  viewAspect?: number;
  onPhotoReady?: () => void;
}

const SKY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Always fill clip space behind all 3D geometry on every shot & aspect ratio
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSunsetWeight;
  uniform float uOrchardOpen;
  uniform float uViewAspect;
  uniform float uHasBackdrop;
  uniform sampler2D uBackdropTex;
  uniform float uHasWide;
  uniform float uWideMode;
  uniform float uWideZoom;
  uniform sampler2D uWideTex;
  uniform float uCloseMode;
  varying vec2 vUv;

  float hash1(float x) {
    return fract(sin(x * 127.1) * 43758.5453123);
  }

  vec2 coverUv(vec2 uv, float viewAspect, float texAspect) {
    vec2 outUv = uv - 0.5;
    if (viewAspect > texAspect) {
      outUv.y *= texAspect / viewAspect;
    } else {
      outUv.x *= viewAspect / texAspect;
    }
    return outUv + 0.5;
  }

  void main() {
    float y = vUv.y;

    // Warm crisp fallback orchard gradient (only visible briefly before photo loads)
    vec3 dayLow = vec3(0.24, 0.28, 0.12);
    vec3 dayMid = vec3(0.62, 0.54, 0.28);
    vec3 dayTop = vec3(0.95, 0.80, 0.48);
    vec3 skyDay = mix(dayLow, dayMid, smoothstep(0.08, 0.48, y));
    skyDay = mix(skyDay, dayTop, smoothstep(0.48, 0.98, y));

    vec3 col = skyDay;

    if (uWideMode > 0.5 && uHasWide > 0.5) {
      // Shot 1: full sunlit wide golden-hour orchard aisle with smooth dolly zoom push-in
      vec2 baseUv = coverUv(vUv, max(0.3, uViewAspect), 16.0 / 9.0);
      vec2 zoomUv = (baseUv - 0.5) / max(1.0, uWideZoom) + 0.5;
      zoomUv = clamp(zoomUv, vec2(0.002), vec2(0.998));
      col = texture2D(uWideTex, zoomUv).rgb * 0.96;

      // Subtle living golden sunbeam breath from upper-left canopy
      float sd = length((vUv - vec2(0.38, 0.88)) * vec2(1.1, 1.0));
      float rayGlow = exp(-sd * 2.8) * (0.12 + 0.03 * sin(uTime * 0.6));
      col += vec3(1.0, 0.82, 0.46) * rayGlow;
    } else if (uHasBackdrop > 0.5) {
      vec2 bgUv = coverUv(vUv, max(0.3, uViewAspect), 16.0 / 9.0);
      // Slight downward shift so lush glowing orange trees rise cleanly above table horizon
      bgUv.y = clamp((bgUv.y - 0.04) * 0.98 + 0.02, 0.002, 0.998);
      vec3 photo = texture2D(uBackdropTex, bgUv).rgb;

      // Keep rich golden-hour orchard foliage contrast while lowering distant haze subtly behind Hero can
      float distSoften = mix(0.06, 0.02, uOrchardOpen) + uCloseMode * 0.24;
      vec3 hazeCol = mix(vec3(0.76, 0.56, 0.26), vec3(0.32, 0.14, 0.10), uSunsetWeight);
      col = mix(photo * 0.90, hazeCol, distSoften);

      // Gentle upper-left atmospheric sun breath matching backdrop rays
      float d = length((vUv - vec2(0.14, 0.88)) * vec2(1.2, 1.0));
      float glow = exp(-d * 2.5) * (0.11 + uCloseMode * 0.09 + 0.02 * sin(uTime * 0.35));
      col += mix(vec3(1.0, 0.78, 0.40), vec3(1.0, 0.44, 0.16), uSunsetWeight) * glow;
    }

    // Smooth cohesive 20 s idle sunset grade
    vec3 duskTint = vec3(0.72, 0.44, 0.34);
    col = mix(col, col * duskTint, uSunsetWeight * 0.88);
    // Subtle dark vignette near upper corners so header nav stays ultra crisp
    float topBar = smoothstep(0.82, 1.0, y) * 0.24;
    col *= (1.0 - topBar);

    col += (hash1(gl_FragCoord.x * 12.9898 + gl_FragCoord.y * 78.233) - 0.5) * 0.005;
    gl_FragColor = vec4(max(vec3(0.015), col), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function smooth01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function buildMandarinGeometry(radius: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 36, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const theta = Math.atan2(nz, nx);
    // Natural oblate mandarin silhouette + subtle organic 5-lobe contour + smooth C1 polar dimple
    const lobe = 1.0 + 0.013 * Math.sin(theta * 5.0) * (1.0 - Math.abs(ny));
    const topDimple = Math.pow(smooth01(0.45, 1.0, ny), 2.4) * 0.075;
    const botDimple = Math.pow(smooth01(0.55, 1.0, -ny), 2.2) * 0.045;
    x *= lobe;
    z *= lobe;
    y = y * 0.905 - (topDimple - botDimple) * radius;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  // Average normals across the u=0 / u=1 UV wrap seam so no vertical shading crease appears
  const norm = geo.attributes.normal;
  const cols = 36 + 1;
  for (let row = 0; row <= 28; row++) {
    const i0 = row * cols;
    const i1 = row * cols + 36;
    const nx = norm.getX(i0) + norm.getX(i1);
    const ny = norm.getY(i0) + norm.getY(i1);
    const nz = norm.getZ(i0) + norm.getZ(i1);
    const l = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / l, ny / l, nz / l);
    norm.setXYZ(i1, nx / l, ny / l, nz / l);
  }
  norm.needsUpdate = true;
  return geo;
}

function buildCalyxGeometry(orangeRadius: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const petals = 5;
  const outerR = orangeRadius * 0.145;
  const innerR = orangeRadius * 0.062;
  for (let i = 0; i < petals * 2; i++) {
    const a = (i / (petals * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: orangeRadius * 0.028,
    bevelEnabled: true,
    bevelThickness: orangeRadius * 0.010,
    bevelSize: orangeRadius * 0.009,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const d = Math.hypot(px, pz) / Math.max(1e-4, outerR);
    pos.setY(i, py + d * d * orangeRadius * 0.02);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a photorealistic fresh-cut orange wheel with rounded beveled peel edges,
 * slight organic radial contour variation, planar UV-mapped top/bottom flesh faces
 * (material group 1), and wrapped peel outer edge (material group 0).
 */
function buildOrangeSliceGeometry(radius: number, thickness: number): THREE.BufferGeometry {
  const halfT = thickness * 0.5;
  const bevelH = thickness * 0.34;
  const bevelR = radius * 0.028;
  const radialSegs = 44;

  // Profile rings from bottom center edge -> bottom bevel -> mid rim -> top bevel -> top center
  const rimPts: Array<[number, number, boolean]> = [
    [radius - bevelR * 1.1, -halfT, false],
    [radius - bevelR * 0.2, -halfT + bevelH * 0.38, true],
    [radius, -halfT + bevelH, true],
    [radius + bevelR * 0.14, 0, true],
    [radius, halfT - bevelH, true],
    [radius - bevelR * 0.2, halfT - bevelH * 0.38, true],
    [radius - bevelR * 1.1, halfT, false],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const rimIndices: number[] = [];
  const capIndices: number[] = [];

  const ringStart: number[] = [];
  for (let p = 0; p < rimPts.length; p++) {
    const [pr, py] = rimPts[p];
    ringStart.push(positions.length / 3);
    const vRim = p / (rimPts.length - 1);
    for (let s = 0; s <= radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2;
      const organic = 1 + 0.012 * Math.sin(a * 5.0 + 0.4) + 0.006 * Math.sin(a * 9.0);
      const x = Math.cos(a) * pr * organic;
      const z = Math.sin(a) * pr * organic;
      positions.push(x, py, z);
      uvs.push(s / radialSegs, vRim);
    }
  }

  for (let p = 0; p < rimPts.length - 1; p++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = ringStart[p] + s;
      const b = a + 1;
      const c = ringStart[p + 1] + s;
      const d = c + 1;
      rimIndices.push(a, c, b, b, c, d);
    }
  }

  // Planar top & bottom flesh caps with crisp circular UV coordinates matching slice.png
  const topCapCenter = positions.length / 3;
  positions.push(0, halfT + thickness * 0.06, 0);
  uvs.push(0.5, 0.5);
  const topRingStart = positions.length / 3;
  const capR = radius - bevelR * 1.02;
  for (let s = 0; s <= radialSegs; s++) {
    const a = (s / radialSegs) * Math.PI * 2;
    const organic = 1 + 0.012 * Math.sin(a * 5.0 + 0.4) + 0.006 * Math.sin(a * 9.0);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    positions.push(ca * capR * organic, halfT, sa * capR * organic);
    uvs.push(0.5 + ca * 0.495, 0.5 + sa * 0.495);
  }
  for (let s = 0; s < radialSegs; s++) {
    capIndices.push(topCapCenter, topRingStart + s + 1, topRingStart + s);
  }

  const botCapCenter = positions.length / 3;
  positions.push(0, -halfT, 0);
  uvs.push(0.5, 0.5);
  const botRingStart = positions.length / 3;
  for (let s = 0; s <= radialSegs; s++) {
    const a = (s / radialSegs) * Math.PI * 2;
    const organic = 1 + 0.012 * Math.sin(a * 5.0 + 0.4) + 0.006 * Math.sin(a * 9.0);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    positions.push(ca * capR * organic, -halfT, sa * capR * organic);
    uvs.push(0.5 + ca * 0.495, 0.5 + sa * 0.495);
  }
  for (let s = 0; s < radialSegs; s++) {
    capIndices.push(botCapCenter, botRingStart + s, botRingStart + s + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const combined = [...rimIndices, ...capIndices];
  geo.setIndex(combined);
  geo.addGroup(0, rimIndices.length, 0); // Group 0: rounded peel rim
  geo.addGroup(rimIndices.length, capIndices.length, 1); // Group 1: wet planar flesh caps
  geo.computeVertexNormals();
  return geo;
}

const _dummy = new THREE.Object3D();
const _calyxOffset = new THREE.Vector3();
const _velDir = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _stretchQuat = new THREE.Quaternion();
const _eulerQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _tmpCol = new THREE.Color();

export class OrchardSceneRig {
  readonly root = new THREE.Group();
  private spec: OrchardTierSpec;
  private readonly isSoftwareGl: boolean;
  private readonly onPhotoReady?: () => void;

  private readonly peelMaps: OrchardPeelMaps;
  private readonly sliceMaps: OrchardSliceMaps;
  private readonly tableMaps: OrchardTableMaps;
  private readonly leafMaps: OrchardLeafMaps;
  private readonly photoPack: OrchardPhotoPack;
  private readonly splashSheetTex: THREE.CanvasTexture;
  private readonly shadowTex: THREE.CanvasTexture;

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly skyMesh: THREE.Mesh;
  private readonly wordmarkMesh: THREE.Mesh | null = null;
  private readonly wordmarkMat: THREE.MeshBasicMaterial | null = null;

  // Unified Lighting Plan (matches upper-left sun rays in backdrop.jpg)
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly bounceLight: THREE.PointLight;

  // Zone 1: Wide Real Orchard (Shot 1 renders pure photorealistic orchard_wide.jpg with dolly push-in)
  private readonly orchardGroup = new THREE.Group();

  // Zone 2: Close Branch & Snapping Hero Orange (Shot 2)
  private readonly branchGroup = new THREE.Group();
  private readonly branchOrangeMesh: THREE.Mesh;
  private readonly branchOrangeMat: THREE.MeshPhysicalMaterial;
  private readonly branchLeafMat: THREE.MeshPhysicalMaterial;
  private branchBarkMat!: THREE.MeshStandardMaterial;
  private readonly branchStemPivot = new THREE.Group();

  // Zone 3: Tabletop Product Stage (Shots 3–9 + Hero Loop)
  private readonly stageGroup = new THREE.Group();
  private readonly tableMat: THREE.MeshPhysicalMaterial;
  private readonly canTightShadow: THREE.Mesh;
  private readonly canSoftShadow: THREE.Mesh;
  private readonly tableDropsMesh: THREE.InstancedMesh;

  // Instanced physics layers
  private stormOrangeMesh: THREE.InstancedMesh;
  private stormOrangeMat: THREE.MeshPhysicalMaterial;
  private orangeCalyxMesh: THREE.InstancedMesh;
  private orangeLeafMesh: THREE.InstancedMesh;
  private leafMat: THREE.MeshPhysicalMaterial;
  private leafShadowMesh: THREE.InstancedMesh;
  private wedgeMesh: THREE.InstancedMesh;
  private wedgeMat: THREE.MeshPhysicalMaterial;
  private wedgeSideMat: THREE.MeshPhysicalMaterial;
  private wedgeShadowMesh: THREE.InstancedMesh;
  private orangeAoMesh: THREE.InstancedMesh;
  private orangeShadowMesh: THREE.InstancedMesh;
  private splashDropMesh: THREE.InstancedMesh;
  private splashDropMat: THREE.MeshPhysicalMaterial;
  private splashSheetGroup = new THREE.Group();
  private splashSheetMeshes: THREE.Mesh[] = [];
  private splashSheetMat: THREE.MeshBasicMaterial;
  private condensationMesh: THREE.InstancedMesh;
  private condensationMat: THREE.MeshPhysicalMaterial;

  private readonly peelRScene: number;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(options: OrchardSceneRigOptions) {
    this.spec = options.spec;
    this.isSoftwareGl = options.isSoftwareGl;
    this.onPhotoReady = options.onPhotoReady;
    this.peelRScene = orchardMetersToScene(ORCHARD_ORANGE_RADIUS_M);

    const texSz = this.spec.textureSize;
    this.peelMaps = createOrchardPeelMaps(256);
    this.sliceMaps = createOrchardSliceMaps(texSz);
    this.tableMaps = createOrchardTableMaps(texSz);
    this.tableMaps.map.repeat.set(1.45, 1.15);
    this.tableMaps.bumpMap.repeat.set(1.45, 1.15);
    this.tableMaps.roughnessMap.repeat.set(1.45, 1.15);
    this.leafMaps = createOrchardLeafMaps(256);
    this.splashSheetTex = createJuiceSplashSheetTex(256);
    this.shadowTex = createOrchardShadowMap(256);

    // 1. Full-viewport Golden-Hour Orchard Bokeh Backdrop
    const skyGeo = new THREE.PlaneGeometry(2, 2);
    this.disposables.push(skyGeo);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunsetWeight: { value: 0 },
        uOrchardOpen: { value: 1 },
        uViewAspect: { value: Math.max(0.4, options.viewAspect ?? 16 / 9) },
        uHasBackdrop: { value: 0 },
        uBackdropTex: { value: null },
        uHasWide: { value: 0 },
        uWideMode: { value: 1 },
        uWideZoom: { value: 1 },
        uWideTex: { value: null },
        uCloseMode: { value: 0 },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      depthWrite: false,
      depthTest: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -20;
    this.root.add(this.skyMesh);

    // Subtle background CAMPA wordmark kept faint behind the real sunlit orchard
    if (options.wordmarkTexture) {
      const wmGeo = new THREE.PlaneGeometry(11.4, 3.8);
      this.disposables.push(wmGeo);
      this.wordmarkMat = new THREE.MeshBasicMaterial({
        map: options.wordmarkTexture,
        transparent: true,
        opacity: 0.03,
        depthWrite: false,
      });
      this.wordmarkMesh = new THREE.Mesh(wmGeo, this.wordmarkMat);
      this.wordmarkMesh.position.set(0, 0.35, -5.2);
      this.root.add(this.wordmarkMesh);
    }

    // 2. Unified Lighting Plan matching upper-left sun rays in backdrop.jpg
    this.sunLight = new THREE.DirectionalLight(0xffdca6, 2.85);
    this.sunLight.position.set(-0.72 * 14, 0.54 * 14, 0.44 * 14);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1.0;
    this.sunLight.shadow.camera.far = 28;
    this.sunLight.shadow.camera.left = -4.5;
    this.sunLight.shadow.camera.right = 4.5;
    this.sunLight.shadow.camera.top = 4.5;
    this.sunLight.shadow.camera.bottom = -4.5;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.015;
    this.root.add(this.sunLight);
    this.root.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0xffe6bc, 0x3b3522, 0.92);
    this.root.add(this.hemiLight);

    // Subtle warm citrus bounce fill centered gently toward the can (clear of right-hand oranges)
    this.bounceLight = new THREE.PointLight(0xff942e, 0.72, 4.5, 2.0);
    this.bounceLight.position.set(0.35, -0.35, 1.85);
    this.root.add(this.bounceLight);

    // 3. Build Zone 1: Wide Orchard Rows (Shots 1 & 2)
    this.buildOrchardWorld();

    // 4. Build Zone 2: Close Citrus Branch & Hero Falling Orange (Shot 2)
    const branchBuilt = this.buildCloseBranch();
    this.branchOrangeMesh = branchBuilt.orange;
    this.branchOrangeMat = branchBuilt.orangeMat;
    this.branchLeafMat = branchBuilt.leafMat;

    // 5. Build Zone 3: Weathered Oak Tabletop & Contact Shadows
    const stageBuilt = this.buildTableStage();
    this.tableMat = stageBuilt.tableMat;
    this.canTightShadow = stageBuilt.tight;
    this.canSoftShadow = stageBuilt.soft;
    this.tableDropsMesh = stageBuilt.tableDrops;

    // 6. Sculpted Nagpur Mandarins + 3D woody calyx crowns
    const orangeGeo = buildMandarinGeometry(this.peelRScene);
    this.disposables.push(orangeGeo);

    this.stormOrangeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.peelMaps.map,
      bumpMap: this.peelMaps.bumpMap,
      bumpScale: 0.072,
      roughnessMap: this.peelMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0,
      clearcoat: 0.06,
      clearcoatRoughness: 0.58,
      envMapIntensity: 0.56,
    });
    this.stormOrangeMesh = new THREE.InstancedMesh(
      orangeGeo,
      this.stormOrangeMat,
      this.spec.stormOrangeCount
    );
    this.stormOrangeMesh.castShadow = !this.isSoftwareGl;
    this.stormOrangeMesh.receiveShadow = !this.isSoftwareGl;
    this.stormOrangeMesh.frustumCulled = false;
    this.stageGroup.add(this.stormOrangeMesh);

    // Per-instance natural ripe citrus hue variation (no uniform neon plastic spheres)
    for (let i = 0; i < this.spec.stormOrangeCount; i++) {
      const v = (i * 0.6180339) % 1;
      _tmpCol.setRGB(
        0.92 + v * 0.10,
        0.82 + (1 - v) * 0.16,
        0.74 + v * 0.14
      );
      this.stormOrangeMesh.setColorAt(i, _tmpCol);
    }
    if (this.stormOrangeMesh.instanceColor) {
      this.stormOrangeMesh.instanceColor.needsUpdate = true;
    }

    const calyxGeo = buildCalyxGeometry(this.peelRScene);
    const calyxMat = new THREE.MeshStandardMaterial({
      color: 0x3d4422,
      roughness: 0.88,
      metalness: 0,
    });
    this.disposables.push(calyxGeo, calyxMat);
    this.orangeCalyxMesh = new THREE.InstancedMesh(
      calyxGeo,
      calyxMat,
      this.spec.stormOrangeCount
    );
    this.orangeCalyxMesh.frustumCulled = false;
    this.stageGroup.add(this.orangeCalyxMesh);

    // Leaf geometry (naturally cupped upward blade resting flat on wood)
    const leafGeo = new THREE.PlaneGeometry(
      orchardMetersToScene(0.044),
      orchardMetersToScene(0.088),
      4,
      6
    );
    const lPos = leafGeo.attributes.position;
    for (let i = 0; i < lPos.count; i++) {
      const lx = lPos.getX(i);
      const ly = lPos.getY(i);
      const zCurve = 0.036 * Math.abs(lx) + 0.014 * (ly * ly);
      lPos.setZ(i, zCurve);
    }
    leafGeo.computeVertexNormals();
    this.disposables.push(leafGeo);

    this.leafMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbe0be,
      map: this.leafMaps.map,
      bumpMap: this.leafMaps.bumpMap,
      bumpScale: 0.048,
      roughness: 0.64,
      metalness: 0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.42,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      envMapIntensity: 0.22,
    });
    this.orangeLeafMesh = new THREE.InstancedMesh(
      leafGeo,
      this.leafMat,
      this.spec.leafCount
    );
    this.orangeLeafMesh.castShadow = !this.isSoftwareGl;
    this.orangeLeafMesh.frustumCulled = false;
    this.stageGroup.add(this.orangeLeafMesh);

    for (let i = 0; i < this.spec.leafCount; i++) {
      const tint = (i * 0.37) % 1;
      _tmpCol.setRGB(
        0.74 + tint * 0.22,
        0.84 + tint * 0.16,
        0.68 + (1 - tint) * 0.18
      );
      this.orangeLeafMesh.setColorAt(i, _tmpCol);
    }
    if (this.orangeLeafMesh.instanceColor) {
      this.orangeLeafMesh.instanceColor.needsUpdate = true;
    }

    // Soft leaf contact shadow discs
    const shGeo = new THREE.PlaneGeometry(1, 1);
    shGeo.rotateX(-Math.PI / 2);
    this.disposables.push(shGeo);

    const leafShMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.disposables.push(leafShMat);
    this.leafShadowMesh = new THREE.InstancedMesh(shGeo, leafShMat, this.spec.leafCount);
    this.leafShadowMesh.frustumCulled = false;
    this.stageGroup.add(this.leafShadowMesh);

    // Organic Beveled Fresh-Cut Orange Wheels (4.2 mm thick, rounded peel lip + wet sparkling pulp)
    const sliceRScene = orchardMetersToScene(0.0258);
    const sliceGeo = buildOrangeSliceGeometry(
      sliceRScene,
      orchardMetersToScene(0.0042)
    );
    this.disposables.push(sliceGeo);

    // Low grazing-Fresnel settings prevent overhead sky reflection from washing out real orange pulp
    this.wedgeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.sliceMaps.map,
      bumpMap: this.sliceMaps.bumpMap,
      bumpScale: 0.072,
      roughness: 0.88,
      metalness: 0,
      clearcoat: 0.06,
      clearcoatRoughness: 0.36,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
      envMapIntensity: 0.10,
    });
    this.wedgeSideMat = new THREE.MeshPhysicalMaterial({
      color: 0xf0d6b8,
      map: this.peelMaps.map,
      bumpMap: this.peelMaps.bumpMap,
      bumpScale: 0.055,
      roughnessMap: this.peelMaps.roughnessMap,
      roughness: 0.96,
      metalness: 0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.48,
      envMapIntensity: 0.28,
    });
    // Group 0 = rounded outer peel rim, Group 1 = planar wet citrus flesh caps
    this.wedgeMesh = new THREE.InstancedMesh(
      sliceGeo,
      [this.wedgeSideMat, this.wedgeMat],
      this.spec.segmentCount
    );
    this.wedgeMesh.castShadow = !this.isSoftwareGl;
    this.wedgeMesh.receiveShadow = !this.isSoftwareGl;
    this.wedgeMesh.frustumCulled = false;
    this.stageGroup.add(this.wedgeMesh);

    // Tight dark contact shadows hugging every resting orange wheel rim
    const wedgeShMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.disposables.push(wedgeShMat);
    this.wedgeShadowMesh = new THREE.InstancedMesh(
      shGeo,
      wedgeShMat,
      this.spec.segmentCount
    );
    this.wedgeShadowMesh.frustumCulled = false;
    this.stageGroup.add(this.wedgeShadowMesh);

    // Dual Contact Shadows under Oranges: tight dark AO + softer directional cast shadow
    const aoMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    this.disposables.push(aoMat);
    this.orangeAoMesh = new THREE.InstancedMesh(
      shGeo,
      aoMat,
      this.spec.stormOrangeCount
    );
    this.orangeAoMesh.frustumCulled = false;
    this.stageGroup.add(this.orangeAoMesh);

    const castShMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    this.disposables.push(castShMat);
    this.orangeShadowMesh = new THREE.InstancedMesh(
      shGeo,
      castShMat,
      this.spec.stormOrangeCount
    );
    this.orangeShadowMesh.frustumCulled = false;
    this.stageGroup.add(this.orangeShadowMesh);

    // Ballistic Juice Splash Droplets
    const dropGeo = new THREE.SphereGeometry(1, 10, 8);
    this.disposables.push(dropGeo);
    this.splashDropMat = new THREE.MeshPhysicalMaterial({
      color: 0xff9018,
      emissive: 0x5c2200,
      emissiveIntensity: 0.28,
      roughness: 0.05,
      metalness: 0,
      transmission: 0.62,
      ior: 1.34,
      clearcoat: 1.0,
      envMapIntensity: 1.4,
    });
    this.splashDropMesh = new THREE.InstancedMesh(
      dropGeo,
      this.splashDropMat,
      this.spec.splashDropCount
    );
    this.splashDropMesh.frustumCulled = false;
    this.stageGroup.add(this.splashDropMesh);

    // Breaking Thin Radial Splash Sheets (silhouette ring around can core in Shot 7)
    const sheetGeo = new THREE.PlaneGeometry(2.85, 3.6, 5, 5);
    sheetGeo.translate(0, 1.8, 0);
    const sPos = sheetGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const sy = sPos.getY(i);
      const sx = sPos.getX(i);
      sPos.setZ(i, Math.pow(Math.max(0, sy / 3.6), 1.6) * 0.72 - Math.abs(sx) * 0.14);
    }
    sheetGeo.computeVertexNormals();
    this.disposables.push(sheetGeo);

    this.splashSheetMat = new THREE.MeshBasicMaterial({
      map: this.splashSheetTex,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < this.spec.splashSheetCount; i++) {
      const m = new THREE.Mesh(sheetGeo, this.splashSheetMat);
      m.visible = false;
      this.splashSheetMeshes.push(m);
      this.splashSheetGroup.add(m);
    }
    this.stageGroup.add(this.splashSheetGroup);

    // Live Growing Condensation Droplets on the chilled Campa Orange Can
    const condGeo = new THREE.SphereGeometry(1, 8, 8);
    condGeo.scale(1, 1.25, 0.56);
    this.disposables.push(condGeo);
    this.condensationMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1.0,
      ior: 1.333,
      transparent: true,
      opacity: 0.74,
      envMapIntensity: 1.55,
    });
    this.condensationMesh = new THREE.InstancedMesh(
      condGeo,
      this.condensationMat,
      this.spec.condensationDropCount
    );
    this.condensationMesh.frustumCulled = false;
    this.stageGroup.add(this.condensationMesh);

    // 7. Stream in photorealistic macro textures from /assets/orchard/ asynchronously
    this.photoPack = loadOrchardPhotoPack((pack) => {
      this.applyLoadedPhotos(pack);
      this.onPhotoReady?.();
    });
  }

  private applyLoadedPhotos(pack: OrchardPhotoPack): void {
    if (pack.orchardWide) {
      this.skyMat.uniforms.uWideTex.value = pack.orchardWide;
      this.skyMat.uniforms.uHasWide.value = 1.0;
    }
    if (pack.backdrop) {
      this.skyMat.uniforms.uBackdropTex.value = pack.backdrop;
      this.skyMat.uniforms.uHasBackdrop.value = 1.0;
    }
    if (pack.peel) {
      this.stormOrangeMat.map = pack.peel;
      this.branchOrangeMat.map = pack.peel;
      this.wedgeSideMat.map = pack.peel;
      this.stormOrangeMat.needsUpdate = true;
      this.branchOrangeMat.needsUpdate = true;
      this.wedgeSideMat.needsUpdate = true;
    }
    if (pack.peelBump) {
      this.stormOrangeMat.bumpMap = pack.peelBump;
      this.branchOrangeMat.bumpMap = pack.peelBump;
      this.wedgeSideMat.bumpMap = pack.peelBump;
      this.stormOrangeMat.needsUpdate = true;
      this.branchOrangeMat.needsUpdate = true;
      this.wedgeSideMat.needsUpdate = true;
    }
    if (pack.peelRough) {
      this.stormOrangeMat.roughnessMap = pack.peelRough;
      this.branchOrangeMat.roughnessMap = pack.peelRough;
      this.wedgeSideMat.roughnessMap = pack.peelRough;
      this.stormOrangeMat.needsUpdate = true;
      this.branchOrangeMat.needsUpdate = true;
      this.wedgeSideMat.needsUpdate = true;
    }
    if (pack.slice) {
      this.wedgeMat.map = pack.slice;
      this.wedgeMat.emissiveMap = pack.slice;
      this.wedgeMat.needsUpdate = true;
    }
    if (pack.sliceBump) {
      this.wedgeMat.bumpMap = pack.sliceBump;
      this.wedgeMat.needsUpdate = true;
    }
    if (pack.sliceRough) {
      this.wedgeMat.roughnessMap = pack.sliceRough;
      this.wedgeMat.roughness = 1.0;
      this.wedgeMat.needsUpdate = true;
    }
    if (pack.bark) {
      this.branchBarkMat.map = pack.bark;
      this.branchBarkMat.needsUpdate = true;
    }
    if (pack.barkBump) {
      this.branchBarkMat.bumpMap = pack.barkBump;
      this.branchBarkMat.needsUpdate = true;
    }
    if (pack.barkRough) {
      this.branchBarkMat.roughnessMap = pack.barkRough;
      this.branchBarkMat.roughness = 1.0;
      this.branchBarkMat.needsUpdate = true;
    }
    if (pack.table) {
      this.tableMat.map = pack.table;
      this.tableMat.needsUpdate = true;
    }
    if (pack.tableBump) {
      this.tableMat.bumpMap = pack.tableBump;
      this.tableMat.needsUpdate = true;
    }
    if (pack.tableRough) {
      this.tableMat.roughnessMap = pack.tableRough;
      this.tableMat.needsUpdate = true;
    }
    if (pack.leaf) {
      this.leafMat.map = pack.leaf;
      this.branchLeafMat.map = pack.leaf;
      this.leafMat.needsUpdate = true;
      this.branchLeafMat.needsUpdate = true;
    }
    if (pack.leafBump) {
      this.leafMat.bumpMap = pack.leafBump;
      this.branchLeafMat.bumpMap = pack.leafBump;
      this.leafMat.needsUpdate = true;
      this.branchLeafMat.needsUpdate = true;
    }
  }

  setViewAspect(aspect: number): void {
    this.skyMat.uniforms.uViewAspect.value = Math.max(0.4, aspect);
  }

  private buildOrchardWorld(): void {
    // Shot 1 relies cleanly on the full-frame photorealistic golden-hour orchard aisle
    // (orchard_wide.jpg) with smooth dolly push-in & living upper-left sunbeam glow—no
    // floating cutout cards or low-poly spheres.
    this.root.add(this.orchardGroup);
  }

  private buildCloseBranch(): {
    orange: THREE.Mesh;
    orangeMat: THREE.MeshPhysicalMaterial;
    leafMat: THREE.MeshPhysicalMaterial;
  } {
    // Organic tapering S-curved citrus limb extending cleanly past right edge and tapering
    // into a fine twig on the far left (no floating cut-off dowel end).
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.2, 1.08, -0.22),
      new THREE.Vector3(1.15, 0.88, -0.10),
      new THREE.Vector3(0.45, 0.74, -0.04),
      new THREE.Vector3(0.0, 0.65, 0.0),
      new THREE.Vector3(-0.58, 0.61, 0.04),
      new THREE.Vector3(-1.25, 0.70, 0.08),
      new THREE.Vector3(-1.85, 0.76, 0.12),
    ]);
    const segs = 36;
    const radSegs = 12;
    const branchGeo = new THREE.TubeGeometry(curve, segs, 1.0, radSegs, false);
    const bPos = branchGeo.attributes.position;
    const center = new THREE.Vector3();
    const offset = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      curve.getPointAt(t, center);
      // Taper naturally from sturdy right limb (0.058) to slender left shoot (0.011)
      const baseR = 0.058 * (1 - t) + 0.011 * t;
      const knot = 1 + 0.14 * Math.sin(t * 22.0) * (1 - t * 0.6);
      const r = baseR * knot;
      for (let j = 0; j <= radSegs; j++) {
        const idx = i * (radSegs + 1) + j;
        offset.set(bPos.getX(idx) - center.x, bPos.getY(idx) - center.y, bPos.getZ(idx) - center.z);
        offset.multiplyScalar(r);
        bPos.setXYZ(idx, center.x + offset.x, center.y + offset.y, center.z + offset.z);
      }
    }
    branchGeo.computeVertexNormals();
    this.branchBarkMat = new THREE.MeshStandardMaterial({
      color: 0xd4ccb8,
      bumpScale: 0.055,
      roughness: 0.94,
      metalness: 0,
    });
    this.disposables.push(branchGeo, this.branchBarkMat);
    const branchMesh = new THREE.Mesh(branchGeo, this.branchBarkMat);
    this.branchGroup.add(branchMesh);

    // Secondary forked woody citrus twig angling upward from main bough for organic silhouette
    const twigCurve = new THREE.CatmullRomCurve3([
      curve.getPointAt(0.40),
      new THREE.Vector3(0.18, 0.86, -0.06),
      new THREE.Vector3(-0.08, 1.04, -0.08),
      new THREE.Vector3(-0.34, 1.15, -0.05),
    ]);
    const tSegs = 18;
    const tRadSegs = 8;
    const twigGeo = new THREE.TubeGeometry(twigCurve, tSegs, 1.0, tRadSegs, false);
    const tPos = twigGeo.attributes.position;
    for (let i = 0; i <= tSegs; i++) {
      const t = i / tSegs;
      twigCurve.getPointAt(t, center);
      const r = 0.022 * (1 - t) + 0.006 * t;
      for (let j = 0; j <= tRadSegs; j++) {
        const idx = i * (tRadSegs + 1) + j;
        offset.set(tPos.getX(idx) - center.x, tPos.getY(idx) - center.y, tPos.getZ(idx) - center.z);
        offset.multiplyScalar(r);
        tPos.setXYZ(idx, center.x + offset.x, center.y + offset.y, center.z + offset.z);
      }
    }
    twigGeo.computeVertexNormals();
    this.disposables.push(twigGeo);
    this.branchGroup.add(new THREE.Mesh(twigGeo, this.branchBarkMat));

    // Anchor leaf geometry at its petiole stem base (y = 0) pointing outward (+Y)
    // so every single leaf attaches seamlessly to a woody petiole rooted on the branch!
    const leafGeo = new THREE.PlaneGeometry(0.24, 0.44, 4, 6);
    const lp = leafGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const lx = lp.getX(i);
      const ly = lp.getY(i) + 0.22; // shift base to 0
      const arch = -0.085 * (ly / 0.44) * (ly / 0.44);
      const cup = 0.048 * Math.abs(lx) / 0.12;
      lp.setY(i, ly);
      lp.setZ(i, arch + cup);
    }
    leafGeo.computeVertexNormals();
    const bLeafMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.leafMaps.map,
      bumpMap: this.leafMaps.bumpMap,
      bumpScale: 0.042,
      roughness: 0.30,
      clearcoat: 0.38,
      clearcoatRoughness: 0.26,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      envMapIntensity: 0.9,
    });
    const petioleGeo = new THREE.CylinderGeometry(0.006, 0.010, 0.055, 6);
    petioleGeo.translate(0, 0.025, 0);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f5422, roughness: 0.78 });
    this.disposables.push(leafGeo, bLeafMat, petioleGeo, stemMat);

    // Every leaf mounts directly onto a curve parameter point via a visible petiole stem
    const branchLeaves: Array<{ onTwig: boolean; t: number; rx: number; ry: number; rz: number; s: number }> = [
      { onTwig: false, t: 0.58, rx: 0.25, ry: 0.35, rz: 1.95, s: 1.02 },
      { onTwig: false, t: 0.42, rx: 0.20, ry: -0.35, rz: -2.05, s: 1.06 },
      { onTwig: false, t: 0.30, rx: -0.15, ry: -0.25, rz: -1.35, s: 0.96 },
      { onTwig: true, t: 0.45, rx: 0.18, ry: 0.20, rz: 0.85, s: 0.92 },
      { onTwig: true, t: 0.82, rx: 0.28, ry: -0.18, rz: 0.45, s: 0.82 },
    ];
    for (const def of branchLeaves) {
      const node = new THREE.Group();
      const pt = (def.onTwig ? twigCurve : curve).getPointAt(def.t);
      node.position.copy(pt);
      node.rotation.set(def.rx, def.ry, def.rz);

      const petiole = new THREE.Mesh(petioleGeo, stemMat);
      const blade = new THREE.Mesh(leafGeo, bLeafMat);
      blade.position.set(0, 0.045, 0);
      blade.scale.setScalar(def.s);
      node.add(petiole, blade);
      this.branchGroup.add(node);
    }

    // Organic curved woody pedicel connecting branch underside cleanly into orange's calyx crown
    const pedicelCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0, 0),
      new THREE.Vector3(0.012, -0.055, 0.008),
      new THREE.Vector3(0, -0.13, 0),
    ]);
    const stemGeo = new THREE.TubeGeometry(pedicelCurve, 8, 0.014, 8, false);
    this.disposables.push(stemGeo);
    const stem = new THREE.Mesh(stemGeo, stemMat);
    this.branchStemPivot.position.set(0, 0.65, 0);
    this.branchStemPivot.add(stem);
    this.branchGroup.add(this.branchStemPivot);

    // Macro sculpted Hero Orange + 3D star calyx crown (Shot 2 close-up)
    const oGeo = buildMandarinGeometry(0.245);
    const oMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.peelMaps.map,
      bumpMap: this.peelMaps.bumpMap,
      bumpScale: 0.072,
      roughnessMap: this.peelMaps.roughnessMap,
      roughness: 1.0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.54,
      envMapIntensity: 0.62,
    });
    const heroCalyxGeo = buildCalyxGeometry(0.245);
    const heroCalyxMat = new THREE.MeshStandardMaterial({
      color: 0x3d4422,
      roughness: 0.88,
      metalness: 0,
    });
    this.disposables.push(oGeo, oMat, heroCalyxGeo, heroCalyxMat);
    const heroOrange = new THREE.Mesh(oGeo, oMat);
    const heroCalyx = new THREE.Mesh(heroCalyxGeo, heroCalyxMat);
    heroCalyx.position.set(0, 0.245 * 0.81, 0);
    heroOrange.add(heroCalyx);
    heroOrange.position.set(0, 0.36, 0);
    this.branchGroup.add(heroOrange);

    this.root.add(this.branchGroup);
    return { orange: heroOrange, orangeMat: oMat, leafMat: bLeafMat };
  }

  private buildTableStage(): {
    tableMat: THREE.MeshPhysicalMaterial;
    tight: THREE.Mesh;
    soft: THREE.Mesh;
    tableDrops: THREE.InstancedMesh;
  } {
    // Weathered rustic golden-walnut oak table extending seamlessly past bottom edge on desktop & mobile
    const tableGeo = new THREE.BoxGeometry(22, 0.24, 18.2);
    const tableMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.tableMaps.map,
      bumpMap: this.tableMaps.bumpMap,
      bumpScale: 0.045,
      roughnessMap: this.tableMaps.roughnessMap,
      roughness: 0.88,
      metalness: 0.0,
      clearcoat: 0.06,
      clearcoatRoughness: 0.60,
      envMapIntensity: 0.66,
    });
    this.disposables.push(tableGeo, tableMat);
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.set(0, ORCHARD_CAN_BOTTOM_Y_SCENE - 0.12 - 0.01, 1.3);
    tableMesh.receiveShadow = !this.isSoftwareGl;
    this.stageGroup.add(tableMesh);

    // Dual directional contact shadows directly beneath the Campa Orange can
    const shadowPlaneGeo = new THREE.PlaneGeometry(1, 1);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    this.disposables.push(shadowPlaneGeo);

    const tightMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    const tight = new THREE.Mesh(shadowPlaneGeo, tightMat);
    tight.position.set(0.04, ORCHARD_CAN_BOTTOM_Y_SCENE - 0.002, -0.02);
    tight.scale.set(1.28, 1, 1.24);
    this.stageGroup.add(tight);

    const softMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.50,
      depthWrite: false,
    });
    // Cast away from upper-left sun (-X, +Z -> shadow falls +X, -Z)
    const soft = new THREE.Mesh(shadowPlaneGeo, softMat);
    soft.position.set(0.92, ORCHARD_CAN_BOTTOM_Y_SCENE - 0.005, -0.42);
    soft.scale.set(3.35, 1, 2.25);
    this.stageGroup.add(soft);

    // Glistening translucent amber citrus juice droplets positioned cleanly outside slices & fruit
    const beadCount = 20;
    const beadGeo = new THREE.SphereGeometry(1, 12, 10);
    beadGeo.scale(1, 0.48, 1);
    const beadMat = new THREE.MeshPhysicalMaterial({
      color: 0xffa824,
      roughness: 0.02,
      metalness: 0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.34,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 1.85,
    });
    this.disposables.push(beadGeo, beadMat);
    const tableDrops = new THREE.InstancedMesh(beadGeo, beadMat, beadCount);
    const dropSpecs: Array<[number, number, number]> = [
      [-1.12, 1.32, 0.036], [-0.94, 1.44, 0.025], [-1.36, 1.24, 0.030], [-0.74, 1.38, 0.022],
      [0.88, 1.36, 0.034], [1.14, 1.42, 0.026], [1.34, 1.22, 0.029], [0.68, 1.32, 0.021],
      [-0.32, 1.18, 0.022], [0.34, 1.20, 0.024], [-0.18, 1.36, 0.018], [0.22, 1.38, 0.019],
      [-1.82, 0.92, 0.032], [1.84, 0.96, 0.031], [-2.12, 0.72, 0.025], [2.14, 0.76, 0.026],
      [-0.48, 1.46, 0.020], [0.52, 1.48, 0.022], [-1.54, 1.12, 0.024], [1.56, 1.10, 0.024],
    ];
    for (let i = 0; i < beadCount; i++) {
      const [bx, bz, br] = dropSpecs[i];
      _dummy.position.set(bx, ORCHARD_CAN_BOTTOM_Y_SCENE - 0.002 + br * 0.25, bz);
      _dummy.rotation.set(0, i * 1.1, 0);
      _dummy.scale.set(br * (1 + (i % 3) * 0.15), br, br);
      _dummy.updateMatrix();
      tableDrops.setMatrixAt(i, _dummy.matrix);
    }
    tableDrops.instanceMatrix.needsUpdate = true;
    this.stageGroup.add(tableDrops);

    this.disposables.push(tightMat, softMat);
    this.root.add(this.stageGroup);
    return { tableMat, tight, soft, tableDrops };
  }

  /** Update instanced draw counts when adaptive quality governor changes tiers. */
  setQualitySpec(nextSpec: OrchardTierSpec): void {
    if (nextSpec.tier === this.spec.tier) return;
    this.spec = nextSpec;

    this.stormOrangeMesh.count = nextSpec.stormOrangeCount;
    this.orangeCalyxMesh.count = nextSpec.stormOrangeCount;
    this.orangeLeafMesh.count = nextSpec.leafCount;
    this.leafShadowMesh.count = nextSpec.leafCount;
    this.wedgeMesh.count = nextSpec.segmentCount;
    this.wedgeShadowMesh.count = nextSpec.segmentCount;
    this.orangeAoMesh.count = nextSpec.stormOrangeCount;
    this.orangeShadowMesh.count = nextSpec.stormOrangeCount;
    this.splashDropMesh.count = nextSpec.splashDropCount;
    this.condensationMesh.count = nextSpec.condensationDropCount;
  }

  sync(
    sim: OrchardPhysicsSimulation,
    snap: OrchardTimelineSnapshot,
    elapsedSec: number,
    canYawRad: number = 0
  ): void {
    // 1. Sky & Unified Sun Lighting continuity + 20 s idle sunset
    const isWideShot = snap.phase === 'wide_orchard';
    this.skyMat.uniforms.uTime.value = elapsedSec;
    this.skyMat.uniforms.uSunsetWeight.value = snap.sunsetWeight;
    this.skyMat.uniforms.uOrchardOpen.value = snap.orchardWorldVisible ? 1 : 0.45;
    this.skyMat.uniforms.uWideMode.value = isWideShot ? 1.0 : 0.0;
    this.skyMat.uniforms.uCloseMode.value = snap.closeBranchVisible ? 1.0 : 0.0;
    this.skyMat.uniforms.uWideZoom.value =
      1.0 + Math.min(1.0, snap.introTimeSec / 1.8) * 0.14;

    if (this.wordmarkMat) {
      this.wordmarkMat.opacity = snap.productStageVisible
        ? snap.uiReturnAlpha * 0.03 * snap.exitAlpha
        : 0;
    }

    const sunElev = 0.54 - snap.sunsetWeight * 0.24;
    this.sunLight.position.set(-0.72 * 14, sunElev * 14, 0.44 * 14);
    this.sunLight.color.setRGB(
      1.0,
      0.88 - snap.sunsetWeight * 0.24,
      0.67 - snap.sunsetWeight * 0.36
    );
    this.sunLight.intensity = (2.85 - snap.sunsetWeight * 0.85) * snap.exitAlpha;
    this.hemiLight.intensity = (0.92 - snap.sunsetWeight * 0.24) * snap.exitAlpha;
    this.bounceLight.intensity = (snap.canVisible ? 0.72 : 0.3) * snap.exitAlpha;

    // 2. Toggle Zone visibility strictly by shot
    this.orchardGroup.visible = isWideShot;
    this.branchGroup.visible = snap.closeBranchVisible;
    this.stageGroup.visible = snap.productStageVisible;

    if (snap.closeBranchVisible) {
      this.branchOrangeMesh.position.set(
        sim.branchOrangeWorld.x,
        sim.branchOrangeWorld.y,
        sim.branchOrangeWorld.z
      );
      this.branchStemPivot.rotation.z = sim.branchSnapProgress * 0.24;
    }

    if (!snap.productStageVisible) return;

    const canShadowVis = snap.canVisible;
    this.canTightShadow.visible = canShadowVis;
    this.canSoftShadow.visible = canShadowVis;
    this.tableDropsMesh.visible = snap.canVisible;

    // 3. Sync Sculpted Oranges + 3D Star Calyx Crowns + Dual Contact Shadows
    const baseTableY = ORCHARD_CAN_BOTTOM_Y_SCENE;
    let activeShadows = 0;
    const orangeCount = Math.min(sim.oranges.length, this.spec.stormOrangeCount);
    for (let i = 0; i < orangeCount; i++) {
      const o = sim.oranges[i];
      if (!o.visible) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.stormOrangeMesh.setMatrixAt(i, _dummy.matrix);
        this.orangeCalyxMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      const wx = o.x * ORCHARD_UNITS_PER_METER;
      const wy = baseTableY + (o.y - ORCHARD_TABLE_TOP_Y_M) * ORCHARD_UNITS_PER_METER;
      const wz = o.z * ORCHARD_UNITS_PER_METER;

      const speedMps = Math.hypot(o.vx, o.vy, o.vz);
      const stretch = speedMps > 0.35 ? 1 + Math.min(0.65, (speedMps - 0.35) * 0.42) : 1;

      _dummy.position.set(wx, wy, wz);
      if (stretch > 1.02 && speedMps > 1e-4) {
        _velDir.set(o.vx / speedMps, o.vy / speedMps, o.vz / speedMps);
        _stretchQuat.setFromUnitVectors(_upAxis, _velDir);
        _dummy.quaternion.copy(_stretchQuat);
        _dummy.scale.set(
          o.scale / Math.sqrt(stretch),
          o.scale * stretch,
          o.scale / Math.sqrt(stretch)
        );
        _dummy.updateMatrix();
        this.stormOrangeMesh.setMatrixAt(i, _dummy.matrix);

        // Hide calyx crown during high-speed blur stretch
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.orangeCalyxMesh.setMatrixAt(i, _dummy.matrix);
      } else {
        _euler.set(o.rotX, o.rotY, o.rotZ);
        _eulerQuat.setFromEuler(_euler);
        _dummy.quaternion.copy(_eulerQuat);
        _dummy.scale.setScalar(o.scale);
        _dummy.updateMatrix();
        this.stormOrangeMesh.setMatrixAt(i, _dummy.matrix);

        // Seat 3D woody calyx button squarely inside top stem dimple
        _calyxOffset.set(0, this.peelRScene * 0.81 * o.scale, 0).applyQuaternion(_eulerQuat);
        _dummy.position.set(wx + _calyxOffset.x, wy + _calyxOffset.y, wz + _calyxOffset.z);
        _dummy.quaternion.copy(_eulerQuat);
        _dummy.scale.setScalar(o.scale);
        _dummy.updateMatrix();
        this.orangeCalyxMesh.setMatrixAt(i, _dummy.matrix);
      }

      // Dual shadows under resting / near-table oranges
      const hAboveTable = o.y - ORCHARD_ORANGE_RADIUS_M * o.scale;
      if (hAboveTable < 0.085 && activeShadows < this.spec.stormOrangeCount) {
        const proximity = Math.max(0.15, 1 - hAboveTable / 0.085);
        // Tight dark AO contact ring directly under fruit center
        _dummy.position.set(wx + 0.03, baseTableY - 0.003, wz - 0.02);
        _dummy.quaternion.identity();
        _dummy.scale.set(
          o.scale * 1.18 * proximity,
          1,
          o.scale * 1.08 * proximity
        );
        _dummy.updateMatrix();
        this.orangeAoMesh.setMatrixAt(activeShadows, _dummy.matrix);

        // Softer elongated directional shadow cast away from upper-left sun
        _dummy.position.set(
          wx + hAboveTable * 7.2 + 0.28,
          baseTableY - 0.005,
          wz - hAboveTable * 4.2 - 0.14
        );
        _dummy.scale.set(
          o.scale * 2.05 * (1.25 - proximity * 0.25),
          1,
          o.scale * 1.48 * (1.25 - proximity * 0.25)
        );
        _dummy.updateMatrix();
        this.orangeShadowMesh.setMatrixAt(activeShadows, _dummy.matrix);
        activeShadows++;
      }
    }
    this.stormOrangeMesh.instanceMatrix.needsUpdate = true;
    this.orangeCalyxMesh.instanceMatrix.needsUpdate = true;
    for (let s = activeShadows; s < this.spec.stormOrangeCount; s++) {
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.orangeAoMesh.setMatrixAt(s, _dummy.matrix);
      this.orangeShadowMesh.setMatrixAt(s, _dummy.matrix);
    }
    this.orangeAoMesh.instanceMatrix.needsUpdate = true;
    this.orangeShadowMesh.instanceMatrix.needsUpdate = true;

    // 4. Sync Leaves + Soft Contact Shadows
    const leafCount = Math.min(sim.leaves.length, this.spec.leafCount);
    for (let i = 0; i < leafCount; i++) {
      const l = sim.leaves[i];
      if (!l.visible) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.orangeLeafMesh.setMatrixAt(i, _dummy.matrix);
        this.leafShadowMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const wx = l.x * ORCHARD_UNITS_PER_METER;
      const wy = baseTableY + (l.y - ORCHARD_TABLE_TOP_Y_M) * ORCHARD_UNITS_PER_METER;
      const wz = l.z * ORCHARD_UNITS_PER_METER;
      const spd = Math.hypot(l.vx, l.vy, l.vz);
      const streak = spd > 0.45 ? 1 + Math.min(0.45, (spd - 0.45) * 0.3) : 1;

      _dummy.position.set(wx, wy, wz);
      _dummy.rotation.set(l.rotX, l.rotY, l.rotZ);
      _dummy.scale.set(l.scale, l.scale * streak, l.scale);
      _dummy.updateMatrix();
      this.orangeLeafMesh.setMatrixAt(i, _dummy.matrix);

      if (l.y - ORCHARD_TABLE_TOP_Y_M < 0.025) {
        _dummy.position.set(wx + 0.04, baseTableY - 0.004, wz - 0.02);
        _dummy.rotation.set(0, -l.rotZ, 0);
        _dummy.scale.set(l.scale * 0.85, 1, l.scale * 1.45);
        _dummy.updateMatrix();
        this.leafShadowMesh.setMatrixAt(i, _dummy.matrix);
      } else {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.leafShadowMesh.setMatrixAt(i, _dummy.matrix);
      }
    }
    this.orangeLeafMesh.instanceMatrix.needsUpdate = true;
    this.leafShadowMesh.instanceMatrix.needsUpdate = true;

    // 5. Sync Thin Glistening Orange Slices + Contact Shadows
    const wedgeCount = Math.min(sim.segments.length, this.spec.segmentCount);
    for (let i = 0; i < wedgeCount; i++) {
      const seg = sim.segments[i];
      if (!seg.visible) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.wedgeMesh.setMatrixAt(i, _dummy.matrix);
        this.wedgeShadowMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const wx = seg.x * ORCHARD_UNITS_PER_METER;
      const wy = baseTableY + (seg.y - ORCHARD_TABLE_TOP_Y_M) * ORCHARD_UNITS_PER_METER;
      const wz = seg.z * ORCHARD_UNITS_PER_METER;

      _dummy.position.set(wx, wy, wz);
      _dummy.rotation.set(seg.rotX, seg.rotY, seg.rotZ);
      _dummy.scale.setScalar(seg.scale);
      _dummy.updateMatrix();
      this.wedgeMesh.setMatrixAt(i, _dummy.matrix);

      // Tight dark contact shadow hugging the resting beveled orange wheel rim
      _dummy.position.set(wx + 0.025, baseTableY - 0.0025, wz - 0.016);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(seg.scale * 1.10, 1, seg.scale * 1.08);
      _dummy.updateMatrix();
      this.wedgeShadowMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.wedgeMesh.instanceMatrix.needsUpdate = true;
    this.wedgeShadowMesh.instanceMatrix.needsUpdate = true;

    // 6. Sync Ballistic Splash Droplets & Radial Splash Crown Sheets
    const dropCount = Math.min(sim.splashDrops.length, this.spec.splashDropCount);
    for (let i = 0; i < dropCount; i++) {
      const d = sim.splashDrops[i];
      if (!d.active) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.splashDropMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const rScene = d.radiusM * ORCHARD_UNITS_PER_METER;
      const spd = Math.hypot(d.vx, d.vy, d.vz);
      const elongate = 1 + Math.min(1.6, spd * 0.9);
      _dummy.position.set(
        d.x * ORCHARD_UNITS_PER_METER,
        orchardCanYMToSceneY(d.y),
        d.z * ORCHARD_UNITS_PER_METER
      );
      if (spd > 1e-4) {
        _velDir.set(d.vx / spd, d.vy / spd, d.vz / spd);
        _stretchQuat.setFromUnitVectors(_upAxis, _velDir);
        _dummy.quaternion.copy(_stretchQuat);
      } else {
        _dummy.quaternion.identity();
      }
      _dummy.scale.set(rScene, rScene * elongate, rScene);
      _dummy.updateMatrix();
      this.splashDropMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.splashDropMesh.instanceMatrix.needsUpdate = true;

    let maxSheetAlpha = 0;
    for (let i = 0; i < this.splashSheetMeshes.length; i++) {
      const st = sim.splashSheets[i];
      const m = this.splashSheetMeshes[i];
      if (!st || !st.active) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      maxSheetAlpha = Math.max(maxSheetAlpha, st.alpha);
      const rOff = st.reachM * ORCHARD_UNITS_PER_METER * st.scale;
      m.position.set(
        Math.cos(st.angleRad) * rOff,
        baseTableY + 0.35,
        Math.sin(st.angleRad) * rOff
      );
      m.rotation.set(0, -st.angleRad + Math.PI * 0.5, 0);
      m.rotateX(st.tiltOutRad);
      m.scale.set(0.85 * st.scale, 1.05 * st.scale, 0.85 * st.scale);
    }
    this.splashSheetMat.opacity = maxSheetAlpha * 0.96 * snap.exitAlpha;

    // 7. Sync Growing/Sliding Condensation Droplets on the real Campa Orange can
    const condCount = Math.min(sim.condensationDrops.length, this.spec.condensationDropCount);
    const canSurfaceR = 0.481;
    this.condensationMesh.rotation.y = canYawRad;
    for (let i = 0; i < condCount; i++) {
      const c = sim.condensationDrops[i];
      if (!snap.canVisible || !c.active) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.condensationMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const rScene = c.radiusM * ORCHARD_UNITS_PER_METER * 0.92;
      _dummy.position.set(
        Math.sin(c.angle) * canSurfaceR,
        baseTableY + (c.yM / 0.13) * 2.18 + 0.12,
        Math.cos(c.angle) * canSurfaceR
      );
      _dummy.rotation.set(0, c.angle, 0);
      _dummy.scale.set(rScene, rScene, rScene);
      _dummy.updateMatrix();
      this.condensationMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.condensationMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.parent?.remove(this.root);
    this.photoPack.dispose();
    this.peelMaps.dispose();
    this.sliceMaps.dispose();
    this.tableMaps.dispose();
    this.leafMaps.dispose();
    this.splashSheetTex.dispose();
    this.shadowTex.dispose();
    this.skyMat.dispose();
    this.wordmarkMat?.dispose();
    this.tableMat.dispose();
    this.stormOrangeMat.dispose();
    this.leafMat.dispose();
    this.wedgeMat.dispose();
    this.wedgeSideMat.dispose();
    this.splashDropMat.dispose();
    this.splashSheetMat.dispose();
    this.condensationMat.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
