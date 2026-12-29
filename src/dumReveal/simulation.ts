/**
 * Pure TypeScript simulation & choreography for "Dum Reveal" (zero Three.js imports):
 * - Fixed 1/120 s step, gravity 9.81 m/s^2, deterministic PRNG
 * - Real curved copper handi inner wall & floor collisions (nothing passes through pot)
 * - Chicken pieces, 3000+ instanced long-grain basmati rice pile, birista, mint & coriander
 * - Saffron milk pour stream & radial soak wave across the top rice grains
 * - Heavy damped-spring copper lid + dough rim seal + gap steam hiss + crack + buoyant curl steam
 * - Recognisable whole spices swirling once cleanly around pot & resting beside it on the table
 * - 20 s idle outro ("Slow cooked. Worth the wait.") + instant reduced-motion static settled end state
 */
import {
  DUM_LAYER_TIMES,
  DUM_PHYSICS,
  DUM_QUALITY_SPECS,
  DUM_TIMING,
  type DumQualityTier,
  type DumTierSpec,
  type SpiceKind,
} from './config';

export type DumPhase =
  | 'idle'
  | 'shot1_embers'
  | 'shot2_layers'
  | 'shot3_seal'
  | 'shot4_hiss'
  | 'shot5_hero'
  | 'shot6_spices'
  | 'shot7_settle'
  | 'hero'
  | 'outro_closing'
  | 'waking'
  | 'exiting'
  | 'disposed';

export interface DumCameraPose {
  posX: number;
  posY: number;
  posZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fovDeg: number;
}

export interface DumTimelineSnapshot {
  phase: DumPhase;
  introTimeSec: number;
  shotIndex: number;
  uiReturnAlpha: number;
  emberDim: number;
  emberIntensity: number;
  heatShimmer: number;
  outroLidClosed: number;
  outroTextAlpha: number;
  exitAlpha: number;
  inIntro: boolean;
  inOutro: boolean;
}

export interface ChickenChunkState {
  id: number;
  baseX: number;
  baseZ: number;
  targetY: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  releaseSec: number;
  settled: boolean;
}

export interface RiceGrainState {
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  vy: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  releaseSec: number;
  baseTint: number; // 0 = ivory, 1 = yellow ghee, 2 = deep saffron strand
  soakFactor: number; // 0..1 updated dynamically by saffron milk pour soak front
  settled: boolean;
  radialDistM: number;
}

export interface GarnishPieceState {
  kind: 'birista' | 'mint' | 'coriander';
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  vy: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  releaseSec: number;
  settled: boolean;
}

export interface SteamParticleState {
  active: boolean;
  mode: 'seam' | 'bloom';
  ageSec: number;
  lifeSec: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  rot: number;
  rotVel: number;
  opacity: number;
  seed: number;
}

export interface SpiceInstanceState {
  id: number;
  kind: SpiceKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinSpeed: number;
  orbitAngleStart: number;
  orbitRadiusM: number;
  restX: number;
  restY: number;
  restZ: number;
  restRotX: number;
  restRotY: number;
  restRotZ: number;
  scale: number;
  settledOnTable: boolean;
}

export interface DoughCrackShard {
  angleCenterRad: number;
  arcSpanRad: number;
  radialOffsetM: number;
  yOffsetM: number;
  tiltOutRad: number;
}

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Exact curved copper handi inner radius at height yM (meters above pot base).
 * Used to clamp & deflect every grain, spice, and chicken piece inside the pot walls.
 */
export function potInnerRadiusAtYM(yM: number): number {
  const u = clamp01(yM / DUM_PHYSICS.potRimYM);
  if (u < 0.14) {
    // Curved lower belly fillet
    const k = u / 0.14;
    return lerp(0.056, 0.088, Math.sqrt(k));
  }
  if (u < 0.65) {
    // Broad round handi belly bulge
    const k = (u - 0.14) / 0.51;
    return 0.088 + Math.sin(k * Math.PI * 0.72) * 0.025;
  }
  // Taper slightly inward up to neck then flared rim
  const k = (u - 0.65) / 0.35;
  return lerp(0.111, DUM_PHYSICS.potRimInnerRadiusM, smoothstep(0, 0.7, k));
}

/**
 * Organic uneven basmati dome profile inside the handi (radial + angular peaks/valleys).
 */
export function ricePileHeightAtM(xM: number, zM: number): number {
  const r = Math.hypot(xM, zM);
  const maxR = DUM_PHYSICS.potRimInnerRadiusM * 0.94;
  const rn = clamp01(r / maxR);
  const baseDome = lerp(DUM_PHYSICS.ricePeakHeightM, DUM_PHYSICS.riceBaseHeightM + 0.032, rn * rn);
  const organicNoise =
    Math.sin(xM * 56 + zM * 38) * 0.0045 +
    Math.cos(zM * 72 - xM * 44) * 0.0038 +
    Math.sin(r * 95) * 0.0022;
  return Math.max(DUM_PHYSICS.potInnerFloorYM + 0.015, baseDome + organicNoise * (1 - rn * 0.65));
}

/**
 * Smooth 7-shot camera choreography matching the prompt's shot list
 * with exact zero-snap arrival onto showcase OrbitControls at 12.0 s.
 */
export function evaluateDumCameraPose(
  introTimeSec: number,
  inIntro: boolean,
  baseCamZ: number,
  aspect: number
): DumCameraPose {
  const safeAspect = Math.max(0.45, Math.min(2.4, aspect));
  const portraitPull = safeAspect < 1 ? (1 - safeAspect) * 1.15 : 0;
  const heroZ = baseCamZ + portraitPull;

  const endPose: DumCameraPose = {
    posX: 0,
    posY: 0.42,
    posZ: heroZ,
    targetX: 0,
    targetY: -0.22,
    targetZ: 0,
    fovDeg: 35,
  };

  if (!inIntro) return endPose;

  const t = Math.max(0, Math.min(DUM_TIMING.introTotalSec, introTimeSec));

  // Shot 1 (0.0-1.5): CLOSE — glowing coal embers in hearth brazier, copper handi settles onto them
  if (t < DUM_TIMING.shot1EndSec) {
    const p = smoothstep(0, DUM_TIMING.shot1EndSec, t);
    return {
      posX: lerp(-0.24, 0.16, p),
      posY: lerp(-0.48, -0.58, p),
      posZ: lerp(2.70, 2.92, p) + portraitPull * 0.6,
      targetX: 0,
      targetY: -0.78,
      targetZ: 0,
      fovDeg: 35,
    };
  }

  // Shot 2 (1.5-4.5): TOP VIEW — looking cleanly down into open copper handi as layers fall & soak
  if (t < DUM_TIMING.shot2EndSec) {
    const transition = smoothstep(1.5, 2.02, t);
    const drift = smoothstep(2.02, 4.5, t);
    const topPose: DumCameraPose = {
      posX: lerp(-0.10, 0.06, drift),
      posY: lerp(3.15, 3.36, drift) + portraitPull * 0.65,
      posZ: lerp(1.52, 1.66, drift) + portraitPull * 0.45,
      targetX: 0,
      targetY: -0.44,
      targetZ: 0.02,
      fovDeg: 37,
    };
    const from1: DumCameraPose = {
      posX: 0.16,
      posY: -0.58,
      posZ: 2.92 + portraitPull * 0.6,
      targetX: 0,
      targetY: -0.78,
      targetZ: 0,
      fovDeg: 35,
    };
    return {
      posX: lerp(from1.posX, topPose.posX, transition),
      posY: lerp(from1.posY, topPose.posY, transition),
      posZ: lerp(from1.posZ, topPose.posZ, transition),
      targetX: lerp(from1.targetX, topPose.targetX, transition),
      targetY: lerp(from1.targetY, topPose.targetY, transition),
      targetZ: lerp(from1.targetZ, topPose.targetZ, transition),
      fovDeg: lerp(from1.fovDeg, topPose.fovDeg, transition),
    };
  }

  // Shot 3 (4.5-6.0): MEDIUM — lid drops & dough seals the rim (full lid + knob framed cleanly)
  if (t < DUM_TIMING.shot3EndSec) {
    const p = smoothstep(4.5, 5.1, t);
    const drift = smoothstep(5.1, 6.0, t);
    const topEnd: DumCameraPose = {
      posX: 0.06,
      posY: 3.36 + portraitPull * 0.65,
      posZ: 1.66 + portraitPull * 0.45,
      targetX: 0,
      targetY: -0.44,
      targetZ: 0.02,
      fovDeg: 37,
    };
    const medPose: DumCameraPose = {
      posX: lerp(-0.20, 0.0, drift),
      posY: lerp(0.46, 0.30, drift),
      posZ: lerp(4.45, 4.30, drift) + portraitPull * 0.75,
      targetX: 0,
      targetY: -0.18,
      targetZ: 0,
      fovDeg: 35,
    };
    return {
      posX: lerp(topEnd.posX, medPose.posX, p),
      posY: lerp(topEnd.posY, medPose.posY, p),
      posZ: lerp(topEnd.posZ, medPose.posZ, p),
      targetX: lerp(topEnd.targetX, medPose.targetX, p),
      targetY: lerp(topEnd.targetY, medPose.targetY, p),
      targetZ: lerp(topEnd.targetZ, medPose.targetZ, p),
      fovDeg: lerp(topEnd.fovDeg, medPose.fovDeg, p),
    };
  }

  // Shot 4 (6.0-7.5): CLOSE — tight rim gap close-up with heat shimmer & hissing steam jet
  if (t < DUM_TIMING.shot4EndSec) {
    const p = smoothstep(6.0, 6.45, t);
    const push = smoothstep(6.45, 7.5, t);
    const fromMed: DumCameraPose = {
      posX: 0.0,
      posY: 0.30,
      posZ: 4.30 + portraitPull * 0.75,
      targetX: 0,
      targetY: -0.18,
      targetZ: 0,
      fovDeg: 35,
    };
    const gapX = Math.cos(DUM_PHYSICS.seamGapAngleRad) * 0.84;
    const gapZ = Math.sin(DUM_PHYSICS.seamGapAngleRad) * 0.84;
    const closePose: DumCameraPose = {
      posX: lerp(1.32, 1.20, push),
      posY: lerp(0.36, 0.32, push),
      posZ: lerp(2.42, 2.22, push) + portraitPull * 0.5,
      targetX: gapX * 0.72,
      targetY: 0.14,
      targetZ: gapZ * 0.72,
      fovDeg: 32,
    };
    return {
      posX: lerp(fromMed.posX, closePose.posX, p),
      posY: lerp(fromMed.posY, closePose.posY, p),
      posZ: lerp(fromMed.posZ, closePose.posZ, p),
      targetX: lerp(fromMed.targetX, closePose.targetX, p),
      targetY: lerp(fromMed.targetY, closePose.targetY, p),
      targetZ: lerp(fromMed.targetZ, closePose.targetZ, p),
      fovDeg: lerp(fromMed.fovDeg, closePose.fovDeg, p),
    };
  }

  // Shot 5 (7.5-9.0): HERO — seal cracks, lid lifts with wobble, big aromatic steam bloom
  if (t < DUM_TIMING.shot5EndSec) {
    const p = smoothstep(7.5, 8.12, t);
    const drift = smoothstep(8.12, 9.0, t);
    const gapX = Math.cos(DUM_PHYSICS.seamGapAngleRad) * 0.84 * 0.72;
    const gapZ = Math.sin(DUM_PHYSICS.seamGapAngleRad) * 0.84 * 0.72;
    const fromClose: DumCameraPose = {
      posX: 1.20,
      posY: 0.32,
      posZ: 2.22 + portraitPull * 0.5,
      targetX: gapX,
      targetY: 0.14,
      targetZ: gapZ,
      fovDeg: 32,
    };
    const heroReveal: DumCameraPose = {
      posX: lerp(-0.18, 0.06, drift),
      posY: lerp(0.62, 0.66, drift),
      posZ: lerp(5.18, 5.45, drift) + portraitPull * 0.85,
      targetX: 0,
      targetY: -0.10,
      targetZ: 0,
      fovDeg: 35,
    };
    return {
      posX: lerp(fromClose.posX, heroReveal.posX, p),
      posY: lerp(fromClose.posY, heroReveal.posY, p),
      posZ: lerp(fromClose.posZ, heroReveal.posZ, p),
      targetX: lerp(fromClose.targetX, heroReveal.targetX, p),
      targetY: lerp(fromClose.targetY, heroReveal.targetY, p),
      targetZ: lerp(fromClose.targetZ, heroReveal.targetZ, p),
      fovDeg: lerp(fromClose.fovDeg, heroReveal.fovDeg, p),
    };
  }

  // Shot 6 (9.0-10.5): WHOLE SPICES — spices swirl cleanly once around the pot
  if (t < DUM_TIMING.shot6EndSec) {
    const p = smoothstep(9.0, 9.45, t);
    const drift = smoothstep(9.45, 10.5, t);
    const fromHero: DumCameraPose = {
      posX: 0.06,
      posY: 0.66,
      posZ: 5.45 + portraitPull * 0.85,
      targetX: 0,
      targetY: -0.10,
      targetZ: 0,
      fovDeg: 35,
    };
    const spicePose: DumCameraPose = {
      posX: lerp(0.06, 0.0, drift),
      posY: lerp(0.62, 0.54, drift),
      posZ: lerp(5.55, 5.85, drift) + portraitPull * 0.9,
      targetX: 0,
      targetY: lerp(-0.14, -0.20, drift),
      targetZ: 0,
      fovDeg: 35,
    };
    return {
      posX: lerp(fromHero.posX, spicePose.posX, p),
      posY: lerp(fromHero.posY, spicePose.posY, p),
      posZ: lerp(fromHero.posZ, spicePose.posZ, p),
      targetX: lerp(fromHero.targetX, spicePose.targetX, p),
      targetY: lerp(fromHero.targetY, spicePose.targetY, p),
      targetZ: lerp(fromHero.targetZ, spicePose.targetZ, p),
      fovDeg: lerp(fromHero.fovDeg, spicePose.fovDeg, p),
    };
  }

  // Shot 7 (10.5-12.0): SETTLE — ease seamlessly onto final Showcase OrbitControls pose
  const p = smoothstep(10.5, 12.0, t);
  const fromSpices: DumCameraPose = {
    posX: 0.0,
    posY: 0.54,
    posZ: 5.85 + portraitPull * 0.9,
    targetX: 0,
    targetY: -0.20,
    targetZ: 0,
    fovDeg: 35,
  };
  return {
    posX: lerp(fromSpices.posX, endPose.posX, p),
    posY: lerp(fromSpices.posY, endPose.posY, p),
    posZ: lerp(fromSpices.posZ, endPose.posZ, p),
    targetX: lerp(fromSpices.targetX, endPose.targetX, p),
    targetY: lerp(fromSpices.targetY, endPose.targetY, p),
    targetZ: lerp(fromSpices.targetZ, endPose.targetZ, p),
    fovDeg: lerp(fromSpices.fovDeg, endPose.fovDeg, p),
  };
}

export class DumTimeline {
  private reducedMotion: boolean;
  private playedThisApply = false;
  private phase: DumPhase = 'idle';
  private introTimeSec = 0;
  private idleSec = 0;
  private outroAmount = 0;
  private wakeAmount = 1;
  private exitAlpha = 1;

  constructor(options: { reducedMotion?: boolean } = {}) {
    this.reducedMotion = Boolean(options.reducedMotion);
  }

  setReducedMotion(reduce: boolean): void {
    this.reducedMotion = reduce;
    if (reduce && this.phase !== 'idle' && this.phase !== 'disposed' && this.phase !== 'exiting') {
      this.phase = 'hero';
      this.introTimeSec = DUM_TIMING.introTotalSec;
      this.idleSec = 0;
      this.outroAmount = 0;
    }
  }

  activate(_applyToken: number, replayForce: boolean = false): boolean {
    if (this.reducedMotion) {
      this.phase = 'hero';
      this.introTimeSec = DUM_TIMING.introTotalSec;
      this.idleSec = 0;
      this.outroAmount = 0;
      this.exitAlpha = 1;
      this.playedThisApply = true;
      return false;
    }

    if (!this.playedThisApply || replayForce) {
      this.playedThisApply = true;
      this.phase = 'shot1_embers';
      this.introTimeSec = 0;
      this.idleSec = 0;
      this.outroAmount = 0;
      this.wakeAmount = 1;
      this.exitAlpha = 1;
      return true;
    }

    this.phase = 'hero';
    this.introTimeSec = DUM_TIMING.introTotalSec;
    this.idleSec = 0;
    this.outroAmount = 0;
    this.exitAlpha = 1;
    return false;
  }

  resetPlayedMemory(): void {
    this.playedThisApply = false;
  }

  skipIntro(): boolean {
    if (!this.isInIntro()) return false;
    this.phase = 'hero';
    this.introTimeSec = DUM_TIMING.introTotalSec;
    this.idleSec = 0;
    this.outroAmount = 0;
    return true;
  }

  recordInput(skipIfInIntro: boolean = false): { skipped: boolean; woke: boolean } {
    this.idleSec = 0;
    if (this.isInIntro() && skipIfInIntro) {
      return { skipped: this.skipIntro(), woke: false };
    }
    if (this.phase === 'outro_closing') {
      this.phase = 'waking';
      this.wakeAmount = 0;
      return { skipped: false, woke: true };
    }
    return { skipped: false, woke: false };
  }

  beginExit(): void {
    if (this.phase === 'idle' || this.phase === 'disposed') return;
    this.phase = 'exiting';
  }

  markDisposed(): void {
    this.phase = 'disposed';
  }

  isInIntro(): boolean {
    return (
      this.phase === 'shot1_embers' ||
      this.phase === 'shot2_layers' ||
      this.phase === 'shot3_seal' ||
      this.phase === 'shot4_hiss' ||
      this.phase === 'shot5_hero' ||
      this.phase === 'shot6_spices' ||
      this.phase === 'shot7_settle'
    );
  }

  step(dtSec: number): DumTimelineSnapshot {
    const dt = Math.min(0.1, Math.max(0, dtSec));

    if (this.phase === 'exiting') {
      this.exitAlpha = Math.max(0, this.exitAlpha - dt / 0.25);
      if (this.exitAlpha <= 0) {
        this.phase = 'idle';
      }
      return this.getSnapshot();
    }

    if (this.isInIntro()) {
      this.introTimeSec = Math.min(DUM_TIMING.introTotalSec, this.introTimeSec + dt);
      const t = this.introTimeSec;
      if (t < DUM_TIMING.shot1EndSec) this.phase = 'shot1_embers';
      else if (t < DUM_TIMING.shot2EndSec) this.phase = 'shot2_layers';
      else if (t < DUM_TIMING.shot3EndSec) this.phase = 'shot3_seal';
      else if (t < DUM_TIMING.shot4EndSec) this.phase = 'shot4_hiss';
      else if (t < DUM_TIMING.shot5EndSec) this.phase = 'shot5_hero';
      else if (t < DUM_TIMING.shot6EndSec) this.phase = 'shot6_spices';
      else if (t < DUM_TIMING.introTotalSec) this.phase = 'shot7_settle';
      else {
        this.phase = 'hero';
        this.idleSec = 0;
      }
    } else if (this.phase === 'hero') {
      if (!this.reducedMotion) {
        this.idleSec += dt;
        if (this.idleSec >= DUM_TIMING.outroIdleSec) {
          this.phase = 'outro_closing';
          this.outroAmount = 0;
        }
      }
    } else if (this.phase === 'outro_closing') {
      this.outroAmount = Math.min(1, this.outroAmount + dt / DUM_TIMING.outroTransitionSec);
    } else if (this.phase === 'waking') {
      this.wakeAmount = Math.min(1, this.wakeAmount + dt / 0.65);
      this.outroAmount = Math.max(0, 1 - this.wakeAmount);
      if (this.wakeAmount >= 1) {
        this.outroAmount = 0;
        this.idleSec = 0;
        this.phase = 'hero';
      }
    }

    return this.getSnapshot();
  }

  getSnapshot(): DumTimelineSnapshot {
    const t = this.introTimeSec;
    let shotIndex = 7;
    if (t < DUM_TIMING.shot1EndSec) shotIndex = 1;
    else if (t < DUM_TIMING.shot2EndSec) shotIndex = 2;
    else if (t < DUM_TIMING.shot3EndSec) shotIndex = 3;
    else if (t < DUM_TIMING.shot4EndSec) shotIndex = 4;
    else if (t < DUM_TIMING.shot5EndSec) shotIndex = 5;
    else if (t < DUM_TIMING.shot6EndSec) shotIndex = 6;
    else shotIndex = 7;

    const uiReturnAlpha = this.isInIntro()
      ? smoothstep(DUM_TIMING.shot7StartSec, DUM_TIMING.introTotalSec, t)
      : this.phase === 'idle' || this.phase === 'disposed' || this.phase === 'exiting'
        ? 0
        : 1;

    const emberDim = this.outroAmount;
    const baseEmber = t < 4.5 ? 1.0 : t < 10.5 ? 0.85 : 0.72;
    const emberIntensity = Math.max(0.08, baseEmber * (1 - emberDim * 0.86));

    // Heat shimmer peaks around the quiet tension beat (Shot 4: 6.0-7.5s) then settles soft
    const heatShimmer = this.reducedMotion
      ? 0
      : this.isInIntro()
        ? smoothstep(5.4, 6.2, t) * (1 - smoothstep(7.7, 9.1, t) * 0.65)
        : 0.22 * (1 - emberDim);

    const outroTextAlpha =
      this.phase === 'outro_closing'
        ? smoothstep(0.42, 0.96, this.outroAmount)
        : this.phase === 'waking'
          ? Math.max(0, 1 - this.wakeAmount * 2.5)
          : 0;

    return {
      phase: this.phase,
      introTimeSec: this.introTimeSec,
      shotIndex,
      uiReturnAlpha,
      emberDim,
      emberIntensity,
      heatShimmer,
      outroLidClosed: this.outroAmount,
      outroTextAlpha,
      exitAlpha: this.exitAlpha,
      inIntro: this.isInIntro(),
      inOutro: this.phase === 'outro_closing',
    };
  }
}

export class DumPhysicsSimulation {
  private spec: DumTierSpec;
  private rand: () => number;
  private simTimeSec = 0;
  private accumSec = 0;
  private steamSpawnAccum = 0;

  // Pot settling vertical state (0.0-1.5 s)
  public potYOffsetM = 0.095;
  public potVyMps = 0;
  public potTiltRad = 0;
  public potSettledOnCoals = false;

  // Heavy copper lid spring state (height above pot rim + tilts)
  public lidYM = 0.22;
  public lidVyMps = 0;
  public lidOffsetXM = 0;
  public lidOffsetZM = 0;
  public lidTiltXRad = 0;
  public lidTiltZRad = 0;
  public lidVtX = 0;
  public lidVtZ = 0;
  public lidVisible = false;
  public lidClosedFraction = 0;

  // Dough seal progress & crack state
  public doughSealProgress = 0; // 0 = absent, 1 = sealed ring
  public doughCrackProgress = 0; // 0 = intact, 1 = split/broken
  public doughShards: DoughCrackShard[] = [];

  // Saffron milk stream & radial soak wave
  public saffronPourAlpha = 0;
  public saffronStreamTopYM = 0.28;
  public saffronStreamBottomYM = 0.28;
  public saffronSoakRadiusM = 0;

  // Wood table & embers blend
  public tableBlend = 0; // 0 in early close-up/top view if desired, smoothly ready by Shot 3+

  // Simulated ingredients & particles
  public chickenChunks: ChickenChunkState[] = [];
  public riceGrains: RiceGrainState[] = [];
  public garnishPieces: GarnishPieceState[] = [];
  public steamParticles: SteamParticleState[] = [];
  public spices: SpiceInstanceState[] = [];

  // Track last timeline snapshot for physics transitions
  private lastSnapshot: DumTimelineSnapshot = {
    phase: 'idle',
    introTimeSec: 0,
    shotIndex: 1,
    uiReturnAlpha: 0,
    emberDim: 0,
    emberIntensity: 1,
    heatShimmer: 0,
    outroLidClosed: 0,
    outroTextAlpha: 0,
    exitAlpha: 1,
    inIntro: false,
    inOutro: false,
  };

  constructor(spec: DumTierSpec = DUM_QUALITY_SPECS.HIGH, seed: number = 7209) {
    this.spec = spec;
    this.rand = mulberry32(seed);
    this.rebuild(spec, seed);
  }

  rebuild(spec: DumTierSpec = this.spec, seed: number = 7209): void {
    this.spec = spec;
    this.rand = mulberry32(seed);
    this.simTimeSec = 0;
    this.accumSec = 0;
    this.steamSpawnAccum = 0;

    // Shot 1 start: pot descends onto glowing coals
    this.potYOffsetM = 0.132;
    this.potVyMps = 0;
    this.potTiltRad = 0.03;
    this.potSettledOnCoals = false;

    this.lidYM = 0.34;
    this.lidVyMps = 0;
    this.lidOffsetXM = 0;
    this.lidOffsetZM = 0;
    this.lidTiltXRad = 0;
    this.lidTiltZRad = 0;
    this.lidVtX = 0;
    this.lidVtZ = 0;
    this.lidVisible = false;
    this.lidClosedFraction = 0;

    this.doughSealProgress = 0;
    this.doughCrackProgress = 0;
    this.saffronPourAlpha = 0;
    this.saffronStreamTopYM = 0.28;
    this.saffronStreamBottomYM = 0.28;
    this.saffronSoakRadiusM = 0;
    this.tableBlend = 0;

    this.buildDoughShards();
    this.buildChickenChunks();
    this.buildRiceGrains();
    this.buildGarnishPieces();
    this.buildSteamPool();
    this.buildSpices();
  }

  private buildDoughShards(): void {
    this.doughShards = [];
    const count = 22;
    const span = (Math.PI * 2) / count;
    for (let i = 0; i < count; i++) {
      this.doughShards.push({
        angleCenterRad: i * span + (this.rand() - 0.5) * 0.04,
        arcSpanRad: span * 0.94,
        radialOffsetM: 0,
        yOffsetM: 0,
        tiltOutRad: 0,
      });
    }
  }

  private buildChickenChunks(): void {
    // Main hero tangdi + 4 rich masala thigh/drumstick chunks nestling warmly in rice mound
    const layouts = [
      { bx: -0.008, bz: 0.012, ty: 0.088, s: 0.96, rel: 1.54 }, // Hero leg quarter
      { bx: -0.044, bz: -0.022, ty: 0.072, s: 0.68, rel: 1.66 },
      { bx: 0.044, bz: -0.018, ty: 0.074, s: 0.65, rel: 1.76 },
      { bx: -0.032, bz: 0.042, ty: 0.070, s: 0.62, rel: 1.88 },
      { bx: 0.036, bz: 0.038, ty: 0.071, s: 0.64, rel: 1.98 },
    ];
    this.chickenChunks = layouts.map((l, idx) => ({
      id: idx,
      baseX: l.bx,
      baseZ: l.bz,
      targetY: l.ty,
      x: l.bx + (this.rand() - 0.5) * 0.015,
      y: 0.24 + idx * 0.02,
      z: l.bz + (this.rand() - 0.5) * 0.015,
      vy: 0,
      rotX: (this.rand() - 0.5) * 0.22,
      rotY: idx === 0 ? -0.06 : this.rand() * Math.PI * 2,
      rotZ: (this.rand() - 0.5) * 0.18,
      scale: l.s,
      releaseSec: l.rel,
      settled: false,
    }));
  }

  private buildRiceGrains(): void {
    const count = this.spec.riceCount;
    this.riceGrains = new Array(count);
    const maxR = DUM_PHYSICS.potRimInnerRadiusM * 0.92;
    const collarCount = Math.floor(count * 0.16);

    for (let i = 0; i < count; i++) {
      let tx: number;
      let tz: number;
      let extraY = this.rand() * 0.004;

      if (i < count - collarCount) {
        const theta = this.rand() * Math.PI * 2;
        const rad = Math.sqrt(this.rand()) * maxR;
        tx = Math.cos(theta) * rad;
        tz = Math.sin(theta) * rad;
      } else {
        // Banked grains filling center & framing chicken leg cleanly
        const theta = this.rand() * Math.PI * 2;
        const rad = Math.sqrt(this.rand()) * 0.046;
        tx = -0.006 + Math.cos(theta) * rad;
        tz = 0.006 + Math.sin(theta) * rad;
        extraY += 0.002 + this.rand() * 0.005;
      }

      // Clamp strictly within inner pot wall at surface level
      const surfY = ricePileHeightAtM(tx, tz) + extraY;
      const wallMax = potInnerRadiusAtYM(surfY) - 0.004;
      const radial = Math.hypot(tx, tz);
      if (radial > wallMax && radial > 1e-6) {
        tx *= wallMax / radial;
        tz *= wallMax / radial;
      }

      const ty = ricePileHeightAtM(tx, tz) + extraY;
      const radialDistM = Math.hypot(tx, tz);

      // Marbling pattern: crisp white, ghee gold, and subtle saffron threads
      const swirl =
        Math.sin(tx * 34 + Math.cos(tz * 28) * 1.1) * 0.55 +
        Math.cos(tz * 38 - Math.sin(tx * 24) * 1.0) * 0.45 +
        (this.rand() - 0.5) * 0.65;
      const baseTint = swirl > 0.55 ? 2 : swirl > -0.06 ? 1 : 0;

      const dropT =
        DUM_LAYER_TIMES.riceStartSec +
        (i / count) * (DUM_LAYER_TIMES.riceEndSec - DUM_LAYER_TIMES.riceStartSec - 0.22);

      this.riceGrains[i] = {
        x: tx * 0.72 + (this.rand() - 0.5) * 0.014,
        y: 0.22 + this.rand() * 0.05,
        z: tz * 0.72 + (this.rand() - 0.5) * 0.014,
        targetX: tx,
        targetY: ty,
        targetZ: tz,
        vy: -0.24 - this.rand() * 0.25,
        rotX: (this.rand() - 0.5) * 0.42,
        rotY: Math.sin(tx * 60 + tz * 42) * 0.7 + (this.rand() - 0.5) * Math.PI * 1.8,
        rotZ: (this.rand() - 0.5) * 0.34,
        scaleX: 1.04 + this.rand() * 0.36,
        scaleY: 1.04 + this.rand() * 0.36,
        scaleZ: 1.05 + this.rand() * 0.42,
        releaseSec: dropT,
        baseTint,
        soakFactor: 0,
        settled: false,
        radialDistM,
      };
    }
  }

  private buildGarnishPieces(): void {
    this.garnishPieces = [];
    // 48 fine crispy birista caramelized onion shreds resting on the rice dome
    for (let i = 0; i < 48; i++) {
      const onChicken = i < 12;
      const tx = onChicken
        ? -0.042 + this.rand() * 0.082
        : Math.cos(this.rand() * Math.PI * 2) * (0.014 + Math.sqrt(this.rand()) * 0.068);
      const tz = onChicken
        ? 0.008 + this.rand() * 0.038
        : Math.sin(this.rand() * Math.PI * 2) * (0.014 + Math.sqrt(this.rand()) * 0.068);
      const ty = ricePileHeightAtM(tx, tz) + (onChicken ? 0.008 : 0.004) + this.rand() * 0.004;
      this.garnishPieces.push({
        kind: 'birista',
        x: tx * 0.8,
        y: 0.24 + this.rand() * 0.04,
        z: tz * 0.8,
        targetX: tx,
        targetY: ty,
        targetZ: tz,
        vy: -0.18,
        rotX: (this.rand() - 0.5) * 0.35,
        rotY: this.rand() * Math.PI * 2,
        rotZ: (this.rand() - 0.5) * 0.35,
        scale: (onChicken ? 1.05 : 0.88) + this.rand() * 0.32,
        releaseSec:
          DUM_LAYER_TIMES.garnishStartSec +
          (i / 48) * (DUM_LAYER_TIMES.garnishEndSec - DUM_LAYER_TIMES.garnishStartSec - 0.24),
        settled: false,
      });
    }
    // 18 fresh mint & coriander leaf sprigs lying flat/draped naturally across the mound
    for (let i = 0; i < 18; i++) {
      const isMint = i % 2 === 0;
      const angle = (i / 18) * Math.PI * 2 + this.rand() * 0.35;
      const rad = i < 4 ? 0.018 + i * 0.012 : 0.028 + this.rand() * 0.052;
      const tx = Math.cos(angle) * rad;
      const tz = Math.sin(angle) * rad;
      const ty = ricePileHeightAtM(tx, tz) + 0.005 + (i < 4 ? 0.006 : 0.002);
      this.garnishPieces.push({
        kind: isMint ? 'mint' : 'coriander',
        x: tx * 0.85,
        y: 0.25 + this.rand() * 0.04,
        z: tz * 0.85,
        targetX: tx,
        targetY: ty,
        targetZ: tz,
        vy: -0.14,
        rotX: -Math.PI * 0.44 + (this.rand() - 0.5) * 0.24,
        rotY: this.rand() * Math.PI * 2,
        rotZ: (this.rand() - 0.5) * 0.35,
        scale: (i < 4 ? 0.96 : 0.74) + this.rand() * 0.26,
        releaseSec:
          DUM_LAYER_TIMES.garnishStartSec +
          0.12 +
          (i / 18) * (DUM_LAYER_TIMES.garnishEndSec - DUM_LAYER_TIMES.garnishStartSec - 0.26),
        settled: false,
      });
    }
  }

  private buildSteamPool(): void {
    this.steamParticles = Array.from({ length: this.spec.steamCount }, () => ({
      active: false,
      mode: 'bloom' as const,
      ageSec: 0,
      lifeSec: 2.2,
      x: 0,
      y: DUM_PHYSICS.potRimYM,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.02,
      rot: this.rand() * Math.PI * 2,
      rotVel: (this.rand() - 0.5) * 0.9,
      opacity: 0,
      seed: this.rand() * 100,
    }));
  }

  private buildSpices(): void {
    const kinds: SpiceKind[] = ['starAnise', 'cardamom', 'cinnamon', 'clove', 'bayLeaf'];
    // Carefully arranged resting spices on dark wood table flanking left & right foreground of the pot
    const restingSlots: Array<{
      kind: SpiceKind;
      rx: number;
      rz: number;
      ry: number;
      rotY: number;
      scale: number;
    }> = [
      { kind: 'starAnise', rx: -0.155, rz: 0.072, ry: 0.008, rotY: 0.4, scale: 1.05 },
      { kind: 'starAnise', rx: 0.162, rz: 0.056, ry: 0.008, rotY: 1.9, scale: 0.98 },
      { kind: 'cardamom', rx: -0.128, rz: 0.104, ry: 0.006, rotY: 0.85, scale: 1.08 },
      { kind: 'cardamom', rx: 0.132, rz: 0.095, ry: 0.006, rotY: -0.65, scale: 1.02 },
      { kind: 'cardamom', rx: 0.146, rz: 0.108, ry: 0.006, rotY: 0.32, scale: 0.95 },
      { kind: 'cinnamon', rx: -0.184, rz: 0.032, ry: 0.009, rotY: 0.52, scale: 1.08 },
      { kind: 'cinnamon', rx: 0.186, rz: 0.088, ry: 0.009, rotY: -0.42, scale: 1.02 },
      { kind: 'clove', rx: -0.142, rz: 0.118, ry: 0.004, rotY: 1.1, scale: 1.08 },
      { kind: 'clove', rx: -0.112, rz: 0.124, ry: 0.004, rotY: 2.4, scale: 1.0 },
      { kind: 'clove', rx: 0.116, rz: 0.118, ry: 0.004, rotY: -1.4, scale: 1.04 },
      { kind: 'clove', rx: 0.158, rz: 0.126, ry: 0.004, rotY: 0.7, scale: 0.96 },
      { kind: 'bayLeaf', rx: -0.168, rz: 0.098, ry: 0.004, rotY: -0.38, scale: 1.12 },
      { kind: 'bayLeaf', rx: 0.172, rz: 0.036, ry: 0.004, rotY: 2.55, scale: 1.06 },
      { kind: 'starAnise', rx: -0.194, rz: 0.074, ry: 0.008, rotY: 1.2, scale: 0.92 },
      { kind: 'cardamom', rx: -0.152, rz: 0.042, ry: 0.006, rotY: -1.1, scale: 0.98 },
      { kind: 'clove', rx: 0.198, rz: 0.062, ry: 0.004, rotY: 1.85, scale: 1.0 },
    ];

    this.spices = new Array(this.spec.spiceSwirlCount);
    for (let i = 0; i < this.spec.spiceSwirlCount; i++) {
      const slot = restingSlots[i % restingSlots.length];
      const kind = slot?.kind ?? kinds[i % kinds.length];
      const angle = (i / this.spec.spiceSwirlCount) * Math.PI * 2;
      this.spices[i] = {
        id: i,
        kind,
        x: Math.cos(angle) * 0.16,
        y: 0.14,
        z: Math.sin(angle) * 0.16,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0.2,
        rotY: slot.rotY,
        rotZ: 0.15,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * (1.8 + this.rand() * 1.4),
        orbitAngleStart: angle,
        orbitRadiusM: 0.155 + (i % 3) * 0.022,
        restX: slot.rx,
        restY: slot.ry,
        restZ: slot.rz,
        restRotX: kind === 'cinnamon' ? 0.08 : 0.03,
        restRotY: slot.rotY,
        restRotZ: kind === 'bayLeaf' ? 0.06 : 0.02,
        scale: slot.scale,
        settledOnTable: false,
      };
    }
  }

  /** Jump cleanly into settled open-pot hero end state (for skipIntro & reducedMotion). */
  settleImmediatelyForHero(): void {
    this.simTimeSec = DUM_TIMING.introTotalSec;
    this.potYOffsetM = 0;
    this.potVyMps = 0;
    this.potTiltRad = 0;
    this.potSettledOnCoals = true;

    this.lidVisible = true;
    this.lidYM = DUM_PHYSICS.lidHoverYM;
    this.lidVyMps = 0;
    this.lidOffsetXM = DUM_PHYSICS.lidHoverOffsetXM;
    this.lidOffsetZM = DUM_PHYSICS.lidHoverOffsetZM;
    this.lidTiltXRad = 0;
    this.lidTiltZRad = DUM_PHYSICS.lidHoverTiltZRad;
    this.lidVtX = 0;
    this.lidVtZ = 0;
    this.lidClosedFraction = 0;

    this.doughSealProgress = 0;
    this.doughCrackProgress = 1;
    this.saffronPourAlpha = 0;
    this.saffronSoakRadiusM = DUM_PHYSICS.potRimInnerRadiusM * 1.1;
    this.tableBlend = 1;

    for (const c of this.chickenChunks) {
      c.x = c.baseX;
      c.y = c.targetY;
      c.z = c.baseZ;
      c.vy = 0;
      c.settled = true;
    }
    for (const g of this.riceGrains) {
      g.x = g.targetX;
      g.y = g.targetY;
      g.z = g.targetZ;
      g.vy = 0;
      g.settled = true;
      g.soakFactor = clamp01(1 - g.radialDistM / 0.078);
    }
    for (const gp of this.garnishPieces) {
      gp.x = gp.targetX;
      gp.y = gp.targetY;
      gp.z = gp.targetZ;
      gp.vy = 0;
      gp.settled = true;
    }
    for (const sp of this.spices) {
      sp.x = sp.restX;
      sp.y = sp.restY;
      sp.z = sp.restZ;
      sp.vx = 0;
      sp.vy = 0;
      sp.vz = 0;
      sp.rotX = sp.restRotX;
      sp.rotY = sp.restRotY;
      sp.rotZ = sp.restRotZ;
      sp.settledOnTable = true;
    }
    // Pre-warm gentle aromatic steam plumes so reduced motion / skip still reads freshly opened
    this.prewarmHeroSteam();
  }

  private prewarmHeroSteam(): void {
    const count = Math.min(8, this.steamParticles.length);
    for (let i = 0; i < this.steamParticles.length; i++) {
      const p = this.steamParticles[i];
      if (i < count) {
        const lifeFrac = (i + 0.3) / count;
        p.active = true;
        p.mode = 'bloom';
        p.lifeSec = 2.4;
        p.ageSec = lifeFrac * p.lifeSec;
        p.x = (this.rand() - 0.5) * 0.06;
        p.y = DUM_PHYSICS.potRimYM + 0.02 + lifeFrac * 0.14;
        p.z = (this.rand() - 0.5) * 0.05;
        p.vx = 0;
        p.vy = 0.065;
        p.vz = 0;
        p.radius = 0.026 + lifeFrac * 0.045;
        p.opacity = Math.sin(lifeFrac * Math.PI) * 0.34;
      } else {
        p.active = false;
      }
    }
  }

  stepFrame(dtSec: number, snapshot: DumTimelineSnapshot): void {
    this.lastSnapshot = snapshot;
    const clampedDt = Math.min(DUM_PHYSICS.maxFrameDtSec, Math.max(0, dtSec));
    this.accumSec += clampedDt;

    let substeps = 0;
    while (
      this.accumSec >= DUM_PHYSICS.fixedStepSec &&
      substeps < DUM_PHYSICS.maxSubstepsPerFrame
    ) {
      this.stepFixed(DUM_PHYSICS.fixedStepSec, snapshot);
      this.accumSec -= DUM_PHYSICS.fixedStepSec;
      substeps++;
    }
  }

  private stepFixed(dt: number, snapshot: DumTimelineSnapshot): void {
    this.simTimeSec += dt;
    const t = snapshot.inIntro ? snapshot.introTimeSec : DUM_TIMING.introTotalSec + this.simTimeSec * 0.001;
    const g = DUM_PHYSICS.gravityMps2;

    // 1. Shot 1 (0.0-1.5s): Copper handi drops & settles onto coal embers with gravity + metallic thud
    if (snapshot.inIntro && t < 1.35) {
      if (!this.potSettledOnCoals) {
        if (t > 0.25) {
          this.potVyMps -= g * dt * 0.38; // controlled dramatic close-up descent
          this.potYOffsetM += this.potVyMps * dt;
          if (this.potYOffsetM <= 0) {
            this.potYOffsetM = 0;
            this.potVyMps = -this.potVyMps * 0.22; // crisp slight settle bounce
            if (Math.abs(this.potVyMps) < 0.025) {
              this.potVyMps = 0;
              this.potSettledOnCoals = true;
            }
          }
        }
        this.potTiltRad = Math.sin(t * 7.5) * 0.025 * Math.max(0, 1 - t / 1.15);
      }
    } else {
      this.potYOffsetM = 0;
      this.potVyMps = 0;
      this.potTiltRad = 0;
      this.potSettledOnCoals = true;
    }

    // Wood table transitions cleanly from Shot 3 onward (while coals glow in recessed brazier aperture / heat base)
    this.tableBlend = snapshot.inIntro ? smoothstep(4.2, 4.95, t) : 1;

    // 2. Shot 2 layers (1.5-4.5s): Chicken chunks under gravity 9.81 m/s^2 + inner pot floor collision
    for (let i = 0; i < this.chickenChunks.length; i++) {
      const c = this.chickenChunks[i];
      if (!snapshot.inIntro || t >= DUM_LAYER_TIMES.chickenEndSec) {
        c.x = c.baseX;
        c.y = c.targetY;
        c.z = c.baseZ;
        c.vy = 0;
        c.settled = true;
      } else if (t >= c.releaseSec && !c.settled) {
        c.vy -= g * dt;
        c.y += c.vy * dt;
        c.x += (c.baseX - c.x) * Math.min(1, 7 * dt);
        c.z += (c.baseZ - c.z) * Math.min(1, 7 * dt);
        // Clamp against curved inner pot wall
        const maxR = potInnerRadiusAtYM(Math.max(DUM_PHYSICS.potInnerFloorYM, c.y)) - 0.022;
        const r = Math.hypot(c.x, c.z);
        if (r > maxR && r > 1e-6) {
          c.x *= maxR / r;
          c.z *= maxR / r;
        }
        if (c.y <= c.targetY) {
          c.y = c.targetY;
          c.vy = -c.vy * 0.14;
          if (Math.abs(c.vy) < 0.04) {
            c.vy = 0;
            c.settled = true;
          }
        }
      }
    }

    // 3. Rice grains cascade & pile up cleanly inside handi without wall/floor pass-through
    for (let i = 0; i < this.riceGrains.length; i++) {
      const grain = this.riceGrains[i];
      if (!snapshot.inIntro || t >= DUM_LAYER_TIMES.riceEndSec + 0.12) {
        grain.x = grain.targetX;
        grain.y = grain.targetY;
        grain.z = grain.targetZ;
        grain.vy = 0;
        grain.settled = true;
      } else if (t >= grain.releaseSec && !grain.settled) {
        grain.vy -= g * dt;
        grain.y += grain.vy * dt;
        grain.x += (grain.targetX - grain.x) * Math.min(1, 8 * dt);
        grain.z += (grain.targetZ - grain.z) * Math.min(1, 8 * dt);
        const wallR = potInnerRadiusAtYM(Math.max(DUM_PHYSICS.potInnerFloorYM, grain.y)) - 0.004;
        const r = Math.hypot(grain.x, grain.z);
        if (r > wallR && r > 1e-6) {
          grain.x *= wallR / r;
          grain.z *= wallR / r;
        }
        if (grain.y <= grain.targetY) {
          grain.y = grain.targetY;
          grain.vy = 0;
          grain.settled = true;
        }
      }
    }

    // 4. Birista & herb sprigs fall & settle onto rice mound
    for (let i = 0; i < this.garnishPieces.length; i++) {
      const gp = this.garnishPieces[i];
      if (!snapshot.inIntro || t >= DUM_LAYER_TIMES.garnishEndSec + 0.12) {
        gp.x = gp.targetX;
        gp.y = gp.targetY;
        gp.z = gp.targetZ;
        gp.vy = 0;
        gp.settled = true;
      } else if (t >= gp.releaseSec && !gp.settled) {
        const gravScale = gp.kind === 'birista' ? 0.88 : 0.62; // leaves float slightly more air resistance
        gp.vy -= g * gravScale * dt;
        gp.y += gp.vy * dt;
        gp.x += (gp.targetX - gp.x) * Math.min(1, 7 * dt);
        gp.z += (gp.targetZ - gp.z) * Math.min(1, 7 * dt);
        const wallR = potInnerRadiusAtYM(Math.max(DUM_PHYSICS.potInnerFloorYM, gp.y)) - 0.006;
        const r = Math.hypot(gp.x, gp.z);
        if (r > wallR && r > 1e-6) {
          gp.x *= wallR / r;
          gp.z *= wallR / r;
        }
        if (gp.y <= gp.targetY) {
          gp.y = gp.targetY;
          gp.vy = 0;
          gp.settled = true;
        }
      }
    }

    // 5. Saffron milk pour & radial soak front across top rice grains (3.62-4.44s)
    if (!snapshot.inIntro) {
      this.saffronPourAlpha = 0;
      this.saffronSoakRadiusM = DUM_PHYSICS.potRimInnerRadiusM * 1.1;
    } else if (t >= DUM_LAYER_TIMES.saffronStartSec && t <= DUM_LAYER_TIMES.saffronEndSec) {
      const pPour =
        (t - DUM_LAYER_TIMES.saffronStartSec) /
        (DUM_LAYER_TIMES.saffronEndSec - DUM_LAYER_TIMES.saffronStartSec);
      this.saffronPourAlpha = Math.sin(clamp01(pPour) * Math.PI);
      const dropPhase = clamp01(pPour / 0.25);
      this.saffronStreamTopYM = pPour > 0.78 ? lerp(0.24, DUM_PHYSICS.ricePeakHeightM, (pPour - 0.78) / 0.22) : 0.24;
      this.saffronStreamBottomYM = lerp(0.24, DUM_PHYSICS.ricePeakHeightM - 0.004, dropPhase);
      if (pPour > 0.16) {
        const soakP = clamp01((pPour - 0.16) / 0.8);
        this.saffronSoakRadiusM = soakP * DUM_PHYSICS.potRimInnerRadiusM * 0.85;
      }
    } else if (t > DUM_LAYER_TIMES.saffronEndSec) {
      this.saffronPourAlpha = 0;
      this.saffronSoakRadiusM = DUM_PHYSICS.potRimInnerRadiusM * 0.88;
    }
    for (let i = 0; i < this.riceGrains.length; i++) {
      const grain = this.riceGrains[i];
      if (this.saffronSoakRadiusM > 0.001 && grain.radialDistM <= this.saffronSoakRadiusM) {
        const targetSoak = clamp01(1 - grain.radialDistM / Math.max(0.02, this.saffronSoakRadiusM));
        const weighted = targetSoak * (0.55 + 0.45 * ((i % 7) / 6));
        if (weighted > grain.soakFactor) {
          grain.soakFactor = weighted;
        }
      }
    }

    // 6. Heavy copper lid spring & dough seal (4.5-9.0s + 20s idle outro)
    this.stepLidAndSeal(dt, t, snapshot);

    // 7. Steam particles: pressurized seam hiss (6.0-7.5s) -> buoyant curl-noise hero bloom (7.5s+)
    this.stepSteam(dt, t, snapshot);

    // 8. Whole spices: swirl once cleanly around pot (9.0-10.5s), then settle beside pot on dark wood table
    this.stepSpices(dt, t, snapshot);
  }

  private stepLidAndSeal(dt: number, t: number, snapshot: DumTimelineSnapshot): void {
    const rimClosedYM = DUM_PHYSICS.potRimYM;
    const isIntro = snapshot.inIntro;

    if (isIntro && t < DUM_LAYER_TIMES.lidDropStartSec) {
      this.lidVisible = false;
      this.lidYM = 0.34;
      this.lidVyMps = 0;
      this.lidOffsetXM = 0;
      this.lidOffsetZM = 0;
      this.lidTiltXRad = 0;
      this.lidTiltZRad = 0;
      this.lidClosedFraction = 0;
      this.doughSealProgress = 0;
      this.doughCrackProgress = 0;
      return;
    }

    this.lidVisible = true;
    const outroClose = clamp01(snapshot.outroLidClosed);

    // Determine target lid pose based on current phase
    let targetYM: number = rimClosedYM;
    let targetX = 0;
    let targetZ = 0;
    let targetTiltX = 0;
    let targetTiltZ = 0;

    if (isIntro && t < DUM_LAYER_TIMES.sealCrackStartSec) {
      // Closed & sealed onto pot rim (Shot 3 drop + Shot 4 pressure tension)
      targetYM = rimClosedYM;
      if (t >= DUM_LAYER_TIMES.seamHissStartSec) {
        // Subtle heavy steam pressure micro-tremor (< 2.5 Hz)
        targetTiltZ = Math.sin(t * 14.0) * 0.008;
        targetYM += Math.abs(Math.sin(t * 11.0)) * 0.0016;
      }
      this.lidClosedFraction = 1;
    } else if (isIntro && t < 12.0) {
      // Shot 5+: heavy copper lid lifts with real inertia and settles hovering gracefully open
      const liftP = smoothstep(DUM_LAYER_TIMES.lidLiftStartSec, DUM_LAYER_TIMES.lidLiftEndSec, t);
      targetYM = lerp(rimClosedYM, DUM_PHYSICS.lidHoverYM, liftP);
      targetX = lerp(0, DUM_PHYSICS.lidHoverOffsetXM, liftP);
      targetZ = lerp(0, DUM_PHYSICS.lidHoverOffsetZM, liftP);
      targetTiltZ = lerp(0, DUM_PHYSICS.lidHoverTiltZRad, liftP);
      targetTiltX = Math.sin(liftP * Math.PI) * 0.09;
      this.lidClosedFraction = 1 - liftP;
    } else {
      // Settled hero or 20s idle outro close
      targetYM = lerp(DUM_PHYSICS.lidHoverYM, rimClosedYM, outroClose);
      targetX = lerp(DUM_PHYSICS.lidHoverOffsetXM, 0, outroClose);
      targetZ = lerp(DUM_PHYSICS.lidHoverOffsetZM, 0, outroClose);
      targetTiltZ = lerp(DUM_PHYSICS.lidHoverTiltZRad, 0, outroClose);
      targetTiltX = 0;
      this.lidClosedFraction = outroClose;
    }

    // Second-order underdamped heavy spring solver (gives real copper lid mass & bounce)
    const stiffness = isIntro && t < DUM_LAYER_TIMES.lidLiftStartSec ? 140 : 62;
    const damping = isIntro && t < DUM_LAYER_TIMES.lidLiftStartSec ? 16 : 9.5;

    const ay = (targetYM - this.lidYM) * stiffness - this.lidVyMps * damping;
    this.lidVyMps += ay * dt;
    this.lidYM += this.lidVyMps * dt;

    // Prevent lid from intersecting closed rim from above during drops
    if (this.lidYM < rimClosedYM) {
      this.lidYM = rimClosedYM;
      if (this.lidVyMps < 0) {
        this.lidVyMps = -this.lidVyMps * 0.18;
      }
    }

    this.lidOffsetXM += (targetX - this.lidOffsetXM) * Math.min(1, 9 * dt);
    this.lidOffsetZM += (targetZ - this.lidOffsetZM) * Math.min(1, 9 * dt);

    const atX = (targetTiltX - this.lidTiltXRad) * 68 - this.lidVtX * 9.2;
    const atZ = (targetTiltZ - this.lidTiltZRad) * 68 - this.lidVtZ * 9.2;
    this.lidVtX += atX * dt;
    this.lidVtZ += atZ * dt;
    this.lidTiltXRad += this.lidVtX * dt;
    this.lidTiltZRad += this.lidVtZ * dt;

    // Dough seal ring animation (wraps rim 5.18-5.95s, cracks & bursts outward at 7.5s)
    if (!isIntro) {
      this.doughSealProgress = 0;
      this.doughCrackProgress = 1;
    } else if (t < DUM_LAYER_TIMES.doughSealStartSec) {
      this.doughSealProgress = 0;
      this.doughCrackProgress = 0;
    } else if (t < DUM_LAYER_TIMES.sealCrackStartSec) {
      this.doughSealProgress = smoothstep(
        DUM_LAYER_TIMES.doughSealStartSec,
        DUM_LAYER_TIMES.doughSealEndSec,
        t
      );
      this.doughCrackProgress = 0;
    } else {
      const crack = smoothstep(
        DUM_LAYER_TIMES.sealCrackStartSec,
        DUM_LAYER_TIMES.sealCrackStartSec + 0.85,
        t
      );
      this.doughCrackProgress = crack;
      this.doughSealProgress = Math.max(0, 1 - crack * 1.15);
      for (let i = 0; i < this.doughShards.length; i++) {
        const sh = this.doughShards[i];
        const radialBurst = crack * (0.016 + (i % 3) * 0.006);
        sh.radialOffsetM = radialBurst;
        sh.yOffsetM = -crack * crack * 0.036;
        sh.tiltOutRad = crack * (0.35 + (i % 2) * 0.25);
      }
    }
  }

  private stepSteam(dt: number, t: number, snapshot: DumTimelineSnapshot): void {
    const seamMode =
      snapshot.inIntro &&
      t >= DUM_LAYER_TIMES.seamHissStartSec &&
      t < DUM_LAYER_TIMES.sealCrackStartSec;
    const bloomMode =
      (!snapshot.inIntro || t >= DUM_LAYER_TIMES.sealCrackStartSec) &&
      snapshot.outroLidClosed < 0.85;

    const spawnRateHz = seamMode
      ? 24
      : bloomMode
        ? snapshot.inIntro && t < 9.5
          ? 28
          : 11 * (1 - snapshot.outroLidClosed)
        : 0;

    if (spawnRateHz > 0) {
      this.steamSpawnAccum += dt * spawnRateHz;
      while (this.steamSpawnAccum >= 1) {
        this.steamSpawnAccum -= 1;
        this.spawnSteamParticle(seamMode ? 'seam' : 'bloom', t);
      }
    }

    // Advect every steam puff with buoyancy + deterministic 2D/3D curl noise + radius growth
    for (let i = 0; i < this.steamParticles.length; i++) {
      const p = this.steamParticles[i];
      if (!p.active) continue;
      p.ageSec += dt;
      if (p.ageSec >= p.lifeSec) {
        p.active = false;
        p.opacity = 0;
        continue;
      }

      const life = p.ageSec / p.lifeSec;
      // Buoyancy rises warmly, throttled gently in settled state
      const buoyancy = p.mode === 'seam' ? 0.14 : 0.19;
      p.vy += buoyancy * dt * (1 - life * 0.55);

      // Curl-like swirling displacement field
      const curlFreq = p.mode === 'seam' ? 28.0 : 14.0;
      const curlAmp = p.mode === 'seam' ? 0.08 : 0.15;
      const px = p.x * curlFreq + this.simTimeSec * 1.4 + p.seed;
      const pz = p.z * curlFreq - this.simTimeSec * 1.1 + p.seed * 0.7;
      const curlVx = Math.cos(pz + p.y * 18.0) * curlAmp;
      const curlVz = -Math.sin(px + p.y * 16.0) * curlAmp;

      p.vx = lerp(p.vx, curlVx, Math.min(1, 3.5 * dt));
      p.vz = lerp(p.vz, curlVz, Math.min(1, 3.5 * dt));

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.rotVel * dt;

      if (p.mode === 'seam') {
        p.radius = 0.011 + life * 0.042;
        p.opacity = Math.sin(life * Math.PI) * (0.64 * (1 - life * 0.45));
      } else {
        p.radius = 0.026 + life * 0.078;
        const burstScale = snapshot.inIntro && t < 9.5 ? 0.64 : 0.40;
        p.opacity =
          Math.sin(life * Math.PI) *
          burstScale *
          (1 - life * 0.42) *
          (1 - snapshot.outroLidClosed * 0.9);
      }
    }
  }

  private spawnSteamParticle(mode: 'seam' | 'bloom', _t: number): void {
    const slot = this.steamParticles.find((p) => !p.active);
    if (!slot) return;

    slot.active = true;
    slot.mode = mode;
    slot.ageSec = 0;

    if (mode === 'seam') {
      const a = DUM_PHYSICS.seamGapAngleRad + (this.rand() - 0.5) * 0.07;
      const r = DUM_PHYSICS.potRimInnerRadiusM + 0.008;
      slot.lifeSec = 0.85 + this.rand() * 0.35;
      slot.x = Math.cos(a) * r;
      slot.y = DUM_PHYSICS.potRimYM + 0.006;
      slot.z = Math.sin(a) * r;
      slot.vx = Math.cos(a) * (0.048 + this.rand() * 0.03);
      slot.vy = 0.11 + this.rand() * 0.04;
      slot.vz = Math.sin(a) * (0.048 + this.rand() * 0.03);
      slot.radius = 0.011;
      slot.opacity = 0.48;
    } else {
      const a = this.rand() * Math.PI * 2;
      const r = Math.sqrt(this.rand()) * 0.068;
      slot.lifeSec = 2.0 + this.rand() * 0.9;
      slot.x = Math.cos(a) * r;
      slot.y = DUM_PHYSICS.ricePeakHeightM - 0.008;
      slot.z = Math.sin(a) * r;
      slot.vx = Math.cos(a) * 0.025;
      slot.vy = 0.062 + this.rand() * 0.045;
      slot.vz = Math.sin(a) * 0.025;
      slot.radius = 0.026;
      slot.opacity = 0.42;
    }
    slot.rot = this.rand() * Math.PI * 2;
    slot.rotVel = (this.rand() - 0.5) * 0.85;
  }

  private stepSpices(dt: number, t: number, snapshot: DumTimelineSnapshot): void {
    const isIntro = snapshot.inIntro;
    const g = DUM_PHYSICS.gravityMps2;

    if (isIntro && t < DUM_LAYER_TIMES.spicesSwirlStartSec) {
      for (const sp of this.spices) {
        sp.settledOnTable = false;
      }
      return;
    }

    if (!isIntro || t >= DUM_LAYER_TIMES.spicesRestEndSec) {
      for (const sp of this.spices) {
        sp.x = sp.restX;
        sp.y = sp.restY;
        sp.z = sp.restZ;
        sp.vx = 0;
        sp.vy = 0;
        sp.vz = 0;
        sp.rotX = sp.restRotX;
        sp.rotY = sp.restRotY;
        sp.rotZ = sp.restRotZ;
        sp.settledOnTable = true;
      }
      return;
    }

    // Swirl cleanly once around the copper pot (9.00-10.25s), then drop with gravity onto wood table
    const swirlDur = DUM_LAYER_TIMES.spicesSwirlEndSec - DUM_LAYER_TIMES.spicesSwirlStartSec;
    for (let i = 0; i < this.spices.length; i++) {
      const sp = this.spices[i];
      const stagger = (i / this.spices.length) * 0.24;
      const localT = t - DUM_LAYER_TIMES.spicesSwirlStartSec - stagger;
      if (localT < 0) continue;

      const swirlP = clamp01(localT / (swirlDur * 0.72));
      if (swirlP < 1) {
        // Single sweeping ribbon orbit around the open steaming handi
        const theta = sp.orbitAngleStart + swirlP * Math.PI * 2.0;
        const rad = lerp(0.148 + (i % 3) * 0.014, Math.hypot(sp.restX, sp.restZ), smoothstep(0.6, 1.0, swirlP));
        const arcYM = 0.075 + Math.sin(swirlP * Math.PI) * 0.072;
        const targetTheta = lerp(theta, Math.atan2(sp.restZ, sp.restX), smoothstep(0.75, 1.0, swirlP));
        sp.x = Math.cos(targetTheta) * rad;
        sp.z = Math.sin(targetTheta) * rad;
        sp.y = arcYM;
        sp.rotX += sp.spinSpeed * dt;
        sp.rotY += sp.spinSpeed * 1.3 * dt;
        sp.rotZ += sp.spinSpeed * 0.7 * dt;
        sp.vy = 0;
      } else if (!sp.settledOnTable) {
        // Physical fall under 9.81 m/s^2 onto tabletop resting coordinates beside the pot
        sp.vy -= g * dt;
        sp.y += sp.vy * dt;
        sp.x += (sp.restX - sp.x) * Math.min(1, 9 * dt);
        sp.z += (sp.restZ - sp.z) * Math.min(1, 9 * dt);
        sp.rotX += (sp.restRotX - sp.rotX) * Math.min(1, 9 * dt);
        sp.rotY += (sp.restRotY - sp.rotY) * Math.min(1, 9 * dt);
        sp.rotZ += (sp.restRotZ - sp.rotZ) * Math.min(1, 9 * dt);
        // Prevent any spice from passing inside the copper pot outer wall or under table surface y = 0
        const minR = DUM_PHYSICS.potOuterRadiusM + 0.014;
        const curR = Math.hypot(sp.x, sp.z);
        if (curR < minR && curR > 1e-6) {
          sp.x *= minR / curR;
          sp.z *= minR / curR;
        }
        if (sp.y <= sp.restY) {
          sp.y = sp.restY;
          sp.vy = -sp.vy * 0.16;
          if (Math.abs(sp.vy) < 0.03) {
            sp.vy = 0;
            sp.x = sp.restX;
            sp.z = sp.restZ;
            sp.rotX = sp.restRotX;
            sp.rotY = sp.restRotY;
            sp.rotZ = sp.restRotZ;
            sp.settledOnTable = true;
          }
        }
      }
    }
  }

  getSnapshot(): DumTimelineSnapshot {
    return this.lastSnapshot;
  }
}
