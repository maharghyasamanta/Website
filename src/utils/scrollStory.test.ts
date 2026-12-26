import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp01,
  computeBeatOpacity,
  computeOverallStoryProgress,
  computeResponsiveCamZ,
  computeStoryExplode,
  computeStorySpinDeg,
  computeStoryViewportFraming,
  getStoryBeatIndex,
} from './scrollStory.ts';

test('clamp01 clamps bounds and non-finite values safely', () => {
  assert.equal(clamp01(-0.5), 0);
  assert.equal(clamp01(0.42), 0.42);
  assert.equal(clamp01(1.8), 1);
  assert.equal(clamp01(Number.NaN), 0);
});

test('getStoryBeatIndex transitions INGREDIENTS -> TASTE -> PRICE in order', () => {
  assert.equal(getStoryBeatIndex(0), 0);
  assert.equal(getStoryBeatIndex(0.33), 0);
  assert.equal(getStoryBeatIndex(0.34), 1);
  assert.equal(getStoryBeatIndex(0.66), 1);
  assert.equal(getStoryBeatIndex(0.67), 2);
  assert.equal(getStoryBeatIndex(1), 2);
});

test('computeBeatOpacity highlights active beat and respects reduced motion', () => {
  assert.equal(computeBeatOpacity(0.1, 0, false), 1);
  assert.equal(computeBeatOpacity(0.1, 1, false), 0);
  assert.equal(computeBeatOpacity(0.5, 1, false), 1);
  assert.equal(computeBeatOpacity(0.9, 2, false), 1);
  assert.equal(computeBeatOpacity(0.33, 0, true), 1);
  assert.equal(computeBeatOpacity(0.33, 1, true), 0);
});

test('computeStorySpinDeg rotates 0..360 and freezes under reduced motion', () => {
  assert.equal(computeStorySpinDeg(0, false), 0);
  assert.equal(computeStorySpinDeg(0.5, false), 180);
  assert.equal(computeStorySpinDeg(1, false), 360);
  assert.equal(computeStorySpinDeg(0.75, true), 0);
});

test('computeStoryExplode opens layers smoothly on desktop and stays assembled on mobile/tablet', () => {
  assert.equal(computeStoryExplode(0.05, false), 0);
  assert.ok(computeStoryExplode(0.26, false) > 0.4 && computeStoryExplode(0.26, false) < 0.6);
  assert.equal(computeStoryExplode(0.55, false, 1440), 1);
  assert.equal(computeStoryExplode(0.55, false, 1024), 1);
  assert.ok(computeStoryExplode(0.86, false) > 0.4 && computeStoryExplode(0.86, false) < 0.6);
  assert.equal(computeStoryExplode(0.99, false), 0);
  assert.equal(computeStoryExplode(0.55, true), 0);
  assert.equal(computeStoryExplode(0.55, false, 390), 0);
  assert.equal(computeStoryExplode(0.45, false, 768), 0);
  assert.equal(computeStoryExplode(0.55, false, 1023), 0);
});

test('computeOverallStoryProgress maps chapter index + progress to [0..1]', () => {
  assert.equal(computeOverallStoryProgress(0, 0, 9), 0);
  assert.equal(computeOverallStoryProgress(8, 1, 9), 1);
  assert.ok(Math.abs(computeOverallStoryProgress(4, 0.5, 9) - 0.5) < 1e-6);
  assert.equal(computeOverallStoryProgress(0, 0.5, 0), 0);
});

test('computeStoryViewportFraming leaves desktop and inactive modes untouched while scaling compact story items cleanly', () => {
  const desktop = computeStoryViewportFraming('biriyani', 1440, true);
  assert.deepEqual(desktop, {
    scaleMultiplier: 1,
    rotZMultiplier: 1,
    offsetX: 0,
    offsetY: 0,
    garnishScaleMultiplier: 1,
  });

  const inactive = computeStoryViewportFraming('biriyani', 390, false);
  assert.deepEqual(inactive, desktop);

  const mobileFood = computeStoryViewportFraming('biriyani', 390, true);
  const mobileDrink = computeStoryViewportFraming('campa', 390, true);
  const tabletFood = computeStoryViewportFraming('bengali', 768, true);

  assert.ok(mobileFood.scaleMultiplier < tabletFood.scaleMultiplier);
  assert.equal(mobileFood.scaleMultiplier, mobileDrink.scaleMultiplier);
  assert.ok(mobileFood.offsetY < 0);
  assert.ok(mobileFood.offsetX < mobileDrink.offsetX);
  assert.ok(tabletFood.scaleMultiplier < 1);
  assert.ok(mobileFood.garnishScaleMultiplier < tabletFood.garnishScaleMultiplier);
  assert.ok(tabletFood.garnishScaleMultiplier <= 0.6);
});

test('computeResponsiveCamZ keeps desktop exact and smoothly frames mobile and tablet closer', () => {
  assert.equal(computeResponsiveCamZ(1.6, true), 10.2);
  assert.equal(computeResponsiveCamZ(1.6, false), 11.0);
  assert.equal(computeResponsiveCamZ(1.15, true), 10.2);
  assert.equal(computeResponsiveCamZ(Number.NaN, false), 11.0);

  const tabletTableZ = computeResponsiveCamZ(768 / 1024, true);
  const mobileTableZ = computeResponsiveCamZ(390 / 844, true);
  assert.ok(tabletTableZ > 10.2 && tabletTableZ < mobileTableZ);
  assert.ok(mobileTableZ < 13.0);

  const tabletStudioZ = computeResponsiveCamZ(768 / 1024, false);
  const mobileStudioZ = computeResponsiveCamZ(390 / 844, false);
  assert.ok(tabletStudioZ > 11.0 && tabletStudioZ < mobileStudioZ);
  assert.ok(mobileStudioZ <= 12.1);
});
