import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RollingFrameStats,
  checkUltraEligibility,
  computeTargetPixelRatio,
  createDynamicResState,
  estimateRefreshFromDeltas,
  formatPerfCsv,
  frameBudgetMs,
  getUltraPolicy,
  isPerfOverlayRequested,
  readRenderQualityMode,
  resolveUltraTargetHz,
  shouldSuggestUltra,
  snapRefreshRateHz,
  stepDynamicResolution,
  writeRenderQualityMode,
} from './index';

test('RollingFrameStats computes accurate avg, p95, p99, fps and resets cleanly', () => {
  const stats = new RollingFrameStats(100);
  for (let i = 1; i <= 100; i++) stats.record(i);
  const snap = stats.getSnapshot();
  assert.equal(snap.sampleCount, 100);
  assert.equal(Math.round(snap.avgMs), 51);
  assert.equal(snap.p95Ms, 96);
  assert.equal(snap.p99Ms, 100);
  assert.ok(snap.fps > 19 && snap.fps < 21);

  stats.reset();
  assert.equal(stats.getSnapshot().sampleCount, 0);
  assert.equal(stats.getSnapshot().fps, 0);
});

test('formatPerfCsv serializes header and rows accurately', () => {
  const csv = formatPerfCsv([
    {
      skinId: 'zero-lime-classic-foil',
      qualityMode: 'balanced',
      phase: 'idle',
      avgMs: 4.1,
      p95Ms: 5.0,
      p99Ms: 6.2,
      skinUpdateMs: 0.08,
      gpuMs: null,
      refreshHz: 120,
      renderScale: 1.0,
      drawCalls: 2,
      triangles: 288,
      stepDownLevel: 0,
    },
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].includes('skinId,qualityMode,phase'));
  assert.ok(lines[1].includes('zero-lime-classic-foil,balanced,idle,4.10,5.00,6.20,0.080,UNAVAILABLE,120,1.00,2,288,0'));
});

test('refresh rate snapper handles 60..240 Hz and frame budgets', () => {
  assert.equal(snapRefreshRateHz(59.94), 60);
  assert.equal(snapRefreshRateHz(74.8), 75);
  assert.equal(snapRefreshRateHz(91), 90);
  assert.equal(snapRefreshRateHz(119.88), 120);
  assert.equal(snapRefreshRateHz(143.9), 144);
  assert.equal(snapRefreshRateHz(164.7), 165);
  assert.equal(snapRefreshRateHz(179.5), 180);
  assert.equal(snapRefreshRateHz(239.7), 240);
  assert.equal(snapRefreshRateHz(360), 240);
  assert.equal(resolveUltraTargetHz(360), 240);
  assert.ok(Math.abs(frameBudgetMs(240) - 4.1666) < 0.01);
  assert.equal(estimateRefreshFromDeltas([8.33, 8.35, 8.31, 8.34, 8.32]), 120);
});

test('dynamic resolution lowers scale first to 0.5, then steps down ladder, with hysteresis', () => {
  const state = createDynamicResState(1.0, 0);
  const opts = { budgetMs: 8.33, overFramesToDrop: 3, underFramesToRaise: 4, cooldownAfterChange: 0 };

  // Inside hysteresis deadzone -> never changes or oscillates
  for (let i = 0; i < 20; i++) {
    assert.equal(stepDynamicResolution(state, 8.0, 9.0, opts), false);
  }
  assert.equal(state.renderScale, 1.0);
  assert.equal(state.stepDownLevel, 0);

  // Over budget repeatedly drops renderScale in 0.05 steps down to 0.50
  for (let drop = 0; drop < 10; drop++) {
    for (let i = 0; i < 3; i++) stepDynamicResolution(state, 12.0, 14.0, opts);
  }
  assert.equal(state.renderScale, 0.5);
  assert.equal(state.stepDownLevel, 0);

  // Next sustained over-budget escalates stepDownLevel 0 -> 1 -> 2
  for (let i = 0; i < 3; i++) stepDynamicResolution(state, 12.0, 14.0, opts);
  assert.equal(state.stepDownLevel, 1);
  for (let i = 0; i < 3; i++) stepDynamicResolution(state, 12.0, 14.0, opts);
  assert.equal(state.stepDownLevel, 2);

  // Sustained headroom restores stepDownLevel first, then renderScale
  for (let i = 0; i < 4; i++) stepDynamicResolution(state, 4.0, 5.0, opts);
  assert.equal(state.stepDownLevel, 1);
  assert.equal(state.renderScale, 0.5);
});

test('Ultra eligibility, 4K pixel ratio capping, policy and versioned storage', () => {
  assert.equal(checkUltraEligibility({ isCompactViewport: true, reduceEffects: false, isSoftwareGl: false }).supported, false);
  assert.equal(checkUltraEligibility({ isCompactViewport: false, reduceEffects: true, isSoftwareGl: false }).supported, false);
  assert.equal(checkUltraEligibility({ isCompactViewport: false, reduceEffects: false, isSoftwareGl: true }).supported, false);
  assert.equal(checkUltraEligibility({ isCompactViewport: false, reduceEffects: false, isSoftwareGl: false }).supported, true);

  assert.equal(shouldSuggestUltra({ detectedHz: 144, cssWidth: 1920, cssHeight: 1080, devicePixelRatio: 1.5, eligible: true }), true);
  assert.equal(shouldSuggestUltra({ detectedHz: 60, cssWidth: 1920, cssHeight: 1080, devicePixelRatio: 2, eligible: true }), false);

  const prUltra = computeTargetPixelRatio({
    mode: 'ultra',
    cssWidth: 1920,
    cssHeight: 1080,
    devicePixelRatio: 1,
    isCompactViewport: false,
    isSoftwareGl: false,
  });
  assert.equal(prUltra, 2); // 1920*2 = 3840, 1080*2 = 2160 (native 4K cap)

  const prBalancedMob = computeTargetPixelRatio({
    mode: 'balanced',
    cssWidth: 390,
    cssHeight: 844,
    devicePixelRatio: 3,
    isCompactViewport: true,
    isSoftwareGl: false,
  });
  assert.equal(prBalancedMob, 1.5);

  const ultraPolicy = getUltraPolicy('ultra');
  assert.equal(ultraPolicy.antialias, false);
  assert.equal(ultraPolicy.transmissionResolutionScale, 0.5);
  assert.equal(ultraPolicy.drawCallBudgets.HOLO, 40);

  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
  assert.equal(readRenderQualityMode(store), 'balanced');
  assert.equal(writeRenderQualityMode('ultra', store), true);
  assert.equal(readRenderQualityMode(store), 'ultra');
  mem.set('resutoran_v1_quality_mode', '{bad-json');
  assert.equal(readRenderQualityMode(store), 'balanced');
  assert.equal(isPerfOverlayRequested('?perf=1'), true);
  assert.equal(isPerfOverlayRequested('?foo=bar'), false);
});
