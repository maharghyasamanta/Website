export interface CursorTiltResult {
  azimuthDeg: number;
  polarDeg: number;
  yawRad: number;
  pitchRad: number;
}

export interface BerryRepulsionResult {
  targetRx: number;
  targetRy: number;
  speedMult: number;
}

export interface BerryFloatResult {
  floatY: number;
  floatAngleDeg: number;
}

export interface ContactFormInput {
  name: string;
  email: string;
  message: string;
}

export interface ContactValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof ContactFormInput, string>>;
}

export const BERRY_FLOAT_DURATIONS = [5, 7, 6, 8, 5.5, 6.5, 9, 11, 10] as const;

export const PARALLAX_MULTIPLIERS = {
  foregroundBerries: 60,
  backgroundBerries: -30,
  leaves: -15,
} as const;

/**
 * Frame-rate independent exponential damping.
 */
export function expDamp(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return current;
  const t = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * t;
}

/**
 * Computes can cursor tilt matching the reference behavior:
 * azimuth = (mouseX * 40 + switchSpin) deg, polar = (90 + mouseY * 20) deg.
 */
export function computeCursorTilt(
  normMouseX: number,
  normMouseY: number,
  switchSpinDeg: number = 0
): CursorTiltResult {
  const clampedX = Math.max(-0.5, Math.min(0.5, normMouseX));
  const clampedY = Math.max(-0.5, Math.min(0.5, normMouseY));
  const azimuthDeg = clampedX * 40 + switchSpinDeg;
  const polarDeg = 90 + clampedY * 20;
  return {
    azimuthDeg,
    polarDeg,
    yawRad: (azimuthDeg * Math.PI) / 180,
    pitchRad: ((polarDeg - 90) * Math.PI) / 180,
  };
}

/**
 * Computes pointer repulsion force field for a floating berry within 400px radius.
 */
export function computeBerryRepulsion(
  pointerPxX: number,
  pointerPxY: number,
  berryPxX: number,
  berryPxY: number,
  radius: number = 400,
  strength: number = 80
): BerryRepulsionResult {
  const diffX = pointerPxX - berryPxX;
  const diffY = pointerPxY - berryPxY;
  const distance = Math.hypot(diffX, diffY);

  if (distance >= radius || distance < 0.0001) {
    return { targetRx: 0, targetRy: 0, speedMult: 1 };
  }

  const force = (radius - distance) / radius;
  return {
    targetRx: (diffX / distance) * force * -strength || 0,
    targetRy: (diffY / distance) * force * -strength || 0,
    speedMult: 1 + force * 5,
  };
}

/**
 * Computes parallax displacement in pixels for a depth layer.
 */
export function computeParallaxOffset(
  normMouseX: number,
  normMouseY: number,
  multiplier: number
): { x: number; y: number } {
  return {
    x: normMouseX * multiplier,
    y: normMouseY * multiplier,
  };
}

/**
 * Computes per-berry harmonic floating offset (15px vertical, 6deg roll).
 */
export function computeBerryFloat(timeSec: number, index: number): BerryFloatResult {
  const dur = BERRY_FLOAT_DURATIONS[((index % 9) + 9) % 9];
  const phase = (timeSec + index * 0.7) * ((Math.PI * 2) / dur);
  return {
    floatY: Math.sin(phase) * 15,
    floatAngleDeg: Math.cos(phase) * 6,
  };
}

/**
 * Validates the Contact Us inquiry form.
 */
export function validateContactForm(input: ContactFormInput): ContactValidationResult {
  const errors: Partial<Record<keyof ContactFormInput, string>> = {};
  const trimmedName = input.name.trim();
  const trimmedEmail = input.email.trim();
  const trimmedMessage = input.message.trim();

  if (trimmedName.length < 2) {
    errors.name = 'Please enter your full name (at least 2 characters).';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }
  if (trimmedMessage.length < 10) {
    errors.message = 'Please include a short note (at least 10 characters).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Cycles through an ordered list of flavor/item IDs.
 */
export function getNextFlavorId<T extends string>(
  order: readonly T[],
  current: T,
  direction: 1 | -1 = 1
): T {
  const idx = order.indexOf(current);
  if (idx === -1) return order[0];
  const nextIdx = (idx + direction + order.length) % order.length;
  return order[nextIdx];
}

/**
 * Filters ordered flavor IDs by showcase category while preserving canonical order.
 */
export function filterFlavorIdsByCategory<T extends string, C extends string>(
  order: readonly T[],
  lookup: Record<T, { category: C }>,
  category: 'all' | C
): T[] {
  if (category === 'all') return [...order];
  return order.filter((id) => lookup[id].category === category);
}

/**
 * Calculates pack pricing with multi-pack savings.
 */
export function calculatePackTotal(
  unitPrice: number,
  packCount: number,
  quantity: number
): { subtotal: number; discountRate: number; total: number } {
  const safePack = Math.max(1, Math.floor(packCount));
  const safeQty = Math.max(1, Math.floor(quantity));
  const discountRate =
    safePack >= 24
      ? 0.15
      : safePack >= 12
        ? 0.1
        : safePack >= 4
          ? 0.05
          : 0;
  const subtotal = Number((unitPrice * safePack * safeQty).toFixed(2));
  const total = Number((subtotal * (1 - discountRate)).toFixed(2));
  return { subtotal, discountRate, total };
}

/**
 * Formats a numeric price in Indian Rupees (INR) with en-IN grouping.
 */
export function formatInr(amount: number): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.005;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(isWhole ? Math.round(amount) : amount);
  return `₹${formatted}`;
}

export interface TablePlacementResult {
  scale: number;
  pivotY: number;
  coasterScale: number;
  baseOffsetLocal: number;
}

/**
 * Computes real-world proportional tabletop scale and flush vertical pivot placement
 * so the 350ml Soda Can (12.2cm), 200ml Campa Cola PET bottle (15.2cm), and 480g Copper Handi (15.5cm wide)
 * sit cleanly on the coaster.
 */
export function computeTablePlacement(
  item:
    | boolean
    | 'classic'
    | 'blue'
    | 'campa'
    | 'campaLemon'
    | 'campaColaCan'
    | 'campaOrange'
    | 'coffee'
    | 'biriyani'
    | 'bengali'
    | 'momos'
    | 'momo'
    | 'darjeelingFried'
    | 'darjeelingSteamed'
    | 'spirit',
  tableTopY: number = -1.16,
  coasterThickness: number = 0.036
): TablePlacementResult {
  const kind = typeof item === 'boolean' ? (item ? 'biriyani' : 'classic') : item;
  const isSleekCan =
    kind === 'coffee' ||
    kind === 'campaLemon' ||
    kind === 'campaColaCan' ||
    kind === 'campaOrange';
  const scale =
    kind === 'spirit'
      ? 0.82
      : kind === 'darjeelingFried' || kind === 'darjeelingSteamed'
      ? 1.04
      : kind === 'momo'
      ? 1.18
      : kind === 'momos'
      ? 1.24
      : kind === 'bengali'
      ? 1.18
      : kind === 'biriyani'
      ? 1.38
      : kind === 'campa'
      ? 0.78
      : isSleekCan
      ? 0.86
      : 0.94;
  const baseOffsetLocal =
    kind === 'spirit'
      ? 0.0
      : kind === 'darjeelingFried' || kind === 'darjeelingSteamed'
      ? 0.0
      : kind === 'momo'
      ? 0.14
      : kind === 'momos'
      ? 0.44
      : kind === 'bengali'
      ? 0.068
      : kind === 'biriyani'
      ? 0.86
      : kind === 'campa'
      ? 1.52
      : isSleekCan
      ? 1.42
      : 1.28;
  const coasterScale =
    kind === 'spirit'
      ? 1.65
      : kind === 'darjeelingFried' || kind === 'darjeelingSteamed'
      ? 1.85
      : kind === 'momo'
      ? 1.72
      : kind === 'momos'
      ? 1.66
      : kind === 'bengali'
      ? 1.82
      : kind === 'biriyani'
      ? 1.62
      : kind === 'campa'
      ? 0.9
      : isSleekCan
      ? 0.88
      : 1.0;
  const coasterTopY = tableTopY + coasterThickness;
  return {
    scale,
    pivotY: coasterTopY + baseOffsetLocal * scale,
    coasterScale,
    baseOffsetLocal,
  };
}

export interface LiquidSloshState {
  slopeX: number;
  slopeZ: number;
  velX: number;
  velZ: number;
}

/**
 * Steps a 2-axis underdamped spring-damper slosh simulator so liquid inside a rotating
 * or rapidly moved bottle stays level with gravity and visibly splashes/oscillates with inertia.
 */
export function stepLiquidSlosh(
  state: LiquidSloshState,
  targetSlopeX: number,
  targetSlopeZ: number,
  dt: number,
  accelX: number = 0,
  accelZ: number = 0
): LiquidSloshState {
  if (dt <= 0) return state;
  const clampedTargetX = Math.max(-1.25, Math.min(1.25, targetSlopeX + accelX));
  const clampedTargetZ = Math.max(-1.25, Math.min(1.25, targetSlopeZ + accelZ));

  const safeDt = Math.min(0.05, dt);
  const subSteps = 2;
  const subDt = safeDt / subSteps;
  const stiffness = 44;
  const damping = 2.6;

  let sx = state.slopeX;
  let sz = state.slopeZ;
  let vx = state.velX;
  let vz = state.velZ;

  for (let i = 0; i < subSteps; i++) {
    const ax = stiffness * (clampedTargetX - sx) - damping * vx;
    const az = stiffness * (clampedTargetZ - sz) - damping * vz;
    vx += ax * subDt;
    vz += az * subDt;
    sx += vx * subDt;
    sz += vz * subDt;
  }

  state.slopeX = Math.max(-1.35, Math.min(1.35, sx));
  state.slopeZ = Math.max(-1.35, Math.min(1.35, sz));
  state.velX = vx;
  state.velZ = vz;
  return state;
}

export const TABLE_TURN_CONSTANTS = {
  PIVOT_Z: -4.0,
  SEAT_RADIUS: 4.0,
  TABLE_RADIUS: 6.45,
  SLIDE_STEP_X: 5.25, // Horizontal spacing between adjacent items sliding across the plank bar table (keeps neighbors clear of hero macro frames)
  STEP_ANGLE_RAD: (Math.PI * 2) / 6, // 60 deg per item logical slot step
  DURATION_SEC: 0.62,
  MULTI_STEP_DURATION_SEC: 0.85,
  FLANK_SCALE: 0.68,
  VISIBLE_HALF_ARC_RAD: (106 * Math.PI) / 180,
} as const;

export interface SeatWorldTransform {
  x: number;
  z: number;
  facingYaw: number;
}

/**
 * Wraps any angle in radians into the canonical [-PI, PI] signed range.
 */
export function normalizeSignedAngleRad(angleRad: number): number {
  const twoPi = Math.PI * 2;
  let wrapped = ((angleRad + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  if (wrapped <= -Math.PI) wrapped += twoPi;
  return wrapped;
}

/**
 * Computes the signed step count on a circular N-seat carousel.
 * Single-step neighbor transitions preserve explicit direction; multi-seat jumps pick the shortest arc.
 */
export function computeCarouselStepDelta(
  fromIndex: number,
  toIndex: number,
  total: number,
  preferredDir: 1 | -1 = 1
): number {
  if (total <= 1 || fromIndex === toIndex) return 0;
  const forwardSteps = ((toIndex - fromIndex) % total + total) % total;
  const backwardSteps = forwardSteps - total; // negative
  if (forwardSteps === 1 && preferredDir === 1) return 1;
  if (backwardSteps === -1 && preferredDir === -1) return -1;
  if (Math.abs(forwardSteps) < Math.abs(backwardSteps)) return forwardSteps;
  if (Math.abs(backwardSteps) < Math.abs(forwardSteps)) return backwardSteps;
  return preferredDir >= 0 ? forwardSteps : backwardSteps;
}

export interface CarouselSeatVisual {
  visible: boolean;
  scale: number;
  facingYaw: number;
  signedAngleRad: number;
}

export interface CarouselLayoutConfig {
  stepAngleRad: number;
  visibleHalfArcRad: number;
  wraps: boolean;
  seatAngles: number[];
}

/**
 * Computes seat angles and visibility arc for an active showcase list of any size
 * (6 items: 60° full ring, 4 beverages: 90° full ring, 2 food items: 68° paired arc).
 */
export function computeCarouselLayout(itemCount: number): CarouselLayoutConfig {
  if (itemCount === 2) {
    const stepAngleRad = (68 * Math.PI) / 180;
    return {
      stepAngleRad,
      visibleHalfArcRad: (118 * Math.PI) / 180,
      wraps: false,
      seatAngles: [0, stepAngleRad],
    };
  }
  if (itemCount === 4) {
    const stepAngleRad = Math.PI / 2;
    return {
      stepAngleRad,
      visibleHalfArcRad: (128 * Math.PI) / 180,
      wraps: true,
      seatAngles: [0, stepAngleRad, stepAngleRad * 2, stepAngleRad * 3],
    };
  }
  const safeCount = Math.max(1, itemCount);
  const stepAngleRad =
    safeCount === 6 ? TABLE_TURN_CONSTANTS.STEP_ANGLE_RAD : (Math.PI * 2) / safeCount;
  return {
    stepAngleRad,
    visibleHalfArcRad:
      safeCount === 6
        ? TABLE_TURN_CONSTANTS.VISIBLE_HALF_ARC_RAD
        : Math.min(Math.PI * 0.78, stepAngleRad + (46 * Math.PI) / 180),
    wraps: safeCount >= 3,
    seatAngles: Array.from({ length: safeCount }, (_, i) => i * stepAngleRad),
  };
}

/**
 * Evaluates scale, visibility, and hero-facing yaw for any seat around the curved carousel ring.
 * Front seat (0 deg) sits at 1.0x hero scale; flanking seats sit at ~0.68x scale;
 * rear seats taper cleanly to zero so entering/exiting items glide along the far arc.
 */
export function computeCarouselSeatVisuals(
  worldAngleRad: number,
  explodeHideFactor: number = 0,
  stepAngleRad: number = TABLE_TURN_CONSTANTS.STEP_ANGLE_RAD,
  visibleHalfArcRad: number = TABLE_TURN_CONSTANTS.VISIBLE_HALF_ARC_RAD
): CarouselSeatVisual {
  const signedAngleRad = normalizeSignedAngleRad(worldAngleRad);
  const absA = Math.abs(signedAngleRad);
  const step = stepAngleRad;
  const maxArc = visibleHalfArcRad;

  if (absA >= maxArc) {
    return {
      visible: false,
      scale: 0,
      facingYaw: signedAngleRad * 0.42,
      signedAngleRad,
    };
  }

  let scale: number;
  if (absA <= step) {
    // Smooth cosine interpolation from 1.0 at center (0 deg) down to FLANK_SCALE at +/-step
    const u = step > 0 ? absA / step : 0;
    const blend = 0.5 - 0.5 * Math.cos(u * Math.PI);
    scale = 1 - (1 - TABLE_TURN_CONSTANTS.FLANK_SCALE) * blend;
  } else {
    // Smooth fade along far outer rim from flanking seat to off-arc horizon
    const u = maxArc > step ? (absA - step) / (maxArc - step) : 1;
    const fade = 0.5 + 0.5 * Math.cos(Math.min(1, u) * Math.PI);
    scale = TABLE_TURN_CONSTANTS.FLANK_SCALE * fade;
  }

  // In Exploded Anatomy Mode, gently tuck flanking items away so callout leader lines stay unobstructed
  if (explodeHideFactor > 0 && absA > 0.14) {
    const flankMask = Math.min(1, (absA - 0.14) / (step * 0.55));
    scale *= Math.max(0, 1 - explodeHideFactor * flankMask);
  }

  return {
    visible: scale > 0.015,
    scale,
    facingYaw: 0,
    signedAngleRad,
  };
}

/**
 * Computes world-space horizontal position and yaw for an item sliding straight
 * sideways along the rustic plank bar table.
 * When `tableAngle + seatLocalAngle === 0`, the seat lands at exact world (0, 0) facing 0.
 */
export function computeSeatWorldTransform(
  seatLocalAngle: number,
  tableAngle: number,
  _pivotZ: number = TABLE_TURN_CONSTANTS.PIVOT_Z,
  _seatRadius: number = TABLE_TURN_CONSTANTS.SEAT_RADIUS,
  stepAngleRad: number = TABLE_TURN_CONSTANTS.STEP_ANGLE_RAD
): SeatWorldTransform {
  const signedWorldAngle = normalizeSignedAngleRad(tableAngle + seatLocalAngle);
  const stepOffset = stepAngleRad > 0 ? signedWorldAngle / stepAngleRad : 0;
  return {
    x: stepOffset * TABLE_TURN_CONSTANTS.SLIDE_STEP_X,
    z: 0,
    facingYaw: 0,
  };
}

export interface TableTurnFrame {
  angle: number;
  progress: number;
  angularVel: number;
  outVisible: boolean;
  outScale: number;
  inScale: number;
  done: boolean;
}

function carouselEaseOutBack(t: number): number {
  // Fast crisp launch into silky exponential settle with subtle 1.6% Lazy-Susan inertia kiss
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const inv = 1 - t;
  const core = 1 - Math.pow(inv, 3.6);
  const settleOsc = Math.sin(t * Math.PI * 1.45) * Math.pow(inv, 2.2) * 0.042;
  return core + settleOsc;
}

/**
 * Evaluates a snappy-yet-silky orbital Lazy-Susan turntable rotation from `fromAngle` to `toAngle`.
 */
export function evaluateTableTurnFrame(
  tSec: number,
  fromAngle: number,
  toAngle: number,
  durationSec: number = TABLE_TURN_CONSTANTS.DURATION_SEC
): TableTurnFrame {
  const safeDur = Math.max(0.001, durationSec);
  const raw = Math.max(0, Math.min(1, tSec / safeDur));

  const eased = carouselEaseOutBack(raw);
  const progress = Math.max(0, Math.min(1, raw >= 1 ? 1 : eased));

  const delta = toAngle - fromAngle;
  const angle = fromAngle + delta * eased;

  // Finite-difference derivative for subtle liquid slosh & platter inertia
  const eps = 0.005;
  const r2 = Math.min(1, raw + eps);
  const e2 = r2 >= 1 ? 1 : carouselEaseOutBack(r2);
  const angularVel = raw >= 1 ? 0 : ((e2 - eased) / (eps * safeDur)) * delta;

  const outScale = raw >= 0.96 ? 0 : raw > 0.72 ? Math.max(0, 1 - (raw - 0.72) / 0.24) : 1;
  const inScale = raw < 0.18 ? Math.max(0.001, raw / 0.18) : 1;

  return {
    angle,
    progress,
    angularVel,
    outVisible: raw < 0.96,
    outScale,
    inScale,
    done: raw >= 1,
  };
}

export interface CampaCanHibiscusAnchor {
  x: number;
  y: number;
  z: number;
  scale: number;
  bobAmp: number;
  bobSpeed: number;
  driftAmp: number;
  phase: number;
  tiltX: number;
  tiltZ: number;
}

export interface HibiscusSpringState {
  ox: number;
  oy: number;
  oz: number;
  vx: number;
  vy: number;
  vz: number;
  spinAngle: number;
  spinVel: number;
  scaleOffset: number;
  scaleVel: number;
  hoverBlend: number;
  flutterPhase: number;
}

export function createHibiscusSpringState(phaseOffset: number = 0): HibiscusSpringState {
  return {
    ox: 0,
    oy: 0,
    oz: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spinAngle: phaseOffset * 0.4,
    spinVel: 0,
    scaleOffset: 0,
    scaleVel: 0,
    hoverBlend: 0,
    flutterPhase: phaseOffset,
  };
}

/**
 * Triggers a lively interactive spring impulse on a floating White Hibiscus flower
 * (click/tap bloom pop, spin twirl, and radial flutter burst).
 */
export function triggerHibiscusBloomImpulse(
  state: HibiscusSpringState,
  kickX: number,
  kickY: number,
  kickZ: number = 0,
  spinKick: number = 7.2,
  scaleKick: number = 3.8
): HibiscusSpringState {
  state.vx += kickX;
  state.vy += kickY;
  state.vz += kickZ;
  state.spinVel += spinKick;
  state.scaleVel += scaleKick;
  return state;
}

/**
 * Advances 2nd-order damped spring kinematics for an interactive floating White Hibiscus flower.
 */
export function stepHibiscusSpring(
  state: HibiscusSpringState,
  dt: number,
  windX: number = 0,
  windY: number = 0,
  windZ: number = 0,
  hovered: boolean = false
): HibiscusSpringState {
  const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
  if (safeDt <= 0) return state;

  const posK = 18;
  const posDamp = 4.6;
  const ax = posK * (windX - state.ox) - posDamp * state.vx;
  const ay = posK * (windY - state.oy) - posDamp * state.vy;
  const az = posK * (windZ - state.oz) - posDamp * state.vz;
  state.vx += ax * safeDt;
  state.vy += ay * safeDt;
  state.vz += az * safeDt;
  state.ox += state.vx * safeDt;
  state.oy += state.vy * safeDt;
  state.oz += state.vz * safeDt;

  // Hover lift and playful elastic scale pop
  const targetHover = hovered ? 1 : 0;
  state.hoverBlend = expDamp(state.hoverBlend, targetHover, 10, safeDt);
  const scaleTarget = state.hoverBlend * 0.16;
  const scaleK = 95;
  const scaleDamp = 10.5;
  const as = scaleK * (scaleTarget - state.scaleOffset) - scaleDamp * state.scaleVel;
  state.scaleVel += as * safeDt;
  state.scaleOffset = Math.max(-0.22, Math.min(0.45, state.scaleOffset + state.scaleVel * safeDt));

  // Graceful decaying spin momentum on interaction + gentle idle hover twirl
  const baseSpinRate = hovered ? 1.45 : 0.18;
  state.spinVel = expDamp(state.spinVel, baseSpinRate, 3.2, safeDt);
  state.spinAngle += state.spinVel * safeDt;
  state.flutterPhase += safeDt * (hovered ? 4.2 : 1.4 + Math.min(3.5, Math.abs(state.spinVel) * 0.45));
  return state;
}

export const CAMPA_CAN_STUDIO_HIBISCUS_LAYOUT: ReadonlyArray<{
  x: number;
  y: number;
  z: number;
  scale: number;
  fg: boolean;
}> = [
  { x: -1.68, y: 0.34, z: 1.92, scale: 0.72, fg: true },
  { x: 1.66, y: -0.58, z: 1.98, scale: 0.66, fg: true },
  { x: -0.98, y: 1.24, z: 1.68, scale: 0.54, fg: true },
  { x: 1.08, y: 1.32, z: 1.62, scale: 0.56, fg: true },
  { x: 2.24, y: 0.48, z: 1.48, scale: 0.52, fg: true },
  { x: -2.28, y: -0.64, z: 1.54, scale: 0.58, fg: true },
  { x: -1.48, y: 0.76, z: -1.68, scale: 0.5, fg: false },
  { x: 1.42, y: -0.78, z: -1.78, scale: 0.48, fg: false },
];

export const CAMPA_CAN_TABLE_HIBISCUS_ANCHORS: ReadonlyArray<CampaCanHibiscusAnchor> = [
  { x: -0.96, y: 0.62, z: 0.62, scale: 0.56, bobAmp: 0.085, bobSpeed: 1.05, driftAmp: 0.04, phase: 0.2, tiltX: 0.28, tiltZ: 0.24 },
  { x: -0.82, y: 1.34, z: 0.34, scale: 0.46, bobAmp: 0.095, bobSpeed: 1.22, driftAmp: 0.032, phase: 1.4, tiltX: 0.22, tiltZ: -0.18 },
  { x: 0.92, y: 0.72, z: 0.56, scale: 0.52, bobAmp: 0.082, bobSpeed: 1.0, driftAmp: 0.038, phase: 2.5, tiltX: 0.25, tiltZ: -0.28 },
  { x: 1.06, y: 1.48, z: 0.14, scale: 0.44, bobAmp: 0.1, bobSpeed: 1.18, driftAmp: 0.03, phase: 3.6, tiltX: 0.16, tiltZ: 0.22 },
  { x: -1.16, y: 1.72, z: -0.24, scale: 0.4, bobAmp: 0.09, bobSpeed: 1.32, driftAmp: 0.028, phase: 4.4, tiltX: 0.34, tiltZ: 0.15 },
  { x: 0.72, y: 1.94, z: -0.32, scale: 0.38, bobAmp: 0.075, bobSpeed: 1.14, driftAmp: 0.026, phase: 5.1, tiltX: 0.3, tiltZ: -0.24 },
  { x: -0.62, y: 2.08, z: 0.44, scale: 0.36, bobAmp: 0.08, bobSpeed: 1.26, driftAmp: 0.026, phase: 0.9, tiltX: 0.18, tiltZ: 0.32 },
];

export function evaluateCampaCanHibiscusFloat(
  anchor: CampaCanHibiscusAnchor,
  elapsedSec: number
): { x: number; y: number; z: number; rotX: number; rotY: number; rotZ: number } {
  const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const p = anchor.phase + t * anchor.bobSpeed;
  return {
    x: anchor.x + Math.cos(p * 0.68) * anchor.driftAmp,
    y: anchor.y + Math.sin(p) * anchor.bobAmp,
    z: anchor.z + Math.sin(p * 0.62 + 0.8) * anchor.driftAmp,
    rotX: anchor.tiltX + Math.sin(p * 0.48) * 0.14,
    rotY: Math.sin(p * 0.38) * 0.36 + anchor.phase * 0.25,
    rotZ: anchor.tiltZ + Math.cos(p * 0.52) * 0.16,
  };
}

export const COFFEE_STUDIO_FLOWER_LAYOUT: ReadonlyArray<{
  x: number;
  y: number;
  z: number;
  scale: number;
  fg: boolean;
}> = [
  { x: -1.78, y: 0.42, z: 1.88, scale: 0.72, fg: true },
  { x: 1.72, y: -0.46, z: 1.92, scale: 0.68, fg: true },
  { x: -1.16, y: 0.94, z: 1.66, scale: 0.54, fg: true },
  { x: 1.18, y: 0.96, z: 1.62, scale: 0.56, fg: true },
  { x: 2.34, y: 0.56, z: 1.48, scale: 0.54, fg: true },
  { x: -2.32, y: -0.68, z: 1.56, scale: 0.6, fg: true },
  { x: -1.46, y: 0.82, z: -1.62, scale: 0.52, fg: false },
  { x: 1.52, y: -0.76, z: -1.72, scale: 0.5, fg: false },
];

export const COFFEE_TABLE_FLOWER_ANCHORS: ReadonlyArray<CampaCanHibiscusAnchor> = [
  { x: -1.02, y: 0.66, z: 0.58, scale: 0.58, bobAmp: 0.08, bobSpeed: 1.02, driftAmp: 0.036, phase: 0.4, tiltX: 0.24, tiltZ: 0.28 },
  { x: -0.84, y: 1.38, z: 0.36, scale: 0.48, bobAmp: 0.092, bobSpeed: 1.18, driftAmp: 0.032, phase: 1.6, tiltX: 0.18, tiltZ: -0.2 },
  { x: 0.96, y: 0.74, z: 0.54, scale: 0.54, bobAmp: 0.078, bobSpeed: 0.98, driftAmp: 0.035, phase: 2.7, tiltX: 0.22, tiltZ: -0.26 },
  { x: 1.1, y: 1.52, z: 0.18, scale: 0.46, bobAmp: 0.096, bobSpeed: 1.15, driftAmp: 0.03, phase: 3.8, tiltX: 0.15, tiltZ: 0.24 },
  { x: -1.18, y: 1.76, z: -0.22, scale: 0.42, bobAmp: 0.085, bobSpeed: 1.28, driftAmp: 0.028, phase: 4.7, tiltX: 0.3, tiltZ: 0.16 },
  { x: 0.78, y: 1.96, z: -0.28, scale: 0.4, bobAmp: 0.074, bobSpeed: 1.12, driftAmp: 0.026, phase: 5.3, tiltX: 0.28, tiltZ: -0.22 },
  { x: -0.6, y: 2.12, z: 0.42, scale: 0.38, bobAmp: 0.08, bobSpeed: 1.24, driftAmp: 0.025, phase: 1.1, tiltX: 0.2, tiltZ: 0.3 },
];

export const evaluateCoffeeFlowerFloat = evaluateCampaCanHibiscusFloat;
