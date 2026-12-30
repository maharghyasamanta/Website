/**
 * Lazy-loaded orchestrator for the "Chilli Oil Cascade" HOLO skin
 * (flavor: momo, skin: momo-chilli-oil-cascade).
 *
 * Exposes the full app integration API:
 * - setState(itemId, applyToken, replayForce)
 * - replay(), toggleMute(), skipIntro(), isIntroActive()
 * - getActiveParticleCount(), setStepDown(level)
 * - update(dt), render(), resize(w, h, dpr), setPaused(paused)
 * - handleContextRestored(), seekForTest(tSec), renderForTest(), dispose()
 */
import * as THREE from 'three';
import {
  MOMO_LENS,
  MOMO_SHOTS,
  MOMO_STEP_DOWN_LADDER,
  getActiveParticleCap,
  isMomoCascadeEnabledForItem,
  type MomoQualityTier,
  type MomoStepDownLevel,
} from './config';
import {
  MomoCascadeSimulation,
  MomoCascadeTimeline,
  evaluateMomoCameraPose,
  type MomoCascadePhase,
} from './simulation';
import { MomoCascadeSceneRig } from './sceneRig';
import { MomoCascadeAudio } from './audio';
import { MomoCascadePostComposer } from './postShader';

export interface MomoCascadeStatusSnapshot {
  active: boolean;
  phase: MomoCascadePhase;
  uiAlpha: number;
  muted: boolean;
  inIntro: boolean;
  stepDownLevel: MomoStepDownLevel;
  activeParticles: number;
}

export interface MomoCascadeControllerOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  momoRoot?: THREE.Object3D;
  momoMaterials?: THREE.MeshPhysicalMaterial[];
  isSoftwareGl: boolean;
  width: number;
  height: number;
  dpr: number;
  reducedMotion: boolean;
  onStatus?: (status: MomoCascadeStatusSnapshot) => void;
  onUiAlpha?: (alpha: number) => void;
}

export class MomoCascadeController {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly momoRoot?: THREE.Object3D;
  private readonly momoMaterials?: THREE.MeshPhysicalMaterial[];
  private readonly isSoftwareGl: boolean;
  private viewW: number;
  private viewH: number;
  private dpr: number;
  private readonly onStatus?: (status: MomoCascadeStatusSnapshot) => void;
  private readonly onUiAlpha?: (alpha: number) => void;

  private readonly timeline: MomoCascadeTimeline;
  private readonly sim: MomoCascadeSimulation;
  private readonly audio = new MomoCascadeAudio();
  private readonly quality: MomoQualityTier;
  private stepDownLevel: MomoStepDownLevel = 0;

  private rig: MomoCascadeSceneRig | null = null;
  private postComposer: MomoCascadePostComposer | null = null;

  private active = false;
  private paused = false;
  private currentToken = -1;
  private elapsedSec = 0;
  private lastUiAlpha = -1;
  private lastPhase: MomoCascadePhase = 'disposed';

  constructor(options: MomoCascadeControllerOptions) {
    this.renderer = options.renderer;
    this.scene = options.scene;
    this.camera = options.camera;
    this.momoRoot = options.momoRoot;
    this.momoMaterials = options.momoMaterials;
    this.isSoftwareGl = options.isSoftwareGl;
    this.viewW = Math.max(1, options.width);
    this.viewH = Math.max(1, options.height);
    this.dpr = Math.min(options.dpr || 1, 2);
    this.onStatus = options.onStatus;
    this.onUiAlpha = options.onUiAlpha;

    this.quality = this.isSoftwareGl ? 'low' : 'high';
    this.timeline = new MomoCascadeTimeline({ reducedMotion: options.reducedMotion });
    this.sim = new MomoCascadeSimulation(getActiveParticleCap(this.quality, this.stepDownLevel), 5521);
  }

  private ensureRig(): MomoCascadeSceneRig {
    if (!this.rig) {
      this.rig = new MomoCascadeSceneRig({
        maxParticles: getActiveParticleCap(this.quality, this.stepDownLevel),
        isSoftwareGl: this.isSoftwareGl,
        momoMaterials: this.momoMaterials,
      });
      this.scene.add(this.rig.root);

      const stepSpec = MOMO_STEP_DOWN_LADDER[this.stepDownLevel];
      if (!this.isSoftwareGl && stepSpec.enablePostShader && !this.postComposer) {
        this.postComposer = new MomoCascadePostComposer(this.renderer, this.scene, this.camera);
        this.postComposer.setSize(this.viewW, this.viewH, this.dpr);
      }
    }
    return this.rig;
  }

  setState(itemId: string, applyToken: number, replayForce: boolean = false): void {
    const want = isMomoCascadeEnabledForItem(itemId);
    if (want) {
      const tokenChanged = applyToken !== this.currentToken;
      if (!this.active || tokenChanged || replayForce) {
        this.active = true;
        this.currentToken = applyToken;
        const started = this.timeline.activate(applyToken, replayForce);
        this.ensureRig();
        if (started) {
          this.sim.rebuild(getActiveParticleCap(this.quality, this.stepDownLevel), 5521 + applyToken);
        }
        this.syncDataset();
        this.emitStatus(true);
      }
    } else if (this.active) {
      this.active = false;
      this.timeline.setDisposed();
      if (this.rig) {
        this.rig.root.visible = false;
      }
      if (this.momoRoot) {
        this.momoRoot.visible = true;
      }
      this.onUiAlpha?.(1);
      this.syncDataset();
      this.emitStatus(true);
    }
  }

  replay(): void {
    if (!this.active) return;
    this.setState('momo', this.currentToken + 1, true);
  }

  toggleMute(): boolean {
    const muted = this.audio.toggleMute();
    this.emitStatus(true);
    return muted;
  }

  skipIntro(): boolean {
    if (!this.active) return false;
    const skipped = this.timeline.skipIntro();
    if (skipped) {
      if (this.momoRoot) this.momoRoot.visible = true;
      this.onUiAlpha?.(1);
      this.emitStatus(true);
    }
    return skipped;
  }

  isIntroActive(): boolean {
    return this.active && this.timeline.getSnapshot().inIntro;
  }

  getActiveParticleCount(): number {
    return this.sim.getActiveCount();
  }

  setStepDown(level: MomoStepDownLevel): void {
    const clamped = Math.max(0, Math.min(4, level)) as MomoStepDownLevel;
    if (clamped === this.stepDownLevel) return;
    this.stepDownLevel = clamped;
    this.sim.rebuild(getActiveParticleCap(this.quality, this.stepDownLevel), 5521 + Math.max(0, this.currentToken));
    this.emitStatus(true);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  resize(width: number, height: number, dpr: number): void {
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    this.dpr = Math.min(dpr || 1, 2);
    this.postComposer?.setSize(this.viewW, this.viewH, this.dpr);
  }

  handleContextRestored(): void {
    if (this.active && this.postComposer) {
      this.postComposer.setSize(this.viewW, this.viewH, this.dpr);
    }
  }

  seekForTest(tSec: number): void {
    this.active = true;
    this.ensureRig();
    this.timeline.seek(tSec);
    this.update(0.016);
  }

  update(dt: number): void {
    if (!this.active || this.paused) return;
    const safeDt = Math.max(0, Math.min(dt, 0.05));
    this.elapsedSec += safeDt;
    this.timeline.advance(safeDt);

    const snap = this.timeline.getSnapshot();
    const spec = MOMO_STEP_DOWN_LADDER[this.stepDownLevel];
    this.sim.step(safeDt, snap, this.elapsedSec, spec.animateStrands);

    const rig = this.ensureRig();
    rig.root.visible = true;
    if (this.momoRoot) {
      this.momoRoot.visible = snap.platedVisible;
    }
    rig.update(snap, this.sim, this.elapsedSec, spec.steamSprites, spec.enableOilGlint);

    // Camera choreography matches the 7-shot timeline with FOV 34 deg
    if (Math.abs(this.camera.fov - MOMO_LENS.fovDeg) > 0.1) {
      this.camera.fov = MOMO_LENS.fovDeg;
      this.camera.updateProjectionMatrix();
    }
    const pose = evaluateMomoCameraPose(snap, this.elapsedSec);
    this.camera.position.set(pose.posX, pose.posY, pose.posZ);
    this.camera.lookAt(pose.targetX, pose.targetY, pose.targetZ);

    const shotIdx = MOMO_SHOTS.findIndex((s) => s.id === snap.phase);
    this.audio.syncShot(shotIdx >= 0 ? shotIdx : 6, snap.pourActive);

    if (Math.abs(snap.uiAlpha - this.lastUiAlpha) > 0.01) {
      this.lastUiAlpha = snap.uiAlpha;
      this.onUiAlpha?.(snap.uiAlpha);
    }
    if (snap.phase !== this.lastPhase) {
      this.lastPhase = snap.phase;
      this.syncDataset();
      this.emitStatus(true);
    }
  }

  render(): boolean {
    if (!this.active) return false;
    const snap = this.timeline.getSnapshot();
    const spec = MOMO_STEP_DOWN_LADDER[this.stepDownLevel];
    if (this.postComposer && !this.isSoftwareGl && spec.enablePostShader) {
      const dof = snap.phase === 'macro_orbit' ? 0.55 : snap.inIntro ? 0.35 : 0.18;
      this.postComposer.render(this.elapsedSec, dof, snap.uiAlpha);
      return true;
    }
    this.renderer.render(this.scene, this.camera);
    return true;
  }

  renderForTest(): void {
    this.render();
  }

  private syncDataset(): void {
    if (typeof document === 'undefined') return;
    document.body.dataset.momoActive = this.active ? 'true' : 'false';
    document.body.dataset.momoPhase = this.active ? this.timeline.getSnapshot().phase : 'disposed';
  }

  private emitStatus(force: boolean = false): void {
    if (!this.onStatus && !force) return;
    const snap = this.timeline.getSnapshot();
    this.onStatus?.({
      active: this.active,
      phase: snap.phase,
      uiAlpha: snap.uiAlpha,
      muted: this.audio.isMuted(),
      inIntro: snap.inIntro,
      stepDownLevel: this.stepDownLevel,
      activeParticles: this.sim.getActiveCount(),
    });
  }

  dispose(): void {
    this.active = false;
    this.timeline.setDisposed();
    this.audio.dispose();
    this.postComposer?.dispose();
    this.postComposer = null;
    this.rig?.dispose();
    this.rig = null;
    if (this.momoRoot) {
      this.momoRoot.visible = true;
    }
    this.syncDataset();
  }
}
