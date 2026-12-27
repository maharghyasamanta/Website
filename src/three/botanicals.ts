import type { FlavorId } from '../data/flavors';
import { CAMPA_BOTTLE_MODEL_SPEC, type BottleProfilePoint } from './proceduralModels';

export type BotanicalSpecies = 'cornflower' | 'forgetMeNot';

export interface BottleModelProfileSpec {
  readonly physicalHeightM: number;
  readonly petControlPoints: ReadonlyArray<BottleProfilePoint>;
  readonly labelPoints: ReadonlyArray<BottleProfilePoint>;
  readonly labelEnvelope: {
    readonly minY: number;
    readonly maxY: number;
    readonly maxRadius: number;
  };
  readonly cap: {
    readonly tamperRingCenterY: number;
    readonly tamperRingMajorRadius: number;
    readonly tamperRingTubeRadius: number;
    readonly bodyCenterY: number;
    readonly bodyHeight: number;
    readonly topRadius: number;
    readonly bottomRadius: number;
    readonly topChamferScale: number;
    readonly knurlScaleMax: number;
  };
  readonly mouthTopLocalY: number;
  readonly neckRadiusLocal: number;
}

/**
 * Botanicals exist strictly for the purple-labeled Campa Cola 200ml contour bottle.
 * Every other flavor has zero bodies, zero instanced meshes, and zero simulation cost.
 */
export const BOTANICAL_FLAVORS: readonly FlavorId[] = ['campa'];

export const BOTANICAL_FADE_OUT_SEC = 0.6;
export const BOTANICAL_GPU_DISPOSE_DELAY_SEC = 10.0;
export const BOTANICAL_RESTITUTION = 0.15;
export const BOTANICAL_FRICTION = 0.4;

/**
 * Single Campa Cola botanical species configuration (no per-flavor species map).
 */
export const CAMPA_BOTANICAL_CONFIG = {
  flavorId: 'campa' as FlavorId,
  counts: {
    desktop: { cornflower: 10, forgetMeNot: 24 },
    compact: { cornflower: 4, forgetMeNot: 10 },
  },
  palette: {
    cornflowerPetals: [
      '#5A52E0',
      '#6456E8',
      '#6D58ED',
      '#7A5BF0',
      '#7A3FB0',
      '#8E3FA8',
      '#7446C8',
    ] as const,
    forgetMeNotPetals: [
      '#8EA5F0',
      '#869EEB',
      '#98ADF4',
      '#A4B4F2',
      '#B9A6F0',
      '#AE9CEE',
    ] as const,
    forgetMeNotEye: '#FFE042',
    calyxGreen: '#3F8844',
  },
} as const;

export function isBotanicalFlavor(flavor: FlavorId): boolean {
  return BOTANICAL_FLAVORS.includes(flavor);
}

export interface BotanicalBudget {
  cornflowerCount: number;
  forgetMeNotCount: number;
  totalCount: number;
}

export function resolveBotanicalBudget(options: {
  flavor: FlavorId;
  botanicalsEnabled: boolean;
  reduceEffects: boolean;
  isCompactOrLowQuality: boolean;
  inEligibleView: boolean;
}): BotanicalBudget {
  if (
    !options.inEligibleView ||
    !options.botanicalsEnabled ||
    options.reduceEffects ||
    !isBotanicalFlavor(options.flavor)
  ) {
    return { cornflowerCount: 0, forgetMeNotCount: 0, totalCount: 0 };
  }
  const counts = options.isCompactOrLowQuality
    ? CAMPA_BOTANICAL_CONFIG.counts.compact
    : CAMPA_BOTANICAL_CONFIG.counts.desktop;
  return {
    cornflowerCount: counts.cornflower,
    forgetMeNotCount: counts.forgetMeNot,
    totalCount: counts.cornflower + counts.forgetMeNot,
  };
}

export interface BottleFrustumSegment {
  y0: number;
  y1: number;
  r0: number;
  r1: number;
}

export interface BottleColliderSpec {
  frustums: readonly BottleFrustumSegment[];
  minY: number;
  maxY: number;
  modelHeight: number;
  physicalHeightM: number;
  sceneUnitsPerMeter: number;
  plumeOriginLocal: { x: number; y: number; z: number };
  jetRadiusLocal: number;
  updraftAxisLocalX: number;
  updraftAxisLocalZ: number;
  baseLocalY: number;
}

export interface BottleSdfSample {
  sdf: number;
  inside: boolean;
  normalX: number;
  normalY: number;
  normalZ: number;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface QuatLike {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface BottleWorldPose {
  position: Vec3Like;
  quaternion: QuatLike;
  scale: number;
  turntableCenter: Vec3Like;
}

function sampleAscendingProfileRadius(
  points: ReadonlyArray<BottleProfilePoint>,
  y: number
): number {
  if (points.length === 0) return 0;
  // Build outer radial envelope ignoring recessed center-axis dimple points (r === 0) except endpoints
  const outer = points.filter((pt, idx) => pt.r > 0 || (idx > 0 && idx < points.length - 1));
  if (outer.length === 0) return 0;

  let minPointY = Infinity;
  let minPointIdx = 0;
  for (let i = 0; i < outer.length; i++) {
    if (outer[i].y < minPointY) {
      minPointY = outer[i].y;
      minPointIdx = i;
    }
  }
  const ascending = outer.slice(minPointIdx);
  if (y <= ascending[0].y) return ascending[0].r;
  const last = ascending[ascending.length - 1];
  if (y >= last.y) return last.r;

  for (let i = 0; i < ascending.length - 1; i++) {
    const a = ascending[i];
    const b = ascending[i + 1];
    if (y >= a.y && y <= b.y) {
      const span = b.y - a.y;
      const t = span > 1e-6 ? (y - a.y) / span : 0;
      return a.r + (b.r - a.r) * Math.max(0, Math.min(1, t));
    }
  }
  return last.r;
}

function sampleBottleOuterRadiusAtY(spec: BottleModelProfileSpec, y: number): number {
  let r = sampleAscendingProfileRadius(spec.petControlPoints, y);

  // Label sleeve outer envelope
  if (y >= spec.labelEnvelope.minY && y <= spec.labelEnvelope.maxY) {
    const labelR = sampleAscendingProfileRadius(spec.labelPoints, y);
    if (labelR > r) r = labelR;
  }

  // Tamper-evident collar ring
  const ringMinY = spec.cap.tamperRingCenterY - spec.cap.tamperRingTubeRadius;
  const ringMaxY = spec.cap.tamperRingCenterY + spec.cap.tamperRingTubeRadius;
  if (y >= ringMinY && y <= ringMaxY) {
    const dy = (y - spec.cap.tamperRingCenterY) / Math.max(1e-5, spec.cap.tamperRingTubeRadius);
    const ringOuterR =
      spec.cap.tamperRingMajorRadius +
      spec.cap.tamperRingTubeRadius * Math.sqrt(Math.max(0, 1 - dy * dy));
    if (ringOuterR > r) r = ringOuterR;
  }

  // Ribbed screw cap envelope (including knurl & top chamfer)
  const capHalfH = spec.cap.bodyHeight * 0.5;
  const capMinY = spec.cap.bodyCenterY - capHalfH;
  const capMaxY = spec.cap.bodyCenterY + capHalfH;
  if (y >= capMinY && y <= capMaxY) {
    const t = Math.max(0, Math.min(1, (y - capMinY) / Math.max(1e-5, spec.cap.bodyHeight)));
    const localY = y - spec.cap.bodyCenterY;
    const baseCapR = spec.cap.bottomRadius + (spec.cap.topRadius - spec.cap.bottomRadius) * t;
    const chamfer = localY > capHalfH * 0.78 ? spec.cap.topChamferScale : 1;
    const capOuterR = baseCapR * spec.cap.knurlScaleMax * chamfer;
    if (capOuterR > r) r = capOuterR;
  }

  return r;
}

/**
 * Derives 10 stacked conical frustum segments and dynamic metrics directly from the bottle profile spec.
 */
export function extractBottleColliderSpec(
  modelSpec: BottleModelProfileSpec = CAMPA_BOTTLE_MODEL_SPEC
): BottleColliderSpec {
  const petYs = modelSpec.petControlPoints.map((p) => p.y);
  const minY = Math.min(...petYs);
  const capTopY = modelSpec.cap.bodyCenterY + modelSpec.cap.bodyHeight * 0.5;
  const maxY = Math.max(...petYs, capTopY);
  const modelHeight = Math.max(1e-4, maxY - minY);
  const sceneUnitsPerMeter = modelHeight / Math.max(1e-4, modelSpec.physicalHeightM);

  // Build 11 ordered boundary heights (10 frustum segments) directly anchored to contour features
  const span = modelHeight;
  const ringBottomY = modelSpec.cap.tamperRingCenterY - modelSpec.cap.tamperRingTubeRadius;
  const ringTopY = modelSpec.cap.tamperRingCenterY + modelSpec.cap.tamperRingTubeRadius;
  const shoulderMidY =
    modelSpec.labelEnvelope.maxY +
    (ringBottomY - modelSpec.labelEnvelope.maxY) * 0.36;
  const shoulderUpperY =
    modelSpec.labelEnvelope.maxY +
    (ringBottomY - modelSpec.labelEnvelope.maxY) * 0.68;

  const rawBreaks = [
    minY,
    minY + span * 0.104, // base foot transition
    minY + span * 0.253, // pinched waist trough
    modelSpec.labelEnvelope.minY, // bottom of label wrap
    modelSpec.labelEnvelope.maxY, // top of label wrap
    shoulderMidY, // upper shoulder flare
    shoulderUpperY, // neck taper
    ringBottomY, // tamper ring bottom
    ringTopY, // tamper ring top
    modelSpec.cap.bodyCenterY + modelSpec.cap.bodyHeight * 0.32, // cap chamfer start
    maxY, // cap top
  ];

  // Ensure strict monotonicity even for arbitrary synthetic specs
  const breaks: number[] = [minY];
  for (let i = 1; i < rawBreaks.length - 1; i++) {
    const prev = breaks[breaks.length - 1];
    const remaining = rawBreaks.length - 1 - i;
    const minAllowed = prev + span * 0.008;
    const maxAllowed = maxY - remaining * span * 0.008;
    breaks.push(Math.max(minAllowed, Math.min(maxAllowed, rawBreaks[i])));
  }
  breaks.push(maxY);

  const frustums: BottleFrustumSegment[] = [];
  for (let i = 0; i < breaks.length - 1; i++) {
    const y0 = breaks[i];
    const y1 = breaks[i + 1];
    frustums.push({
      y0,
      y1,
      r0: sampleBottleOuterRadiusAtY(modelSpec, y0),
      r1: sampleBottleOuterRadiusAtY(modelSpec, y1),
    });
  }

  return {
    frustums,
    minY,
    maxY,
    modelHeight,
    physicalHeightM: modelSpec.physicalHeightM,
    sceneUnitsPerMeter,
    plumeOriginLocal: { x: 0, y: modelSpec.mouthTopLocalY, z: 0 },
    jetRadiusLocal: modelSpec.neckRadiusLocal * 2,
    updraftAxisLocalX: 0,
    updraftAxisLocalZ: 0,
    baseLocalY: minY,
  };
}

function closestPointOnSegment2D(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { cx: number; cy: number; distSq: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-12) {
    const dx = px - ax;
    const dy = py - ay;
    return { cx: ax, cy: ay, distSq: dx * dx + dy * dy };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  return { cx, cy, distSq: dx * dx + dy * dy };
}

export function evaluateColliderProfileRadiusAtY(
  frustums: readonly BottleFrustumSegment[],
  y: number
): number {
  const first = frustums[0];
  const last = frustums[frustums.length - 1];
  if (y <= first.y0) return first.r0;
  if (y >= last.y1) return last.r1;
  for (let i = 0; i < frustums.length; i++) {
    const f = frustums[i];
    if (y >= f.y0 && y <= f.y1) {
      const span = f.y1 - f.y0;
      const t = span > 1e-7 ? (y - f.y0) / span : 0;
      return f.r0 + (f.r1 - f.r0) * Math.max(0, Math.min(1, t));
    }
  }
  return last.r1;
}

/**
 * Seam-free exact analytical SDF for the stacked conical frustum revolution silhouette.
 * Evaluates closest distance in the (rho, y) meridian plane against the closed outer wall,
 * top cap, and bottom base, eliminating false interior zero-planes between adjacent frustums.
 */
export function evaluateBottleSdfLocal(
  spec: BottleColliderSpec,
  px: number,
  py: number,
  pz: number
): BottleSdfSample {
  const rho = Math.hypot(px, pz);
  const frustums = spec.frustums;
  const first = frustums[0];
  const last = frustums[frustums.length - 1];

  const inside =
    py > spec.minY &&
    py < spec.maxY &&
    rho < evaluateColliderProfileRadiusAtY(frustums, py);

  let bestDistSq = Infinity;
  let bestCx = 0;
  let bestCy = spec.minY;

  const checkSeg = (ax: number, ay: number, bx: number, by: number) => {
    const hit = closestPointOnSegment2D(rho, py, ax, ay, bx, by);
    if (hit.distSq < bestDistSq) {
      bestDistSq = hit.distSq;
      bestCx = hit.cx;
      bestCy = hit.cy;
    }
  };

  // Bottom cap
  checkSeg(0, first.y0, first.r0, first.y0);

  // Outer conical walls + any radial step ledges
  for (let i = 0; i < frustums.length; i++) {
    const seg = frustums[i];
    checkSeg(seg.r0, seg.y0, seg.r1, seg.y1);
    if (i < frustums.length - 1) {
      const next = frustums[i + 1];
      if (Math.abs(seg.r1 - next.r0) > 1e-6) {
        checkSeg(seg.r1, seg.y1, next.r0, next.y0);
      }
    }
  }

  // Top cap
  checkSeg(last.r1, last.y1, 0, last.y1);

  const dist = Math.sqrt(bestDistSq);
  const sdf = inside ? -dist : dist;

  // Compute outward surface normal in bottle local space
  const dRho = inside ? bestCx - rho : rho - bestCx;
  const dY = inside ? bestCy - py : py - bestCy;
  const normLen = Math.hypot(dRho, dY);

  let nRho = 0;
  let nY = 1;
  if (normLen > 1e-7) {
    nRho = dRho / normLen;
    nY = dY / normLen;
  } else if (py >= last.y1 - 1e-4) {
    nRho = 0;
    nY = 1;
  } else if (py <= first.y0 + 1e-4) {
    nRho = 0;
    nY = -1;
  } else {
    nRho = 1;
    nY = 0;
  }

  const radDirX = rho > 1e-7 ? px / rho : 1;
  const radDirZ = rho > 1e-7 ? pz / rho : 0;

  return {
    sdf,
    inside,
    normalX: nRho * radDirX,
    normalY: nY,
    normalZ: nRho * radDirZ,
  };
}

function rotateVecByQuat(v: Vec3Like, q: QuatLike, out: Vec3Like): void {
  const ix = q.w * v.x + q.y * v.z - q.z * v.y;
  const iy = q.w * v.y + q.z * v.x - q.x * v.z;
  const iz = q.w * v.z + q.x * v.y - q.y * v.x;
  const iw = -q.x * v.x - q.y * v.y - q.z * v.z;
  out.x = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y;
  out.y = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z;
  out.z = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x;
}

function rotateVecByInvQuat(v: Vec3Like, q: QuatLike, out: Vec3Like): void {
  // Inverse of unit quaternion is (-x, -y, -z, w)
  const qx = -q.x;
  const qy = -q.y;
  const qz = -q.z;
  const qw = q.w;
  const ix = qw * v.x + qy * v.z - qz * v.y;
  const iy = qw * v.y + qz * v.x - qx * v.z;
  const iz = qw * v.z + qx * v.y - qy * v.x;
  const iw = -qx * v.x - qy * v.y - qz * v.z;
  out.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
  out.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
  out.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
}

const _tmpDiff: Vec3Like = { x: 0, y: 0, z: 0 };
const _tmpLocal: Vec3Like = { x: 0, y: 0, z: 0 };
const _tmpLocalN: Vec3Like = { x: 0, y: 0, z: 0 };
const _tmpWorldN: Vec3Like = { x: 0, y: 0, z: 0 };

/**
 * Resolves sphere-vs-bottle analytical SDF collision in world space.
 * Restitution 0.15, Coulomb tangential friction 0.4.
 */
export function resolveBottleSphereCollision(
  spec: BottleColliderSpec,
  pose: BottleWorldPose,
  pos: Vec3Like,
  vel: Vec3Like,
  flowerRadiusWorld: number,
  restitution: number = BOTANICAL_RESTITUTION,
  friction: number = BOTANICAL_FRICTION
): boolean {
  const safeScale = Math.max(1e-4, pose.scale);
  _tmpDiff.x = (pos.x - pose.position.x) / safeScale;
  _tmpDiff.y = (pos.y - pose.position.y) / safeScale;
  _tmpDiff.z = (pos.z - pose.position.z) / safeScale;

  rotateVecByInvQuat(_tmpDiff, pose.quaternion, _tmpLocal);

  const rLocal = flowerRadiusWorld / safeScale;
  const hit = evaluateBottleSdfLocal(spec, _tmpLocal.x, _tmpLocal.y, _tmpLocal.z);

  if (hit.sdf >= rLocal) {
    return false;
  }

  const pushLocal = rLocal - hit.sdf + 1e-4;
  _tmpLocal.x += hit.normalX * pushLocal;
  _tmpLocal.y += hit.normalY * pushLocal;
  _tmpLocal.z += hit.normalZ * pushLocal;

  rotateVecByQuat(_tmpLocal, pose.quaternion, _tmpDiff);
  pos.x = pose.position.x + _tmpDiff.x * safeScale;
  pos.y = pose.position.y + _tmpDiff.y * safeScale;
  pos.z = pose.position.z + _tmpDiff.z * safeScale;

  _tmpLocalN.x = hit.normalX;
  _tmpLocalN.y = hit.normalY;
  _tmpLocalN.z = hit.normalZ;
  rotateVecByQuat(_tmpLocalN, pose.quaternion, _tmpWorldN);
  const nLen = Math.hypot(_tmpWorldN.x, _tmpWorldN.y, _tmpWorldN.z) || 1;
  const nx = _tmpWorldN.x / nLen;
  const ny = _tmpWorldN.y / nLen;
  const nz = _tmpWorldN.z / nLen;

  const vn = vel.x * nx + vel.y * ny + vel.z * nz;
  if (vn < 0) {
    const tx = vel.x - vn * nx;
    const ty = vel.y - vn * ny;
    const tz = vel.z - vn * nz;
    const tMag = Math.hypot(tx, ty, tz);

    const newVn = -restitution * vn;
    const normalImpulse = (1 + restitution) * -vn;
    let tScale = 1;
    if (tMag > 1e-7) {
      const frictionLoss = Math.min(tMag, friction * normalImpulse);
      tScale = Math.max(0, 1 - frictionLoss / tMag);
    }

    vel.x = newVn * nx + tx * tScale;
    vel.y = newVn * ny + ty * tScale;
    vel.z = newVn * nz + tz * tScale;
  }

  return true;
}

export interface BotanicalBody {
  index: number;
  species: BotanicalSpecies;
  colorHex: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  angVelX: number;
  angVelY: number;
  angVelZ: number;
  radius: number;
  visualScale: number;
  age: number;
  life: number;
  flutterPhase: number;
  dragCoeff: number;
}

export interface BotanicalAirflowPoints {
  plumeOriginWorld: Vec3Like;
  plumeAxisWorld: Vec3Like;
  jetRadiusWorld: number;
  updraftOriginWorld: Vec3Like;
  updraftRadiusWorld: number;
}

/**
 * Computes world-space plume source (bottle mouth) and updraft fan (turntable seat center)
 * strictly from the derived BottleColliderSpec + live bottle pose.
 */
export function computeAirflowWorldPoints(
  spec: BottleColliderSpec,
  pose: BottleWorldPose
): BotanicalAirflowPoints {
  const safeScale = Math.max(1e-4, pose.scale);
  const localAxis: Vec3Like = { x: 0, y: 1, z: 0 };
  const worldAxis: Vec3Like = { x: 0, y: 1, z: 0 };
  rotateVecByQuat(localAxis, pose.quaternion, worldAxis);

  const localMouth: Vec3Like = {
    x: spec.plumeOriginLocal.x,
    y: spec.plumeOriginLocal.y,
    z: spec.plumeOriginLocal.z,
  };
  const rotatedMouth: Vec3Like = { x: 0, y: 0, z: 0 };
  rotateVecByQuat(localMouth, pose.quaternion, rotatedMouth);

  const baseWorldY = pose.position.y + spec.baseLocalY * safeScale;
  const jetRadiusWorld = spec.jetRadiusLocal * safeScale;

  return {
    plumeOriginWorld: {
      x: pose.position.x + rotatedMouth.x * safeScale,
      y: pose.position.y + rotatedMouth.y * safeScale,
      z: pose.position.z + rotatedMouth.z * safeScale,
    },
    plumeAxisWorld: worldAxis,
    jetRadiusWorld,
    updraftOriginWorld: {
      x: pose.turntableCenter.x,
      y: Math.min(pose.turntableCenter.y, baseWorldY) - spec.modelHeight * 0.04 * safeScale,
      z: pose.turntableCenter.z,
    },
    updraftRadiusWorld: Math.max(jetRadiusWorld * 2.2, spec.modelHeight * 0.48 * safeScale),
  };
}

export type BotanicalLifecyclePhase =
  | 'unallocated'
  | 'active'
  | 'fading_out'
  | 'idle_waiting_disposal';

export interface BotanicalResourceAdapter<THandle> {
  allocate: (maxCornflowers: number, maxForgetMeNots: number) => THandle;
  dispose: (handle: THandle) => void;
}

export interface BotanicalStepContext {
  flavor: FlavorId;
  botanicalsEnabled: boolean;
  reduceEffects: boolean;
  isCompactOrLowQuality: boolean;
  inEligibleView: boolean;
  pose: BottleWorldPose;
}

const DEFAULT_POSE: BottleWorldPose = {
  position: { x: 0, y: 0, z: 0 },
  quaternion: { x: 0, y: 0, z: 0, w: 1 },
  scale: 0.68,
  turntableCenter: { x: 0, y: -1.16, z: 0 },
};

/**
 * Headless botanical simulation & GPU lifecycle state machine.
 * - Lazy allocation: never allocates until Campa Cola becomes active in an eligible view.
 * - Zero cost for non-Campa items (0 bodies, 0 meshes, 0 simulation).
 * - Smooth 0.6s outward-gust fade on leaving Campa Cola, followed by 10s idle GPU disposal.
 */
export class BotanicalSystemController<THandle> {
  readonly colliderSpec: BottleColliderSpec;
  readonly adapter: BotanicalResourceAdapter<THandle>;

  phase: BotanicalLifecyclePhase = 'unallocated';
  handle: THandle | null = null;
  bodies: BotanicalBody[] = [];
  fadeAlpha: number = 0;
  fadeElapsedSec: number = 0;
  idleElapsedSec: number = 0;
  allocationsCount: number = 0;
  disposalsCount: number = 0;

  private rngState: number;
  private burstGeneration: number = 0;
  private prevWasActive: boolean = false;
  private maxDesktopCornflowers = CAMPA_BOTANICAL_CONFIG.counts.desktop.cornflower;
  private maxDesktopForgetMeNots = CAMPA_BOTANICAL_CONFIG.counts.desktop.forgetMeNot;
  private lastAirflow: BotanicalAirflowPoints;

  constructor(
    adapter: BotanicalResourceAdapter<THandle>,
    modelSpec: BottleModelProfileSpec = CAMPA_BOTTLE_MODEL_SPEC,
    seed: number = 42917
  ) {
    this.adapter = adapter;
    this.colliderSpec = extractBottleColliderSpec(modelSpec);
    this.rngState = seed >>> 0;
    this.lastAirflow = computeAirflowWorldPoints(this.colliderSpec, DEFAULT_POSE);
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  get activeBodyCount(): number {
    if (this.phase !== 'active' && this.phase !== 'fading_out') return 0;
    return this.bodies.length;
  }

  get gpuMeshAllocated(): boolean {
    return this.handle !== null;
  }

  get airflow(): BotanicalAirflowPoints {
    return this.lastAirflow;
  }

  get needsAnimationTick(): boolean {
    return this.phase === 'active' || this.phase === 'fading_out';
  }

  private ensureAllocated(): void {
    if (this.handle !== null) return;
    this.handle = this.adapter.allocate(
      this.maxDesktopCornflowers,
      this.maxDesktopForgetMeNots
    );
    this.allocationsCount += 1;
  }

  private releaseGpu(): void {
    if (this.handle === null) return;
    this.adapter.dispose(this.handle);
    this.handle = null;
    this.disposalsCount += 1;
    this.bodies = [];
    this.fadeAlpha = 0;
    this.phase = 'unallocated';
  }

  private createBody(
    index: number,
    species: BotanicalSpecies,
    pose: BottleWorldPose,
    airflow: BotanicalAirflowPoints,
    staggerFraction: number
  ): BotanicalBody {
    const safeScale = Math.max(1e-4, pose.scale);
    const metersToWorld = this.colliderSpec.sceneUnitsPerMeter * safeScale;
    const isCorn = species === 'cornflower';

    // Physical flower sizing relative to 0.20m bottle height so cornflowers & forget-me-nots read crisply
    const radius = isCorn
      ? (0.0115 + this.rand() * 0.0035) * metersToWorld
      : (0.01 + this.rand() * 0.0032) * metersToWorld;
    const visualScale = (radius / (0.0082 * this.colliderSpec.sceneUnitsPerMeter));

    const palette = isCorn
      ? CAMPA_BOTANICAL_CONFIG.palette.cornflowerPetals
      : CAMPA_BOTANICAL_CONFIG.palette.forgetMeNotPetals;
    const colorHex = palette[index % palette.length];

    const body: BotanicalBody = {
      index,
      species,
      colorHex,
      x: airflow.plumeOriginWorld.x,
      y: airflow.plumeOriginWorld.y,
      z: airflow.plumeOriginWorld.z,
      vx: 0,
      vy: 0,
      vz: 0,
      rotX: this.rand() * Math.PI * 2,
      rotY: this.rand() * Math.PI * 2,
      rotZ: this.rand() * Math.PI * 2,
      angVelX: (this.rand() - 0.5) * 3.0,
      angVelY: (this.rand() - 0.5) * 3.4,
      angVelZ: (this.rand() - 0.5) * 3.0,
      radius,
      visualScale,
      age: 0,
      life: 2.8 + this.rand() * 2.2,
      flutterPhase: this.rand() * Math.PI * 2,
      dragCoeff: isCorn ? 2.15 : 2.65,
    };

    this.respawnFromMouth(body, pose, airflow, staggerFraction);
    return body;
  }

  private respawnFromMouth(
    body: BotanicalBody,
    pose: BottleWorldPose,
    airflow: BotanicalAirflowPoints,
    staggerFraction: number = 0
  ): void {
    const safeScale = Math.max(1e-4, pose.scale);
    const metersToWorld = this.colliderSpec.sceneUnitsPerMeter * safeScale;
    const theta = this.rand() * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    // Spawn on/above bottle mouth rim or distributed along the rising-and-cascading fountain envelope
    const ringClearR = Math.max(
      this.colliderSpec.jetRadiusLocal * 0.68,
      evaluateColliderProfileRadiusAtY(
        this.colliderSpec.frustums,
        this.colliderSpec.plumeOriginLocal.y
      ) +
        body.radius / safeScale +
        0.04
    );

    const cascadeArc = staggerFraction > 0.16;
    const localR = cascadeArc
      ? ringClearR + 0.16 + Math.sqrt(this.rand()) * (this.colliderSpec.modelHeight * 0.44)
      : ringClearR + this.rand() * (this.colliderSpec.jetRadiusLocal * 0.55);
    const localY = cascadeArc
      ? this.colliderSpec.minY +
        this.colliderSpec.modelHeight * (0.14 + this.rand() * 0.86)
      : this.colliderSpec.maxY + body.radius / safeScale + 0.03 + this.rand() * 0.24;

    const localPos: Vec3Like = {
      x: cos * localR,
      y: localY,
      z: sin * localR,
    };
    const worldOffset: Vec3Like = { x: 0, y: 0, z: 0 };
    rotateVecByQuat(localPos, pose.quaternion, worldOffset);

    body.x = pose.position.x + worldOffset.x * safeScale;
    body.y = pose.position.y + worldOffset.y * safeScale;
    body.z = pose.position.z + worldOffset.z * safeScale;

    // Mouth plume launch velocity: brisk upward+outward fountain & swirling orbital drift
    const speedUp = cascadeArc
      ? (-0.01 + this.rand() * 0.085) * metersToWorld
      : (0.115 + this.rand() * 0.115) * metersToWorld;
    const speedOut = (0.065 + this.rand() * 0.085) * metersToWorld;
    const swirl = (this.rand() > 0.5 ? 1 : -1) * (0.055 + this.rand() * 0.055) * metersToWorld;

    const localVel: Vec3Like = {
      x: cos * speedOut - sin * swirl,
      y: speedUp,
      z: sin * speedOut + cos * swirl,
    };
    const worldVel: Vec3Like = { x: 0, y: 0, z: 0 };
    rotateVecByQuat(localVel, pose.quaternion, worldVel);

    body.vx = worldVel.x;
    body.vy = worldVel.y;
    body.vz = worldVel.z;
    body.age = staggerFraction * body.life * 0.55;
    body.life = 3.2 + this.rand() * 2.4;

    // Ensure non-penetration on frame 0
    resolveBottleSphereCollision(
      this.colliderSpec,
      pose,
      body,
      { x: body.vx, y: body.vy, z: body.vz },
      body.radius
    );
    void airflow;
  }

  private spawnMouthBurst(budget: BotanicalBudget, pose: BottleWorldPose): void {
    this.burstGeneration += 1;
    const airflow = computeAirflowWorldPoints(this.colliderSpec, pose);
    this.lastAirflow = airflow;

    const nextBodies: BotanicalBody[] = [];
    const total = budget.totalCount;
    let idx = 0;

    for (let i = 0; i < budget.cornflowerCount; i++) {
      nextBodies.push(
        this.createBody(idx, 'cornflower', pose, airflow, (idx / Math.max(1, total)) * 0.85)
      );
      idx += 1;
    }
    for (let i = 0; i < budget.forgetMeNotCount; i++) {
      nextBodies.push(
        this.createBody(idx, 'forgetMeNot', pose, airflow, (idx / Math.max(1, total)) * 0.85)
      );
      idx += 1;
    }

    this.bodies = nextBodies;
  }

  /**
   * Advances simulation & GPU allocation/disposal lifecycle by dt seconds.
   */
  step(dt: number, ctx: BotanicalStepContext): void {
    const clampedDt = Math.max(0, Math.min(0.1, dt));
    const budget = resolveBotanicalBudget(ctx);
    const shouldBeActive = budget.totalCount > 0;
    this.lastAirflow = computeAirflowWorldPoints(this.colliderSpec, ctx.pose);

    if (shouldBeActive) {
      this.idleElapsedSec = 0;
      if (!this.prevWasActive || this.phase !== 'active') {
        this.ensureAllocated();
        this.phase = 'active';
        this.fadeAlpha = 1;
        this.fadeElapsedSec = 0;
        this.spawnMouthBurst(budget, ctx.pose);
      } else if (this.bodies.length !== budget.totalCount) {
        this.spawnMouthBurst(budget, ctx.pose);
      }
      this.prevWasActive = true;
    } else {
      if (this.prevWasActive || this.phase === 'active') {
        this.prevWasActive = false;
        if (ctx.reduceEffects) {
          // Zero bodies immediately under Reduce Effects, then release GPU after 10s idle
          this.bodies = [];
          this.fadeAlpha = 0;
          this.phase = this.handle ? 'idle_waiting_disposal' : 'unallocated';
          this.idleElapsedSec = 0;
        } else if (this.handle && this.bodies.length > 0) {
          this.phase = 'fading_out';
          this.fadeElapsedSec = 0;
          this.fadeAlpha = 1;
          // Apply initial short outward radial gust impulse when leaving Campa Cola
          const cx = ctx.pose.position.x;
          const cz = ctx.pose.position.z;
          const gustStrength = 0.22 * this.colliderSpec.sceneUnitsPerMeter * ctx.pose.scale;
          for (let i = 0; i < this.bodies.length; i++) {
            const b = this.bodies[i];
            const dx = b.x - cx;
            const dz = b.z - cz;
            const d = Math.hypot(dx, dz) || 1;
            const inv = 1 / d;
            b.vx += dx * inv * gustStrength;
            b.vz += dz * inv * gustStrength;
            b.vy += 0.03 * this.colliderSpec.sceneUnitsPerMeter * ctx.pose.scale;
          }
        } else {
          this.phase = this.handle ? 'idle_waiting_disposal' : 'unallocated';
          this.idleElapsedSec = 0;
        }
      }
    }

    if (this.phase === 'fading_out') {
      this.fadeElapsedSec += clampedDt;
      const t = Math.min(1, this.fadeElapsedSec / BOTANICAL_FADE_OUT_SEC);
      this.fadeAlpha = 1 - t;
      this.stepBodies(clampedDt, ctx.pose, this.lastAirflow, true);
      if (this.fadeElapsedSec >= BOTANICAL_FADE_OUT_SEC) {
        this.fadeAlpha = 0;
        this.bodies = [];
        this.phase = this.handle ? 'idle_waiting_disposal' : 'unallocated';
        this.idleElapsedSec = 0;
      }
      return;
    }

    if (this.phase === 'idle_waiting_disposal') {
      this.idleElapsedSec += clampedDt;
      if (this.idleElapsedSec >= BOTANICAL_GPU_DISPOSE_DELAY_SEC) {
        this.releaseGpu();
      }
      return;
    }

    if (this.phase === 'active') {
      this.stepBodies(clampedDt, ctx.pose, this.lastAirflow, false);
    }
  }

  /**
   * Advances the 10s inactivity disposal clock independently (e.g. background timeout when static WebGL sleeps).
   */
  advanceIdleClock(elapsedSec: number): boolean {
    if (this.phase !== 'idle_waiting_disposal') return false;
    this.idleElapsedSec += Math.max(0, elapsedSec);
    if (this.idleElapsedSec >= BOTANICAL_GPU_DISPOSE_DELAY_SEC) {
      this.releaseGpu();
      return true;
    }
    return false;
  }

  disposeImmediately(): void {
    this.prevWasActive = false;
    this.releaseGpu();
  }

  private stepBodies(
    dt: number,
    pose: BottleWorldPose,
    airflow: BotanicalAirflowPoints,
    outwardGustActive: boolean
  ): void {
    if (dt <= 0 || this.bodies.length === 0) return;

    const subSteps = dt > 0.03 ? 2 : 1;
    const h = dt / subSteps;
    const safeScale = Math.max(1e-4, pose.scale);
    const metersToWorld = this.colliderSpec.sceneUnitsPerMeter * safeScale;
    const gravity = -0.155 * metersToWorld;
    const updraftX = airflow.updraftOriginWorld.x;
    const updraftZ = airflow.updraftOriginWorld.z;
    const maxRadius = airflow.updraftRadiusWorld * 1.45;
    const floorY = pose.turntableCenter.y + 0.015;

    for (let step = 0; step < subSteps; step++) {
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        b.age += h;

        if (!outwardGustActive && (b.age >= b.life || b.y < floorY - 0.15)) {
          this.respawnFromMouth(b, pose, airflow, 0);
          continue;
        }

        const rx = b.x - updraftX;
        const rz = b.z - updraftZ;
        const radialDist = Math.hypot(rx, rz);

        // Mouth jet cone directly above bottle mouth + updraft column centered under turntable seat
        const dyMouth = b.y - airflow.plumeOriginWorld.y;
        const inMouthPlume =
          dyMouth >= -0.05 && dyMouth < 0.12 * metersToWorld && radialDist < airflow.jetRadiusWorld * 2.1;

        let fx = 0;
        let fy = gravity;
        let fz = 0;

        if (outwardGustActive) {
          const inv = 1 / Math.max(0.02, radialDist);
          const gustAccel = 0.28 * metersToWorld;
          fx += rx * inv * gustAccel;
          fz += rz * inv * gustAccel;
          fy += 0.045 * metersToWorld;
        } else {
          // Updraft column centered under turntable seat keeps lower/mid flowers circulating gently
          const updraftFalloff = Math.exp(
            -(radialDist * radialDist) / (2 * Math.max(0.05, airflow.updraftRadiusWorld * 0.8) ** 2)
          );
          const targetCeiling = pose.position.y + this.colliderSpec.maxY * safeScale * 0.72;
          const heightFade =
            b.y < targetCeiling
              ? 1
              : Math.max(0, 1 - (b.y - targetCeiling) / (0.08 * metersToWorld));
          fy += 0.155 * metersToWorld * updraftFalloff * heightFade;

          if (inMouthPlume) {
            const jetFalloff = 1 - Math.max(0, dyMouth) / (0.12 * metersToWorld);
            fy += 0.145 * metersToWorld * jetFalloff;
          }

          // Gentle toroidal vortex swirl + aerodynamic flutter + radial containment
          const invR = 1 / Math.max(0.05, radialDist);
          const swirlAccel = 0.088 * metersToWorld * Math.min(1, radialDist / (0.04 * metersToWorld));
          fx += -rz * invR * swirlAccel;
          fz += rx * invR * swirlAccel;

          const bottleClearBand = this.colliderSpec.modelHeight * 0.34 * safeScale;
          if (radialDist > maxRadius) {
            const pull = (radialDist - maxRadius) * 2.1;
            fx -= rx * invR * pull;
            fz -= rz * invR * pull;
          } else if (radialDist < bottleClearBand && b.y < airflow.plumeOriginWorld.y) {
            // Subtle outward aerodynamic cushion around the bottle waist/label so flowers showcase against dark cola & purple glow
            const push = (1 - radialDist / Math.max(0.05, bottleClearBand)) * 0.065 * metersToWorld;
            fx += rx * invR * push;
            fz += rz * invR * push;
          } else if (radialDist > airflow.jetRadiusWorld * 0.5 && b.y < airflow.plumeOriginWorld.y) {
            const lowBand = Math.max(0, 1 - Math.max(0, b.y - floorY) / (0.09 * metersToWorld));
            fx -= rx * invR * 0.042 * metersToWorld * lowBand;
            fz -= rz * invR * 0.042 * metersToWorld * lowBand;
          }

          // Leaf-like lateral aerodynamic flutter
          const flutterT = b.age * 4.8 + b.flutterPhase;
          fx += Math.cos(flutterT) * 0.032 * metersToWorld;
          fz += Math.sin(flutterT * 0.87) * 0.032 * metersToWorld;
        }

        // Exponential aerodynamic air drag
        const drag = Math.exp(-b.dragCoeff * h);
        b.vx = (b.vx + fx * h) * drag;
        b.vy = (b.vy + fy * h) * drag;
        b.vz = (b.vz + fz * h) * drag;

        b.x += b.vx * h;
        b.y += b.vy * h;
        b.z += b.vz * h;

        b.rotX += b.angVelX * h;
        b.rotY += b.angVelY * h;
        b.rotZ += b.angVelZ * h;

        // Stacked conical frustum bottle SDF collision
        const velTmp = { x: b.vx, y: b.vy, z: b.vz };
        const posTmp = { x: b.x, y: b.y, z: b.z };
        if (resolveBottleSphereCollision(this.colliderSpec, pose, posTmp, velTmp, b.radius)) {
          b.x = posTmp.x;
          b.y = posTmp.y;
          b.z = posTmp.z;
          b.vx = velTmp.x;
          b.vy = velTmp.y;
          b.vz = velTmp.z;
        }

        // Soft floor bounce above tabletop coaster
        if (!outwardGustActive && b.y < floorY + b.radius) {
          b.y = floorY + b.radius;
          if (b.vy < 0) {
            b.vy = -b.vy * BOTANICAL_RESTITUTION;
            b.vx *= 1 - BOTANICAL_FRICTION;
            b.vz *= 1 - BOTANICAL_FRICTION;
          }
        }
      }
    }
  }
}
