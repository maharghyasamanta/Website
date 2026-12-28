/**
 * Analytic collider built directly from the Campa Cola Can's lathe profile.
 * Samples r(y) at 28 heights (denser where curvature is high: shoulder, neck taper,
 * top lid ring, domed base) into stacked conical frusta, plus the lid face disc
 * and pull-tab oriented box.
 *
 * Pure TypeScript, zero Three.js dependencies.
 * All collider queries operate in can-local SI meters with y=0 at the bottom chime.
 */

import {
  CAMPA_CAN_MODEL_SPEC,
  CAMPA_CAN_PHYSICAL_DEFAULTS,
  getModelMinYUnits,
  getSceneUnitsPerMeter,
  type LathePoint,
} from './config';

export interface FrustumSegment {
  readonly y0: number;
  readonly y1: number;
  readonly r0: number;
  readonly r1: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CanPose {
  /** World-space position of the can bottom center (SI meters) */
  position: Vec3;
  /** Turntable yaw angle around Y axis (radians) */
  yawRad: number;
  /** Optional slight pitch tilt (radians) */
  pitchRad?: number;
}

export interface CollisionContact {
  hit: boolean;
  /** Outward contact normal in can-local space */
  normalLocal: Vec3;
  /** Penetration depth (positive when overlapping) */
  penetration: number;
  /** Which part of the can was hit */
  part: 'frustum' | 'lid' | 'pullTab' | 'base' | 'none';
}

export interface CanColliderData {
  readonly heightM: number;
  readonly unitsPerMeter: number;
  readonly sampleCount: number;
  readonly frusta: readonly FrustumSegment[];
  readonly maxRadiusM: number;
  readonly lidY: number;
  readonly lidRadiusM: number;
  readonly lidThicknessM: number;
  readonly pullTabCenter: Vec3;
  readonly pullTabHalfExtents: Vec3;
  readonly openingCenterM: Vec3;
  readonly openingRadiusM: number;
  readonly restitution: number;
  readonly friction: number;
}

/**
 * Evaluate the outer envelope radius r(y) in scene units across the real lathe profile:
 * domed bottom chime -> body sleeve -> shoulder/neck taper -> rolled top rim.
 */
export function evaluateCanOuterRadiusUnits(yUnits: number): number {
  const { bodyPoints, shoulderPoints, topRim, bottomPoints } = CAMPA_CAN_MODEL_SPEC;
  const topY = topRim.centerY + topRim.tubeRadius;
  const bottomY = Math.min(...bottomPoints.map((p) => p.y));

  if (yUnits < bottomY - 1e-6 || yUnits > topY + 1e-6) return -1;

  // Rolled top rim torus outer arc (y from shoulder top 1.39 to 1.425)
  if (yUnits >= topRim.centerY - topRim.tubeRadius) {
    const dy = yUnits - topRim.centerY;
    if (Math.abs(dy) <= topRim.tubeRadius) {
      const dx = Math.sqrt(Math.max(0, topRim.tubeRadius * topRim.tubeRadius - dy * dy));
      return topRim.majorRadius + dx;
    }
    return topRim.majorRadius;
  }

  const interpPolyline = (pts: readonly LathePoint[], y: number): number | null => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const lo = Math.min(a.y, b.y);
      const hi = Math.max(a.y, b.y);
      if (y >= lo - 1e-6 && y <= hi + 1e-6 && Math.abs(b.y - a.y) > 1e-6) {
        const t = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)));
        return a.r + (b.r - a.r) * t;
      }
    }
    return null;
  };

  // Bottom chime outer wall (-1.42 to -1.3)
  if (yUnits <= -1.3) {
    // Use outer side of bottom chime points: (-1.42, 0.415) -> (-1.39, 0.455) -> (-1.3, 0.47)
    const outerBottom: readonly LathePoint[] = [
      { r: 0.415, y: -1.42 },
      { r: 0.455, y: -1.39 },
      { r: 0.47, y: -1.3 },
    ];
    const r = interpPolyline(outerBottom, yUnits);
    if (r !== null) return r;
    return 0.415;
  }

  if (yUnits <= 1.25) {
    const r = interpPolyline(bodyPoints, yUnits);
    if (r !== null) return r;
    return 0.558;
  }

  const r = interpPolyline(shoulderPoints, yUnits);
  if (r !== null) return r;
  return 0.458;
}

/**
 * Generate 28 curvature-weighted height samples along [minY, maxY] in scene units:
 * denser at domed base, lower shoulder, upper shoulder/neck taper, and rolled lid ring.
 */
export function buildCanSampleHeightsUnits(totalSamples: number = 28): number[] {
  const clamped = Math.max(24, Math.min(32, Math.round(totalSamples)));
  const topY = CAMPA_CAN_MODEL_SPEC.topRim.centerY + CAMPA_CAN_MODEL_SPEC.topRim.tubeRadius;
  const minY = getModelMinYUnits();

  // Fixed key stations emphasizing curved regions
  const anchors: number[] = [
    minY,      // -1.42 base rim
    -1.40,     // base dome curve
    -1.36,     // base chime curve
    -1.30,     // body join
    -1.24,     // lower taper mid
    -1.19,     // lower shoulder knuckle
    -1.14,     // lower blend
    -1.10,     // cylinder bottom
    -0.70,     // cylinder wall
    -0.25,     // cylinder wall
    0.20,      // cylinder wall
    0.65,      // cylinder wall
    1.06,      // cylinder top
    1.10,      // upper shoulder start
    1.15,      // upper shoulder bend
    1.20,      // shoulder curve
    1.25,      // neck taper start
    1.29,      // neck mid
    1.32,      // neck curve
    1.34,      // neck waist
    1.365,     // neck flare
    1.385,     // lid ring base
    1.395,     // torus lower
    1.40,      // torus equator
    1.41,      // torus upper
    1.418,     // torus crown curve
    1.423,     // torus near top
    topY,      // 1.425 top crown
  ];

  if (clamped === anchors.length) return anchors;
  const out: number[] = [];
  for (let i = 0; i < clamped; i++) {
    const t = i / (clamped - 1);
    const fIdx = t * (anchors.length - 1);
    const lo = Math.floor(fIdx);
    const hi = Math.min(anchors.length - 1, lo + 1);
    const frac = fIdx - lo;
    out.push(anchors[lo] + (anchors[hi] - anchors[lo]) * frac);
  }
  return out;
}

/**
 * Build the complete Campa Cola Can collider from the real lathe profile.
 */
export function buildCampaCanCollider(
  heightM: number = CAMPA_CAN_PHYSICAL_DEFAULTS.heightM,
  sampleCount: number = 28
): CanColliderData {
  const unitsPerMeter = getSceneUnitsPerMeter(heightM);
  const minYUnits = getModelMinYUnits();
  const heightsUnits = buildCanSampleHeightsUnits(sampleCount);

  const frusta: FrustumSegment[] = [];
  let maxRadiusM = 0;

  for (let i = 0; i < heightsUnits.length - 1; i++) {
    const y0u = heightsUnits[i];
    const y1u = heightsUnits[i + 1];
    const r0u = Math.max(0, evaluateCanOuterRadiusUnits(y0u));
    const r1u = Math.max(0, evaluateCanOuterRadiusUnits(y1u));
    const y0 = (y0u - minYUnits) / unitsPerMeter;
    const y1 = (y1u - minYUnits) / unitsPerMeter;
    const r0 = r0u / unitsPerMeter;
    const r1 = r1u / unitsPerMeter;
    maxRadiusM = Math.max(maxRadiusM, r0, r1);
    frusta.push({ y0, y1, r0, r1 });
  }

  // Lid face thin disc sits inside the rolled top rim
  const lidY = (1.345 - minYUnits) / unitsPerMeter;
  const lidRadiusM = CAMPA_CAN_MODEL_SPEC.topRim.majorRadius / unitsPerMeter;
  const lidThicknessM = 0.004;

  // Pull tab oriented box
  const [tx, ty, tz] = CAMPA_CAN_MODEL_SPEC.pullTab.center;
  const [hx, hy, hz] = CAMPA_CAN_MODEL_SPEC.pullTab.halfExtents;
  const pullTabCenter: Vec3 = {
    x: tx / unitsPerMeter,
    y: (ty - minYUnits) / unitsPerMeter,
    z: tz / unitsPerMeter,
  };
  const pullTabHalfExtents: Vec3 = {
    x: hx / unitsPerMeter,
    y: hy / unitsPerMeter,
    z: hz / unitsPerMeter,
  };

  // Real drinking opening beside the pull tab
  const [ox, oy, oz] = CAMPA_CAN_MODEL_SPEC.opening.center;
  const opRx =
    (CAMPA_CAN_MODEL_SPEC.opening.baseRadius * CAMPA_CAN_MODEL_SPEC.opening.scaleX) /
    unitsPerMeter;
  const opRz =
    (CAMPA_CAN_MODEL_SPEC.opening.baseRadius * CAMPA_CAN_MODEL_SPEC.opening.scaleZ) /
    unitsPerMeter;
  const openingCenterM: Vec3 = {
    x: ox / unitsPerMeter,
    y: (oy - minYUnits) / unitsPerMeter,
    z: oz / unitsPerMeter,
  };
  const openingRadiusM = Math.sqrt(opRx * opRz);

  return {
    heightM,
    unitsPerMeter,
    sampleCount: heightsUnits.length,
    frusta,
    maxRadiusM,
    lidY,
    lidRadiusM,
    lidThicknessM,
    pullTabCenter,
    pullTabHalfExtents,
    openingCenterM,
    openingRadiusM,
    restitution: CAMPA_CAN_PHYSICAL_DEFAULTS.restitution,
    friction: CAMPA_CAN_PHYSICAL_DEFAULTS.friction,
  };
}

/** Sample interpolated collider radius r(y) in SI meters at local height y. */
export function sampleColliderRadiusM(collider: CanColliderData, yM: number): number {
  if (yM < 0 || yM > collider.heightM) return -1;
  for (let i = 0; i < collider.frusta.length; i++) {
    const f = collider.frusta[i];
    if (yM >= f.y0 - 1e-9 && yM <= f.y1 + 1e-9) {
      const h = f.y1 - f.y0;
      const t = h > 1e-9 ? Math.max(0, Math.min(1, (yM - f.y0) / h)) : 0;
      return f.r0 + (f.r1 - f.r0) * t;
    }
  }
  return -1;
}

/** Exact point-inside test for the stacked conical frusta + lid disc + pull tab. */
export function isPointInsideCanLocal(collider: CanColliderData, p: Vec3): boolean {
  // Check pull tab oriented box
  const dx = Math.abs(p.x - collider.pullTabCenter.x);
  const dy = Math.abs(p.y - collider.pullTabCenter.y);
  const dz = Math.abs(p.z - collider.pullTabCenter.z);
  if (
    dx <= collider.pullTabHalfExtents.x &&
    dy <= collider.pullTabHalfExtents.y &&
    dz <= collider.pullTabHalfExtents.z
  ) {
    return true;
  }

  // Check recessed lid face thin disc
  const radial = Math.hypot(p.x, p.z);
  if (
    p.y >= collider.lidY - collider.lidThicknessM * 0.5 &&
    p.y <= collider.lidY + collider.lidThicknessM * 0.5 &&
    radial <= collider.lidRadiusM
  ) {
    return true;
  }

  // Check stacked frusta envelope
  if (p.y >= 0 && p.y <= collider.heightM) {
    const r = sampleColliderRadiusM(collider, p.y);
    if (r >= 0 && radial <= r) {
      return true;
    }
  }
  return false;
}

/** Transform a world-space point into can-local space. */
export function worldToCanLocal(world: Vec3, pose: CanPose): Vec3 {
  const dx = world.x - pose.position.x;
  const dy = world.y - pose.position.y;
  const dz = world.z - pose.position.z;

  // Inverse yaw rotation (-yawRad around Y)
  const cosY = Math.cos(-pose.yawRad);
  const sinY = Math.sin(-pose.yawRad);
  let lx = dx * cosY + dz * sinY;
  let lz = -dx * sinY + dz * cosY;
  let ly = dy;

  // Optional inverse pitch (-pitchRad around X)
  if (pose.pitchRad) {
    const cosP = Math.cos(-pose.pitchRad);
    const sinP = Math.sin(-pose.pitchRad);
    const ny = ly * cosP - lz * sinP;
    const nz = ly * sinP + lz * cosP;
    ly = ny;
    lz = nz;
  }

  return { x: lx, y: ly, z: lz };
}

/** Transform a vector/direction from can-local space to world space. */
export function canLocalDirToWorld(dir: Vec3, pose: CanPose): Vec3 {
  let lx = dir.x;
  let ly = dir.y;
  let lz = dir.z;

  if (pose.pitchRad) {
    const cosP = Math.cos(pose.pitchRad);
    const sinP = Math.sin(pose.pitchRad);
    const ny = ly * cosP - lz * sinP;
    const nz = ly * sinP + lz * cosP;
    ly = ny;
    lz = nz;
  }

  const cosY = Math.cos(pose.yawRad);
  const sinY = Math.sin(pose.yawRad);
  return {
    x: lx * cosY + lz * sinY,
    y: ly,
    z: -lx * sinY + lz * cosY,
  };
}

/** Transform a point from can-local space to world space. */
export function canLocalPointToWorld(local: Vec3, pose: CanPose): Vec3 {
  const rot = canLocalDirToWorld(local, pose);
  return {
    x: rot.x + pose.position.x,
    y: rot.y + pose.position.y,
    z: rot.z + pose.position.z,
  };
}

/**
 * Analytic signed distance & contact test of a sphere against the can's stacked conical frusta,
 * lid face thin disc, and pull-tab oriented box in can-local space.
 */
export function collideSphereCanLocal(
  collider: CanColliderData,
  center: Vec3,
  radius: number
): CollisionContact {
  const radial = Math.hypot(center.x, center.z);
  const dirX = radial > 1e-8 ? center.x / radial : 1;
  const dirZ = radial > 1e-8 ? center.z / radial : 0;

  let bestPen = -Infinity;
  let bestNormal: Vec3 = { x: 0, y: 1, z: 0 };
  let bestPart: CollisionContact['part'] = 'none';

  // 1. Check pull-tab oriented box (exact rounded-box SDF)
  const qx = Math.abs(center.x - collider.pullTabCenter.x) - collider.pullTabHalfExtents.x;
  const qy = Math.abs(center.y - collider.pullTabCenter.y) - collider.pullTabHalfExtents.y;
  const qz = Math.abs(center.z - collider.pullTabCenter.z) - collider.pullTabHalfExtents.z;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  const oz = Math.max(qz, 0);
  const boxOutside = Math.hypot(ox, oy, oz);
  const boxInside = Math.min(Math.max(qx, qy, qz), 0);
  const tabSdf = boxOutside + boxInside;
  const tabPen = radius - tabSdf;
  if (tabPen > 0 && tabPen > bestPen) {
    bestPen = tabPen;
    bestPart = 'pullTab';
    if (boxOutside > 1e-8) {
      bestNormal = {
        x: (ox / boxOutside) * (center.x >= collider.pullTabCenter.x ? 1 : -1),
        y: (oy / boxOutside) * (center.y >= collider.pullTabCenter.y ? 1 : -1),
        z: (oz / boxOutside) * (center.z >= collider.pullTabCenter.z ? 1 : -1),
      };
    } else {
      bestNormal = { x: 0, y: 1, z: 0 };
    }
  }

  // 2. Check recessed lid face thin disc (top solid surface)
  const lidTopY = collider.lidY + collider.lidThicknessM * 0.5;
  const lidBottomY = collider.lidY - collider.lidThicknessM * 0.5;
  const lidRadExcess = Math.max(0, radial - collider.lidRadiusM);
  if (center.y >= lidBottomY - radius && center.y <= lidTopY + radius) {
    const dyTop = center.y - lidTopY;
    const dist = Math.hypot(lidRadExcess, Math.max(0, dyTop));
    const pen = radius - dist;
    if (pen > 0 && pen > bestPen && center.y >= lidBottomY) {
      bestPen = pen;
      bestPart = 'lid';
      if (lidRadExcess > 1e-7 && dyTop >= 0) {
        const inv = 1 / Math.hypot(lidRadExcess, dyTop);
        bestNormal = {
          x: dirX * lidRadExcess * inv,
          y: dyTop * inv,
          z: dirZ * lidRadExcess * inv,
        };
      } else {
        // Gentle radial bias so a flower never balances dead-center on the narrow lid
        const bias = radial > 1e-5 ? 0.28 : 0.0;
        const nx = dirX * bias;
        const nz = dirZ * bias;
        const inv = 1 / Math.hypot(nx, 1, nz);
        bestNormal = { x: nx * inv, y: 1 * inv, z: nz * inv };
      }
    }
  }

  // 3. Check stacked conical frusta envelope (find minimum signed distance across frusta)
  let minFrustumDist = Infinity;
  let frustumNormal: Vec3 = { x: dirX, y: 0, z: dirZ };
  let insideEnvelope = false;

  if (center.y >= 0 && center.y <= collider.heightM) {
    const rAtY = sampleColliderRadiusM(collider, center.y);
    if (rAtY >= 0 && radial <= rAtY) {
      insideEnvelope = true;
    }
  }

  for (let i = 0; i < collider.frusta.length; i++) {
    const f = collider.frusta[i];
    const dy = f.y1 - f.y0;
    const dr = f.r1 - f.r0;
    const segLenSq = dr * dr + dy * dy;
    if (segLenSq < 1e-12) continue;

    // Closest point on the 2D meridian line segment (r0,y0) -> (r1,y1)
    const pr = radial - f.r0;
    const py = center.y - f.y0;
    const t = Math.max(0, Math.min(1, (pr * dr + py * dy) / segLenSq));
    const cr = f.r0 + dr * t;
    const cy = f.y0 + dy * t;
    const vr = radial - cr;
    const vy = center.y - cy;
    const d = Math.hypot(vr, vy);

    if (d < minFrustumDist) {
      minFrustumDist = d;
      if (d > 1e-8) {
        const sign = insideEnvelope ? -1 : 1;
        frustumNormal = {
          x: (vr / d) * sign * dirX,
          y: (vy / d) * sign,
          z: (vr / d) * sign * dirZ,
        };
      } else {
        // Outward normal of the segment perpendicular to (dr, dy)
        const segLen = Math.sqrt(segLenSq);
        frustumNormal = {
          x: (dy / segLen) * dirX,
          y: -dr / segLen,
          z: (dy / segLen) * dirZ,
        };
      }
    }
  }

  // Also check top & bottom flat cap distances when inside the radial footprint
  if (insideEnvelope) {
    const distTop = collider.heightM - center.y;
    const distBot = center.y;
    if (distTop < minFrustumDist) {
      minFrustumDist = distTop;
      frustumNormal = { x: 0, y: 1, z: 0 };
    }
    if (distBot < minFrustumDist) {
      minFrustumDist = distBot;
      frustumNormal = { x: 0, y: -1, z: 0 };
    }
  } else {
    // Above the crown rim or below base
    if (center.y > collider.heightM && radial <= collider.lidRadiusM) {
      const dTop = center.y - collider.heightM;
      if (dTop < minFrustumDist) {
        minFrustumDist = dTop;
        frustumNormal = { x: dirX * 0.24, y: 1, z: dirZ * 0.24 };
      }
    } else if (center.y < 0 && radial <= 0.415 / collider.unitsPerMeter) {
      const dBot = -center.y;
      if (dBot < minFrustumDist) {
        minFrustumDist = dBot;
        frustumNormal = { x: 0, y: -1, z: 0 };
      }
    }
  }

  const frustumSdf = insideEnvelope ? -minFrustumDist : minFrustumDist;
  const frustumPen = radius - frustumSdf;
  if (frustumPen > 0 && frustumPen > bestPen) {
    bestPen = frustumPen;
    const nLen = Math.hypot(frustumNormal.x, frustumNormal.y, frustumNormal.z) || 1;
    bestNormal = {
      x: frustumNormal.x / nLen,
      y: frustumNormal.y / nLen,
      z: frustumNormal.z / nLen,
    };
    bestPart = center.y <= 0.008 ? 'base' : center.y >= collider.lidY - 0.004 ? 'lid' : 'frustum';
  }

  if (bestPen <= 0) {
    return { hit: false, normalLocal: { x: 0, y: 1, z: 0 }, penetration: 0, part: 'none' };
  }

  return {
    hit: true,
    normalLocal: bestNormal,
    penetration: bestPen,
    part: bestPart,
  };
}

/**
 * Analytic capsule collision test against the can (tests 3 stations along the capsule axis
 * and returns the deepest contact). Useful for elongated hibiscus blooms & buds with pedicels.
 */
export function collideCapsuleCanLocal(
  collider: CanColliderData,
  pA: Vec3,
  pB: Vec3,
  radius: number
): CollisionContact {
  const c0 = collideSphereCanLocal(collider, pA, radius);
  const mid: Vec3 = {
    x: (pA.x + pB.x) * 0.5,
    y: (pA.y + pB.y) * 0.5,
    z: (pA.z + pB.z) * 0.5,
  };
  const c1 = collideSphereCanLocal(collider, mid, radius);
  const c2 = collideSphereCanLocal(collider, pB, radius);

  let best = c0;
  if (c1.penetration > best.penetration) best = c1;
  if (c2.penetration > best.penetration) best = c2;
  return best;
}

/** Get the real world-space fizz plume origin & opening radius from the can pose. */
export function getFizzPlumeWorldState(collider: CanColliderData, pose: CanPose) {
  const origin = canLocalPointToWorld(collider.openingCenterM, pose);
  const axis = canLocalDirToWorld({ x: 0, y: 1, z: 0 }, pose);
  return {
    origin,
    axis,
    radiusM: collider.openingRadiusM,
  };
}
