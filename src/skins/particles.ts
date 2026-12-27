/**
 * Pure-logic falling sakura petal particle simulation.
 * Features:
 * - Seeded deterministic Mulberry32 PRNG + injected clock support
 * - Divergence-free 3D curl-noise wind field (∇·u < 1e-3 s^-1)
 * - Gravity + Stokes/quadratic drag + attitude-dependent plate lift & flutter
 * - Analytical can lathe-profile collision & resting table plane collision
 * - Sleep after 0.5 s resting on table, 6–10 s lifetime fade
 * ZERO Three.js imports.
 */

import { SCENE_UNITS_PER_METER, SODA_CAN_MIN_Y_SCENE } from './config';
import { sampleProfileAtY, type Vec3 } from './geometryMath';

export interface PetalParticle {
  active: boolean;
  sleeping: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Normal vector of the thin petal plate (unit length) */
  nx: number;
  ny: number;
  nz: number;
  pitchVel: number;
  rollVel: number;
  yaw: number;
  yawVel: number;
  scale: number;
  ageSec: number;
  maxLifeSec: number;
  restTimeSec: number;
  tintIndex: number;
  variantIndex: number; // 0-2 = single notched/slender/ivory petal, 3 = whole 5-petal mini blossom
  flutterPhase: number;
  opacity: number;
}

export interface PetalPhysicsParams {
  readonly gravityMps2: number;
  readonly airDensityKgPerM3: number;
  readonly airDynamicViscosity: number;
  readonly petalMassKg: number;
  readonly petalAreaM2: number;
  readonly cdPerp: number; // Broadside drag coefficient
  readonly cdPara: number; // Edge-on drag coefficient
  readonly clMax: number; // Lift slope amplitude
  readonly windStrengthMps: number;
  readonly updraftStrengthMps: number;
  readonly tableYM: number; // Floor height relative to can base (0 = can bottom)
  readonly sleepAfterSec: number;
}

export const DEFAULT_PETAL_PARAMS: PetalPhysicsParams = {
  gravityMps2: 9.81,
  airDensityKgPerM3: 1.225,
  airDynamicViscosity: 1.81e-5,
  petalMassKg: 2.2e-6, // ~2.2 mg sakura petal
  petalAreaM2: 1.8e-4, // ~1.8 cm^2
  cdPerp: 1.28,
  cdPara: 0.14,
  clMax: 0.62,
  windStrengthMps: 0.08,
  updraftStrengthMps: 0.035,
  tableYM: -0.0085,
  sleepAfterSec: 0.5,
};

/**
 * Analytic terminal vertical speed (m/s) for a flat thin plate falling
 * horizontally (broadside, normal = +Y) with quadratic drag (plus linear Stokes term).
 * Solves: 0.5 * rho * Cd_perp * A * v^2 + c_stokes * v = m * g
 */
export function computeAnalyticPlateTerminalSpeed(
  params: PetalPhysicsParams = DEFAULT_PETAL_PARAMS
): number {
  const quadCoeff =
    0.5 * params.airDensityKgPerM3 * params.cdPerp * params.petalAreaM2;
  const radiusEq = Math.sqrt(params.petalAreaM2 / Math.PI);
  const stokesCoeff = 6 * Math.PI * params.airDynamicViscosity * radiusEq;
  const weight = params.petalMassKg * params.gravityMps2;
  const disc = stokesCoeff * stokesCoeff + 4 * quadCoeff * weight;
  return (-stokesCoeff + Math.sqrt(Math.max(0, disc))) / (2 * quadCoeff);
}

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

/**
 * Smooth analytic vector potential Psi(x, y, z, t) = (PsiX, PsiY, PsiZ).
 * Taking curl(Psi) analytically produces a strictly divergence-free velocity field:
 *   u = (dPsiZ/dy - dPsiY/dz, dPsiX/dz - dPsiZ/dx, dPsiY/dx - dPsiX/dy)
 */
export function evaluateCurlNoiseWind(
  xM: number,
  yM: number,
  zM: number,
  timeSec: number,
  strengthMps: number = DEFAULT_PETAL_PARAMS.windStrengthMps
): Vec3 {
  const k = 12.0; // spatial frequency (rad/m)
  const w = 0.55; // temporal frequency (rad/s)
  const X = xM * k;
  const Y = yM * k;
  const Z = zM * k;
  const T = timeSec * w;

  // PsiX = sin(Y + T) * cos(Z - 0.7T)
  // PsiY = sin(Z + 0.8T) * cos(X + 0.5T)
  // PsiZ = sin(X - 0.6T) * cos(Y + 0.9T)
  const dPsiZ_dy = -k * Math.sin(X - 0.6 * T) * Math.sin(Y + 0.9 * T);
  const dPsiY_dz = k * Math.cos(Z + 0.8 * T) * Math.cos(X + 0.5 * T);

  const dPsiX_dz = -k * Math.sin(Y + T) * Math.sin(Z - 0.7 * T);
  const dPsiZ_dx = k * Math.cos(X - 0.6 * T) * Math.cos(Y + 0.9 * T);

  const dPsiY_dx = -k * Math.sin(Z + 0.8 * T) * Math.sin(X + 0.5 * T);
  const dPsiX_dy = k * Math.cos(Y + T) * Math.cos(Z - 0.7 * T);

  const scale = strengthMps / (2 * k);
  return {
    x: (dPsiZ_dy - dPsiY_dz) * scale,
    y: (dPsiX_dz - dPsiZ_dx) * scale,
    z: (dPsiY_dx - dPsiX_dy) * scale,
  };
}

/**
 * Numerical central-difference divergence ∇·u (s^-1) for unit test validation.
 */
export function computeWindDivergence(
  xM: number,
  yM: number,
  zM: number,
  timeSec: number,
  h: number = 1e-4,
  strengthMps: number = DEFAULT_PETAL_PARAMS.windStrengthMps
): number {
  const uxP = evaluateCurlNoiseWind(xM + h, yM, zM, timeSec, strengthMps).x;
  const uxM = evaluateCurlNoiseWind(xM - h, yM, zM, timeSec, strengthMps).x;
  const uyP = evaluateCurlNoiseWind(xM, yM + h, zM, timeSec, strengthMps).y;
  const uyM = evaluateCurlNoiseWind(xM, yM - h, zM, timeSec, strengthMps).y;
  const uzP = evaluateCurlNoiseWind(xM, yM, zM + h, timeSec, strengthMps).z;
  const uzM = evaluateCurlNoiseWind(xM, yM, zM - h, timeSec, strengthMps).z;
  return (uxP - uxM + uyP - uyM + uzP - uzM) / (2 * h);
}

export interface PetalPoolState {
  readonly capacity: number;
  readonly particles: PetalParticle[];
  readonly rng: () => number;
  readonly params: PetalPhysicsParams;
  spawnAccumulator: number;
  clockSec: number;
  burstPending: boolean;
}

export function createPetalPool(
  capacity: number,
  seed: number = 20260405,
  params: PetalPhysicsParams = DEFAULT_PETAL_PARAMS
): PetalPoolState {
  const cap = Math.max(0, Math.floor(capacity));
  const particles: PetalParticle[] = [];
  for (let i = 0; i < cap; i++) {
    particles.push({
      active: false,
      sleeping: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      nx: 0,
      ny: 1,
      nz: 0,
      pitchVel: 0,
      rollVel: 0,
      yaw: 0,
      yawVel: 0,
      scale: 1,
      ageSec: 0,
      maxLifeSec: 8,
      restTimeSec: 0,
      tintIndex: 0,
      variantIndex: 0,
      flutterPhase: 0,
      opacity: 0,
    });
  }
  return {
    capacity: cap,
    particles,
    rng: createSeededRng(seed),
    params,
    spawnAccumulator: 0,
    clockSec: 0,
    burstPending: false,
  };
}

export function spawnPetalAtCrown(
  pool: PetalPoolState,
  burstVelocityMps: number = 0.04,
  customOriginM?: Vec3
): boolean {
  const slot = pool.particles.find((p) => !p.active);
  if (!slot) return false;

  const r = pool.rng;
  const angle = r() * Math.PI * 2;
  const zoneRoll = r();

  let oxM = 0;
  let oyM = 0;
  let ozM = 0;

  if (customOriginM) {
    oxM = customOriginM.x;
    oyM = customOriginM.y;
    ozM = customOriginM.z;
  } else if (zoneRoll < 0.36) {
    // Sweeping upper-left & left wing shedding across the front/side of the can
    oxM = -0.064 + r() * 0.046;
    oyM = 0.128 + r() * 0.042;
    ozM = -0.014 + r() * 0.062;
  } else if (zoneRoll < 0.68) {
    // Sweeping upper-right & cascading right canopy edge
    oxM = 0.014 + r() * 0.052;
    oyM = 0.120 + r() * 0.048;
    ozM = -0.012 + r() * 0.058;
  } else if (zoneRoll < 0.84) {
    // Lower accent pads peeking past the flanks of the can
    const side = r() < 0.5 ? -1 : 1;
    oxM = side * (0.036 + r() * 0.022);
    oyM = (side > 0 ? 0.072 : 0.046) + (r() - 0.5) * 0.018;
    ozM = -0.018 + r() * 0.052;
  } else {
    // Upper apex crown shedding gently forward for layered depth
    const radM = 0.008 + r() * 0.032;
    oxM = Math.sin(angle) * radM;
    oyM = 0.146 + r() * 0.032;
    ozM = 0.008 + r() * 0.048;
  }

  // Natural tumbling start normal
  const nx0 = (r() - 0.5) * 1.1;
  const ny0 = 0.45 + r() * 0.55;
  const nz0 = (r() - 0.5) * 1.1;
  const nLen = Math.hypot(nx0, ny0, nz0) || 1;

  // ~13% whole 5-petal mini cherry blossoms drifting & spinning slowly!
  const vRoll = r();
  const variantIndex = vRoll < 0.13 ? 3 : vRoll < 0.46 ? 0 : vRoll < 0.74 ? 1 : 2;
  const isWholeBlossom = variantIndex === 3;

  slot.active = true;
  slot.sleeping = false;
  slot.x = oxM;
  slot.y = oyM;
  slot.z = ozM;
  slot.vx = Math.sin(angle) * burstVelocityMps * (0.45 + r() * 0.85) + 0.012;
  slot.vy = burstVelocityMps * (0.12 + r() * 0.52);
  slot.vz = Math.cos(angle) * burstVelocityMps * (0.35 + r() * 0.75);
  slot.nx = nx0 / nLen;
  slot.ny = ny0 / nLen;
  slot.nz = nz0 / nLen;
  slot.pitchVel = (r() - 0.5) * 2.8;
  slot.rollVel = (r() - 0.5) * 2.8;
  slot.yaw = r() * Math.PI * 2;
  slot.yawVel = isWholeBlossom ? (r() < 0.5 ? -1 : 1) * (0.85 + r() * 1.25) : (r() - 0.5) * 2.4;
  slot.scale = isWholeBlossom ? 1.28 + r() * 0.42 : 0.86 + r() * 0.62;
  slot.ageSec = 0;
  slot.maxLifeSec = 5.5 + r() * 4.0;
  slot.restTimeSec = 0;
  slot.tintIndex = Math.floor(r() * 4);
  slot.variantIndex = variantIndex;
  slot.flutterPhase = r() * Math.PI * 2;
  slot.opacity = 1;
  return true;
}

export function triggerPetalBurst(
  pool: PetalPoolState,
  count: number,
  originM?: Vec3,
  burstVelocityMps: number = 0.14
): number {
  let spawned = 0;
  for (let i = 0; i < count; i++) {
    if (spawnPetalAtCrown(pool, burstVelocityMps, originM)) {
      spawned++;
    } else {
      break;
    }
  }
  return spawned;
}

export function countActivePetals(pool: PetalPoolState): number {
  let n = 0;
  for (let i = 0; i < pool.particles.length; i++) {
    if (pool.particles[i].active) n++;
  }
  return n;
}

/**
 * Step a single active petal in can-local METERS (0 = can bottom).
 * Exposed separately so unit tests can verify plate terminal speed directly.
 */
export function stepSinglePetal(
  p: PetalParticle,
  dt: number,
  timeSec: number,
  params: PetalPhysicsParams,
  enableWind: boolean = true,
  enableCollisions: boolean = true
): void {
  if (!p.active) return;

  p.ageSec += dt;
  if (p.ageSec >= p.maxLifeSec) {
    p.active = false;
    p.opacity = 0;
    return;
  }

  // Smooth fade in (0..0.25s) and fade out (last 1.4s)
  const fadeIn = Math.min(1, p.ageSec / 0.25);
  const fadeOut = Math.min(1, (p.maxLifeSec - p.ageSec) / 1.4);
  p.opacity = Math.max(0, Math.min(fadeIn, fadeOut));

  if (p.sleeping) return;

  // Ambient curl-noise wind + graceful sweeping diagonal breeze + soft thermal updraft
  let wx = 0;
  let wy = 0;
  let wz = 0;
  if (enableWind) {
    const curl = evaluateCurlNoiseWind(p.x, p.y, p.z, timeSec, params.windStrengthMps);
    // Slow sweeping cross-breeze (~0.095 Hz) so petals glide cinematically across the can
    const breezeCycle = Math.sin(timeSec * Math.PI * 2 * 0.095);
    const gust = 0.022 + 0.028 * (breezeCycle * 0.5 + 0.5);
    const swirlZ = Math.cos(timeSec * Math.PI * 2 * 0.072 + p.y * 8.0) * 0.016;
    wx = curl.x * 1.15 + gust * (0.6 + 0.4 * Math.sin(p.flutterPhase + p.y * 12));
    wy = curl.y * 1.1;
    wz = curl.z * 1.1 + swirlZ;
    const radialM = Math.hypot(p.x, p.z);
    if (radialM < 0.088 && p.y > 0.0 && p.y < 0.175) {
      wy += params.updraftStrengthMps * 1.3 * (1 - radialM / 0.088);
    }
  }

  const rvx = p.vx - wx;
  const rvy = p.vy - wy;
  const rvz = p.vz - wz;
  const relSpeed = Math.hypot(rvx, rvy, rvz);

  // Attitude-dependent drag + lift on thin circular/oval plate
  const nLen = Math.hypot(p.nx, p.ny, p.nz) || 1;
  const nx = p.nx / nLen;
  const ny = p.ny / nLen;
  const nz = p.nz / nLen;

  let ax = 0;
  let ay = -params.gravityMps2;
  let az = 0;

  if (relSpeed > 1e-6) {
    const invS = 1 / relSpeed;
    const vdx = rvx * invS;
    const vdy = rvy * invS;
    const vdz = rvz * invS;
    const dotN = vdx * nx + vdy * ny + vdz * nz;
    const sinAlpha = Math.abs(dotN); // 1 when broadside, 0 when edge-on
    const cd = params.cdPara + (params.cdPerp - params.cdPara) * sinAlpha * sinAlpha;

    const quadForce =
      0.5 * params.airDensityKgPerM3 * cd * params.petalAreaM2 * relSpeed * relSpeed;
    const radiusEq = Math.sqrt(params.petalAreaM2 / Math.PI);
    const stokesForce =
      6 * Math.PI * params.airDynamicViscosity * radiusEq * relSpeed;
    const dragAccel = (quadForce + stokesForce) / params.petalMassKg;

    ax -= vdx * dragAccel;
    ay -= vdy * dragAccel;
    az -= vdz * dragAccel;

    // Gentle aerodynamic lift perpendicular to relative velocity in the (v, n) plane
    if (enableWind) {
      const cosAlpha = Math.sqrt(Math.max(0, 1 - sinAlpha * sinAlpha));
      const cl = params.clMax * sinAlpha * cosAlpha * Math.sign(dotN || 1);
      const liftMag =
        (0.5 * params.airDensityKgPerM3 * cl * params.petalAreaM2 * relSpeed * relSpeed) /
        params.petalMassKg;
      let lx = nx - dotN * vdx;
      let ly = ny - dotN * vdy;
      let lz = nz - dotN * vdz;
      const lLen = Math.hypot(lx, ly, lz);
      if (lLen > 1e-5) {
        lx /= lLen;
        ly /= lLen;
        lz /= lLen;
        ax += lx * liftMag;
        ay += ly * liftMag;
        az += lz * liftMag;
      }
    }
  }

  p.vx += ax * dt;
  p.vy += ay * dt;
  p.vz += az * dt;

  // Guard against numerical spikes
  const maxVel = 2.5;
  const speed = Math.hypot(p.vx, p.vy, p.vz);
  if (!Number.isFinite(speed)) {
    p.vx = 0;
    p.vy = -0.1;
    p.vz = 0;
  } else if (speed > maxVel) {
    const s = maxVel / speed;
    p.vx *= s;
    p.vy *= s;
    p.vz *= s;
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;

  // Expressive falling-leaf fluttering & slip-coupled banking roll/pitch
  if (enableWind) {
    const isBlossom = p.variantIndex === 3;
    const phase = p.flutterPhase + timeSec * (isBlossom ? 1.85 : 2.95);
    const flutterX = Math.sin(phase) * (isBlossom ? 1.35 : 2.8) + p.vx * 6.5;
    const flutterZ = Math.cos(phase * 0.87 + 0.9) * (isBlossom ? 1.2 : 2.5) + p.vz * 6.5;
    p.pitchVel += (-p.nx * 3.8 + flutterX - p.pitchVel * 2.15) * dt;
    p.rollVel += (-p.nz * 3.8 + flutterZ - p.rollVel * 2.15) * dt;
    p.nx += p.pitchVel * dt;
    p.nz += p.rollVel * dt;
    // Allow occasional graceful petal tumble-flips instead of rigidly facing +Y
    const targetNy = isBlossom ? 0.88 : 0.65 + 0.35 * Math.cos(phase * 0.55);
    p.ny += (targetNy - p.ny) * 1.9 * dt;
    const rn = Math.hypot(p.nx, p.ny, p.nz) || 1;
    p.nx /= rn;
    p.ny /= rn;
    p.nz /= rn;
    // Subtle spiral yaw flutter tied to horizontal slip
    p.yaw += (p.yawVel + Math.sin(phase * 0.7) * (isBlossom ? 0.45 : 0.85)) * dt;
  }

  if (enableCollisions) {
    // Table plane collision
    if (p.y <= params.tableYM) {
      p.y = params.tableYM;
      p.vx *= 0.45;
      p.vy = Math.abs(p.vy) * 0.08;
      p.vz *= 0.45;
      p.nx = 0;
      p.ny = 1;
      p.nz = 0;
      p.yawVel *= 0.5;
      if (Math.hypot(p.vx, p.vy, p.vz) < 0.015) {
        p.restTimeSec += dt;
        if (p.restTimeSec >= params.sleepAfterSec) {
          p.sleeping = true;
          p.vx = 0;
          p.vy = 0;
          p.vz = 0;
        }
      }
    } else {
      p.restTimeSec = 0;
    }

    // Can lathe profile collision
    const yScene = SODA_CAN_MIN_Y_SCENE + p.y * SCENE_UNITS_PER_METER;
    if (yScene >= -1.28 && yScene <= 1.308) {
      const sample = sampleProfileAtY(yScene);
      const minRM = sample.r / SCENE_UNITS_PER_METER + 0.0025;
      const radialM = Math.hypot(p.x, p.z);
      if (radialM < minRM) {
        const rx = radialM > 1e-6 ? p.x / radialM : 1;
        const rz = radialM > 1e-6 ? p.z / radialM : 0;
        p.x = rx * minRM;
        p.z = rz * minRM;
        const vn = p.vx * rx + p.vz * rz;
        if (vn < 0) {
          p.vx -= 1.15 * vn * rx;
          p.vz -= 1.15 * vn * rz;
        }
      }
    }
  }

  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
    p.active = false;
    p.opacity = 0;
  }
}

export function stepPetalPool(
  pool: PetalPoolState,
  dtRaw: number,
  spawnRatePerSec: number = 7.0,
  canSpawn: boolean = true
): void {
  const dt = Number.isFinite(dtRaw) ? Math.max(0, Math.min(dtRaw, 0.05)) : 0;
  if (dt === 0 || pool.capacity === 0) return;

  pool.clockSec += dt;

  if (canSpawn && spawnRatePerSec > 0) {
    pool.spawnAccumulator += dt * spawnRatePerSec;
    while (pool.spawnAccumulator >= 1) {
      pool.spawnAccumulator -= 1;
      spawnPetalAtCrown(pool, 0.032);
    }
  }

  for (let i = 0; i < pool.particles.length; i++) {
    const p = pool.particles[i];
    if (p.active) {
      stepSinglePetal(p, dt, pool.clockSec, pool.params, true, true);
    }
  }
}
