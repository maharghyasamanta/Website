/**
 * Quality tier persistence, GPU detection heuristic, URL parsing,
 * and rolling p90 frame-time governor with hysteresis.
 * Pure TypeScript (no DOM requirement in unit tests).
 */

import {
  QUALITY_TIER_ORDER,
  STORAGE_KEYS,
  TIER_SPECS,
  type QualityTier,
} from './config';

export type QualityPreference = 'AUTO' | QualityTier;

export interface MinimalStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isValidQualityTier(value: unknown): value is QualityTier {
  return (
    typeof value === 'string' &&
    (QUALITY_TIER_ORDER as readonly string[]).includes(value)
  );
}

export function parseQualityPreference(raw: string | null | undefined): QualityPreference {
  if (!raw) return 'AUTO';
  const trimmed = raw.trim();
  // Support both plain string and JSON-encoded preference
  let candidate: unknown = trimmed;
  if (trimmed.startsWith('{') || trimmed.startsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') candidate = parsed;
      else if (parsed && typeof parsed === 'object' && 'tier' in parsed) {
        candidate = (parsed as { tier: unknown }).tier;
      } else {
        return 'AUTO';
      }
    } catch {
      return 'AUTO';
    }
  }
  if (typeof candidate === 'string') {
    const upper = candidate.toUpperCase();
    if (upper === 'AUTO') return 'AUTO';
    if (isValidQualityTier(upper)) return upper;
  }
  return 'AUTO';
}

export function parseBooleanPreference(
  raw: string | null | undefined,
  fallback: boolean
): boolean {
  if (raw == null || raw === '') return fallback;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'true' || trimmed === '1') return true;
  if (trimmed === 'false' || trimmed === '0') return false;
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed === 'boolean') return parsed;
    if (parsed && typeof parsed === 'object' && 'enabled' in parsed) {
      if (typeof (parsed as { enabled: unknown }).enabled === 'boolean') {
        return (parsed as { enabled: boolean }).enabled;
      }
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function parseStudioUrlParams(search: string): {
  quality: QualityPreference | null;
  botanicals: boolean | null;
  cinematic: boolean | null;
  debug: boolean;
} {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const qRaw = params.get('quality') ?? params.get('tier');
  const bRaw = params.get('botanicals');
  const cRaw = params.get('cinematic');
  const quality = qRaw ? parseQualityPreference(qRaw) : null;
  const botanicals = bRaw !== null ? parseBooleanPreference(bRaw, true) : null;
  const cinematic = cRaw !== null ? parseBooleanPreference(cRaw, true) : null;
  const debug = params.get('studioDebug') === '1' || params.get('debug') === '1';
  return { quality, botanicals, cinematic, debug };
}

export function readStoredQuality(storage?: MinimalStorage | null): QualityPreference {
  try {
    const s = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!s) return 'AUTO';
    return parseQualityPreference(s.getItem(STORAGE_KEYS.quality));
  } catch {
    return 'AUTO';
  }
}

export function writeStoredQuality(pref: QualityPreference, storage?: MinimalStorage | null): void {
  try {
    const s = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    s?.setItem(STORAGE_KEYS.quality, JSON.stringify({ tier: pref, v: 1 }));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function readStoredBotanicals(storage?: MinimalStorage | null): boolean {
  try {
    const s = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!s) return true;
    return parseBooleanPreference(s.getItem(STORAGE_KEYS.botanicals), true);
  } catch {
    return true;
  }
}

export function writeStoredBotanicals(enabled: boolean, storage?: MinimalStorage | null): void {
  try {
    const s = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    s?.setItem(STORAGE_KEYS.botanicals, JSON.stringify({ enabled, v: 1 }));
  } catch {
    // Ignore storage failures
  }
}

export function detectInitialQualityTier(rendererString: string, isSoftwareGl: boolean): QualityTier {
  if (isSoftwareGl) return 'LOW';
  const r = rendererString.toLowerCase();
  if (/rtx\s*(30|40|50)|apple\s*m[234]\s*(pro|max|ultra)|rx\s*(6[789]|7[789])/i.test(r)) {
    return 'ULTRA';
  }
  if (/apple\s*m[1234]|gtx\s*16|rtx\s*20|radeon\s*pro|iris\s*xe|adreno\s*7/i.test(r)) {
    return 'HIGH';
  }
  if (/mali-g|adreno\s*6|intel\s*uhd|swiftshader|llvmpipe/i.test(r)) {
    return 'MEDIUM';
  }
  return 'HIGH';
}

export interface DegradationState {
  tier: QualityTier;
  stepDownLevel: number;
  particlesScale: number;
  aoEnabled: boolean;
  dofEnabled: boolean;
  reflectionEnabled: boolean;
  postEnabled: boolean;
  memoryBudgetMB: number;
}

export function getDegradationState(tier: QualityTier, stepDownLevel: number): DegradationState {
  const spec = TIER_SPECS[tier];
  return {
    tier,
    stepDownLevel,
    particlesScale: stepDownLevel >= 1 ? 0.65 : 1.0,
    aoEnabled: spec.enableAO && stepDownLevel < 2,
    dofEnabled: spec.enableDOF && stepDownLevel < 3,
    reflectionEnabled: spec.enablePlanarReflection && stepDownLevel < 4,
    postEnabled: spec.enablePostProcessing && stepDownLevel < 5,
    memoryBudgetMB: spec.maxMemoryMB,
  };
}

export interface GovernorOptions {
  initialTier: QualityTier;
  windowSize?: number;
  stepDownThresholdMs?: number;
  stepUpThresholdMs?: number;
  stepDownHoldSec?: number;
  stepUpHoldSec?: number;
  cooldownSec?: number;
}

export interface GovernorUpdateResult {
  tier: QualityTier;
  p90Ms: number;
  changed: boolean;
  direction: -1 | 0 | 1;
}

/**
 * Rolling p90 frame-time quality governor with hysteresis:
 * - Steps DOWN (toward MINIMAL) when p90 exceeds stepDownThresholdMs for stepDownHoldSec.
 * - Steps UP (toward maxAllowedTier) only after stepUpHoldSec (default 10 s) of clear headroom.
 */
export class QualityGovernor {
  private readonly samples: number[] = [];
  private readonly windowSize: number;
  private readonly stepDownThresholdMs: number;
  private readonly stepUpThresholdMs: number;
  private readonly stepDownHoldSec: number;
  private readonly stepUpHoldSec: number;
  private readonly cooldownSec: number;

  private currentIdx: number;
  private readonly minIdx = 0; // ULTRA
  private readonly maxIdx = QUALITY_TIER_ORDER.length - 1; // MINIMAL
  private slowAccumSec = 0;
  private fastAccumSec = 0;
  private cooldownAccumSec = 0;
  private autoEnabled = true;

  constructor(options: GovernorOptions) {
    this.currentIdx = Math.max(0, QUALITY_TIER_ORDER.indexOf(options.initialTier));
    this.windowSize = options.windowSize ?? 60;
    this.stepDownThresholdMs = options.stepDownThresholdMs ?? 24;
    this.stepUpThresholdMs = options.stepUpThresholdMs ?? 13.5;
    this.stepDownHoldSec = options.stepDownHoldSec ?? 2.0;
    this.stepUpHoldSec = options.stepUpHoldSec ?? 10.0;
    this.cooldownSec = options.cooldownSec ?? 3.0;
  }

  getTier(): QualityTier {
    return QUALITY_TIER_ORDER[this.currentIdx];
  }

  setManualTier(tier: QualityTier): void {
    this.autoEnabled = false;
    this.currentIdx = Math.max(0, QUALITY_TIER_ORDER.indexOf(tier));
    this.slowAccumSec = 0;
    this.fastAccumSec = 0;
  }

  enableAuto(tier?: QualityTier): void {
    this.autoEnabled = true;
    if (tier) {
      this.currentIdx = Math.max(0, QUALITY_TIER_ORDER.indexOf(tier));
    }
    this.slowAccumSec = 0;
    this.fastAccumSec = 0;
  }

  getP90Ms(): number {
    if (this.samples.length === 0) return 0;
    const sorted = this.samples.slice().sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9));
    return sorted[idx];
  }

  getBudgetMB(): number {
    return TIER_SPECS[this.getTier()].maxMemoryMB;
  }

  recordFrame(frameMs: number, dtSec: number = frameMs / 1000): GovernorUpdateResult {
    if (!Number.isFinite(frameMs) || frameMs <= 0) {
      return { tier: this.getTier(), p90Ms: this.getP90Ms(), changed: false, direction: 0 };
    }
    const clampedMs = Math.min(250, frameMs);
    this.samples.push(clampedMs);
    if (this.samples.length > this.windowSize) {
      this.samples.shift();
    }
    const p90 = this.getP90Ms();
    if (!this.autoEnabled || this.samples.length < Math.min(12, this.windowSize)) {
      return { tier: this.getTier(), p90Ms: p90, changed: false, direction: 0 };
    }
    const safeDt = Math.max(0, Math.min(0.25, dtSec));
    if (this.cooldownAccumSec > 0) {
      this.cooldownAccumSec = Math.max(0, this.cooldownAccumSec - safeDt);
      return { tier: this.getTier(), p90Ms: p90, changed: false, direction: 0 };
    }

    if (p90 > this.stepDownThresholdMs && this.currentIdx < this.maxIdx) {
      this.slowAccumSec += safeDt;
      this.fastAccumSec = 0;
      if (this.slowAccumSec >= this.stepDownHoldSec) {
        this.currentIdx += 1;
        this.slowAccumSec = 0;
        this.cooldownAccumSec = this.cooldownSec;
        return { tier: this.getTier(), p90Ms: p90, changed: true, direction: -1 };
      }
    } else if (p90 < this.stepUpThresholdMs && this.currentIdx > this.minIdx) {
      this.fastAccumSec += safeDt;
      this.slowAccumSec = 0;
      if (this.fastAccumSec >= this.stepUpHoldSec) {
        this.currentIdx -= 1;
        this.fastAccumSec = 0;
        this.cooldownAccumSec = this.cooldownSec;
        return { tier: this.getTier(), p90Ms: p90, changed: true, direction: 1 };
      }
    } else {
      this.slowAccumSec = Math.max(0, this.slowAccumSec - safeDt * 0.5);
      this.fastAccumSec = Math.max(0, this.fastAccumSec - safeDt * 0.5);
    }

    return { tier: this.getTier(), p90Ms: p90, changed: false, direction: 0 };
  }
}

export function estimateTierMemoryMB(tier: QualityTier, viewportW: number, viewportH: number): number {
  const spec = TIER_SPECS[tier];
  const dpr = Math.min(spec.pixelRatioCap, tier === 'ULTRA' ? 1.5 : 1.0);
  const w = Math.max(320, viewportW) * dpr;
  const h = Math.max(240, viewportH) * dpr;
  // RGBA8 + mipmaps (1.33×)
  const labelMB = (spec.labelResolution * spec.labelResolution * 4 * 1.33) / (1024 * 1024);
  // Albedo (RGBA) + normal (RGB) + thickness/roughness packed (RG) + mipmaps
  const atlasMB = (spec.hibiscusAtlasSize * spec.hibiscusAtlasSize * 4 * 2.75 * 1.33) / (1024 * 1024);
  const shadowMB = (spec.shadowMapSize * spec.shadowMapSize * 4) / (1024 * 1024);
  const reflMB = spec.enablePlanarReflection ? ((w * 0.5 * h * 0.5 * 4) / (1024 * 1024)) : 0;
  // Two ping-pong RGBA8/HDR half-float composer buffers (8 bytes/px on ULTRA/HIGH, 4 bytes on MEDIUM)
  const bytesPerPx = tier === 'ULTRA' || tier === 'HIGH' ? 8 : 4;
  const postMB = spec.enablePostProcessing ? ((w * h * bytesPerPx * 2) / (1024 * 1024)) : 0;
  const baseEnvMB = 6.0; // PMREM + wood/coaster/condensation
  return Number((labelMB + atlasMB + shadowMB + reflMB + postMB + baseEnvMB).toFixed(2));
}
