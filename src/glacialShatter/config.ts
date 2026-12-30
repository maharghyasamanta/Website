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
export const GLACIAL_VERSION = 1;

export type GlacialQualityTier = 'HIGH' | 'LOW';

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
}

export const GLACIAL_QUALITY_SPECS: Record<GlacialQualityTier, GlacialTierSpec> = {
  HIGH: {
    tier: 'HIGH',
    crystalCount: 48,
    shardCount: 28,
    settledShardCount: 9,
    dustCount: 96,
    mistCount: 16,
    enablePostShader: true,
    enableReflector: true,
    shadowMapSize: 1024,
    textureMaxSize: 1024,
  },
  LOW: {
    tier: 'LOW',
    crystalCount: 24,
    shardCount: 18,
    settledShardCount: 6,
    dustCount: 44,
    mistCount: 10,
    enablePostShader: false,
    enableReflector: false,
    shadowMapSize: 512,
    textureMaxSize: 512,
  },
};

/**
 * Shot list mirroring `DUM_TIMING`:
 *  1. Quiet beat (0.0–1.0 s): can presented normally, ambient cold mist curls in
 *  2. Frost creep (1.0–3.0 s): rime crystals branch inward from all 4 screen edges
 *  3. Full whiteout (3.0–4.2 s): opaque frosted ice/white held breath
 *  4. Shatter burst (4.2–6.0 s): fracture from near can outward, SI rigid shards fly out
 *  5. Settle (6.0–7.5 s): last wisps/dust fade, condensation beads brighten, UI returns
 *  6. Hero reveal (7.5–9.0 s): crisp sharp label, zero grain/blur/frost in LABEL_SAFE_ZONE
 *  7. Outro idle loop (9.0 s+): slow ambient cold fog & rare frost-crackle sparkle (< 3 Hz)
 */
export const GLACIAL_TIMING = {
  quietStartSec: 0.0,
  quietEndSec: 1.0,
  frostStartSec: 1.0,
  frostEndSec: 3.0,
  whiteoutStartSec: 3.0,
  whiteoutEndSec: 4.2,
  shatterStartSec: 4.2,
  shatterEndSec: 6.0,
  settleStartSec: 6.0,
  settleEndSec: 7.5,
  heroStartSec: 7.5,
  heroEndSec: 9.0,
  introTotalSec: 9.0,
  exitFadeSec: 0.45,
} as const;

export const GLACIAL_LAYER_TIMES = {
  mistCurlInStartSec: 0.12,
  mistCurlInFullSec: 1.15,
  shellWrapStartSec: 1.35,
  shellWrapEndSec: 2.95,
  whiteoutFullHoldStartSec: 3.0,
  whiteoutFullHoldEndSec: 4.18,
  crackPrecursorStartSec: 3.88,
  crackPrecursorEndSec: 4.2,
  shatterBurstStartSec: 4.2,
  shatterOverlayClearSec: 5.55,
  dustFadeStartSec: 5.85,
  dustFadeEndSec: 7.45,
  condensationStartSec: 6.0,
  condensationFullSec: 7.45,
  uiReturnStartSec: 6.05,
  uiReturnEndSec: 7.55,
} as const;

/**
 * All periodic shader/motion frequencies for Glacial Shatter in Hz.
 * Strictly capped under `MAX_SAFE_FLICKER_HZ` (3.0 Hz).
 */
export const GLACIAL_FREQUENCIES_HZ = {
  coldFogDrift: 0.14, // ~7.1 s cycle
  fogCurlWave: 0.22, // ~4.5 s cycle
  frostSparkle: 1.15, // occasional crystal glints (< 3 Hz)
  crackPulse: 1.85, // gentle precursor warmth pulse (< 3 Hz)
  microSway: 0.18, // subtle chilled mist sway (< 3 Hz)
} as const;

/**
 * SI physics constants converted directly via the canonical can profile scale
 * (`SCENE_UNITS_PER_METER` from `src/skins/config.ts`).
 */
export const GLACIAL_PHYSICS = {
  fixedStepSec: 1 / 120,
  maxSubstepsPerFrame: 8,
  maxFrameDtSec: 0.05,
  gravityMps2: 9.81,
  airDensityKgM3: 1.34, // cold air ~ -10 C
  iceDensityKgM3: 917,
  shardRestitution: 0.34,
  shardFloorRestitution: 0.26,
  shardFloorFriction: 0.72,
  shardDragCoeff: 0.92,
  dustDragCoeff: 2.8,
  tableTopYScene: SODA_CAN_MIN_Y_SCENE, // -1.28: exact flush seat for can base
  tableRadiusM: 0.34,
  canRadiusM: 0.67 * METERS_PER_SCENE_UNIT, // exact max body radius from SODA_CAN_BODY_POINTS
  canHalfHeightM: (SODA_CAN_MAX_Y_SCENE - SODA_CAN_MIN_Y_SCENE) * 0.5 * METERS_PER_SCENE_UNIT,
  canCenterYM: (SODA_CAN_MIN_Y_SCENE + (SODA_CAN_MAX_Y_SCENE - SODA_CAN_MIN_Y_SCENE) * 0.5) * METERS_PER_SCENE_UNIT,
  labelHalfAngleRad: LABEL_SAFE_ZONE.halfAngleRad,
  sceneUnitsPerMeter: SCENE_UNITS_PER_METER,
  metersPerSceneUnit: METERS_PER_SCENE_UNIT,
} as const;

/** Shared lighting direction & intensity plan across backdrop, can, shell, shards, and fog. */
export const GLACIAL_LIGHTING = {
  // Cold overcast key from upper-left front
  keyDir: [-0.58, 0.62, 0.53] as readonly [number, number, number],
  keyColorHex: '#DCEEFF',
  keyIntensity: 2.85,
  // Cool sky/ground hemisphere fill (~3:1 key-to-fill ratio)
  hemiSkyHex: '#8FBDE6',
  hemiGroundHex: '#182433',
  hemiIntensity: 0.88,
  // Crisp cold rim separation behind the can
  rimDir: [0.46, 0.42, -0.78] as readonly [number, number, number],
  rimColorHex: '#A6D6FA',
  rimIntensity: 1.45,
  // Single warm accent: practical amber light leaking through ice cracks
  accentPos: [-1.15, -0.35, 1.05] as readonly [number, number, number],
  accentColorHex: '#F5A65B',
  accentBaseIntensity: 0.65,
  accentCrackPeakIntensity: 2.6,
} as const;

/**
 * Two main colours + one accent only:
 *   Main 1: Glacier Blue
 *   Main 2: Frost White
 *   Accent: Warm Amber / Gold crack leak
 */
export const GLACIAL_PALETTE = {
  // Main 1: Glacier Blue
  glacierDeep: '#0B1624',
  glacierMid: '#1B4D7E',
  glacierBright: '#5BA4CF',
  glacierIce: '#9CD3F0',
  // Main 2: Frost White
  frostBase: '#C9DFEE',
  frostBright: '#EAF4FB',
  frostWhiteout: '#F5FAFE',
  // Accent: Warm Amber crack/cola leak
  accentAmber: '#F5A65B',
  accentGold: '#FFD29A',
  // Stage ground: Dark cold slate
  slateBase: '#121B26',
  slateGrain: '#1C2938',
} as const;

/** Re-export exact lathe profile references so sceneRig never uses a cylinder stand-in. */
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
