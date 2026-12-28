/**
 * Pure configuration constants for the "Nagpur Sunrise" Holo Skin
 * (flavor: campaOrange, skin: campa-orange-nagpur-sunrise).
 * ZERO Three.js imports so node:test runs directly via tsx.
 */

export const NAGPUR_TARGET_ITEM_ID = 'campaOrange';
export const NAGPUR_SKIN_ID = 'campa-orange-nagpur-sunrise';

/** Real physical scale: the can is ~0.13 m tall. */
export const NAGPUR_CAN_HEIGHT_M = 0.13;
/** Scene height matching createCoffeeCanRig in src/three/proceduralModels.ts (-1.425..+1.425 = 2.85 units). */
export const NAGPUR_CAN_HEIGHT_SCENE = 2.85;
export const NAGPUR_UNITS_PER_METER = NAGPUR_CAN_HEIGHT_SCENE / NAGPUR_CAN_HEIGHT_M; // ~21.923
export const NAGPUR_CAN_BOTTOM_Y_SCENE = -1.425;
export const NAGPUR_CAN_RADIUS_M = 0.0285; // ~57 mm diameter slim 250 ml can
export const NAGPUR_CRATE_TOP_Y_M = -0.002; // crate surface flush right under can chime

/** Exact art-direction palette: Nagpur orchard at golden hour. */
export const NAGPUR_PALETTE = {
  deepLeafGreen: '#1E3F20',
  leafHighlight: '#3A6B35',
  ripeOrange: '#EE7B14',
  pulpAmber: '#F8A92B',
  pithCream: '#FCF4DF',
  amberGold: '#F59E0B',
  cream: '#FEF3C7',
  roseHorizon: '#C96A6B',
  duskIndigo: '#1B1E42',
  coolBlue: '#223659',
  crateWood: '#3A2618',
  crateWet: '#24160E',
  blossomWhite: '#FFFBF2',
  stamenGold: '#F6C42F',
  fireflyGold: '#FFE37A',
} as const;

/** Exact timeline constants (seconds). */
export const NAGPUR_TIMING = {
  /** Intro total duration (skippable by click or key). */
  introTotalSec: 3.0,
  introBlueEndSec: 1.0,
  introSunriseStartSec: 1.0,
  introSunriseEndSec: 2.2,
  introSplitStartSec: 2.2,
  introSplitEndSec: 3.0,

  /** Idle duration without user input before starting outro. */
  idleBeforeOutroSec: 20.0,

  /** Outro total duration (starts after 20 s idle). */
  outroTotalSec: 4.0,
  outroSunSinkEndSec: 1.5,
  outroMergeStartSec: 1.0,
  outroMergeEndSec: 2.5,
  outroSettleStartSec: 2.0,
  outroSettleEndSec: 3.5,
  outroTextStartSec: 3.0,
  outroTextEndSec: 4.0,

  /** Input during dusk plays a 1.0 s sunrise back to hero loop. */
  wakeSunriseSec: 1.0,

  /** Smooth fade-out on item switch or skin off before freeing memory. */
  exitFadeSec: 0.4,
} as const;

/** Exact SI physics constants. */
export const NAGPUR_PHYSICS = {
  fixedDt: 1 / 120,
  maxStepsPerFrame: 6,
  gravityMps2: 9.81,
  airDensityKgM3: 1.225,
  airDynamicViscosityPaS: 1.81e-5,
  /** Wordmark opacity while Nagpur Sunrise is active (~5%). */
  campaWordmarkOpacity: 0.05,
  /** Label exclusion cone half-angle on front (+Z) of can (radians). */
  labelHalfAngleRad: (52 * Math.PI) / 180,
  /** Minimum lateral clearance from can axis in front label corridor (meters). */
  labelClearRadiusM: 0.058,
  /** Vertical band of the front CAMPA label measured from can base (meters). */
  labelMinYM: 0.018,
  labelMaxYM: 0.114,
  /** Smooth speed-limited repulsive steering acceleration (m/s^2) and max speed (m/s). */
  steerMaxAccelMps2: 2.4,
  steerMaxSpeedMps: 0.42,
} as const;

export type NagpurQualityTier = 'LOW' | 'MID' | 'HIGH' | 'ULTRA';

export interface NagpurTierSpec {
  readonly tier: NagpurQualityTier;
  readonly sliceCount: number;
  readonly blossomCount: number;
  readonly leafCount: number;
  readonly maxDroplets: number;
  readonly maxSplashes: number;
  readonly condensationDrops: number;
  readonly fireflyCount: number;
  readonly mistParticles: number;
  readonly enableReflection: boolean;
  readonly textureSize: 256 | 512;
}

export const NAGPUR_TIER_ORDER: readonly NagpurQualityTier[] = ['LOW', 'MID', 'HIGH', 'ULTRA'];

export const NAGPUR_TIER_SPECS: Record<NagpurQualityTier, NagpurTierSpec> = {
  LOW: {
    tier: 'LOW',
    sliceCount: 4,
    blossomCount: 5,
    leafCount: 6,
    maxDroplets: 36,
    maxSplashes: 16,
    condensationDrops: 22,
    fireflyCount: 14,
    mistParticles: 16,
    enableReflection: false,
    textureSize: 256,
  },
  MID: {
    tier: 'MID',
    sliceCount: 4,
    blossomCount: 6,
    leafCount: 7,
    maxDroplets: 56,
    maxSplashes: 24,
    condensationDrops: 32,
    fireflyCount: 20,
    mistParticles: 24,
    enableReflection: true,
    textureSize: 256,
  },
  HIGH: {
    tier: 'HIGH',
    sliceCount: 5,
    blossomCount: 6,
    leafCount: 8,
    maxDroplets: 80,
    maxSplashes: 32,
    condensationDrops: 42,
    fireflyCount: 26,
    mistParticles: 32,
    enableReflection: true,
    textureSize: 512,
  },
  ULTRA: {
    tier: 'ULTRA',
    sliceCount: 5,
    blossomCount: 7,
    leafCount: 8,
    maxDroplets: 110,
    maxSplashes: 40,
    condensationDrops: 56,
    fireflyCount: 34,
    mistParticles: 40,
    enableReflection: true,
    textureSize: 512,
  },
};

export function isNagpurEnabledForItem(itemId: string): boolean {
  return itemId === NAGPUR_TARGET_ITEM_ID;
}

export function nagpurMetersToScene(meters: number): number {
  return meters * NAGPUR_UNITS_PER_METER;
}

export function nagpurCanYMToSceneY(heightFromBaseM: number): number {
  return NAGPUR_CAN_BOTTOM_Y_SCENE + heightFromBaseM * NAGPUR_UNITS_PER_METER;
}
