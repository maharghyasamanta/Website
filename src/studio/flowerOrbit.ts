/**
 * Real-physics 3D orbital floating, rotating & interactive choreography for the
 * Campa Cola Can studio white hibiscus flowers.
 *
 * Zero Three.js imports so node:test runs directly via tsx.
 *
 * Physics laws enforced (SI units, fixed dt = 1/120 s semi-implicit Euler):
 *  1. Conservation of Angular Momentum (L = m * r^2 * omega) around the chilled can:
 *     elliptical orbits naturally accelerate at periapsis and slow at apoapsis.
 *  2. Aerodynamic Drag & Thermal Updraft Equilibrium:
 *     F_drag = -0.5 * rho * Cd * A * |v_rel| * v_rel  +  Stokes low-Re viscous drag
 *     balancing real gravity (F_g = -m * g) and a swirling vortex updraft field.
 *  3. Rigid-Body Rotational Dynamics (disc inertia I = 0.5 * m * r^2):
 *     click & swirl torques accelerate alpha = tau / I with viscous rotational drag.
 *  4. Damped Harmonic Oscillator (Hooke's law: F = -k * x - c * v) anchoring each
 *     bloom to its equilibrium orbital shell with physical damping ratio zeta.
 *  5. Aerodynamic Banking (centripetal tilt proportional to v^2 / (g * r)).
 *  6. Can Cylinder Exclusion & Pairwise Soft Elastic Flower-Flower Collision
 *     (momentum-conserving impulse separation so blooms never clip through each other or the can).
 */

import { HIBISCUS_CONFIG, PHYSICS_CONFIG, isStudioEnabledForItem } from './config';
import { SNAPSHOT_STRIDE, type Quat } from './hibiscusPhysics';

const FIXED_DT = PHYSICS_CONFIG.fixedDt; // 1/120 s
const RHO_AIR = PHYSICS_CONFIG.airDensityKgM3; // 1.225 kg/m^3
const MU_AIR = PHYSICS_CONFIG.airDynamicViscosityPaS; // 1.81e-5 Pa*s
const GRAVITY = PHYSICS_CONFIG.gravityMps2; // 9.80665 m/s^2
const CAN_COLLIDER_RADIUS_M = 0.031; // real 250 ml slim can body radius (~3.1 cm)
const MAX_LINEAR_SPEED = 1.6; // safety clamp (m/s)
const MAX_ANGULAR_SPEED = 14.0; // safety clamp (rad/s)

export interface OrbitFlowerState {
  id: number;
  isBud: boolean;
  hasLeaves: boolean;
  depthBand: 0 | 1 | 2;
  /** Physical mass (kg) & disc geometry */
  massKg: number;
  diameterM: number;
  radiusM: number;
  areaM2: number;
  /** Thin-disc polar moment of inertia around face axis: I_face = 0.5 * m * r^2 (kg*m^2) */
  inertiaFace: number;
  /** Current position relative to can bottom center (meters) */
  pos: { x: number; y: number; z: number };
  /** Linear velocity in world space (m/s) */
  vel: { x: number; y: number; z: number };
  /** Orbital angular momentum per unit mass h = r_xz^2 * theta_dot (m^2/s) */
  targetSpecAngMomentum: number;
  /** Target elliptical shell radii (m) & equilibrium altitude (m) */
  semiMajorM: number;
  semiMinorM: number;
  targetYM: number;
  /** Phase offset for subtle vortex oscillation */
  vortexPhase: number;
  /** Self-spin angle (rad) & angular velocity (rad/s) around face axis */
  spinAngle: number;
  spinOmega: number;
  /** Preferred spin direction (+1 or -1) for gentle steady eddy rotation */
  spinSign: number;
  /** Gentle aero flutter phase */
  flutterPhase: number;
  /** Damped harmonic scale state (unitless fraction) */
  scaleOffset: number;
  scaleVel: number;
  /** Smooth hover blend [0..1] */
  hoverBlend: number;
  /** Dynamic petal deflection [0..1] driven by aerodynamic pressure q = 0.5 * rho * v^2 */
  petalDeflect: number;
  /** Output unit quaternion (blossom cup +Y aimed outward/camera with banking) */
  quat: Quat;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function eulerXYZToQuat(rx: number, ry: number, rz: number): Quat {
  const c1 = Math.cos(rx * 0.5);
  const c2 = Math.cos(ry * 0.5);
  const c3 = Math.cos(rz * 0.5);
  const s1 = Math.sin(rx * 0.5);
  const s2 = Math.sin(ry * 0.5);
  const s3 = Math.sin(rz * 0.5);
  const x = s1 * c2 * c3 + c1 * s2 * s3;
  const y = c1 * s2 * c3 - s1 * c2 * s3;
  const z = c1 * c2 * s3 + s1 * s2 * c3;
  const w = c1 * c2 * c3 - s1 * s2 * s3;
  const len = Math.hypot(x, y, z, w) || 1;
  return { x: x / len, y: y / len, z: z / len, w: w / len };
}

function quatMul(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

function quatFromAxisAngle(ax: number, ay: number, az: number, angle: number): Quat {
  const half = angle * 0.5;
  const s = Math.sin(half);
  return { x: ax * s, y: ay * s, z: az * s, w: Math.cos(half) };
}

function clampFinite(v: number, min: number, max: number, fallback: number = 0): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

/**
 * Physics-driven orbital & interactive controller for Campa Cola Can studio blooms.
 */
export class FlowerOrbitChoreographer {
  private flowers: OrbitFlowerState[] = [];
  private activeItemId: string;
  private elapsedSec = 0;
  private accumulatorSec = 0;
  private swirlTorqueBoost = 0; // External vortex circulation added by drag / can click (m^2/s)
  private hoveredIndex = -1;
  private readonly seed: number;

  constructor(options: { itemId: string; count: number; seed?: number }) {
    this.activeItemId = options.itemId;
    this.seed = options.seed ?? 77;
    this.rebuild(options.count);
  }

  getCount(): number {
    return isStudioEnabledForItem(this.activeItemId) ? this.flowers.length : 0;
  }

  getFlowers(): ReadonlyArray<OrbitFlowerState> {
    return this.flowers;
  }

  getTotalAngularMomentumY(): number {
    let L = 0;
    for (let i = 0; i < this.flowers.length; i++) {
      const f = this.flowers[i];
      // L_y = m * (z * vx - x * vz)
      L += f.massKg * (f.pos.z * f.vel.x - f.pos.x * f.vel.z);
    }
    return L;
  }

  setActiveItem(itemId: string, count: number): void {
    this.activeItemId = itemId;
    if (!isStudioEnabledForItem(itemId)) {
      this.flowers = [];
      this.hoveredIndex = -1;
      this.swirlTorqueBoost = 0;
      this.accumulatorSec = 0;
      return;
    }
    if (this.flowers.length !== count) {
      this.rebuild(count);
    }
  }

  setHoveredIndex(index: number): void {
    this.hoveredIndex = index >= 0 && index < this.flowers.length ? index : -1;
  }

  getHoveredIndex(): number {
    return this.hoveredIndex;
  }

  /** Inject tangential vortex circulation from dragging/spinning the can */
  addOrbitSwirl(deltaCircM2PerSec: number): void {
    this.swirlTorqueBoost = clampFinite(
      this.swirlTorqueBoost + deltaCircM2PerSec * 0.0085,
      -0.025,
      0.025,
      0
    );
  }

  /** Apply real linear impulse J_lin (N*s) and torque impulse J_ang (N*m*s) on click */
  triggerFlowerImpulse(index: number, strength: number = 1.0): void {
    const f = this.flowers[index];
    if (!f) return;
    const rLen = Math.hypot(f.pos.x, f.pos.z) || 1;
    const nx = f.pos.x / rLen;
    const nz = f.pos.z / rLen;
    // Linear impulse J = m * dv
    const dvRadial = 0.24 * strength * (HIBISCUS_CONFIG.massKg / f.massKg);
    const dvUp = 0.14 * strength * (HIBISCUS_CONFIG.massKg / f.massKg);
    f.vel.x += nx * dvRadial;
    f.vel.y += dvUp;
    f.vel.z += nz * dvRadial * 0.45;
    // Torque impulse deltaOmega = J_ang / I_face
    const angularImpulse = 1.4e-5 * strength;
    f.spinOmega = clampFinite(
      f.spinOmega + f.spinSign * (angularImpulse / f.inertiaFace),
      -MAX_ANGULAR_SPEED,
      MAX_ANGULAR_SPEED,
      0
    );
    f.scaleVel += 1.65 * strength;
    f.petalDeflect = Math.min(1, f.petalDeflect + 0.6);
  }

  /** Ripple shockwave impulse across all blooms (e.g. clicking the can or toggling Explode) */
  triggerAllImpulse(strength: number = 1.0): void {
    this.addOrbitSwirl(1.4 * strength);
    for (let i = 0; i < this.flowers.length; i++) {
      const f = this.flowers[i];
      const rLen = Math.hypot(f.pos.x, f.pos.z) || 1;
      const nx = f.pos.x / rLen;
      const nz = f.pos.z / rLen;
      const tx = -nz;
      const tz = nx;
      const dv = (0.16 + (i % 3) * 0.025) * strength;
      f.vel.x += nx * dv + tx * 0.09 * strength;
      f.vel.y += 0.09 * strength;
      f.vel.z += nz * dv * 0.55 + tz * 0.09 * strength;
      const tauImpulse = 9.5e-6 * strength;
      f.spinOmega = clampFinite(
        f.spinOmega + f.spinSign * (tauImpulse / f.inertiaFace),
        -MAX_ANGULAR_SPEED,
        MAX_ANGULAR_SPEED,
        0
      );
      f.scaleVel += 1.05 * strength;
      f.petalDeflect = Math.min(1, f.petalDeflect + 0.42);
    }
  }

  rebuild(count: number): void {
    this.flowers = [];
    this.accumulatorSec = 0;
    if (!isStudioEnabledForItem(this.activeItemId) || count <= 0) return;

    const rng = mulberry32(this.seed);
    const clampedCount = Math.max(0, Math.min(10, count));

    for (let i = 0; i < clampedCount; i++) {
      const isBud = i % 3 === 2;
      const hasLeaves = !isBud && i % 2 === 0;
      const band: 0 | 1 | 2 = i < 2 ? 0 : i < Math.min(clampedCount, 6) ? 1 : 2;
      const diameterM = isBud
        ? HIBISCUS_CONFIG.budDiameterM * (0.72 + rng() * 0.14)
        : HIBISCUS_CONFIG.diameterM * (0.58 + rng() * 0.14);
      const radiusM = diameterM * 0.5;
      const massKg = isBud ? HIBISCUS_CONFIG.budMassKg : HIBISCUS_CONFIG.massKg;
      const areaM2 = Math.PI * radiusM * radiusM;
      // Thin-disc polar moment of inertia around blossom normal: I = 0.5 * m * r^2
      const inertiaFace = Math.max(1e-7, 0.5 * massKg * radiusM * radiusM);

      const angle = (i / Math.max(1, clampedCount)) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const semiMajorM = 0.086 + band * 0.014 + rng() * 0.012;
      const semiMinorM = 0.052 + band * 0.010 + rng() * 0.010;
      const targetYM = 0.038 + ((i % 4) / 3) * 0.068 + (rng() - 0.5) * 0.01;

      const x0 = Math.cos(angle) * semiMajorM;
      const z0 = Math.sin(angle) * semiMinorM;
      const r0 = Math.hypot(x0, z0);

      // Desired orbital angular speed ~0.34 rad/s (inner shells faster via Kepler-like L = r^2 * omega)
      const omega0 = (0.32 + (i % 3) * 0.055) * (band === 0 ? 1.12 : band === 2 ? 0.82 : 1.0);
      const targetSpecAngMomentum = r0 * r0 * omega0;

      // Tangent unit vector (counter-clockwise around +Y in XZ plane)
      const tx = -z0 / Math.max(1e-4, r0);
      const tz = x0 / Math.max(1e-4, r0);
      const vTang = targetSpecAngMomentum / Math.max(1e-4, r0);

      const f: OrbitFlowerState = {
        id: i,
        isBud,
        hasLeaves,
        depthBand: band,
        massKg,
        diameterM,
        radiusM,
        areaM2,
        inertiaFace,
        pos: { x: x0, y: targetYM, z: z0 },
        vel: { x: tx * vTang, y: 0, z: tz * vTang },
        targetSpecAngMomentum,
        semiMajorM,
        semiMinorM,
        targetYM,
        vortexPhase: i * 1.15 + rng() * Math.PI,
        spinAngle: rng() * Math.PI * 2,
        spinOmega: (i % 2 === 0 ? 1 : -1) * (0.42 + rng() * 0.25),
        spinSign: i % 2 === 0 ? 1 : -1,
        flutterPhase: rng() * Math.PI * 2,
        scaleOffset: 0,
        scaleVel: 0,
        hoverBlend: 0,
        petalDeflect: 0,
        quat: { x: 0, y: 0, z: 0, w: 1 },
      };
      this.flowers.push(f);
    }

    this.updateOrientations();
  }

  /** Advance using fixed 1/120 s symplectic Euler accumulator */
  step(
    dtSec: number,
    options: {
      pointerX?: number;
      pointerY?: number;
      reduceEffects?: boolean;
      exploded?: boolean;
    } = {}
  ): number {
    if (!isStudioEnabledForItem(this.activeItemId)) {
      if (this.flowers.length > 0) this.flowers = [];
      return 0;
    }
    const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(dtSec) ? dtSec : 0));
    if (options.reduceEffects) {
      this.updateOrientations();
      return 0;
    }

    this.accumulatorSec += safeDt;
    const px = options.pointerX ?? 0;
    const py = options.pointerY ?? 0;
    const explodeScale = options.exploded ? 1.24 : 1.0;

    let steps = 0;
    while (this.accumulatorSec >= FIXED_DT - 1e-12 && steps < PHYSICS_CONFIG.maxStepsPerFrame) {
      this.stepFixed(FIXED_DT, px, py, explodeScale);
      this.accumulatorSec -= FIXED_DT;
      steps++;
    }
    if (steps === PHYSICS_CONFIG.maxStepsPerFrame && this.accumulatorSec > FIXED_DT) {
      this.accumulatorSec = FIXED_DT;
    }
    this.updateOrientations();
    return steps;
  }

  private stepFixed(dt: number, pointerX: number, pointerY: number, explodeScale: number): void {
    this.elapsedSec += dt;
    const t = this.elapsedSec;
    // Exponential viscous decay of externally injected circulation
    this.swirlTorqueBoost *= Math.exp(-dt * 1.9);

    const n = this.flowers.length;
    for (let i = 0; i < n; i++) {
      const f = this.flowers[i];
      const isHovered = i === this.hoveredIndex;

      // Smooth hover blend
      const targetHover = isHovered ? 1 : 0;
      f.hoverBlend += (targetHover - f.hoverBlend) * (1 - Math.exp(-dt * 9.0));

      const x = f.pos.x;
      const y = f.pos.y;
      const z = f.pos.z;
      const rXZ = Math.hypot(x, z) || 1e-4;
      const rx = x / rXZ;
      const rz = z / rXZ;
      const tx = -rz;
      const tz = rx;

      // 1) Local elliptical target radius at current azimuth theta
      const theta = Math.atan2(z, x);
      const a = f.semiMajorM * explodeScale;
      const b = f.semiMinorM * explodeScale;
      const rEllipse =
        (a * b) / Math.max(1e-4, Math.hypot(b * Math.cos(theta), a * Math.sin(theta)));

      // Soft lateral corridor in front of the can so flowers glide cleanly around the CAMPA label
      const frontFactor = z > 0.01 ? Math.min(1, (z - 0.01) / 0.04) : 0;
      const labelPushDir = Math.abs(x) < 0.056 ? (x >= 0 ? 1 : -1) * frontFactor * (1 - Math.abs(x) / 0.056) : 0;

      // 2) Swirling air vortex field (conservation of angular momentum h = r^2 * omega)
      const hoverSlow = 1 - f.hoverBlend * 0.72;
      const desiredTangSpeed =
        ((f.targetSpecAngMomentum * hoverSlow + this.swirlTorqueBoost) / Math.max(0.05, rXZ));
      const wX = tx * desiredTangSpeed + pointerX * 0.06 * (z >= 0 ? 1 : -0.5);
      const wZ = tz * desiredTangSpeed;

      // Equilibrium vertical thermal updraft (balances mg at targetYM + vortex bobbing)
      const eqY =
        f.targetYM +
        Math.sin(t * 1.15 + f.vortexPhase) * 0.0085 +
        pointerY * 0.012 +
        f.hoverBlend * 0.009;
      // Hooke-like buoyancy restoring force F_y = m*g + k_y*(eqY - y) - c_y*vy
      const kY = f.massKg * 14.0;
      const cY = 2 * 0.62 * Math.sqrt(kY * f.massKg);
      const fyBuoyancy = f.massKg * GRAVITY + kY * (eqY - y) - cY * f.vel.y;

      // 3) Radial damped harmonic shell tether (models central pressure gradient keeping vortex stable)
      const kR = f.massKg * 11.5;
      const cR = 2 * 0.58 * Math.sqrt(kR * f.massKg);
      const vRadial = f.vel.x * rx + f.vel.z * rz;
      const frShell = kR * (rEllipse - rXZ) - cR * vRadial;

      // 4) Aerodynamic drag (combined Stokes viscous + quadratic form drag)
      const relX = f.vel.x - wX;
      const relY = f.vel.y;
      const relZ = f.vel.z - wZ;
      const relSpeed = Math.hypot(relX, relY, relZ);
      const cd = PHYSICS_CONFIG.dragCoeffB + 0.35;
      const fQuadMag = 0.5 * RHO_AIR * cd * f.areaM2 * relSpeed;
      const fStokesCoeff = 3 * Math.PI * MU_AIR * f.diameterM;
      const dragCoeffTotal = fQuadMag + fStokesCoeff;

      // Gentle tangential circulation coupling so viscous air keeps flowers orbiting smoothly
      const dragX = -dragCoeffTotal * relX;
      const dragY = -dragCoeffTotal * relY;
      const dragZ = -dragCoeffTotal * relZ;

      // Sum physical forces: F = F_shell + F_buoyancy + F_gravity + F_drag + F_labelCorridor
      const fx = frShell * rx + dragX + labelPushDir * f.massKg * 0.85;
      const fy = fyBuoyancy - f.massKg * GRAVITY + dragY;
      const fz = frShell * rz + dragZ;

      // Semi-implicit Euler integration
      f.vel.x = clampFinite(f.vel.x + (fx / f.massKg) * dt, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
      f.vel.y = clampFinite(f.vel.y + (fy / f.massKg) * dt, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);
      f.vel.z = clampFinite(f.vel.z + (fz / f.massKg) * dt, -MAX_LINEAR_SPEED, MAX_LINEAR_SPEED);

      // Keep vortex circulation strictly bounded around target angular speed (prevents windup)
      const vT = f.vel.x * tx + f.vel.z * tz;
      const vTError = desiredTangSpeed - vT;
      f.vel.x += tx * vTError * Math.min(1, dt * 4.5);
      f.vel.z += tz * vTError * Math.min(1, dt * 4.5);

      f.pos.x += f.vel.x * dt;
      f.pos.y = clampFinite(f.pos.y + f.vel.y * dt, 0.026, 0.145, f.targetYM);
      f.pos.z += f.vel.z * dt;

      // 5) Real cylinder collision against the Campa Cola Can body (r_can + bloom margin)
      const rPost = Math.hypot(f.pos.x, f.pos.z) || 1e-4;
      const minR = CAN_COLLIDER_RADIUS_M + f.radiusM * 0.82;
      if (rPost < minR) {
        const nx = f.pos.x / rPost;
        const nz = f.pos.z / rPost;
        f.pos.x = nx * minR;
        f.pos.z = nz * minR;
        const vn = f.vel.x * nx + f.vel.z * nz;
        if (vn < 0) {
          // Restitution e = 0.35 (soft organic bounce)
          f.vel.x -= 1.35 * vn * nx;
          f.vel.z -= 1.35 * vn * nz;
        }
      }

      // 6) Rotational dynamics around blossom face axis: I * alpha = tau_eddy - c_rot * omega
      const targetOmega = f.spinSign * (0.42 + f.hoverBlend * 1.45) + this.swirlTorqueBoost * 42;
      const cRot = 2.8e-6; // aerodynamic rotational drag (N*m*s/rad)
      const tauEddy = cRot * (targetOmega - f.spinOmega);
      const alphaRot = tauEddy / f.inertiaFace;
      f.spinOmega = clampFinite(f.spinOmega + alphaRot * dt, -MAX_ANGULAR_SPEED, MAX_ANGULAR_SPEED);
      f.spinAngle += f.spinOmega * dt;

      // Dynamic petal deflection proportional to aerodynamic stagnation pressure q = 0.5 * rho * v^2
      const dynPressure = 0.5 * RHO_AIR * relSpeed * relSpeed;
      f.flutterPhase += dt * (1.7 + relSpeed * 6.5 + f.hoverBlend * 2.0);
      const targetDeflect = Math.min(
        1,
        dynPressure * 2.8 + Math.abs(Math.sin(f.flutterPhase)) * 0.08 * (1 + f.hoverBlend)
      );
      f.petalDeflect += (targetDeflect - f.petalDeflect) * (1 - Math.exp(-dt * 8.0));

      // Damped harmonic scale pop (hover lifts rest equilibrium by +16%)
      const restScale = f.hoverBlend * 0.16;
      const sa = -42 * (f.scaleOffset - restScale) - 6.8 * f.scaleVel;
      f.scaleVel += sa * dt;
      f.scaleOffset = clampFinite(f.scaleOffset + f.scaleVel * dt, -0.35, 0.55);
    }

    // 7) Pairwise soft elastic flower-flower collision (momentum conservation)
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = this.flowers[i];
        const b = this.flowers[j];
        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const dz = b.pos.z - a.pos.z;
        const dist = Math.hypot(dx, dy, dz) || 1e-5;
        const minDist = (a.radiusM + b.radiusM) * 0.92;
        if (dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;
          const overlap = minDist - dist;
          const invMassSum = 1 / a.massKg + 1 / b.massKg;
          // Positional separation weighted by inverse mass
          const corrA = overlap * (1 / a.massKg) / invMassSum;
          const corrB = overlap * (1 / b.massKg) / invMassSum;
          a.pos.x -= nx * corrA;
          a.pos.y -= ny * corrA;
          a.pos.z -= nz * corrA;
          b.pos.x += nx * corrB;
          b.pos.y += ny * corrB;
          b.pos.z += nz * corrB;

          const rvx = b.vel.x - a.vel.x;
          const rvy = b.vel.y - a.vel.y;
          const rvz = b.vel.z - a.vel.z;
          const vn = rvx * nx + rvy * ny + rvz * nz;
          if (vn < 0) {
            const restitution = 0.52;
            const jImp = (-(1 + restitution) * vn) / invMassSum;
            a.vel.x -= (jImp / a.massKg) * nx;
            a.vel.y -= (jImp / a.massKg) * ny;
            a.vel.z -= (jImp / a.massKg) * nz;
            b.vel.x += (jImp / b.massKg) * nx;
            b.vel.y += (jImp / b.massKg) * ny;
            b.vel.z += (jImp / b.massKg) * nz;
          }
        }
      }
    }
  }

  private updateOrientations(): void {
    const t = this.elapsedSec;
    for (let i = 0; i < this.flowers.length; i++) {
      const f = this.flowers[i];
      // Aerodynamic banking angle driven by horizontal velocity (tan^-1(a_lat / g))
      const bankYaw = clampFinite(f.pos.x * 4.0 + f.vel.x * 1.4, -0.58, 0.58);
      const bankPitch =
        Math.PI * 0.5 -
        0.15 -
        clampFinite(f.vel.y * 1.2, -0.25, 0.25) +
        Math.sin(f.flutterPhase * 0.65 + t * 0.3) * 0.12 * (1 + f.hoverBlend * 0.5);
      const baseFaceQ = eulerXYZToQuat(bankPitch, bankYaw, 0);
      const spinQ = quatFromAxisAngle(0, 1, 0, f.spinAngle);
      f.quat = quatMul(baseFaceQ, spinQ);
    }
  }

  writeSnapshot(target?: Float32Array): Float32Array {
    const count = isStudioEnabledForItem(this.activeItemId) ? this.flowers.length : 0;
    const needed = count * SNAPSHOT_STRIDE;
    const out = target && target.length >= needed ? target : new Float32Array(needed);
    for (let i = 0; i < count; i++) {
      const f = this.flowers[i];
      const o = i * SNAPSHOT_STRIDE;
      out[o + 0] = f.pos.x;
      out[o + 1] = f.pos.y;
      out[o + 2] = f.pos.z;
      out[o + 3] = f.quat.x;
      out[o + 4] = f.quat.y;
      out[o + 5] = f.quat.z;
      out[o + 6] = f.quat.w;
      out[o + 7] = f.diameterM * Math.max(0.5, 1 + f.scaleOffset);
      out[o + 8] = f.isBud ? 1 : 0;
      out[o + 9] = f.hasLeaves ? 1 : 0;
      out[o + 10] = f.petalDeflect;
      out[o + 11] = f.depthBand;
    }
    return needed === out.length ? out : out.subarray(0, needed);
  }
}
