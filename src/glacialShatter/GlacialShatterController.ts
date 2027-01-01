/**
 * Lazy-loaded orchestrator for the Campa Cola "Glacial Shatter" Holo Skin
 * (flavor `campaColaCan`, skin `campa-cola-glacial-shatter`), rebuilt for the
 * FREEZE LOOK timeline (4.3 s total, impact at 2.0 s).
 *
 * - Half-resolution mip-LOD frost refraction pass during active freeze/shatter ONLY
 * - Half-res render target disposed immediately once ice falls away / intro finishes
 * - Supports dynamic quality step-down 0–4:
 *   - 0–1: full mip-LOD refraction, beads, dispersion, sparkle
 *   - 2: no chromatic dispersion or beads
 *   - 3: no sparkle micro-glints
 *   - 4: lightweight static frosted fallback overlay (same as LOW / software GL)
 * - `prefers-reduced-motion` / `reduceEffects` skips straight to settled hero with zero freeze
 */
import * as THREE from 'three';
import {
  GLACIAL_LAYER_TIMES,
  GLACIAL_PHYSICS,
  GLACIAL_QUALITY_SPECS,
  GLACIAL_SKIN_ID,
  GLACIAL_TARGET_ITEM_ID,
  isGlacialEnabledForItem,
  type GlacialQualityTier,
  type GlacialStepDownLevel,
} from './config';
import {
  GlacialPhysicsSimulation,
  GlacialTimeline,
  evaluateGlacialCameraPose,
  type GlacialPhase,
  type GlacialTimelineSnapshot,
} from './simulation';
import { GlacialSceneRig } from './sceneRig';
import { GlacialPostComposer } from './postShader';
import { GlacialSoundEngine } from './audio';

export interface GlacialStatusSnapshot {
  active: boolean;
  phase: GlacialPhase;
  tier: GlacialQualityTier;
  uiReturnAlpha: number;
  muted: boolean;
  inIntro: boolean;
  whiteoutOpacity: number;
}

export interface GlacialShatterControllerOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  isSoftwareGl: boolean;
  width: number;
  height: number;
  dpr: number;
  reducedMotion: boolean;
  onStatus?: (status: GlacialStatusSnapshot) => void;
  onUiReturnAlpha?: (alpha: number) => void;
}

export class GlacialShatterController {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private viewW: number;
  private viewH: number;
  private dpr: number;
  private readonly onStatus?: (status: GlacialStatusSnapshot) => void;
  private readonly onUiReturnAlpha?: (alpha: number) => void;

  private readonly timeline: GlacialTimeline;
  private readonly sim: GlacialPhysicsSimulation;
  private readonly audio = new GlacialSoundEngine();
  private readonly tier: GlacialQualityTier;
  private stepDownLevel: GlacialStepDownLevel = 0;

  private rig: GlacialSceneRig | null = null;
  private postComposer: GlacialPostComposer | null = null;

  private activeItemId = '';
  private active = false;
  private paused = false;
  private currentApplyToken = -1;
  private elapsedSec = 0;
  private lastUiAlpha = -1;
  private lastCamDriftX = 0;
  private lastCamDriftY = 0;

  constructor(options: GlacialShatterControllerOptions) {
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
    this.timeline = new GlacialTimeline({ reducedMotion: options.reducedMotion });
    this.sim = new GlacialPhysicsSimulation(GLACIAL_QUALITY_SPECS[this.tier], 4819);
  }

  private ensureRig(): GlacialSceneRig {
    if (!this.rig) {
      const spec = GLACIAL_QUALITY_SPECS[this.tier];
      this.rig = new GlacialSceneRig({
        spec,
        isSoftwareGl: this.isSoftwareGl,
        maxAniso: this.renderer.capabilities.getMaxAnisotropy(),
      });
      this.rig.setFallbackForced(this.stepDownLevel >= 4);
      this.scene.add(this.rig.root);

      if (!this.isSoftwareGl && spec.enablePostShader && !this.postComposer) {
        this.postComposer = new GlacialPostComposer(
          this.renderer,
          this.scene,
          this.camera,
          this.rig.textures.macroReliefMap,
          this.rig.textures.microGrainMap,
          this.rig.textures.beadReliefMap,
          this.rig.textures.fractureMap
        );
        this.postComposer.setSize(this.viewW, this.viewH, this.dpr);
      }
    }
    return this.rig;
  }

  private isFrostPassActive(snap: GlacialTimelineSnapshot): boolean {
    if (this.isSoftwareGl || this.stepDownLevel >= 4) return false;
    if (!GLACIAL_QUALITY_SPECS[this.tier].enablePostShader) return false;
    if (!snap.inIntro) return false;
    return (
      snap.introTimeSec < GLACIAL_LAYER_TIMES.shatterOverlayClearSec + 0.08 &&
      (snap.frostProgress > 0.002 ||
        snap.grainWeight > 0.002 ||
        snap.reliefWeight > 0.002 ||
        snap.crackPrecursor > 0.002)
    );
  }

  setStepDownLevel(level: number): void {
    const clamped = Math.max(0, Math.min(4, Math.round(level))) as GlacialStepDownLevel;
    if (clamped === this.stepDownLevel) return;
    this.stepDownLevel = clamped;
    this.rig?.setFallbackForced(this.stepDownLevel >= 4);
    if (this.stepDownLevel >= 4) {
      this.postComposer?.releaseFreezeTarget();
    }
  }

  setState(itemId: string, applyToken: number, replayForce: boolean = false): void {
    const wantActive = isGlacialEnabledForItem(itemId);
    if (wantActive) {
      const tokenChanged = applyToken !== this.currentApplyToken;
      if (!this.active || itemId !== this.activeItemId || tokenChanged || replayForce) {
        this.active = true;
        this.activeItemId = GLACIAL_TARGET_ITEM_ID;
        this.currentApplyToken = applyToken;
        const startedIntro = this.timeline.activate(applyToken, replayForce);
        if (startedIntro) {
          this.sim.rebuild(GLACIAL_QUALITY_SPECS[this.tier], 4819 + applyToken);
        } else if (this.timeline.getSnapshot().phase === 'hero') {
          this.sim.settleImmediatelyForHero();
          this.postComposer?.releaseFreezeTarget();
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
      this.postComposer?.releaseFreezeTarget();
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
    this.setState(GLACIAL_TARGET_ITEM_ID, this.currentApplyToken, true);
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
      this.postComposer?.releaseFreezeTarget();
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
      this.postComposer?.releaseFreezeTarget();
      this.emitUiAlpha(1);
      const snap = this.timeline.getSnapshot();
      this.syncBodyAttributes(snap);
      this.emitStatus(snap);
    }
    return skipped;
  }

  seekForTest(timeSec: number, baseCamZ: number = 6.2): void {
    if (!this.active) return;
    this.sim.rebuild(GLACIAL_QUALITY_SPECS[this.tier], 4819);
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
    const pose = evaluateGlacialCameraPose(snap.introTimeSec, snap.inIntro, baseCamZ, aspect);
    this.camera.position.set(pose.posX, pose.posY, pose.posZ);
    this.camera.lookAt(pose.targetX, pose.targetY, pose.targetZ);
    this.camera.fov = pose.fovDeg;
    this.camera.updateProjectionMatrix();
    this.lastCamDriftX = pose.posX * 0.45;
    this.lastCamDriftY = (pose.posY - 0.05) * 0.8 + (pose.posZ - baseCamZ) * 0.12;
    rig.sync(this.sim, snap, target, this.camera, aspect);
    this.emitUiAlpha(snap.uiReturnAlpha);
    this.syncBodyAttributes(snap);
    this.emitStatus(snap);
  }

  renderForTest(): boolean {
    const snap = this.timeline.getSnapshot();
    if (!this.postComposer || !this.isFrostPassActive(snap)) {
      this.postComposer?.releaseFreezeTarget();
      return false;
    }
    const aspect = this.viewW / Math.max(1, this.viewH);
    this.postComposer.updateUniforms({
      timeSec: snap.introTimeSec,
      aspect,
      width: this.viewW,
      height: this.viewH,
      camDriftX: this.lastCamDriftX,
      camDriftY: this.lastCamDriftY,
      frostProgress: snap.frostProgress,
      grainWeight: snap.grainWeight,
      reliefWeight: snap.reliefWeight,
      clearWindowStrength: snap.clearWindowStrength,
      warmGlowAmount: snap.warmGlowAmount,
      crackProgress: snap.crackProgress,
      crackPrecursor: snap.crackPrecursor,
      stepDownLevel: this.stepDownLevel,
      exposure: this.renderer.toneMappingExposure || 1.0,
    });
    return this.postComposer.render(true);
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
        const pose = evaluateGlacialCameraPose(snap.introTimeSec, true, baseCamZ, aspect);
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

    if (snap.justTriggeredCrack) {
      this.audio.playIceCrack();
    }
    if (snap.justTriggeredShatter) {
      this.audio.playShatterBurst();
    }
    if (snap.justTriggeredSettle) {
      this.audio.playSettleChime();
    }
    const hushLevel = snap.phase === 'whiteout' ? 0.04 : snap.fogDensity;
    this.audio.updateAmbient(hushLevel, this.active);

    const aspect = this.viewW / Math.max(1, this.viewH);
    const overrideCamera = snap.inIntro;
    if (overrideCamera) {
      const pose = evaluateGlacialCameraPose(snap.introTimeSec, true, baseCamZ, aspect);
      this.camera.position.set(pose.posX, pose.posY, pose.posZ);
      this.camera.lookAt(pose.targetX, pose.targetY, pose.targetZ);
      if (Math.abs(this.camera.fov - pose.fovDeg) > 0.01) {
        this.camera.fov = pose.fovDeg;
        this.camera.updateProjectionMatrix();
      }
      this.lastCamDriftX = pose.posX * 0.45;
      this.lastCamDriftY = (pose.posY - 0.05) * 0.8 + (pose.posZ - baseCamZ) * 0.12;
    }

    rig.sync(this.sim, snap, this.elapsedSec, this.camera, aspect);

    this.emitUiAlpha(snap.uiReturnAlpha);
    this.syncBodyAttributes(snap);
    this.emitStatus(snap);

    let renderedByComposer = false;
    const frostActive = this.isFrostPassActive(snap);
    if (this.postComposer) {
      if (frostActive) {
        this.postComposer.updateUniforms({
          timeSec: this.elapsedSec,
          aspect,
          width: this.viewW,
          height: this.viewH,
          camDriftX: this.lastCamDriftX,
          camDriftY: this.lastCamDriftY,
          frostProgress: snap.frostProgress,
          grainWeight: snap.grainWeight,
          reliefWeight: snap.reliefWeight,
          clearWindowStrength: snap.clearWindowStrength,
          warmGlowAmount: snap.warmGlowAmount,
          crackProgress: snap.crackProgress,
          crackPrecursor: snap.crackPrecursor,
          stepDownLevel: this.stepDownLevel,
          exposure: this.renderer.toneMappingExposure || 1.0,
        });
        renderedByComposer = this.postComposer.render(true);
      } else {
        // Release half-res mipmapped render target immediately once ice falls away
        this.postComposer.releaseFreezeTarget();
      }
    }

    return { overrideCamera, renderedByComposer };
  }

  private emitUiAlpha(alpha: number): void {
    if (Math.abs(alpha - this.lastUiAlpha) > 0.01) {
      this.lastUiAlpha = alpha;
      this.onUiReturnAlpha?.(alpha);
    }
  }

  private syncBodyAttributes(snap: GlacialTimelineSnapshot): void {
    if (typeof document === 'undefined') return;
    const ds = document.body.dataset;
    ds.glacialActive = this.active ? 'true' : 'false';
    ds.glacialPhase = snap.phase;
    ds.glacialUiAlpha = snap.uiReturnAlpha.toFixed(2);
    ds.glacialWhiteout = snap.whiteoutOpacity.toFixed(2);
    ds.glacialMuted = this.audio.isMuted() ? 'true' : 'false';
    ds.glacialSkinId = GLACIAL_SKIN_ID;
    ds.glacialSimMode = GLACIAL_PHYSICS.fixedStepSec ? 'fixed' : 'var';
    ds.glacialStepDown = String(this.stepDownLevel);
    ds.glacialRtActive = this.postComposer?.hasActiveTarget() ? 'true' : 'false';
  }

  private emitStatus(snap: GlacialTimelineSnapshot): void {
    this.onStatus?.({
      active: this.active,
      phase: snap.phase,
      tier: this.tier,
      uiReturnAlpha: snap.uiReturnAlpha,
      muted: this.audio.isMuted(),
      inIntro: snap.inIntro,
      whiteoutOpacity: snap.whiteoutOpacity,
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
      document.body.dataset.glacialActive = 'false';
      document.body.dataset.glacialPhase = 'disposed';
      document.body.dataset.glacialRtActive = 'false';
    }
  }
}
