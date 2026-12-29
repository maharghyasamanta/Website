/**
 * Pure configuration constants, shot timeline boundaries, and SI physical
 * parameters for the "Orchard Storm" Holo Skin
 * (flavor: campaOrange, skin: campa-orange-orchard-storm).
 *
 * ZERO Three.js imports so node:test runs directly under tsx.
 */

export const ORCHARD_TARGET_ITEM_ID = 'campaOrange';
export const ORCHARD_SKIN_ID = 'campa-orange-orchard-storm';

/** One sentence: the feeling the viewer should remember. */
export const ORCHARD_ONE_IDEA = 'This drink comes straight from the orchard.';

/** Palette: two main colours (deep leaf green + ripe orange) and one accent (warm amber sun). */
export const ORCHARD_PALETTE = {
  deepLeafGreen: '#1C3D1E',
  leafSunlit: '#35682D',
  ripeOrange: '#F27405',
  peelDeep: '#C84E04',
  amberAccent: '#FBBF24',
  pithCream: '#FDF4DC',
  timberWarm: '#563722',
  timberWet: '#321E12',
  skyGoldLow: '#FFE7B3',
  skyGoldHigh: '#274337',
  sunGlow: '#FFF4D2',
} as const;

/** Real physical scale calibrated identically to createCoffeeCanRig (-1.425..+1.425 = 2.85 scene units). */
export const ORCHARD_CAN_HEIGHT_M = 0.13;
export const ORCHARD_CAN_HEIGHT_SCENE = 2.85;
export const ORCHARD_UNITS_PER_METER = ORCHARD_CAN_HEIGHT_SCENE / ORCHARD_CAN_HEIGHT_M; // ~21.923
export const ORCHARD_CAN_RADIUS_M = 0.0285; // ~57 mm slim 250 ml can diameter
export const ORCHARD_CAN_BOTTOM_Y_SCENE = -1.15;
export const ORCHARD_TABLE_TOP_Y_M = -0.0005; // Table surface sits flush beneath the can chime
export const ORCHARD_ORANGE_RADIUS_M = 0.029; // ~58 mm Nagpur mandarin matching 57 mm slim can
export const ORCHARD_ORANGE_MASS_KG = 0.175;
export const ORCHARD_GOLDEN_ANGLE_RAD = (137.507764 * Math.PI) / 180;

/**
 * Exact 10.0 s Shot List (full-screen above page UI until Shot 9 return):
 * 1  0.0-1.8  WIDE: orchard rows, low sun upper left, slow push-in.
 * 2  1.8-2.5  CLOSE: one ripe orange on branch, quiet beat, stem snaps, fall.
 * 3  2.5      MATCH CUT on the fall into product stage (no can yet).
 * 4  2.5-4.3  MEDIUM: gust left-to-right brings leaves & oranges, foreground blurred.
 * 5  4.3-5.4  RING: oranges circle target can stand spot.
 * 6  5.4-6.2  COLUMN: ring tightens into 137.5° spiral, shrinking oranges to ~1/3.
 * 7  6.2-6.9  SPLASH: ballistic juice crown bursts and hides fruit-to-can swap.
 * 8  6.9-8.2  HERO: real 3D can turns out of splash, settles still, pull tab clicks.
 * 9  8.2-10.0 SETTLE: oranges/segments/leaves land beside can; page UI returns.
 */
export const ORCHARD_TIMING = {
  shot1EndSec: 1.8,
  shot2EndSec: 2.5,
  stemSnapSec: 2.16, // ~0.36 s quiet beat on the branch before falling into 2.5 s match cut
  shot4EndSec: 4.3,
  shot5EndSec: 5.4,
  shot6EndSec: 6.2,
  shot7EndSec: 6.9,
  canSwapSec: 6.46, // Completely hidden inside peak splash crown
  shot8EndSec: 8.2,
  tabClickSec: 7.72, // Short still beat (7.38–7.72 s) before pull tab clicks
  introTotalSec: 10.0,
  uiReturnStartSec: 8.2,
  uiReturnEndSec: 9.45,

  /** Post-intro idle sunset transition after 20 s without user input. */
  idleBeforeSunsetSec: 20.0,
  sunsetFadeSec: 3.5,
  wakeDaylightSec: 1.0,
  exitFadeSec: 0.38,
} as const;

/** Exact SI aerodynamic & collision constants. */
export const ORCHARD_PHYSICS = {
  fixedDt: 1 / 120,
  maxStepsPerFrame: 6,
  gravityMps2: 9.81,
  airDensityKgM3: 1.225,
  dragCoeffOrange: 0.47,
  dragCoeffSegment: 0.72,
  dragCoeffLeaf: 1.15,
  dragCoeffDrop: 0.47,
  /** Vortex angular momentum constant omega = k / r^2 capped to maxOmegaRadPerSec. */
  vortexK: 0.145,
  vortexMinR: 0.038,
  vortexMaxOmega: 26.0,
  /** Restitution (< 1 ensures nothing bounces higher than drop height). */
  tableRestitution: 0.26,
  tableFriction: 0.84,
  /** Upper-left sun direction (normalized right-handed vector pointing toward sun). */
  sunDir: [-0.62, 0.58, 0.52] as const,
  /** Front label exclusion corridor (meters & radians). */
  labelHalfAngleRad: (56 * Math.PI) / 180,
  labelSafeRadiusM: 0.072,
} as const;

export type OrchardQualityTier = 'LOW' | 'MID' | 'HIGH' | 'ULTRA';

export interface OrchardTierSpec {
  readonly tier: OrchardQualityTier;
  readonly stormOrangeCount: number;
  readonly segmentCount: number;
  readonly leafCount: number;
  readonly splashDropCount: number;
  readonly splashSheetCount: number;
  readonly orchardTreeCount: number;
  readonly condensationDropCount: number;
  readonly enablePostShader: boolean;
  readonly textureSize: 256 | 512;
}

export const ORCHARD_TIER_ORDER: readonly OrchardQualityTier[] = ['LOW', 'MID', 'HIGH', 'ULTRA'];

export const ORCHARD_TIER_SPECS: Record<OrchardQualityTier, OrchardTierSpec> = {
  LOW: {
    tier: 'LOW',
    stormOrangeCount: 18,
    segmentCount: 6,
    leafCount: 34,
    splashDropCount: 64,
    splashSheetCount: 8,
    orchardTreeCount: 18,
    condensationDropCount: 24,
    enablePostShader: false,
    textureSize: 256,
  },
  MID: {
    tier: 'MID',
    stormOrangeCount: 24,
    segmentCount: 8,
    leafCount: 46,
    splashDropCount: 96,
    splashSheetCount: 10,
    orchardTreeCount: 24,
    condensationDropCount: 32,
    enablePostShader: true,
    textureSize: 256,
  },
  HIGH: {
    tier: 'HIGH',
    stormOrangeCount: 28,
    segmentCount: 10,
    leafCount: 56,
    splashDropCount: 128,
    splashSheetCount: 12,
    orchardTreeCount: 30,
    condensationDropCount: 42,
    enablePostShader: true,
    textureSize: 512,
  },
  ULTRA: {
    tier: 'ULTRA',
    stormOrangeCount: 32,
    segmentCount: 12,
    leafCount: 66,
    splashDropCount: 150,
    splashSheetCount: 14,
    orchardTreeCount: 36,
    condensationDropCount: 54,
    enablePostShader: true,
    textureSize: 512,
  },
};

export function isOrchardEnabledForItem(itemId: string): boolean {
  return itemId === ORCHARD_TARGET_ITEM_ID;
}

export function orchardMetersToScene(meters: number): number {
  return meters * ORCHARD_UNITS_PER_METER;
}

export function orchardCanYMToSceneY(heightFromBaseM: number): number {
  return ORCHARD_CAN_BOTTOM_Y_SCENE + heightFromBaseM * ORCHARD_UNITS_PER_METER;
}
