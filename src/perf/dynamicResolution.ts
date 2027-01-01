/**
 * Pure dynamic resolution scaling + graduated step-down ladder controller.
 * - Drops renderScale in 0.05 steps down to 0.50 first when over frame budget.
 * - Only AFTER hitting 0.50 does it climb skin stepDownLevel (1 -> 4).
 * - Recovers slowly with generous hysteresis so resolution never oscillates or pops.
 * ZERO Three.js imports.
 */

import type { SkinStepDownLevel } from '../skins/types';

export interface DynamicResState {
  renderScale: number;
  stepDownLevel: SkinStepDownLevel;
  overBudgetFrames: number;
  underBudgetFrames: number;
  cooldownFrames: number;
}

export interface DynamicResOptions {
  readonly budgetMs: number;
  readonly minScale?: number;
  readonly maxScale?: number;
  readonly step?: number;
  readonly overFramesToDrop?: number;
  readonly underFramesToRaise?: number;
  readonly cooldownAfterChange?: number;
}

export function createDynamicResState(
  initialScale = 1.0,
  initialStepDown: SkinStepDownLevel = 0
): DynamicResState {
  return {
    renderScale: Math.max(0.5, Math.min(1.0, initialScale)),
    stepDownLevel: initialStepDown,
    overBudgetFrames: 0,
    underBudgetFrames: 0,
    cooldownFrames: 0,
  };
}

export function stepDynamicResolution(
  state: DynamicResState,
  avgFrameMs: number,
  p95FrameMs: number,
  opts: DynamicResOptions
): boolean {
  if (!Number.isFinite(avgFrameMs) || !Number.isFinite(p95FrameMs) || avgFrameMs <= 0) {
    return false;
  }

  const minScale = opts.minScale ?? 0.5;
  const maxScale = opts.maxScale ?? 1.0;
  const step = opts.step ?? 0.05;
  const overThreshold = opts.budgetMs * 1.12;
  const underThreshold = opts.budgetMs * 0.72; // wide hysteresis band prevents oscillation
  const overFramesToDrop = opts.overFramesToDrop ?? 18;
  const underFramesToRaise = opts.underFramesToRaise ?? 60;
  const cooldown = opts.cooldownAfterChange ?? 24;

  if (state.cooldownFrames > 0) {
    state.cooldownFrames--;
    return false;
  }

  const isOver = avgFrameMs > overThreshold || p95FrameMs > opts.budgetMs * 1.35;
  const isUnder = avgFrameMs < underThreshold && p95FrameMs < opts.budgetMs * 0.92;

  if (isOver) {
    state.overBudgetFrames++;
    state.underBudgetFrames = 0;
    if (state.overBudgetFrames >= overFramesToDrop) {
      state.overBudgetFrames = 0;
      state.cooldownFrames = cooldown;
      // Drop resolution scale first in 0.05 steps down to 0.50
      if (state.renderScale > minScale + 1e-4) {
        state.renderScale = Math.max(
          minScale,
          Math.round((state.renderScale - step) * 100) / 100
        );
        return true;
      }
      // Only escalate skin step-down ladder once resolution hits floor
      if (state.stepDownLevel < 4) {
        state.stepDownLevel = (state.stepDownLevel + 1) as SkinStepDownLevel;
        return true;
      }
    }
    return false;
  }

  if (isUnder) {
    state.underBudgetFrames++;
    state.overBudgetFrames = 0;
    if (state.underBudgetFrames >= underFramesToRaise) {
      state.underBudgetFrames = 0;
      state.cooldownFrames = cooldown;
      // Recover skin step-down ladder first before climbing resolution back up
      if (state.stepDownLevel > 0) {
        state.stepDownLevel = (state.stepDownLevel - 1) as SkinStepDownLevel;
        return true;
      }
      if (state.renderScale < maxScale - 1e-4) {
        state.renderScale = Math.min(
          maxScale,
          Math.round((state.renderScale + step) * 100) / 100
        );
        return true;
      }
    }
    return false;
  }

  // Inside hysteresis deadzone: decay counters gently
  if (state.overBudgetFrames > 0) state.overBudgetFrames--;
  if (state.underBudgetFrames > 0) state.underBudgetFrames--;
  return false;
}
