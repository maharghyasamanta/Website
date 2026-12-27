import { type MutableRefObject, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { FLAVOR_ORDER, FLAVORS, type FlavorId } from '../data/flavors';
import { computeResponsiveCamZ, computeStoryViewportFraming } from '../utils/scrollStory';
import type { CalloutFrameUpdater } from './IngredientCalloutOverlay';
import {
  createCanLabelTexture,
  createCampaLabelTexture,
  createColaFoamTexture,
  createColaFoamBandTexture,
  createCondensationMaps,
  createCherrySkinTexture,
  createBlueberryBloomTexture,
  createSaffronRiceTexture,
  createCopperHammeredMaps,
  createSteamPuffTexture,
  createMintLeafMaps,
  createStarAniseWoodMaps,
  createCardamomHuskMaps,
  createWalnutTableMaps,
  createWovenCoasterMaps,
  createContactShadowTexture,
  createIceCrystalMaps,
  createChickenDrumstickMaps,
  createBengaliRiceTexture,
  createGoldenAlooMaps,
  createBengaliChickenMaps,
  createCoffeeCanLabelTexture,
  createCoffeeBeanMaps,
  createCampaCanLabelTexture,
  createPosterBackdropTexture,
} from '../three/proceduralTextures';
import {
  createSodaCanRig,
  createCoffeeCanRig,
  createCampaBottleRig,
  createBiriyaniHandiRig,
  createBengaliBiryaniRig,
  createSharedBerryResources,
  createCompositeBerryGroup,
  createFloatingSodaBubbleGroup,
  createCompositeLeafGroup,
  createTableEnvironmentRig,
} from '../three/proceduralModels';
import {
  expDamp,
  computeCursorTilt,
  computeBerryRepulsion,
  computeBerryFloat,
  computeParallaxOffset,
  computeTablePlacement,
  TABLE_TURN_CONSTANTS,
  computeCarouselStepDelta,
  computeCarouselSeatVisuals,
  computeCarouselLayout,
  computeSeatWorldTransform,
  evaluateTableTurnFrame,
  CAMPA_CAN_STUDIO_BUBBLE_LAYOUT,
  PARALLAX_MULTIPLIERS,
} from '../three/sodaPhysics';
import {
  BOTANICAL_GPU_DISPOSE_DELAY_SEC,
  BotanicalSystemController,
  type BottleWorldPose,
} from '../three/botanicals';
import {
  createThreeBotanicalAdapter,
  type BotanicalSceneGpuHandle,
} from '../three/botanicalSceneRig';

function buildSeatAngleMap(order: readonly FlavorId[]): {
  angles: Partial<Record<FlavorId, number>>;
  stepAngleRad: number;
  visibleHalfArcRad: number;
  wraps: boolean;
} {
  const layout = computeCarouselLayout(order.length);
  const angles: Partial<Record<FlavorId, number>> = {};
  order.forEach((id, idx) => {
    angles[id] = layout.seatAngles[idx] ?? 0;
  });
  return {
    angles,
    stepAngleRad: layout.stepAngleRad,
    visibleHalfArcRad: layout.visibleHalfArcRad,
    wraps: layout.wraps,
  };
}

export interface StorySceneControl {
  active: boolean;
  spinDeg: number;
  explode: number;
}

export interface SodaSceneProps {
  flavor: FlavorId;
  viewMode?: 'landing' | 'showcase' | 'dining' | 'story';
  itemOrder?: readonly FlavorId[];
  entranceSignal?: number;
  slideDirection: 1 | -1;
  tableView: boolean;
  autoSpin: boolean;
  exploded: boolean;
  botanicalsEnabled?: boolean;
  reduceEffects?: boolean;
  resetSignal: number;
  calloutUpdaterRef?: MutableRefObject<CalloutFrameUpdater | null>;
  storyControlRef?: MutableRefObject<StorySceneControl>;
  storyWakeRef?: MutableRefObject<((durationMs?: number) => void) | null>;
  containerClassName?: string;
  onSwitchingChange?: (switching: boolean) => void;
}

interface BerryInstanceState {
  group: THREE.Group;
  cherrySub: THREE.Group;
  blueberrySub: THREE.Group;
  starAniseSub: THREE.Group;
  iceSub: THREE.Group;
  coffeeBeanSub: THREE.Group;
  basePos: THREE.Vector3;
  targetOffset: THREE.Vector2;
  currentRepulsion: THREE.Vector2;
  angle: number;
  baseScale: number;
  isForeground: boolean;
  implodeProgress: number; // 0 = normal, 1 = imploded at center
  implodeScale: number;
  index: number;
}

interface CampaCanBubbleInstanceState {
  group: THREE.Group;
  basePos: THREE.Vector3;
  targetOffset: THREE.Vector2;
  currentRepulsion: THREE.Vector2;
  angle: number;
  baseScale: number;
  isForeground: boolean;
  implodeProgress: number;
  implodeScale: number;
  index: number;
}

interface LeafInstanceState {
  group: THREE.Group;
  basePos: THREE.Vector3;
  baseScale: number;
  baseRot: THREE.Euler;
  index: number;
}

interface BubbleState {
  x: number;
  y: number;
  z: number;
  speed: number;
  scale: number;
  driftPhase: number;
}

// Module-scope scratch math objects to prevent GC inside render loop
const _projVec = new THREE.Vector3();
const _calloutVec = new THREE.Vector3();
const _targetFogColor = new THREE.Color();
const _dummy = new THREE.Object3D();
const _campaWorldPos = new THREE.Vector3();
const _campaWorldQuat = new THREE.Quaternion();
const _campaWorldScale = new THREE.Vector3();

const BERRY_LAYOUT: Array<{
  x: number;
  y: number;
  z: number;
  scale: number;
  fg: boolean;
}> = [
  // Foreground berries (z > 1.2)
  { x: -2.05, y: 1.05, z: 2.1, scale: 0.92, fg: true }, // b1
  { x: -0.78, y: -0.52, z: 2.5, scale: 0.48, fg: true }, // b2
  { x: 1.45, y: 0.85, z: 2.35, scale: 1.08, fg: true }, // b3
  { x: -0.18, y: 1.72, z: 1.65, scale: 0.65, fg: true }, // b4
  { x: -2.85, y: -1.35, z: 1.85, scale: 0.56, fg: true }, // b5
  { x: 2.65, y: -0.15, z: 1.95, scale: 0.78, fg: true }, // b6
  // Background berries (z < -1.2)
  { x: -1.15, y: 1.55, z: -1.8, scale: 0.46, fg: false }, // b7
  { x: 0.95, y: -0.15, z: -2.1, scale: 0.42, fg: false }, // b8
  { x: -1.65, y: -1.55, z: -1.9, scale: 0.44, fg: false }, // b9
];

const LEAF_LAYOUT: Array<{
  x: number;
  y: number;
  z: number;
  scale: number;
  rot: [number, number, number];
}> = [
  { x: -3.2, y: 1.85, z: -2.6, scale: 0.7, rot: [0.3, 0.6, -0.4] },
  { x: 3.1, y: 0.55, z: -3.2, scale: 1.25, rot: [-0.2, -0.5, 0.5] },
  { x: 2.6, y: -1.35, z: -2.5, scale: 0.85, rot: [0.4, 0.3, 1.1] },
  { x: -2.9, y: -1.8, z: -3.1, scale: 1.1, rot: [-0.3, 0.8, -0.9] },
];

export default function SodaSceneCanvas({
  flavor,
  viewMode = 'showcase',
  itemOrder = FLAVOR_ORDER,
  entranceSignal = 0,
  slideDirection,
  tableView,
  autoSpin,
  exploded,
  botanicalsEnabled = true,
  reduceEffects = false,
  resetSignal,
  calloutUpdaterRef,
  storyControlRef,
  storyWakeRef,
  containerClassName,
  onSwitchingChange,
}: SodaSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initialOrderKeyRef = useRef<string>(itemOrder.join('|'));
  const lastEntranceSignalRef = useRef<number>(entranceSignal);

  // Mutable refs so React UI updates never tear down WebGL
  const stateRef = useRef({
    flavor,
    viewMode,
    activeOrder: itemOrder as readonly FlavorId[],
    carousel: buildSeatAngleMap(itemOrder),
    slideDirection,
    tableView,
    tableBlend: tableView ? 1 : 0,
    autoSpin,
    exploded,
    botanicalsEnabled,
    reduceEffects,
    isSwitching: false,
    switchSpinDeg: 0,
    slideOffsetX: 0,
    explodedValue: 0,
    autoSpinAngle: 0,
  });
  stateRef.current.viewMode = viewMode;
  stateRef.current.autoSpin = autoSpin;
  stateRef.current.exploded = exploded;
  stateRef.current.botanicalsEnabled = botanicalsEnabled;
  stateRef.current.reduceEffects = reduceEffects;
  stateRef.current.slideDirection = slideDirection;

  const sceneHooksRef = useRef<{
    triggerFlavorSwitch: (nextFlavor: FlavorId, dir: 1 | -1) => void;
    setShowcaseOrder: (
      nextOrder: readonly FlavorId[],
      nextFlavor: FlavorId,
      animateEntrance: boolean
    ) => void;
    setTableView: (nextTable: boolean) => void;
    setExplodedFraming: (nextExploded: boolean) => void;
    resetCamera: () => void;
    wakeRender: (durationMs?: number) => void;
  } | null>(null);

  const onSwitchingRef = useRef(onSwitchingChange);
  onSwitchingRef.current = onSwitchingChange;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Keep GSAP aligned with real wall-clock time so 3D and React text transitions stay synchronized
    gsap.ticker.lagSmoothing(0);

    // 1. Software WebGL probe
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const rectInit = container.getBoundingClientRect();
    const width = Math.max(1, Math.round(rectInit.width) || container.clientWidth || window.innerWidth);
    const height = Math.max(1, Math.round(rectInit.height) || container.clientHeight || window.innerHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        preserveDrawingBuffer: isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.26;
    renderer.localClippingEnabled = true;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialFlavorCfg = FLAVORS[stateRef.current.flavor];
    const initialIsTable = stateRef.current.tableView;

    const getBackdropColors = (f: FlavorId, isTable: boolean) => {
      const c = FLAVORS[f];
      const inner = new THREE.Color(c.bgInner);
      const mid = new THREE.Color(c.bgMid);
      const outer = new THREE.Color(c.bgOuter);
      const fog = new THREE.Color(c.fogHex);
      if (isTable) {
        // Keep the vibrant emerald/blue/purple/saffron studio glow luminous behind the wooden table
        inner.multiplyScalar(1.06);
        outer.lerp(new THREE.Color('#09070a'), 0.14);
        fog.lerp(mid, 0.35);
      }
      return { inner, mid, outer, fog };
    };

    const initBg = getBackdropColors(stateRef.current.flavor, initialIsTable);
    const sceneFog = new THREE.FogExp2(initBg.fog.getHex(), initialIsTable ? 0.022 : 0.018);
    scene.fog = sceneFog;

    // Helper for poster-grade volumetric ray settings per flavor
    const getPosterConfig = (f: FlavorId) => {
      if (f === 'campaColaCan') {
        return {
          intensity: 0.44,
          mode: 0.0, // radial starburst
          rayColor: new THREE.Color('#df78ff'),
          mistColor: new THREE.Color('#8c40e8'),
          mistStrength: 0.34,
          wordOpacity: 0.88,
        };
      }
      if (f === 'campa') {
        return {
          intensity: 0.48,
          mode: 1.0, // overhead spotlight god-rays
          rayColor: new THREE.Color('#c268ff'),
          mistColor: new THREE.Color('#5a1cb8'),
          mistStrength: 0.28,
          wordOpacity: 0.92,
        };
      }
      if (f === 'campaLemon') {
        return {
          intensity: 0.38,
          mode: 0.0,
          rayColor: new THREE.Color('#efff6a'),
          mistColor: new THREE.Color('#92a80e'),
          mistStrength: 0.28,
          wordOpacity: 0.82,
        };
      }
      if (f === 'campaOrange') {
        return {
          intensity: 0.4,
          mode: 0.0,
          rayColor: new THREE.Color('#ffbe5c'),
          mistColor: new THREE.Color('#d85d08'),
          mistStrength: 0.3,
          wordOpacity: 0.84,
        };
      }
      return {
        intensity: 0.0,
        mode: 0.0,
        rayColor: new THREE.Color('#ffffff'),
        mistColor: new THREE.Color('#000000'),
        mistStrength: 0.0,
        wordOpacity: 0.0,
      };
    };

    const initPosterCfg = getPosterConfig(stateRef.current.flavor);

    // Giant editorial poster wordmark textures composited directly inside bgMat (always strictly behind all 3D geometry & glass)
    const posterMaxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const posterTextures = {
      campaColaCan: createPosterBackdropTexture('campa-violet', posterMaxAniso),
      campaLemon: createPosterBackdropTexture('campa-lemon', posterMaxAniso),
      campaOrange: createPosterBackdropTexture('campa-orange', posterMaxAniso),
      campa: createPosterBackdropTexture('refreshing-violet', posterMaxAniso),
    };
    const getPosterTexForFlavor = (f: FlavorId): THREE.CanvasTexture | null => {
      if (f === 'campaColaCan') return posterTextures.campaColaCan;
      if (f === 'campaLemon') return posterTextures.campaLemon;
      if (f === 'campaOrange') return posterTextures.campaOrange;
      if (f === 'campa') return posterTextures.campa;
      return null;
    };

    // Resolution-independent radial gradient + volumetric god-rays + giant poster wordmark inside WebGL
    const bgUniforms = {
      uInner: { value: initBg.inner.clone() },
      uMid: { value: initBg.mid.clone() },
      uOuter: { value: initBg.outer.clone() },
      uTime: { value: 0 },
      uAspect: { value: width / Math.max(1, height) },
      uRayIntensity: { value: initPosterCfg.intensity },
      uRayMode: { value: initPosterCfg.mode },
      uRayColor: { value: initPosterCfg.rayColor.clone() },
      uMistColor: { value: initPosterCfg.mistColor.clone() },
      uMistStrength: { value: initPosterCfg.mistStrength },
      uPosterTex: {
        value: getPosterTexForFlavor(stateRef.current.flavor) ?? posterTextures.campaColaCan,
      },
      uPosterOpacity: { value: initPosterCfg.wordOpacity },
      uPosterParallax: { value: new THREE.Vector2(0, 0) },
      uPosterScaleY: { value: stateRef.current.flavor === 'campa' ? 1.12 : 1.0 },
    };
    const bgGeo = new THREE.PlaneGeometry(2, 2);
    const bgMat = new THREE.ShaderMaterial({
      uniforms: bgUniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.9999, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform vec3 uInner;
        uniform vec3 uMid;
        uniform vec3 uOuter;
        uniform float uTime;
        uniform float uAspect;
        uniform float uRayIntensity;
        uniform float uRayMode;
        uniform vec3 uRayColor;
        uniform vec3 uMistColor;
        uniform float uMistStrength;
        uniform sampler2D uPosterTex;
        uniform float uPosterOpacity;
        uniform vec2 uPosterParallax;
        uniform float uPosterScaleY;
        void main() {
          float d = length((vUv - vec2(0.5, 0.62)) * vec2(1.18, 1.05)) * 1.48;
          vec3 col = mix(uInner, uMid, smoothstep(0.0, 0.48, d));
          col = mix(col, uOuter, smoothstep(0.48, 1.02, d));

          // Composite giant editorial wordmark strictly behind all 3D geometry & glass
          if (uPosterOpacity > 0.002) {
            vec2 puv = vUv - vec2(0.5, 0.65) - uPosterParallax;
            float refAspect = 1.62;
            if (uAspect > refAspect) {
              puv.x *= uAspect / refAspect;
              puv.y *= 1.08;
            } else {
              puv.y *= (refAspect / max(0.5, uAspect)) * 0.62;
            }
            puv.y /= max(0.5, uPosterScaleY);
            puv += vec2(0.5, 0.5);
            if (puv.x >= 0.0 && puv.x <= 1.0 && puv.y >= 0.0 && puv.y <= 1.0) {
              vec4 ptex = texture2D(uPosterTex, puv);
              float edgeX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
              float edgeY = smoothstep(0.28, 0.46, vUv.y);
              col = mix(col, ptex.rgb, ptex.a * uPosterOpacity * edgeX * edgeY);
            }
          }

          if (uRayIntensity > 0.001) {
            // Mode 0: Radial sunburst rays behind sleek metallic Campa cans
            vec2 pBurst = (vUv - vec2(0.5, 0.58)) * vec2(uAspect, 1.0);
            float angB = atan(pBurst.y, pBurst.x);
            float distB = length(pBurst);
            float r1 = 0.5 + 0.5 * sin(angB * 16.0 + uTime * 0.14);
            float r2 = 0.5 + 0.5 * sin(angB * 9.0 - uTime * 0.09);
            float burstRays = pow(r1 * 0.65 + r2 * 0.35, 2.2) * exp(-distB * 1.45) * smoothstep(0.02, 0.24, distB);

            // Mode 1: Dramatic top-down volumetric spotlight beams for Campa PET bottle
            vec2 pTop = (vUv - vec2(0.5, 1.12)) * vec2(uAspect, 1.0);
            float angT = atan(pTop.x, -pTop.y);
            float distT = length(pTop);
            float cone = smoothstep(0.82, 0.14, abs(angT));
            float s1 = 0.5 + 0.5 * sin(angT * 14.0 + uTime * 0.12);
            float s2 = 0.5 + 0.5 * sin(angT * 23.0 - uTime * 0.08);
            float topBeams = cone * (0.35 + 0.65 * pow(s1 * 0.6 + s2 * 0.4, 2.0)) * smoothstep(1.32, 0.18, distT);

            float rayMask = mix(burstRays, topBeams, uRayMode);
            col += uRayColor * rayMask * uRayIntensity;

            // Luminous chilled ice / mist glow along the lower horizon behind the hero
            float mistBand = exp(-pow((vUv.y - 0.38) * 4.4, 2.0)) * smoothstep(0.85, 0.12, abs(vUv.x - 0.5));
            col += uMistColor * mistBand * uMistStrength;
          }

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    const bgMesh = new THREE.Mesh(bgGeo, bgMat);
    bgMesh.frustumCulled = false;
    bgMesh.renderOrder = -100;
    scene.add(bgMesh);

    const aspect = width / height;
    const getCamZ = (asp: number, isTable: boolean) => computeResponsiveCamZ(asp, isTable);
    const getCamTarget = (isTable: boolean) =>
      isTable ? new THREE.Vector3(0, -1.08, 0) : new THREE.Vector3(0, -0.95, 0);
    const getCamPos = (asp: number, isTable: boolean) =>
      isTable
        ? new THREE.Vector3(0.24, 0.62, getCamZ(asp, true))
        : new THREE.Vector3(0, -0.72, getCamZ(asp, false));

    const camera = new THREE.PerspectiveCamera(initialIsTable ? 36 : 32, aspect, 0.1, 100);
    camera.position.copy(getCamPos(aspect, initialIsTable));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.target.copy(getCamTarget(initialIsTable));
    controls.minPolarAngle = initialIsTable ? Math.PI * 0.22 : Math.PI * 0.28;
    controls.maxPolarAngle = initialIsTable ? Math.PI * 0.46 : Math.PI * 0.72;
    controls.update();

    // 2. Studio Environment Map via RoomEnvironment + PMREMGenerator
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // 3. Bright Crisp 4-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xe0f7ff, 0x16382f, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff9f0, 2.35);
    keyLight.position.set(5, 6.5, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const frontFillLight = new THREE.DirectionalLight(0xffffff, 0.42);
    frontFillLight.position.set(-1.5, 2.2, 6.5);
    scene.add(frontFillLight);

    const rimLight = new THREE.DirectionalLight(0xa5f3fc, 1.65);
    rimLight.position.set(-5.5, 3, -4.5);
    scene.add(rimLight);

    const pinkAccentLight = new THREE.PointLight(0xfde8f2, 2.2, 18, 1.4);
    pinkAccentLight.position.set(-2.5, -2.2, 4.2);
    scene.add(pinkAccentLight);

    // 4. Procedural Textures & Composite Models
    const maxAniso = isSoftwareGl ? 1 : Math.min(16, renderer.capabilities.getMaxAnisotropy());
    const classicTex = createCanLabelTexture('classic', maxAniso);
    const blueTex = createCanLabelTexture('blue', maxAniso);
    const campaLabelTex = createCampaLabelTexture(maxAniso);
    const colaFoamTex = createColaFoamTexture();
    const colaFoamBandTex = createColaFoamBandTexture();
    const condensationMaps = createCondensationMaps();
    const cherrySkinTex = createCherrySkinTexture();
    const blueberryBloomTex = createBlueberryBloomTexture();
    const riceMaps = createSaffronRiceTexture(maxAniso);
    const copperMaps = createCopperHammeredMaps(maxAniso);
    const steamPuffTex = createSteamPuffTexture();
    const mintMaps = createMintLeafMaps(maxAniso);
    const aniseMaps = createStarAniseWoodMaps(maxAniso);
    const cardamomMaps = createCardamomHuskMaps(maxAniso);
    const walnutMaps = createWalnutTableMaps(maxAniso);
    const coasterMaps = createWovenCoasterMaps(maxAniso);
    const contactShadowTex = createContactShadowTexture();
    const iceMaps = createIceCrystalMaps();
    const chickenMaps = createChickenDrumstickMaps(maxAniso);
    const bengaliRiceMaps = createBengaliRiceTexture(maxAniso);
    const goldenAlooMaps = createGoldenAlooMaps(maxAniso);
    const bengaliChickenMaps = createBengaliChickenMaps(maxAniso);
    const coffeeLabelTex = createCoffeeCanLabelTexture(maxAniso);
    const coffeeBeanMaps = createCoffeeBeanMaps(maxAniso);
    const campaLemonTex = createCampaCanLabelTexture('lemon', maxAniso);
    const campaColaCanTex = createCampaCanLabelTexture('cola', maxAniso);
    const campaOrangeTex = createCampaCanLabelTexture('orange', maxAniso);

    const initialFlavor = stateRef.current.flavor;

    const classicCanRig = createSodaCanRig(classicTex, condensationMaps, isSoftwareGl);
    const blueCanRig = createSodaCanRig(blueTex, condensationMaps, isSoftwareGl);
    const coffeeCanRig = createCoffeeCanRig(coffeeLabelTex, condensationMaps, isSoftwareGl);
    const campaLemonRig = createCoffeeCanRig(
      campaLemonTex,
      condensationMaps,
      isSoftwareGl,
      'metallic'
    );
    const campaColaCanRig = createCoffeeCanRig(
      campaColaCanTex,
      condensationMaps,
      isSoftwareGl,
      'metallic'
    );
    const campaOrangeRig = createCoffeeCanRig(
      campaOrangeTex,
      condensationMaps,
      isSoftwareGl,
      'metallic'
    );
    const campaRig = createCampaBottleRig(
      campaLabelTex,
      colaFoamTex,
      colaFoamBandTex,
      condensationMaps,
      isSoftwareGl
    );
    const biriyaniRig = createBiriyaniHandiRig(
      riceMaps,
      copperMaps,
      steamPuffTex,
      isSoftwareGl,
      mintMaps,
      chickenMaps
    );
    const bengaliRig = createBengaliBiryaniRig(
      bengaliRiceMaps,
      bengaliChickenMaps,
      goldenAlooMaps,
      steamPuffTex,
      isSoftwareGl,
      mintMaps
    );

    biriyaniRig.setTableModeAmount(initialIsTable ? 1 : 0);
    bengaliRig.setTableModeAmount(initialIsTable ? 1 : 0);

    const getStudioSpecs = (id: FlavorId) => ({
      rotZ:
        id === 'bengali'
          ? -0.06
          : id === 'biriyani'
          ? -0.14
          : id === 'campa'
          ? -0.26
          : id === 'coffee' ||
            id === 'campaLemon' ||
            id === 'campaColaCan' ||
            id === 'campaOrange'
          ? -0.28
          : -0.32,
      scale:
        id === 'bengali'
          ? 1.26
          : id === 'biriyani'
          ? 1.24
          : id === 'campa'
          ? 0.74
          : id === 'coffee' ||
            id === 'campaLemon' ||
            id === 'campaColaCan' ||
            id === 'campaOrange'
          ? 0.75
          : 0.8,
    });

    const itemRoots: Record<FlavorId, THREE.Group> = {
      classic: classicCanRig.root,
      blue: blueCanRig.root,
      campa: campaRig.root,
      campaLemon: campaLemonRig.root,
      campaColaCan: campaColaCanRig.root,
      campaOrange: campaOrangeRig.root,
      coffee: coffeeCanRig.root,
      biriyani: biriyaniRig.root,
      bengali: bengaliRig.root,
    };

    const itemPivots: Record<FlavorId, THREE.Group> = {
      classic: new THREE.Group(),
      blue: new THREE.Group(),
      campa: new THREE.Group(),
      campaLemon: new THREE.Group(),
      campaColaCan: new THREE.Group(),
      campaOrange: new THREE.Group(),
      coffee: new THREE.Group(),
      biriyani: new THREE.Group(),
      bengali: new THREE.Group(),
    };

    (Object.keys(itemPivots) as FlavorId[]).forEach((id) => {
      const pivot = itemPivots[id];
      const placement = computeTablePlacement(id);
      const studio = getStudioSpecs(id);
      pivot.add(itemRoots[id]);
      pivot.visible = id === initialFlavor;
      pivot.rotation.z = initialIsTable ? 0 : studio.rotZ;
      pivot.scale.setScalar(initialIsTable ? placement.scale : studio.scale);
      pivot.position.set(0, initialIsTable ? placement.pivotY : -0.08, 0);
      scene.add(pivot);
    });

    const sharedBerryRes = createSharedBerryResources(cherrySkinTex, blueberryBloomTex, {
      aniseMaps,
      cardamomMaps,
      leafMaps: mintMaps,
      iceMaps,
      coffeeBeanMaps,
    });

    const tableRig = createTableEnvironmentRig(
      walnutMaps,
      coasterMaps,
      copperMaps,
      contactShadowTex,
      sharedBerryRes,
      isSoftwareGl
    );
    tableRig.setFlavor(initialFlavor);
    tableRig.setVisible(initialIsTable);
    scene.add(tableRig.root);

    const berriesFGGroup = new THREE.Group();
    const berriesBGGroup = new THREE.Group();
    const leavesBGGroup = new THREE.Group();
    berriesFGGroup.visible = !initialIsTable;
    berriesBGGroup.visible = !initialIsTable;
    leavesBGGroup.visible = !initialIsTable;
    scene.add(leavesBGGroup, berriesBGGroup, berriesFGGroup);

    const applyOrbiterFlavor = (
      b: {
        cherrySub: THREE.Group;
        blueberrySub: THREE.Group;
        starAniseSub: THREE.Group;
        iceSub: THREE.Group;
        coffeeBeanSub: THREE.Group;
      },
      f: FlavorId
    ) => {
      b.cherrySub.visible = f === 'classic';
      b.blueberrySub.visible = f === 'blue';
      b.starAniseSub.visible = f === 'biriyani' || f === 'bengali';
      b.iceSub.visible =
        f === 'campa' || f === 'campaLemon' || f === 'campaColaCan' || f === 'campaOrange';
      b.coffeeBeanSub.visible = f === 'coffee';
    };

    const berryStates: BerryInstanceState[] = BERRY_LAYOUT.map((cfg, i) => {
      const { group, cherrySub, blueberrySub, starAniseSub, iceSub, coffeeBeanSub } =
        createCompositeBerryGroup(sharedBerryRes, i);
      applyOrbiterFlavor(
        { cherrySub, blueberrySub, starAniseSub, iceSub, coffeeBeanSub },
        initialFlavor
      );

      group.position.set(cfg.x, cfg.y, cfg.z);
      group.scale.setScalar(cfg.scale);
      (cfg.fg ? berriesFGGroup : berriesBGGroup).add(group);

      return {
        group,
        cherrySub,
        blueberrySub,
        starAniseSub,
        iceSub,
        coffeeBeanSub,
        basePos: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
        targetOffset: new THREE.Vector2(0, 0),
        currentRepulsion: new THREE.Vector2(0, 0),
        angle: (i * 47) % 360,
        baseScale: cfg.scale,
        isForeground: cfg.fg,
        implodeProgress: 0,
        implodeScale: 1,
        index: i,
      };
    });

    // Dedicated sculpted 3D floating soda bubbles for Campa Cola Can (alongside the crystal ice cubes)
    const campaCanBubbleStates: CampaCanBubbleInstanceState[] =
      CAMPA_CAN_STUDIO_BUBBLE_LAYOUT.map((cfg, i) => {
        const group = createFloatingSodaBubbleGroup(sharedBerryRes, i + 20);
        const isCampaCan = initialFlavor === 'campaColaCan';
        group.visible = isCampaCan;
        group.position.set(cfg.x, cfg.y, cfg.z);
        group.scale.setScalar(cfg.scale);
        (cfg.fg ? berriesFGGroup : berriesBGGroup).add(group);

        return {
          group,
          basePos: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
          targetOffset: new THREE.Vector2(0, 0),
          currentRepulsion: new THREE.Vector2(0, 0),
          angle: (i * 61) % 360,
          baseScale: cfg.scale,
          isForeground: cfg.fg,
          implodeProgress: isCampaCan ? 0 : 1,
          implodeScale: isCampaCan ? 1 : 0.08,
          index: i + BERRY_LAYOUT.length,
        };
      });

    const leafStates: LeafInstanceState[] = LEAF_LAYOUT.map((cfg, i) => {
      const group = createCompositeLeafGroup(sharedBerryRes);
      group.position.set(cfg.x, cfg.y, cfg.z);
      group.scale.setScalar(cfg.scale);
      group.rotation.set(...cfg.rot);
      leavesBGGroup.add(group);
      return {
        group,
        basePos: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
        baseScale: cfg.scale,
        baseRot: new THREE.Euler(...cfg.rot),
        index: i,
      };
    });

    // 5. Instanced 3D Soda Bubbles (48 bubbles > 20 threshold -> InstancedMesh)
    const bubbleCount = 48;
    const bubbleGeo = new THREE.SphereGeometry(0.055, 14, 14);
    const bubbleMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      envMapIntensity: 1.8,
    });
    const bubblesInstanced = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
    bubblesInstanced.frustumCulled = false;
    bubblesInstanced.visible = !initialIsTable;
    scene.add(bubblesInstanced);

    const bubbleStates: BubbleState[] = Array.from({ length: bubbleCount }, (_, i) => ({
      x: ((i * 73) % 100) / 10 - 5,
      y: ((i * 37) % 100) / 14 - 3.5,
      z: ((i * 29) % 40) / 10 - 2.2,
      speed: 0.35 + ((i * 19) % 10) * 0.055,
      scale: 0.45 + ((i * 13) % 10) * 0.095,
      driftPhase: i * 0.7,
    }));

    // Lazy Campa-only 3D Botanicals physics & instancing controller (0 GPU allocations until Campa Cola activates)
    const botanicalController = new BotanicalSystemController<BotanicalSceneGpuHandle>(
      createThreeBotanicalAdapter(scene, maxAniso)
    );
    let botanicalDisposeTimer: number | null = null;
    const lastCampaPose: BottleWorldPose = {
      position: { x: 0, y: -0.08, z: 0 },
      quaternion: { x: 0, y: 0, z: 0, w: 1 },
      scale: 0.68,
      turntableCenter: { x: 0, y: -1.16, z: 0 },
    };
    let lastDsMesh = '';
    let lastDsBodies = '';
    let lastDsPhase = '';
    let lastDsAllocs = '';
    let lastDsDisps = '';
    const syncBotanicalDataset = () => {
      const mCount = botanicalController.handle
        ? String(botanicalController.handle.instancedMeshes.length)
        : '0';
      const bCount = String(botanicalController.activeBodyCount);
      const phaseStr = botanicalController.phase;
      const allocStr = String(botanicalController.allocationsCount);
      const dispStr = String(botanicalController.disposalsCount);
      if (mCount !== lastDsMesh) {
        lastDsMesh = mCount;
        document.body.dataset.botanicalMeshCount = mCount;
      }
      if (bCount !== lastDsBodies) {
        lastDsBodies = bCount;
        document.body.dataset.botanicalBodyCount = bCount;
      }
      if (phaseStr !== lastDsPhase) {
        lastDsPhase = phaseStr;
        document.body.dataset.botanicalPhase = phaseStr;
      }
      if (allocStr !== lastDsAllocs) {
        lastDsAllocs = allocStr;
        document.body.dataset.botanicalAllocations = allocStr;
      }
      if (dispStr !== lastDsDisps) {
        lastDsDisps = dispStr;
        document.body.dataset.botanicalDisposals = dispStr;
      }
    };
    let lastDsCampaCanBubbles = '';
    const syncCampaCanBubbleDataset = (f: FlavorId) => {
      const nextVal = f === 'campaColaCan' ? 'active' : 'hidden';
      if (nextVal !== lastDsCampaCanBubbles) {
        lastDsCampaCanBubbles = nextVal;
        document.body.dataset.campaCanBubbles = nextVal;
      }
    };
    syncBotanicalDataset();
    syncCampaCanBubbleDataset(initialFlavor);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 6. Pointer, Motion Impulse & Parallax State
    const pointer = { x: 0, y: 0, px: width / 2, py: height / 2 };
    const prevPointer = { x: 0, y: 0 };
    const pointerVel = { x: 0, y: 0 };
    const currentMouse = { x: 0, y: 0 };
    let prevOrbitAzimuth = controls.getAzimuthalAngle();
    let prevOrbitPolar = controls.getPolarAngle();
    const orbitVel = { x: 0, z: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.px = e.clientX;
      pointer.py = e.clientY;
      pointer.x = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      pointer.y = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let viewW = width;
    let viewH = height;

    const handleResize = () => {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      viewW = Math.max(1, Math.round(rect.width) || container.clientWidth || window.innerWidth);
      viewH = Math.max(1, Math.round(rect.height) || container.clientHeight || window.innerHeight);
      const asp = viewW / Math.max(1, viewH);
      camera.aspect = asp;
      bgUniforms.uAspect.value = asp;
      camera.position.z = getCamZ(asp, stateRef.current.tableView);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(viewW, viewH, false);
      controls.update();
      if (isSoftwareGl) {
        renderer.render(scene, camera);
      }
      wakeRender(350);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => handleResize()) : null;
    resizeObserver?.observe(container);

    // WebGL context loss safety
    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    // 7. Choreographed Rotating Dining Table Transition (round walnut table turns 72 deg carrying outgoing & incoming items)
    let activeBerryTls: gsap.core.Timeline[] = [];

    const initialOrder = stateRef.current.activeOrder;
    const initialIdx = Math.max(0, initialOrder.indexOf(initialFlavor));
    const initialAngle = -(stateRef.current.carousel.angles[initialFlavor] ?? 0);
    const turnState = {
      active: false,
      fromFlavor: null as FlavorId | null,
      toFlavor: initialFlavor as FlavorId,
      cumulativeSteps: initialIdx,
      fromAngle: initialAngle,
      toAngle: initialAngle,
      currentAngle: initialAngle,
      durationSec: TABLE_TURN_CONSTANTS.DURATION_SEC as number,
      progress: 1,
      startedAtMs: 0,
      angularVel: 0,
      bgFromInner: bgUniforms.uInner.value.clone(),
      bgFromMid: bgUniforms.uMid.value.clone(),
      bgFromOuter: bgUniforms.uOuter.value.clone(),
      bgToInner: bgUniforms.uInner.value.clone(),
      bgToMid: bgUniforms.uMid.value.clone(),
      bgToOuter: bgUniforms.uOuter.value.clone(),
    };
    document.body.dataset.tableAngleDeg = String(Math.round((initialAngle * 180) / Math.PI));

    const TABLE_TOP_Y = -1.16;

    const positionPivotOnTable = (
      id: FlavorId,
      seatLocalAngle: number,
      tableAngle: number,
      transitionScale: number,
      facingYawOverride: number,
      tableBlend: number,
      studioFloatY: number,
      stepAngleRad: number = TABLE_TURN_CONSTANTS.STEP_ANGLE_RAD
    ) => {
      const pivot = itemPivots[id];
      const placement = computeTablePlacement(id, TABLE_TOP_Y);
      const studio = getStudioSpecs(id);
      const seat = computeSeatWorldTransform(
        seatLocalAngle,
        tableAngle,
        TABLE_TURN_CONSTANTS.PIVOT_Z,
        TABLE_TURN_CONSTANTS.SEAT_RADIUS,
        stepAngleRad
      );
      const viewportW = typeof window !== 'undefined' ? window.innerWidth : viewW;
      const storyFraming = computeStoryViewportFraming(
        id,
        viewportW,
        Boolean(storyControlRef?.current?.active) && tableBlend < 0.05
      );
      const studioScale = studio.scale * storyFraming.scaleMultiplier;
      const targetScale = THREE.MathUtils.lerp(studioScale, placement.scale, tableBlend);
      const scaledTablePivotY =
        TABLE_TOP_Y + (placement.pivotY - TABLE_TOP_Y) * transitionScale + 0.002;
      const targetPosY = THREE.MathUtils.lerp(
        studioFloatY + storyFraming.offsetY,
        scaledTablePivotY,
        tableBlend
      );
      const targetRotZ = THREE.MathUtils.lerp(
        studio.rotZ * storyFraming.rotZMultiplier,
        0,
        tableBlend
      );

      pivot.position.set(
        seat.x + storyFraming.offsetX * (1 - tableBlend),
        targetPosY,
        seat.z
      );
      pivot.rotation.y = THREE.MathUtils.lerp(0, facingYawOverride, tableBlend);
      pivot.rotation.z = targetRotZ;
      pivot.scale.setScalar(Math.max(0.001, targetScale * transitionScale));
    };

    const syncCarouselScene = (
      tableAngle: number,
      activeFlavor: FlavorId,
      tableBlend: number,
      explodedValue: number,
      studioFloatY: number,
      turnProgress: number,
      turnActive: boolean,
      _turnDirSign: number
    ) => {
      tableRig.setTurntableAngle(tableAngle);
      const seatPoses: Array<{
        id: FlavorId;
        localAngle: number;
        scale: number;
        visible: boolean;
        stepAngleRad: number;
      }> = [];

      const activeOrder = stateRef.current.activeOrder;
      const carousel = stateRef.current.carousel;
      const activeSet = new Set(activeOrder);

      for (const id of FLAVOR_ORDER) {
        if (!activeSet.has(id)) {
          itemPivots[id].visible = false;
        }
      }

      for (const id of activeOrder) {
        const isHero = id === activeFlavor;
        const localAngle = carousel.angles[id] ?? 0;
        const worldAngle = tableAngle + localAngle;
        const visual = computeCarouselSeatVisuals(
          worldAngle,
          explodedValue * tableBlend,
          carousel.stepAngleRad,
          carousel.visibleHalfArcRad
        );
        const pivot = itemPivots[id];

        if (tableBlend < 0.04) {
          pivot.visible = isHero;
          if (isHero) {
            positionPivotOnTable(
              id,
              -tableAngle,
              tableAngle,
              1,
              0,
              tableBlend,
              studioFloatY,
              carousel.stepAngleRad
            );
          }
          seatPoses.push({
            id,
            localAngle,
            scale: 0,
            visible: false,
            stepAngleRad: carousel.stepAngleRad,
          });
          continue;
        }

        const effectiveScale = isHero ? visual.scale : visual.scale * tableBlend;
        const visible = visual.visible && effectiveScale > 0.015;
        pivot.visible = visible;
        if (visible) {
          const liftBoost =
            turnActive && isHero
              ? Math.sin(Math.min(1, turnProgress) * Math.PI) * 0.09 * (1 - tableBlend)
              : 0;
          positionPivotOnTable(
            id,
            localAngle,
            tableAngle,
            effectiveScale,
            0,
            tableBlend,
            studioFloatY + liftBoost,
            carousel.stepAngleRad
          );
        }

        seatPoses.push({
          id,
          localAngle,
          scale: effectiveScale,
          visible,
          stepAngleRad: carousel.stepAngleRad,
        });
      }

      tableRig.configureCarouselSeats(seatPoses);
    };

    // Initialize curved table layout immediately on mount
    syncCarouselScene(initialAngle, initialFlavor, initialIsTable ? 1 : 0, 0, 0, 1, false, 0);

    const applyBodyThemeClass = (nextFlavor: FlavorId) => {
      const body = document.body;
      body.classList.remove(
        'blue-theme',
        'biriyani-theme',
        'campa-theme',
        'campaLemon-theme',
        'campaColaCan-theme',
        'campaOrange-theme',
        'coffee-theme',
        'bengali-theme'
      );
      if (nextFlavor === 'blue') body.classList.add('blue-theme');
      else if (nextFlavor === 'biriyani') body.classList.add('biriyani-theme');
      else if (nextFlavor === 'campa') body.classList.add('campa-theme');
      else if (nextFlavor === 'campaLemon') body.classList.add('campaLemon-theme');
      else if (nextFlavor === 'campaColaCan') body.classList.add('campaColaCan-theme');
      else if (nextFlavor === 'campaOrange') body.classList.add('campaOrange-theme');
      else if (nextFlavor === 'coffee') body.classList.add('coffee-theme');
      else if (nextFlavor === 'bengali') body.classList.add('bengali-theme');
    };

    const setShowcaseOrder = (
      nextOrder: readonly FlavorId[],
      requestedFlavor: FlavorId,
      animateEntrance: boolean
    ) => {
      const resolvedFlavor = nextOrder.includes(requestedFlavor)
        ? requestedFlavor
        : (nextOrder[0] ?? 'classic');
      const nextCarousel = buildSeatAngleMap(nextOrder);
      stateRef.current.activeOrder = nextOrder;
      stateRef.current.carousel = nextCarousel;
      stateRef.current.flavor = resolvedFlavor;
      document.body.dataset.flavor = resolvedFlavor;

      if (activeBerryTls.length > 0) {
        activeBerryTls.forEach((tl) => tl.kill());
        activeBerryTls = [];
      }

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const cfg = FLAVORS[resolvedFlavor];
      applyBodyThemeClass(resolvedFlavor);
      berryStates.forEach((b) => applyOrbiterFlavor(b, resolvedFlavor));
      campaCanBubbleStates.forEach((bb) => {
        const active = resolvedFlavor === 'campaColaCan';
        bb.group.visible = active;
        bb.implodeProgress = active ? 0 : 1;
        bb.implodeScale = active ? 1 : 0.08;
        bb.targetOffset.set(0, 0);
        bb.currentRepulsion.set(0, 0);
      });
      syncCampaCanBubbleDataset(resolvedFlavor);

      const targetBg = getBackdropColors(resolvedFlavor, stateRef.current.tableView);
      const targetAngle = -(nextCarousel.angles[resolvedFlavor] ?? 0);
      const nextIdx = Math.max(0, nextOrder.indexOf(resolvedFlavor));

      turnState.fromFlavor = null;
      turnState.toFlavor = resolvedFlavor;
      turnState.cumulativeSteps = nextIdx;
      turnState.toAngle = targetAngle;

      gsap.killTweensOf(document.body);
      document.body.style.setProperty('--bg-inner', cfg.bgInner);
      document.body.style.setProperty('--bg-mid', cfg.bgMid);
      document.body.style.setProperty('--bg-outer', cfg.bgOuter);
      bgUniforms.uInner.value.copy(targetBg.inner);
      bgUniforms.uMid.value.copy(targetBg.mid);
      bgUniforms.uOuter.value.copy(targetBg.outer);
      const nextPoster = getPosterConfig(resolvedFlavor);
      bgUniforms.uRayIntensity.value = nextPoster.intensity;
      bgUniforms.uRayMode.value = nextPoster.mode;
      bgUniforms.uRayColor.value.copy(nextPoster.rayColor);
      bgUniforms.uMistColor.value.copy(nextPoster.mistColor);
      bgUniforms.uMistStrength.value = nextPoster.mistStrength;
      const pTex = getPosterTexForFlavor(resolvedFlavor);
      if (pTex) bgUniforms.uPosterTex.value = pTex;
      bgUniforms.uPosterOpacity.value = nextPoster.wordOpacity;
      bgUniforms.uPosterScaleY.value = resolvedFlavor === 'campa' ? 1.12 : 1.0;

      if (animateEntrance && !reducedMotion) {
        const startAngle = targetAngle - (22 * Math.PI) / 180;
        turnState.active = true;
        turnState.fromAngle = startAngle;
        turnState.currentAngle = startAngle;
        turnState.durationSec = 0.68;
        turnState.progress = 0;
        turnState.startedAtMs = performance.now();
        turnState.angularVel = 0;
        turnState.bgFromInner.copy(targetBg.inner);
        turnState.bgFromMid.copy(targetBg.mid);
        turnState.bgFromOuter.copy(targetBg.outer);
        turnState.bgToInner.copy(targetBg.inner);
        turnState.bgToMid.copy(targetBg.mid);
        turnState.bgToOuter.copy(targetBg.outer);

        stateRef.current.isSwitching = true;
        document.body.dataset.switching = 'true';
        onSwitchingRef.current?.(true);

        syncCarouselScene(
          startAngle,
          resolvedFlavor,
          stateRef.current.tableBlend,
          stateRef.current.explodedValue,
          0,
          0,
          true,
          1
        );
        renderer.render(scene, camera);
        wakeRender(1400);
      } else {
        turnState.active = false;
        turnState.fromAngle = targetAngle;
        turnState.currentAngle = targetAngle;
        turnState.progress = 1;
        turnState.angularVel = 0;
        stateRef.current.isSwitching = false;
        document.body.dataset.switching = 'false';
        onSwitchingRef.current?.(false);

        syncCarouselScene(
          targetAngle,
          resolvedFlavor,
          stateRef.current.tableBlend,
          stateRef.current.explodedValue,
          0,
          1,
          false,
          0
        );
        document.body.dataset.tableAngleDeg = String(Math.round((targetAngle * 180) / Math.PI));
        renderer.render(scene, camera);
        wakeRender(400);
      }
    };

    const triggerFlavorSwitch = (nextFlavor: FlavorId, dir: 1 | -1 = 1) => {
      const prevFlavor = stateRef.current.flavor;
      if (prevFlavor === nextFlavor) return;
      const activeOrder = stateRef.current.activeOrder;
      if (!activeOrder.includes(nextFlavor)) return;

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      stateRef.current.flavor = nextFlavor;
      document.body.dataset.flavor = nextFlavor;

      if (activeBerryTls.length > 0) {
        activeBerryTls.forEach((tl) => tl.kill());
        activeBerryTls = [];
      }

      const cfg = FLAVORS[nextFlavor];
      const body = document.body;
      applyBodyThemeClass(nextFlavor);

      const targetBg = getBackdropColors(nextFlavor, stateRef.current.tableView);

      const carousel = stateRef.current.carousel;
      const fromIdx = Math.max(0, activeOrder.indexOf(prevFlavor));
      const toIdx = Math.max(0, activeOrder.indexOf(nextFlavor));
      const stepDelta = computeCarouselStepDelta(fromIdx, toIdx, activeOrder.length, dir);
      turnState.cumulativeSteps += stepDelta;
      const canonicalToAngle = carousel.wraps
        ? -turnState.cumulativeSteps * carousel.stepAngleRad
        : -(carousel.angles[nextFlavor] ?? 0);

      if (reducedMotion) {
        turnState.active = false;
        turnState.fromFlavor = null;
        turnState.toFlavor = nextFlavor;
        turnState.fromAngle = canonicalToAngle;
        turnState.toAngle = canonicalToAngle;
        turnState.currentAngle = canonicalToAngle;
        turnState.progress = 1;
        turnState.angularVel = 0;

        body.style.setProperty('--bg-inner', cfg.bgInner);
        body.style.setProperty('--bg-mid', cfg.bgMid);
        body.style.setProperty('--bg-outer', cfg.bgOuter);
        bgUniforms.uInner.value.copy(targetBg.inner);
        bgUniforms.uMid.value.copy(targetBg.mid);
        bgUniforms.uOuter.value.copy(targetBg.outer);

        syncCarouselScene(
          canonicalToAngle,
          nextFlavor,
          stateRef.current.tableBlend,
          stateRef.current.explodedValue,
          0,
          1,
          false,
          0
        );

        berryStates.forEach((b) => applyOrbiterFlavor(b, nextFlavor));
        campaCanBubbleStates.forEach((bb) => {
          const active = nextFlavor === 'campaColaCan';
          bb.group.visible = active;
          bb.implodeProgress = active ? 0 : 1;
          bb.implodeScale = active ? 1 : 0.08;
          bb.targetOffset.set(0, 0);
          bb.currentRepulsion.set(0, 0);
        });
        syncCampaCanBubbleDataset(nextFlavor);
        stateRef.current.isSwitching = false;
        document.body.dataset.switching = 'false';
        onSwitchingRef.current?.(false);
        controls.update();
        renderer.render(scene, camera);
        wakeRender(350);
        return;
      }

      const durationSec =
        Math.abs(stepDelta) > 1
          ? TABLE_TURN_CONSTANTS.MULTI_STEP_DURATION_SEC
          : TABLE_TURN_CONSTANTS.DURATION_SEC;

      gsap.killTweensOf(body);
      gsap.to(body, {
        '--bg-inner': cfg.bgInner,
        '--bg-mid': cfg.bgMid,
        '--bg-outer': cfg.bgOuter,
        duration: durationSec,
        ease: 'power2.inOut',
      });

      const fromAngle = turnState.currentAngle;
      const toAngle = canonicalToAngle;

      turnState.active = true;
      turnState.fromFlavor = prevFlavor;
      turnState.toFlavor = nextFlavor;
      turnState.fromAngle = fromAngle;
      turnState.toAngle = toAngle;
      turnState.durationSec = durationSec;
      turnState.progress = 0;
      turnState.startedAtMs = performance.now();
      turnState.bgFromInner.copy(bgUniforms.uInner.value);
      turnState.bgFromMid.copy(bgUniforms.uMid.value);
      turnState.bgFromOuter.copy(bgUniforms.uOuter.value);
      turnState.bgToInner.copy(targetBg.inner);
      turnState.bgToMid.copy(targetBg.mid);
      turnState.bgToOuter.copy(targetBg.outer);

      if (!getPosterTexForFlavor(nextFlavor)) {
        bgUniforms.uPosterOpacity.value = 0;
        bgUniforms.uRayIntensity.value = 0;
        bgUniforms.uMistStrength.value = 0;
      }

      stateRef.current.isSwitching = true;
      document.body.dataset.switching = 'true';
      onSwitchingRef.current?.(true);
      wakeRender(Math.round(durationSec * 1000) + 600);

      // Floating studio garnishes Implode -> Swap -> Explode (only visible in Studio View)
      berryStates.forEach((b) => {
        const nextOffX = (Math.random() - 0.5) * 1.1;
        const nextOffY = (Math.random() - 0.5) * 1.1;

        const btl = gsap.timeline();
        btl
          .to(b, {
            implodeProgress: 1,
            implodeScale: 0.08,
            duration: 0.4,
            ease: 'power2.in',
            onComplete: () => {
              applyOrbiterFlavor(b, nextFlavor);
            },
          })
          .to(b, { duration: 0.2 })
          .to(b, {
            implodeProgress: 0,
            implodeScale: 1,
            duration: 0.75,
            ease: 'back.out(1.5)',
            onStart: () => {
              b.targetOffset.set(nextOffX, nextOffY);
            },
            onComplete: () => {
              b.currentRepulsion.set(0, 0);
            },
          });
        activeBerryTls.push(btl);
      });

      syncCampaCanBubbleDataset(nextFlavor);
      if (prevFlavor === 'campaColaCan' || nextFlavor === 'campaColaCan') {
        campaCanBubbleStates.forEach((bb) => {
          const nextOffX = (Math.random() - 0.5) * 0.7;
          const nextOffY = (Math.random() - 0.5) * 0.7;
          const bbtl = gsap.timeline();
          if (nextFlavor === 'campaColaCan') {
            bb.implodeProgress = 1;
            bb.implodeScale = 0.08;
            bb.group.visible = false;
            bbtl.to(bb, { duration: 0.55 }).to(bb, {
              implodeProgress: 0,
              implodeScale: 1,
              duration: 0.75,
              ease: 'back.out(1.5)',
              onStart: () => {
                bb.group.visible = true;
                bb.targetOffset.set(nextOffX, nextOffY);
              },
              onComplete: () => {
                bb.currentRepulsion.set(0, 0);
              },
            });
          } else {
            bbtl.to(bb, {
              implodeProgress: 1,
              implodeScale: 0.08,
              duration: 0.38,
              ease: 'power2.in',
              onComplete: () => {
                bb.group.visible = false;
              },
            });
          }
          activeBerryTls.push(bbtl);
        });
      }
    };

    const transitionCameraMode = (
      isTable: boolean,
      duration: number = 0.85,
      isExploded: boolean = stateRef.current.exploded
    ) => {
      const asp = viewW / Math.max(1, viewH);
      const nextPos = getCamPos(asp, isTable);
      const nextTarget = getCamTarget(isTable);
      if (isExploded) {
        nextPos.z += isTable ? 1.15 : 0.9;
        nextPos.y += 0.14;
        nextTarget.y += 0.24;
      }
      controls.minPolarAngle = isTable ? Math.PI * 0.22 : Math.PI * 0.28;
      controls.maxPolarAngle = isTable ? Math.PI * 0.46 : Math.PI * 0.72;

      gsap.to(camera.position, {
        x: nextPos.x,
        y: nextPos.y,
        z: nextPos.z,
        duration,
        ease: 'power2.inOut',
        onUpdate: () => controls.update(),
      });
      gsap.to(controls.target, {
        x: nextTarget.x,
        y: nextTarget.y,
        z: nextTarget.z,
        duration,
        ease: 'power2.inOut',
      });
      gsap.to(camera, {
        fov: isTable ? 36 : 32,
        duration,
        ease: 'power2.inOut',
        onUpdate: () => camera.updateProjectionMatrix(),
      });

      const targetBg = getBackdropColors(stateRef.current.flavor, isTable);
      gsap.to(bgUniforms.uInner.value, {
        r: targetBg.inner.r,
        g: targetBg.inner.g,
        b: targetBg.inner.b,
        duration: 0.9,
        ease: 'power2.inOut',
      });
      gsap.to(bgUniforms.uMid.value, {
        r: targetBg.mid.r,
        g: targetBg.mid.g,
        b: targetBg.mid.b,
        duration: 0.9,
        ease: 'power2.inOut',
      });
      gsap.to(bgUniforms.uOuter.value, {
        r: targetBg.outer.r,
        g: targetBg.outer.g,
        b: targetBg.outer.b,
        duration: 0.9,
        ease: 'power2.inOut',
      });
      gsap.to(sceneFog, {
        density: isTable ? 0.022 : 0.018,
        duration: 0.75,
        ease: 'power2.inOut',
      });
    };

    const setTableView = (nextTable: boolean) => {
      if (stateRef.current.tableView === nextTable) return;
      stateRef.current.tableView = nextTable;
      gsap.to(stateRef.current, {
        tableBlend: nextTable ? 1 : 0,
        duration: 0.65,
        ease: 'power2.inOut',
      });
      transitionCameraMode(nextTable, 0.75);
    };

    const resetCamera = () => {
      transitionCameraMode(stateRef.current.tableView, 0.7);
    };

    // 8. Animation Loop (GPU rAF vs Software WebGL on-demand + afterDraw pacing)
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let smoothedStorySpinDeg = 0;
    let wasStoryActive = false;
    let softwareRunning = false;
    let softwareActiveUntil = performance.now() + 600;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          softwareRunning = false;
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(() => {
            if (!disposed) frameId = requestAnimationFrame(cb);
          }, 140);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    const wakeRender = (durationMs: number = 1400) => {
      if (!isSoftwareGl || disposed) return;
      softwareActiveUntil = Math.max(softwareActiveUntil, performance.now() + durationMs);
      if (!softwareRunning) {
        softwareRunning = true;
        lastTime = performance.now();
        frameId = requestAnimationFrame(tick);
      }
    };

      if (storyWakeRef) {
        storyWakeRef.current = wakeRender;
      }
      sceneHooksRef.current = {
        triggerFlavorSwitch: (nextFlavor: FlavorId, dir: 1 | -1) => {
        triggerFlavorSwitch(nextFlavor, dir);
        wakeRender(2200);
      },
      setShowcaseOrder: (
        nextOrder: readonly FlavorId[],
        nextFlavor: FlavorId,
        animateEntrance: boolean
      ) => {
        setShowcaseOrder(nextOrder, nextFlavor, animateEntrance);
      },
      setTableView: (nextTable: boolean) => {
        setTableView(nextTable);
        wakeRender(1200);
      },
      setExplodedFraming: (nextExploded: boolean) => {
        transitionCameraMode(stateRef.current.tableView, 0.72, nextExploded);
        wakeRender(1600);
      },
      resetCamera: () => {
        resetCamera();
        wakeRender(1100);
      },
      wakeRender,
    };

    const handleControlsChange = () => wakeRender(400);
    if (isSoftwareGl) {
      controls.addEventListener('change', handleControlsChange);
      window.addEventListener('resize', handleControlsChange);
    }

    function tick() {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = now * 0.001;

      const st = stateRef.current;

      // Damped mouse interpolation + rapid movement velocity tracking
      currentMouse.x = expDamp(currentMouse.x, pointer.x, 5.4, dt);
      currentMouse.y = expDamp(currentMouse.y, pointer.y, 5.4, dt);

      const safeDt = Math.max(0.008, dt);
      const rawVx = THREE.MathUtils.clamp((pointer.x - prevPointer.x) / safeDt, -5, 5);
      const rawVy = THREE.MathUtils.clamp((pointer.y - prevPointer.y) / safeDt, -5, 5);
      prevPointer.x = pointer.x;
      prevPointer.y = pointer.y;
      pointerVel.x = expDamp(pointerVel.x, rawVx, 16, dt);
      pointerVel.y = expDamp(pointerVel.y, rawVy, 16, dt);

      const curAz = controls.getAzimuthalAngle();
      const curPol = controls.getPolarAngle();
      const rawOrbitVx = THREE.MathUtils.clamp((curAz - prevOrbitAzimuth) / safeDt, -5, 5);
      const rawOrbitVz = THREE.MathUtils.clamp((curPol - prevOrbitPolar) / safeDt, -5, 5);
      prevOrbitAzimuth = curAz;
      prevOrbitPolar = curPol;
      orbitVel.x = expDamp(orbitVel.x, rawOrbitVx, 14, dt);
      orbitVel.z = expDamp(orbitVel.z, rawOrbitVz, 14, dt);

      // Auto-spin / damped scroll-story spin + cursor tilt on hero item (upright and grounded on coaster in Table Mode)
      const storyCtrl = storyControlRef?.current;
      const storyActive = Boolean(storyCtrl?.active);
      const isReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (st.autoSpin && !turnState.active && !storyActive) {
        st.autoSpinAngle = (st.autoSpinAngle + dt * 36) % 360;
      }
      if (storyActive) {
        const targetSpin = storyCtrl!.spinDeg;
        if (!wasStoryActive || isReducedMotion || Math.abs(targetSpin - smoothedStorySpinDeg) > 120) {
          smoothedStorySpinDeg = targetSpin;
        } else {
          smoothedStorySpinDeg = expDamp(smoothedStorySpinDeg, targetSpin, 12, dt);
        }
      }
      wasStoryActive = storyActive;
      const effectiveSpinDeg = storyActive ? smoothedStorySpinDeg : st.autoSpinAngle;
      const studioWeight = 1 - st.tableBlend;
      const tilt = computeCursorTilt(
        storyActive ? 0 : currentMouse.x * studioWeight,
        storyActive ? 0 : currentMouse.y * studioWeight,
        effectiveSpinDeg
      );

      const activeHero = turnState.toFlavor;
      classicCanRig.root.rotation.y = activeHero === 'classic' ? tilt.yawRad : 0;
      classicCanRig.root.rotation.x = activeHero === 'classic' ? tilt.pitchRad : 0;
      blueCanRig.root.rotation.y = activeHero === 'blue' ? tilt.yawRad : 0;
      blueCanRig.root.rotation.x = activeHero === 'blue' ? tilt.pitchRad : 0;
      campaRig.root.rotation.y = activeHero === 'campa' ? tilt.yawRad : 0;
      campaRig.root.rotation.x = activeHero === 'campa' ? tilt.pitchRad : 0;
      campaLemonRig.root.rotation.y = activeHero === 'campaLemon' ? tilt.yawRad : 0;
      campaLemonRig.root.rotation.x = activeHero === 'campaLemon' ? tilt.pitchRad : 0;
      campaColaCanRig.root.rotation.y = activeHero === 'campaColaCan' ? tilt.yawRad : 0;
      campaColaCanRig.root.rotation.x = activeHero === 'campaColaCan' ? tilt.pitchRad : 0;
      campaOrangeRig.root.rotation.y = activeHero === 'campaOrange' ? tilt.yawRad : 0;
      campaOrangeRig.root.rotation.x = activeHero === 'campaOrange' ? tilt.pitchRad : 0;
      coffeeCanRig.root.rotation.y = activeHero === 'coffee' ? tilt.yawRad : 0;
      coffeeCanRig.root.rotation.x = activeHero === 'coffee' ? tilt.pitchRad : 0;
      biriyaniRig.root.rotation.y = activeHero === 'biriyani' ? tilt.yawRad : 0;
      biriyaniRig.root.rotation.x = activeHero === 'biriyani' ? tilt.pitchRad : 0;
      biriyaniRig.setTableModeAmount(st.tableBlend);
      bengaliRig.root.rotation.y = activeHero === 'bengali' ? tilt.yawRad : 0;
      bengaliRig.root.rotation.x = activeHero === 'bengali' ? tilt.pitchRad : 0;
      bengaliRig.setTableModeAmount(st.tableBlend);

      // Smooth exploded-view separation + rising dum steam + inertial cola slosh from table rotation
      const winW = typeof window !== 'undefined' ? window.innerWidth : viewW;
      const targetExplode = storyActive
        ? winW >= 1024
          ? storyCtrl!.explode
          : 0
        : st.exploded
        ? 1
        : 0;
      st.explodedValue = isReducedMotion
        ? targetExplode
        : expDamp(st.explodedValue, targetExplode, storyActive ? 14 : 7, dt);
      classicCanRig.setExplodedAmount(activeHero === 'classic' ? st.explodedValue : 0);
      blueCanRig.setExplodedAmount(activeHero === 'blue' ? st.explodedValue : 0);
      campaRig.setExplodedAmount(activeHero === 'campa' ? st.explodedValue : 0);
      campaLemonRig.setExplodedAmount(activeHero === 'campaLemon' ? st.explodedValue : 0);
      campaColaCanRig.setExplodedAmount(activeHero === 'campaColaCan' ? st.explodedValue : 0);
      campaOrangeRig.setExplodedAmount(activeHero === 'campaOrange' ? st.explodedValue : 0);
      coffeeCanRig.setExplodedAmount(activeHero === 'coffee' ? st.explodedValue : 0);
      biriyaniRig.setExplodedAmount(activeHero === 'biriyani' ? st.explodedValue : 0);
      bengaliRig.setExplodedAmount(activeHero === 'bengali' ? st.explodedValue : 0);

      const studioPosY = -0.08 + Math.sin(elapsed * 1.05) * 0.05;

      if (turnState.active) {
        const tSec = (now - turnState.startedAtMs) / 1000;
        const frame = evaluateTableTurnFrame(
          tSec,
          turnState.fromAngle,
          turnState.toAngle,
          turnState.durationSec
        );
        turnState.currentAngle = frame.angle;
        turnState.progress = frame.progress;
        turnState.angularVel = frame.angularVel;

        // Cross-dissolve studio backdrop spotlight smoothly in wall-clock lockstep with table rotation
        bgUniforms.uInner.value.lerpColors(
          turnState.bgFromInner,
          turnState.bgToInner,
          frame.progress
        );
        bgUniforms.uMid.value.lerpColors(turnState.bgFromMid, turnState.bgToMid, frame.progress);
        bgUniforms.uOuter.value.lerpColors(
          turnState.bgFromOuter,
          turnState.bgToOuter,
          frame.progress
        );

        syncCarouselScene(
          frame.angle,
          turnState.toFlavor,
          st.tableBlend,
          st.explodedValue,
          studioPosY,
          frame.progress,
          true,
          Math.sign(turnState.toAngle - turnState.fromAngle)
        );

        document.body.dataset.tableAngleDeg = String(
          Math.round((turnState.currentAngle * 180) / Math.PI)
        );

        if (frame.done) {
          turnState.active = false;
          turnState.fromFlavor = null;
          turnState.currentAngle = turnState.toAngle;
          turnState.progress = 1;
          turnState.angularVel = 0;
          st.isSwitching = false;
          document.body.dataset.switching = 'false';
          onSwitchingRef.current?.(false);
        }
      } else {
        turnState.angularVel = 0;
        syncCarouselScene(
          turnState.currentAngle,
          turnState.toFlavor,
          st.tableBlend,
          st.explodedValue,
          studioPosY,
          1,
          false,
          0
        );
      }
      if (itemPivots.campa.visible) {
        const tableTurnImpulse = THREE.MathUtils.clamp(turnState.angularVel * 0.42, -0.9, 0.9);
        const impulseX = THREE.MathUtils.clamp(
          pointerVel.x * 0.68 + orbitVel.x * 0.52 + tableTurnImpulse,
          -1.25,
          1.25
        );
        const impulseZ = THREE.MathUtils.clamp(pointerVel.y * 0.58 + orbitVel.z * 0.52, -1.25, 1.25);
        campaRig.updateLiquid(dt, elapsed, impulseX, impulseZ);

        campaRig.root.updateWorldMatrix(true, false);
        campaRig.root.matrixWorld.decompose(_campaWorldPos, _campaWorldQuat, _campaWorldScale);
        const seatAngle = st.carousel.angles.campa ?? 0;
        const seatWorld =
          st.tableBlend > 0.04
            ? computeSeatWorldTransform(
                seatAngle,
                turnState.currentAngle,
                TABLE_TURN_CONSTANTS.PIVOT_Z,
                TABLE_TURN_CONSTANTS.SEAT_RADIUS,
                st.carousel.stepAngleRad
              )
            : { x: _campaWorldPos.x, z: _campaWorldPos.z };
        lastCampaPose.position.x = _campaWorldPos.x;
        lastCampaPose.position.y = _campaWorldPos.y;
        lastCampaPose.position.z = _campaWorldPos.z;
        lastCampaPose.quaternion.x = _campaWorldQuat.x;
        lastCampaPose.quaternion.y = _campaWorldQuat.y;
        lastCampaPose.quaternion.z = _campaWorldQuat.z;
        lastCampaPose.quaternion.w = _campaWorldQuat.w;
        lastCampaPose.scale = _campaWorldScale.x;
        lastCampaPose.turntableCenter.x = THREE.MathUtils.lerp(
          _campaWorldPos.x,
          seatWorld.x,
          st.tableBlend
        );
        lastCampaPose.turntableCenter.y = THREE.MathUtils.lerp(
          _campaWorldPos.y + botanicalController.colliderSpec.baseLocalY * _campaWorldScale.x,
          TABLE_TOP_Y,
          st.tableBlend
        );
        lastCampaPose.turntableCenter.z = THREE.MathUtils.lerp(
          _campaWorldPos.z,
          seatWorld.z,
          st.tableBlend
        );
      }

      const inEligibleBotanicalView = st.viewMode === 'showcase' || st.viewMode === 'story';
      const viewportWidthForBotanical =
        typeof window !== 'undefined' ? window.innerWidth : viewW;
      botanicalController.step(dt, {
        flavor: activeHero,
        botanicalsEnabled: st.botanicalsEnabled,
        reduceEffects: st.reduceEffects || isReducedMotion,
        isCompactOrLowQuality: viewportWidthForBotanical < 768,
        inEligibleView: inEligibleBotanicalView,
        pose: lastCampaPose,
      });
      if (botanicalController.handle) {
        botanicalController.handle.syncBodies(
          botanicalController.bodies,
          botanicalController.fadeAlpha
        );
      }
      if (botanicalController.phase === 'idle_waiting_disposal') {
        if (botanicalDisposeTimer === null) {
          botanicalDisposeTimer = window.setTimeout(() => {
            botanicalDisposeTimer = null;
            if (
              !disposed &&
              botanicalController.advanceIdleClock(BOTANICAL_GPU_DISPOSE_DELAY_SEC)
            ) {
              syncBotanicalDataset();
              if (isSoftwareGl) {
                renderer.render(scene, camera);
              }
            }
          }, Math.ceil(BOTANICAL_GPU_DISPOSE_DELAY_SEC * 1000) + 30);
        }
      } else if (botanicalDisposeTimer !== null) {
        clearTimeout(botanicalDisposeTimer);
        botanicalDisposeTimer = null;
      }
      syncBotanicalDataset();

      if (itemPivots.biriyani.visible) {
        biriyaniRig.updateSteam(elapsed);
      }
      if (itemPivots.bengali.visible) {
        bengaliRig.updateSteam(elapsed);
      }

      // Update volumetric poster god-rays & giant background wordmark cross-fade / parallax
      bgUniforms.uTime.value = elapsed;
      const activePosterCfg = getPosterConfig(st.flavor);
      const activePosterTex = getPosterTexForFlavor(st.flavor);
      if (activePosterTex && bgUniforms.uPosterTex.value !== activePosterTex) {
        bgUniforms.uPosterTex.value = activePosterTex;
      }
      bgUniforms.uPosterScaleY.value = expDamp(
        bgUniforms.uPosterScaleY.value,
        st.flavor === 'campa' ? 1.12 : 1.0,
        6,
        dt
      );
      const rayLambda = activePosterTex ? 4.5 : 10;
      bgUniforms.uRayIntensity.value = expDamp(
        bgUniforms.uRayIntensity.value,
        activePosterCfg.intensity,
        rayLambda,
        dt
      );
      bgUniforms.uRayMode.value = expDamp(
        bgUniforms.uRayMode.value,
        activePosterCfg.mode,
        rayLambda,
        dt
      );
      bgUniforms.uRayColor.value.lerp(activePosterCfg.rayColor, 1 - Math.exp(-4.5 * dt));
      bgUniforms.uMistColor.value.lerp(activePosterCfg.mistColor, 1 - Math.exp(-4.5 * dt));
      bgUniforms.uMistStrength.value = expDamp(
        bgUniforms.uMistStrength.value,
        activePosterCfg.mistStrength,
        rayLambda,
        dt
      );
      bgUniforms.uPosterOpacity.value = activePosterTex
        ? expDamp(
            bgUniforms.uPosterOpacity.value,
            activePosterCfg.wordOpacity * (st.tableBlend > 0.5 ? 0.92 : 1.0),
            5,
            dt
          )
        : 0;
      bgUniforms.uPosterParallax.value.set(-currentMouse.x * 0.025, currentMouse.y * 0.02);

      // Smooth horizon fog & particle atmosphere transition
      const fogColors = getBackdropColors(st.flavor, st.tableView);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(fogColors.fog, 1 - Math.exp(-3 * dt));
      }
      _targetFogColor.setHex(
        st.flavor === 'bengali' || st.flavor === 'campaLemon'
          ? 0xfef08a
          : st.flavor === 'biriyani'
          ? 0xfcd34d
          : st.flavor === 'coffee'
          ? 0xe6c79c
          : st.flavor === 'campaOrange'
          ? 0xfed7aa
          : st.flavor === 'campa' || st.flavor === 'campaColaCan'
          ? 0xfde6c8
          : 0xffffff
      );
      bubbleMat.color.lerp(_targetFogColor, 1 - Math.exp(-3 * dt));
      bubbleMat.opacity = expDamp(
        bubbleMat.opacity,
        (st.flavor === 'biriyani' || st.flavor === 'bengali' || st.flavor === 'coffee'
          ? 0.2
          : st.flavor === 'campa'
          ? 0.42
          : st.flavor === 'campaColaCan'
          ? 0.56
          : st.flavor === 'campaLemon' || st.flavor === 'campaOrange'
          ? 0.4
          : 0.36) * studioWeight,
        3,
        dt
      );

      syncCampaCanBubbleDataset(st.flavor);

      // Toggle Table Environment vs Studio floating layers
      tableRig.root.position.y = (1 - st.tableBlend) * -3.5;
      tableRig.setVisible(st.tableBlend > 0.02);
      if (st.tableBlend > 0.02) {
        tableRig.updateCampaCanBubbles(elapsed);
      }
      const showStudioLayers = st.tableBlend < 0.96;
      berriesFGGroup.visible = showStudioLayers;
      berriesBGGroup.visible = showStudioLayers;
      leavesBGGroup.visible = showStudioLayers && st.flavor !== 'campa';
      bubblesInstanced.visible = showStudioLayers;

      if (showStudioLayers) {
        // Layer parallax
        const fgPx = computeParallaxOffset(
          currentMouse.x,
          currentMouse.y,
          PARALLAX_MULTIPLIERS.foregroundBerries
        );
        const bgPx = computeParallaxOffset(
          currentMouse.x,
          currentMouse.y,
          PARALLAX_MULTIPLIERS.backgroundBerries
        );
        const leafPx = computeParallaxOffset(
          currentMouse.x,
          currentMouse.y,
          PARALLAX_MULTIPLIERS.leaves
        );

        berriesFGGroup.position.set(fgPx.x * 0.006, -fgPx.y * 0.006, 0);
        berriesBGGroup.position.set(bgPx.x * 0.006, -bgPx.y * 0.006, 0);
        leavesBGGroup.position.set(leafPx.x * 0.006, -leafPx.y * 0.006, 0);

        // Update composite berries (repulsion + float + implode/explode)
        for (let i = 0; i < berryStates.length; i++) {
          const b = berryStates[i];
          let targetX = b.basePos.x + b.targetOffset.x;
          let targetY = b.basePos.y + b.targetOffset.y;
          let targetZ = b.basePos.z;
          if (
            (st.flavor === 'bengali' ||
              st.flavor === 'coffee' ||
              st.flavor === 'campaLemon' ||
              st.flavor === 'campaColaCan' ||
              st.flavor === 'campaOrange') &&
            b.isForeground
          ) {
            if (Math.abs(targetX) < 2.25) {
              targetX = (targetX >= 0 ? 1 : -1) * (2.25 + (Math.abs(targetX) % 0.65));
            }
            if (
              st.flavor === 'coffee' ||
              st.flavor === 'campaLemon' ||
              st.flavor === 'campaColaCan' ||
              st.flavor === 'campaOrange'
            ) {
              targetY = Math.max(-1.15, Math.min(1.15, targetY));
              targetZ = Math.min(1.2, targetZ);
            }
          }

          let repX = 0;
          let repY = 0;
          let speedMult = 1;

          if (!st.isSwitching) {
            _projVec.set(targetX, targetY, targetZ).project(camera);
            const screenX = ((_projVec.x + 1) * 0.5) * viewW;
            const screenY = ((-_projVec.y + 1) * 0.5) * viewH;

            const rep = computeBerryRepulsion(pointer.px, pointer.py, screenX, screenY);
            b.currentRepulsion.x = expDamp(b.currentRepulsion.x, rep.targetRx, 6, dt);
            b.currentRepulsion.y = expDamp(b.currentRepulsion.y, rep.targetRy, 6, dt);
            speedMult = rep.speedMult;
            repX = b.currentRepulsion.x * 0.008;
            repY = -b.currentRepulsion.y * 0.008;
          }

          b.angle += 12 * speedMult * dt;
          const harmonic = computeBerryFloat(elapsed, b.index);
          const floatWorldY = harmonic.floatY * 0.007;

          const px = THREE.MathUtils.lerp(targetX + repX, 0, b.implodeProgress);
          const py = THREE.MathUtils.lerp(targetY + repY + floatWorldY, 0, b.implodeProgress);
          const pz = THREE.MathUtils.lerp(targetZ, 0, b.implodeProgress);

          b.group.position.set(px, py, pz);
          const explodeBerryScale = b.isForeground
            ? THREE.MathUtils.lerp(1, 0.48, st.explodedValue)
            : 1;
          const winWForGarnish = typeof window !== 'undefined' ? window.innerWidth : viewW;
          const storyGarnishScale =
            storyActive && winWForGarnish >= 1280
              ? 0.56
              : computeStoryViewportFraming(st.flavor, winWForGarnish, storyActive)
                  .garnishScaleMultiplier;
          b.group.scale.setScalar(
            b.baseScale * b.implodeScale * studioWeight * explodeBerryScale * storyGarnishScale
          );
          b.group.rotation.y = (b.angle * Math.PI) / 180;
          b.group.rotation.z = (harmonic.floatAngleDeg * Math.PI) / 180;
          b.group.rotation.x = Math.sin(elapsed * 0.8 + i) * 0.18;
        }

        // Update Campa Cola Can sculpted floating 3D soda bubbles (repulsion + harmonic float + implode/explode)
        for (let i = 0; i < campaCanBubbleStates.length; i++) {
          const bb = campaCanBubbleStates[i];
          if (!bb.group.visible) continue;

          let targetX = bb.basePos.x + bb.targetOffset.x;
          let targetY = bb.basePos.y + bb.targetOffset.y;
          const targetZ = bb.isForeground ? Math.min(1.85, bb.basePos.z) : bb.basePos.z;
          if (bb.isForeground) {
            if (Math.abs(targetX) < 1.05) {
              targetX = (targetX >= 0 ? 1 : -1) * (1.05 + (Math.abs(targetX) % 0.45));
            }
            targetY = Math.max(-1.42, Math.min(1.42, targetY));
          }

          let repX = 0;
          let repY = 0;
          let speedMult = 1;

          if (!st.isSwitching) {
            _projVec.set(targetX, targetY, targetZ).project(camera);
            const screenX = ((_projVec.x + 1) * 0.5) * viewW;
            const screenY = ((-_projVec.y + 1) * 0.5) * viewH;

            const rep = computeBerryRepulsion(pointer.px, pointer.py, screenX, screenY);
            bb.currentRepulsion.x = expDamp(bb.currentRepulsion.x, rep.targetRx, 6, dt);
            bb.currentRepulsion.y = expDamp(bb.currentRepulsion.y, rep.targetRy, 6, dt);
            speedMult = rep.speedMult;
            repX = bb.currentRepulsion.x * 0.008;
            repY = -bb.currentRepulsion.y * 0.008;
          }

          bb.angle += 10 * speedMult * dt;
          const harmonic = computeBerryFloat(elapsed, bb.index);
          const floatWorldY = harmonic.floatY * 0.0085;

          const px = THREE.MathUtils.lerp(targetX + repX, 0, bb.implodeProgress);
          const py = THREE.MathUtils.lerp(targetY + repY + floatWorldY, 0, bb.implodeProgress);
          const pz = THREE.MathUtils.lerp(targetZ, 0, bb.implodeProgress);

          bb.group.position.set(px, py, pz);
          const explodeBubbleScale = bb.isForeground
            ? THREE.MathUtils.lerp(1, 0.52, st.explodedValue)
            : 1;
          const winWForBubbles = typeof window !== 'undefined' ? window.innerWidth : viewW;
          const storyBubbleScale =
            storyActive && winWForBubbles >= 1280
              ? 0.68
              : computeStoryViewportFraming(st.flavor, winWForBubbles, storyActive)
                  .garnishScaleMultiplier;
          bb.group.scale.setScalar(
            bb.baseScale *
              bb.implodeScale *
              studioWeight *
              explodeBubbleScale *
              storyBubbleScale
          );
          bb.group.rotation.y = (bb.angle * Math.PI) / 180;
          bb.group.rotation.z = (harmonic.floatAngleDeg * Math.PI) / 180;
          bb.group.rotation.x = Math.sin(elapsed * 0.95 + i) * 0.14;
        }

        // Update background leaves
        const winWForLeaves = typeof window !== 'undefined' ? window.innerWidth : viewW;
        const storyLeafScale =
          storyActive && winWForLeaves >= 1280
            ? 0.65
            : computeStoryViewportFraming(st.flavor, winWForLeaves, storyActive)
                .garnishScaleMultiplier;
        for (let i = 0; i < leafStates.length; i++) {
          const l = leafStates[i];
          const dur = 10 + i * 2;
          const phase = (elapsed + i * 1.2) * ((Math.PI * 2) / dur);
          l.group.position.set(
            l.basePos.x + Math.cos(phase * 0.5) * 0.14,
            l.basePos.y + Math.sin(phase) * 0.18,
            l.basePos.z
          );
          l.group.scale.setScalar(l.baseScale * studioWeight * storyLeafScale);
          l.group.rotation.z = l.baseRot.z + Math.sin(phase * 0.3) * 0.25;
        }

        // Update instanced rising soda bubbles
        for (let i = 0; i < bubbleCount; i++) {
          const bs = bubbleStates[i];
          bs.y += bs.speed * dt;
          if (bs.y > 3.6) {
            bs.y = -3.6;
          }
          const driftX = Math.sin(elapsed * 0.9 + bs.driftPhase) * 0.18;
          let bx = bs.x + driftX;
          let bz = bs.z;
          if (st.flavor === 'coffee' && Math.abs(bx) < 1.35) {
            bz = Math.min(-1.2, bz);
          }
          _dummy.position.set(bx, bs.y, bz);
          _dummy.scale.setScalar(bs.scale * (st.flavor === 'coffee' ? 0.72 : 1));
          _dummy.updateMatrix();
          bubblesInstanced.setMatrixAt(i, _dummy.matrix);
        }
        bubblesInstanced.instanceMatrix.needsUpdate = true;
      }

      controls.update();
      renderer.render(scene, camera);

      // Project live 3D anatomy callout anchors directly to SVG overlay refs (zero 60Hz setState)
      if (calloutUpdaterRef?.current) {
        const switchFade = turnState.active
          ? Math.max(0, 1 - Math.abs(turnState.angularVel) * 1.45)
          : 1;
        const effectiveExplode = st.explodedValue * switchFade;
        if (effectiveExplode > 0.04) {
          const activeId = turnState.toFlavor;
          const activeRoot = itemRoots[activeId];
          activeRoot.updateWorldMatrix(true, false);
          const callouts = FLAVORS[activeId].anatomyCallouts;
          const projected = callouts.map((c) => {
            _calloutVec.set(
              c.localAnchor[0],
              c.localAnchor[1] + c.explodeLiftY * st.explodedValue,
              c.localAnchor[2]
            );
            _calloutVec.applyMatrix4(activeRoot.matrixWorld).project(camera);
            return {
              id: c.id,
              x: ((_calloutVec.x + 1) * 0.5) * viewW,
              y: ((-_calloutVec.y + 1) * 0.5) * viewH,
            };
          });
          calloutUpdaterRef.current(projected, effectiveExplode);
        } else {
          calloutUpdaterRef.current([], 0);
        }
      }

      if (isSoftwareGl) {
        const keepGoing =
          turnState.active ||
          st.isSwitching ||
          st.autoSpin ||
          botanicalController.needsAnimationTick ||
          Math.abs(st.explodedValue - (st.exploded ? 1 : 0)) > 0.005 ||
          performance.now() < softwareActiveUntil;
        if (keepGoing) {
          afterDraw(tick);
        } else {
          softwareRunning = false;
        }
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    softwareRunning = isSoftwareGl;
    tick();

    return () => {
      disposed = true;
      if (storyWakeRef) {
        storyWakeRef.current = null;
      }
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (botanicalDisposeTimer !== null) {
        clearTimeout(botanicalDisposeTimer);
        botanicalDisposeTimer = null;
      }
      botanicalController.disposeImmediately();
      syncBotanicalDataset();
      if (isSoftwareGl) {
        controls.removeEventListener('change', handleControlsChange);
        window.removeEventListener('resize', handleControlsChange);
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      classicCanRig.dispose();
      blueCanRig.dispose();
      campaRig.dispose();
      campaLemonRig.dispose();
      campaColaCanRig.dispose();
      campaOrangeRig.dispose();
      coffeeCanRig.dispose();
      biriyaniRig.dispose();
      bengaliRig.dispose();
      tableRig.dispose();
      sharedBerryRes.dispose();
      classicTex.dispose();
      blueTex.dispose();
      coffeeLabelTex.dispose();
      coffeeBeanMaps.map.dispose();
      coffeeBeanMaps.bumpMap.dispose();
      campaLabelTex.dispose();
      campaLemonTex.dispose();
      campaColaCanTex.dispose();
      campaOrangeTex.dispose();
      colaFoamTex.dispose();
      colaFoamBandTex.dispose();
      bengaliRiceMaps.map.dispose();
      bengaliRiceMaps.bumpMap.dispose();
      bengaliRiceMaps.roughnessMap.dispose();
      goldenAlooMaps.map.dispose();
      goldenAlooMaps.bumpMap.dispose();
      goldenAlooMaps.roughnessMap.dispose();
      bengaliChickenMaps.map.dispose();
      bengaliChickenMaps.bumpMap.dispose();
      bengaliChickenMaps.roughnessMap.dispose();
      riceMaps.map.dispose();
      riceMaps.bumpMap.dispose();
      riceMaps.roughnessMap.dispose();
      copperMaps.map.dispose();
      copperMaps.bumpMap.dispose();
      copperMaps.roughnessMap.dispose();
      steamPuffTex.dispose();
      mintMaps.map.dispose();
      mintMaps.bumpMap.dispose();
      aniseMaps.map.dispose();
      aniseMaps.bumpMap.dispose();
      aniseMaps.roughnessMap.dispose();
      cardamomMaps.map.dispose();
      cardamomMaps.bumpMap.dispose();
      walnutMaps.map.dispose();
      walnutMaps.bumpMap.dispose();
      walnutMaps.roughnessMap.dispose();
      coasterMaps.map.dispose();
      coasterMaps.bumpMap.dispose();
      contactShadowTex.dispose();
      cherrySkinTex.dispose();
      condensationMaps.bumpMap.dispose();
      condensationMaps.roughnessMap.dispose();
      iceMaps.bumpMap.dispose();
      iceMaps.roughnessMap.dispose();
      iceMaps.frostCoreMap.dispose();
      chickenMaps.map.dispose();
      chickenMaps.bumpMap.dispose();
      chickenMaps.roughnessMap.dispose();
      blueberryBloomTex.dispose();
      bubbleGeo.dispose();
      bubbleMat.dispose();
      bgGeo.dispose();
      bgMat.dispose();
      posterTextures.campaColaCan.dispose();
      posterTextures.campaLemon.dispose();
      posterTextures.campaOrange.dispose();
      posterTextures.campa.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync showcase category order & optional animated entrance spin from landing page
  useEffect(() => {
    const orderKey = itemOrder.join('|');
    const orderChanged = orderKey !== initialOrderKeyRef.current;
    const entranceBumped = entranceSignal !== lastEntranceSignalRef.current;
    if (orderChanged || entranceBumped) {
      initialOrderKeyRef.current = orderKey;
      lastEntranceSignalRef.current = entranceSignal;
      sceneHooksRef.current?.setShowcaseOrder(itemOrder, flavor, entranceBumped);
    }
  }, [itemOrder, flavor, entranceSignal]);

  // Trigger flavor transition when prop changes within the active order
  useEffect(() => {
    if (
      sceneHooksRef.current &&
      stateRef.current.flavor !== flavor &&
      stateRef.current.activeOrder.includes(flavor)
    ) {
      sceneHooksRef.current.triggerFlavorSwitch(flavor, slideDirection);
    }
  }, [flavor, slideDirection]);

  // Toggle Table Camera <-> Studio View when prop changes
  useEffect(() => {
    if (sceneHooksRef.current && stateRef.current.tableView !== tableView) {
      sceneHooksRef.current.setTableView(tableView);
    }
  }, [tableView]);

  // Reset camera when signal increments
  useEffect(() => {
    if (resetSignal > 0) {
      sceneHooksRef.current?.resetCamera();
    }
  }, [resetSignal]);

  useEffect(() => {
    sceneHooksRef.current?.setExplodedFraming(exploded);
  }, [exploded]);

  useEffect(() => {
    sceneHooksRef.current?.wakeRender(1600);
  }, [autoSpin, exploded, botanicalsEnabled, reduceEffects, viewMode]);

  return (
    <div
      ref={mountRef}
      data-testid="soda-3d-canvas"
      className={
        containerClassName ??
        'fixed inset-0 w-full h-full overflow-hidden z-10 pointer-events-auto'
      }
      aria-label="Interactive 3D レストラン Resutoran Showcase"
    />
  );
}
