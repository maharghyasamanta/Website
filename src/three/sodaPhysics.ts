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
  item: boolean | 'classic' | 'blue' | 'campa' | 'biriyani' | 'bengali',
  tableTopY: number = -1.16,
  coasterThickness: number = 0.036
): TablePlacementResult {
  const kind = typeof item === 'boolean' ? (item ? 'biriyani' : 'classic') : item;
  const scale =
    kind === 'bengali'
      ? 1.18
      : kind === 'biriyani'
      ? 1.38
      : kind === 'campa'
      ? 0.78
      : 0.94;
  const baseOffsetLocal =
    kind === 'bengali'
      ? 0.068
      : kind === 'biriyani'
      ? 0.86
      : kind === 'campa'
      ? 1.52
      : 1.28;
  const coasterScale =
    kind === 'bengali'
      ? 1.82
      : kind === 'biriyani'
      ? 1.62
      : kind === 'campa'
      ? 0.9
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
  STEP_ANGLE_RAD: (Math.PI * 2) / 5, // 72 deg per item on a 5-seat round dining table
  DURATION_SEC: 1.05,
} as const;

export interface SeatWorldTransform {
  x: number;
  z: number;
  facingYaw: number;
}

/**
 * Computes world-space horizontal position and yaw for an item seated on the
 * rotating circular walnut dining table.
 * When `tableAngle + seatLocalAngle === 0`, the seat lands at exact world (0, 0) facing 0.
 */
export function computeSeatWorldTransform(
  seatLocalAngle: number,
  tableAngle: number,
  pivotZ: number = TABLE_TURN_CONSTANTS.PIVOT_Z,
  seatRadius: number = TABLE_TURN_CONSTANTS.SEAT_RADIUS
): SeatWorldTransform {
  const worldAngle = tableAngle + seatLocalAngle;
  return {
    x: Math.sin(worldAngle) * seatRadius,
    z: pivotZ + Math.cos(worldAngle) * seatRadius,
    facingYaw: worldAngle,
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

/**
 * Evaluates a smooth, weighted turntable rotation from `fromAngle` to `toAngle`
 * using a cubic-in-quartic-out dining turntable curve so the table accelerates with mass
 * and settles gently into dead-center alignment.
 */
export function evaluateTableTurnFrame(
  tSec: number,
  fromAngle: number,
  toAngle: number,
  durationSec: number = TABLE_TURN_CONSTANTS.DURATION_SEC
): TableTurnFrame {
  const safeDur = Math.max(0.001, durationSec);
  const raw = Math.max(0, Math.min(1, tSec / safeDur));

  // Weighted lazy-Susan easing: smooth launch + silky long deceleration
  const eased =
    raw < 0.35
      ? 2.857142857 * raw * raw * (0.65 + 0.35 * (raw / 0.35))
      : 1 - Math.pow(1 - raw, 3.2) * (1 - 0.35) / Math.pow(0.65, 3.2);
  const progress = Math.max(0, Math.min(1, raw >= 1 ? 1 : eased));

  const delta = toAngle - fromAngle;
  const angle = fromAngle + delta * progress;

  // Finite-difference derivative for subtle liquid slosh impulse
  const eps = 0.005;
  const r2 = Math.min(1, raw + eps);
  const e2 =
    r2 < 0.35
      ? 2.857142857 * r2 * r2 * (0.65 + 0.35 * (r2 / 0.35))
      : 1 - Math.pow(1 - r2, 3.2) * (1 - 0.35) / Math.pow(0.65, 3.2);
  const p2 = Math.max(0, Math.min(1, r2 >= 1 ? 1 : e2));
  const angularVel = raw >= 1 ? 0 : ((p2 - progress) / (eps * safeDur)) * delta;

  // Outgoing item rides gracefully out along the curved table and recedes smoothly near the far arc
  const outScale = raw >= 0.96 ? 0 : raw > 0.72 ? Math.max(0, 1 - (raw - 0.72) / 0.24) : 1;
  // Incoming item rises smoothly onto the far edge of the rotating table as it sweeps into view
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

