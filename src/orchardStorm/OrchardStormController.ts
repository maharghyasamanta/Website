/**
 * Lazy-loaded orchestrator for the "Orchard Storm" Holo Skin
 * (flavor: campaOrange, skin: campa-orange-orchard-storm).
 *
 * Handles:
 * - Full 10.0 s 9-shot intro above page content, skippable by click or key
 * - Seamless handoff of camera + real 3D Campa Orange can + pull tab click
 * - Play once per apply + Replay + Mute/Sound toggle (OFF by default)
 * - 20 s idle -> warm sunset + "Picked in sunshine.", any input restores daylight
 * - Single-pass GPU optical grade + DOF + label-protected film grain
 * - Reduced motion static hero end state, page-hidden pause, full GPU disposal
 */
import * as THREE from 'three';
import {
  ORCHARD_ORANGE_RADIUS_M,
  ORCHARD_TARGET_ITEM_ID,
  ORCHARD_TIMING,
  ORCHARD_UNITS_PER_METER,
  isOrchardEnabledForItem,
  orchardCanYMToSceneY,
  type OrchardQualityTier,
} from './config';
import {
  OrchardPhysicsSimulation,
  OrchardQualityGovernor,
  OrchardTimeline,
  evaluateOrchardCameraPose,
  type OrchardPhase,
  type OrchardTimelineSnapshot,
} from './simulation';
import { OrchardSceneRig } from './sceneRig';
import { OrchardSoundEngine } from './audio';
import {
  ORCHARD_MAX_BLUR_BODIES,
  OrchardPostComposer,
  type OrchardMotionBlurItem,
} from './postShader';

export interface OrchardStatusSnapshot {
  active: boolean;
  phase: OrchardPhase;
  tier: OrchardQualityTier;
  refreshHz: number;
  uiReturnAlpha: number;
  sunsetTextAlpha: number;
  muted: boolean;
  inIntro: boolean;
}

export interface OrchardStormControllerOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canRoot?: THREE.Object3D;
  pullTabMesh?: THREE.Object3D;
  isSoftwareGl: boolean;
  width: number;
  height: number;
  dpr: number;
  reducedMotion: boolean;
  wordmarkTexture?: THREE.Texture | null;
  onStatus?: (status: OrchardStatusSnapshot) => void;
  onUiReturnAlpha?: (alpha: number) => void;
  onSunsetTextAlpha?: (alpha: number) => void;
  onAssetReady?: () => void;
}

const _projVec = new THREE.Vector3();
const _projNext = new THREE.Vector3();

export class OrchardStormController {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly canRoot?: THREE.Object3D;
  private readonly pullTabMesh?: THREE.Object3D;
  private readonly isSoftwareGl: boolean;
  private viewW: number;
  private viewH: number;
  private dpr: number;
  private readonly wordmarkTexture?: THREE.Texture | null;
  private readonly onStatus?: (status: OrchardStatusSnapshot) => void;
  private readonly onUiReturnAlpha?: (alpha: number) => void;
  private readonly onSunsetTextAlpha?: (alpha: number) => void;
  private readonly onAssetReady?: () => void;

  private readonly timeline: OrchardTimeline;
  private readonly governor: OrchardQualityGovernor;
  private readonly sim: OrchardPhysicsSimulation;
  private readonly audio = new OrchardSoundEngine();

  private rig: OrchardSceneRig | null = null;
  private postComposer: OrchardPostComposer | null = null;

  private activeItemId = '';
  private active = false;
  private paused = false;
  private currentApplyToken = -1;
  private elapsedSec = 0;
  private lastStatusSec = -1;
  private lastUiAlpha = -1;
  private lastSunsetAlpha = -1;
  private prevShotIndex = 0;

  constructor(options: OrchardStormControllerOptions) {
    this.renderer = options.renderer;
    this.scene = options.scene;
    this.camera = options.camera;
    this.canRoot = options.canRoot;
    this.pullTabMesh = options.pullTabMesh;
    this.isSoftwareGl = options.isSoftwareGl;
    this.viewW = Math.max(1, options.width);
    this.viewH = Math.max(1, options.height);
    this.dpr = Math.min(options.dpr || 1, 2);
    this.wordmarkTexture = options.wordmarkTexture;
    this.onStatus = options.onStatus;
    this.onUiReturnAlpha = options.onUiReturnAlpha;
    this.onSunsetTextAlpha = options.onSunsetTextAlpha;
    this.onAssetReady = options.onAssetReady;

    const initialTier: OrchardQualityTier = this.isSoftwareGl ? 'LOW' : 'HIGH';
    this.timeline = new OrchardTimeline({ reducedMotion: options.reducedMotion });
    this.governor = new OrchardQualityGovernor(initialTier);
    this.sim = new OrchardPhysicsSimulation(this.governor.getSpec(), 9417);
  }

  private ensureRig(): OrchardSceneRig {
    if (!this.rig) {
      const spec = this.governor.getSpec();
      this.rig = new OrchardSceneRig({
        spec,
        isSoftwareGl: this.isSoftwareGl,
        wordmarkTexture: this.wordmarkTexture,
        viewAspect: this.viewW / Math.max(1, this.viewH),
        onPhotoReady: () => this.onAssetReady?.(),
      });
      this.scene.add(this.rig.root);

      if (!this.isSoftwareGl && spec.enablePostShader && !this.postComposer) {
        this.postComposer = new OrchardPostComposer(this.renderer, this.scene, this.camera);
        this.postComposer.setSize(this.viewW, this.viewH, this.dpr);
        this.postComposer.setMotionBlurEnabled(spec.enableMotionBlur && !this.isSoftwareGl);
      }
    }
    return this.rig;
  }

  setState(itemId: string, applyToken: number, replayForce: boolean = false): void {
    const wantActive = isOrchardEnabledForItem(itemId);
    if (wantActive) {
      const tokenChanged = applyToken !== this.currentApplyToken;
      if (!this.active || itemId !== this.activeItemId || tokenChanged || replayForce) {
        this.active = true;
        this.activeItemId = ORCHARD_TARGET_ITEM_ID;
        this.currentApplyToken = applyToken;
        const startedIntro = this.timeline.activate(applyToken, replayForce);
        if (startedIntro) {
          this.sim.rebuild(this.governor.getSpec(), 9417 + applyToken);
          this.prevShotIndex = 1;
        } else if (this.timeline.getSnapshot().phase === 'hero') {
          this.sim.settleImmediatelyForHero();
        }
        this.ensureRig();
        this.syncBodyAttributes(this.timeline.getSnapshot());
        this.emitStatus(true);
      }
    } else if (this.active || this.rig) {
      this.active = false;
      this.activeItemId = itemId;
      if (this.rig) {
        this.timeline.beginExit();
      }
      this.resetCanOverrides();
      this.emitUiAlpha(1);
      this.emitSunsetAlpha(0);
      this.syncBodyAttributes(this.timeline.getSnapshot());
      this.emitStatus(true);
    }
  }

  replay(): void {
    if (!this.active) return;
    this.setState(ORCHARD_TARGET_ITEM_ID, this.currentApplyToken, true);
  }

  toggleMute(): boolean {
    const nextMuted = this.audio.toggleMute();
    this.syncBodyAttributes(this.timeline.getSnapshot());
    this.emitStatus(true);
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
    if (paused) {
      this.audio.updateBreeze(0, false);
    }
  }

  skipIntro(): boolean {
    if (!this.active) return false;
    const skipped = this.timeline.skipIntro();
    if (skipped) {
      this.sim.settleImmediatelyForHero();
      this.emitUiAlpha(1);
      this.syncBodyAttributes(this.timeline.getSnapshot());
      this.emitStatus(true);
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
      this.syncBodyAttributes(this.timeline.getSnapshot());
      this.emitStatus(true);
      return true;
    }
    return false;
  }

  seekForTest(timeSec: number, baseCamZ: number = 6.2): void {
    if (!this.active) return;
    this.sim.rebuild(this.governor.getSpec(), 9417);
    this.prevShotIndex = 1;
    const dt = 1 / 60;
    let simT = 0;
    const target = Math.max(0, timeSec);
    this.timeline.activate(this.currentApplyToken, true);
    while (simT < target) {
      const stepDt = Math.min(dt, target - simT);
      const snap = this.timeline.step(stepDt);
      if (this.prevShotIndex < 3 && snap.introTimeSec >= ORCHARD_TIMING.shot2EndSec) {
        this.prevShotIndex = 3;
        const aspect = this.viewW / Math.max(1, this.viewH);
        this.sim.captureMatchCutFromShot2(
          evaluateOrchardCameraPose(ORCHARD_TIMING.shot2EndSec - 0.001, true, baseCamZ),
          evaluateOrchardCameraPose(ORCHARD_TIMING.shot2EndSec, true, baseCamZ),
          aspect
        );
      }
      if (snap.justTriggeredSplash) {
        this.sim.triggerSplashBurst();
      }
      this.sim.advance(stepDt, snap);
      simT += stepDt;
    }
    const finalSnap = this.timeline.getSnapshot();
    this.elapsedSec = target;
    this.rig?.setViewAspect(this.viewW / Math.max(1, this.viewH));
    this.rig?.sync(this.sim, finalSnap, this.elapsedSec, this.canRoot?.rotation.y ?? 0);
    if (this.canRoot) this.canRoot.visible = finalSnap.canVisible;
    if (finalSnap.inIntro) {
      const pose = evaluateOrchardCameraPose(finalSnap.introTimeSec, true, baseCamZ);
      this.camera.position.set(pose.posX, pose.posY, pose.posZ);
      this.camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
      this.camera.fov = pose.fovDeg;
      this.camera.updateProjectionMatrix();
    }
    this.emitUiAlpha(finalSnap.uiReturnAlpha);
    this.emitSunsetAlpha(finalSnap.sunsetTextAlpha);
    this.syncBodyAttributes(finalSnap);
    this.emitStatus(true);
  }

  renderForTest(): boolean {
    if (!this.postComposer || !this.active || this.isSoftwareGl) return false;
    this.syncPostUniforms(this.timeline.getSnapshot());
    this.postComposer.render();
    return true;
  }

  private collectMotionBlurItems(): OrchardMotionBlurItem[] {
    if (!this.governor.getSpec().enableMotionBlur || this.isSoftwareGl) return [];
    const items: OrchardMotionBlurItem[] = [];
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    for (let i = 0; i < this.sim.oranges.length; i++) {
      const o = this.sim.oranges[i];
      if (!o.visible) continue;
      const spd = Math.hypot(o.vx, o.vy, o.vz);
      if (spd < 0.28) continue;
      const wx = o.x * ORCHARD_UNITS_PER_METER;
      const wy = orchardCanYMToSceneY(o.y);
      const wz = o.z * ORCHARD_UNITS_PER_METER;
      _projVec.set(wx, wy, wz);
      const dist = Math.max(0.25, _projVec.distanceTo(this.camera.position));
      _projVec.project(this.camera);
      _projNext
        .set(
          wx + o.vx * 0.03 * ORCHARD_UNITS_PER_METER,
          wy + o.vy * 0.03 * ORCHARD_UNITS_PER_METER,
          wz + o.vz * 0.03 * ORCHARD_UNITS_PER_METER
        )
        .project(this.camera);
      const radiusScene = ORCHARD_ORANGE_RADIUS_M * o.scale * ORCHARD_UNITS_PER_METER;
      const radiusUv = radiusScene / Math.max(0.2, dist * tanHalfFov * 2);
      items.push({
        uvX: (_projVec.x + 1) * 0.5,
        uvY: (_projVec.y + 1) * 0.5,
        radiusUv,
        velUvX: (_projNext.x - _projVec.x) * 0.5,
        velUvY: (_projNext.y - _projVec.y) * 0.5,
      });
      if (items.length >= ORCHARD_MAX_BLUR_BODIES) break;
    }
    return items;
  }

  private syncPostUniforms(snap: OrchardTimelineSnapshot): void {
    if (!this.postComposer) return;
    let minX = 0.41;
    let minY = 0.30;
    let maxX = 0.59;
    let maxY = 0.72;
    let focusUvX = 0.5;
    let focusUvY = 0.5;
    if (this.canRoot && snap.canVisible) {
      _projVec.setFromMatrixPosition(this.canRoot.matrixWorld).project(this.camera);
      const cx = (_projVec.x + 1) * 0.5;
      const cy = (_projVec.y + 1) * 0.5;
      focusUvX = cx;
      focusUvY = cy;
      minX = cx - 0.095;
      maxX = cx + 0.095;
      minY = cy - 0.22;
      maxY = cy + 0.22;
    } else if (snap.phase === 'close_branch') {
      _projVec
        .set(this.sim.branchOrangeWorld.x, this.sim.branchOrangeWorld.y, this.sim.branchOrangeWorld.z)
        .project(this.camera);
      focusUvX = (_projVec.x + 1) * 0.5;
      focusUvY = (_projVec.y + 1) * 0.5;
    }
    const dofAmount =
      snap.phase === 'close_branch' ? 0.56 : snap.phase === 'gust' ? 0.38 : 0.22;
    const motionItems = this.collectMotionBlurItems();
    this.postComposer.updateUniforms(
      this.elapsedSec,
      dofAmount,
      snap.sunsetWeight,
      snap.canVisible ? 1.0 : 0.0,
      minX,
      minY,
      maxX,
      maxY,
      focusUvX,
      focusUvY,
      motionItems
    );
  }

  resize(width: number, height: number, dpr: number): void {
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    this.dpr = Math.min(dpr || 1, 2);
    this.rig?.setViewAspect(this.viewW / Math.max(1, this.viewH));
    this.postComposer?.setSize(this.viewW, this.viewH, this.dpr);
  }

  handleContextRestored(): void {
    if (this.active || this.timeline.isExiting()) {
      this.rig?.dispose();
      this.rig = null;
      this.postComposer?.dispose();
      this.postComposer = null;
      this.ensureRig();
    }
  }

  isActive(): boolean {
    return this.active && Boolean(this.rig);
  }

  isExiting(): boolean {
    return this.timeline.isExiting();
  }

  isIntroActive(): boolean {
    return this.active && this.timeline.isIntroActive();
  }

  isIntroOrTransition(): boolean {
    if (!this.active || this.paused) return false;
    const p = this.timeline.getSnapshot().phase;
    return p !== 'hero' || this.timeline.isExiting();
  }

  private resetCanOverrides(): void {
    if (this.canRoot) {
      this.canRoot.visible = true;
    }
    if (this.pullTabMesh) {
      this.pullTabMesh.rotation.x = 0;
      this.pullTabMesh.position.y = 1.352;
    }
  }

  update(
    dtSec: number,
    frameMs: number,
    baseCamZScene: number
  ): {
    renderedByComposer: boolean;
    overrideCamera: boolean;
    canExtraYawRad: number;
  } {
    if (this.paused) {
      if (this.active && this.timeline.getSnapshot().inIntro) {
        const pausedSnap = this.timeline.getSnapshot();
        const pose = evaluateOrchardCameraPose(pausedSnap.introTimeSec, true, baseCamZScene);
        this.camera.position.set(pose.posX, pose.posY, pose.posZ);
        this.camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
        if (Math.abs(this.camera.fov - pose.fovDeg) > 0.05) {
          this.camera.fov = pose.fovDeg;
          this.camera.updateProjectionMatrix();
        }
        return { renderedByComposer: false, overrideCamera: true, canExtraYawRad: 0 };
      }
      return { renderedByComposer: false, overrideCamera: false, canExtraYawRad: 0 };
    }
    if (!this.active && !this.timeline.isExiting()) {
      return { renderedByComposer: false, overrideCamera: false, canExtraYawRad: 0 };
    }
    if (!this.rig) {
      return { renderedByComposer: false, overrideCamera: false, canExtraYawRad: 0 };
    }

    const totalDt = Math.max(0, Math.min(0.25, Number.isFinite(dtSec) ? dtSec : 0));
    this.elapsedSec += totalDt;

    let remaining = totalDt;
    let snap = this.timeline.getSnapshot();
    while (remaining > 1e-6 || totalDt === 0) {
      const stepDt = Math.min(0.05, remaining);
      remaining -= stepDt;
      snap = this.timeline.step(stepDt);

      if (this.timeline.isDisposed()) {
        this.rig.dispose();
        this.rig = null;
        this.postComposer?.dispose();
        this.postComposer = null;
        this.audio.updateBreeze(0, false);
        this.resetCanOverrides();
        this.emitUiAlpha(1);
        this.emitSunsetAlpha(0);
        this.syncBodyAttributes(snap);
        return { renderedByComposer: false, overrideCamera: false, canExtraYawRad: 0 };
      }

      // Check Shot 2 -> Shot 3 Match Cut exactly as intro crosses 2.5 s
      if (snap.inIntro && this.prevShotIndex < 3 && snap.introTimeSec >= ORCHARD_TIMING.shot2EndSec) {
        this.prevShotIndex = 3;
        const aspect = this.viewW / Math.max(1, this.viewH);
        this.sim.captureMatchCutFromShot2(
          evaluateOrchardCameraPose(ORCHARD_TIMING.shot2EndSec - 0.001, true, baseCamZScene),
          evaluateOrchardCameraPose(ORCHARD_TIMING.shot2EndSec, true, baseCamZScene),
          aspect
        );
      }

      // Trigger synchronized audio & physics events
      if (snap.justSnappedStem) {
        this.audio.playStemSnap();
      }
      if (snap.justTriggeredGust) {
        this.audio.playWindGust();
      }
      if (snap.justTriggeredSplash) {
        this.sim.triggerSplashBurst();
        this.audio.playSplashBurst();
      }
      if (snap.justTriggeredTabClick) {
        this.audio.playTabClick();
      }

      this.sim.advance(stepDt, snap);
      if (totalDt === 0) break;
    }

    const breezeIntensity = snap.phase === 'gust' ? 0.9 : snap.inIntro ? 0.35 : 0.14;
    this.audio.updateBreeze(breezeIntensity, this.active && !this.paused);

    // Refresh-rate quality governor (GPU path)
    if (!this.isSoftwareGl && this.active) {
      this.governor.recordDisplayIntervalMs(frameMs);
      const q = this.governor.recordFrame(frameMs, totalDt);
      if (q.changed) {
        const nextSpec = this.governor.getSpec();
        this.rig.setQualitySpec(nextSpec);
        this.postComposer?.setMotionBlurEnabled(nextSpec.enableMotionBlur && !this.isSoftwareGl);
        this.emitStatus(true);
      }
    }

    this.rig.sync(this.sim, snap, this.elapsedSec, this.canRoot?.rotation.y ?? 0);

    // Drive real Campa Orange can visibility + pull-tab click animation
    if (this.canRoot) {
      this.canRoot.visible = !this.active || snap.canVisible;
    }
    if (this.pullTabMesh) {
      this.pullTabMesh.rotation.x = snap.tabOpenProgress * 0.42;
      this.pullTabMesh.position.y = 1.352 + snap.tabOpenProgress * 0.032;
    }

    // Apply camera override ONLY during intro Shots 1..9 so orbit controls take over cleanly at 10 s
    let overrideCamera = false;
    if (snap.inIntro) {
      const pose = evaluateOrchardCameraPose(snap.introTimeSec, true, baseCamZScene);
      this.camera.position.set(pose.posX, pose.posY, pose.posZ);
      this.camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
      if (Math.abs(this.camera.fov - pose.fovDeg) > 0.05) {
        this.camera.fov = pose.fovDeg;
        this.camera.updateProjectionMatrix();
      }
      overrideCamera = true;
    }

    this.emitUiAlpha(snap.uiReturnAlpha);
    this.emitSunsetAlpha(snap.sunsetTextAlpha);
    this.syncBodyAttributes(snap);
    if (this.elapsedSec - this.lastStatusSec > 0.25) {
      this.emitStatus(false);
    }

    // Optional single-pass optical post shader with strict center label sharpness box
    let renderedByComposer = false;
    if (this.postComposer && this.active && !this.isSoftwareGl) {
      this.syncPostUniforms(snap);
      this.postComposer.render();
      renderedByComposer = true;
    }

    return {
      renderedByComposer,
      overrideCamera,
      canExtraYawRad: snap.canTurnAngleRad,
    };
  }

  private emitUiAlpha(alpha: number): void {
    if (Math.abs(alpha - this.lastUiAlpha) > 0.008) {
      this.lastUiAlpha = alpha;
      this.onUiReturnAlpha?.(alpha);
    }
  }

  private emitSunsetAlpha(alpha: number): void {
    if (Math.abs(alpha - this.lastSunsetAlpha) > 0.008) {
      this.lastSunsetAlpha = alpha;
      this.onSunsetTextAlpha?.(alpha);
    }
  }

  private syncBodyAttributes(snap: OrchardTimelineSnapshot): void {
    if (typeof document === 'undefined') return;
    document.body.dataset.orchardActive = String(this.active);
    document.body.dataset.orchardPhase = snap.phase;
    document.body.dataset.orchardUiAlpha = snap.uiReturnAlpha.toFixed(2);
    document.body.dataset.orchardMuted = String(this.audio.isMuted());
  }

  private emitStatus(force: boolean): void {
    if (!this.onStatus) return;
    if (!force && this.elapsedSec - this.lastStatusSec < 0.2) return;
    this.lastStatusSec = this.elapsedSec;
    const snap = this.timeline.getSnapshot();
    this.onStatus({
      active: this.active,
      phase: snap.phase,
      tier: this.governor.getTier(),
      refreshHz: this.governor.getRefreshRateHz(),
      uiReturnAlpha: snap.uiReturnAlpha,
      sunsetTextAlpha: snap.sunsetTextAlpha,
      muted: this.audio.isMuted(),
      inIntro: snap.inIntro,
    });
  }

  dispose(): void {
    this.active = false;
    this.resetCanOverrides();
    this.audio.dispose();
    this.postComposer?.dispose();
    this.postComposer = null;
    this.rig?.dispose();
    this.rig = null;
    this.emitUiAlpha(1);
    this.emitSunsetAlpha(0);
    if (typeof document !== 'undefined') {
      document.body.dataset.orchardActive = 'false';
      document.body.dataset.orchardPhase = 'idle';
    }
  }
}
