import type { FlavorId } from './flavors';

export type SpiritId = 'rum' | 'whisky' | 'vodka' | 'gin';

export interface OrderItemOptions {
  spirit?: SpiritId;
  iceCubes?: number;
}

export interface ShowcaseCartLine {
  key: string;
  itemId: FlavorId;
  qty: number;
  options?: OrderItemOptions;
}

export interface SpiritSpec {
  id: SpiritId;
  name: string;
  labelWord: 'RUM' | 'WHISKY' | 'VODKA' | 'GIN';
  subtitle: string;
  liquidColor: string;
  attenuationColor: string;
  /** Physical optical attenuation distance in meters (scale by 10 for 100mm = 1 unit scene). */
  attenuationDistance: number;
  ior: number;
  bottleLiquidColor: string;
  bottleAttenuationColor: string;
  bottleAttenuationDistance: number;
  hasGarnish: boolean;
  softwareGlColor: string;
  softwareGlOpacity: number;
}

export const SPIRIT_ORDER: readonly SpiritId[] = ['rum', 'whisky', 'vodka', 'gin'] as const;

export const DEFAULT_SPIRIT_ID: SpiritId = 'rum';
export const DEFAULT_ICE_CUBES = 2;
export const MIN_ICE_CUBES = 0;
export const MAX_ICE_CUBES = 8;

export const ALCOHOL_HEALTH_WARNING = 'Consumption of alcohol is injurious to health.';
export const LEGAL_AGE_SESSION_KEY = 'resutoran.legalDrinkingAgeConfirmed.v1';

export const SPIRIT_OPTIONS: Record<SpiritId, SpiritSpec> = {
  rum: {
    id: 'rum',
    name: 'Rum',
    labelWord: 'RUM',
    subtitle: 'Dark Aged Amber',
    liquidColor: '#8a4510',
    attenuationColor: '#b8650f',
    attenuationDistance: 0.07,
    ior: 1.36,
    bottleLiquidColor: '#6f3208',
    bottleAttenuationColor: '#a6550a',
    bottleAttenuationDistance: 0.055,
    hasGarnish: false,
    softwareGlColor: '#7a2c04',
    softwareGlOpacity: 0.84,
  },
  whisky: {
    id: 'whisky',
    name: 'Whisky',
    labelWord: 'WHISKY',
    subtitle: 'Single Malt Gold',
    liquidColor: '#a8681a',
    attenuationColor: '#c98a2a',
    attenuationDistance: 0.09,
    ior: 1.36,
    bottleLiquidColor: '#8c5110',
    bottleAttenuationColor: '#bc7c1e',
    bottleAttenuationDistance: 0.075,
    hasGarnish: false,
    softwareGlColor: '#bc6d12',
    softwareGlOpacity: 0.78,
  },
  vodka: {
    id: 'vodka',
    name: 'Vodka',
    labelWord: 'VODKA',
    subtitle: 'Triple-Filtered Clear',
    liquidColor: '#ffffff',
    attenuationColor: '#f4f8ff',
    attenuationDistance: 2.0,
    ior: 1.333,
    bottleLiquidColor: '#ffffff',
    bottleAttenuationColor: '#f2f7ff',
    bottleAttenuationDistance: 2.0,
    hasGarnish: false,
    softwareGlColor: '#d9ebf8',
    softwareGlOpacity: 0.16,
  },
  gin: {
    id: 'gin',
    name: 'Gin',
    labelWord: 'GIN',
    subtitle: 'Botanical & Lime',
    liquidColor: '#ffffff',
    attenuationColor: '#f2f8f4',
    attenuationDistance: 2.0,
    ior: 1.34,
    bottleLiquidColor: '#ffffff',
    bottleAttenuationColor: '#eff7f2',
    bottleAttenuationDistance: 2.0,
    hasGarnish: true,
    softwareGlColor: '#d8f0e4',
    softwareGlOpacity: 0.17,
  },
};

export function isSpiritId(value: unknown): value is SpiritId {
  return typeof value === 'string' && value in SPIRIT_OPTIONS;
}

export function validateSpiritId(raw: unknown): SpiritId {
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (isSpiritId(normalized)) return normalized;
  }
  return DEFAULT_SPIRIT_ID;
}

export function clampIceCubes(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_ICE_CUBES;
  }
  const rounded = Math.round(raw);
  return Math.max(MIN_ICE_CUBES, Math.min(MAX_ICE_CUBES, rounded));
}

export function normalizeOrderOptions(
  itemId: string,
  raw?: Partial<OrderItemOptions> | null
): OrderItemOptions | undefined {
  if (itemId !== 'spirit') return undefined;
  return {
    spirit: validateSpiritId(raw?.spirit),
    iceCubes: clampIceCubes(raw?.iceCubes),
  };
}

export function isValidOrderItemOptions(value: unknown): value is OrderItemOptions {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  if (rec.spirit !== undefined && !isSpiritId(rec.spirit)) return false;
  if (
    rec.iceCubes !== undefined &&
    (typeof rec.iceCubes !== 'number' ||
      !Number.isInteger(rec.iceCubes) ||
      rec.iceCubes < MIN_ICE_CUBES ||
      rec.iceCubes > MAX_ICE_CUBES)
  ) {
    return false;
  }
  return true;
}

export function getCartLineKey(
  itemId: FlavorId,
  options?: OrderItemOptions | null
): string {
  if (itemId !== 'spirit') return itemId;
  const spirit = validateSpiritId(options?.spirit);
  const iceCubes = clampIceCubes(options?.iceCubes);
  return `spirit::${spirit}::${iceCubes}`;
}

export function parseCartLineKey(
  key: string
): { itemId: FlavorId; options?: OrderItemOptions } | null {
  if (!key) return null;
  if (key.startsWith('spirit::')) {
    const parts = key.split('::');
    const spirit = validateSpiritId(parts[1]);
    const parsedIce = Number(parts[2]);
    const iceCubes = clampIceCubes(Number.isFinite(parsedIce) ? parsedIce : DEFAULT_ICE_CUBES);
    return {
      itemId: 'spirit',
      options: { spirit, iceCubes },
    };
  }
  return { itemId: key as FlavorId };
}

export function formatIceLabel(iceCubes: number): string {
  const count = clampIceCubes(iceCubes);
  if (count === 0) return 'Neat (0 ice)';
  return count === 1 ? '1 cube' : `${count} cubes`;
}

export function formatSpiritOptionsCaption(options?: OrderItemOptions | null): string {
  const spirit = SPIRIT_OPTIONS[validateSpiritId(options?.spirit)];
  const ice = clampIceCubes(options?.iceCubes);
  if (ice === 0) {
    return `${spirit.name} · Neat`;
  }
  return `${spirit.name} · On the rocks · ${ice === 1 ? '1 cube' : `${ice} cubes`}`;
}

export function formatSpiritOrderTag(options?: OrderItemOptions | null): string {
  const spirit = SPIRIT_OPTIONS[validateSpiritId(options?.spirit)];
  const ice = clampIceCubes(options?.iceCubes);
  return `${spirit.name} · Ice: ${ice === 0 ? 'Neat (0)' : ice === 1 ? '1 cube' : `${ice} cubes`}`;
}

export function hasLegalAgeConfirmed(): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    return window.sessionStorage.getItem(LEGAL_AGE_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

export function confirmLegalAgeSession(): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(LEGAL_AGE_SESSION_KEY, 'true');
  } catch {
    // Ignore storage quota / security restrictions
  }
}

/**
 * Physical dimensions of the rocks tumbler in millimeters.
 * Outer height = 95 mm, rim dia = 75 mm, base dia = 62 mm, wall = 2.5 mm, base = 15 mm.
 */
export const SPIRIT_GLASS_DIMENSIONS_MM = {
  outerHeight: 95,
  rimOuterDiameter: 75,
  baseOuterDiameter: 62,
  wallThickness: 2.5,
  baseThickness: 15,
  cavityHeight: 80, // 95 - 15
  cavityInnerBaseRadius: 28.5, // 62/2 - 2.5
  cavityInnerTopRadius: 35.0, // 75/2 - 2.5
  rimSafetyClearanceMm: 8,
  pourVolumeMm3: 60_000, // 60 ml
  iceCubeSideMm: 24,
} as const;

function frustumVolumeMm3(heightMm: number): number {
  const { cavityHeight, cavityInnerBaseRadius, cavityInnerTopRadius } =
    SPIRIT_GLASS_DIMENSIONS_MM;
  const h = Math.max(0, Math.min(cavityHeight, heightMm));
  const r0 = cavityInnerBaseRadius;
  const r1 = r0 + ((cavityInnerTopRadius - r0) * h) / cavityHeight;
  return (Math.PI * h * (r0 * r0 + r0 * r1 + r1 * r1)) / 3;
}

function submergedIceVolumeMm3(iceCount: number, liquidHeightMm: number): number {
  const count = clampIceCubes(iceCount);
  if (count <= 0 || liquidHeightMm <= 0) return 0;
  const side = SPIRIT_GLASS_DIMENSIONS_MM.iceCubeSideMm;
  const cubeArea = side * side;
  const bottomCount = Math.min(4, count);
  const topCount = Math.max(0, count - 4);
  const bottomSubmergedH = Math.max(0, Math.min(side, liquidHeightMm));
  const topSubmergedH = Math.max(0, Math.min(side, liquidHeightMm - side));
  return bottomCount * cubeArea * bottomSubmergedH + topCount * cubeArea * topSubmergedH;
}

/**
 * Solves liquid fill height L (in mm above inner cavity floor) so that
 * frustumVolume(L) = 60 ml + submergedIceVolume(iceCubes, L),
 * clamped at least 8 mm below the rim (<= 72 mm). Strictly monotonic over 0..8 cubes.
 */
export function solveSpiritLiquidLevelMm(iceCubes: number): number {
  const count = clampIceCubes(iceCubes);
  const maxAllowedHeight =
    SPIRIT_GLASS_DIMENSIONS_MM.cavityHeight -
    SPIRIT_GLASS_DIMENSIONS_MM.rimSafetyClearanceMm;
  const targetPour = SPIRIT_GLASS_DIMENSIONS_MM.pourVolumeMm3;

  let lo = 0;
  let hi = maxAllowedHeight;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) * 0.5;
    const freeLiquid = frustumVolumeMm3(mid) - submergedIceVolumeMm3(count, mid);
    if (freeLiquid < targetPour) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return Math.min(maxAllowedHeight, Number(((lo + hi) * 0.5).toFixed(3)));
}
