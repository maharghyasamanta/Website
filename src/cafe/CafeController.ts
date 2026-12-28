/**
 * Lazy-loaded orchestrator for the "Midnight Café" Holo Skin 3D layer.
 * Manages timeline (4 s intro -> steady hero -> 20 s idle closing outro),
 * reduced-motion stillness, pause on hidden/off-screen, input wake-up,
 * and complete GPU memory disposal on switch/unmount.
 */
import type * as THREE from 'three';
import { CAFE_TARGET_ITEM_ID, isCafeEnabledForItem } from './config';
import { CafeHeroSimulation, CafeTimeline, type CafePhase } from './simulation';
import { CafeSceneRig } from './sceneRig';

export interface CafeStatusSnapshot {
  active: boolean;
  phase: CafePhase;
  windowBokehLight: number;
  warmLampLight: number;
  coolRimLight: number;
  neonCupLight: number;
  stayTextAlpha: number;
}

export interface CafeControllerOptions {
  scene: THREE.Scene;
  canRoot?: THREE.Object3D;
  pivotRoot?: THREE.Object3D;
  lowTier?: boolean;
  reducedMotion: boolean;
  onStatus?: (st: CafeStatusSnapshot) => void;
  onStayTextAlpha?: (alpha: number) => void;
}

export class CafeController {
  private readonly scene: THREE.Scene;
  private readonly canRoot?: THREE.Object3D;
  private readonly pivotRoot?: THREE.Object3D;
  private readonly lowTier: boolean;
  private readonly onStatus?: (st: CafeStatusSnapshot) => void;
  private readonly onStayTextAlpha?: (alpha: number) => void;

  private readonly timeline: CafeTimeline;
  private readonly sim: CafeHeroSimulation;
  private rig: CafeSceneRig | null = null;

  private activeItemId = '';
  private active = false;
  private paused = false;
  private currentApplyToken = -1;
  private lastStayAlpha = -1;
  private elapsedSec = 0;
  private lastStatusSec = -1;

  constructor(options: CafeControllerOptions) {
    this.scene = options.scene;
    this.canRoot = options.canRoot;
    this.pivotRoot = options.pivotRoot;
    this.lowTier = Boolean(options.lowTier);
    this.onStatus = options.onStatus;
    this.onStayTextAlpha = options.onStayTextAlpha;
    this.timeline = new CafeTimeline({ reducedMotion: options.reducedMotion });
    this.sim = new CafeHeroSimulation('__off__', 8821);
  }

  private ensureRig(): CafeSceneRig {
    if (!this.rig) {
      this.rig = new CafeSceneRig({
        canRoot: this.canRoot,
        pivotRoot: this.pivotRoot,
        lowTier: this.lowTier,
      });
      this.scene.add(this.rig.root);
    }
    return this.rig;
  }

  setState(itemId: string, applyToken: number): void {
    const wantActive = isCafeEnabledForItem(itemId);
    if (wantActive) {
      const tokenChanged = applyToken !== this.currentApplyToken;
      if (!this.active || itemId !== this.activeItemId || tokenChanged) {
        this.active = true;
        this.activeItemId = itemId;
        this.currentApplyToken = applyToken;
        this.timeline.activate(applyToken);
        this.sim.setActiveItem(CAFE_TARGET_ITEM_ID);
        this.ensureRig();
        this.emitStatus(true);
      }
    } else if (this.active || this.rig) {
      this.stopAndDispose(false);
      this.activeItemId = itemId;
    }
  }

  stopAndDispose(resetCompletion: boolean = false): void {
    this.active = false;
    this.timeline.stopAndClear(resetCompletion);
    this.sim.setActiveItem('__off__');
    this.rig?.dispose();
    this.rig = null;
    this.emitStayAlpha(0);
    this.emitStatus(true);
  }

  setReducedMotion(reduce: boolean): void {
    this.timeline.setReducedMotion(reduce);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  recordInput(allowSkipIntro: boolean = false): boolean {
    if (!this.active) return false;
    const res = this.timeline.recordInput(allowSkipIntro);
    if (res.skipped || res.woke) this.emitStatus(true);
    return res.skipped || res.woke;
  }

  handleContextRestored(): void {
    if (this.active) {
      this.rig?.dispose();
      this.rig = null;
      this.ensureRig();
    }
  }

  isActive(): boolean {
    return this.active && Boolean(this.rig);
  }

  isIntroOrTransition(): boolean {
    if (!this.active) return false;
    const p = this.timeline.getPhase();
    return (
      p === 'intro_fog' ||
      p === 'intro_rain' ||
      p === 'intro_wipe' ||
      p === 'outro' ||
      p === 'waking' ||
      (p === 'hero' && !this.timeline.hasNeonStabilized())
    );
  }

  getLightDimScale(): number {
    if (!this.active) return 1;
    const st = this.timeline.getState();
    return 0.14 + 0.86 * Math.max(st.warmLampLight, st.coolRimLight);
  }

  update(dtSec: number): void {
    if (!this.active || this.paused || !this.rig) return;
    const maxFrameDt = this.lowTier ? 0.35 : 0.08;
    const totalDt = Math.max(0, Math.min(maxFrameDt, Number.isFinite(dtSec) ? dtSec : 0));
    this.elapsedSec += totalDt;

    let rem = totalDt;
    while (rem > 1e-4) {
      const chunk = Math.min(0.05, rem);
      this.timeline.step(chunk);
      this.sim.step(chunk, this.timeline.isReducedMotion());
      rem -= chunk;
    }
    const st = this.timeline.getState();
    this.rig.sync(this.sim, st, totalDt);

    this.emitStayAlpha(st.stayTextAlpha);
    if (this.elapsedSec - this.lastStatusSec > 0.25) {
      this.emitStatus(false);
    }
  }

  private emitStayAlpha(alpha: number): void {
    if (Math.abs(alpha - this.lastStayAlpha) > 0.008) {
      this.lastStayAlpha = alpha;
      this.onStayTextAlpha?.(alpha);
    }
  }

  private emitStatus(force: boolean): void {
    if (!this.onStatus) return;
    if (!force && this.elapsedSec - this.lastStatusSec < 0.2) return;
    this.lastStatusSec = this.elapsedSec;
    const st = this.timeline.getState();
    this.onStatus({
      active: this.active,
      phase: st.phase,
      windowBokehLight: st.windowBokehLight,
      warmLampLight: st.warmLampLight,
      coolRimLight: st.coolRimLight,
      neonCupLight: st.neonCupLight,
      stayTextAlpha: st.stayTextAlpha,
    });
  }

  dispose(): void {
    this.stopAndDispose(true);
  }
}
