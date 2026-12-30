/**
 * Pure configuration, palette, budgets, and SI-unit constants for the
 * "Dynasty Lantern" Legendary HOLO skin (Veg Steamed Momos: flavor `momos`,
 * skin id `momos-dynasty-lantern`).
 * ZERO Three.js imports so this module runs directly under `node:test`.
 */

export const DYNASTY_TARGET_ITEM_ID = 'momos';
export const DYNASTY_LANTERN_SKIN_ID = 'momos-dynasty-lantern';
export const DYNASTY_LANTERN_VERSION = 1;

export type DynastyQualityTier = 'HIGH' | 'LOW';

export interface DynastyTierSpec {
  readonly tier: DynastyQualityTier;
  readonly petalCount: number;
  readonly lanternCount: number;
  readonly steamCount: number;
  readonly enablePostShader: boolean;
  readonly enableReflector: boolean;
  readonly shadowMapSize: number;
  readonly textureMaxSize: number;
  readonly momoUSegs: number;
  readonly momoVSegs: number;
}

export const DYNASTY_QUALITY_SPECS: Record<DynastyQualityTier, DynastyTierSpec> = {
  HIGH: {
    tier: 'HIGH',
    petalCount: 72,
    lanternCount: 6,
    steamCount: 64,
    enablePostShader: true,
    enableReflector: true,
    shadowMapSize: 1024,
    textureMaxSize: 512,
    momoUSegs: 40,
    momoVSegs: 24,
  },
  LOW: {
    tier: 'LOW',
    petalCount: 28,
    lanternCount: 4,
    steamCount: 32,
    enablePostShader: false,
    enableReflector: false,
    shadowMapSize: 512,
    textureMaxSize: 512,
    momoUSegs: 32,
    momoVSegs: 20,
  },
};

export const DYNASTY_UNITS_PER_METER = 10.0;
export const DYNASTY_TABLE_TOP_Y_SCENE = -0.34;

export function dynastyMetersToScene(meters: number): number {
  return meters * DYNASTY_UNITS_PER_METER;
}

export function dynastySceneToMeters(sceneUnits: number): number {
  return sceneUnits / DYNASTY_UNITS_PER_METER;
}

export const DYNASTY_PHYSICS = {
  fixedStepSec: 1 / 120,
  maxSubstepsPerFrame: 8,
  maxFrameDtSec: 0.05,
  gravityMps2: 9.81,
  airDragPetal: 2.35,
  petalMassKg: 0.00018,
  // Serving lacquer tray dimensions (scene units, 10 units = 1 m)
  trayWidthScene: 4.55,
  trayDepthScene: 3.15,
  trayThicknessScene: 0.085,
  trayRimHeightScene: 0.175,
  traySlideStartXScene: 3.6,
  trayRestXScene: 0.0,
  trayRestZScene: 0.12,
  // Steamer basket & lid resting on top of the lacquer tray
  basketRadiusM: 0.104,
  basketHeightM: 0.056,
  lidMassKg: 0.24,
  lidClosedYLocal: 0.44, // relative to tray inner floor
  lidRestXLocal: -2.24,
  lidRestZLocal: -0.92,
  lidRestYawRad: 0.48,
  lidRestitution: 0.28, // strictly < 1 so nothing bounces higher than it fell
  trayRestitution: 0.22,
  // Stone garden lantern (tōrō) seated on gravel bank rear-left
  toroPosXScene: -3.55,
  toroPosZScene: -2.15,
  // Bronze incense burner seated rear-right
  burnerPosXScene: 3.10,
  burnerPosZScene: -1.78,
  // Verlet pendulum chain for hanging red silk lanterns
  lanternCordSegments: 4,
  lanternCordLengthM: 0.11,
  lanternDamping: 0.985,
  lanternConstraintIters: 4,
  sharedWindBaseX: 0.14,
  sharedWindBaseZ: 0.04,
} as const;

/**
 * 12.2-second 6-shot intro + 22 s idle outro matching DUM_TIMING / BAMBOO_TIMING style.
 */
export const MOMOS_DYNASTY_TIMING = {
  shot1StartSec: 0.0,
  shot1EndSec: 1.4, // Dark, ink-wash mist only, single faint ember glow
  shot2StartSec: 1.4,
  shot2EndSec: 3.4, // Lanterns ignite one by one, left to right
  shot3StartSec: 3.4,
  shot3EndSec: 5.2, // Lacquer tray slides into place; stone lantern warms up
  shot4StartSec: 5.2,
  shot4EndSec: 7.8, // Steamer lid lifts away; steam bursts into serpentine curl (~1 s hold)
  shot5StartSec: 7.8,
  shot5EndSec: 10.0, // Cherry & plum petals drift across; steam thins naturally
  shot6StartSec: 10.0,
  shot6EndSec: 12.2, // Camera settles at reference product-photo hero angle
  introTotalSec: 12.2,
  outroIdleSec: 22.0,
  outroTransitionSec: 2.4,
  outroMessage: 'Two empires. One warm table.',
} as const;

export const DYNASTY_LAYER_TIMES = {
  emberPulseStartSec: 0.0,
  lanternIgniteStartSec: 1.45,
  lanternIgniteEndSec: 3.35,
  traySlideStartSec: 3.42,
  traySlideEndSec: 4.95,
  toroWarmStartSec: 3.55,
  toroWarmEndSec: 5.15,
  lidLiftStartSec: 5.25,
  lidLiftEndSec: 6.75,
  steamBurstStartSec: 5.32,
  steamDragonHoldStartSec: 6.15,
  steamDragonHoldEndSec: 7.25,
  steamThinStartSec: 7.65,
  steamThinEndSec: 9.85,
  petalsStartSec: 7.75,
  petalsFullSec: 9.35,
} as const;

/**
 * Every periodic shader & motion frequency strictly below 3.0 Hz
 * (REALISM_RULES.md §5 / MAX_SAFE_FLICKER_HZ).
 */
export const DYNASTY_FREQUENCIES_HZ = {
  lanternSwayHz: 0.24,
  windGustHz: 0.11,
  toroFlickerAHz: 0.92,
  toroFlickerBHz: 1.65,
  steamCurlHz: 0.28,
  steamSwayHz: 0.18,
  petalFlutterHz: 1.35,
  mistDriftHz: 0.055,
  emberBreatheHz: 0.42,
  incenseWispHz: 0.16,
} as const;

export const DYNASTY_MAX_SAFE_FLICKER_HZ = 3.0;

/** Strict resource budgets matching SKIN_BUDGETS intent. */
export const DYNASTY_BUDGETS = {
  maxTriangles: 25_000,
  maxDrawCalls: 8,
  maxMemoryMb: 256,
} as const;

/**
 * Palette discipline (REALISM_RULES.md §5):
 * Two main colours: Vermilion Red & Lacquer Black.
 * One accent: Antique Gold.
 * Cool Ink-Wash Blue-Grey reserved strictly for the far background.
 */
export const DYNASTY_PALETTE = {
  vermilion: '#C82D1E',
  vermilionLantern: '#DF3A25',
  vermilionDeep: '#8E1B11',
  lacquerBlack: '#141010',
  lacquerWood: '#1B1411',
  antiqueGold: '#D4A843',
  goldRim: '#ECC86E',
  inkNightTop: '#0B121C',
  inkMistMid: '#1C2838',
  inkMountainFar: '#27364A',
  lanternWarmKey: '#FFB86C', // ~2700 K warm lantern light
  steamLanternTint: '#FFE3C2', // warm-tinted steam, never neutral grey
  cherryPetal: '#F8D4DC',
  plumPetal: '#DF7A96',
  toroStone: '#6E6962',
  toroGlow: '#FFAC4E',
  gravelDry: '#6D6B66',
  bronzeAged: '#6E5535',
} as const;

export function isDynastyLanternEnabledForItem(itemId: string): boolean {
  return itemId === DYNASTY_TARGET_ITEM_ID;
}
