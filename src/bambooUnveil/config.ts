/**
 * Pure configuration and SI-unit constants for the "Bamboo Unveil" Holo Skin
 * (Veg Steamed Momos: flavor id `momos`, skin id `momos-bamboo-unveil`).
 * Zero Three.js imports so this module runs directly under `node:test`.
 */

export const MOMOS_TARGET_ITEM_ID = 'momos';
export const BAMBOO_UNVEIL_SKIN_ID = 'momos-bamboo-unveil';
export const BAMBOO_UNVEIL_VERSION = 1;

export type BambooQualityTier = 'HIGH' | 'LOW';

export interface BambooTierSpec {
  readonly tier: BambooQualityTier;
  readonly steamCount: number;
  readonly enablePostShader: boolean;
  readonly shadowMapSize: number;
  readonly textureMaxSize: number;
  readonly momoUSegs: number;
  readonly momoVSegs: number;
}

export const BAMBOO_QUALITY_SPECS: Record<BambooQualityTier, BambooTierSpec> = {
  HIGH: {
    tier: 'HIGH',
    steamCount: 56,
    enablePostShader: true,
    shadowMapSize: 1024,
    textureMaxSize: 512,
    momoUSegs: 40,
    momoVSegs: 24,
  },
  LOW: {
    tier: 'LOW',
    steamCount: 30,
    enablePostShader: false,
    shadowMapSize: 512,
    textureMaxSize: 512,
    momoUSegs: 32,
    momoVSegs: 20,
  },
};

export const BAMBOO_PHYSICS = {
  fixedStepSec: 1 / 120,
  maxSubstepsPerFrame: 8,
  maxFrameDtSec: 0.05,
  gravityMps2: 9.81,
  basketRadiusM: 0.104,
  basketHeightM: 0.056,
  lidRestXScene: -1.58,
  lidRestZScene: -1.24,
  lidRestYawRad: 0.52,
  lidClosedYScene: 0.44,
  lidMassKg: 0.24,
  lidSpringStiffness: 34,
  lidSpringDamping: 8.8,
} as const;

export const BAMBOO_UNITS_PER_METER = 10.0;
export const BAMBOO_TABLE_TOP_Y_SCENE = -0.34;

export function bambooMetersToScene(meters: number): number {
  return meters * BAMBOO_UNITS_PER_METER;
}

export function bambooSceneToMeters(sceneUnits: number): number {
  return sceneUnits / BAMBOO_UNITS_PER_METER;
}

export const BAMBOO_TIMING = {
  shot1StartSec: 0.0,
  shot1EndSec: 2.2, // Closed steamer, quiet seam hiss
  shot2StartSec: 2.2,
  shot2EndSec: 5.2, // Lid lifts & arcs to upper-left perch, steam bursts out
  shot3StartSec: 5.2,
  shot3EndSec: 7.4, // Steam thins, camera glides to hero product-photo angle
  shot4StartSec: 7.4,
  shot4EndSec: 9.0, // Soft settle into hero hold
  introTotalSec: 9.0,
  outroIdleSec: 20.0,
  outroTransitionSec: 2.2,
  outroMessage: 'Steamed fresh. Best warm.',
} as const;

export const BAMBOO_LAYER_TIMES = {
  seamHissStartSec: 0.15,
  seamHissEndSec: 2.20,
  lidLiftStartSec: 2.25,
  lidLiftEndSec: 4.15,
  steamBurstStartSec: 2.35,
  steamBurstEndSec: 5.15,
  steamThinStartSec: 5.10,
  steamThinEndSec: 7.35,
} as const;

/** All idle animation frequencies strictly below 3.0 Hz (REALISM_RULES.md §5). */
export const BAMBOO_FREQUENCIES_HZ = {
  steamCurlHz: 0.26,
  steamSwayHz: 0.19,
  ambientWispHz: 0.14,
  keyLightBreatheHz: 0.11,
} as const;

export const BAMBOO_BUDGETS = {
  maxDrawCallsHigh: 80,
  maxTrianglesHigh: 45000,
  maxMemoryMb: 256,
} as const;

export const BAMBOO_PALETTE = {
  bambooHoney: '#C49558',
  bambooSeam: '#784E24',
  momoCream: '#DFD0B4',
  momoShadow: '#B9A484',
  lettuceBright: '#6EA82F',
  lettuceDeep: '#3F7D20',
  chiliRed: '#8B1F0C',
  dishBlack: '#161414',
  slateBase: '#332824',
  steamWarmTint: '#FFF4E2',
} as const;

export function isBambooUnveilEnabledForItem(itemId: string): boolean {
  return itemId === MOMOS_TARGET_ITEM_ID;
}
