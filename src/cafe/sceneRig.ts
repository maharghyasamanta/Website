/**
 * Lazy-loaded Three.js 3D rig for the "Midnight Café" Holo Skin (Skin 2):
 * - Night café window backdrop shader with soft amber, teal & rose bokeh discs
 * - Low dark varnished wooden counter reflecting the can, cup & lights
 *   (half-res Reflector skipped gracefully on software GL / mobile low tier)
 * - Small ceramic espresso cup + saucer + crema swirl + overhead double-spout
 *   espresso extractor pouring twin glossy golden-crema streams (Video 2)
 *   + buoyant curling steam
 * - Rich photoreal 3D coffee bean mound framing both sides of the can (Video 1)
 *   + dynamic dropping/bouncing stray beans clearing the can & label
 * - Warm glowing café table lamp beside the cup + neon line-art coffee cup on
 *   the back wall (flickers on once, stays steady, fades LAST in outro)
 * - Warm left lamp light + cool right teal/rose neon rim light
 * - Growing & sliding cold droplets mounted directly on the can + fine fizz
 */
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {
  createPhotorealCoffeeBeanGeometry,
  createPhotorealCoffeeBeanMaps,
  type PhotorealCoffeeBeanMaps,
} from '../roast/sceneRig';
import { CAFE_PALETTE, CAFE_PHYSICS } from './config';
import type { CafeHeroSimulation, CafeTimelineState } from './simulation';
import {
  createContactShadowTexture,
  createDarkWoodCounterMaps,
  createEspressoCremaTexture,
  createSoftSteamTexture,
  type CounterWoodMaps,
} from './textures';

const CAN_BOTTOM_Y_SCENE = -1.3;
const CAN_HEIGHT_SCENE = 2.725;
const CAN_HEIGHT_M = 0.135;
const UNITS_PER_M = CAN_HEIGHT_SCENE / CAN_HEIGHT_M;
const CAN_BODY_RADIUS_SCENE = 0.566;

function mToScene(m: number): number {
  return m * UNITS_PER_M;
}

function canYMToSceneY(yM: number): number {
  return CAN_BOTTOM_Y_SCENE + yM * UNITS_PER_M;
}

const WINDOW_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WINDOW_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWindowLight;
  uniform float uWarmLight;
  uniform float uCoolLight;
  varying vec2 vUv;

  float bokehDisc(vec2 uv, vec2 center, float radius, float soft) {
    float d = length((uv - center) * vec2(1.75, 1.0));
    float body = smoothstep(radius, radius - soft, d);
    float ring = smoothstep(radius * 0.62, radius * 0.88, d) *
                 smoothstep(radius + soft * 0.25, radius * 0.86, d);
    return body * 0.72 + ring * 0.34;
  }

  void main() {
    vec2 uv = vUv;
    vec3 topCol = vec3(0.032, 0.036, 0.072);
    vec3 midCol = vec3(0.055, 0.044, 0.074);
    vec3 botCol = vec3(0.035, 0.022, 0.028);
    vec3 col = mix(botCol, midCol, smoothstep(0.0, 0.48, uv.y));
    col = mix(col, topCol, smoothstep(0.45, 1.0, uv.y));

    float warmWash = exp(-pow((uv.x - 0.18) * 2.2, 2.0) - pow((uv.y - 0.46) * 1.9, 2.0));
    float coolWash = exp(-pow((uv.x - 0.82) * 2.2, 2.0) - pow((uv.y - 0.50) * 1.9, 2.0));
    col += vec3(0.32, 0.16, 0.06) * warmWash * (0.25 + 0.75 * uWarmLight);
    col += vec3(0.05, 0.20, 0.22) * coolWash * (0.22 + 0.78 * uCoolLight);

    vec3 amber = vec3(0.96, 0.62, 0.12);
    vec3 teal = vec3(0.18, 0.83, 0.75);
    vec3 rose = vec3(0.95, 0.42, 0.68);
    vec3 bokeh = vec3(0.0);

    float t = uTime * 0.18;
    bokeh += amber * bokehDisc(uv, vec2(0.18 + sin(t)*0.008, 0.64), 0.13, 0.055) * 0.58;
    bokeh += amber * bokehDisc(uv, vec2(0.31, 0.46 + cos(t*1.1)*0.006), 0.085, 0.038) * 0.46;
    bokeh += amber * bokehDisc(uv, vec2(0.56 + cos(t*0.8)*0.007, 0.68), 0.11, 0.048) * 0.42;
    bokeh += amber * bokehDisc(uv, vec2(0.67, 0.42), 0.075, 0.035) * 0.36;
    bokeh += amber * bokehDisc(uv, vec2(0.42, 0.76), 0.095, 0.045) * 0.28;

    bokeh += teal * bokehDisc(uv, vec2(0.76 + sin(t*0.9)*0.008, 0.62), 0.125, 0.055) * 0.52;
    bokeh += teal * bokehDisc(uv, vec2(0.24, 0.38), 0.095, 0.045) * 0.34;
    bokeh += teal * bokehDisc(uv, vec2(0.84, 0.36 + sin(t*1.2)*0.005), 0.078, 0.034) * 0.44;
    bokeh += teal * bokehDisc(uv, vec2(0.60, 0.34), 0.068, 0.032) * 0.26;

    bokeh += rose * bokehDisc(uv, vec2(0.80, 0.74), 0.105, 0.048) * 0.42;
    bokeh += rose * bokehDisc(uv, vec2(0.14, 0.48), 0.088, 0.042) * 0.36;
    bokeh += rose * bokehDisc(uv, vec2(0.48 + sin(t*0.7)*0.006, 0.54), 0.09, 0.045) * 0.24;
    bokeh += rose * bokehDisc(uv, vec2(0.70, 0.55), 0.062, 0.032) * 0.32;

    float mullionV1 = 1.0 - smoothstep(0.008, 0.022, abs(uv.x - 0.33));
    float mullionV2 = 1.0 - smoothstep(0.008, 0.022, abs(uv.x - 0.69));
    float mullionH = 1.0 - smoothstep(0.008, 0.022, abs(uv.y - 0.28));
    float frameMask = clamp(mullionV1 + mullionV2 + mullionH, 0.0, 1.0);

    col += bokeh * (0.08 + 0.92 * uWindowLight);
    col *= 1.0 - frameMask * 0.48;

    float edge = smoothstep(0.22, 0.96, length((uv - vec2(0.5, 0.52)) * vec2(1.15, 1.0)));
    col *= 1.0 - edge * 0.45;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const ESPRESSO_STREAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    // Physical gravity tapering: steady downward stream accelerates -> narrows cleanly
    float fallT = 1.0 - uv.y;
    float taper = mix(1.0, 0.68, smoothstep(0.0, 1.0, fallT));
    vec3 p = vec3(position.x * taper, position.y, position.z * taper);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const ESPRESSO_STREAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uFlowPhase;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    // Rich dark espresso core streaked with golden hazelnut tiger-crema
    float streak1 = sin(vUv.y * 22.0 + uFlowPhase * 5.2 + vUv.x * 12.56);
    float streak2 = cos(vUv.y * 37.0 + uFlowPhase * 8.4 - vUv.x * 6.28);
    float cremaMix = clamp(0.45 + 0.32 * streak1 + 0.23 * streak2, 0.0, 1.0);

    vec3 darkEspresso = vec3(0.28, 0.12, 0.04);
    vec3 honeyCrema = vec3(0.95, 0.68, 0.34);
    vec3 col = mix(darkEspresso, honeyCrema, cremaMix);

    // Glossy cylindrical highlight + warm edge rim
    float spec = pow(max(0.0, vNormal.z), 10.0) * 0.65;
    float rim = pow(1.0 - abs(vNormal.z), 2.0) * 0.36;
    col += vec3(1.0, 0.90, 0.72) * (spec + rim);

    // Soft top-nozzle exit and bottom crema plunge blend
    float ends = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
    gl_FragColor = vec4(col, uOpacity * (0.92 + 0.08 * ends));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const STEAM_VERTEX_SHADER = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (280.0 / max(1.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform vec3 uSteamTint;
  varying float vAlpha;
  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    gl_FragColor = vec4(uSteamTint * tex.rgb, tex.a * vAlpha * uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const RESTING_BEANS: ReadonlyArray<{
  x: number;
  z: number;
  rotY: number;
  rotX: number;
  rotZ: number;
  scale: number;
  tint: number;
}> = [
  // Left natural cluster beside the Sparkling Coffee can (clear of label & coaster)
  { x: -1.16, z: 0.42, rotY: 0.4, rotX: 1.56, rotZ: 0.2, scale: 0.145, tint: 0x8d4a26 },
  { x: -1.42, z: 0.26, rotY: 2.1, rotX: -1.52, rotZ: -0.35, scale: 0.135, tint: 0x6e3518 },
  { x: -1.04, z: 0.68, rotY: 1.15, rotX: 1.62, rotZ: 0.45, scale: 0.128, tint: 0xa2592c },
  { x: -1.62, z: 0.54, rotY: -0.7, rotX: 1.54, rotZ: 0.1, scale: 0.132, tint: 0x552711 },
  { x: -0.92, z: 0.18, rotY: 2.8, rotX: -1.57, rotZ: -0.25, scale: 0.122, tint: 0x7d3f1d },
  { x: -1.32, z: 0.66, rotY: 1.72, rotX: 1.48, rotZ: -0.18, scale: 0.138, tint: 0x985129 },
  { x: -1.78, z: 0.34, rotY: 0.52, rotX: -1.58, rotZ: 0.28, scale: 0.130, tint: 0x6a3115 },
  { x: -1.54, z: 0.08, rotY: 2.44, rotX: 1.60, rotZ: -0.12, scale: 0.124, tint: 0x81411f },
  { x: -0.82, z: 0.52, rotY: -1.25, rotX: -1.50, rotZ: 0.32, scale: 0.126, tint: 0x5d2c13 },
  { x: -1.22, z: 0.84, rotY: 0.94, rotX: 1.55, rotZ: 0.08, scale: 0.134, tint: 0xa0582c },
  { x: -1.94, z: 0.62, rotY: 1.40, rotX: 1.52, rotZ: -0.30, scale: 0.128, tint: 0x753819 },
  { x: -0.78, z: -0.08, rotY: 2.15, rotX: -1.54, rotZ: 0.18, scale: 0.120, tint: 0x8f4c24 },
  { x: -1.48, z: 0.44, rotY: -0.45, rotX: 1.42, rotZ: 0.52, scale: 0.136, tint: 0x4f230f },
  { x: -1.08, z: -0.16, rotY: 1.88, rotX: 1.61, rotZ: -0.22, scale: 0.124, tint: 0x944e25 },
  // Right natural cluster weaving around the espresso cup saucer
  { x: 0.92, z: 0.58, rotY: 0.85, rotX: 1.58, rotZ: -0.18, scale: 0.136, tint: 0x934e27 },
  { x: 1.18, z: 0.72, rotY: 2.45, rotX: -1.55, rotZ: 0.3, scale: 0.128, tint: 0x622f15 },
  { x: 0.86, z: 0.24, rotY: -0.62, rotX: 1.50, rotZ: 0.24, scale: 0.124, tint: 0x7d3f1e },
  { x: 1.06, z: 0.40, rotY: 1.92, rotX: -1.58, rotZ: -0.14, scale: 0.130, tint: 0x562812 },
  { x: 1.42, z: 0.78, rotY: 0.35, rotX: 1.62, rotZ: 0.40, scale: 0.132, tint: 0xa2592c },
  { x: 2.30, z: 0.46, rotY: -1.1, rotX: 1.52, rotZ: 0.12, scale: 0.132, tint: 0x854421 },
  { x: 2.12, z: 0.66, rotY: 1.65, rotX: -1.60, rotZ: -0.22, scale: 0.124, tint: 0x5b2a12 },
  { x: 2.46, z: 0.26, rotY: 2.55, rotX: 1.54, rotZ: 0.32, scale: 0.138, tint: 0x975028 },
  { x: 2.24, z: 0.10, rotY: -0.38, rotX: -1.51, rotZ: -0.16, scale: 0.126, tint: 0x6d3417 },
  { x: 1.92, z: 0.76, rotY: 1.18, rotX: 1.56, rotZ: 0.08, scale: 0.129, tint: 0x8b4823 },
  { x: 2.58, z: 0.58, rotY: 2.02, rotX: -1.59, rotZ: 0.26, scale: 0.122, tint: 0x502410 },
  { x: 0.76, z: 0.74, rotY: -1.48, rotX: 1.53, rotZ: -0.28, scale: 0.126, tint: 0x773a1b },
  { x: 1.66, z: 0.82, rotY: 0.72, rotX: -1.54, rotZ: 0.18, scale: 0.122, tint: 0x914c25 },
  { x: 2.38, z: 0.74, rotY: 2.86, rotX: 1.50, rotZ: -0.34, scale: 0.125, tint: 0x653015 },
];

export interface CafeSceneRigOptions {
  canRoot?: THREE.Object3D;
  pivotRoot?: THREE.Object3D;
  lowTier?: boolean;
}

export class CafeSceneRig {
  readonly root = new THREE.Group();
  private readonly canOverlayGroup = new THREE.Group();
  private readonly windowMesh: THREE.Mesh;
  private readonly windowMat: THREE.ShaderMaterial;
  private readonly reflector: Reflector | null = null;
  private readonly counterGroup = new THREE.Group();
  private readonly cupAssembly = new THREE.Group();
  private readonly lampGroup = new THREE.Group();
  private readonly neonGroup = new THREE.Group();
  private readonly neonCupCoreMat: THREE.MeshBasicMaterial;
  private readonly neonCupGlowMat: THREE.MeshBasicMaterial;
  private readonly neonSteamCoreMat: THREE.MeshBasicMaterial;
  private readonly neonSteamGlowMat: THREE.MeshBasicMaterial;

  private readonly espressoStreamMat: THREE.ShaderMaterial;
  private readonly espressoStreamLeft: THREE.Mesh;
  private readonly espressoStreamRight: THREE.Mesh;
  private readonly coffeeTopMesh: THREE.Mesh;
  private readonly portafilterReservoirMesh: THREE.Mesh;
  private readonly cremaRippleMesh: THREE.Mesh;
  private readonly cremaRippleMat: THREE.MeshBasicMaterial;
  private readonly tableLampShadeMat: THREE.MeshStandardMaterial;

  private readonly heroBeanMesh: THREE.InstancedMesh;
  private readonly dropletMesh: THREE.InstancedMesh;
  private readonly dropletMat: THREE.MeshPhysicalMaterial;
  private readonly fizzMesh: THREE.InstancedMesh;
  private readonly fizzMat: THREE.MeshBasicMaterial;
  private readonly steamPoints: THREE.Points;
  private readonly steamMat: THREE.ShaderMaterial;
  private readonly steamPosAttr: THREE.BufferAttribute;
  private readonly steamAlphaAttr: THREE.BufferAttribute;
  private readonly steamSizeAttr: THREE.BufferAttribute;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly warmLampDir: THREE.DirectionalLight;
  private readonly warmLampPoint: THREE.PointLight;
  private readonly coolNeonRim: THREE.DirectionalLight;
  private readonly roseNeonBack: THREE.DirectionalLight;
  private readonly neonSignLight: THREE.PointLight;

  private readonly woodMaps: CounterWoodMaps;
  private readonly beanMaps: PhotorealCoffeeBeanMaps;
  private readonly cremaTex: THREE.CanvasTexture;
  private readonly shadowTex: THREE.CanvasTexture;
  private readonly steamTex: THREE.CanvasTexture;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private timeSec = 0;

  constructor(options: CafeSceneRigOptions = {}) {
    this.root.name = 'MidnightCafeRig';
    this.canOverlayGroup.name = 'MidnightCafePivotRig';
    const lowTier = Boolean(options.lowTier);

    this.woodMaps = createDarkWoodCounterMaps();
    this.beanMaps = createPhotorealCoffeeBeanMaps();
    this.cremaTex = createEspressoCremaTexture();
    this.shadowTex = createContactShadowTexture();
    this.steamTex = createSoftSteamTexture();

    // 1. Night café lighting: warm left/right lamp glow, cool right teal/rose neon rim
    this.hemiLight = new THREE.HemisphereLight('#FFE6C4', '#0F1322', 0.44);
    this.warmLampDir = new THREE.DirectionalLight(CAFE_PALETTE.amberWarm, 2.75);
    this.warmLampDir.position.set(-4.2, 2.4, 3.0);
    this.warmLampPoint = new THREE.PointLight('#FFAE5C', 2.9, 12, 1.7);
    this.warmLampPoint.position.set(2.55, 0.75, 1.2);
    this.coolNeonRim = new THREE.DirectionalLight(CAFE_PALETTE.tealNeon, 2.6);
    this.coolNeonRim.position.set(4.4, 1.4, -1.6);
    this.roseNeonBack = new THREE.DirectionalLight(CAFE_PALETTE.roseNeon, 1.45);
    this.roseNeonBack.position.set(2.2, 2.2, -3.2);
    this.neonSignLight = new THREE.PointLight(CAFE_PALETTE.roseNeon, 1.45, 7.5, 2.0);
    this.neonSignLight.position.set(-1.7, 0.85, -2.1);
    this.root.add(
      this.hemiLight,
      this.warmLampDir,
      this.warmLampPoint,
      this.coolNeonRim,
      this.roseNeonBack,
      this.neonSignLight
    );

    // 2. Night café window backdrop with soft amber/teal/rose bokeh
    const windowGeo = new THREE.PlaneGeometry(18, 10.5);
    this.geometries.push(windowGeo);
    this.windowMat = new THREE.ShaderMaterial({
      vertexShader: WINDOW_VERTEX_SHADER,
      fragmentShader: WINDOW_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uWindowLight: { value: 1 },
        uWarmLight: { value: 1 },
        uCoolLight: { value: 1 },
      },
      depthWrite: false,
    });
    this.materials.push(this.windowMat);
    this.windowMesh = new THREE.Mesh(windowGeo, this.windowMat);
    this.windowMesh.position.set(0, 0.55, -5.8);
    this.root.add(this.windowMesh);

    // 3. Low dark wooden counter reflecting the can, cup & bokeh lights
    this.counterGroup.position.set(0, CAN_BOTTOM_Y_SCENE, 0);

    if (!lowTier) {
      const reflGeo = new THREE.PlaneGeometry(13.6, 2.75);
      this.geometries.push(reflGeo);
      const reflector = new Reflector(reflGeo, {
        clipBias: 0.004,
        textureWidth: 512,
        textureHeight: 256,
        color: 0x3b2c25,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(0, -0.004, -0.32);
      this.reflector = reflector;
      this.counterGroup.add(reflector);
    }

    const slabGeo = new THREE.BoxGeometry(13.8, 0.10, 2.8);
    this.geometries.push(slabGeo);
    const woodTopMat = new THREE.MeshStandardMaterial({
      color: '#B58362',
      map: this.woodMaps.map,
      bumpMap: this.woodMaps.bumpMap,
      bumpScale: 0.024,
      roughnessMap: this.woodMaps.roughnessMap,
      roughness: 0.62,
      metalness: 0.04,
      transparent: !lowTier,
      opacity: lowTier ? 1.0 : 0.74,
    });
    this.materials.push(woodTopMat);
    const slabMesh = new THREE.Mesh(slabGeo, woodTopMat);
    slabMesh.position.set(0, -0.051, -0.32);
    this.counterGroup.add(slabMesh);

    const lipGeo = new THREE.BoxGeometry(13.84, 0.026, 0.04);
    this.geometries.push(lipGeo);
    const lipMat = new THREE.MeshStandardMaterial({
      color: '#5B3D29',
      roughness: 0.24,
      metalness: 0.42,
    });
    this.materials.push(lipMat);
    const lipMesh = new THREE.Mesh(lipGeo, lipMat);
    lipMesh.position.set(0, -0.014, 1.09);
    this.counterGroup.add(lipMesh);

    const canShadowGeo = new THREE.PlaneGeometry(1.9, 1.5);
    const canTightShadowGeo = new THREE.PlaneGeometry(1.22, 1.04);
    this.geometries.push(canShadowGeo, canTightShadowGeo);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const tightShadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    this.materials.push(shadowMat, tightShadowMat);
    const canShadow = new THREE.Mesh(canShadowGeo, shadowMat);
    canShadow.rotation.x = -Math.PI / 2;
    canShadow.position.set(0.14, 0.002, 0.08);
    const canTightShadow = new THREE.Mesh(canTightShadowGeo, tightShadowMat);
    canTightShadow.rotation.x = -Math.PI / 2;
    canTightShadow.position.set(0, 0.003, 0.01);
    this.counterGroup.add(canShadow, canTightShadow);

    // 4. Small ceramic espresso cup + saucer + rich crema swirl + Twin Espresso Pour (Video 2!)
    const cupAssembly = this.cupAssembly;
    cupAssembly.position.set(1.68, 0, 0.22);

    const cupShadowGeo = new THREE.PlaneGeometry(1.28, 1.08);
    const cupTightShadowGeo = new THREE.PlaneGeometry(0.68, 0.58);
    this.geometries.push(cupShadowGeo, cupTightShadowGeo);
    const cupShadow = new THREE.Mesh(cupShadowGeo, shadowMat);
    cupShadow.rotation.x = -Math.PI / 2;
    cupShadow.position.set(0.10, 0.002, 0.06);
    const cupTightShadow = new THREE.Mesh(cupTightShadowGeo, tightShadowMat);
    cupTightShadow.rotation.x = -Math.PI / 2;
    cupTightShadow.position.set(0, 0.003, 0);
    cupAssembly.add(cupShadow, cupTightShadow);

    const ceramicMat = new THREE.MeshPhysicalMaterial({
      color: '#EFE7DC',
      roughness: 0.16,
      metalness: 0.02,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
    });
    this.materials.push(ceramicMat);

    const goldRimMat = new THREE.MeshStandardMaterial({
      color: '#D9A85B',
      roughness: 0.25,
      metalness: 0.88,
    });
    this.materials.push(goldRimMat);

    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#D4DBE6',
      roughness: 0.18,
      metalness: 0.92,
    });
    this.materials.push(chromeMat);

    const saucerProfile = [
      new THREE.Vector2(0.0, 0.006),
      new THREE.Vector2(0.28, 0.006),
      new THREE.Vector2(0.45, 0.048),
      new THREE.Vector2(0.50, 0.064),
      new THREE.Vector2(0.49, 0.072),
      new THREE.Vector2(0.26, 0.026),
      new THREE.Vector2(0.0, 0.022),
    ];
    const saucerGeo = new THREE.LatheGeometry(saucerProfile, 28);
    this.geometries.push(saucerGeo);
    cupAssembly.add(new THREE.Mesh(saucerGeo, ceramicMat));

    const cupProfile = [
      new THREE.Vector2(0.0, 0.026),
      new THREE.Vector2(0.18, 0.026),
      new THREE.Vector2(0.24, 0.14),
      new THREE.Vector2(0.29, 0.42),
      new THREE.Vector2(0.305, 0.50),
      new THREE.Vector2(0.28, 0.50),
      new THREE.Vector2(0.265, 0.42),
      new THREE.Vector2(0.19, 0.08),
      new THREE.Vector2(0.0, 0.07),
    ];
    const cupGeo = new THREE.LatheGeometry(cupProfile, 28);
    this.geometries.push(cupGeo);
    cupAssembly.add(new THREE.Mesh(cupGeo, ceramicMat));

    const rimGeo = new THREE.TorusGeometry(0.293, 0.011, 8, 32);
    this.geometries.push(rimGeo);
    const rimMesh = new THREE.Mesh(rimGeo, goldRimMat);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = 0.50;
    cupAssembly.add(rimMesh);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.27, 0.41, 0),
      new THREE.Vector3(0.43, 0.39, 0),
      new THREE.Vector3(0.45, 0.25, 0),
      new THREE.Vector3(0.36, 0.16, 0),
      new THREE.Vector3(0.22, 0.16, 0),
    ]);
    const handleGeo = new THREE.TubeGeometry(handleCurve, 18, 0.028, 10, false);
    this.geometries.push(handleGeo);
    cupAssembly.add(new THREE.Mesh(handleGeo, ceramicMat));

    const coffeeTopGeo = new THREE.CircleGeometry(0.272, 28);
    this.geometries.push(coffeeTopGeo);
    const coffeeTopMat = new THREE.MeshPhysicalMaterial({
      map: this.cremaTex,
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    });
    this.materials.push(coffeeTopMat);
    this.coffeeTopMesh = new THREE.Mesh(coffeeTopGeo, coffeeTopMat);
    this.coffeeTopMesh.rotation.x = -Math.PI / 2;
    this.coffeeTopMesh.position.y = 0.26;
    cupAssembly.add(this.coffeeTopMesh);

    // Expanding golden crema ripple ring where twin espresso streams enter the cup
    const cremaRippleGeo = new THREE.RingGeometry(0.06, 0.13, 28);
    this.geometries.push(cremaRippleGeo);
    this.cremaRippleMat = new THREE.MeshBasicMaterial({
      color: CAFE_PALETTE.cremaGold,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.materials.push(this.cremaRippleMat);
    this.cremaRippleMesh = new THREE.Mesh(cremaRippleGeo, this.cremaRippleMat);
    this.cremaRippleMesh.rotation.x = -Math.PI / 2;
    this.cremaRippleMesh.position.y = 0.445;
    cupAssembly.add(this.cremaRippleMesh);

    // Sleek overhead espresso grouphead collar + double spout + walnut portafilter handle (Video 2!)
    const spoutGroup = new THREE.Group();
    spoutGroup.position.set(0, 1.38, 0);
    const groupCapGeo = new THREE.CylinderGeometry(0.145, 0.125, 0.16, 20);
    const flangeGeo = new THREE.CylinderGeometry(0.168, 0.152, 0.05, 20);
    const blockGeo = new THREE.CylinderGeometry(0.11, 0.095, 0.14, 18);
    const armGeo = new THREE.CylinderGeometry(0.026, 0.022, 0.24, 12);
    const tipGeo = new THREE.CylinderGeometry(0.020, 0.015, 0.11, 10);
    const pfHandleGeo = new THREE.CylinderGeometry(0.032, 0.022, 0.44, 12);
    this.geometries.push(groupCapGeo, flangeGeo, blockGeo, armGeo, tipGeo, pfHandleGeo);

    const walnutMat = new THREE.MeshStandardMaterial({
      color: '#2C1810',
      roughness: 0.42,
      metalness: 0.08,
    });
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: '#3A3E46',
      roughness: 0.28,
      metalness: 0.84,
    });
    this.materials.push(walnutMat, gunmetalMat);

    const groupCapMesh = new THREE.Mesh(groupCapGeo, gunmetalMat);
    groupCapMesh.position.y = 0.15;
    const flangeMesh = new THREE.Mesh(flangeGeo, chromeMat);
    flangeMesh.position.y = 0.06;
    const blockMesh = new THREE.Mesh(blockGeo, chromeMat);
    spoutGroup.add(groupCapMesh, flangeMesh, blockMesh);

    const pfHandle = new THREE.Mesh(pfHandleGeo, walnutMat);
    pfHandle.rotation.z = -Math.PI * 0.44;
    pfHandle.rotation.y = -0.35;
    pfHandle.position.set(0.26, 0.05, -0.06);
    spoutGroup.add(pfHandle);

    const crossBar = new THREE.Mesh(armGeo, chromeMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.y = -0.05;
    spoutGroup.add(crossBar);
    const tipL = new THREE.Mesh(tipGeo, chromeMat);
    tipL.position.set(-0.088, -0.095, 0);
    const tipR = new THREE.Mesh(tipGeo, chromeMat);
    tipR.position.set(0.088, -0.095, 0);
    spoutGroup.add(tipL, tipR);

    // Visible front brew sight-glass strip inside grouphead draining smoothly as cup fills
    const resGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.13, 10);
    const resMat = new THREE.MeshPhysicalMaterial({
      color: '#B66E2E',
      emissive: '#59280B',
      emissiveIntensity: 0.35,
      roughness: 0.18,
      clearcoat: 0.9,
    });
    this.geometries.push(resGeo);
    this.materials.push(resMat);
    this.portafilterReservoirMesh = new THREE.Mesh(resGeo, resMat);
    this.portafilterReservoirMesh.position.set(0, 0.08, 0.115);
    spoutGroup.add(this.portafilterReservoirMesh);

    // Grounded cantilevered espresso stand anchored to right-rear (x=0.28, z=-0.34) so pouring streams stay clear against bokeh
    const standBaseGeo = new THREE.BoxGeometry(0.32, 0.045, 0.28);
    const standColGeo = new THREE.CylinderGeometry(0.055, 0.068, 1.56, 14);
    const standNeckGeo = new THREE.BoxGeometry(0.36, 0.11, 0.14);
    const standBridgeGeo = new THREE.BoxGeometry(0.16, 0.11, 0.36);
    const standBrassTrimGeo = new THREE.BoxGeometry(0.33, 0.012, 0.29);
    const standShadowGeo = new THREE.PlaneGeometry(0.62, 0.56);
    const standTightGeo = new THREE.PlaneGeometry(0.42, 0.36);
    this.geometries.push(
      standBaseGeo,
      standColGeo,
      standNeckGeo,
      standBridgeGeo,
      standBrassTrimGeo,
      standShadowGeo,
      standTightGeo
    );

    const standBase = new THREE.Mesh(standBaseGeo, gunmetalMat);
    standBase.position.set(0.28, 0.0225, -0.34);
    const standBrassTrim = new THREE.Mesh(standBrassTrimGeo, chromeMat);
    standBrassTrim.position.set(0.28, 0.048, -0.34);
    const standCol = new THREE.Mesh(standColGeo, gunmetalMat);
    standCol.position.set(0.28, 0.80, -0.34);
    const standNeck = new THREE.Mesh(standNeckGeo, gunmetalMat);
    standNeck.position.set(0.14, 1.55, -0.34);
    const standBridge = new THREE.Mesh(standBridgeGeo, gunmetalMat);
    standBridge.position.set(0, 1.55, -0.18);
    const standShadow = new THREE.Mesh(standShadowGeo, shadowMat);
    standShadow.rotation.x = -Math.PI / 2;
    standShadow.position.set(0.36, 0.002, -0.30);
    const standTightShadow = new THREE.Mesh(standTightGeo, tightShadowMat);
    standTightShadow.rotation.x = -Math.PI / 2;
    standTightShadow.position.set(0.28, 0.003, -0.34);
    cupAssembly.add(
      standBase,
      standBrassTrim,
      standCol,
      standNeck,
      standBridge,
      standShadow,
      standTightShadow,
      spoutGroup
    );

    const streamHeight = 1.0; // dynamically scaled each frame between spout (y=1.265) and rising crema surface
    const streamGeo = new THREE.CylinderGeometry(0.026, 0.022, streamHeight, 12, 14, true);
    this.geometries.push(streamGeo);
    this.espressoStreamMat = new THREE.ShaderMaterial({
      vertexShader: ESPRESSO_STREAM_VERTEX_SHADER,
      fragmentShader: ESPRESSO_STREAM_FRAGMENT_SHADER,
      uniforms: {
        uFlowPhase: { value: 0 },
        uOpacity: { value: 1 },
      },
      transparent: true,
    });
    this.materials.push(this.espressoStreamMat);
    this.espressoStreamLeft = new THREE.Mesh(streamGeo, this.espressoStreamMat);
    this.espressoStreamLeft.position.set(-0.088, 0.845, 0);
    this.espressoStreamRight = new THREE.Mesh(streamGeo, this.espressoStreamMat);
    this.espressoStreamRight.position.set(0.088, 0.845, 0);
    cupAssembly.add(this.espressoStreamLeft, this.espressoStreamRight);

    // Buoyant curling steam puffs rising from the espresso cup
    const steamCount = CAFE_PHYSICS.cupSteamCount;
    const steamGeo = new THREE.BufferGeometry();
    this.steamPosAttr = new THREE.BufferAttribute(new Float32Array(steamCount * 3), 3);
    this.steamAlphaAttr = new THREE.BufferAttribute(new Float32Array(steamCount), 1);
    this.steamSizeAttr = new THREE.BufferAttribute(new Float32Array(steamCount), 1);
    steamGeo.setAttribute('position', this.steamPosAttr);
    steamGeo.setAttribute('aAlpha', this.steamAlphaAttr);
    steamGeo.setAttribute('aSize', this.steamSizeAttr);
    this.geometries.push(steamGeo);
    this.steamMat = new THREE.ShaderMaterial({
      vertexShader: STEAM_VERTEX_SHADER,
      fragmentShader: STEAM_FRAGMENT_SHADER,
      uniforms: {
        uMap: { value: this.steamTex },
        uOpacity: { value: 0.36 },
        uSteamTint: { value: new THREE.Color('#FFE5C4') },
      },
      transparent: true,
      depthWrite: false,
    });
    this.materials.push(this.steamMat);
    this.steamPoints = new THREE.Points(steamGeo, this.steamMat);
    this.steamPoints.position.y = 0.45;
    this.steamPoints.frustumCulled = false;
    cupAssembly.add(this.steamPoints);

    this.counterGroup.add(cupAssembly);

    // Warm cream glowing café table lamp set softly in the back-right corner (Video 1 @ 0:12-0:14)
    const lampGroup = this.lampGroup;
    lampGroup.position.set(2.58, 0, -0.82);
    const lampBaseGeo = new THREE.CylinderGeometry(0.14, 0.22, 0.48, 18);
    const lampShadeGeo = new THREE.CylinderGeometry(0.24, 0.36, 0.38, 24, 1, false);
    this.geometries.push(lampBaseGeo, lampShadeGeo);
    const lampStemMat = new THREE.MeshStandardMaterial({
      color: '#4E3728',
      roughness: 0.32,
      metalness: 0.55,
    });
    this.tableLampShadeMat = new THREE.MeshStandardMaterial({
      color: '#F5E4C8',
      emissive: '#FFB35C',
      emissiveIntensity: 0.85,
      roughness: 0.72,
    });
    this.materials.push(lampStemMat, this.tableLampShadeMat);
    const lampBase = new THREE.Mesh(lampBaseGeo, lampStemMat);
    lampBase.position.y = 0.24;
    const lampShade = new THREE.Mesh(lampShadeGeo, this.tableLampShadeMat);
    lampShade.position.y = 0.66;
    const lampShadowGeo = new THREE.PlaneGeometry(0.95, 0.82);
    const lampTightShadowGeo = new THREE.PlaneGeometry(0.52, 0.48);
    this.geometries.push(lampShadowGeo, lampTightShadowGeo);
    const lampSoftShadow = new THREE.Mesh(lampShadowGeo, shadowMat);
    lampSoftShadow.rotation.x = -Math.PI / 2;
    lampSoftShadow.position.set(0.08, 0.002, 0.05);
    const lampTightShadow = new THREE.Mesh(lampTightShadowGeo, tightShadowMat);
    lampTightShadow.rotation.x = -Math.PI / 2;
    lampTightShadow.position.set(0, 0.003, 0);
    lampGroup.add(lampSoftShadow, lampTightShadow, lampBase, lampShade);
    this.counterGroup.add(lampGroup);

    // 5. Rich roasted coffee bean mound framing the can & saucer + dynamic falling hero beans
    const beanGeo = createPhotorealCoffeeBeanGeometry();
    this.geometries.push(beanGeo);
    const beanMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.beanMaps.map,
      bumpMap: this.beanMaps.bumpMap,
      bumpScale: 0.036,
      roughnessMap: this.beanMaps.roughnessMap,
      roughness: 0.65,
      metalness: 0.03,
      clearcoat: 0.62,
      clearcoatRoughness: 0.28,
    });
    this.materials.push(beanMat);
    const beanMesh = new THREE.InstancedMesh(beanGeo, beanMat, RESTING_BEANS.length);
    const beanShadowGeo = new THREE.PlaneGeometry(0.32, 0.24);
    this.geometries.push(beanShadowGeo);
    const beanShadowMesh = new THREE.InstancedMesh(beanShadowGeo, shadowMat, RESTING_BEANS.length);

    RESTING_BEANS.forEach((b, i) => {
      this._dummy.position.set(b.x, 0.055, b.z);
      this._dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
      this._dummy.scale.setScalar(b.scale);
      this._dummy.updateMatrix();
      beanMesh.setMatrixAt(i, this._dummy.matrix);
      this._color.setHex(b.tint);
      beanMesh.setColorAt(i, this._color);

      this._dummy.position.set(b.x, 0.002, b.z);
      this._dummy.rotation.set(-Math.PI / 2, b.rotY, 0);
      this._dummy.scale.setScalar(1.0);
      this._dummy.updateMatrix();
      beanShadowMesh.setMatrixAt(i, this._dummy.matrix);
    });
    beanMesh.instanceMatrix.needsUpdate = true;
    if (beanMesh.instanceColor) beanMesh.instanceColor.needsUpdate = true;
    beanShadowMesh.instanceMatrix.needsUpdate = true;
    this.counterGroup.add(beanShadowMesh, beanMesh);

    this.heroBeanMesh = new THREE.InstancedMesh(
      beanGeo,
      beanMat,
      CAFE_PHYSICS.heroDroppingBeanCount
    );
    this.heroBeanMesh.count = 0;
    this.heroBeanMesh.frustumCulled = false;
    for (let i = 0; i < CAFE_PHYSICS.heroDroppingBeanCount; i++) {
      this._color.setHex([0x8d4a26, 0x6e3518, 0xa2592c, 0x552711][i % 4]);
      this.heroBeanMesh.setColorAt(i, this._color);
    }
    if (this.heroBeanMesh.instanceColor) this.heroBeanMesh.instanceColor.needsUpdate = true;
    this.counterGroup.add(this.heroBeanMesh);

    // 6. Neon line-art coffee cup (tucked cleanly inside desktop & mobile framing, fades LAST in outro)
    this.neonCupCoreMat = new THREE.MeshBasicMaterial({
      color: '#FFD6EA',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.neonCupGlowMat = new THREE.MeshBasicMaterial({
      color: '#FF5DA2',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.neonSteamCoreMat = new THREE.MeshBasicMaterial({
      color: '#CEFFFA',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.neonSteamGlowMat = new THREE.MeshBasicMaterial({
      color: '#2EE8D6',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(
      this.neonCupCoreMat,
      this.neonCupGlowMat,
      this.neonSteamCoreMat,
      this.neonSteamGlowMat
    );

    const addNeonTube = (
      pts: THREE.Vector3[],
      isSteam: boolean,
      closed: boolean = false
    ) => {
      const curve = new THREE.CatmullRomCurve3(pts, closed);
      const coreGeo = new THREE.TubeGeometry(curve, 28, 0.022, 8, closed);
      const glowGeo = new THREE.TubeGeometry(curve, 28, 0.062, 8, closed);
      this.geometries.push(coreGeo, glowGeo);
      const coreMesh = new THREE.Mesh(
        coreGeo,
        isSteam ? this.neonSteamCoreMat : this.neonCupCoreMat
      );
      const glowMesh = new THREE.Mesh(
        glowGeo,
        isSteam ? this.neonSteamGlowMat : this.neonCupGlowMat
      );
      this.neonGroup.add(glowMesh, coreMesh);
    };

    addNeonTube(
      [
        new THREE.Vector3(-0.56, 0.24, 0),
        new THREE.Vector3(-0.50, -0.18, 0),
        new THREE.Vector3(-0.28, -0.44, 0),
        new THREE.Vector3(0.0, -0.48, 0),
        new THREE.Vector3(0.28, -0.44, 0),
        new THREE.Vector3(0.50, -0.18, 0),
        new THREE.Vector3(0.56, 0.24, 0),
        new THREE.Vector3(0.0, 0.24, 0),
      ],
      false,
      true
    );
    addNeonTube([
      new THREE.Vector3(0.54, 0.14, 0),
      new THREE.Vector3(0.84, 0.10, 0),
      new THREE.Vector3(0.84, -0.20, 0),
      new THREE.Vector3(0.47, -0.26, 0),
    ], false);
    addNeonTube([
      new THREE.Vector3(-0.78, -0.58, 0),
      new THREE.Vector3(-0.34, -0.66, 0),
      new THREE.Vector3(0.34, -0.66, 0),
      new THREE.Vector3(0.78, -0.58, 0),
    ], false);
    addNeonTube([
      new THREE.Vector3(-0.18, 0.38, 0),
      new THREE.Vector3(-0.28, 0.62, 0),
      new THREE.Vector3(-0.12, 0.84, 0),
      new THREE.Vector3(-0.22, 1.06, 0),
    ], true);
    addNeonTube([
      new THREE.Vector3(0.18, 0.38, 0),
      new THREE.Vector3(0.08, 0.60, 0),
      new THREE.Vector3(0.26, 0.82, 0),
      new THREE.Vector3(0.14, 1.04, 0),
    ], true);

    this.neonGroup.position.set(-1.62, 0.72, -3.15);
    this.neonGroup.rotation.y = 0.20;
    this.neonGroup.scale.setScalar(0.88);
    this.root.add(this.neonGroup);

    // 7. Cold condensation droplets mounted directly on the coffee can surface
    const dropGeo = new THREE.SphereGeometry(1, 8, 6);
    this.geometries.push(dropGeo);
    this.dropletMat = new THREE.MeshPhysicalMaterial({
      color: '#F4F9FF',
      roughness: 0.05,
      metalness: 0.04,
      ior: 1.333,
      reflectivity: 0.9,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.50,
    });
    this.materials.push(this.dropletMat);
    this.dropletMesh = new THREE.InstancedMesh(
      dropGeo,
      this.dropletMat,
      CAFE_PHYSICS.canDropletCount
    );
    this.dropletMesh.count = 0;
    this.dropletMesh.frustumCulled = false;
    (options.canRoot ?? this.canOverlayGroup).add(this.dropletMesh);

    // 8. Fine sparkling fizz rising above the can top aperture
    const fizzGeo = new THREE.SphereGeometry(0.015, 6, 5);
    this.geometries.push(fizzGeo);
    this.fizzMat = new THREE.MeshBasicMaterial({
      color: '#FFE5B4',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(this.fizzMat);
    this.fizzMesh = new THREE.InstancedMesh(
      fizzGeo,
      this.fizzMat,
      CAFE_PHYSICS.canFizzCount
    );
    this.fizzMesh.count = 0;
    this.fizzMesh.frustumCulled = false;
    this.canOverlayGroup.add(this.fizzMesh);

    if (options.pivotRoot) {
      options.pivotRoot.add(this.counterGroup);
      options.pivotRoot.add(this.canOverlayGroup);
    } else {
      this.root.add(this.counterGroup);
      this.root.add(this.canOverlayGroup);
    }
  }

  sync(sim: CafeHeroSimulation, state: CafeTimelineState, dtSec: number): void {
    this.timeSec += dtSec;

    // Responsive placement so neon cup, espresso pour & lamp frame cleanly on both desktop & portrait phones
    const vw = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight || 800 : 800;
    const isNarrowPortrait = vw < 768 && vw < vh;
    if (isNarrowPortrait) {
      this.neonGroup.position.set(-0.88, 1.08, -2.85);
      this.neonGroup.scale.setScalar(0.60);
      this.cupAssembly.position.set(1.04, 0, 0.24);
      this.cupAssembly.scale.setScalar(0.84);
      this.lampGroup.position.set(1.74, 0, -0.96);
      this.lampGroup.scale.setScalar(0.82);
    } else {
      this.neonGroup.position.set(-1.62, 0.72, -3.15);
      this.neonGroup.scale.setScalar(0.88);
      this.cupAssembly.position.set(1.68, 0, 0.22);
      this.cupAssembly.scale.setScalar(1.0);
      this.lampGroup.position.set(2.58, 0, -0.82);
      this.lampGroup.scale.setScalar(1.0);
    }

    this.windowMat.uniforms.uTime.value = this.timeSec;
    this.windowMat.uniforms.uWindowLight.value = state.windowBokehLight;
    this.windowMat.uniforms.uWarmLight.value = state.warmLampLight;
    this.windowMat.uniforms.uCoolLight.value = state.coolRimLight;

    this.hemiLight.intensity = 0.24 + 0.24 * Math.max(state.warmLampLight, state.coolRimLight);
    this.warmLampDir.intensity = 2.75 * state.warmLampLight;
    this.warmLampPoint.intensity = 2.9 * state.warmLampLight;
    this.tableLampShadeMat.emissiveIntensity = 0.1 + 0.85 * state.warmLampLight;
    this.coolNeonRim.intensity = 2.6 * state.coolRimLight;
    this.roseNeonBack.intensity = 1.45 * state.coolRimLight;
    this.neonSignLight.intensity = 1.45 * state.neonCupLight;

    // Neon line-art coffee cup (flickers on once, steady 1.0, fades LAST in outro)
    const n = state.neonCupLight;
    this.neonCupCoreMat.opacity = Math.min(1, n * 1.0);
    this.neonCupGlowMat.opacity = Math.min(1, n * 0.56);
    this.neonSteamCoreMat.opacity = Math.min(1, n * 1.0);
    this.neonSteamGlowMat.opacity = Math.min(1, n * 0.52);

    // Poured liquid conservation: portafilter sight reservoir drains as cup fill meniscus rises
    const fillY = 0.19 + sim.cupFillLevel * 0.255;
    const cupMeniscusRadiusScale = 0.72 + sim.cupFillLevel * 0.28;
    this.coffeeTopMesh.position.y = fillY;
    this.coffeeTopMesh.scale.setScalar(cupMeniscusRadiusScale);
    this.cremaRippleMesh.position.y = fillY + 0.005;
    this.steamPoints.position.y = fillY + 0.01;

    const resScale = Math.max(0.06, sim.reservoirLevel);
    this.portafilterReservoirMesh.scale.set(1, resScale, 1);
    this.portafilterReservoirMesh.position.y = 0.015 + resScale * 0.065;

    // Twin espresso streams bridge nozzle (y=1.265) down to exact rising crema surface fillY
    const pour = state.espressoPourIntensity;
    const pourVisible = pour > 0.02 && sim.reservoirLevel > 0.01;
    this.espressoStreamLeft.visible = pourVisible;
    this.espressoStreamRight.visible = pourVisible;
    this.cremaRippleMesh.visible = pourVisible;
    if (pourVisible) {
      const nozzleY = 1.265;
      const streamLen = Math.max(0.12, nozzleY - fillY);
      const midY = fillY + streamLen * 0.5;
      this.espressoStreamLeft.scale.set(1, streamLen, 1);
      this.espressoStreamLeft.position.set(-0.088, midY, 0);
      this.espressoStreamRight.scale.set(1, streamLen, 1);
      this.espressoStreamRight.position.set(0.088, midY, 0);

      this.espressoStreamMat.uniforms.uFlowPhase.value = sim.pourFlowPhase;
      this.espressoStreamMat.uniforms.uOpacity.value = pour * 0.94;
      const pulse = (sim.pourFlowPhase * 0.65) % 1;
      this.cremaRippleMesh.scale.setScalar((0.62 + pulse * 0.85) * cupMeniscusRadiusScale);
      this.cremaRippleMat.opacity = pour * (1 - pulse) * 0.48;
    }

    // Dynamic hero beans dropping smoothly onto counter bed beside the can
    let hbCount = 0;
    for (let i = 0; i < sim.heroBeans.length && hbCount < this.heroBeanMesh.instanceMatrix.count; i++) {
      const b = sim.heroBeans[i];
      if (b.cooldownSec > 0) continue;
      this._dummy.position.set(mToScene(b.xM), mToScene(b.yM), mToScene(b.zM));
      this._dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
      this._dummy.scale.setScalar(b.scale);
      this._dummy.updateMatrix();
      this.heroBeanMesh.setMatrixAt(hbCount++, this._dummy.matrix);
    }
    this.heroBeanMesh.count = hbCount;
    this.heroBeanMesh.instanceMatrix.needsUpdate = true;

    // Buoyant curling steam puffs above the small ceramic cup (tinted by nearby lights, never plain grey)
    for (let i = 0; i < sim.steam.length && i < this.steamPosAttr.count; i++) {
      const s = sim.steam[i];
      this.steamPosAttr.setXYZ(i, mToScene(s.x), mToScene(s.y), mToScene(s.z));
      const fadeIn = Math.min(1, s.age / 0.45);
      const fadeOut = s.temp * s.temp;
      this.steamAlphaAttr.setX(i, fadeIn * fadeOut);
      this.steamSizeAttr.setX(i, 0.32 + (1 - s.temp) * 0.72);
    }
    this.steamPosAttr.needsUpdate = true;
    this.steamAlphaAttr.needsUpdate = true;
    this.steamSizeAttr.needsUpdate = true;
    this.steamMat.uniforms.uOpacity.value = 0.36 * (0.28 + 0.72 * state.warmLampLight);
    const coolTint = new THREE.Color('#B4DCE4');
    const warmTint = new THREE.Color('#FFE5C4');
    const steamTint = this.steamMat.uniforms.uSteamTint.value as THREE.Color;
    const warmShare =
      state.warmLampLight / Math.max(0.05, state.warmLampLight + state.coolRimLight);
    steamTint.copy(coolTint).lerp(warmTint, warmShare);

    // Cold droplets growing & sliding down the can surface
    let dCount = 0;
    for (let i = 0; i < sim.droplets.length && dCount < this.dropletMesh.instanceMatrix.count; i++) {
      const d = sim.droplets[i];
      this._dummy.position.set(
        Math.sin(d.angle) * CAN_BODY_RADIUS_SCENE,
        canYMToSceneY(d.yM),
        Math.cos(d.angle) * CAN_BODY_RADIUS_SCENE
      );
      this._dummy.rotation.set(0, 0, 0);
      const rs = mToScene(d.radiusM);
      this._dummy.scale.set(rs * 0.42, rs * (d.sliding ? 0.85 : 0.50), rs * 0.22);
      this._dummy.updateMatrix();
      this.dropletMesh.setMatrixAt(dCount++, this._dummy.matrix);
    }
    this.dropletMesh.count = dCount;
    this.dropletMesh.instanceMatrix.needsUpdate = true;
    this.dropletMat.opacity = 0.50 * (0.35 + 0.65 * Math.max(state.warmLampLight, state.coolRimLight));

    // Fine sparkling fizz rising from the top of the can
    let fCount = 0;
    for (let i = 0; i < sim.fizz.length && fCount < this.fizzMesh.instanceMatrix.count; i++) {
      const f = sim.fizz[i];
      const u = f.life / Math.max(0.01, f.maxLife);
      const alpha = Math.sin(Math.min(1, u) * Math.PI);
      if (alpha <= 0.03) continue;
      this._dummy.position.set(mToScene(f.x), canYMToSceneY(f.y), mToScene(f.z));
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.setScalar(f.scale * (0.5 + alpha * 0.6));
      this._dummy.updateMatrix();
      this.fizzMesh.setMatrixAt(fCount++, this._dummy.matrix);
    }
    this.fizzMesh.count = fCount;
    this.fizzMesh.instanceMatrix.needsUpdate = true;
    this.fizzMat.opacity = 0.68 * (0.25 + 0.75 * Math.max(state.warmLampLight, state.coolRimLight));
  }

  dispose(): void {
    this.dropletMesh.removeFromParent();
    this.canOverlayGroup.removeFromParent();
    this.counterGroup.removeFromParent();
    this.root.removeFromParent();
    this.dropletMesh.count = 0;
    this.fizzMesh.count = 0;
    this.heroBeanMesh.count = 0;
    if (this.reflector) {
      this.reflector.dispose?.();
    }
    this.woodMaps.dispose();
    this.beanMaps.dispose();
    this.cremaTex.dispose();
    this.shadowTex.dispose();
    this.steamTex.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}
