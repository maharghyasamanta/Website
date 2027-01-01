import { type MutableRefObject, useEffect, useRef, useState } from 'react';
import {
  RollingFrameStats,
  checkUltraEligibility,
  computeTargetPixelRatio,
  createDynamicResState,
  detectDisplayRefreshRate,
  frameBudgetMs,
  getUltraPolicy,
  isPerfOverlayRequested,
  readRenderQualityMode,
  stepDynamicResolution,
  type RenderQualityMode,
} from '../perf';
import PerfOverlay, { type LivePerfOverlayData } from '../perf/PerfOverlay';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import { FLAVOR_ORDER, FLAVORS, type FlavorId } from '../data/flavors';
import { computeResponsiveCamZ, computeStoryViewportFraming } from '../utils/scrollStory';
import {
  BAMBOO_UNVEIL_SKIN_ID,
  BIRIYANI_FLAVOR_ID,
  CAMPA_COLA_CAN_FLAVOR_ID,
  CAMPA_ORANGE_FLAVOR_ID,
  CAMPA_VIOLET_BLOOM_SKIN_ID,
  COFFEE_FLAVOR_ID,
  DUM_REVEAL_SKIN_ID,
  DYNASTY_LANTERN_SKIN_ID,
  EMERALD_SOVEREIGN_SKIN_ID,
  GLACIAL_SHATTER_SKIN_ID,
  MIDNIGHT_CAFE_SKIN_ID,
  MOMO_CHILLI_OIL_CASCADE_SKIN_ID,
  MOMO_FLAVOR_ID,
  MOMO_SLATE_CLASSIC_SKIN_ID,
  MOMO_TAWA_SIZZLE_SKIN_ID,
  MOMOS_FLAVOR_ID,
  NAGPUR_SUNRISE_SKIN_ID,
  ORCHARD_STORM_SKIN_ID,
  ROAST_VORTEX_SKIN_ID,
  ZERO_LIME_FLAVOR_ID,
  type SkinPerfSnapshot,
} from '../skins/catalog';
import type { BuiltSkinHandle, SkinAnimationName } from '../skins/types';
import type { ItemSkinManager } from '../skins/skinManager';
import { STAR_SKY_TIMING, evaluateStarSkyAlpha } from '../skins/screenOverlayMath';
import type { CampaStudioController, StudioStatusSnapshot } from '../studio/StudioController';
import type { NagpurController } from '../nagpur/NagpurController';
import type {
  OrchardStormController,
  OrchardStatusSnapshot,
} from '../orchardStorm/OrchardStormController';
import type {
  DumRevealController,
  DumStatusSnapshot,
} from '../dumReveal/DumRevealController';
import type {
  BambooUnveilController,
  BambooStatusSnapshot,
} from '../bambooUnveil/BambooUnveilController';
import type {
  DynastyLanternController,
  DynastyStatusSnapshot,
} from '../dynastyLantern/DynastyLanternController';
import type {
  GlacialShatterController,
  GlacialStatusSnapshot,
} from '../glacialShatter/GlacialShatterController';
import type {
  EmeraldSovereignController,
  EmeraldStatusSnapshot,
} from '../emeraldSovereign/EmeraldSovereignController';
import type {
  MomoCascadeController,
  MomoCascadeStatusSnapshot,
} from '../momoCascade/MomoCascadeController';
import type { RoastController } from '../roast/RoastController';
import type { CafeController } from '../cafe/CafeController';
import type { RoastCanAnchor } from '../roast/simulation';
import { createBackdropPMREM, type BackdropEnvHandle, type SkinBackdropEnvKind } from '../three/skinEnvMaps';
import {
  bakeMaterial,
  disposeMaterialLabCache,
  type BakedMaterialSet,
} from '../three/materialLab';
import { importWithRetry } from '../utils/lazyRetry';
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
  createWhiteHibiscusPetalMaps,
  createCoffeeFlowerPetalMaps,
  createMomosTexturePack,
} from '../three/proceduralTextures';
import {
  createSodaCanRig,
  createCoffeeCanRig,
  createCampaBottleRig,
  createBiriyaniHandiRig,
  createBengaliBiryaniRig,
  createMomosSteamerRig,
  createMomoPlateRig,
  createSharedBerryResources,
  createCompositeBerryGroup,
  createWhiteHibiscusGroup,
  createLooseHibiscusPetalMesh,
  createCoffeeFlowerGroup,
  createLooseCoffeePetalMesh,
  createCompositeLeafGroup,
  createTableEnvironmentRig,
} from '../three/proceduralModels';
import { createMomoPlateTexturePack } from '../three/momoPlateTextures';
import {
  DEFAULT_ICE_CUBES,
  DEFAULT_SPIRIT_ID,
  type SpiritId,
} from '../data/spiritConfig';
import { createSpiritRig } from '../three/spirit/spiritRig';
import {
  createDarjeelingPlankTable,
  createDarjeelingFriedRig,
  createDarjeelingSteamedRig,
  createDarjeelingTexturePack,
} from '../three/momo';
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
  CAMPA_CAN_STUDIO_HIBISCUS_LAYOUT,
  COFFEE_STUDIO_FLOWER_LAYOUT,
  createHibiscusSpringState,
  stepHibiscusSpring,
  triggerHibiscusBloomImpulse,
  type HibiscusSpringState,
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
  activeSkins?: Partial<Record<FlavorId, string | null>>;
  skinCartPulseSignal?: number;
  overlayOpen?: boolean;
  resetSignal: number;
  calloutUpdaterRef?: MutableRefObject<CalloutFrameUpdater | null>;
  storyControlRef?: MutableRefObject<StorySceneControl>;
  storyWakeRef?: MutableRefObject<((durationMs?: number) => void) | null>;
  containerClassName?: string;
  onSwitchingChange?: (switching: boolean) => void;
  onSkinPortraitsReady?: (portraits: Record<string, string>) => void;
  onSkinPerfUpdate?: (snapshot: SkinPerfSnapshot | null) => void;
  studioControllerRef?: MutableRefObject<CampaStudioController | null>;
  onStudioStatus?: (status: StudioStatusSnapshot | null) => void;
  onNagpurDuskAlpha?: (alpha: number) => void;
  orchardApplyToken?: number;
  orchardControllerRef?: MutableRefObject<OrchardStormController | null>;
  onOrchardUiAlpha?: (alpha: number) => void;
  onOrchardSunsetAlpha?: (alpha: number) => void;
  onOrchardStatus?: (status: OrchardStatusSnapshot | null) => void;
  roastApplyToken?: number;
  roastCanAnchorRef?: MutableRefObject<RoastCanAnchor>;
  onRoastDuskAlpha?: (alpha: number) => void;
  cafeApplyToken?: number;
  onCafeStayAlpha?: (alpha: number) => void;
  dumApplyToken?: number;
  dumControllerRef?: MutableRefObject<DumRevealController | null>;
  onDumUiAlpha?: (alpha: number) => void;
  onDumOutroAlpha?: (alpha: number) => void;
  onDumStatus?: (status: DumStatusSnapshot | null) => void;
  bambooApplyToken?: number;
  bambooControllerRef?: MutableRefObject<BambooUnveilController | null>;
  onBambooUiAlpha?: (alpha: number) => void;
  onBambooOutroAlpha?: (alpha: number) => void;
  onBambooStatus?: (status: BambooStatusSnapshot | null) => void;
  dynastyApplyToken?: number;
  dynastyControllerRef?: MutableRefObject<DynastyLanternController | null>;
  onDynastyUiAlpha?: (alpha: number) => void;
  onDynastyOutroAlpha?: (alpha: number) => void;
  onDynastyStatus?: (status: DynastyStatusSnapshot | null) => void;
  glacialApplyToken?: number;
  glacialControllerRef?: MutableRefObject<GlacialShatterController | null>;
  onGlacialUiAlpha?: (alpha: number) => void;
  onGlacialStatus?: (status: GlacialStatusSnapshot | null) => void;
  emeraldApplyToken?: number;
  emeraldControllerRef?: MutableRefObject<EmeraldSovereignController | null>;
  onEmeraldUiAlpha?: (alpha: number) => void;
  onEmeraldStatus?: (status: EmeraldStatusSnapshot | null) => void;
  momoApplyToken?: number;
  momoControllerRef?: MutableRefObject<MomoCascadeController | null>;
  onMomoUiAlpha?: (alpha: number) => void;
  onMomoStatus?: (status: MomoCascadeStatusSnapshot | null) => void;
  spiritChoice?: SpiritId;
  iceCubes?: number;
  spiritAudioMuted?: boolean;
  qualityMode?: RenderQualityMode;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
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

interface CampaCanHibiscusInstanceState {
  group: THREE.Group;
  blossomHead: THREE.Group;
  hitTarget: THREE.Mesh;
  basePos: THREE.Vector3;
  targetOffset: THREE.Vector2;
  currentRepulsion: THREE.Vector2;
  spring: HibiscusSpringState;
  baseScale: number;
  isForeground: boolean;
  implodeProgress: number;
  implodeScale: number;
  index: number;
}

interface LoosePetalParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
  active: boolean;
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
const _burstOrigin = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndcPointer = new THREE.Vector2();
const _roastCenterVec = new THREE.Vector3();
const _roastTopVec = new THREE.Vector3();
const _roastRimEdgeVec = new THREE.Vector3();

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
  activeSkins,
  skinCartPulseSignal = 0,
  overlayOpen = false,
  resetSignal,
  calloutUpdaterRef,
  storyControlRef,
  storyWakeRef,
  containerClassName,
  onSwitchingChange,
  onSkinPortraitsReady,
  onSkinPerfUpdate,
  studioControllerRef,
  onStudioStatus,
  onNagpurDuskAlpha,
  orchardApplyToken = 0,
  orchardControllerRef,
  onOrchardUiAlpha,
  onOrchardSunsetAlpha,
  onOrchardStatus,
  roastApplyToken = 0,
  roastCanAnchorRef,
  onRoastDuskAlpha,
  cafeApplyToken = 0,
  onCafeStayAlpha,
  dumApplyToken = 0,
  dumControllerRef,
  onDumUiAlpha,
  onDumOutroAlpha,
  onDumStatus,
  bambooApplyToken = 0,
  bambooControllerRef,
  onBambooUiAlpha,
  onBambooOutroAlpha,
  onBambooStatus,
  dynastyApplyToken = 0,
  dynastyControllerRef,
  onDynastyUiAlpha,
  onDynastyOutroAlpha,
  onDynastyStatus,
  glacialApplyToken = 0,
  glacialControllerRef,
  onGlacialUiAlpha,
  onGlacialStatus,
  emeraldApplyToken = 0,
  emeraldControllerRef,
  onEmeraldUiAlpha,
  onEmeraldStatus,
  momoApplyToken = 0,
  momoControllerRef,
  onMomoUiAlpha,
  onMomoStatus,
  spiritChoice = DEFAULT_SPIRIT_ID,
  iceCubes = DEFAULT_ICE_CUBES,
  spiritAudioMuted = true,
  qualityMode,
  onCanvasReady,
}: SodaSceneProps) {
  const showPerfOverlay = isPerfOverlayRequested();
  const [perfOverlayData, setPerfOverlayData] = useState<LivePerfOverlayData | null>(null);
  const resolvedQualityMode: RenderQualityMode = qualityMode ?? readRenderQualityMode();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initialOrderKeyRef = useRef<string>(itemOrder.join('|'));
  const lastEntranceSignalRef = useRef<number>(entranceSignal);
  const lastSkinCartPulseRef = useRef<number>(skinCartPulseSignal);
  const onSkinPortraitsReadyRef = useRef(onSkinPortraitsReady);
  onSkinPortraitsReadyRef.current = onSkinPortraitsReady;
  const onSkinPerfUpdateRef = useRef(onSkinPerfUpdate);
  onSkinPerfUpdateRef.current = onSkinPerfUpdate;
  const onStudioStatusRef = useRef(onStudioStatus);
  onStudioStatusRef.current = onStudioStatus;
  const onNagpurDuskAlphaRef = useRef(onNagpurDuskAlpha);
  onNagpurDuskAlphaRef.current = onNagpurDuskAlpha;
  const onOrchardUiAlphaRef = useRef(onOrchardUiAlpha);
  onOrchardUiAlphaRef.current = onOrchardUiAlpha;
  const onOrchardSunsetAlphaRef = useRef(onOrchardSunsetAlpha);
  onOrchardSunsetAlphaRef.current = onOrchardSunsetAlpha;
  const onOrchardStatusRef = useRef(onOrchardStatus);
  onOrchardStatusRef.current = onOrchardStatus;
  const roastCanAnchorRefRef = useRef(roastCanAnchorRef);
  roastCanAnchorRefRef.current = roastCanAnchorRef;
  const onRoastDuskAlphaRef = useRef(onRoastDuskAlpha);
  onRoastDuskAlphaRef.current = onRoastDuskAlpha;
  const onCafeStayAlphaRef = useRef(onCafeStayAlpha);
  onCafeStayAlphaRef.current = onCafeStayAlpha;
  const onDumUiAlphaRef = useRef(onDumUiAlpha);
  onDumUiAlphaRef.current = onDumUiAlpha;
  const onDumOutroAlphaRef = useRef(onDumOutroAlpha);
  onDumOutroAlphaRef.current = onDumOutroAlpha;
  const onDumStatusRef = useRef(onDumStatus);
  onDumStatusRef.current = onDumStatus;
  const onBambooUiAlphaRef = useRef(onBambooUiAlpha);
  onBambooUiAlphaRef.current = onBambooUiAlpha;
  const onBambooOutroAlphaRef = useRef(onBambooOutroAlpha);
  onBambooOutroAlphaRef.current = onBambooOutroAlpha;
  const onBambooStatusRef = useRef(onBambooStatus);
  onBambooStatusRef.current = onBambooStatus;
  const onDynastyUiAlphaRef = useRef(onDynastyUiAlpha);
  onDynastyUiAlphaRef.current = onDynastyUiAlpha;
  const onDynastyOutroAlphaRef = useRef(onDynastyOutroAlpha);
  onDynastyOutroAlphaRef.current = onDynastyOutroAlpha;
  const onDynastyStatusRef = useRef(onDynastyStatus);
  onDynastyStatusRef.current = onDynastyStatus;
  const onGlacialUiAlphaRef = useRef(onGlacialUiAlpha);
  onGlacialUiAlphaRef.current = onGlacialUiAlpha;
  const onGlacialStatusRef = useRef(onGlacialStatus);
  onGlacialStatusRef.current = onGlacialStatus;
  const onEmeraldUiAlphaRef = useRef(onEmeraldUiAlpha);
  onEmeraldUiAlphaRef.current = onEmeraldUiAlpha;
  const onEmeraldStatusRef = useRef(onEmeraldStatus);
  onEmeraldStatusRef.current = onEmeraldStatus;
  const onMomoUiAlphaRef = useRef(onMomoUiAlpha);
  onMomoUiAlphaRef.current = onMomoUiAlpha;
  const onMomoStatusRef = useRef(onMomoStatus);
  onMomoStatusRef.current = onMomoStatus;
  const onCanvasReadyRef = useRef(onCanvasReady);
  onCanvasReadyRef.current = onCanvasReady;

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
    activeSkins: activeSkins ?? {},
    orchardApplyToken,
    roastApplyToken,
    cafeApplyToken,
    dumApplyToken,
    bambooApplyToken,
    dynastyApplyToken,
    glacialApplyToken,
    emeraldApplyToken,
    momoApplyToken,
    spiritChoice,
    iceCubes,
    spiritAudioMuted,
    overlayOpen,
    qualityMode: resolvedQualityMode,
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
  stateRef.current.activeSkins = activeSkins ?? {};
  stateRef.current.orchardApplyToken = orchardApplyToken;
  stateRef.current.roastApplyToken = roastApplyToken;
  stateRef.current.cafeApplyToken = cafeApplyToken;
  stateRef.current.dumApplyToken = dumApplyToken;
  stateRef.current.bambooApplyToken = bambooApplyToken;
  stateRef.current.dynastyApplyToken = dynastyApplyToken;
  stateRef.current.glacialApplyToken = glacialApplyToken;
  stateRef.current.emeraldApplyToken = emeraldApplyToken;
  stateRef.current.momoApplyToken = momoApplyToken;
  stateRef.current.spiritChoice = spiritChoice;
  stateRef.current.iceCubes = iceCubes;
  stateRef.current.spiritAudioMuted = spiritAudioMuted;
  stateRef.current.overlayOpen = overlayOpen;
  stateRef.current.slideDirection = slideDirection;
  stateRef.current.qualityMode = resolvedQualityMode;

  const sceneHooksRef = useRef<{
    triggerFlavorSwitch: (nextFlavor: FlavorId, dir: 1 | -1) => void;
    setShowcaseOrder: (
      nextOrder: readonly FlavorId[],
      nextFlavor: FlavorId,
      animateEntrance: boolean
    ) => void;
    setTableView: (nextTable: boolean) => void;
    setExplodedFraming: (nextExploded: boolean) => void;
    setSpiritOptions: (nextSpirit: SpiritId, nextIce: number, nextMuted: boolean) => void;
    resetCamera: () => void;
    wakeRender: (durationMs?: number) => void;
    pulseActiveSkin: (anim: 'cartPulse' | 'selectPulse') => void;
    applyQualityMode: () => void;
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

    const initialCompactViewport = (typeof window !== 'undefined' ? window.innerWidth : width) < 768;
    const initialEligibility = checkUltraEligibility({
      isCompactViewport: initialCompactViewport,
      reduceEffects: stateRef.current.reduceEffects,
      isSoftwareGl,
    });
    const effectiveInitialMode: RenderQualityMode =
      stateRef.current.qualityMode === 'ultra' && initialEligibility.supported
        ? 'ultra'
        : 'balanced';
    const initialUltraPolicy = getUltraPolicy(effectiveInitialMode);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: isSoftwareGl ? false : initialUltraPolicy.antialias,
        alpha: false,
        preserveDrawingBuffer: isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.localClippingEnabled = true;

    const frameStats = new RollingFrameStats(120);
    const dynResState = createDynamicResState(1.0, 0);
    let detectedRefreshHz = 60;
    let lastPerfOverlayEmitMs = 0;

    const getEffectiveMode = (): RenderQualityMode => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : width;
      const elig = checkUltraEligibility({
        isCompactViewport: vw < 768,
        reduceEffects: stateRef.current.reduceEffects,
        isSoftwareGl,
      });
      return stateRef.current.qualityMode === 'ultra' && elig.supported ? 'ultra' : 'balanced';
    };

    const applyResolutionAndQuality = (w: number, h: number) => {
      const mode = getEffectiveMode();
      const vw = typeof window !== 'undefined' ? window.innerWidth : w;
      const isCompact = vw < 768;
      const safeDpr = computeTargetPixelRatio({
        mode,
        cssWidth: w,
        cssHeight: h,
        devicePixelRatio: window.devicePixelRatio || 1,
        isCompactViewport: isCompact,
        isSoftwareGl,
        renderScale: dynResState.renderScale,
      });
      renderer.setPixelRatio(safeDpr);
      renderer.setSize(w, h, false);
      const rTrans = renderer as THREE.WebGLRenderer & {
        transmissionResolutionScale?: number;
      };
      rTrans.transmissionResolutionScale =
        isSoftwareGl || isCompact ? 0.5 : getUltraPolicy(mode).transmissionResolutionScale;
      if (typeof document !== 'undefined') {
        document.body.dataset.qualityMode = mode;
        document.body.dataset.renderScale = dynResState.renderScale.toFixed(2);
        document.body.dataset.refreshHz = String(detectedRefreshHz);
      }
      return safeDpr;
    };

    const cancelRefreshDetect = detectDisplayRefreshRate((hz) => {
      detectedRefreshHz = hz;
      if (typeof document !== 'undefined') {
        document.body.dataset.refreshHz = String(hz);
      }
    }, 1000);

    applyResolutionAndQuality(width, height);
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
      uStarSkyAlpha: { value: 0.0 },
      uStarTime: { value: 0.0 },
      uStarReduceEffects: { value: stateRef.current.reduceEffects ? 1.0 : 0.0 },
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
        uniform float uStarSkyAlpha;
        uniform float uStarTime;
        uniform float uStarReduceEffects;

        float starHash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float skyNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = starHash(i);
          float b = starHash(i + vec2(1.0, 0.0));
          float c = starHash(i + vec2(0.0, 1.0));
          float d = starHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float skyFbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 4; i++) {
            v += a * skyNoise(p);
            p = rot * p * 2.05 + vec2(3.1, 1.7);
            a *= 0.5;
          }
          return v;
        }

        vec3 starLayer(vec2 uv, float scale, float density, float sizePx, float speedHz, float time, float reduceFlag) {
          vec2 gv = fract(uv * scale) - 0.5;
          vec2 id = floor(uv * scale);
          float h = starHash(id + scale * 0.37);
          if (h < density) return vec3(0.0);

          vec2 off = (vec2(starHash(id + 11.3), starHash(id + 27.9)) - 0.5) * 0.62;
          float d = length(gv - off);
          float starCore = smoothstep(sizePx, 0.0, d);
          float starGlow = exp(-d * d / max(0.0002, sizePx * sizePx * 6.0)) * 0.55;

          float phase = h * 6.28318;
          // Strictly < 0.75 Hz calm twinkle; completely static under Reduce effects
          float twinkle = mix(0.62 + 0.38 * sin(time * speedHz * 6.28318 + phase), 1.0, reduceFlag);

          // Crisp astronomical tint: cool blue-white, pure pearl, faint warm gold, soft sakura pink
          float hue = starHash(id + 53.7);
          vec3 tint = mix(vec3(0.76, 0.87, 1.0), vec3(1.0, 0.96, 0.88), smoothstep(0.35, 0.72, hue));
          tint = mix(tint, vec3(1.0, 0.80, 0.91), smoothstep(0.78, 0.98, hue) * 0.65);

          float mag = mix(0.45, 1.15, fract(h * 19.7));
          return tint * (starCore + starGlow) * mag * twinkle;
        }

        vec3 renderOpeningStarSky(vec2 uv, float aspect, float time, float reduceFlag) {
          // Deep midnight indigo-blue zenith -> royal violet mid -> velvet plum horizon (linear space before sRGB)
          vec3 zenith = vec3(0.004, 0.009, 0.042);
          vec3 midSky = vec3(0.017, 0.012, 0.068);
          vec3 lowSky = vec3(0.048, 0.016, 0.082);
          float vy = clamp(uv.y, 0.0, 1.0);
          vec3 sky = mix(lowSky, midSky, smoothstep(0.18, 0.58, vy));
          sky = mix(sky, zenith, smoothstep(0.54, 1.0, vy));

          // Soft sakura-pink luminous horizon glow right above the wooden table line
          float horizonBand = exp(-pow((vy - 0.40) * 5.0, 2.0));
          float horizonArch = exp(-pow((uv.x - 0.5) * 1.45, 2.0));
          sky += vec3(0.22, 0.058, 0.132) * horizonBand * (0.42 + 0.58 * horizonArch);
          sky += vec3(0.14, 0.040, 0.095) * exp(-pow((vy - 0.34) * 7.5, 2.0)) * horizonArch * 0.65;

          // Diagonal soft Milky Way band drifting from lower-left toward upper-right
          vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.62);
          float ang = -0.38;
          float ca = cos(ang);
          float sa = sin(ang);
          vec2 mp = mat2(ca, -sa, sa, ca) * p;

          float coreMask = exp(-pow(mp.y * 4.2, 2.0));
          float wideHalo = exp(-pow(mp.y * 1.9, 2.0));
          float nebulaA = skyFbm(mp * vec2(3.6, 5.2) + vec2(1.4, -0.7));
          float nebulaB = skyFbm(mp * vec2(7.0, 9.5) + vec2(-2.2, 3.1));
          float dustRift = smoothstep(0.36, 0.72, nebulaB) * exp(-pow(mp.y * 8.5, 2.0));

          vec3 mwColor = mix(vec3(0.055, 0.088, 0.255), vec3(0.185, 0.115, 0.305), nebulaA);
          mwColor = mix(mwColor, vec3(0.32, 0.16, 0.26), smoothstep(0.54, 0.90, nebulaA) * 0.45);
          float skyMask = smoothstep(0.18, 0.42, vy);
          sky += mwColor * (coreMask * (0.34 + 0.52 * nebulaA) + wideHalo * 0.14 * nebulaA) * skyMask;
          // Subtle darker galactic dust lane for authentic Milky Way depth
          sky *= 1.0 - dustRift * 0.48 * skyMask;

          // Three parallax star layers (distant dust -> crisp mid -> sparse bright hero stars)
          vec2 suv = vec2((uv.x - 0.5) * aspect + 0.5, uv.y);
          float bandBoost = 1.0 - 0.22 * coreMask;
          vec3 stars = vec3(0.0);
          stars += starLayer(suv + vec2(0.12, 0.31), 98.0, 0.89 * bandBoost, 0.072, 0.32, time, reduceFlag) * 0.48;
          stars += starLayer(suv + vec2(2.41, 0.77), 48.0, 0.91 * bandBoost, 0.078, 0.46, time, reduceFlag) * 0.72;
          stars += starLayer(suv + vec2(5.19, 1.43), 23.0, 0.94, 0.072, 0.58, time, reduceFlag) * 0.98;

          // Delicate 4-point diffraction sparkles on a few hero stars
          vec2 hv = fract(suv * 9.0) - 0.5;
          vec2 hid = floor(suv * 9.0);
          float hh = starHash(hid + 91.3);
          if (hh > 0.80 && vy > 0.30) {
            vec2 hoff = (vec2(starHash(hid + 3.7), starHash(hid + 8.1)) - 0.5) * 0.55;
            vec2 hd = hv - hoff;
            float spikeX = exp(-abs(hd.y) * 72.0) * exp(-abs(hd.x) * 10.5);
            float spikeY = exp(-abs(hd.x) * 72.0) * exp(-abs(hd.y) * 10.5);
            float core = exp(-dot(hd, hd) * 320.0);
            float tw = mix(0.68 + 0.32 * sin(time * 0.51 * 6.28318 + hh * 6.28), 1.0, reduceFlag);
            stars += vec3(0.95, 0.92, 1.0) * (core * 0.85 + (spikeX + spikeY) * 0.28) * tw;
          }

          sky += stars * smoothstep(0.18, 0.40, vy);
          return sky;
        }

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

          // Opening starry night sky for Sakura Bonsai (0.6s in -> 4.0s hold -> 1.6s out)
          if (uStarSkyAlpha > 0.002) {
            vec3 nightSky = renderOpeningStarSky(vUv, uAspect, uStarTime, uStarReduceEffects);
            col = mix(col, nightSky, uStarSkyAlpha);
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

    // 2. Studio Softbox Environment Map via custom PMREM studio preset
    const backdropEnvCache: Partial<Record<SkinBackdropEnvKind, BackdropEnvHandle>> = {};
    const getBackdropEnvTex = (kind: SkinBackdropEnvKind): THREE.Texture => {
      if (!backdropEnvCache[kind]) {
        backdropEnvCache[kind] = createBackdropPMREM(renderer, kind);
      }
      return backdropEnvCache[kind]!.texture;
    };
    const baseEnvMap = getBackdropEnvTex('beverageStudio');
    scene.environment = baseEnvMap;

    // 3. Balanced 4-Point Studio Lighting Rig (muted automatically while Violet Bloom studio rig is active)
    const hemiLight = new THREE.HemisphereLight(0xe0f7ff, 0x16382f, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff9f0, 2.05);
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
    keyLight.shadow.radius = 5;
    scene.add(keyLight);

    const frontFillLight = new THREE.DirectionalLight(0xffffff, 0.24);
    frontFillLight.position.set(-1.5, 2.2, 6.5);
    scene.add(frontFillLight);

    const rimLight = new THREE.DirectionalLight(0xa5f3fc, 1.38);
    rimLight.position.set(-5.5, 3, -4.5);
    scene.add(rimLight);

    const pinkAccentLight = new THREE.PointLight(0xfde8f2, 0.95, 18, 1.4);
    pinkAccentLight.position.set(-2.5, -2.2, 4.2);
    scene.add(pinkAccentLight);

    const baseLights: THREE.Light[] = [
      hemiLight,
      keyLight,
      frontFillLight,
      rimLight,
      pinkAccentLight,
    ];
    const baseLightIntensities = baseLights.map((l) => l.intensity);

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
    const bakedCopperMat: BakedMaterialSet | null = bakeMaterial(renderer, 'copperHammered', {
      seed: 101,
      compactOrLow: width < 768,
      isSoftwareGl,
      maxAniso,
    });
    const copperPbrMaps = bakedCopperMat
      ? {
          ...copperMaps,
          normalMap: bakedCopperMat.normalMap,
          roughnessMap: bakedCopperMat.roughnessMap,
        }
      : copperMaps;
    const bakedBurlapMat: BakedMaterialSet | null = bakeMaterial(renderer, 'burlapWeave', {
      seed: 203,
      compactOrLow: width < 768,
      isSoftwareGl,
      maxAniso,
    });
    const coasterPbrMaps = bakedBurlapMat
      ? {
          ...coasterMaps,
          normalMap: bakedBurlapMat.normalMap,
          roughnessMap: bakedBurlapMat.roughnessMap,
        }
      : coasterMaps;
    const bakedWalnutMat: BakedMaterialSet | null = bakeMaterial(renderer, 'woodPlanks', {
      seed: 307,
      compactOrLow: width < 768,
      isSoftwareGl,
      maxAniso,
    });
    const walnutPbrMaps = bakedWalnutMat
      ? {
          ...walnutMaps,
          roughnessMap: bakedWalnutMat.roughnessMap,
        }
      : walnutMaps;
    const contactShadowTex = createContactShadowTexture();
    const iceMaps = createIceCrystalMaps();
    const chickenMaps = createChickenDrumstickMaps(maxAniso);
    const bengaliRiceMaps = createBengaliRiceTexture(maxAniso);
    const goldenAlooMaps = createGoldenAlooMaps(maxAniso);
    const bengaliChickenMaps = createBengaliChickenMaps(maxAniso);
    const coffeeLabelTex = createCoffeeCanLabelTexture(maxAniso);
    const coffeeBeanMaps = createCoffeeBeanMaps(maxAniso);
    const hibiscusMaps = createWhiteHibiscusPetalMaps(maxAniso);
    const coffeeFlowerMaps = createCoffeeFlowerPetalMaps(maxAniso);
    const campaLemonTex = createCampaCanLabelTexture('lemon', maxAniso);
    const campaColaCanTex = createCampaCanLabelTexture('cola', maxAniso);
    const campaOrangeTex = createCampaCanLabelTexture('orange', maxAniso);

    const initialFlavor = stateRef.current.flavor;

    const classicCanRig = createSodaCanRig(classicTex, condensationMaps, isSoftwareGl);
    const blueCanRig = createSodaCanRig(blueTex, condensationMaps, isSoftwareGl);
    let blueSkinManager: ItemSkinManager | null = null;
    let skinManagerLoading = false;
    let portraitsGenerated = false;
    let portraitLoading = false;
    let lastPerfEmitMs = 0;

    const syncSkinDataset = () => {
      if (!blueSkinManager) {
        document.body.dataset.activeSkin = 'none';
        document.body.dataset.skinQuality = 'high';
        return;
      }
      const st = blueSkinManager.getStatus();
      document.body.dataset.activeSkin = st.activeSkinId ?? 'none';
      document.body.dataset.skinQuality = st.quality;
      document.body.dataset.skinStepDown = String(st.stepDownLevel);
      document.body.dataset.skinIntroActive = String(blueSkinManager.isIntroActive());
    };
    const ensureSkinManager = () => {
      if (blueSkinManager || skinManagerLoading || disposed) return;
      skinManagerLoading = true;
      import('../skins/skinManager')
        .then(({ ItemSkinManager: SkinMgr }) => {
          skinManagerLoading = false;
          if (disposed) return;
          blueSkinManager = new SkinMgr(blueCanRig.root);
          const targetId =
            stateRef.current.viewMode === 'showcase' || stateRef.current.viewMode === 'story'
              ? (stateRef.current.activeSkins.blue ?? null)
              : null;
          if (targetId) {
            blueSkinManager.equip(targetId, {
              reduceEffects:
                stateRef.current.reduceEffects ||
                Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
              isCompactViewport: (typeof window !== 'undefined' ? window.innerWidth : viewW) < 768,
              playIntro: true,
            });
          }
          syncSkinDataset();
          wakeRender(1600);
        })
        .catch(() => {
          skinManagerLoading = false;
        });
    };
    const ensurePortraits = () => {
      if (portraitsGenerated || portraitLoading || disposed) return;
      portraitLoading = true;
      window.setTimeout(() => {
        if (disposed) {
          portraitLoading = false;
          return;
        }
        import('../skins/portraitRenderer')
          .then(({ renderSkinPortraits }) => {
            portraitLoading = false;
            if (disposed) return;
            portraitsGenerated = true;
            const rendered = renderSkinPortraits(renderer, ZERO_LIME_FLAVOR_ID);
            if (Object.keys(rendered).length > 0) {
              onSkinPortraitsReadyRef.current?.(rendered);
            }
          })
          .catch(() => {
            portraitLoading = false;
          });
      }, 60);
    };
    syncSkinDataset();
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
    let campaStudio: CampaStudioController | null = null;
    let campaStudioLoading = false;
    let prevStudioActiveNow = false;
    const isCampaVioletBloomEquipped = () =>
      stateRef.current.flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
      stateRef.current.activeSkins[CAMPA_COLA_CAN_FLAVOR_ID] === CAMPA_VIOLET_BLOOM_SKIN_ID;
    onCanvasReadyRef.current?.(renderer.domElement);
    const ensureCampaStudio = () => {
      if (campaStudio || campaStudioLoading || disposed) return;
      campaStudioLoading = true;
      void importWithRetry(() => import('../studio/StudioController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          campaStudio = new mod.CampaStudioController({
            renderer,
            scene,
            camera,
            canRoot: campaColaCanRig.root,
            isSoftwareGl,
            onStatus: (st) => {
              document.body.dataset.studioTier = st.tier;
              document.body.dataset.studioActive = String(st.active);
              onStudioStatusRef.current?.(st);
            },
          });
          if (studioControllerRef) studioControllerRef.current = campaStudio;
          campaStudio.setActiveItem(
            isCampaVioletBloomEquipped() ? CAMPA_COLA_CAN_FLAVOR_ID : '__off__'
          );
          wakeRender(600);
        })
        .catch((err) => {
          console.warn('[CampaStudio] unavailable after retry:', err);
          campaStudioLoading = false;
        });
    };
    let glacialCtrl: GlacialShatterController | null = null;
    let glacialLoading = false;
    let prevGlacialActiveNow = false;
    const isGlacialShatterEquipped = () =>
      stateRef.current.flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
      stateRef.current.activeSkins[CAMPA_COLA_CAN_FLAVOR_ID] === GLACIAL_SHATTER_SKIN_ID;
    const ensureGlacial = () => {
      if (glacialCtrl || glacialLoading || disposed) return;
      glacialLoading = true;
      void importWithRetry(() => import('../glacialShatter/GlacialShatterController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          const dprNow = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
          const initRect = container.getBoundingClientRect();
          glacialCtrl = new mod.GlacialShatterController({
            renderer,
            scene,
            camera,
            isSoftwareGl,
            width: Math.max(1, Math.round(initRect.width) || width),
            height: Math.max(1, Math.round(initRect.height) || height),
            dpr: dprNow,
            reducedMotion: stateRef.current.reduceEffects,
            onUiReturnAlpha: (alpha) => {
              onGlacialUiAlphaRef.current?.(alpha);
            },
            onStatus: (st) => {
              onGlacialStatusRef.current?.(st);
            },
          });
          if (glacialControllerRef) glacialControllerRef.current = glacialCtrl;
          glacialCtrl.setState(
            isGlacialShatterEquipped() ? CAMPA_COLA_CAN_FLAVOR_ID : '__off__',
            stateRef.current.glacialApplyToken
          );
          if (import.meta.env.DEV && typeof window !== 'undefined') {
            (
              window as unknown as {
                __glacialSeek?: (t: number | null) => void;
              }
            ).__glacialSeek = (tSec: number | null) => {
              if (!glacialCtrl) return;
              if (tSec === null) {
                glacialCtrl.setPaused(false);
                wakeRender(3600);
                return;
              }
              const asp = viewW / Math.max(1, viewH);
              glacialCtrl.setPaused(true);
              glacialCtrl.seekForTest(tSec, getCamZ(asp, stateRef.current.tableView));
              if (!glacialCtrl.renderForTest()) {
                renderer.render(scene, camera);
              }
            };
          }
          wakeRender(3600);
        })
        .catch((err) => {
          console.warn('[GlacialShatter] unavailable after retry:', err);
          glacialLoading = false;
        });
    };
    let emeraldCtrl: EmeraldSovereignController | null = null;
    let emeraldLoading = false;
    let prevEmeraldActiveNow = false;
    const isEmeraldSovereignEquipped = () =>
      stateRef.current.flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
      stateRef.current.activeSkins[CAMPA_COLA_CAN_FLAVOR_ID] === EMERALD_SOVEREIGN_SKIN_ID;
    const ensureEmerald = () => {
      if (emeraldCtrl || emeraldLoading || disposed) return;
      emeraldLoading = true;
      void importWithRetry(() => import('../emeraldSovereign/EmeraldSovereignController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          const dprNow = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
          const initRect = container.getBoundingClientRect();
          emeraldCtrl = new mod.EmeraldSovereignController({
            renderer,
            scene,
            camera,
            isSoftwareGl,
            width: Math.max(1, Math.round(initRect.width) || width),
            height: Math.max(1, Math.round(initRect.height) || height),
            dpr: dprNow,
            reducedMotion: stateRef.current.reduceEffects,
            onUiReturnAlpha: (alpha) => {
              onEmeraldUiAlphaRef.current?.(alpha);
            },
            onStatus: (st) => {
              onEmeraldStatusRef.current?.(st);
            },
          });
          if (emeraldControllerRef) emeraldControllerRef.current = emeraldCtrl;
          emeraldCtrl.setState(
            isEmeraldSovereignEquipped() ? CAMPA_COLA_CAN_FLAVOR_ID : '__off__',
            stateRef.current.emeraldApplyToken
          );
          if (import.meta.env.DEV && typeof window !== 'undefined') {
            (
              window as unknown as {
                __emeraldSeek?: (t: number | null) => void;
              }
            ).__emeraldSeek = (tSec: number | null) => {
              if (!emeraldCtrl) return;
              if (tSec === null) {
                emeraldCtrl.setPaused(false);
                wakeRender(3600);
                return;
              }
              const asp = viewW / Math.max(1, viewH);
              emeraldCtrl.setPaused(true);
              emeraldCtrl.seekForTest(tSec, getCamZ(asp, stateRef.current.tableView));
              if (!emeraldCtrl.renderForTest()) {
                renderer.render(scene, camera);
              }
            };
          }
          wakeRender(3600);
        })
        .catch((err) => {
          console.warn('[EmeraldSovereign] unavailable after retry:', err);
          emeraldLoading = false;
        });
    };
    const campaOrangeRig = createCoffeeCanRig(
      campaOrangeTex,
      condensationMaps,
      isSoftwareGl,
      'metallic'
    );
    let nagpurCtrl: NagpurController | null = null;
    let nagpurLoading = false;
    let prevNagpurActiveNow = false;
    const isNagpurSunriseEquipped = () =>
      stateRef.current.flavor === CAMPA_ORANGE_FLAVOR_ID &&
      stateRef.current.activeSkins[CAMPA_ORANGE_FLAVOR_ID] === NAGPUR_SUNRISE_SKIN_ID;
    const ensureNagpur = () => {
      if (nagpurCtrl || nagpurLoading || disposed) return;
      nagpurLoading = true;
      void importWithRetry(() => import('../nagpur/NagpurController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          const dprNow = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
          const initRect = container.getBoundingClientRect();
          nagpurCtrl = new mod.NagpurController({
            scene,
            isSoftwareGl,
            width: Math.max(1, Math.round(initRect.width) || width),
            height: Math.max(1, Math.round(initRect.height) || height),
            dpr: dprNow,
            reducedMotion: stateRef.current.reduceEffects,
            wordmarkTexture: posterTextures.campaOrange,
            onStatus: (st) => {
              document.body.dataset.nagpurPhase = st.phase;
              document.body.dataset.nagpurTier = st.tier;
              document.body.dataset.nagpurActive = String(st.active);
            },
            onDuskTextAlpha: (alpha) => {
              onNagpurDuskAlphaRef.current?.(alpha);
            },
          });
          nagpurCtrl.setActiveItem(
            isNagpurSunriseEquipped() ? CAMPA_ORANGE_FLAVOR_ID : '__off__'
          );
          wakeRender(3400);
        })
        .catch((err) => {
          console.warn('[NagpurSunrise] unavailable after retry:', err);
          nagpurLoading = false;
        });
    };

    let orchardCtrl: OrchardStormController | null = null;
    let orchardLoading = false;
    let prevOrchardActiveNow = false;
    let savedOrchardExposure: number | null = null;
    let savedOrchardToneMapping: THREE.ToneMapping | null = null;
    let savedOrchardNear: number | null = null;
    const isOrchardStormEquipped = () =>
      stateRef.current.flavor === CAMPA_ORANGE_FLAVOR_ID &&
      stateRef.current.activeSkins[CAMPA_ORANGE_FLAVOR_ID] === ORCHARD_STORM_SKIN_ID;
    const ensureOrchard = () => {
      if (orchardCtrl || orchardLoading || disposed) return;
      orchardLoading = true;
      void importWithRetry(() => import('../orchardStorm/OrchardStormController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          const dprNow = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
          const initRect = container.getBoundingClientRect();
          orchardCtrl = new mod.OrchardStormController({
            renderer,
            scene,
            camera,
            canRoot: campaOrangeRig.root,
            pullTabMesh: campaOrangeRig.pullTab,
            isSoftwareGl,
            width: Math.max(1, Math.round(initRect.width) || width),
            height: Math.max(1, Math.round(initRect.height) || height),
            dpr: dprNow,
            reducedMotion: stateRef.current.reduceEffects,
            wordmarkTexture: posterTextures.campaOrange,
            onUiReturnAlpha: (alpha) => {
              onOrchardUiAlphaRef.current?.(alpha);
            },
            onSunsetTextAlpha: (alpha) => {
              onOrchardSunsetAlphaRef.current?.(alpha);
            },
            onStatus: (st) => {
              onOrchardStatusRef.current?.(st);
            },
            onAssetReady: () => {
              wakeRender(450);
            },
          });
          if (orchardControllerRef) orchardControllerRef.current = orchardCtrl;
          orchardCtrl.setState(
            isOrchardStormEquipped() ? CAMPA_ORANGE_FLAVOR_ID : '__off__',
            stateRef.current.orchardApplyToken
          );
          if (import.meta.env.DEV && typeof window !== 'undefined') {
            (
              window as unknown as {
                __orchardSeek?: (t: number | null) => void;
              }
            ).__orchardSeek = (tSec: number | null) => {
              if (!orchardCtrl) return;
              if (tSec === null) {
                orchardCtrl.setPaused(false);
                wakeRender(3600);
                return;
              }
              const asp = viewW / Math.max(1, viewH);
              orchardCtrl.setPaused(true);
              if (Math.abs(camera.near - 0.18) > 1e-4) {
                camera.near = 0.18;
                camera.updateProjectionMatrix();
              }
              renderer.toneMapping = THREE.ACESFilmicToneMapping;
              renderer.toneMappingExposure = 0.98;
              orchardCtrl.seekForTest(tSec, getCamZ(asp, stateRef.current.tableView));
              if (!orchardCtrl.renderForTest()) {
                renderer.render(scene, camera);
              }
            };
          }
          wakeRender(3600);
        })
        .catch((err) => {
          console.warn('[OrchardStorm] unavailable after retry:', err);
          orchardLoading = false;
        });
    };

    let dumCtrl: DumRevealController | null = null;
    let dumLoading = false;
    let prevDumActiveNow = false;
    const isDumRevealEquipped = () =>
      stateRef.current.flavor === BIRIYANI_FLAVOR_ID &&
      stateRef.current.activeSkins[BIRIYANI_FLAVOR_ID] === DUM_REVEAL_SKIN_ID;
    const ensureDum = () => {
      if (dumCtrl || dumLoading || disposed) return;
      dumLoading = true;
      void importWithRetry(() => import('../dumReveal/DumRevealController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          const dprNow = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
          const initRect = container.getBoundingClientRect();
          dumCtrl = new mod.DumRevealController({
            renderer,
            scene,
            camera,
            isSoftwareGl,
            width: Math.max(1, Math.round(initRect.width) || width),
            height: Math.max(1, Math.round(initRect.height) || height),
            dpr: dprNow,
            reducedMotion: stateRef.current.reduceEffects,
            onUiReturnAlpha: (alpha) => {
              onDumUiAlphaRef.current?.(alpha);
            },
            onOutroTextAlpha: (alpha) => {
              onDumOutroAlphaRef.current?.(alpha);
            },
            onStatus: (st) => {
              onDumStatusRef.current?.(st);
            },
          });
          if (dumControllerRef) dumControllerRef.current = dumCtrl;
          dumCtrl.setState(
            isDumRevealEquipped() ? BIRIYANI_FLAVOR_ID : '__off__',
            stateRef.current.dumApplyToken
          );
          if (import.meta.env.DEV && typeof window !== 'undefined') {
            (
              window as unknown as {
                __dumSeek?: (t: number | null) => void;
              }
            ).__dumSeek = (tSec: number | null) => {
              if (!dumCtrl) return;
              if (tSec === null) {
                dumCtrl.setPaused(false);
                wakeRender(3600);
                return;
              }
              const asp = viewW / Math.max(1, viewH);
              const camZ = getCamZ(asp, stateRef.current.tableView);
              dumCtrl.setPaused(true);
              dumCtrl.seekForTest(tSec, camZ);
              if (tSec >= 12.0) {
                controls.target.set(0, -0.22, 0);
                controls.update();
              }
              softwareActiveUntil = 0;
              softwareRunning = false;
              tick();
            };
          }
          wakeRender(3800);
        })
        .catch((err) => {
          console.warn('[DumReveal] unavailable after retry:', err);
          dumLoading = false;
        });
    };

    let bambooCtrl: BambooUnveilController | null = null;
    let bambooLoading = false;
    let prevBambooActiveNow = false;
    const isBambooUnveilEquipped = () =>
      stateRef.current.flavor === MOMOS_FLAVOR_ID &&
      stateRef.current.activeSkins[MOMOS_FLAVOR_ID] === BAMBOO_UNVEIL_SKIN_ID;
    const ensureBamboo = () => {
      if (bambooCtrl || bambooLoading || disposed) return;
      bambooLoading = true;
      void importWithRetry(() => import('../bambooUnveil/BambooUnveilController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          const dprNow = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
          const initRect = container.getBoundingClientRect();
          bambooCtrl = new mod.BambooUnveilController({
            renderer,
            scene,
            camera,
            isSoftwareGl,
            width: Math.max(1, Math.round(initRect.width) || width),
            height: Math.max(1, Math.round(initRect.height) || height),
            dpr: dprNow,
            reducedMotion: stateRef.current.reduceEffects,
            onUiReturnAlpha: (alpha) => {
              onBambooUiAlphaRef.current?.(alpha);
            },
            onOutroTextAlpha: (alpha) => {
              onBambooOutroAlphaRef.current?.(alpha);
            },
            onStatus: (st) => {
              onBambooStatusRef.current?.(st);
            },
          });
          if (bambooControllerRef) bambooControllerRef.current = bambooCtrl;
          bambooCtrl.setState(
            isBambooUnveilEquipped() ? MOMOS_FLAVOR_ID : '__off__',
            stateRef.current.bambooApplyToken
          );
          if (import.meta.env.DEV && typeof window !== 'undefined') {
            (
              window as unknown as {
                __bambooSeek?: (t: number | null) => void;
              }
            ).__bambooSeek = (tSec: number | null) => {
              if (!bambooCtrl) return;
              if (tSec === null) {
                bambooCtrl.setPaused(false);
                wakeRender(3600);
                return;
              }
              const asp = viewW / Math.max(1, viewH);
              const camZ = getCamZ(asp, stateRef.current.tableView);
              bambooCtrl.setPaused(true);
              bambooCtrl.seekForTest(tSec, camZ);
              if (tSec >= 9.0) {
                controls.target.set(-0.08, -0.02, -0.06);
                controls.update();
              }
              softwareActiveUntil = 0;
              softwareRunning = false;
              tick();
            };
          }
          wakeRender(3800);
        })
        .catch((err) => {
          console.warn('[BambooUnveil] unavailable after retry:', err);
          bambooLoading = false;
        });
    };

    let dynastyCtrl: DynastyLanternController | null = null;
    let dynastyLoading = false;
    let prevDynastyActiveNow = false;
    const isDynastyLanternEquipped = () =>
      stateRef.current.flavor === MOMOS_FLAVOR_ID &&
      stateRef.current.activeSkins[MOMOS_FLAVOR_ID] === DYNASTY_LANTERN_SKIN_ID;
    const ensureDynasty = () => {
      if (dynastyCtrl || dynastyLoading || disposed) return;
      dynastyLoading = true;
      void importWithRetry(() => import('../dynastyLantern/DynastyLanternController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          const dprNow = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
          const initRect = container.getBoundingClientRect();
          dynastyCtrl = new mod.DynastyLanternController({
            renderer,
            scene,
            camera,
            isSoftwareGl,
            width: Math.max(1, Math.round(initRect.width) || width),
            height: Math.max(1, Math.round(initRect.height) || height),
            dpr: dprNow,
            reducedMotion: stateRef.current.reduceEffects,
            onUiReturnAlpha: (alpha) => {
              onDynastyUiAlphaRef.current?.(alpha);
            },
            onOutroTextAlpha: (alpha) => {
              onDynastyOutroAlphaRef.current?.(alpha);
            },
            onStatus: (st) => {
              onDynastyStatusRef.current?.(st);
            },
          });
          if (dynastyControllerRef) dynastyControllerRef.current = dynastyCtrl;
          dynastyCtrl.setState(
            isDynastyLanternEquipped() ? MOMOS_FLAVOR_ID : '__off__',
            stateRef.current.dynastyApplyToken
          );
          if (import.meta.env.DEV && typeof window !== 'undefined') {
            (
              window as unknown as {
                __dynastySeek?: (t: number | null) => void;
              }
            ).__dynastySeek = (tSec: number | null) => {
              if (!dynastyCtrl) return;
              if (tSec === null) {
                dynastyCtrl.setPaused(false);
                wakeRender(3600);
                return;
              }
              const asp = viewW / Math.max(1, viewH);
              const camZ = getCamZ(asp, stateRef.current.tableView);
              dynastyCtrl.setPaused(true);
              dynastyCtrl.seekForTest(tSec, camZ);
              if (tSec >= 12.2) {
                controls.target.set(-0.08, 0.22, -0.30);
                controls.update();
              }
              softwareActiveUntil = 0;
              softwareRunning = false;
              tick();
            };
          }
          wakeRender(3800);
        })
        .catch((err) => {
          console.warn('[DynastyLantern] unavailable after retry:', err);
          dynastyLoading = false;
        });
    };

    const campaRig = createCampaBottleRig(
      campaLabelTex,
      colaFoamTex,
      colaFoamBandTex,
      condensationMaps,
      isSoftwareGl
    );
    const biriyaniRig = createBiriyaniHandiRig(
      riceMaps,
      copperPbrMaps,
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
    const momosTexPack = createMomosTexturePack(maxAniso);
    const momosRig = createMomosSteamerRig(momosTexPack, steamPuffTex, isSoftwareGl);
    const momoPlateTexPack = createMomoPlateTexturePack(maxAniso, isSoftwareGl);
    const momoRig = createMomoPlateRig(momoPlateTexPack, steamPuffTex, isSoftwareGl);
    const darjeelingCompact =
      isSoftwareGl || (typeof window !== 'undefined' ? window.innerWidth : width) < 768;
    const darjeelingTexPack = createDarjeelingTexturePack(maxAniso, darjeelingCompact);
    const darjeelingFriedRig = createDarjeelingFriedRig(
      darjeelingTexPack,
      steamPuffTex,
      isSoftwareGl,
      darjeelingCompact
    );
    const darjeelingSteamedRig = createDarjeelingSteamedRig(
      darjeelingTexPack,
      steamPuffTex,
      isSoftwareGl,
      darjeelingCompact
    );
    const spiritRig = createSpiritRig({
      maxAniso,
      isSoftwareGl,
      compact: darjeelingCompact,
    });
    spiritRig.setOptions(
      stateRef.current.spiritChoice,
      stateRef.current.iceCubes,
      stateRef.current.spiritAudioMuted
    );

    biriyaniRig.setTableModeAmount(initialIsTable ? 1 : 0);
    bengaliRig.setTableModeAmount(initialIsTable ? 1 : 0);
    momosRig.setTableModeAmount(initialIsTable ? 1 : 0);
    momoRig.setTableModeAmount(initialIsTable ? 1 : 0);
    darjeelingFriedRig.setTableModeAmount(initialIsTable ? 1 : 0);
    darjeelingSteamedRig.setTableModeAmount(initialIsTable ? 1 : 0);
    spiritRig.setTableModeAmount(initialIsTable ? 1 : 0);

    // Skin 1 (COMMON: Slate Classic) & Skin 2 (RARE: Tawa Sizzle) lazy handle for Chicken Pan Fried Momo
    let momoTierSkinHandle: BuiltSkinHandle<THREE.Group, THREE.PerspectiveCamera> | null = null;
    let momoTierSkinId: string | null = null;
    let momoTierSkinLoadingId: string | null = null;
    let momoTierAnimName: SkinAnimationName = 'idle';
    let momoTierAnimTime = 0;
    let momoTierAnimDuration = 0;
    const disposeMomoTierSkin = () => {
      if (momoTierSkinHandle) {
        momoRig.root.remove(momoTierSkinHandle.root);
        momoTierSkinHandle.dispose();
        momoTierSkinHandle = null;
      }
      momoTierSkinId = null;
      momoTierAnimName = 'idle';
      momoTierAnimTime = 0;
      momoTierAnimDuration = 0;
    };
    const triggerMomoTierAnim = (anim: Exclude<SkinAnimationName, 'idle'>, dur: number) => {
      momoTierAnimName = anim;
      momoTierAnimTime = 0;
      momoTierAnimDuration = dur;
      momoTierSkinHandle?.triggerPulse(anim);
    };
    const syncMomoTierSkin = (desiredSkinId: string | null) => {
      if (desiredSkinId !== MOMO_SLATE_CLASSIC_SKIN_ID && desiredSkinId !== MOMO_TAWA_SIZZLE_SKIN_ID) {
        if (momoTierSkinHandle) disposeMomoTierSkin();
        return;
      }
      if (momoTierSkinId === desiredSkinId || momoTierSkinLoadingId === desiredSkinId || disposed) {
        return;
      }
      disposeMomoTierSkin();
      momoTierSkinLoadingId = desiredSkinId;
      void importWithRetry(() => import('../momoSkins'), 2, 250)
        .then((mod) => {
          if (disposed || momoTierSkinLoadingId !== desiredSkinId) return;
          momoTierSkinLoadingId = null;
          const curSkin = stateRef.current.activeSkins[MOMO_FLAVOR_ID] ?? null;
          if (curSkin !== desiredSkinId) return;
          const opts = {
            rig: momoRig,
            quality: isSoftwareGl ? ('low' as const) : ('high' as const),
            reduceEffects: stateRef.current.reduceEffects,
          };
          const handle =
            desiredSkinId === MOMO_TAWA_SIZZLE_SKIN_ID
              ? mod.buildTawaSizzleSkin(opts)
              : mod.buildSlateClassicSkin(opts);
          momoTierSkinHandle = handle;
          momoTierSkinId = desiredSkinId;
          momoRig.root.add(handle.root);
          if (desiredSkinId === MOMO_TAWA_SIZZLE_SKIN_ID && !stateRef.current.reduceEffects) {
            triggerMomoTierAnim('lobbyIntro', 0.8);
          } else {
            triggerMomoTierAnim('selectPulse', 0.45);
          }
          wakeRender(1600);
        })
        .catch((err) => {
          console.warn('[MomoSkins] unavailable after retry:', err);
          if (momoTierSkinLoadingId === desiredSkinId) momoTierSkinLoadingId = null;
        });
    };

    // Skin 3 HOLO (Chilli Oil Cascade) lazy-loaded controller for Chicken Pan Fried Momo
    let momoCascadeCtrl: MomoCascadeController | null = null;
    let momoCascadeLoading = false;
    let prevMomoCascadeActiveNow = false;
    let prevMomosLookActive = false;
    let prevMomoLookActive = false;
    let prevDarjeelingLookActive = false;
    let prevSpiritLookActive = false;
    const isMomoCascadeEquipped = () =>
      stateRef.current.flavor === MOMO_FLAVOR_ID &&
      stateRef.current.activeSkins[MOMO_FLAVOR_ID] === MOMO_CHILLI_OIL_CASCADE_SKIN_ID;
    const ensureMomoCascade = () => {
      if (momoCascadeCtrl || momoCascadeLoading || disposed) return;
      momoCascadeLoading = true;
      void importWithRetry(() => import('../momoCascade/MomoCascadeController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          const dprNow = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
          const initRect = container.getBoundingClientRect();
          momoCascadeCtrl = new mod.MomoCascadeController({
            renderer,
            scene,
            camera,
            momoRoot: momoRig.root,
            momoMaterials: momoRig.momoMaterials,
            isSoftwareGl,
            width: Math.max(1, Math.round(initRect.width) || width),
            height: Math.max(1, Math.round(initRect.height) || height),
            dpr: dprNow,
            reducedMotion: stateRef.current.reduceEffects,
            onUiAlpha: (alpha) => {
              onMomoUiAlphaRef.current?.(alpha);
            },
            onStatus: (st) => {
              onMomoStatusRef.current?.(st);
            },
          });
          if (momoControllerRef) momoControllerRef.current = momoCascadeCtrl;
          momoCascadeCtrl.setState(
            isMomoCascadeEquipped() ? MOMO_FLAVOR_ID : '__off__',
            stateRef.current.momoApplyToken
          );
          if (import.meta.env.DEV && typeof window !== 'undefined') {
            (
              window as unknown as {
                __momoSeek?: (t: number | null) => void;
              }
            ).__momoSeek = (tSec: number | null) => {
              if (!momoCascadeCtrl) return;
              if (tSec === null) {
                momoCascadeCtrl.setPaused(false);
                wakeRender(3600);
                return;
              }
              momoCascadeCtrl.setPaused(true);
              momoCascadeCtrl.seekForTest(tSec);
              softwareActiveUntil = 0;
              softwareRunning = false;
              tick();
            };
          }
          wakeRender(3800);
        })
        .catch((err) => {
          console.warn('[MomoCascade] unavailable after retry:', err);
          momoCascadeLoading = false;
        });
    };

    const getStudioSpecs = (id: FlavorId) => ({
      rotZ:
        id === 'momos' ||
        id === 'momo' ||
        id === 'darjeelingFried' ||
        id === 'darjeelingSteamed' ||
        id === 'spirit'
          ? 0
          : id === 'bengali'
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
        id === 'spirit'
          ? 0.8
          : id === 'darjeelingFried' || id === 'darjeelingSteamed'
          ? 1.02
          : id === 'momo'
          ? 1.08
          : id === 'momos'
          ? 1.05
          : id === 'bengali'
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
      momos: momosRig.root,
      momo: momoRig.root,
      darjeelingFried: darjeelingFriedRig.root,
      darjeelingSteamed: darjeelingSteamedRig.root,
      spirit: spiritRig.root,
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
      momos: new THREE.Group(),
      momo: new THREE.Group(),
      darjeelingFried: new THREE.Group(),
      darjeelingSteamed: new THREE.Group(),
      spirit: new THREE.Group(),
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

    let roastCtrl: RoastController | null = null;
    let roastLoading = false;
    let prevRoastActiveNow = false;
    const isRoastVortexEquipped = () =>
      stateRef.current.flavor === COFFEE_FLAVOR_ID &&
      stateRef.current.activeSkins[COFFEE_FLAVOR_ID] === ROAST_VORTEX_SKIN_ID;
    const ensureRoast = () => {
      if (roastCtrl || roastLoading || disposed) return;
      roastLoading = true;
      void importWithRetry(() => import('../roast/RoastController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          roastCtrl = new mod.RoastController({
            scene,
            canRoot: coffeeCanRig.root,
            pivotRoot: itemPivots[COFFEE_FLAVOR_ID],
            reducedMotion: stateRef.current.reduceEffects,
            onStatus: (st) => {
              document.body.dataset.roastPhase = st.phase;
              document.body.dataset.roastActive = String(st.active);
            },
            onDuskTextAlpha: (alpha) => {
              onRoastDuskAlphaRef.current?.(alpha);
            },
          });
          roastCtrl.setState(
            isRoastVortexEquipped() ? COFFEE_FLAVOR_ID : '__off__',
            stateRef.current.roastApplyToken
          );
          wakeRender(2400);
        })
        .catch((err) => {
          console.warn('[RoastVortex] unavailable after retry:', err);
          roastLoading = false;
        });
    };

    let cafeCtrl: CafeController | null = null;
    let cafeLoading = false;
    let prevCafeActiveNow = false;
    const isMidnightCafeEquipped = () =>
      stateRef.current.flavor === COFFEE_FLAVOR_ID &&
      stateRef.current.activeSkins[COFFEE_FLAVOR_ID] === MIDNIGHT_CAFE_SKIN_ID;
    const ensureCafe = () => {
      if (cafeCtrl || cafeLoading || disposed) return;
      cafeLoading = true;
      void importWithRetry(() => import('../cafe/CafeController'), 2, 250)
        .then((mod) => {
          if (disposed) return;
          const isMobileLike = (typeof window !== 'undefined' ? window.innerWidth : 1280) < 768;
          cafeCtrl = new mod.CafeController({
            renderer,
            scene,
            camera,
            canRoot: coffeeCanRig.root,
            pivotRoot: itemPivots[COFFEE_FLAVOR_ID],
            lowTier: isSoftwareGl || isMobileLike,
            reducedMotion: stateRef.current.reduceEffects,
            onStatus: (st) => {
              document.body.dataset.cafePhase = st.phase;
              document.body.dataset.cafeActive = String(st.active);
              document.body.dataset.cafeStable = String(
                st.active && st.phase === 'hero' && !cafeCtrl?.isIntroOrTransition()
              );
            },
            onStayTextAlpha: (alpha) => {
              onCafeStayAlphaRef.current?.(alpha);
            },
          });
          const rect = renderer.domElement.getBoundingClientRect();
          cafeCtrl.resize(
            Math.max(1, Math.round(rect.width)),
            Math.max(1, Math.round(rect.height)),
            renderer.getPixelRatio()
          );
          cafeCtrl.setState(
            isMidnightCafeEquipped() ? COFFEE_FLAVOR_ID : '__off__',
            stateRef.current.cafeApplyToken
          );
          wakeRender(2600);
        })
        .catch((err) => {
          console.warn('[MidnightCafe] unavailable after retry:', err);
          cafeLoading = false;
        });
    };

    const sharedBerryRes = createSharedBerryResources(cherrySkinTex, blueberryBloomTex, {
      aniseMaps,
      cardamomMaps,
      leafMaps: mintMaps,
      iceMaps,
      coffeeBeanMaps,
      hibiscusMaps,
      coffeeFlowerMaps,
    });

    const tableRig = createTableEnvironmentRig(
      walnutPbrMaps,
      coasterPbrMaps,
      copperPbrMaps,
      contactShadowTex,
      sharedBerryRes,
      isSoftwareGl
    );
    tableRig.setFlavor(initialFlavor);
    tableRig.setVisible(
      initialIsTable &&
        initialFlavor !== 'momo' &&
        initialFlavor !== 'darjeelingFried' &&
        initialFlavor !== 'darjeelingSteamed'
    );
    scene.add(tableRig.root);

    // Dark weathered charcoal stone tabletop shown ONLY under Chicken Pan Fried Momo (`momo`)
    const momoStoneTableGeo = new THREE.PlaneGeometry(18, 14);
    momoStoneTableGeo.rotateX(-Math.PI / 2);
    const momoStoneTableMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: momoPlateTexPack.stoneTableMap,
      normalMap: momoPlateTexPack.stoneTableNormalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: momoPlateTexPack.stoneTableRoughnessMap,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.36,
    });
    const momoStoneTableMesh = new THREE.Mesh(momoStoneTableGeo, momoStoneTableMat);
    momoStoneTableMesh.position.set(0, -1.164, 0);
    momoStoneTableMesh.receiveShadow = !isSoftwareGl;
    momoStoneTableMesh.visible = initialIsTable && initialFlavor === 'momo';
    scene.add(momoStoneTableMesh);

    // Dark painted plank wood tabletop shown ONLY under `darjeelingFried` & `darjeelingSteamed`
    const darjeelingPlankTable = createDarjeelingPlankTable(darjeelingTexPack, isSoftwareGl);
    darjeelingPlankTable.mesh.visible =
      initialIsTable &&
      (initialFlavor === 'darjeelingFried' || initialFlavor === 'darjeelingSteamed');
    scene.add(darjeelingPlankTable.mesh);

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

    // Interactive sculpted 3D White Hibiscus flowers for Campa Cola Can (alongside crystal ice cubes)
    const campaCanHibiscusStates: CampaCanHibiscusInstanceState[] =
      CAMPA_CAN_STUDIO_HIBISCUS_LAYOUT.map((cfg, i) => {
        const { group, blossomHead, hitTarget } = createWhiteHibiscusGroup(sharedBerryRes, i + 20);
        hitTarget.userData.studioHibiscusIndex = i;
        const isCampaCan = initialFlavor === 'campaColaCan';
        group.visible = isCampaCan;
        group.position.set(cfg.x, cfg.y, cfg.z);
        group.scale.setScalar(cfg.scale);
        (cfg.fg ? berriesFGGroup : berriesBGGroup).add(group);

        return {
          group,
          blossomHead,
          hitTarget,
          basePos: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
          targetOffset: new THREE.Vector2(0, 0),
          currentRepulsion: new THREE.Vector2(0, 0),
          spring: createHibiscusSpringState(i * 0.9),
          baseScale: cfg.scale,
          isForeground: cfg.fg,
          implodeProgress: isCampaCan ? 0 : 1,
          implodeScale: isCampaCan ? 1 : 0.08,
          index: i + BERRY_LAYOUT.length,
        };
      });

    const studioHibiscusHitTargets: THREE.Object3D[] = campaCanHibiscusStates.map(
      (h) => h.hitTarget
    );

    // Interactive sculpted 3D Coffea arabica (Coffee Flowers) for Sparkling Coffee
    const coffeeFlowerStates: CampaCanHibiscusInstanceState[] =
      COFFEE_STUDIO_FLOWER_LAYOUT.map((cfg, i) => {
        const { group, blossomHead, hitTarget } = createCoffeeFlowerGroup(sharedBerryRes, i + 40);
        hitTarget.userData.studioCoffeeFlowerIndex = i;
        // Botanicals are strictly scoped to the Campa Cola can; never spawn on coffee scene.
        group.visible = false;
        group.position.set(cfg.x, cfg.y, cfg.z);
        group.scale.setScalar(cfg.scale);
        (cfg.fg ? berriesFGGroup : berriesBGGroup).add(group);

        return {
          group,
          blossomHead,
          hitTarget,
          basePos: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
          targetOffset: new THREE.Vector2(0, 0),
          currentRepulsion: new THREE.Vector2(0, 0),
          spring: createHibiscusSpringState(i * 1.15),
          baseScale: cfg.scale,
          isForeground: cfg.fg,
          implodeProgress: 1,
          implodeScale: 0.08,
          index: i + BERRY_LAYOUT.length + CAMPA_CAN_STUDIO_HIBISCUS_LAYOUT.length,
        };
      });

    const studioCoffeeFlowerHitTargets: THREE.Object3D[] = coffeeFlowerStates.map(
      (cf) => cf.hitTarget
    );

    // Reusable pool of fluttering loose White Hibiscus petals emitted on click/tap bursts
    const loosePetalGroup = new THREE.Group();
    scene.add(loosePetalGroup);
    const loosePetals: LoosePetalParticle[] = Array.from({ length: 28 }, () => {
      const mesh = createLooseHibiscusPetalMesh(sharedBerryRes);
      loosePetalGroup.add(mesh);
      return {
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.5,
        baseScale: 0.42,
        active: false,
      };
    });
    let nextLoosePetalIdx = 0;
    const spawnPetalBurst = (worldOrigin: THREE.Vector3, count: number = 6) => {
      for (let k = 0; k < count; k++) {
        const p = loosePetals[nextLoosePetalIdx];
        nextLoosePetalIdx = (nextLoosePetalIdx + 1) % loosePetals.length;
        const ang = (k / count) * Math.PI * 2 + Math.random() * 0.7;
        const spd = 1.05 + Math.random() * 1.45;
        p.mesh.position.copy(worldOrigin);
        p.mesh.rotation.set(
          Math.random() * Math.PI,
          Math.random() * Math.PI,
          Math.random() * Math.PI
        );
        p.vel.set(Math.cos(ang) * spd, 0.95 + Math.random() * 1.15, (Math.random() - 0.5) * 1.1);
        p.rotVel.set(
          (Math.random() - 0.5) * 5.2,
          (Math.random() - 0.5) * 5.2,
          (Math.random() - 0.5) * 5.8
        );
        p.baseScale = 0.28 + Math.random() * 0.22;
        p.mesh.scale.setScalar(p.baseScale);
        p.mesh.visible = true;
        p.life = 0;
        p.maxLife = 1.25 + Math.random() * 0.55;
        p.active = true;
      }
    };

    // Reusable pool of narrow waxy white Coffee Flower petals emitted on click/tap bursts
    const looseCoffeePetals: LoosePetalParticle[] = Array.from({ length: 24 }, () => {
      const mesh = createLooseCoffeePetalMesh(sharedBerryRes);
      loosePetalGroup.add(mesh);
      return {
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.4,
        baseScale: 0.4,
        active: false,
      };
    });
    let nextLooseCoffeePetalIdx = 0;
    const spawnCoffeePetalBurst = (worldOrigin: THREE.Vector3, count: number = 6) => {
      for (let k = 0; k < count; k++) {
        const p = looseCoffeePetals[nextLooseCoffeePetalIdx];
        nextLooseCoffeePetalIdx = (nextLooseCoffeePetalIdx + 1) % looseCoffeePetals.length;
        const ang = (k / count) * Math.PI * 2 + Math.random() * 0.7;
        const spd = 1.1 + Math.random() * 1.4;
        p.mesh.position.copy(worldOrigin);
        p.mesh.rotation.set(
          Math.random() * Math.PI,
          Math.random() * Math.PI,
          Math.random() * Math.PI
        );
        p.vel.set(Math.cos(ang) * spd, 0.92 + Math.random() * 1.15, (Math.random() - 0.5) * 1.05);
        p.rotVel.set(
          (Math.random() - 0.5) * 5.6,
          (Math.random() - 0.5) * 5.6,
          (Math.random() - 0.5) * 6.0
        );
        p.baseScale = 0.28 + Math.random() * 0.2;
        p.mesh.scale.setScalar(p.baseScale);
        p.mesh.visible = true;
        p.life = 0;
        p.maxLife = 1.15 + Math.random() * 0.55;
        p.active = true;
      }
    };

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
    let lastDsCampaCanHibiscus = '';
    const syncCampaCanHibiscusDataset = (f: FlavorId) => {
      const nextVal = f === 'campaColaCan' ? 'active' : 'hidden';
      if (nextVal !== lastDsCampaCanHibiscus) {
        lastDsCampaCanHibiscus = nextVal;
        document.body.dataset.campaCanHibiscus = nextVal;
      }
    };
    let lastDsCoffeeFlower = '';
    const syncCoffeeFlowerDataset = (f: FlavorId) => {
      const nextVal = f === 'coffee' ? 'active' : 'hidden';
      if (nextVal !== lastDsCoffeeFlower) {
        lastDsCoffeeFlower = nextVal;
        document.body.dataset.coffeeFlower = nextVal;
      }
    };
    let hibiscusInteractionCount = 0;
    let hoveredStudioHibiscusIdx = -1;
    let hoveredTableHibiscusIdx = -1;
    let coffeeFlowerInteractionCount = 0;
    let hoveredStudioCoffeeFlowerIdx = -1;
    let hoveredTableCoffeeFlowerIdx = -1;
    let lastDsHovered = '';
    let lastDsCoffeeHovered = '';
    let canSpinKickAngle = 0;
    let canSpinKickVel = 0;
    const syncHoveredDataset = (isHovered: boolean, coffeeHovered: boolean = false) => {
      const val = isHovered ? 'true' : 'false';
      const cVal = coffeeHovered ? 'true' : 'false';
      if (val !== lastDsHovered) {
        lastDsHovered = val;
        document.body.dataset.hibiscusHovered = val;
      }
      if (cVal !== lastDsCoffeeHovered) {
        lastDsCoffeeHovered = cVal;
        document.body.dataset.coffeeFlowerHovered = cVal;
      }
      renderer.domElement.style.cursor = isHovered || coffeeHovered ? 'pointer' : '';
    };
    document.body.dataset.hibiscusInteractions = '0';
    document.body.dataset.coffeeFlowerInteractions = '0';
    syncBotanicalDataset();
    syncCampaCanHibiscusDataset(initialFlavor);
    syncCoffeeFlowerDataset(initialFlavor);
    syncHoveredDataset(false, false);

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

    let lastHoverRaycastMs = 0;
    const updateHibiscusHover = (clientX: number, clientY: number) => {
      const curFlavor = stateRef.current.flavor;
      if (
        (curFlavor !== 'campaColaCan' && curFlavor !== 'coffee') ||
        stateRef.current.isSwitching
      ) {
        hoveredStudioHibiscusIdx = -1;
        hoveredTableHibiscusIdx = -1;
        hoveredStudioCoffeeFlowerIdx = -1;
        hoveredTableCoffeeFlowerIdx = -1;
        syncHoveredDataset(false, false);
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      _ndcPointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _ndcPointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      _raycaster.setFromCamera(_ndcPointer, camera);

      const inTable = stateRef.current.tableBlend > 0.5;
      if (curFlavor === 'campaColaCan') {
        hoveredStudioCoffeeFlowerIdx = -1;
        hoveredTableCoffeeFlowerIdx = -1;
        if (isCampaVioletBloomEquipped() && campaStudio) {
          const studioTargets = campaStudio.getInteractiveHitTargets();
          const hits = _raycaster.intersectObjects(studioTargets, false);
          if (hits.length > 0) {
            const idx =
              typeof hits[0].object.userData.studioOrbitFlowerIndex === 'number'
                ? hits[0].object.userData.studioOrbitFlowerIndex
                : -1;
            campaStudio.setHoveredFlower(idx);
            hoveredStudioHibiscusIdx = idx;
            hoveredTableHibiscusIdx = -1;
            syncHoveredDataset(idx >= 0, false);
            wakeRender(1100);
          } else {
            const wasHovered = hoveredStudioHibiscusIdx !== -1;
            campaStudio.setHoveredFlower(-1);
            hoveredStudioHibiscusIdx = -1;
            hoveredTableHibiscusIdx = -1;
            syncHoveredDataset(false, false);
            if (wasHovered) wakeRender(800);
          }
          return;
        }
        const targets = inTable
          ? tableRig.getCampaCanHibiscusHitTargets()
          : studioHibiscusHitTargets.filter((_, idx) => campaCanHibiscusStates[idx].group.visible);
        const hits = _raycaster.intersectObjects(targets, false);

        if (hits.length > 0) {
          const hitObj = hits[0].object;
          if (inTable) {
            hoveredTableHibiscusIdx =
              typeof hitObj.userData.tableHibiscusIndex === 'number'
                ? hitObj.userData.tableHibiscusIndex
                : -1;
            hoveredStudioHibiscusIdx = -1;
          } else {
            hoveredStudioHibiscusIdx =
              typeof hitObj.userData.studioHibiscusIndex === 'number'
                ? hitObj.userData.studioHibiscusIndex
                : -1;
            hoveredTableHibiscusIdx = -1;
          }
          syncHoveredDataset(true, false);
          wakeRender(1100);
        } else {
          const wasHovered = hoveredStudioHibiscusIdx !== -1 || hoveredTableHibiscusIdx !== -1;
          hoveredStudioHibiscusIdx = -1;
          hoveredTableHibiscusIdx = -1;
          syncHoveredDataset(false, false);
          if (wasHovered) wakeRender(800);
        }
      } else {
        hoveredStudioHibiscusIdx = -1;
        hoveredTableHibiscusIdx = -1;
        const targets = inTable
          ? tableRig.getCoffeeFlowerHitTargets()
          : studioCoffeeFlowerHitTargets.filter((_, idx) => coffeeFlowerStates[idx].group.visible);
        const hits = _raycaster.intersectObjects(targets, false);

        if (hits.length > 0) {
          const hitObj = hits[0].object;
          if (inTable) {
            hoveredTableCoffeeFlowerIdx =
              typeof hitObj.userData.tableCoffeeFlowerIndex === 'number'
                ? hitObj.userData.tableCoffeeFlowerIndex
                : -1;
            hoveredStudioCoffeeFlowerIdx = -1;
          } else {
            hoveredStudioCoffeeFlowerIdx =
              typeof hitObj.userData.studioCoffeeFlowerIndex === 'number'
                ? hitObj.userData.studioCoffeeFlowerIndex
                : -1;
            hoveredTableCoffeeFlowerIdx = -1;
          }
          syncHoveredDataset(false, true);
          wakeRender(1100);
        } else {
          const wasHovered =
            hoveredStudioCoffeeFlowerIdx !== -1 || hoveredTableCoffeeFlowerIdx !== -1;
          hoveredStudioCoffeeFlowerIdx = -1;
          hoveredTableCoffeeFlowerIdx = -1;
          syncHoveredDataset(false, false);
          if (wasHovered) wakeRender(800);
        }
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.px = e.clientX;
      pointer.py = e.clientY;
      pointer.x = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      pointer.y = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      const nowMs = performance.now();
      if (nowMs - lastHoverRaycastMs > 45) {
        lastHoverRaycastMs = nowMs;
        updateHibiscusHover(e.clientX, e.clientY);
      }
      if (isNagpurSunriseEquipped() && nagpurCtrl) {
        nagpurCtrl.setPointerParallax(pointer.x * 2, -pointer.y * 2);
        nagpurCtrl.recordInput(false);
      }
      if (isOrchardStormEquipped() && orchardCtrl) {
        orchardCtrl.recordInput(false);
      }
      if (isRoastVortexEquipped() && roastCtrl) {
        roastCtrl.recordInput(false);
      }
      if (isMidnightCafeEquipped() && cafeCtrl) {
        cafeCtrl.recordInput(false);
      }
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    const handleDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (isNagpurSunriseEquipped() && nagpurCtrl) {
        nagpurCtrl.setDeviceTilt(e.beta, e.gamma);
        nagpurCtrl.recordInput(false);
      }
    };
    window.addEventListener('deviceorientation', handleDeviceOrientation, { passive: true });

    // Click / tap interactivity on White Hibiscus flowers and Campa Cola Can body (distinguished from drag)
    let downX = 0;
    let downY = 0;
    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      // Any tap on canvas immediately skips an active Holo Skin intro sequence
      if (blueSkinManager?.skipIntro()) {
        syncSkinDataset();
        wakeRender(400);
      }
      if (nagpurCtrl?.recordInput(true)) {
        wakeRender(1600);
      }
      if (orchardCtrl?.recordInput(true)) {
        wakeRender(2000);
      }
      if (roastCtrl?.recordInput(true)) {
        wakeRender(1600);
      }
      if (cafeCtrl?.recordInput(true)) {
        wakeRender(2400);
      }
      if (dumCtrl?.recordInput(true)) {
        wakeRender(2400);
      }
      if (bambooCtrl?.recordInput(true)) {
        wakeRender(2400);
      }
      if (dynastyCtrl?.recordInput(true)) {
        wakeRender(2400);
      }
      if (glacialCtrl?.skipIntro()) {
        wakeRender(2000);
      }
      if (emeraldCtrl?.skipIntro()) {
        wakeRender(2000);
      }
      if (momoCascadeCtrl?.skipIntro()) {
        wakeRender(2000);
      }
    };
    const handleIntroSkipKey = () => {
      if (blueSkinManager?.skipIntro()) {
        syncSkinDataset();
        wakeRender(400);
      }
      if (nagpurCtrl?.recordInput(true)) {
        wakeRender(1600);
      }
      if (orchardCtrl?.recordInput(true)) {
        wakeRender(2000);
      }
      if (roastCtrl?.recordInput(true)) {
        wakeRender(1600);
      }
      if (cafeCtrl?.recordInput(true)) {
        wakeRender(2400);
      }
      if (dumCtrl?.recordInput(true)) {
        wakeRender(2400);
      }
      if (bambooCtrl?.recordInput(true)) {
        wakeRender(2400);
      }
      if (dynastyCtrl?.recordInput(true)) {
        wakeRender(2400);
      }
      if (glacialCtrl?.skipIntro()) {
        wakeRender(2000);
      }
      if (emeraldCtrl?.skipIntro()) {
        wakeRender(2000);
      }
      if (momoCascadeCtrl?.skipIntro()) {
        wakeRender(2000);
      }
    };
    window.addEventListener('keydown', handleIntroSkipKey);
    const handlePointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const curFlavor = stateRef.current.flavor;
      if (curFlavor === CAMPA_ORANGE_FLAVOR_ID && !stateRef.current.isSwitching) {
        if (isNagpurSunriseEquipped() && nagpurCtrl) {
          const rect = renderer.domElement.getBoundingClientRect();
          _ndcPointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          _ndcPointer.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
          _raycaster.setFromCamera(_ndcPointer, camera);
          if (_raycaster.intersectObject(campaOrangeRig.root, true).length > 0) {
            nagpurCtrl.triggerCanTap();
            wakeRender(2400);
            return;
          }
        }
      }
      if (
        (curFlavor !== 'campaColaCan' && curFlavor !== 'coffee') ||
        stateRef.current.isSwitching
      )
        return;

      const rect = renderer.domElement.getBoundingClientRect();
      _ndcPointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _ndcPointer.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      _raycaster.setFromCamera(_ndcPointer, camera);

      const inTable = stateRef.current.tableBlend > 0.5;
      if (curFlavor === 'campaColaCan') {
        if (isCampaVioletBloomEquipped() && campaStudio) {
          const studioTargets = campaStudio.getInteractiveHitTargets();
          const studioHits = _raycaster.intersectObjects(studioTargets, false);
          if (studioHits.length > 0) {
            const idx = studioHits[0].object.userData.studioOrbitFlowerIndex as number;
            const origin = campaStudio.triggerFlowerImpulse(idx, 1.15);
            if (origin) spawnPetalBurst(origin, 6);
            hibiscusInteractionCount += 1;
            document.body.dataset.hibiscusInteractions = String(hibiscusInteractionCount);
            wakeRender(2200);
            return;
          }
          const canHits = _raycaster.intersectObject(campaColaCanRig.root, true);
          if (canHits.length > 0) {
            canSpinKickVel += 14;
            const origins = campaStudio.triggerAllFlowersImpulse(1.0);
            origins.forEach((origin) => spawnPetalBurst(origin, 3));
            hibiscusInteractionCount += 1;
            document.body.dataset.hibiscusInteractions = String(hibiscusInteractionCount);
            wakeRender(2400);
          }
          return;
        }
        const hibiscusTargets = inTable
          ? tableRig.getCampaCanHibiscusHitTargets()
          : studioHibiscusHitTargets.filter((_, idx) => campaCanHibiscusStates[idx].group.visible);
        const hibiscusHits = _raycaster.intersectObjects(hibiscusTargets, false);

        if (hibiscusHits.length > 0) {
          const hitObj = hibiscusHits[0].object;
          if (inTable) {
            const idx = hitObj.userData.tableHibiscusIndex as number;
            const origins = tableRig.triggerTableHibiscusImpulse(idx, 3.0);
            origins.forEach((origin) => spawnPetalBurst(origin, 6));
          } else {
            const idx = hitObj.userData.studioHibiscusIndex as number;
            const h = campaCanHibiscusStates[idx];
            if (h) {
              const len = Math.hypot(h.basePos.x, h.basePos.y) || 1;
              triggerHibiscusBloomImpulse(
                h.spring,
                (h.basePos.x / len) * 2.8,
                (h.basePos.y / len) * 2.1 + 0.9,
                0.4,
                10.2,
                4.8
              );
              h.group.getWorldPosition(_burstOrigin);
              spawnPetalBurst(_burstOrigin, 6);
            }
          }
          hibiscusInteractionCount += 1;
          document.body.dataset.hibiscusInteractions = String(hibiscusInteractionCount);
          wakeRender(2200);
          return;
        }

        // Clicking the Campa Cola Can itself triggers a playful spin kick & ripples ALL hibiscus flowers outward!
        const canHits = _raycaster.intersectObject(campaColaCanRig.root, true);
        if (canHits.length > 0) {
          canSpinKickVel += 14;
          if (inTable) {
            const origins = tableRig.triggerTableHibiscusImpulse(undefined, 2.8);
            origins.slice(0, 4).forEach((origin) => spawnPetalBurst(origin, 3));
          } else {
            campaCanHibiscusStates.forEach((h, idx) => {
              if (!h.group.visible) return;
              const len = Math.hypot(h.basePos.x, h.basePos.y) || 1;
              triggerHibiscusBloomImpulse(
                h.spring,
                (h.basePos.x / len) * 3.1,
                (h.basePos.y / len) * 2.0 + 0.65,
                0.3,
                6.5 + (idx % 3) * 1.4,
                3.4
              );
              if (idx < 4) {
                h.group.getWorldPosition(_burstOrigin);
                spawnPetalBurst(_burstOrigin, 3);
              }
            });
          }
          hibiscusInteractionCount += 1;
          document.body.dataset.hibiscusInteractions = String(hibiscusInteractionCount);
          wakeRender(2400);
        }
        return;
      }

      // Sparkling Coffee: interactive Coffee Flowers + Sparkling Coffee Can spin & ripple
      const cfTargets = inTable
        ? tableRig.getCoffeeFlowerHitTargets()
        : studioCoffeeFlowerHitTargets.filter((_, idx) => coffeeFlowerStates[idx].group.visible);
      const cfHits = _raycaster.intersectObjects(cfTargets, false);

      if (cfHits.length > 0) {
        const hitObj = cfHits[0].object;
        if (inTable) {
          const idx = hitObj.userData.tableCoffeeFlowerIndex as number;
          const origins = tableRig.triggerTableCoffeeFlowerImpulse(idx, 3.0);
          origins.forEach((origin) => spawnCoffeePetalBurst(origin, 6));
        } else {
          const idx = hitObj.userData.studioCoffeeFlowerIndex as number;
          const cf = coffeeFlowerStates[idx];
          if (cf) {
            const len = Math.hypot(cf.basePos.x, cf.basePos.y) || 1;
            triggerHibiscusBloomImpulse(
              cf.spring,
              (cf.basePos.x / len) * 2.8,
              (cf.basePos.y / len) * 2.1 + 0.9,
              0.4,
              10.2,
              4.8
            );
            cf.group.getWorldPosition(_burstOrigin);
            spawnCoffeePetalBurst(_burstOrigin, 6);
          }
        }
        coffeeFlowerInteractionCount += 1;
        document.body.dataset.coffeeFlowerInteractions = String(coffeeFlowerInteractionCount);
        wakeRender(2200);
        return;
      }

      const coffeeCanHits = _raycaster.intersectObject(coffeeCanRig.root, true);
      if (coffeeCanHits.length > 0) {
        canSpinKickVel += 14;
        if (inTable) {
          const origins = tableRig.triggerTableCoffeeFlowerImpulse(undefined, 2.8);
          origins.slice(0, 4).forEach((origin) => spawnCoffeePetalBurst(origin, 3));
        } else {
          coffeeFlowerStates.forEach((cf, idx) => {
            if (!cf.group.visible) return;
            const len = Math.hypot(cf.basePos.x, cf.basePos.y) || 1;
            triggerHibiscusBloomImpulse(
              cf.spring,
              (cf.basePos.x / len) * 3.1,
              (cf.basePos.y / len) * 2.0 + 0.65,
              0.3,
              6.5 + (idx % 3) * 1.4,
              3.4
            );
            if (idx < 4) {
              cf.group.getWorldPosition(_burstOrigin);
              spawnCoffeePetalBurst(_burstOrigin, 3);
            }
          });
        }
        coffeeFlowerInteractionCount += 1;
        document.body.dataset.coffeeFlowerInteractions = String(coffeeFlowerInteractionCount);
        wakeRender(2400);
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    let viewW = width;
    let viewH = height;

    const updateRoastCanAnchor = () => {
      const ref = roastCanAnchorRefRef.current;
      if (!ref) return;
      coffeeCanRig.root.updateWorldMatrix(true, false);
      _roastCenterVec.set(0, 0.05, 0).applyMatrix4(coffeeCanRig.root.matrixWorld).project(camera);
      _roastTopVec.set(0, 1.4, 0).applyMatrix4(coffeeCanRig.root.matrixWorld).project(camera);
      _roastRimEdgeVec
        .set(0.462, 1.4, 0)
        .applyMatrix4(coffeeCanRig.root.matrixWorld)
        .project(camera);

      const centerX = ((_roastCenterVec.x + 1) * 0.5) * viewW;
      const centerY = ((-_roastCenterVec.y + 1) * 0.5) * viewH;
      const topX = ((_roastTopVec.x + 1) * 0.5) * viewW;
      const topY = ((-_roastTopVec.y + 1) * 0.5) * viewH;
      const rimEdgeX = ((_roastRimEdgeVec.x + 1) * 0.5) * viewW;
      const rimEdgeY = ((-_roastRimEdgeVec.y + 1) * 0.5) * viewH;
      const rimRadiusPx = Math.max(18, Math.hypot(rimEdgeX - topX, rimEdgeY - topY));
      const tiltAngleRad = Math.atan2(topX - centerX, -(topY - centerY));

      ref.current = {
        centerX,
        centerY,
        topX,
        topY,
        rimRadiusPx,
        tiltAngleRad,
      };
    };

    const handleResize = () => {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      viewW = Math.max(1, Math.round(rect.width) || container.clientWidth || window.innerWidth);
      viewH = Math.max(1, Math.round(rect.height) || container.clientHeight || window.innerHeight);
      const asp = viewW / Math.max(1, viewH);
      camera.aspect = asp;
      bgUniforms.uAspect.value = asp;
      if (
        !dumCtrl?.isIntroActive() &&
        !bambooCtrl?.isIntroActive() &&
        !dynastyCtrl?.isIntroActive() &&
        !orchardCtrl?.isIntroActive() &&
        !glacialCtrl?.isIntroActive() &&
        !emeraldCtrl?.isIntroActive() &&
        !momoCascadeCtrl?.isIntroActive()
      ) {
        camera.position.z = getCamZ(asp, stateRef.current.tableView);
      }
      camera.updateProjectionMatrix();
      const safeDpr = applyResolutionAndQuality(viewW, viewH);
      campaStudio?.resize(viewW, viewH, safeDpr);
      nagpurCtrl?.resize(viewW, viewH, safeDpr);
      orchardCtrl?.resize(viewW, viewH, safeDpr);
      cafeCtrl?.resize(viewW, viewH, safeDpr);
      dumCtrl?.resize(viewW, viewH, safeDpr);
      bambooCtrl?.resize(viewW, viewH, safeDpr);
      dynastyCtrl?.resize(viewW, viewH, safeDpr);
      glacialCtrl?.resize(viewW, viewH, safeDpr);
      emeraldCtrl?.resize(viewW, viewH, safeDpr);
      momoCascadeCtrl?.resize(viewW, viewH, safeDpr);
      if (
        !dumCtrl?.isIntroActive() &&
        !bambooCtrl?.isIntroActive() &&
        !dynastyCtrl?.isIntroActive() &&
        !orchardCtrl?.isIntroActive() &&
        !glacialCtrl?.isIntroActive() &&
        !emeraldCtrl?.isIntroActive() &&
        !momoCascadeCtrl?.isIntroActive()
      ) {
        controls.update();
      }
      updateRoastCanAnchor();
      if (isSoftwareGl) {
        renderer.render(scene, camera);
      }
      wakeRender(350);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => handleResize()) : null;
    resizeObserver?.observe(container);

    // Off-screen stage & tab-visibility pause + safe dt clamp on resume
    let isStageVisible = true;
    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const nextVis = entries.some((entry) => entry.isIntersecting);
              if (nextVis && !isStageVisible) {
                lastTime = performance.now();
                wakeRender(500);
              }
              isStageVisible = nextVis;
              nagpurCtrl?.setPaused(document.hidden || !isStageVisible);
              orchardCtrl?.setPaused(document.hidden || !isStageVisible);
              roastCtrl?.setPaused(document.hidden || !isStageVisible);
              cafeCtrl?.setPaused(document.hidden || !isStageVisible);
              dumCtrl?.setPaused(document.hidden || !isStageVisible);
              bambooCtrl?.setPaused(document.hidden || !isStageVisible);
              dynastyCtrl?.setPaused(document.hidden || !isStageVisible);
              glacialCtrl?.setPaused(document.hidden || !isStageVisible);
              emeraldCtrl?.setPaused(document.hidden || !isStageVisible);
              momoCascadeCtrl?.setPaused(document.hidden || !isStageVisible);
            },
            { threshold: 0.01 }
          )
        : null;
    intersectionObserver?.observe(container);

    const handleVisibilityChange = () => {
      nagpurCtrl?.setPaused(document.hidden || !isStageVisible);
      orchardCtrl?.setPaused(document.hidden || !isStageVisible);
      roastCtrl?.setPaused(document.hidden || !isStageVisible);
      cafeCtrl?.setPaused(document.hidden || !isStageVisible);
      dumCtrl?.setPaused(document.hidden || !isStageVisible);
      bambooCtrl?.setPaused(document.hidden || !isStageVisible);
      dynastyCtrl?.setPaused(document.hidden || !isStageVisible);
      glacialCtrl?.setPaused(document.hidden || !isStageVisible);
      emeraldCtrl?.setPaused(document.hidden || !isStageVisible);
      momoCascadeCtrl?.setPaused(document.hidden || !isStageVisible);
      if (!document.hidden) {
        lastTime = performance.now();
        wakeRender(500);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // WebGL context loss & restoration safety
    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    const handleContextRestored = () => {
      blueSkinManager?.handleContextRestored({
        reduceEffects: stateRef.current.reduceEffects,
        isCompactViewport: (typeof window !== 'undefined' ? window.innerWidth : viewW) < 768,
      });
      campaStudio?.handleContextRestored();
      nagpurCtrl?.handleContextRestored();
      orchardCtrl?.handleContextRestored();
      roastCtrl?.handleContextRestored();
      cafeCtrl?.handleContextRestored();
      dumCtrl?.handleContextRestored();
      bambooCtrl?.handleContextRestored();
      dynastyCtrl?.handleContextRestored();
      glacialCtrl?.handleContextRestored();
      emeraldCtrl?.handleContextRestored();
      momoCascadeCtrl?.handleContextRestored();
      portraitsGenerated = false;
      ensurePortraits();
      lastTime = performance.now();
      wakeRender(800);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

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
        'bengali-theme',
        'momos-theme',
        'momo-theme',
        'darjeelingFried-theme',
        'darjeelingSteamed-theme',
        'spirit-theme'
      );
      if (nextFlavor === 'blue') body.classList.add('blue-theme');
      else if (nextFlavor === 'biriyani') body.classList.add('biriyani-theme');
      else if (nextFlavor === 'campa') body.classList.add('campa-theme');
      else if (nextFlavor === 'campaLemon') body.classList.add('campaLemon-theme');
      else if (nextFlavor === 'campaColaCan') body.classList.add('campaColaCan-theme');
      else if (nextFlavor === 'campaOrange') body.classList.add('campaOrange-theme');
      else if (nextFlavor === 'coffee') body.classList.add('coffee-theme');
      else if (nextFlavor === 'bengali') body.classList.add('bengali-theme');
      else if (nextFlavor === 'momos') body.classList.add('momos-theme');
      else if (nextFlavor === 'momo') body.classList.add('momo-theme');
      else if (nextFlavor === 'darjeelingFried') body.classList.add('darjeelingFried-theme');
      else if (nextFlavor === 'darjeelingSteamed') body.classList.add('darjeelingSteamed-theme');
      else if (nextFlavor === 'spirit') body.classList.add('spirit-theme');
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
      campaCanHibiscusStates.forEach((h) => {
        const active = resolvedFlavor === 'campaColaCan';
        h.group.visible = active;
        h.implodeProgress = active ? 0 : 1;
        h.implodeScale = active ? 1 : 0.08;
        h.targetOffset.set(0, 0);
        h.currentRepulsion.set(0, 0);
      });
      coffeeFlowerStates.forEach((cf) => {
        // Botanicals are strictly scoped to the Campa Cola can.
        cf.group.visible = false;
        cf.implodeProgress = 1;
        cf.implodeScale = 0.08;
        cf.targetOffset.set(0, 0);
        cf.currentRepulsion.set(0, 0);
      });
      syncCampaCanHibiscusDataset(resolvedFlavor);
      syncCoffeeFlowerDataset(resolvedFlavor);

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

      if (
        nextFlavor === CAMPA_COLA_CAN_FLAVOR_ID &&
        stateRef.current.activeSkins[CAMPA_COLA_CAN_FLAVOR_ID] === CAMPA_VIOLET_BLOOM_SKIN_ID
      ) {
        ensureCampaStudio();
      }
      if (
        nextFlavor === CAMPA_COLA_CAN_FLAVOR_ID &&
        stateRef.current.activeSkins[CAMPA_COLA_CAN_FLAVOR_ID] === GLACIAL_SHATTER_SKIN_ID
      ) {
        ensureGlacial();
      }
      if (
        nextFlavor === CAMPA_COLA_CAN_FLAVOR_ID &&
        stateRef.current.activeSkins[CAMPA_COLA_CAN_FLAVOR_ID] === EMERALD_SOVEREIGN_SKIN_ID
      ) {
        ensureEmerald();
      }
      if (
        nextFlavor === CAMPA_ORANGE_FLAVOR_ID &&
        stateRef.current.activeSkins[CAMPA_ORANGE_FLAVOR_ID] === NAGPUR_SUNRISE_SKIN_ID
      ) {
        ensureNagpur();
      }
      if (
        nextFlavor === CAMPA_ORANGE_FLAVOR_ID &&
        stateRef.current.activeSkins[CAMPA_ORANGE_FLAVOR_ID] === ORCHARD_STORM_SKIN_ID
      ) {
        ensureOrchard();
      }
      if (
        nextFlavor === BIRIYANI_FLAVOR_ID &&
        stateRef.current.activeSkins[BIRIYANI_FLAVOR_ID] === DUM_REVEAL_SKIN_ID
      ) {
        ensureDum();
      }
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
        campaCanHibiscusStates.forEach((h) => {
          const active = nextFlavor === 'campaColaCan';
          h.group.visible = active;
          h.implodeProgress = active ? 0 : 1;
          h.implodeScale = active ? 1 : 0.08;
          h.targetOffset.set(0, 0);
          h.currentRepulsion.set(0, 0);
        });
        coffeeFlowerStates.forEach((cf) => {
          cf.group.visible = false;
          cf.implodeProgress = 1;
          cf.implodeScale = 0.08;
          cf.targetOffset.set(0, 0);
          cf.currentRepulsion.set(0, 0);
        });
        syncCampaCanHibiscusDataset(nextFlavor);
        syncCoffeeFlowerDataset(nextFlavor);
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

      syncCampaCanHibiscusDataset(nextFlavor);
      syncCoffeeFlowerDataset(nextFlavor);
      if (prevFlavor === 'campaColaCan' || nextFlavor === 'campaColaCan') {
        hoveredStudioHibiscusIdx = -1;
        hoveredTableHibiscusIdx = -1;
        syncHoveredDataset(false, hoveredStudioCoffeeFlowerIdx !== -1 || hoveredTableCoffeeFlowerIdx !== -1);
        campaCanHibiscusStates.forEach((h) => {
          const nextOffX = (Math.random() - 0.5) * 0.55;
          const nextOffY = (Math.random() - 0.5) * 0.55;
          const htl = gsap.timeline();
          if (nextFlavor === 'campaColaCan') {
            h.implodeProgress = 1;
            h.implodeScale = 0.08;
            h.group.visible = false;
            htl.to(h, { duration: 0.5 }).to(h, {
              implodeProgress: 0,
              implodeScale: 1,
              duration: 0.78,
              ease: 'back.out(1.6)',
              onStart: () => {
                h.group.visible = true;
                h.targetOffset.set(nextOffX, nextOffY);
                triggerHibiscusBloomImpulse(h.spring, 0, 0.8, 0, 5.5, 2.2);
              },
              onComplete: () => {
                h.currentRepulsion.set(0, 0);
              },
            });
          } else {
            htl.to(h, {
              implodeProgress: 1,
              implodeScale: 0.08,
              duration: 0.36,
              ease: 'power2.in',
              onComplete: () => {
                h.group.visible = false;
              },
            });
          }
          activeBerryTls.push(htl);
        });
      }
      if (prevFlavor === 'coffee' || nextFlavor === 'coffee') {
        hoveredStudioCoffeeFlowerIdx = -1;
        hoveredTableCoffeeFlowerIdx = -1;
        syncHoveredDataset(hoveredStudioHibiscusIdx !== -1 || hoveredTableHibiscusIdx !== -1, false);
        coffeeFlowerStates.forEach((cf) => {
          cf.group.visible = false;
          cf.implodeProgress = 1;
          cf.implodeScale = 0.08;
          cf.targetOffset.set(0, 0);
          cf.currentRepulsion.set(0, 0);
        });
      }
    };

    const transitionCameraMode = (
      isTable: boolean,
      duration: number = 0.85,
      isExploded: boolean = stateRef.current.exploded
    ) => {
      const asp = viewW / Math.max(1, viewH);
      const isMomoView = stateRef.current.flavor === 'momo';
      const isDarjeelingView =
        stateRef.current.flavor === 'darjeelingFried' ||
        stateRef.current.flavor === 'darjeelingSteamed';
      const isSpiritView = stateRef.current.flavor === 'spirit';
      const isNarrowViewport = viewW < 768;
      const nextPos = isMomoView
        ? isTable
          ? new THREE.Vector3(0.14, 4.45, 4.42)
          : new THREE.Vector3(0.14, 3.65, 4.25)
        : isDarjeelingView
        ? isTable
          ? new THREE.Vector3(0.16, 4.12, 4.02)
          : new THREE.Vector3(0.16, 3.45, 3.92)
        : isSpiritView
        ? isTable
          ? new THREE.Vector3(0.24, 0.72, isNarrowViewport ? 12.8 : 10.6)
          : new THREE.Vector3(0.24, 0.36, isNarrowViewport ? 12.6 : 10.4)
        : getCamPos(asp, isTable);
      const nextTarget = isMomoView
        ? isTable
          ? new THREE.Vector3(0.0, -1.32, 0.14)
          : new THREE.Vector3(0.0, -0.68, 0.06)
        : isDarjeelingView
        ? isTable
          ? new THREE.Vector3(0.0, -1.24, 0.10)
          : new THREE.Vector3(0.0, -0.58, 0.05)
        : isSpiritView
        ? isTable
          ? new THREE.Vector3(-0.12, -1.26, -0.05)
          : new THREE.Vector3(-0.12, -1.10, -0.05)
        : getCamTarget(isTable);
      if (isExploded) {
        nextPos.z += isSpiritView ? 1.55 : isTable ? 1.15 : 0.9;
        nextPos.y += isSpiritView ? 0.24 : 0.14;
        nextTarget.y += isSpiritView ? 0.32 : 0.24;
      }
      controls.minPolarAngle =
        isMomoView || isDarjeelingView
          ? Math.PI * 0.14
          : isSpiritView
          ? isTable
            ? Math.PI * 0.22
            : Math.PI * 0.26
          : isTable
          ? Math.PI * 0.22
          : Math.PI * 0.28;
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
        fov:
          isMomoView || isDarjeelingView
            ? 30
            : isSpiritView
            ? isTable
              ? isNarrowViewport
                ? 37
                : 35
              : isNarrowViewport
              ? 36
              : 33
            : isTable
            ? 36
            : 32,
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
    let wasSakuraHeroActive = false;
    let starSkyElapsedSec = -1;
    let starSkySimTime = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const pollStartedMs = performance.now();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          softwareRunning = false;
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED && performance.now() - pollStartedMs < 400) {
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
      setSpiritOptions: (nextSpirit: SpiritId, nextIce: number, nextMuted: boolean) => {
        spiritRig.setOptions(nextSpirit, nextIce, nextMuted);
        wakeRender(2400);
      },
      resetCamera: () => {
        resetCamera();
        wakeRender(1100);
      },
      wakeRender,
      pulseActiveSkin: (anim: 'cartPulse' | 'selectPulse') => {
        blueSkinManager?.triggerPulse(anim);
        if (stateRef.current.flavor === MOMO_FLAVOR_ID && momoTierSkinHandle) {
          triggerMomoTierAnim(anim, anim === 'cartPulse' ? 0.4 : 0.45);
        }
        wakeRender(1100);
      },
      applyQualityMode: () => {
        dynResState.renderScale = 1.0;
        dynResState.stepDownLevel = 0;
        dynResState.overBudgetFrames = 0;
        dynResState.underBudgetFrames = 0;
        const safeDpr = applyResolutionAndQuality(viewW, viewH);
        campaStudio?.resize(viewW, viewH, safeDpr);
        nagpurCtrl?.resize(viewW, viewH, safeDpr);
        orchardCtrl?.resize(viewW, viewH, safeDpr);
        cafeCtrl?.resize(viewW, viewH, safeDpr);
        dumCtrl?.resize(viewW, viewH, safeDpr);
        bambooCtrl?.resize(viewW, viewH, safeDpr);
        dynastyCtrl?.resize(viewW, viewH, safeDpr);
        glacialCtrl?.resize(viewW, viewH, safeDpr);
        emeraldCtrl?.resize(viewW, viewH, safeDpr);
        momoCascadeCtrl?.resize(viewW, viewH, safeDpr);
        wakeRender(600);
      },
    };

    const handleControlsChange = () => wakeRender(400);
    if (isSoftwareGl) {
      controls.addEventListener('change', handleControlsChange);
      window.addEventListener('resize', handleControlsChange);
    }

    function tick() {
      if (disposed) return;

      const pageHidden = typeof document !== 'undefined' && document.hidden;
      if (pageHidden || !isStageVisible) {
        lastTime = performance.now();
        if (!isSoftwareGl) {
          frameId = requestAnimationFrame(tick);
        } else {
          softwareRunning = false;
        }
        return;
      }

      const now = performance.now();
      const rawDtSec = Math.min(0.25, Math.max(0, (now - lastTime) / 1000));
      const dt = Math.min(0.05, rawDtSec);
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
      // Smooth decaying spin kick when clicking/tapping the Campa Cola Can
      canSpinKickVel = expDamp(canSpinKickVel, 0, 3.8, dt);
      canSpinKickAngle += canSpinKickVel * dt;
      campaColaCanRig.root.rotation.y =
        activeHero === 'campaColaCan' ? tilt.yawRad + canSpinKickAngle : 0;
      campaColaCanRig.root.rotation.x = activeHero === 'campaColaCan' ? tilt.pitchRad : 0;
      const nagpurWobble = nagpurCtrl?.getCanWobble() ?? { rotX: 0, rotZ: 0 };
      campaOrangeRig.root.rotation.y = activeHero === 'campaOrange' ? tilt.yawRad : 0;
      campaOrangeRig.root.rotation.x =
        activeHero === 'campaOrange' ? tilt.pitchRad + nagpurWobble.rotX : 0;
      campaOrangeRig.root.rotation.z =
        activeHero === 'campaOrange' ? nagpurWobble.rotZ : 0;
      const roastShake = roastCtrl?.getCanShake() ?? { rotZ: 0, posY: 0 };
      coffeeCanRig.root.rotation.y =
        activeHero === 'coffee' ? tilt.yawRad + canSpinKickAngle : 0;
      coffeeCanRig.root.rotation.x = activeHero === 'coffee' ? tilt.pitchRad : 0;
      coffeeCanRig.root.rotation.z = activeHero === 'coffee' ? roastShake.rotZ : 0;
      coffeeCanRig.root.position.y = activeHero === 'coffee' ? roastShake.posY : 0;
      biriyaniRig.root.rotation.y = activeHero === 'biriyani' ? tilt.yawRad : 0;
      biriyaniRig.root.rotation.x = activeHero === 'biriyani' ? tilt.pitchRad : 0;
      biriyaniRig.setTableModeAmount(st.tableBlend);
      bengaliRig.root.rotation.y = activeHero === 'bengali' ? tilt.yawRad : 0;
      bengaliRig.root.rotation.x = activeHero === 'bengali' ? tilt.pitchRad : 0;
      bengaliRig.setTableModeAmount(st.tableBlend);
      // Tilt base Veg Steamed Momos steamer toward the camera in studio showcase so it matches the elevated 3/4 photo!
      momosRig.root.rotation.y = activeHero === 'momos' ? tilt.yawRad : 0;
      momosRig.root.rotation.x =
        (activeHero === 'momos' ? tilt.pitchRad : 0) + THREE.MathUtils.lerp(0.66, 0.0, st.tableBlend);
      momosRig.setTableModeAmount(st.tableBlend);
      momoRig.root.rotation.y = activeHero === 'momo' ? tilt.yawRad : 0;
      momoRig.root.rotation.x =
        (activeHero === 'momo' ? tilt.pitchRad * 0.4 : 0) + THREE.MathUtils.lerp(0.18, 0.0, st.tableBlend);
      momoRig.setTableModeAmount(st.tableBlend);
      darjeelingFriedRig.root.rotation.y = activeHero === 'darjeelingFried' ? tilt.yawRad : 0;
      darjeelingFriedRig.root.rotation.x =
        (activeHero === 'darjeelingFried' ? tilt.pitchRad * 0.35 : 0) +
        THREE.MathUtils.lerp(0.16, 0.0, st.tableBlend);
      darjeelingFriedRig.setTableModeAmount(st.tableBlend);
      darjeelingSteamedRig.root.rotation.y = activeHero === 'darjeelingSteamed' ? tilt.yawRad : 0;
      darjeelingSteamedRig.root.rotation.x =
        (activeHero === 'darjeelingSteamed' ? tilt.pitchRad * 0.35 : 0) +
        THREE.MathUtils.lerp(0.16, 0.0, st.tableBlend);
      darjeelingSteamedRig.setTableModeAmount(st.tableBlend);
      spiritRig.root.rotation.y =
        activeHero === 'spirit' ? tilt.yawRad * 0.45 * studioWeight : 0;
      spiritRig.root.rotation.x =
        activeHero === 'spirit' ? tilt.pitchRad * 0.25 * studioWeight : 0;
      spiritRig.setTableModeAmount(st.tableBlend);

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
      momosRig.setExplodedAmount(activeHero === 'momos' ? st.explodedValue : 0);
      momoRig.setExplodedAmount(activeHero === 'momo' ? st.explodedValue : 0);
      darjeelingFriedRig.setExplodedAmount(
        activeHero === 'darjeelingFried' ? st.explodedValue : 0
      );
      darjeelingSteamedRig.setExplodedAmount(
        activeHero === 'darjeelingSteamed' ? st.explodedValue : 0
      );
      spiritRig.setExplodedAmount(activeHero === 'spirit' ? st.explodedValue : 0);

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

      // Update lazy-loaded modular Holo Skins layer strictly when Zero Lime (`blue`) is the active item
      const isZeroLimeHero = activeHero === ZERO_LIME_FLAVOR_ID;
      const targetBlueSkin =
        (st.viewMode === 'showcase' || st.viewMode === 'story') && isZeroLimeHero
          ? (st.activeSkins.blue ?? null)
          : null;
      if (targetBlueSkin && !blueSkinManager) {
        ensureSkinManager();
      }
      if (isZeroLimeHero) {
        ensurePortraits();
      }
      if (blueSkinManager) {
        blueSkinManager.equip(targetBlueSkin, {
          reduceEffects: st.reduceEffects || isReducedMotion || !isZeroLimeHero,
          isCompactViewport: viewportWidthForBotanical < 768,
          playIntro: isZeroLimeHero,
        });
        if (isZeroLimeHero || blueSkinManager.getStatus().liveHandles > 0) {
          blueSkinManager.update({
            dt,
            elapsedSec: elapsed,
            explodedAmount: isZeroLimeHero ? st.explodedValue : 0,
            reduceEffects: st.reduceEffects || isReducedMotion || !isZeroLimeHero,
            isCompactViewport: viewportWidthForBotanical < 768,
            canYawRad: blueCanRig.root.rotation.y,
            pageHidden,
            stageVisible: isStageVisible,
            stepDownFloor: dynResState.stepDownLevel,
          });
        }
        syncSkinDataset();
        if (import.meta.env.DEV && onSkinPerfUpdateRef.current && now - lastPerfEmitMs > 250) {
          if (isZeroLimeHero) {
            lastPerfEmitMs = now;
            onSkinPerfUpdateRef.current(blueSkinManager.getPerfSnapshot());
          } else if (activeHero !== COFFEE_FLAVOR_ID) {
            lastPerfEmitMs = now;
            onSkinPerfUpdateRef.current(null);
          }
        }
      }

      // Opening Starry Night Sky lifecycle (0.6s fade in -> 4.0s hold -> 1.6s fade out)
      const sakuraHeroActive =
        activeHero === ZERO_LIME_FLAVOR_ID &&
        targetBlueSkin === 'zero-lime-sakura-bonsai' &&
        st.viewMode === 'showcase';
      if (sakuraHeroActive && !wasSakuraHeroActive) {
        starSkyElapsedSec = 0;
        starSkySimTime = 0;
        wakeRender(Math.ceil(STAR_SKY_TIMING.totalSec * 1000) + 400);
      } else if (!sakuraHeroActive && wasSakuraHeroActive) {
        starSkyElapsedSec = -1;
      }
      wasSakuraHeroActive = sakuraHeroActive;

      const starReduce = st.reduceEffects || isReducedMotion;
      let starSkyAlpha = 0;
      if (sakuraHeroActive && starSkyElapsedSec >= 0) {
        if (!st.overlayOpen) {
          starSkyElapsedSec += rawDtSec;
          if (!starReduce) starSkySimTime += rawDtSec;
        }
        starSkyAlpha = st.overlayOpen
          ? 0
          : evaluateStarSkyAlpha(starSkyElapsedSec, starReduce);
        if (starSkyElapsedSec >= STAR_SKY_TIMING.totalSec) {
          starSkyElapsedSec = -1;
          starSkyAlpha = 0;
        }
      }
      bgUniforms.uStarSkyAlpha.value = starSkyAlpha;
      bgUniforms.uStarTime.value = starSkySimTime;
      bgUniforms.uStarReduceEffects.value = starReduce ? 1.0 : 0.0;
      document.body.dataset.starSkyAlpha = starSkyAlpha.toFixed(2);

      if (itemPivots.biriyani.visible) {
        biriyaniRig.updateSteam(elapsed);
      }
      if (itemPivots.bengali.visible) {
        bengaliRig.updateSteam(elapsed);
      }
      if (itemPivots.momos.visible) {
        momosRig.updateSteam(elapsed);
      }
      if (itemPivots.momo.visible && !isMomoCascadeEquipped()) {
        momoRig.updateSteam(elapsed, camera.quaternion);
      }
      if (itemPivots.darjeelingFried.visible) {
        darjeelingFriedRig.updateSteam(elapsed, camera.quaternion);
      }
      if (itemPivots.darjeelingSteamed.visible) {
        darjeelingSteamedRig.updateSteam(elapsed, camera.quaternion);
      }
      if (itemPivots.spirit.visible) {
        spiritRig.update(elapsed, isSoftwareGl ? rawDtSec : dt);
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
        if (starSkyAlpha > 0.01) {
          _targetFogColor.setHex(0x28133a);
          scene.fog.color.lerpColors(fogColors.fog, _targetFogColor, starSkyAlpha);
        } else {
          scene.fog.color.lerp(fogColors.fog, 1 - Math.exp(-3 * dt));
        }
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
        (st.flavor === 'momos' ||
        st.flavor === 'momo' ||
        st.flavor === 'darjeelingFried' ||
        st.flavor === 'darjeelingSteamed' ||
        st.flavor === 'spirit'
          ? 0.0
          : st.flavor === 'biriyani' || st.flavor === 'bengali' || st.flavor === 'coffee'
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

      syncCampaCanHibiscusDataset(st.flavor);
      syncCoffeeFlowerDataset(st.flavor);

      // Update swirling detached White Hibiscus petal burst pool
      let anyActivePetals = false;
      for (let i = 0; i < loosePetals.length; i++) {
        const p = loosePetals[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        anyActivePetals = true;
        const frac = p.life / p.maxLife;
        p.vel.y -= 1.55 * dt; // Gentle petal drift gravity
        p.vel.x += Math.sin(elapsed * 4.2 + i) * 0.85 * dt;
        p.vel.multiplyScalar(Math.exp(-1.1 * dt));
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;
        const sc = p.baseScale * (frac < 0.14 ? frac / 0.14 : Math.max(0.01, 1 - (frac - 0.14) / 0.86));
        p.mesh.scale.setScalar(sc);
      }

      // Update fluttering detached Coffee Flower petal burst pool
      for (let i = 0; i < looseCoffeePetals.length; i++) {
        const p = looseCoffeePetals[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        anyActivePetals = true;
        const frac = p.life / p.maxLife;
        p.vel.y -= 1.55 * dt;
        p.vel.x += Math.sin(elapsed * 4.4 + i) * 0.82 * dt;
        p.vel.multiplyScalar(Math.exp(-1.1 * dt));
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;
        const sc = p.baseScale * (frac < 0.14 ? frac / 0.14 : Math.max(0.01, 1 - (frac - 0.14) / 0.86));
        p.mesh.scale.setScalar(sc);
      }

      // Toggle Table Environment vs Studio floating layers
      tableRig.root.position.y = (1 - st.tableBlend) * -3.5;
      tableRig.setVisible(
        st.tableBlend > 0.02 &&
          st.flavor !== 'momo' &&
          st.flavor !== 'darjeelingFried' &&
          st.flavor !== 'darjeelingSteamed'
      );
      momoStoneTableMesh.position.y = -1.164 + (1 - st.tableBlend) * -3.5;
      momoStoneTableMesh.visible = st.tableBlend > 0.02 && st.flavor === 'momo';
      darjeelingPlankTable.mesh.position.y = -1.164 + (1 - st.tableBlend) * -3.5;
      darjeelingPlankTable.mesh.visible =
        st.tableBlend > 0.02 &&
        (st.flavor === 'darjeelingFried' || st.flavor === 'darjeelingSteamed');
      if (st.tableBlend > 0.02) {
        const windX = THREE.MathUtils.clamp(-orbitVel.x * 0.35 - currentMouse.x * 0.38, -0.8, 0.8);
        const windY = THREE.MathUtils.clamp(currentMouse.y * 0.28, -0.5, 0.5);
        tableRig.updateCampaCanHibiscus(elapsed, dt, windX, windY, hoveredTableHibiscusIdx);
        tableRig.updateCoffeeFlowers(elapsed, dt, windX, windY, hoveredTableCoffeeFlowerIdx);
      }
      const showStudioLayers = st.tableBlend < 0.96;
      berriesFGGroup.visible = showStudioLayers;
      berriesBGGroup.visible = showStudioLayers;
      leavesBGGroup.visible =
        showStudioLayers &&
        st.flavor !== 'campa' &&
        st.flavor !== 'campaColaCan' &&
        st.flavor !== 'coffee' &&
        st.flavor !== 'spirit';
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
              st.flavor === 'momos' ||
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

        // Update Campa Cola Can interactive sculpted 3D White Hibiscus flowers (repulsion + spring bloom + click burst + hover twirl)
        for (let i = 0; i < campaCanHibiscusStates.length; i++) {
          const h = campaCanHibiscusStates[i];
          if (!h.group.visible) continue;

          const isHovered = i === hoveredStudioHibiscusIdx;
          stepHibiscusSpring(
            h.spring,
            dt,
            THREE.MathUtils.clamp(-orbitVel.x * 0.28, -0.6, 0.6),
            THREE.MathUtils.clamp(orbitVel.z * 0.18, -0.4, 0.4),
            0,
            isHovered
          );

          let targetX = h.basePos.x + h.targetOffset.x;
          let targetY = h.basePos.y + h.targetOffset.y;
          const targetZ = h.isForeground ? Math.min(1.75, h.basePos.z) : h.basePos.z;
          if (h.isForeground) {
            if (Math.abs(targetX) < 1.15) {
              targetX = (targetX >= 0 ? 1 : -1) * (1.15 + (Math.abs(targetX) % 0.45));
            }
            targetY = Math.max(-1.42, Math.min(1.42, targetY));
          }

          let repX = 0;
          let repY = 0;

          if (!st.isSwitching) {
            _projVec.set(targetX, targetY, targetZ).project(camera);
            const screenX = ((_projVec.x + 1) * 0.5) * viewW;
            const screenY = ((-_projVec.y + 1) * 0.5) * viewH;

            const rep = computeBerryRepulsion(pointer.px, pointer.py, screenX, screenY);
            h.currentRepulsion.x = expDamp(h.currentRepulsion.x, rep.targetRx, 6, dt);
            h.currentRepulsion.y = expDamp(h.currentRepulsion.y, rep.targetRy, 6, dt);
            repX = h.currentRepulsion.x * 0.008;
            repY = -h.currentRepulsion.y * 0.008;
          }

          const harmonic = computeBerryFloat(elapsed, h.index);
          const floatWorldY = harmonic.floatY * 0.0085;

          const px = THREE.MathUtils.lerp(targetX + repX + h.spring.ox, 0, h.implodeProgress);
          const py = THREE.MathUtils.lerp(
            targetY + repY + floatWorldY + h.spring.oy,
            0,
            h.implodeProgress
          );
          const pz = THREE.MathUtils.lerp(targetZ + h.spring.oz, 0, h.implodeProgress);

          h.group.position.set(px, py, pz);
          const explodeFlowerScale = h.isForeground
            ? THREE.MathUtils.lerp(1, 0.52, st.explodedValue)
            : 1;
          const winWForFlowers = typeof window !== 'undefined' ? window.innerWidth : viewW;
          const storyFlowerScale =
            storyActive && winWForFlowers >= 1280
              ? 0.72
              : computeStoryViewportFraming(st.flavor, winWForFlowers, storyActive)
                  .garnishScaleMultiplier;
          h.group.scale.setScalar(
            Math.max(
              0.01,
              h.baseScale *
                h.implodeScale *
                studioWeight *
                explodeFlowerScale *
                storyFlowerScale *
                (1 + h.spring.scaleOffset)
            )
          );
          // Keep blossoms gracefully facing forward with lively sway & interactive spin on blossom head
          h.group.rotation.set(
            0.22 + Math.sin(h.spring.flutterPhase) * 0.14 * (1 + h.spring.hoverBlend),
            Math.sin(elapsed * 0.55 + i) * 0.34 + h.spring.ox * 0.25,
            (harmonic.floatAngleDeg * Math.PI) / 180 + h.spring.ox * -0.14
          );
          h.blossomHead.rotation.z = h.spring.spinAngle;
        }

        // Update Sparkling Coffee interactive sculpted 3D Coffea arabica (Coffee Flowers)
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          const cf = coffeeFlowerStates[i];
          if (!cf.group.visible) continue;

          const isHovered = i === hoveredStudioCoffeeFlowerIdx;
          stepHibiscusSpring(
            cf.spring,
            dt,
            THREE.MathUtils.clamp(-orbitVel.x * 0.28, -0.6, 0.6),
            THREE.MathUtils.clamp(orbitVel.z * 0.18, -0.4, 0.4),
            0,
            isHovered
          );

          let targetX = cf.basePos.x + cf.targetOffset.x;
          let targetY = cf.basePos.y + cf.targetOffset.y;
          const targetZ = cf.isForeground ? Math.min(1.75, cf.basePos.z) : cf.basePos.z;
          if (cf.isForeground) {
            if (Math.abs(targetX) < 1.15) {
              targetX = (targetX >= 0 ? 1 : -1) * (1.15 + (Math.abs(targetX) % 0.45));
            }
            targetY = Math.max(-1.42, Math.min(1.42, targetY));
          }

          let repX = 0;
          let repY = 0;

          if (!st.isSwitching) {
            _projVec.set(targetX, targetY, targetZ).project(camera);
            const screenX = ((_projVec.x + 1) * 0.5) * viewW;
            const screenY = ((-_projVec.y + 1) * 0.5) * viewH;

            const rep = computeBerryRepulsion(pointer.px, pointer.py, screenX, screenY);
            cf.currentRepulsion.x = expDamp(cf.currentRepulsion.x, rep.targetRx, 6, dt);
            cf.currentRepulsion.y = expDamp(cf.currentRepulsion.y, rep.targetRy, 6, dt);
            repX = cf.currentRepulsion.x * 0.008;
            repY = -cf.currentRepulsion.y * 0.008;
          }

          const harmonic = computeBerryFloat(elapsed, cf.index);
          const floatWorldY = harmonic.floatY * 0.0085;

          const px = THREE.MathUtils.lerp(targetX + repX + cf.spring.ox, 0, cf.implodeProgress);
          const py = THREE.MathUtils.lerp(
            targetY + repY + floatWorldY + cf.spring.oy,
            0,
            cf.implodeProgress
          );
          const pz = THREE.MathUtils.lerp(targetZ + cf.spring.oz, 0, cf.implodeProgress);

          cf.group.position.set(px, py, pz);
          const explodeFlowerScale = cf.isForeground
            ? THREE.MathUtils.lerp(1, 0.52, st.explodedValue)
            : 1;
          const winWForFlowers = typeof window !== 'undefined' ? window.innerWidth : viewW;
          const storyFlowerScale =
            storyActive && winWForFlowers >= 1280
              ? 0.72
              : computeStoryViewportFraming(st.flavor, winWForFlowers, storyActive)
                  .garnishScaleMultiplier;
          cf.group.scale.setScalar(
            Math.max(
              0.01,
              cf.baseScale *
                cf.implodeScale *
                studioWeight *
                explodeFlowerScale *
                storyFlowerScale *
                (1 + cf.spring.scaleOffset)
            )
          );
          cf.group.rotation.set(
            0.2 + Math.sin(cf.spring.flutterPhase) * 0.14 * (1 + cf.spring.hoverBlend),
            Math.sin(elapsed * 0.55 + i + 1.2) * 0.34 + cf.spring.ox * 0.25,
            (harmonic.floatAngleDeg * Math.PI) / 180 + cf.spring.ox * -0.14
          );
          cf.blossomHead.rotation.z = cf.spring.spinAngle;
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

      if (
        !dumCtrl?.isIntroActive() &&
        !bambooCtrl?.isIntroActive() &&
        !dynastyCtrl?.isIntroActive() &&
        !orchardCtrl?.isIntroActive() &&
        !glacialCtrl?.isIntroActive() &&
        !emeraldCtrl?.isIntroActive() &&
        !momoCascadeCtrl?.isIntroActive()
      ) {
        controls.update();
      }
      const campaSkinEquipped =
        st.flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
        st.activeSkins[CAMPA_COLA_CAN_FLAVOR_ID] === CAMPA_VIOLET_BLOOM_SKIN_ID;
      if (campaSkinEquipped) {
        ensureCampaStudio();
      }
      campaStudio?.setActiveItem(campaSkinEquipped ? CAMPA_COLA_CAN_FLAVOR_ID : '__off__');
      // Hide legacy static orbiting hibiscus props & mute base lights while Violet Bloom studio rig is active
      const studioActiveNow = campaSkinEquipped && Boolean(campaStudio);
      for (let i = 0; i < baseLights.length; i++) {
        baseLights[i].visible = !studioActiveNow;
      }
      if (studioActiveNow) {
        tableRig.setVisible(false);
        bgUniforms.uPosterOpacity.value = 0;
        bgUniforms.uRayIntensity.value = 0.08;
        bgUniforms.uMistStrength.value = 0.14;
        for (const k of Object.keys(itemPivots) as FlavorId[]) {
          if (k !== CAMPA_COLA_CAN_FLAVOR_ID) itemPivots[k].visible = false;
        }
        for (let i = 0; i < campaCanHibiscusStates.length; i++) {
          campaCanHibiscusStates[i].group.visible = false;
        }
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
      } else {
        if (scene.environment !== baseEnvMap) {
          scene.environment = baseEnvMap;
        }
        if (prevStudioActiveNow) {
          // Restore legacy base scene immediately when switching Violet Bloom -> Off or another item
          tableRig.setVisible(st.tableBlend > 0.02);
          syncCarouselScene(
            turnState.currentAngle,
            st.flavor,
            st.tableBlend,
            st.explodedValue,
            0,
            turnState.progress,
            turnState.active,
            1
          );
          for (let i = 0; i < campaCanHibiscusStates.length; i++) {
            campaCanHibiscusStates[i].group.visible =
              st.flavor === CAMPA_COLA_CAN_FLAVOR_ID && st.tableBlend < 0.96;
          }
          document.body.dataset.studioActive = 'false';
        }
      }
      prevStudioActiveNow = studioActiveNow;
      if (studioActiveNow && Math.abs(orbitVel.x) > 0.04) {
        campaStudio!.addOrbitSwirl(orbitVel.x * 0.14);
      }
      const renderedByStudio = studioActiveNow
        ? campaStudio!.updateAndMaybeRender({
            dtSec: dt,
            frameMs: dt * 1000,
            tableVisible: st.tableBlend > 0.02,
            botanicalsEnabled: st.botanicalsEnabled,
            exploded: st.exploded,
            reduceEffects: st.reduceEffects,
            parallaxX: currentMouse.x * 0.25,
            parallaxY: currentMouse.y * 0.18,
          })
        : false;
      if (!studioActiveNow && campaStudio?.isFadingOut()) {
        campaStudio.advanceFade(dt);
      }

      const nagpurSkinEquipped =
        st.flavor === CAMPA_ORANGE_FLAVOR_ID &&
        st.activeSkins[CAMPA_ORANGE_FLAVOR_ID] === NAGPUR_SUNRISE_SKIN_ID;
      if (nagpurSkinEquipped) {
        ensureNagpur();
      }
      nagpurCtrl?.setReducedMotion(st.reduceEffects);
      nagpurCtrl?.setActiveItem(nagpurSkinEquipped ? CAMPA_ORANGE_FLAVOR_ID : '__off__');
      const nagpurActiveNow = nagpurSkinEquipped && Boolean(nagpurCtrl);
      if (nagpurActiveNow) {
        const nagpurEnv = getBackdropEnvTex('nagpur');
        if (scene.environment !== nagpurEnv) scene.environment = nagpurEnv;
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible = false;
        }
        tableRig.setVisible(false);
        leavesBGGroup.visible = false;
        berriesFGGroup.visible = false;
        berriesBGGroup.visible = false;
        bubblesInstanced.visible = false;
        bgUniforms.uRayIntensity.value = 0;
        bgUniforms.uMistStrength.value = 0;
        bgUniforms.uPosterOpacity.value = 0.05;
        for (const k of Object.keys(itemPivots) as FlavorId[]) {
          if (k !== CAMPA_ORANGE_FLAVOR_ID) itemPivots[k].visible = false;
        }
        for (let i = 0; i < campaCanHibiscusStates.length; i++) {
          campaCanHibiscusStates[i].group.visible = false;
        }
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
        nagpurCtrl!.update(dt, dt * 1000);
      } else {
        if (nagpurCtrl?.isExiting()) {
          nagpurCtrl.update(dt, dt * 1000);
        }
        if (prevNagpurActiveNow) {
          for (let i = 0; i < baseLights.length; i++) {
            baseLights[i].visible = !studioActiveNow;
            baseLights[i].intensity = baseLightIntensities[i];
          }
          tableRig.setVisible(st.tableBlend > 0.02);
          syncCarouselScene(
            turnState.currentAngle,
            st.flavor,
            st.tableBlend,
            st.explodedValue,
            0,
            turnState.progress,
            turnState.active,
            1
          );
          document.body.dataset.nagpurActive = 'false';
          onNagpurDuskAlphaRef.current?.(0);
        }
      }
      prevNagpurActiveNow = nagpurActiveNow;

      const roastSkinEquipped =
        st.flavor === COFFEE_FLAVOR_ID &&
        st.activeSkins[COFFEE_FLAVOR_ID] === ROAST_VORTEX_SKIN_ID;
      if (roastSkinEquipped) {
        ensureRoast();
      }
      if (roastCtrl) {
        roastCtrl.setReducedMotion(st.reduceEffects);
        roastCtrl.setState(roastSkinEquipped ? COFFEE_FLAVOR_ID : '__off__', st.roastApplyToken);
      }
      const roastActiveNow = roastSkinEquipped && Boolean(roastCtrl);
      if (roastActiveNow) {
        const roastEnv = getBackdropEnvTex('roast');
        if (scene.environment !== roastEnv) scene.environment = roastEnv;
        roastCtrl!.update(dt);
        const dim = roastCtrl!.getEspressoDim();
        const lightScale = 1 - dim * 0.72;
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible = true;
          baseLights[i].intensity = baseLightIntensities[i] * lightScale;
        }
        bgUniforms.uRayIntensity.value = Math.max(0.08, 0.36 * (1 - dim * 0.76));
        bgUniforms.uMistStrength.value = 0.28 * (1 - dim * 0.75);
        berriesFGGroup.visible = false;
        berriesBGGroup.visible = false;
        bubblesInstanced.visible = false;
        leavesBGGroup.visible = false;
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
        updateRoastCanAnchor();
      } else {
        if (st.flavor === COFFEE_FLAVOR_ID) {
          updateRoastCanAnchor();
        }
        if (prevRoastActiveNow) {
          for (let i = 0; i < baseLights.length; i++) {
            baseLights[i].intensity = baseLightIntensities[i];
          }
          const poster = getPosterConfig(st.flavor);
          bgUniforms.uRayIntensity.value = poster.intensity;
          bgUniforms.uMistStrength.value = poster.mistStrength;
          document.body.dataset.roastActive = 'false';
          document.body.dataset.roastPhase = 'idle';
          onRoastDuskAlphaRef.current?.(0);
        }
      }
      prevRoastActiveNow = roastActiveNow;

      const cafeSkinEquipped =
        st.flavor === COFFEE_FLAVOR_ID &&
        st.activeSkins[COFFEE_FLAVOR_ID] === MIDNIGHT_CAFE_SKIN_ID;
      if (cafeSkinEquipped) {
        ensureCafe();
      }
      if (cafeCtrl) {
        cafeCtrl.setReducedMotion(st.reduceEffects);
        cafeCtrl.setState(cafeSkinEquipped ? COFFEE_FLAVOR_ID : '__off__', st.cafeApplyToken);
      }
      const cafeActiveNow = cafeSkinEquipped && Boolean(cafeCtrl);
      if (cafeSkinEquipped) {
        if (cafeActiveNow) {
          const cafeEnv = getBackdropEnvTex('cafe');
          if (scene.environment !== cafeEnv) scene.environment = cafeEnv;
          if (!prevCafeActiveNow) wakeRender(2800);
          cafeCtrl!.update(dt);
          if (import.meta.env.DEV && onSkinPerfUpdateRef.current && now - lastPerfEmitMs > 250) {
            lastPerfEmitMs = now;
            onSkinPerfUpdateRef.current(cafeCtrl!.getPerfSnapshot());
          }
          const dimScale = cafeCtrl!.getLightDimScale();
          // Keep base lighting subtle so Midnight Café's warm-left & cool-neon-right lights sculpt the can
          for (let i = 0; i < baseLights.length; i++) {
            baseLights[i].visible = true;
            baseLights[i].intensity = baseLightIntensities[i] * 0.24 * dimScale;
          }
          updateRoastCanAnchor();
        } else if (
          import.meta.env.DEV &&
          onSkinPerfUpdateRef.current &&
          now - lastPerfEmitMs > 250
        ) {
          lastPerfEmitMs = now;
          onSkinPerfUpdateRef.current(null);
        }
        tableRig.setVisible(false);
        berriesFGGroup.visible = false;
        berriesBGGroup.visible = false;
        bubblesInstanced.visible = false;
        leavesBGGroup.visible = false;
        bgUniforms.uRayIntensity.value = 0;
        bgUniforms.uMistStrength.value = 0;
        bgUniforms.uPosterOpacity.value = 0.04;
        for (const k of Object.keys(itemPivots) as FlavorId[]) {
          if (k !== COFFEE_FLAVOR_ID) itemPivots[k].visible = false;
        }
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
      } else if (prevCafeActiveNow) {
        if (import.meta.env.DEV && onSkinPerfUpdateRef.current) {
          onSkinPerfUpdateRef.current(null);
        }
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible = !studioActiveNow && !nagpurActiveNow;
          baseLights[i].intensity = baseLightIntensities[i];
        }
        if (!nagpurActiveNow && !studioActiveNow) {
          tableRig.setVisible(st.tableBlend > 0.02);
        }
        const poster = getPosterConfig(st.flavor);
        bgUniforms.uRayIntensity.value = poster.intensity;
        bgUniforms.uMistStrength.value = poster.mistStrength;
        bgUniforms.uPosterOpacity.value = poster.wordOpacity;
        syncCarouselScene(
          turnState.currentAngle,
          st.flavor,
          st.tableBlend,
          st.explodedValue,
          0,
          turnState.progress,
          turnState.active,
          1
        );
        document.body.dataset.cafeActive = 'false';
        document.body.dataset.cafePhase = 'idle';
        onCafeStayAlphaRef.current?.(0);
      }
      prevCafeActiveNow = cafeActiveNow;

      const orchardSkinEquipped =
        st.flavor === CAMPA_ORANGE_FLAVOR_ID &&
        st.activeSkins[CAMPA_ORANGE_FLAVOR_ID] === ORCHARD_STORM_SKIN_ID;
      if (orchardSkinEquipped) {
        ensureOrchard();
      }
      orchardCtrl?.setReducedMotion(st.reduceEffects);
      orchardCtrl?.setState(
        orchardSkinEquipped ? CAMPA_ORANGE_FLAVOR_ID : '__off__',
        st.orchardApplyToken
      );
      const orchardActiveNow = orchardSkinEquipped && Boolean(orchardCtrl);
      let renderedByOrchard = false;
      const aspNow = viewW / Math.max(1, viewH);
      const baseOrchardCamZ = getCamZ(aspNow, st.tableView);
      if (orchardActiveNow) {
        if (!prevOrchardActiveNow) {
          savedOrchardExposure = renderer.toneMappingExposure;
          savedOrchardToneMapping = renderer.toneMapping;
          savedOrchardNear = camera.near;
        }
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.98;
        if (Math.abs(camera.near - 0.18) > 1e-4) {
          camera.near = 0.18;
          camera.updateProjectionMatrix();
        }
        const orchardEnv = getBackdropEnvTex('orchard');
        if (scene.environment !== orchardEnv) scene.environment = orchardEnv;
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible = false;
        }
        tableRig.setVisible(false);
        leavesBGGroup.visible = false;
        berriesFGGroup.visible = false;
        berriesBGGroup.visible = false;
        bubblesInstanced.visible = false;
        bgUniforms.uRayIntensity.value = 0;
        bgUniforms.uMistStrength.value = 0;
        bgUniforms.uPosterOpacity.value = 0;
        for (const k of Object.keys(itemPivots) as FlavorId[]) {
          if (k !== CAMPA_ORANGE_FLAVOR_ID) itemPivots[k].visible = false;
        }
        for (let i = 0; i < campaCanHibiscusStates.length; i++) {
          campaCanHibiscusStates[i].group.visible = false;
        }
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
        // Seat Campa Orange flush atop Orchard Storm's timber tabletop at y = -1.15
        const orangePivot = itemPivots[CAMPA_ORANGE_FLAVOR_ID];
        orangePivot.visible = true;
        orangePivot.position.set(0, 0.07, 0);
        orangePivot.rotation.set(0, 0, 0);
        orangePivot.scale.setScalar(0.86);

        const wasInIntro = orchardCtrl!.isIntroActive();
        const oRes = orchardCtrl!.update(isSoftwareGl ? rawDtSec : dt, rawDtSec * 1000, baseOrchardCamZ);
        renderedByOrchard = oRes.renderedByComposer;
        campaOrangeRig.root.rotation.y += oRes.canExtraYawRad;
        if (!oRes.overrideCamera && wasInIntro) {
          // Seamless 10.0 s camera handoff into OrbitControls without any snap or jump
          camera.position.set(0, 0.015, baseOrchardCamZ);
          controls.target.set(0, 0.01, 0);
          camera.fov = 35;
          camera.updateProjectionMatrix();
          controls.update();
        }
      } else {
        if (orchardCtrl?.isExiting()) {
          orchardCtrl.update(dt, dt * 1000, baseOrchardCamZ);
        }
        if (prevOrchardActiveNow) {
          if (savedOrchardExposure !== null) {
            renderer.toneMappingExposure = savedOrchardExposure;
            savedOrchardExposure = null;
          }
          if (savedOrchardToneMapping !== null) {
            renderer.toneMapping = savedOrchardToneMapping;
            savedOrchardToneMapping = null;
          }
          if (savedOrchardNear !== null) {
            camera.near = savedOrchardNear;
            savedOrchardNear = null;
          }
          for (let i = 0; i < baseLights.length; i++) {
            baseLights[i].visible = !studioActiveNow && !nagpurActiveNow;
            baseLights[i].intensity = baseLightIntensities[i];
          }
          if (!nagpurActiveNow && !studioActiveNow) {
            tableRig.setVisible(st.tableBlend > 0.02);
          }
          controls.target.copy(getCamTarget(st.tableView));
          camera.fov = st.tableView ? 36 : 32;
          camera.updateProjectionMatrix();
          controls.update();
          syncCarouselScene(
            turnState.currentAngle,
            st.flavor,
            st.tableBlend,
            st.explodedValue,
            0,
            turnState.progress,
            turnState.active,
            1
          );
          onOrchardUiAlphaRef.current?.(1);
          onOrchardSunsetAlphaRef.current?.(0);
          onOrchardStatusRef.current?.(null);
        }
      }
      prevOrchardActiveNow = orchardActiveNow;

      const dumSkinEquipped =
        st.flavor === BIRIYANI_FLAVOR_ID &&
        st.activeSkins[BIRIYANI_FLAVOR_ID] === DUM_REVEAL_SKIN_ID;
      if (dumSkinEquipped) {
        ensureDum();
      }
      dumCtrl?.setReducedMotion(st.reduceEffects);
      dumCtrl?.setState(
        dumSkinEquipped ? BIRIYANI_FLAVOR_ID : '__off__',
        st.dumApplyToken
      );
      const dumActiveNow = dumSkinEquipped && Boolean(dumCtrl);
      let renderedByDum = false;
      if (dumActiveNow) {
        const dumEnv = getBackdropEnvTex('dum');
        if (scene.environment !== dumEnv) scene.environment = dumEnv;
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible = false;
        }
        tableRig.setVisible(false);
        leavesBGGroup.visible = false;
        berriesFGGroup.visible = false;
        berriesBGGroup.visible = false;
        bubblesInstanced.visible = false;
        bgUniforms.uRayIntensity.value = 0;
        bgUniforms.uMistStrength.value = 0;
        bgUniforms.uPosterOpacity.value = 0;
        for (const k of Object.keys(itemPivots) as FlavorId[]) {
          itemPivots[k].visible = false;
        }
        for (let i = 0; i < campaCanHibiscusStates.length; i++) {
          campaCanHibiscusStates[i].group.visible = false;
        }
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
        const wasDumInIntro = dumCtrl!.isIntroActive();
        const dRes = dumCtrl!.update(isSoftwareGl ? rawDtSec : dt, baseOrchardCamZ);
        renderedByDum = dRes.renderedByComposer;
        if (!dRes.overrideCamera && wasDumInIntro) {
          const portraitPull = aspNow < 1 ? (1 - aspNow) * 1.15 : 0;
          camera.position.set(0, 0.42, baseOrchardCamZ + portraitPull);
          controls.target.set(0, -0.22, 0);
          camera.fov = 35;
          camera.updateProjectionMatrix();
          controls.update();
        }
      } else {
        if (dumCtrl?.isExiting()) {
          dumCtrl.update(dt, baseOrchardCamZ);
        }
        if (prevDumActiveNow) {
          for (let i = 0; i < baseLights.length; i++) {
            baseLights[i].visible = !studioActiveNow && !nagpurActiveNow && !orchardActiveNow;
            baseLights[i].intensity = baseLightIntensities[i];
          }
          if (!nagpurActiveNow && !studioActiveNow && !orchardActiveNow && !cafeActiveNow) {
            tableRig.setVisible(st.tableBlend > 0.02);
          }
          controls.target.copy(getCamTarget(st.tableView));
          camera.fov = st.tableView ? 36 : 32;
          camera.updateProjectionMatrix();
          controls.update();
          syncCarouselScene(
            turnState.currentAngle,
            st.flavor,
            st.tableBlend,
            st.explodedValue,
            0,
            turnState.progress,
            turnState.active,
            1
          );
          onDumUiAlphaRef.current?.(1);
          onDumOutroAlphaRef.current?.(0);
          onDumStatusRef.current?.(null);
        }
      }
      prevDumActiveNow = dumActiveNow;

      const bambooSkinEquipped =
        st.flavor === MOMOS_FLAVOR_ID &&
        st.activeSkins[MOMOS_FLAVOR_ID] === BAMBOO_UNVEIL_SKIN_ID;
      if (bambooSkinEquipped) {
        ensureBamboo();
      }
      bambooCtrl?.setReducedMotion(st.reduceEffects);
      bambooCtrl?.setState(
        bambooSkinEquipped ? MOMOS_FLAVOR_ID : '__off__',
        st.bambooApplyToken
      );
      const bambooActiveNow = bambooSkinEquipped && Boolean(bambooCtrl);
      let renderedByBamboo = false;
      if (bambooActiveNow) {
        const bambooEnv = getBackdropEnvTex('bamboo');
        if (scene.environment !== bambooEnv) scene.environment = bambooEnv;
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible = false;
        }
        tableRig.setVisible(false);
        leavesBGGroup.visible = false;
        berriesFGGroup.visible = false;
        berriesBGGroup.visible = false;
        bubblesInstanced.visible = false;
        bgUniforms.uRayIntensity.value = 0;
        bgUniforms.uMistStrength.value = 0;
        bgUniforms.uPosterOpacity.value = 0;
        for (const k of Object.keys(itemPivots) as FlavorId[]) {
          itemPivots[k].visible = false;
        }
        for (let i = 0; i < campaCanHibiscusStates.length; i++) {
          campaCanHibiscusStates[i].group.visible = false;
        }
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
        const wasBambooInIntro = bambooCtrl!.isIntroActive();
        const bRes = bambooCtrl!.update(isSoftwareGl ? rawDtSec : dt, baseOrchardCamZ);
        renderedByBamboo = bRes.renderedByComposer;
        if (!bRes.overrideCamera && wasBambooInIntro) {
          const portraitPull = aspNow < 1 ? 1.15 : 1.0;
          camera.position.set(
            0.24,
            3.18 * portraitPull,
            Math.min(5.2, Math.max(3.6, baseOrchardCamZ * 0.62)) * portraitPull
          );
          controls.target.set(-0.08, -0.02, -0.06);
          camera.fov = 38;
          camera.updateProjectionMatrix();
          controls.update();
        }
      } else {
        if (bambooCtrl?.isExiting()) {
          bambooCtrl.update(dt, baseOrchardCamZ);
        }
        if (prevBambooActiveNow) {
          const nextDynastyEquipped =
            st.flavor === MOMOS_FLAVOR_ID &&
            st.activeSkins[MOMOS_FLAVOR_ID] === DYNASTY_LANTERN_SKIN_ID &&
            Boolean(dynastyCtrl);
          if (!nextDynastyEquipped) {
            for (let i = 0; i < baseLights.length; i++) {
              baseLights[i].visible =
                !studioActiveNow && !nagpurActiveNow && !orchardActiveNow && !dumActiveNow;
              baseLights[i].intensity = baseLightIntensities[i];
            }
            if (!nagpurActiveNow && !studioActiveNow && !orchardActiveNow && !cafeActiveNow && !dumActiveNow) {
              tableRig.setVisible(st.tableBlend > 0.02);
            }
            controls.target.copy(getCamTarget(st.tableView));
            camera.fov = st.tableView ? 36 : 32;
            camera.updateProjectionMatrix();
            controls.update();
            syncCarouselScene(
              turnState.currentAngle,
              st.flavor,
              st.tableBlend,
              st.explodedValue,
              0,
              turnState.progress,
              turnState.active,
              1
            );
          }
          onBambooUiAlphaRef.current?.(1);
          onBambooOutroAlphaRef.current?.(0);
          onBambooStatusRef.current?.(null);
        }
      }
      prevBambooActiveNow = bambooActiveNow;

      const dynastySkinEquipped =
        st.flavor === MOMOS_FLAVOR_ID &&
        st.activeSkins[MOMOS_FLAVOR_ID] === DYNASTY_LANTERN_SKIN_ID;
      if (dynastySkinEquipped) {
        ensureDynasty();
      }
      dynastyCtrl?.setReducedMotion(st.reduceEffects);
      dynastyCtrl?.setState(
        dynastySkinEquipped ? MOMOS_FLAVOR_ID : '__off__',
        st.dynastyApplyToken
      );
      const dynastyActiveNow = dynastySkinEquipped && Boolean(dynastyCtrl);
      let renderedByDynasty = false;
      if (dynastyActiveNow) {
        const dynastyEnv = getBackdropEnvTex('dynasty');
        if (scene.environment !== dynastyEnv) scene.environment = dynastyEnv;
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible = false;
        }
        tableRig.setVisible(false);
        leavesBGGroup.visible = false;
        berriesFGGroup.visible = false;
        berriesBGGroup.visible = false;
        bubblesInstanced.visible = false;
        bgUniforms.uRayIntensity.value = 0;
        bgUniforms.uMistStrength.value = 0;
        bgUniforms.uPosterOpacity.value = 0;
        for (const k of Object.keys(itemPivots) as FlavorId[]) {
          itemPivots[k].visible = false;
        }
        for (let i = 0; i < campaCanHibiscusStates.length; i++) {
          campaCanHibiscusStates[i].group.visible = false;
        }
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
        const wasDynastyInIntro = dynastyCtrl!.isIntroActive();
        const dRes = dynastyCtrl!.update(isSoftwareGl ? rawDtSec : dt, baseOrchardCamZ);
        renderedByDynasty = dRes.renderedByComposer;
        if (!dRes.overrideCamera && wasDynastyInIntro) {
          const portraitPull = aspNow < 1 ? 1.18 : 1.0;
          camera.position.set(
            0.20,
            2.32 * portraitPull,
            Math.min(6.65, Math.max(5.55, baseOrchardCamZ * 0.88)) * portraitPull
          );
          controls.target.set(-0.08, 0.22, -0.30);
          camera.fov = 40;
          camera.updateProjectionMatrix();
          controls.update();
        }
      } else {
        if (dynastyCtrl?.isExiting()) {
          dynastyCtrl.update(dt, baseOrchardCamZ);
        }
        if (prevDynastyActiveNow) {
          if (!bambooActiveNow) {
            for (let i = 0; i < baseLights.length; i++) {
              baseLights[i].visible =
                !studioActiveNow && !nagpurActiveNow && !orchardActiveNow && !dumActiveNow;
              baseLights[i].intensity = baseLightIntensities[i];
            }
            if (!nagpurActiveNow && !studioActiveNow && !orchardActiveNow && !cafeActiveNow && !dumActiveNow) {
              tableRig.setVisible(st.tableBlend > 0.02);
            }
            controls.target.copy(getCamTarget(st.tableView));
            camera.fov = st.tableView ? 36 : 32;
            camera.updateProjectionMatrix();
            controls.update();
            syncCarouselScene(
              turnState.currentAngle,
              st.flavor,
              st.tableBlend,
              st.explodedValue,
              0,
              turnState.progress,
              turnState.active,
              1
            );
          }
          onDynastyUiAlphaRef.current?.(1);
          onDynastyOutroAlphaRef.current?.(0);
          onDynastyStatusRef.current?.(null);
        }
      }
      prevDynastyActiveNow = dynastyActiveNow;

      const emeraldSkinEquipped =
        st.flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
        st.activeSkins[CAMPA_COLA_CAN_FLAVOR_ID] === EMERALD_SOVEREIGN_SKIN_ID;
      if (emeraldSkinEquipped) {
        ensureEmerald();
      }
      emeraldCtrl?.setReducedMotion(st.reduceEffects);
      emeraldCtrl?.setState(
        emeraldSkinEquipped ? CAMPA_COLA_CAN_FLAVOR_ID : '__off__',
        st.emeraldApplyToken
      );
      const emeraldActiveNow = emeraldSkinEquipped && Boolean(emeraldCtrl);

      const glacialSkinEquipped =
        st.flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
        st.activeSkins[CAMPA_COLA_CAN_FLAVOR_ID] === GLACIAL_SHATTER_SKIN_ID;
      if (glacialSkinEquipped) {
        ensureGlacial();
      }
      glacialCtrl?.setReducedMotion(st.reduceEffects);
      glacialCtrl?.setState(
        glacialSkinEquipped ? CAMPA_COLA_CAN_FLAVOR_ID : '__off__',
        st.glacialApplyToken
      );
      const glacialActiveNow = glacialSkinEquipped && Boolean(glacialCtrl);
      let renderedByGlacial = false;
      if (glacialActiveNow) {
        const glacialEnv = getBackdropEnvTex('glacial');
        if (scene.environment !== glacialEnv) scene.environment = glacialEnv;
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible = false;
        }
        tableRig.setVisible(false);
        leavesBGGroup.visible = false;
        berriesFGGroup.visible = false;
        berriesBGGroup.visible = false;
        bubblesInstanced.visible = false;
        bgUniforms.uRayIntensity.value = 0;
        bgUniforms.uMistStrength.value = 0;
        bgUniforms.uPosterOpacity.value = 0;
        for (const k of Object.keys(itemPivots) as FlavorId[]) {
          if (k !== CAMPA_COLA_CAN_FLAVOR_ID) itemPivots[k].visible = false;
        }
        for (let i = 0; i < campaCanHibiscusStates.length; i++) {
          campaCanHibiscusStates[i].group.visible = false;
        }
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
        const colaPivot = itemPivots[CAMPA_COLA_CAN_FLAVOR_ID];
        colaPivot.visible = true;
        colaPivot.position.set(0, 0, 0);
        colaPivot.rotation.set(0, 0, 0);
        colaPivot.scale.setScalar(1.0);

        const wasGlacialIntro = glacialCtrl!.isIntroActive();
        glacialCtrl!.setStepDownLevel(dynResState.stepDownLevel);
        const gRes = glacialCtrl!.update(isSoftwareGl ? rawDtSec : dt, baseOrchardCamZ);
        renderedByGlacial = gRes.renderedByComposer;
        if (!gRes.overrideCamera && wasGlacialIntro) {
          const portraitPull = aspNow < 1 ? (1 - aspNow) * 1.45 : 0;
          camera.position.set(0, 0.05, baseOrchardCamZ + portraitPull);
          controls.target.set(0, 0.02, 0);
          camera.fov = 35;
          camera.updateProjectionMatrix();
          controls.update();
        }
      } else {
        if (glacialCtrl?.isExiting()) {
          glacialCtrl.update(dt, baseOrchardCamZ);
        }
        if (prevGlacialActiveNow) {
          for (let i = 0; i < baseLights.length; i++) {
            baseLights[i].visible =
              !studioActiveNow && !nagpurActiveNow && !orchardActiveNow && !emeraldActiveNow;
            baseLights[i].intensity = baseLightIntensities[i];
          }
          if (!nagpurActiveNow && !studioActiveNow && !orchardActiveNow && !cafeActiveNow && !dumActiveNow && !bambooActiveNow && !dynastyActiveNow && !emeraldActiveNow) {
            tableRig.setVisible(st.tableBlend > 0.02);
            controls.target.copy(getCamTarget(st.tableView));
            camera.fov = st.tableView ? 36 : 32;
            camera.updateProjectionMatrix();
            controls.update();
            syncCarouselScene(
              turnState.currentAngle,
              st.flavor,
              st.tableBlend,
              st.explodedValue,
              0,
              turnState.progress,
              turnState.active,
              1
            );
          }
          onGlacialUiAlphaRef.current?.(1);
          onGlacialStatusRef.current?.(null);
        }
      }
      prevGlacialActiveNow = glacialActiveNow;

      let renderedByEmerald = false;
      if (emeraldActiveNow) {
        const emeraldEnv = getBackdropEnvTex('emerald');
        if (scene.environment !== emeraldEnv) scene.environment = emeraldEnv;
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible = false;
        }
        tableRig.setVisible(false);
        leavesBGGroup.visible = false;
        berriesFGGroup.visible = false;
        berriesBGGroup.visible = false;
        bubblesInstanced.visible = false;
        bgUniforms.uRayIntensity.value = 0;
        bgUniforms.uMistStrength.value = 0;
        bgUniforms.uPosterOpacity.value = 0;
        for (const k of Object.keys(itemPivots) as FlavorId[]) {
          if (k !== CAMPA_COLA_CAN_FLAVOR_ID) itemPivots[k].visible = false;
        }
        for (let i = 0; i < campaCanHibiscusStates.length; i++) {
          campaCanHibiscusStates[i].group.visible = false;
        }
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
        const colaPivot = itemPivots[CAMPA_COLA_CAN_FLAVOR_ID];
        colaPivot.visible = true;
        colaPivot.position.set(0, 0, 0);
        colaPivot.rotation.set(0, 0, 0);
        colaPivot.scale.setScalar(1.0);

        const wasEmeraldIntro = emeraldCtrl!.isIntroActive();
        const eRes = emeraldCtrl!.update(isSoftwareGl ? rawDtSec : dt, baseOrchardCamZ);
        renderedByEmerald = eRes.renderedByComposer;
        if (!eRes.overrideCamera && wasEmeraldIntro) {
          const portraitPull = aspNow < 1 ? (1 - aspNow) * 1.45 : 0;
          camera.position.set(0, 0.06, baseOrchardCamZ + portraitPull);
          controls.target.set(0, 0.01, 0);
          camera.fov = 35;
          camera.updateProjectionMatrix();
          controls.update();
        }
      } else {
        if (emeraldCtrl?.isExiting()) {
          emeraldCtrl.update(dt, baseOrchardCamZ);
        }
        if (prevEmeraldActiveNow) {
          for (let i = 0; i < baseLights.length; i++) {
            baseLights[i].visible =
              !studioActiveNow && !nagpurActiveNow && !orchardActiveNow && !glacialActiveNow;
            baseLights[i].intensity = baseLightIntensities[i];
          }
          if (!nagpurActiveNow && !studioActiveNow && !orchardActiveNow && !cafeActiveNow && !dumActiveNow && !bambooActiveNow && !dynastyActiveNow && !glacialActiveNow) {
            tableRig.setVisible(st.tableBlend > 0.02);
            controls.target.copy(getCamTarget(st.tableView));
            camera.fov = st.tableView ? 36 : 32;
            camera.updateProjectionMatrix();
            controls.update();
            syncCarouselScene(
              turnState.currentAngle,
              st.flavor,
              st.tableBlend,
              st.explodedValue,
              0,
              turnState.progress,
              turnState.active,
              1
            );
          }
          onEmeraldUiAlphaRef.current?.(1);
          onEmeraldStatusRef.current?.(null);
        }
      }
      prevEmeraldActiveNow = emeraldActiveNow;

      // Sync Chicken Pan Fried Momo Skin 1 (Slate Classic) / Skin 2 (Tawa Sizzle)
      const activeMomoSkinId =
        st.flavor === MOMO_FLAVOR_ID ? (st.activeSkins[MOMO_FLAVOR_ID] ?? null) : null;
      syncMomoTierSkin(activeMomoSkinId);
      if (momoTierSkinHandle && activeMomoSkinId && st.flavor === MOMO_FLAVOR_ID) {
        if (momoTierAnimName !== 'idle') {
          momoTierAnimTime += dt;
          if (momoTierAnimDuration > 0 && momoTierAnimTime >= momoTierAnimDuration) {
            momoTierAnimName = 'idle';
            momoTierAnimTime = 0;
            momoTierAnimDuration = 0;
          }
        }
        const animProgress =
          momoTierAnimDuration > 0 ? Math.min(1, momoTierAnimTime / momoTierAnimDuration) : 0;
        momoTierSkinHandle.update({
          dt,
          elapsedSec: elapsed,
          explodedAmount: activeHero === MOMO_FLAVOR_ID ? st.explodedValue : 0,
          reduceEffects: st.reduceEffects,
          quality: isSoftwareGl ? 'low' : 'high',
          canYawRad: momoRig.root.rotation.y,
          canYawAccelRadPerSec2: 0,
          dissolve: 1,
          animName: momoTierAnimName,
          animProgress,
          animTimeSec: momoTierAnimTime,
        });
      }

      // Sync Chicken Pan Fried Momo Skin 3 HOLO (Chilli Oil Cascade)
      const momoCascadeSkinEquipped =
        st.flavor === MOMO_FLAVOR_ID &&
        st.activeSkins[MOMO_FLAVOR_ID] === MOMO_CHILLI_OIL_CASCADE_SKIN_ID;
      if (momoCascadeSkinEquipped) {
        ensureMomoCascade();
      }
      momoCascadeCtrl?.setState(
        momoCascadeSkinEquipped ? MOMO_FLAVOR_ID : '__off__',
        st.momoApplyToken
      );
      const momoCascadeActiveNow = momoCascadeSkinEquipped && Boolean(momoCascadeCtrl);
      let renderedByMomoCascade = false;
      if (momoCascadeActiveNow) {
        const momoEnv = getBackdropEnvTex('momoPlate');
        if (scene.environment !== momoEnv) scene.environment = momoEnv;
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible = false;
        }
        tableRig.setVisible(false);
        momoStoneTableMesh.visible = false;
        leavesBGGroup.visible = false;
        berriesFGGroup.visible = false;
        berriesBGGroup.visible = false;
        bubblesInstanced.visible = false;
        bgUniforms.uRayIntensity.value = 0;
        bgUniforms.uMistStrength.value = 0;
        bgUniforms.uPosterOpacity.value = 0;
        for (const k of Object.keys(itemPivots) as FlavorId[]) {
          itemPivots[k].visible = k === MOMO_FLAVOR_ID;
        }
        for (let i = 0; i < campaCanHibiscusStates.length; i++) {
          campaCanHibiscusStates[i].group.visible = false;
        }
        for (let i = 0; i < coffeeFlowerStates.length; i++) {
          coffeeFlowerStates[i].group.visible = false;
        }
        // Align momo plate rig with the cascade stage basePlateY (-0.18) so oil pool decal lands flush
        itemPivots.momo.position.set(0, -0.18, 0);
        itemPivots.momo.rotation.set(0, 0, 0);
        itemPivots.momo.scale.setScalar(1);
        momoRig.root.rotation.set(0, 0, 0);
        momoRig.setTableModeAmount(1);
        momoRig.setExplodedAmount(0);
        momoCascadeCtrl!.update(isSoftwareGl ? rawDtSec : dt);
        renderedByMomoCascade = momoCascadeCtrl!.render();
      } else if (prevMomoCascadeActiveNow) {
        for (let i = 0; i < baseLights.length; i++) {
          baseLights[i].visible =
            !studioActiveNow &&
            !nagpurActiveNow &&
            !orchardActiveNow &&
            !dumActiveNow &&
            !bambooActiveNow &&
            !dynastyActiveNow;
          baseLights[i].intensity = baseLightIntensities[i];
        }
        if (
          !nagpurActiveNow &&
          !studioActiveNow &&
          !orchardActiveNow &&
          !cafeActiveNow &&
          !dumActiveNow &&
          !bambooActiveNow &&
          !dynastyActiveNow
        ) {
          tableRig.setVisible(
            st.tableBlend > 0.02 &&
              st.flavor !== 'momo' &&
              st.flavor !== 'darjeelingFried' &&
              st.flavor !== 'darjeelingSteamed'
          );
          momoStoneTableMesh.visible = st.tableBlend > 0.02 && st.flavor === 'momo';
          darjeelingPlankTable.mesh.visible =
            st.tableBlend > 0.02 &&
            (st.flavor === 'darjeelingFried' || st.flavor === 'darjeelingSteamed');
        }
        controls.target.copy(getCamTarget(st.tableView));
        camera.fov = st.tableView ? 36 : 32;
        camera.updateProjectionMatrix();
        controls.update();
        syncCarouselScene(
          turnState.currentAngle,
          st.flavor,
          st.tableBlend,
          st.explodedValue,
          0,
          turnState.progress,
          turnState.active,
          1
        );
        onMomoUiAlphaRef.current?.(1);
        onMomoStatusRef.current?.(null);
      }
      prevMomoCascadeActiveNow = momoCascadeActiveNow;

      const biriyaniShowcaseEnvNow =
        !studioActiveNow &&
        !nagpurActiveNow &&
        !orchardActiveNow &&
        !roastActiveNow &&
        !cafeActiveNow &&
        !dumActiveNow &&
        !bambooActiveNow &&
        !dynastyActiveNow &&
        !glacialActiveNow &&
        !emeraldActiveNow &&
        !momoCascadeActiveNow &&
        (st.flavor === 'biriyani' || st.flavor === 'bengali');
      const momosShowcaseEnvNow =
        !studioActiveNow &&
        !nagpurActiveNow &&
        !orchardActiveNow &&
        !roastActiveNow &&
        !cafeActiveNow &&
        !dumActiveNow &&
        !bambooActiveNow &&
        !dynastyActiveNow &&
        !glacialActiveNow &&
        !emeraldActiveNow &&
        !momoCascadeActiveNow &&
        st.flavor === 'momos';
      const momoShowcaseEnvNow =
        !studioActiveNow &&
        !nagpurActiveNow &&
        !orchardActiveNow &&
        !roastActiveNow &&
        !cafeActiveNow &&
        !dumActiveNow &&
        !bambooActiveNow &&
        !dynastyActiveNow &&
        !glacialActiveNow &&
        !emeraldActiveNow &&
        !momoCascadeActiveNow &&
        st.flavor === 'momo';
      const darjeelingShowcaseEnvNow =
        !studioActiveNow &&
        !nagpurActiveNow &&
        !orchardActiveNow &&
        !roastActiveNow &&
        !cafeActiveNow &&
        !dumActiveNow &&
        !bambooActiveNow &&
        !dynastyActiveNow &&
        !glacialActiveNow &&
        !emeraldActiveNow &&
        !momoCascadeActiveNow &&
        (st.flavor === 'darjeelingFried' || st.flavor === 'darjeelingSteamed');
      const spiritShowcaseEnvNow =
        !studioActiveNow &&
        !nagpurActiveNow &&
        !orchardActiveNow &&
        !roastActiveNow &&
        !cafeActiveNow &&
        !dumActiveNow &&
        !bambooActiveNow &&
        !dynastyActiveNow &&
        !glacialActiveNow &&
        !emeraldActiveNow &&
        !momoCascadeActiveNow &&
        st.flavor === 'spirit';
      if (biriyaniShowcaseEnvNow) {
        const dumEnv = getBackdropEnvTex('dum');
        if (scene.environment !== dumEnv) scene.environment = dumEnv;
      } else if (momosShowcaseEnvNow) {
        const bambooEnv = getBackdropEnvTex('bamboo');
        if (scene.environment !== bambooEnv) scene.environment = bambooEnv;
        if (!prevMomosLookActive) {
          camera.fov = 31;
          camera.updateProjectionMatrix();
          controls.minPolarAngle = Math.PI * 0.16;
          if (st.tableView) {
            camera.position.set(0.18, 2.35, 6.4);
            controls.target.set(0.0, -1.04, 0.08);
          } else {
            camera.position.set(0.18, 1.85, 6.2);
            controls.target.set(0.0, -0.78, 0.05);
          }
          controls.update();
          prevMomosLookActive = true;
        }
      } else if (momoShowcaseEnvNow) {
        const momoEnv = getBackdropEnvTex('momoPlate');
        if (scene.environment !== momoEnv) scene.environment = momoEnv;
        renderer.toneMappingExposure = 1.0;
        keyLight.position.set(-4.2, 7.2, 3.8);
        keyLight.color.setHex(0xffe9cf);
        keyLight.intensity = 1.95;
        hemiLight.color.setHex(0xdce4ee);
        hemiLight.groundColor.setHex(0x1b1d22);
        hemiLight.intensity = 0.56;
        rimLight.position.set(4.5, 4.2, -4.0);
        rimLight.color.setHex(0xffdfc0);
        rimLight.intensity = 0.92;
        pinkAccentLight.intensity = 0.22;
        if (!prevMomoLookActive) {
          camera.fov = 30;
          camera.updateProjectionMatrix();
          controls.minPolarAngle = Math.PI * 0.14;
          if (st.tableView) {
            camera.position.set(0.14, 4.45, 4.42);
            controls.target.set(0.0, -1.32, 0.14);
          } else {
            camera.position.set(0.14, 3.65, 4.25);
            controls.target.set(0.0, -0.68, 0.06);
          }
          controls.update();
          prevMomoLookActive = true;
        }
      } else if (darjeelingShowcaseEnvNow) {
        const darjeelingEnv = getBackdropEnvTex('darjeelingStudio');
        if (scene.environment !== darjeelingEnv) scene.environment = darjeelingEnv;
        renderer.toneMappingExposure = 1.0;
        keyLight.position.set(-4.4, 7.0, 3.6);
        keyLight.color.setHex(0xffe9cf);
        keyLight.intensity = 1.88;
        hemiLight.color.setHex(0xdce4ee);
        hemiLight.groundColor.setHex(0x181614);
        hemiLight.intensity = 0.52;
        rimLight.position.set(4.2, 4.0, -4.0);
        rimLight.color.setHex(0xf2cca8);
        rimLight.intensity = 0.86;
        pinkAccentLight.intensity = 0.16;
        if (!prevDarjeelingLookActive) {
          camera.fov = 30;
          camera.updateProjectionMatrix();
          controls.minPolarAngle = Math.PI * 0.14;
          if (st.tableView) {
            camera.position.set(0.16, 4.12, 4.02);
            controls.target.set(0.0, -1.24, 0.10);
          } else {
            camera.position.set(0.16, 3.45, 3.92);
            controls.target.set(0.0, -0.58, 0.05);
          }
          controls.update();
          prevDarjeelingLookActive = true;
        }
      } else if (spiritShowcaseEnvNow) {
        const spiritEnv = getBackdropEnvTex('spirit');
        if (scene.environment !== spiritEnv) scene.environment = spiritEnv;
        renderer.toneMappingExposure = 1.08;
        keyLight.position.set(-4.6, 6.2, 4.2);
        keyLight.color.setHex(0xffe6c4);
        keyLight.intensity = 2.05;
        hemiLight.color.setHex(0xf4e8d8);
        hemiLight.groundColor.setHex(0x20120a);
        hemiLight.intensity = 0.58;
        rimLight.position.set(4.8, 3.6, -4.4);
        rimLight.color.setHex(0xd8e8ff);
        rimLight.intensity = 1.65;
        pinkAccentLight.color.setHex(0xffaa4d);
        pinkAccentLight.position.set(0.6, -0.4, -3.6);
        pinkAccentLight.intensity = 0.85;
        if (!prevSpiritLookActive) {
          const isNarrow = viewW < 768;
          camera.fov = st.tableView ? (isNarrow ? 37 : 35) : isNarrow ? 36 : 33;
          camera.updateProjectionMatrix();
          controls.minPolarAngle = st.tableView ? Math.PI * 0.22 : Math.PI * 0.26;
          if (st.tableView) {
            camera.position.set(0.24, 0.72, isNarrow ? 12.8 : 10.6);
            controls.target.set(-0.12, -1.26, -0.05);
          } else {
            camera.position.set(0.24, 0.36, isNarrow ? 12.6 : 10.4);
            controls.target.set(-0.12, -1.10, -0.05);
          }
          controls.update();
          prevSpiritLookActive = true;
        }
      } else if (
        !studioActiveNow &&
        !nagpurActiveNow &&
        !orchardActiveNow &&
        !roastActiveNow &&
        !cafeActiveNow &&
        !dumActiveNow &&
        !bambooActiveNow &&
        !dynastyActiveNow &&
        !glacialActiveNow &&
        !emeraldActiveNow &&
        !momoCascadeActiveNow &&
        scene.environment !== baseEnvMap
      ) {
        scene.environment = baseEnvMap;
      }
      const exitedMomoOrDarjeeling =
        (!momosShowcaseEnvNow && prevMomosLookActive) ||
        (!momoShowcaseEnvNow && prevMomoLookActive) ||
        (!darjeelingShowcaseEnvNow && prevDarjeelingLookActive) ||
        (!spiritShowcaseEnvNow && prevSpiritLookActive);
      if (!momosShowcaseEnvNow && prevMomosLookActive) {
        prevMomosLookActive = false;
      }
      if (!momoShowcaseEnvNow && prevMomoLookActive) {
        prevMomoLookActive = false;
      }
      if (!darjeelingShowcaseEnvNow && prevDarjeelingLookActive) {
        prevDarjeelingLookActive = false;
      }
      if (!spiritShowcaseEnvNow && prevSpiritLookActive) {
        prevSpiritLookActive = false;
      }
      if (
        exitedMomoOrDarjeeling &&
        !momosShowcaseEnvNow &&
        !momoShowcaseEnvNow &&
        !darjeelingShowcaseEnvNow &&
        !spiritShowcaseEnvNow &&
        !studioActiveNow &&
        !nagpurActiveNow &&
        !orchardActiveNow &&
        !roastActiveNow &&
        !cafeActiveNow &&
        !dumActiveNow &&
        !bambooActiveNow &&
        !dynastyActiveNow &&
        !glacialActiveNow &&
        !emeraldActiveNow &&
        !momoCascadeActiveNow
      ) {
        renderer.toneMappingExposure = 1.04;
        keyLight.position.set(5, 6.5, 6);
        keyLight.color.setHex(0xfff9f0);
        keyLight.intensity = baseLightIntensities[1];
        hemiLight.color.setHex(0xe0f7ff);
        hemiLight.groundColor.setHex(0x16382f);
        hemiLight.intensity = baseLightIntensities[0];
        rimLight.position.set(-5.5, 3, -4.5);
        rimLight.color.setHex(0xa5f3fc);
        rimLight.intensity = baseLightIntensities[3];
        pinkAccentLight.color.setHex(0xfde8f2);
        pinkAccentLight.position.set(-2.5, -2.2, 4.2);
        pinkAccentLight.intensity = baseLightIntensities[4];
        controls.minPolarAngle = st.tableView ? Math.PI * 0.22 : Math.PI * 0.28;
        camera.fov = st.tableView ? 36 : 32;
        camera.updateProjectionMatrix();
        const aspRestore = viewW / Math.max(1, viewH);
        camera.position.copy(getCamPos(aspRestore, st.tableView));
        controls.target.copy(getCamTarget(st.tableView));
        controls.update();
      }

      const renderedByCafe = cafeActiveNow && cafeCtrl ? cafeCtrl.render() : false;
      if (
        !renderedByStudio &&
        !renderedByOrchard &&
        !renderedByCafe &&
        !renderedByDum &&
        !renderedByBamboo &&
        !renderedByDynasty &&
        !renderedByGlacial &&
        !renderedByEmerald &&
        !renderedByMomoCascade
      ) {
        renderer.render(scene, camera);
      }

      // Dynamic resolution scaling + ?perf=1 diagnostic overlay (4 Hz throttled)
      const frameMs = rawDtSec * 1000;
      if (frameMs > 0 && frameMs < 250) {
        frameStats.record(frameMs);
      }
      const snapNow = frameStats.getSnapshot();
      if (!isSoftwareGl && snapNow.sampleCount >= 24) {
        const modeNow = getEffectiveMode();
        const budget = frameBudgetMs(modeNow === 'ultra' ? detectedRefreshHz : 60);
        const changed = stepDynamicResolution(dynResState, snapNow.avgMs, snapNow.p95Ms, {
          budgetMs: budget,
          minScale: 0.5,
          maxScale: 1.0,
          step: 0.05,
        });
        if (changed) {
          applyResolutionAndQuality(viewW, viewH);
        }
      }
      if (showPerfOverlay && now - lastPerfOverlayEmitMs >= 250) {
        lastPerfOverlayEmitMs = now;
        const activeSkinIdNow = st.activeSkins[turnState.toFlavor] ?? null;
        const bluePerf = activeHero === ZERO_LIME_FLAVOR_ID && blueSkinManager
          ? blueSkinManager.getPerfSnapshot()
          : null;
        setPerfOverlayData({
          skinId: activeSkinIdNow,
          qualityMode: getEffectiveMode(),
          fps: snapNow.fps,
          avgMs: snapNow.avgMs,
          p95Ms: snapNow.p95Ms,
          p99Ms: snapNow.p99Ms,
          refreshHz: detectedRefreshHz,
          renderScale: dynResState.renderScale,
          bufferWidth: renderer.domElement.width,
          bufferHeight: renderer.domElement.height,
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          skinUpdateMs: bluePerf?.updateCostMs ?? 0,
          gpuMs: null,
          stepDownLevel: dynResState.stepDownLevel,
        });
      }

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
          anyActivePetals ||
          Math.abs(canSpinKickVel) > 0.05 ||
          botanicalController.needsAnimationTick ||
          starSkyElapsedSec >= 0 ||
          (campaSkinEquipped && campaStudioLoading && !campaStudio) ||
          Boolean(campaStudio?.isFadingOut()) ||
          (nagpurSkinEquipped && nagpurLoading && !nagpurCtrl) ||
          Boolean(nagpurCtrl?.isExiting()) ||
          Boolean(nagpurCtrl?.isIntroOrTransition()) ||
          (orchardSkinEquipped && orchardLoading && !orchardCtrl) ||
          Boolean(orchardCtrl?.isExiting()) ||
          Boolean(orchardCtrl?.isIntroOrTransition()) ||
          (roastSkinEquipped && roastLoading && !roastCtrl) ||
          Boolean(roastCtrl?.isIntroOrTransition()) ||
          (cafeSkinEquipped && cafeLoading && !cafeCtrl) ||
          Boolean(cafeCtrl?.isIntroOrTransition()) ||
          (!dumCtrl?.isPaused() &&
            (Boolean(dumCtrl?.isExiting()) || Boolean(dumCtrl?.isIntroOrTransition()))) ||
          (!bambooCtrl?.isPaused() &&
            (Boolean(bambooCtrl?.isExiting()) || Boolean(bambooCtrl?.isIntroOrTransition()))) ||
          (!dynastyCtrl?.isPaused() &&
            (Boolean(dynastyCtrl?.isExiting()) || Boolean(dynastyCtrl?.isIntroOrTransition()))) ||
          (glacialSkinEquipped && glacialLoading && !glacialCtrl) ||
          Boolean(glacialCtrl?.isExiting()) ||
          Boolean(glacialCtrl?.isIntroOrTransition()) ||
          (emeraldSkinEquipped && emeraldLoading && !emeraldCtrl) ||
          Boolean(emeraldCtrl?.isExiting()) ||
          Boolean(emeraldCtrl?.isIntroOrTransition()) ||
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
      cancelRefreshDetect();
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
      window.removeEventListener('deviceorientation', handleDeviceOrientation);
      window.removeEventListener('keydown', handleIntroSkipKey);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.style.cursor = '';
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      blueSkinManager?.dispose();
      blueSkinManager = null;
      campaStudio?.dispose();
      campaStudio = null;
      nagpurCtrl?.dispose();
      nagpurCtrl = null;
      orchardCtrl?.dispose();
      orchardCtrl = null;
      if (orchardControllerRef) orchardControllerRef.current = null;
      if (import.meta.env.DEV && typeof window !== 'undefined') {
        delete (window as unknown as { __orchardSeek?: unknown }).__orchardSeek;
      }
      roastCtrl?.dispose();
      roastCtrl = null;
      cafeCtrl?.dispose();
      cafeCtrl = null;
      dumCtrl?.dispose();
      dumCtrl = null;
      if (dumControllerRef) dumControllerRef.current = null;
      bambooCtrl?.dispose();
      bambooCtrl = null;
      if (bambooControllerRef) bambooControllerRef.current = null;
      dynastyCtrl?.dispose();
      dynastyCtrl = null;
      if (dynastyControllerRef) dynastyControllerRef.current = null;
      glacialCtrl?.dispose();
      glacialCtrl = null;
      if (glacialControllerRef) glacialControllerRef.current = null;
      emeraldCtrl?.dispose();
      emeraldCtrl = null;
      if (emeraldControllerRef) emeraldControllerRef.current = null;
      disposeMomoTierSkin();
      momoCascadeCtrl?.dispose();
      momoCascadeCtrl = null;
      if (momoControllerRef) momoControllerRef.current = null;
      if (import.meta.env.DEV && typeof window !== 'undefined') {
        delete (window as unknown as { __dumSeek?: unknown }).__dumSeek;
        delete (window as unknown as { __bambooSeek?: unknown }).__bambooSeek;
        delete (window as unknown as { __dynastySeek?: unknown }).__dynastySeek;
        delete (window as unknown as { __glacialSeek?: unknown }).__glacialSeek;
        delete (window as unknown as { __emeraldSeek?: unknown }).__emeraldSeek;
        delete (window as unknown as { __momoSeek?: unknown }).__momoSeek;
      }
      for (const h of Object.values(backdropEnvCache)) {
        h?.dispose();
      }
      if (studioControllerRef) studioControllerRef.current = null;
      onCanvasReadyRef.current?.(null);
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
      momosRig.dispose();
      momosTexPack.dispose();
      momoRig.dispose();
      momoPlateTexPack.dispose();
      momoStoneTableGeo.dispose();
      momoStoneTableMat.dispose();
      darjeelingFriedRig.dispose();
      darjeelingSteamedRig.dispose();
      darjeelingTexPack.dispose();
      darjeelingPlankTable.dispose();
      spiritRig.dispose();
      tableRig.dispose();
      sharedBerryRes.dispose();
      classicTex.dispose();
      blueTex.dispose();
      coffeeLabelTex.dispose();
      coffeeBeanMaps.map.dispose();
      coffeeBeanMaps.bumpMap.dispose();
      hibiscusMaps.map.dispose();
      hibiscusMaps.bumpMap.dispose();
      coffeeFlowerMaps.map.dispose();
      coffeeFlowerMaps.bumpMap.dispose();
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
      copperMaps.normalMap?.dispose();
      disposeMaterialLabCache();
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
    sceneHooksRef.current?.setSpiritOptions(spiritChoice, iceCubes, spiritAudioMuted);
  }, [spiritChoice, iceCubes, spiritAudioMuted]);

  useEffect(() => {
    sceneHooksRef.current?.wakeRender(1600);
  }, [autoSpin, exploded, botanicalsEnabled, reduceEffects, viewMode, activeSkins, orchardApplyToken, roastApplyToken, cafeApplyToken, dumApplyToken, bambooApplyToken, dynastyApplyToken, glacialApplyToken, emeraldApplyToken, spiritChoice, iceCubes]);

  useEffect(() => {
    sceneHooksRef.current?.applyQualityMode();
  }, [resolvedQualityMode, reduceEffects]);

  useEffect(() => {
    if (skinCartPulseSignal !== lastSkinCartPulseRef.current) {
      lastSkinCartPulseRef.current = skinCartPulseSignal;
      sceneHooksRef.current?.pulseActiveSkin('cartPulse');
    }
  }, [skinCartPulseSignal]);

  return (
    <>
      <div
        ref={mountRef}
        data-testid="soda-3d-canvas"
        className={
          containerClassName ??
          'fixed inset-0 w-full h-full overflow-hidden z-10 pointer-events-auto'
        }
        aria-label="Interactive 3D レストラン Resutoran Showcase"
      />
      {showPerfOverlay && <PerfOverlay visible={showPerfOverlay} data={perfOverlayData} />}
    </>
  );
}
