/**
 * Pure SI physics, timeline, Verlet hanging chilli strands, lid lift spring,
 * and volume-conserving oil pool simulation for "Chilli Oil Cascade".
 * ZERO Three.js imports so this module runs directly under `node:test`.
 */
import {
  MOMO_INTRO_DURATION_SEC,
  MOMO_PHYSICS,
  getShotAtTime,
  type MomoShotId,
} from './config';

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

export function sampleLogNormal(
  rng: () => number,
  sigma: number = 0.35,
  minVal: number = 0.5,
  maxVal: number = 1.8
): number {
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(minVal, Math.min(maxVal, Math.exp(z * sigma)));
}

export type MomoCascadePhase = MomoShotId | 'idle' | 'disposed';

export interface MomoTimelineSnapshot {
  phase: MomoCascadePhase;
  introTimeSec: number;
  shotProgress: number;
  uiAlpha: number;
  inIntro: boolean;
  lidLift: number; // 0 resting, 1 lifted with overshoot
  lidTiltRad: number;
  steamBurstAlpha: number;
  steamerVisible: boolean;
  platedVisible: boolean;
  bowlTiltRad: number;
  pourActive: boolean;
  pourStrength: number; // 0..1 ribbon flow
  wetness: number; // 0..1 golden->deep red glossy glaze
  oilPoolRadius: number; // volume-conserving spread radius (scene units)
  oilPoolVolumeM3: number;
  garnishProgress: number;
}

const MAX_POURED_OIL_VOLUME_M3 = 0.000048; // 48 ml chili oil pour
const OIL_POOL_THICKNESS_M = 0.0018; // ~1.8 mm glossy film
const SCENE_UNITS_PER_M = 11.5;

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/** Spring lift curve with slight anticipation dip and ~12% overshoot settling. */
function evaluateLidSpringLift(u: number): number {
  const c = Math.max(0, Math.min(1, u));
  if (c < 0.14) {
    // Anticipation press down
    return -0.05 * Math.sin((c / 0.14) * Math.PI);
  }
  const t = (c - 0.14) / 0.86;
  const overshoot = Math.exp(-4.8 * t) * Math.sin(t * Math.PI * 2.2) * 0.14;
  return easeOutCubic(t) + overshoot;
}

export class MomoCascadeTimeline {
  private introTime = 0;
  private active = false;
  private completed = false;
  private reducedMotion: boolean;
  private lastToken = -1;

  constructor(options: { reducedMotion: boolean }) {
    this.reducedMotion = options.reducedMotion;
  }

  activate(token: number, forceReplay: boolean): boolean {
    this.active = true;
    if (this.reducedMotion) {
      this.introTime = MOMO_INTRO_DURATION_SEC;
      this.completed = true;
      this.lastToken = token;
      return false;
    }
    if (forceReplay || token !== this.lastToken) {
      this.introTime = 0;
      this.completed = false;
      this.lastToken = token;
      return true;
    }
    return !this.completed;
  }

  skipIntro(): boolean {
    if (!this.active || this.completed) return false;
    this.introTime = MOMO_INTRO_DURATION_SEC;
    this.completed = true;
    return true;
  }

  seek(timeSec: number): void {
    this.active = true;
    this.introTime = Math.max(0, Math.min(MOMO_INTRO_DURATION_SEC, timeSec));
    this.completed = this.introTime >= MOMO_INTRO_DURATION_SEC;
  }

  advance(dt: number): void {
    if (!this.active || this.completed) return;
    this.introTime = Math.min(MOMO_INTRO_DURATION_SEC, this.introTime + Math.max(0, Math.min(dt, 0.05)));
    if (this.introTime >= MOMO_INTRO_DURATION_SEC) {
      this.completed = true;
    }
  }

  setDisposed(): void {
    this.active = false;
  }

  getSnapshot(): MomoTimelineSnapshot {
    if (!this.active) {
      return {
        phase: 'disposed',
        introTimeSec: 0,
        shotProgress: 0,
        uiAlpha: 1,
        inIntro: false,
        lidLift: 0,
        lidTiltRad: 0,
        steamBurstAlpha: 0,
        steamerVisible: false,
        platedVisible: false,
        bowlTiltRad: 0,
        pourActive: false,
        pourStrength: 0,
        wetness: 0,
        oilPoolRadius: 0,
        oilPoolVolumeM3: 0,
        garnishProgress: 0,
      };
    }

    const t = this.introTime;
    const shot = getShotAtTime(t);
    const shotDur = Math.max(0.001, shot.endSec - shot.startSec);
    const shotProgress = Math.max(0, Math.min(1, (t - shot.startSec) / shotDur));
    const inIntro = !this.completed && t < MOMO_INTRO_DURATION_SEC;

    // Lid lifts during shot 2 (1.6 -> 2.6 s)
    const lidU = t < 1.6 ? 0 : Math.min(1, (t - 1.6) / 1.0);
    const lidLift = evaluateLidSpringLift(lidU);
    const lidTiltRad = easeInOutCubic(lidU) * 0.62;

    // Match cut steam burst peaks right at 2.95 s (inside shot 3: 2.6 -> 3.4 s)
    let steamBurstAlpha = 0;
    if (t >= 2.55 && t <= 3.45) {
      const u = (t - 2.55) / 0.9;
      steamBurstAlpha = Math.sin(u * Math.PI);
    }
    const steamerVisible = t < 3.0;
    const platedVisible = t >= 2.92;

    // Bowl tilt & chilli oil pour during shot 4 (3.4 -> 5.6 s)
    let bowlTiltRad = 0;
    let pourStrength = 0;
    if (t >= 3.4 && t <= 5.6) {
      const u = (t - 3.4) / 2.2;
      if (u < 0.22) {
        const ramp = easeInOutCubic(u / 0.22);
        bowlTiltRad = ramp * 0.88;
        pourStrength = Math.max(0, (u - 0.08) / 0.14);
      } else if (u < 0.78) {
        bowlTiltRad = 0.88 + Math.sin((u - 0.22) * 8) * 0.025;
        pourStrength = 1.0;
      } else {
        const back = easeInOutCubic((u - 0.78) / 0.22);
        bowlTiltRad = 0.88 * (1 - back);
        pourStrength = Math.max(0, 1 - back * 1.4);
      }
    }
    const pourActive = pourStrength > 0.04;

    // Cumulative poured oil volume strictly monotonic & conserved into pool radius: r = sqrt(V / (pi * h))
    const pourFraction = t < 3.58 ? 0 : Math.min(1, (t - 3.58) / 1.72);
    const oilPoolVolumeM3 = easeInOutCubic(pourFraction) * MAX_POURED_OIL_VOLUME_M3;
    const oilPoolRadiusM = Math.sqrt(oilPoolVolumeM3 / (Math.PI * OIL_POOL_THICKNESS_M));
    const oilPoolRadius = Math.min(1.12, oilPoolRadiusM * SCENE_UNITS_PER_M);

    // Glaze wetness ramps 0 -> 1 across pour & persists in hero/idle
    const wetness = easeOutCubic(Math.max(0, Math.min(1, (t - 3.65) / 1.85)));

    // Garnish scatter progress during shot 5 (5.6 -> 6.8 s)
    const garnishProgress = t < 5.6 ? 0 : Math.min(1, (t - 5.6) / 1.2);

    // UI fades back in smoothly during settle shot 7 (8.2 -> 9.0 s)
    const uiAlpha = !inIntro ? 1 : t < 8.2 ? 0 : easeOutCubic((t - 8.2) / 0.8);

    return {
      phase: inIntro ? shot.id : 'idle',
      introTimeSec: t,
      shotProgress,
      uiAlpha,
      inIntro,
      lidLift,
      lidTiltRad,
      steamBurstAlpha,
      steamerVisible,
      platedVisible,
      bowlTiltRad,
      pourActive,
      pourStrength,
      wetness,
      oilPoolRadius,
      oilPoolVolumeM3,
      garnishProgress,
    };
  }
}

export interface MomoCameraPose {
  posX: number;
  posY: number;
  posZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

export function evaluateMomoCameraPose(snap: MomoTimelineSnapshot, elapsedSec: number): MomoCameraPose {
  const t = snap.introTimeSec;
  if (!snap.inIntro) {
    // Calm hero 3/4 view with microscopic handheld breathing
    const breath = Math.sin(elapsedSec * 0.45) * 0.04;
    return {
      posX: 0.35 + breath * 0.6,
      posY: 2.55 + breath * 0.3,
      posZ: 3.45,
      targetX: 0.0,
      targetY: 0.14,
      targetZ: 0.0,
    };
  }
  if (t < 1.6) {
    const u = easeInOutCubic(t / 1.6);
    return {
      posX: -1.15 + u * 0.55,
      posY: 1.95 - u * 0.25,
      posZ: 5.6 - u * 1.45,
      targetX: 0,
      targetY: 0.58,
      targetZ: 0,
    };
  }
  if (t < 2.6) {
    const u = easeInOutCubic((t - 1.6) / 1.0);
    return {
      posX: -0.6 + u * 0.35,
      posY: 1.7 + u * 0.38,
      posZ: 4.15 - u * 0.72,
      targetX: 0,
      targetY: 0.62 - u * 0.12,
      targetZ: 0,
    };
  }
  if (t < 3.4) {
    const u = easeInOutCubic((t - 2.6) / 0.8);
    return {
      posX: -0.25 + u * 0.65,
      posY: 2.08 + u * 1.15,
      posZ: 3.43 - u * 0.28,
      targetX: 0,
      targetY: 0.5 - u * 0.32,
      targetZ: 0,
    };
  }
  if (t < 5.6) {
    const u = easeInOutCubic((t - 3.4) / 2.2);
    return {
      posX: 0.4 + Math.sin(u * Math.PI) * 0.35,
      posY: 1.95 - u * 0.22,
      posZ: 2.95 - u * 0.15,
      targetX: -0.05,
      targetY: 0.24,
      targetZ: 0.04,
    };
  }
  if (t < 6.8) {
    const u = easeInOutCubic((t - 5.6) / 1.2);
    return {
      posX: 0.4 + u * 0.55,
      posY: 1.85 + u * 0.55,
      posZ: 2.8 + u * 0.45,
      targetX: 0.0,
      targetY: 0.18,
      targetZ: 0.0,
    };
  }
  if (t < 8.2) {
    const u = easeInOutCubic((t - 6.8) / 1.4);
    const angle = 0.28 + u * (Math.PI * 0.5);
    const rad = 2.95;
    return {
      posX: Math.sin(angle) * rad,
      posY: 1.82 + Math.sin(u * Math.PI) * 0.25,
      posZ: Math.cos(angle) * rad,
      targetX: 0.0,
      targetY: 0.16,
      targetZ: 0.0,
    };
  }
  const u = easeOutCubic((t - 8.2) / 0.8);
  const startAngle = 0.28 + Math.PI * 0.5;
  const sx = Math.sin(startAngle) * 2.95;
  const sz = Math.cos(startAngle) * 2.95;
  return {
    posX: sx + (0.35 - sx) * u,
    posY: 1.82 + (2.55 - 1.82) * u,
    posZ: sz + (3.45 - sz) * u,
    targetX: 0,
    targetY: 0.16 + (0.14 - 0.16) * u,
    targetZ: 0,
  };
}

export interface DropletParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  age: number;
  life: number;
  bounced: boolean;
  kind: 'oil' | 'splash' | 'flake' | 'sesame' | 'onion' | 'coriander';
  rotX: number;
  rotY: number;
  rotZ: number;
  angVel: number;
  active: boolean;
}

export interface VerletNode {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
}

export interface ChilliStrand {
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  nodes: VerletNode[];
  segLen: number;
}

export class MomoCascadeSimulation {
  readonly droplets: DropletParticle[] = [];
  readonly strands: ChilliStrand[] = [];
  private rng: () => number;
  private accum = 0;
  private spawnTimer = 0;
  private garnishSpawned = false;
  private idleDripTimer = 0;
  private maxParticles: number;

  constructor(maxParticles: number = 900, seed: number = 5521) {
    this.maxParticles = maxParticles;
    this.rng = mulberry32(seed);
    this.initPools(maxParticles);
    this.initStrands(seed + 19);
  }

  private initPools(count: number): void {
    this.droplets.length = 0;
    for (let i = 0; i < count; i++) {
      this.droplets.push({
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        age: 0,
        life: 1,
        bounced: false,
        kind: 'oil',
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        angVel: 0,
        active: false,
      });
    }
  }

  private initStrands(seed: number): void {
    const sr = mulberry32(seed);
    this.strands.length = 0;
    const count = MOMO_PHYSICS.verletStrandCount;
    const nodesPer = MOMO_PHYSICS.verletNodesPerStrand;
    const segLen = 0.085; // ~0.44m visual hanging length from overhead stall rail
    for (let s = 0; s < count; s++) {
      const frac = count > 1 ? s / (count - 1) : 0.5;
      const ax = -2.2 + frac * 4.4 + (sr() - 0.5) * 0.14;
      const ay = 2.65;
      const az = -1.65 - (s % 2) * 0.18;
      const nodes: VerletNode[] = [];
      for (let n = 0; n < nodesPer; n++) {
        nodes.push({
          x: ax,
          y: ay - n * segLen,
          z: az,
          px: ax,
          py: ay - n * segLen,
          pz: az,
        });
      }
      this.strands.push({ anchorX: ax, anchorY: ay, anchorZ: az, nodes, segLen });
    }
  }

  rebuild(maxParticles: number, seed: number): void {
    this.maxParticles = maxParticles;
    this.rng = mulberry32(seed);
    this.accum = 0;
    this.spawnTimer = 0;
    this.garnishSpawned = false;
    this.idleDripTimer = 0;
    this.initPools(maxParticles);
    this.initStrands(seed + 19);
  }

  private acquireSlot(): DropletParticle | null {
    for (let i = 0; i < this.droplets.length; i++) {
      if (!this.droplets[i].active) return this.droplets[i];
    }
    return null;
  }

  private spawnOilDroplet(originX: number, originY: number, originZ: number, slow: boolean): void {
    const p = this.acquireSlot();
    if (!p) return;
    p.active = true;
    p.kind = 'oil';
    p.bounced = false;
    p.x = originX + (this.rng() - 0.5) * 0.08;
    p.y = originY + (this.rng() - 0.5) * 0.05;
    p.z = originZ + (this.rng() - 0.5) * 0.08;
    const speedMul = slow ? 0.65 : 1.0;
    p.vx = (0.72 + (this.rng() - 0.5) * 0.35) * speedMul;
    p.vy = (0.12 - this.rng() * 0.25) * speedMul;
    p.vz = (this.rng() - 0.5) * 0.26 * speedMul;
    p.scale = 0.026 * sampleLogNormal(this.rng, 0.35, 0.55, 1.6);
    p.age = 0;
    p.life = 2.4;
    p.rotX = 0;
    p.rotY = this.rng() * Math.PI * 2;
    p.rotZ = 0;
    p.angVel = 0;
  }

  private spawnSplashCrown(x: number, y: number, z: number, impactVy: number): void {
    const droplets = 4;
    const bounceSpeed = Math.min(2.2, Math.abs(impactVy) * MOMO_PHYSICS.oilRestitution * 1.15);
    for (let i = 0; i < droplets; i++) {
      const p = this.acquireSlot();
      if (!p) return;
      const a = (i / droplets) * Math.PI * 2 + this.rng() * 0.7;
      const horiz = 0.35 + this.rng() * 0.45;
      p.active = true;
      p.kind = 'splash';
      p.bounced = true;
      p.x = x;
      p.y = y + 0.015;
      p.z = z;
      p.vx = Math.cos(a) * horiz;
      p.vy = bounceSpeed * (0.65 + this.rng() * 0.35);
      p.vz = Math.sin(a) * horiz;
      p.scale = 0.015 * sampleLogNormal(this.rng, 0.3, 0.6, 1.4);
      p.age = 0;
      p.life = 0.75;
    }
  }

  private spawnGarnishBurst(): void {
    const kinds: Array<DropletParticle['kind']> = ['flake', 'flake', 'sesame', 'onion', 'coriander'];
    const total = Math.min(Math.floor(this.maxParticles * 0.35), 140);
    for (let i = 0; i < total; i++) {
      const p = this.acquireSlot();
      if (!p) break;
      const kind = kinds[Math.floor(this.rng() * kinds.length)];
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * 1.05;
      p.active = true;
      p.kind = kind;
      p.bounced = false;
      p.x = Math.cos(a) * r;
      p.y = 1.45 + this.rng() * 1.15;
      p.z = Math.sin(a) * r * 0.85;
      p.vx = (this.rng() - 0.5) * 0.32;
      p.vy = -0.35 - this.rng() * 0.45;
      p.vz = (this.rng() - 0.5) * 0.32;
      p.scale = sampleLogNormal(this.rng, 0.35, 0.58, 1.55);
      p.age = 0;
      p.life = 5.0;
      p.rotX = this.rng() * Math.PI;
      p.rotY = this.rng() * Math.PI * 2;
      p.rotZ = this.rng() * Math.PI;
      p.angVel = (this.rng() - 0.5) * 4.5;
    }
  }

  step(dt: number, snap: MomoTimelineSnapshot, elapsedSec: number, animateStrands: boolean): void {
    const safeDt = Math.max(0, Math.min(dt, 0.05));
    const plateFloorY = 0.115;

    // Emit oil droplets during pour shot (slow-mo time scale ~0.6x)
    if (snap.pourActive) {
      this.spawnTimer += safeDt;
      while (this.spawnTimer >= 0.022) {
        this.spawnTimer -= 0.022;
        this.spawnOilDroplet(-0.56, 1.02, 0.14, true);
      }
    }

    // One-time garnish scatter burst at start of shot 5
    if (snap.garnishProgress > 0 && !this.garnishSpawned) {
      this.garnishSpawned = true;
      this.spawnGarnishBurst();
    } else if (snap.introTimeSec < 5.0 && this.garnishSpawned) {
      this.garnishSpawned = false;
    }

    // Occasional gentle idle oil drip from bowl lip after intro finishes
    if (!snap.inIntro) {
      this.idleDripTimer += safeDt;
      if (this.idleDripTimer >= 3.2) {
        this.idleDripTimer = 0;
        this.spawnOilDroplet(-0.42, 0.38, 0.16, false);
      }
    }

    // Fixed-timestep SI physics integration (1/120 s)
    const timeScale = snap.phase === 'oil_pour' || snap.phase === 'garnish_scatter' ? 0.55 : 1.0;
    this.accum += safeDt * timeScale;
    const h = MOMO_PHYSICS.fixedStepSec;
    let steps = 0;
    while (this.accum >= h && steps < MOMO_PHYSICS.maxSubsteps) {
      this.accum -= h;
      steps++;

      // 1. Update ballistic droplets & garnish particles
      const dragFactor = Math.exp(-MOMO_PHYSICS.airDrag * h);
      for (let i = 0; i < this.droplets.length; i++) {
        const p = this.droplets[i];
        if (!p.active) continue;
        p.age += h;
        if (p.age >= p.life) {
          p.active = false;
          continue;
        }
        const gScale = p.kind === 'coriander' ? 0.24 : p.kind === 'onion' ? 0.58 : 1.0;
        p.vy -= MOMO_PHYSICS.gravityMps2 * gScale * h;
        // Gentle lateral flutter on coriander leaves
        if (p.kind === 'coriander' && p.y > plateFloorY + 0.04) {
          p.vx += Math.sin(elapsedSec * 4.5 + i) * 0.9 * h;
          p.vz += Math.cos(elapsedSec * 3.8 + i * 1.7) * 0.65 * h;
        }
        p.vx *= dragFactor;
        p.vy *= dragFactor;
        p.vz *= dragFactor;
        p.x += p.vx * h;
        p.y += p.vy * h;
        p.z += p.vz * h;
        p.rotX += p.angVel * h;
        p.rotZ += p.angVel * 0.7 * h;

        if (p.y <= plateFloorY) {
          p.y = plateFloorY;
          if (p.kind === 'oil' && !p.bounced && Math.abs(p.vy) > 0.65) {
            this.spawnSplashCrown(p.x, plateFloorY, p.z, p.vy);
            p.bounced = true;
            p.vy = Math.abs(p.vy) * MOMO_PHYSICS.oilRestitution;
            p.vx *= 0.45;
            p.vz *= 0.45;
          } else if (p.kind === 'oil' || p.kind === 'splash') {
            p.active = false; // absorbed into glossy oil pool
          } else {
            // Garnish loses energy on impact & settles on plate
            const e = MOMO_PHYSICS.flakeRestitution;
            p.vy = Math.abs(p.vy) > 0.35 ? Math.abs(p.vy) * e : 0;
            p.vx *= 0.42;
            p.vz *= 0.42;
            p.angVel *= 0.55;
          }
        }
      }

      // 2. Update 6x14 Verlet hanging chilli strings (heat-driven wind sway)
      if (animateStrands) {
        const dt2 = h * h;
        for (let s = 0; s < this.strands.length; s++) {
          const st = this.strands[s];
          const nodes = st.nodes;
          nodes[0].x = st.anchorX;
          nodes[0].y = st.anchorY;
          nodes[0].z = st.anchorZ;
          for (let n = 1; n < nodes.length; n++) {
            const nd = nodes[n];
            const vx = (nd.x - nd.px) * 0.988;
            const vy = (nd.y - nd.py) * 0.988;
            const vz = (nd.z - nd.pz) * 0.988;
            nd.px = nd.x;
            nd.py = nd.y;
            nd.pz = nd.z;
            const windX = Math.sin(elapsedSec * 1.15 + s * 0.9 + n * 0.25) * 0.85;
            const windZ = Math.cos(elapsedSec * 0.82 + s * 1.4 + n * 0.2) * 0.42;
            nd.x += vx + windX * dt2;
            nd.y += vy - MOMO_PHYSICS.gravityMps2 * 0.42 * dt2;
            nd.z += vz + windZ * dt2;
          }
          // Distance constraint relaxation
          for (let iter = 0; iter < 8; iter++) {
            nodes[0].x = st.anchorX;
            nodes[0].y = st.anchorY;
            nodes[0].z = st.anchorZ;
            for (let n = 0; n < nodes.length - 1; n++) {
              const a = nodes[n];
              const b = nodes[n + 1];
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dz = b.z - a.z;
              const d = Math.hypot(dx, dy, dz) || 1e-6;
              const diff = (d - st.segLen) / d;
              if (n === 0) {
                b.x -= dx * diff;
                b.y -= dy * diff;
                b.z -= dz * diff;
              } else {
                const half = diff * 0.5;
                a.x += dx * half;
                a.y += dy * half;
                a.z += dz * half;
                b.x -= dx * half;
                b.y -= dy * half;
                b.z -= dz * half;
              }
            }
          }
        }
      }
    }
  }

  getActiveCount(): number {
    let n = 0;
    for (let i = 0; i < this.droplets.length; i++) {
      if (this.droplets[i].active) n++;
    }
    return n;
  }
}
