/**
 * Single source of truth for the Campa Cola Can studio upgrade.
 * Pure TypeScript (no Three.js imports) so node:test runs directly via tsx.
 */

export const STUDIO_UPGRADE_ALL = false;
export const TARGET_ITEM_ID = 'campaColaCan' as const;

export type QualityTier = 'ULTRA' | 'HIGH' | 'MEDIUM' | 'LOW' | 'MINIMAL';
export const QUALITY_TIER_ORDER: readonly QualityTier[] = [
  'ULTRA',
  'HIGH',
  'MEDIUM',
  'LOW',
  'MINIMAL',
];

export const STORAGE_KEYS = {
  quality: 'resutoran_v1_quality',
  botanicals: 'resutoran_v1_botanicals',
  cinematic: 'resutoran_v1_cinematic',
  audioFizz: 'resutoran_v1_audio_fizz',
} as const;

/**
 * Exact lathe profile vertices from `createCoffeeCanRig` in src/three/proceduralModels.ts.
 * Coordinates are [radius, y] in local can scene units.
 */
export interface LathePoint {
  readonly r: number;
  readonly y: number;
}

export const CAMPA_CAN_MODEL_SPEC = {
  /** Body cylinder sleeve (56 radial segs in createCoffeeCanRig) */
  bodyPoints: [
    { r: 0.47, y: -1.3 },
    { r: 0.55, y: -1.19 },
    { r: 0.558, y: -1.1 },
    { r: 0.558, y: 1.06 },
    { r: 0.542, y: 1.15 },
    { r: 0.482, y: 1.25 },
  ] as readonly LathePoint[],
  /** Tapered neck collar */
  shoulderPoints: [
    { r: 0.482, y: 1.25 },
    { r: 0.448, y: 1.34 },
    { r: 0.458, y: 1.39 },
  ] as readonly LathePoint[],
  /** Rolled top chine rim torus */
  topRim: {
    majorRadius: 0.462,
    tubeRadius: 0.025,
    centerY: 1.4,
  },
  /** Recessed aluminum lid plate */
  lidPoints: [
    { r: 0.452, y: 1.388 },
    { r: 0.39, y: 1.348 },
    { r: 0.31, y: 1.33 },
    { r: 0.27, y: 1.338 },
    { r: 0.0, y: 1.338 },
  ] as readonly LathePoint[],
  /** Domed bottom chime & concave punt */
  bottomPoints: [
    { r: 0.0, y: -1.3 },
    { r: 0.28, y: -1.35 },
    { r: 0.415, y: -1.42 },
    { r: 0.455, y: -1.39 },
    { r: 0.47, y: -1.3 },
  ] as readonly LathePoint[],
  /** Real scored drinking opening beside the pull tab */
  opening: {
    center: [0, 1.342, 0.14] as readonly [number, number, number],
    baseRadius: 0.11,
    scaleX: 0.84,
    scaleZ: 1.18,
  },
  /** Beveled stay-on pull tab oriented box bounds */
  pullTab: {
    center: [0, 1.36, -0.055] as readonly [number, number, number],
    halfExtents: [0.088, 0.015, 0.235] as readonly [number, number, number],
  },
  /** Center rivet */
  rivet: {
    center: [0, 1.36, -0.018] as readonly [number, number, number],
    radius: 0.037,
    height: 0.028,
  },
  /** Label UV vertical band in scene units */
  labelBand: {
    minY: -1.16,
    maxY: 1.12,
    frontAzimuthRad: 0,
  },
} as const;

export const CAMPA_CAN_PHYSICAL_DEFAULTS = {
  /** Slim 250 ml aluminum can height (meters), overrides units-per-meter ratio */
  heightM: 0.135,
  /** Nominal body diameter (meters) — runtime derives exact r(y) from lathe profile */
  bodyDiameterM: 0.058,
  /** Nominal lid diameter (meters) */
  lidDiameterM: 0.052,
  /** Printed aluminum restitution */
  restitution: 0.15,
  /** Printed aluminum Coulomb friction */
  friction: 0.35,
  /** Surface coldness (0..1) controlling condensation & drip trails */
  coldness: 0.65,
} as const;

export function getModelHeightUnits(): number {
  const topY =
    CAMPA_CAN_MODEL_SPEC.topRim.centerY + CAMPA_CAN_MODEL_SPEC.topRim.tubeRadius;
  const bottomY = Math.min(...CAMPA_CAN_MODEL_SPEC.bottomPoints.map((p) => p.y));
  return topY - bottomY;
}

export function getModelMinYUnits(): number {
  return Math.min(...CAMPA_CAN_MODEL_SPEC.bottomPoints.map((p) => p.y));
}

export function getSceneUnitsPerMeter(heightM: number = CAMPA_CAN_PHYSICAL_DEFAULTS.heightM): number {
  return getModelHeightUnits() / heightM;
}

export function getDerivedCanMetrics(heightM: number = CAMPA_CAN_PHYSICAL_DEFAULTS.heightM) {
  const heightUnits = getModelHeightUnits();
  const unitsPerMeter = heightUnits / heightM;
  const maxBodyRUnits = Math.max(...CAMPA_CAN_MODEL_SPEC.bodyPoints.map((p) => p.r));
  const lidRUnits =
    CAMPA_CAN_MODEL_SPEC.topRim.majorRadius + CAMPA_CAN_MODEL_SPEC.topRim.tubeRadius;
  const openingRxUnits =
    CAMPA_CAN_MODEL_SPEC.opening.baseRadius * CAMPA_CAN_MODEL_SPEC.opening.scaleX;
  const openingRzUnits =
    CAMPA_CAN_MODEL_SPEC.opening.baseRadius * CAMPA_CAN_MODEL_SPEC.opening.scaleZ;
  const openingMeanRadiusUnits = Math.sqrt(openingRxUnits * openingRzUnits);
  return {
    heightUnits,
    heightM,
    unitsPerMeter,
    maxBodyRUnits,
    bodyDiameterM: (2 * maxBodyRUnits) / unitsPerMeter,
    lidRUnits,
    lidDiameterM: (2 * lidRUnits) / unitsPerMeter,
    openingCenterUnits: CAMPA_CAN_MODEL_SPEC.opening.center,
    openingRadiusUnits: openingMeanRadiusUnits,
    openingRadiusM: openingMeanRadiusUnits / unitsPerMeter,
    openingCenterM: [
      CAMPA_CAN_MODEL_SPEC.opening.center[0] / unitsPerMeter,
      (CAMPA_CAN_MODEL_SPEC.opening.center[1] - getModelMinYUnits()) / unitsPerMeter,
      CAMPA_CAN_MODEL_SPEC.opening.center[2] / unitsPerMeter,
    ] as [number, number, number],
  };
}

/**
 * White hibiscus with crimson throat botanical spec (real SI units).
 */
export const HIBISCUS_CONFIG = {
  diameterM: 0.10,
  budDiameterM: 0.056,
  massKg: 0.006,
  budMassKg: 0.003,
  budRatio: 0.5,
  /** Approximate effective thickness (meters) for inertia tensor */
  thicknessM: 0.012,
  /** Max flower lifetime before soft recycle (seconds) */
  lifetimeSec: 25,
  /** Colors matching white hibiscus with crimson throat */
  colors: {
    throatCore: '#B3122F',
    throatHalo: '#F27A8C',
    petalWhite: '#FCFBF8',
    petalRimShade: '#E8E4DE',
    anther: '#F6E08E',
    antherTip: '#C94452',
    stigma: '#B8182E',
    calyx: '#3E6B2C',
    leaf: '#2D5A27',
  },
  /** Petal secondary-motion spring (damping ratio 0.15, 6–14 Hz) */
  petalSpring: {
    dampingRatio: 0.15,
    minFreqHz: 6,
    maxFreqHz: 14,
  },
} as const;

/**
 * Shared studio table layout (scene units relative to envHandle.root where can bottom sits at y = -1.425).
 * Single source of truth for environmentAndTable.ts rendering and hibiscusPhysics.ts collisions.
 */
export const STUDIO_TABLE_LAYOUT = {
  /** Walnut table top surface in envHandle.root coordinates */
  tableYInEnv: -1.467,
  /** Can bottom Y in envHandle.root coordinates */
  canBottomYInEnv: -1.425,
  /** Coaster cylinder top radius & height (scene units) */
  coasterRadiusUnits: 0.76,
  coasterBottomRadiusUnits: 0.78,
  coasterHeightUnits: 0.042,
  /** 5 irregular frosted ice cubes flanking the can (never blocking center label) */
  icePlacements: [
    { x: -1.16, z: 0.42, s: 0.92, ry: 0.4 },
    { x: -0.92, z: -0.45, s: 0.76, ry: 1.2 },
    { x: 1.08, z: 0.38, s: 0.88, ry: -0.55 },
    { x: 1.34, z: -0.18, s: 0.68, ry: 0.92 },
    { x: -1.48, z: -0.05, s: 0.64, ry: 2.0 },
  ] as ReadonlyArray<{ readonly x: number; readonly z: number; readonly s: number; readonly ry: number }>,
  /** Bounding sphere radius factor per unit ice cube scale (scene units) */
  iceSphereRadiusFactor: 0.255,
  /** Center height offset factor above table surface per unit ice cube scale (scene units) */
  iceCenterHeightFactor: 0.145,
} as const;

export const PHYSICS_CONFIG = {
  fixedDt: 1 / 120,
  maxStepsPerFrame: 4,
  maxSpeedMps: 12,
  maxAngularSpeedRadPerSec: 28,
  gravityMps2: 9.80665,
  airDensityKgM3: 1.225,
  airDynamicViscosityPaS: 1.81e-5,
  petalDensityKgM3: 520,
  /** Falling-plate aerodynamic coefficients tuned so 6 g / 0.10 m disc hits ~3.0 m/s terminal speed flat */
  liftCoeffA: 0.92,
  dragCoeffB: 0.86,
  dragCoeffC: 0.50, // flat-plate CD = B + C = 1.36 -> v_t ≈ 3.00 m/s
  addedMassCoeff: 0.35,
  /** Studio updraft fan directly under turntable center */
  updraft: {
    w0Mps: 6.0,
    heightM: 0.9,
    jetRadiusM: 0.2,
  },
  /** Fizz plume from the can's real drinking opening */
  fizzPlume: {
    exitSpeedMps: 1.15,
    decayHeightM: 0.28,
    spreadRate: 0.18,
  },
  /** Slow vortex swirl & curl-noise turbulence */
  swirlStrength: 0.16,
  curlStrength: 0.08,
  /** Explode gust radial impulse decay constant (seconds) */
  explodeGustTauSec: 0.6,
  explodeGustSpeedMps: 2.2,
  /** Table plane collision (SI meters relative to can bottom y = 0) */
  table: {
    restitution: 0.15,
    friction: 0.6,
    rollingResistance: 0.08,
    sleepLinearSpeedMps: 0.018,
    sleepAngularSpeedRadS: 0.08,
    sleepHoldSec: 0.45,
  },
  flowerRestitution: 0.42,
} as const;

export interface TierSpec {
  readonly tier: QualityTier;
  readonly flowerCount: number;
  readonly labelResolution: 1024 | 2048 | 4096;
  readonly hibiscusAtlasSize: 512 | 1024;
  readonly maxMemoryMB: number;
  readonly pixelRatioCap: number;
  readonly shadowMapSize: 512 | 1024 | 2048;
  readonly enableRectAreaLights: boolean;
  readonly enablePlanarReflection: boolean;
  readonly enableIceTransmission: boolean;
  readonly enablePostProcessing: boolean;
  readonly enableAO: boolean;
  readonly enableDOF: boolean;
  readonly enableLightShafts: boolean;
  readonly dustMoteCount: number;
  readonly fizzBubbleCount: number;
  readonly dripTrailCount: number;
  readonly bloomLOD: 0 | 1 | 2;
  readonly useMSAA: boolean;
}

export const TIER_SPECS: Record<QualityTier, TierSpec> = {
  ULTRA: {
    tier: 'ULTRA',
    flowerCount: 11,
    labelResolution: 4096,
    hibiscusAtlasSize: 1024,
    maxMemoryMB: 180,
    pixelRatioCap: 2.0,
    shadowMapSize: 2048,
    enableRectAreaLights: true,
    enablePlanarReflection: true,
    enableIceTransmission: true,
    enablePostProcessing: true,
    enableAO: true,
    enableDOF: true,
    enableLightShafts: true,
    dustMoteCount: 60,
    fizzBubbleCount: 40,
    dripTrailCount: 5,
    bloomLOD: 0,
    useMSAA: true,
  },
  HIGH: {
    tier: 'HIGH',
    flowerCount: 9,
    labelResolution: 2048,
    hibiscusAtlasSize: 1024,
    maxMemoryMB: 110,
    pixelRatioCap: 1.75,
    shadowMapSize: 1024,
    enableRectAreaLights: true,
    enablePlanarReflection: true,
    enableIceTransmission: true,
    enablePostProcessing: true,
    enableAO: true,
    enableDOF: true,
    enableLightShafts: true,
    dustMoteCount: 60,
    fizzBubbleCount: 32,
    dripTrailCount: 4,
    bloomLOD: 0,
    useMSAA: false,
  },
  MEDIUM: {
    tier: 'MEDIUM',
    flowerCount: 6,
    labelResolution: 2048,
    hibiscusAtlasSize: 512,
    maxMemoryMB: 60,
    pixelRatioCap: 1.5,
    shadowMapSize: 1024,
    enableRectAreaLights: false,
    enablePlanarReflection: true,
    enableIceTransmission: false,
    enablePostProcessing: true,
    enableAO: false,
    enableDOF: false,
    enableLightShafts: false,
    dustMoteCount: 28,
    fizzBubbleCount: 24,
    dripTrailCount: 3,
    bloomLOD: 1,
    useMSAA: false,
  },
  LOW: {
    tier: 'LOW',
    flowerCount: 4,
    labelResolution: 1024,
    hibiscusAtlasSize: 512,
    maxMemoryMB: 30,
    pixelRatioCap: 1.0,
    shadowMapSize: 512,
    enableRectAreaLights: false,
    enablePlanarReflection: false,
    enableIceTransmission: false,
    enablePostProcessing: false,
    enableAO: false,
    enableDOF: false,
    enableLightShafts: false,
    dustMoteCount: 0,
    fizzBubbleCount: 20,
    dripTrailCount: 3,
    bloomLOD: 2,
    useMSAA: false,
  },
  MINIMAL: {
    tier: 'MINIMAL',
    flowerCount: 0,
    labelResolution: 1024,
    hibiscusAtlasSize: 512,
    maxMemoryMB: 16,
    pixelRatioCap: 1.0,
    shadowMapSize: 512,
    enableRectAreaLights: false,
    enablePlanarReflection: false,
    enableIceTransmission: false,
    enablePostProcessing: false,
    enableAO: false,
    enableDOF: false,
    enableLightShafts: false,
    dustMoteCount: 0,
    fizzBubbleCount: 0,
    dripTrailCount: 0,
    bloomLOD: 2,
    useMSAA: false,
  },
};

export interface StudioTuning {
  coldness: number;
  windW0: number;
  bloomIntensity: number;
  vignetteStrength: number;
  grainStrength: number;
  chromaticAberrationPx: number;
  dofStrength: number;
  posterWordOpacity: number;
  cinematicEnabled: boolean;
  audioFizzEnabled: boolean;
  audioFizzVolume: number;
}

export const DEFAULT_STUDIO_TUNING: StudioTuning = {
  coldness: CAMPA_CAN_PHYSICAL_DEFAULTS.coldness,
  windW0: PHYSICS_CONFIG.updraft.w0Mps,
  bloomIntensity: 0.1,
  vignetteStrength: 0.25,
  grainStrength: 0.015,
  chromaticAberrationPx: 0.6,
  dofStrength: 0.55,
  posterWordOpacity: 0.045,
  cinematicEnabled: true,
  audioFizzEnabled: false,
  audioFizzVolume: 0.2,
};

export function isStudioEnabledForItem(itemId: string): boolean {
  if (STUDIO_UPGRADE_ALL) return true;
  return itemId === TARGET_ITEM_ID;
}

export const IDLE_DISPOSE_DELAY_MS = 10_000;
