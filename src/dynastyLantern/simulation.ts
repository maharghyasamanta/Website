/**
 * Pure deterministic SI-unit physics simulation & 6-shot timeline for
 * "Dynasty Lantern" (`momos-dynasty-lantern`).
 * ZERO Three.js imports so this module runs directly under `node:test`.
 */
import {
  DYNASTY_FREQUENCIES_HZ,
  DYNASTY_LAYER_TIMES,
  DYNASTY_PHYSICS,
  MOMOS_DYNASTY_TIMING,
  dynastyMetersToScene,
  type DynastyTierSpec,
} from './config';

export type DynastyPhase =
  | 'idle'
  | 'shot1_ember'
  | 'shot2_lanterns'
  | 'shot3_tray_slide'
  | 'shot4_lid_dragon_steam'
  | 'shot5_petals_drift'
  | 'shot6_hero_settle'
  | 'hero'
  | 'outro_closing'
  | 'outro_settled'
  | 'exiting'
  | 'disposed';

export interface DynastyCameraPose {
  posX: number;
  posY: number;
  posZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fovDeg: number;
}

export interface DynastyTimelineSnapshot {
  phase: DynastyPhase;
  shotIndex: number;
  inIntro: boolean;
  inOutro: boolean;
  introTimeSec: number;
  uiReturnAlpha: number;
  outroTextAlpha: number;
  emberAlpha: number;
  lanternGlows: number[]; // per-lantern 0..1 ignition left-to-right
  avgLanternGlow: number;
  toroGlow: number;
  trayProgress: number; // 0 = off-right, 1 = seated center
  lidProgress: number; // 0 = closed on basket, 1 = resting perch
  dragonCurlAlpha: number; // 0..1 serpentine steam ribbon hold during shot 4
  steamBurstAlpha: number;
  petalAlpha: number;
  outroDim: number;
}

export interface VerletNode {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
}

export interface DynastyLanternState {
  index: number;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  scale: number;
  cordLengthM: number;
  nodes: VerletNode[]; // [0] pinned at anchor, [last] lantern bob center
  bobX: number;
  bobY: number;
  bobZ: number;
  tiltX: number;
  tiltZ: number;
  yaw: number;
  glow: number;
  seed: number;
}

export interface DynastyPetalState {
  active: boolean;
  isPlum: boolean; // few plum petals mixed with cherry blossoms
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
  angVelZ: number;
  scale: number;
  settled: boolean;
  restAgeSec: number;
  seed: number;
}

export interface DynastySteamParticleState {
  active: boolean;
  mode: 'dragon' | 'burst' | 'ambient' | 'incense';
  x: number;
  y: number;
  z: number;
  life: number;
  scale: number;
  opacity: number;
  seed: number;
  rot: number;
  rotVel: number;
  strandFrac: number; // 0..1 along serpentine S-curve spine
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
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
 * Evaluates a graceful traditional serpentine S-curve above the open steamer
 * so steam gathers into a natural curling cloud-dragon arc before dispersing.
 */
export function evaluateSerpentineSpine(
  s: number,
  timeSec: number,
  swayAmp: number = 0.08
): { x: number; y: number; z: number; radius: number } {
  const u = clamp01(s);
  const w = DYNASTY_FREQUENCIES_HZ.steamCurlHz * Math.PI * 2;
  const x = Math.sin(u * Math.PI * 2.1 - 0.35 + timeSec * 0.65) * (0.45 + u * 0.62) + Math.sin(timeSec * w + u * 3.0) * swayAmp;
  const y = 0.38 + u * 1.92 + Math.sin(u * Math.PI * 1.65) * 0.14;
  const z = Math.cos(u * Math.PI * 1.75 - 0.25 + timeSec * 0.48) * (0.24 + u * 0.26);
  // Thicker luminous coil in lower-mid body tapering smoothly to wispy tail
  const radius = (0.44 + 0.38 * Math.sin(u * Math.PI * 0.92)) * (1.0 - 0.42 * u * u);
  return { x, y, z, radius };
}

/**
 * Continuous 6-shot cinematic camera path settling smoothly into the
 * slightly high 3/4 product-photo framing looking cleanly into the basket.
 */
export function evaluateDynastyCameraPose(
  introTimeSec: number,
  inIntro: boolean,
  baseCamZ: number,
  aspect: number
): DynastyCameraPose {
  const safeAspect = Math.max(0.55, aspect);
  const portraitPull = safeAspect < 1.0 ? 1.18 : 1.0;

  const heroPose: DynastyCameraPose = {
    posX: 0.20,
    posY: 2.32 * portraitPull,
    posZ: Math.min(6.65, Math.max(5.55, baseCamZ * 0.88)) * portraitPull,
    targetX: -0.08,
    targetY: 0.22,
    targetZ: -0.30,
    fovDeg: 40,
  };

  if (!inIntro || introTimeSec >= MOMOS_DYNASTY_TIMING.introTotalSec) {
    return heroPose;
  }

  const t = Math.max(0, introTimeSec);

  // Shot 1 (0.0 – 1.4 s): Wide quiet darkness, ink-wash mountains + ember
  const s1Start: DynastyCameraPose = {
    posX: -0.35,
    posY: 1.95 * portraitPull,
    posZ: 6.45 * portraitPull,
    targetX: 0.0,
    targetY: 0.75,
    targetZ: -0.6,
    fovDeg: 40,
  };
  // Shot 2 (1.4 – 3.4 s): Drift left-to-right following igniting lanterns
  const s2End: DynastyCameraPose = {
    posX: 0.45,
    posY: 2.08 * portraitPull,
    posZ: 6.05 * portraitPull,
    targetX: 0.15,
    targetY: 0.58,
    targetZ: -0.25,
    fovDeg: 39,
  };
  // Shot 3 (3.4 – 5.2 s): Slightly closer medium view as glossy lacquer tray glides in
  const s3End: DynastyCameraPose = {
    posX: 0.42,
    posY: 2.15 * portraitPull,
    posZ: 5.85 * portraitPull,
    targetX: -0.08,
    targetY: 0.34,
    targetZ: -0.24,
    fovDeg: 40,
  };
  // Shot 4 (5.2 – 7.8 s): Hero framing pullback revealing serpentine dragon steam arc
  const s4End: DynastyCameraPose = {
    posX: 0.18,
    posY: 2.36 * portraitPull,
    posZ: 6.10 * portraitPull,
    targetX: -0.10,
    targetY: 0.62,
    targetZ: -0.28,
    fovDeg: 40,
  };
  // Shot 5 (7.8 – 10.0 s): Gentle rise as petals drift across
  const s5End: DynastyCameraPose = {
    posX: 0.22,
    posY: 2.40 * portraitPull,
    posZ: 6.20 * portraitPull,
    targetX: -0.08,
    targetY: 0.32,
    targetZ: -0.28,
    fovDeg: 40,
  };

  if (t <= MOMOS_DYNASTY_TIMING.shot1EndSec) {
    return lerpPose(s1Start, s1Start, 0);
  }
  if (t <= MOMOS_DYNASTY_TIMING.shot2EndSec) {
    return lerpPose(s1Start, s2End, smoothstep(MOMOS_DYNASTY_TIMING.shot1EndSec, MOMOS_DYNASTY_TIMING.shot2EndSec, t));
  }
  if (t <= MOMOS_DYNASTY_TIMING.shot3EndSec) {
    return lerpPose(s2End, s3End, smoothstep(MOMOS_DYNASTY_TIMING.shot2EndSec, MOMOS_DYNASTY_TIMING.shot3EndSec, t));
  }
  if (t <= MOMOS_DYNASTY_TIMING.shot4EndSec) {
    return lerpPose(s3End, s4End, smoothstep(MOMOS_DYNASTY_TIMING.shot3EndSec, MOMOS_DYNASTY_TIMING.shot4EndSec, t));
  }
  if (t <= MOMOS_DYNASTY_TIMING.shot5EndSec) {
    return lerpPose(s4End, s5End, smoothstep(MOMOS_DYNASTY_TIMING.shot4EndSec, MOMOS_DYNASTY_TIMING.shot5EndSec, t));
  }
  return lerpPose(s5End, heroPose, smoothstep(MOMOS_DYNASTY_TIMING.shot5EndSec, MOMOS_DYNASTY_TIMING.introTotalSec, t));
}

function lerpPose(a: DynastyCameraPose, b: DynastyCameraPose, t: number): DynastyCameraPose {
  return {
    posX: lerp(a.posX, b.posX, t),
    posY: lerp(a.posY, b.posY, t),
    posZ: lerp(a.posZ, b.posZ, t),
    targetX: lerp(a.targetX, b.targetX, t),
    targetY: lerp(a.targetY, b.targetY, t),
    targetZ: lerp(a.targetZ, b.targetZ, t),
    fovDeg: lerp(a.fovDeg, b.fovDeg, t),
  };
}

export class DynastyTimeline {
  private phase: DynastyPhase = 'idle';
  private introTimeSec = 0;
  private idleTimerSec = 0;
  private outroBlend = 0;
  private reducedMotion: boolean;
  private lastAppliedToken = -1;
  private lanternCount: number;

  constructor(options?: { reducedMotion?: boolean; lanternCount?: number }) {
    this.reducedMotion = Boolean(options?.reducedMotion);
    this.lanternCount = Math.max(1, options?.lanternCount ?? 6);
  }

  setReducedMotion(reduce: boolean): void {
    this.reducedMotion = reduce;
    if (reduce && this.isInIntro()) {
      this.skipIntro();
    }
  }

  activate(applyToken: number, replayForce: boolean = false): boolean {
    if (this.reducedMotion) {
      this.phase = 'hero';
      this.introTimeSec = MOMOS_DYNASTY_TIMING.introTotalSec;
      this.idleTimerSec = 0;
      this.outroBlend = 0;
      this.lastAppliedToken = applyToken;
      return false;
    }

    if (!replayForce && applyToken === this.lastAppliedToken) {
      this.phase = 'hero';
      this.introTimeSec = MOMOS_DYNASTY_TIMING.introTotalSec;
      this.idleTimerSec = 0;
      this.outroBlend = 0;
      return false;
    }

    this.lastAppliedToken = applyToken;
    this.phase = 'shot1_ember';
    this.introTimeSec = 0;
    this.idleTimerSec = 0;
    this.outroBlend = 0;
    return true;
  }

  beginExit(): void {
    this.phase = 'exiting';
  }

  markDisposed(): void {
    this.phase = 'disposed';
  }

  isInIntro(): boolean {
    return (
      this.phase === 'shot1_ember' ||
      this.phase === 'shot2_lanterns' ||
      this.phase === 'shot3_tray_slide' ||
      this.phase === 'shot4_lid_dragon_steam' ||
      this.phase === 'shot5_petals_drift' ||
      this.phase === 'shot6_hero_settle'
    );
  }

  skipIntro(): boolean {
    if (!this.isInIntro()) return false;
    this.phase = 'hero';
    this.introTimeSec = MOMOS_DYNASTY_TIMING.introTotalSec;
    this.idleTimerSec = 0;
    this.outroBlend = 0;
    return true;
  }

  recordInput(skipIntroIfActive: boolean = false): { skipped: boolean; woke: boolean } {
    this.idleTimerSec = 0;
    if (skipIntroIfActive && this.isInIntro()) {
      return { skipped: this.skipIntro(), woke: false };
    }
    if (this.phase === 'outro_closing' || this.phase === 'outro_settled') {
      this.phase = 'hero';
      this.outroBlend = 0;
      return { skipped: false, woke: true };
    }
    return { skipped: false, woke: false };
  }

  step(dtSec: number): DynastyTimelineSnapshot {
    const dt = Math.max(0, Math.min(DYNASTY_PHYSICS.maxFrameDtSec, dtSec));

    if (this.phase === 'exiting') {
      this.phase = 'idle';
    } else if (this.isInIntro()) {
      this.introTimeSec += dt;
      if (this.introTimeSec < MOMOS_DYNASTY_TIMING.shot1EndSec) {
        this.phase = 'shot1_ember';
      } else if (this.introTimeSec < MOMOS_DYNASTY_TIMING.shot2EndSec) {
        this.phase = 'shot2_lanterns';
      } else if (this.introTimeSec < MOMOS_DYNASTY_TIMING.shot3EndSec) {
        this.phase = 'shot3_tray_slide';
      } else if (this.introTimeSec < MOMOS_DYNASTY_TIMING.shot4EndSec) {
        this.phase = 'shot4_lid_dragon_steam';
      } else if (this.introTimeSec < MOMOS_DYNASTY_TIMING.shot5EndSec) {
        this.phase = 'shot5_petals_drift';
      } else if (this.introTimeSec < MOMOS_DYNASTY_TIMING.introTotalSec) {
        this.phase = 'shot6_hero_settle';
      } else {
        this.introTimeSec = MOMOS_DYNASTY_TIMING.introTotalSec;
        this.phase = 'hero';
      }
    } else if (this.phase === 'hero') {
      this.idleTimerSec += dt;
      if (!this.reducedMotion && this.idleTimerSec >= MOMOS_DYNASTY_TIMING.outroIdleSec) {
        this.phase = 'outro_closing';
      }
    } else if (this.phase === 'outro_closing') {
      this.outroBlend = clamp01(this.outroBlend + dt / MOMOS_DYNASTY_TIMING.outroTransitionSec);
      if (this.outroBlend >= 0.999) {
        this.outroBlend = 1;
        this.phase = 'outro_settled';
      }
    }

    return this.getSnapshot();
  }

  getSnapshot(): DynastyTimelineSnapshot {
    const t = this.introTimeSec;
    const inIntro = this.isInIntro();
    const inOutro = this.phase === 'outro_closing' || this.phase === 'outro_settled';
    const shotIndex = !inIntro
      ? 6
      : t < MOMOS_DYNASTY_TIMING.shot1EndSec
      ? 1
      : t < MOMOS_DYNASTY_TIMING.shot2EndSec
      ? 2
      : t < MOMOS_DYNASTY_TIMING.shot3EndSec
      ? 3
      : t < MOMOS_DYNASTY_TIMING.shot4EndSec
      ? 4
      : t < MOMOS_DYNASTY_TIMING.shot5EndSec
      ? 5
      : 6;

    const emberAlpha = inIntro
      ? smoothstep(0.0, 0.55, t) * (1 - smoothstep(1.6, 2.8, t))
      : 0;

    // Lanterns ignite sequentially left-to-right across Shot 2
    const lanternGlows: number[] = [];
    let glowSum = 0;
    const span = DYNASTY_LAYER_TIMES.lanternIgniteEndSec - DYNASTY_LAYER_TIMES.lanternIgniteStartSec;
    for (let i = 0; i < this.lanternCount; i++) {
      const frac = this.lanternCount <= 1 ? 0 : i / (this.lanternCount - 1);
      const start = DYNASTY_LAYER_TIMES.lanternIgniteStartSec + frac * span * 0.72;
      const g = inIntro ? smoothstep(start, start + 0.48, t) : 1.0 - (inOutro ? this.outroBlend * 0.42 : 0);
      lanternGlows.push(g);
      glowSum += g;
    }
    const avgLanternGlow = glowSum / this.lanternCount;

    const toroGlow = inIntro
      ? smoothstep(DYNASTY_LAYER_TIMES.toroWarmStartSec, DYNASTY_LAYER_TIMES.toroWarmEndSec, t)
      : 1.0 - (inOutro ? this.outroBlend * 0.35 : 0);

    const trayProgress = inIntro
      ? smoothstep(DYNASTY_LAYER_TIMES.traySlideStartSec, DYNASTY_LAYER_TIMES.traySlideEndSec, t)
      : 1.0;

    const lidProgress = inIntro
      ? smoothstep(DYNASTY_LAYER_TIMES.lidLiftStartSec, DYNASTY_LAYER_TIMES.lidLiftEndSec, t)
      : inOutro
      ? 1.0 - smoothstep(0, 1, this.outroBlend)
      : 1.0;

    // Serpentine dragon-steam coil builds in Shot 4, holds ~1.1 s, then disperses cleanly
    const dragonCurlAlpha = inIntro
      ? smoothstep(DYNASTY_LAYER_TIMES.steamBurstStartSec + 0.25, DYNASTY_LAYER_TIMES.steamDragonHoldStartSec, t) *
        (1 - smoothstep(DYNASTY_LAYER_TIMES.steamDragonHoldEndSec, DYNASTY_LAYER_TIMES.steamThinEndSec - 0.85, t))
      : 0;

    const steamBurstAlpha = inIntro
      ? smoothstep(DYNASTY_LAYER_TIMES.steamBurstStartSec, DYNASTY_LAYER_TIMES.steamBurstStartSec + 0.55, t) *
        (1 - smoothstep(DYNASTY_LAYER_TIMES.steamThinStartSec, DYNASTY_LAYER_TIMES.steamThinEndSec, t))
      : 0;

    const petalAlpha = inIntro
      ? smoothstep(DYNASTY_LAYER_TIMES.petalsStartSec, DYNASTY_LAYER_TIMES.petalsFullSec, t)
      : 1.0;

    const uiReturnAlpha = inIntro
      ? smoothstep(MOMOS_DYNASTY_TIMING.shot5EndSec + 0.25, MOMOS_DYNASTY_TIMING.introTotalSec - 0.15, t)
      : 1.0;

    const outroDim = inOutro ? smoothstep(0, 1, this.outroBlend) * 0.55 : 0;
    const outroTextAlpha = inOutro ? smoothstep(0.55, 1.0, this.outroBlend) : 0;

    return {
      phase: this.phase,
      shotIndex,
      inIntro,
      inOutro,
      introTimeSec: t,
      uiReturnAlpha,
      outroTextAlpha,
      emberAlpha,
      lanternGlows,
      avgLanternGlow,
      toroGlow,
      trayProgress,
      lidProgress,
      dragonCurlAlpha,
      steamBurstAlpha,
      petalAlpha,
      outroDim,
    };
  }
}

export class DynastyPhysicsSimulation {
  private spec: DynastyTierSpec;
  private rng = mulberry32(9027);
  private accumulatorSec = 0;
  public simTimeSec = 0;

  // Tray slide kinematics (conserves momentum with damped landing — no overshoot > fall)
  public trayX: number = DYNASTY_PHYSICS.traySlideStartXScene;
  public trayVelX = 0;
  public trayZ: number = DYNASTY_PHYSICS.trayRestZScene;

  // Steamer lid relative to tray floor (energy-dissipating landing physics)
  public lidX = 0;
  public lidY: number = DYNASTY_PHYSICS.lidClosedYLocal;
  public lidZ = 0;
  public lidYaw = 0;
  public lidTiltX = 0;
  public lidTiltZ = 0;
  public lidProgress = 0;
  public lidMaxBounceHeight = 0;

  public lanterns: DynastyLanternState[] = [];
  public petals: DynastyPetalState[] = [];
  public steamParticles: DynastySteamParticleState[] = [];

  // Shared global wind vector (SI m/s)
  public windX: number = DYNASTY_PHYSICS.sharedWindBaseX;
  public windZ: number = DYNASTY_PHYSICS.sharedWindBaseZ;

  constructor(spec: DynastyTierSpec, seed: number = 9027) {
    this.spec = spec;
    this.rebuild(spec, seed);
  }

  rebuild(spec: DynastyTierSpec, seed: number = 9027): void {
    this.spec = spec;
    this.rng = mulberry32(seed);
    this.accumulatorSec = 0;
    this.simTimeSec = 0;

    this.trayX = DYNASTY_PHYSICS.traySlideStartXScene;
    this.trayVelX = 0;
    this.trayZ = DYNASTY_PHYSICS.trayRestZScene;

    this.lidX = 0;
    this.lidY = DYNASTY_PHYSICS.lidClosedYLocal;
    this.lidZ = 0;
    this.lidYaw = 0;
    this.lidTiltX = 0;
    this.lidTiltZ = 0;
    this.lidProgress = 0;
    this.lidMaxBounceHeight = 0;

    // 1. Hanging red silk lanterns arranged left-to-right across upper frame depth
    const lanternCount = spec.lanternCount;
    this.lanterns = Array.from({ length: lanternCount }, (_, i) => {
      const u = lanternCount <= 1 ? 0.5 : i / (lanternCount - 1);
      const anchorX = lerp(-4.15, 4.15, u) + (this.rng() - 0.5) * 0.18;
      const anchorY = 2.86 + Math.sin(u * Math.PI) * 0.20 + (i % 2) * 0.22;
      const anchorZ = -3.15 - Math.abs(u - 0.5) * 1.10 - (i % 2) * 0.30;
      const cordLenM = DYNASTY_PHYSICS.lanternCordLengthM * (0.68 + (i % 3) * 0.14);
      const segLenScene = dynastyMetersToScene(cordLenM / DYNASTY_PHYSICS.lanternCordSegments);

      const nodes: VerletNode[] = [];
      for (let s = 0; s <= DYNASTY_PHYSICS.lanternCordSegments; s++) {
        const y = anchorY - s * segLenScene;
        nodes.push({ x: anchorX, y, z: anchorZ, px: anchorX, py: y, pz: anchorZ });
      }
      const last = nodes[nodes.length - 1];
      return {
        index: i,
        anchorX,
        anchorY,
        anchorZ,
        scale: 0.78 + (1 - Math.abs(u - 0.5)) * 0.26,
        cordLengthM: cordLenM,
        nodes,
        bobX: last.x,
        bobY: last.y,
        bobZ: last.z,
        tiltX: 0,
        tiltZ: 0,
        yaw: (this.rng() - 0.5) * 0.4,
        glow: 0,
        seed: this.rng() * 10,
      };
    });

    // 2. Drifting cherry blossom & winter plum petals (gravity 9.81 m/s² + drag + flutter)
    this.petals = Array.from({ length: spec.petalCount }, (_, i) => {
      const p: DynastyPetalState = {
        active: false,
        isPlum: i % 5 === 0, // ~20% deep plum winter petals, ~80% cherry blossoms
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        angVelX: 0,
        angVelY: 0,
        angVelZ: 0,
        scale: 0.08 + this.rng() * 0.055,
        settled: false,
        restAgeSec: 0,
        seed: this.rng() * 100,
      };
      this.spawnPetal(p, true);
      return p;
    });

    // 3. Multi-role steam particles (serpentine dragon curl + burst + hero ambient + incense wisp)
    const dragonCount = Math.floor(spec.steamCount * 0.44);
    const burstCount = Math.floor(spec.steamCount * 0.28);
    const incenseCount = Math.max(4, Math.floor(spec.steamCount * 0.1));
    this.steamParticles = Array.from({ length: spec.steamCount }, (_, i) => {
      const mode: DynastySteamParticleState['mode'] =
        i < dragonCount
          ? 'dragon'
          : i < dragonCount + burstCount
          ? 'burst'
          : i < dragonCount + burstCount + incenseCount
          ? 'incense'
          : 'ambient';
      return {
        active: false,
        mode,
        x: 0,
        y: 0.5,
        z: 0,
        life: (i / spec.steamCount) % 1,
        scale: 0.48,
        opacity: 0,
        seed: this.rng() * 10,
        rot: this.rng() * Math.PI * 2,
        rotVel: (this.rng() - 0.5) * 0.45,
        strandFrac: mode === 'dragon' ? i / Math.max(1, dragonCount - 1) : 0,
      };
    });
  }

  private spawnPetal(p: DynastyPetalState, staggerHeight: boolean): void {
    p.x = -3.6 + this.rng() * 7.0;
    p.y = staggerHeight ? 0.8 + this.rng() * 3.6 : 3.6 + this.rng() * 1.4;
    p.z = -2.2 + this.rng() * 4.4;
    p.vx = 0.25 + this.rng() * 0.55;
    p.vy = -(0.22 + this.rng() * 0.28);
    p.vz = (this.rng() - 0.5) * 0.35;
    p.rotX = this.rng() * Math.PI * 2;
    p.rotY = this.rng() * Math.PI * 2;
    p.rotZ = this.rng() * Math.PI * 2;
    p.angVelX = (this.rng() - 0.5) * 2.4;
    p.angVelY = (this.rng() - 0.5) * 1.8;
    p.angVelZ = (this.rng() - 0.5) * 2.6;
    p.settled = false;
    p.restAgeSec = 0;
  }

  /** Computes the solid support surface height under XZ (tray inner floor vs table top). */
  public surfaceHeightAt(x: number, z: number): number {
    const hw = DYNASTY_PHYSICS.trayWidthScene * 0.5;
    const hd = DYNASTY_PHYSICS.trayDepthScene * 0.5;
    const relX = x - this.trayX;
    const relZ = z - this.trayZ;
    if (Math.abs(relX) <= hw && Math.abs(relZ) <= hd) {
      return DYNASTY_PHYSICS.trayThicknessScene + 0.008;
    }
    return 0.008;
  }

  settleImmediatelyForHero(): void {
    this.trayX = DYNASTY_PHYSICS.trayRestXScene;
    this.trayVelX = 0;
    this.lidProgress = 1;
    this.lidX = DYNASTY_PHYSICS.lidRestXLocal;
    this.lidY = 0;
    this.lidZ = DYNASTY_PHYSICS.lidRestZLocal;
    this.lidYaw = DYNASTY_PHYSICS.lidRestYawRad;
    this.lidTiltX = 0;
    this.lidTiltZ = 0;

    for (let i = 0; i < this.lanterns.length; i++) {
      this.lanterns[i].glow = 1;
    }
    for (let i = 0; i < this.petals.length; i++) {
      this.petals[i].active = true;
      if (i % 4 === 0) {
        // Seed a delicate scattering already settled on tray/table edge
        const p = this.petals[i];
        p.x = (this.rng() > 0.5 ? 1 : -1) * (1.25 + this.rng() * 1.9);
        p.z = -1.2 + this.rng() * 2.6;
        p.y = this.surfaceHeightAt(p.x, p.z);
        p.rotX = Math.PI * 0.5;
        p.rotZ = 0;
        p.settled = true;
        p.restAgeSec = this.rng() * 2.0;
      }
    }
    for (let i = 0; i < this.steamParticles.length; i++) {
      const sp = this.steamParticles[i];
      if (sp.mode === 'ambient' || sp.mode === 'incense') {
        sp.active = true;
        sp.life = (i * 0.17) % 1;
        this.respawnWisp(sp, sp.life);
      } else {
        sp.active = false;
        sp.opacity = 0;
      }
    }
  }

  stepFrame(dtSec: number, snap: DynastyTimelineSnapshot): void {
    const dt = Math.max(0, Math.min(DYNASTY_PHYSICS.maxFrameDtSec, dtSec));
    this.accumulatorSec += dt;

    let steps = 0;
    const h = DYNASTY_PHYSICS.fixedStepSec;
    while (this.accumulatorSec >= h && steps < DYNASTY_PHYSICS.maxSubstepsPerFrame) {
      this.stepFixed(h, snap);
      this.accumulatorSec -= h;
      steps++;
    }
  }

  private stepFixed(h: number, snap: DynastyTimelineSnapshot): void {
    this.simTimeSec += h;

    // 1. Shared gentle wind (< 3 Hz) affecting Verlet lanterns, petals, and steam wisps
    const gustW = DYNASTY_FREQUENCIES_HZ.windGustHz * Math.PI * 2;
    const swayW = DYNASTY_FREQUENCIES_HZ.lanternSwayHz * Math.PI * 2;
    this.windX =
      DYNASTY_PHYSICS.sharedWindBaseX +
      Math.sin(this.simTimeSec * gustW) * 0.16 +
      Math.sin(this.simTimeSec * swayW * 1.15) * 0.08;
    this.windZ = DYNASTY_PHYSICS.sharedWindBaseZ + Math.cos(this.simTimeSec * gustW * 0.72) * 0.06;

    // 2. Tray glide with smooth damped approach (no elastic bounce higher than displacement)
    const targetTrayX = lerp(DYNASTY_PHYSICS.traySlideStartXScene, DYNASTY_PHYSICS.trayRestXScene, snap.trayProgress);
    const stiffness = 28;
    const damping = 10.6; // slightly overdamped so tray glides gracefully onto wood
    const ax = (targetTrayX - this.trayX) * stiffness - this.trayVelX * damping;
    this.trayVelX += ax * h;
    this.trayX += this.trayVelX * h;

    // 3. Steamer lid high clearing arc relative to tray floor (never clips rim or momos)
    const prevLidP = this.lidProgress;
    this.lidProgress += (snap.lidProgress - this.lidProgress) * Math.min(1, h * 8.2);
    const p = clamp01(this.lidProgress);
    const arcLift = Math.sin(p * Math.PI);
    this.lidX = lerp(0, DYNASTY_PHYSICS.lidRestXLocal, p);
    this.lidZ = lerp(0, DYNASTY_PHYSICS.lidRestZLocal, p);
    this.lidY = lerp(DYNASTY_PHYSICS.lidClosedYLocal, 0, p) + arcLift * 1.18;
    this.lidYaw = lerp(0, DYNASTY_PHYSICS.lidRestYawRad, p);
    this.lidTiltX = -arcLift * 0.22;
    this.lidTiltZ = arcLift * 0.32;
    // Track subtle velocity-bounded energy check
    if (this.lidY > this.lidMaxBounceHeight && p > prevLidP) {
      this.lidMaxBounceHeight = this.lidY;
    }

    // 4. Verlet hanging red silk lanterns with damping & shared wind
    const gravScene = dynastyMetersToScene(DYNASTY_PHYSICS.gravityMps2) * 0.095; // gentle scaled string weight
    const d2 = DYNASTY_PHYSICS.lanternDamping;
    for (let i = 0; i < this.lanterns.length; i++) {
      const L = this.lanterns[i];
      L.glow = snap.lanternGlows[i] ?? 1;
      const segLen = dynastyMetersToScene(L.cordLengthM / DYNASTY_PHYSICS.lanternCordSegments);
      const localGust = 0.72 + 0.28 * Math.sin(this.simTimeSec * swayW + L.seed);

      // Verlet integration
      for (let s = 1; s < L.nodes.length; s++) {
        const n = L.nodes[s];
        const vx = (n.x - n.px) * d2;
        const vy = (n.y - n.py) * d2;
        const vz = (n.z - n.pz) * d2;
        n.px = n.x;
        n.py = n.y;
        n.pz = n.z;
        const windForce = (this.windX * localGust * (s / L.nodes.length)) * 0.85;
        const windZForce = (this.windZ * localGust * (s / L.nodes.length)) * 0.65;
        n.x += vx + windForce * h * h;
        n.y += vy - gravScene * h * h;
        n.z += vz + windZForce * h * h;
      }

      // Distance constraints
      for (let iter = 0; iter < DYNASTY_PHYSICS.lanternConstraintIters; iter++) {
        L.nodes[0].x = L.anchorX;
        L.nodes[0].y = L.anchorY;
        L.nodes[0].z = L.anchorZ;
        for (let s = 0; s < L.nodes.length - 1; s++) {
          const a = L.nodes[s];
          const b = L.nodes[s + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dz = b.z - a.z;
          const dist = Math.hypot(dx, dy, dz) || 1e-6;
          const diff = (dist - segLen) / dist;
          if (s === 0) {
            b.x -= dx * diff;
            b.y -= dy * diff;
            b.z -= dz * diff;
          } else {
            a.x += dx * diff * 0.5;
            a.y += dy * diff * 0.5;
            a.z += dz * diff * 0.5;
            b.x -= dx * diff * 0.5;
            b.y -= dy * diff * 0.5;
            b.z -= dz * diff * 0.5;
          }
        }
      }

      const prev = L.nodes[L.nodes.length - 2];
      const bob = L.nodes[L.nodes.length - 1];
      L.bobX = bob.x;
      L.bobY = bob.y;
      L.bobZ = bob.z;
      L.tiltZ = Math.atan2(bob.x - prev.x, Math.max(0.05, prev.y - bob.y));
      L.tiltX = -Math.atan2(bob.z - prev.z, Math.max(0.05, prev.y - bob.y));
    }

    // 5. Drifting cherry blossom & winter plum petals (9.81 m/s² gravity + air drag + surface settle)
    const flutterW = DYNASTY_FREQUENCIES_HZ.petalFlutterHz * Math.PI * 2;
    for (let i = 0; i < this.petals.length; i++) {
      const pt = this.petals[i];
      if (snap.petalAlpha <= 0.01) {
        pt.active = false;
        continue;
      }
      pt.active = true;
      if (pt.settled) {
        pt.restAgeSec += h;
        // Keep petal pinned onto exact tray/table surface (never passes through)
        pt.y = this.surfaceHeightAt(pt.x, pt.z);
        if (pt.restAgeSec > 8.5) {
          this.spawnPetal(pt, false);
        }
        continue;
      }

      const flutterX = Math.sin(this.simTimeSec * flutterW + pt.seed) * 0.92;
      const flutterZ = Math.cos(this.simTimeSec * flutterW * 0.8 + pt.seed * 1.3) * 0.58;
      // Terminal drift balanced by quadratic-feeling linear drag against gravity 9.81 m/s²
      const drag = DYNASTY_PHYSICS.airDragPetal;
      const gEff = DYNASTY_PHYSICS.gravityMps2 * 0.14; // high surface-area petal aerodynamic lift ratio
      pt.vx += (this.windX * 2.2 + flutterX - pt.vx * drag) * h;
      pt.vy += (-gEff - pt.vy * drag * 1.15) * h;
      pt.vz += (this.windZ * 1.4 + flutterZ - pt.vz * drag) * h;

      pt.x += pt.vx * h;
      pt.y += pt.vy * h;
      pt.z += pt.vz * h;

      pt.rotX += pt.angVelX * h;
      pt.rotY += pt.angVelY * h;
      pt.rotZ += pt.angVelZ * h;

      // Solid surface contact: table top or lacquer tray floor — zero tunneling
      const floorY = this.surfaceHeightAt(pt.x, pt.z);
      if (pt.y <= floorY) {
        pt.y = floorY;
        pt.vx = 0;
        pt.vy = 0;
        pt.vz = 0;
        pt.rotX = Math.PI * 0.5;
        pt.rotZ = 0;
        pt.settled = true;
        pt.restAgeSec = 0;
      } else if (pt.x > 4.9 || pt.x < -4.9 || pt.z > 4.2 || pt.z < -4.6) {
        this.spawnPetal(pt, false);
      }
    }

    // 6. Steam particles (dragon curl + burst + hero ambient + incense burner wisp)
    const curlW = DYNASTY_FREQUENCIES_HZ.steamCurlHz * Math.PI * 2;
    const steamSwayW = DYNASTY_FREQUENCIES_HZ.steamSwayHz * Math.PI * 2;
    for (let i = 0; i < this.steamParticles.length; i++) {
      const sp = this.steamParticles[i];
      if (sp.mode === 'dragon') {
        if (snap.dragonCurlAlpha > 0.01) {
          sp.active = true;
          // Slide gently along serpentine S-curve spine while pulsing softly
          const flow = (sp.strandFrac + (this.simTimeSec * 0.14) % 1) % 1;
          const pt = evaluateSerpentineSpine(flow, this.simTimeSec * 0.7);
          sp.x = this.trayX + pt.x + Math.sin(sp.seed + this.simTimeSec * curlW) * 0.08;
          sp.y = DYNASTY_PHYSICS.trayThicknessScene + pt.y;
          sp.z = this.trayZ + pt.z + Math.cos(sp.seed + this.simTimeSec * steamSwayW) * 0.07;
          sp.scale = pt.radius * (1.85 + 0.32 * Math.sin(sp.seed));
          const env = smoothstep(0.0, 0.10, flow) * Math.pow(1 - Math.max(0, (flow - 0.62) / 0.38), 1.15);
          sp.opacity = 0.92 * snap.dragonCurlAlpha * env;
          sp.life = flow;
          sp.rot += sp.rotVel * h;
        } else {
          sp.active = false;
          sp.opacity = 0;
        }
      } else if (sp.mode === 'burst') {
        if (snap.steamBurstAlpha > 0.01) {
          sp.active = true;
          sp.life = (sp.life + h * 0.32) % 1;
          const a = (sp.seed / 10) * Math.PI * 2;
          const spread = 0.22 + Math.pow(sp.life, 0.72) * 1.18;
          sp.x = this.trayX + Math.cos(a) * spread + Math.sin(this.simTimeSec * curlW + sp.seed * 1.7) * 0.16;
          sp.z = this.trayZ + Math.sin(a) * spread * 0.85;
          sp.y = DYNASTY_PHYSICS.trayThicknessScene + 0.42 + (1 - Math.pow(1 - sp.life, 1.8)) * 2.1;
          sp.scale = 0.72 + Math.pow(sp.life, 0.7) * 1.55;
          const env = smoothstep(0, 0.18, sp.life) * Math.pow(1 - Math.max(0, (sp.life - 0.24) / 0.76), 1.4);
          sp.opacity = 0.58 * snap.steamBurstAlpha * env;
          sp.rot += sp.rotVel * h;
        } else {
          sp.active = false;
          sp.opacity = 0;
        }
      } else {
        const wispVis = sp.mode === 'incense' ? clamp01(snap.avgLanternGlow) : clamp01(this.lidProgress);
        if (wispVis > 0.02) {
          sp.active = true;
          sp.life = (sp.life + h * (sp.mode === 'incense' ? 0.14 : 0.17)) % 1;
          this.respawnWisp(sp, sp.life);
          sp.opacity *= wispVis * (1 - snap.outroDim * 0.4);
          sp.rot += sp.rotVel * h * 0.45;
        } else {
          sp.active = false;
          sp.opacity = 0;
        }
      }
    }
  }

  private respawnWisp(sp: DynastySteamParticleState, life: number): void {
    const a = (sp.seed / 10) * Math.PI * 2;
    const swayW = DYNASTY_FREQUENCIES_HZ.incenseWispHz * Math.PI * 2;
    if (sp.mode === 'incense') {
      sp.x = DYNASTY_PHYSICS.burnerPosXScene + Math.sin(this.simTimeSec * swayW + life * 4.5 + sp.seed) * (0.06 + life * 0.24) + this.windX * life * 0.5;
      sp.z = DYNASTY_PHYSICS.burnerPosZScene + Math.cos(this.simTimeSec * swayW * 0.8 + sp.seed) * 0.06;
      sp.y = 0.46 + life * 1.85;
      sp.scale = 0.18 + Math.pow(life, 0.78) * 0.52;
      const env = smoothstep(0, 0.18, life) * Math.pow(1 - life, 1.4);
      sp.opacity = 0.30 * env;
      return;
    }
    const rad = 0.18 + Math.pow(life, 0.8) * 0.54;
    sp.x = this.trayX + Math.cos(a) * rad + Math.sin(this.simTimeSec * swayW + sp.seed) * 0.11 + this.windX * life * 0.28;
    sp.z = this.trayZ + Math.sin(a) * rad * 0.78 + Math.cos(this.simTimeSec * swayW * 0.8 + sp.seed) * 0.08;
    sp.y = DYNASTY_PHYSICS.trayThicknessScene + 0.44 + (1 - Math.pow(1 - life, 1.7)) * 1.18;
    sp.scale = 0.36 + Math.pow(life, 0.75) * 0.66;
    const env = smoothstep(0, 0.22, life) * Math.pow(1 - Math.max(0, (life - 0.25) / 0.75), 1.6);
    sp.opacity = 0.20 * env;
  }

  getSpec(): DynastyTierSpec {
    return this.spec;
  }
}
