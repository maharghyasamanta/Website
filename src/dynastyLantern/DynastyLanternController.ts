/**
 * Lazy-loaded orchestrator for the "Dynasty Lantern" Legendary HOLO Skin
 * (Veg Steamed Momos: flavor `momos`, skin `momos-dynasty-lantern`).
 * Mirrors `BambooUnveilController` API shape cleanly so SodaSceneCanvas can
 * switch between skins with full GPU disposal and zero leaked resources.
 */
import * as THREE from 'three';
import {
  DYNASTY_LANTERN_SKIN_ID,
  DYNASTY_PHYSICS,
  DYNASTY_QUALITY_SPECS,
  DYNASTY_TARGET_ITEM_ID,
  isDynastyLanternEnabledForItem,
  type DynastyQualityTier,
} from './config';
import {
  DynastyPhysicsSimulation,
  DynastyTimeline,
  evaluateDynastyCameraPose,
  type DynastyPhase,
  type DynastyTimelineSnapshot,
} from './simulation';
import { DynastySceneRig } from './sceneRig';
import { DynastySoundEngine } from './audio';
import { DynastyPostComposer } from './postShader';

export interface DynastyStatusSnapshot {
  active: boolean;
  phase: DynastyPhase;
  tier: DynastyQualityTier;
  uiReturnAlpha: number;
  outroTextAlpha: number;
  muted: boolean;
  inIntro: boolean;
  shotIndex: number;
}

export interface DynastyLanternControllerOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  isSoftwareGl: boolean;
  width: number;
  height: number;
  dpr: number;
  reducedMotion: boolean;
  onStatus?: (status: DynastyStatusSnapshot) => void;
  onUiReturnAlpha?: (alpha: number) => void;
  onOutroTextAlpha?: (alpha: number) => void;
}

export class DynastyLanternController {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private viewW: number;
  private viewH: number;
  private dpr: number;
  private readonly onStatus?: (status: DynastyStatusSnapshot) => void;
  private readonly onUiReturnAlpha?: (alpha: number) => void;
  private readonly onOutroTextAlpha?: (alpha: number) => void;

  private readonly timeline: DynastyTimeline;
  private readonly sim: DynastyPhysicsSimulation;
  private readonly audio = new DynastySoundEngine();
  private readonly tier: DynastyQualityTier;

  private rig: DynastySceneRig | null = null;
  private postComposer: DynastyPostComposer | null = null;

  private activeItemId = '';
  private active = false;
  private paused = false;
  private currentApplyToken = -1;
  private elapsedSec = 0;
  private lastUiAlpha = -1;
  private lastOutroAlpha = -1;

  // One-shot audio cue latches during intro
  private cuedLanterns = false;
  private cuedTray = false;
  private cuedSteam = false;
  private cuedChime = false;

  constructor(options: DynastyLanternControllerOptions) {
    this.renderer = options.renderer;
    this.scene = options.scene;
    this.camera = options.camera;
    this.isSoftwareGl = options.isSoftwareGl;
    this.viewW = Math.max(1, options.width);
    this.viewH = Math.max(1, options.height);
    this.dpr = Math.min(options.dpr || 1, 2);
    this.onStatus = options.onStatus;
    this.onUiReturnAlpha = options.onUiReturnAlpha;
    this.onOutroTextAlpha = options.onOutroTextAlpha;

    this.tier = this.isSoftwareGl ? 'LOW' : 'HIGH';
    const spec = DYNASTY_QUALITY_SPECS[this.tier];
    this.timeline = new DynastyTimeline({
      reducedMotion: options.reducedMotion,
      lanternCount: spec.lanternCount,
    });
    this.sim = new DynastyPhysicsSimulation(spec, 9027);
  }

  private ensureRig(): DynastySceneRig {
    if (!this.rig) {
      const spec = DYNASTY_QUALITY_SPECS[this.tier];
      this.rig = new DynastySceneRig({
        spec,
        isSoftwareGl: this.isSoftwareGl,
        maxAniso: this.renderer.capabilities.getMaxAnisotropy(),
      });
      this.scene.add(this.rig.root);

      if (!this.isSoftwareGl && spec.enablePostShader && !this.postComposer) {
        this.postComposer = new DynastyPostComposer(this.renderer, this.scene, this.camera);
        this.postComposer.setSize(this.viewW, this.viewH, this.dpr);
      }
    }
    return this.rig;
  }

  private releaseRig(): void {
    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
      this.rig = null;
    }
    if (this.postComposer) {
      this.postComposer.dispose();
      this.postComposer = null;
    }
  }

  setState(itemId: string, applyToken: number, replayForce: boolean = false): void {
    const wantActive = isDynastyLanternEnabledForItem(itemId);
    if (wantActive) {
      const tokenChanged = applyToken !== this.currentApplyToken;
      if (!this.active || itemId !== this.activeItemId || tokenChanged || replayForce) {
        this.active = true;
        this.activeItemId = DYNASTY_TARGET_ITEM_ID;
        this.currentApplyToken = applyToken;
        const startedIntro = this.timeline.activate(applyToken, replayForce);
        if (startedIntro) {
          this.sim.rebuild(DYNASTY_QUALITY_SPECS[this.tier], 9027 + applyToken);
          this.cuedLanterns = false;
          this.cuedTray = false;
          this.cuedSteam = false;
          this.cuedChime = false;
        } else if (this.timeline.getSnapshot().phase === 'hero') {
          this.sim.settleImmediatelyForHero();
        }
        const rig = this.ensureRig();
        rig.root.visible = true;
        const snap = this.timeline.getSnapshot();
        this.syncBodyAttributes(snap);
        this.emitStatus(snap);
      }
    } else if (this.active || this.rig) {
      this.active = false;
      this.activeItemId = itemId;
      this.timeline.beginExit();
      this.releaseRig();
      this.emitUiAlpha(1);
      this.emitOutroAlpha(0);
      const snap = this.timeline.getSnapshot();
      this.syncBodyAttributes(snap);
      this.emitStatus(snap);
    }
  }

  replay(): void {
    if (!this.active) return;
    this.setState(DYNASTY_TARGET_ITEM_ID, this.currentApplyToken, true);
  }

  toggleMute(): boolean {
    const nextMuted = this.audio.toggleMute();
    const snap = this.timeline.getSnapshot();
    this.syncBodyAttributes(snap);
    this.emitStatus(snap);
    return nextMuted;
  }

  isMuted(): boolean {
    return this.audio.isMuted();
  }

  setReducedMotion(reduce: boolean): void {
    this.timeline.setReducedMotion(reduce);
    if (reduce && this.active) {
      this.sim.settleImmediatelyForHero();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  skipIntro(): boolean {
    if (!this.active) return false;
    const skipped = this.timeline.skipIntro();
    if (skipped) {
      this.sim.settleImmediatelyForHero();
      this.emitUiAlpha(1);
      const snap = this.timeline.getSnapshot();
      this.syncBodyAttributes(snap);
      this.emitStatus(snap);
    }
    return skipped;
  }

  recordInput(skipIntroIfActive: boolean = false): boolean {
    if (!this.active) return false;
    const res = this.timeline.recordInput(skipIntroIfActive);
    if (res.skipped) {
      this.sim.settleImmediatelyForHero();
      this.emitUiAlpha(1);
    }
    if (res.skipped || res.woke) {
      const snap = this.timeline.getSnapshot();
      this.syncBodyAttributes(snap);
      this.emitStatus(snap);
      return true;
    }
    return false;
  }

  seekForTest(timeSec: number, baseCamZ: number = 6.2): void {
    if (!this.active) return;
    this.sim.rebuild(DYNASTY_QUALITY_SPECS[this.tier], 9027);
    this.timeline.activate(this.currentApplyToken, true);
    const dt = 1 / 60;
    let simT = 0;
    const target = Math.max(0, timeSec);
    while (simT < target) {
      const stepDt = Math.min(dt, target - simT);
      const snap = this.timeline.step(stepDt);
      this.sim.stepFrame(stepDt, snap);
      simT += stepDt;
    }
    const snap = this.timeline.getSnapshot();
    const rig = this.ensureRig();
    const aspect = this.viewW / Math.max(1, this.viewH);
    const pose = evaluateDynastyCameraPose(snap.introTimeSec, snap.inIntro, baseCamZ, aspect);
    this.camera.position.set(pose.posX, pose.posY, pose.posZ);
    this.camera.lookAt(pose.targetX, pose.targetY, pose.targetZ);
    this.camera.fov = pose.fovDeg;
    this.camera.updateProjectionMatrix();
    rig.sync(this.sim, snap, target);
    this.emitUiAlpha(snap.uiReturnAlpha);
    this.emitOutroAlpha(snap.outroTextAlpha);
    this.syncBodyAttributes(snap);
    this.emitStatus(snap);
  }

  resize(width: number, height: number, dpr: number): void {
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    this.dpr = Math.min(dpr || 1, 2);
    this.postComposer?.setSize(this.viewW, this.viewH, this.dpr);
  }

  handleContextRestored(): void {
    this.releaseRig();
    if (this.active) {
      this.ensureRig();
    }
  }

  isIntroActive(): boolean {
    return this.active && this.timeline.isInIntro();
  }

  isIntroOrTransition(): boolean {
    if (!this.active || this.paused) return false;
    const p = this.timeline.getSnapshot().phase;
    return p !== 'hero' && p !== 'idle' && p !== 'disposed';
  }

  isExiting(): boolean {
    return this.timeline.getSnapshot().phase === 'exiting';
  }

  update(
    dtSec: number,
    baseCamZ: number = 6.2
  ): { overrideCamera: boolean; renderedByComposer: boolean } {
    if (!this.active && !this.isExiting()) {
      return { overrideCamera: false, renderedByComposer: false };
    }
    if (this.paused) {
      const inIntro = this.timeline.isInIntro();
      if (inIntro) {
        const snap = this.timeline.getSnapshot();
        const aspect = this.viewW / Math.max(1, this.viewH);
        const pose = evaluateDynastyCameraPose(snap.introTimeSec, true, baseCamZ, aspect);
        this.camera.position.set(pose.posX, pose.posY, pose.posZ);
        this.camera.lookAt(pose.targetX, pose.targetY, pose.targetZ);
        if (Math.abs(this.camera.fov - pose.fovDeg) > 0.01) {
          this.camera.fov = pose.fovDeg;
          this.camera.updateProjectionMatrix();
        }
      }
      return { overrideCamera: inIntro, renderedByComposer: false };
    }

    this.elapsedSec += dtSec;
    const snap = this.timeline.step(dtSec);

    if (snap.phase === 'idle' && !this.active) {
      this.releaseRig();
      return { overrideCamera: false, renderedByComposer: false };
    }

    const rig = this.ensureRig();
    this.sim.stepFrame(dtSec, snap);
    this.audio.updateWind(Math.hypot(this.sim.windX, this.sim.windZ), this.active);

    if (snap.inIntro) {
      if (!this.cuedLanterns && snap.introTimeSec >= 1.55) {
        this.cuedLanterns = true;
        this.audio.playLanternCreak();
        this.audio.playSoftChime(0);
      }
      if (!this.cuedTray && snap.introTimeSec >= 3.45) {
        this.cuedTray = true;
        this.audio.playTraySlide();
      }
      if (!this.cuedSteam && snap.introTimeSec >= 5.3) {
        this.cuedSteam = true;
        this.audio.playSteamHiss(true);
      }
      if (!this.cuedChime && snap.introTimeSec >= 7.8) {
        this.cuedChime = true;
        this.audio.playSoftChime(2);
      }
    }

    const aspect = this.viewW / Math.max(1, this.viewH);
    const overrideCamera = snap.inIntro;
    if (overrideCamera) {
      const pose = evaluateDynastyCameraPose(snap.introTimeSec, true, baseCamZ, aspect);
      this.camera.position.set(pose.posX, pose.posY, pose.posZ);
      this.camera.lookAt(pose.targetX, pose.targetY, pose.targetZ);
      if (Math.abs(this.camera.fov - pose.fovDeg) > 0.01) {
        this.camera.fov = pose.fovDeg;
        this.camera.updateProjectionMatrix();
      }
    }

    rig.sync(this.sim, snap, this.elapsedSec);
    this.emitUiAlpha(snap.uiReturnAlpha);
    this.emitOutroAlpha(snap.outroTextAlpha);
    this.syncBodyAttributes(snap);
    this.emitStatus(snap);

    let renderedByComposer = false;
    if (!this.isSoftwareGl && this.postComposer) {
      this.postComposer.updateUniforms(
        this.elapsedSec,
        snap.inIntro ? 0.42 : 0.32,
        snap.outroDim,
        snap.avgLanternGlow,
        1.0,
        0.28,
        0.24,
        0.72,
        0.80
      );
      this.postComposer.render();
      renderedByComposer = true;
    }

    return { overrideCamera, renderedByComposer };
  }

  private emitUiAlpha(alpha: number): void {
    if (Math.abs(alpha - this.lastUiAlpha) > 0.01) {
      this.lastUiAlpha = alpha;
      this.onUiReturnAlpha?.(alpha);
    }
  }

  private emitOutroAlpha(alpha: number): void {
    if (Math.abs(alpha - this.lastOutroAlpha) > 0.01) {
      this.lastOutroAlpha = alpha;
      this.onOutroTextAlpha?.(alpha);
    }
  }

  private syncBodyAttributes(snap: DynastyTimelineSnapshot): void {
    if (typeof document === 'undefined') return;
    const ds = document.body.dataset;
    ds.dynastyActive = this.active ? 'true' : 'false';
    ds.dynastyPhase = snap.phase;
    ds.dynastyShot = String(snap.shotIndex);
    ds.dynastyUiAlpha = snap.uiReturnAlpha.toFixed(2);
    ds.dynastyMuted = this.audio.isMuted() ? 'true' : 'false';
    ds.dynastySkinId = DYNASTY_LANTERN_SKIN_ID;
    ds.dynastySimMode = DYNASTY_PHYSICS.fixedStepSec ? 'fixed' : 'var';
  }

  private emitStatus(snap: DynastyTimelineSnapshot): void {
    this.onStatus?.({
      active: this.active,
      phase: snap.phase,
      tier: this.tier,
      uiReturnAlpha: snap.uiReturnAlpha,
      outroTextAlpha: snap.outroTextAlpha,
      muted: this.audio.isMuted(),
      inIntro: snap.inIntro,
      shotIndex: snap.shotIndex,
    });
  }

  dispose(): void {
    this.timeline.markDisposed();
    this.audio.dispose();
    this.releaseRig();
    if (typeof document !== 'undefined') {
      document.body.dataset.dynastyActive = 'false';
      document.body.dataset.dynastyPhase = 'disposed';
    }
  }
}
