export const SLIDER_CONSTANTS = {
  K: 2302,
  P: 2.4,
  oldCopy: 1.13,
  A: 214,
  T0: 0.533,
  TAU: 0.197,
  CAP: 900,
  inArt: 0.47,
  F0: 0.18,
  F1: 0.82,
  END: 1.7,
  V0: 750,
  KS: 0.07,
  MAX_STREAK: 220,
  AUTOPLAY_MS: 10000,
  STEP_COOLDOWN_MS: 1100,
  QUEUE_TTL_MS: 1600,
} as const;

export interface SlideSwitchFrame {
  f: number;
  inOpacity: number;
  outVisible: boolean;
  navSwitched: boolean;
  outArtX: number;
  outCopyX: number;
  outArtStreak: number;
  outCopyStreak: number;
  inArtX: number;
  inCopyX: number;
  inArtStreak: number;
  inCopyStreak: number;
  done: boolean;
}

export interface GhostCopySample {
  offsetX: number;
  opacity: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface CartFlightFrame {
  x: number;
  y: number;
  scale: number;
  rotateDeg: number;
  opacity: number;
}

/**
 * Clamped cubic Hermite smoothstep (x^2 * (3 - 2x)).
 */
export function smoothstep(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/**
 * Cubic ease-in-out used for the flying item-to-cart Bezier arc.
 */
export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Computes motion-smear streak length in design px from speed (design px/s).
 */
export function computeStreakLength(speed: number): number {
  const { V0, KS, MAX_STREAK } = SLIDER_CONSTANTS;
  return Math.min(MAX_STREAK, Math.max(0, speed - V0) * KS);
}

/**
 * Evaluates exact Nocturne slide-switch kinematics at time `t` (seconds),
 * direction `d` (+1 next, -1 back), and optional interruption `carry` (design px).
 */
export function evaluateSlideSwitchFrame(
  tSec: number,
  direction: 1 | -1,
  carry: number = 0
): SlideSwitchFrame {
  const { K, P, oldCopy, A, T0, TAU, CAP, inArt, F0, F1, END } = SLIDER_CONSTANTS;
  const t = Math.max(0, tSec);

  const f = smoothstep((t - F0) / (F1 - F0));
  const inOpacity = Math.max(f, 0.001);
  const outVisible = f < 1;
  const navSwitched = f >= 0.5;

  // Outgoing slide accelerates sideways out of frame
  const outDisp = K * Math.pow(t, P);
  const outVel = t > 0 ? K * P * Math.pow(t, P - 1) : 0;
  const outArtX = direction * -outDisp + carry * inArt;
  const outCopyX = direction * -outDisp * oldCopy + carry;
  const outArtStreak = outVisible ? computeStreakLength(outVel) : 0;
  const outCopyStreak = outVisible ? computeStreakLength(outVel * oldCopy) : 0;

  // Incoming slide enters from opposite side and settles exponentially
  const rawIx = A * Math.exp(-(t - T0) / TAU);
  const isCapped = rawIx > CAP;
  const ix = Math.min(CAP, rawIx);
  const inCopySpeed = isCapped ? 0 : ix / TAU;
  const inArtSpeed = inArt * inCopySpeed;

  const inCopyX = direction * ix;
  const inArtX = direction * (inArt * ix);
  const inCopyStreak = computeStreakLength(inCopySpeed);
  const inArtStreak = computeStreakLength(inArtSpeed);

  return {
    f,
    inOpacity,
    outVisible,
    navSwitched,
    outArtX,
    outCopyX,
    outArtStreak,
    outCopyStreak,
    inArtX,
    inCopyX,
    inArtStreak,
    inCopyStreak,
    done: t >= END,
  };
}

/**
 * Computes evenly spread ghost copy offsets and opacities for text motion blur
 * without CSS blur filters.
 */
export function computeTextGhostCopies(
  streakPx: number,
  totalLayers: number = 10
): GhostCopySample[] {
  const n = Math.max(2, Math.floor(totalLayers));
  if (streakPx < 1.5) {
    return Array.from({ length: n }, (_, j) => ({
      offsetX: 0,
      opacity: j === 0 ? 1 : 0.001,
    }));
  }

  const w = 1 - 0.75 * Math.min(1, streakPx / 20);
  return Array.from({ length: n }, (_, j) => ({
    offsetX: (j / (n - 1) - 0.5) * streakPx,
    opacity: w,
  }));
}

/**
 * Evaluates a single frame of the quadratic Bezier item-to-cart flight arc.
 */
export function evaluateCartFlightFrame(
  rawProgress: number,
  start: Point2D,
  end: Point2D,
  itemHeight: number,
  cartHeight: number
): CartFlightFrame {
  const p = Math.max(0, Math.min(1, rawProgress));
  const t = easeInOutCubic(p);

  const cx = start.x + 0.8 * (end.x - start.x);
  const cy = Math.max(6, end.y - 80);

  const inv = 1 - t;
  const x = inv * inv * start.x + 2 * inv * t * cx + t * t * end.x;
  const y = inv * inv * start.y + 2 * inv * t * cy + t * t * end.y;

  const lift = p < 0.14 ? 1 + 0.06 * Math.sin((p / 0.14) * (Math.PI / 2)) : 1.06;
  const endScale = (0.95 * cartHeight) / Math.max(1, itemHeight);
  const scale = lift * (1 + (endScale - 1) * Math.pow(t, 0.6));
  const rotateDeg = 14 * Math.sin(Math.PI * t);
  const opacity = p >= 1 ? 0 : p > 0.9 ? Math.max(0, 1 - (p - 0.9) / 0.1) : 1;

  return { x, y, scale, rotateDeg, opacity };
}

/**
 * Computes slide jump direction when clicking a dash index directly.
 */
export function computeDashDirection(currentIndex: number, targetIndex: number): 1 | -1 {
  return targetIndex < currentIndex ? -1 : 1;
}

/**
 * Computes total item count and INR subtotal for cart line items.
 */
export function computeCartSummary<T extends string>(
  quantities: Partial<Record<T, number>>,
  priceLookup: Record<T, { price: number }>
): { totalItems: number; totalAmount: number } {
  let totalItems = 0;
  let totalAmount = 0;
  for (const key of Object.keys(quantities) as T[]) {
    const qty = Math.max(0, Math.floor(quantities[key] ?? 0));
    if (qty > 0 && priceLookup[key]) {
      totalItems += qty;
      totalAmount += qty * priceLookup[key].price;
    }
  }
  return { totalItems, totalAmount: Number(totalAmount.toFixed(2)) };
}
