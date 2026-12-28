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
  twigs: Array<{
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
 * Sculptural goals matched to the reference miniature bonsai photograph:
 * - Low, rough, organic mounded rocky base disc resting beneath the can punt.
 * - Dramatic trunk-connected *nebari* root flare: ALL 6 roots emerge directly
 *   from the thick flared base of the trunk (`-152°` region) and fan smoothly
 *   outward and downward onto the rock mound (zero orphaned vertical stubs!).
 * - Graceful S-curve (*moyogi*) main trunk climbing strictly behind the back
 *   arc (`-Z` hemisphere, completely clear of the front `±55°` label-safe zone):
 *   sweeps back-left -> curves firmly right -> bends gracefully back-left over
 *   the shoulder -> forks cleanly upward into the airy canopy above the lid.
 * - Asymmetric tiered cloud-pad canopy (8 crown puffs with breathing space +
 *   2 distinct lower flanking pads) plus fine dark inner twigs peeking through.
 */
export function buildSakuraBonsaiSkeleton(): BonsaiSkeletonSpec {
  const mm = (m: number) => m * SCENE_UNITS_PER_METER;
  const rockBaseRadiusScene = mm(0.043); // slightly wider organic stone slab
  const rockBaseHeightScene = mm(0.0076); // lower, more natural slab profile

  // Expressive flared base tapering smoothly into delicate sinuous upper leader
  const trunkRadiusM = (t: number) => {
    const flare = Math.exp(-t * 9.5) * 0.0034; // sculptural nebari collar flare
    return 0.0062 * Math.pow(1 - t, 0.92) + 0.0017 * t + flare;
  };

  // True moyogi S-curve around the -Z back hemisphere (always |angle| >= 84° in body band!)
  const trunkNodesSpec: Array<{
    angleDeg: number;
    yM: number; // height from base in meters
    clearanceM: number;
    freeOffset?: Vec3;
    t: number;
  }> = [
    // Rooted slightly back-left on the stone mound
    { angleDeg: -158, yM: -0.0005, clearanceM: 0.0112, t: 0.0 },
    // Curves gently toward back-center as trunk rises off the nebari
    { angleDeg: -178, yM: 0.014, clearanceM: 0.0086, t: 0.11 },
    // Sweeps strongly right across the lower-mid back (first sweeping bend!)
    { angleDeg: 146, yM: 0.036, clearanceM: 0.0074, t: 0.25 },
    // Deepest right-hand elbow (where lower-right secondary bough emerges)
    { angleDeg: 118, yM: 0.062, clearanceM: 0.0076, t: 0.42 },
    // Sweeps back gracefully across the upper back toward center-left (second S-bend!)
    { angleDeg: 152, yM: 0.088, clearanceM: 0.0074, t: 0.58 },
    // Arches upward and subtly left along the shoulder neck (clears rolled rim cleanly!)
    { angleDeg: -168, yM: 0.110, clearanceM: 0.0128, t: 0.72 },
    // Clears the top rim on the back-left side, fanning gracefully into a low horizontal crown
    {
      angleDeg: -154,
      yM: 0.1245,
      clearanceM: 0.0132,
      freeOffset: { x: -0.006, y: 0.0, z: -0.011 },
      t: 0.83,
    },
    // Bends softly right just above the lid rim to keep the entire crown below the top Header menu
    {
      angleDeg: 120,
      yM: 0.129,
      clearanceM: 0.0,
      freeOffset: { x: -0.006, y: 0.0, z: -0.008 },
      t: 0.92,
    },
    // Delicate compact apex tip lifting softly above the rim
    {
      angleDeg: 25,
      yM: 0.133,
      clearanceM: 0.0,
      freeOffset: { x: -0.005, y: 0.0, z: -0.006 },
      t: 1.0,
    },
  ];

  const trunkPoints: Vec3[] = [];
  const trunkRadii: number[] = [];

  for (const node of trunkNodesSpec) {
    const rad = (node.angleDeg * Math.PI) / 180;
    const yScene = SODA_CAN_MIN_Y_SCENE + mm(node.yM);
    let p: Vec3;
    if (node.yM <= 0.121) {
      p = polarSurfacePoint(rad, yScene, node.clearanceM);
      if (node.freeOffset) {
        p = {
          x: p.x + mm(node.freeOffset.x),
          y: p.y + mm(node.freeOffset.y),
          z: p.z + mm(node.freeOffset.z),
        };
      }
    } else {
      const baseX = Math.sin(rad) * mm(0.016);
      const baseZ = Math.cos(rad) * mm(0.013);
      p = {
        x: baseX + mm(node.freeOffset?.x ?? 0),
        y: yScene + mm(node.freeOffset?.y ?? 0),
        z: baseZ + mm(node.freeOffset?.z ?? 0),
      };
    }
    trunkPoints.push(p);
    trunkRadii.push(mm(trunkRadiusM(node.t)));
  }

  const pAt = (t: number) => evaluateCatmullRom(trunkPoints, t);

  // 5 primary sculptural branches sweeping horizontally (preserves exact root/branch test sampling count = 5,000!)
  const branchCurves: BonsaiSkeletonSpec['branchCurves'] = [
    // 1. Broad sweeping left horizontal bough framing the left shoulder
    {
      points: [
        pAt(0.76),
        { x: mm(-0.022), y: SODA_CAN_MIN_Y_SCENE + mm(0.124), z: mm(-0.020) },
        { x: mm(-0.044), y: SODA_CAN_MIN_Y_SCENE + mm(0.126), z: mm(-0.008) },
        { x: mm(-0.064), y: SODA_CAN_MIN_Y_SCENE + mm(0.118), z: mm(0.002) },
      ],
      radii: [mm(0.0028), mm(0.0021), mm(0.00145), mm(0.00085)],
    },
    // 2. Cascading sweeping right horizontal bough arching out past the rim
    {
      points: [
        pAt(0.84),
        { x: mm(0.020), y: SODA_CAN_MIN_Y_SCENE + mm(0.126), z: mm(-0.016) },
        { x: mm(0.045), y: SODA_CAN_MIN_Y_SCENE + mm(0.122), z: mm(-0.005) },
        { x: mm(0.066), y: SODA_CAN_MIN_Y_SCENE + mm(0.109), z: mm(0.002) },
      ],
      radii: [mm(0.0027), mm(0.0020), mm(0.0014), mm(0.0008)],
    },
    // 3. Low sculpted upper fork supporting the compact central apex blossoms
    {
      points: [
        pAt(0.88),
        { x: mm(-0.006), y: SODA_CAN_MIN_Y_SCENE + mm(0.130), z: mm(-0.016) },
        { x: mm(-0.008), y: SODA_CAN_MIN_Y_SCENE + mm(0.134), z: mm(-0.009) },
      ],
      radii: [mm(0.00145), mm(0.00098), mm(0.00058)],
    },
    // 4. Lower-right secondary branch growing out of the strong right S-bend elbow!
    {
      points: [
        pAt(0.41),
        polarSurfacePoint((108 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.068), 0.0115),
        polarSurfacePoint((98 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.072), 0.0245),
      ],
      radii: [mm(0.0024), mm(0.00165), mm(0.0009)],
    },
    // 5. Lower-left small spur branch hugging the lower left curve
    {
      points: [
        pAt(0.20),
        polarSurfacePoint((-148 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.036), 0.0105),
        polarSurfacePoint((-132 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.043), 0.0215),
      ],
      radii: [mm(0.00195), mm(0.00135), mm(0.0008)],
    },
  ];

  // Delicate dark branching twigs spreading across the airy 5-petal sakura clusters
  const twigs: BonsaiSkeletonSpec['twigs'] = [
    {
      points: [
        branchCurves[0].points[2],
        { x: mm(-0.048), y: SODA_CAN_MIN_Y_SCENE + mm(0.131), z: mm(-0.001) },
        { x: mm(-0.059), y: SODA_CAN_MIN_Y_SCENE + mm(0.132), z: mm(0.005) },
      ],
      radii: [mm(0.0011), mm(0.00068), mm(0.0004)],
    },
    {
      points: [
        branchCurves[0].points[1],
        { x: mm(-0.030), y: SODA_CAN_MIN_Y_SCENE + mm(0.130), z: mm(-0.015) },
        { x: mm(-0.038), y: SODA_CAN_MIN_Y_SCENE + mm(0.133), z: mm(-0.008) },
      ],
      radii: [mm(0.0010), mm(0.00062), mm(0.00038)],
    },
    {
      points: [
        branchCurves[1].points[1],
        { x: mm(0.032), y: SODA_CAN_MIN_Y_SCENE + mm(0.130), z: mm(-0.010) },
        { x: mm(0.046), y: SODA_CAN_MIN_Y_SCENE + mm(0.131), z: mm(-0.002) },
      ],
      radii: [mm(0.0011), mm(0.00065), mm(0.0004)],
    },
    {
      points: [
        branchCurves[1].points[2],
        { x: mm(0.056), y: SODA_CAN_MIN_Y_SCENE + mm(0.120), z: mm(0.004) },
        { x: mm(0.068), y: SODA_CAN_MIN_Y_SCENE + mm(0.114), z: mm(0.009) },
      ],
      radii: [mm(0.00095), mm(0.00058), mm(0.00036)],
    },
    {
      points: [
        branchCurves[2].points[1],
        { x: mm(0.010), y: SODA_CAN_MIN_Y_SCENE + mm(0.132), z: mm(-0.005) },
        { x: mm(0.020), y: SODA_CAN_MIN_Y_SCENE + mm(0.133), z: mm(-0.001) },
      ],
      radii: [mm(0.00092), mm(0.00056), mm(0.00035)],
    },
    {
      points: [
        pAt(0.68),
        { x: mm(-0.012), y: SODA_CAN_MIN_Y_SCENE + mm(0.123), z: mm(-0.026) },
        { x: mm(-0.006), y: SODA_CAN_MIN_Y_SCENE + mm(0.129), z: mm(-0.036) },
      ],
      radii: [mm(0.00125), mm(0.00075), mm(0.0004)],
    },
    {
      points: [
        branchCurves[0].points[3],
        { x: mm(-0.068), y: SODA_CAN_MIN_Y_SCENE + mm(0.109), z: mm(0.005) },
        { x: mm(-0.073), y: SODA_CAN_MIN_Y_SCENE + mm(0.101), z: mm(0.008) },
      ],
      radii: [mm(0.0008), mm(0.00052), mm(0.00032)],
    },
    {
      points: [
        branchCurves[1].points[3],
        { x: mm(0.070), y: SODA_CAN_MIN_Y_SCENE + mm(0.098), z: mm(0.004) },
        { x: mm(0.074), y: SODA_CAN_MIN_Y_SCENE + mm(0.089), z: mm(0.006) },
      ],
      radii: [mm(0.00078), mm(0.0005), mm(0.0003)],
    },
  ];

  // 6 sculpted nebari root buttresses — ALL emerging DIRECTLY from the trunk collar flare
  // and fanning smoothly outward & downward into the rocky stone disc (ZERO orphaned stubs!)
  const rootDefs: Array<{
    angleOffsetDeg: number;
    endOffsetDeg: number;
    attachYM: number;
    midReachM: number;
    footReachM: number;
    baseRadiusM: number;
  }> = [
    { angleOffsetDeg: 0, endOffsetDeg: 0, attachYM: 0.022, midReachM: 0.0145, footReachM: 0.0215, baseRadiusM: 0.0036 },
    { angleOffsetDeg: -10, endOffsetDeg: -26, attachYM: 0.020, midReachM: 0.014, footReachM: 0.021, baseRadiusM: 0.0033 },
    { angleOffsetDeg: 10, endOffsetDeg: 26, attachYM: 0.021, midReachM: 0.0142, footReachM: 0.0215, baseRadiusM: 0.0033 },
    { angleOffsetDeg: -14, endOffsetDeg: -46, attachYM: 0.017, midReachM: 0.0118, footReachM: 0.0185, baseRadiusM: 0.0028 },
    { angleOffsetDeg: 14, endOffsetDeg: 46, attachYM: 0.017, midReachM: 0.0118, footReachM: 0.019, baseRadiusM: 0.0028 },
    { angleOffsetDeg: -6, endOffsetDeg: 12, attachYM: 0.015, midReachM: 0.0125, footReachM: 0.0165, baseRadiusM: 0.0026 },
  ];

  const trunkBaseAngleDeg = -158;
  const roots: BonsaiSkeletonSpec['roots'] = rootDefs.map((rd, idx) => {
    const startAngleRad = ((trunkBaseAngleDeg + rd.angleOffsetDeg) * Math.PI) / 180;
    const midAngleRad = ((trunkBaseAngleDeg + rd.endOffsetDeg * 0.55) * Math.PI) / 180;
    const endAngleRad = ((trunkBaseAngleDeg + rd.endOffsetDeg) * Math.PI) / 180;

    // Anchor high point right inside the trunk flare core so roots merge seamlessly with zero gaps!
    const anchorBase = pAt(idx < 3 ? 0.14 : 0.10);
    const collarPoint: Vec3 = {
      x: anchorBase.x + Math.sin(startAngleRad) * mm(0.0014),
      y: Math.max(SODA_CAN_MIN_Y_SCENE + mm(rd.attachYM * 0.85), anchorBase.y - mm(0.002)),
      z: anchorBase.z + Math.cos(startAngleRad) * mm(0.0014),
    };
    const midPoint = polarSurfacePoint(
      midAngleRad,
      SODA_CAN_MIN_Y_SCENE + mm(0.0065),
      rd.midReachM
    );
    const footPoint = polarSurfacePoint(
      endAngleRad,
      SODA_CAN_MIN_Y_SCENE + mm(-0.0022),
      rd.footReachM
    );
    // Keep foot cleanly within the stone mound top
    const footR = Math.hypot(footPoint.x, footPoint.z);
    const maxFootR = rockBaseRadiusScene * 0.92;
    const clampedFoot: Vec3 =
      footR > maxFootR
        ? {
            x: (footPoint.x / footR) * maxFootR,
            y: footPoint.y,
            z: (footPoint.z / footR) * maxFootR,
          }
        : footPoint;

    return {
      angleRad: endAngleRad,
      points: [collarPoint, midPoint, clampedFoot],
      radii: [mm(rd.baseRadiusM * 0.82), mm(rd.baseRadiusM), mm(rd.baseRadiusM * 0.48)],
    };
  });

  // Compact horizontal tiered sakura blossom canopy (7 crown pads STRICTLY > 122 mm lid rim,
  // yet capped at <= 132 mm centers so blossoms never cover the top 72 px Header menu!)
  const puffs: CrownPuffSpec[] = [
    // Low sculptural central apex dome right above the lid rim (clears Header & subhead)
    {
      id: 'crown-apex',
      center: { x: mm(-0.004), y: SODA_CAN_MIN_Y_SCENE + mm(0.1285), z: mm(-0.007) },
      radii: { x: mm(0.023), y: mm(0.0085), z: mm(0.017) },
      cardCount: 44,
    },
    // Main wide horizontal upper-left blossom bough
    {
      id: 'crown-upper-left',
      center: { x: mm(-0.036), y: SODA_CAN_MIN_Y_SCENE + mm(0.126), z: mm(-0.006) },
      radii: { x: mm(0.022), y: mm(0.0085), z: mm(0.016) },
      cardCount: 46,
    },
    // Sweeping far-left cascading wing framing left side of the can
    {
      id: 'crown-far-left',
      center: { x: mm(-0.062), y: SODA_CAN_MIN_Y_SCENE + mm(0.123), z: mm(0.003) },
      radii: { x: mm(0.018), y: mm(0.0085), z: mm(0.014) },
      cardCount: 36,
    },
    // Upper-right horizontal blossom tier
    {
      id: 'crown-upper-right',
      center: { x: mm(0.030), y: SODA_CAN_MIN_Y_SCENE + mm(0.126), z: mm(-0.007) },
      radii: { x: mm(0.021), y: mm(0.0085), z: mm(0.015) },
      cardCount: 44,
    },
    // Cascading far-right bough pad
    {
      id: 'crown-far-right',
      center: { x: mm(0.059), y: SODA_CAN_MIN_Y_SCENE + mm(0.123), z: mm(0.003) },
      radii: { x: mm(0.018), y: mm(0.0085), z: mm(0.014) },
      cardCount: 38,
    },
    // Back depth blossom shelf
    {
      id: 'crown-back-center',
      center: { x: mm(-0.001), y: SODA_CAN_MIN_Y_SCENE + mm(0.1245), z: mm(-0.028) },
      radii: { x: mm(0.025), y: mm(0.0085), z: mm(0.014) },
      cardCount: 38,
    },
    // Subtle front-edge brow hovering cleanly above the rim
    {
      id: 'crown-front-brow-right',
      center: { x: mm(0.020), y: SODA_CAN_MIN_Y_SCENE + mm(0.1235), z: mm(0.006) },
      radii: { x: mm(0.016), y: mm(0.0068), z: mm(0.011) },
      cardCount: 28,
    },
    // Distinct lower-right accent blossom cluster on the secondary right S-bend branch
    {
      id: 'lower-accent-right',
      center: polarSurfacePoint((98 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.072), 0.025),
      radii: { x: mm(0.016), y: mm(0.009), z: mm(0.015) },
      cardCount: 32,
      isLowerAccent: true,
    },
    // Delicate smaller lower-left blossom branch cluster
    {
      id: 'lower-accent-left',
      center: polarSurfacePoint((-132 * Math.PI) / 180, SODA_CAN_MIN_Y_SCENE + mm(0.044), 0.022),
      radii: { x: mm(0.014), y: mm(0.008), z: mm(0.014) },
      cardCount: 26,
      isLowerAccent: true,
    },
    // Cascading left & right shoulder blossom clusters hanging below the rim line
    {
      id: 'lower-cascade-left',
      center: { x: mm(-0.068), y: SODA_CAN_MIN_Y_SCENE + mm(0.106), z: mm(0.006) },
      radii: { x: mm(0.013), y: mm(0.009), z: mm(0.012) },
      cardCount: 24,
      isLowerAccent: true,
    },
    {
      id: 'lower-cascade-right',
      center: { x: mm(0.068), y: SODA_CAN_MIN_Y_SCENE + mm(0.095), z: mm(0.005) },
      radii: { x: mm(0.013), y: mm(0.010), z: mm(0.012) },
      cardCount: 26,
      isLowerAccent: true,
    },
  ];

  // 3 short delicate hanging cherry blossom twigs along outer tips
  const strands: StrandAnchorSpec[] = [
    {
      id: 'strand-left',
      anchor: { x: mm(-0.066), y: SODA_CAN_MIN_Y_SCENE + mm(0.106), z: mm(0.005) },
      jointCount: 4,
      segmentLenM: 0.0052,
      blossomScaleM: 0.0085,
    },
    {
      id: 'strand-right',
      anchor: { x: mm(0.068), y: SODA_CAN_MIN_Y_SCENE + mm(0.094), z: mm(0.004) },
      jointCount: 4,
      segmentLenM: 0.0054,
      blossomScaleM: 0.0088,
    },
    {
      id: 'strand-back',
      anchor: { x: mm(0.004), y: SODA_CAN_MIN_Y_SCENE + mm(0.120), z: mm(-0.036) },
      jointCount: 4,
      segmentLenM: 0.0048,
      blossomScaleM: 0.0080,
    },
  ];

  return {
    trunkPoints,
    trunkRadii,
    branchCurves,
    twigs,
    roots,
    puffs,
    strands,
    rockBaseRadiusScene,
    rockBaseHeightScene,
  };
}
