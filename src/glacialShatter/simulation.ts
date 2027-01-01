/**
 * Pure SI fixed-timestep fracture/shatter simulation and FREEZE LOOK timeline for
 * "Glacial Shatter" (zero Three.js imports so it runs directly under `node:test`).
 *
 * Timeline (4.3 s total, impact at 2.0 s):
 * - 0.0–0.4 s WIDE (can alone on dark wet slate, slow push-in)
 * - 0.4–1.2 s STAGE 1: Crystalline frost (grain + tiny beads from edges/bottom; centre clear)
 * - 1.2–2.0 s STAGE 2: Thickening ice (softly rippled macro relief, heavy mip-LOD blur, soft window)
 * - 2.0–2.9 s IMPACT & SHATTER (white-blue scattering fissures at 2.0 s; bevelled shards detach)
 * - 2.9–3.9 s FALL & SETTLE (SI rigid shards fall/bounce/sleep; cold mist puff)
 * - 3.9–4.3+ s HERO HOLD (crisp can, resting shards, UI restored)
 */
import {
  GLACIAL_LAYER_TIMES,
  GLACIAL_PHYSICS,
  GLACIAL_TIMING,
  type GlacialTierSpec,
} from './config';

export type GlacialPhase =
  | 'idle'
  | 'quiet'
  | 'frost_creep'
  | 'whiteout'
  | 'shatter'
  | 'settle'
  | 'hero'
  | 'exiting'
  | 'disposed';

export interface GlacialTimelineSnapshot {
  phase: GlacialPhase;
  inIntro: boolean;
  introTimeSec: number;
  frostProgress: number; // 0..1 organic density field D(x, t) reach
  whiteoutOpacity: number; // 0..1 Stage 2 thickening ice coverage
  grainWeight: number; // 0..1 Stage 1 crystalline grain & beads (Ref B)
  reliefWeight: number; // 0..1 Stage 2 hammered macro relief & blur (Ref A)
  clearWindowStrength: number; // 0..1 soft central window staying sharper until ~1.6s
  warmGlowAmount: number; // 0..1 Ref A warm forward-scatter practical glow
  crackProgress: number; // 0..1 strictly 0 before 2.0 s impact!
  crackPrecursor: number; // 0..1 strictly 0 before 2.0 s impact!
  shellOpacity: number; // 0 (ghost shell removed)
  shellBreak: number;
  dustOpacity: number;
  fogDensity: number;
  condensation: number;
  uiReturnAlpha: number;
  grainIntensity: number;
  accentCrackLight: number;
  motionBlurAmount: number;
  justTriggeredCrack: boolean;
  justTriggeredShatter: boolean;
  justTriggeredSettle: boolean;
}

export interface GlacialCameraPose {
  posX: number;
  posY: number;
  posZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fovDeg: number;
}

export interface IceShardState {
  id: number;
  isSettledKeeper: boolean;
  visible: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  angVx: number;
  angVy: number;
  angVz: number;
  radiusM: number;
  halfThickM: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  massKg: number;
  releaseYM: number;
  maxHeightReachedM: number;
  settled: boolean;
  seed: number;
  restX: number;
  restZ: number;
  restYaw: number;
  launchAzimuthRad: number;
  variantIndex: number;
}

export interface IceDustState {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  phase: number;
  alpha: number;
  isAmbientSparkle: boolean;
}

export interface MistWispState {
  id: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  scale: number;
  speedHz: number;
  phase: number;
  driftSign: number;
}

export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  const inv = 1 - x;
  return 1 - inv * inv * inv;
}

export function computeQuadraticDragAccel(
  vx: number,
  vy: number,
  vz: number,
  cd: number,
  areaM2: number,
  massKg: number
): { ax: number; ay: number; az: number } {
  const speed = Math.hypot(vx, vy, vz);
  if (speed < 1e-6 || massKg <= 1e-6) return { ax: 0, ay: 0, az: 0 };
  const k = (0.5 * GLACIAL_PHYSICS.airDensityKgM3 * cd * areaM2 * speed) / massKg;
  return { ax: -k * vx, ay: -k * vy, az: -k * vz };
}

export function resolveShardPairCollision(a: IceShardState, b: IceShardState): boolean {
  if (!a.visible || !b.visible) return false;
  if (a.settled && b.settled) return false;
  const minDist = a.radiusM + b.radiusM;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq >= minDist * minDist || distSq < 1e-12) return false;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;
  const overlap = minDist - dist;

  const invMa = a.settled ? 0 : 1 / a.massKg;
  const invMb = b.settled ? 0 : 1 / b.massKg;
  const invSum = invMa + invMb;
  if (invSum <= 1e-9) return false;

  a.x -= nx * overlap * (invMa / invSum);
  a.y -= ny * overlap * (invMa / invSum);
  a.z -= nz * overlap * (invMa / invSum);
  b.x += nx * overlap * (invMb / invSum);
  b.y += ny * overlap * (invMb / invSum);
  b.z += nz * overlap * (invMb / invSum);

  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const rvz = b.vz - a.vz;
  const vn = rvx * nx + rvy * ny + rvz * nz;
  if (vn > 0) return true;

  const j = (-(1 + GLACIAL_PHYSICS.shardRestitution) * vn) / invSum;
  a.vx -= j * invMa * nx;
  a.vy -= j * invMa * ny;
  a.vz -= j * invMa * nz;
  b.vx += j * invMb * nx;
  b.vy += j * invMb * ny;
  b.vz += j * invMb * nz;
  return true;
}

/**
 * Smooth camera push-in during 0.0–2.0 s gives subtle view drift so Ref B frost
 * micro-glints twinkle naturally without particle sprites or harsh strobing.
 */
export function evaluateGlacialCameraPose(
  introTimeSec: number,
  inIntro: boolean,
  baseCamZ: number,
  aspect: number
): GlacialCameraPose {
  const portraitPull = aspect < 1 ? (1 - aspect) * 1.45 : 0;
  const heroZ = baseCamZ + portraitPull;
  const heroTargetY = 0.02;

  if (!inIntro || introTimeSec >= GLACIAL_TIMING.introTotalSec) {
    return {
      posX: 0,
      posY: 0.05,
      posZ: heroZ,
      targetX: 0,
      targetY: heroTargetY,
      targetZ: 0,
      fovDeg: 35,
    };
  }

  // Slow push-in across WIDE -> Stage 1 -> Stage 2 (0.0–2.0 s)
  if (introTimeSec < GLACIAL_TIMING.shatterStartSec) {
    const u = smoothstep(0, GLACIAL_TIMING.shatterStartSec, introTimeSec);
    return {
      posX: Math.sin(u * Math.PI * 0.5) * 0.14,
      posY: 0.09 - u * 0.03,
      posZ: heroZ + 0.42 - u * 0.62,
      targetX: 0,
      targetY: heroTargetY,
      targetZ: 0,
      fovDeg: 35 - u * 1.2,
    };
  }

  // Impact & Shatter recoil (2.0–2.9 s)
  if (introTimeSec < GLACIAL_TIMING.settleStartSec) {
    const u =
      (introTimeSec - GLACIAL_TIMING.shatterStartSec) /
      (GLACIAL_TIMING.settleStartSec - GLACIAL_TIMING.shatterStartSec);
    const punch = Math.sin(clamp01(u) * Math.PI) * Math.exp(-u * 2.1) * 0.24;
    const damp = easeOutCubic(u);
    return {
      posX: (1 - damp) * 0.14,
      posY: 0.06 - (1 - damp) * 0.02,
      posZ: heroZ - 0.2 + damp * 0.26 + punch * 0.4,
      targetX: 0,
      targetY: heroTargetY,
      targetZ: 0,
      fovDeg: 33.8 + damp * 1.2 + punch * 1.3,
    };
  }

  // Settle & Hero Hold (2.9–4.3 s)
  const u = easeOutCubic(
    (introTimeSec - GLACIAL_TIMING.settleStartSec) /
      (GLACIAL_TIMING.introTotalSec - GLACIAL_TIMING.settleStartSec)
  );
  return {
    posX: 0,
    posY: 0.06 - u * 0.01,
    posZ: heroZ + 0.06 - u * 0.06,
    targetX: 0,
    targetY: heroTargetY,
    targetZ: 0,
    fovDeg: 35,
  };
}

export class GlacialTimeline {
  private reducedMotion: boolean;
  private phase: GlacialPhase = 'idle';
  private introTimeSec = 0;
  private exitElapsedSec = 0;
  private lastAppliedToken = -9999;
  private triggeredCrack = false;
  private triggeredShatter = false;
  private triggeredSettle = false;
  private justTriggeredCrack = false;
  private justTriggeredShatter = false;
  private justTriggeredSettle = false;

  constructor(opts: { reducedMotion?: boolean } = {}) {
    this.reducedMotion = Boolean(opts.reducedMotion);
  }

  setReducedMotion(reduce: boolean): void {
    this.reducedMotion = reduce;
    if (reduce && this.isInIntro()) {
      this.skipIntro();
    }
  }

  isInIntro(): boolean {
    return (
      this.phase === 'quiet' ||
      this.phase === 'frost_creep' ||
      this.phase === 'whiteout' ||
      this.phase === 'shatter' ||
      this.phase === 'settle' ||
      (this.phase === 'hero' && this.introTimeSec < GLACIAL_TIMING.introTotalSec)
    );
  }

  activate(applyToken: number, forceReplay: boolean = false): boolean {
    const alreadyPlayedToken = applyToken === this.lastAppliedToken;
    this.lastAppliedToken = applyToken;

    if (this.reducedMotion) {
      this.phase = 'hero';
      this.introTimeSec = GLACIAL_TIMING.introTotalSec;
      this.triggeredCrack = true;
      this.triggeredShatter = true;
      this.triggeredSettle = true;
      this.clearEdgeTriggers();
      return false;
    }

    if (alreadyPlayedToken && !forceReplay && this.phase === 'hero') {
      return false;
    }

    this.phase = 'quiet';
    this.introTimeSec = 0;
    this.exitElapsedSec = 0;
    this.triggeredCrack = false;
    this.triggeredShatter = false;
    this.triggeredSettle = false;
    this.clearEdgeTriggers();
    return true;
  }

  skipIntro(): boolean {
    if (!this.isInIntro()) return false;
    this.phase = 'hero';
    this.introTimeSec = GLACIAL_TIMING.introTotalSec;
    this.triggeredCrack = true;
    this.triggeredShatter = true;
    this.triggeredSettle = true;
    this.clearEdgeTriggers();
    return true;
  }

  beginExit(): void {
    if (this.phase === 'idle' || this.phase === 'disposed') return;
    this.phase = 'exiting';
    this.exitElapsedSec = 0;
  }

  markDisposed(): void {
    this.phase = 'disposed';
  }

  private clearEdgeTriggers(): void {
    this.justTriggeredCrack = false;
    this.justTriggeredShatter = false;
    this.justTriggeredSettle = false;
  }

  step(dtRawSec: number): GlacialTimelineSnapshot {
    const dt = Math.max(0, Math.min(GLACIAL_PHYSICS.maxFrameDtSec, dtRawSec));
    this.clearEdgeTriggers();

    if (this.phase === 'exiting') {
      this.exitElapsedSec += dt;
      if (this.exitElapsedSec >= GLACIAL_TIMING.exitFadeSec) {
        this.phase = 'idle';
      }
      return this.getSnapshot();
    }

    if (this.phase === 'idle' || this.phase === 'disposed') {
      return this.getSnapshot();
    }

    if (this.isInIntro()) {
      this.introTimeSec += dt;
      const t = this.introTimeSec;

      if (!this.triggeredCrack && t >= GLACIAL_LAYER_TIMES.crackPrecursorStartSec) {
        this.triggeredCrack = true;
        this.justTriggeredCrack = true;
      }
      if (!this.triggeredShatter && t >= GLACIAL_TIMING.shatterStartSec) {
        this.triggeredShatter = true;
        this.justTriggeredShatter = true;
      }
      if (!this.triggeredSettle && t >= GLACIAL_TIMING.settleStartSec) {
        this.triggeredSettle = true;
        this.justTriggeredSettle = true;
      }

      if (t < GLACIAL_TIMING.frostStartSec) {
        this.phase = 'quiet';
      } else if (t < GLACIAL_TIMING.whiteoutStartSec) {
        this.phase = 'frost_creep';
      } else if (t < GLACIAL_TIMING.shatterStartSec) {
        this.phase = 'whiteout';
      } else if (t < GLACIAL_TIMING.settleStartSec) {
        this.phase = 'shatter';
      } else if (t < GLACIAL_TIMING.heroStartSec) {
        this.phase = 'settle';
      } else if (t < GLACIAL_TIMING.introTotalSec) {
        this.phase = 'hero';
      } else {
        this.phase = 'hero';
        this.introTimeSec = GLACIAL_TIMING.introTotalSec;
      }
    }

    return this.getSnapshot();
  }

  getSnapshot(): GlacialTimelineSnapshot {
    const t = this.introTimeSec;
    const inIntro = this.isInIntro();

    if (this.phase === 'idle' || this.phase === 'disposed') {
      return {
        phase: this.phase,
        inIntro: false,
        introTimeSec: 0,
        frostProgress: 0,
        whiteoutOpacity: 0,
        grainWeight: 0,
        reliefWeight: 0,
        clearWindowStrength: 1,
        warmGlowAmount: 0,
        crackProgress: 0,
        crackPrecursor: 0,
        shellOpacity: 0,
        shellBreak: 0,
        dustOpacity: 0,
        fogDensity: 0,
        condensation: 0,
        uiReturnAlpha: 1,
        grainIntensity: 0,
        accentCrackLight: 0,
        motionBlurAmount: 0,
        justTriggeredCrack: false,
        justTriggeredShatter: false,
        justTriggeredSettle: false,
      };
    }

    if (this.phase === 'exiting') {
      const f = 1 - clamp01(this.exitElapsedSec / GLACIAL_TIMING.exitFadeSec);
      return {
        phase: 'exiting',
        inIntro: false,
        introTimeSec: t,
        frostProgress: 0,
        whiteoutOpacity: 0,
        grainWeight: 0,
        reliefWeight: 0,
        clearWindowStrength: 1,
        warmGlowAmount: 0,
        crackProgress: 0,
        crackPrecursor: 0,
        shellOpacity: 0,
        shellBreak: 1,
        dustOpacity: 0,
        fogDensity: 0.25 * f,
        condensation: f,
        uiReturnAlpha: 1,
        grainIntensity: 0,
        accentCrackLight: 0,
        motionBlurAmount: 0,
        justTriggeredCrack: false,
        justTriggeredShatter: false,
        justTriggeredSettle: false,
      };
    }

    if (!inIntro) {
      return {
        phase: 'hero',
        inIntro: false,
        introTimeSec: GLACIAL_TIMING.introTotalSec,
        frostProgress: 0,
        whiteoutOpacity: 0,
        grainWeight: 0,
        reliefWeight: 0,
        clearWindowStrength: 1,
        warmGlowAmount: 0,
        crackProgress: 1,
        crackPrecursor: 0,
        shellOpacity: 0,
        shellBreak: 1,
        dustOpacity: 0,
        fogDensity: 0.24,
        condensation: 1,
        uiReturnAlpha: 1,
        grainIntensity: 0,
        accentCrackLight: 0.18,
        motionBlurAmount: 0,
        justTriggeredCrack: false,
        justTriggeredShatter: false,
        justTriggeredSettle: false,
      };
    }

    // Stage 1 (0.4–1.2 s): Crystalline frost grain & beads from edges/bottom (Ref B)
    let frostProgress = 0;
    if (t >= GLACIAL_TIMING.frostStartSec && t < GLACIAL_TIMING.whiteoutEndSec) {
      frostProgress = smoothstep(
        GLACIAL_TIMING.frostStartSec,
        GLACIAL_TIMING.whiteoutEndSec,
        t
      );
    } else if (
      t >= GLACIAL_TIMING.whiteoutEndSec &&
      t < GLACIAL_LAYER_TIMES.shatterOverlayClearSec
    ) {
      frostProgress =
        1 -
        easeOutCubic(
          (t - GLACIAL_TIMING.whiteoutEndSec) /
            (GLACIAL_LAYER_TIMES.shatterOverlayClearSec - GLACIAL_TIMING.whiteoutEndSec)
        );
    }

    // Grain peaks in Stage 1 (0.4–1.2 s) and gently softens into Stage 2 relief
    const grainBuild = smoothstep(
      GLACIAL_LAYER_TIMES.stage1GrainStartSec,
      GLACIAL_LAYER_TIMES.stage1GrainFullSec,
      t
    );
    const grainFadeAfter =
      t >= GLACIAL_TIMING.shatterStartSec
        ? 1 - smoothstep(GLACIAL_TIMING.shatterStartSec, GLACIAL_LAYER_TIMES.shatterOverlayClearSec, t)
        : 1 - 0.38 * smoothstep(1.25, 1.95, t);
    const grainWeight = clamp01(grainBuild * grainFadeAfter);

    // Stage 2 (1.2–2.0 s): Macro hammered-glass relief & heavy mip-LOD blur (Ref A)
    let reliefWeight = 0;
    if (t >= GLACIAL_LAYER_TIMES.stage2ReliefStartSec && t < GLACIAL_TIMING.shatterStartSec) {
      reliefWeight = smoothstep(
        GLACIAL_LAYER_TIMES.stage2ReliefStartSec,
        GLACIAL_LAYER_TIMES.stage2ReliefFullSec,
        t
      );
    } else if (
      t >= GLACIAL_TIMING.shatterStartSec &&
      t < GLACIAL_LAYER_TIMES.shatterOverlayClearSec
    ) {
      reliefWeight =
        1 -
        easeOutCubic(
          (t - GLACIAL_TIMING.shatterStartSec) /
            (GLACIAL_LAYER_TIMES.shatterOverlayClearSec - GLACIAL_TIMING.shatterStartSec)
        );
    }

    // Overall thick ice density (0 during WIDE, rises through Stage 1 & 2, clears in Shatter)
    const whiteoutOpacity = clamp01(
      t < GLACIAL_LAYER_TIMES.stage2ReliefStartSec
        ? grainWeight * 0.42
        : Math.max(grainWeight * 0.42, reliefWeight)
    );

    // Soft central clear window keeps can readable until ~1.6 s, closes to dark-indigo blob by 2.0 s
    const clearWindowStrength =
      t < GLACIAL_LAYER_TIMES.clearWindowHoldEndSec
        ? 1.0 - 0.25 * smoothstep(1.2, GLACIAL_LAYER_TIMES.clearWindowHoldEndSec, t)
        : t < GLACIAL_LAYER_TIMES.clearWindowCloseSec
          ? 0.75 *
            (1.0 -
              smoothstep(
                GLACIAL_LAYER_TIMES.clearWindowHoldEndSec,
                GLACIAL_LAYER_TIMES.clearWindowCloseSec,
                t
              ))
          : 0.0;

    // Warm blurry forward-scatter glow (Ref A) tracks Stage 2 ice thickness
    const warmGlowAmount = reliefWeight;

    // STRICTLY ZERO cracks / line strokes / precursor before impact at t = 2.0 s!
    const crackPrecursor =
      t >= GLACIAL_LAYER_TIMES.crackPrecursorStartSec && t < 2.28
        ? 1.0 - smoothstep(GLACIAL_LAYER_TIMES.crackPrecursorEndSec, 2.28, t)
        : 0;

    const crackProgress =
      t < GLACIAL_TIMING.shatterStartSec
        ? 0
        : clamp01(
            (t - GLACIAL_TIMING.shatterStartSec) /
              (GLACIAL_LAYER_TIMES.shatterOverlayClearSec - GLACIAL_TIMING.shatterStartSec)
          );

    // Ghost enlarged shell permanently eliminated (0)
    const shellOpacity = 0;
    const shellBreak =
      t < GLACIAL_LAYER_TIMES.shardDetachStartSec
        ? 0
        : easeOutCubic(clamp01((t - GLACIAL_LAYER_TIMES.shardDetachStartSec) / 0.55));

    // Restrained single cold mist puff during shatter/settle only
    let dustOpacity = 0;
    if (t >= GLACIAL_TIMING.shatterStartSec && t < GLACIAL_LAYER_TIMES.dustFadeStartSec) {
      dustOpacity = 0.45 * smoothstep(2.0, 2.35, t);
    } else if (t >= GLACIAL_LAYER_TIMES.dustFadeStartSec) {
      dustOpacity =
        0.45 *
        (1 -
          smoothstep(
            GLACIAL_LAYER_TIMES.dustFadeStartSec,
            GLACIAL_LAYER_TIMES.dustFadeEndSec,
            t
          ));
    }

    let fogDensity = 0.24;
    if (t < GLACIAL_TIMING.shatterStartSec) {
      fogDensity = 0.16 + 0.18 * smoothstep(0.05, 1.8, t);
    } else if (t < GLACIAL_TIMING.heroStartSec) {
      fogDensity = 0.34 - 0.1 * smoothstep(2.0, GLACIAL_TIMING.heroStartSec, t);
    }

    const condensation = smoothstep(
      GLACIAL_LAYER_TIMES.condensationStartSec,
      GLACIAL_LAYER_TIMES.condensationFullSec,
      t
    );

    let uiReturnAlpha = 1;
    if (t >= 0.35 && t < 1.2) {
      uiReturnAlpha = 1 - smoothstep(0.35, 1.2, t);
    } else if (t >= 1.2 && t < GLACIAL_LAYER_TIMES.uiReturnStartSec) {
      uiReturnAlpha = 0;
    } else if (
      t >= GLACIAL_LAYER_TIMES.uiReturnStartSec &&
      t < GLACIAL_LAYER_TIMES.uiReturnEndSec
    ) {
      uiReturnAlpha = smoothstep(
        GLACIAL_LAYER_TIMES.uiReturnStartSec,
        GLACIAL_LAYER_TIMES.uiReturnEndSec,
        t
      );
    }

    const accentCrackLight = Math.max(
      0.18,
      crackPrecursor * 0.9 +
        (t >= GLACIAL_TIMING.shatterStartSec && t < 2.9
          ? 0.5 * (1 - smoothstep(2.0, 2.9, t))
          : 0)
    );

    const motionBlurAmount =
      t >= GLACIAL_TIMING.shatterStartSec && t < 2.75
        ? Math.sin(clamp01((t - 2.0) / 0.75) * Math.PI) * 0.55
        : 0;

    return {
      phase: this.phase,
      inIntro,
      introTimeSec: t,
      frostProgress,
      whiteoutOpacity,
      grainWeight,
      reliefWeight,
      clearWindowStrength,
      warmGlowAmount,
      crackProgress,
      crackPrecursor,
      shellOpacity,
      shellBreak,
      dustOpacity,
      fogDensity,
      condensation,
      uiReturnAlpha,
      grainIntensity: 0,
      accentCrackLight,
      motionBlurAmount,
      justTriggeredCrack: this.justTriggeredCrack,
      justTriggeredShatter: this.justTriggeredShatter,
      justTriggeredSettle: this.justTriggeredSettle,
    };
  }
}

export class GlacialPhysicsSimulation {
  private spec: GlacialTierSpec;
  private rng: () => number;
  private accumulatorSec = 0;
  private burstTriggered = false;
  public shards: IceShardState[] = [];
  public dust: IceDustState[] = [];
  public mist: MistWispState[] = [];

  constructor(spec: GlacialTierSpec, seed: number = 4819) {
    this.spec = spec;
    this.rng = createSeededRng(seed);
    this.buildBodies();
  }

  rebuild(spec: GlacialTierSpec, seed: number): void {
    this.spec = spec;
    this.rng = createSeededRng(seed);
    this.accumulatorSec = 0;
    this.burstTriggered = false;
    this.buildBodies();
  }

  private buildBodies(): void {
    this.shards = [];
    this.dust = [];
    this.mist = [];

    const totalShards = this.spec.shardCount;
    const keeperCount = Math.min(this.spec.settledShardCount, totalShards);

    for (let i = 0; i < totalShards; i++) {
      const isKeeper = i < keeperCount;
      const side = i % 2 === 0 ? -1 : 1;
      let azimuthRad: number;
      if (isKeeper) {
        const rank = Math.floor(i / 2) / Math.max(1, Math.ceil(keeperCount / 2));
        const absAz = 1.18 + rank * 1.18 + (this.rng() - 0.5) * 0.16;
        azimuthRad = side * absAz;
      } else {
        azimuthRad =
          (i / Math.max(1, totalShards - keeperCount)) * Math.PI * 2 +
          (this.rng() - 0.5) * 0.28;
      }

      const scaleX = isKeeper ? 0.55 + this.rng() * 0.45 : 0.7 + this.rng() * 0.85;
      const scaleY = isKeeper ? 0.45 + this.rng() * 0.35 : 0.55 + this.rng() * 0.75;
      const scaleZ = 0.28 + this.rng() * 0.32;

      const baseRadiusM = 0.015;
      const radiusM = baseRadiusM * Math.max(scaleX, scaleY) * 0.65;
      const halfThickM = 0.004 * scaleZ;
      const volumeM3 = (4 / 3) * Math.PI * radiusM * radiusM * halfThickM;
      const massKg = Math.max(0.002, volumeM3 * GLACIAL_PHYSICS.iceDensityKgM3);

      const startR = GLACIAL_PHYSICS.canRadiusM + radiusM + 0.012 + this.rng() * 0.02;
      const startY = 0.025 + this.rng() * (GLACIAL_PHYSICS.canHalfHeightM * 1.65);

      const restR =
        GLACIAL_PHYSICS.canRadiusM + radiusM + 0.026 + (i % 3) * 0.024 + this.rng() * 0.016;
      const restX = Math.sin(azimuthRad) * restR;
      const restZ = Math.cos(azimuthRad) * restR;

      this.shards.push({
        id: i,
        isSettledKeeper: isKeeper,
        visible: false,
        x: Math.sin(azimuthRad) * startR,
        y: startY,
        z: Math.cos(azimuthRad) * startR,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: this.rng() * Math.PI * 2,
        rotY: this.rng() * Math.PI * 2,
        rotZ: this.rng() * Math.PI * 2,
        angVx: 0,
        angVy: 0,
        angVz: 0,
        radiusM,
        halfThickM,
        scaleX,
        scaleY,
        scaleZ,
        massKg,
        releaseYM: startY,
        maxHeightReachedM: startY,
        settled: false,
        seed: this.rng(),
        restX,
        restZ,
        restYaw: azimuthRad + (this.rng() - 0.5) * 0.8,
        launchAzimuthRad: azimuthRad,
        variantIndex: i % 3,
      });
    }

    for (let pass = 0; pass < 8; pass++) {
      for (let i = 0; i < keeperCount; i++) {
        for (let j = i + 1; j < keeperCount; j++) {
          const a = this.shards[i];
          const b = this.shards[j];
          const dx = b.restX - a.restX;
          const dz = b.restZ - a.restZ;
          const dist = Math.hypot(dx, dz) || 1e-4;
          const minGap = a.radiusM + b.radiusM + 0.01;
          if (dist < minGap) {
            const push = (minGap - dist) * 0.55;
            const nx = dx / dist;
            const nz = dz / dist;
            a.restX -= nx * push;
            a.restZ -= nz * push;
            b.restX += nx * push;
            b.restZ += nz * push;
          }
        }
      }
    }

    for (let i = 0; i < this.spec.dustCount; i++) {
      const ang = this.rng() * Math.PI * 2;
      const r = 0.04 + this.rng() * 0.14;
      this.dust.push({
        id: i,
        x: Math.sin(ang) * r,
        y: 0.01 + this.rng() * 0.12,
        z: Math.cos(ang) * r,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0.012 + this.rng() * 0.014,
        phase: this.rng() * Math.PI * 2,
        alpha: 0.25 + this.rng() * 0.35,
        isAmbientSparkle: false,
      });
    }

    // Restrained low horizon mist wisps (only 2–3 subtle layers behind can — no blue puddles!)
    for (let i = 0; i < this.spec.mistCount; i++) {
      const u = (i + 0.5) / Math.max(1, this.spec.mistCount);
      this.mist.push({
        id: i,
        baseX: (u - 0.5) * 3.8,
        baseY: -0.92 + this.rng() * 0.24,
        baseZ: -1.85 - i * 0.45,
        scale: 2.4 + this.rng() * 0.8,
        speedHz: 0.08 + this.rng() * 0.06,
        phase: this.rng() * Math.PI * 2,
        driftSign: i % 2 === 0 ? 1 : -1,
      });
    }
  }

  triggerShatterBurst(): void {
    if (this.burstTriggered) return;
    this.burstTriggered = true;

    for (const s of this.shards) {
      s.visible = true;
      s.settled = false;
      const ax = Math.sin(s.launchAzimuthRad);
      const az = Math.cos(s.launchAzimuthRad);

      if (s.isSettledKeeper) {
        const speedHoriz = 0.26 + s.seed * 0.14;
        s.vx = ax * speedHoriz;
        s.vz = az * speedHoriz;
        s.vy = 0.1 + s.seed * 0.18;
        s.angVx = (s.seed - 0.5) * 8.0;
        s.angVy = (s.seed - 0.5) * 7.0;
        s.angVz = (s.seed - 0.5) * 7.5;
      } else {
        const speedHoriz = 1.2 + s.seed * 1.4;
        s.vx = ax * speedHoriz;
        s.vz = az * speedHoriz + (s.z > 0 ? 0.55 : -0.35);
        s.vy = 0.35 + s.seed * 0.8;
        s.angVx = (s.seed - 0.5) * 18.0;
        s.angVy = (0.5 - s.seed) * 16.0;
        s.angVz = (s.seed - 0.5) * 19.0;
      }
      s.releaseYM = s.y;
      s.maxHeightReachedM = s.y;
    }

    for (const d of this.dust) {
      const ang = Math.atan2(d.x, d.z);
      const spd = 0.24 + (d.phase / (Math.PI * 2)) * 0.48;
      d.vx = Math.sin(ang) * spd;
      d.vz = Math.cos(ang) * spd;
      d.vy = 0.06 + (d.phase / (Math.PI * 2)) * 0.18;
    }
  }

  settleImmediatelyForHero(): void {
    this.burstTriggered = true;
    for (const s of this.shards) {
      if (s.isSettledKeeper) {
        s.visible = true;
        s.settled = true;
        s.x = s.restX;
        s.z = s.restZ;
        s.y = s.halfThickM;
        s.vx = 0;
        s.vy = 0;
        s.vz = 0;
        s.rotX = 0;
        s.rotZ = 0;
        s.rotY = s.restYaw;
        s.angVx = 0;
        s.angVy = 0;
        s.angVz = 0;
        s.maxHeightReachedM = Math.max(s.y, s.releaseYM);
      } else {
        s.visible = false;
        s.settled = true;
      }
    }
  }

  stepFrame(dtRawSec: number, snap: GlacialTimelineSnapshot): void {
    const dt = Math.max(0, Math.min(GLACIAL_PHYSICS.maxFrameDtSec, dtRawSec));
    if (snap.justTriggeredShatter) {
      this.triggerShatterBurst();
    }
    if (!this.burstTriggered) return;

    this.accumulatorSec += dt;
    let substeps = 0;
    const h = GLACIAL_PHYSICS.fixedStepSec;
    while (this.accumulatorSec >= h && substeps < GLACIAL_PHYSICS.maxSubstepsPerFrame) {
      this.stepFixed(h);
      this.accumulatorSec -= h;
      substeps++;
    }
    if (snap.introTimeSec >= GLACIAL_TIMING.settleEndSec) {
      for (const s of this.shards) {
        if (!s.isSettledKeeper) {
          s.visible = false;
          s.settled = true;
        } else if (!s.settled) {
          s.y = s.halfThickM;
          s.vx = 0;
          s.vy = 0;
          s.vz = 0;
          s.rotX = 0;
          s.rotZ = 0;
          s.settled = true;
        }
      }
    }
  }

  private stepFixed(h: number): void {
    const g = GLACIAL_PHYSICS.gravityMps2;
    for (const s of this.shards) {
      if (!s.visible || s.settled) continue;

      const area = Math.PI * s.radiusM * s.radiusM;
      const drag = computeQuadraticDragAccel(
        s.vx,
        s.vy,
        s.vz,
        GLACIAL_PHYSICS.shardDragCoeff,
        area,
        s.massKg
      );

      s.vx += drag.ax * h;
      s.vy += (-g + drag.ay) * h;
      s.vz += drag.az * h;

      s.x += s.vx * h;
      s.y += s.vy * h;
      s.z += s.vz * h;

      s.rotX += s.angVx * h;
      s.rotY += s.angVy * h;
      s.rotZ += s.angVz * h;

      if (s.y > s.maxHeightReachedM) s.maxHeightReachedM = s.y;

      const rXZ = Math.hypot(s.x, s.z);
      const minCanR = GLACIAL_PHYSICS.canRadiusM + s.radiusM + 0.004;
      if (s.y < GLACIAL_PHYSICS.canHalfHeightM * 2.1 && rXZ < minCanR && rXZ > 1e-6) {
        const nx = s.x / rXZ;
        const nz = s.z / rXZ;
        s.x = nx * minCanR;
        s.z = nz * minCanR;
        const vn = s.vx * nx + s.vz * nz;
        if (vn < 0) {
          s.vx -= (1 + GLACIAL_PHYSICS.shardRestitution) * vn * nx;
          s.vz -= (1 + GLACIAL_PHYSICS.shardRestitution) * vn * nz;
        }
      }

      if (s.isSettledKeeper) {
        const maxTableR = 0.14;
        if (rXZ > maxTableR) {
          const nx = s.x / rXZ;
          const nz = s.z / rXZ;
          s.x = nx * maxTableR;
          s.z = nz * maxTableR;
          const vn = s.vx * nx + s.vz * nz;
          if (vn > 0) {
            s.vx -= vn * 1.15 * nx;
            s.vz -= vn * 1.15 * nz;
          }
        }
        if (s.z > 0) {
          const ang = Math.atan2(s.x, s.z);
          const safeAng = GLACIAL_PHYSICS.labelHalfAngleRad + 0.08;
          if (Math.abs(ang) < safeAng) {
            const sign = ang >= 0 ? 1 : -1;
            const rr = Math.max(minCanR + 0.015, Math.hypot(s.x, s.z));
            s.x = Math.sin(sign * safeAng) * rr;
            s.z = Math.cos(sign * safeAng) * rr;
          }
        }
      } else if (Math.hypot(s.x, s.z) > 1.25 || s.y < -0.5) {
        s.visible = false;
        s.settled = true;
        continue;
      }

      const floorY = s.halfThickM;
      if (s.y <= floorY) {
        s.y = floorY;
        if (Math.abs(s.vy) < 0.065 && s.isSettledKeeper) {
          s.vy = 0;
          s.vx *= 0.65;
          s.vz *= 0.65;
          s.angVx *= 0.4;
          s.angVy *= 0.4;
          s.angVz *= 0.4;
          s.rotX *= 0.55;
          s.rotZ *= 0.55;
          if (Math.hypot(s.vx, s.vz) < 0.018) {
            s.vx = 0;
            s.vz = 0;
            s.rotX = 0;
            s.rotZ = 0;
            s.settled = true;
          }
        } else {
          s.vy = -s.vy * GLACIAL_PHYSICS.shardFloorRestitution;
          s.vx *= GLACIAL_PHYSICS.shardFloorFriction;
          s.vz *= GLACIAL_PHYSICS.shardFloorFriction;
          s.angVx *= 0.72;
          s.angVy *= 0.72;
          s.angVz *= 0.72;
        }
      }
    }

    for (let i = 0; i < this.shards.length; i++) {
      for (let j = i + 1; j < this.shards.length; j++) {
        resolveShardPairCollision(this.shards[i], this.shards[j]);
      }
    }

    for (const d of this.dust) {
      d.vx -= d.vx * GLACIAL_PHYSICS.dustDragCoeff * h;
      d.vz -= d.vz * GLACIAL_PHYSICS.dustDragCoeff * h;
      d.vy += (-0.18 - d.vy * GLACIAL_PHYSICS.dustDragCoeff) * h;
      d.x += d.vx * h;
      d.y += d.vy * h;
      d.z += d.vz * h;
      if (d.y < 0.004) {
        d.y = 0.004;
        d.vy = Math.abs(d.vy) * 0.08;
      }
    }
  }
}
