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

  // Handi Pot + Lid + Dough Seal
  private readonly potGroup = new THREE.Group();
  private readonly lidGroup = new THREE.Group();
  private readonly lidContactShadow: THREE.Mesh;
  private readonly potContactShadow: THREE.Mesh;
  private readonly potWideShadow: THREE.Mesh;
  private readonly doughSegments: THREE.Mesh[] = [];
  private readonly doughMat: THREE.MeshStandardMaterial;

  // Ingredients inside Pot
  private readonly riceMoundMesh: THREE.Mesh;
  private readonly riceInstanced: THREE.InstancedMesh;
  private readonly chickenMeshes: THREE.Mesh[] = [];
  private readonly biristaInstanced: THREE.InstancedMesh;
  private readonly mintInstanced: THREE.InstancedMesh;
  private readonly corianderInstanced: THREE.InstancedMesh;
  private readonly saffronStreamMesh: THREE.Mesh;
  private readonly saffronStreamMat: THREE.MeshPhysicalMaterial;
  private readonly saffronSoakRing: THREE.Mesh;
  private readonly saffronSoakMat: THREE.MeshBasicMaterial;

  // Steam & Spices
  private readonly steamInstanced: THREE.InstancedMesh;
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
    new THREE.Color('#F3EAD8'),
    new THREE.Color('#EAE0CA'),
    new THREE.Color('#DFD3B9'),
  ];
  private readonly _goldPal = [
    new THREE.Color('#EBB634'),
    new THREE.Color('#DDA21F'),
    new THREE.Color('#F2C850'),
  ];
  private readonly _saffronPal = [
    new THREE.Color('#D96E12'),
    new THREE.Color('#C45A0C'),
    new THREE.Color('#E88518'),
  ];
  private readonly _soakTargetColor = new THREE.Color('#DF7814');
  private readonly _biristaPal = [
    new THREE.Color('#5A240A'),
    new THREE.Color('#7C350E'),
    new THREE.Color('#A25118'),
    new THREE.Color('#3A1405'),
  ];
  private readonly _leafTint = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#e6f6dc'),
    new THREE.Color('#ccebb8'),
  ];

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

    this.potContactShadow = new THREE.Mesh(shadowPlaneGeo, contactShadowMat);
    this.potContactShadow.position.set(0, DUM_TABLE_TOP_Y_SCENE + 0.004, 0);
    this.potContactShadow.scale.setScalar(1.95);
    this.potWideShadow = new THREE.Mesh(shadowPlaneGeo, wideShadowMat);
    this.potWideShadow.position.set(0.14, DUM_TABLE_TOP_Y_SCENE + 0.003, 0.06);
    this.potWideShadow.scale.set(2.9, 1, 2.55);
    this.root.add(this.potWideShadow, this.potContactShadow);

    // 5. Hammered Copper Handi Pot (bottom seated cleanly above brazier coals at y = +0.072)
    this.potGroup.position.set(0, DUM_TABLE_TOP_Y_SCENE + 0.072, 0);
    this.root.add(this.potGroup);

    const potCopperMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.potCopperMaps.map,
      normalMap: this.potCopperMaps.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: this.potCopperMaps.roughnessMap,
      roughness: 0.36,
      metalness: 0.78,
      envMapIntensity: 0.96,
    });
    const handleCopperMat = new THREE.MeshStandardMaterial({
      color: 0xdf945b,
      normalMap: this.lidCopperMaps.normalMap,
      normalScale: new THREE.Vector2(0.20, 0.20),
      roughness: 0.34,
      metalness: 0.82,
      envMapIntensity: 1.0,
    });
    const innerTinMat = new THREE.MeshStandardMaterial({
      color: 0x3b2214,
      roughness: 0.64,
      metalness: 0.55,
      side: THREE.BackSide,
      envMapIntensity: 0.38,
    });
    const innerFloorMat = new THREE.MeshStandardMaterial({
      color: 0x351e12,
      roughness: 0.68,
      metalness: 0.45,
      side: THREE.FrontSide,
      envMapIntensity: 0.32,
    });
    this.materials.push(potCopperMat, handleCopperMat, innerTinMat, innerFloorMat);

    const hMax = dumMetersToScene(DUM_PHYSICS.potRimYM); // ~0.972
    const profilePts: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const y = u * hMax;
      const r = dumMetersToScene(potInnerRadiusAtYM(u * DUM_PHYSICS.potRimYM)) + 0.025;
      if (i === 0) profilePts.push(new THREE.Vector2(0, 0));
      profilePts.push(new THREE.Vector2(i === 0 ? r * 0.86 : r, y));
    }
    const potGeo = new THREE.LatheGeometry(profilePts, 56, -Math.PI, Math.PI * 2);
    smoothLatheNormals(potGeo, 56, profilePts.length);
    potGeo.computeTangents();
    this.geometries.push(potGeo);
    const potMesh = new THREE.Mesh(potGeo, potCopperMat);
    potMesh.castShadow = !this.isSoftwareGl;
    potMesh.receiveShadow = !this.isSoftwareGl;
    this.potGroup.add(potMesh);

    // Interior kalai wall lining + solid opaque inner floor disc so coals NEVER peek through from above
    const innerPts = profilePts.map((pt, idx) =>
      idx === 0 ? new THREE.Vector2(0, 0.045) : new THREE.Vector2(Math.max(0.02, pt.x - 0.022), pt.y)
    );
    const innerGeo = new THREE.LatheGeometry(innerPts, 48, -Math.PI, Math.PI * 2);
    const innerFloorGeo = new THREE.CircleGeometry(dumMetersToScene(0.068), 36);
    innerFloorGeo.rotateX(-Math.PI / 2);
    this.geometries.push(innerGeo, innerFloorGeo);
    const innerMesh = new THREE.Mesh(innerGeo, innerTinMat);
    innerMesh.receiveShadow = !this.isSoftwareGl;
    const innerFloorMesh = new THREE.Mesh(innerFloorGeo, innerFloorMat);
    innerFloorMesh.position.y = 0.048;
    innerFloorMesh.receiveShadow = !this.isSoftwareGl;
    this.potGroup.add(innerMesh, innerFloorMesh);

    // Rolled lip rim + brass-copper loop handles
    const rimRadius = dumMetersToScene(DUM_PHYSICS.potRimInnerRadiusM) + 0.02;
    const rimTorusGeo = new THREE.TorusGeometry(rimRadius, 0.042, 14, 56);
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
    const hLeftGeo = new THREE.TubeGeometry(buildHandle(-1), 24, 0.036, 10, false);
    const hRightGeo = new THREE.TubeGeometry(buildHandle(1), 24, 0.036, 10, false);
    const rivetGeo = new THREE.CylinderGeometry(0.052, 0.06, 0.028, 12);
    rivetGeo.rotateZ(Math.PI / 2);
    this.geometries.push(hLeftGeo, hRightGeo, rivetGeo);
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
      const riv = new THREE.Mesh(rivetGeo, potCopperMat);
      riv.position.set(px, py, 0);
      this.potGroup.add(riv);
    }

    // 6. Heavy Domed Hammered Copper Dum Lid
    const lidMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.lidCopperMaps.map,
      normalMap: this.lidCopperMaps.normalMap,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughnessMap: this.lidCopperMaps.roughnessMap,
      roughness: 0.34,
      metalness: 0.80,
      envMapIntensity: 0.98,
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
    ]).getPoints(28);
    const lidGeo = new THREE.LatheGeometry(lidPts, 52, -Math.PI, Math.PI * 2);
    smoothLatheNormals(lidGeo, 52, lidPts.length);
    lidGeo.computeTangents();
    const knobStemGeo = new THREE.CylinderGeometry(0.036, 0.052, 0.11, 16);
    const knobHeadGeo = new THREE.SphereGeometry(0.095, 18, 16);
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

    // 7. Continuous Hand-Pinched Wheat Dough (`atta`) Seal Collar (overlaps cleanly with 1 pinhole seam gap)
    this.doughMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.doughMaps.map,
      normalMap: this.doughMaps.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: this.doughMaps.roughnessMap,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });
    this.materials.push(this.doughMat);

    const segCount = 22;
    const span = (Math.PI * 2) / segCount;
    const doughArcGeo = new THREE.TorusGeometry(rimRadius + 0.025, 0.044, 10, 12, span * 1.18);
    doughArcGeo.rotateX(Math.PI / 2);
    this.geometries.push(doughArcGeo);

    for (let i = 0; i < segCount; i++) {
      const seg = new THREE.Mesh(doughArcGeo, this.doughMat);
      const centerAngle = i * span;
      seg.position.set(0, hMax + 0.005, 0);
      const gapDiff = Math.abs(
        Math.atan2(
          Math.sin(centerAngle - DUM_PHYSICS.seamGapAngleRad),
          Math.cos(centerAngle - DUM_PHYSICS.seamGapAngleRad)
        )
      );
      seg.scale.set(1, gapDiff < 0.16 ? 0.54 : 1.0, 1);
      seg.rotation.y = -centerAngle;
      seg.visible = false;
      this.doughSegments.push(seg);
      this.potGroup.add(seg);
    }

    // 8. Interior Textured Cooked Rice Cushion & 3,000+ Instanced Tapered Basmati Grains
    const cushionPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const rn = i / 14;
      const rM = rn * (DUM_PHYSICS.potRimInnerRadiusM * 0.94);
      const yM = ricePileHeightAtM(rM, 0) - 0.006;
      cushionPts.push(new THREE.Vector2(dumMetersToScene(rM), dumMetersToScene(yM)));
    }
    const cushionGeo = new THREE.LatheGeometry(cushionPts, 36);
    this.geometries.push(cushionGeo);
    const cushionMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.riceBedMaps.map,
      normalMap: this.riceBedMaps.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.riceBedMaps.roughnessMap,
      roughness: 0.82,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.25,
    });
    this.materials.push(cushionMat);
    this.riceMoundMesh = new THREE.Mesh(cushionGeo, cushionMat);
    this.riceMoundMesh.receiveShadow = !this.isSoftwareGl;
    this.riceMoundMesh.scale.set(1, 0.001, 1);
    this.potGroup.add(this.riceMoundMesh);

    const grainPts = [
      new THREE.Vector2(0.0, -0.042),
      new THREE.Vector2(0.0068, -0.022),
      new THREE.Vector2(0.0098, 0.0),
      new THREE.Vector2(0.0068, 0.022),
      new THREE.Vector2(0.0, 0.042),
    ];
    const grainGeo = new THREE.LatheGeometry(grainPts, 6);
    grainGeo.rotateX(Math.PI / 2);
    grainGeo.computeVertexNormals();
    const grainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.24,
    });
    this.geometries.push(grainGeo);
    this.materials.push(grainMat);

    this.riceInstanced = new THREE.InstancedMesh(grainGeo, grainMat, this.spec.riceCount);
    this.riceInstanced.frustumCulled = false;
    this.riceInstanced.receiveShadow = !this.isSoftwareGl;
    this.potGroup.add(this.riceInstanced);

    // 9. Rough, Browned, Moist Masala Chicken Pieces (never glossy plastic!)
    const chickenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.chickenMaps.map,
      normalMap: this.chickenMaps.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.chickenMaps.roughnessMap,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.34,
    });
    this.materials.push(chickenMat);

    // Build sculpted tangdi leg quarter for hero piece 0 + plump marinated chunks for pieces 1..4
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

    // 10. Crispy Caramelized Birista & Cutout Veined Mint & Coriander Sprigs
    const biristaGeo = this.createCurledBiristaGeo();
    const biristaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.48,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.3,
    });
    this.geometries.push(biristaGeo);
    this.materials.push(biristaMat);
    this.biristaInstanced = new THREE.InstancedMesh(biristaGeo, biristaMat, 48);
    this.biristaInstanced.frustumCulled = false;
    this.potGroup.add(this.biristaInstanced);

    const leafBladeGeo = this.createCuppedLeafPlaneGeo(0.16, 0.22);
    const mintMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.herbSpiceMaps.mintMap,
      alphaTest: 0.42,
      roughness: 0.56,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.38,
    });
    const corianderMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.herbSpiceMaps.corianderMap,
      alphaTest: 0.42,
      roughness: 0.58,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.35,
    });
    this.geometries.push(leafBladeGeo);
    this.materials.push(mintMat, corianderMat);

    this.mintInstanced = new THREE.InstancedMesh(leafBladeGeo, mintMat, 9);
    this.mintInstanced.frustumCulled = false;
    this.corianderInstanced = new THREE.InstancedMesh(leafBladeGeo, corianderMat, 9);
    this.corianderInstanced.frustumCulled = false;
    this.potGroup.add(this.mintInstanced, this.corianderInstanced);

    // 11. Saffron Milk Pour Stream & Soak Ring (Shot 2: 3.62-4.44 s)
    const streamGeo = new THREE.CylinderGeometry(0.011, 0.034, 1.0, 14, 1, false);
    this.geometries.push(streamGeo);
    this.saffronStreamMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6b22c,
      emissive: 0x7a3a06,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.0,
      transparent: true,
      opacity: 0.92,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });
    this.materials.push(this.saffronStreamMat);
    this.saffronStreamMesh = new THREE.Mesh(streamGeo, this.saffronStreamMat);
    this.saffronStreamMesh.visible = false;
    this.potGroup.add(this.saffronStreamMesh);

    const soakGeo = new THREE.RingGeometry(0.02, 0.14, 32);
    soakGeo.rotateX(-Math.PI / 2);
    this.geometries.push(soakGeo);
    this.saffronSoakMat = new THREE.MeshBasicMaterial({
      color: 0xf08c18,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.materials.push(this.saffronSoakMat);
    this.saffronSoakRing = new THREE.Mesh(soakGeo, this.saffronSoakMat);
    this.saffronSoakRing.position.y = dumMetersToScene(DUM_PHYSICS.ricePeakHeightM) + 0.015;
    this.saffronSoakRing.visible = false;
    this.potGroup.add(this.saffronSoakRing);

    // 12. Buoyant Curl-Noise Steam Plumes
    const steamGeo = new THREE.PlaneGeometry(1, 1.25);
    const steamMat = new THREE.MeshBasicMaterial({
      map: this.steamTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.geometries.push(steamGeo);
    this.materials.push(steamMat);
    this.steamInstanced = new THREE.InstancedMesh(steamGeo, steamMat, this.spec.steamCount);
    this.steamInstanced.frustumCulled = false;
    this.steamInstanced.renderOrder = 6;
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

  private createCurledBiristaGeo(): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.042, 0.003, 0.008),
      new THREE.Vector3(-0.014, 0.011, -0.010),
      new THREE.Vector3(0.016, 0.008, 0.012),
      new THREE.Vector3(0.044, 0.002, -0.006),
    ]);
    return new THREE.TubeGeometry(curve, 10, 0.0042, 5, false);
  }

  private createCuppedLeafPlaneGeo(w: number, h: number): THREE.BufferGeometry {
    const geo = new THREE.PlaneGeometry(w, h, 3, 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const nx = x / Math.max(1e-4, w * 0.5);
      const ny = y / Math.max(1e-4, h * 0.5);
      // Organic botanical midrib cup + slight arch along blade
      const z = Math.abs(nx) * 0.012 - ny * ny * 0.014;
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

    // 4. Wheat Dough Rim Collar & Cracking Shards
    const showDough = sim.doughSealProgress > 0.02 || (isIntro && t >= 5.18 && t < 8.4 && sim.doughCrackProgress < 0.98);
    const hMax = dumMetersToScene(DUM_PHYSICS.potRimYM);
    for (let i = 0; i < this.doughSegments.length; i++) {
      const seg = this.doughSegments[i];
      if (!showDough) {
        seg.visible = false;
        continue;
      }
      seg.visible = true;
      const sh = sim.doughShards[i];
      const revealW = Math.min(1, Math.max(0, sim.doughSealProgress * this.doughSegments.length - i));
      const crackScale = Math.max(0.01, 1 - sim.doughCrackProgress * 0.85);
      const rOff = dumMetersToScene(sh.radialOffsetM);
      seg.position.set(
        Math.cos(sh.angleCenterRad) * rOff,
        hMax + 0.005 + dumMetersToScene(sh.yOffsetM),
        Math.sin(sh.angleCenterRad) * rOff
      );
      seg.rotation.set(sh.tiltOutRad * Math.sin(sh.angleCenterRad), -sh.angleCenterRad, sh.tiltOutRad * Math.cos(sh.angleCenterRad));
      const gapDiff = Math.abs(
        Math.atan2(
          Math.sin(sh.angleCenterRad - DUM_PHYSICS.seamGapAngleRad),
          Math.cos(sh.angleCenterRad - DUM_PHYSICS.seamGapAngleRad)
        )
      );
      const pinchScale = gapDiff < 0.16 && (!isIntro || t >= 5.95) ? 0.54 : 1;
      seg.scale.set(revealW * crackScale, revealW * crackScale * pinchScale, revealW * crackScale);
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
        for (let i = 0; i < grains.length; i++) {
          const g = grains[i];
          if (isIntro && t < g.releaseSec) {
            this._dummy.scale.setScalar(0.0001);
            this._dummy.updateMatrix();
            this.riceInstanced.setMatrixAt(i, this._dummy.matrix);
            continue;
          }
          this._dummy.position.set(
            dumMetersToScene(g.x),
            dumMetersToScene(g.y),
            dumMetersToScene(g.z)
          );
          this._dummy.rotation.set(g.rotX, g.rotY, g.rotZ);
          this._dummy.scale.set(g.scaleX, g.scaleY, g.scaleZ);
          this._dummy.updateMatrix();
          this.riceInstanced.setMatrixAt(i, this._dummy.matrix);

          const basePal =
            g.baseTint === 2 ? this._saffronPal : g.baseTint === 1 ? this._goldPal : this._whitePal;
          this._color.copy(basePal[i % basePal.length]);
          if (g.soakFactor > 0.01) {
            this._color.lerp(this._soakTargetColor, g.soakFactor * 0.72);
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

    // 7. Birista & Mint & Coriander Sprigs
    const garnishStarted = !isIntro || t >= 3.12;
    this.biristaInstanced.visible = garnishStarted;
    this.mintInstanced.visible = garnishStarted;
    this.corianderInstanced.visible = garnishStarted;
    if (garnishStarted) {
      let bIdx = 0;
      let mIdx = 0;
      let cIdx = 0;
      for (let i = 0; i < sim.garnishPieces.length; i++) {
        const gp = sim.garnishPieces[i];
        const ready = !isIntro || t >= gp.releaseSec;
        if (!ready) {
          this._dummy.scale.setScalar(0.0001);
        } else {
          this._dummy.position.set(
            dumMetersToScene(gp.x),
            dumMetersToScene(gp.y),
            dumMetersToScene(gp.z)
          );
          this._dummy.rotation.set(gp.rotX, gp.rotY, gp.rotZ);
          this._dummy.scale.setScalar(gp.scale);
        }
        this._dummy.updateMatrix();
        if (gp.kind === 'birista') {
          if (bIdx < 48) {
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
      this.biristaInstanced.instanceMatrix.needsUpdate = true;
      if (this.biristaInstanced.instanceColor) this.biristaInstanced.instanceColor.needsUpdate = true;
      this.mintInstanced.instanceMatrix.needsUpdate = true;
      if (this.mintInstanced.instanceColor) this.mintInstanced.instanceColor.needsUpdate = true;
      this.corianderInstanced.instanceMatrix.needsUpdate = true;
      if (this.corianderInstanced.instanceColor) this.corianderInstanced.instanceColor.needsUpdate = true;
    }

    // 8. Saffron Milk Stream & Soak Ring
    if (sim.saffronPourAlpha > 0.02) {
      const topY = dumMetersToScene(sim.saffronStreamTopYM);
      const botY = dumMetersToScene(sim.saffronStreamBottomYM);
      const len = Math.max(0.04, topY - botY);
      this.saffronStreamMesh.visible = true;
      this.saffronStreamMesh.position.set(-0.024, botY + len * 0.5, 0);
      this.saffronStreamMesh.rotation.z = 0.14;
      this.saffronStreamMesh.scale.set(
        sim.saffronPourAlpha,
        len,
        sim.saffronPourAlpha
      );
      this.saffronStreamMat.opacity = 0.88 * sim.saffronPourAlpha;

      this.saffronSoakRing.visible = sim.saffronSoakRadiusM > 0.005;
      const soakScale = dumMetersToScene(sim.saffronSoakRadiusM) / 0.14;
      this.saffronSoakRing.scale.setScalar(Math.max(0.05, soakScale));
      this.saffronSoakMat.opacity = 0.34 * sim.saffronPourAlpha;
    } else {
      this.saffronStreamMesh.visible = false;
      this.saffronSoakRing.visible = false;
    }

    // 9. Buoyant Curl-Noise Steam Plumes (always billboarded smoothly toward camera yaw)
    const camQuat = camera.quaternion;
    let activeSteamCount = 0;
    for (let i = 0; i < sim.steamParticles.length; i++) {
      const sp = sim.steamParticles[i];
      if (!sp.active || sp.opacity <= 0.005) {
        this._dummy.scale.setScalar(0.0001);
        this._dummy.updateMatrix();
        this.steamInstanced.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      activeSteamCount++;
      this._dummy.position.set(
        dumMetersToScene(sp.x),
        dumMetersToScene(sp.y),
        dumMetersToScene(sp.z)
      );
      this._dummy.quaternion.copy(camQuat);
      this._dummy.rotateZ(sp.rot);
      const sc = dumMetersToScene(sp.radius) * 1.45;
      this._dummy.scale.set(sc, sc * 1.32, sc);
      this._dummy.updateMatrix();
      this.steamInstanced.setMatrixAt(i, this._dummy.matrix);
    }
    this.steamInstanced.visible = activeSteamCount > 0;
    if (activeSteamCount > 0) {
      this.steamInstanced.instanceMatrix.needsUpdate = true;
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
