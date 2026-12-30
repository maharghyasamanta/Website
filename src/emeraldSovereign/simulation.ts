/**
 * Pure SI fixed-timestep forging/spark physics and timeline for "Emerald Sovereign".
 * ZERO Three.js imports so this module runs directly under `node:test`.
 *
 * Physics guarantees (REALISM_RULES.md §2):
 * - Fixed timestep 1/120 s, clamped dt <= 0.05 s
 * - Deterministic seeded PRNG (mulberry32)
 * - Gravity 9.81 m/s^2 + aerodynamic drag on forging sparks
 * - Energy-losing bounce on obsidian slab (restitution 0.38 < 1)
 * - Armor plates stay strictly outside front LABEL_SAFE_ZONE (+-55 deg)
 */
import {
  EMERALD_LAYER_TIMES,
  EMERALD_PHYSICS,
  EMERALD_PLATING_SPEC,
  EMERALD_TIMING,
  type EmeraldTierSpec,
} from './config';

export type EmeraldPhase =
  | 'idle'
  | 'anticipation'
  | 'forging'
  | 'ignition'
  | 'settle'
  | 'hero'
  | 'exiting'
  | 'disposed';

export interface EmeraldTimelineSnapshot {
  phase: EmeraldPhase;
  inIntro: boolean;
  introTimeSec: number;
  mistOpacity: number;
  crackGlow: number; // 0..1 emerald energy filling iron plating fissures
  runeIgnition: number; // 0..1 sequential sigil mote reveal
  sparkFlash: number; // 0..1 transient orange practical light ONLY during forging intro
  uiReturnAlpha: number;
  plateImpactMask: number; // bitmask of plates impacted this step (1, 2, 4)
  justTriggeredRuneChime: boolean;
}

export interface EmeraldCameraPose {
  posX: number;
  posY: number;
  posZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fovDeg: number;
}

export interface ArmorPlateState {
  id: number;
  targetAzimuthRad: number;
  radialOffsetM: number; // 0 = seated flush on can body, >0 = hovering outward before slam
  velocityMps: number;
  impacted: boolean;
  settleShake: number; // brief damped recoil after contact
  visible: boolean;
}

export interface ForgeSparkState {
  id: number;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ageSec: number;
  maxLifeSec: number;
  seed: number;
}

export interface RuneMoteState {
  id: number;
  sigilIndex: number; // 0..3 into our original geometric sigil atlas
  orbitAngleRad: number;
  orbitRadiusM: number;
  baseYM: number;
  bobPhase: number;
  igniteAt: number; // normalized 0..1 inside ignition beat
  scale: number;
}

export interface EmeraldMistState {
  id: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  scale: number;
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

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

export function evaluateEmeraldCameraPose(
  introTimeSec: number,
  inIntro: boolean,
  baseCamZ: number,
  aspect: number
): EmeraldCameraPose {
  const portraitPull = aspect < 1 ? (1 - aspect) * 1.45 : 0;
  const heroZ = baseCamZ + portraitPull;

  if (!inIntro || introTimeSec >= EMERALD_TIMING.introTotalSec) {
    return {
      posX: 0,
      posY: 0.06,
      posZ: heroZ,
      targetX: 0,
      targetY: 0.01,
      targetZ: 0,
      fovDeg: 35,
    };
  }

  // Slight low-angle heroic sway revealing the back-edge plating & rune glow, settling straight on label
  const u = smoothstep(0, EMERALD_TIMING.introTotalSec, introTimeSec);
  const arcX = Math.sin((1 - u) * Math.PI * 0.65) * 0.85;
  const recoil =
    introTimeSec >= EMERALD_TIMING.forgingStartSec && introTimeSec < EMERALD_TIMING.ignitionStartSec
      ? Math.sin(((introTimeSec - 0.55) / 1.4) * Math.PI * 3) * 0.045 * (1 - u)
      : 0;

  return {
    posX: arcX,
    posY: -0.18 + u * 0.24 + recoil * 0.4,
    posZ: heroZ + 0.35 - u * 0.35 + recoil,
    targetX: 0,
    targetY: 0.01,
    targetZ: 0,
    fovDeg: 35,
  };
}

export class EmeraldTimeline {
  private reducedMotion: boolean;
  private phase: EmeraldPhase = 'idle';
  private introTimeSec = 0;
  private exitElapsedSec = 0;
  private lastAppliedToken = -9999;
  private impactedFlags = [false, false, false];
  private triggeredRuneChime = false;
  private plateImpactMask = 0;
  private justTriggeredRuneChime = false;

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
      this.phase === 'anticipation' ||
      this.phase === 'forging' ||
      this.phase === 'ignition' ||
      this.phase === 'settle' ||
      (this.phase === 'hero' && this.introTimeSec < EMERALD_TIMING.introTotalSec)
    );
  }

  activate(applyToken: number, forceReplay: boolean = false): boolean {
    const alreadyPlayedToken = applyToken === this.lastAppliedToken;
    this.lastAppliedToken = applyToken;

    if (this.reducedMotion) {
      this.phase = 'hero';
      this.introTimeSec = EMERALD_TIMING.introTotalSec;
      this.impactedFlags = [true, true, true];
      this.triggeredRuneChime = true;
      this.clearEdges();
      return false;
    }

    if (alreadyPlayedToken && !forceReplay && this.phase === 'hero') {
      return false;
    }

    this.phase = 'anticipation';
    this.introTimeSec = 0;
    this.exitElapsedSec = 0;
    this.impactedFlags = [false, false, false];
    this.triggeredRuneChime = false;
    this.clearEdges();
    return true;
  }

  skipIntro(): boolean {
    if (!this.isInIntro()) return false;
    this.phase = 'hero';
    this.introTimeSec = EMERALD_TIMING.introTotalSec;
    this.impactedFlags = [true, true, true];
    this.triggeredRuneChime = true;
    this.clearEdges();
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

  private clearEdges(): void {
    this.plateImpactMask = 0;
    this.justTriggeredRuneChime = false;
  }

  step(dtRawSec: number): EmeraldTimelineSnapshot {
    const dt = Math.max(0, Math.min(EMERALD_PHYSICS.maxFrameDtSec, dtRawSec));
    this.clearEdges();

    if (this.phase === 'exiting') {
      this.exitElapsedSec += dt;
      if (this.exitElapsedSec >= EMERALD_TIMING.exitFadeSec) {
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

      EMERALD_LAYER_TIMES.plateImpactTimesSec.forEach((hitSec, idx) => {
        if (!this.impactedFlags[idx] && t >= hitSec) {
          this.impactedFlags[idx] = true;
          this.plateImpactMask |= 1 << idx;
        }
      });

      if (!this.triggeredRuneChime && t >= EMERALD_LAYER_TIMES.runeIgniteStartSec) {
        this.triggeredRuneChime = true;
        this.justTriggeredRuneChime = true;
      }

      if (t < EMERALD_TIMING.forgingStartSec) {
        this.phase = 'anticipation';
      } else if (t < EMERALD_TIMING.ignitionStartSec) {
        this.phase = 'forging';
      } else if (t < EMERALD_TIMING.settleStartSec) {
        this.phase = 'ignition';
      } else if (t < EMERALD_TIMING.introTotalSec) {
        this.phase = 'settle';
      } else {
        this.phase = 'hero';
        this.introTimeSec = EMERALD_TIMING.introTotalSec;
      }
    }

    return this.getSnapshot();
  }

  getSnapshot(): EmeraldTimelineSnapshot {
    const t = this.introTimeSec;
    const inIntro = this.isInIntro();

    if (this.phase === 'idle' || this.phase === 'disposed') {
      return {
        phase: this.phase,
        inIntro: false,
        introTimeSec: 0,
        mistOpacity: 0,
        crackGlow: 0,
        runeIgnition: 0,
        sparkFlash: 0,
        uiReturnAlpha: 1,
        plateImpactMask: 0,
        justTriggeredRuneChime: false,
      };
    }

    if (this.phase === 'exiting') {
      const f = 1 - clamp01(this.exitElapsedSec / EMERALD_TIMING.exitFadeSec);
      return {
        phase: 'exiting',
        inIntro: false,
        introTimeSec: t,
        mistOpacity: 0.72 * f,
        crackGlow: f,
        runeIgnition: f,
        sparkFlash: 0,
        uiReturnAlpha: 1,
        plateImpactMask: 0,
        justTriggeredRuneChime: false,
      };
    }

    if (!inIntro) {
      // Settled hero idle loop: NO spark-orange accent, calm emerald glow + low mist
      return {
        phase: 'hero',
        inIntro: false,
        introTimeSec: EMERALD_TIMING.introTotalSec,
        mistOpacity: 0.78,
        crackGlow: 1.0,
        runeIgnition: 1.0,
        sparkFlash: 0,
        uiReturnAlpha: 1.0,
        plateImpactMask: 0,
        justTriggeredRuneChime: false,
      };
    }

    const mistOpacity = 0.22 + 0.56 * smoothstep(EMERALD_LAYER_TIMES.mistInStartSec, EMERALD_LAYER_TIMES.mistInFullSec, t);
    const crackGlow =
      0.16 * smoothstep(0.65, 1.85, t) +
      0.84 * smoothstep(EMERALD_LAYER_TIMES.crackFloodStartSec, EMERALD_LAYER_TIMES.crackFloodEndSec, t);
    const runeIgnition = smoothstep(
      EMERALD_LAYER_TIMES.runeIgniteStartSec,
      EMERALD_LAYER_TIMES.runeIgniteEndSec,
      t
    );

    // Hot spark-orange flash STRICTLY during the forging plate impact windows
    let sparkFlash = 0;
    for (const hitSec of EMERALD_LAYER_TIMES.plateImpactTimesSec) {
      if (t >= hitSec && t < hitSec + 0.36) {
        const local = (t - hitSec) / 0.36;
        sparkFlash = Math.max(sparkFlash, Math.exp(-local * 5.2));
      }
    }

    let uiReturnAlpha = 1;
    if (t >= 0.45 && t < 1.95) {
      uiReturnAlpha = 1 - 0.65 * Math.sin(smoothstep(0.45, 1.95, t) * Math.PI);
    } else if (t >= 1.95 && t < EMERALD_LAYER_TIMES.uiReturnStartSec) {
      uiReturnAlpha = 0.55;
    } else if (t >= EMERALD_LAYER_TIMES.uiReturnStartSec && t < EMERALD_LAYER_TIMES.uiReturnEndSec) {
      uiReturnAlpha = 0.55 + 0.45 * easeOutCubic((t - EMERALD_LAYER_TIMES.uiReturnStartSec) / (EMERALD_LAYER_TIMES.uiReturnEndSec - EMERALD_LAYER_TIMES.uiReturnStartSec));
    }

    return {
      phase: this.phase,
      inIntro,
      introTimeSec: t,
      mistOpacity,
      crackGlow,
      runeIgnition,
      sparkFlash,
      uiReturnAlpha,
      plateImpactMask: this.plateImpactMask,
      justTriggeredRuneChime: this.justTriggeredRuneChime,
    };
  }
}

export class EmeraldPhysicsSimulation {
  private spec: EmeraldTierSpec;
  private rng: () => number;
  private accumulatorSec = 0;
  public plates: ArmorPlateState[] = [];
  public sparks: ForgeSparkState[] = [];
  public runes: RuneMoteState[] = [];
  public mist: EmeraldMistState[] = [];

  constructor(spec: EmeraldTierSpec, seed: number = 6129) {
    this.spec = spec;
    this.rng = createSeededRng(seed);
    this.buildBodies();
  }

  rebuild(spec: EmeraldTierSpec, seed: number): void {
    this.spec = spec;
    this.rng = createSeededRng(seed);
    this.accumulatorSec = 0;
    this.buildBodies();
  }

  private buildBodies(): void {
    this.plates = [];
    this.sparks = [];
    this.runes = [];
    this.mist = [];

    // 3 curved forged iron plates STRICTLY covering the back half (outside LABEL_SAFE_ZONE)
    for (let i = 0; i < EMERALD_PLATING_SPEC.plateCount; i++) {
      this.plates.push({
        id: i,
        targetAzimuthRad: EMERALD_PLATING_SPEC.plateCenterAzimuthsRad[i],
        radialOffsetM: 0.14, // begins poised outward before forging slam
        velocityMps: 0,
        impacted: false,
        settleShake: 0,
        visible: false,
      });
    }

    // Seeded forging spark pool (hot spark-orange accent, intro only)
    for (let i = 0; i < this.spec.sparkCount; i++) {
      this.sparks.push({
        id: i,
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        ageSec: 0,
        maxLifeSec: EMERALD_PHYSICS.sparkLifeSec * (0.55 + this.rng() * 0.45),
        seed: this.rng(),
      });
    }

    // Original geometric sigil rune-motes hovering beside/behind can (never occluding front label)
    for (let i = 0; i < this.spec.runeMoteCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const frac = Math.floor(i / 2) / Math.max(1, Math.ceil(this.spec.runeMoteCount / 2));
      const az = side * (1.14 + frac * 1.65); // strictly outside +-65 deg front band
      this.runes.push({
        id: i,
        sigilIndex: i % 4,
        orbitAngleRad: az,
        orbitRadiusM: 0.056 + (i % 3) * 0.014,
        baseYM: 0.025 + frac * 0.095,
        bobPhase: this.rng() * Math.PI * 2,
        igniteAt: frac * 0.85,
        scale: 0.72 + (i % 4) * 0.14,
      });
    }

    // Thin emerald-tinted mist wisps pooling low around the can's base on obsidian slab
    for (let i = 0; i < this.spec.mistCount; i++) {
      const u = i / Math.max(1, this.spec.mistCount);
      this.mist.push({
        id: i,
        baseX: (u - 0.5) * 3.8 + (this.rng() - 0.5) * 0.4,
        baseY: EMERALD_PHYSICS.tableTopYScene + 0.18 + this.rng() * 0.24,
        baseZ: -0.55 - this.rng() * 1.35,
        scale: 1.35 + this.rng() * 1.15,
        phase: this.rng() * Math.PI * 2,
        driftSign: i % 2 === 0 ? 1 : -1,
      });
    }
  }

  private spawnSparkShower(plateIdx: number): void {
    const az = this.plates[plateIdx].targetAzimuthRad;
    const perBurst = Math.floor(this.spec.sparkCount / EMERALD_PLATING_SPEC.plateCount);
    const startIdx = plateIdx * perBurst;
    const endIdx = plateIdx === 2 ? this.sparks.length : startIdx + perBurst;
    const baseR = EMERALD_PHYSICS.canRadiusM + 0.005;

    for (let i = startIdx; i < endIdx; i++) {
      const sp = this.sparks[i];
      const jitterAz = az + (this.rng() - 0.5) * 0.95;
      const sx = Math.sin(jitterAz);
      const sz = Math.cos(jitterAz);
      sp.active = true;
      sp.ageSec = 0;
      sp.x = sx * baseR;
      sp.y = 0.02 + this.rng() * (EMERALD_PHYSICS.canHalfHeightM * 1.6);
      sp.z = sz * baseR;
      const speed = 0.45 + this.rng() * 1.15;
      sp.vx = sx * speed + (this.rng() - 0.5) * 0.35;
      sp.vz = sz * speed + (this.rng() - 0.5) * 0.35;
      sp.vy = 0.25 + this.rng() * 1.25;
    }
  }

  settleImmediatelyForHero(): void {
    for (const p of this.plates) {
      p.visible = true;
      p.impacted = true;
      p.radialOffsetM = 0;
      p.velocityMps = 0;
      p.settleShake = 0;
    }
    for (const sp of this.sparks) {
      sp.active = false;
    }
  }

  stepFrame(dtRawSec: number, snap: EmeraldTimelineSnapshot): void {
    const dt = Math.max(0, Math.min(EMERALD_PHYSICS.maxFrameDtSec, dtRawSec));

    // Update forging plates along deterministic slam schedule
    for (let i = 0; i < this.plates.length; i++) {
      const p = this.plates[i];
      const hitSec = EMERALD_LAYER_TIMES.plateImpactTimesSec[i];
      const launchSec = hitSec - EMERALD_LAYER_TIMES.plateLaunchLeadSec;

      if (!snap.inIntro) {
        p.visible = true;
        p.impacted = true;
        p.radialOffsetM = 0;
        p.settleShake = 0;
        continue;
      }

      if (snap.introTimeSec < launchSec) {
        p.visible = false;
        p.radialOffsetM = 0.14;
      } else if (snap.introTimeSec < hitSec) {
        p.visible = true;
        const u = clamp01((snap.introTimeSec - launchSec) / EMERALD_LAYER_TIMES.plateLaunchLeadSec);
        // Accelerating forge slam (ease-in cubic)
        p.radialOffsetM = 0.14 * (1 - u * u * u);
      } else {
        p.visible = true;
        p.radialOffsetM = 0;
        if ((snap.plateImpactMask & (1 << i)) !== 0 && !p.impacted) {
          p.impacted = true;
          p.settleShake = 1.0;
          this.spawnSparkShower(i);
        }
        p.settleShake = Math.max(0, p.settleShake - dt * 4.5);
      }
    }

    // Fixed-step SI physics for forging spark shower
    this.accumulatorSec += dt;
    let substeps = 0;
    const h = EMERALD_PHYSICS.fixedStepSec;
    while (this.accumulatorSec >= h && substeps < EMERALD_PHYSICS.maxSubstepsPerFrame) {
      this.stepSparksFixed(h);
      this.accumulatorSec -= h;
      substeps++;
    }
  }

  private stepSparksFixed(h: number): void {
    const g = EMERALD_PHYSICS.gravityMps2;
    const drag = EMERALD_PHYSICS.airDragCoeff;

    for (const sp of this.sparks) {
      if (!sp.active) continue;
      sp.ageSec += h;
      if (sp.ageSec >= sp.maxLifeSec) {
        sp.active = false;
        continue;
      }
      sp.vx -= sp.vx * drag * h;
      sp.vz -= sp.vz * drag * h;
      sp.vy += (-g - sp.vy * drag * 0.45) * h;

      sp.x += sp.vx * h;
      sp.y += sp.vy * h;
      sp.z += sp.vz * h;

      // Energy-losing bounce on dark obsidian tabletop (y = 0)
      if (sp.y <= 0.002) {
        sp.y = 0.002;
        if (Math.abs(sp.vy) < 0.08) {
          sp.vy = 0;
          sp.vx *= 0.85;
          sp.vz *= 0.85;
        } else {
          sp.vy = -sp.vy * EMERALD_PHYSICS.sparkFloorRestitution;
          sp.vx *= EMERALD_PHYSICS.sparkFloorFriction;
          sp.vz *= EMERALD_PHYSICS.sparkFloorFriction;
        }
      }
    }
  }
}
