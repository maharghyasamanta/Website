/**
 * Pure configuration and SI-unit constants for the "Dum Reveal" Holo Skin
 * (Chicken Biriyani: flavor id `biriyani`, skin id `biryani-dum-reveal`).
 * Zero Three.js imports so this module runs directly under `node:test`.
 */

export const DUM_TARGET_ITEM_ID = 'biriyani';
export const DUM_SKIN_ID = 'biryani-dum-reveal';
export const DUM_VERSION = 1;

export type DumQualityTier = 'HIGH' | 'LOW';

export interface DumTierSpec {
  readonly tier: DumQualityTier;
  readonly riceCount: number;
  readonly steamCount: number;
  readonly spiceSwirlCount: number;
  readonly enablePostShader: boolean;
  readonly enableReflector: boolean;
  readonly shadowMapSize: number;
  readonly textureMaxSize: number;
}

export const DUM_QUALITY_SPECS: Record<DumQualityTier, DumTierSpec> = {
  HIGH: {
    tier: 'HIGH',
    riceCount: 3000,
    steamCount: 34,
    spiceSwirlCount: 16,
    enablePostShader: true,
    enableReflector: true,
    shadowMapSize: 1024,
    textureMaxSize: 1024,
  },
  LOW: {
    tier: 'LOW',
    riceCount: 1500,
    steamCount: 18,
    spiceSwirlCount: 12,
    enablePostShader: false,
    enableReflector: false,
    shadowMapSize: 512,
    textureMaxSize: 512,
  },
};

export const DUM_PHYSICS = {
  fixedStepSec: 1 / 120,
  maxSubstepsPerFrame: 8,
  maxFrameDtSec: 0.05,
  gravityMps2: 9.81,
  potOuterRadiusM: 0.122,
  potRimInnerRadiusM: 0.104,
  potFloorRadiusM: 0.072,
  potInnerFloorYM: 0.016,
  potRimYM: 0.108,
  riceBaseHeightM: 0.036,
  ricePeakHeightM: 0.106,
  lidHoverYM: 0.156,
  lidHoverTiltZRad: -0.20,
  lidHoverOffsetXM: 0.032,
  lidHoverOffsetZM: -0.022,
  /** Seam gap location in normalized pot rim coordinates (front-right visible in Shot 4). */
  seamGapAngleRad: 0.72,
} as const;

/** Scene coordinate conversion (1 m = 9.0 scene units, base seated cleanly on wood table). */
export const DUM_UNITS_PER_METER = 9.0;
export const DUM_TABLE_TOP_Y_SCENE = -0.96;

export function dumMetersToScene(meters: number): number {
  return meters * DUM_UNITS_PER_METER;
}

export function dumSceneToMeters(sceneUnits: number): number {
  return sceneUnits / DUM_UNITS_PER_METER;
}

export const DUM_TIMING = {
  shot1StartSec: 0.0,
  shot1EndSec: 1.5, // CLOSE: coal embers glow, empty copper handi settles
  shot2StartSec: 1.5,
  shot2EndSec: 4.5, // TOP VIEW: chicken, rice, birista, mint, coriander, saffron milk soak
  shot3StartSec: 4.5,
  shot3EndSec: 6.0, // MEDIUM: lid drops, dough seals the rim
  shot4StartSec: 6.0,
  shot4EndSec: 7.5, // CLOSE: quiet beat, heat shimmer, thin steam hisses from gap
  shot5StartSec: 7.5,
  shot5EndSec: 9.0, // HERO: seal cracks, lid lifts with wobble, big steam bloom
  shot6StartSec: 9.0,
  shot6EndSec: 10.5, // SPICES: star anise, cardamom, cinnamon, cloves, bay leaf swirl once
  shot7StartSec: 10.5,
  shot7EndSec: 12.0, // SETTLE: pot on dark wood table, spices rest beside it, page returns
  introTotalSec: 12.0,
  outroIdleSec: 20.0,
  outroTransitionSec: 2.2,
  outroMessage: 'Slow cooked. Worth the wait.',
} as const;

export const DUM_LAYER_TIMES = {
  potDropEndSec: 1.25,
  chickenStartSec: 1.52,
  chickenEndSec: 2.18,
  riceStartSec: 2.05,
  riceEndSec: 3.05,
  garnishStartSec: 2.95,
  garnishEndSec: 3.68,
  saffronStartSec: 3.62,
  saffronEndSec: 4.44,
  lidDropStartSec: 4.52,
  lidDropEndSec: 5.20,
  doughSealStartSec: 5.15,
  doughSealEndSec: 5.92,
  seamHissStartSec: 6.05,
  seamHissEndSec: 7.50,
  sealCrackStartSec: 7.50,
  lidLiftStartSec: 7.58,
  lidLiftEndSec: 8.85,
  spicesSwirlStartSec: 9.00,
  spicesSwirlEndSec: 10.35,
  spicesRestStartSec: 10.15,
  spicesRestEndSec: 11.45,
} as const;

export type SpiceKind = 'starAnise' | 'cardamom' | 'cinnamon' | 'clove' | 'bayLeaf';

export const DUM_PALETTE = {
  copperWarm: '#C67343',
  copperBright: '#E59763',
  copperSoot: '#3B1E11',
  emberHot: '#FF6A1A',
  emberDeep: '#8A1C08',
  walnutDark: '#1E120C',
  walnutGrain: '#2D1A10',
  doughRaw: '#DFC79F',
  doughBaked: '#B98E59',
  saffronMilk: '#F2A922',
  chickenMasala: '#8C2F12',
  chickenChar: '#2A1008',
  mintGreen: '#267834',
  corianderGreen: '#3C8E3E',
} as const;

export function isDumEnabledForItem(itemId: string): boolean {
  return itemId === DUM_TARGET_ITEM_ID;
}
