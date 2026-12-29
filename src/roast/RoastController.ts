/**
 * Lazy-loaded orchestrator for the "Roast Vortex" Holo Skin 3D layer.
 * Tracks timeline (hero loop + 20 s idle outro), can shake during FINISH,
 * reduced motion stillness, pause on hidden/off-screen, and immediate cleanup on exit.
 */
import type * as THREE from 'three';
import { ROAST_TARGET_ITEM_ID, isRoastEnabledForItem } from './config';
import {
  RoastHeroSimulation,
  RoastTimeline,
  type RoastPhase,
} from './simulation';
import { RoastSceneRig } from './sceneRig';

export interface RoastStatusSnapshot {
  active: boolean;
  phase: RoastPhase;
  duskTextAlpha: number;
  espressoDim: number;
}

export interface RoastControllerOptions {
  scene: THREE.Scene;
  canRoot?: THREE.Object3D;
  pivotRoot?: THREE.Object3D;
  reducedMotion: boolean;
  onStatus?: (st: RoastStatusSnapshot) => void;
  onDuskTextAlpha?: (alpha: number) => void;
}

export class RoastController {
  private readonly scene: THREE.Scene;
  private readonly canRoot?: THREE.Object3D;
  private readonly pivotRoot?: THREE.Object3D;
  private readonly onStatus?: (st: RoastStatusSnapshot) => void;
  private readonly onDuskTextAlpha?: (alpha: number) => void;

  private readonly timeline: RoastTimeline;
  private readonly sim: RoastHeroSimulation;
  private rig: RoastSceneRig | null = null;

  private activeItemId = '';
  private active = false;
  private paused = false;
  private currentApplyToken = -1;
  private lastDuskAlpha = -1;
  private elapsedSec = 0;
  private lastStatusSec = -1;

  constructor(options: RoastControllerOptions) {
    this.scene = options.scene;
    this.canRoot = options.canRoot;
    this.pivotRoot = options.pivotRoot;
    this.onStatus = options.onStatus;
    this.onDuskTextAlpha = options.onDuskTextAlpha;
    this.timeline = new RoastTimeline({ reducedMotion: options.reducedMotion });
    this.sim = new RoastHeroSimulation('__off__', 9001);
  }

  private ensureRig(): RoastSceneRig {
    if (!this.rig) {
      this.rig = new RoastSceneRig(this.canRoot, this.pivotRoot);
      this.scene.add(this.rig.root);
    }
    return this.rig;
  }

  setState(itemId: string, applyToken: number): void {
    const wantActive = isRoastEnabledForItem(itemId);
    if (wantActive) {
      const tokenChanged = applyToken !== this.currentApplyToken;
      if (!this.active || itemId !== this.activeItemId || tokenChanged) {
        this.active = true;
        this.activeItemId = itemId;
        this.currentApplyToken = applyToken;
        this.timeline.activate(applyToken);
        this.sim.setActiveItem(ROAST_TARGET_ITEM_ID);
        this.ensureRig();
        this.emitStatus(true);
      }
    } else if (this.active || this.rig) {
      this.stopAndDispose(itemId !== this.activeItemId ? false : false);
      this.activeItemId = itemId;
    }
  }

  stopAndDispose(resetCompletion: boolean = false): void {
    this.active = false;
    this.timeline.stopAndClear(resetCompletion);
    this.sim.setActiveItem('__off__');
    this.rig?.dispose();
    this.rig = null;
    this.emitDuskAlpha(0);
    this.emitStatus(true);
  }

  setReducedMotion(reduce: boolean): void {
    this.timeline.setReducedMotion(reduce);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  skipIntro(): boolean {
    if (!this.active) return false;
    const skipped = this.timeline.skipSequence();
    if (skipped) this.emitStatus(true);
    return skipped;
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
    const p = this.timeline.getState().phase;
    return (
      p === 'rain' ||
      p === 'fill' ||
      p === 'vortex' ||
      p === 'pour' ||
      p === 'finish' ||
      p === 'outro'
    );
  }

  getCanShake(): { rotZ: number; posY: number } {
    if (!this.active) return { rotZ: 0, posY: 0 };
    const st = this.timeline.getState();
    return { rotZ: st.canShakeRad, posY: st.canShakeY };
  }

  getEspressoDim(): number {
    if (!this.active) return 0;
    return this.timeline.getState().espressoDim;
  }

  update(dtSec: number): void {
    if (!this.active || this.paused || !this.rig) return;
    const dt = Math.max(0, Math.min(0.05, Number.isFinite(dtSec) ? dtSec : 0));
    this.elapsedSec += dt;

    this.timeline.step(dt);
    const st = this.timeline.getState();
    this.sim.step(dt, st, this.timeline.isReducedMotion());
    this.rig.sync(this.sim, st);

    this.emitDuskAlpha(st.duskTextAlpha);
    if (this.elapsedSec - this.lastStatusSec > 0.25) {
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
    if (!force && this.elapsedSec - this.lastStatusSec < 0.2) return;
    this.lastStatusSec = this.elapsedSec;
    const st = this.timeline.getState();
    this.onStatus({
      active: this.active,
      phase: st.phase,
      duskTextAlpha: st.duskTextAlpha,
      espressoDim: st.espressoDim,
    });
  }

  dispose(): void {
    this.stopAndDispose(true);
  }
}
