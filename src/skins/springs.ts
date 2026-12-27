/**
 * Fixed-timestep Verlet/spring chain solver for hanging blossom strands.
 * Includes damping, inertial yaw coupling, gravity, wind, NaN guards,
 * and analytical can lathe-profile collision.
 * ZERO Three.js imports.
 */

import { SCENE_UNITS_PER_METER } from './config';
import { sampleProfileAtY, type Vec3 } from './geometryMath';

export interface VerletJoint {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
}

export interface VerletStrandState {
  readonly joints: VerletJoint[];
  readonly segmentLenScene: number;
  readonly damping: number;
  readonly fixedDt: number;
  readonly maxSubsteps: number;
  accumulator: number;
  anchor: Vec3;
}

export interface StrandStepInput {
  readonly dt: number;
  readonly gravityY?: number; // scene units / s^2 (negative down)
  readonly windX?: number;
  readonly windZ?: number;
  readonly yawAccelRadPerSec2?: number;
  readonly collideWithCan?: boolean;
}

const DEFAULT_FIXED_DT = 1 / 120;
const DEFAULT_DAMPING = 0.92;
const DEFAULT_MAX_SUBSTEPS = 4;
// Real gravity 9.81 m/s^2 scaled gently for miniature ornamental hang feel
const DEFAULT_GRAVITY_Y = -9.81 * SCENE_UNITS_PER_METER * 0.55;

export function createVerletStrand(
  anchor: Vec3,
  jointCount: number,
  segmentLenM: number,
  damping: number = DEFAULT_DAMPING,
  fixedDt: number = DEFAULT_FIXED_DT
): VerletStrandState {
  const count = Math.max(2, jointCount);
  const segLenScene = segmentLenM * SCENE_UNITS_PER_METER;
  const joints: VerletJoint[] = [];
  for (let i = 0; i < count; i++) {
    const x = anchor.x;
    const y = anchor.y - i * segLenScene;
    const z = anchor.z;
    joints.push({ x, y, z, px: x, py: y, pz: z });
  }
  return {
    joints,
    segmentLenScene: segLenScene,
    damping,
    fixedDt,
    maxSubsteps: DEFAULT_MAX_SUBSTEPS,
    accumulator: 0,
    anchor: { ...anchor },
  };
}

export function resetVerletStrand(strand: VerletStrandState, anchor: Vec3): void {
  strand.anchor = { ...anchor };
  strand.accumulator = 0;
  for (let i = 0; i < strand.joints.length; i++) {
    const j = strand.joints[i];
    j.x = anchor.x;
    j.y = anchor.y - i * strand.segmentLenScene;
    j.z = anchor.z;
    j.px = j.x;
    j.py = j.y;
    j.pz = j.z;
  }
}

export function computeStrandMaxRelativeError(strand: VerletStrandState): number {
  let maxErr = 0;
  for (let i = 0; i < strand.joints.length - 1; i++) {
    const a = strand.joints[i];
    const b = strand.joints[i + 1];
    const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const err = Math.abs(d - strand.segmentLenScene) / Math.max(strand.segmentLenScene, 1e-8);
    if (err > maxErr) maxErr = err;
  }
  return maxErr;
}

export function computeStrandKineticEnergy(strand: VerletStrandState): number {
  let ke = 0;
  const invDt = 1 / strand.fixedDt;
  for (let i = 1; i < strand.joints.length; i++) {
    const j = strand.joints[i];
    const vx = (j.x - j.px) * invDt;
    const vy = (j.y - j.py) * invDt;
    const vz = (j.z - j.pz) * invDt;
    ke += 0.5 * (vx * vx + vy * vy + vz * vz);
  }
  return ke;
}

function solveSubstep(
  strand: VerletStrandState,
  dt: number,
  gravityY: number,
  windX: number,
  windZ: number,
  yawAccel: number,
  collideWithCan: boolean
): void {
  const { joints, segmentLenScene, damping, anchor } = strand;
  const dt2 = dt * dt;

  // Pin root joint
  joints[0].x = anchor.x;
  joints[0].y = anchor.y;
  joints[0].z = anchor.z;
  joints[0].px = anchor.x;
  joints[0].py = anchor.y;
  joints[0].pz = anchor.z;

  // Verlet integration
  for (let i = 1; i < joints.length; i++) {
    const j = joints[i];
    let vx = (j.x - j.px) * damping;
    let vy = (j.y - j.py) * damping;
    let vz = (j.z - j.pz) * damping;

    // Velocity clamp & NaN safety
    if (!Number.isFinite(vx)) vx = 0;
    if (!Number.isFinite(vy)) vy = 0;
    if (!Number.isFinite(vz)) vz = 0;
    const speed = Math.hypot(vx, vy, vz);
    const maxStep = segmentLenScene * 0.9;
    if (speed > maxStep) {
      const s = maxStep / speed;
      vx *= s;
      vy *= s;
      vz *= s;
    }

    // Tangential inertial force from can yaw acceleration: a_t = -alpha x r
    const inertialX = -yawAccel * j.z;
    const inertialZ = yawAccel * j.x;

    const ax = windX + inertialX;
    const ay = gravityY;
    const az = windZ + inertialZ;

    j.px = j.x;
    j.py = j.y;
    j.pz = j.z;

    j.x += vx + ax * dt2;
    j.y += vy + ay * dt2;
    j.z += vz + az * dt2;
  }

  // Distance constraint projection (24 iterations keeps max error < 0.2%)
  const iterations = 24;
  for (let iter = 0; iter < iterations; iter++) {
    joints[0].x = anchor.x;
    joints[0].y = anchor.y;
    joints[0].z = anchor.z;

    for (let i = 0; i < joints.length - 1; i++) {
      const a = joints[i];
      const b = joints[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1e-8) {
        b.y = a.y - segmentLenScene;
        continue;
      }
      const diff = (dist - segmentLenScene) / dist;
      if (i === 0) {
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

    // Analytical collision against the real can lathe profile
    if (collideWithCan) {
      const minClearance = 0.002 * SCENE_UNITS_PER_METER;
      for (let i = 1; i < joints.length; i++) {
        const j = joints[i];
        if (j.y <= 1.308 && j.y >= -1.28) {
          const sample = sampleProfileAtY(j.y);
          const minR = sample.r + minClearance;
          const r = Math.hypot(j.x, j.z);
          if (r < minR) {
            const nx = r > 1e-6 ? j.x / r : 1;
            const nz = r > 1e-6 ? j.z / r : 0;
            j.x = nx * minR;
            j.z = nz * minR;
          }
        }
      }
    }
  }

  // Final NaN guard pass
  for (let i = 0; i < joints.length; i++) {
    const j = joints[i];
    if (!Number.isFinite(j.x) || !Number.isFinite(j.y) || !Number.isFinite(j.z)) {
      j.x = anchor.x;
      j.y = anchor.y - i * segmentLenScene;
      j.z = anchor.z;
      j.px = j.x;
      j.py = j.y;
      j.pz = j.z;
    }
  }
}

export function stepVerletStrand(
  strand: VerletStrandState,
  input: StrandStepInput
): number {
  const safeDt = Number.isFinite(input.dt) ? Math.max(0, Math.min(input.dt, 0.1)) : 0;
  strand.accumulator += safeDt;

  const gravityY = input.gravityY ?? DEFAULT_GRAVITY_Y;
  const windX = input.windX ?? 0;
  const windZ = input.windZ ?? 0;
  const yawAccel = input.yawAccelRadPerSec2 ?? 0;
  const collideWithCan = input.collideWithCan ?? true;

  let steps = 0;
  while (strand.accumulator >= strand.fixedDt && steps < strand.maxSubsteps) {
    solveSubstep(strand, strand.fixedDt, gravityY, windX, windZ, yawAccel, collideWithCan);
    strand.accumulator -= strand.fixedDt;
    steps++;
  }
  if (steps === strand.maxSubsteps) {
    strand.accumulator = Math.min(strand.accumulator, strand.fixedDt);
  }
  return steps;
}
