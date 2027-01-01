/**
 * Three.js bridge managing equipped Holo Skins on a specific menu item's root rig.
 * Handles lazy mounting, crossfades, 10 s idle disposal, visibility pause,
 * adaptive quality step-down, and WebGL context-loss recovery.
 */

import type * as THREE from 'three';
import {
  AdaptiveQualityMonitor,
  SkinLifecycleController,
  getStepDownConfig,
} from './lifecycle';
import { skinRegistry } from './index';
import type {
  SkinAnimationName,
  SkinPerfSnapshot,
  SkinQualityTier,
  SkinStepDownLevel,
} from './types';

export interface SkinManagerStepInput {
  dt: number;
  elapsedSec: number;
  explodedAmount: number;
  reduceEffects: boolean;
  isCompactViewport: boolean;
  canYawRad: number;
  pageHidden: boolean;
  stageVisible?: boolean;
  stepDownFloor?: SkinStepDownLevel;
}

export class ItemSkinManager {
  private readonly controller: SkinLifecycleController<THREE.Group, THREE.PerspectiveCamera>;
  private readonly qualityMonitor: AdaptiveQualityMonitor;
  private lastYawRad = 0;
  private lastYawVel = 0;
  private lastFrameQuality: SkinQualityTier = 'high';
  private lastStepDownLevel: SkinStepDownLevel = 0;
  private lastUpdateCostMs = 0;
  private avgUpdateCostMs = 0;
  private mountedSkinId: string | null = null;
  private disposed = false;

  constructor(private readonly hostRoot: THREE.Group) {
    this.qualityMonitor = new AdaptiveQualityMonitor('high');
    this.controller = new SkinLifecycleController<THREE.Group, THREE.PerspectiveCamera>(
      (id) => skinRegistry.getById(id),
      (entry) => {
        this.hostRoot.add(entry.handle.root);
      },
      (entry) => {
        this.hostRoot.remove(entry.handle.root);
      }
    );
  }

  equip(
    skinId: string | null,
    options: { reduceEffects: boolean; isCompactViewport: boolean; playIntro?: boolean }
  ): void {
    if (this.disposed) return;
    if (skinId === this.mountedSkinId) return;
    this.mountedSkinId = skinId;
    const stepLevel: SkinStepDownLevel = options.isCompactViewport
      ? 4
      : this.qualityMonitor.getStepDownLevel();
    const quality: SkinQualityTier = options.isCompactViewport
      ? 'low'
      : this.qualityMonitor.getQuality();
    this.lastStepDownLevel = stepLevel;
    this.lastFrameQuality = quality;
    this.controller.equip(skinId, quality, options.reduceEffects, options.playIntro ?? true);
  }

  triggerPulse(anim: Exclude<SkinAnimationName, 'idle'>): void {
    if (this.disposed) return;
    this.controller.triggerPulse(anim);
  }

  skipIntro(): boolean {
    if (this.disposed) return false;
    return this.controller.skipIntro();
  }

  isIntroActive(): boolean {
    if (this.disposed) return false;
    return this.controller.isIntroActive();
  }

  update(input: SkinManagerStepInput): void {
    if (this.disposed || input.pageHidden || input.stageVisible === false) return;

    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const clampedDt = Math.max(0, Math.min(input.dt, 0.05));
    const yawVel = clampedDt > 1e-4 ? (input.canYawRad - this.lastYawRad) / clampedDt : 0;
    const yawAccel = clampedDt > 1e-4 ? (yawVel - this.lastYawVel) / clampedDt : 0;
    this.lastYawRad = input.canYawRad;
    this.lastYawVel = yawVel;

    // Graduated 4-step adaptive step-down ladder on sustained slow frames
    if (input.isCompactViewport) {
      this.lastStepDownLevel = 4;
      this.lastFrameQuality = 'low';
    } else if (!input.reduceEffects) {
      const monitored = this.qualityMonitor.recordFrameMsWithLevel(clampedDt * 1000);
      this.lastStepDownLevel =
        input.stepDownFloor !== undefined && input.stepDownFloor > monitored
          ? input.stepDownFloor
          : monitored;
      this.lastFrameQuality =
        this.lastStepDownLevel >= 3 ? 'low' : this.qualityMonitor.getQuality();
    } else {
      // Full material & blossom quality retained under Reduce effects on desktop
      this.lastStepDownLevel = input.stepDownFloor ?? 0;
      this.lastFrameQuality = this.lastStepDownLevel >= 3 ? 'low' : 'high';
    }

    this.controller.step(clampedDt, input.reduceEffects);

    for (const entry of this.controller.getEntries()) {
      entry.handle.update({
        dt: clampedDt,
        elapsedSec: input.elapsedSec,
        explodedAmount: input.explodedAmount,
        reduceEffects: input.reduceEffects,
        quality: this.lastFrameQuality,
        stepDownLevel: this.lastStepDownLevel,
        canYawRad: input.canYawRad,
        canYawAccelRadPerSec2: Math.max(-45, Math.min(45, yawAccel)),
        dissolve: entry.dissolve,
        animName: 'idle',
        animProgress: 0,
        animTimeSec: 0,
      });
    }

    if (typeof performance !== 'undefined') {
      const cost = Math.max(0, performance.now() - t0);
      this.lastUpdateCostMs = cost;
      this.avgUpdateCostMs =
        this.avgUpdateCostMs === 0 ? cost : this.avgUpdateCostMs * 0.9 + cost * 0.1;
    }
  }

  handleContextRestored(options: { reduceEffects: boolean; isCompactViewport: boolean }): void {
    const activeId = this.mountedSkinId;
    this.controller.disposeAll();
    this.mountedSkinId = null;
    if (activeId) {
      this.equip(activeId, { ...options, playIntro: false });
    }
  }

  getActiveSkinId(): string | null {
    return this.controller.getActiveId();
  }

  getStatus(): {
    activeSkinId: string | null;
    quality: SkinQualityTier;
    stepDownLevel: SkinStepDownLevel;
    liveHandles: number;
  } {
    return {
      activeSkinId: this.controller.getActiveId(),
      quality: this.lastFrameQuality,
      stepDownLevel: this.lastStepDownLevel,
      liveHandles: this.controller.getCounters().liveHandles,
    };
  }

  getPerfSnapshot(): SkinPerfSnapshot {
    const entry = this.controller.getActiveEntry();
    const cfg = getStepDownConfig(this.lastStepDownLevel);
    return {
      activeSkinId: this.controller.getActiveId(),
      quality: this.lastFrameQuality,
      stepDownLevel: this.lastStepDownLevel,
      stepDownLabel: cfg.label,
      updateCostMs: this.lastUpdateCostMs,
      avgUpdateCostMs: this.avgUpdateCostMs,
      activeParticles: entry?.handle.getActiveParticleCount?.() ?? 0,
      drawCalls: entry?.handle.stats.drawCalls ?? 0,
      triangles: entry?.handle.stats.triangles ?? 0,
      liveHandles: this.controller.getCounters().liveHandles,
      introActive: entry?.handle.isIntroActive?.() ?? false,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.controller.disposeAll();
    this.mountedSkinId = null;
  }
}
