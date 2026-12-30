/**
 * Lazy-loaded orchestrator for the "Bamboo Unveil" Holo Skin
 * (Veg Steamed Momos: flavor `momos`, skin `momos-bamboo-unveil`).
 *
 * Handles:
 * - 9.0 s 4-shot intro above page content, skippable on click or key
 * - Fixed 1/120 s SI physics (weighted lid arc to upper-left perch, seam hiss, billowing steam, ambient wisps)
 * - Play once per apply + Replay + Sound toggle (OFF by default)
 * - 20 s idle outro -> lid gently closes, "Steamed fresh. Best warm." fades in; input wakes
 * - Reduced motion static settled hero state, hidden pause, full GPU disposal
 */
import * as THREE from 'three';
import {
  BAMBOO_PHYSICS,
  BAMBOO_QUALITY_SPECS,
  BAMBOO_UNVEIL_SKIN_ID,
  MOMOS_TARGET_ITEM_ID,
  isBambooUnveilEnabledForItem,
  type BambooQualityTier,
} from './config';
import {
  BambooPhysicsSimulation,
  BambooTimeline,
  evaluateBambooCameraPose,
  type BambooPhase,
  type BambooTimelineSnapshot,
} from './simulation';
import { BambooSceneRig } from './sceneRig';
import { BambooSoundEngine } from './audio';
import { BambooPostComposer } from './postShader';

export interface BambooStatusSnapshot {
  active: boolean;
  phase: BambooPhase;
  tier: BambooQualityTier;
  uiReturnAlpha: number;
  outroTextAlpha: number;
  muted: boolean;
  inIntro: boolean;
  shotIndex: number;
}

export interface BambooUnveilControllerOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  isSoftwareGl: boolean;
  width: number;
  height: number;
  dpr: number;
  reducedMotion: boolean;
  onStatus?: (status: BambooStatusSnapshot) => void;
  onUiReturnAlpha?: (alpha: number) => void;
  onOutroTextAlpha?: (alpha: number) => void;
}

export class BambooUnveilController {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private viewW: number;
  private viewH: number;
  private dpr: number;
  private readonly onStatus?: (status: BambooStatusSnapshot) => void;
  private readonly onUiReturnAlpha?: (alpha: number) => void;
  private readonly onOutroTextAlpha?: (alpha: number) => void;

  private readonly timeline: BambooTimeline;
  private readonly sim: BambooPhysicsSimulation;
  private readonly audio = new BambooSoundEngine();
  private readonly tier: BambooQualityTier;

  private rig: BambooSceneRig | null = null;
  private postComposer: BambooPostComposer | null = null;

  private activeItemId = '';
  private active = false;
  private paused = false;
  private currentApplyToken = -1;
  private elapsedSec = 0;
  private lastUiAlpha = -1;
  private lastOutroAlpha = -1;
  private lastShotTriggered = 0;
  private triggeredSeamHiss = false;
  private triggeredLiftClack = false;

  constructor(options: BambooUnveilControllerOptions) {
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
    this.timeline = new BambooTimeline({ reducedMotion: options.reducedMotion });
    this.sim = new BambooPhysicsSimulation(BAMBOO_QUALITY_SPECS[this.tier], 8421);
  }

  private ensureRig(): BambooSceneRig {
    if (!this.rig) {
      const spec = BAMBOO_QUALITY_SPECS[this.tier];
      this.rig = new BambooSceneRig({
        spec,
        isSoftwareGl: this.isSoftwareGl,
        maxAniso: this.renderer.capabilities.getMaxAnisotropy(),
      });
      this.scene.add(this.rig.root);

      if (!this.isSoftwareGl && spec.enablePostShader && !this.postComposer) {
        this.postComposer = new BambooPostComposer(this.renderer, this.scene, this.camera);
        this.postComposer.setSize(this.viewW, this.viewH, this.dpr);
      }
    }
    return this.rig;
  }

  setState(itemId: string, applyToken: number, replayForce: boolean = false): void {
    const wantActive = isBambooUnveilEnabledForItem(itemId);
    if (wantActive) {
      const tokenChanged = applyToken !== this.currentApplyToken;
      if (!this.active || itemId !== this.activeItemId || tokenChanged || replayForce) {
        this.active = true;
        this.activeItemId = MOMOS_TARGET_ITEM_ID;
        this.currentApplyToken = applyToken;
        const startedIntro = this.timeline.activate(applyToken, replayForce);
        if (startedIntro) {
          this.sim.rebuild(BAMBOO_QUALITY_SPECS[this.tier], 8421 + applyToken);
          this.lastShotTriggered = 1;
          this.triggeredSeamHiss = false;
          this.triggeredLiftClack = false;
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
      if (this.rig) {
        this.timeline.beginExit();
        this.rig.root.visible = false;
      }
      this.emitUiAlpha(1);
      this.emitOutroAlpha(0);
      const snap = this.timeline.getSnapshot();
      this.syncBodyAttributes(snap);
      this.emitStatus(snap);
    }
  }

  replay(): void {
    if (!this.active) return;
    this.setState(MOMOS_TARGET_ITEM_ID, this.currentApplyToken, true);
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
    this.sim.rebuild(BAMBOO_QUALITY_SPECS[this.tier], 8421);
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
    const pose = evaluateBambooCameraPose(snap.introTimeSec, snap.inIntro, baseCamZ, aspect);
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
    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
      this.rig = null;
    }
    if (this.postComposer) {
      this.postComposer.dispose();
      this.postComposer = null;
    }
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
        const pose = evaluateBambooCameraPose(snap.introTimeSec, true, baseCamZ, aspect);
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

    if (snap.phase === 'idle' && !this.active && this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
      this.rig = null;
      this.postComposer?.dispose();
      this.postComposer = null;
      return { overrideCamera: false, renderedByComposer: false };
    }

    const rig = this.ensureRig();
    this.sim.stepFrame(dtSec, snap);

    // Synchronized muted-by-default procedural sound cues
    if (snap.inIntro) {
      if (!this.triggeredSeamHiss && snap.introTimeSec >= 0.45) {
        this.triggeredSeamHiss = true;
        this.audio.playSteamHiss(false);
      }
      if (!this.triggeredLiftClack && snap.introTimeSec >= 2.25) {
        this.triggeredLiftClack = true;
        this.audio.playBambooClack(false);
        this.audio.playSteamHiss(true);
      }
      if (snap.shotIndex !== this.lastShotTriggered) {
        this.lastShotTriggered = snap.shotIndex;
        if (snap.shotIndex === 3) {
          this.audio.playBambooClack(true);
        }
      }
    }

    const aspect = this.viewW / Math.max(1, this.viewH);
    const overrideCamera = snap.inIntro;
    if (overrideCamera) {
      const pose = evaluateBambooCameraPose(snap.introTimeSec, true, baseCamZ, aspect);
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
        snap.inIntro ? 0.36 : 0.28,
        snap.steamTintDim,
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

  private syncBodyAttributes(snap: BambooTimelineSnapshot): void {
    if (typeof document === 'undefined') return;
    const ds = document.body.dataset;
    ds.bambooActive = this.active ? 'true' : 'false';
    ds.bambooPhase = snap.phase;
    ds.bambooShot = String(snap.shotIndex);
    ds.bambooUiAlpha = snap.uiReturnAlpha.toFixed(2);
    ds.bambooMuted = this.audio.isMuted() ? 'true' : 'false';
    ds.bambooSkinId = BAMBOO_UNVEIL_SKIN_ID;
    ds.bambooSimMode = BAMBOO_PHYSICS.fixedStepSec ? 'fixed' : 'var';
  }

  private emitStatus(snap: BambooTimelineSnapshot): void {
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
    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
      this.rig = null;
    }
    if (this.postComposer) {
      this.postComposer.dispose();
      this.postComposer = null;
    }
    if (typeof document !== 'undefined') {
      document.body.dataset.bambooActive = 'false';
      document.body.dataset.bambooPhase = 'disposed';
    }
  }
}
