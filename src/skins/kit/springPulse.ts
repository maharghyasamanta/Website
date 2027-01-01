/**
 * Pure dt-independent spring pulse helper for COMMON / RARE / HOLO skins.
 * Zero per-frame allocations; identical envelope at 60, 120, and 240 Hz.
 * ZERO Three.js imports.
 */
import type { SkinAnimationName } from '../types';

export interface SpringPulseState {
  value: number;
  velocity: number;
  sweep: number;
  active: Exclude<SkinAnimationName, 'idle'> | null;
  elapsed: number;
}

export function createSpringPulseState(): SpringPulseState {
  return { value: 0, velocity: 0, sweep: 0, active: null, elapsed: 0 };
}

export function triggerSpringPulse(
  state: SpringPulseState,
  anim: Exclude<SkinAnimationName, 'idle'>
): void {
  state.active = anim;
  state.elapsed = 0;
  // Impulse magnitude tailored by pulse intent
  if (anim === 'cartPulse') {
    state.velocity += 7.5;
  } else if (anim === 'selectPulse') {
    state.velocity += 5.4;
  } else if (anim === 'lobbyIntro') {
    state.velocity += 4.2;
  } else {
    state.velocity -= 3.5;
  }
}

export function stepSpringPulse(
  state: SpringPulseState,
  dtRaw: number,
  reduceEffects = false
): number {
  if (reduceEffects) {
    state.value = 0;
    state.velocity = 0;
    state.sweep = 0;
    state.active = null;
    state.elapsed = 0;
    return 0;
  }
  const dt = Number.isFinite(dtRaw) ? Math.max(0, Math.min(dtRaw, 0.05)) : 0;
  if (dt <= 0) return state.value;

  // Fixed-substep semi-implicit Euler at 120 Hz for 60/120/240 Hz parity
  const fixedDt = 1 / 120;
  const omega = 10.5;
  const zeta = 0.62;
  const k = omega * omega;
  const c = 2 * zeta * omega;
  let remaining = dt;
  let steps = 0;
  while (remaining > 1e-6 && steps < 8) {
    const h = remaining > fixedDt ? fixedDt : remaining;
    const acc = -k * state.value - c * state.velocity;
    state.velocity += acc * h;
    state.value += state.velocity * h;
    remaining -= h;
    steps++;
  }

  // Clamp numerical drift & decay active flag once settled
  if (state.value < -0.5) state.value = -0.5;
  if (state.value > 1.5) state.value = 1.5;

  if (state.active) {
    state.elapsed += dt;
    const dur = state.active === 'selectPulse' ? 0.52 : state.active === 'cartPulse' ? 0.46 : 0.65;
    state.sweep = Math.min(1, state.elapsed / dur);
    if (state.elapsed >= dur && Math.abs(state.value) < 0.01 && Math.abs(state.velocity) < 0.05) {
      state.active = null;
      state.sweep = 0;
      state.value = 0;
      state.velocity = 0;
    }
  } else {
    state.sweep = 0;
  }
  return state.value;
}
