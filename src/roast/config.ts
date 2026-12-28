/**
 * Pure zero-Three constants for the "Roast Vortex" Holo Skin
 * (flavor: coffee / Paper Boat Zero Sparkling Coffee, skin: coffee-roast-vortex).
 */

export const ROAST_TARGET_ITEM_ID = 'coffee';
export const ROAST_SKIN_ID = 'coffee-roast-vortex';

/** Exact sequence & outro timing in seconds. */
export const ROAST_TIMING = {
  rainStartSec: 0.0,
  rainEndSec: 1.8,
  fillEndSec: 3.0,
  vortexEndSec: 4.8,
  pourEndSec: 5.6,
  finishEndSec: 6.5,

  /** Idle threshold without input before outro begins. */
  idleBeforeOutroSec: 20.0,
  /** Outro dim + bean settle + text fade-in duration. */
  outroDurationSec: 3.0,
  /** Input during outro/dusk smoothly restores the hero loop. */
  wakeRestoreSec: 0.85,
} as const;

export const ROAST_PHYSICS = {
  fixedDt: 1 / 120,
  maxStepsPerFrame: 6,
  maxOverlayBeans: 420,
  minOverlayBeans: 72,
  /** Number of pre-rendered dark-roast sprite variants (front/3-4/back) & depth tiers. */
  beanVariants: 8,
  depthLayers: 3,
  /** Hero 3D bean / steam / droplet counts */
  heroBeanCount: 14,
  heroDropletCount: 44,
  heroSteamCount: 22,
  heroFizzCount: 28,
} as const;

export const ROAST_PALETTE = {
  roastDeep: '#1A0E08',
  roastMahogany: '#2C170C',
  roastFrench: '#3D2011',
  roastVienna: '#4B2816',
  creaseDark: '#0D0603',
  amberRim: '#F59E0B',
  goldenGlow: '#FCD34D',
  espressoDim: '#120804',
  steamCream: '#F5E6D3',
  textCream: '#FDE6C4',
} as const;

export function isRoastEnabledForItem(itemId: string): boolean {
  return itemId === ROAST_TARGET_ITEM_ID;
}
