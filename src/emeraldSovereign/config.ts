/**
 * Pure configuration, timing, physics, quality tiers, lighting, and palette constants
 * for the "Emerald Sovereign" Holo Skin (Campa Cola Can: flavor id `campaColaCan`,
 * skin id `campa-cola-emerald-sovereign`).
 *
 * Original dark armored sorcerer-tyrant aesthetic — cracked gunmetal plating,
 * emerald arcane fissures, original geometric sigils. Zero copyrighted iconography.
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

export const EMERALD_TARGET_ITEM_ID = CAMPA_COLA_CAN_FLAVOR_ID;
export const EMERALD_SKIN_ID = 'campa-cola-emerald-sovereign';
export const EMERALD_VERSION = 1;

export type EmeraldQualityTier = 'HIGH' | 'LOW';

export interface EmeraldTierSpec {
  readonly tier: EmeraldQualityTier;
  readonly runeMoteCount: number;
  readonly sparkCount: number;
  readonly mistCount: number;
  readonly enablePostShader: boolean;
  readonly enableReflector: boolean;
  readonly shadowMapSize: number;
  readonly textureMaxSize: number;
}

export const EMERALD_QUALITY_SPECS: Record<EmeraldQualityTier, EmeraldTierSpec> = {
  HIGH: {
    tier: 'HIGH',
    runeMoteCount: 16,
    sparkCount: 72,
    mistCount: 14,
    enablePostShader: true,
    enableReflector: true,
    shadowMapSize: 1024,
    textureMaxSize: 1024,
  },
  LOW: {
    tier: 'LOW',
    runeMoteCount: 10,
    sparkCount: 36,
    mistCount: 8,
    enablePostShader: false,
    enableReflector: false,
    shadowMapSize: 512,
    textureMaxSize: 512,
  },
};

/**
 * One-time equip intro (~3.8 s) mirroring `ORCHARD_TIMING` beat structure:
 *  1. Dim anticipation (0.00–0.55 s): obsidian slab cools, emerald mist curls around base
 *  2. Iron forging (0.55–1.95 s): 3 curved iron armor plates slam onto the back half with spark showers
 *  3. Rune ignition (1.95–3.15 s): arcane crack energy floods upward; geometric sigil motes ignite one by one
 *  4. Settle (3.15–3.80 s): sparks die out, camera locks to front label, UI fully crisp
 *  5. Idle loop (3.80 s+): calm breathing crack glow + drifting sigils & low mist (< 3 Hz)
 */
export const EMERALD_TIMING = {
  anticipationStartSec: 0.0,
  anticipationEndSec: 0.55,
  forgingStartSec: 0.55,
  forgingEndSec: 1.95,
  ignitionStartSec: 1.95,
  ignitionEndSec: 3.15,
  settleStartSec: 3.15,
  settleEndSec: 3.80,
  introTotalSec: 3.80,
  exitFadeSec: 0.45,
} as const;

export const EMERALD_LAYER_TIMES = {
  mistInStartSec: 0.05,
  mistInFullSec: 0.95,
  plateImpactTimesSec: [0.85, 1.24, 1.62] as readonly [number, number, number],
  plateLaunchLeadSec: 0.28,
  crackFloodStartSec: 1.88,
  crackFloodEndSec: 2.95,
  runeIgniteStartSec: 2.02,
  runeIgniteEndSec: 3.12,
  sparksClearSec: 2.65,
  uiFadeMinSec: 0.65,
  uiReturnStartSec: 2.65,
  uiReturnEndSec: 3.65,
} as const;

/**
 * All periodic glow/motion frequencies in Hz.
 * Strictly capped under `MAX_SAFE_FLICKER_HZ` (3.0 Hz).
 */
export const EMERALD_FREQUENCIES_HZ = {
  crackBreathe: 0.36, // calm arcane pulse (~2.8 s period)
  crackRipple: 0.85, // secondary fissure flicker (< 3 Hz)
  runeOrbit: 0.075, // slow stately orbital drift
  runeBob: 0.24, // subtle vertical hover
  runePulse: 0.55, // sigil brightness breathe
  mistDrift: 0.11, // pooling base fog swirl
  sparkFlashDecay: 1.65, // strictly < 3 Hz
} as const;

/**
 * Back-half iron plating azimuth bounds:
 * Front LABEL_SAFE_ZONE spans [-55°, +55°] around +Z (azimuth 0).
 * Plates strictly stay inside [±(55° + margin), 180°] so the front label is ALWAYS 100% clear.
 */
export const EMERALD_PLATING_SPEC = {
  plateCount: 3,
  frontClearMarginDeg: 14, // extra safety gap beyond LABEL_SAFE_ZONE 55° -> starts at 69°
  arcPerPlateRad: 1.28, // ~73.3° each, 3 plates cover the ~222° back arc cleanly
  // Centers placed strictly on the back half: back-left (-118°), back (180°), back-right (+118°)
  plateCenterAzimuthsRad: [
    (-118 * Math.PI) / 180,
    Math.PI,
    (118 * Math.PI) / 180,
  ] as readonly [number, number, number],
  plateRadialOffsetScene: 0.032,
  plateThicknessScene: 0.038,
} as const;

export const EMERALD_PHYSICS = {
  fixedStepSec: 1 / 120,
  maxSubstepsPerFrame: 8,
  maxFrameDtSec: 0.05,
  gravityMps2: 9.81,
  airDragCoeff: 1.85,
  sparkFloorRestitution: 0.38,
  sparkFloorFriction: 0.78,
  sparkLifeSec: 0.95,
  tableTopYScene: SODA_CAN_MIN_Y_SCENE, // -1.28: exact flush seat for can base
  canRadiusM: 0.67 * METERS_PER_SCENE_UNIT,
  canHalfHeightM: (SODA_CAN_MAX_Y_SCENE - SODA_CAN_MIN_Y_SCENE) * 0.5 * METERS_PER_SCENE_UNIT,
  labelHalfAngleRad: LABEL_SAFE_ZONE.halfAngleRad,
  sceneUnitsPerMeter: SCENE_UNITS_PER_METER,
  metersPerSceneUnit: METERS_PER_SCENE_UNIT,
} as const;

/**
 * Shared throne-room lighting plan:
 * Cool dim steel fill + dominant emerald crack-light practical source + transient spark-orange accent.
 */
export const EMERALD_LIGHTING = {
  // Muted cool steel skylight key/rim from upper-right
  coolKeyDir: [0.58, 0.64, 0.50] as readonly [number, number, number],
  coolKeyColorHex: '#8BA6C2',
  coolKeyIntensity: 1.28,
  // Cool dark ambient hemisphere fill
  hemiSkyHex: '#334B61',
  hemiGroundHex: '#0A1014',
  hemiIntensity: 0.58,
  // Dominant practical emerald arcane crack-light source
  emeraldLightPos: [-0.95, 0.05, -0.88] as readonly [number, number, number],
  emeraldRightLightPos: [0.98, -0.18, -0.82] as readonly [number, number, number],
  emeraldColorHex: '#10B981',
  emeraldBaseIntensity: 3.4,
  emeraldIdleMinIntensity: 2.35,
  // Transient warm spark-orange accent (0 outside forging intro!)
  sparkAccentHex: '#FF7A24',
  sparkAccentPeakIntensity: 3.2,
} as const;

/**
 * Two main colours + one sparing intro accent:
 *   Main 1: Dark Gunmetal / Forged Iron
 *   Main 2: Emerald Arcane Green
 *   Accent: Hot Spark-Orange (forging intro only)
 */
export const EMERALD_PALETTE = {
  // Main 1: Dark Gunmetal / Iron
  ironDark: '#12161B',
  ironMid: '#242B34',
  ironEdge: '#434E5C',
  // Main 2: Emerald Arcane Green
  emeraldDeep: '#065F46',
  emeraldCore: '#10B981',
  emeraldBright: '#6EE7B7',
  emeraldMist: '#1F6F54',
  // Accent (forging intro ONLY): Hot Spark-Orange
  sparkHot: '#FF7A24',
  sparkTip: '#FDBA74',
  // Stage ground: Cracked dark basalt / obsidian
  obsidianBase: '#0C1014',
  obsidianCrack: '#19222B',
} as const;

export const EMERALD_CAN_PROFILE = {
  bodyPoints: SODA_CAN_BODY_POINTS,
  outerProfile: SODA_CAN_OUTER_PROFILE,
  bodyMinYScene: SODA_CAN_BODY_MIN_Y_SCENE,
  bodyMaxYScene: SODA_CAN_BODY_MAX_Y_SCENE,
  minYScene: SODA_CAN_MIN_Y_SCENE,
  maxYScene: SODA_CAN_MAX_Y_SCENE,
  labelSafeZone: LABEL_SAFE_ZONE,
  maxSafeFlickerHz: MAX_SAFE_FLICKER_HZ,
} as const;

export function emeraldMetersToScene(meters: number): number {
  return meters * SCENE_UNITS_PER_METER;
}

export function emeraldSceneToMeters(sceneUnits: number): number {
  return sceneUnits * METERS_PER_SCENE_UNIT;
}

export function isEmeraldEnabledForItem(itemId: string): boolean {
  return itemId === EMERALD_TARGET_ITEM_ID;
}
