/**
 * Pure-logic animation & dissolve state machine for Holo Skins.
 * Legal transitions:
 *   idle -> lobbyIntro | recall | cartPulse | selectPulse
 *   lobbyIntro -> idle | recall | cartPulse | selectPulse
 *   cartPulse -> idle | recall | selectPulse
 *   selectPulse -> idle | recall | cartPulse
 *   recall -> idle | lobbyIntro
 * ZERO Three.js imports.
 */

import { CAN_EXPLODE_OFFSETS, SKIN_TIMING } from './config';
import type { SkinAnimationName } from './types';

export interface ExplodeSkinLayerPose {
  readonly bottomBaseOffsetY: number;
  readonly bandOffsetY: number;
  readonly rockBaseOpacity: number;
  readonly organicOpacity: number;
  readonly bandOpacity: number;
  readonly canopyScale: number;
}

/**
 * Pure-logic explode layer tracking for skin attachments.
 * Ensures the rocky base tracks `bottomChime` (`-0.34 * t`), foil bands stay
 * glued to `bodyMesh` (`0`), and organic trunk/canopy/strands/petals smoothly
 * fade out before metal layers separate — guaranteeing zero floating or clipping.
 */
export function computeExplodeSkinLayerPose(explodedRaw: number): ExplodeSkinLayerPose {
  const t = Number.isFinite(explodedRaw) ? Math.max(0, Math.min(1, explodedRaw)) : 0;
  const organicOpacity = Math.max(0, Math.min(1, 1 - t / 0.42));
  const rockBaseOpacity = Math.max(0, Math.min(1, 1 - Math.max(0, t - 0.08) / 0.48));
  return {
    bottomBaseOffsetY: t === 0 ? 0 : CAN_EXPLODE_OFFSETS.bottomChimeY * t,
    bandOffsetY: CAN_EXPLODE_OFFSETS.bodyY,
    rockBaseOpacity,
    organicOpacity,
    bandOpacity: 1,
    canopyScale: 0.86 + 0.14 * organicOpacity,
  };
}

export interface SkinStateMachine {
  anim: SkinAnimationName;
  animTimeSec: number;
  animDurationSec: number;
  dissolve: number; // 0 = hidden/dissolved, 1 = fully materialized
  targetDissolve: number;
  dissolveDirection: -1 | 0 | 1;
  idleTimeSec: number;
  reducedEffects: boolean;
}

export interface IdleMotionPose {
  canopySwayRadX: number;
  canopySwayRadZ: number;
  blossomScaleFactor: number;
  scanBandProgress: number; // 0..1 repeating every 6s
  introYawRad: number;
  baseRingPulse: number; // 0..1
}

const LEGAL_TRANSITIONS: Record<SkinAnimationName, readonly SkinAnimationName[]> = {
  idle: ['idle', 'lobbyIntro', 'recall', 'cartPulse', 'selectPulse'],
  lobbyIntro: ['idle', 'recall', 'cartPulse', 'selectPulse'],
  cartPulse: ['idle', 'recall', 'selectPulse'],
  selectPulse: ['idle', 'recall', 'cartPulse'],
  recall: ['idle', 'lobbyIntro'],
};

export function createSkinStateMachine(
  reducedEffects: boolean = false
): SkinStateMachine {
  return {
    anim: 'idle',
    animTimeSec: 0,
    animDurationSec: 0,
    dissolve: 0,
    targetDissolve: 0,
    dissolveDirection: 0,
    idleTimeSec: 0,
    reducedEffects,
  };
}

export function isTransitionLegal(
  from: SkinAnimationName,
  to: SkinAnimationName
): boolean {
  return LEGAL_TRANSITIONS[from].includes(to);
}

export function triggerSkinAnimation(
  sm: SkinStateMachine,
  next: SkinAnimationName
): boolean {
  if (!isTransitionLegal(sm.anim, next)) {
    return false;
  }

  sm.anim = next;
  sm.animTimeSec = 0;

  if (sm.reducedEffects) {
    sm.anim = 'idle';
    sm.animDurationSec = 0;
    if (next === 'recall') {
      sm.targetDissolve = 0;
      sm.dissolve = 0;
      sm.dissolveDirection = 0;
    } else if (next === 'lobbyIntro') {
      sm.targetDissolve = 1;
      sm.dissolve = 1;
      sm.dissolveDirection = 0;
    }
    return true;
  }

  switch (next) {
    case 'lobbyIntro':
      sm.animDurationSec = SKIN_TIMING.equipSequenceSec;
      sm.targetDissolve = 1;
      sm.dissolveDirection = 1;
      break;
    case 'recall':
      sm.animDurationSec = SKIN_TIMING.recallSequenceSec;
      sm.targetDissolve = 0;
      sm.dissolveDirection = -1;
      break;
    case 'cartPulse':
      sm.animDurationSec = SKIN_TIMING.cartPulseSec;
      break;
    case 'selectPulse':
      sm.animDurationSec = SKIN_TIMING.selectPulseSec;
      break;
    case 'idle':
      sm.animDurationSec = 0;
      break;
  }
  return true;
}

export function skipSkinAnimation(sm: SkinStateMachine): void {
  if (sm.anim === 'lobbyIntro') {
    sm.dissolve = 1;
    sm.targetDissolve = 1;
    sm.dissolveDirection = 0;
  } else if (sm.anim === 'recall') {
    sm.dissolve = 0;
    sm.targetDissolve = 0;
    sm.dissolveDirection = 0;
  }
  sm.anim = 'idle';
  sm.animTimeSec = 0;
  sm.animDurationSec = 0;
}

export function stepSkinStateMachine(
  sm: SkinStateMachine,
  dtRaw: number
): IdleMotionPose {
  const dt = Number.isFinite(dtRaw) ? Math.max(0, Math.min(dtRaw, 0.1)) : 0;

  if (sm.reducedEffects) {
    sm.dissolve = sm.targetDissolve;
    sm.dissolveDirection = 0;
    sm.anim = 'idle';
    return {
      canopySwayRadX: 0,
      canopySwayRadZ: 0,
      blossomScaleFactor: 1,
      scanBandProgress: 0.5,
      introYawRad: 0,
      baseRingPulse: 0,
    };
  }

  sm.idleTimeSec += dt;

  // Monotonic clamped dissolve ramp
  const dissolveRate = 1 / Math.max(SKIN_TIMING.dissolveCrossfadeSec, 0.01);
  if (sm.dissolve < sm.targetDissolve) {
    sm.dissolve = Math.min(sm.targetDissolve, sm.dissolve + dt * dissolveRate);
    sm.dissolveDirection = 1;
  } else if (sm.dissolve > sm.targetDissolve) {
    sm.dissolve = Math.max(sm.targetDissolve, sm.dissolve - dt * dissolveRate);
    sm.dissolveDirection = -1;
  } else {
    sm.dissolveDirection = 0;
  }

  let introYawRad = 0;
  let baseRingPulse = 0;

  if (sm.anim !== 'idle') {
    sm.animTimeSec += dt;
    const p =
      sm.animDurationSec > 0
        ? Math.min(1, sm.animTimeSec / sm.animDurationSec)
        : 1;

    if (sm.anim === 'lobbyIntro') {
      // Smooth easeOutCubic 360-degree showcase yaw settle
      const ease = 1 - Math.pow(Math.max(0, 1 - p), 3);
      introYawRad = (1 - ease) * Math.PI * 2;
      baseRingPulse = Math.sin(Math.min(1, p * 1.4) * Math.PI);
    } else if (sm.anim === 'cartPulse') {
      baseRingPulse = Math.sin(p * Math.PI);
    } else if (sm.anim === 'selectPulse') {
      baseRingPulse = Math.sin(p * Math.PI) * 0.7;
    }

    if (p >= 1) {
      sm.anim = 'idle';
      sm.animTimeSec = 0;
      sm.animDurationSec = 0;
    }
  }

  // Subtle idle motion: two-sine sway (0.15 & 0.23 Hz @ ~2 deg), breathing ±1.5%, scan sweep every 6s
  const ampRad = (SKIN_TIMING.idleSwayAmpDeg * Math.PI) / 180;
  const canopySwayRadZ =
    (Math.sin(sm.idleTimeSec * Math.PI * 2 * SKIN_TIMING.idleSwayFreqAHz) * 0.65 +
      Math.sin(sm.idleTimeSec * Math.PI * 2 * SKIN_TIMING.idleSwayFreqBHz) * 0.35) *
    ampRad;
  const canopySwayRadX =
    Math.sin(sm.idleTimeSec * Math.PI * 2 * SKIN_TIMING.idleSwayFreqBHz + 1.1) *
    ampRad *
    0.55;
  const blossomScaleFactor =
    1 +
    Math.sin(sm.idleTimeSec * Math.PI * 2 * 0.18) * SKIN_TIMING.blossomBreatheAmp;
  const scanBandProgress =
    (sm.idleTimeSec % SKIN_TIMING.scanSweepPeriodSec) /
    SKIN_TIMING.scanSweepPeriodSec;

  return {
    canopySwayRadX,
    canopySwayRadZ,
    blossomScaleFactor,
    scanBandProgress,
    introYawRad,
    baseRingPulse,
  };
}
