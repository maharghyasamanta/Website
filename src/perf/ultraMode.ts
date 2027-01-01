/**
 * Ultra 4K / 240 Hz quality mode policy, eligibility checks, pixel ratio clamping,
 * and versioned try/catch storage persistence.
 * ZERO Three.js imports.
 */

export type RenderQualityMode = 'balanced' | 'ultra';

export const QUALITY_MODE_STORAGE_KEY = 'resutoran_v1_quality_mode';
export const ULTRA_MAX_WIDTH = 3840;
export const ULTRA_MAX_HEIGHT = 2160;
export const ULTRA_POWER_NOTE = 'Needs a high-end GPU';

export interface UltraEligibility {
  readonly supported: boolean;
  readonly reason: string | null;
}

export function checkUltraEligibility(opts: {
  readonly isCompactViewport: boolean;
  readonly reduceEffects: boolean;
  readonly isSoftwareGl: boolean;
}): UltraEligibility {
  if (opts.isCompactViewport) {
    return { supported: false, reason: 'Desktop only' };
  }
  if (opts.reduceEffects) {
    return { supported: false, reason: 'Disabled with Reduced Motion' };
  }
  if (opts.isSoftwareGl) {
    return { supported: false, reason: 'Requires hardware WebGL GPU' };
  }
  return { supported: true, reason: null };
}

export function shouldSuggestUltra(opts: {
  readonly detectedHz: number;
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly devicePixelRatio: number;
  readonly eligible: boolean;
}): boolean {
  if (!opts.eligible) return false;
  const physicalH = opts.cssHeight * Math.max(1, opts.devicePixelRatio);
  return opts.detectedHz >= 120 && physicalH >= 1440;
}

/**
 * Computes drawing-buffer pixelRatio:
 * - Balanced: desktop max 2, mobile max 1.5, softwareGl 1.
 * - Ultra: scales up to native 4K (3840x2160) capped strictly by canvas CSS size.
 */
export function computeTargetPixelRatio(opts: {
  readonly mode: RenderQualityMode;
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly devicePixelRatio: number;
  readonly isCompactViewport: boolean;
  readonly isSoftwareGl: boolean;
  readonly renderScale?: number;
}): number {
  if (opts.isSoftwareGl) return 1;
  const dpr = Math.max(1, Number.isFinite(opts.devicePixelRatio) ? opts.devicePixelRatio : 1);
  const scale = Math.max(0.5, Math.min(1.0, opts.renderScale ?? 1.0));
  if (opts.mode !== 'ultra' || opts.isCompactViewport) {
    const cap = opts.isCompactViewport ? 1.5 : 2;
    return Math.min(dpr, cap) * scale;
  }
  const w = Math.max(1, opts.cssWidth);
  const h = Math.max(1, opts.cssHeight);
  const maxRatioW = ULTRA_MAX_WIDTH / w;
  const maxRatioH = ULTRA_MAX_HEIGHT / h;
  const ultraCap = Math.min(maxRatioW, maxRatioH);
  return Math.max(1, Math.min(ultraCap, Math.max(dpr, ultraCap))) * scale;
}

export function getUltraPolicy(mode: RenderQualityMode) {
  const isUltra = mode === 'ultra';
  return {
    antialias: !isUltra, // MSAA off in Ultra at 4K; rely on filtered normals/mipmaps/aniso 16
    transmissionResolutionScale: isUltra ? 0.5 : 1.0,
    heroTextureMaxSize: isUltra ? 2048 : 1024,
    standardTextureMaxSize: 1024,
    maxHero2kTexturesPerSkin: 3,
    maxTextureMemoryMbPerSkin: 64,
    postResolutionScale: isUltra ? 0.5 : 1.0,
    cpuBudgetMs: isUltra ? 3.0 : 8.0,
    skinUpdateBudgetsMs: {
      COMMON: isUltra ? 0.1 : 0.4,
      RARE: isUltra ? 0.4 : 1.0,
      HOLO: isUltra ? 0.8 : 2.5,
    },
    drawCallBudgets: {
      COMMON: 2,
      RARE: 12,
      HOLO: isUltra ? 40 : 60,
    },
  } as const;
}

export interface StorageAdapter {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function defaultStorage(): StorageAdapter | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readRenderQualityMode(storage: StorageAdapter | null = defaultStorage()): RenderQualityMode {
  if (!storage) return 'balanced';
  try {
    const raw = storage.getItem(QUALITY_MODE_STORAGE_KEY);
    if (!raw) return 'balanced';
    const parsed = JSON.parse(raw) as { v?: number; mode?: unknown };
    return parsed?.v === 1 && parsed.mode === 'ultra' ? 'ultra' : 'balanced';
  } catch {
    return 'balanced';
  }
}

export function writeRenderQualityMode(
  mode: RenderQualityMode,
  storage: StorageAdapter | null = defaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(QUALITY_MODE_STORAGE_KEY, JSON.stringify({ v: 1, mode }));
    return true;
  } catch {
    return false;
  }
}

export function isPerfOverlayRequested(search?: string): boolean {
  const q = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  if (!q) return false;
  try {
    return new URLSearchParams(q).get('perf') === '1';
  } catch {
    return false;
  }
}
