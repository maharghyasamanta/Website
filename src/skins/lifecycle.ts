/**
 * Pure-logic skin lifecycle & adaptive quality controller.
 * Manages lazy build, 0.5 s dissolve crossfade, 10 s idle disposal,
 * resource counters, and frame-time step-down.
 * ZERO Three.js imports.
 */

import { SKIN_TIMING } from './config';
import type {
  BuiltSkinHandle,
  SkinAnimationName,
  SkinDefinition,
  SkinQualityTier,
  SkinResourceStats,
  SkinStepDownConfig,
  SkinStepDownLevel,
} from './types';

export interface ActiveSkinEntry<TObject3D = unknown, TCamera = unknown> {
  readonly def: SkinDefinition<TObject3D, TCamera>;
  readonly handle: BuiltSkinHandle<TObject3D, TCamera>;
  dissolve: number;
  targetDissolve: number;
  idleTimerSec: number;
  pendingDispose: boolean;
}

export interface ResourceCounters {
  builds: number;
  disposals: number;
  liveGeometries: number;
  liveMaterials: number;
  liveTextures: number;
  liveHandles: number;
}

export const STEP_DOWN_LADDER: readonly SkinStepDownConfig[] = [
  { level: 0, label: 'Full', particleScale: 1.0, enableStrands: true, enableSparkle: true, lowBlossomLod: false },
  { level: 1, label: 'Particles ↓', particleScale: 0.35, enableStrands: true, enableSparkle: true, lowBlossomLod: false },
  { level: 2, label: 'Strands off', particleScale: 0.35, enableStrands: false, enableSparkle: true, lowBlossomLod: false },
  { level: 3, label: 'Sparkle off', particleScale: 0.35, enableStrands: false, enableSparkle: false, lowBlossomLod: false },
  { level: 4, label: 'Blossom LOD1', particleScale: 0.25, enableStrands: false, enableSparkle: false, lowBlossomLod: true },
] as const;

export function getStepDownConfig(level: SkinStepDownLevel): SkinStepDownConfig {
  return STEP_DOWN_LADDER[Math.max(0, Math.min(4, level))];
}

export class AdaptiveQualityMonitor {
  private samples: number[] = [];
  private stepDownLevel: SkinStepDownLevel = 0;
  private readonly maxSamples = 45;
  private readonly minSamplesToAct = 20;

  constructor(initial: SkinQualityTier = 'high') {
    this.stepDownLevel = initial === 'low' ? 4 : 0;
  }

  recordFrameMs(ms: number): SkinQualityTier {
    this.recordFrameMsWithLevel(ms);
    return this.getQuality();
  }

  recordFrameMsWithLevel(ms: number): SkinStepDownLevel {
    if (!Number.isFinite(ms) || ms <= 0 || ms > 1000) return this.stepDownLevel;
    this.samples.push(ms);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
    if (this.samples.length >= this.minSamplesToAct) {
      const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
      if (avg > 34 && this.stepDownLevel < 4) {
        this.stepDownLevel = (this.stepDownLevel + 1) as SkinStepDownLevel;
        this.samples = [];
      } else if (avg < 18 && this.samples.length >= 35 && this.stepDownLevel > 0) {
        this.stepDownLevel = (this.stepDownLevel - 1) as SkinStepDownLevel;
        this.samples = [];
      }
    }
    return this.stepDownLevel;
  }

  getStepDownLevel(): SkinStepDownLevel {
    return this.stepDownLevel;
  }

  getStepDownConfig(): SkinStepDownConfig {
    return getStepDownConfig(this.stepDownLevel);
  }

  getQuality(): SkinQualityTier {
    return this.stepDownLevel >= 4 ? 'low' : 'high';
  }

  forceStepDownLevel(level: SkinStepDownLevel): void {
    this.stepDownLevel = level;
    this.samples = [];
  }

  forceQuality(q: SkinQualityTier): void {
    this.stepDownLevel = q === 'low' ? 4 : 0;
    this.samples = [];
  }
}

export class SkinLifecycleController<TObject3D = unknown, TCamera = unknown> {
  private entries = new Map<string, ActiveSkinEntry<TObject3D, TCamera>>();
  private activeId: string | null = null;
  private counters: ResourceCounters = {
    builds: 0,
    disposals: 0,
    liveGeometries: 0,
    liveMaterials: 0,
    liveTextures: 0,
    liveHandles: 0,
  };

  constructor(
    private readonly resolveDef: (id: string) => SkinDefinition<TObject3D, TCamera> | null,
    private readonly onMounted?: (entry: ActiveSkinEntry<TObject3D, TCamera>) => void,
    private readonly onUnmounted?: (entry: ActiveSkinEntry<TObject3D, TCamera>) => void
  ) {}

  equip(
    skinId: string | null,
    quality: SkinQualityTier,
    reduceEffects: boolean,
    playIntro: boolean = true
  ): ActiveSkinEntry<TObject3D, TCamera> | null {
    if (skinId === this.activeId) {
      return skinId ? this.entries.get(skinId) ?? null : null;
    }

    // Begin dissolve-out on previous active skin
    if (this.activeId) {
      const prev = this.entries.get(this.activeId);
      if (prev) {
        prev.targetDissolve = 0;
        prev.pendingDispose = true;
        prev.idleTimerSec = 0;
        if (reduceEffects) {
          prev.dissolve = 0;
          prev.handle.setDissolve(0);
          prev.handle.setVisible(false);
        } else {
          prev.handle.triggerPulse('recall');
        }
      }
    }

    this.activeId = skinId;
    if (!skinId) return null;

    let entry = this.entries.get(skinId);
    if (!entry) {
      const def = this.resolveDef(skinId);
      if (!def) {
        this.activeId = null;
        return null;
      }
      const handle = def.build({ quality, reduceEffects });
      this.counters.builds++;
      this.counters.liveHandles++;
      this.counters.liveGeometries += handle.stats.geometries;
      this.counters.liveMaterials += handle.stats.materials;
      this.counters.liveTextures += handle.stats.textures;

      entry = {
        def,
        handle,
        dissolve: reduceEffects || !playIntro ? 1 : 0,
        targetDissolve: 1,
        idleTimerSec: 0,
        pendingDispose: false,
      };
      this.entries.set(skinId, entry);
      this.onMounted?.(entry);
    } else {
      entry.pendingDispose = false;
      entry.idleTimerSec = 0;
      entry.targetDissolve = 1;
      entry.handle.setQuality(quality);
      if (reduceEffects || !playIntro) {
        entry.dissolve = 1;
      }
    }

    entry.handle.setVisible(true);
    entry.handle.setDissolve(entry.dissolve);
    if (playIntro && !reduceEffects) {
      entry.handle.triggerPulse('lobbyIntro');
    }
    return entry;
  }

  step(dtRaw: number, reduceEffects: boolean): void {
    const dt = Number.isFinite(dtRaw) ? Math.max(0, Math.min(dtRaw, 0.1)) : 0;
    const rate = 1 / Math.max(SKIN_TIMING.dissolveCrossfadeSec, 0.01);

    for (const [id, entry] of Array.from(this.entries.entries())) {
      if (reduceEffects) {
        entry.dissolve = entry.targetDissolve;
      } else if (entry.dissolve < entry.targetDissolve) {
        entry.dissolve = Math.min(entry.targetDissolve, entry.dissolve + dt * rate);
      } else if (entry.dissolve > entry.targetDissolve) {
        entry.dissolve = Math.max(entry.targetDissolve, entry.dissolve - dt * rate);
      }

      entry.handle.setDissolve(entry.dissolve);

      if (entry.pendingDispose && entry.dissolve <= 0.001) {
        entry.handle.setVisible(false);
        entry.idleTimerSec += dt;
        if (entry.idleTimerSec >= SKIN_TIMING.idleDisposeDelaySec) {
          this.disposeEntry(id, entry);
        }
      }
    }
  }

  advanceIdleClock(seconds: number): number {
    let disposedCount = 0;
    for (const [id, entry] of Array.from(this.entries.entries())) {
      if (entry.pendingDispose) {
        entry.idleTimerSec += Math.max(0, seconds);
        if (entry.idleTimerSec >= SKIN_TIMING.idleDisposeDelaySec) {
          this.disposeEntry(id, entry);
          disposedCount++;
        }
      }
    }
    return disposedCount;
  }

  triggerPulse(anim: Exclude<SkinAnimationName, 'idle'>): void {
    if (!this.activeId) return;
    const entry = this.entries.get(this.activeId);
    entry?.handle.triggerPulse(anim);
  }

  skipIntro(): boolean {
    if (!this.activeId) return false;
    const entry = this.entries.get(this.activeId);
    if (!entry) return false;
    const skipped = entry.handle.skipIntro?.() ?? false;
    if (skipped) {
      entry.dissolve = 1;
      entry.targetDissolve = 1;
      entry.handle.setDissolve(1);
    }
    return skipped;
  }

  isIntroActive(): boolean {
    if (!this.activeId) return false;
    const entry = this.entries.get(this.activeId);
    return entry?.handle.isIntroActive?.() ?? false;
  }

  rebuildActive(quality: SkinQualityTier, reduceEffects: boolean): ActiveSkinEntry<TObject3D, TCamera> | null {
    const active = this.activeId;
    this.disposeAll();
    if (!active) return null;
    return this.equip(active, quality, reduceEffects, false);
  }

  private disposeEntry(id: string, entry: ActiveSkinEntry<TObject3D, TCamera>): void {
    this.entries.delete(id);
    this.onUnmounted?.(entry);
    entry.handle.dispose();
    const s: SkinResourceStats = entry.handle.stats;
    this.counters.disposals++;
    this.counters.liveHandles = Math.max(0, this.counters.liveHandles - 1);
    this.counters.liveGeometries = Math.max(0, this.counters.liveGeometries - s.geometries);
    this.counters.liveMaterials = Math.max(0, this.counters.liveMaterials - s.materials);
    this.counters.liveTextures = Math.max(0, this.counters.liveTextures - s.textures);
  }

  disposeAll(): void {
    this.activeId = null;
    for (const [id, entry] of Array.from(this.entries.entries())) {
      this.disposeEntry(id, entry);
    }
  }

  getActiveEntry(): ActiveSkinEntry<TObject3D, TCamera> | null {
    return this.activeId ? this.entries.get(this.activeId) ?? null : null;
  }

  getActiveId(): string | null {
    return this.activeId;
  }

  getCounters(): ResourceCounters {
    return { ...this.counters };
  }

  getEntries(): Array<ActiveSkinEntry<TObject3D, TCamera>> {
    return Array.from(this.entries.values());
  }
}
