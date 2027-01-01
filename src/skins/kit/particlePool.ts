/**
 * Pure particle budget scaler enforcing hard HOLO caps (~900 high / ~350 low)
 * and graduated step-down ladder levels 0..4.
 * ZERO Three.js imports.
 */
import { getStepDownConfig } from '../lifecycle';
import type { SkinQualityTier, SkinStepDownLevel } from '../types';

export const HOLO_PARTICLE_CAP_HIGH = 900;
export const HOLO_PARTICLE_CAP_LOW = 350;

export function resolveParticleBudget(
  requestedBaseCount: number,
  quality: SkinQualityTier,
  stepDownLevel: SkinStepDownLevel = 0,
  reduceEffects = false
): number {
  if (reduceEffects) return 0;
  const hardCap = quality === 'low' ? HOLO_PARTICLE_CAP_LOW : HOLO_PARTICLE_CAP_HIGH;
  const cfg = getStepDownConfig(stepDownLevel);
  const clampedBase = Math.max(0, Math.min(hardCap, Math.floor(requestedBaseCount)));
  return Math.floor(clampedBase * cfg.particleScale);
}
