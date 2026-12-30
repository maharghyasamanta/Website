/**
 * Shared pure-logic constants for the modular Holo Skins system.
 * ZERO Three.js imports so this module runs directly under `node:test`.
 */

export const SKINS_REQUIRE_UNLOCK = false;

export const SKIN_UI_LABEL = 'Holo Skins';
export const SKIN_TOP_TIER_TAG = 'HOLO';

/** Target flavor id for Zero Lime read verbatim from src/data/flavors.ts */
export const ZERO_LIME_FLAVOR_ID = 'blue';

/** Target flavor id for Campa Cola Can read verbatim from src/data/flavors.ts */
export const CAMPA_COLA_CAN_FLAVOR_ID = 'campaColaCan';

/** Equippable HOLO studio skin id for Campa Cola Can */
export const CAMPA_VIOLET_BLOOM_SKIN_ID = 'campa-cola-violet-bloom';

/** Second equippable HOLO skin id for Campa Cola Can */
export const GLACIAL_SHATTER_SKIN_ID = 'campa-cola-glacial-shatter';

/** Third equippable HOLO skin id for Campa Cola Can */
export const EMERALD_SOVEREIGN_SKIN_ID = 'campa-cola-emerald-sovereign';

/** Target flavor id for Campa Orange read verbatim from src/data/flavors.ts */
export const CAMPA_ORANGE_FLAVOR_ID = 'campaOrange';

/** Equippable HOLO skin id for Campa Orange */
export const NAGPUR_SUNRISE_SKIN_ID = 'campa-orange-nagpur-sunrise';

/** Second equippable HOLO skin id for Campa Orange */
export const ORCHARD_STORM_SKIN_ID = 'campa-orange-orchard-storm';

/** Target flavor id for Paper Boat Zero Sparkling Coffee read verbatim from src/data/flavors.ts */
export const COFFEE_FLAVOR_ID = 'coffee';

/** Equippable HOLO skin id for Sparkling Coffee */
export const ROAST_VORTEX_SKIN_ID = 'coffee-roast-vortex';

/** Second equippable HOLO skin id for Sparkling Coffee */
export const MIDNIGHT_CAFE_SKIN_ID = 'coffee-midnight-cafe';

/** Target flavor id for Chicken Biriyani read verbatim from src/data/flavors.ts */
export const BIRIYANI_FLAVOR_ID = 'biriyani';

/** Equippable HOLO skin id for Chicken Biriyani */
export const DUM_REVEAL_SKIN_ID = 'biryani-dum-reveal';

/** Target flavor id for Veg Steamed Momos read verbatim from src/data/flavors.ts */
export const MOMOS_FLAVOR_ID = 'momos';

/** Equippable HOLO skin id for Veg Steamed Momos */
export const BAMBOO_UNVEIL_SKIN_ID = 'momos-bamboo-unveil';

/** Second equippable HOLO (Legendary) skin id for Veg Steamed Momos */
export const DYNASTY_LANTERN_SKIN_ID = 'momos-dynasty-lantern';

/** Target flavor id for Chicken Pan Fried Momo read verbatim from src/data/flavors.ts */
export const MOMO_FLAVOR_ID = 'momo';

/** COMMON skin id for Chicken Pan Fried Momo */
export const MOMO_SLATE_CLASSIC_SKIN_ID = 'momo-slate-classic';

/** RARE skin id for Chicken Pan Fried Momo */
export const MOMO_TAWA_SIZZLE_SKIN_ID = 'momo-tawa-sizzle';

/** HOLO skin id for Chicken Pan Fried Momo */
export const MOMO_CHILLI_OIL_CASCADE_SKIN_ID = 'momo-chilli-oil-cascade';

/**
 * Shared pure-data plate, momo, and dipping bowl geometry constants
 * mirrored verbatim by `createMomoPlateRig` and all 3 skins for `momo`.
 * Zero Three.js imports.
 */
export type MomoShapeStyle = 'crescent' | 'purse';

export interface MomoPlacementSpec {
  readonly x: number;
  readonly z: number;
  readonly yOffset?: number;
  readonly rotY: number;
  readonly tiltX?: number;
  readonly tiltZ?: number;
  readonly scale: number;
  readonly pleatCount: number;
  readonly charSeed: number;
  readonly style?: MomoShapeStyle;
}

export const MOMO_PLATE = {
  radius: 1.56,
  thickness: 0.145,
  topY: 0.118,
  rimOuterRadius: 1.58,
  rimInnerRadius: 1.36,
  rimPoints: [
    { r: 0.0, y: 0.0 },
    { r: 1.32, y: 0.0 },
    { r: 1.48, y: 0.018 },
    { r: 1.57, y: 0.068 },
    { r: 1.58, y: 0.132 },
    { r: 1.52, y: 0.146 },
    { r: 1.42, y: 0.128 },
    { r: 1.32, y: 0.118 },
    { r: 0.0, y: 0.114 },
  ] as readonly LathePoint[],
  bowlPos: { x: -0.84, y: 0.114, z: 0.22 },
  bowlOuterRadius: 0.44,
  bowlInnerRadius: 0.375,
  bowlHeight: 0.30,
  bowlLipPoints: [
    { r: 0.372, y: 0.285 },
    { r: 0.405, y: 0.304 },
    { r: 0.442, y: 0.292 },
  ] as readonly LathePoint[],
  // 6 large clustered momos (~0.22x plate diameter each, ~60% plate coverage):
  // 4 plump half-moon crescents + 2 rounder purse-style pleated dumplings.
  // Touching/overlapping naturally in upper-center/right two-thirds beside the bowl.
  momoPositions: [
    { x: -0.22, z: -0.66, yOffset: 0.0, rotY: 0.46, tiltX: 0.03, tiltZ: -0.05, scale: 1.07, pleatCount: 12, charSeed: 101, style: 'crescent' },
    { x: 0.40, z: -0.58, yOffset: 0.0, rotY: -0.52, tiltX: 0.05, tiltZ: 0.06, scale: 1.02, pleatCount: 13, charSeed: 202, style: 'purse' },
    { x: -0.05, z: -0.02, yOffset: 0.04, rotY: 1.12, tiltX: -0.08, tiltZ: 0.07, scale: 1.05, pleatCount: 11, charSeed: 303, style: 'purse' },
    { x: 0.78, z: -0.04, yOffset: 0.0, rotY: -1.18, tiltX: 0.04, tiltZ: -0.08, scale: 0.96, pleatCount: 14, charSeed: 404, style: 'crescent' },
    { x: 0.56, z: 0.56, yOffset: 0.0, rotY: 2.34, tiltX: -0.06, tiltZ: -0.05, scale: 1.03, pleatCount: 11, charSeed: 505, style: 'crescent' },
    { x: 0.06, z: 0.72, yOffset: 0.05, rotY: -2.04, tiltX: -0.09, tiltZ: 0.07, scale: 0.98, pleatCount: 10, charSeed: 606, style: 'crescent' },
  ] as readonly MomoPlacementSpec[],
} as const;

/** Physical height of the 350 ml aluminum beverage can in meters. */
export const CAN_PHYSICAL_HEIGHT_M = 0.122;

/**
 * Exact lathe profile points mirroring `createSodaCanRig` in
 * `src/three/proceduralModels.ts` (r, y in scene units).
 * Never hard-code a cylinder — all skin geometry & collision queries
 * sample directly from this profile.
 */
export interface LathePoint {
  readonly r: number;
  readonly y: number;
}

export const SODA_CAN_BOTTOM_POINTS: readonly LathePoint[] = [
  { r: 0.0, y: -1.16 },
  { r: 0.32, y: -1.21 },
  { r: 0.49, y: -1.28 },
  { r: 0.54, y: -1.25 },
  { r: 0.56, y: -1.16 },
];

export const SODA_CAN_BODY_POINTS: readonly LathePoint[] = [
  { r: 0.56, y: -1.16 },
  { r: 0.66, y: -1.04 },
  { r: 0.67, y: -0.96 },
  { r: 0.67, y: 0.88 },
  { r: 0.65, y: 0.98 },
  { r: 0.57, y: 1.12 },
];

export const SODA_CAN_SHOULDER_POINTS: readonly LathePoint[] = [
  { r: 0.57, y: 1.12 },
  { r: 0.53, y: 1.22 },
  { r: 0.54, y: 1.27 },
];

export const SODA_CAN_TOP_RIM_TORUS = {
  majorRadius: 0.545,
  tubeRadius: 0.028,
  centerY: 1.28,
} as const;

export const SODA_CAN_MIN_Y_SCENE = -1.28;
export const SODA_CAN_MAX_Y_SCENE =
  SODA_CAN_TOP_RIM_TORUS.centerY + SODA_CAN_TOP_RIM_TORUS.tubeRadius; // 1.308
export const SODA_CAN_BODY_MIN_Y_SCENE = -1.16;
export const SODA_CAN_BODY_MAX_Y_SCENE = 1.12;
export const SODA_CAN_HEIGHT_SCENE = SODA_CAN_MAX_Y_SCENE - SODA_CAN_MIN_Y_SCENE; // 2.588

/** Single source of truth converting physical meters to scene units. */
export const SCENE_UNITS_PER_METER = SODA_CAN_HEIGHT_SCENE / CAN_PHYSICAL_HEIGHT_M;
export const METERS_PER_SCENE_UNIT = CAN_PHYSICAL_HEIGHT_M / SODA_CAN_HEIGHT_SCENE;

/** Full outer profile ordered bottom-to-top for radial sampling & collision. */
export const SODA_CAN_OUTER_PROFILE: readonly LathePoint[] = [
  { r: 0.49, y: -1.28 },
  { r: 0.54, y: -1.25 },
  ...SODA_CAN_BODY_POINTS,
  { r: 0.53, y: 1.22 },
  { r: 0.54, y: 1.27 },
  { r: 0.573, y: 1.28 },
  { r: 0.545, y: 1.308 },
];

/**
 * Label-safe zone on the front (+Z) of the can body.
 * No trunk, root, blossom, or opaque foil may enter this band.
 */
export const LABEL_SAFE_ZONE = {
  halfAngleRad: (55 * Math.PI) / 180,
  halfAngleDeg: 55,
  bodyHeightStartFraction: 0.25,
  bodyHeightEndFraction: 0.80,
  minYScene:
    SODA_CAN_BODY_MIN_Y_SCENE +
    (SODA_CAN_BODY_MAX_Y_SCENE - SODA_CAN_BODY_MIN_Y_SCENE) * 0.25, // -0.59
  maxYScene:
    SODA_CAN_BODY_MIN_Y_SCENE +
    (SODA_CAN_BODY_MAX_Y_SCENE - SODA_CAN_BODY_MIN_Y_SCENE) * 0.80, // +0.664
  minYM:
    (SODA_CAN_BODY_MIN_Y_SCENE +
      (SODA_CAN_BODY_MAX_Y_SCENE - SODA_CAN_BODY_MIN_Y_SCENE) * 0.25 -
      SODA_CAN_MIN_Y_SCENE) *
    METERS_PER_SCENE_UNIT,
  maxYM:
    (SODA_CAN_BODY_MIN_Y_SCENE +
      (SODA_CAN_BODY_MAX_Y_SCENE - SODA_CAN_BODY_MIN_Y_SCENE) * 0.80 -
      SODA_CAN_MIN_Y_SCENE) *
    METERS_PER_SCENE_UNIT,
} as const;

export const SKIN_TIMING = {
  dissolveCrossfadeSec: 0.5,
  idleDisposeDelaySec: 10.0,
  scanSweepPeriodSec: 6.0,
  scanBandWidthM: 0.012,
  idleSwayFreqAHz: 0.15,
  idleSwayFreqBHz: 0.23,
  idleSwayAmpDeg: 2.0,
  blossomBreatheAmp: 0.015,
  equipSequenceSec: 1.2,
  recallSequenceSec: 0.65,
  cartPulseSec: 0.9,
  selectPulseSec: 0.55,
} as const;

/**
 * All periodic skin shader & motion frequencies in Hz.
 * Strictly capped below 3.0 Hz to avoid photosensitive flicker risk.
 */
export const SKIN_FREQUENCIES_HZ = {
  scanSweep: 1 / SKIN_TIMING.scanSweepPeriodSec, // ~0.167 Hz
  idleSwayA: SKIN_TIMING.idleSwayFreqAHz, // 0.15 Hz
  idleSwayB: SKIN_TIMING.idleSwayFreqBHz, // 0.23 Hz
  blossomBreathe: 0.18, // 0.18 Hz
  sparkleTwinkle: 0.51, // ~0.51 Hz (omega ~3.20 rad/s)
  thinFilmDrift: 0.01, // 0.01 Hz
  strandWindX: 0.143, // ~0.9 rad/s
  strandWindZ: 0.103, // ~0.65 rad/s
  petalFlutter: 1.45, // gentle edge flex wave (< 3 Hz)
  petalShimmer: 0.42, // slow pearlescent sheen shift (< 3 Hz)
  breezeSweep: 0.095, // sweeping diagonal wind cycle (~10.5 s period)
  bokehTwinkle: 0.34, // dreamy soft ambient mote pulse (~3 s period)
} as const;

export const MAX_SAFE_FLICKER_HZ = 3.0;

/** Exact Y offsets mirrored from `setExplodedAmount` in `src/three/proceduralModels.ts`. */
export const CAN_EXPLODE_OFFSETS = {
  pullTabY: 0.75,
  rivetY: 0.52,
  topRimY: 0.38,
  lidPlateY: 0.28,
  shoulderY: 0.14,
  bodyY: 0,
  bottomChimeY: -0.34,
} as const;

export const SKIN_BUDGETS = {
  maxTriangles: 25_000,
  maxDrawCalls: 8,
  desktopMaxPetals: 120,
  mobileMaxPetals: 40,
  reducedMaxPetals: 0,
  minTrunkClearanceM: 0.0008, // 0.8 mm
} as const;

export const SKIN_PALETTE = {
  sakuraWhite: '#FFFFFF',
  sakuraPalePink: '#F9D3DE',
  sakuraBlushPink: '#F4B6C8',
  sakuraCoralLight: '#F26B4F',
  sakuraCoralDeep: '#E4452F',
  barkDark: '#4A3426',
  barkHighlight: '#6B4A36',
  rockBase: '#5A4A3E',
  mossAccent: '#6E7B45',
  holoRim: '#FFD9E4',
  zeroLimeBody: '#0F2E8C',
} as const;

export function metersToScene(meters: number): number {
  return meters * SCENE_UNITS_PER_METER;
}

export function sceneToMeters(sceneUnits: number): number {
  return sceneUnits * METERS_PER_SCENE_UNIT;
}

export function canHeightMetersToSceneY(heightFromBaseM: number): number {
  return SODA_CAN_MIN_Y_SCENE + heightFromBaseM * SCENE_UNITS_PER_METER;
}

export function sceneYToCanHeightMeters(sceneY: number): number {
  return (sceneY - SODA_CAN_MIN_Y_SCENE) * METERS_PER_SCENE_UNIT;
}
