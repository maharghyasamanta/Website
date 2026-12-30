/**
 * Pure SI fixed-timestep fracture/shatter simulation and timeline for
 * "Glacial Shatter" (zero Three.js imports so it runs directly under `node:test`).
 *
 * Physics guarantees (REALISM_RULES.md §2):
 * - Fixed timestep 1/120 s, clamped dt <= 0.05 s
 * - Deterministic seeded PRNG (mulberry32)
 * - Gravity 9.81 m/s^2 + quadratic aerodynamic drag
 * - Momentum-conserving shard-shard separation & restitution < 1
 * - Nothing bounces higher than its release height
 * - Settled shards remain flush on the slate table outside LABEL_SAFE_ZONE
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
  frostProgress: number; // 0..1 creeping from edges inward
  whiteoutOpacity: number; // 0..1 opaque frosted screen cover
  crackProgress: number; // 0..1 fracturing outward from can center
  crackPrecursor: number; // 0..1 subtle warm amber hairline glow before burst
  shellOpacity: number; // 0..1 frosted lathe shell hugging can
  shellBreak: number; // 0..1 shell cracking apart into flying shards
  dustOpacity: number; // 0..1 fine ice dust haze
  fogDensity: number; // 0..1 cold ambient fog density
  condensation: number; // 0..1 crisp condensation beads on revealed can
  uiReturnAlpha: number; // 0..1 UI chrome opacity (0 during whiteout, 1 settled)
  grainIntensity: number; // 0..1 edge-only grain (zeroed inside LABEL_SAFE_ZONE)
  accentCrackLight: number; // 0..1 warm amber crack practical leak
  motionBlurAmount: number; // 0..1 velocity-aligned smear on shatter peak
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
  /** Position in SI meters relative to tabletop origin (table top is y = 0). */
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
  /** Resting target position/orientation when reduced-motion or hero-skip settles immediately. */
  restX: number;
  restZ: number;
  restYaw: number;
  /** Cached outward azimuth on spawn for consistent frame exit direction. */
  launchAzimuthRad: number;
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

/** Deterministic mulberry32 PRNG. */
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

function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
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

/**
 * Resolve elastic-damped collision between two rigid ice shards so no shard
 * passes through another solid shard and kinetic energy strictly decreases.
 */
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

  // Positional separation weighted by inverse mass
  a.x -= nx * overlap * (invMa / invSum);
  a.y -= ny * overlap * (invMa / invSum);
  a.z -= nz * overlap * (invMa / invSum);
  b.x += nx * overlap * (invMb / invSum);
  b.y += ny * overlap * (invMb / invSum);
  b.z += nz * overlap * (invMb / invSum);

  // Relative velocity along contact normal
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const rvz = b.vz - a.vz;
  const vn = rvx * nx + rvy * ny + rvz * nz;
  if (vn > 0) return true; // already separating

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
 * Compute camera pose per beat (one clean camera move at a time,
 * locked on the can label focus plane at hero reveal & idle).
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

  // Quiet beat (0..1 s): poised hero framing with subtle push-in
  if (introTimeSec < GLACIAL_TIMING.frostStartSec) {
    const u = smoothstep(0, GLACIAL_TIMING.frostStartSec, introTimeSec);
    return {
      posX: 0,
      posY: 0.08 - u * 0.02,
      posZ: heroZ + 0.35 - u * 0.25,
      targetX: 0,
      targetY: heroTargetY,
      targetZ: 0,
      fovDeg: 35,
    };
  }

  // Frost creep & whiteout (1..4.2 s): gentle tightening anticipating the shatter
  if (introTimeSec < GLACIAL_TIMING.shatterStartSec) {
    const u = smoothstep(
      GLACIAL_TIMING.frostStartSec,
      GLACIAL_TIMING.shatterStartSec,
      introTimeSec
    );
    return {
      posX: 0,
      posY: 0.06,
      posZ: heroZ + 0.1 - u * 0.32,
      targetX: 0,
      targetY: heroTargetY,
      targetZ: 0,
      fovDeg: 35 - u * 1.2,
    };
  }

  // Shatter burst (4.2..6.0 s): crisp outward recoil settling smoothly
  if (introTimeSec < GLACIAL_TIMING.settleStartSec) {
    const u = (introTimeSec - GLACIAL_TIMING.shatterStartSec) /
      (GLACIAL_TIMING.settleStartSec - GLACIAL_TIMING.shatterStartSec);
    const punch = Math.sin(clamp01(u) * Math.PI) * Math.exp(-u * 1.8) * 0.28;
    const damp = easeOutCubic(u);
    return {
      posX: 0,
      posY: 0.06 - (1 - damp) * 0.03,
      posZ: heroZ - 0.22 + damp * 0.28 + punch * 0.45,
      targetX: 0,
      targetY: heroTargetY,
      targetZ: 0,
      fovDeg: 33.8 + damp * 1.2 + punch * 1.6,
    };
  }

  // Settle & hero reveal (6.0..9.0 s): calm lock onto label focus plane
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

  /**
   * Returns `true` if a fresh intro playback started; `false` if skipped straight
   * to hero (reduced motion or same apply token without force replay).
   */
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
        crackProgress: 0,
        crackPrecursor: 0,
        shellOpacity: 0,
        shellBreak: 1,
        dustOpacity: 0,
        fogDensity: 0.45 * f,
        condensation: f,
        uiReturnAlpha: 1,
        grainIntensity: 0.012 * f,
        accentCrackLight: 0,
        motionBlurAmount: 0,
        justTriggeredCrack: false,
        justTriggeredShatter: false,
        justTriggeredSettle: false,
      };
    }

    if (!inIntro) {
      // Settled hero / outro idle loop (9.0 s+): never re-triggers whiteout.
      return {
        phase: 'hero',
        inIntro: false,
        introTimeSec: GLACIAL_TIMING.introTotalSec,
        frostProgress: 0,
        whiteoutOpacity: 0,
        crackProgress: 1,
        crackPrecursor: 0,
        shellOpacity: 0,
        shellBreak: 1,
        dustOpacity: 0.14,
        fogDensity: 0.48,
        condensation: 1,
        uiReturnAlpha: 1,
        grainIntensity: 0.014,
        accentCrackLight: 0.22,
        motionBlurAmount: 0,
        justTriggeredCrack: false,
        justTriggeredShatter: false,
        justTriggeredSettle: false,
      };
    }

    // 1. Frost creep (accelerates inward from all 4 screen edges during 1.0–3.0 s)
    let frostProgress = 0;
    if (t >= GLACIAL_TIMING.frostStartSec && t < GLACIAL_TIMING.frostEndSec) {
      frostProgress = easeInCubic(
        (t - GLACIAL_TIMING.frostStartSec) /
          (GLACIAL_TIMING.frostEndSec - GLACIAL_TIMING.frostStartSec)
      );
    } else if (t >= GLACIAL_TIMING.frostEndSec && t < GLACIAL_TIMING.shatterStartSec) {
      frostProgress = 1;
    } else if (t >= GLACIAL_TIMING.shatterStartSec && t < GLACIAL_LAYER_TIMES.shatterOverlayClearSec) {
      frostProgress =
        1 -
        easeOutCubic(
          (t - GLACIAL_TIMING.shatterStartSec) /
            (GLACIAL_LAYER_TIMES.shatterOverlayClearSec - GLACIAL_TIMING.shatterStartSec)
        );
    }

    // 2. Full opaque whiteout (held breath 3.0–4.2 s, fractures open 4.2–5.55 s)
    let whiteoutOpacity = 0;
    if (t >= 2.25 && t < GLACIAL_TIMING.whiteoutStartSec) {
      whiteoutOpacity = easeInCubic((t - 2.25) / (GLACIAL_TIMING.whiteoutStartSec - 2.25));
    } else if (
      t >= GLACIAL_TIMING.whiteoutStartSec &&
      t < GLACIAL_TIMING.whiteoutEndSec
    ) {
      whiteoutOpacity = 1;
    } else if (
      t >= GLACIAL_TIMING.whiteoutEndSec &&
      t < GLACIAL_LAYER_TIMES.shatterOverlayClearSec
    ) {
      whiteoutOpacity =
        1 -
        easeOutCubic(
          (t - GLACIAL_TIMING.whiteoutEndSec) /
            (GLACIAL_LAYER_TIMES.shatterOverlayClearSec - GLACIAL_TIMING.whiteoutEndSec)
        );
    }

    // 3. Fracture crack precursor (subtle warm hairline 3.88–4.2 s) & outward shatter (4.2–6.0 s)
    const crackPrecursor =
      t >= GLACIAL_LAYER_TIMES.crackPrecursorStartSec && t < GLACIAL_TIMING.shatterStartSec
        ? smoothstep(
            GLACIAL_LAYER_TIMES.crackPrecursorStartSec,
            GLACIAL_LAYER_TIMES.crackPrecursorEndSec,
            t
          )
        : t >= GLACIAL_TIMING.shatterStartSec && t < 4.55
          ? 1 - smoothstep(4.2, 4.55, t)
          : 0;

    const crackProgress =
      t < GLACIAL_TIMING.shatterStartSec
        ? 0
        : clamp01(
            (t - GLACIAL_TIMING.shatterStartSec) /
              (GLACIAL_LAYER_TIMES.shatterOverlayClearSec - GLACIAL_TIMING.shatterStartSec)
          );

    // 4. Translucent lathe ice shell wrapping the can
    let shellOpacity = 0;
    if (t >= GLACIAL_LAYER_TIMES.shellWrapStartSec && t < GLACIAL_TIMING.whiteoutEndSec) {
      shellOpacity = smoothstep(
        GLACIAL_LAYER_TIMES.shellWrapStartSec,
        GLACIAL_LAYER_TIMES.shellWrapEndSec,
        t
      );
    } else if (t >= GLACIAL_TIMING.whiteoutEndSec && t < 4.48) {
      shellOpacity = 1 - smoothstep(4.2, 4.48, t);
    }

    const shellBreak =
      t < GLACIAL_TIMING.shatterStartSec
        ? 0
        : easeOutCubic(clamp01((t - GLACIAL_TIMING.shatterStartSec) / 0.52));

    // 5. Ice dust & cold fog
    let dustOpacity = 0;
    if (t >= GLACIAL_TIMING.shatterStartSec && t < GLACIAL_LAYER_TIMES.dustFadeStartSec) {
      dustOpacity = 0.85 * smoothstep(4.2, 4.42, t);
    } else if (t >= GLACIAL_LAYER_TIMES.dustFadeStartSec) {
      dustOpacity =
        0.85 -
        0.71 *
          smoothstep(GLACIAL_LAYER_TIMES.dustFadeStartSec, GLACIAL_LAYER_TIMES.dustFadeEndSec, t);
    }

    let fogDensity = 0.48;
    if (t < GLACIAL_LAYER_TIMES.mistCurlInFullSec) {
      fogDensity =
        0.18 +
        0.48 *
          smoothstep(GLACIAL_LAYER_TIMES.mistCurlInStartSec, GLACIAL_LAYER_TIMES.mistCurlInFullSec, t);
    } else if (t < GLACIAL_TIMING.shatterStartSec) {
      fogDensity = 0.66 + 0.25 * smoothstep(1.15, 3.0, t);
    } else if (t < GLACIAL_TIMING.heroStartSec) {
      fogDensity = 0.91 - 0.43 * smoothstep(4.2, GLACIAL_TIMING.heroStartSec, t);
    }

    // 6. Condensation beads forming on the now-revealed can (6.0–7.5 s)
    const condensation = smoothstep(
      GLACIAL_LAYER_TIMES.condensationStartSec,
      GLACIAL_LAYER_TIMES.condensationFullSec,
      t
    );

    // 7. Full-screen UI chrome hides cleanly during freeze/whiteout/burst & returns in Settle
    let uiReturnAlpha = 1;
    if (t >= 0.4 && t < GLACIAL_TIMING.frostStartSec) {
      uiReturnAlpha = 1 - smoothstep(0.4, GLACIAL_TIMING.frostStartSec, t) * 0.45;
    } else if (t >= GLACIAL_TIMING.frostStartSec && t < 2.35) {
      uiReturnAlpha = 0.55 * (1 - smoothstep(GLACIAL_TIMING.frostStartSec, 2.35, t));
    } else if (t >= 2.35 && t < GLACIAL_LAYER_TIMES.uiReturnStartSec) {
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
    } else if (t >= GLACIAL_LAYER_TIMES.uiReturnEndSec) {
      uiReturnAlpha = 1;
    }

    // 8. Warm amber crack practical light accent
    const accentCrackLight = Math.max(
      0.22,
      crackPrecursor * 0.95 +
        (t >= GLACIAL_TIMING.shatterStartSec && t < 5.35
          ? 0.85 * (1 - smoothstep(4.2, 5.35, t))
          : 0)
    );

    // 9. Velocity-aligned motion blur peak during active shard burst
    const motionBlurAmount =
      t >= GLACIAL_TIMING.shatterStartSec && t < 5.25
        ? Math.sin(clamp01((t - 4.2) / 1.05) * Math.PI) * 0.85
        : 0;

    return {
      phase: this.phase,
      inIntro,
      introTimeSec: t,
      frostProgress,
      whiteoutOpacity,
      crackProgress,
      crackPrecursor,
      shellOpacity,
      shellBreak,
      dustOpacity,
      fogDensity,
      condensation,
      uiReturnAlpha,
      grainIntensity: 0.014,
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

    // Settled keeper shards distributed strictly outside front LABEL_SAFE_ZONE corridor
    // on both left and right flanks so hero framing stays balanced & unobstructed.
    for (let i = 0; i < totalShards; i++) {
      const isKeeper = i < keeperCount;
      const side = i % 2 === 0 ? -1 : 1;
      let azimuthRad: number;
      if (isKeeper) {
        // Place behind or flanks outside +-55 deg front corridor (66..148 deg)
        const rank = Math.floor(i / 2) / Math.max(1, Math.ceil(keeperCount / 2));
        const absAz = 1.18 + rank * 1.18 + (this.rng() - 0.5) * 0.16;
        azimuthRad = side * absAz;
      } else {
        // Full 360-degree explosive burst ring around the can
        azimuthRad = (i / Math.max(1, totalShards - keeperCount)) * Math.PI * 2 +
          (this.rng() - 0.5) * 0.28;
      }

      const scaleX = isKeeper ? 0.58 + this.rng() * 0.48 : 0.72 + this.rng() * 0.85;
      const scaleY = isKeeper ? 0.42 + this.rng() * 0.34 : 0.6 + this.rng() * 0.75;
      const scaleZ = 0.28 + this.rng() * 0.28;

      const baseRadiusM = 0.015;
      const radiusM = baseRadiusM * Math.max(scaleX, scaleY) * 0.65;
      const halfThickM = 0.004 * scaleZ;
      const volumeM3 = (4 / 3) * Math.PI * radiusM * radiusM * halfThickM;
      const massKg = Math.max(0.002, volumeM3 * GLACIAL_PHYSICS.iceDensityKgM3);

      const startR = GLACIAL_PHYSICS.canRadiusM + radiusM + 0.008 + this.rng() * 0.018;
      const startY =
        0.025 + this.rng() * (GLACIAL_PHYSICS.canHalfHeightM * 1.65);

      const restR =
        GLACIAL_PHYSICS.canRadiusM + radiusM + 0.024 + (i % 3) * 0.024 + this.rng() * 0.016;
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
      });
    }

    // Separate resting keeper targets so no two settled shards overlap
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

    // Fine ice dust & occasional subtle frost-crackle sparkle motes
    for (let i = 0; i < this.spec.dustCount; i++) {
      const ang = this.rng() * Math.PI * 2;
      const r = 0.03 + this.rng() * 0.16;
      const isAmbientSparkle = i % 5 === 0;
      this.dust.push({
        id: i,
        x: Math.sin(ang) * r,
        y: 0.01 + this.rng() * 0.14,
        z: Math.cos(ang) * r,
        vx: 0,
        vy: 0,
        vz: 0,
        size: isAmbientSparkle ? 0.018 + this.rng() * 0.016 : 0.01 + this.rng() * 0.018,
        phase: this.rng() * Math.PI * 2,
        alpha: 0.35 + this.rng() * 0.55,
        isAmbientSparkle,
      });
    }

    // Low curling cold fog wisps drifting strictly behind & around the base of the can
    for (let i = 0; i < this.spec.mistCount; i++) {
      const u = i / Math.max(1, this.spec.mistCount);
      this.mist.push({
        id: i,
        baseX: (u - 0.5) * 4.6 + (this.rng() - 0.5) * 0.45,
        baseY: -0.95 + this.rng() * 0.52,
        baseZ: -0.95 - this.rng() * 1.45,
        scale: 1.45 + this.rng() * 1.35,
        speedHz: 0.08 + this.rng() * 0.1, // well under 3 Hz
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
        // Modest controlled outward hop so keeper shards land cleanly beside the can
        const speedHoriz = 0.24 + s.seed * 0.14;
        s.vx = ax * speedHoriz;
        s.vz = az * speedHoriz;
        s.vy = 0.12 + s.seed * 0.22;
        s.angVx = (s.seed - 0.5) * 8.5;
        s.angVy = (s.seed - 0.5) * 7.2;
        s.angVz = (s.seed - 0.5) * 8.0;
      } else {
        // High-energy ballistic outward shards flying cleanly off-screen
        const speedHoriz = 1.15 + s.seed * 1.35;
        s.vx = ax * speedHoriz;
        s.vz = az * speedHoriz + (s.z > 0 ? 0.45 : -0.35);
        s.vy = 0.35 + s.seed * 0.85;
        s.angVx = (s.seed - 0.5) * 18.0;
        s.angVy = (0.5 - s.seed) * 16.0;
        s.angVz = (s.seed - 0.5) * 19.0;
      }
      s.releaseYM = s.y;
      s.maxHeightReachedM = s.y;
    }

    for (const d of this.dust) {
      const ang = Math.atan2(d.x, d.z);
      const spd = 0.22 + (d.phase / (Math.PI * 2)) * 0.58;
      d.vx = Math.sin(ang) * spd;
      d.vz = Math.cos(ang) * spd;
      d.vy = 0.08 + (d.phase / (Math.PI * 2)) * 0.24;
    }
  }

  /** Land keeper shards flush on slate table immediately (for reduced motion or Skip). */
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
  }

  private stepFixed(h: number): void {
    const g = GLACIAL_PHYSICS.gravityMps2;

    // 1. Integrate shards with SI gravity, quadratic drag, can clearance & floor bounce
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

      if (s.y > s.maxHeightReachedM) {
        s.maxHeightReachedM = s.y;
      }

      // Non-penetration against the cylindrical can body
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

      // For keeper shards, gently keep within visible tabletop flanks outside front label corridor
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
        // Keep front label corridor clear (+Z inside +-55 deg)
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
        // Non-keeper ballistic shard cleanly exited frame
        s.visible = false;
        s.settled = true;
        continue;
      }

      // Floor collision & energy-losing bounce (y = 0 is flush table top)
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

    // 2. Pairwise shard-shard non-penetration & momentum exchange
    for (let i = 0; i < this.shards.length; i++) {
      for (let j = i + 1; j < this.shards.length; j++) {
        resolveShardPairCollision(this.shards[i], this.shards[j]);
      }
    }

    // 3. Light ice dust particles drift slowly downward with heavy air drag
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
