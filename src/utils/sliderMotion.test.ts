import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SLIDER_CONSTANTS,
  smoothstep,
  easeInOutCubic,
  computeStreakLength,
  evaluateSlideSwitchFrame,
  computeTextGhostCopies,
  evaluateCartFlightFrame,
  computeDashDirection,
  computeCartSummary,
} from './sliderMotion';

test('smoothstep clamps cleanly to [0, 1] and hits 0.5 at midpoint', () => {
  assert.equal(smoothstep(-1), 0);
  assert.equal(smoothstep(0), 0);
  assert.equal(smoothstep(0.5), 0.5);
  assert.equal(smoothstep(1), 1);
  assert.equal(smoothstep(2), 1);
});

test('easeInOutCubic eases symmetrically from 0 to 1', () => {
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);
  assert.ok(easeInOutCubic(0.25) < 0.25);
  assert.ok(easeInOutCubic(0.75) > 0.75);
});

test('computeStreakLength stays 0 below V0 and caps at MAX_STREAK', () => {
  assert.equal(computeStreakLength(0), 0);
  assert.equal(computeStreakLength(SLIDER_CONSTANTS.V0), 0);
  assert.ok(computeStreakLength(1500) > 0);
  assert.equal(computeStreakLength(999999), SLIDER_CONSTANTS.MAX_STREAK);
});

test('evaluateSlideSwitchFrame matches outgoing acceleration, dissolve midpoint, and exponential settle', () => {
  const start = evaluateSlideSwitchFrame(0, 1, 0);
  assert.equal(start.f, 0);
  assert.equal(start.inOpacity, 0.001);
  assert.equal(start.navSwitched, false);
  assert.equal(start.outVisible, true);
  assert.equal(start.inCopyX, SLIDER_CONSTANTS.CAP);
  assert.ok(Math.abs(start.inArtX - SLIDER_CONSTANTS.CAP * SLIDER_CONSTANTS.inArt) < 1e-6);

  const mid = evaluateSlideSwitchFrame(0.5, 1, 0);
  assert.equal(mid.navSwitched, true);
  assert.ok(mid.outCopyX < 0);
  assert.ok(mid.outCopyStreak > 0);
  assert.ok(mid.inCopyX > 0 && mid.inCopyX < SLIDER_CONSTANTS.CAP);

  const end = evaluateSlideSwitchFrame(SLIDER_CONSTANTS.END, 1, 0);
  assert.equal(end.done, true);
  assert.equal(end.outVisible, false);
  assert.ok(Math.abs(end.inCopyX) < 1);
});

test('computeTextGhostCopies rests at 0 offset when streak < 1.5 and spreads evenly when streaking', () => {
  const resting = computeTextGhostCopies(1.0, 10);
  assert.equal(resting.length, 10);
  assert.equal(resting[0].opacity, 1);
  assert.equal(resting[1].opacity, 0.001);

  const active = computeTextGhostCopies(40, 10);
  assert.equal(active.length, 10);
  assert.ok(Math.abs(active[0].offsetX - -20) < 1e-6);
  assert.ok(Math.abs(active[9].offsetX - 20) < 1e-6);
  assert.ok(Math.abs(active[0].opacity - 0.25) < 1e-6);
});

test('evaluateCartFlightFrame travels from start to end with lift pop and tail fade', () => {
  const start = { x: 720, y: 320 };
  const end = { x: 1320, y: 40 };

  const f0 = evaluateCartFlightFrame(0, start, end, 180, 36);
  assert.equal(f0.x, start.x);
  assert.equal(f0.y, start.y);
  assert.equal(f0.opacity, 1);

  const fMid = evaluateCartFlightFrame(0.5, start, end, 180, 36);
  assert.ok(fMid.rotateDeg > 13.5);
  assert.ok(fMid.y < start.y);

  const fEnd = evaluateCartFlightFrame(1, start, end, 180, 36);
  assert.ok(Math.abs(fEnd.x - end.x) < 1e-6);
  assert.ok(Math.abs(fEnd.y - end.y) < 1e-6);
  assert.equal(fEnd.opacity, 0);
});

test('computeDashDirection returns -1 for backward jumps and +1 for forward jumps', () => {
  assert.equal(computeDashDirection(2, 0), -1);
  assert.equal(computeDashDirection(0, 4), 1);
  assert.equal(computeDashDirection(1, 1), 1);
});

test('computeCartSummary aggregates item count and INR total accurately', () => {
  const prices = {
    classic: { price: 60 },
    campa: { price: 20 },
    bengali: { price: 180 },
  };
  const summary = computeCartSummary({ classic: 2, campa: 3, bengali: 1 }, prices);
  assert.equal(summary.totalItems, 6);
  assert.equal(summary.totalAmount, 360);
});

test('autoplay interval waits 10 seconds between automatic rotations', () => {
  assert.equal(SLIDER_CONSTANTS.AUTOPLAY_MS, 10000);
});
