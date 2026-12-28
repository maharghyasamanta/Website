/**
 * Pure SI physics engine, timeline state machine, and refresh-rate-aware quality
 * governor for the "Nagpur Sunrise" Holo Skin.
 * ZERO Three.js imports so node:test runs directly via tsx.
 */

import {
  NAGPUR_CAN_HEIGHT_M,
  NAGPUR_CAN_RADIUS_M,
  NAGPUR_CRATE_TOP_Y_M,
  NAGPUR_PHYSICS,
  NAGPUR_TIER_ORDER,
  NAGPUR_TIER_SPECS,
  NAGPUR_TIMING,
  isNagpurEnabledForItem,
  type NagpurQualityTier,
  type NagpurTierSpec,
} from './config';

// ---------------------------------------------------------------------------
// Seeded PRNG (deterministic)
// ---------------------------------------------------------------------------
export function createNagpurRng(seed: number = 2026): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Timeline State Machine (Intro 3.0s -> Hero -> Idle 20s -> Outro 4.0s -> Dusk -> Wake 1.0s)
// ---------------------------------------------------------------------------
export type NagpurPhase = 'intro' | 'hero' | 'outro' | 'dusk' | 'waking' | 'exiting' | 'disposed';

export interface NagpurTimelineSnapshot {
  readonly phase: NagpurPhase;
  readonly phaseTimeSec: number;
  readonly idleSec: number;
  /** 0 = dark low behind crate, 1 = high golden-hour sun behind can */
  readonly sunHeight: number;
  /** 0 = cool blue pre-dawn, 0.5 = rose horizon, 1 = golden amber hour, -1 = dusk indigo */
  readonly skyWarmth: number;
  /** 0..1 warm rim sweep up both can edges during intro 1.0–2.2 s */
  readonly rimSweep: number;
  /** 0 = cool blue light, 1 = full golden-hour amber, 0..1 tint shifts during outro */
  readonly coolBlueWeight: number;
  readonly roseWeight: number;
  readonly indigoWeight: number;
  /** 0 = whole orange sphere behind can, 1 = split floating slices around can */
  readonly sliceSplit: number;
  /** 0..1 visibility of whole orange behind can (doubles as setting sun during outro) */
  readonly wholeOrangeVisibility: number;
  /** 0..1 blossoms & leaves settling onto the wooden crate (outro 2.0–3.5 s) */
  readonly blossomSettle: number;
  /** 0..1 fireflies glowing among leaves during dusk */
  readonly fireflyAlpha: number;
  /** 0..1 opacity for "Until the next sunrise." text below can (outro 3.0–4.0 s) */
  readonly duskTextAlpha: number;
  /** 0..1 global visibility multiplier (1 during normal run, fades to 0 over 0.4 s on exit) */
  readonly exitAlpha: number;
}

export class NagpurTimeline {
  private phase: NagpurPhase = 'intro';
  private phaseTimeSec = 0;
  private idleSec = 0;
  private exitAlpha = 1;
  private reducedMotion: boolean;
  private hasFiredIntroBurst = false;

  constructor(options: { reducedMotion?: boolean } = {}) {
    this.reducedMotion = Boolean(options.reducedMotion);
    if (this.reducedMotion) {
      this.phase = 'hero';
      this.hasFiredIntroBurst = true;
    }
  }

  setReducedMotion(reduce: boolean): void {
    this.reducedMotion = reduce;
    if (reduce && this.phase !== 'exiting' && this.phase !== 'disposed') {
      this.phase = 'hero';
      this.phaseTimeSec = 0;
      this.idleSec = 0;
      this.hasFiredIntroBurst = true;
    }
  }

  getPhase(): NagpurPhase {
    return this.phase;
  }

  getIdleSec(): number {
    return this.idleSec;
  }

  isIntroActive(): boolean {
    return this.phase === 'intro';
  }

  isExiting(): boolean {
    return this.phase === 'exiting';
  }

  isDisposed(): boolean {
    return this.phase === 'disposed';
  }

  skipIntro(): boolean {
    if (this.phase !== 'intro') return false;
    this.phase = 'hero';
    this.phaseTimeSec = 0;
    this.idleSec = 0;
    return true;
  }

  /** Record user input: resets idle timer, skips intro, or wakes dusk with 1.0 s sunrise. */
  recordInput(skipIntroIfActive: boolean = false): boolean {
    this.idleSec = 0;
    if (this.reducedMotion || this.phase === 'exiting' || this.phase === 'disposed') {
      return false;
    }
    if (this.phase === 'intro' && skipIntroIfActive) {
      return this.skipIntro();
    }
    if (this.phase === 'dusk' || this.phase === 'outro') {
      this.phase = 'waking';
      this.phaseTimeSec = 0;
      return true;
    }
    return false;
  }

  /** Begin 0.4 s fade-out before freeing GPU resources. */
  beginExit(): void {
    if (this.phase === 'disposed' || this.phase === 'exiting') return;
    this.phase = 'exiting';
    this.phaseTimeSec = 0;
  }

  /** Reset back to start (for re-equip). */
  reset(): void {
    this.exitAlpha = 1;
    this.idleSec = 0;
    this.phaseTimeSec = 0;
    this.hasFiredIntroBurst = this.reducedMotion;
    this.phase = this.reducedMotion ? 'hero' : 'intro';
  }

  /** Advance timeline by dtSec. Returns flags for one-shot events (crownBurst, exitComplete). */
  step(dtSec: number): { triggerCrownBurst: boolean; exitComplete: boolean } {
    const dt = Math.max(0, Math.min(0.1, Number.isFinite(dtSec) ? dtSec : 0));
    let triggerCrownBurst = false;
    let exitComplete = false;

    if (this.phase === 'disposed') {
      return { triggerCrownBurst, exitComplete };
    }

    if (this.phase === 'exiting') {
      this.phaseTimeSec += dt;
      this.exitAlpha = Math.max(0, 1 - this.phaseTimeSec / NAGPUR_TIMING.exitFadeSec);
      if (this.phaseTimeSec >= NAGPUR_TIMING.exitFadeSec - 1e-6) {
        this.exitAlpha = 0;
        this.phase = 'disposed';
        exitComplete = true;
      }
      return { triggerCrownBurst, exitComplete };
    }

    if (this.reducedMotion) {
      this.phase = 'hero';
      return { triggerCrownBurst, exitComplete };
    }

    this.phaseTimeSec += dt;

    switch (this.phase) {
      case 'intro':
        if (!this.hasFiredIntroBurst && this.phaseTimeSec >= NAGPUR_TIMING.introSplitStartSec) {
          this.hasFiredIntroBurst = true;
          triggerCrownBurst = true;
        }
        if (this.phaseTimeSec >= NAGPUR_TIMING.introTotalSec - 1e-6) {
          this.phase = 'hero';
          this.phaseTimeSec = 0;
          this.idleSec = 0;
        }
        break;

      case 'hero':
        this.idleSec += dt;
        if (this.idleSec >= NAGPUR_TIMING.idleBeforeOutroSec - 1e-6) {
          this.phase = 'outro';
          this.phaseTimeSec = 0;
        }
        break;

      case 'outro':
        if (this.phaseTimeSec >= NAGPUR_TIMING.outroTotalSec - 1e-6) {
          this.phase = 'dusk';
          this.phaseTimeSec = 0;
        }
        break;

      case 'dusk':
        // Calm dusk loop until user input wakes a 1.0 s sunrise
        break;

      case 'waking':
        if (this.phaseTimeSec >= NAGPUR_TIMING.wakeSunriseSec - 1e-6) {
          this.phase = 'hero';
          this.phaseTimeSec = 0;
          this.idleSec = 0;
        }
        break;
    }

    return { triggerCrownBurst, exitComplete };
  }

  getSnapshot(): NagpurTimelineSnapshot {
    const t = this.phaseTimeSec;
    if (this.phase === 'exiting' || this.phase === 'disposed') {
      return {
        phase: this.phase,
        phaseTimeSec: t,
        idleSec: this.idleSec,
        sunHeight: 1,
        skyWarmth: 1,
        rimSweep: 1,
        coolBlueWeight: 0,
        roseWeight: 0,
        indigoWeight: 0,
        sliceSplit: 1,
        wholeOrangeVisibility: 0,
        blossomSettle: 0,
        fireflyAlpha: 0,
        duskTextAlpha: 0,
        exitAlpha: this.exitAlpha,
      };
    }

    if (this.phase === 'hero') {
      return {
        phase: 'hero',
        phaseTimeSec: t,
        idleSec: this.idleSec,
        sunHeight: 1,
        skyWarmth: 1,
        rimSweep: 1,
        coolBlueWeight: 0,
        roseWeight: 0,
        indigoWeight: 0,
        sliceSplit: 1,
        wholeOrangeVisibility: 0,
        blossomSettle: 0,
        fireflyAlpha: 0,
        duskTextAlpha: 0,
        exitAlpha: this.exitAlpha,
      };
    }

    if (this.phase === 'intro') {
      const sunHeight = smoothstep(
        NAGPUR_TIMING.introSunriseStartSec,
        NAGPUR_TIMING.introSunriseEndSec,
        t
      );
      const rimSweep = smoothstep(
        NAGPUR_TIMING.introSunriseStartSec,
        NAGPUR_TIMING.introSunriseEndSec,
        t
      );
      const coolBlueWeight = 1 - smoothstep(0.75, 1.85, t);
      const roseWeight = Math.sin(clamp01((t - 0.85) / 1.1) * Math.PI) * 0.65;
      const sliceSplit = smoothstep(
        NAGPUR_TIMING.introSplitStartSec,
        NAGPUR_TIMING.introSplitEndSec,
        t
      );
      const wholeOrangeVisibility =
        smoothstep(1.4, 2.1, t) * (1 - smoothstep(2.2, 2.65, t));
      return {
        phase: 'intro',
        phaseTimeSec: t,
        idleSec: this.idleSec,
        sunHeight,
        skyWarmth: sunHeight,
        rimSweep,
        coolBlueWeight,
        roseWeight,
        indigoWeight: coolBlueWeight * 0.4,
        sliceSplit,
        wholeOrangeVisibility,
        blossomSettle: 0,
        fireflyAlpha: 0,
        duskTextAlpha: 0,
        exitAlpha: this.exitAlpha,
      };
    }

    if (this.phase === 'outro') {
      const sink = smoothstep(0, NAGPUR_TIMING.outroSunSinkEndSec, t);
      const merge = smoothstep(
        NAGPUR_TIMING.outroMergeStartSec,
        NAGPUR_TIMING.outroMergeEndSec,
        t
      );
      const settle = smoothstep(
        NAGPUR_TIMING.outroSettleStartSec,
        NAGPUR_TIMING.outroSettleEndSec,
        t
      );
      const textAlpha = smoothstep(
        NAGPUR_TIMING.outroTextStartSec,
        NAGPUR_TIMING.outroTextEndSec,
        t
      );
      const roseWeight = Math.sin(clamp01(t / 1.7) * Math.PI) * 0.9;
      const indigoWeight = smoothstep(0.7, NAGPUR_TIMING.outroSunSinkEndSec + 0.5, t);
      return {
        phase: 'outro',
        phaseTimeSec: t,
        idleSec: this.idleSec,
        sunHeight: Math.max(0.18, 1 - sink * 0.82),
        skyWarmth: 1 - indigoWeight,
        rimSweep: Math.max(0.25, 1 - sink * 0.75),
        coolBlueWeight: 0,
        roseWeight,
        indigoWeight,
        sliceSplit: 1 - merge,
        wholeOrangeVisibility: smoothstep(1.4, 2.35, t),
        blossomSettle: settle,
        fireflyAlpha: settle,
        duskTextAlpha: textAlpha,
        exitAlpha: this.exitAlpha,
      };
    }

    if (this.phase === 'dusk') {
      return {
        phase: 'dusk',
        phaseTimeSec: t,
        idleSec: this.idleSec,
        sunHeight: 0.18,
        skyWarmth: 0,
        rimSweep: 0.25,
        coolBlueWeight: 0,
        roseWeight: 0.18,
        indigoWeight: 1,
        sliceSplit: 0,
        wholeOrangeVisibility: 1,
        blossomSettle: 1,
        fireflyAlpha: 1,
        duskTextAlpha: 1,
        exitAlpha: this.exitAlpha,
      };
    }

    // waking (1.0 s sunrise back to hero loop)
    const w = smoothstep(0, NAGPUR_TIMING.wakeSunriseSec, t);
    return {
      phase: 'waking',
      phaseTimeSec: t,
      idleSec: this.idleSec,
      sunHeight: 0.18 + w * 0.82,
      skyWarmth: w,
      rimSweep: 0.25 + w * 0.75,
      coolBlueWeight: 0,
      roseWeight: Math.sin(w * Math.PI) * 0.7,
      indigoWeight: 1 - w,
      sliceSplit: smoothstep(0.15, 0.95, w),
      wholeOrangeVisibility: 1 - smoothstep(0.1, 0.6, w),
      blossomSettle: 1 - w,
      fireflyAlpha: 1 - w,
      duskTextAlpha: 1 - smoothstep(0, 0.4, w),
      exitAlpha: this.exitAlpha,
    };
  }
}

// ---------------------------------------------------------------------------
// Refresh-Rate-Aware Quality Governor (steps BOTH down and up with hysteresis)
// ---------------------------------------------------------------------------
export function snapRefreshRateHz(measuredFrameMs: number): 60 | 90 | 120 | 144 {
  if (!Number.isFinite(measuredFrameMs) || measuredFrameMs <= 0) return 60;
  const hz = 1000 / measuredFrameMs;
  if (hz >= 132) return 144;
  if (hz >= 105) return 120;
  if (hz >= 75) return 90;
  return 60;
}

export class NagpurQualityGovernor {
  private tierIdx: number;
  private refreshHz: 60 | 90 | 120 | 144 = 60;
  private readonly samples: number[] = [];
  private readonly refreshSamples: number[] = [];
  private readonly maxSamples = 45;
  private badTimeSec = 0;
  private goodTimeSec = 0;
  private locked = false;

  constructor(initialTier: NagpurQualityTier = 'HIGH') {
    this.tierIdx = Math.max(0, NAGPUR_TIER_ORDER.indexOf(initialTier));
  }

  getTier(): NagpurQualityTier {
    return NAGPUR_TIER_ORDER[this.tierIdx];
  }

  getSpec(): NagpurTierSpec {
    return NAGPUR_TIER_SPECS[this.getTier()];
  }

  getRefreshRateHz(): number {
    return this.refreshHz;
  }

  /** Record actual display vsync interval (ms) from rAF timestamps to snap real refresh rate. */
  recordDisplayIntervalMs(intervalMs: number): void {
    if (!Number.isFinite(intervalMs) || intervalMs < 4 || intervalMs > 20) return;
    this.refreshSamples.push(intervalMs);
    if (this.refreshSamples.length > 30) this.refreshSamples.shift();
    const sortedRf = this.refreshSamples.slice().sort((a, b) => a - b);
    // Use 25th percentile to lock cleanly onto display cadence without dropping on slow frames
    this.refreshHz = snapRefreshRateHz(sortedRf[Math.floor(sortedRf.length * 0.25)]);
  }

  setManualTier(tier: NagpurQualityTier | null): void {
    if (tier === null) {
      this.locked = false;
      return;
    }
    this.locked = true;
    this.tierIdx = Math.max(0, NAGPUR_TIER_ORDER.indexOf(tier));
  }

  recordFrame(frameMs: number, dtSec: number): { changed: boolean; tier: NagpurQualityTier } {
    if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) {
      return { changed: false, tier: this.getTier() };
    }
    this.samples.push(frameMs);
    if (this.samples.length > this.maxSamples) this.samples.shift();

    if (this.locked || this.samples.length < 18) {
      return { changed: false, tier: this.getTier() };
    }

    const budgetMs = 1000 / this.refreshHz;
    const sorted = this.samples.slice().sort((a, b) => a - b);
    const p85 = sorted[Math.floor(sorted.length * 0.85)];

    let changed = false;
    if (p85 > budgetMs * 1.18 && this.tierIdx > 0) {
      this.badTimeSec += dtSec;
      this.goodTimeSec = 0;
      if (this.badTimeSec >= 1.8) {
        this.tierIdx--;
        this.badTimeSec = 0;
        changed = true;
      }
    } else if (p85 < budgetMs * 0.82 && this.tierIdx < NAGPUR_TIER_ORDER.length - 1) {
      this.goodTimeSec += dtSec;
      this.badTimeSec = 0;
      if (this.goodTimeSec >= 3.2) {
        this.tierIdx++;
        this.goodTimeSec = 0;
        changed = true;
      }
    } else {
      this.badTimeSec = Math.max(0, this.badTimeSec - dtSec * 0.5);
      this.goodTimeSec = Math.max(0, this.goodTimeSec - dtSec * 0.5);
    }

    return { changed, tier: this.getTier() };
  }
}

// ---------------------------------------------------------------------------
// Physics Entity Types
// ---------------------------------------------------------------------------
export interface SliceBody {
  readonly id: number;
  orbitAngle: number;
  orbitSpeed: number;
  radiusXM: number;
  radiusZM: number;
  baseYM: number;
  bobFreq: number;
  bobPhase: number;
  pos: { x: number; y: number; z: number };
  vel: { x: number; y: number; z: number };
  rot: { x: number; y: number; z: number };
  angVel: { x: number; y: number; z: number };
  radiusM: number;
  thicknessM: number;
}

export interface FlutterBody {
  readonly id: number;
  readonly kind: 'blossom' | 'leaf';
  pos: { x: number; y: number; z: number };
  vel: { x: number; y: number; z: number };
  tiltX: number;
  tiltZ: number;
  yaw: number;
  angVelX: number;
  angVelZ: number;
  angVelY: number;
  massKg: number;
  areaM2: number;
  radiusM: number;
  scale: number;
  crateSeat: { x: number; z: number; yaw: number };
  phase: number;
}

export interface JuiceDroplet {
  active: boolean;
  pos: { x: number; y: number; z: number };
  vel: { x: number; y: number; z: number };
  baseRadiusM: number;
  scaleParallel: number;
  scalePerp: number;
  life: number;
  maxLife: number;
}

export interface SplashRing {
  active: boolean;
  x: number;
  z: number;
  radiusM: number;
  maxRadiusM: number;
  alpha: number;
  age: number;
  maxAge: number;
}

export interface CondensationDrop {
  angle: number;
  yM: number;
  radiusM: number;
  vy: number;
  sliding: boolean;
  growRate: number;
}

export interface FireflyState {
  baseX: number;
  baseY: number;
  baseZ: number;
  x: number;
  y: number;
  z: number;
  phase: number;
  speed: number;
  brightness: number;
}

// ---------------------------------------------------------------------------
// Volume-preserving droplet stretch helper (scaleParallel * scalePerp^2 === 1)
// ---------------------------------------------------------------------------
export function computeDropletStretch(speedMps: number): {
  scaleParallel: number;
  scalePerp: number;
} {
  const s = Math.max(1.0, Math.min(2.6, 1.0 + speedMps * 0.48));
  return {
    scaleParallel: s,
    scalePerp: 1 / Math.sqrt(s),
  };
}

// ---------------------------------------------------------------------------
// Smooth speed-limited steering force keeping objects off can & front label
// (NEVER teleports or clamps to screen edges!)
// ---------------------------------------------------------------------------
export function computeLabelAndCanSteering(
  pos: { x: number; y: number; z: number },
  objRadiusM: number
): { ax: number; ay: number; az: number } {
  let ax = 0;
  let ay = 0;
  let az = 0;

  const rXZ = Math.hypot(pos.x, pos.z) || 1e-4;
  const minCanDist = NAGPUR_CAN_RADIUS_M + objRadiusM + 0.012;

  // Radial force away from can cylinder when close
  if (rXZ < minCanDist && pos.y > -0.01 && pos.y < NAGPUR_CAN_HEIGHT_M + 0.02) {
    const push = (minCanDist - rXZ) / Math.max(0.01, minCanDist);
    const f = push * NAGPUR_PHYSICS.steerMaxAccelMps2;
    ax += (pos.x / rXZ) * f;
    az += (pos.z / rXZ) * f;
  }

  // Smooth lateral steering away from the front (+Z) CAMPA label corridor
  if (
    pos.z > 0.008 &&
    pos.y >= NAGPUR_PHYSICS.labelMinYM - objRadiusM * 0.5 &&
    pos.y <= NAGPUR_PHYSICS.labelMaxYM + objRadiusM * 0.5
  ) {
    const clearX = NAGPUR_PHYSICS.labelClearRadiusM + objRadiusM * 0.55;
    if (Math.abs(pos.x) < clearX) {
      const sign = pos.x >= 0 ? 1 : -1;
      const pen = (clearX - Math.abs(pos.x)) / Math.max(0.01, clearX);
      ax += sign * pen * NAGPUR_PHYSICS.steerMaxAccelMps2;
      az += pen * 0.35;
    }
  }

  // Clamp acceleration magnitude so steering stays smooth
  const mag = Math.hypot(ax, ay, az);
  if (mag > NAGPUR_PHYSICS.steerMaxAccelMps2) {
    const k = NAGPUR_PHYSICS.steerMaxAccelMps2 / mag;
    ax *= k;
    ay *= k;
    az *= k;
  }
  return { ax, ay, az };
}

// ---------------------------------------------------------------------------
// Complete SI Physics Simulation for Nagpur Sunrise
// ---------------------------------------------------------------------------
export class NagpurSimulation {
  readonly seed: number;
  private readonly rng: () => number;
  private activeItemId: string;
  private spec: NagpurTierSpec;
  private accumulatorSec = 0;
  private simTimeSec = 0;

  slices: SliceBody[] = [];
  blossoms: FlutterBody[] = [];
  leaves: FlutterBody[] = [];
  droplets: JuiceDroplet[] = [];
  splashes: SplashRing[] = [];
  condensation: CondensationDrop[] = [];
  fireflies: FireflyState[] = [];

  // Tap can wobble (damped harmonic oscillator) & zest mist pulse
  wobbleAngleX = 0;
  wobbleAngleZ = 0;
  wobbleVelX = 0;
  wobbleVelZ = 0;
  zestMistPulse = 0;

  // Whole orange anchor behind the can (becomes setting sun during outro)
  readonly wholeOrangePos = { x: 0, y: 0.088, z: -0.072 };

  constructor(options: { itemId: string; spec: NagpurTierSpec; seed?: number }) {
    this.seed = options.seed ?? 2026;
    this.rng = createNagpurRng(this.seed);
    this.activeItemId = options.itemId;
    this.spec = options.spec;
    this.rebuild(options.spec);
  }

  setActiveItem(itemId: string): void {
    this.activeItemId = itemId;
    if (!isNagpurEnabledForItem(itemId)) {
      this.clearAll();
    } else if (this.slices.length === 0) {
      this.rebuild(this.spec);
    }
  }

  clearAll(): void {
    this.slices = [];
    this.blossoms = [];
    this.leaves = [];
    this.droplets = [];
    this.splashes = [];
    this.condensation = [];
    this.fireflies = [];
    this.zestMistPulse = 0;
    this.wobbleAngleX = 0;
    this.wobbleAngleZ = 0;
    this.wobbleVelX = 0;
    this.wobbleVelZ = 0;
  }

  rebuild(spec: NagpurTierSpec): void {
    this.spec = spec;
    this.clearAll();
    if (!isNagpurEnabledForItem(this.activeItemId)) return;

    const r = this.rng;

    // 4–5 orange slices positioned in generous balanced arcs framing the can
    const sliceAngles = [0.22, 2.86, -0.42, 3.45, 0.92];
    const sliceHeights = [0.098, 0.078, 0.048, 0.112, 0.062];
    for (let i = 0; i < spec.sliceCount; i++) {
      const ang = sliceAngles[i % sliceAngles.length] + (r() - 0.5) * 0.14;
      const radX = 0.092 + (i % 2) * 0.022;
      const radZ = 0.042 + (i % 3) * 0.012;
      const baseYM = sliceHeights[i % sliceHeights.length];
      this.slices.push({
        id: i,
        orbitAngle: ang,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.08 + r() * 0.04),
        radiusXM: radX,
        radiusZM: radZ,
        baseYM,
        bobFreq: 0.72 + r() * 0.32,
        bobPhase: i * 1.4,
        pos: { x: Math.cos(ang) * radX, y: baseYM, z: Math.sin(ang) * radZ },
        vel: { x: 0, y: 0, z: 0 },
        rot: { x: (r() - 0.5) * 0.4, y: ang * 0.5, z: (r() - 0.5) * 0.5 },
        angVel: {
          x: (r() - 0.5) * 0.18,
          y: (i % 2 === 0 ? 1 : -1) * (0.34 + r() * 0.16),
          z: (r() - 0.5) * 0.15,
        },
        radiusM: 0.024 + (i % 2) * 0.004,
        thicknessM: 0.006,
      });
    }

    // 5–7 orange blossoms (five waxy white petals + yellow stamens)
    for (let i = 0; i < spec.blossomCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const bx = side * (0.082 + r() * 0.055);
      const by = 0.048 + r() * 0.095;
      const bz = -0.025 + r() * 0.055;
      this.blossoms.push({
        id: i,
        kind: 'blossom',
        pos: { x: bx, y: by, z: bz },
        vel: { x: 0.015, y: -0.01, z: 0 },
        tiltX: (r() - 0.5) * 0.7,
        tiltZ: (r() - 0.5) * 0.7,
        yaw: r() * Math.PI * 2,
        angVelX: (r() - 0.5) * 0.8,
        angVelZ: (r() - 0.5) * 0.8,
        angVelY: (r() - 0.5) * 0.5,
        massKg: 0.0012,
        areaM2: 0.00055,
        radiusM: 0.013,
        scale: 0.85 + r() * 0.35,
        crateSeat: {
          x: side * (0.058 + r() * 0.072),
          z: -0.018 + (r() - 0.5) * 0.068,
          yaw: r() * Math.PI * 2,
        },
        phase: i * 1.37 + r() * 2,
      });
    }

    // 6–8 dark glossy citrus leaves with centre fold
    for (let i = 0; i < spec.leafCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const lx = side * (0.088 + r() * 0.064);
      const ly = 0.042 + r() * 0.105;
      const lz = -0.045 + r() * 0.07;
      this.leaves.push({
        id: i,
        kind: 'leaf',
        pos: { x: lx, y: ly, z: lz },
        vel: { x: 0.02, y: -0.012, z: 0 },
        tiltX: (r() - 0.5) * 0.9,
        tiltZ: (r() - 0.5) * 0.9,
        yaw: r() * Math.PI * 2,
        angVelX: (r() - 0.5) * 0.9,
        angVelZ: (r() - 0.5) * 0.9,
        angVelY: (r() - 0.5) * 0.6,
        massKg: 0.0018,
        areaM2: 0.0011,
        radiusM: 0.019,
        scale: 0.85 + r() * 0.35,
        crateSeat: {
          x: side * (0.066 + r() * 0.08),
          z: -0.024 + (r() - 0.5) * 0.08,
          yaw: r() * Math.PI * 2,
        },
        phase: i * 1.83 + r() * 3,
      });
    }

    // Pooled juice droplets & splashes
    for (let i = 0; i < spec.maxDroplets; i++) {
      this.droplets.push({
        active: false,
        pos: { x: 0, y: 0, z: 0 },
        vel: { x: 0, y: 0, z: 0 },
        baseRadiusM: 0.0022 + r() * 0.0018,
        scaleParallel: 1,
        scalePerp: 1,
        life: 0,
        maxLife: 1.6,
      });
    }
    for (let i = 0; i < spec.maxSplashes; i++) {
      this.splashes.push({
        active: false,
        x: 0,
        z: 0,
        radiusM: 0.002,
        maxRadiusM: 0.014,
        alpha: 0,
        age: 0,
        maxAge: 0.65,
      });
    }

    // Condensation drops that grow, merge, and slide down the can
    for (let i = 0; i < spec.condensationDrops; i++) {
      this.condensation.push({
        angle: r() * Math.PI * 2,
        yM: 0.02 + r() * (NAGPUR_CAN_HEIGHT_M - 0.032),
        radiusM: 0.00055 + r() * 0.0008,
        vy: 0,
        sliding: false,
        growRate: 0.00009 + r() * 0.00012,
      });
    }

    // Fireflies appearing among the leaves during dusk outro
    for (let i = 0; i < spec.fireflyCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const bx = side * (0.068 + r() * 0.11);
      const by = 0.028 + r() * 0.12;
      const bz = -0.065 + r() * 0.10;
      this.fireflies.push({
        baseX: bx,
        baseY: by,
        baseZ: bz,
        x: bx,
        y: by,
        z: bz,
        phase: r() * Math.PI * 2,
        speed: 0.9 + r() * 0.9,
        brightness: 0.4 + r() * 0.6,
      });
    }
  }

  /** Trigger juice crown burst when the whole orange splits at intro 2.2 s */
  triggerJuiceCrownBurst(count?: number): number {
    const target = Math.min(count ?? this.droplets.length, this.droplets.length);
    let spawned = 0;
    const r = this.rng;
    for (let i = 0; i < this.droplets.length && spawned < target; i++) {
      const d = this.droplets[i];
      if (d.active) continue;
      const ang = (spawned / Math.max(1, target)) * Math.PI * 2 + (r() - 0.5) * 0.35;
      const elev = 0.25 + r() * 0.72;
      const speed = 0.55 + r() * 0.65;
      d.active = true;
      d.pos.x = this.wholeOrangePos.x + Math.cos(ang) * 0.018;
      d.pos.y = this.wholeOrangePos.y + Math.sin(elev) * 0.012;
      d.pos.z = this.wholeOrangePos.z + Math.sin(ang) * 0.018;
      d.vel.x = Math.cos(ang) * Math.cos(elev) * speed;
      d.vel.y = Math.sin(elev) * speed + 0.15;
      d.vel.z = Math.sin(ang) * Math.cos(elev) * speed * 0.75;
      d.baseRadiusM = 0.0020 + r() * 0.0018;
      d.life = 0;
      d.maxLife = 1.1 + r() * 0.65;
      const st = computeDropletStretch(speed);
      d.scaleParallel = st.scaleParallel;
      d.scalePerp = st.scalePerp;
      spawned++;
    }
    return spawned;
  }

  /** Trigger tap response: short zest mist spray + natural damped wobble. */
  triggerCanTap(): void {
    this.zestMistPulse = 1.0;
    this.wobbleVelZ += 2.6;
    this.wobbleVelX += 0.9;
    // Also release a few sparkling zest/juice droplets around the rim
    this.triggerJuiceCrownBurst(Math.min(18, Math.floor(this.droplets.length * 0.35)));
  }

  /** Advance fixed 1/120 s symplectic Euler accumulator. */
  advance(dtSec: number, timeline: NagpurTimelineSnapshot): number {
    if (!isNagpurEnabledForItem(this.activeItemId)) return 0;
    const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(dtSec) ? dtSec : 0));
    this.accumulatorSec += safeDt;
    const h = NAGPUR_PHYSICS.fixedDt;
    let steps = 0;
    while (this.accumulatorSec >= h - 1e-12 && steps < NAGPUR_PHYSICS.maxStepsPerFrame) {
      this.stepFixed(h, timeline);
      this.accumulatorSec -= h;
      steps++;
    }
    if (steps === NAGPUR_PHYSICS.maxStepsPerFrame && this.accumulatorSec > h) {
      this.accumulatorSec = h;
    }
    return steps;
  }

  /** Single fixed SI physics step of length dt (seconds). */
  stepFixed(dt: number, timeline: NagpurTimelineSnapshot): void {
    this.simTimeSec += dt;
    const t = this.simTimeSec;

    // Slow gusting wind left-to-right (+X)
    const windX = 0.032 + 0.022 * Math.sin(t * 0.42) + 0.011 * Math.sin(t * 0.95);
    const windZ = 0.008 * Math.cos(t * 0.31);

    // 1. Tap can wobble (damped harmonic oscillator: k = 85, zeta = 0.24)
    const omegaW = 9.2;
    const zetaW = 0.26;
    this.wobbleVelX += (-omegaW * omegaW * this.wobbleAngleX - 2 * zetaW * omegaW * this.wobbleVelX) * dt;
    this.wobbleVelZ += (-omegaW * omegaW * this.wobbleAngleZ - 2 * zetaW * omegaW * this.wobbleVelZ) * dt;
    this.wobbleAngleX += this.wobbleVelX * dt;
    this.wobbleAngleZ += this.wobbleVelZ * dt;
    this.zestMistPulse = Math.max(0, this.zestMistPulse - dt * 1.45);

    // 2. Orange slices: angular velocity with damping, gentle bob, smooth split/merge, label steering
    const split = timeline.sliceSplit;
    for (let i = 0; i < this.slices.length; i++) {
      const s = this.slices[i];
      s.orbitAngle += s.orbitSpeed * dt;
      const heroX = Math.cos(s.orbitAngle) * s.radiusXM;
      const heroZ = Math.sin(s.orbitAngle) * s.radiusZM;
      const heroY = s.baseYM + Math.sin(t * s.bobFreq + s.bobPhase) * 0.007;

      const targetX = this.wholeOrangePos.x + (heroX - this.wholeOrangePos.x) * split;
      const targetY = this.wholeOrangePos.y + (heroY - this.wholeOrangePos.y) * split;
      const targetZ = this.wholeOrangePos.z + (heroZ - this.wholeOrangePos.z) * split;

      const steer = split > 0.2 ? computeLabelAndCanSteering(s.pos, s.radiusM) : { ax: 0, ay: 0, az: 0 };
      const k = 9.5;
      const c = 4.6;
      s.vel.x += ((targetX - s.pos.x) * k - s.vel.x * c + steer.ax) * dt;
      s.vel.y += ((targetY - s.pos.y) * k - s.vel.y * c + steer.ay) * dt;
      s.vel.z += ((targetZ - s.pos.z) * k - s.vel.z * c + steer.az) * dt;

      const speed = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
      if (speed > NAGPUR_PHYSICS.steerMaxSpeedMps * 1.6) {
        const sc = (NAGPUR_PHYSICS.steerMaxSpeedMps * 1.6) / speed;
        s.vel.x *= sc;
        s.vel.y *= sc;
        s.vel.z *= sc;
      }
      s.pos.x += s.vel.x * dt;
      s.pos.y = Math.max(NAGPUR_CRATE_TOP_Y_M + s.radiusM * 0.85, s.pos.y + s.vel.y * dt);
      s.pos.z += s.vel.z * dt;

      // Smooth angular velocity with viscous damping (no random jitter)
      const baseSpinY = (i % 2 === 0 ? 1 : -1) * 0.36;
      s.angVel.x *= Math.exp(-dt * 1.6);
      s.angVel.z *= Math.exp(-dt * 1.6);
      s.angVel.y += (baseSpinY - s.angVel.y) * Math.min(1, dt * 1.8);
      s.rot.x += s.angVel.x * dt;
      s.rot.y += s.angVel.y * dt;
      s.rot.z += s.angVel.z * dt;
    }

    // 3. Blossoms & citrus leaves: tilt-dependent drag/lift flutter, left-to-right gusts, outro crate settle
    const settle = timeline.blossomSettle;
    this.stepFlutterGroup(this.blossoms, dt, t, windX, windZ, settle);
    this.stepFlutterGroup(this.leaves, dt, t, windX, windZ, settle);

    // 4. Juice droplets: gravity 9.81 m/s^2, quadratic air drag, volume-preserving stretch, crate splash
    const rho = NAGPUR_PHYSICS.airDensityKgM3;
    for (let i = 0; i < this.droplets.length; i++) {
      const d = this.droplets[i];
      if (!d.active) continue;
      d.life += dt;
      if (d.life >= d.maxLife) {
        d.active = false;
        continue;
      }
      const speed = Math.hypot(d.vel.x, d.vel.y, d.vel.z);
      const area = Math.PI * d.baseRadiusM * d.baseRadiusM;
      const mass = (4 / 3) * Math.PI * d.baseRadiusM ** 3 * 1040; // ~orange juice density
      const cd = 0.47;
      const qDrag = 0.5 * rho * cd * area * speed;
      d.vel.x += ((-qDrag * d.vel.x) / mass) * dt;
      d.vel.y += (-NAGPUR_PHYSICS.gravityMps2 + (-qDrag * d.vel.y) / mass) * dt;
      d.vel.z += ((-qDrag * d.vel.z) / mass) * dt;

      d.pos.x += d.vel.x * dt;
      d.pos.y += d.vel.y * dt;
      d.pos.z += d.vel.z * dt;

      const postSpeed = Math.hypot(d.vel.x, d.vel.y, d.vel.z);
      const st = computeDropletStretch(postSpeed);
      d.scaleParallel = st.scaleParallel;
      d.scalePerp = st.scalePerp;

      // Hit wet wooden crate top -> spawn small splash ring & retire droplet
      if (d.pos.y <= NAGPUR_CRATE_TOP_Y_M + 0.001) {
        this.spawnSplash(d.pos.x, d.pos.z, d.baseRadiusM);
        d.active = false;
      }
    }

    // 5. Splash rings expanding & fading on the crate
    for (let i = 0; i < this.splashes.length; i++) {
      const sp = this.splashes[i];
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        sp.active = false;
        sp.alpha = 0;
        continue;
      }
      const k = sp.age / sp.maxAge;
      sp.radiusM = 0.002 + (sp.maxRadiusM - 0.002) * (1 - (1 - k) * (1 - k));
      sp.alpha = (1 - k) * (1 - k);
    }

    // 6. Condensation drops growing, merging when close, and sliding down the can
    for (let i = 0; i < this.condensation.length; i++) {
      const c = this.condensation[i];
      if (!c.sliding) {
        c.radiusM = Math.min(0.0026, c.radiusM + c.growRate * dt);
        // Critical Bond-like threshold: drop breaks free and slides down
        if (c.radiusM >= 0.00195) {
          c.sliding = true;
          c.vy = 0.004;
        }
      } else {
        // Gravity vs thin-film viscous drag along vertical can wall
        c.vy += (0.28 - 4.5 * c.vy) * dt;
        c.yM -= c.vy * dt;
        // Merge nearby drops along the sliding path
        for (let j = 0; j < this.condensation.length; j++) {
          if (i === j) continue;
          const o = this.condensation[j];
          if (Math.abs(o.yM - c.yM) < c.radiusM + o.radiusM && Math.abs(o.angle - c.angle) < 0.085) {
            c.radiusM = Math.min(0.0028, Math.cbrt(c.radiusM ** 3 + o.radiusM ** 3));
            o.yM = 0.025 + this.rng() * (NAGPUR_CAN_HEIGHT_M - 0.04);
            o.radiusM = 0.0005;
            o.sliding = false;
            o.vy = 0;
          }
        }
        if (c.yM < 0.012) {
          c.yM = NAGPUR_CAN_HEIGHT_M - 0.016 - this.rng() * 0.02;
          c.angle = this.rng() * Math.PI * 2;
          c.radiusM = 0.00055;
          c.sliding = false;
          c.vy = 0;
        }
      }
    }

    // 7. Fireflies gently drifting among the leaves during dusk
    for (let i = 0; i < this.fireflies.length; i++) {
      const ff = this.fireflies[i];
      ff.x = ff.baseX + Math.sin(t * ff.speed * 0.55 + ff.phase) * 0.018;
      ff.y = ff.baseY + Math.sin(t * ff.speed * 0.8 + ff.phase * 1.4) * 0.012;
      ff.z = ff.baseZ + Math.cos(t * ff.speed * 0.45 + ff.phase) * 0.015;
      ff.brightness = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * ff.speed * 1.8 + ff.phase), 2);
    }
  }

  private stepFlutterGroup(
    list: FlutterBody[],
    dt: number,
    t: number,
    windX: number,
    windZ: number,
    settle: number
  ): void {
    const rho = NAGPUR_PHYSICS.airDensityKgM3;
    const g = NAGPUR_PHYSICS.gravityMps2;

    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (settle > 0.02) {
        // Softly settle onto wooden crate top during outro 2.0–3.5 s
        const targetY = NAGPUR_CRATE_TOP_Y_M + 0.004;
        b.pos.x += (b.crateSeat.x - b.pos.x) * Math.min(1, dt * (2.2 * settle + 0.4));
        b.pos.z += (b.crateSeat.z - b.pos.z) * Math.min(1, dt * (2.2 * settle + 0.4));
        b.pos.y += (targetY - b.pos.y) * Math.min(1, dt * (2.6 * settle + 0.5));
        b.tiltX *= Math.exp(-dt * 4.0 * settle);
        b.tiltZ *= Math.exp(-dt * 4.0 * settle);
        b.yaw += (b.crateSeat.yaw - b.yaw) * Math.min(1, dt * 1.8 * settle);
        continue;
      }

      // Tilt-dependent aerodynamic lift & drag so objects flutter and never fall straight
      const sinTilt = Math.hypot(Math.sin(b.tiltX), Math.sin(b.tiltZ));
      const aoa = Math.asin(Math.min(1, sinTilt));
      const cd = 0.28 + 1.08 * Math.sin(aoa) * Math.sin(aoa);
      const cl = 0.85 * Math.sin(2 * aoa);

      const relVx = b.vel.x - windX;
      const relVy = b.vel.y;
      const relVz = b.vel.z - windZ;
      const relSpeed = Math.hypot(relVx, relVy, relVz) || 1e-4;

      const dragMag = 0.5 * rho * cd * b.areaM2 * relSpeed;
      const liftMag = 0.5 * rho * cl * b.areaM2 * relSpeed * relSpeed;
      const liftDirX = Math.sin(b.tiltZ);
      const liftDirZ = -Math.sin(b.tiltX);

      // Gentle buoyant orchard thermal holds blossoms & leaves floating through the hero loop
      const thermalY = 0.068 + 0.032 * Math.sin(t * 0.48 + b.phase);
      const fyBuoy = b.massKg * g + (thermalY - b.pos.y) * b.massKg * 3.8;
      const steer = computeLabelAndCanSteering(b.pos, b.radiusM);

      const ax = (-dragMag * relVx + liftMag * liftDirX) / b.massKg + steer.ax;
      const ay = (fyBuoy - b.massKg * g - dragMag * relVy + Math.abs(liftMag) * 0.35) / b.massKg + steer.ay;
      const az = (-dragMag * relVz + liftMag * liftDirZ) / b.massKg + steer.az;

      b.vel.x += ax * dt;
      b.vel.y += ay * dt;
      b.vel.z += az * dt;

      // Speed limit so motion stays graceful & physically bounded
      const spd = Math.hypot(b.vel.x, b.vel.y, b.vel.z);
      if (spd > NAGPUR_PHYSICS.steerMaxSpeedMps) {
        const sc = NAGPUR_PHYSICS.steerMaxSpeedMps / spd;
        b.vel.x *= sc;
        b.vel.y *= sc;
        b.vel.z *= sc;
      }

      b.pos.x += b.vel.x * dt;
      b.pos.y = Math.max(NAGPUR_CRATE_TOP_Y_M + 0.008, Math.min(0.155, b.pos.y + b.vel.y * dt));
      b.pos.z += b.vel.z * dt;

      // Soft wrap from far right back to far left wind inflow (only way off in the orchard breeze)
      if (b.pos.x > 0.21) {
        b.pos.x = -0.20;
        b.pos.y = 0.055 + Math.sin(b.phase + t) * 0.035;
      }

      // Tilt flutter oscillation coupled to horizontal wind
      b.angVelX += (-2.8 * b.tiltX - 1.1 * b.angVelX + Math.sin(t * 1.9 + b.phase) * 0.9) * dt;
      b.angVelZ += (-2.8 * b.tiltZ - 1.1 * b.angVelZ + Math.cos(t * 1.6 + b.phase) * 0.9) * dt;
      b.tiltX += b.angVelX * dt;
      b.tiltZ += b.angVelZ * dt;
      b.yaw += (0.28 + Math.sin(t * 0.7 + b.phase) * 0.18) * dt;
    }
  }

  private spawnSplash(x: number, z: number, dropletRadiusM: number): void {
    for (let i = 0; i < this.splashes.length; i++) {
      const sp = this.splashes[i];
      if (!sp.active) {
        sp.active = true;
        sp.x = x;
        sp.z = z;
        sp.radiusM = dropletRadiusM;
        sp.maxRadiusM = dropletRadiusM * 5.2;
        sp.alpha = 0.85;
        sp.age = 0;
        sp.maxAge = 0.55 + this.rng() * 0.25;
        return;
      }
    }
  }
}
