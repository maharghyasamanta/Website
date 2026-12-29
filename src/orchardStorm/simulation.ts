/**
 * Deterministic SI physics engine, 9-shot intro + hero-loop + 20s idle sunset
 * state machine, and refresh-rate quality governor for "Orchard Storm".
 *
 * ZERO Three.js imports so node:test runs directly via tsx.
 */

import {
  ORCHARD_CAN_HEIGHT_M,
  ORCHARD_CAN_RADIUS_M,
  ORCHARD_GOLDEN_ANGLE_RAD,
  ORCHARD_ORANGE_MASS_KG,
  ORCHARD_ORANGE_RADIUS_M,
  ORCHARD_PHYSICS,
  ORCHARD_TABLE_TOP_Y_M,
  ORCHARD_TIER_ORDER,
  ORCHARD_TIER_SPECS,
  ORCHARD_TIMING,
  ORCHARD_UNITS_PER_METER,
  type OrchardQualityTier,
  type OrchardTierSpec,
} from './config';

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG (mulberry32)
// ---------------------------------------------------------------------------
export function createOrchardRng(seed: number = 9417): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// ---------------------------------------------------------------------------
// Camera & Match-Cut Continuity Math
// ---------------------------------------------------------------------------
export interface OrchardCameraPose {
  readonly posX: number;
  readonly posY: number;
  readonly posZ: number;
  readonly lookX: number;
  readonly lookY: number;
  readonly lookZ: number;
  readonly fovDeg: number;
}

/**
 * Product stage camera matching SodaSceneCanvas default portrait/landscape
 * distance so the handoff at t = 10.0 s has zero jump.
 */
export function computeProductStageCamera(baseCamZScene: number): OrchardCameraPose {
  return {
    posX: 0,
    posY: 0.015, // slight hero elevation in scene units
    posZ: baseCamZScene,
    lookX: 0,
    lookY: 0.01,
    lookZ: 0,
    fovDeg: 35,
  };
}

/**
 * Exact continuous Shot 1..9 camera curve.
 * - Shot 1 (0.0-1.8): slow push-in along sunlit orchard rows
 * - Shot 2 (1.8-2.5): close on branch orange (upper-left sun), steady subtle pan tracking initial drop
 * - Shot 3+ (2.5-10.0): product stage camera cleanly locked for match cut -> storm -> splash -> hero
 */
export function evaluateOrchardCameraPose(
  introTimeSec: number,
  inIntro: boolean,
  baseCamZScene: number
): OrchardCameraPose {
  const stage = computeProductStageCamera(baseCamZScene);
  if (!inIntro || introTimeSec >= ORCHARD_TIMING.shot2EndSec) {
    return stage;
  }
  if (introTimeSec < ORCHARD_TIMING.shot1EndSec) {
    const p = introTimeSec / ORCHARD_TIMING.shot1EndSec;
    const ease = smoothstep(0, 1, p);
    return {
      posX: lerp(-0.45, -0.05, ease),
      posY: lerp(0.85, 0.52, ease),
      posZ: lerp(8.6, 5.2, ease),
      lookX: lerp(0.15, 0.02, ease),
      lookY: lerp(0.45, 0.32, ease),
      lookZ: -6.0,
      fovDeg: 40,
    };
  }
  // Shot 2 (1.8-2.5): close macro on hanging branch orange in orchard world
  const p2 = clamp01((introTimeSec - ORCHARD_TIMING.shot1EndSec) / (ORCHARD_TIMING.shot2EndSec - ORCHARD_TIMING.shot1EndSec));
  return {
    posX: -0.06 + p2 * 0.02,
    posY: 0.42 - p2 * 0.04,
    posZ: 2.35 - p2 * 0.08,
    lookX: 0,
    lookY: 0.36 - smoothstep(ORCHARD_TIMING.stemSnapSec, ORCHARD_TIMING.shot2EndSec, introTimeSec) * 0.14,
    lookZ: 0,
    fovDeg: 34,
  };
}

/**
 * Project a world point under a simplified symmetric perspective camera to NDC [-1, 1]
 * to verify exact match-cut screen-position & velocity continuity at t = 2.5 s.
 */
export function projectPointToScreenNdc(
  worldX: number,
  worldY: number,
  worldZ: number,
  cam: OrchardCameraPose,
  aspect: number
): { ndcX: number; ndcY: number; depth: number } {
  // Build camera basis (forward, right, up)
  let fx = cam.lookX - cam.posX;
  let fy = cam.lookY - cam.posY;
  let fz = cam.lookZ - cam.posZ;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen;
  fy /= fLen;
  fz /= fLen;

  // right = normalize(forward x worldUp(0,1,0)) = (-fz, 0, fx)
  let rx = -fz;
  let ry = 0;
  let rz = fx;
  const rLen = Math.hypot(rx, rz) || 1;
  rx /= rLen;
  rz /= rLen;

  // up = cross(right, forward)
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  const dx = worldX - cam.posX;
  const dy = worldY - cam.posY;
  const dz = worldZ - cam.posZ;

  const camX = dx * rx + dy * ry + dz * rz;
  const camY = dx * ux + dy * uy + dz * uz;
  const camZ = dx * fx + dy * fy + dz * fz;

  const tanHalfFov = Math.tan(((cam.fovDeg * Math.PI) / 180) * 0.5);
  const safeZ = Math.max(0.05, camZ);
  return {
    ndcX: camX / (safeZ * tanHalfFov * Math.max(0.3, aspect)),
    ndcY: camY / (safeZ * tanHalfFov),
    depth: camZ,
  };
}

/** Inverse projection helper: convert NDC screen coordinate + depth into Shot 3 world coordinates. */
export function unprojectScreenNdcToWorld(
  ndcX: number,
  ndcY: number,
  depth: number,
  cam: OrchardCameraPose,
  aspect: number
): { x: number; y: number; z: number } {
  let fx = cam.lookX - cam.posX;
  let fy = cam.lookY - cam.posY;
  let fz = cam.lookZ - cam.posZ;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen;
  fy /= fLen;
  fz /= fLen;

  let rx = -fz;
  let rz = fx;
  const rLen = Math.hypot(rx, rz) || 1;
  rx /= rLen;
  rz /= rLen;
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;

  const tanHalfFov = Math.tan(((cam.fovDeg * Math.PI) / 180) * 0.5);
  const camX = ndcX * depth * tanHalfFov * Math.max(0.3, aspect);
  const camY = ndcY * depth * tanHalfFov;

  return {
    x: cam.posX + rx * camX + ux * camY + fx * depth,
    y: cam.posY + uy * camY + fy * depth,
    z: cam.posZ + rz * camX + uz * camY + fz * depth,
  };
}

// ---------------------------------------------------------------------------
// Timeline State Machine
// ---------------------------------------------------------------------------
export type OrchardPhase =
  | 'wide_orchard'
  | 'close_branch'
  | 'gust'
  | 'ring'
  | 'column'
  | 'splash'
  | 'hero_reveal'
  | 'settle'
  | 'hero'
  | 'sunset_outro'
  | 'waking'
  | 'exiting'
  | 'disposed';

export interface OrchardTimelineSnapshot {
  readonly phase: OrchardPhase;
  readonly introTimeSec: number;
  readonly inIntro: boolean;
  readonly isFullScreenAboveUI: boolean;
  readonly uiReturnAlpha: number;
  readonly canVisible: boolean;
  readonly canTurnAngleRad: number;
  readonly tabOpenProgress: number;
  readonly orchardWorldVisible: boolean;
  readonly closeBranchVisible: boolean;
  readonly productStageVisible: boolean;
  readonly splashPeakCover: number;
  readonly sunsetWeight: number;
  readonly sunsetTextAlpha: number;
  readonly exitAlpha: number;
  readonly idleSec: number;
  readonly justSnappedStem: boolean;
  readonly justTriggeredGust: boolean;
  readonly justTriggeredSplash: boolean;
  readonly justTriggeredTabClick: boolean;
}

export class OrchardTimeline {
  private introTimeSec = 0;
  private inIntro = true;
  private idleSec = 0;
  private sunsetWeight = 0;
  private exitAlpha = 1;
  private exiting = false;
  private disposed = false;
  private wakeActive = false;
  private wakeElapsed = 0;
  private wakeStartSunset = 0;
  private reducedMotion: boolean;

  private firedStemSnap = false;
  private firedGust = false;
  private firedSplash = false;
  private firedTabClick = false;
  private hasPlayedThisApply = false;
  private lastApplyToken = -1;

  constructor(options: { reducedMotion?: boolean } = {}) {
    this.reducedMotion = Boolean(options.reducedMotion);
    if (this.reducedMotion) {
      this.jumpToSettledHero();
    }
  }

  private jumpToSettledHero(): void {
    this.inIntro = false;
    this.introTimeSec = ORCHARD_TIMING.introTotalSec;
    this.firedStemSnap = true;
    this.firedGust = true;
    this.firedSplash = true;
    this.firedTabClick = true;
    this.hasPlayedThisApply = true;
  }

  activate(applyToken: number, replayForce: boolean = false): boolean {
    this.exiting = false;
    this.disposed = false;
    this.exitAlpha = 1;
    this.idleSec = 0;
    this.sunsetWeight = 0;
    this.wakeActive = false;

    const isNewApply = applyToken !== this.lastApplyToken;
    this.lastApplyToken = applyToken;

    if (this.reducedMotion) {
      this.jumpToSettledHero();
      return false;
    }

    // Play once per apply unless explicit Replay requested
    if (!replayForce && !isNewApply && this.hasPlayedThisApply) {
      return false;
    }

    this.hasPlayedThisApply = true;
    this.inIntro = true;
    this.introTimeSec = 0;
    this.firedStemSnap = false;
    this.firedGust = false;
    this.firedSplash = false;
    this.firedTabClick = false;
    return true;
  }

  setReducedMotion(reduce: boolean): void {
    this.reducedMotion = reduce;
    if (reduce && !this.exiting && !this.disposed) {
      this.jumpToSettledHero();
      this.sunsetWeight = 0;
    }
  }

  skipIntro(): boolean {
    if (!this.inIntro) return false;
    this.jumpToSettledHero();
    this.idleSec = 0;
    return true;
  }

  recordInput(skipIntroIfActive: boolean = false): { skipped: boolean; woke: boolean } {
    this.idleSec = 0;
    if (this.reducedMotion || this.exiting || this.disposed) {
      return { skipped: false, woke: false };
    }
    if (this.inIntro && skipIntroIfActive) {
      return { skipped: this.skipIntro(), woke: false };
    }
    if (this.sunsetWeight > 0.02 && !this.wakeActive) {
      this.wakeActive = true;
      this.wakeElapsed = 0;
      this.wakeStartSunset = this.sunsetWeight;
      return { skipped: false, woke: true };
    }
    return { skipped: false, woke: false };
  }

  beginExit(): void {
    if (this.disposed || this.exiting) return;
    this.exiting = true;
  }

  isIntroActive(): boolean {
    return this.inIntro;
  }

  isExiting(): boolean {
    return this.exiting;
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  seekForTest(timeSec: number): void {
    this.inIntro = timeSec < ORCHARD_TIMING.introTotalSec;
    this.introTimeSec = Math.max(0, Math.min(ORCHARD_TIMING.introTotalSec, timeSec));
    this.firedStemSnap = timeSec >= ORCHARD_TIMING.stemSnapSec;
    this.firedGust = timeSec >= ORCHARD_TIMING.shot2EndSec;
    this.firedSplash = timeSec >= ORCHARD_TIMING.shot6EndSec;
    this.firedTabClick = timeSec >= ORCHARD_TIMING.tabClickSec;
  }

  step(dtSec: number): OrchardTimelineSnapshot {
    const dt = Math.max(0, Math.min(0.1, Number.isFinite(dtSec) ? dtSec : 0));
    let justSnappedStem = false;
    let justTriggeredGust = false;
    let justTriggeredSplash = false;
    let justTriggeredTabClick = false;

    if (this.exiting) {
      this.exitAlpha = Math.max(0, this.exitAlpha - dt / ORCHARD_TIMING.exitFadeSec);
      if (this.exitAlpha <= 1e-4) {
        this.exitAlpha = 0;
        this.exiting = false;
        this.disposed = true;
      }
      return this.buildSnapshot(false, false, false, false);
    }

    if (this.disposed) {
      return this.buildSnapshot(false, false, false, false);
    }

    if (this.inIntro) {
      this.introTimeSec += dt;
      if (!this.firedStemSnap && this.introTimeSec >= ORCHARD_TIMING.stemSnapSec) {
        this.firedStemSnap = true;
        justSnappedStem = true;
      }
      if (!this.firedGust && this.introTimeSec >= ORCHARD_TIMING.shot2EndSec) {
        this.firedGust = true;
        justTriggeredGust = true;
      }
      if (!this.firedSplash && this.introTimeSec >= ORCHARD_TIMING.shot6EndSec) {
        this.firedSplash = true;
        justTriggeredSplash = true;
      }
      if (!this.firedTabClick && this.introTimeSec >= ORCHARD_TIMING.tabClickSec) {
        this.firedTabClick = true;
        justTriggeredTabClick = true;
      }
      if (this.introTimeSec >= ORCHARD_TIMING.introTotalSec) {
        this.introTimeSec = ORCHARD_TIMING.introTotalSec;
        this.inIntro = false;
        this.idleSec = 0;
      }
    } else if (!this.reducedMotion) {
      this.idleSec += dt;
      if (this.wakeActive) {
        this.wakeElapsed += dt;
        const p = clamp01(this.wakeElapsed / ORCHARD_TIMING.wakeDaylightSec);
        this.sunsetWeight = lerp(this.wakeStartSunset, 0, smoothstep(0, 1, p));
        if (p >= 1) {
          this.sunsetWeight = 0;
          this.wakeActive = false;
        }
      } else if (this.idleSec >= ORCHARD_TIMING.idleBeforeSunsetSec) {
        const over = this.idleSec - ORCHARD_TIMING.idleBeforeSunsetSec;
        this.sunsetWeight = smoothstep(0, ORCHARD_TIMING.sunsetFadeSec, over);
      }
    }

    return this.buildSnapshot(
      justSnappedStem,
      justTriggeredGust,
      justTriggeredSplash,
      justTriggeredTabClick
    );
  }

  getSnapshot(): OrchardTimelineSnapshot {
    return this.buildSnapshot(false, false, false, false);
  }

  private resolvePhase(): OrchardPhase {
    if (this.disposed) return 'disposed';
    if (this.exiting) return 'exiting';
    if (this.inIntro) {
      const t = this.introTimeSec;
      if (t < ORCHARD_TIMING.shot1EndSec) return 'wide_orchard';
      if (t < ORCHARD_TIMING.shot2EndSec) return 'close_branch';
      if (t < ORCHARD_TIMING.shot4EndSec) return 'gust';
      if (t < ORCHARD_TIMING.shot5EndSec) return 'ring';
      if (t < ORCHARD_TIMING.shot6EndSec) return 'column';
      if (t < ORCHARD_TIMING.shot7EndSec) return 'splash';
      if (t < ORCHARD_TIMING.shot8EndSec) return 'hero_reveal';
      return 'settle';
    }
    if (this.wakeActive) return 'waking';
    if (this.sunsetWeight > 0.01) return 'sunset_outro';
    return 'hero';
  }

  private buildSnapshot(
    justSnappedStem: boolean,
    justTriggeredGust: boolean,
    justTriggeredSplash: boolean,
    justTriggeredTabClick: boolean
  ): OrchardTimelineSnapshot {
    const t = this.introTimeSec;
    const phase = this.resolvePhase();

    // Can appears inside peak splash cover (t >= 6.46s) and remains visible afterward
    const canVisible = !this.inIntro || t >= ORCHARD_TIMING.canSwapSec;

    // Can turns out of the splash (6.46 -> 7.40 s) then rests on a quiet beat
    const turnFrac = smoothstep(ORCHARD_TIMING.canSwapSec, 7.38, t);
    const canTurnAngleRad = (1 - turnFrac) * Math.PI * 1.15;

    // Pull tab clicks crisp at tabClickSec (7.72 s): quick pop lift and slight seated open angle
    const tabSince = t - ORCHARD_TIMING.tabClickSec;
    const tabOpenProgress =
      !this.inIntro
        ? 0.62
        : tabSince <= 0
        ? 0
        : tabSince < 0.14
        ? smoothstep(0, 0.14, tabSince) * 1.0
        : lerp(1.0, 0.62, smoothstep(0.14, 0.34, tabSince));

    // Peak splash cover bell curve centered on canSwapSec so swap is completely hidden
    const splashElapsed = t - ORCHARD_TIMING.shot6EndSec;
    const splashDur = ORCHARD_TIMING.shot7EndSec - ORCHARD_TIMING.shot6EndSec;
    const splashPeakCover =
      !this.inIntro || splashElapsed < 0 || splashElapsed > splashDur
        ? 0
        : Math.sin(clamp01(splashElapsed / splashDur) * Math.PI);

    const uiReturnAlpha = this.inIntro
      ? smoothstep(ORCHARD_TIMING.uiReturnStartSec, ORCHARD_TIMING.uiReturnEndSec, t)
      : 1;

    const sunsetTextAlpha = smoothstep(0.55, 0.96, this.sunsetWeight);

    return {
      phase,
      introTimeSec: t,
      inIntro: this.inIntro,
      isFullScreenAboveUI: this.inIntro && t < ORCHARD_TIMING.shot8EndSec,
      uiReturnAlpha,
      canVisible,
      canTurnAngleRad,
      tabOpenProgress,
      orchardWorldVisible: this.inIntro && t < ORCHARD_TIMING.shot2EndSec,
      closeBranchVisible:
        this.inIntro && t >= ORCHARD_TIMING.shot1EndSec && t < ORCHARD_TIMING.shot2EndSec,
      productStageVisible: !this.inIntro || t >= ORCHARD_TIMING.shot2EndSec,
      splashPeakCover,
      sunsetWeight: this.sunsetWeight,
      sunsetTextAlpha,
      exitAlpha: this.exitAlpha,
      idleSec: this.idleSec,
      justSnappedStem,
      justTriggeredGust,
      justTriggeredSplash,
      justTriggeredTabClick,
    };
  }
}

// ---------------------------------------------------------------------------
// SI Particle & Orbit Entities
// ---------------------------------------------------------------------------
export interface StormOrangeState {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  angVelX: number;
  angVelY: number;
  scale: number;
  visible: boolean;
  /** Role: 'match_hero' | 'storm' | 'settle' */
  role: 'match_hero' | 'storm' | 'settle';
  /** Choreography targets */
  orbitBaseR: number;
  orbitBaseTheta: number;
  orbitY: number;
  columnRadiusOffset: number;
  columnY: number;
  settleAngle: number;
  settleDist: number;
  maxDropHeight: number;
  settled: boolean;
}

export interface StormLeafState {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  areaM2: number;
  massKg: number;
  tintMix: number;
  scale: number;
  visible: boolean;
  isSettler: boolean;
  settled: boolean;
  loopDrifting: boolean;
}

export interface OrangeSegmentState {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  visible: boolean;
  settled: boolean;
}

export interface SplashDropState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radiusM: number;
  lifeSec: number;
  maxLifeSec: number;
}

export interface SplashSheetState {
  active: boolean;
  angleRad: number;
  tiltOutRad: number;
  reachM: number;
  heightM: number;
  spinOffset: number;
  scale: number;
  alpha: number;
}

export interface CondensationDropState {
  angle: number;
  yM: number;
  volumeMm3: number;
  radiusM: number;
  vyMps: number;
  active: boolean;
}

// ---------------------------------------------------------------------------
// Divergence-Free Wind + Gust + Curl Field + Aerodynamic Drag (SI units)
// ---------------------------------------------------------------------------
export function sampleWindVelocity(
  xM: number,
  yM: number,
  zM: number,
  timeSec: number,
  gustStrength: number
): { wx: number; wy: number; wz: number } {
  const baseSpeedX = 0.22 + gustStrength * 1.42;
  // Travelling left-to-right gust wave
  const wave = Math.exp(-Math.pow((xM - (-0.42 + (timeSec % 2.4) * 0.45)) / 0.24, 2));
  const gustX = gustStrength * wave * 0.95;

  // Divergence-free spatial curl eddies
  const kx = 5.4;
  const ky = 6.2;
  const kz = 4.9;
  const phi1 = Math.sin(xM * kx + timeSec * 2.1) * Math.cos(zM * kz - timeSec * 1.5);
  const phi2 = Math.cos(yM * ky + timeSec * 1.7) * Math.sin(xM * 4.1 + zM * 3.7);

  return {
    wx: baseSpeedX + gustX + phi2 * (0.14 + gustStrength * 0.35),
    wy: (0.04 + phi1 * 0.16) * (0.35 + gustStrength * 0.65),
    wz: Math.sin(xM * 3.6 + timeSec * 1.9) * (0.08 + gustStrength * 0.24),
  };
}

/** Exact SI quadratic aerodynamic drag force / mass = dv/dt. */
export function computeQuadraticDragAccel(
  vx: number,
  vy: number,
  vz: number,
  wx: number,
  wy: number,
  wz: number,
  dragCoeff: number,
  areaM2: number,
  massKg: number
): { ax: number; ay: number; az: number } {
  const rx = wx - vx;
  const ry = wy - vy;
  const rz = wz - vz;
  const relSpeed = Math.hypot(rx, ry, rz);
  if (relSpeed < 1e-6 || massKg <= 1e-7) return { ax: 0, ay: 0, az: 0 };
  const k = (0.5 * ORCHARD_PHYSICS.airDensityKgM3 * dragCoeff * areaM2 * relSpeed) / massKg;
  return {
    ax: k * rx,
    ay: k * ry,
    az: k * rz,
  };
}

/** Compute angular velocity omega = k / r^2 capped to prevent numerical blow-up. */
export function computeVortexOmega(radiusM: number): number {
  const safeR = Math.max(ORCHARD_PHYSICS.vortexMinR, radiusM);
  return Math.min(ORCHARD_PHYSICS.vortexMaxOmega, ORCHARD_PHYSICS.vortexK / (safeR * safeR));
}

// ---------------------------------------------------------------------------
// Complete Orchard Storm Simulation Engine
// ---------------------------------------------------------------------------
export class OrchardPhysicsSimulation {
  private spec: OrchardTierSpec;
  private rng: () => number;
  private accumulatorSec = 0;
  private simTimeSec = 0;

  /** Match-cut orange in Shot 2 (orchard branch world space). */
  branchOrangeWorld = { x: 0, y: 0.36, z: 0, vy: 0, vx: 0, vz: 0 };
  branchSnapProgress = 0;
  /** Captured exact screen-space exit coordinates at t = 2.5 s so Shot 3 matches pixel-for-pixel. */
  private matchCutCaptured = false;
  private matchCutScreenNdc = { ndcX: 0, ndcY: -0.05, depth: 2.25, vyScreen: -0.42 };

  oranges: StormOrangeState[] = [];
  leaves: StormLeafState[] = [];
  segments: OrangeSegmentState[] = [];
  splashDrops: SplashDropState[] = [];
  splashSheets: SplashSheetState[] = [];
  condensationDrops: CondensationDropState[] = [];

  private splashActive = false;
  private splashAgeSec = 0;
  private nextLoopLeafTimer = 2.4;

  constructor(spec: OrchardTierSpec = ORCHARD_TIER_SPECS.HIGH, seed: number = 9417) {
    this.spec = spec;
    this.rng = createOrchardRng(seed);
    this.rebuild(spec, seed);
  }

  rebuild(spec: OrchardTierSpec, seed: number = 9417): void {
    this.spec = spec;
    this.rng = createOrchardRng(seed);
    this.accumulatorSec = 0;
    this.simTimeSec = 0;
    this.matchCutCaptured = false;
    this.splashActive = false;
    this.splashAgeSec = 0;
    this.branchOrangeWorld = { x: 0, y: 0.36, z: 0, vy: 0, vx: 0, vz: 0 };
    this.branchSnapProgress = 0;

    // 1. Storm + Settle Oranges (4 well-spaced settled oranges: 2 left, 2 right)
    this.oranges = [];
    const totalOranges = spec.stormOrangeCount;
    const settleCount = 4;
    const settleAngles = [-1.24, 1.32, -1.96, 2.02];
    const settleDists = [0.086, 0.090, 0.102, 0.106];
    const settleScales = [0.96, 0.98, 0.90, 0.92];
    for (let i = 0; i < totalOranges; i++) {
      const isMatchHero = i === 0;
      const isSettler = i >= totalOranges - settleCount;
      const settleSlot = isSettler ? i - (totalOranges - settleCount) : 0;
      const heightFrac = (i + 0.5) / totalOranges;
      const settleRingAngle = isSettler
        ? settleAngles[settleSlot % settleAngles.length]
        : (i % 2 === 0 ? -1 : 1) * 1.35;
      const settleDist = isSettler
        ? settleDists[settleSlot % settleDists.length]
        : ORCHARD_CAN_RADIUS_M + ORCHARD_ORANGE_RADIUS_M + 0.032;

      // Place initial storm oranges upstream left (-X) so they blow rightwards with natural timing
      const staggerX = isMatchHero ? 0 : -0.26 - this.rng() * 0.42;
      const startY = isMatchHero ? 0.06 : 0.03 + this.rng() * 0.16;
      const startZ = isMatchHero ? 0.04 : (this.rng() - 0.5) * 0.24;

      this.oranges.push({
        id: i,
        x: staggerX,
        y: startY,
        z: startZ,
        vx: isMatchHero ? 0.06 : 0.42 + this.rng() * 0.38,
        vy: isMatchHero ? -0.14 : (this.rng() - 0.45) * 0.18,
        vz: (this.rng() - 0.5) * 0.08,
        rotX: this.rng() * Math.PI * 2,
        rotY: this.rng() * Math.PI * 2,
        rotZ: this.rng() * Math.PI * 2,
        angVelX: (this.rng() - 0.5) * 5.0,
        angVelY: (this.rng() - 0.5) * 5.0,
        scale: isMatchHero
          ? 1.0
          : isSettler
          ? settleScales[settleSlot % settleScales.length]
          : 0.85 + this.rng() * 0.3,
        visible: isMatchHero,
        role: isMatchHero ? 'match_hero' : isSettler ? 'settle' : 'storm',
        orbitBaseR: 0.082 + (i % 5) * 0.011,
        orbitBaseTheta: (i / Math.max(1, totalOranges)) * Math.PI * 2,
        orbitY: ORCHARD_CAN_HEIGHT_M * (0.14 + heightFrac * 0.78),
        columnRadiusOffset: (i % 3) * 0.004,
        columnY: ORCHARD_CAN_HEIGHT_M * (0.08 + heightFrac * 0.84),
        settleAngle: settleRingAngle,
        settleDist,
        maxDropHeight: 0.16 + this.rng() * 0.10,
        settled: false,
      });
    }

    // Override column spiral azimuth strictly with golden angle
    for (let i = 0; i < this.oranges.length; i++) {
      this.oranges[i].orbitBaseTheta = i * ORCHARD_GOLDEN_ANGLE_RAD;
    }

    // 2. Leaves (instanced, size/tint/angle varied)
    this.leaves = [];
    for (let i = 0; i < spec.leafCount; i++) {
      const isSettler = i < Math.min(8, Math.floor(spec.leafCount * 0.22));
      this.leaves.push({
        id: i,
        x: -0.25 - this.rng() * 0.55,
        y: 0.02 + this.rng() * 0.19,
        z: (this.rng() - 0.5) * 0.28,
        vx: 0.55 + this.rng() * 0.5,
        vy: (this.rng() - 0.4) * 0.22,
        vz: (this.rng() - 0.5) * 0.15,
        rotX: this.rng() * Math.PI * 2,
        rotY: this.rng() * Math.PI * 2,
        rotZ: this.rng() * Math.PI * 2,
        areaM2: 0.0014 + this.rng() * 0.0012,
        massKg: 0.00045 + this.rng() * 0.00035,
        tintMix: this.rng(),
        scale: 0.72 + this.rng() * 0.50,
        visible: true,
        isSettler,
        settled: false,
        loopDrifting: false,
      });
    }

    // 3. Orange slices (flat discs with white pith that drop beside the can in Shot 9)
    const sliceSlots: Array<[number, number]> = [
      [-1.18, 0.068],
      [1.20, 0.072],
      [-1.68, 0.088],
      [1.72, 0.092],
      [-2.35, 0.076],
    ];
    this.segments = [];
    for (let i = 0; i < spec.segmentCount; i++) {
      const slot = sliceSlots[i % sliceSlots.length];
      const angle = slot[0];
      const dist = slot[1] + Math.floor(i / sliceSlots.length) * 0.024;
      this.segments.push({
        id: i,
        x: Math.sin(angle) * dist,
        y: 0.18 + (i % 3) * 0.04,
        z: Math.cos(angle) * dist,
        vx: 0.02 * Math.sign(angle),
        vy: -0.14 - (i % 3) * 0.04,
        vz: 0,
        rotX: 0.35 + (i % 3) * 0.25,
        rotY: (i * 0.92) % (Math.PI * 2),
        rotZ: 0.22 * (i % 2 === 0 ? 1 : -1),
        scale: 0.86 + (i % 3) * 0.08,
        visible: false,
        settled: false,
      });
    }

    // 4. Ballistic Juice Splash Droplets + Radial Sheets
    this.splashDrops = [];
    for (let i = 0; i < spec.splashDropCount; i++) {
      this.splashDrops.push({
        active: false,
        x: 0,
        y: ORCHARD_CAN_HEIGHT_M * 0.5,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radiusM: 0.0022 + this.rng() * 0.0044,
        lifeSec: 0,
        maxLifeSec: 0.55 + this.rng() * 0.45,
      });
    }

    this.splashSheets = [];
    for (let i = 0; i < spec.splashSheetCount; i++) {
      this.splashSheets.push({
        active: false,
        angleRad: (i / spec.splashSheetCount) * Math.PI * 2 + (this.rng() - 0.5) * 0.2,
        tiltOutRad: 0.35 + this.rng() * 0.55,
        reachM: 0.045 + this.rng() * 0.035,
        heightM: 0.06 + this.rng() * 0.05,
        spinOffset: this.rng() * 0.4,
        scale: 0.85 + this.rng() * 0.35,
        alpha: 0,
      });
    }

    // 5. Real condensation drops on cold can surface
    this.condensationDrops = [];
    for (let i = 0; i < spec.condensationDropCount; i++) {
      const a = this.rng() * Math.PI * 2;
      const rMm = 0.45 + this.rng() * 0.95;
      this.condensationDrops.push({
        angle: a,
        yM: 0.014 + this.rng() * (ORCHARD_CAN_HEIGHT_M - 0.032),
        volumeMm3: (4 / 3) * Math.PI * rMm * rMm * rMm,
        radiusM: rMm * 0.001,
        vyMps: 0,
        active: true,
      });
    }
  }

  /** Capture exact screen coordinates at end of Shot 2 (t ~ 2.5 s) and hand to Shot 3 hero orange. */
  captureMatchCutFromShot2(
    shot2Cam: OrchardCameraPose,
    shot3Cam: OrchardCameraPose,
    aspect: number
  ): void {
    if (this.matchCutCaptured) return;
    this.matchCutCaptured = true;
    const proj = projectPointToScreenNdc(
      this.branchOrangeWorld.x,
      this.branchOrangeWorld.y,
      this.branchOrangeWorld.z,
      shot2Cam,
      aspect
    );
    const desiredDepthScene = Math.max(2.2, shot3Cam.posZ - 0.2);
    const placed = unprojectScreenNdcToWorld(
      proj.ndcX,
      proj.ndcY,
      desiredDepthScene,
      shot3Cam,
      aspect
    );
    this.matchCutScreenNdc = {
      ndcX: proj.ndcX,
      ndcY: proj.ndcY,
      depth: desiredDepthScene,
      vyScreen: this.branchOrangeWorld.vy / ORCHARD_UNITS_PER_METER,
    };

    const hero = this.oranges[0];
    if (hero) {
      hero.visible = true;
      hero.x = placed.x / ORCHARD_UNITS_PER_METER;
      hero.y = (placed.y - (-1.15)) / ORCHARD_UNITS_PER_METER; // relative to table top
      hero.z = placed.z / ORCHARD_UNITS_PER_METER;
      hero.vy = this.branchOrangeWorld.vy;
      hero.vx = 0.06;
      hero.vz = 0;
    }
  }

  triggerSplashBurst(): void {
    this.splashActive = true;
    this.splashAgeSec = 0;
    for (let i = 0; i < this.splashDrops.length; i++) {
      const d = this.splashDrops[i];
      const theta = this.rng() * Math.PI * 2;
      const elevation = 0.12 + this.rng() * 1.15;
      const speed = 0.58 + this.rng() * 1.25;
      d.active = true;
      d.x = Math.cos(theta) * (ORCHARD_CAN_RADIUS_M * 0.45);
      d.y = ORCHARD_CAN_HEIGHT_M * (0.28 + this.rng() * 0.55);
      d.z = Math.sin(theta) * (ORCHARD_CAN_RADIUS_M * 0.45);
      d.vx = Math.cos(theta) * Math.cos(elevation) * speed;
      d.vy = Math.sin(elevation) * speed + 0.32;
      d.vz = Math.sin(theta) * Math.cos(elevation) * speed;
      d.lifeSec = 0;
      d.maxLifeSec = 0.48 + this.rng() * 0.42;
    }
    for (let i = 0; i < this.splashSheets.length; i++) {
      const s = this.splashSheets[i];
      s.active = true;
      s.alpha = 1;
    }
  }

  /** Settle everything cleanly into final reduced-motion / post-skip resting hero composition. */
  settleImmediatelyForHero(): void {
    this.splashActive = false;
    for (const s of this.splashSheets) {
      s.active = false;
      s.alpha = 0;
    }
    for (const d of this.splashDrops) {
      d.active = false;
    }
    let settleSlot = 0;
    const settleScales = [0.96, 0.98, 0.90, 0.92];
    for (let i = 0; i < this.oranges.length; i++) {
      const o = this.oranges[i];
      if (o.role === 'settle') {
        o.visible = true;
        o.scale = settleScales[settleSlot % settleScales.length];
        settleSlot++;
        o.x = Math.sin(o.settleAngle) * o.settleDist;
        o.z = Math.cos(o.settleAngle) * o.settleDist;
        o.y = ORCHARD_TABLE_TOP_Y_M + ORCHARD_ORANGE_RADIUS_M * o.scale;
        o.vx = o.vy = o.vz = 0;
        o.rotX = 0.22 * settleSlot;
        o.rotY = o.settleAngle;
        o.rotZ = 0;
        o.settled = true;
      } else {
        o.visible = false;
      }
    }
    const maxVisibleSlices = Math.min(4, this.segments.length);
    const sliceSlots: Array<[number, number]> = [
      [-1.16, 0.068],
      [1.20, 0.070],
      [-2.28, 0.078],
      [2.32, 0.080],
    ];
    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segments[i];
      if (i >= maxVisibleSlices) {
        seg.visible = false;
        continue;
      }
      const slot = sliceSlots[i];
      seg.visible = true;
      seg.x = Math.sin(slot[0]) * slot[1];
      seg.z = Math.cos(slot[0]) * slot[1];
      // Exact half-thickness (0.0021 m) seats slice flush onto oak plank with zero float
      seg.y = ORCHARD_TABLE_TOP_Y_M + 0.0021 * seg.scale;
      seg.vx = seg.vy = seg.vz = 0;
      seg.rotX = 0;
      seg.rotY = (i * 0.92) % (Math.PI * 2);
      seg.rotZ = 0;
      seg.settled = true;
    }
    const leafAngles = [-1.42, 1.46, -1.86, 1.90, -2.56, 2.58, -1.04, 1.06];
    const leafDists = [0.128, 0.132, 0.146, 0.148, 0.106, 0.110, 0.108, 0.112];
    let leafSlot = 0;
    for (let i = 0; i < this.leaves.length; i++) {
      const l = this.leaves[i];
      if (l.isSettler) {
        const angle = leafAngles[leafSlot % leafAngles.length];
        const dist = leafDists[leafSlot % leafDists.length];
        leafSlot++;
        l.visible = true;
        l.x = Math.sin(angle) * dist;
        l.z = Math.cos(angle) * dist;
        l.y = ORCHARD_TABLE_TOP_Y_M + 0.0009;
        l.vx = l.vy = l.vz = 0;
        l.rotX = -Math.PI * 0.5;
        l.rotY = 0;
        l.rotZ = angle + (leafSlot % 2 === 0 ? 0.55 : -0.55);
        l.settled = true;
      } else {
        l.visible = false;
      }
    }
    this.resolveSettledProps();
  }

  /** Step simulation at fixed 1/120 s intervals cleanly. */
  advance(dtSec: number, snap: OrchardTimelineSnapshot): void {
    const dtClamped = Math.max(0, Math.min(0.05, Number.isFinite(dtSec) ? dtSec : 0));
    this.accumulatorSec += dtClamped;
    let steps = 0;
    while (
      this.accumulatorSec >= ORCHARD_PHYSICS.fixedDt &&
      steps < ORCHARD_PHYSICS.maxStepsPerFrame
    ) {
      this.stepFixed(ORCHARD_PHYSICS.fixedDt, snap);
      this.accumulatorSec -= ORCHARD_PHYSICS.fixedDt;
      steps++;
    }
  }

  private stepFixed(dt: number, snap: OrchardTimelineSnapshot): void {
    this.simTimeSec += dt;
    const t = snap.introTimeSec;

    // 1. Shot 2 Close Branch Fall
    if (snap.inIntro && t < ORCHARD_TIMING.shot2EndSec) {
      if (t < ORCHARD_TIMING.stemSnapSec) {
        // Gentle quiet sway on branch before stem snaps
        const sway = Math.sin(t * 2.1) * 0.008;
        this.branchOrangeWorld.x = sway;
        this.branchOrangeWorld.y = 0.36;
        this.branchOrangeWorld.vy = 0;
        this.branchSnapProgress = 0;
      } else {
        // Gravity fall (9.81 m/s^2 converted into Shot 2 orchard world units with quadratic drag)
        this.branchSnapProgress = smoothstep(
          ORCHARD_TIMING.stemSnapSec,
          ORCHARD_TIMING.stemSnapSec + 0.08,
          t
        );
        const area = Math.PI * ORCHARD_ORANGE_RADIUS_M * ORCHARD_ORANGE_RADIUS_M;
        const drag = computeQuadraticDragAccel(
          0,
          this.branchOrangeWorld.vy,
          0,
          0,
          0,
          0,
          ORCHARD_PHYSICS.dragCoeffOrange,
          area,
          ORCHARD_ORANGE_MASS_KG
        );
        this.branchOrangeWorld.vy += (-ORCHARD_PHYSICS.gravityMps2 + drag.ay) * dt;
        this.branchOrangeWorld.y += this.branchOrangeWorld.vy * dt * 0.35; // world scale proportion for Shot 2 macro
      }
      return;
    }

    // 2. Oranges: Gust -> Smoothstep Blend -> Ring -> 137.5° Golden Column (shrink to ~1/3) -> Splash Swap -> Settle
    const areaOrange = Math.PI * ORCHARD_ORANGE_RADIUS_M * ORCHARD_ORANGE_RADIUS_M;
    const gustStrength = snap.inIntro
      ? smoothstep(2.5, 2.9, t) * (1 - smoothstep(3.85, 4.35, t))
      : 0.12;
    const gatherBlend = snap.inIntro ? smoothstep(4.3, 5.15, t) : 0;
    const columnTighten = snap.inIntro ? smoothstep(5.4, 6.2, t) : 0;

    for (let i = 0; i < this.oranges.length; i++) {
      const o = this.oranges[i];

      if (snap.inIntro && t < ORCHARD_TIMING.shot6EndSec) {
        o.visible = true;
        // Reveal storm oranges staggered during early gust (2.5-3.4s)
        if (o.role !== 'match_hero' && t < 2.55 + (i / this.oranges.length) * 0.72) {
          // Keep positioned upstream left until entry moment
          o.x = -0.34 - (i % 4) * 0.05;
        } else {
          // Pure SI physics integration
          const wind = sampleWindVelocity(o.x, o.y, o.z, this.simTimeSec, gustStrength);
          const drag = computeQuadraticDragAccel(
            o.vx,
            o.vy,
            o.vz,
            wind.wx,
            wind.wy,
            wind.wz,
            ORCHARD_PHYSICS.dragCoeffOrange,
            areaOrange,
            ORCHARD_ORANGE_MASS_KG
          );
          const physAx = drag.ax;
          const physAy = -ORCHARD_PHYSICS.gravityMps2 * (0.28 + 0.2 * (1 - gustStrength)) + drag.ay;
          const physAz = drag.az;
          const physVx = o.vx + physAx * dt;
          const physVy = o.vy + physAy * dt;
          const physVz = o.vz + physAz * dt;
          const physX = o.x + physVx * dt;
          const physY = Math.max(ORCHARD_TABLE_TOP_Y_M + ORCHARD_ORANGE_RADIUS_M, o.y + physVy * dt);
          const physZ = o.z + physVz * dt;

          if (gatherBlend <= 0.001) {
            o.vx = physVx;
            o.vy = physVy;
            o.vz = physVz;
            o.x = physX;
            o.y = physY;
            o.z = physZ;
          } else {
            // Smoothstep-blended vortex choreography (omega = k / r^2 capped) + golden-angle column tighten
            const targetR = lerp(
              o.orbitBaseR,
              ORCHARD_CAN_RADIUS_M + 0.008 + o.columnRadiusOffset,
              columnTighten
            );
            const omega = computeVortexOmega(targetR);
            const theta = o.orbitBaseTheta + (t - 4.3) * omega;
            const targetX = Math.cos(theta) * targetR;
            const targetZ = Math.sin(theta) * targetR;
            const targetY = lerp(o.orbitY, o.columnY, columnTighten);

            const prevX = o.x;
            const prevY = o.y;
            const prevZ = o.z;
            o.x = lerp(physX, targetX, gatherBlend);
            o.y = lerp(physY, targetY, gatherBlend);
            o.z = lerp(physZ, targetZ, gatherBlend);
            o.vx = (o.x - prevX) / dt;
            o.vy = (o.y - prevY) / dt;
            o.vz = (o.z - prevZ) / dt;
            o.scale = lerp(o.role === 'match_hero' ? 1.0 : 0.92, 0.333, columnTighten);
          }
        }
        o.rotX += o.angVelX * dt;
        o.rotY += o.angVelY * dt;
      } else if (snap.inIntro && t < ORCHARD_TIMING.canSwapSec) {
        // Peak tightening right before splash occludes swap
        const scaleDown = 1 - smoothstep(ORCHARD_TIMING.shot6EndSec, ORCHARD_TIMING.canSwapSec, t);
        o.scale = 0.333 * Math.max(0.05, scaleDown);
        o.visible = scaleDown > 0.08;
      } else if (snap.inIntro && t < ORCHARD_TIMING.shot8EndSec) {
        // Storm oranges hidden inside splash while can emerges; spawn settlers overhead at 8.2s
        o.visible = false;
        if (o.role === 'settle') {
          o.x = Math.sin(o.settleAngle) * o.settleDist;
          o.z = Math.cos(o.settleAngle) * o.settleDist;
          o.y = o.maxDropHeight;
          o.vx = 0.02 * Math.sign(o.x);
          o.vy = -0.18;
          o.vz = 0;
          o.settled = false;
        }
      } else {
        // Shot 9 Settle (t >= 8.2 s) & Hero loop: settlers drop and come to rest BESIDE the can
        if (o.role !== 'settle') {
          o.visible = false;
          continue;
        }
        o.visible = true;
        if (!o.settled) {
          o.vy -= ORCHARD_PHYSICS.gravityMps2 * dt;
          o.x += o.vx * dt;
          o.y += o.vy * dt;
          o.z += o.vz * dt;
          o.rotZ -= o.vx / Math.max(0.01, ORCHARD_ORANGE_RADIUS_M * o.scale) * dt;

          const floorY = ORCHARD_TABLE_TOP_Y_M + ORCHARD_ORANGE_RADIUS_M * o.scale;
          if (o.y <= floorY) {
            o.y = floorY;
            if (Math.abs(o.vy) < 0.08) {
              o.vy = 0;
            } else {
              // Strictly energy-losing bounce (restitution < 1)
              o.vy = -o.vy * ORCHARD_PHYSICS.tableRestitution;
            }
            o.vx *= Math.exp(-3.6 * dt);
            o.vz *= Math.exp(-3.6 * dt);
            if (Math.hypot(o.vx, o.vz) < 0.008 && o.vy === 0) {
              o.vx = 0;
              o.vz = 0;
              o.settled = true;
            }
          }
          this.enforceCanAndLabelClearance(o, ORCHARD_ORANGE_RADIUS_M * o.scale);
        }
      }
    }

    // 3. Orange slices drop alongside settlers during Shot 9 (t >= 8.2 s) & lie flat
    const maxActiveSlices = Math.min(4, this.segments.length);
    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segments[i];
      if ((snap.inIntro && t < ORCHARD_TIMING.shot8EndSec) || i >= maxActiveSlices) {
        seg.visible = false;
        continue;
      }
      seg.visible = true;
      if (!seg.settled) {
        seg.vy -= ORCHARD_PHYSICS.gravityMps2 * dt;
        seg.x += seg.vx * dt;
        seg.y += seg.vy * dt;
        seg.z += seg.vz * dt;
        const floorY = ORCHARD_TABLE_TOP_Y_M + 0.0021 * seg.scale;
        if (seg.y <= floorY) {
          seg.y = floorY;
          seg.rotX = 0;
          seg.rotZ = 0;
          if (Math.abs(seg.vy) < 0.07) {
            seg.vy = 0;
            seg.vx = 0;
            seg.vz = 0;
            seg.settled = true;
          } else {
            seg.vy = -seg.vy * 0.16;
          }
          seg.vx *= Math.exp(-5.0 * dt);
          seg.vz *= Math.exp(-5.0 * dt);
        } else {
          seg.rotX = lerp(seg.rotX, 0, dt * 6);
          seg.rotZ = lerp(seg.rotZ, 0, dt * 6);
          seg.rotY += 1.4 * dt;
        }
        this.enforceCanAndLabelClearance(seg, 0.024 * seg.scale);
      }
    }

    // 4. Leaves: wind-carried across gust + orbit + settled beside can + occasional hero breeze leaf
    for (let i = 0; i < this.leaves.length; i++) {
      const l = this.leaves[i];
      if (snap.inIntro && t < ORCHARD_TIMING.shot6EndSec) {
        l.visible = true;
        const wind = sampleWindVelocity(l.x, l.y, l.z, this.simTimeSec, gustStrength);
        const drag = computeQuadraticDragAccel(
          l.vx,
          l.vy,
          l.vz,
          wind.wx,
          wind.wy,
          wind.wz,
          ORCHARD_PHYSICS.dragCoeffLeaf,
          l.areaM2,
          l.massKg
        );
        l.vx += drag.ax * dt;
        l.vy += (-ORCHARD_PHYSICS.gravityMps2 * 0.18 + drag.ay) * dt;
        l.vz += drag.az * dt;

        // Swirl leaves subtly with vortex when gather begins
        if (gatherBlend > 0.02) {
          const r = Math.hypot(l.x, l.z) || 0.08;
          const omega = computeVortexOmega(Math.max(0.05, r)) * 0.72 * gatherBlend;
          const tangX = -l.z / r;
          const tangZ = l.x / r;
          l.vx = lerp(l.vx, tangX * omega * r - l.x * 1.4, gatherBlend * 0.2);
          l.vz = lerp(l.vz, tangZ * omega * r - l.z * 1.4, gatherBlend * 0.2);
        }

        l.x += l.vx * dt;
        l.y = Math.max(ORCHARD_TABLE_TOP_Y_M + 0.004, l.y + l.vy * dt);
        l.z += l.vz * dt;
        l.rotX += 3.2 * dt;
        l.rotY += 2.4 * dt;
        l.rotZ += 1.9 * dt;

        if (l.x > 0.55) {
          l.x = -0.45 - (i % 5) * 0.04;
          l.y = 0.03 + this.rng() * 0.18;
        }
      } else if (snap.inIntro && t < ORCHARD_TIMING.shot8EndSec) {
        l.visible = false;
        if (l.isSettler) {
          const side = i % 2 === 0 ? -1 : 1;
          const angle = side * (1.15 + ((i * 5) % 8) * 0.24);
          const dist = ORCHARD_CAN_RADIUS_M + 0.026 + (i % 5) * 0.014;
          l.x = Math.sin(angle) * dist - 0.06;
          l.y = 0.16 + (i % 4) * 0.045;
          l.z = Math.cos(angle) * dist;
          l.vx = 0.09;
          l.vy = -0.08;
          l.vz = 0;
          l.settled = false;
        }
      } else {
        if (l.isSettler) {
          l.visible = true;
          if (!l.settled) {
            const wind = sampleWindVelocity(l.x, l.y, l.z, this.simTimeSec, 0.16);
            const drag = computeQuadraticDragAccel(
              l.vx,
              l.vy,
              l.vz,
              wind.wx * 0.35,
              wind.wy,
              wind.wz,
              ORCHARD_PHYSICS.dragCoeffLeaf,
              l.areaM2,
              l.massKg
            );
            l.vx += drag.ax * dt;
            l.vy += (-ORCHARD_PHYSICS.gravityMps2 * 0.45 + drag.ay) * dt;
            l.vz += drag.az * dt;
            l.x += l.vx * dt;
            l.y += l.vy * dt;
            l.z += l.vz * dt;
            l.rotX += 1.4 * dt;
            l.rotZ += 1.8 * dt;
            if (l.y <= ORCHARD_TABLE_TOP_Y_M + 0.0009) {
              l.y = ORCHARD_TABLE_TOP_Y_M + 0.0009;
              l.vx = l.vy = l.vz = 0;
              l.rotX = -Math.PI * 0.5;
              l.rotY = 0;
              l.rotZ = (i * 1.15) % (Math.PI * 2);
              l.settled = true;
            }
            this.enforceCanAndLabelClearance(l, 0.024 * l.scale);
          }
        } else if (!snap.inIntro) {
          // Rare gentle hero-loop falling leaf passing safely BEHIND the can (z < -0.05)
          if (l.loopDrifting) {
            l.visible = true;
            const wind = sampleWindVelocity(l.x, l.y, l.z, this.simTimeSec, 0.25);
            l.vx = lerp(l.vx, wind.wx * 0.45, dt * 2.0);
            l.vy = lerp(l.vy, -0.075, dt * 2.0);
            l.x += l.vx * dt;
            l.y += l.vy * dt;
            l.rotX += 1.2 * dt;
            l.rotZ += 1.6 * dt;
            if (l.x > 0.36 || l.y <= ORCHARD_TABLE_TOP_Y_M + 0.002) {
              l.loopDrifting = false;
              l.visible = false;
            }
          } else {
            l.visible = false;
          }
        } else {
          l.visible = false;
        }
      }
    }

    if (!snap.inIntro || t >= ORCHARD_TIMING.shot8EndSec) {
      this.resolveSettledProps();
    }

    if (!snap.inIntro) {
      this.nextLoopLeafTimer -= dt;
      if (this.nextLoopLeafTimer <= 0) {
        this.nextLoopLeafTimer = 3.2 + this.rng() * 2.4;
        const candidate = this.leaves.find((l) => !l.isSettler && !l.loopDrifting);
        if (candidate) {
          candidate.loopDrifting = true;
          candidate.visible = true;
          candidate.x = -0.32;
          candidate.y = 0.22;
          candidate.z = -0.065 - this.rng() * 0.06; // strictly behind the can!
          candidate.vx = 0.14;
          candidate.vy = -0.04;
        }
      }
    }

    // 5. Ballistic Juice Splash Droplets + Sheets
    if (this.splashActive) {
      this.splashAgeSec += dt;
      let anyDrop = false;
      for (let i = 0; i < this.splashDrops.length; i++) {
        const d = this.splashDrops[i];
        if (!d.active) continue;
        d.lifeSec += dt;
        if (d.lifeSec >= d.maxLifeSec) {
          d.active = false;
          continue;
        }
        anyDrop = true;
        const areaD = Math.PI * d.radiusM * d.radiusM;
        const massD = (4 / 3) * Math.PI * Math.pow(d.radiusM, 3) * 1020;
        const drag = computeQuadraticDragAccel(
          d.vx,
          d.vy,
          d.vz,
          0,
          0,
          0,
          ORCHARD_PHYSICS.dragCoeffDrop,
          areaD,
          massD
        );
        d.vx += drag.ax * dt;
        d.vy += (-ORCHARD_PHYSICS.gravityMps2 + drag.ay) * dt;
        d.vz += drag.az * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < ORCHARD_TABLE_TOP_Y_M + 0.001) {
          d.active = false;
        }
      }

      const sheetDur = ORCHARD_TIMING.shot7EndSec - ORCHARD_TIMING.shot6EndSec;
      const sf = clamp01(this.splashAgeSec / sheetDur);
      for (let i = 0; i < this.splashSheets.length; i++) {
        const s = this.splashSheets[i];
        s.scale = 0.35 + smoothstep(0, 0.42, sf) * 1.15;
        // Fade cleanly to zero as droplets break away (0.55..1.0)
        s.alpha = sf < 0.14 ? smoothstep(0, 0.14, sf) : 1 - smoothstep(0.48, 0.96, sf);
        s.active = s.alpha > 0.01;
      }
      if (!anyDrop && sf >= 1) {
        this.splashActive = false;
      }
    }

    // 6. Can Condensation Droplets: grow, slide under gravity, conserve volume on merge
    if (snap.canVisible) {
      for (let i = 0; i < this.condensationDrops.length; i++) {
        const c = this.condensationDrops[i];
        if (!c.active) continue;
        // Slow humid condensation growth
        c.volumeMm3 = Math.min(4.8, c.volumeMm3 + dt * 0.025);
        c.radiusM = Math.cbrt((c.volumeMm3 * 3) / (4 * Math.PI)) * 0.001;
        // Surface tension threshold before sliding down chilled wall
        if (c.volumeMm3 > 1.75) {
          c.vyMps = lerp(c.vyMps, -0.018 * (c.volumeMm3 - 1.4), dt * 3.0);
          c.yM += c.vyMps * dt;
          if (c.yM < 0.008) {
            c.yM = 0.02 + this.rng() * (ORCHARD_CAN_HEIGHT_M - 0.04);
            c.volumeMm3 = 0.18 + this.rng() * 0.32;
            c.vyMps = 0;
          }
        }
      }
    }
  }

  /**
   * Hard non-penetration invariant: settled/post-reveal solid objects NEVER
   * enter the can cylinder or cross inside the front label view corridor.
   */
  private enforceCanAndLabelClearance(
    obj: { x: number; y: number; z: number; vx: number; vz: number },
    objRadiusM: number
  ): void {
    const r = Math.hypot(obj.x, obj.z);
    const minCanR = ORCHARD_CAN_RADIUS_M + objRadiusM + 0.012;
    if (r < minCanR) {
      const nx = r > 1e-5 ? obj.x / r : 1;
      const nz = r > 1e-5 ? obj.z / r : 0;
      obj.x = nx * minCanR;
      obj.z = nz * minCanR;
      const dot = obj.vx * nx + obj.vz * nz;
      if (dot < 0) {
        obj.vx -= 1.2 * dot * nx;
        obj.vz -= 1.2 * dot * nz;
      }
    }
    // Keep resting objects outside front +Z label corridor so label stays unobstructed
    const angleFromFront = Math.abs(Math.atan2(obj.x, obj.z));
    if (obj.z > 0 && angleFromFront < ORCHARD_PHYSICS.labelHalfAngleRad) {
      const pushSide = obj.x >= 0 ? 1 : -1;
      const targetAngle = pushSide * ORCHARD_PHYSICS.labelHalfAngleRad;
      const rad = Math.max(minCanR, r);
      obj.x = Math.sin(targetAngle) * rad;
      obj.z = Math.cos(targetAngle) * rad;
    }
  }

  /**
   * Pairwise XZ non-penetration solver for settled/landing oranges and citrus slices
   * so fruit props never intersect or fuse into one another on the table.
   */
  private resolveSettledProps(): void {
    const settlers = this.oranges.filter((o) => o.role === 'settle' && o.visible);
    const activeSlices = this.segments.filter((s) => s.visible);

    for (let pass = 0; pass < 3; pass++) {
      // Orange <-> Orange separation
      for (let i = 0; i < settlers.length; i++) {
        for (let j = i + 1; j < settlers.length; j++) {
          const a = settlers[i];
          const b = settlers[j];
          const rMin =
            ORCHARD_ORANGE_RADIUS_M * a.scale + ORCHARD_ORANGE_RADIUS_M * b.scale + 0.005;
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const d = Math.hypot(dx, dz);
          if (d < rMin) {
            const nx = d > 1e-5 ? dx / d : 0;
            const nz = d > 1e-5 ? dz / d : 1;
            const push = (rMin - d) * 0.5;
            a.x -= nx * push;
            a.z -= nz * push;
            b.x += nx * push;
            b.z += nz * push;
          }
        }
      }

      // Slice <-> Orange & Slice <-> Slice separation
      for (let i = 0; i < activeSlices.length; i++) {
        const s = activeSlices[i];
        const sR = 0.025 * s.scale;
        for (let j = 0; j < settlers.length; j++) {
          const o = settlers[j];
          const rMin = sR + ORCHARD_ORANGE_RADIUS_M * o.scale + 0.004;
          const dx = s.x - o.x;
          const dz = s.z - o.z;
          const d = Math.hypot(dx, dz);
          if (d < rMin) {
            const nx = d > 1e-5 ? dx / d : Math.sign(s.x || 1);
            const nz = d > 1e-5 ? dz / d : 0.4;
            s.x = o.x + nx * rMin;
            s.z = o.z + nz * rMin;
          }
        }
        for (let j = i + 1; j < activeSlices.length; j++) {
          const b = activeSlices[j];
          const rMin = sR + 0.025 * b.scale + 0.004;
          const dx = b.x - s.x;
          const dz = b.z - s.z;
          const d = Math.hypot(dx, dz);
          if (d < rMin) {
            const nx = d > 1e-5 ? dx / d : 0;
            const nz = d > 1e-5 ? dz / d : 1;
            const push = (rMin - d) * 0.5;
            s.x -= nx * push;
            s.z -= nz * push;
            b.x += nx * push;
            b.z += nz * push;
          }
        }
        this.enforceCanAndLabelClearance(s, sR);
      }

      // Leaf <-> Slice, Leaf <-> Orange, and Leaf <-> Leaf separation so leaves never slice through fruit
      const activeLeaves = this.leaves.filter((l) => l.isSettler && l.visible && l.settled);
      for (let i = 0; i < activeLeaves.length; i++) {
        const l = activeLeaves[i];
        const lR = 0.024 * l.scale;
        for (let j = 0; j < activeSlices.length; j++) {
          const s = activeSlices[j];
          const rMin = lR + 0.026 * s.scale + 0.005;
          const dx = l.x - s.x;
          const dz = l.z - s.z;
          const d = Math.hypot(dx, dz);
          if (d < rMin) {
            const nx = d > 1e-5 ? dx / d : Math.sign(l.x || 1);
            const nz = d > 1e-5 ? dz / d : 0.3;
            l.x = s.x + nx * rMin;
            l.z = s.z + nz * rMin;
          }
        }
        for (let j = 0; j < settlers.length; j++) {
          const o = settlers[j];
          const rMin = lR + ORCHARD_ORANGE_RADIUS_M * o.scale + 0.005;
          const dx = l.x - o.x;
          const dz = l.z - o.z;
          const d = Math.hypot(dx, dz);
          if (d < rMin) {
            const nx = d > 1e-5 ? dx / d : Math.sign(l.x || 1);
            const nz = d > 1e-5 ? dz / d : 0.3;
            l.x = o.x + nx * rMin;
            l.z = o.z + nz * rMin;
          }
        }
        for (let j = i + 1; j < activeLeaves.length; j++) {
          const b = activeLeaves[j];
          const rMin = lR + 0.024 * b.scale + 0.003;
          const dx = b.x - l.x;
          const dz = b.z - l.z;
          const d = Math.hypot(dx, dz);
          if (d < rMin) {
            const nx = d > 1e-5 ? dx / d : 0;
            const nz = d > 1e-5 ? dz / d : 1;
            const push = (rMin - d) * 0.5;
            l.x -= nx * push;
            l.z -= nz * push;
            b.x += nx * push;
            b.z += nz * push;
          }
        }
        this.enforceCanAndLabelClearance(l, lR);
      }

      for (let i = 0; i < settlers.length; i++) {
        this.enforceCanAndLabelClearance(settlers[i], ORCHARD_ORANGE_RADIUS_M * settlers[i].scale);
      }
    }
  }

  getMatchCutScreenInfo() {
    return this.matchCutScreenNdc;
  }
}

// ---------------------------------------------------------------------------
// Refresh-Rate-Aware Adaptive Quality Governor
// ---------------------------------------------------------------------------
export class OrchardQualityGovernor {
  private tierIdx: number;
  private emaFrameMs = 16.67;
  private refreshHz = 60;
  private slowAccumSec = 0;
  private fastAccumSec = 0;

  constructor(initialTier: OrchardQualityTier = 'HIGH') {
    const idx = ORCHARD_TIER_ORDER.indexOf(initialTier);
    this.tierIdx = idx >= 0 ? idx : 2;
  }

  getTier(): OrchardQualityTier {
    return ORCHARD_TIER_ORDER[this.tierIdx];
  }

  getSpec(): OrchardTierSpec {
    return ORCHARD_TIER_SPECS[this.getTier()];
  }

  getRefreshRateHz(): number {
    return this.refreshHz;
  }

  recordDisplayIntervalMs(dtMs: number): void {
    if (!Number.isFinite(dtMs) || dtMs < 3 || dtMs > 50) return;
    if (dtMs < 9.5) this.refreshHz = 120;
    else if (dtMs < 12.8) this.refreshHz = 90;
    else this.refreshHz = 60;
  }

  recordFrame(frameMs: number, dtSec: number): { changed: boolean; tier: OrchardQualityTier } {
    if (!Number.isFinite(frameMs) || frameMs <= 0) {
      return { changed: false, tier: this.getTier() };
    }
    this.emaFrameMs = this.emaFrameMs * 0.88 + Math.min(80, frameMs) * 0.12;
    const targetMs = (1000 / this.refreshHz) * 1.18;
    const recoverMs = (1000 / this.refreshHz) * 0.78;

    if (this.emaFrameMs > targetMs) {
      this.slowAccumSec += dtSec;
      this.fastAccumSec = 0;
      if (this.slowAccumSec >= 1.2 && this.tierIdx > 0) {
        this.tierIdx--;
        this.slowAccumSec = 0;
        return { changed: true, tier: this.getTier() };
      }
    } else if (this.emaFrameMs < recoverMs) {
      this.fastAccumSec += dtSec;
      this.slowAccumSec = 0;
      if (this.fastAccumSec >= 3.5 && this.tierIdx < ORCHARD_TIER_ORDER.length - 1) {
        this.tierIdx++;
        this.fastAccumSec = 0;
        return { changed: true, tier: this.getTier() };
      }
    } else {
      this.slowAccumSec = Math.max(0, this.slowAccumSec - dtSec * 0.5);
      this.fastAccumSec = Math.max(0, this.fastAccumSec - dtSec * 0.5);
    }
    return { changed: false, tier: this.getTier() };
  }
}
