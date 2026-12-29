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

/** Palette: two main colours (citrus leaf green + ripe mandarin orange) and one accent (amber sun). */
export const ORCHARD_PALETTE = {
  deepLeafGreen: '#4F7A2A',
  leafSunlit: '#6E9448',
  ripeOrange: '#E8872A',
  peelDeep: '#C96B1B',
  amberAccent: '#FBBF24',
  pithCream: '#F7EDD1',
  barkBrown: '#6F5E48',
  timberWarm: '#735136',
  timberWet: '#3C2719',
  skyGoldLow: '#FFE7B3',
  skyGoldHigh: '#3A5866',
  sunGlow: '#FFF0D8',
} as const;

/** Real physical scale calibrated identically to createCoffeeCanRig (-1.425..+1.425 = 2.85 scene units). */
export const ORCHARD_CAN_HEIGHT_M = 0.13;
export const ORCHARD_CAN_HEIGHT_SCENE = 2.85;
export const ORCHARD_UNITS_PER_METER = ORCHARD_CAN_HEIGHT_SCENE / ORCHARD_CAN_HEIGHT_M; // ~21.923
export const ORCHARD_CAN_RADIUS_M = 0.0285; // ~57 mm slim 250 ml can diameter
export const ORCHARD_CAN_BOTTOM_Y_SCENE = -1.15;
export const ORCHARD_TABLE_TOP_Y_M = -0.0005; // Table surface sits flush beneath the can chime
export const ORCHARD_ORANGE_RADIUS_M = 0.029; // ~58 mm Nagpur mandarin matching 57 mm slim can
export const ORCHARD_ORANGE_OBLATE_Y = 0.915; // Real mandarin Y oblate ratio (0.90-0.93)
export const ORCHARD_ORANGE_MASS_KG = 0.175;
export const ORCHARD_SLICE_RADIUS_M = 0.0265;
export const ORCHARD_SLICE_THICKNESS_M = 0.008; // 8 mm juicy fresh-cut orange wheel (spec: 7-9 mm)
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
  orangeRestitution: 0.35,
  orangeFriction: 0.6,
  minOrangePairSpacingM: 0.0085, // >= 8 mm between settled fruit surfaces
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
  readonly orangeSegsW: number;
  readonly orangeSegsH: number;
  readonly leafSegsX: number;
  readonly leafSegsY: number;
  readonly enableTranslucency: boolean;
  readonly enableMotionBlur: boolean;
  readonly enableJuicePuddle: boolean;
  readonly enablePostShader: boolean;
  readonly textureSize: 256 | 512;
}

export const ORCHARD_TIER_ORDER: readonly OrchardQualityTier[] = ['LOW', 'MID', 'HIGH', 'ULTRA'];

export const ORCHARD_TIER_SPECS: Record<OrchardQualityTier, OrchardTierSpec> = {
  LOW: {
    tier: 'LOW',
    stormOrangeCount: 18,
    segmentCount: 7,
    leafCount: 34,
    splashDropCount: 64,
    splashSheetCount: 8,
    orchardTreeCount: 18,
    condensationDropCount: 24,
    orangeSegsW: 48,
    orangeSegsH: 36,
    leafSegsX: 8,
    leafSegsY: 12,
    enableTranslucency: false,
    enableMotionBlur: false,
    enableJuicePuddle: false,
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
    orangeSegsW: 64,
    orangeSegsH: 48,
    leafSegsX: 10,
    leafSegsY: 14,
    enableTranslucency: true,
    enableMotionBlur: true,
    enableJuicePuddle: true,
    enablePostShader: true,
    textureSize: 256,
  },
  HIGH: {
    tier: 'HIGH',
    stormOrangeCount: 28,
    segmentCount: 8,
    leafCount: 56,
    splashDropCount: 128,
    splashSheetCount: 12,
    orchardTreeCount: 30,
    condensationDropCount: 42,
    orangeSegsW: 64,
    orangeSegsH: 48,
    leafSegsX: 10,
    leafSegsY: 14,
    enableTranslucency: true,
    enableMotionBlur: true,
    enableJuicePuddle: true,
    enablePostShader: true,
    textureSize: 512,
  },
  ULTRA: {
    tier: 'ULTRA',
    stormOrangeCount: 32,
    segmentCount: 8,
    leafCount: 66,
    splashDropCount: 150,
    splashSheetCount: 14,
    orchardTreeCount: 36,
    condensationDropCount: 54,
    orangeSegsW: 64,
    orangeSegsH: 48,
    leafSegsX: 10,
    leafSegsY: 14,
    enableTranslucency: true,
    enableMotionBlur: true,
    enableJuicePuddle: true,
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
