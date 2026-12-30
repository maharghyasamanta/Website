/**
 * Pure deterministic simulation and 4-shot timeline for "Bamboo Unveil"
 * (Veg Steamed Momos: flavor `momos`, skin `momos-bamboo-unveil`).
 * Zero Three.js imports so this module runs directly under `node:test`.
 */
import {
  BAMBOO_FREQUENCIES_HZ,
  BAMBOO_LAYER_TIMES,
  BAMBOO_PHYSICS,
  BAMBOO_TIMING,
  type BambooTierSpec,
} from './config';

export type BambooPhase =
  | 'idle'
  | 'shot1_closed'
  | 'shot2_lift'
  | 'shot3_settle'
  | 'shot4_hero_arrive'
  | 'hero'
  | 'outro_closing'
  | 'outro_settled'
  | 'exiting'
  | 'disposed';

export interface BambooCameraPose {
  posX: number;
  posY: number;
  posZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fovDeg: number;
}

export interface BambooTimelineSnapshot {
  phase: BambooPhase;
  shotIndex: number;
  inIntro: boolean;
  inOutro: boolean;
  introTimeSec: number;
  uiReturnAlpha: number;
  outroTextAlpha: number;
  outroLidClosed: number;
  steamBurstAlpha: number;
  seamHissAlpha: number;
  steamTintDim: number;
}

export interface BambooSteamParticleState {
  active: boolean;
  mode: 'seam' | 'burst' | 'ambient';
  x: number;
  y: number;
  z: number;
  life: number;
  ageSec: number;
  maxAgeSec: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  opacity: number;
  seed: number;
  rot: number;
  rotVel: number;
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
 * Evaluates the smooth cinematic camera path across the 4-shot sequence,
 * ending at the exact elevated 3/4 product-photo hero framing (continuous handoff to OrbitControls).
 */
export function evaluateBambooCameraPose(
  introTimeSec: number,
  inIntro: boolean,
  baseCamZ: number,
  aspect: number
): BambooCameraPose {
  const safeAspect = Math.max(0.55, aspect);
  const portraitPull = safeAspect < 1.0 ? 1.15 : 1.0;

  // Exact hero pose matching the reference product photo (elevated 3/4 framing steamer clearly above title overlay)
  const heroPose: BambooCameraPose = {
    posX: 0.26,
    posY: 3.55 * portraitPull,
    posZ: Math.min(5.6, Math.max(4.4, baseCamZ * 0.72)) * portraitPull,
    targetX: -0.06,
    targetY: -0.44,
    targetZ: 0.08,
    fovDeg: 38,
  };

  if (!inIntro || introTimeSec >= BAMBOO_TIMING.introTotalSec) {
    return heroPose;
  }

  const t = Math.max(0, introTimeSec);

  // Shot 1 (0.0 – 2.2s): Intimate low-3/4 close-up on the closed steamer seam hissing steam
  const shot1Start: BambooCameraPose = {
    posX: 0.92,
    posY: 1.56,
    posZ: 3.25 * portraitPull,
    targetX: 0.0,
    targetY: 0.16,
    targetZ: 0.0,
    fovDeg: 34,
  };
  const shot1End: BambooCameraPose = {
    posX: 0.68,
    posY: 1.72,
    posZ: 3.05 * portraitPull,
    targetX: 0.0,
    targetY: 0.20,
    targetZ: 0.0,
    fovDeg: 34,
  };

  // Shot 2 (2.2 – 5.2s): Slightly wider dramatic pull back as lid lifts & steam blooms
  const shot2End: BambooCameraPose = {
    posX: 0.44,
    posY: 2.68 * portraitPull,
    posZ: 3.85 * portraitPull,
    targetX: -0.18,
    targetY: 0.34,
    targetZ: -0.12,
    fovDeg: 37,
  };

  if (t <= BAMBOO_TIMING.shot1EndSec) {
    const k = smoothstep(0, BAMBOO_TIMING.shot1EndSec, t);
    return lerpPose(shot1Start, shot1End, k);
  }
  if (t <= BAMBOO_TIMING.shot2EndSec) {
    const k = smoothstep(BAMBOO_TIMING.shot1EndSec, BAMBOO_TIMING.shot2EndSec, t);
    return lerpPose(shot1End, shot2End, k);
  }
  const k = smoothstep(BAMBOO_TIMING.shot2EndSec, BAMBOO_TIMING.introTotalSec, t);
  return lerpPose(shot2End, heroPose, k);
}

function lerpPose(a: BambooCameraPose, b: BambooCameraPose, t: number): BambooCameraPose {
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

export class BambooTimeline {
  private phase: BambooPhase = 'idle';
  private introTimeSec = 0;
  private idleTimerSec = 0;
  private outroBlend = 0;
  private reducedMotion: boolean;
  private lastAppliedToken = -1;

  constructor(options?: { reducedMotion?: boolean }) {
    this.reducedMotion = Boolean(options?.reducedMotion);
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
      this.introTimeSec = BAMBOO_TIMING.introTotalSec;
      this.idleTimerSec = 0;
      this.outroBlend = 0;
      this.lastAppliedToken = applyToken;
      return false;
    }

    if (!replayForce && applyToken === this.lastAppliedToken) {
      this.phase = 'hero';
      this.introTimeSec = BAMBOO_TIMING.introTotalSec;
      this.idleTimerSec = 0;
      this.outroBlend = 0;
      return false;
    }

    this.lastAppliedToken = applyToken;
    this.phase = 'shot1_closed';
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
      this.phase === 'shot1_closed' ||
      this.phase === 'shot2_lift' ||
      this.phase === 'shot3_settle' ||
      this.phase === 'shot4_hero_arrive'
    );
  }

  skipIntro(): boolean {
    if (!this.isInIntro()) return false;
    this.phase = 'hero';
    this.introTimeSec = BAMBOO_TIMING.introTotalSec;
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

  step(dtSec: number): BambooTimelineSnapshot {
    const dt = Math.max(0, Math.min(BAMBOO_PHYSICS.maxFrameDtSec, dtSec));

    if (this.phase === 'exiting') {
      this.phase = 'idle';
    } else if (this.isInIntro()) {
      this.introTimeSec += dt;
      if (this.introTimeSec < BAMBOO_TIMING.shot1EndSec) {
        this.phase = 'shot1_closed';
      } else if (this.introTimeSec < BAMBOO_TIMING.shot2EndSec) {
        this.phase = 'shot2_lift';
      } else if (this.introTimeSec < BAMBOO_TIMING.shot3EndSec) {
        this.phase = 'shot3_settle';
      } else if (this.introTimeSec < BAMBOO_TIMING.introTotalSec) {
        this.phase = 'shot4_hero_arrive';
      } else {
        this.introTimeSec = BAMBOO_TIMING.introTotalSec;
        this.phase = 'hero';
      }
    } else if (this.phase === 'hero') {
      this.idleTimerSec += dt;
      if (!this.reducedMotion && this.idleTimerSec >= BAMBOO_TIMING.outroIdleSec) {
        this.phase = 'outro_closing';
      }
    } else if (this.phase === 'outro_closing') {
      this.outroBlend = clamp01(this.outroBlend + dt / BAMBOO_TIMING.outroTransitionSec);
      if (this.outroBlend >= 0.999) {
        this.outroBlend = 1;
        this.phase = 'outro_settled';
      }
    }

    return this.getSnapshot();
  }

  getSnapshot(): BambooTimelineSnapshot {
    const t = this.introTimeSec;
    const inIntro = this.isInIntro();
    const inOutro = this.phase === 'outro_closing' || this.phase === 'outro_settled';
    const shotIndex = inIntro
      ? this.phase === 'shot1_closed'
        ? 1
        : this.phase === 'shot2_lift'
        ? 2
        : this.phase === 'shot3_settle'
        ? 3
        : 4
      : 4;

    const uiReturnAlpha = inIntro
      ? smoothstep(BAMBOO_TIMING.shot3EndSec - 0.15, BAMBOO_TIMING.introTotalSec - 0.1, t)
      : 1;

    const seamHissAlpha = inIntro
      ? smoothstep(BAMBOO_LAYER_TIMES.seamHissStartSec, 0.55, t) *
        (1 - smoothstep(BAMBOO_LAYER_TIMES.lidLiftStartSec, BAMBOO_LAYER_TIMES.lidLiftStartSec + 0.55, t))
      : 0;

    const steamBurstAlpha = inIntro
      ? smoothstep(BAMBOO_LAYER_TIMES.steamBurstStartSec, BAMBOO_LAYER_TIMES.steamBurstStartSec + 0.45, t) *
        (1 - smoothstep(BAMBOO_LAYER_TIMES.steamThinStartSec, BAMBOO_LAYER_TIMES.steamThinEndSec, t))
      : 0;

    const outroLidClosed = inOutro ? smoothstep(0, 1, this.outroBlend) : 0;
    const outroTextAlpha = inOutro ? smoothstep(0.55, 1.0, this.outroBlend) : 0;

    return {
      phase: this.phase,
      shotIndex,
      inIntro,
      inOutro,
      introTimeSec: t,
      uiReturnAlpha,
      outroTextAlpha,
      outroLidClosed,
      steamBurstAlpha,
      seamHissAlpha,
      steamTintDim: inOutro ? outroLidClosed * 0.6 : 0,
    };
  }
}

export class BambooPhysicsSimulation {
  private spec: BambooTierSpec;
  private rng = mulberry32(8421);
  private accumulatorSec = 0;
  private simTimeSec = 0;

  /** Lid position in scene space (smoothly arcs from closed basket to upper-left perch). */
  public lidX = 0;
  public lidY: number = BAMBOO_PHYSICS.lidClosedYScene;
  public lidZ = 0;
  public lidYaw = 0;
  public lidTiltX = 0;
  public lidTiltZ = 0;
  public lidLiftProgress = 0; // 0 = closed on basket, 1 = seated at upper-left perch
  public steamParticles: BambooSteamParticleState[] = [];

  constructor(spec: BambooTierSpec, seed: number = 8421) {
    this.spec = spec;
    this.rebuild(spec, seed);
  }

  rebuild(spec: BambooTierSpec, seed: number = 8421): void {
    this.spec = spec;
    this.rng = mulberry32(seed);
    this.accumulatorSec = 0;
    this.simTimeSec = 0;

    this.lidX = 0;
    this.lidY = BAMBOO_PHYSICS.lidClosedYScene;
    this.lidZ = 0;
    this.lidYaw = 0;
    this.lidTiltX = 0;
    this.lidTiltZ = 0;
    this.lidLiftProgress = 0;

    this.steamParticles = Array.from({ length: spec.steamCount }, (_, i) => ({
      active: false,
      mode: i < 10 ? 'seam' : i < Math.floor(spec.steamCount * 0.65) ? 'burst' : 'ambient',
      x: 0,
      y: 0.45,
      z: 0,
      life: (i / spec.steamCount) % 1,
      ageSec: 0,
      maxAgeSec: 2.8 + this.rng() * 1.8,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 0.5,
      opacity: 0,
      seed: this.rng() * 10,
      rot: this.rng() * Math.PI * 2,
      rotVel: (this.rng() - 0.5) * 0.45,
    }));
  }

  settleImmediatelyForHero(): void {
    this.lidLiftProgress = 1;
    this.lidX = BAMBOO_PHYSICS.lidRestXScene;
    this.lidY = 0;
    this.lidZ = BAMBOO_PHYSICS.lidRestZScene;
    this.lidYaw = BAMBOO_PHYSICS.lidRestYawRad;
    this.lidTiltX = 0;
    this.lidTiltZ = 0;

    for (let i = 0; i < this.steamParticles.length; i++) {
      const p = this.steamParticles[i];
      if (p.mode === 'ambient') {
        p.active = true;
        p.life = (i * 0.13) % 1;
        this.respawnAmbient(p, p.life);
      } else {
        p.active = false;
        p.opacity = 0;
      }
    }
  }

  stepFrame(dtSec: number, snap: BambooTimelineSnapshot): void {
    const dt = Math.max(0, Math.min(BAMBOO_PHYSICS.maxFrameDtSec, dtSec));
    this.accumulatorSec += dt;

    let steps = 0;
    const h = BAMBOO_PHYSICS.fixedStepSec;
    while (this.accumulatorSec >= h && steps < BAMBOO_PHYSICS.maxSubstepsPerFrame) {
      this.stepFixed(h, snap);
      this.accumulatorSec -= h;
      steps++;
    }
  }

  private stepFixed(h: number, snap: BambooTimelineSnapshot): void {
    this.simTimeSec += h;

    // 1. Target lid arc progress (0 = seated on open basket, 1 = resting upper-left perch)
    let targetLift = 1;
    if (snap.inIntro) {
      targetLift = smoothstep(
        BAMBOO_LAYER_TIMES.lidLiftStartSec,
        BAMBOO_LAYER_TIMES.lidLiftEndSec,
        snap.introTimeSec
      );
    } else if (snap.inOutro) {
      targetLift = 1 - snap.outroLidClosed;
    }

    // Smoothly approach targetLift with subtle physical weight
    this.lidLiftProgress += (targetLift - this.lidLiftProgress) * Math.min(1, h * 9.5);
    const p = clamp01(this.lidLiftProgress);
    const arcLift = Math.sin(p * Math.PI); // High clearing arc so lid never clips basket rim!

    this.lidX = lerp(0, BAMBOO_PHYSICS.lidRestXScene, p);
    this.lidZ = lerp(0, BAMBOO_PHYSICS.lidRestZScene, p);
    this.lidY = lerp(BAMBOO_PHYSICS.lidClosedYScene, 0, p) + arcLift * 1.18;
    this.lidYaw = lerp(0, BAMBOO_PHYSICS.lidRestYawRad, p);
    this.lidTiltX = -arcLift * 0.22;
    this.lidTiltZ = arcLift * 0.34;

    // 2. Step steam particles across seam, burst, and ambient modes
    const curlW = BAMBOO_FREQUENCIES_HZ.steamCurlHz * Math.PI * 2;
    const swayW = BAMBOO_FREQUENCIES_HZ.steamSwayHz * Math.PI * 2;

    for (let i = 0; i < this.steamParticles.length; i++) {
      const sp = this.steamParticles[i];
      if (sp.mode === 'seam') {
        if (snap.seamHissAlpha > 0.01) {
          sp.active = true;
          sp.life = (sp.life + h * 0.42) % 1;
          const a = (sp.seed / 10) * Math.PI * 2;
          const rise = sp.life * 0.95;
          sp.x = Math.cos(a) * (0.98 + sp.life * 0.14) + Math.sin(this.simTimeSec * swayW + sp.seed) * 0.06;
          sp.z = Math.sin(a) * (0.98 + sp.life * 0.14);
          sp.y = 0.48 + rise;
          sp.scale = 0.28 + sp.life * 0.48;
          const env = smoothstep(0, 0.22, sp.life) * Math.pow(1 - sp.life, 1.4);
          sp.opacity = 0.52 * snap.seamHissAlpha * env;
          sp.rot += sp.rotVel * h;
        } else {
          sp.active = false;
          sp.opacity = 0;
        }
      } else if (sp.mode === 'burst') {
        if (snap.steamBurstAlpha > 0.01) {
          sp.active = true;
          sp.life = (sp.life + h * 0.34) % 1;
          const a = (sp.seed / 10) * Math.PI * 2;
          const spread = 0.22 + Math.pow(sp.life, 0.72) * 1.12;
          sp.x = Math.cos(a) * spread + Math.sin(this.simTimeSec * curlW + sp.seed * 1.9) * (0.14 + sp.life * 0.18);
          sp.z = Math.sin(a) * spread * 0.85 + Math.cos(this.simTimeSec * swayW + sp.seed) * 0.12;
          sp.y = 0.38 + (1 - Math.pow(1 - sp.life, 1.8)) * 2.15;
          sp.scale = 0.72 + Math.pow(sp.life, 0.7) * 1.65;
          const env = smoothstep(0, 0.18, sp.life) * Math.pow(1 - Math.max(0, (sp.life - 0.24) / 0.76), 1.4);
          sp.opacity = 0.68 * snap.steamBurstAlpha * env;
          sp.rot += sp.rotVel * h;
        } else {
          sp.active = false;
          sp.opacity = 0;
        }
      } else {
        // Gentle hero ambient wisps (kept delicate so all 5 dumplings stay razor sharp)
        const ambientVis = snap.inOutro ? 1 - snap.outroLidClosed : clamp01(this.lidLiftProgress);
        if (ambientVis > 0.02) {
          sp.active = true;
          sp.life = (sp.life + h * 0.18) % 1;
          this.respawnAmbient(sp, sp.life);
          sp.opacity *= ambientVis;
          sp.rot += sp.rotVel * h * 0.5;
        } else {
          sp.active = false;
          sp.opacity = 0;
        }
      }
    }
  }

  private respawnAmbient(sp: BambooSteamParticleState, life: number): void {
    const a = (sp.seed / 10) * Math.PI * 2;
    const swayW = BAMBOO_FREQUENCIES_HZ.ambientWispHz * Math.PI * 2;
    const rad = 0.18 + Math.pow(life, 0.8) * 0.52;
    sp.x = Math.cos(a) * rad + Math.sin(this.simTimeSec * swayW + sp.seed) * 0.10;
    sp.z = Math.sin(a) * rad * 0.78 + Math.cos(this.simTimeSec * swayW * 0.8 + sp.seed) * 0.08;
    sp.y = 0.42 + (1 - Math.pow(1 - life, 1.7)) * 1.15;
    sp.scale = 0.36 + Math.pow(life, 0.75) * 0.68;
    const env = smoothstep(0, 0.22, life) * Math.pow(1 - Math.max(0, (life - 0.25) / 0.75), 1.6);
    sp.opacity = 0.20 * env;
  }

  getSpec(): BambooTierSpec {
    return this.spec;
  }
}
