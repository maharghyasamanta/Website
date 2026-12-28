/**
 * Pure math & physics helpers for the Sakura Bonsai full-screen petal overlay,
 * opening starry night sky timeline, and 1.2 s bottom-to-top reveal ring.
 * ZERO Three.js imports so this module runs directly under `node:test`.
 */

import { SKIN_FREQUENCIES_HZ } from './config';
import { createSeededRng } from './particles';

export const STAR_SKY_TIMING = {
  fadeInSec: 0.6,
  holdSec: 4.0,
  fadeOutSec: 1.6,
  totalSec: 6.2,
} as const;

export const SCREEN_PETAL_LIMITS = {
  mobileBreakpointPx: 768,
  mobileMax: 30,
  desktopMin: 68,
  desktopMax: 110,
} as const;

export interface ScreenPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  depth: number; // 0.25 = far/small/faint, 1.0 = near/large/crisp
  sizePx: number;
  angle: number;
  spinVel: number;
  tiltPhase: number;
  tiltFreqHz: number; // strictly < 3 Hz
  flutterPhase: number;
  flutterFreqHz: number; // strictly < 3 Hz
  opacity: number;
  variant: 0 | 1 | 2 | 3; // 0..2 = notched petals, 3 = whole 5-petal mini blossom
  tintIndex: 0 | 1 | 2 | 3;
}

export interface ScreenPetalPool {
  petals: ScreenPetal[];
  rng: () => number;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstepCubic(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

/**
 * Exact opening starry sky opacity timeline:
 * - Fade in: 0.0 -> 0.6 s
 * - Hold:    0.6 -> 4.6 s (4.0 s full hold)
 * - Fade out: 4.6 -> 6.2 s (1.6 s smooth fade back to normal background)
 */
export function evaluateStarSkyAlpha(
  elapsedSec: number,
  _reduceEffects = false
): number {
  if (!Number.isFinite(elapsedSec) || elapsedSec < 0 || elapsedSec >= STAR_SKY_TIMING.totalSec) {
    return 0;
  }
  const { fadeInSec, holdSec, totalSec } = STAR_SKY_TIMING;
  if (elapsedSec < fadeInSec) {
    return smoothstepCubic(elapsedSec / fadeInSec);
  }
  const holdEnd = fadeInSec + holdSec;
  if (elapsedSec <= holdEnd) {
    return 1;
  }
  return 1 - smoothstepCubic((elapsedSec - holdEnd) / Math.max(0.001, totalSec - holdEnd));
}

/**
 * Compute star twinkle factor (strictly < 3 Hz; static 1.0 under Reduce effects).
 */
export function computeStarBrightness(
  baseBrightness: number,
  phase: number,
  elapsedSec: number,
  freqHz: number,
  reduceEffects: boolean
): number {
  if (reduceEffects) return baseBrightness;
  const safeHz = Math.min(Math.max(0, freqHz), 2.5);
  const wave = 0.62 + 0.38 * Math.sin(elapsedSec * Math.PI * 2 * safeHz + phase);
  return baseBrightness * wave;
}

/**
 * Compute bottom-to-top reveal ring vertical position & opacity for the 1.2 s equip animation.
 */
export function evaluateRevealRingState(
  progressRaw: number,
  minYScene: number,
  maxYScene: number
): { yScene: number; scale: number; opacity: number } {
  const p = clamp01(progressRaw);
  const eased = 1 - Math.pow(1 - p, 2.4);
  const yScene = minYScene + (maxYScene - minYScene) * eased;
  // Slightly wider as the ring rises from base punt to sweeping bonsai canopy
  const canopyBloom = smoothstepCubic(Math.max(0, (p - 0.55) / 0.45));
  const scale = 0.92 + Math.sin(p * Math.PI) * 0.24 + canopyBloom * 0.78;
  const fadeIn = smoothstepCubic(p / 0.12);
  const fadeOut = 1 - smoothstepCubic((p - 0.78) / 0.22);
  return {
    yScene,
    scale,
    opacity: fadeIn * fadeOut * 0.85,
  };
}

/**
 * Responsive screen-space petal count:
 * - 0 when Reduce effects / prefers-reduced-motion is active
 * - 30 on phones (< 768 px)
 * - 68..110 scaled smoothly on tablets & desktop (>= 768 px)
 */
export function getTargetScreenPetalCount(
  viewportW: number,
  reduceEffects: boolean
): number {
  if (reduceEffects) return 0;
  if (!Number.isFinite(viewportW) || viewportW < SCREEN_PETAL_LIMITS.mobileBreakpointPx) {
    return SCREEN_PETAL_LIMITS.mobileMax;
  }
  const t = clamp01((viewportW - SCREEN_PETAL_LIMITS.mobileBreakpointPx) / (1440 - SCREEN_PETAL_LIMITS.mobileBreakpointPx));
  return Math.round(
    SCREEN_PETAL_LIMITS.desktopMin +
      (SCREEN_PETAL_LIMITS.desktopMax - SCREEN_PETAL_LIMITS.desktopMin) * t
  );
}

/**
 * Slow left-to-right wind velocity (px/s) with organic multi-sine gusts (< 0.3 Hz).
 */
export function sampleScreenWindPxPerSec(elapsedSec: number): {
  windX: number;
  gustY: number;
  gustFactor: number;
} {
  const slowA = Math.sin(elapsedSec * Math.PI * 2 * SKIN_FREQUENCIES_HZ.breezeSweep);
  const slowB = Math.sin(elapsedSec * Math.PI * 2 * 0.18 + 1.7);
  const gustNorm = Math.max(0, 0.5 + 0.35 * slowA + 0.15 * slowB);
  const windX = 95 + gustNorm * 145; // always strictly left-to-right (95..240 px/s)
  const gustY = Math.sin(elapsedSec * Math.PI * 2 * 0.11 + 0.8) * 18;
  return { windX, gustY, gustFactor: 0.75 + gustNorm * 0.6 };
}

function initScreenPetal(
  petal: ScreenPetal,
  rng: () => number,
  viewportW: number,
  viewportH: number,
  scatterAcrossViewport: boolean
): void {
  // Depth distribution favors atmospheric mid/far petals with crisp near hero petals
  const depth = 0.25 + Math.pow(rng(), 1.15) * 0.75;
  const isMiniBlossom = rng() < 0.11;
  const variant = isMiniBlossom ? 3 : ((Math.floor(rng() * 3) as 0 | 1 | 2));
  const baseSize = variant === 3 ? 13 + depth * 18 : 9 + depth * 17;

  petal.depth = depth;
  petal.sizePx = baseSize * (0.86 + rng() * 0.32);
  petal.opacity = 0.34 + depth * 0.58; // far petals fainter, near petals crisper
  petal.variant = variant;
  petal.tintIndex = Math.floor(rng() * 4) as 0 | 1 | 2 | 3;

  petal.angle = rng() * Math.PI * 2;
  petal.spinVel = (rng() < 0.5 ? -1 : 1) * (0.7 + rng() * 1.6) * (0.7 + depth * 0.55);
  petal.tiltPhase = rng() * Math.PI * 2;
  petal.tiltFreqHz = 0.38 + rng() * 0.58; // < 1.0 Hz
  petal.flutterPhase = rng() * Math.PI * 2;
  petal.flutterFreqHz = 0.52 + rng() * 0.72; // < 1.3 Hz

  if (scatterAcrossViewport) {
    petal.x = -petal.sizePx + rng() * (viewportW + petal.sizePx * 2);
    petal.y = -petal.sizePx + rng() * (viewportH + petal.sizePx * 2);
  } else if (rng() < 0.78) {
    // Enter predominantly from the LEFT edge
    petal.x = -petal.sizePx * (1.8 + rng() * 3.0);
    petal.y = rng() * viewportH * 0.92 - viewportH * 0.08;
  } else {
    // Occasional high-left top entry so upper-left feels naturally supplied
    petal.x = rng() * viewportW * 0.42 - petal.sizePx;
    petal.y = -petal.sizePx * (1.8 + rng() * 2.2);
  }

  const speedScale = 0.42 + depth * 0.95;
  petal.vx = (110 + rng() * 85) * speedScale;
  petal.vy = (22 + rng() * 36) * speedScale;
}

export function createScreenPetalPool(
  count: number,
  viewportW: number,
  viewportH: number,
  seed = 20261227
): ScreenPetalPool {
  const rng = createSeededRng(seed);
  const safeCount = Math.max(0, Math.round(count));
  const petals: ScreenPetal[] = [];
  for (let i = 0; i < safeCount; i++) {
    const p: ScreenPetal = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      depth: 0.5,
      sizePx: 14,
      angle: 0,
      spinVel: 0.8,
      tiltPhase: 0,
      tiltFreqHz: 0.6,
      flutterPhase: 0,
      flutterFreqHz: 0.8,
      opacity: 0.7,
      variant: 0,
      tintIndex: 0,
    };
    initScreenPetal(p, rng, Math.max(1, viewportW), Math.max(1, viewportH), true);
    petals.push(p);
  }
  return { petals, rng };
}

export function resizeScreenPetalPool(
  pool: ScreenPetalPool,
  targetCount: number,
  viewportW: number,
  viewportH: number
): void {
  const safeTarget = Math.max(0, Math.round(targetCount));
  while (pool.petals.length > safeTarget) {
    pool.petals.pop();
  }
  while (pool.petals.length < safeTarget) {
    const p: ScreenPetal = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      depth: 0.5,
      sizePx: 14,
      angle: 0,
      spinVel: 0.8,
      tiltPhase: 0,
      tiltFreqHz: 0.6,
      flutterPhase: 0,
      flutterFreqHz: 0.8,
      opacity: 0.7,
      variant: 0,
      tintIndex: 0,
    };
    initScreenPetal(p, pool.rng, Math.max(1, viewportW), Math.max(1, viewportH), true);
    pool.petals.push(p);
  }
}

/**
 * Advance screen-space petal physics by `dtSec`:
 * - Left-to-right wind with slow gusts
 * - Exponential air drag
 * - Gentle gravity
 * - Harmonic flutter & tumble spin
 * - Wrap/respawn off the right or bottom edge back onto the left edge
 */
export function stepScreenPetals(
  pool: ScreenPetalPool,
  dtRaw: number,
  elapsedSec: number,
  viewportW: number,
  viewportH: number
): void {
  const dt = Number.isFinite(dtRaw) ? Math.max(0, Math.min(dtRaw, 0.05)) : 0;
  if (dt <= 0 || pool.petals.length === 0) return;

  const w = Math.max(1, viewportW);
  const h = Math.max(1, viewportH);
  const { windX, gustY, gustFactor } = sampleScreenWindPxPerSec(elapsedSec);
  const dragAlpha = 1 - Math.exp(-1.65 * dt);

  for (let i = 0; i < pool.petals.length; i++) {
    const p = pool.petals[i];
    const depthSpeed = 0.42 + p.depth * 0.96;

    const flutterWave = Math.sin(elapsedSec * Math.PI * 2 * p.flutterFreqHz + p.flutterPhase);
    const flutterCross = Math.cos(elapsedSec * Math.PI * 2 * (p.flutterFreqHz * 0.68) + p.tiltPhase);

    // Target terminal drift velocity combining left-to-right wind + gentle gravity + flutter lift
    const targetVx = (windX + flutterCross * 28) * depthSpeed;
    const gravityVy = (28 + p.depth * 34);
    const targetVy = gravityVy + gustY * (0.45 + p.depth * 0.55) + flutterWave * (24 + p.depth * 22);

    // Air drag smoothly pulls velocity toward target wind + terminal fall speed
    p.vx += (targetVx - p.vx) * dragAlpha;
    p.vy += (targetVy - p.vy) * dragAlpha;

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.spinVel * gustFactor * dt + flutterWave * 0.35 * dt;

    // Leave on right or bottom -> respawn on left / upper-left
    const exitPad = p.sizePx * 2.5 + 16;
    if (p.x > w + exitPad || p.y > h + exitPad) {
      initScreenPetal(p, pool.rng, w, h, false);
    }
  }
}
