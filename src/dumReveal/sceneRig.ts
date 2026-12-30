/**
 * Photorealistic Three.js scene rig for "Dum Reveal" (Chicken Biriyani Holo Skin):
 * - Hand-hammered antique copper handi (tangent-space normal map, NO honeycomb Voronoi),
 *   forged brass-copper handles, heavy domed copper lid, and separable wheat dough rim collar
 * - Glowing ash-crusted coal embers in wrought-iron trivet brazier with bottom ember PointLight
 * - Dark walnut wood table with blurred distance-fading Reflector & dual contact+cast shadows
 * - ~3,000 instanced elongated basmati rice grains + rough masala chicken + birista + mint/coriander
 * - Thin glistening saffron milk pour stream & soaked amber grain highlight wave
 * - Buoyant curl-noise steam plumes (thin seam hiss jet -> rolling hero bloom)
 * - Recognisable sculpted 3D whole spices (star anise, cardamom, cinnamon, cloves, bay leaves)
 */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  DUM_PHYSICS,
  DUM_TABLE_TOP_Y_SCENE,
  dumMetersToScene,
  type DumTierSpec,
  type SpiceKind,
} from './config';
import {
  potInnerRadiusAtYM,
  ricePileHeightAtM,
  type DumPhysicsSimulation,
  type DumTimelineSnapshot,
} from './simulation';
import {
  createAttaDoughMaps,
  createCookedRiceBedMaps,
  createDarkWoodTableMaps,
  createDumShadowMap,
  createDumSteamTexture,
  createHammeredCopperMaps,
  createHerbAndSpiceTextures,
  createMasalaChickenMaps,
  type CopperPbrMaps,
  type HerbCutoutMaps,
  type StandardPbrMaps,
} from './textures';

export interface DumSceneRigOptions {
  spec: DumTierSpec;
  isSoftwareGl: boolean;
  maxAniso: number;
  viewAspect: number;
}

const BACKDROP_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const BACKDROP_FRAG = /* glsl */ `
  uniform float uEmberGlow;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    float y = vUv.y;
    vec2 p = vUv - vec2(0.5, 0.34);

    // Rich dark hearth slate-espresso backdrop keeping the copper handi brightest & crispest
    vec3 colTop = vec3(0.020, 0.018, 0.026);
    vec3 colMid = vec3(0.045, 0.024, 0.016);
    vec3 colLow = vec3(0.025, 0.014, 0.010);

    vec3 col = mix(colLow, colMid, smoothstep(0.05, 0.45, y));
    col = mix(col, colTop, smoothstep(0.45, 0.98, y));

    // Warm lower hearth bloom softly behind the glowing coals & copper pot
    float dHearth = length(p * vec2(1.05, 1.45));
    float warmHalo = exp(-dHearth * 3.1) * (0.28 + 0.04 * sin(uTime * 1.1));
    col += vec3(0.65, 0.22, 0.06) * warmHalo * uEmberGlow;

    // Subtle cool night-kitchen ambient accent on right edge to support cool rim light
    float rightCool = smoothstep(0.45, 0.96, vUv.x) * smoothstep(0.15, 0.85, y);
    col += vec3(0.018, 0.032, 0.058) * rightCool;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const EMBER_VERT = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vNormalDir;
  void main() {
    vLocalPos = position;
    vNormalDir = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EMBER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uEmberIntensity;
  varying vec3 vLocalPos;
  varying vec3 vNormalDir;

  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
          mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
          mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  void main() {
    float n1 = noise3(vLocalPos * 14.0 + vec3(0.0, uTime * 0.22, 0.0));
    float n2 = noise3(vLocalPos * 29.0 - vec3(uTime * 0.14, 0.0, uTime * 0.12));
    float crack = smoothstep(0.42, 0.72, n1 * 0.65 + n2 * 0.35);

    float pulse = 0.86 + 0.14 * sin(uTime * 1.9 + vLocalPos.x * 7.0 + vLocalPos.z * 5.0);
    float heat = crack * uEmberIntensity * pulse;

    vec3 ashCol = vec3(0.085, 0.062, 0.056);
    vec3 deepRed = vec3(0.76, 0.14, 0.022);
    vec3 brightOrange = vec3(1.48, 0.56, 0.095);
    vec3 whiteHot = vec3(1.92, 1.18, 0.42);

    vec3 glow = mix(deepRed, brightOrange, smoothstep(0.25, 0.75, heat));
    glow = mix(glow, whiteHot, smoothstep(0.78, 1.08, heat));

    // Top/underside facing coals glow warmest near cracks; outer edges collect dark ash
    float rimShade = clamp(vNormalDir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(ashCol, glow, clamp(heat * (0.45 + 0.55 * rimShade), 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const TABLE_REFLECTOR_SHADER = {
  uniforms: {
    color: { value: new THREE.Color(0xb88962) },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    uResolution: { value: new THREE.Vector2(512, 256) },
    uOpacity: { value: 0.26 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUvRef;
    varying vec2 vPlaneUv;
    varying vec3 vWorldPos;
    void main() {
      vPlaneUv = uv;
      vUvRef = textureMatrix * vec4(position, 1.0);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uOpacity;
    varying vec4 vUvRef;
    varying vec2 vPlaneUv;
    varying vec3 vWorldPos;

    void main() {
      vec2 baseUv = vUvRef.xy / max(0.0001, vUvRef.w);
      vec2 centered = vPlaneUv - vec2(0.5, 0.5);
      float radial = length(centered * vec2(1.9, 2.2));
      float distFade = 1.0 - smoothstep(0.18, 0.92, radial);
      if (distFade <= 0.003) discard;

      vec3 V = normalize(cameraPosition - vWorldPos);
      float cosTheta = clamp(V.y, 0.0, 1.0);
      float fresnel = 0.04 + 0.34 * pow(1.0 - cosTheta, 3.0);

      float blurPx = mix(1.5, 7.5, smoothstep(0.05, 0.75, radial));
      vec2 texel = blurPx / max(vec2(1.0), uResolution);
      vec3 sum = texture2D(tDiffuse, baseUv).rgb * 0.28;
      sum += texture2D(tDiffuse, baseUv + vec2(texel.x, 0.0)).rgb * 0.14;
      sum += texture2D(tDiffuse, baseUv - vec2(texel.x, 0.0)).rgb * 0.14;
      sum += texture2D(tDiffuse, baseUv + vec2(0.0, texel.y)).rgb * 0.14;
      sum += texture2D(tDiffuse, baseUv - vec2(0.0, texel.y)).rgb * 0.14;
      sum += texture2D(tDiffuse, baseUv + texel).rgb * 0.08;
      sum += texture2D(tDiffuse, baseUv - texel).rgb * 0.08;

      gl_FragColor = vec4(sum * color, clamp(distFade * uOpacity * (0.55 + fresnel), 0.0, 0.45));
    }
  `,
};

function smoothLatheNormals(geo: THREE.LatheGeometry, segments: number, pointsCount: number): void {
  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  if (!normAttr) return;
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  for (let i = 0; i < pointsCount; i++) {
    const startIdx = i;
    const endIdx = segments * pointsCount + i;
    if (endIdx < posAttr.count) {
      vA.fromBufferAttribute(normAttr, startIdx);
      vB.fromBufferAttribute(normAttr, endIdx);
      vA.add(vB).normalize();
      normAttr.setXYZ(startIdx, vA.x, vA.y, vA.z);
      normAttr.setXYZ(endIdx, vA.x, vA.y, vA.z);
    }
  }
  normAttr.needsUpdate = true;
}

export class DumSceneRig {
  public readonly root = new THREE.Group();
  public readonly potCenterWorld = new THREE.Vector3(0, DUM_TABLE_TOP_Y_SCENE + 0.48, 0);

  private readonly spec: DumTierSpec;
  private readonly isSoftwareGl: boolean;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  // Lighting
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly emberLight: THREE.PointLight;
  private readonly fillLight: THREE.PointLight;
  private readonly hemiLight: THREE.HemisphereLight;

  // Backdrop & Embers & Table
  private readonly backdropMat: THREE.ShaderMaterial;
  private readonly emberMat: THREE.ShaderMaterial;
  private readonly tableGroup = new THREE.Group();
  private readonly reflector: Reflector | null = null;
  private readonly tableMat: THREE.MeshStandardMaterial;

  // Handi Pot + Lid + Single Continuous Dough Seal
  private readonly potGroup = new THREE.Group();
  private readonly lidGroup = new THREE.Group();
  private readonly lidContactShadow: THREE.Mesh;
  private readonly potContactShadow: THREE.Mesh;
  private readonly potWideShadow: THREE.Mesh;
  private readonly potCopperBounce: THREE.Mesh;
  private readonly doughRingMesh: THREE.Mesh;
  private readonly doughRingIndexCount: number;
  private readonly doughMat: THREE.MeshStandardMaterial;

  // Ingredients inside Pot
  private readonly riceMoundMesh: THREE.Mesh;
  private readonly riceInstanced: THREE.InstancedMesh;
  private readonly chickenMeshes: THREE.Mesh[] = [];
  private readonly biristaInstanced: THREE.InstancedMesh;
  private readonly mintInstanced: THREE.InstancedMesh;
  private readonly corianderInstanced: THREE.InstancedMesh;
  private readonly saffronStrandsGroup = new THREE.Group();
  private readonly saffronStreamMesh: THREE.Mesh;
  private readonly saffronStreamMat: THREE.ShaderMaterial;
  private readonly saffronSoakRing: THREE.Mesh;
  private readonly saffronSoakMat: THREE.MeshBasicMaterial;

  // Steam & Spices
  private readonly steamInstanced: THREE.InstancedMesh;
  private readonly steamOpacityAttr: THREE.InstancedBufferAttribute;
  private readonly steamSeedAttr: THREE.InstancedBufferAttribute;
  private readonly steamLifeAttr: THREE.InstancedBufferAttribute;
  private readonly steamMat: THREE.ShaderMaterial;
  private readonly steamOrderIndices: number[] = [];
  private readonly spiceMeshes: THREE.Group[] = [];
  private readonly spiceShadows: THREE.Mesh[] = [];

  // Texture packs
  private readonly potCopperMaps: CopperPbrMaps;
  private readonly lidCopperMaps: CopperPbrMaps;
  private readonly chickenMaps: StandardPbrMaps;
  private readonly riceBedMaps: StandardPbrMaps;
  private readonly doughMaps: StandardPbrMaps;
  private readonly tableMaps: StandardPbrMaps;
  private readonly herbSpiceMaps: HerbCutoutMaps;
  private readonly shadowTex: THREE.CanvasTexture;
  private readonly steamTex: THREE.CanvasTexture;

  // Pre-allocated scratch helpers (zero per-frame allocations)
  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private readonly _whitePal = [
    new THREE.Color('#EFE6D0'),
    new THREE.Color('#F3ECDA'),
    new THREE.Color('#E8DCC2'),
  ];
  private readonly _goldPal = [
    new THREE.Color('#F0B43C'),
    new THREE.Color('#E8A632'),
    new THREE.Color('#E4972C'),
  ];
  private readonly _saffronPal = [
    new THREE.Color('#D9822B'),
    new THREE.Color('#E09532'),
    new THREE.Color('#CC7424'),
  ];
  private readonly _soakTargetColor = new THREE.Color('#E39A32');
  private readonly _biristaPal = [
    new THREE.Color('#E8BD7C'),
    new THREE.Color('#D59B52'),
    new THREE.Color('#B87634'),
    new THREE.Color('#ECC88C'),
  ];
  private readonly _leafTint = [
    new THREE.Color('#e2e8d8'),
    new THREE.Color('#cfd8be'),
    new THREE.Color('#bcc9a8'),
  ];
  private readonly _tmpCamVec = new THREE.Vector3();
  private readonly _tmpPartVec = new THREE.Vector3();

  private lastRiceUpdatedAll = false;

  constructor(options: DumSceneRigOptions) {
    this.spec = options.spec;
    this.isSoftwareGl = options.isSoftwareGl;
    const maxAniso = Math.min(8, options.maxAniso || 4);

    // 1. Textures
    this.potCopperMaps = createHammeredCopperMaps(this.spec.textureMaxSize, maxAniso, true);
    this.lidCopperMaps = createHammeredCopperMaps(Math.min(512, this.spec.textureMaxSize), maxAniso, false);
    this.chickenMaps = createMasalaChickenMaps(Math.min(512, this.spec.textureMaxSize), maxAniso);
    this.riceBedMaps = createCookedRiceBedMaps(Math.min(512, this.spec.textureMaxSize), maxAniso);
    this.doughMaps = createAttaDoughMaps(256, maxAniso);
    this.tableMaps = createDarkWoodTableMaps(this.spec.textureMaxSize, maxAniso);
    this.herbSpiceMaps = createHerbAndSpiceTextures(maxAniso);
    this.shadowTex = createDumShadowMap();
    this.steamTex = createDumSteamTexture();

    this.disposables.push(
      this.potCopperMaps,
      this.lidCopperMaps,
      this.chickenMaps,
      this.riceBedMaps,
      this.doughMaps,
      this.tableMaps,
      this.herbSpiceMaps,
      this.shadowTex,
      this.steamTex
    );

    // 2. Culinary Hearth Backdrop Quad
    const bgGeo = new THREE.PlaneGeometry(2, 2);
    this.geometries.push(bgGeo);
    this.backdropMat = new THREE.ShaderMaterial({
      vertexShader: BACKDROP_VERT,
      fragmentShader: BACKDROP_FRAG,
      uniforms: {
        uEmberGlow: { value: 1.0 },
        uTime: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.materials.push(this.backdropMat);
    const bgMesh = new THREE.Mesh(bgGeo, this.backdropMat);
    bgMesh.frustumCulled = false;
    bgMesh.renderOrder = -10;
    this.root.add(bgMesh);

    // 3. Three-point Hearth Lighting: Warm ember below + Soft warm key upper-left + Subtle cool rim right + warm front fill
    this.hemiLight = new THREE.HemisphereLight(0xffe6cc, 0x2f180d, 0.92);
    this.root.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe8c8, 2.55);
    this.keyLight.position.set(-3.2, 4.6, 3.8);
    this.keyLight.target.position.set(0, DUM_TABLE_TOP_Y_SCENE + 0.4, 0);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(this.spec.shadowMapSize, this.spec.shadowMapSize);
      this.keyLight.shadow.camera.near = 0.8;
      this.keyLight.shadow.camera.far = 14;
      const d = 2.6;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.root.add(this.keyLight, this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0xa4c6f5, 1.15);
    this.rimLight.position.set(4.2, 2.4, -1.8);
    this.rimLight.target.position.set(0, DUM_TABLE_TOP_Y_SCENE + 0.45, 0);
    this.root.add(this.rimLight, this.rimLight.target);

    this.emberLight = new THREE.PointLight(0xff8432, 2.4, 4.2, 1.7);
    this.emberLight.position.set(0, DUM_TABLE_TOP_Y_SCENE + 0.12, 0.12);
    this.root.add(this.emberLight);

    this.fillLight = new THREE.PointLight(0xffdfb8, 1.35, 9.5, 1.2);
    this.fillLight.position.set(-1.6, DUM_TABLE_TOP_Y_SCENE + 2.4, 3.4);
    this.root.add(this.fillLight);

    // 4. Dark Wood Table + Blurred Mirror Reflector + Dual Shadows + Charcoal Embers Brazier
    this.tableGroup.position.set(0, DUM_TABLE_TOP_Y_SCENE, 0);
    const slabGeo = new THREE.BoxGeometry(12.4, 0.18, 4.4);
    this.geometries.push(slabGeo);
    this.tableMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.tableMaps.map,
      normalMap: this.tableMaps.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: this.tableMaps.roughnessMap,
      roughness: 0.74,
      metalness: 0.02,
      envMapIntensity: 0.28,
    });
    this.materials.push(this.tableMat);
    const tableSlab = new THREE.Mesh(slabGeo, this.tableMat);
    tableSlab.position.set(0, -0.09, -0.2);
    tableSlab.receiveShadow = !this.isSoftwareGl;
    this.tableGroup.add(tableSlab);

    if (!this.isSoftwareGl && this.spec.enableReflector) {
      const reflGeo = new THREE.PlaneGeometry(11.6, 4.0);
      this.geometries.push(reflGeo);
      const reflector = new Reflector(reflGeo, {
        clipBias: 0.004,
        textureWidth: 512,
        textureHeight: 256,
        color: 0xb88962,
        shader: TABLE_REFLECTOR_SHADER,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(0, 0.002, -0.15);
      const rMat = reflector.material as THREE.ShaderMaterial;
      rMat.transparent = true;
      rMat.depthWrite = false;
      rMat.polygonOffset = true;
      rMat.polygonOffsetFactor = -2;
      rMat.polygonOffsetUnits = -2;
      this.reflector = reflector;
      this.tableGroup.add(reflector);
    }
    this.root.add(this.tableGroup);

    // Wrought-iron low charcoal brazier ring & glowing lump charcoal embers directly under handi base
    this.emberMat = new THREE.ShaderMaterial({
      vertexShader: EMBER_VERT,
      fragmentShader: EMBER_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uEmberIntensity: { value: 1.0 },
      },
    });
    this.materials.push(this.emberMat);

    const brazierGroup = new THREE.Group();
    brazierGroup.position.set(0, DUM_TABLE_TOP_Y_SCENE, 0);
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x1c1816,
      roughness: 0.78,
      metalness: 0.65,
      envMapIntensity: 0.35,
    });
    this.materials.push(ironMat);

    const trivetGeo = new THREE.TorusGeometry(0.72, 0.032, 10, 42);
    trivetGeo.rotateX(Math.PI / 2);
    const ashBedGeo = new THREE.CylinderGeometry(0.70, 0.76, 0.024, 36);
    this.geometries.push(trivetGeo, ashBedGeo);
    const trivetMesh = new THREE.Mesh(trivetGeo, ironMat);
    trivetMesh.position.y = 0.048;
    const ashBedMesh = new THREE.Mesh(ashBedGeo, ironMat);
    ashBedMesh.position.y = 0.012;
    brazierGroup.add(trivetMesh, ashBedMesh);

    const coalGeo = new THREE.DodecahedronGeometry(0.075, 0);
    this.geometries.push(coalGeo);
    const coalCount = 34;
    for (let i = 0; i < coalCount; i++) {
      const a = (i / coalCount) * Math.PI * 2 + (i % 3) * 0.25;
      const rad = i < 8 ? i * 0.05 : 0.20 + ((i * 19) % 10) * 0.044;
      const coal = new THREE.Mesh(coalGeo, this.emberMat);
      coal.position.set(Math.cos(a) * rad, 0.025 + (i % 3) * 0.007, Math.sin(a) * rad);
      coal.rotation.set(i * 0.7, i * 1.3, i * 0.4);
      coal.scale.set(1.18 + (i % 4) * 0.16, 0.48 + (i % 3) * 0.08, 0.96 + (i % 2) * 0.2);
      brazierGroup.add(coal);
    }
    this.root.add(brazierGroup);

    // Dual Contact + Wide Soft Shadow Discs on Table under Pot
    const shadowPlaneGeo = new THREE.PlaneGeometry(1, 1);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    this.geometries.push(shadowPlaneGeo);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const wideShadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.materials.push(contactShadowMat, wideShadowMat);

    const bounceMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      color: 0xc96b2b,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(bounceMat);

    this.potContactShadow = new THREE.Mesh(shadowPlaneGeo, contactShadowMat);
    this.potContactShadow.position.set(0, DUM_TABLE_TOP_Y_SCENE + 0.004, 0);
    this.potContactShadow.scale.setScalar(1.95);
    this.potWideShadow = new THREE.Mesh(shadowPlaneGeo, wideShadowMat);
    this.potWideShadow.position.set(0.14, DUM_TABLE_TOP_Y_SCENE + 0.003, 0.06);
    this.potWideShadow.scale.set(2.9, 1, 2.55);
    this.potCopperBounce = new THREE.Mesh(shadowPlaneGeo, bounceMat);
    this.potCopperBounce.position.set(-0.22, DUM_TABLE_TOP_Y_SCENE + 0.005, 0.24);
    this.potCopperBounce.scale.set(2.45, 1, 2.15);
    this.root.add(this.potWideShadow, this.potContactShadow, this.potCopperBounce);

    // 5. Hammered Copper Handi Pot (bottom seated cleanly above brazier coals at y = +0.072)
    this.potGroup.position.set(0, DUM_TABLE_TOP_Y_SCENE + 0.072, 0);
    this.root.add(this.potGroup);

    const potCopperMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.potCopperMaps.map,
      normalMap: this.potCopperMaps.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: this.potCopperMaps.roughnessMap,
      roughness: 1.0,
      metalness: 1.0,
      envMapIntensity: 1.15,
    });
    const handleCopperMat = new THREE.MeshStandardMaterial({
      color: 0xb87333,
      normalMap: this.lidCopperMaps.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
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
    // Authentic worn silver-grey tin-lined (kalai) interior wall
    const innerTinMat = new THREE.MeshStandardMaterial({
      color: 0x747a80,
      roughness: 0.48,
      metalness: 0.72,
      side: THREE.BackSide,
      envMapIntensity: 0.52,
    });
    const innerFloorMat = new THREE.MeshStandardMaterial({
      color: 0x5c6268,
      roughness: 0.56,
      metalness: 0.65,
      side: THREE.FrontSide,
      envMapIntensity: 0.45,
    });
    this.materials.push(potCopperMat, handleCopperMat, rivetPatinaMat, innerTinMat, innerFloorMat);

    const hMax = dumMetersToScene(DUM_PHYSICS.potRimYM); // ~0.972
    const profilePts: THREE.Vector2[] = [];
    for (let i = 0; i <= 32; i++) {
      const u = i / 32;
      const y = u * hMax;
      const r = dumMetersToScene(potInnerRadiusAtYM(u * DUM_PHYSICS.potRimYM)) + 0.025;
      if (i === 0) profilePts.push(new THREE.Vector2(0, 0));
      profilePts.push(new THREE.Vector2(i === 0 ? r * 0.86 : r, y));
    }
    const potGeo = new THREE.LatheGeometry(profilePts, 128, -Math.PI, Math.PI * 2);
    smoothLatheNormals(potGeo, 128, profilePts.length);
    potGeo.computeTangents();
    this.geometries.push(potGeo);
    const potMesh = new THREE.Mesh(potGeo, potCopperMat);
    potMesh.castShadow = !this.isSoftwareGl;
    potMesh.receiveShadow = !this.isSoftwareGl;
    this.potGroup.add(potMesh);

    // Interior kalai tin-lined wall + solid opaque inner floor disc so coals never peek through
    const innerPts = profilePts.map((pt, idx) =>
      idx === 0 ? new THREE.Vector2(0, 0.045) : new THREE.Vector2(Math.max(0.02, pt.x - 0.022), pt.y)
    );
    const innerGeo = new THREE.LatheGeometry(innerPts, 128, -Math.PI, Math.PI * 2);
    smoothLatheNormals(innerGeo, 128, innerPts.length);
    const innerFloorGeo = new THREE.CircleGeometry(dumMetersToScene(0.068), 48);
    innerFloorGeo.rotateX(-Math.PI / 2);
    this.geometries.push(innerGeo, innerFloorGeo);
    const innerMesh = new THREE.Mesh(innerGeo, innerTinMat);
    innerMesh.receiveShadow = !this.isSoftwareGl;
    const innerFloorMesh = new THREE.Mesh(innerFloorGeo, innerFloorMat);
    innerFloorMesh.position.y = 0.048;
    innerFloorMesh.receiveShadow = !this.isSoftwareGl;
    this.potGroup.add(innerMesh, innerFloorMesh);

    // Rolled lip rim (24 x 128 high-res torus) + forged copper loop handles with patina collars
    const rimRadius = dumMetersToScene(DUM_PHYSICS.potRimInnerRadiusM) + 0.02;
    const rimTorusGeo = new THREE.TorusGeometry(rimRadius, 0.042, 24, 128);
    rimTorusGeo.rotateX(Math.PI / 2);
    this.geometries.push(rimTorusGeo);
    const rimTorus = new THREE.Mesh(rimTorusGeo, handleCopperMat);
    rimTorus.position.y = hMax;
    rimTorus.castShadow = !this.isSoftwareGl;
    this.potGroup.add(rimTorus);

    const buildHandle = (side: 1 | -1) =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 1.02, hMax * 0.48, 0),
        new THREE.Vector3(side * 1.19, hMax * 0.56, 0),
        new THREE.Vector3(side * 1.24, hMax * 0.84, 0),
        new THREE.Vector3(side * 1.08, hMax * 0.94, 0),
        new THREE.Vector3(side * 0.97, hMax * 0.84, 0),
      ]);
    const hLeftGeo = new THREE.TubeGeometry(buildHandle(-1), 32, 0.036, 14, false);
    const hRightGeo = new THREE.TubeGeometry(buildHandle(1), 32, 0.036, 14, false);
    const rivetGeo = new THREE.CylinderGeometry(0.052, 0.06, 0.028, 16);
    rivetGeo.rotateZ(Math.PI / 2);
    const patinaRingGeo = new THREE.CylinderGeometry(0.072, 0.076, 0.012, 16);
    patinaRingGeo.rotateZ(Math.PI / 2);
    this.geometries.push(hLeftGeo, hRightGeo, rivetGeo, patinaRingGeo);
    const hLeft = new THREE.Mesh(hLeftGeo, handleCopperMat);
    const hRight = new THREE.Mesh(hRightGeo, handleCopperMat);
    hLeft.castShadow = !this.isSoftwareGl;
    hRight.castShadow = !this.isSoftwareGl;
    this.potGroup.add(hLeft, hRight);
    for (const [px, py] of [
      [-1.02, hMax * 0.48],
      [1.02, hMax * 0.48],
      [-0.98, hMax * 0.84],
      [0.98, hMax * 0.84],
    ]) {
      const collar = new THREE.Mesh(patinaRingGeo, rivetPatinaMat);
      collar.position.set(px + (px > 0 ? -0.01 : 0.01), py, 0);
      const riv = new THREE.Mesh(rivetGeo, potCopperMat);
      riv.position.set(px, py, 0);
      this.potGroup.add(collar, riv);
    }

    // 6. Heavy Domed Hammered Copper Dum Lid (128 segments)
    const lidMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.lidCopperMaps.map,
      normalMap: this.lidCopperMaps.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: this.lidCopperMaps.roughnessMap,
      roughness: 1.0,
      metalness: 1.0,
      envMapIntensity: 1.12,
    });
    this.materials.push(lidMat);

    const lidPts = new THREE.SplineCurve([
      new THREE.Vector2(0.0, 0.25),
      new THREE.Vector2(0.36, 0.22),
      new THREE.Vector2(0.78, 0.10),
      new THREE.Vector2(rimRadius + 0.03, -0.02),
      new THREE.Vector2(rimRadius + 0.05, 0.0),
      new THREE.Vector2(rimRadius, 0.03),
      new THREE.Vector2(0.76, 0.13),
      new THREE.Vector2(0.35, 0.25),
      new THREE.Vector2(0.0, 0.28),
    ]).getPoints(32);
    const lidGeo = new THREE.LatheGeometry(lidPts, 128, -Math.PI, Math.PI * 2);
    smoothLatheNormals(lidGeo, 128, lidPts.length);
    lidGeo.computeTangents();
    const knobStemGeo = new THREE.CylinderGeometry(0.036, 0.052, 0.11, 24);
    const knobHeadGeo = new THREE.SphereGeometry(0.095, 28, 22);
    this.geometries.push(lidGeo, knobStemGeo, knobHeadGeo);

    const lidMesh = new THREE.Mesh(lidGeo, lidMat);
    lidMesh.castShadow = !this.isSoftwareGl;
    const knobStem = new THREE.Mesh(knobStemGeo, handleCopperMat);
    knobStem.position.y = 0.30;
    const knobHead = new THREE.Mesh(knobHeadGeo, handleCopperMat);
    knobHead.position.y = 0.38;
    knobHead.castShadow = !this.isSoftwareGl;
    this.lidGroup.add(lidMesh, knobStem, knobHead);
    this.lidGroup.visible = false;
    this.potGroup.add(this.lidGroup);

    this.lidContactShadow = new THREE.Mesh(shadowPlaneGeo, contactShadowMat);
    this.lidContactShadow.position.set(0.3, DUM_TABLE_TOP_Y_SCENE + 0.004, -0.15);
    this.lidContactShadow.scale.setScalar(1.1);
    this.lidContactShadow.visible = false;
    this.root.add(this.lidContactShadow);

    // 7. Single Continuous Closed Hand-Pinched Wheat Dough (`atta`) Seal Ring (zero cut seams!)
    this.doughMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.doughMaps.map,
      normalMap: this.doughMaps.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: this.doughMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.16,
    });
    this.materials.push(this.doughMat);

    const doughRingGeo = this.createContinuousAttaRingGeometry(
      rimRadius + 0.052,
      hMax + 0.014,
      0.068,
      DUM_PHYSICS.seamGapAngleRad
    );
    this.geometries.push(doughRingGeo);
    this.doughRingIndexCount = doughRingGeo.index ? doughRingGeo.index.count : 0;
    this.doughRingMesh = new THREE.Mesh(doughRingGeo, this.doughMat);
    this.doughRingMesh.castShadow = !this.isSoftwareGl;
    this.doughRingMesh.receiveShadow = !this.isSoftwareGl;
    this.doughRingMesh.visible = false;
    this.potGroup.add(this.doughRingMesh);

    // 8. Interior Textured Cooked Rice Cushion & 6,000 (3,000 softwareGL) Instanced Tapered Bent Basmati Grains
    const cushionPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 16; i++) {
      const rn = i / 16;
      const rM = rn * (DUM_PHYSICS.potRimInnerRadiusM * 0.92);
      const yM = ricePileHeightAtM(rM, 0) - 0.008;
      cushionPts.push(new THREE.Vector2(dumMetersToScene(rM), dumMetersToScene(yM)));
    }
    const cushionGeo = new THREE.LatheGeometry(cushionPts, 48);
    this.geometries.push(cushionGeo);
    const cushionMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.riceBedMaps.map,
      normalMap: this.riceBedMaps.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.riceBedMaps.roughnessMap,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.22,
    });
    this.materials.push(cushionMat);
    this.riceMoundMesh = new THREE.Mesh(cushionGeo, cushionMat);
    this.riceMoundMesh.receiveShadow = !this.isSoftwareGl;
    this.riceMoundMesh.scale.set(1, 0.001, 1);
    this.potGroup.add(this.riceMoundMesh);

    const grainGeo = this.createBentBasmatiGrainGeometry();
    const grainMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.48,
      metalness: 0.0,
      sheen: 0.30,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xfff5e4),
      clearcoat: 0.06,
      clearcoatRoughness: 0.44,
      envMapIntensity: 0.36,
    });
    this.geometries.push(grainGeo);
    this.materials.push(grainMat);

    this.riceInstanced = new THREE.InstancedMesh(grainGeo, grainMat, this.spec.riceCount);
    this.riceInstanced.frustumCulled = false;
    this.riceInstanced.receiveShadow = !this.isSoftwareGl;
    this.potGroup.add(this.riceInstanced);

    // 9. Charred, Rough, Moist Masala Chicken Pieces with subtle oil sheen (clearcoat 0.12)
    const chickenMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.chickenMaps.map,
      normalMap: this.chickenMaps.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: this.chickenMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      clearcoat: 0.12,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.48,
    });
    this.materials.push(chickenMat);

    const legGeo = this.createSculptedChickenLegGeometry();
    const chunkGeo = new THREE.IcosahedronGeometry(0.145, 2);
    this.perturbVertices(chunkGeo, 0.24, 17);
    this.geometries.push(legGeo, chunkGeo);

    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(i === 0 ? legGeo : chunkGeo, chickenMat);
      m.castShadow = !this.isSoftwareGl;
      m.receiveShadow = !this.isSoftwareGl;
      m.visible = false;
      this.chickenMeshes.push(m);
      this.potGroup.add(m);
    }

    // 10. Flattened Curled Golden-Brown Birista Ribbons & Veined Curled Two-Sided Mint/Coriander + 10 Saffron Strands
    const biristaGeo = this.createCurledBiristaGeo();
    const biristaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.herbSpiceMaps.biristaMap,
      roughness: 0.60,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.28,
    });
    this.geometries.push(biristaGeo);
    this.materials.push(biristaMat);
    this.biristaInstanced = new THREE.InstancedMesh(biristaGeo, biristaMat, 48);
    this.biristaInstanced.frustumCulled = false;
    this.potGroup.add(this.biristaInstanced);

    const makeTwoSidedLeafMat = (map: THREE.Texture) => {
      const m = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map,
        normalMap: this.herbSpiceMaps.mintNormalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        alphaTest: 0.42,
        roughness: 0.56,
        metalness: 0.0,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        envMapIntensity: 0.36,
      });
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           // Darker glossy top face, paler matte underside with faint leaf translucency
           if (!gl_FrontFacing) {
             diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.62, 0.36), 0.34);
           } else {
             diffuseColor.rgb *= 0.88;
           }`
        );
      };
      return m;
    };

    const leafBladeGeo = this.createCuppedLeafPlaneGeo(0.16, 0.22);
    const mintMat = makeTwoSidedLeafMat(this.herbSpiceMaps.mintMap);
    const corianderMat = makeTwoSidedLeafMat(this.herbSpiceMaps.corianderMap);
    this.geometries.push(leafBladeGeo);
    this.materials.push(mintMat, corianderMat);

    this.mintInstanced = new THREE.InstancedMesh(leafBladeGeo, mintMat, 9);
    this.mintInstanced.frustumCulled = false;
    this.corianderInstanced = new THREE.InstancedMesh(leafBladeGeo, corianderMat, 9);
    this.corianderInstanced.frustumCulled = false;
    this.potGroup.add(this.mintInstanced, this.corianderInstanced);

    // 10 Delicate Translucent Saffron Strands draped onto rice (TubeGeometry r=0.005, 8 sides, #c8371a-#e0601a)
    const saffronStrandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.045, 0.002, -0.006),
      new THREE.Vector3(-0.015, 0.012, 0.012),
      new THREE.Vector3(0.018, 0.006, -0.008),
      new THREE.Vector3(0.048, 0.001, 0.008),
    ]);
    const saffronStrandGeo = new THREE.TubeGeometry(saffronStrandCurve, 12, 0.005, 8, false);
    this.geometries.push(saffronStrandGeo);
    const saffronColors = [0xc8371a, 0xd44b1a, 0xe0601a];
    for (let i = 0; i < 10; i++) {
      const sm = new THREE.MeshStandardMaterial({
        color: saffronColors[i % saffronColors.length],
        roughness: 0.42,
        metalness: 0.0,
        transparent: true,
        opacity: 0.88,
      });
      this.materials.push(sm);
      const st = new THREE.Mesh(saffronStrandGeo, sm);
      const a = (i / 10) * Math.PI * 2 + 0.35;
      const radM = 0.018 + ((i * 37) % 100) / 100 * (DUM_PHYSICS.potRimInnerRadiusM * 0.62);
      const sx = Math.cos(a) * radM;
      const sz = Math.sin(a) * radM;
      st.position.set(
        dumMetersToScene(sx),
        dumMetersToScene(ricePileHeightAtM(sx, sz)) + 0.024,
        dumMetersToScene(sz)
      );
      st.rotation.set((i % 3 - 1) * 0.14, a * 1.3 + i * 0.7, (i % 2 === 0 ? 1 : -1) * 0.12);
      st.scale.setScalar(0.95 + (i % 3) * 0.18);
      this.saffronStrandsGroup.add(st);
    }
    this.saffronStrandsGroup.visible = false;
    this.potGroup.add(this.saffronStrandsGroup);

    // 11. Delicate Curved Liquid Saffron Milk Stream & Feathered Radial Soak Glow (NO stiff vertical yellow bar!)
    const pourCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.085, 0.50, 0.03),
      new THREE.Vector3(-0.042, 0.30, 0.014),
      new THREE.Vector3(-0.012, 0.12, 0.004),
      new THREE.Vector3(0.0, -0.50, 0.0),
    ]);
    const streamGeo = new THREE.TubeGeometry(pourCurve, 20, 0.010, 10, false);
    this.geometries.push(streamGeo);
    this.saffronStreamMat = new THREE.ShaderMaterial({
      uniforms: {
        uAlpha: { value: 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAlpha;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float flow = 0.78 + 0.22 * sin(vUv.x * 26.0 - uTime * 11.0);
          float edgeFade = smoothstep(0.02, 0.30, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
          vec3 milk = mix(vec3(0.92, 0.68, 0.20), vec3(0.84, 0.48, 0.10), vUv.x);
          gl_FragColor = vec4(milk, uAlpha * edgeFade * flow * 0.62);
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    this.materials.push(this.saffronStreamMat);
    this.saffronStreamMesh = new THREE.Mesh(streamGeo, this.saffronStreamMat);
    this.saffronStreamMesh.visible = false;
    this.potGroup.add(this.saffronStreamMesh);

    const soakTex = this.createSoftRadialGlowTexture('#e69d2c');
    this.disposables.push(soakTex);
    const soakGeo = new THREE.PlaneGeometry(0.32, 0.32);
    soakGeo.rotateX(-Math.PI / 2);
    this.geometries.push(soakGeo);
    this.saffronSoakMat = new THREE.MeshBasicMaterial({
      map: soakTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.materials.push(this.saffronSoakMat);
    this.saffronSoakRing = new THREE.Mesh(soakGeo, this.saffronSoakMat);
    this.saffronSoakRing.position.y = dumMetersToScene(DUM_PHYSICS.ricePeakHeightM) + 0.014;
    this.saffronSoakRing.visible = false;
    this.potGroup.add(this.saffronSoakRing);

    // 12. 40-60 Camera-Facing ShaderMaterial Steam Particles (noise-eroded soft alpha, curl drift, opacity 0.10-0.22)
    const steamGeo = new THREE.PlaneGeometry(1, 1);
    const steamOpacities = new Float32Array(this.spec.steamCount);
    const steamSeeds = new Float32Array(this.spec.steamCount);
    const steamLives = new Float32Array(this.spec.steamCount);
    this.steamOpacityAttr = new THREE.InstancedBufferAttribute(steamOpacities, 1);
    this.steamSeedAttr = new THREE.InstancedBufferAttribute(steamSeeds, 1);
    this.steamLifeAttr = new THREE.InstancedBufferAttribute(steamLives, 1);
    steamGeo.setAttribute('aOpacity', this.steamOpacityAttr);
    steamGeo.setAttribute('aSeed', this.steamSeedAttr);
    steamGeo.setAttribute('aLife', this.steamLifeAttr);

    this.steamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uTex: { value: this.steamTex },
        uTint: { value: new THREE.Color('#fff2e0') },
      },
      vertexShader: /* glsl */ `
        attribute float aOpacity;
        attribute float aSeed;
        attribute float aLife;
        varying vec2 vUv;
        varying float vOpacity;
        varying float vSeed;
        varying float vLife;
        void main() {
          vUv = uv;
          vOpacity = aOpacity;
          vSeed = aSeed;
          vLife = aLife;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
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
          vec2 c = vUv - 0.5;
          float r = length(c) * 2.0;
          if (r >= 1.0) discard;
          float radial = pow(clamp(1.0 - r, 0.0, 1.0), 1.85);
          vec2 nUv = vUv * 3.1 + vec2(vSeed * 4.7 + sin(uTime * 0.3 + vSeed) * 0.25, -uTime * 0.26 - vLife * 1.4);
          float erode = smoothstep(0.18, 0.78, fbm(nUv));
          float texA = texture2D(uTex, vUv).a;
          float alpha = radial * erode * texA * vOpacity;
          if (alpha <= 0.002) discard;
          vec3 col = uTint * (0.86 + 0.14 * (1.0 - vUv.y));
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    });
    this.geometries.push(steamGeo);
    this.materials.push(this.steamMat);
    this.steamInstanced = new THREE.InstancedMesh(steamGeo, this.steamMat, this.spec.steamCount);
    this.steamInstanced.frustumCulled = false;
    this.steamInstanced.renderOrder = 6;
    for (let i = 0; i < this.spec.steamCount; i++) this.steamOrderIndices.push(i);
    this.potGroup.add(this.steamInstanced);

    // 13. Recognisable Sculpted 3D Whole Spices (star anise, cardamom, cinnamon, cloves, bay leaves)
    const spiceGeosAndMats = this.createSpiceResources();
    for (let i = 0; i < this.spec.spiceSwirlCount; i++) {
      // Placeholder groups replaced dynamically on first sync or prebuilt for each slot
      const grp = new THREE.Group();
      this.spiceMeshes.push(grp);
      this.root.add(grp);

      const spShadow = new THREE.Mesh(shadowPlaneGeo, contactShadowMat);
      spShadow.position.set(0, DUM_TABLE_TOP_Y_SCENE + 0.004, 0);
      spShadow.scale.setScalar(0.24);
      spShadow.visible = false;
      this.spiceShadows.push(spShadow);
      this.root.add(spShadow);
    }
    this.buildSpiceSlotMeshes(spiceGeosAndMats);
  }

  private createSpiceResources(): {
    aniseMat: THREE.MeshStandardMaterial;
    seedMat: THREE.MeshStandardMaterial;
    cardamomMat: THREE.MeshStandardMaterial;
    cinnamonMat: THREE.MeshStandardMaterial;
    cloveMat: THREE.MeshStandardMaterial;
    bayMat: THREE.MeshStandardMaterial;
  } {
    const aniseMat = new THREE.MeshStandardMaterial({
      color: 0x5c2b14,
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });
    const seedMat = new THREE.MeshStandardMaterial({
      color: 0x261209,
      roughness: 0.32,
      metalness: 0.0,
      envMapIntensity: 0.6,
    });
    const cardamomMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.herbSpiceMaps.cardamomMap,
      roughness: 0.64,
      metalness: 0.0,
      envMapIntensity: 0.38,
    });
    const cinnamonMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.herbSpiceMaps.cinnamonMap,
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.32,
    });
    const cloveMat = new THREE.MeshStandardMaterial({
      color: 0x3b1b0d,
      roughness: 0.66,
      metalness: 0.0,
      envMapIntensity: 0.36,
    });
    const bayMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.herbSpiceMaps.bayLeafMap,
      alphaTest: 0.42,
      roughness: 0.62,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.35,
    });
    this.materials.push(aniseMat, seedMat, cardamomMat, cinnamonMat, cloveMat, bayMat);
    return { aniseMat, seedMat, cardamomMat, cinnamonMat, cloveMat, bayMat };
  }

  private buildSpiceSlotMeshes(mats: ReturnType<DumSceneRig['createSpiceResources']>): void {
    // Shared unit spice geometries
    const carpelGeo = new THREE.ConeGeometry(0.022, 0.075, 6);
    carpelGeo.rotateX(Math.PI / 2);
    const seedGeo = new THREE.SphereGeometry(0.011, 8, 6);
    const podGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, -0.055),
        new THREE.Vector2(0.018, -0.032),
        new THREE.Vector2(0.026, 0),
        new THREE.Vector2(0.018, 0.032),
        new THREE.Vector2(0, 0.055),
      ],
      6
    );
    podGeo.rotateZ(Math.PI / 2);

    // Double-scrolled cinnamon quill geometry
    const cinShape = new THREE.Shape();
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 3.1;
      const r = 0.012 + (i / 32) * 0.024;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) cinShape.moveTo(px, py);
      else cinShape.lineTo(px, py);
    }
    for (let i = 32; i >= 0; i--) {
      const a = (i / 32) * Math.PI * 3.1;
      const r = 0.006 + (i / 32) * 0.024;
      cinShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    cinShape.closePath();
    const cinnamonGeo = new THREE.ExtrudeGeometry(cinShape, {
      depth: 0.24,
      bevelEnabled: false,
      curveSegments: 16,
    });
    cinnamonGeo.center();
    cinnamonGeo.rotateY(Math.PI / 2);

    const cloveStemGeo = new THREE.CylinderGeometry(0.008, 0.004, 0.068, 4);
    const cloveBudGeo = new THREE.SphereGeometry(0.014, 8, 6);
    const bayGeo = this.createCuppedLeafPlaneGeo(0.14, 0.30);

    this.geometries.push(carpelGeo, seedGeo, podGeo, cinnamonGeo, cloveStemGeo, cloveBudGeo, bayGeo);

    // Populate slots according to deterministic order matching simulation's restingSlots
    const slotKinds: SpiceKind[] = [
      'starAnise',
      'starAnise',
      'cardamom',
      'cardamom',
      'cardamom',
      'cinnamon',
      'cinnamon',
      'clove',
      'clove',
      'clove',
      'clove',
      'bayLeaf',
      'bayLeaf',
      'starAnise',
      'cardamom',
      'clove',
    ];

    for (let i = 0; i < this.spiceMeshes.length; i++) {
      const grp = this.spiceMeshes[i];
      const kind = slotKinds[i % slotKinds.length];
      if (kind === 'starAnise') {
        const hub = new THREE.Mesh(seedGeo, mats.aniseMat);
        hub.scale.set(1.4, 0.8, 1.4);
        grp.add(hub);
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          const pod = new THREE.Mesh(carpelGeo, mats.aniseMat);
          pod.position.set(Math.cos(ang) * 0.044, 0, Math.sin(ang) * 0.044);
          pod.rotation.y = -ang + Math.PI / 2;
          pod.castShadow = !this.isSoftwareGl;
          grp.add(pod);
          const seed = new THREE.Mesh(seedGeo, mats.seedMat);
          seed.position.set(Math.cos(ang) * 0.042, 0.008, Math.sin(ang) * 0.042);
          grp.add(seed);
        }
      } else if (kind === 'cardamom') {
        const pod = new THREE.Mesh(podGeo, mats.cardamomMat);
        pod.scale.setScalar(1.25);
        pod.castShadow = !this.isSoftwareGl;
        grp.add(pod);
      } else if (kind === 'cinnamon') {
        const bark = new THREE.Mesh(cinnamonGeo, mats.cinnamonMat);
        bark.castShadow = !this.isSoftwareGl;
        grp.add(bark);
      } else if (kind === 'clove') {
        const stalk = new THREE.Mesh(cloveStemGeo, mats.cloveMat);
        stalk.rotation.z = Math.PI / 2;
        const bud = new THREE.Mesh(cloveBudGeo, mats.cloveMat);
        bud.position.x = 0.036;
        stalk.castShadow = !this.isSoftwareGl;
        grp.add(stalk, bud);
      } else {
        const leaf = new THREE.Mesh(bayGeo, mats.bayMat);
        leaf.rotation.x = -Math.PI / 2;
        leaf.castShadow = !this.isSoftwareGl;
        grp.add(leaf);
      }
      grp.visible = false;
    }
  }

  private createSculptedChickenLegGeometry(): THREE.BufferGeometry {
    // Organic sculpted thigh & drumstick silhouette (no smooth capsule/plastic look)
    const pts = [
      new THREE.Vector2(0.0, -0.22),
      new THREE.Vector2(0.14, -0.17),
      new THREE.Vector2(0.21, -0.05),
      new THREE.Vector2(0.19, 0.09),
      new THREE.Vector2(0.11, 0.21),
      new THREE.Vector2(0.055, 0.30),
      new THREE.Vector2(0.04, 0.35),
      new THREE.Vector2(0.0, 0.37),
    ];
    const geo = new THREE.LatheGeometry(pts, 18);
    geo.rotateZ(-Math.PI * 0.42);
    this.perturbVertices(geo, 0.085, 73);
    geo.computeVertexNormals();
    return geo;
  }

  private perturbVertices(geo: THREE.BufferGeometry, amount: number, seed: number): void {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n =
        Math.sin(x * 16 + seed) * Math.cos(y * 14 - seed) * 0.6 +
        Math.sin(z * 19 + x * 11) * 0.4;
      const factor = 1 + n * amount;
      pos.setXYZ(i, x * factor, y * (1 + n * amount * 0.7), z * factor);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  private createContinuousAttaRingGeometry(
    ringRadius: number,
    yCenter: number,
    tubeRadius: number,
    seamGapAngleRad: number
  ): THREE.BufferGeometry {
    const tubularSegs = 160;
    const radialSegs = 18;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= tubularSegs; i++) {
      const u = i / tubularSegs;
      const theta = u * Math.PI * 2;
      const gapDiff = Math.abs(
        Math.atan2(Math.sin(theta - seamGapAngleRad), Math.cos(theta - seamGapAngleRad))
      );
      // Natural tiny steam pinhole indent at the seam gap while keeping ring 100% continuous
      const gapPinch = gapDiff < 0.14 ? 0.55 + 0.45 * (gapDiff / 0.14) : 1.0;
      const organicR =
        ringRadius +
        Math.sin(theta * 5.0 + 0.4) * 0.004 +
        Math.cos(theta * 11.0 - 0.8) * 0.003;
      const organicTube =
        tubeRadius *
        (0.92 + 0.14 * Math.sin(theta * 7.0 + 1.1) + 0.09 * Math.cos(theta * 17.0)) *
        gapPinch;

      const cx = Math.cos(theta) * organicR;
      const cz = Math.sin(theta) * organicR;
      const rx = Math.cos(theta);
      const rz = Math.sin(theta);

      for (let j = 0; j <= radialSegs; j++) {
        const v = j / radialSegs;
        const phi = v * Math.PI * 2;
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);
        // Smoothly flatten inner lid side & squeeze lower apron onto pot outer wall (zero step discontinuity)
        const apron = Math.max(0, -sinP) * Math.max(0, cosP);
        const squeezeOut = 1.0 + Math.max(0, -sinP) * 0.18;
        const thumbBump =
          1.0 + 0.08 * Math.sin(theta * 18.0 + sinP * 1.4) * Math.max(0, cosP * 0.6 + 0.4);
        const radOff = organicTube * squeezeOut * thumbBump * (cosP * 0.88);
        const yOff = organicTube * (sinP * 0.78 - apron * 0.22);

        positions.push(cx + rx * radOff, yCenter + yOff, cz + rz * radOff);
        uvs.push(u, v);
      }
    }

    const stride = radialSegs + 1;
    for (let i = 0; i < tubularSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  private createBentBasmatiGrainGeometry(): THREE.BufferGeometry {
    const pts = [
      new THREE.Vector2(0.0, -0.043),
      new THREE.Vector2(0.0056, -0.028),
      new THREE.Vector2(0.0086, -0.011),
      new THREE.Vector2(0.0092, 0.0),
      new THREE.Vector2(0.0086, 0.011),
      new THREE.Vector2(0.0056, 0.028),
      new THREE.Vector2(0.0, 0.043),
    ];
    const geo = new THREE.LatheGeometry(pts, 10);
    geo.rotateX(Math.PI / 2);
    // Slight natural crescent bend of cooked aged basmati grain
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const t = z / 0.043;
      pos.setX(i, pos.getX(i) + (1 - t * t) * 0.0038);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  private createSoftRadialGlowTexture(hexColor: string): THREE.CanvasTexture {
    const s = 128;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const col = new THREE.Color(hexColor);
    const r = Math.round(col.r * 255);
    const g = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);
    const grad = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.65)`);
    grad.addColorStop(0.45, `rgba(${r},${g},${b},0.28)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createCurledBiristaGeo(): THREE.BufferGeometry {
    // Flattened curled crispy onion ribbon (NOT a round worm tube!)
    const geo = new THREE.PlaneGeometry(0.11, 0.024, 12, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / 0.055; // -1..1
      const v = pos.getY(i) / 0.012; // -1..1
      const taper = Math.max(0.18, Math.cos(u * Math.PI * 0.46));
      const arcAngle = u * 1.18;
      const radius = 0.044 + v * 0.011 * taper;
      const x = Math.sin(arcAngle) * radius;
      const z = (Math.cos(arcAngle) - 0.68) * radius;
      const crinkleY =
        Math.sin(u * 9.5) * 0.0055 + v * 0.0045 * Math.cos(u * 4.2) + (1 - taper) * 0.006;
      pos.setXYZ(i, x, crinkleY, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  private createCuppedLeafPlaneGeo(w: number, h: number): THREE.BufferGeometry {
    const geo = new THREE.PlaneGeometry(w, h, 5, 7);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const nx = x / Math.max(1e-4, w * 0.5);
      const ny = y / Math.max(1e-4, h * 0.5);
      // Organic botanical midrib cup + asymmetric tip curl (never flat card)
      const z =
        Math.abs(nx) * 0.018 -
        ny * ny * 0.020 +
        Math.sin(ny * 4.2 + nx * 1.8) * 0.006;
      pos.setZ(i, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  sync(sim: DumPhysicsSimulation, snapshot: DumTimelineSnapshot, elapsedSec: number, camera: THREE.Camera): void {
    const t = snapshot.introTimeSec;
    const isIntro = snapshot.inIntro;

    // 1. Backdrop & Embers lighting + thermal pulse
    this.backdropMat.uniforms.uTime.value = elapsedSec;
    this.backdropMat.uniforms.uEmberGlow.value = snapshot.emberIntensity;
    this.emberMat.uniforms.uTime.value = elapsedSec;
    this.emberMat.uniforms.uEmberIntensity.value = snapshot.emberIntensity;

    const flicker = 0.94 + 0.06 * Math.sin(elapsedSec * 2.1);
    this.emberLight.intensity = 2.4 * snapshot.emberIntensity * flicker;
    this.keyLight.intensity = 2.55 * (1 - snapshot.emberDim * 0.35);
    this.fillLight.intensity = 1.35 * (1 - snapshot.emberDim * 0.40);
    this.rimLight.intensity = 1.15 * (1 - snapshot.emberDim * 0.30);

    // Table smoothly joins under pot/brazier by Shot 3
    this.tableGroup.visible = sim.tableBlend > 0.02 || !isIntro;
    this.tableMat.opacity = 1;
    this.potWideShadow.visible = this.tableGroup.visible;
    this.potContactShadow.visible = true;
    this.potCopperBounce.visible = this.tableGroup.visible;

    // 2. Pot height & contact shadows
    const potBaseY = DUM_TABLE_TOP_Y_SCENE + 0.072 + dumMetersToScene(sim.potYOffsetM);
    this.potGroup.position.set(0, potBaseY, 0);
    this.potGroup.rotation.z = sim.potTiltRad;
    this.potCenterWorld.set(0, potBaseY + 0.45, 0);

    const dropShadowScale = Math.max(0.65, 1 - sim.potYOffsetM * 1.4);
    this.potContactShadow.scale.setScalar(1.92 * dropShadowScale);

    // 3. Heavy Copper Lid
    this.lidGroup.visible = sim.lidVisible;
    if (sim.lidVisible) {
      this.lidGroup.position.set(
        dumMetersToScene(sim.lidOffsetXM),
        dumMetersToScene(sim.lidYM),
        dumMetersToScene(sim.lidOffsetZM)
      );
      this.lidGroup.rotation.set(sim.lidTiltXRad, 0, sim.lidTiltZRad);

      this.lidContactShadow.visible = this.tableGroup.visible && sim.lidClosedFraction < 0.7;
      this.lidContactShadow.position.set(
        dumMetersToScene(sim.lidOffsetXM) + 0.25,
        DUM_TABLE_TOP_Y_SCENE + 0.004,
        dumMetersToScene(sim.lidOffsetZM) - 0.1
      );
    } else {
      this.lidContactShadow.visible = false;
    }

    // 4. Single Continuous Closed Wheat Dough Ring (zero cut seams; grows seamlessly & lifts/cracks subtly)
    const showDough =
      sim.doughSealProgress > 0.02 ||
      (isIntro && t >= 5.18 && t < 8.4 && sim.doughCrackProgress < 0.96);
    if (!showDough) {
      this.doughRingMesh.visible = false;
    } else {
      this.doughRingMesh.visible = true;
      const sealFrac = Math.min(1, Math.max(0, sim.doughSealProgress));
      // Draw exact contiguous fraction of closed ring indices
      const triCount = Math.floor((this.doughRingIndexCount / 3) * sealFrac);
      this.doughRingMesh.geometry.setDrawRange(0, Math.max(0, triCount * 3));
      const crackLift = sim.doughCrackProgress * 0.08;
      const crackScale = Math.max(0.01, 1 - sim.doughCrackProgress * 0.42);
      this.doughRingMesh.position.set(0, crackLift, 0);
      this.doughRingMesh.scale.set(
        1 + sim.doughCrackProgress * 0.08,
        crackScale,
        1 + sim.doughCrackProgress * 0.08
      );
    }

    // 5. Chicken Chunks
    const showChickens = !isIntro || t >= 1.50;
    for (let i = 0; i < this.chickenMeshes.length; i++) {
      const cm = this.chickenMeshes[i];
      const cs = sim.chickenChunks[i];
      if (!showChickens || (isIntro && t < cs.releaseSec)) {
        cm.visible = false;
        continue;
      }
      cm.visible = true;
      cm.position.set(dumMetersToScene(cs.x), dumMetersToScene(cs.y), dumMetersToScene(cs.z));
      cm.rotation.set(cs.rotX, cs.rotY, cs.rotZ);
      cm.scale.setScalar(cs.scale);
    }

    // 6. Basmati Rice Cushion & 3,000 Instanced Long Grains + Saffron Milk Soak Colors
    const riceStarted = !isIntro || t >= 2.15;
    this.riceInstanced.visible = riceStarted;
    this.riceMoundMesh.visible = riceStarted;
    if (riceStarted) {
      const cushionFill = isIntro ? Math.min(1, Math.max(0.01, (t - 2.3) / 1.0)) : 1;
      this.riceMoundMesh.scale.set(1, cushionFill, 1);

      const grains = sim.riceGrains;
      const allStaticSettled = (!isIntro || t >= 4.6) && this.lastRiceUpdatedAll;
      if (!allStaticSettled) {
        const innerSafeMaxM = DUM_PHYSICS.potRimInnerRadiusM * 0.90;
        for (let i = 0; i < grains.length; i++) {
          const g = grains[i];
          if (isIntro && t < g.releaseSec) {
            this._dummy.scale.setScalar(0.0001);
            this._dummy.updateMatrix();
            this.riceInstanced.setMatrixAt(i, this._dummy.matrix);
            continue;
          }
          // Strict inner-wall clamp so zero rice grains ever poke through copper wall
          const wallMax = Math.min(innerSafeMaxM, potInnerRadiusAtYM(g.y) - 0.006);
          const rCur = Math.hypot(g.x, g.z);
          const scaleClamp = rCur > wallMax && rCur > 1e-4 ? wallMax / rCur : 1;
          const gx = g.x * scaleClamp;
          const gz = g.z * scaleClamp;

          this._dummy.position.set(
            dumMetersToScene(gx),
            dumMetersToScene(g.y),
            dumMetersToScene(gz)
          );
          // Fully random orientation (no top-down pinwheel)
          const hashYaw = ((i * 2654435761) % 6283) * 0.001;
          this._dummy.rotation.set(g.rotX, hashYaw + g.rotY * 0.4, g.rotZ);
          const lenVar = 0.8 + ((i * 73) % 100) / 100 * 0.5;
          const thickVar = 0.86 + ((i * 41) % 100) / 100 * 0.28;
          this._dummy.scale.set(g.scaleX * thickVar, g.scaleY * thickVar, g.scaleZ * lenVar);
          this._dummy.updateMatrix();
          this.riceInstanced.setMatrixAt(i, this._dummy.matrix);

          // Smooth organic saffron marbling (no stark hard-edged stripe) + ±7% HSL jitter + rim & crevice AO
          const nx = gx / innerSafeMaxM;
          const nz = gz / innerSafeMaxM;
          const marbleA =
            Math.sin(nx * 3.1 + Math.cos(nz * 2.6) * 1.45) * 0.5 +
            Math.cos(nz * 3.4 - nx * 2.0) * 0.5;
          const marbleB = Math.sin(nx * 5.8 - nz * 4.2 + marbleA * 1.8) * 0.5 + 0.5;
          const rawMix = Math.max(0, Math.min(1, (marbleA * 0.55 + marbleB * 0.45 - 0.18) * 1.45));
          const saffronBlend = rawMix * rawMix * (3 - 2 * rawMix);
          const grainRand = ((i * 31) % 100) / 100;
          this._color.copy(this._whitePal[i % this._whitePal.length]);
          if (saffronBlend > 0.05) {
            const targetPal = grainRand > 0.48 ? this._saffronPal : this._goldPal;
            this._color.lerp(targetPal[i % targetPal.length], saffronBlend * 0.88);
          } else if (grainRand > 0.90) {
            this._color.lerp(this._goldPal[i % this._goldPal.length], 0.45);
          }
          const hslShift = (((i * 97) % 100) / 100 - 0.5) * 0.07;
          this._color.offsetHSL(hslShift * 0.25, hslShift * 0.55, hslShift * 1.1);
          // Subtle crevice depth between grains + mound AO darkening toward inner copper wall
          const creviceShade = 0.84 + 0.16 * (((i * 53) % 100) / 100);
          const aoFactor = Math.max(0.60, 1.0 - Math.max(0, (rCur / innerSafeMaxM - 0.55) / 0.45) * 0.36);
          this._color.multiplyScalar(aoFactor * creviceShade);
          if (g.soakFactor > 0.01) {
            this._color.lerp(this._soakTargetColor, g.soakFactor * 0.52);
          }
          this.riceInstanced.setColorAt(i, this._color);
        }
        this.riceInstanced.instanceMatrix.needsUpdate = true;
        if (this.riceInstanced.instanceColor) this.riceInstanced.instanceColor.needsUpdate = true;
        if (!isIntro || t >= 4.6) {
          this.lastRiceUpdatedAll = true;
        }
      }
    }

    // 7. Birista (clumped flattened ribbons), Mint, Coriander & 10 Draped Saffron Strands
    const garnishStarted = !isIntro || t >= 3.12;
    this.biristaInstanced.visible = garnishStarted;
    this.mintInstanced.visible = garnishStarted;
    this.corianderInstanced.visible = garnishStarted;
    this.saffronStrandsGroup.visible = garnishStarted;
    if (garnishStarted) {
      let bIdx = 0;
      let mIdx = 0;
      let cIdx = 0;
      const clumpCenters: Array<[number, number]> = [
        [-0.025, 0.018],
        [0.032, -0.014],
        [-0.012, -0.038],
      ];
      for (let i = 0; i < sim.garnishPieces.length; i++) {
        const gp = sim.garnishPieces[i];
        const ready = !isIntro || t >= gp.releaseSec;
        if (!ready) {
          this._dummy.scale.setScalar(0.0001);
        } else {
          let gx = gp.x;
          let gz = gp.z;
          let gy = gp.y;
          // Pull birista loosely into 3 appetizing food-styled clumps resting cleanly on top of rice
          if (gp.kind === 'birista') {
            const cc = clumpCenters[bIdx % clumpCenters.length];
            gx = gp.x * 0.46 + cc[0] * 0.54;
            gz = gp.z * 0.46 + cc[1] * 0.54;
            if (!isIntro || t >= 3.55) gy = ricePileHeightAtM(gx, gz) + 0.014;
          }
          this._dummy.position.set(
            dumMetersToScene(gx),
            dumMetersToScene(gy),
            dumMetersToScene(gz)
          );
          this._dummy.rotation.set(gp.rotX, gp.rotY, gp.rotZ);
          const sVar = gp.kind === 'birista' ? 1.05 + (bIdx % 4) * 0.18 : gp.scale * (0.88 + (i % 5) * 0.1);
          this._dummy.scale.setScalar(gp.kind === 'birista' ? sVar * 1.38 : sVar);
        }
        this._dummy.updateMatrix();
        if (gp.kind === 'birista') {
          if (bIdx < 44) {
            this.biristaInstanced.setMatrixAt(bIdx, this._dummy.matrix);
            this.biristaInstanced.setColorAt(bIdx, this._biristaPal[bIdx % this._biristaPal.length]);
            bIdx++;
          }
        } else if (gp.kind === 'mint') {
          if (mIdx < 9) {
            this.mintInstanced.setMatrixAt(mIdx, this._dummy.matrix);
            this.mintInstanced.setColorAt(mIdx, this._leafTint[mIdx % this._leafTint.length]);
            mIdx++;
          }
        } else {
          if (cIdx < 9) {
            this.corianderInstanced.setMatrixAt(cIdx, this._dummy.matrix);
            this.corianderInstanced.setColorAt(cIdx, this._leafTint[cIdx % this._leafTint.length]);
            cIdx++;
          }
        }
      }
      // Hide unused birista slots cleanly
      this._dummy.scale.setScalar(0.0001);
      this._dummy.updateMatrix();
      for (; bIdx < 48; bIdx++) {
        this.biristaInstanced.setMatrixAt(bIdx, this._dummy.matrix);
      }
      this.biristaInstanced.instanceMatrix.needsUpdate = true;
      if (this.biristaInstanced.instanceColor) this.biristaInstanced.instanceColor.needsUpdate = true;
      this.mintInstanced.instanceMatrix.needsUpdate = true;
      if (this.mintInstanced.instanceColor) this.mintInstanced.instanceColor.needsUpdate = true;
      this.corianderInstanced.instanceMatrix.needsUpdate = true;
      if (this.corianderInstanced.instanceColor) this.corianderInstanced.instanceColor.needsUpdate = true;
    }

    // 8. Curved Liquid Saffron Milk Pour & Feathered Soak Glow (zero stiff vertical bar)
    this.steamMat.uniforms.uTime.value = elapsedSec;
    this.saffronStreamMat.uniforms.uTime.value = elapsedSec;
    if (sim.saffronPourAlpha > 0.02) {
      const topY = dumMetersToScene(sim.saffronStreamTopYM);
      const botY = dumMetersToScene(sim.saffronStreamBottomYM);
      const len = Math.max(0.05, topY - botY);
      this.saffronStreamMesh.visible = true;
      this.saffronStreamMesh.position.set(-0.02, botY + len * 0.5, 0);
      this.saffronStreamMesh.scale.set(
        sim.saffronPourAlpha * 0.85,
        len,
        sim.saffronPourAlpha * 0.85
      );
      this.saffronStreamMat.uniforms.uAlpha.value = sim.saffronPourAlpha;

      this.saffronSoakRing.visible = sim.saffronSoakRadiusM > 0.005;
      const soakScale = dumMetersToScene(sim.saffronSoakRadiusM) / 0.14;
      this.saffronSoakRing.scale.setScalar(Math.max(0.08, soakScale));
      this.saffronSoakMat.opacity = 0.28 * sim.saffronPourAlpha;
    } else {
      this.saffronStreamMesh.visible = false;
      this.saffronSoakRing.visible = false;
    }

    // 9. Depth-Sorted Camera-Facing ShaderMaterial Steam Particles (opacity 0.10-0.22, noise-eroded soft alpha)
    const camQuat = camera.quaternion;
    camera.getWorldPosition(this._tmpCamVec);
    const opacArr = this.steamOpacityAttr.array as Float32Array;
    const seedArr = this.steamSeedAttr.array as Float32Array;
    const lifeArr = this.steamLifeAttr.array as Float32Array;
    const depths: number[] = [];

    for (let i = 0; i < sim.steamParticles.length; i++) {
      const sp = sim.steamParticles[i];
      this._tmpPartVec.set(dumMetersToScene(sp.x), dumMetersToScene(sp.y), dumMetersToScene(sp.z));
      depths.push(this._tmpPartVec.distanceToSquared(this._tmpCamVec));
      this.steamOrderIndices[i] = i;
    }
    this.steamOrderIndices.sort((a, b) => depths[b] - depths[a]);

    let activeSteamCount = 0;
    for (let slot = 0; slot < sim.steamParticles.length; slot++) {
      const i = this.steamOrderIndices[slot];
      const sp = sim.steamParticles[i];
      if (!sp.active || sp.opacity <= 0.005) {
        this._dummy.scale.setScalar(0.0001);
        this._dummy.updateMatrix();
        this.steamInstanced.setMatrixAt(slot, this._dummy.matrix);
        opacArr[slot] = 0;
        continue;
      }
      activeSteamCount++;
      const lifeNorm = Math.min(1, sp.ageSec / Math.max(0.05, sp.lifeSec));
      const curlX = Math.sin(elapsedSec * 1.15 + sp.seed * 6.2) * 0.025 * lifeNorm;
      const curlZ = Math.cos(elapsedSec * 0.92 + sp.seed * 5.4) * 0.018 * lifeNorm;
      this._dummy.position.set(
        dumMetersToScene(sp.x) + curlX,
        dumMetersToScene(sp.y),
        dumMetersToScene(sp.z) + curlZ
      );
      this._dummy.quaternion.copy(camQuat);
      this._dummy.rotateZ(sp.rot);
      const expand = 0.85 + Math.pow(lifeNorm, 0.72) * 1.15;
      const sc = dumMetersToScene(sp.radius) * 1.85 * expand;
      this._dummy.scale.set(sc, sc * 1.12, 1);
      this._dummy.updateMatrix();
      this.steamInstanced.setMatrixAt(slot, this._dummy.matrix);
      // Visible photorealistic steam: soft pinhole hiss when sealed, billowing aromatic bloom on lift
      const capAlpha = sp.mode === 'seam' ? 0.28 : 0.40;
      opacArr[slot] = Math.min(capAlpha, sp.opacity * (sp.mode === 'seam' ? 0.58 : 0.64));
      seedArr[slot] = sp.seed;
      lifeArr[slot] = lifeNorm;
    }
    this.steamInstanced.visible = activeSteamCount > 0;
    if (activeSteamCount > 0) {
      this.steamInstanced.instanceMatrix.needsUpdate = true;
      this.steamOpacityAttr.needsUpdate = true;
      this.steamSeedAttr.needsUpdate = true;
      this.steamLifeAttr.needsUpdate = true;
    }

    // 10. Sculpted 3D Whole Spices (swirl cleanly around pot -> settle on table with contact shadows)
    const showSpices = !isIntro || t >= 8.95;
    for (let i = 0; i < this.spiceMeshes.length; i++) {
      const sm = this.spiceMeshes[i];
      const sh = this.spiceShadows[i];
      const sp = sim.spices[i];
      if (!showSpices || !sp) {
        sm.visible = false;
        sh.visible = false;
        continue;
      }
      sm.visible = true;
      const sx = dumMetersToScene(sp.x);
      const sy = DUM_TABLE_TOP_Y_SCENE + dumMetersToScene(sp.y);
      const sz = dumMetersToScene(sp.z);
      sm.position.set(sx, sy, sz);
      sm.rotation.set(sp.rotX, sp.rotY, sp.rotZ);
      sm.scale.setScalar(sp.scale * 1.42);

      // Contact shadow appears cleanly as each spice drops close to table
      const hAboveTable = sp.y;
      const shAlpha = hAboveTable < 0.06 ? 1 - hAboveTable / 0.06 : 0;
      sh.visible = this.tableGroup.visible && shAlpha > 0.04;
      sh.position.set(sx, DUM_TABLE_TOP_Y_SCENE + 0.004, sz);
      sh.scale.setScalar(0.24 * sp.scale * (0.7 + shAlpha * 0.3));
    }
  }

  getRiceUpdatedAllFlag(): boolean {
    return this.lastRiceUpdatedAll;
  }

  resetRiceDirtyFlag(): void {
    this.lastRiceUpdatedAll = false;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const d of this.disposables) d.dispose();
    if (this.reflector) {
      this.reflector.dispose?.();
    }
  }
}
