/**
 * Pure zero-Three constants for the "Midnight Café" Holo Skin (Skin 2)
 * (flavor: coffee / Paper Boat Zero Sparkling Coffee, skin: coffee-midnight-cafe).
 */

export const CAFE_TARGET_ITEM_ID = 'coffee';
export const CAFE_SKIN_ID = 'coffee-midnight-cafe';

/** Exact sequence & outro timing in seconds. */
export const CAFE_TIMING = {
  /** Beat 1: Coffee bean bed radial parting reveal + warm rim sweep (0.0 - 1.0 s). */
  introFogEndSec: 1.0,
  /** Beat 2: Slow-mo backlit bean shower, billowing crema smoke & glass rain (1.0 - 2.5 s). */
  introRainEndSec: 2.5,
  /** Beat 3: Upward bean sweep & radial hand-on-glass reveal (2.5 - 4.0 s). */
  introEndSec: 4.0,

  /** One-shot neon ballast flicker-on duration right as the hero reveals. */
  neonFlickerOnSec: 1.15,

  /** Idle threshold without input before the café closing outro begins. */
  idleBeforeOutroSec: 20.0,
  /** Closing outro duration (lights off one by one, neon cup last, fog closes). */
  outroDurationSec: 4.0,
  /** Input during outro/closed smoothly turns lights back on. */
  wakeRestoreSec: 0.9,
} as const;

export const CAFE_PHYSICS = {
  /** Fixed simulation step (120 Hz) for deterministic, jitter-free SI physics. */
  fixedDt: 1 / 120,
  maxStepsPerFrame: 12,
  /** Real gravitational acceleration (m/s^2). */
  gravityMs2: 9.81,

  /** Glass raindrop pool & trail capacities per quality tier. */
  desktopMaxDrops: 120,
  mobileMaxDrops: 64,
  desktopMaxTrails: 220,
  mobileMaxTrails: 110,

  /** Video-choreographed intro bean & smoke pools per quality tier. */
  desktopIntroBeans: 148,
  mobileIntroBeans: 72,
  desktopSmokePuffs: 26,
  mobileSmokePuffs: 14,
  dustSpeckCount: 36,

  /** Fog wipe grid resolution (upscaled bilinearly by canvas). */
  fogGridW: 64,
  fogGridH: 36,
  /** Slow condensation re-fog rate per second after dragging to clear. */
  fogRegrowPerSec: 0.085,

  /** Glass drop adhesion & sliding physics (normalized glass coords, 1.0 height = 0.28 m pane). */
  paneHeightM: 0.28,
  /** Critical spherical-cap drop radius (m) where gravity overcomes surface tension. */
  dropStickRadiusM: 0.0029,
  dropViscousDrag: 3.4,

  /** Hero 3D particle pools. */
  cupSteamCount: 28,
  canDropletCount: 38,
  canFizzCount: 28,
  restingBeanCount: 28,
  heroDroppingBeanCount: 5,
} as const;

export const CAFE_PALETTE = {
  nightBg: '#090912',
  woodDark: '#1E1410',
  woodMid: '#36231A',
  amberBokeh: '#F59E0B',
  amberWarm: '#FFB86B',
  cremaGold: '#D89A58',
  cremaRich: '#5E2B14',
  tealBokeh: '#2DD4BF',
  tealNeon: '#42F5E6',
  roseBokeh: '#F472B6',
  roseNeon: '#FF78B4',
  steamCream: '#F4EAE0',
  fogTint: '#C8D6DF',
  textCream: '#FDEBD2',
} as const;

export function isCafeEnabledForItem(itemId: string): boolean {
  return itemId === CAFE_TARGET_ITEM_ID;
}
