/**
 * Pure TypeScript rigid-body + aerodynamic hibiscus simulation (SI units).
 * - Fixed dt = 1/120 s accumulator (max 4 steps/frame)
 * - Semi-implicit Euler + quaternion integration with gyroscopic torque term
 * - Divergence-free air field: studio updraft (W0=6, H=0.9, b=0.2) + continuity radial flow
 *   + drinking-opening fizz plume + slow swirl + analytic curl noise
 * - Falling-plate lift/drag (C_L = A sin 2α, C_D = B - C cos 2α, CP offset)
 * - Analytic Campa Cola Can collider (never penetrates body/lid/tab, slides off narrow lid)
 * - Table collision (e=0.15, μ=0.6, rolling resistance, sleep/wake) + elastic flower-flower
 * - Per-flower petal spring secondary motion (ζ=0.15, 6–14 Hz)
 * - Zero Three.js imports; runs identically in Node tests and Web Workers.
 */

import {
  HIBISCUS_CONFIG,
  PHYSICS_CONFIG,
  STUDIO_TABLE_LAYOUT,
  TIER_SPECS,
  getSceneUnitsPerMeter,
  isStudioEnabledForItem,
  type QualityTier,
} from './config';
import {
  buildCampaCanCollider,
  canLocalDirToWorld,
  collideSphereCanLocal,
  getFizzPlumeWorldState,
  worldToCanLocal,
  type CanColliderData,
  type CanPose,
  type Vec3,
} from './canCollider';

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface HibiscusBody {
  id: number;
  isBud: boolean;
  hasLeaves: boolean;
  massKg: number;
  diameterM: number;
  collisionRadiusM: number;
  areaM2: number;
  inertia: Vec3; // Principal moments in body frame (kg*m^2)
  pos: Vec3;
  vel: Vec3;
  quat: Quat;
  angVel: Vec3; // Body-frame angular velocity (rad/s)
  ageSec: number;
  maxLifeSec: number;
  sleeping: boolean;
  sleepTimerSec: number;
  /** Per-flower petal secondary-motion spring */
  petalDeflect: number;
  petalVel: number;
  petalFreqHz: number;
  /** Preferred depth band: 0=close foreground, 1=focal plane, 2=far background */
  depthBand: 0 | 1 | 2;
  /** Visual variant index (0..5) */
  variantSeed: number;
}

export interface SimulationOptions {
  itemId: string;
  tier: QualityTier;
  seed?: number;
  collider?: CanColliderData;
  clockFn?: () => number;
  updraftW0?: number;
  enableCanCollision?: boolean;
  enableTableCollision?: boolean;
  enableFlowerCollision?: boolean;
  enableAutoRecycle?: boolean;
  enableFramingBounds?: boolean;
}

export const SNAPSHOT_STRIDE = 12;
// Layout per body: [px,py,pz, qx,qy,qz,qw, diameterM, isBud, hasLeaves, petalDeflect, depthBand]

/** Deterministic Mulberry32 PRNG */
export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function quatNormalize(q: Quat): Quat {
  const n = Math.hypot(q.x, q.y, q.z, q.w);
  if (!Number.isFinite(n) || n < 1e-12) return { x: 0, y: 0, z: 0, w: 1 };
  const inv = 1 / n;
  return { x: q.x * inv, y: q.y * inv, z: q.z * inv, w: q.w * inv };
}

export function rotateVecByQuat(v: Vec3, q: Quat): Vec3 {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

export function rotateVecByQuatInv(v: Vec3, q: Quat): Vec3 {
  return rotateVecByQuat(v, { x: -q.x, y: -q.y, z: -q.z, w: q.w });
}

export function computeWorldAngularMomentum(body: HibiscusBody): Vec3 {
  const lBody: Vec3 = {
    x: body.inertia.x * body.angVel.x,
    y: body.inertia.y * body.angVel.y,
    z: body.inertia.z * body.angVel.z,
  };
  return rotateVecByQuat(lBody, body.quat);
}

/**
 * Analytic divergence-free wind velocity field (SI m/s).
 * Components:
 * 1) Studio updraft fan under turntable center:
 *    W(r, y) = W0 * max(0, 1 - y/H) * exp(-(r/b)^2)
 *    Continuity radial velocity (exact ∇·u = 0 in cylindrical coords):
 *    u_r(r, y) = (W0 / (2*H)) * (b^2 / r) * (1 - exp(-(r/b)^2))
 * 2) Fizz plume from the can's REAL drinking opening beside the pull tab:
 *    divergence-free Gaussian jet decaying with height above opening.
 * 3) Slow vortex swirl around Y axis (purely azimuthal, ∇·u = 0).
 * 4) Analytic curl-noise potential field A = (sin(ky+t)*cos(kz), sin(kz+t)*cos(kx), sin(kx+t)*cos(ky))
 *    whose curl ∇×A is strictly divergence-free everywhere!
 */
export function evaluateWindField(
  p: Vec3,
  tSec: number,
  collider: CanColliderData,
  canPose: CanPose,
  w0Override?: number
): Vec3 {
  const w0 = w0Override ?? PHYSICS_CONFIG.updraft.w0Mps;
  const H = PHYSICS_CONFIG.updraft.heightM;
  const b = PHYSICS_CONFIG.updraft.jetRadiusM;
  const bSq = b * b;

  // 1) Studio updraft centered beneath turntable
  let vx = 0;
  let vy = 0;
  let vz = 0;
  const rx = p.x - canPose.position.x;
  const rz = p.z - canPose.position.z;
  const rSq = rx * rx + rz * rz;
  const yRel = p.y - canPose.position.y;

  if (yRel >= 0 && yRel < H && w0 !== 0) {
    const expTerm = Math.exp(-rSq / bSq);
    const heightRamp = Math.max(0, 1 - yRel / H);
    vy += w0 * heightRamp * expTerm;

    // Exact continuity balance: (1/r) d(r u_r)/dr = -dW/dy = (W0/H) * exp(-(r/b)^2)
    // Integrating: r*u_r = (W0*b^2)/(2*H) * (1 - exp(-(r/b)^2))
    const radialFactor =
      rSq > 1e-8
        ? (w0 * bSq * (1 - expTerm)) / (2 * H * rSq)
        : w0 / (2 * H);
    vx += rx * radialFactor;
    vz += rz * radialFactor;
  }

  // 2) Fizz plume strictly from the can's real drinking opening (divergence-free Gaussian jet)
  const plume = getFizzPlumeWorldState(collider, canPose);
  const px = p.x - plume.origin.x;
  const py = p.y - plume.origin.y;
  const pz = p.z - plume.origin.z;
  const jetH = PHYSICS_CONFIG.fizzPlume.decayHeightM;
  if (py >= 0 && py < jetH) {
    const prSq = px * px + pz * pz;
    const pj = Math.max(plume.radiusM, 0.004);
    const pjSq = pj * pj;
    const pExp = Math.exp(-prSq / pjSq);
    const vExit = PHYSICS_CONFIG.fizzPlume.exitSpeedMps;
    vy += vExit * (1 - py / jetH) * pExp;
    const pRad =
      prSq > 1e-10
        ? (vExit * pjSq * (1 - pExp)) / (2 * jetH * prSq)
        : vExit / (2 * jetH);
    vx += px * pRad;
    vz += pz * pRad;
  }

  // 3) Slow divergence-free swirl (u = (-ω z, 0, ω x))
  const omega = PHYSICS_CONFIG.swirlStrength * Math.exp(-rSq / 0.36);
  vx += -omega * rz;
  vz += omega * rx;

  // 4) Exact curl-noise ∇×A (identically divergence-free)
  const k = 3.2;
  const s = PHYSICS_CONFIG.curlStrength;
  const ph = tSec * 0.45;
  const kx = k * p.x;
  const ky = k * p.y;
  const kz = k * p.z;
  // A_x = sin(ky + ph) cos(kz), A_y = sin(kz + ph) cos(kx), A_z = sin(kx + ph) cos(ky)
  // (∇×A)_x = ∂A_z/∂y - ∂A_y/∂z = -k sin(kx+ph)sin(ky) - k cos(kz+ph)cos(kx)
  // (∇×A)_y = ∂A_x/∂z - ∂A_z/∂x = -k sin(ky+ph)sin(kz) - k cos(kx+ph)cos(ky)
  // (∇×A)_z = ∂A_y/∂x - ∂A_x/∂y = -k sin(kz+ph)sin(kx) - k cos(ky+ph)cos(kz)
  vx += -s * (Math.sin(kx + ph) * Math.sin(ky) + Math.cos(kz + ph) * Math.cos(kx));
  vy += -s * (Math.sin(ky + ph) * Math.sin(kz) + Math.cos(kx + ph) * Math.cos(ky));
  vz += -s * (Math.sin(kz + ph) * Math.sin(kx) + Math.cos(ky + ph) * Math.cos(kz));

  return { x: vx, y: vy, z: vz };
}

/**
 * Numerical central-difference divergence ∇·u for verification tests.
 */
export function estimateWindDivergence(
  p: Vec3,
  tSec: number,
  collider: CanColliderData,
  canPose: CanPose,
  eps: number = 1e-4,
  w0Override?: number
): number {
  const xp = evaluateWindField({ x: p.x + eps, y: p.y, z: p.z }, tSec, collider, canPose, w0Override);
  const xm = evaluateWindField({ x: p.x - eps, y: p.y, z: p.z }, tSec, collider, canPose, w0Override);
  const yp = evaluateWindField({ x: p.x, y: p.y + eps, z: p.z }, tSec, collider, canPose, w0Override);
  const ym = evaluateWindField({ x: p.x, y: p.y - eps, z: p.z }, tSec, collider, canPose, w0Override);
  const zp = evaluateWindField({ x: p.x, y: p.y, z: p.z + eps }, tSec, collider, canPose, w0Override);
  const zm = evaluateWindField({ x: p.x, y: p.y, z: p.z - eps }, tSec, collider, canPose, w0Override);
  return (xp.x - xm.x + yp.y - ym.y + zp.z - zm.z) / (2 * eps);
}

/** Analytic terminal velocity for a flat-falling hibiscus disc (α = π/2). */
export function computeAnalyticTerminalSpeed(massKg: number, diameterM: number): number {
  const rho = PHYSICS_CONFIG.airDensityKgM3;
  const r = diameterM * 0.5;
  const area = Math.PI * r * r;
  const vol = massKg / PHYSICS_CONFIG.petalDensityKgM3;
  const wNet = (massKg - rho * vol) * PHYSICS_CONFIG.gravityMps2;
  const cdFlat = PHYSICS_CONFIG.dragCoeffB + PHYSICS_CONFIG.dragCoeffC;
  return Math.sqrt((2 * Math.max(0, wNet)) / (rho * area * cdFlat));
}

function createBodyInertia(massKg: number, radiusM: number, thicknessM: number): Vec3 {
  // Thin disc inertia tensor: I_yy = 0.5 m r^2, I_xx = I_zz = 0.25 m r^2 + (1/12) m h^2
  const iy = 0.5 * massKg * radiusM * radiusM;
  const ix = 0.25 * massKg * radiusM * radiusM + (1 / 12) * massKg * thicknessM * thicknessM;
  return { x: ix, y: iy, z: ix };
}

function sanitizeFinite(body: HibiscusBody): void {
  const fix = (v: number, fallback: number = 0) => (Number.isFinite(v) ? v : fallback);
  body.pos.x = fix(body.pos.x);
  body.pos.y = fix(body.pos.y, 0.2);
  body.pos.z = fix(body.pos.z);
  body.vel.x = fix(body.vel.x);
  body.vel.y = fix(body.vel.y);
  body.vel.z = fix(body.vel.z);
  body.angVel.x = fix(body.angVel.x);
  body.angVel.y = fix(body.angVel.y);
  body.angVel.z = fix(body.angVel.z);
  body.quat = quatNormalize({
    x: fix(body.quat.x),
    y: fix(body.quat.y),
    z: fix(body.quat.z),
    w: fix(body.quat.w, 1),
  });
}

function clampSpeed(v: Vec3, maxMag: number): void {
  const m = Math.hypot(v.x, v.y, v.z);
  if (m > maxMag && m > 1e-12) {
    const s = maxMag / m;
    v.x *= s;
    v.y *= s;
    v.z *= s;
  }
}

/** Approximate outer rendered petal/calyx radius (meters) matching hibiscusRig scale factor. */
export function getEffectiveRenderedRadiusM(body: Pick<HibiscusBody, 'diameterM'>): number {
  return body.diameterM * 0.275;
}

/**
 * Center of mass offset in flower local frame (meters).
 * The dense receptacle/calyx shifts the COM slightly below the thin petal cup plane (local -Y),
 * so flowers strongly prefer resting on their back (cup up) or broadly angled side/face rather
 * than balancing vertically on the thin outer petal rim.
 */
export function computeHibiscusCenterOfMassOffset(
  body: Pick<HibiscusBody, 'diameterM' | 'isBud'>
): Vec3 {
  const shift = body.isBud ? -0.0085 : -0.0065;
  return { x: 0, y: shift, z: 0 };
}

/**
 * 5-vertex outer petal support polygon in local XZ plane (meters) approximating the 5-lobed bloom.
 * Used to determine whether the world-projected COM lies inside the table contact patch.
 */
export function computeHibiscusSupportPolygon(
  body: Pick<HibiscusBody, 'diameterM' | 'isBud'>
): Array<{ x: number; z: number }> {
  const r = getEffectiveRenderedRadiusM(body) * (body.isBud ? 0.56 : 0.78);
  const verts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    verts.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
  }
  return verts;
}

/**
 * Ray-casting / cross-product test checking whether a 2D projected point (x, z)
 * lies inside the convex outer petal support polygon (meters).
 */
export function isPointInsideSupportPolygon(
  x: number,
  z: number,
  polygon: ReadonlyArray<{ x: number; z: number }>
): boolean {
  if (polygon.length < 3) return false;
  let hasPos = false;
  let hasNeg = false;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const cross = (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x);
    if (cross > 1e-9) hasPos = true;
    else if (cross < -1e-9) hasNeg = true;
    if (hasPos && hasNeg) return false;
  }
  return true;
}

/**
 * True when a resting hibiscus lies stably on its back (cup upward) or broad face/side,
 * and NOT balanced upright/edge-on on its thin outer petal rim.
 */
export function isStableRestPose(quat: Quat, isBud: boolean = false): boolean {
  const nWorld = rotateVecByQuat({ x: 0, y: 1, z: 0 }, quat);
  const minAbsNormalY = isBud ? 0.56 : 0.68;
  return Math.abs(nWorld.y) >= minAbsNormalY;
}

export class HibiscusSimulation {
  readonly collider: CanColliderData;
  itemId: string;
  private rng: () => number;
  private readonly clockFn: () => number;
  private tier: QualityTier;
  private bodies: HibiscusBody[] = [];
  private simTimeSec = 0;
  private accumulatorSec = 0;
  private gustTimerSec = 0;
  private gustStrength = 0;
  private updraftW0: number;
  private readonly enableCanCollision: boolean;
  private readonly enableTableCollision: boolean;
  private readonly enableFlowerCollision: boolean;
  private readonly enableAutoRecycle: boolean;
  private readonly enableFramingBounds: boolean;
  private readonly unitsPerMeter: number;
  private nextBodyId = 1;
  canPose: CanPose = { position: { x: 0, y: 0, z: 0 }, yawRad: 0 };

  constructor(options: SimulationOptions) {
    this.itemId = options.itemId;
    this.tier = options.tier;
    this.rng = createSeededRng(options.seed ?? 19730519);
    this.clockFn = options.clockFn ?? (() => 0);
    this.collider = options.collider ?? buildCampaCanCollider();
    this.updraftW0 = options.updraftW0 ?? PHYSICS_CONFIG.updraft.w0Mps;
    this.enableCanCollision = options.enableCanCollision ?? true;
    this.enableTableCollision = options.enableTableCollision ?? true;
    this.enableFlowerCollision = options.enableFlowerCollision ?? true;
    this.enableAutoRecycle = options.enableAutoRecycle ?? true;
    this.enableFramingBounds =
      options.enableFramingBounds ??
      (this.enableAutoRecycle && this.enableCanCollision && this.enableTableCollision);
    this.unitsPerMeter = getSceneUnitsPerMeter(this.collider.heightM);
    void this.clockFn;

    this.respawnForTier(this.tier);
  }

  getBodies(): readonly HibiscusBody[] {
    return this.bodies;
  }

  getSimTimeSec(): number {
    return this.simTimeSec;
  }

  getGustFactor(): number {
    return this.gustStrength;
  }

  setUpdraftW0(w0: number): void {
    this.updraftW0 = Math.max(0, Math.min(18, w0));
  }

  setTier(tier: QualityTier): void {
    if (tier === this.tier) return;
    this.tier = tier;
    this.respawnForTier(tier);
  }

  setCustomBodies(bodies: HibiscusBody[]): void {
    this.bodies = bodies;
  }

  clearBodies(): void {
    this.bodies = [];
  }

  /**
   * Strict item scope transition: clears all live bodies immediately for any item
   * other than the Campa Cola can (`campaColaCan`).
   */
  setActiveItem(nextItemId: string): HibiscusBody[] {
    this.itemId = nextItemId;
    if (!isStudioEnabledForItem(nextItemId)) {
      this.bodies = [];
      this.gustStrength = 0;
      return this.bodies;
    }
    return this.respawnForTier(this.tier);
  }

  /**
   * Spawn flowers strictly for `campaColaCan` (returns 0 bodies for every other item!).
   * Distributes depth bands (2–3 close, 3–4 focal, rest far) and diagonal upper-left -> lower-right flow.
   */
  respawnForTier(tier: QualityTier): HibiscusBody[] {
    this.bodies = [];
    if (!isStudioEnabledForItem(this.itemId)) {
      return this.bodies;
    }
    const targetCount = TIER_SPECS[tier].flowerCount;
    if (targetCount <= 0) return this.bodies;

    for (let i = 0; i < targetCount; i++) {
      this.bodies.push(this.createFlowerBody(i, targetCount));
    }
    return this.bodies;
  }

  private createFlowerBody(index: number, total: number): HibiscusBody {
    const isBud = index % 2 === 1; // 50% half-open buds
    const hasLeaves = !isBud && index % 3 === 0;
    const diameterM = isBud ? HIBISCUS_CONFIG.budDiameterM : HIBISCUS_CONFIG.diameterM;
    const massKg = isBud ? HIBISCUS_CONFIG.budMassKg : HIBISCUS_CONFIG.massKg;
    const radiusM = diameterM * 0.5;
    // Depth bands: 2–3 close foreground, 3–4 focal plane, rest far
    const closeCount = Math.min(total, total >= 9 ? 3 : 2);
    const focalCount = Math.min(total - closeCount, total >= 9 ? 4 : Math.max(2, total - closeCount));
    const depthBand: 0 | 1 | 2 =
      index < closeCount ? 0 : index < closeCount + focalCount ? 1 : 2;

    // Asymmetric diagonal sweep upper-left (-x, +y) -> lower-right (+x, -y) keeping center label, can base, top header & screen edges clear
    const t = total > 1 ? index / (total - 1) : 0.25;
    const isUpperLeft = t < 0.52;
    const k = isUpperLeft ? t / 0.52 : (t - 0.52) / 0.48;
    const baseX = isUpperLeft
      ? -(0.098 - k * 0.022 + (this.rng() - 0.5) * 0.012)
      : 0.076 + k * 0.024 + (this.rng() - 0.5) * 0.012;
    const baseY = isUpperLeft
      ? 0.098 - k * 0.026 + (this.rng() - 0.5) * 0.012
      : 0.068 - k * 0.024 + (this.rng() - 0.5) * 0.012;
    // Push foreground depth band closer for natural bokeh DOF separation
    const baseZ = depthBand === 0 ? 0.048 + this.rng() * 0.014 : depthBand === 1 ? (this.rng() - 0.5) * 0.028 : -0.052;

    // Random initial orientation quaternion
    const u1 = this.rng();
    const u2 = this.rng() * Math.PI * 2;
    const u3 = this.rng() * Math.PI * 2;
    const s1 = Math.sqrt(1 - u1);
    const s2 = Math.sqrt(u1);
    const quat = quatNormalize({
      x: s1 * Math.sin(u2),
      y: s1 * Math.cos(u2),
      z: s2 * Math.sin(u3),
      w: s2 * Math.cos(u3),
    });

    const body: HibiscusBody = {
      id: this.nextBodyId++,
      isBud,
      hasLeaves,
      massKg,
      diameterM,
      collisionRadiusM: radiusM * 0.52,
      areaM2: Math.PI * radiusM * radiusM,
      inertia: createBodyInertia(massKg, radiusM, HIBISCUS_CONFIG.thicknessM),
      pos: { x: baseX, y: Math.max(0.05, baseY), z: baseZ },
      vel: {
        x: (this.rng() - 0.5) * 0.08,
        y: -0.05 + this.rng() * 0.1,
        z: (this.rng() - 0.5) * 0.06,
      },
      quat,
      angVel: {
        x: (this.rng() - 0.5) * 1.4,
        y: (this.rng() - 0.5) * 1.1,
        z: (this.rng() - 0.5) * 1.4,
      },
      ageSec: this.rng() * 8,
      maxLifeSec: HIBISCUS_CONFIG.lifetimeSec,
      sleeping: false,
      sleepTimerSec: 0,
      petalDeflect: 0,
      petalVel: 0,
      petalFreqHz:
        HIBISCUS_CONFIG.petalSpring.minFreqHz +
        this.rng() * (HIBISCUS_CONFIG.petalSpring.maxFreqHz - HIBISCUS_CONFIG.petalSpring.minFreqHz),
      depthBand,
      variantSeed: index % 6,
    };

    // Ensure spawned body never intersects the can, ice cubes, or table/coaster
    this.resolveCanCollision(body);
    if (this.enableTableCollision) {
      this.resolveIceCollisions(body);
      this.resolveTableCollision(body, 0);
    }
    return body;
  }

  /** Trigger a decaying radial explode gust (τ = 0.6 s) when explode toggle flips. */
  triggerExplodeGust(strength: number = 1.0): void {
    this.gustStrength = Math.max(this.gustStrength, strength);
    this.gustTimerSec = 0;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      b.sleeping = false;
      b.sleepTimerSec = 0;
      const dx = b.pos.x - this.canPose.position.x;
      const dz = b.pos.z - this.canPose.position.z;
      const d = Math.hypot(dx, dz) || 1;
      const kick = PHYSICS_CONFIG.explodeGustSpeedMps * strength;
      b.vel.x += (dx / d) * kick * 0.55;
      b.vel.z += (dz / d) * kick * 0.55;
      b.vel.y += kick * 0.25;
      b.angVel.x += (this.rng() - 0.5) * 4.5 * strength;
      b.angVel.z += (this.rng() - 0.5) * 4.5 * strength;
    }
  }

  /** Advance using fixed dt=1/120 s accumulator (max 4 steps per frame). */
  advance(frameDtSec: number): number {
    const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(frameDtSec) ? frameDtSec : 0));
    this.accumulatorSec += safeDt;
    const h = PHYSICS_CONFIG.fixedDt;
    let steps = 0;
    while (this.accumulatorSec >= h - 1e-12 && steps < PHYSICS_CONFIG.maxStepsPerFrame) {
      this.stepFixed(h);
      this.accumulatorSec -= h;
      steps++;
    }
    if (steps === PHYSICS_CONFIG.maxStepsPerFrame && this.accumulatorSec > h) {
      this.accumulatorSec = h;
    }
    return steps;
  }

  /** Execute one fixed SI physics step of length dt (seconds). */
  stepFixed(dt: number): void {
    if (!isStudioEnabledForItem(this.itemId)) {
      if (this.bodies.length > 0) this.bodies = [];
      return;
    }
    this.simTimeSec += dt;

    // Update decaying explode gust envelope exp(-t/τ)
    if (this.gustStrength > 1e-5) {
      this.gustTimerSec += dt;
      this.gustStrength *= Math.exp(-dt / PHYSICS_CONFIG.explodeGustTauSec);
      if (this.gustStrength < 1e-5) this.gustStrength = 0;
    }

    const rho = PHYSICS_CONFIG.airDensityKgM3;
    const mu = PHYSICS_CONFIG.airDynamicViscosityPaS;
    const g = PHYSICS_CONFIG.gravityMps2;

    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      b.ageSec += dt;

      if (this.enableAutoRecycle && b.ageSec >= b.maxLifeSec) {
        const fresh = this.createFlowerBody(i, this.bodies.length);
        fresh.ageSec = 0;
        this.bodies[i] = fresh;
        continue;
      }

      if (b.sleeping) {
        continue;
      }

      const wind = evaluateWindField(b.pos, this.simTimeSec, this.collider, this.canPose, this.updraftW0);

      // Add decaying explode gust radial wind
      if (this.gustStrength > 1e-4) {
        const rx = b.pos.x - this.canPose.position.x;
        const rz = b.pos.z - this.canPose.position.z;
        const dist = Math.hypot(rx, rz) || 1;
        const gSpeed = PHYSICS_CONFIG.explodeGustSpeedMps * this.gustStrength;
        wind.x += (rx / dist) * gSpeed;
        wind.z += (rz / dist) * gSpeed;
        wind.y += gSpeed * 0.15;
      }

      const relVx = wind.x - b.vel.x;
      const relVy = wind.y - b.vel.y;
      const relVz = wind.z - b.vel.z;
      const relSpeed = Math.hypot(relVx, relVy, relVz);

      // Gravity + Archimedes buoyancy
      const vol = b.massKg / PHYSICS_CONFIG.petalDensityKgM3;
      const netMass = b.massKg - rho * vol;
      let fx = 0;
      let fy = -netMass * g;
      let fz = 0;

      // Body normal in world space (local +Y faces out of flower cup)
      const nWorld = rotateVecByQuat({ x: 0, y: 1, z: 0 }, b.quat);

      let txW = 0;
      let tyW = 0;
      let tzW = 0;

      if (relSpeed > 1e-6) {
        const ux = relVx / relSpeed;
        const uy = relVy / relSpeed;
        const uz = relVz / relSpeed;
        const cosNormal = ux * nWorld.x + uy * nWorld.y + uz * nWorld.z;
        // Angle of attack α between relative airflow and petal plane (0 edge-on, π/2 flat-on)
        const sinAlpha = Math.min(1, Math.abs(cosNormal));
        const alpha = Math.asin(sinAlpha);

        // Falling-plate lift & drag: C_L = A sin(2α), C_D = B - C cos(2α)
        const cL = PHYSICS_CONFIG.liftCoeffA * Math.sin(2 * alpha);
        const cD = PHYSICS_CONFIG.dragCoeffB - PHYSICS_CONFIG.dragCoeffC * Math.cos(2 * alpha);

        // Blend quadratic drag with low-Re Stokes drag
        const re = (rho * relSpeed * b.diameterM) / mu;
        const stokesFactor = re > 1e-4 ? Math.min(1, 24 / (re + 24)) : 1;
        const fQuadDrag = 0.5 * rho * b.areaM2 * cD * relSpeed * relSpeed;
        const fStokesDrag = 3 * Math.PI * mu * b.diameterM * relSpeed;
        const fDrag = fQuadDrag * (1 - stokesFactor * 0.15) + fStokesDrag * stokesFactor;

        fx += ux * fDrag;
        fy += uy * fDrag;
        fz += uz * fDrag;

        // Lift perpendicular to airflow in plane of (u, n)
        const dotUN = cosNormal;
        let lx = nWorld.x - dotUN * ux;
        let ly = nWorld.y - dotUN * uy;
        let lz = nWorld.z - dotUN * uz;
        const lLen = Math.hypot(lx, ly, lz);
        if (lLen > 1e-5) {
          const sign = dotUN >= 0 ? -1 : 1;
          lx = (lx / lLen) * sign;
          ly = (ly / lLen) * sign;
          lz = (lz / lLen) * sign;
          const fLift = 0.5 * rho * b.areaM2 * cL * relSpeed * relSpeed;
          fx += lx * fLift;
          fy += ly * fLift;
          fz += lz * fLift;

          // Center-of-pressure offset torque creates realistic tumbling / fluttering
          const cpOffset = b.diameterM * 0.18 * Math.cos(alpha);
          const rxCp = lx * cpOffset;
          const ryCp = ly * cpOffset;
          const rzCp = lz * cpOffset;
          const fTotalX = ux * fDrag + lx * fLift;
          const fTotalY = uy * fDrag + ly * fLift;
          const fTotalZ = uz * fDrag + lz * fLift;
          txW += ryCp * fTotalZ - rzCp * fTotalY;
          tyW += rzCp * fTotalX - rxCp * fTotalZ;
          tzW += rxCp * fTotalY - ryCp * fTotalX;
        }
      }

      // Effective mass with added air mass
      const addedMass = PHYSICS_CONFIG.addedMassCoeff * rho * (Math.PI / 6) * b.diameterM ** 3;
      const effMass = b.massKg + addedMass;

      // Semi-implicit Euler linear step
      b.vel.x += (fx / effMass) * dt;
      b.vel.y += (fy / effMass) * dt;
      b.vel.z += (fz / effMass) * dt;
      clampSpeed(b.vel, PHYSICS_CONFIG.maxSpeedMps);

      b.pos.x += b.vel.x * dt;
      b.pos.y += b.vel.y * dt;
      b.pos.z += b.vel.z * dt;

      // Transform world torque to body frame & add angular damping + gyroscopic term ω × (I ω)
      const tauB = rotateVecByQuatInv({ x: txW, y: tyW, z: tzW }, b.quat);
      const angDrag = 0.00018 * (b.diameterM / 0.1) ** 3;
      tauB.x -= angDrag * b.angVel.x;
      tauB.y -= angDrag * b.angVel.y * 0.6;
      tauB.z -= angDrag * b.angVel.z;

      const Ix = b.inertia.x;
      const Iy = b.inertia.y;
      const Iz = b.inertia.z;
      const wx = b.angVel.x;
      const wy = b.angVel.y;
      const wz = b.angVel.z;

      const gyroX = (Iy - Iz) * wy * wz;
      const gyroY = (Iz - Ix) * wz * wx;
      const gyroZ = (Ix - Iy) * wx * wy;

      b.angVel.x += ((tauB.x - gyroX) / Ix) * dt;
      b.angVel.y += ((tauB.y - gyroY) / Iy) * dt;
      b.angVel.z += ((tauB.z - gyroZ) / Iz) * dt;
      clampSpeed(b.angVel, PHYSICS_CONFIG.maxAngularSpeedRadPerSec);

      // Quaternion integration: q' = 0.5 * q ⊗ (ω, 0)
      const q = b.quat;
      const dqW = 0.5 * (-q.x * b.angVel.x - q.y * b.angVel.y - q.z * b.angVel.z);
      const dqX = 0.5 * (q.w * b.angVel.x + q.y * b.angVel.z - q.z * b.angVel.y);
      const dqY = 0.5 * (q.w * b.angVel.y + q.z * b.angVel.x - q.x * b.angVel.z);
      const dqZ = 0.5 * (q.w * b.angVel.z + q.x * b.angVel.y - q.y * b.angVel.x);
      b.quat = quatNormalize({
        x: q.x + dqX * dt,
        y: q.y + dqY * dt,
        z: q.z + dqZ * dt,
        w: q.w + dqW * dt,
      });

      // Secondary-motion petal spring (ζ = 0.15, f = 6–14 Hz)
      const omegaN = 2 * Math.PI * b.petalFreqHz;
      const zeta = HIBISCUS_CONFIG.petalSpring.dampingRatio;
      const drive = (relSpeed * 0.08 - b.vel.y * 0.06) * 1.4;
      const accel = omegaN * omegaN * (drive - b.petalDeflect) - 2 * zeta * omegaN * b.petalVel;
      b.petalVel += accel * dt;
      b.petalDeflect = Math.max(-0.42, Math.min(0.42, b.petalDeflect + b.petalVel * dt));

      // Collisions & soft hero framing containment
      if (this.enableFramingBounds) {
        this.applyFramingBounds(b, dt);
      }
      if (this.enableCanCollision) {
        this.resolveCanCollision(b);
      }
      if (this.enableTableCollision) {
        this.resolveIceCollisions(b);
        this.resolveTableCollision(b, dt);
      }

      sanitizeFinite(b);
    }

    if (this.enableFlowerCollision) {
      this.resolveFlowerCollisions();
    }
  }

  /** Step a single body in pure vacuum with zero drag/gravity (for angular momentum conservation tests). */
  stepTorqueFree(body: HibiscusBody, dt: number): void {
    const Ix = body.inertia.x;
    const Iy = body.inertia.y;
    const Iz = body.inertia.z;
    const wDeriv = (w: Vec3): Vec3 => ({
      x: ((Iy - Iz) * w.y * w.z) / Ix,
      y: ((Iz - Ix) * w.z * w.x) / Iy,
      z: ((Ix - Iy) * w.x * w.y) / Iz,
    });
    const qDeriv = (q: Quat, w: Vec3): Quat => ({
      w: 0.5 * (-q.x * w.x - q.y * w.y - q.z * w.z),
      x: 0.5 * (q.w * w.x + q.y * w.z - q.z * w.y),
      y: 0.5 * (q.w * w.y + q.z * w.x - q.x * w.z),
      z: 0.5 * (q.w * w.z + q.x * w.y - q.y * w.x),
    });
    const addW = (a: Vec3, b: Vec3, s: number): Vec3 => ({
      x: a.x + b.x * s,
      y: a.y + b.y * s,
      z: a.z + b.z * s,
    });
    const addQ = (a: Quat, b: Quat, s: number): Quat => ({
      x: a.x + b.x * s,
      y: a.y + b.y * s,
      z: a.z + b.z * s,
      w: a.w + b.w * s,
    });

    const w0 = body.angVel;
    const q0 = body.quat;

    const kw1 = wDeriv(w0);
    const kq1 = qDeriv(q0, w0);

    const w2 = addW(w0, kw1, 0.5 * dt);
    const q2 = addQ(q0, kq1, 0.5 * dt);
    const kw2 = wDeriv(w2);
    const kq2 = qDeriv(q2, w2);

    const w3 = addW(w0, kw2, 0.5 * dt);
    const q3 = addQ(q0, kq2, 0.5 * dt);
    const kw3 = wDeriv(w3);
    const kq3 = qDeriv(q3, w3);

    const w4 = addW(w0, kw3, dt);
    const q4 = addQ(q0, kq3, dt);
    const kw4 = wDeriv(w4);
    const kq4 = qDeriv(q4, w4);

    body.angVel = {
      x: w0.x + (dt / 6) * (kw1.x + 2 * kw2.x + 2 * kw3.x + kw4.x),
      y: w0.y + (dt / 6) * (kw1.y + 2 * kw2.y + 2 * kw3.y + kw4.y),
      z: w0.z + (dt / 6) * (kw1.z + 2 * kw2.z + 2 * kw3.z + kw4.z),
    };
    body.quat = quatNormalize({
      x: q0.x + (dt / 6) * (kq1.x + 2 * kq2.x + 2 * kq3.x + kq4.x),
      y: q0.y + (dt / 6) * (kq1.y + 2 * kq2.y + 2 * kq3.y + kq4.y),
      z: q0.z + (dt / 6) * (kq1.z + 2 * kq2.z + 2 * kq3.z + kq4.z),
      w: q0.w + (dt / 6) * (kq1.w + 2 * kq2.w + 2 * kq3.w + kq4.w),
    });
  }

  private resolveCanCollision(body: HibiscusBody): void {
    const localPos = worldToCanLocal(body.pos, this.canPose);
    const hit = collideSphereCanLocal(this.collider, localPos, body.collisionRadiusM);
    if (!hit.hit) return;

    const nW = canLocalDirToWorld(hit.normalLocal, this.canPose);
    // Positional separation (extra tiny epsilon guarantees zero penetration)
    const push = hit.penetration + 0.0004;
    body.pos.x += nW.x * push;
    body.pos.y += nW.y * push;
    body.pos.z += nW.z * push;

    // Velocity impulse with printed aluminum e=0.15, μ=0.35
    const vn = body.vel.x * nW.x + body.vel.y * nW.y + body.vel.z * nW.z;
    if (vn < 0) {
      const e = this.collider.restitution;
      const jn = -(1 + e) * vn;
      body.vel.x += nW.x * jn;
      body.vel.y += nW.y * jn;
      body.vel.z += nW.z * jn;

      // Tangential friction
      const tx = body.vel.x - vn * nW.x;
      const ty = body.vel.y - vn * nW.y;
      const tz = body.vel.z - vn * nW.z;
      const vt = Math.hypot(tx, ty, tz);
      if (vt > 1e-6) {
        const jt = Math.min(vt, this.collider.friction * jn);
        body.vel.x -= (tx / vt) * jt;
        body.vel.y -= (ty / vt) * jt;
        body.vel.z -= (tz / vt) * jt;
      }
    }

    // Never allow flowers to come to rest on the narrow lid face: gently nudge radially off
    if (hit.part === 'lid' && Math.hypot(body.vel.x, body.vel.z) < 0.09) {
      const rx = body.pos.x - this.canPose.position.x;
      const rz = body.pos.z - this.canPose.position.z;
      const rLen = Math.hypot(rx, rz);
      const outX = rLen > 1e-5 ? rx / rLen : 1;
      const outZ = rLen > 1e-5 ? rz / rLen : 0;
      body.vel.x += outX * 0.14;
      body.vel.z += outZ * 0.14;
    }

    body.sleeping = false;
    body.sleepTimerSec = 0;
  }

  private applyFramingBounds(body: HibiscusBody, dt: number): void {
    const cx = this.canPose.position.x;
    const cy = this.canPose.position.y;
    const cz = this.canPose.position.z;
    const maxX = 0.104;
    const maxZ = 0.066;
    const maxY = 0.104;

    const dx = body.pos.x - cx;
    if (Math.abs(dx) > maxX) {
      const sign = dx > 0 ? 1 : -1;
      const over = Math.abs(dx) - maxX;
      body.vel.x -= sign * over * 18.0 * dt;
      if (Math.abs(dx) > maxX + 0.022) {
        body.pos.x = cx + sign * (maxX + 0.022);
        if (body.vel.x * sign > 0) body.vel.x *= -0.35;
      }
    }

    const dz = body.pos.z - cz;
    if (Math.abs(dz) > maxZ) {
      const sign = dz > 0 ? 1 : -1;
      const over = Math.abs(dz) - maxZ;
      body.vel.z -= sign * over * 18.0 * dt;
      if (Math.abs(dz) > maxZ + 0.018) {
        body.pos.z = cz + sign * (maxZ + 0.018);
        if (body.vel.z * sign > 0) body.vel.z *= -0.35;
      }
    }

    const dy = body.pos.y - cy;
    if (dy > maxY) {
      const over = dy - maxY;
      body.vel.y -= over * 26.0 * dt;
      if (dy > maxY + 0.014) {
        body.pos.y = cy + maxY + 0.014;
        if (body.vel.y > 0) body.vel.y *= -0.3;
      }
    }
  }

  private resolveIceCollisions(body: HibiscusBody): void {
    const upm = this.unitsPerMeter;
    const tableOffsetM =
      (STUDIO_TABLE_LAYOUT.tableYInEnv - STUDIO_TABLE_LAYOUT.canBottomYInEnv) / upm;
    // Account for actual rendered bloom radius so petals never slice into ice cubes
    const flowerR = getEffectiveRenderedRadiusM(body) * 0.88;
    const cubes = STUDIO_TABLE_LAYOUT.icePlacements;

    for (let i = 0; i < cubes.length; i++) {
      const c = cubes[i];
      const cx = this.canPose.position.x + c.x / upm;
      const cy = this.canPose.position.y + tableOffsetM + (STUDIO_TABLE_LAYOUT.iceCenterHeightFactor * c.s) / upm;
      const cz = this.canPose.position.z + c.z / upm;
      const cubeR = (STUDIO_TABLE_LAYOUT.iceSphereRadiusFactor * c.s) / upm;
      const minD = cubeR + flowerR;

      const dx = body.pos.x - cx;
      const dy = body.pos.y - cy;
      const dz = body.pos.z - cz;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq >= minD * minD) continue;

      const d = Math.sqrt(dSq);
      let nx = 0;
      let ny = 1;
      let nz = 0;
      if (d > 1e-6) {
        nx = dx / d;
        ny = dy / d;
        nz = dz / d;
      }
      // Bias slightly upward so blooms glide gracefully over the top of ice cubes
      ny = Math.max(ny, 0.35);
      const nLen = Math.hypot(nx, ny, nz);
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      const push = minD - d + 0.001;
      body.pos.x += nx * push;
      body.pos.y += ny * push;
      body.pos.z += nz * push;

      const vn = body.vel.x * nx + body.vel.y * ny + body.vel.z * nz;
      if (vn < 0) {
        const jn = -(1 + PHYSICS_CONFIG.table.restitution) * vn;
        body.vel.x += nx * jn;
        body.vel.y += ny * jn;
        body.vel.z += nz * jn;
      }
      body.sleeping = false;
      body.sleepTimerSec = 0;
    }
  }

  private resolveTableCollision(body: HibiscusBody, dt: number): void {
    const upm = this.unitsPerMeter;
    const tableSurfaceM =
      this.canPose.position.y +
      (STUDIO_TABLE_LAYOUT.tableYInEnv - STUDIO_TABLE_LAYOUT.canBottomYInEnv) / upm;
    const coasterRadiusM = STUDIO_TABLE_LAYOUT.coasterRadiusUnits / upm;
    const coasterTopM =
      tableSurfaceM + STUDIO_TABLE_LAYOUT.coasterHeightUnits / upm;
    const horizDistFromCan = Math.hypot(
      body.pos.x - this.canPose.position.x,
      body.pos.z - this.canPose.position.z
    );
    const localSurfaceY =
      horizDistFromCan < coasterRadiusM + 0.016 ? coasterTopM : tableSurfaceM;

    // Orientation-aware lowest petal/calyx/leaf tip height so tilted flowers never slice through table or coaster
    const nWorld = rotateVecByQuat({ x: 0, y: 1, z: 0 }, body.quat);
    const horizSin = Math.sqrt(Math.max(0, 1 - nWorld.y * nWorld.y));
    const renderedRadiusM = getEffectiveRenderedRadiusM(body);
    const lowerStemClearance = nWorld.y < 0.2 ? 0.011 : 0.008;
    const effectiveHalfHeight = Math.max(
      body.collisionRadiusM,
      renderedRadiusM * horizSin + lowerStemClearance
    );
    const floorY = Math.max(this.canPose.position.y + body.collisionRadiusM, localSurfaceY + effectiveHalfHeight);

    if (body.pos.y > floorY) {
      body.sleepTimerSec = 0;
      return;
    }

    body.pos.y = floorY;
    const tCfg = PHYSICS_CONFIG.table;
    if (body.vel.y < 0) {
      body.vel.y = -body.vel.y * tCfg.restitution;
      if (Math.abs(body.vel.y) < 0.02) body.vel.y = 0;
    }

    // Support polygon & Center-of-Mass tipping stability:
    // Flowers cannot balance vertically on their narrow outer petal rim. When the COM
    // projects outside the broad stable support face, apply a gravitational tipping torque
    // (tau = r_com x F_g) toward the nearest flat rest pose (back of bloom or broad face).
    const comLocal = computeHibiscusCenterOfMassOffset(body);
    const comWorld = rotateVecByQuat(comLocal, body.quat);
    const supportPoly = computeHibiscusSupportPolygon(body);
    // Project the 5-vertex support polygon scaled by horizontal tilt onto table XZ plane
    const cosFlat = Math.max(0.18, Math.abs(nWorld.y));
    const projectedPoly = supportPoly.map((v) => ({ x: v.x * cosFlat, z: v.z * cosFlat }));
    const comInSupport = isPointInsideSupportPolygon(comWorld.x, comWorld.z, projectedPoly);
    const supportRadiusM = supportPoly[0] ? Math.hypot(supportPoly[0].x, supportPoly[0].z) : renderedRadiusM * 0.7;
    const stablePose = comInSupport && isStableRestPose(body.quat, body.isBud);

    if (!stablePose) {
      // Tipping axis lies horizontally perpendicular to nWorld & world up (0, 1, 0)
      let ax = -nWorld.z;
      let az = nWorld.x;
      const aLen = Math.hypot(ax, az);
      if (aLen < 1e-4) {
        ax = 1;
        az = 0;
      } else {
        ax /= aLen;
        az /= aLen;
      }
      // Prefer settling onto the heavier calyx back (+Y) when near horizontal or slightly upright
      const preferUp = nWorld.y >= -0.25 ? 1 : -1;
      const comProjHoriz = Math.hypot(comWorld.x, comWorld.z);
      const leverArmM = Math.max(renderedRadiusM * 0.65, comProjHoriz + Math.abs(nWorld.x) * supportRadiusM * 0.15);
      const tipMag = body.massKg * PHYSICS_CONFIG.gravityMps2 * leverArmM * 2.8;
      // cross((ax,0,az), nWorld).y = az*n.x - ax*n.z = (n.x^2 + n.z^2)/len > 0, so +axis raises nWorld.y toward +1
      const sign = preferUp > 0 ? 1 : -1;
      const tauTipW: Vec3 = {
        x: ax * tipMag * sign,
        y: 0,
        z: az * tipMag * sign,
      };
      const tauTipB = rotateVecByQuatInv(tauTipW, body.quat);
      body.angVel.x += (tauTipB.x / body.inertia.x) * dt;
      body.angVel.y += (tauTipB.y / body.inertia.y) * dt;
      body.angVel.z += (tauTipB.z / body.inertia.z) * dt;
      // Extra damping on lateral spin so the bloom settles smoothly without endless rocking
      body.angVel.x *= Math.exp(-3.2 * dt);
      body.angVel.z *= Math.exp(-3.2 * dt);
      body.sleeping = false;
      body.sleepTimerSec = 0;
    }

    // Coulomb friction + rolling resistance on table surface
    const horizSpeed = Math.hypot(body.vel.x, body.vel.z);
    if (horizSpeed > 1e-6) {
      const decel = (tCfg.friction * PHYSICS_CONFIG.gravityMps2 + tCfg.rollingResistance) * dt;
      const scale = Math.max(0, 1 - decel / horizSpeed);
      body.vel.x *= scale;
      body.vel.z *= scale;
    }
    body.angVel.x *= Math.exp(-6.5 * dt);
    body.angVel.y *= Math.exp(-4.0 * dt);
    body.angVel.z *= Math.exp(-6.5 * dt);

    const speed = Math.hypot(body.vel.x, body.vel.y, body.vel.z);
    const aSpeed = Math.hypot(body.angVel.x, body.angVel.y, body.angVel.z);
    if (stablePose && speed < tCfg.sleepLinearSpeedMps && aSpeed < tCfg.sleepAngularSpeedRadS) {
      body.sleepTimerSec += dt;
      if (body.sleepTimerSec >= tCfg.sleepHoldSec) {
        body.sleeping = true;
        body.vel = { x: 0, y: 0, z: 0 };
        body.angVel = { x: 0, y: 0, z: 0 };
      }
    } else {
      body.sleepTimerSec = 0;
    }
  }

  private resolveFlowerCollisions(): void {
    const n = this.bodies.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = this.bodies[i];
        const b = this.bodies[j];
        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const dz = b.pos.z - a.pos.z;
        const minD = a.collisionRadiusM + b.collisionRadiusM;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq >= minD * minD || dSq < 1e-12) continue;

        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const ny = dy / d;
        const nz = dz / d;
        const overlap = minD - d;
        const invMa = 1 / a.massKg;
        const invMb = 1 / b.massKg;
        const invSum = invMa + invMb;

        // Positional split weighted by inverse mass
        a.pos.x -= nx * overlap * (invMa / invSum);
        a.pos.y -= ny * overlap * (invMa / invSum);
        a.pos.z -= nz * overlap * (invMa / invSum);
        b.pos.x += nx * overlap * (invMb / invSum);
        b.pos.y += ny * overlap * (invMb / invSum);
        b.pos.z += nz * overlap * (invMb / invSum);

        const rvx = b.vel.x - a.vel.x;
        const rvy = b.vel.y - a.vel.y;
        const rvz = b.vel.z - a.vel.z;
        const relNorm = rvx * nx + rvy * ny + rvz * nz;
        if (relNorm >= 0) continue;

        const jImp = (-(1 + PHYSICS_CONFIG.flowerRestitution) * relNorm) / invSum;
        a.vel.x -= nx * jImp * invMa;
        a.vel.y -= ny * jImp * invMa;
        a.vel.z -= nz * jImp * invMa;
        b.vel.x += nx * jImp * invMb;
        b.vel.y += ny * jImp * invMb;
        b.vel.z += nz * jImp * invMb;

        a.sleeping = false;
        b.sleeping = false;
        a.sleepTimerSec = 0;
        b.sleepTimerSec = 0;
      }
    }
  }

  /** Write packed transferable snapshot for zero-GC Worker -> Main transfer. */
  writeSnapshot(target?: Float32Array): Float32Array {
    const needed = this.bodies.length * SNAPSHOT_STRIDE;
    const out = target && target.length >= needed ? target : new Float32Array(needed);
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      const o = i * SNAPSHOT_STRIDE;
      out[o + 0] = b.pos.x;
      out[o + 1] = b.pos.y;
      out[o + 2] = b.pos.z;
      out[o + 3] = b.quat.x;
      out[o + 4] = b.quat.y;
      out[o + 5] = b.quat.z;
      out[o + 6] = b.quat.w;
      out[o + 7] = b.diameterM;
      out[o + 8] = b.isBud ? 1 : 0;
      out[o + 9] = b.hasLeaves ? 1 : 0;
      out[o + 10] = b.petalDeflect;
      out[o + 11] = b.depthBand;
    }
    return out;
  }
}

/**
 * Pure two-body elastic collision helper (used by unit tests & external integrators).
 */
export function resolveElasticPairCollision(
  a: { pos: Vec3; vel: Vec3; mass: number },
  b: { pos: Vec3; vel: Vec3; mass: number },
  restitution: number = 1.0
): void {
  const dx = b.pos.x - a.pos.x;
  const dy = b.pos.y - a.pos.y;
  const dz = b.pos.z - a.pos.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < 1e-12) return;
  const nx = dx / d;
  const ny = dy / d;
  const nz = dz / d;
  const rvx = b.vel.x - a.vel.x;
  const rvy = b.vel.y - a.vel.y;
  const rvz = b.vel.z - a.vel.z;
  const vn = rvx * nx + rvy * ny + rvz * nz;
  if (vn >= 0) return;
  const j = (-(1 + restitution) * vn) / (1 / a.mass + 1 / b.mass);
  a.vel.x -= (j / a.mass) * nx;
  a.vel.y -= (j / a.mass) * ny;
  a.vel.z -= (j / a.mass) * nz;
  b.vel.x += (j / b.mass) * nx;
  b.vel.y += (j / b.mass) * ny;
  b.vel.z += (j / b.mass) * nz;
}

export const BOTANICAL_FADE_DURATION_SEC = 0.4;

/**
 * Pure fade-out state machine for item switching.
 * When leaving `campaColaCan`, flowers stay visible while alpha fades linearly to 0
 * over `durationSec` (0.4 s), then `onComplete()` fires once to free all bodies.
 */
export class BotanicalFadeController {
  readonly durationSec: number;
  private alpha = 1;
  private fadingOut = false;
  private freed = false;
  private pendingItemId: string | null = null;

  constructor(durationSec: number = BOTANICAL_FADE_DURATION_SEC) {
    this.durationSec = Math.max(0.05, durationSec);
  }

  getAlpha(): number {
    return this.alpha;
  }

  isFadingOut(): boolean {
    return this.fadingOut;
  }

  isFreed(): boolean {
    return this.freed;
  }

  getPendingItemId(): string | null {
    return this.pendingItemId;
  }

  enterTarget(): void {
    this.fadingOut = false;
    this.freed = false;
    this.pendingItemId = null;
    this.alpha = 1;
  }

  beginExit(nextItemId: string): boolean {
    if (this.freed) {
      this.pendingItemId = nextItemId;
      return false;
    }
    if (this.fadingOut) {
      this.pendingItemId = nextItemId;
      return false;
    }
    this.fadingOut = true;
    this.pendingItemId = nextItemId;
    return true;
  }

  /** Advance fade by dtSec. Returns true on the exact tick fade completes and bodies should be freed. */
  step(dtSec: number): boolean {
    if (!this.fadingOut) return false;
    const stepAlpha = Math.max(0, dtSec) / this.durationSec;
    this.alpha = Math.max(0, this.alpha - stepAlpha);
    if (this.alpha <= 1e-6) {
      this.alpha = 0;
      this.fadingOut = false;
      this.freed = true;
      return true;
    }
    return false;
  }
}

