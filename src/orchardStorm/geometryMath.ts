/**
 * Pure parametric geometry helpers for "Orchard Storm"
 * (mandarin oblateness, 8 mm domed slices + half-moons + wedges,
 *  folded citrus leaves, and tapered citrus branch + twigs + UV density).
 *
 * ZERO Three.js imports so unit tests run directly under node:test.
 */

import {
  ORCHARD_ORANGE_OBLATE_Y,
  ORCHARD_SLICE_RADIUS_M,
  ORCHARD_SLICE_THICKNESS_M,
} from './config';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

/** Smooth cubic Hermite ramp on [0, 1]. */
export function hermite01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Natural Nagpur mandarin surface displacement + +/-2% organic asymmetry
 * with stem-end dimple and subtle navel depression.
 */
export function evalMandarinVertex(
  nx: number,
  ny: number,
  nz: number,
  radius: number,
  oblateY: number = ORCHARD_ORANGE_OBLATE_Y
): Vec3Tuple {
  const theta = Math.atan2(nz, nx);
  // 5-lobe + slight +/-2% asymmetric organic irregularity (never a sterile math sphere)
  const asym =
    1.0 +
    0.014 * Math.sin(theta * 5.0) * (1.0 - Math.abs(ny) * 0.85) +
    0.008 * Math.cos(theta * 2.0 + ny * 3.1) * (1.0 - ny * ny);
  const topDimple = Math.pow(hermite01(0.45, 1.0, ny), 2.3) * 0.082;
  const botDimple = Math.pow(hermite01(0.55, 1.0, -ny), 2.2) * 0.048;
  return {
    x: nx * radius * asym,
    y: ny * radius * oblateY - (topDimple - botDimple) * radius,
    z: nz * radius * asym,
  };
}

/**
 * Orange slice cap vertical offset: 8 mm total thickness with gentle 0.4 mm flesh dome.
 */
export const SLICE_DOME_HEIGHT_M = 0.0004;

export function evalSliceDomeOffsetM(rNorm: number): number {
  const r = Math.max(0, Math.min(1, rNorm));
  return SLICE_DOME_HEIGHT_M * (1 - r * r);
}

export function getSliceDimensionsM(): { radiusM: number; thicknessM: number; domeM: number } {
  return {
    radiusM: ORCHARD_SLICE_RADIUS_M,
    thicknessM: ORCHARD_SLICE_THICKNESS_M,
    domeM: SLICE_DOME_HEIGHT_M,
  };
}

/**
 * Citrus leaf cross-section and blade camber:
 * - Midrib V-fold angle of 14 degrees (within 8-20 deg spec)
 * - Subtle wavy margin + longitudinal arch + slight tip twist
 */
export const LEAF_MIDRIB_FOLD_DEG = 14.0;

export function evalLeafDisplacement(
  uX: number, // normalized [-1..1] across width
  vY: number, // normalized [0..1] base petiole to tip
  halfWidth: number,
  length: number
): { z: number; archY: number } {
  const foldRad = (LEAF_MIDRIB_FOLD_DEG * Math.PI) / 180;
  const foldZ = Math.tan(foldRad) * Math.abs(uX) * halfWidth;
  // Wavy botanical margin tapering cleanly at base and tip
  const env = Math.sin(Math.max(0, Math.min(1, vY)) * Math.PI);
  const waveZ = Math.sin(vY * Math.PI * 3.0) * Math.pow(Math.abs(uX), 1.4) * env * (halfWidth * 0.14);
  // Subtle natural downward tip arch + gentle helical blade twist
  const arch = -0.075 * length * Math.pow(vY, 2.0);
  const twist = uX * (vY - 0.3) * (halfWidth * 0.16);
  return {
    z: foldZ + waveZ + arch + twist,
    archY: 0,
  };
}

/** Main branch control points in Shot 2 world space. */
export const BRANCH_MAIN_POINTS: readonly Vec3Tuple[] = [
  { x: 3.4, y: 1.24, z: -0.26 },
  { x: 1.15, y: 0.88, z: -0.10 },
  { x: 0.48, y: 0.75, z: -0.04 },
  { x: 0.0, y: 0.65, z: 0.0 },
  { x: -0.58, y: 0.63, z: 0.03 },
  { x: -1.18, y: 0.71, z: 0.07 },
  { x: -1.82, y: 0.78, z: 0.10 },
];

export const BRANCH_BASE_RADIUS = 0.056;
export const BRANCH_TIP_RADIUS = 0.0115;

/** Monotonic base-to-tip citrus branch radius (>= 4.8:1 taper ratio) with subtle node swell only. */
export function evalMainBranchRadius(t01: number): number {
  const t = Math.max(0, Math.min(1, t01));
  // Smooth botanical taper curve (strictly monotonically non-increasing)
  const k = Math.pow(t, 0.92);
  return BRANCH_BASE_RADIUS * (1 - k) + BRANCH_TIP_RADIUS * k;
}

/** Subtle zig-zag offset per internode along the shoot. */
export function evalBranchZigZag(t01: number): { dy: number; dz: number } {
  const nodes = 5;
  const phase = t01 * Math.PI * nodes;
  const amp = 0.014 * (0.4 + 0.6 * t01);
  return {
    dy: Math.sin(phase) * amp,
    dz: Math.cos(phase * 0.85) * amp * 0.65,
  };
}

/** Secondary forked citrus twig radii (base-to-tip monotonic >= 4:1). */
export function evalTwigRadius(t01: number, baseR: number = 0.022, tipR: number = 0.005): number {
  const t = Math.max(0, Math.min(1, t01));
  return baseR * (1 - t) + tipR * t;
}

/**
 * Compute uniform bark UV repeat counts so texels along tube length and
 * around tube circumference stay within < 1.5x aspect ratio (zero streaky cylinder UV).
 */
export function computeBranchUvScale(
  totalArcLen: number,
  meanRadius: number
): { uRepeat: number; vRepeat: number; stretchRatio: number } {
  const circ = Math.max(1e-4, 2 * Math.PI * meanRadius);
  const rawU = totalArcLen / circ;
  // Round U tiling softly to an integer/half-step preserving < 1.35 stretch
  const uRepeat = Math.max(1, Math.round(rawU * 2) / 2);
  const vRepeat = 1;
  const lenPerU = totalArcLen / uRepeat;
  const stretchRatio = Math.max(lenPerU / circ, circ / lenPerU);
  return { uRepeat, vRepeat, stretchRatio };
}
