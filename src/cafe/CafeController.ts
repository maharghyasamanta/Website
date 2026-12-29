/**
 * Lazy-loaded orchestrator for the "Midnight Café" Holo Skin 3D layer.
 * Manages timeline (4 s intro -> steady hero -> 20 s idle closing outro),
 * reduced-motion stillness, pause on hidden/off-screen, input wake-up,
 * and complete GPU memory disposal on switch/unmount.
 */
import * as THREE from 'three';
import { CAFE_SKIN_ID, CAFE_TARGET_ITEM_ID, isCafeEnabledForItem } from './config';
import { CafeHeroSimulation, CafeTimeline, type CafePhase } from './simulation';
import { CafeSceneRig } from './sceneRig';
import { CafePostComposer } from './postShader';
import { AdaptiveQualityMonitor, getStepDownConfig } from '../skins/lifecycle';
import type { SkinPerfSnapshot, SkinStepDownLevel } from '../skins/types';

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
  renderer?: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera?: THREE.Camera;
  canRoot?: THREE.Object3D;
  pivotRoot?: THREE.Object3D;
  lowTier?: boolean;
  reducedMotion: boolean;
  onStatus?: (st: CafeStatusSnapshot) => void;
  onStayTextAlpha?: (alpha: number) => void;
}

export class CafeController {
  private readonly renderer?: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera?: THREE.Camera;
  private readonly canRoot?: THREE.Object3D;
  private readonly pivotRoot?: THREE.Object3D;
  private readonly lowTier: boolean;
  private readonly onStatus?: (st: CafeStatusSnapshot) => void;
  private readonly onStayTextAlpha?: (alpha: number) => void;

  private readonly timeline: CafeTimeline;
  private readonly sim: CafeHeroSimulation;
  private readonly qualityMonitor: AdaptiveQualityMonitor;
  private rig: CafeSceneRig | null = null;
  private postComposer: CafePostComposer | null = null;
  private readonly _projVec = new THREE.Vector3();
  private readonly _canWorldPos = new THREE.Vector3();

  private activeItemId = '';
  private active = false;
  private paused = false;
  private currentApplyToken = -1;
  private lastStayAlpha = -1;
  private elapsedSec = 0;
  private lastStatusSec = -1;
  private stepDownLevel: SkinStepDownLevel = 0;
  private lastUpdateCostMs = 0;
  private avgUpdateCostMs = 0;

  constructor(options: CafeControllerOptions) {
    this.renderer = options.renderer;
    this.scene = options.scene;
    this.camera = options.camera;
    this.canRoot = options.canRoot;
    this.pivotRoot = options.pivotRoot;
    this.lowTier = Boolean(options.lowTier);
    this.onStatus = options.onStatus;
    this.onStayTextAlpha = options.onStayTextAlpha;
    this.timeline = new CafeTimeline({ reducedMotion: options.reducedMotion });
    this.sim = new CafeHeroSimulation('__off__', 8821);
    this.qualityMonitor = new AdaptiveQualityMonitor(this.lowTier ? 'low' : 'high');
    this.stepDownLevel = this.lowTier ? 4 : 0;
  }

  private ensureRig(): CafeSceneRig {
    if (!this.rig) {
      this.rig = new CafeSceneRig({
        canRoot: this.canRoot,
        pivotRoot: this.pivotRoot,
        lowTier: this.lowTier || this.stepDownLevel >= 4,
      });
      this.scene.add(this.rig.root);
    }
    if (!this.postComposer && this.renderer && this.camera && !this.lowTier) {
      this.postComposer = new CafePostComposer(this.renderer, this.scene, this.camera);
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
    this.postComposer?.dispose();
    this.postComposer = null;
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

  resize(width: number, height: number, dpr: number): void {
    const safeDpr = Math.min(2, dpr);
    this.rig?.setResolution(width, height, safeDpr);
    this.postComposer?.setSize(width, height, safeDpr);
  }

  recordInput(allowSkipIntro: boolean = false): boolean {
    if (!this.active) return false;
    const res = this.timeline.recordInput(allowSkipIntro);
    if (res.skipped || res.woke) this.emitStatus(true);
    return res.skipped || res.woke;
  }

  handleContextRestored(): void {
    if (this.active) {
      this.postComposer?.dispose();
      this.postComposer = null;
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
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const maxFrameDt = this.lowTier ? 0.35 : 0.08;
    const totalDt = Math.max(0, Math.min(maxFrameDt, Number.isFinite(dtSec) ? dtSec : 0));
    this.elapsedSec += totalDt;

    if (!this.lowTier && !this.timeline.isReducedMotion()) {
      this.stepDownLevel = this.qualityMonitor.recordFrameMsWithLevel(totalDt * 1000);
    }

    let rem = totalDt;
    while (rem > 1e-4) {
      const chunk = Math.min(0.05, rem);
      this.timeline.step(chunk);
      this.sim.step(chunk, this.timeline.isReducedMotion());
      rem -= chunk;
    }
    const st = this.timeline.getState();
    this.rig.sync(
      this.sim,
      st,
      totalDt,
      this.stepDownLevel,
      this.timeline.isReducedMotion()
    );

    this.emitStayAlpha(st.stayTextAlpha);
    if (this.elapsedSec - this.lastStatusSec > 0.25) {
      this.emitStatus(false);
    }

    if (typeof performance !== 'undefined') {
      const cost = Math.max(0, performance.now() - t0);
      this.lastUpdateCostMs = cost;
      this.avgUpdateCostMs =
        this.avgUpdateCostMs === 0 ? cost : this.avgUpdateCostMs * 0.9 + cost * 0.1;
    }
  }

  render(): boolean {
    if (!this.active || !this.rig || !this.postComposer || !this.camera || this.lowTier || this.stepDownLevel >= 3) {
      return false;
    }
    const st = this.timeline.getState();
    const cam = this.camera as THREE.PerspectiveCamera;
    const anchor = this.canRoot ?? this.pivotRoot;
    if (anchor) {
      anchor.getWorldPosition(this._canWorldPos);
    } else {
      this._canWorldPos.set(0, 0, 0);
    }
    const focusDist = Math.max(1.8, cam.position.distanceTo(this._canWorldPos) - 0.35);

    // Project can body bounds into normalized viewport UV space so label text & metal stay razor-sharp
    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    const rx = 0.52;
    const ry = 1.18;
    const rz = 0.48;
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let sy = -1; sy <= 1; sy += 2) {
        this._projVec.set(
          this._canWorldPos.x + sx * rx,
          this._canWorldPos.y + sy * ry,
          this._canWorldPos.z + rz
        );
        this._projVec.project(cam);
        const uvX = this._projVec.x * 0.5 + 0.5;
        const uvY = this._projVec.y * 0.5 + 0.5;
        if (uvX < minX) minX = uvX;
        if (uvX > maxX) maxX = uvX;
        if (uvY < minY) minY = uvY;
        if (uvY > maxY) maxY = uvY;
      }
    }
    const labelProtect =
      st.phase === 'intro_fog' || st.phase === 'intro_rain' ? 0 : 1;

    this.postComposer.updateUniforms({
      timeSec: this.elapsedSec,
      focusDist,
      cameraNear: cam.near || 0.1,
      cameraFar: cam.far || 100,
      dofStrength: this.stepDownLevel >= 1 ? 0.32 : 0.48,
      warmLampLight: st.warmLampLight,
      coolRimLight: st.coolRimLight,
      neonCupLight: st.neonCupLight,
      labelProtect,
      labelMinX: Math.max(0, Math.min(0.95, minX)),
      labelMinY: Math.max(0, Math.min(0.95, minY)),
      labelMaxX: Math.min(1, Math.max(0.05, maxX)),
      labelMaxY: Math.min(1, Math.max(0.05, maxY)),
    });
    this.postComposer.render();
    return true;
  }

  getPerfSnapshot(): SkinPerfSnapshot {
    const cfg = getStepDownConfig(this.stepDownLevel);
    return {
      activeSkinId: this.active ? CAFE_SKIN_ID : null,
      quality: this.stepDownLevel >= 4 || this.lowTier ? 'low' : 'high',
      stepDownLevel: this.stepDownLevel,
      stepDownLabel: cfg.label,
      updateCostMs: this.lastUpdateCostMs,
      avgUpdateCostMs: this.avgUpdateCostMs,
      activeParticles:
        this.sim.droplets.length + this.sim.steam.length + this.sim.fizz.length,
      drawCalls: this.rig ? 18 : 0,
      triangles: this.rig ? 6400 : 0,
      liveHandles: this.rig ? 1 : 0,
      introActive: this.isIntroOrTransition(),
    };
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
