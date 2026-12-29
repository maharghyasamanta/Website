/**
 * Lazy-loaded orchestrator for the "Dum Reveal" Holo Skin
 * (Chicken Biriyani: flavor `biriyani`, skin `biryani-dum-reveal`).
 *
 * Handles:
 * - Full 12.0 s 7-shot intro above page content, skippable by click or key
 * - Fixed 1/120 s step physics (rice piling, chicken, herbs, saffron milk soak, damped lid, steam, whole spices)
 * - Play once per apply + Replay + Sound toggle (OFF by default)
 * - 20 s idle outro -> embers dim, lid closes gently, "Slow cooked. Worth the wait." fades in; input reopens
 * - Reduced motion static open settled end state, hidden pause, full GPU disposal
 */
import * as THREE from 'three';
import {
  DUM_PHYSICS,
  DUM_QUALITY_SPECS,
  DUM_SKIN_ID,
  DUM_TARGET_ITEM_ID,
  DUM_TIMING,
  isDumEnabledForItem,
  type DumQualityTier,
} from './config';
import {
  DumPhysicsSimulation,
  DumTimeline,
  evaluateDumCameraPose,
  type DumPhase,
  type DumTimelineSnapshot,
} from './simulation';
import { DumSceneRig } from './sceneRig';
import { DumSoundEngine } from './audio';
import { DumPostComposer } from './postShader';

export interface DumStatusSnapshot {
  active: boolean;
  phase: DumPhase;
  tier: DumQualityTier;
  uiReturnAlpha: number;
  outroTextAlpha: number;
  muted: boolean;
  inIntro: boolean;
  shotIndex: number;
}

export interface DumRevealControllerOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  isSoftwareGl: boolean;
  width: number;
  height: number;
  dpr: number;
  reducedMotion: boolean;
  onStatus?: (status: DumStatusSnapshot) => void;
  onUiReturnAlpha?: (alpha: number) => void;
  onOutroTextAlpha?: (alpha: number) => void;
}

export class DumRevealController {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private viewW: number;
  private viewH: number;
  private dpr: number;
  private readonly onStatus?: (status: DumStatusSnapshot) => void;
  private readonly onUiReturnAlpha?: (alpha: number) => void;
  private readonly onOutroTextAlpha?: (alpha: number) => void;

  private readonly timeline: DumTimeline;
  private readonly sim: DumPhysicsSimulation;
  private readonly audio = new DumSoundEngine();
  private readonly tier: DumQualityTier;

  private rig: DumSceneRig | null = null;
  private postComposer: DumPostComposer | null = null;

  private activeItemId = '';
  private active = false;
  private paused = false;
  private currentApplyToken = -1;
  private elapsedSec = 0;
  private lastUiAlpha = -1;
  private lastOutroAlpha = -1;
  private lastShotTriggered = 0;
  private triggeredSaffronCue = false;
  private triggeredPotCue = false;
  private triggeredLidCue = false;

  constructor(options: DumRevealControllerOptions) {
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
    this.timeline = new DumTimeline({ reducedMotion: options.reducedMotion });
    this.sim = new DumPhysicsSimulation(DUM_QUALITY_SPECS[this.tier], 7209);
  }

  private ensureRig(): DumSceneRig {
    if (!this.rig) {
      const spec = DUM_QUALITY_SPECS[this.tier];
      this.rig = new DumSceneRig({
        spec,
        isSoftwareGl: this.isSoftwareGl,
        maxAniso: this.renderer.capabilities.getMaxAnisotropy(),
        viewAspect: this.viewW / Math.max(1, this.viewH),
      });
      this.scene.add(this.rig.root);

      if (!this.isSoftwareGl && spec.enablePostShader && !this.postComposer) {
        this.postComposer = new DumPostComposer(this.renderer, this.scene, this.camera);
        this.postComposer.setSize(this.viewW, this.viewH, this.dpr);
      }
    }
    return this.rig;
  }

  setState(itemId: string, applyToken: number, replayForce: boolean = false): void {
    const wantActive = isDumEnabledForItem(itemId);
    if (wantActive) {
      const tokenChanged = applyToken !== this.currentApplyToken;
      if (!this.active || itemId !== this.activeItemId || tokenChanged || replayForce) {
        this.active = true;
        this.activeItemId = DUM_TARGET_ITEM_ID;
        this.currentApplyToken = applyToken;
        const startedIntro = this.timeline.activate(applyToken, replayForce);
        if (startedIntro) {
          this.sim.rebuild(DUM_QUALITY_SPECS[this.tier], 7209 + applyToken);
          this.rig?.resetRiceDirtyFlag();
          this.lastShotTriggered = 1;
          this.triggeredPotCue = false;
          this.triggeredSaffronCue = false;
          this.triggeredLidCue = false;
        } else if (this.timeline.getSnapshot().phase === 'hero') {
          this.sim.settleImmediatelyForHero();
          this.rig?.resetRiceDirtyFlag();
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
      this.audio.updateAmbient(0, false);
      this.emitUiAlpha(1);
      this.emitOutroAlpha(0);
      const snap = this.timeline.getSnapshot();
      this.syncBodyAttributes(snap);
      this.emitStatus(snap);
    }
  }

  replay(): void {
    if (!this.active) return;
    this.setState(DUM_TARGET_ITEM_ID, this.currentApplyToken, true);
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
      this.rig?.resetRiceDirtyFlag();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.audio.updateAmbient(0, false);
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  skipIntro(): boolean {
    if (!this.active) return false;
    const skipped = this.timeline.skipIntro();
    if (skipped) {
      this.sim.settleImmediatelyForHero();
      this.rig?.resetRiceDirtyFlag();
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
      this.rig?.resetRiceDirtyFlag();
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
    this.sim.rebuild(DUM_QUALITY_SPECS[this.tier], 7209);
    this.rig?.resetRiceDirtyFlag();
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
    const pose = evaluateDumCameraPose(snap.introTimeSec, snap.inIntro, baseCamZ, aspect);
    this.camera.position.set(pose.posX, pose.posY, pose.posZ);
    this.camera.lookAt(pose.targetX, pose.targetY, pose.targetZ);
    this.camera.fov = pose.fovDeg;
    this.camera.updateProjectionMatrix();
    rig.sync(this.sim, snap, target, this.camera);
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
      const rig = this.ensureRig();
      rig.resetRiceDirtyFlag();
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
        const pose = evaluateDumCameraPose(snap.introTimeSec, true, baseCamZ, aspect);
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

    // Trigger synchronized audio cues during intro playback
    if (snap.inIntro) {
      if (!this.triggeredPotCue && snap.introTimeSec >= 0.88) {
        this.triggeredPotCue = true;
        this.audio.playCopperThud(true);
      }
      if (!this.triggeredSaffronCue && snap.introTimeSec >= 3.74) {
        this.triggeredSaffronCue = true;
        this.audio.playSaffronPour();
      }
      if (!this.triggeredLidCue && snap.introTimeSec >= 4.92) {
        this.triggeredLidCue = true;
        this.audio.playCopperThud(false);
      }
      if (snap.shotIndex !== this.lastShotTriggered) {
        this.lastShotTriggered = snap.shotIndex;
        if (snap.shotIndex === 4) {
          this.audio.playSteamHiss(false);
        } else if (snap.shotIndex === 5) {
          this.audio.playCopperThud(false);
          this.audio.playSteamHiss(true);
        } else if (snap.shotIndex === 6) {
          this.audio.playSpiceChime();
        }
      }
    }

    this.audio.updateAmbient(snap.emberIntensity, this.active);

    const aspect = this.viewW / Math.max(1, this.viewH);
    const overrideCamera = snap.inIntro;
    if (overrideCamera) {
      const pose = evaluateDumCameraPose(snap.introTimeSec, true, baseCamZ, aspect);
      this.camera.position.set(pose.posX, pose.posY, pose.posZ);
      this.camera.lookAt(pose.targetX, pose.targetY, pose.targetZ);
      if (Math.abs(this.camera.fov - pose.fovDeg) > 0.01) {
        this.camera.fov = pose.fovDeg;
        this.camera.updateProjectionMatrix();
      }
    }

    rig.sync(this.sim, snap, this.elapsedSec, this.camera);

    this.emitUiAlpha(snap.uiReturnAlpha);
    this.emitOutroAlpha(snap.outroTextAlpha);
    this.syncBodyAttributes(snap);
    this.emitStatus(snap);

    let renderedByComposer = false;
    if (!this.isSoftwareGl && this.postComposer) {
      this.postComposer.updateUniforms(
        this.elapsedSec,
        snap.heatShimmer,
        snap.inIntro ? 0.34 : 0.24,
        snap.emberDim,
        1.0,
        0.30,
        0.22,
        0.70,
        0.82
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

  private syncBodyAttributes(snap: DumTimelineSnapshot): void {
    if (typeof document === 'undefined') return;
    const ds = document.body.dataset;
    ds.dumActive = this.active ? 'true' : 'false';
    ds.dumPhase = snap.phase;
    ds.dumShot = String(snap.shotIndex);
    ds.dumUiAlpha = snap.uiReturnAlpha.toFixed(2);
    ds.dumMuted = this.audio.isMuted() ? 'true' : 'false';
    ds.dumSkinId = DUM_SKIN_ID;
    ds.dumSimMode = DUM_PHYSICS.fixedStepSec ? 'fixed' : 'var';
  }

  private emitStatus(snap: DumTimelineSnapshot): void {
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
      document.body.dataset.dumActive = 'false';
      document.body.dataset.dumPhase = 'disposed';
    }
  }
}
