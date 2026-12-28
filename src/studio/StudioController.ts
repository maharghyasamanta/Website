/**
 * Lazy-loaded orchestrator for the Campa Cola Can studio upgrade.
 * Unites:
 *  - HibiscusSimulation (Web Worker with transferable Float32Arrays + main-thread fallback)
 *  - Sculpted instanced white hibiscus rig with crimson throat & backlit SSS
 *  - Campa Cola Can clearcoat label upgrade + condensation drips + fizz bubbles from real opening
 *  - Softbox PMREM env, dual cool-white rim strips, subdued walnut table, cork coaster, frosted ice, CAMPA wordmark
 *  - Single tier-gated EffectComposer post stack
 *  - Quality governor with rolling p90 hysteresis & 10 s idle disposal
 */

import * as THREE from 'three';
import {
  DEFAULT_STUDIO_TUNING,
  IDLE_DISPOSE_DELAY_MS,
  TARGET_ITEM_ID,
  TIER_SPECS,
  getSceneUnitsPerMeter,
  isStudioEnabledForItem,
  type QualityTier,
  type StudioTuning,
} from './config';
import {
  detectInitialQualityTier,
  readStoredQuality,
  writeStoredQuality,
  QualityGovernor,
  type QualityPreference,
} from './qualityGovernor';
import {
  BOTANICAL_FADE_DURATION_SEC,
  BotanicalFadeController,
  HibiscusSimulation,
  SNAPSHOT_STRIDE,
} from './hibiscusPhysics';
import { directComposition, getLabelExclusionRect } from './compositionDirector';
import { FlowerOrbitChoreographer } from './flowerOrbit';
import { createStudioHibiscusRig, type HibiscusRigHandle } from './hibiscusRig';
import { createCanUpgrade, type CanUpgradeHandle } from './canUpgrade';
import {
  createStudioEnvironmentAndTable,
  type StudioEnvironmentHandle,
} from './environmentAndTable';
import { createStudioPostStack, type StudioPostStack } from './postStack';

export interface StudioFeatureFlags {
  tableReflection: boolean;
  alphaToCoverage: boolean;
  iceTransmission: boolean;
  depthOfField: boolean;
  softwareGl: boolean;
}

export interface StudioStatusSnapshot {
  active: boolean;
  tier: QualityTier;
  preference: QualityPreference;
  flowerCount: number;
  drawCalls: number;
  trisPerBloom: number;
  p90FrameMs: number;
  cinematicEnabled: boolean;
  features: StudioFeatureFlags;
}

export class CampaStudioController {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly canRoot: THREE.Group;
  private readonly isSoftwareGl: boolean;
  private readonly maxAniso: number;

  private tuning: StudioTuning = { ...DEFAULT_STUDIO_TUNING };
  private preference: QualityPreference;
  private governor: QualityGovernor;
  private activeTier: QualityTier;
  private sim: HibiscusSimulation;
  private snapshotBuf: Float32Array = new Float32Array(0);
  private worker: Worker | null = null;
  private workerBusy = false;

  private envHandle: StudioEnvironmentHandle | null = null;
  private hibiscusRig: HibiscusRigHandle | null = null;
  private canUpgrade: CanUpgradeHandle | null = null;
  private postStack: StudioPostStack | null = null;
  private prevEnvMap: THREE.Texture | null = null;

  private active = false;
  private activeItemId: string = TARGET_ITEM_ID;
  private fadeCtrl = new BotanicalFadeController(BOTANICAL_FADE_DURATION_SEC);
  private orbitChoreographer: FlowerOrbitChoreographer;
  private directedBuf: Float32Array = new Float32Array(0);
  private readonly tmpProjVec = new THREE.Vector3();
  private idleTimer: number | null = null;
  private prevExploded = false;
  private elapsedSec = 0;
  private readonly canWorldPos = new THREE.Vector3();
  private readonly canBottomPos = new THREE.Vector3();
  private readonly unitsPerMeter = getSceneUnitsPerMeter();
  private onStatus?: (status: StudioStatusSnapshot) => void;

  constructor(options: {
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    canRoot: THREE.Group;
    isSoftwareGl: boolean;
    onStatus?: (status: StudioStatusSnapshot) => void;
  }) {
    this.renderer = options.renderer;
    this.scene = options.scene;
    this.camera = options.camera;
    this.canRoot = options.canRoot;
    this.isSoftwareGl = options.isSoftwareGl;
    this.onStatus = options.onStatus;
    this.maxAniso = this.isSoftwareGl ? 1 : Math.min(16, this.renderer.capabilities.getMaxAnisotropy());

    const gl = this.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));

    this.preference = readStoredQuality();
    const detected = detectInitialQualityTier(gpuStr, this.isSoftwareGl);
    this.activeTier = this.preference === 'AUTO' ? detected : this.preference;
    this.governor = new QualityGovernor({ initialTier: this.activeTier });
    if (this.preference !== 'AUTO') {
      this.governor.setManualTier(this.preference);
    }

    this.sim = new HibiscusSimulation({
      itemId: TARGET_ITEM_ID,
      tier: this.activeTier,
      updraftW0: this.tuning.windW0,
    });
    this.orbitChoreographer = new FlowerOrbitChoreographer({
      itemId: TARGET_ITEM_ID,
      count: TIER_SPECS[this.activeTier].flowerCount,
    });
  }

  private ensureGpuAllocated(): void {
    if (this.envHandle) return;
    const spec = TIER_SPECS[this.activeTier];
    const size = new THREE.Vector2();
    this.renderer.getSize(size);

    this.prevEnvMap = this.scene.environment;
    this.envHandle = createStudioEnvironmentAndTable(
      this.renderer,
      spec,
      this.maxAniso,
      this.isSoftwareGl
    );
    this.envHandle.root.visible = this.active;
    this.envHandle.lightsGroup.visible = this.active;
    this.scene.add(this.envHandle.root);
    this.scene.environment = this.envHandle.pmremTexture;
    this.envHandle.resize(size.x / Math.max(1, size.y));
    this.envHandle.setWordmarkOpacity(this.tuning.posterWordOpacity);

    this.hibiscusRig = createStudioHibiscusRig(
      Math.max(1, TIER_SPECS.ULTRA.flowerCount),
      spec.bloomLOD,
      spec.hibiscusAtlasSize,
      this.maxAniso,
      !this.isSoftwareGl && spec.tier !== 'MINIMAL',
      spec.useMSAA && !this.isSoftwareGl
    );
    this.hibiscusRig.group.visible = this.active;
    this.scene.add(this.hibiscusRig.group);

    this.canUpgrade = createCanUpgrade(
      spec.fizzBubbleCount,
      spec.dripTrailCount,
      this.maxAniso
    );
    if (this.canUpgrade) {
      this.canUpgrade.fxGroup.visible = true;
    }
    this.canUpgrade.applyToCanRoot(this.canRoot, spec.labelResolution, this.maxAniso);
    this.canUpgrade.setColdness(this.tuning.coldness);

    if (spec.enablePostProcessing && !this.isSoftwareGl) {
      this.postStack = createStudioPostStack(
        this.renderer,
        this.scene,
        this.camera,
        spec,
        size.x,
        size.y
      );
      this.postStack.applyTuning(this.tuning);
    }

    this.initWorker();
    this.emitStatus();
  }

  private initWorker(): void {
    if (this.worker || typeof Worker === 'undefined' || this.isSoftwareGl) return;
    try {
      const w = new Worker(new URL('./physicsWorker.ts', import.meta.url), { type: 'module' });
      w.addEventListener('message', (e: MessageEvent) => {
        const msg = e.data;
        if (msg?.type === 'snapshot') {
          this.snapshotBuf = msg.buffer as Float32Array;
          this.workerBusy = false;
          // Return spare buffer reference asynchronously on next step
        }
      });
      w.postMessage({
        type: 'init',
        itemId: TARGET_ITEM_ID,
        tier: this.activeTier,
        updraftW0: this.tuning.windW0,
      });
      this.worker = w;
    } catch {
      this.worker = null;
    }
  }

  private releaseGpu(): void {
    this.worker?.terminate();
    this.worker = null;
    this.workerBusy = false;

    this.canUpgrade?.dispose();
    this.canUpgrade = null;
    if (this.hibiscusRig) {
      this.scene.remove(this.hibiscusRig.group);
      this.hibiscusRig.dispose();
      this.hibiscusRig = null;
    }
    this.postStack?.dispose();
    this.postStack = null;
    if (this.envHandle) {
      if (this.prevEnvMap) this.scene.environment = this.prevEnvMap;
      this.envHandle.dispose();
      this.envHandle = null;
    }
    this.emitStatus();
  }

  setActiveItem(itemId: string): void {
    const shouldBeActive = isStudioEnabledForItem(itemId);
    if (shouldBeActive) {
      this.activeItemId = itemId;
      this.fadeCtrl.enterTarget();
      if (this.idleTimer !== null) {
        window.clearTimeout(this.idleTimer);
        this.idleTimer = null;
      }
      if (!this.active) {
        const hadAllocated = Boolean(this.envHandle);
        this.active = true;
        this.sim.setActiveItem(itemId);
        this.orbitChoreographer.setActiveItem(itemId, TIER_SPECS[this.activeTier].flowerCount);
        this.worker?.postMessage({ type: 'setActiveItem', itemId });
        this.ensureGpuAllocated();
        if (this.envHandle) {
          this.envHandle.root.visible = true;
          this.envHandle.lightsGroup.visible = true;
          this.scene.environment = this.envHandle.pmremTexture;
        }
        if (this.hibiscusRig) {
          this.hibiscusRig.setFadeAlpha(1);
        }
        if (hadAllocated && this.canUpgrade) {
          this.canUpgrade.fxGroup.visible = true;
          this.canUpgrade.applyToCanRoot(
            this.canRoot,
            TIER_SPECS[this.activeTier].labelResolution,
            this.maxAniso
          );
          this.canUpgrade.setColdness(this.tuning.coldness);
        }
        this.emitStatus();
      }
    } else if (this.active || this.fadeCtrl.isFadingOut()) {
      // Begin smooth 0.4 s fade-out instead of disappearing abruptly; bodies are freed once fade completes.
      if (this.active) {
        this.active = false;
        this.canUpgrade?.restoreOriginalMaterials();
        if (this.prevEnvMap) this.scene.environment = this.prevEnvMap;
        if (this.envHandle) {
          this.envHandle.lightsGroup.visible = false;
          this.envHandle.root.visible = false;
        }
        this.fadeCtrl.beginExit(itemId);
        this.emitStatus();
      } else {
        this.fadeCtrl.beginExit(itemId);
      }
    } else {
      this.activeItemId = itemId;
      if (this.envHandle) {
        this.envHandle.lightsGroup.visible = false;
        this.envHandle.root.visible = false;
      }
      if (this.hibiscusRig) {
        this.hibiscusRig.clearInstances();
        this.hibiscusRig.setFadeAlpha(0);
      }
      this.sim.setActiveItem(itemId);
      this.orbitChoreographer.setActiveItem(itemId, 0);
      this.snapshotBuf = new Float32Array(0);
      this.directedBuf = new Float32Array(0);
      this.worker?.postMessage({ type: 'setActiveItem', itemId });
    }
  }

  isFadingOut(): boolean {
    return this.fadeCtrl.isFadingOut();
  }

  /** Advance 0.4 s fade-out after leaving Campa Cola Can; frees all bodies when complete. */
  advanceFade(dtSec: number): void {
    if (!this.fadeCtrl.isFadingOut()) return;
    const finished = this.fadeCtrl.step(Math.max(0, Math.min(0.05, dtSec)));
    const alpha = this.fadeCtrl.getAlpha();
    if (this.hibiscusRig) {
      if (finished || alpha <= 0.001) {
        this.hibiscusRig.clearInstances();
        this.hibiscusRig.setFadeAlpha(0);
      } else {
        this.hibiscusRig.group.visible = true;
        this.hibiscusRig.setFadeAlpha(alpha);
      }
    }
    if (finished) {
      const nextItem = this.fadeCtrl.getPendingItemId() ?? '__off__';
      this.activeItemId = nextItem;
      this.sim.setActiveItem(nextItem);
      this.orbitChoreographer.setActiveItem(nextItem, 0);
      this.snapshotBuf = new Float32Array(0);
      this.directedBuf = new Float32Array(0);
      this.worker?.postMessage({ type: 'setActiveItem', itemId: nextItem });
      if (this.idleTimer === null) {
        this.idleTimer = window.setTimeout(() => {
          this.idleTimer = null;
          if (!this.active) this.releaseGpu();
        }, IDLE_DISPOSE_DELAY_MS);
      }
      this.emitStatus();
    }
  }

  setQualityPreference(pref: QualityPreference): void {
    this.preference = pref;
    writeStoredQuality(pref);
    if (pref === 'AUTO') {
      this.governor.enableAuto();
    } else {
      this.governor.setManualTier(pref);
      this.rebuildForTier(pref);
    }
    this.emitStatus();
  }

  setTuning(partial: Partial<StudioTuning>): void {
    this.tuning = { ...this.tuning, ...partial };
    this.canUpgrade?.setColdness(this.tuning.coldness);
    this.sim.setUpdraftW0(this.tuning.windW0);
    this.worker?.postMessage({ type: 'setUpdraft', w0: this.tuning.windW0 });
    this.envHandle?.setWordmarkOpacity(this.tuning.posterWordOpacity);
    this.postStack?.applyTuning(this.tuning);
    this.emitStatus();
  }

  getTuning(): StudioTuning {
    return { ...this.tuning };
  }

  private rebuildForTier(tier: QualityTier): void {
    if (tier === this.activeTier && this.envHandle) return;
    this.activeTier = tier;
    this.sim.setTier(tier);
    this.orbitChoreographer.setActiveItem(this.activeItemId, TIER_SPECS[tier].flowerCount);
    this.worker?.postMessage({ type: 'setTier', tier });
    if (this.active) {
      this.releaseGpu();
      this.ensureGpuAllocated();
    }
  }

  /** Trigger manual explode gust impulse */
  triggerExplodeGust(): void {
    this.sim.triggerExplodeGust(1.0);
    this.orbitChoreographer.triggerAllImpulse(1.0);
    this.worker?.postMessage({ type: 'gust', strength: 1.0 });
  }

  /** Interactive hit spheres for raycasting studio floating flowers */
  getInteractiveHitTargets(): THREE.Object3D[] {
    if (!this.active || !this.hibiscusRig || !this.hibiscusRig.group.visible) return [];
    return this.hibiscusRig.getHitTargets();
  }

  setHoveredFlower(index: number): void {
    this.orbitChoreographer.setHoveredIndex(index);
  }

  triggerFlowerImpulse(index: number, strength: number = 1.0): THREE.Vector3 | null {
    if (!this.active) return null;
    this.orbitChoreographer.triggerFlowerImpulse(index, strength);
    const f = this.orbitChoreographer.getFlowers()[index];
    if (!f) return null;
    return new THREE.Vector3(
      this.canBottomPos.x + f.pos.x * this.unitsPerMeter,
      this.canBottomPos.y + f.pos.y * this.unitsPerMeter,
      this.canBottomPos.z + f.pos.z * this.unitsPerMeter
    );
  }

  triggerAllFlowersImpulse(strength: number = 1.0): THREE.Vector3[] {
    if (!this.active) return [];
    this.orbitChoreographer.triggerAllImpulse(strength);
    return this.orbitChoreographer.getFlowers().slice(0, 4).map(
      (f) =>
        new THREE.Vector3(
          this.canBottomPos.x + f.pos.x * this.unitsPerMeter,
          this.canBottomPos.y + f.pos.y * this.unitsPerMeter,
          this.canBottomPos.z + f.pos.z * this.unitsPerMeter
        )
    );
  }

  addOrbitSwirl(deltaRadPerSec: number): void {
    if (!this.active) return;
    this.orbitChoreographer.addOrbitSwirl(deltaRadPerSec);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.envHandle?.resize(width / Math.max(1, height));
    this.postStack?.resize(width, height, pixelRatio);
  }

  /** Called every frame while Campa Cola Can is active. Returns true if postStack handled rendering. */
  updateAndMaybeRender(params: {
    dtSec: number;
    frameMs: number;
    tableVisible: boolean;
    botanicalsEnabled: boolean;
    exploded: boolean;
    reduceEffects: boolean;
    parallaxX: number;
    parallaxY: number;
  }): boolean {
    if (!this.active || !this.envHandle || !this.hibiscusRig || !this.canUpgrade) {
      return false;
    }

    const clampedDt = Math.max(0, Math.min(0.05, params.dtSec));
    if (!params.reduceEffects) {
      this.elapsedSec += clampedDt;
    }

    this.envHandle.root.visible = true;
    this.envHandle.setTableVisible(params.tableVisible);
    this.envHandle.update(this.elapsedSec, params.parallaxX, params.parallaxY, params.reduceEffects);

    // Explode gust fires when explode toggle flips
    if (params.exploded !== this.prevExploded) {
      this.prevExploded = params.exploded;
      if (!params.reduceEffects) {
        this.triggerExplodeGust();
      }
    }

    // Track real world pose & scale of can so coaster top kisses bottom chime flush with zero gap
    this.canRoot.getWorldPosition(this.canWorldPos);
    const scaleY = Math.max(0.1, this.canRoot.parent?.scale.y ?? 1);
    const bottomOffsetY = 1.425 * scaleY;
    this.canBottomPos.set(
      this.canWorldPos.x,
      this.canWorldPos.y - bottomOffsetY,
      this.canWorldPos.z
    );
    this.envHandle.root.position.set(
      this.canWorldPos.x,
      this.canBottomPos.y + 1.425,
      this.canWorldPos.z
    );
    this.sim.canPose = {
      position: { x: 0, y: 0, z: 0 },
      yawRad: this.canRoot.rotation.y,
      pitchRad: this.canRoot.rotation.x,
    };

    // Update interactive floating/orbiting hibiscus flowers around the can
    const showFlowers =
      params.botanicalsEnabled &&
      this.orbitChoreographer.getCount() > 0;
    this.hibiscusRig.group.visible = showFlowers;

    if (showFlowers) {
      this.orbitChoreographer.step(clampedDt, {
        pointerX: params.parallaxX * 3.0,
        pointerY: params.parallaxY * 3.0,
        reduceEffects: params.reduceEffects,
        exploded: params.exploded,
      });
      this.snapshotBuf = this.orbitChoreographer.writeSnapshot(this.snapshotBuf);
      const count = Math.floor(this.snapshotBuf.length / SNAPSHOT_STRIDE);

      // Keep projected label exclusion active through the real camera without distorting Z depth
      if (this.directedBuf.length < this.snapshotBuf.length) {
        this.directedBuf = new Float32Array(this.snapshotBuf.length);
      }
      this.directedBuf.set(this.snapshotBuf);
      if (count > 0) {
        this.camera.updateMatrixWorld();
        const projected: Array<{
          id: number;
          screenX: number;
          screenY: number;
          radiusScreen: number;
          depthBand: 0 | 1 | 2;
          ndcZ: number;
          worldZ: number;
        }> = [];
        for (let i = 0; i < count; i++) {
          const o = i * SNAPSHOT_STRIDE;
          const worldZ = this.canBottomPos.z + this.snapshotBuf[o + 2] * this.unitsPerMeter;
          this.tmpProjVec
            .set(
              this.canBottomPos.x + this.snapshotBuf[o + 0] * this.unitsPerMeter,
              this.canBottomPos.y + this.snapshotBuf[o + 1] * this.unitsPerMeter,
              worldZ
            )
            .project(this.camera);
          projected.push({
            id: i,
            screenX: (this.tmpProjVec.x + 1) * 0.5,
            screenY: (1 - this.tmpProjVec.y) * 0.5,
            radiusScreen: 0.026,
            depthBand: Math.min(2, Math.max(0, Math.round(this.snapshotBuf[o + 11]))) as 0 | 1 | 2,
            ndcZ: this.tmpProjVec.z,
            worldZ,
          });
        }
        const comp = directComposition(projected, getLabelExclusionRect(this.activeItemId), 0.04);
        for (let i = 0; i < comp.flowers.length; i++) {
          const p = projected[i];
          const df = comp.flowers[i];
          // Only nudge flowers passing in FRONT of the can — behind-the-can flowers sweep freely!
          if (
            p.worldZ > this.canBottomPos.z + 0.15 &&
            (Math.abs(df.screenX - p.screenX) > 1e-4 || Math.abs(df.screenY - p.screenY) > 1e-4)
          ) {
            this.tmpProjVec.set(df.screenX * 2 - 1, 1 - df.screenY * 2, p.ndcZ).unproject(this.camera);
            const o = i * SNAPSHOT_STRIDE;
            this.directedBuf[o + 0] = (this.tmpProjVec.x - this.canBottomPos.x) / this.unitsPerMeter;
            this.directedBuf[o + 1] = (this.tmpProjVec.y - this.canBottomPos.y) / this.unitsPerMeter;
            // Clamp Z so unprojection never brings a flower unnaturally close to the camera
            const rawZ = (this.tmpProjVec.z - this.canBottomPos.z) / this.unitsPerMeter;
            this.directedBuf[o + 2] = Math.max(-0.085, Math.min(0.085, rawZ));
          }
        }
      }

      this.hibiscusRig.setFadeAlpha(this.fadeCtrl.getAlpha());
      this.hibiscusRig.updateFromSnapshot(
        this.directedBuf,
        count,
        this.canBottomPos,
        this.unitsPerMeter,
        this.envHandle.backLightDir
      );
    } else {
      this.hibiscusRig.clearInstances();
    }

    // Update can condensation drips + fizz bubbles from real opening
    this.canUpgrade.update(clampedDt, this.elapsedSec, params.reduceEffects);

    // Record frame cost into rolling p90 quality governor
    if (!params.reduceEffects && params.frameMs > 0) {
      const res = this.governor.recordFrame(params.frameMs, clampedDt);
      if (res.changed) {
        this.rebuildForTier(res.tier);
      }
    }

    // Render through single tier-gated EffectComposer when Cinematic is ON (DOF locked to can label plane)
    if (this.postStack && this.tuning.cinematicEnabled && !params.reduceEffects) {
      const labelFocusDist = this.camera.position.distanceTo(this.canWorldPos);
      this.postStack.render(clampedDt, params.reduceEffects, labelFocusDist);
      return true;
    }

    return false;
  }

  getStatus(): StudioStatusSnapshot {
    const spec = TIER_SPECS[this.activeTier];
    return {
      active: this.active,
      tier: this.activeTier,
      preference: this.preference,
      flowerCount: this.orbitChoreographer.getCount(),
      drawCalls: this.hibiscusRig?.getDrawCallCount() ?? 0,
      trisPerBloom: this.hibiscusRig?.getTrianglesPerBloom() ?? 0,
      p90FrameMs: Number(this.governor.getP90Ms().toFixed(2)),
      cinematicEnabled: this.tuning.cinematicEnabled,
      features: {
        tableReflection: this.envHandle?.isReflectionActive() ?? false,
        alphaToCoverage: spec.useMSAA && !this.isSoftwareGl,
        iceTransmission: this.envHandle?.isIceVisible() ?? false,
        depthOfField: Boolean(this.postStack?.hasDOF() && this.tuning.cinematicEnabled),
        softwareGl: this.isSoftwareGl,
      },
    };
  }

  private emitStatus(): void {
    this.onStatus?.(this.getStatus());
  }

  handleContextRestored(): void {
    if (!this.active) return;
    this.releaseGpu();
    this.ensureGpuAllocated();
  }

  dispose(): void {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.active = false;
    this.releaseGpu();
  }
}
