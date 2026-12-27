/**
 * Pure analytical lathe-profile sampling, label-safe zone validation,
 * and procedural bonsai spline/puff generators.
 * ZERO Three.js imports.
 */

import {
  LABEL_SAFE_ZONE,
  METERS_PER_SCENE_UNIT,
  SCENE_UNITS_PER_METER,
  SODA_CAN_BODY_POINTS,
  SODA_CAN_MIN_Y_SCENE,
  SODA_CAN_OUTER_PROFILE,
  SODA_CAN_TOP_RIM_TORUS,
  type LathePoint,
} from './config';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface NormalSample {
  r: number;
  nr: number;
  ny: number;
}

export interface CrownPuffSpec {
  id: string;
  center: Vec3; // scene units
  radii: Vec3; // scene units (ellipsoid half-extents)
  cardCount: number;
  isLowerAccent?: boolean;
}

export interface StrandAnchorSpec {
  id: string;
  anchor: Vec3; // scene units
  jointCount: number;
  segmentLenM: number;
  blossomScaleM: number;
}

export interface BonsaiSkeletonSpec {
  trunkPoints: Vec3[]; // scene units
  trunkRadii: number[]; // scene units
  branchCurves: Array<{
    points: Vec3[];
    radii: number[];
  }>;
  roots: Array<{
    angleRad: number;
    points: Vec3[];
    radii: number[];
  }>;
  puffs: CrownPuffSpec[];
  strands: StrandAnchorSpec[];
  rockBaseRadiusScene: number;
  rockBaseHeightScene: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function normalizeAngleRad(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Sample outer radius r(y) and outward 2D profile normal (nr, ny)
 * from the real lathe profile points.
 */
export function sampleProfileAtY(
  yScene: number,
  profile: readonly LathePoint[] = SODA_CAN_OUTER_PROFILE
): NormalSample {
  if (profile.length < 2) {
    return { r: 0, nr: 1, ny: 0 };
  }

  if (yScene <= profile[0].y) {
    return { r: profile[0].r, nr: 0.7071, ny: -0.7071 };
  }
  const last = profile[profile.length - 1];
  if (yScene >= last.y) {
    return { r: last.r, nr: 0, ny: 1 };
  }

  for (let i = 0; i < profile.length - 1; i++) {
    const a = profile[i];
    const b = profile[i + 1];
    if (yScene >= a.y && yScene <= b.y) {
      const dy = b.y - a.y;
      const dr = b.r - a.r;
      const t = dy > 1e-8 ? clamp((yScene - a.y) / dy, 0, 1) : 0;
      const r = a.r + dr * t;
      const len = Math.hypot(dy, dr) || 1;
      // Outward normal for ascending outer profile (dy > 0) is (dy, -dr)
      return { r, nr: dy / len, ny: -dr / len };
    }
  }

  return { r: last.r, nr: 1, ny: 0 };
}

/**
 * Signed radial clearance (in scene units) of a 3D point outside the can profile.
 * Positive = outside can, negative = penetrating inside can.
 */
export function signedClearanceFromCanScene(
  p: Vec3,
  profile: readonly LathePoint[] = SODA_CAN_OUTER_PROFILE
): number {
  const radial = Math.hypot(p.x, p.z);
  const topY = SODA_CAN_TOP_RIM_TORUS.centerY + SODA_CAN_TOP_RIM_TORUS.tubeRadius;

  if (p.y > topY) {
    // Above the top rim: distance above lid plane / rim torus
    if (radial <= SODA_CAN_TOP_RIM_TORUS.majorRadius) {
      return p.y - topY;
    }
    return Math.hypot(radial - SODA_CAN_TOP_RIM_TORUS.majorRadius, p.y - topY);
  }

  if (p.y < SODA_CAN_MIN_Y_SCENE) {
    const baseR = profile[0]?.r ?? 0.49;
    if (radial <= baseR) {
      return SODA_CAN_MIN_Y_SCENE - p.y;
    }
    return Math.hypot(radial - baseR, SODA_CAN_MIN_Y_SCENE - p.y);
  }

  const sample = sampleProfileAtY(p.y, profile);
  return radial - sample.r;
}

export function signedClearanceFromCanMeters(pScene: Vec3): number {
  return signedClearanceFromCanScene(pScene) * METERS_PER_SCENE_UNIT;
}

/**
 * Check if a point in can-local scene coordinates falls inside the
 * protected front (+Z) label-safe zone (within ±55° of +Z, 25–80% body height).
 */
export function isInsideLabelSafeZone(pScene: Vec3): boolean {
  if (
    pScene.y < LABEL_SAFE_ZONE.minYScene ||
    pScene.y > LABEL_SAFE_ZONE.maxYScene
  ) {
    return false;
  }
  const radial = Math.hypot(pScene.x, pScene.z);
  if (radial < 1e-6) return false;
  const angleFromPlusZ = Math.atan2(pScene.x, pScene.z);
  return Math.abs(angleFromPlusZ) <= LABEL_SAFE_ZONE.halfAngleRad;
}

/**
 * Deterministic Catmull-Rom spline evaluator for pure-logic checks and
 * matching Three.js curve generation.
 */
export function evaluateCatmullRom(points: readonly Vec3[], tRaw: number): Vec3 {
  const n = points.length;
  if (n === 0) return { x: 0, y: 0, z: 0 };
  if (n === 1) return { ...points[0] };

  const t = clamp(tRaw, 0, 1);
  const segCount = n - 1;
  const scaled = t * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const u = scaled - idx;

  const p0 = points[Math.max(0, idx - 1)];
  const p1 = points[idx];
  const p2 = points[Math.min(n - 1, idx + 1)];
  const p3 = points[Math.min(n - 1, idx + 2)];

  const u2 = u * u;
  const u3 = u2 * u;

  const interp = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * u +
      (2 * a - 5 * b + 4 * c - d) * u2 +
      (-a + 3 * b - 3 * c + d) * u3);

  return {
    x: interp(p0.x, p1.x, p2.x, p3.x),
    y: interp(p0.y, p1.y, p2.y, p3.y),
    z: interp(p0.z, p1.z, p2.z, p3.z),
  };
}

/**
 * Sample radius along the cylindrical body height specifically for foil bands.
 */
export function sampleBodyRadiusAtY(yScene: number): number {
  return sampleProfileAtY(yScene, SODA_CAN_BODY_POINTS).r;
}

/**
 * Convert polar angle (0 = +Z front label center, +PI/2 = +X right, PI = -Z back)
 * and height yScene into a point offset outward from the can profile.
 */
export function polarSurfacePoint(
  angleFromPlusZRad: number,
  yScene: number,
  clearanceMeters: number
): Vec3 {
  const sample = sampleProfileAtY(yScene);
  const clearanceScene = clearanceMeters * SCENE_UNITS_PER_METER;
  const r = sample.r + clearanceScene * Math.max(0.7, sample.nr);
  const y = yScene + clearanceScene * (sample.ny * 0.15);
  return {
    x: Math.sin(angleFromPlusZRad) * r,
    y,
    z: Math.cos(angleFromPlusZRad) * r,
  };
}

/**
 * Build the complete procedural Sakura Bonsai skeleton in can-local scene units.
 *
 * Design guarantees:
 * - Rocky base disc rests beneath the can punt (`y = -1.280`, radius `0.041 m`).
 * - 6 root buttresses grip the lower chime around the perimeter, keeping ≥ 1.5 mm
 *   outside the lathe profile and staying strictly below the label-safe zone.
 * - Main spiral trunk starts on the back-left base (`+212°` / `-148°`), winds
 *   gracefully across the `-Z` back (`180°` -> `138°`) so it stays completely
 *   clear of the front `±55°` label-safe zone, hugs the upper right shoulder,
 *   then arcs elegantly above the lid rim into a sweeping asymmetric bonsai crown.
 */
export function buildSakuraBonsaiSkeleton(): BonsaiSkeletonSpec {
  const rockBaseRadiusScene = 0.0405 * SCENE_UNITS_PER_METER; // ~0.859
  const rockBaseHeightScene = 0.0085 * SCENE_UNITS_PER_METER; // ~0.180

  // Helper returning trunk radius in scene units interpolated along height
  const trunkRadiusM = (t: number) => 0.0064 * (1 - t) + 0.00185 * t;

  const trunkNodesSpec: Array<{
    angleDeg: number;
    yM: number; // height from base in meters (0..0.165)
    clearanceM: number;
    freeOffset?: Vec3; // extra meters offset above can
    t: number;
  }> = [
    { angleDeg: -145, yM: 0.001, clearanceM: 0.0088, t: 0.0 },
    { angleDeg: -158, yM: 0.013, clearanceM: 0.0072, t: 0.1 },
    { angleDeg: -176, yM: 0.030, clearanceM: 0.0062, t: 0.22 },
    { angleDeg: 162, yM: 0.052, clearanceM: 0.0058, t: 0.36 },
    { angleDeg: 138, yM: 0.074, clearanceM: 0.0060, t: 0.50 },
    { angleDeg: 120, yM: 0.096, clearanceM: 0.0062, t: 0.64 },
    { angleDeg: 102, yM: 0.114, clearanceM: 0.0065, t: 0.76 },
    // Sweeps outward right & arches back above lid into classic windswept S-curve bonsai crown
    {
      angleDeg: 86,
      yM: 0.129,
      clearanceM: 0.007,
      freeOffset: { x: 0.006, y: 0.0, z: -0.008 },
      t: 0.86,
    },
    {
      angleDeg: 55,
      yM: 0.141,
      clearanceM: 0.0,
      freeOffset: { x: 0.011, y: 0.0, z: -0.012 },
      t: 0.94,
    },
    {
      angleDeg: 0,
      yM: 0.146,
      clearanceM: 0.0,
      freeOffset: { x: -0.005, y: 0.0, z: -0.011 },
      t: 1.0,
    },
  ];

  const trunkPoints: Vec3[] = [];
  const trunkRadii: number[] = [];

  for (const node of trunkNodesSpec) {
    const rad = (node.angleDeg * Math.PI) / 180;
    const yScene = SODA_CAN_MIN_Y_SCENE + node.yM * SCENE_UNITS_PER_METER;
    let p: Vec3;
    if (node.yM <= 0.121) {
      p = polarSurfacePoint(rad, yScene, node.clearanceM);
      if (node.freeOffset) {
        p = {
          x: p.x + node.freeOffset.x * SCENE_UNITS_PER_METER,
          y: p.y + node.freeOffset.y * SCENE_UNITS_PER_METER,
          z: p.z + node.freeOffset.z * SCENE_UNITS_PER_METER,
        };
      }
    } else {
      // Free crown arc above lid rim
      const baseX = Math.sin(rad) * 0.022 * SCENE_UNITS_PER_METER;
      const baseZ = Math.cos(rad) * 0.016 * SCENE_UNITS_PER_METER;
      p = {
        x: baseX + (node.freeOffset?.x ?? 0) * SCENE_UNITS_PER_METER,
        y: yScene + (node.freeOffset?.y ?? 0) * SCENE_UNITS_PER_METER,
        z: baseZ + (node.freeOffset?.z ?? 0) * SCENE_UNITS_PER_METER,
      };
    }
    trunkPoints.push(p);
    trunkRadii.push(trunkRadiusM(node.t) * SCENE_UNITS_PER_METER);
  }

  // Secondary branches supporting the broad asymmetric bonsai canopy
  const pAt = (t: number) => evaluateCatmullRom(trunkPoints, t);
  const mm = (m: number) => m * SCENE_UNITS_PER_METER;

  const branchCurves: BonsaiSkeletonSpec['branchCurves'] = [
    // Sweeping left upper bough (frames the top-left silhouette visible from front!)
    {
      points: [
        pAt(0.84),
        { x: mm(-0.008), y: SODA_CAN_MIN_Y_SCENE + mm(0.138), z: mm(-0.014) },
        { x: mm(-0.026), y: SODA_CAN_MIN_Y_SCENE + mm(0.145), z: mm(-0.006) },
        { x: mm(-0.036), y: SODA_CAN_MIN_Y_SCENE + mm(0.141), z: mm(0.002) },
      ],
      radii: [mm(0.0026), mm(0.0021), mm(0.0016), mm(0.0011)],
    },
    // Sweeping right flank bough (visible right side of can shoulder!)
    {
      points: [
        pAt(0.76),
        { x: mm(0.041), y: SODA_CAN_MIN_Y_SCENE + mm(0.128), z: mm(-0.005) },
        { x: mm(0.049), y: SODA_CAN_MIN_Y_SCENE + mm(0.134), z: mm(0.003) },
      ],
      radii: [mm(0.0025), mm(0.0018), mm(0.0011)],
    },
    // Back crown apex fork
    {
      points: [
        pAt(0.91),
        { x: mm(0.008), y: SODA_CAN_MIN_Y_SCENE + mm(0.156), z: mm(-0.014) },
        { x: mm(0.002), y: SODA_CAN_MIN_Y_SCENE + mm(0.165), z: mm(-0.008) },
      ],
      radii: [mm(0.0020), mm(0.0015), mm(0.0010)],
    },
    // Lower back-right accent sprig (keeps front label 100% clear; mimics reference photo!)
    {
      points: [
        pAt(0.45),
        polarSurfacePoint((116 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.070), 0.010),
        polarSurfacePoint((104 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.074), 0.017),
      ],
      radii: [mm(0.0022), mm(0.0016), mm(0.0010)],
    },
    // Lower back-left small balance sprig
    {
      points: [
        pAt(0.26),
        polarSurfacePoint((-148 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.042), 0.009),
        polarSurfacePoint((-132 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.047), 0.015),
      ],
      radii: [mm(0.0019), mm(0.0014), mm(0.0009)],
    },
  ];

  // 6 root buttresses radiating cleanly from lower trunk DOWN into the rocky base disc
  const rootAnglesDeg = [-145, -172, -108, 166, 128, 88];
  const roots: BonsaiSkeletonSpec['roots'] = rootAnglesDeg.map((deg, idx) => {
    const rad = (deg * Math.PI) / 180;
    const isMain = idx === 0 || idx === 1 || idx === 3;
    const upperYM = isMain ? 0.020 : 0.013;
    const upperClearanceM = isMain ? 0.0036 : 0.0029;
    const midYM = upperYM * 0.45;
    const midClearanceM = 0.0062 + (idx % 2) * 0.0008;
    const footClearanceM = 0.0112 + (idx % 3) * 0.0012;
    return {
      angleRad: rad,
      points: [
        polarSurfacePoint(rad, SODA_CAN_MIN_Y_SCENE + mm(upperYM), upperClearanceM),
        polarSurfacePoint(rad + (idx % 2 === 0 ? 0.06 : -0.06), SODA_CAN_MIN_Y_SCENE + mm(midYM), midClearanceM),
        polarSurfacePoint(rad + (idx % 2 === 0 ? 0.1 : -0.09), SODA_CAN_MIN_Y_SCENE + mm(-0.0035), footClearanceM),
      ],
      radii: [mm(0.0018), mm(0.0028), mm(0.0038)],
    };
  });

  // 8 lush crown puffs above/beside lid + 2 small lower-back accents matching reference photo
  const puffs: CrownPuffSpec[] = [
    {
      id: 'crown-apex',
      center: { x: mm(0.000), y: SODA_CAN_MIN_Y_SCENE + mm(0.160), z: mm(-0.007) },
      radii: { x: mm(0.022), y: mm(0.016), z: mm(0.019) },
      cardCount: 68,
    },
    {
      id: 'crown-upper-left',
      center: { x: mm(-0.026), y: SODA_CAN_MIN_Y_SCENE + mm(0.148), z: mm(-0.004) },
      radii: { x: mm(0.021), y: mm(0.015), z: mm(0.018) },
      cardCount: 58,
    },
    {
      id: 'crown-far-left',
      center: { x: mm(-0.041), y: SODA_CAN_MIN_Y_SCENE + mm(0.136), z: mm(0.002) },
      radii: { x: mm(0.016), y: mm(0.013), z: mm(0.015) },
      cardCount: 42,
    },
    {
      id: 'crown-upper-right',
      center: { x: mm(0.025), y: SODA_CAN_MIN_Y_SCENE + mm(0.149), z: mm(-0.006) },
      radii: { x: mm(0.020), y: mm(0.015), z: mm(0.018) },
      cardCount: 56,
    },
    {
      id: 'crown-far-right',
      center: { x: mm(0.046), y: SODA_CAN_MIN_Y_SCENE + mm(0.132), z: mm(0.002) },
      radii: { x: mm(0.018), y: mm(0.014), z: mm(0.016) },
      cardCount: 48,
    },
    {
      id: 'crown-back-center',
      center: { x: mm(0.002), y: SODA_CAN_MIN_Y_SCENE + mm(0.142), z: mm(-0.025) },
      radii: { x: mm(0.022), y: mm(0.016), z: mm(0.016) },
      cardCount: 52,
    },
    {
      id: 'crown-front-brow-left',
      center: { x: mm(-0.013), y: SODA_CAN_MIN_Y_SCENE + mm(0.136), z: mm(0.010) },
      radii: { x: mm(0.016), y: mm(0.011), z: mm(0.013) },
      cardCount: 38,
    },
    {
      id: 'crown-front-brow-right',
      center: { x: mm(0.020), y: SODA_CAN_MIN_Y_SCENE + mm(0.135), z: mm(0.009) },
      radii: { x: mm(0.015), y: mm(0.011), z: mm(0.013) },
      cardCount: 36,
    },
    // Lower back-right & back-left accent blossom sprigs (classic bonsai asymmetry!)
    {
      id: 'lower-accent-right',
      center: polarSurfacePoint((104 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.075), 0.018),
      radii: { x: mm(0.013), y: mm(0.010), z: mm(0.013) },
      cardCount: 28,
      isLowerAccent: true,
    },
    {
      id: 'lower-accent-left',
      center: polarSurfacePoint((-132 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.048), 0.016),
      radii: { x: mm(0.011), y: mm(0.009), z: mm(0.011) },
      cardCount: 24,
      isLowerAccent: true,
    },
  ];

  // 3 hanging blossom strands dangling from outer canopy edges (well outside label-safe zone)
  const strands: StrandAnchorSpec[] = [
    {
      id: 'strand-left',
      anchor: { x: mm(-0.042), y: SODA_CAN_MIN_Y_SCENE + mm(0.129), z: mm(0.001) },
      jointCount: 6,
      segmentLenM: 0.0065,
      blossomScaleM: 0.0082,
    },
    {
      id: 'strand-right',
      anchor: { x: mm(0.046), y: SODA_CAN_MIN_Y_SCENE + mm(0.125), z: mm(0.001) },
      jointCount: 6,
      segmentLenM: 0.007,
      blossomScaleM: 0.0088,
    },
    {
      id: 'strand-back',
      anchor: { x: mm(0.005), y: SODA_CAN_MIN_Y_SCENE + mm(0.130), z: mm(-0.036) },
      jointCount: 6,
      segmentLenM: 0.006,
      blossomScaleM: 0.0078,
    },
  ];

  return {
    trunkPoints,
    trunkRadii,
    branchCurves,
    roots,
    puffs,
    strands,
    rockBaseRadiusScene,
    rockBaseHeightScene,
  };
}
