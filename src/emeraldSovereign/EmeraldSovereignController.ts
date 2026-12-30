/**
 * Lazy-loaded orchestrator for the "Emerald Sovereign" Holo Skin
 * (Campa Cola Can: flavor `campaColaCan`, skin `campa-cola-emerald-sovereign`).
 *
 * Mirrors the exact public API shape of `GlacialShatterController` / `DumRevealController`:
 * - One-time ~3.8 s forging intro (anticipation -> 3 slamming iron plates + sparks ->
 *   emerald crack flood & geometric rune ignition -> settle -> calm idle loop)
 * - Play once per equip + Replay + Sound toggle (OFF by default)
 * - Respects `prefers-reduced-motion` (skips straight to settled hero)
 * - Clean GPU disposal on unmount / context restore
 */
import * as THREE from 'three';
import {
  EMERALD_PHYSICS,
  EMERALD_QUALITY_SPECS,
  EMERALD_SKIN_ID,
  EMERALD_TARGET_ITEM_ID,
  isEmeraldEnabledForItem,
  type EmeraldQualityTier,
} from './config';
import {
  EmeraldPhysicsSimulation,
  EmeraldTimeline,
  evaluateEmeraldCameraPose,
  type EmeraldPhase,
  type EmeraldTimelineSnapshot,
} from './simulation';
import { EmeraldSceneRig } from './sceneRig';
import { EmeraldPostComposer } from './postShader';
import { EmeraldSoundEngine } from './audio';

export interface EmeraldStatusSnapshot {
  active: boolean;
  phase: EmeraldPhase;
  tier: EmeraldQualityTier;
  uiReturnAlpha: number;
  muted: boolean;
  inIntro: boolean;
  crackGlow: number;
}

export interface EmeraldSovereignControllerOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  isSoftwareGl: boolean;
  width: number;
  height: number;
  dpr: number;
  reducedMotion: boolean;
  onStatus?: (status: EmeraldStatusSnapshot) => void;
  onUiReturnAlpha?: (alpha: number) => void;
}

export class EmeraldSovereignController {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private viewW: number;
  private viewH: number;
  private dpr: number;
  private readonly onStatus?: (status: EmeraldStatusSnapshot) => void;
  private readonly onUiReturnAlpha?: (alpha: number) => void;

  private readonly timeline: EmeraldTimeline;
  private readonly sim: EmeraldPhysicsSimulation;
  private readonly audio = new EmeraldSoundEngine();
  private readonly tier: EmeraldQualityTier;

  private rig: EmeraldSceneRig | null = null;
  private postComposer: EmeraldPostComposer | null = null;

  private activeItemId = '';
  private active = false;
  private paused = false;
  private currentApplyToken = -1;
  private elapsedSec = 0;
  private lastUiAlpha = -1;

  constructor(options: EmeraldSovereignControllerOptions) {
    this.renderer = options.renderer;
    this.scene = options.scene;
    this.camera = options.camera;
    this.isSoftwareGl = options.isSoftwareGl;
    this.viewW = Math.max(1, options.width);
    this.viewH = Math.max(1, options.height);
    this.dpr = Math.min(options.dpr || 1, 2);
    this.onStatus = options.onStatus;
    this.onUiReturnAlpha = options.onUiReturnAlpha;

    this.tier = this.isSoftwareGl ? 'LOW' : 'HIGH';
    this.timeline = new EmeraldTimeline({ reducedMotion: options.reducedMotion });
    this.sim = new EmeraldPhysicsSimulation(EMERALD_QUALITY_SPECS[this.tier], 6129);
  }

  private ensureRig(): EmeraldSceneRig {
    if (!this.rig) {
      const spec = EMERALD_QUALITY_SPECS[this.tier];
      this.rig = new EmeraldSceneRig({
        spec,
        isSoftwareGl: this.isSoftwareGl,
        maxAniso: this.renderer.capabilities.getMaxAnisotropy(),
      });
      this.scene.add(this.rig.root);

      if (!this.isSoftwareGl && spec.enablePostShader && !this.postComposer) {
        this.postComposer = new EmeraldPostComposer(
          this.renderer,
          this.scene,
          this.camera
        );
        this.postComposer.setSize(this.viewW, this.viewH, this.dpr);
      }
    }
    return this.rig;
  }

  setState(itemId: string, applyToken: number, replayForce: boolean = false): void {
    const wantActive = isEmeraldEnabledForItem(itemId);
    if (wantActive) {
      const tokenChanged = applyToken !== this.currentApplyToken;
      if (!this.active || itemId !== this.activeItemId || tokenChanged || replayForce) {
        this.active = true;
        this.activeItemId = EMERALD_TARGET_ITEM_ID;
        this.currentApplyToken = applyToken;
        const startedIntro = this.timeline.activate(applyToken, replayForce);
        if (startedIntro) {
          this.sim.rebuild(EMERALD_QUALITY_SPECS[this.tier], 6129 + applyToken);
        } else if (this.timeline.getSnapshot().phase === 'hero') {
          this.sim.settleImmediatelyForHero();
        }
        const rig = this.ensureRig();
        rig.root.visible = true;
        const snap = this.timeline.getSnapshot();
        this.emitUiAlpha(snap.uiReturnAlpha);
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
      const snap = this.timeline.getSnapshot();
      this.syncBodyAttributes(snap);
      this.emitStatus(snap);
    }
  }

  replay(): void {
    if (!this.active) return;
    this.setState(EMERALD_TARGET_ITEM_ID, this.currentApplyToken, true);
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
      this.emitUiAlpha(1);
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.audio.updateAmbient(0, false);
    }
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

  seekForTest(timeSec: number, baseCamZ: number = 6.2): void {
    if (!this.active) return;
    this.sim.rebuild(EMERALD_QUALITY_SPECS[this.tier], 6129);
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
    const pose = evaluateEmeraldCameraPose(snap.introTimeSec, snap.inIntro, baseCamZ, aspect);
    this.camera.position.set(pose.posX, pose.posY, pose.posZ);
    this.camera.lookAt(pose.targetX, pose.targetY, pose.targetZ);
    this.camera.fov = pose.fovDeg;
    this.camera.updateProjectionMatrix();
    rig.sync(this.sim, snap, target, this.camera);
    this.emitUiAlpha(snap.uiReturnAlpha);
    this.syncBodyAttributes(snap);
    this.emitStatus(snap);
  }

  renderForTest(): boolean {
    if (!this.isSoftwareGl && this.postComposer) {
      const snap = this.timeline.getSnapshot();
      this.postComposer.updateUniforms({
        timeSec: this.elapsedSec,
        crackGlow: snap.crackGlow,
        sparkFlash: snap.sparkFlash,
        grainIntensity: 0.014,
        focusProtect: 1.0,
        minX: 0.35,
        minY: 0.24,
        maxX: 0.65,
        maxY: 0.72,
      });
      this.postComposer.render();
      return true;
    }
    return false;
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
        const pose = evaluateEmeraldCameraPose(snap.introTimeSec, true, baseCamZ, aspect);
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

    // Synchronized muted-by-default audio cues
    for (let i = 0; i < 3; i++) {
      if ((snap.plateImpactMask & (1 << i)) !== 0) {
        this.audio.playPlateSlam(i);
      }
    }
    if (snap.justTriggeredRuneChime) {
      this.audio.playRuneChime();
    }
    this.audio.updateAmbient(snap.crackGlow, this.active);

    const aspect = this.viewW / Math.max(1, this.viewH);
    const overrideCamera = snap.inIntro;
    if (overrideCamera) {
      const pose = evaluateEmeraldCameraPose(snap.introTimeSec, true, baseCamZ, aspect);
      this.camera.position.set(pose.posX, pose.posY, pose.posZ);
      this.camera.lookAt(pose.targetX, pose.targetY, pose.targetZ);
      if (Math.abs(this.camera.fov - pose.fovDeg) > 0.01) {
        this.camera.fov = pose.fovDeg;
        this.camera.updateProjectionMatrix();
      }
    }

    rig.sync(this.sim, snap, this.elapsedSec, this.camera);

    this.emitUiAlpha(snap.uiReturnAlpha);
    this.syncBodyAttributes(snap);
    this.emitStatus(snap);

    let renderedByComposer = false;
    if (!this.isSoftwareGl && this.postComposer) {
      this.postComposer.updateUniforms({
        timeSec: this.elapsedSec,
        crackGlow: snap.crackGlow,
        sparkFlash: snap.sparkFlash,
        grainIntensity: 0.014,
        focusProtect: 1.0,
        // Exact front label focus safe box (zero grain/blur/CA/vignette inside!)
        minX: 0.35,
        minY: 0.24,
        maxX: 0.65,
        maxY: 0.72,
      });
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

  private syncBodyAttributes(snap: EmeraldTimelineSnapshot): void {
    if (typeof document === 'undefined') return;
    const ds = document.body.dataset;
    ds.emeraldActive = this.active ? 'true' : 'false';
    ds.emeraldPhase = snap.phase;
    ds.emeraldUiAlpha = snap.uiReturnAlpha.toFixed(2);
    ds.emeraldCrackGlow = snap.crackGlow.toFixed(2);
    ds.emeraldMuted = this.audio.isMuted() ? 'true' : 'false';
    ds.emeraldSkinId = EMERALD_SKIN_ID;
    ds.emeraldSimMode = EMERALD_PHYSICS.fixedStepSec ? 'fixed' : 'var';
  }

  private emitStatus(snap: EmeraldTimelineSnapshot): void {
    this.onStatus?.({
      active: this.active,
      phase: snap.phase,
      tier: this.tier,
      uiReturnAlpha: snap.uiReturnAlpha,
      muted: this.audio.isMuted(),
      inIntro: snap.inIntro,
      crackGlow: snap.crackGlow,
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
      document.body.dataset.emeraldActive = 'false';
      document.body.dataset.emeraldPhase = 'disposed';
    }
  }
}
