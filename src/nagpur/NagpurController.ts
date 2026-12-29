/**
 * Lazy-loaded orchestrator for the "Nagpur Sunrise" Holo Skin.
 * Manages timeline (3s intro, 20s idle -> 4s outro, 1s wake, 0.4s exit fade),
 * SI physics simulation, refresh-rate-aware quality scaling, pause guards,
 * mouse/device-tilt parallax, tap zest/wobble response, and full GPU disposal.
 */
import type * as THREE from 'three';
import {
  NAGPUR_TARGET_ITEM_ID,
  isNagpurEnabledForItem,
  type NagpurQualityTier,
} from './config';
import {
  NagpurQualityGovernor,
  NagpurSimulation,
  NagpurTimeline,
  type NagpurPhase,
} from './simulation';
import { NagpurSceneRig } from './sceneRig';

export interface NagpurStatusSnapshot {
  active: boolean;
  phase: NagpurPhase;
  tier: NagpurQualityTier;
  refreshHz: number;
  duskTextAlpha: number;
  exiting: boolean;
}

export interface NagpurControllerOptions {
  scene: THREE.Scene;
  isSoftwareGl: boolean;
  width: number;
  height: number;
  dpr: number;
  reducedMotion: boolean;
  wordmarkTexture?: THREE.Texture | null;
  onStatus?: (status: NagpurStatusSnapshot) => void;
  onDuskTextAlpha?: (alpha: number) => void;
}

export class NagpurController {
  private readonly scene: THREE.Scene;
  private readonly isSoftwareGl: boolean;
  private viewW: number;
  private viewH: number;
  private dpr: number;
  private readonly wordmarkTexture?: THREE.Texture | null;
  private readonly onStatus?: (status: NagpurStatusSnapshot) => void;
  private readonly onDuskTextAlpha?: (alpha: number) => void;

  private readonly timeline: NagpurTimeline;
  private readonly governor: NagpurQualityGovernor;
  private readonly sim: NagpurSimulation;
  private rig: NagpurSceneRig | null = null;

  private activeItemId = '';
  private active = false;
  private paused = false;
  private elapsedSec = 0;
  private lastDuskAlpha = -1;
  private lastStatusEmitSec = -1;

  private targetParallaxX = 0;
  private targetParallaxY = 0;
  private smoothParallaxX = 0;
  private smoothParallaxY = 0;
  private tiltX = 0;
  private tiltY = 0;

  constructor(options: NagpurControllerOptions) {
    this.scene = options.scene;
    this.isSoftwareGl = options.isSoftwareGl;
    this.viewW = Math.max(1, options.width);
    this.viewH = Math.max(1, options.height);
    this.dpr = Math.min(options.dpr || 1, 2);
    this.wordmarkTexture = options.wordmarkTexture;
    this.onStatus = options.onStatus;
    this.onDuskTextAlpha = options.onDuskTextAlpha;

    const initialTier: NagpurQualityTier = this.isSoftwareGl ? 'LOW' : 'HIGH';
    this.timeline = new NagpurTimeline({ reducedMotion: options.reducedMotion });
    this.governor = new NagpurQualityGovernor(initialTier);
    this.sim = new NagpurSimulation({
      itemId: '__off__',
      spec: this.governor.getSpec(),
      seed: 2026,
    });
  }

  private ensureRig(): NagpurSceneRig {
    if (!this.rig) {
      this.rig = new NagpurSceneRig({
        spec: this.governor.getSpec(),
        isSoftwareGl: this.isSoftwareGl,
        dpr: this.dpr,
        width: this.viewW,
        height: this.viewH,
        wordmarkTexture: this.wordmarkTexture,
      });
      this.scene.add(this.rig.root);
    }
    return this.rig;
  }

  private rebuildRig(): void {
    const prev = this.rig;
    this.rig = null;
    prev?.dispose();
    if (this.active || this.timeline.isExiting()) {
      this.ensureRig();
    }
  }

  setActiveItem(itemId: string): void {
    if (itemId === this.activeItemId) return;
    this.activeItemId = itemId;

    if (isNagpurEnabledForItem(itemId)) {
      this.active = true;
      this.timeline.reset();
      this.sim.setActiveItem(NAGPUR_TARGET_ITEM_ID);
      this.sim.rebuild(this.governor.getSpec());
      this.ensureRig();
      this.emitStatus(true);
    } else {
      this.active = false;
      if (this.rig) {
        this.timeline.beginExit();
      } else {
        this.sim.setActiveItem('__off__');
      }
      this.emitDuskAlpha(0);
      this.emitStatus(true);
    }
  }

  setReducedMotion(reduce: boolean): void {
    this.timeline.setReducedMotion(reduce);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  skipIntro(): boolean {
    if (!this.active) return false;
    const skipped = this.timeline.skipIntro();
    if (skipped) {
      // Populate slices & gentle initial droplets immediately so skip feels seamless
      this.sim.triggerJuiceCrownBurst(Math.min(18, this.governor.getSpec().maxDroplets));
      this.emitStatus(true);
    }
    return skipped;
  }

  recordInput(skipIntroIfActive: boolean = false): boolean {
    if (!this.active) return false;
    const changed = this.timeline.recordInput(skipIntroIfActive);
    if (changed) this.emitStatus(true);
    return changed;
  }

  triggerCanTap(): void {
    if (!this.active) return;
    this.timeline.recordInput(false);
    this.sim.triggerCanTap();
  }

  setPointerParallax(nx: number, ny: number): void {
    this.targetParallaxX = Math.max(-1, Math.min(1, Number.isFinite(nx) ? nx : 0));
    this.targetParallaxY = Math.max(-1, Math.min(1, Number.isFinite(ny) ? ny : 0));
  }

  setDeviceTilt(betaDeg: number | null, gammaDeg: number | null): void {
    if (gammaDeg !== null && Number.isFinite(gammaDeg)) {
      this.tiltX = Math.max(-1, Math.min(1, gammaDeg / 28));
    }
    if (betaDeg !== null && Number.isFinite(betaDeg)) {
      this.tiltY = Math.max(-1, Math.min(1, (betaDeg - 45) / 30));
    }
  }

  resize(width: number, height: number, dpr: number): void {
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    this.dpr = Math.min(dpr || 1, 2);
    this.rig?.resize(this.viewW, this.viewH, this.dpr);
  }

  handleContextRestored(): void {
    if (this.active || this.timeline.isExiting()) {
      this.rebuildRig();
    }
  }

  isActive(): boolean {
    return this.active && Boolean(this.rig);
  }

  isExiting(): boolean {
    return this.timeline.isExiting();
  }

  isIntroOrTransition(): boolean {
    if (!this.active) return false;
    const p = this.timeline.getSnapshot().phase;
    return p === 'intro' || p === 'outro' || p === 'waking' || p === 'exiting';
  }

  getCanWobble(): { rotX: number; rotZ: number } {
    if (!this.active) return { rotX: 0, rotZ: 0 };
    return {
      rotX: this.sim.wobbleAngleX * 0.14,
      rotZ: this.sim.wobbleAngleZ * 0.14,
    };
  }

  getDuskTextAlpha(): number {
    return this.active ? this.timeline.getSnapshot().duskTextAlpha : 0;
  }

  /** Advance timeline, SI physics, and sync Three.js rig. */
  update(dtSec: number, frameMs: number): void {
    if (this.paused || (!this.active && !this.timeline.isExiting())) return;
    if (!this.rig) return;

    const dt = Math.max(0, Math.min(0.05, Number.isFinite(dtSec) ? dtSec : 0));
    this.elapsedSec += dt;

    // Step timeline & handle one-shot events
    const events = this.timeline.step(dt);
    if (events.triggerCrownBurst) {
      this.sim.triggerJuiceCrownBurst();
    }
    if (events.exitComplete) {
      this.rig.dispose();
      this.rig = null;
      this.sim.setActiveItem('__off__');
      this.emitDuskAlpha(0);
      this.emitStatus(true);
      return;
    }

    // Refresh-rate-aware adaptive quality (steps both down and up)
    if (!this.isSoftwareGl && this.active) {
      this.governor.recordDisplayIntervalMs(frameMs);
      const q = this.governor.recordFrame(frameMs, dt);
      if (q.changed) {
        this.sim.rebuild(this.governor.getSpec());
        this.rebuildRig();
        this.emitStatus(true);
      }
    }

    // Smooth parallax combining mouse pointer + device tilt
    const combinedX = Math.max(-1, Math.min(1, this.targetParallaxX + this.tiltX * 0.65));
    const combinedY = Math.max(-1, Math.min(1, this.targetParallaxY + this.tiltY * 0.5));
    const smoothK = 1 - Math.exp(-dt * 4.5);
    this.smoothParallaxX += (combinedX - this.smoothParallaxX) * smoothK;
    this.smoothParallaxY += (combinedY - this.smoothParallaxY) * smoothK;

    const snap = this.timeline.getSnapshot();
    this.sim.advance(dt, snap);
    this.rig?.sync(this.sim, snap, this.elapsedSec, this.smoothParallaxX, this.smoothParallaxY);

    this.emitDuskAlpha(snap.duskTextAlpha);
    if (this.elapsedSec - this.lastStatusEmitSec > 0.25) {
      this.emitStatus(false);
    }
  }

  private emitDuskAlpha(alpha: number): void {
    if (Math.abs(alpha - this.lastDuskAlpha) > 0.008) {
      this.lastDuskAlpha = alpha;
      this.onDuskTextAlpha?.(alpha);
    }
  }

  private emitStatus(force: boolean): void {
    if (!this.onStatus) return;
    if (!force && this.elapsedSec - this.lastStatusEmitSec < 0.2) return;
    this.lastStatusEmitSec = this.elapsedSec;
    const snap = this.timeline.getSnapshot();
    this.onStatus({
      active: this.active,
      phase: snap.phase,
      tier: this.governor.getTier(),
      refreshHz: this.governor.getRefreshRateHz(),
      duskTextAlpha: snap.duskTextAlpha,
      exiting: this.timeline.isExiting(),
    });
  }

  dispose(): void {
    this.active = false;
    this.rig?.dispose();
    this.rig = null;
    this.sim.clearAll();
    this.emitDuskAlpha(0);
  }
}
