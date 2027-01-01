/**
 * Pure configuration, timing, physics, quality-tier, and palette constants for
 * the "Glacial Shatter" Holo Skin (Campa Cola Can: flavor id `campaColaCan`,
 * skin id `campa-cola-glacial-shatter`).
 *
 * ZERO Three.js imports so this module runs directly under `node:test`.
 */
import {
  CAMPA_COLA_CAN_FLAVOR_ID,
  LABEL_SAFE_ZONE,
  MAX_SAFE_FLICKER_HZ,
  METERS_PER_SCENE_UNIT,
  SCENE_UNITS_PER_METER,
  SODA_CAN_BODY_MAX_Y_SCENE,
  SODA_CAN_BODY_MIN_Y_SCENE,
  SODA_CAN_BODY_POINTS,
  SODA_CAN_MAX_Y_SCENE,
  SODA_CAN_MIN_Y_SCENE,
  SODA_CAN_OUTER_PROFILE,
} from '../skins/config';

export const GLACIAL_TARGET_ITEM_ID = CAMPA_COLA_CAN_FLAVOR_ID;
export const GLACIAL_SKIN_ID = 'campa-cola-glacial-shatter';
export const GLACIAL_VERSION = 2;

export type GlacialQualityTier = 'HIGH' | 'LOW';
export type GlacialStepDownLevel = 0 | 1 | 2 | 3 | 4;

export interface GlacialTierSpec {
  readonly tier: GlacialQualityTier;
  readonly crystalCount: number;
  readonly shardCount: number;
  readonly settledShardCount: number;
  readonly dustCount: number;
  readonly mistCount: number;
  readonly enablePostShader: boolean;
  readonly enableReflector: boolean;
  readonly shadowMapSize: number;
  readonly textureMaxSize: number;
  readonly beadCount: number;
}

export const GLACIAL_QUALITY_SPECS: Record<GlacialQualityTier, GlacialTierSpec> = {
  HIGH: {
    tier: 'HIGH',
    crystalCount: 48,
    shardCount: 46,
    settledShardCount: 16,
    dustCount: 48,
    mistCount: 3,
    enablePostShader: true,
    enableReflector: true,
    shadowMapSize: 1024,
    textureMaxSize: 1024,
    beadCount: 42,
  },
  LOW: {
    tier: 'LOW',
    crystalCount: 24,
    shardCount: 28,
    settledShardCount: 10,
    dustCount: 24,
    mistCount: 2,
    enablePostShader: false,
    enableReflector: false,
    shadowMapSize: 512,
    textureMaxSize: 512,
    beadCount: 18,
  },
};

/**
 * FREEZE LOOK timeline (total intro: 4.3 s, impact starts at 2.0 s):
 *  1. WIDE (0.0–0.4 s): can alone on dark wet slate, slow push-in
 *  2. Stage 1 — CRYSTALLINE FROST (0.4–1.2 s): fine grain & tiny beads grow inward from edges & bottom; centre clear (Ref B)
 *  3. Stage 2 — THICKENING ICE (1.2–2.0 s): grain consolidates into softly rippled hammered-glass relief with heavy mip-LOD blur, soft clear window fading to dark-indigo blob by 2.0 s (Ref A). ZERO cracks/lines before 2.0 s.
 *  4. IMPACT (2.0–2.3 s): bright white-blue scattering fissures race outward from centre
 *  5. SHATTER (2.3–2.9 s): bevelled Voronoi shards detach keeping frosted front face + polished clear bevelled sides
 *  6. SETTLE (2.9–3.9 s): shards fall, bounce, skid, sleep; subtle cold mist puff; render target released
 *  7. HERO HOLD (3.9–4.3 s+): crisp can reveal, settled bevelled shards, UI fully returned
 */
export const GLACIAL_TIMING = {
  quietStartSec: 0.0,
  quietEndSec: 0.4,
  frostStartSec: 0.4,
  frostEndSec: 1.2,
  whiteoutStartSec: 1.2,
  whiteoutEndSec: 2.0,
  shatterStartSec: 2.0,
  shatterEndSec: 2.9,
  settleStartSec: 2.9,
  settleEndSec: 3.9,
  heroStartSec: 3.9,
  heroEndSec: 4.3,
  introTotalSec: 4.3,
  exitFadeSec: 0.4,
  reducedMotionFadeSec: 0.4,
} as const;

export const GLACIAL_LAYER_TIMES = {
  mistCurlInStartSec: 0.05,
  mistCurlInFullSec: 1.0,
  stage1GrainStartSec: 0.4,
  stage1GrainFullSec: 1.2,
  stage2ReliefStartSec: 1.2,
  stage2ReliefFullSec: 1.95,
  clearWindowHoldEndSec: 1.6,
  clearWindowCloseSec: 2.0,
  // Strictly ZERO cracks/line strokes before impact at 2.0 s
  crackPrecursorStartSec: 2.0,
  crackPrecursorEndSec: 2.12,
  shatterBurstStartSec: 2.0,
  shardDetachStartSec: 2.25,
  shatterOverlayClearSec: 2.85,
  dustFadeStartSec: 2.85,
  dustFadeEndSec: 3.85,
  condensationStartSec: 2.9,
  condensationFullSec: 3.9,
  uiReturnStartSec: 3.0,
  uiReturnEndSec: 3.95,
} as const;

/**
 * All periodic shader/motion frequencies for Glacial Shatter in Hz.
 * Strictly capped under `MAX_SAFE_FLICKER_HZ` (3.0 Hz).
 */
export const GLACIAL_FREQUENCIES_HZ = {
  coldFogDrift: 0.14,
  fogCurlWave: 0.22,
  frostSparkle: 1.05,
  crackPulse: 1.65,
  microSway: 0.18,
} as const;

export const GLACIAL_FROST_OPTICS = {
  maxBlurLod: 5.0,
  maxDispersionPx: 1.5,
  maxRefractStrength: 0.038,
  maxSparkleFraction: 0.018, // <= ~1.8% of pixels
  frostedFaceRoughnessMin: 0.5,
  frostedFaceRoughnessMax: 0.7,
  polishedBevelRoughness: 0.05,
  iceIor: 1.31,
} as const;

/**
 * SI physics constants converted directly via the canonical can profile scale.
 */
export const GLACIAL_PHYSICS = {
  fixedStepSec: 1 / 120,
  maxSubstepsPerFrame: 8,
  maxFrameDtSec: 0.05,
  gravityMps2: 9.81,
  airDensityKgM3: 1.34,
  iceDensityKgM3: 917,
  shardRestitution: 0.34,
  shardFloorRestitution: 0.26,
  shardFloorFriction: 0.72,
  shardDragCoeff: 0.92,
  dustDragCoeff: 2.8,
  tableTopYScene: SODA_CAN_MIN_Y_SCENE,
  tableRadiusM: 0.34,
  canRadiusM: 0.67 * METERS_PER_SCENE_UNIT,
  canHalfHeightM: (SODA_CAN_MAX_Y_SCENE - SODA_CAN_MIN_Y_SCENE) * 0.5 * METERS_PER_SCENE_UNIT,
  canCenterYM:
    (SODA_CAN_MIN_Y_SCENE + (SODA_CAN_MAX_Y_SCENE - SODA_CAN_MIN_Y_SCENE) * 0.5) *
    METERS_PER_SCENE_UNIT,
  labelHalfAngleRad: LABEL_SAFE_ZONE.halfAngleRad,
  sceneUnitsPerMeter: SCENE_UNITS_PER_METER,
  metersPerSceneUnit: METERS_PER_SCENE_UNIT,
} as const;

/** Shared lighting direction & intensity plan matching reference A's cool-teal + warm practical glow. */
export const GLACIAL_LIGHTING = {
  keyDir: [-0.58, 0.62, 0.53] as readonly [number, number, number],
  keyColorHex: '#DCEEFF',
  keyIntensity: 2.9,
  hemiSkyHex: '#8FBDE6',
  hemiGroundHex: '#12202e',
  hemiIntensity: 0.85,
  rimDir: [0.46, 0.42, -0.78] as readonly [number, number, number],
  rimColorHex: '#9FD6F2',
  rimIntensity: 1.65,
  // Warm practical light behind upper-left that turns into the warm blurry glow in Ref A
  accentPos: [-1.45, 0.72, -1.25] as readonly [number, number, number],
  accentColorHex: '#FFD5A8',
  accentBaseIntensity: 1.85,
  accentCrackPeakIntensity: 3.1,
} as const;

/** Color targets derived directly from Reference A (rippled teal-blue) & Reference B (fine grey-blue frost). */
export const GLACIAL_PALETTE = {
  frostThinTint: '#8fd0e6',
  frostThickTint: '#1f5f74',
  frostDeepBottom: '#0b222e',
  frostGrainGreyBlue: '#b8ced9',
  warmGlowHex: '#ffdfbf',
  glacierDeep: '#091522',
  glacierMid: '#1f5f74',
  glacierBright: '#8fd0e6',
  glacierIce: '#cfe8ff',
  frostBase: '#c6dce8',
  frostBright: '#ebf5fc',
  frostWhiteout: '#e8f4fa',
  accentAmber: '#ffd5a8',
  accentGold: '#ffdfbf',
  slateBase: '#0e151d',
  slateGrain: '#182430',
} as const;

export const GLACIAL_CAN_PROFILE = {
  bodyPoints: SODA_CAN_BODY_POINTS,
  outerProfile: SODA_CAN_OUTER_PROFILE,
  bodyMinYScene: SODA_CAN_BODY_MIN_Y_SCENE,
  bodyMaxYScene: SODA_CAN_BODY_MAX_Y_SCENE,
  minYScene: SODA_CAN_MIN_Y_SCENE,
  maxYScene: SODA_CAN_MAX_Y_SCENE,
  labelSafeZone: LABEL_SAFE_ZONE,
  maxSafeFlickerHz: MAX_SAFE_FLICKER_HZ,
} as const;

export function glacialMetersToScene(meters: number): number {
  return meters * SCENE_UNITS_PER_METER;
}

export function glacialSceneToMeters(sceneUnits: number): number {
  return sceneUnits * METERS_PER_SCENE_UNIT;
}

export function isGlacialEnabledForItem(itemId: string): boolean {
  return itemId === GLACIAL_TARGET_ITEM_ID;
}
