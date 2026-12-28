import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ROAST_PHYSICS,
  ROAST_SKIN_ID,
  ROAST_TARGET_ITEM_ID,
  ROAST_TIMING,
  isRoastEnabledForItem,
} from './config';
import {
  RoastHeroSimulation,
  RoastOverlaySimulation,
  RoastTimeline,
  buildCoverageGridPlan,
  createDefaultCanAnchor,
  createRoastRng,
  type RoastCanAnchor,
} from './simulation';

function pointCoveredByBeanEllipse(
  px: number,
  py: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number
): boolean {
  // Inscribed conservative inner ellipse (96% radius) guarantees crisp opaque pixel fill
  const dx = px - cx;
  const dy = py - cy;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const lx = c * dx + s * dy;
  const ly = -s * dx + c * dy;
  const erx = Math.max(1, rx * 0.96);
  const ery = Math.max(1, ry * 0.96);
  return (lx * lx) / (erx * erx) + (ly * ly) / (ery * ery) <= 1;
}

function measureScreenCoverage(
  width: number,
  height: number,
  sim: RoastOverlaySimulation,
  stepX: number = 8,
  stepY: number = 8
): { totalSampled: number; uncovered: number; coverageRatio: number } {
  const active = sim.beans.filter((b) => b.active && !b.swallowed);
  let totalSampled = 0;
  let uncovered = 0;
  for (let y = 0; y <= height; y += stepY) {
    for (let x = 0; x <= width; x += stepX) {
      totalSampled++;
      let hit = false;
      for (let i = 0; i < active.length; i++) {
        const b = active[i];
        if (
          pointCoveredByBeanEllipse(
            x,
            y,
            b.x,
            b.y,
            b.rx * b.scale,
            b.ry * b.scale,
            b.angle
          )
        ) {
          hit = true;
          break;
        }
      }
      if (!hit) uncovered++;
    }
  }
  return {
    totalSampled,
    uncovered,
    coverageRatio: (totalSampled - uncovered) / Math.max(1, totalSampled),
  };
}

test('Roast Vortex is strictly scoped to coffee (Paper Boat Zero Sparkling Coffee)', () => {
  assert.equal(ROAST_TARGET_ITEM_ID, 'coffee');
  assert.equal(ROAST_SKIN_ID, 'coffee-roast-vortex');
  assert.equal(isRoastEnabledForItem('coffee'), true);
  for (const other of [
    'classic',
    'blue',
    'campa',
    'campaLemon',
    'campaColaCan',
    'campaOrange',
    'biriyani',
    'bengali',
    '__off__',
  ]) {
    assert.equal(isRoastEnabledForItem(other), false);
  }
});

test('Full coverage grid guarantees 100% viewport coverage at 390x844 and 1920x1080', () => {
  for (const [w, h] of [
    [390, 844],
    [1920, 1080],
  ] as const) {
    const timeline = new RoastTimeline({ reducedMotion: false });
    timeline.activate(1);
    const sim = new RoastOverlaySimulation(w, h, 7503);
    const anchor = createDefaultCanAnchor(w, h);

    // Run fixed time steps straight to the end of FILL (t = 2.98 s)
    const dt = 1 / 60;
    const steps = Math.round(2.98 / dt);
    for (let i = 0; i < steps; i++) {
      timeline.step(dt);
      sim.advance(dt, timeline.getState(), anchor);
    }

    assert.equal(timeline.getPhase(), 'fill');
    assert.ok(sim.beans.length <= ROAST_PHYSICS.maxOverlayBeans);
    assert.ok(sim.beans.length >= ROAST_PHYSICS.minOverlayBeans);

    const cov = measureScreenCoverage(w, h, sim, 8, 8);
    assert.equal(
      cov.uncovered,
      0,
      `Expected zero uncovered pixels at ${w}x${h}, found ${cov.uncovered}/${cov.totalSampled}`
    );
    assert.equal(cov.coverageRatio, 1);
  }

  // Verify smaller screen uses larger beans relative to viewport width
  const planPhone = buildCoverageGridPlan(390, 844, createRoastRng(7503));
  const planDesktop = buildCoverageGridPlan(1920, 1080, createRoastRng(7503));
  assert.ok(planPhone.baseRx / 390 > planDesktop.baseRx / 1920);
});

test('Sequence phases progress RAIN -> FILL -> VORTEX -> POUR IN -> FINISH -> HERO and leave zero beans afterwards', () => {
  const w = 1280;
  const h = 720;
  const timeline = new RoastTimeline({ reducedMotion: false });
  assert.equal(timeline.activate(1), true);
  const sim = new RoastOverlaySimulation(w, h, 7503);
  const anchor: RoastCanAnchor = {
    centerX: 640,
    centerY: 380,
    topX: 640,
    topY: 230,
    rimRadiusPx: 48,
    tiltAngleRad: -0.22,
  };

  // Rain trickle vs downpour
  for (let i = 0; i < Math.round(0.3 / (1 / 60)); i++) {
    timeline.step(1 / 60);
    sim.advance(1 / 60, timeline.getState(), anchor);
  }
  const trickleCount = sim.getActiveBeanCount();
  assert.equal(timeline.getPhase(), 'rain');
  assert.ok(trickleCount > 0 && trickleCount < 35);

  for (let i = 0; i < Math.round(1.4 / (1 / 60)); i++) {
    timeline.step(1 / 60);
    sim.advance(1 / 60, timeline.getState(), anchor);
  }
  const downpourCount = sim.getActiveBeanCount();
  assert.ok(downpourCount > trickleCount * 3);

  // Advance through FILL into VORTEX (t ~ 3.6 s)
  for (let i = 0; i < Math.round(1.9 / (1 / 60)); i++) {
    timeline.step(1 / 60);
    sim.advance(1 / 60, timeline.getState(), anchor);
  }
  assert.equal(timeline.getPhase(), 'vortex');

  // Verify inner beans spin faster (greater angular speed around can) than outer beans
  const beforeTheta = sim.beans.map((b) => ({
    r: b.vortexR,
    theta: b.vortexTheta,
  }));
  timeline.step(1 / 60);
  sim.advance(1 / 60, timeline.getState(), anchor);
  const withOmega = sim.beans
    .map((b, i) => ({
      r: beforeTheta[i].r,
      dTheta: b.vortexTheta - beforeTheta[i].theta,
    }))
    .sort((a, b) => a.r - b.r);
  const innerMeanOmega =
    withOmega.slice(0, 10).reduce((s, p) => s + p.dTheta, 0) / 10;
  const outerMeanOmega =
    withOmega.slice(-10).reduce((s, p) => s + p.dTheta, 0) / 10;
  assert.ok(
    innerMeanOmega > outerMeanOmega * 1.4,
    `Inner omega (${innerMeanOmega}) must exceed outer (${outerMeanOmega})`
  );

  // Advance into POUR IN (t ~ 5.2 s) & resize window mid-pour to verify dynamic tracking
  for (let i = 0; i < Math.round(1.6 / (1 / 60)); i++) {
    timeline.step(1 / 60);
    sim.advance(1 / 60, timeline.getState(), anchor);
  }
  assert.equal(timeline.getPhase(), 'pour');
  sim.resize(1600, 900);
  const resizedAnchor: RoastCanAnchor = {
    centerX: 800,
    centerY: 470,
    topX: 800,
    topY: 290,
    rimRadiusPx: 56,
    tiltAngleRad: -0.25,
  };
  timeline.step(1 / 60);
  sim.advance(1 / 60, timeline.getState(), resizedAnchor);
  const pouringBeans = sim.beans.filter((b) => b.active && !b.swallowed);
  assert.ok(pouringBeans.some((b) => b.scale < 0.85));

  // Advance to FINISH (5.6 - 6.5 s): zero overlay beans remain, springy shake & golden ring active
  for (let i = 0; i < Math.round(0.75 / (1 / 60)); i++) {
    timeline.step(1 / 60);
    sim.advance(1 / 60, timeline.getState(), resizedAnchor);
  }
  assert.equal(timeline.getPhase(), 'finish');
  assert.equal(sim.getActiveBeanCount(), 0);
  const finishState = timeline.getState();
  assert.ok(finishState.finishRingAlpha > 0.1);
  assert.ok(Math.abs(finishState.canShakeRad) > 0.001 || finishState.canShakeY > 0.001);
  assert.ok(sim.finishParticles.some((p) => p.active && p.kind === 'fizz'));
  assert.ok(sim.finishParticles.some((p) => p.active && p.kind === 'steam'));

  // Advance past 6.5 s -> HERO loop: overlay deactivated and zero beans remain
  for (let i = 0; i < Math.round(1.0 / (1 / 60)); i++) {
    timeline.step(1 / 60);
    sim.advance(1 / 60, timeline.getState(), resizedAnchor);
  }
  assert.equal(timeline.getPhase(), 'hero');
  assert.equal(timeline.getState().overlayActive, false);
  assert.equal(sim.getActiveBeanCount(), 0);
});

test('Play-once per applyToken, click/key skip, item switch cleanup, reduced motion, and 20s idle outro', () => {
  const timeline = new RoastTimeline({ reducedMotion: false });
  const sim = new RoastOverlaySimulation(1280, 720, 7503);
  const anchor = createDefaultCanAnchor(1280, 720);

  // First activation plays sequence
  assert.equal(timeline.activate(1), true);
  assert.equal(timeline.getPhase(), 'rain');
  timeline.step(0.5);
  sim.advance(0.5, timeline.getState(), anchor);
  assert.ok(sim.getActiveBeanCount() > 0);

  // Click / key skips cleanly and removes all overlay beans
  assert.equal(timeline.skipSequence(), true);
  assert.equal(timeline.getPhase(), 'hero');
  sim.advance(0.016, timeline.getState(), anchor);
  assert.equal(sim.getActiveBeanCount(), 0);

  // Re-entering (e.g. scrolling back to view) with SAME applyToken does NOT replay overlay
  assert.equal(timeline.activate(1), false);
  assert.equal(timeline.getPhase(), 'hero');
  assert.equal(timeline.getState().overlayActive, false);

  // Freshly equipping skin increments applyToken -> plays once again
  assert.equal(timeline.activate(2), true);
  assert.equal(timeline.getPhase(), 'rain');
  sim.resetPool();
  timeline.step(0.4);
  sim.advance(0.4, timeline.getState(), anchor);
  assert.ok(sim.getActiveBeanCount() > 0);

  // Switching item / unequipping clears immediately
  timeline.stopAndClear(false);
  assert.equal(timeline.getPhase(), 'idle');
  sim.clearAll();
  assert.equal(sim.getActiveBeanCount(), 0);

  // 20 s without input -> outro dims to espresso brown & shows dusk text; any input restores hero
  timeline.activate(1); // already completed token 1 -> starts in hero
  assert.equal(timeline.getPhase(), 'hero');
  for (let i = 0; i < 190; i++) timeline.step(0.1); // 19.0 s
  assert.equal(timeline.getPhase(), 'hero');
  for (let i = 0; i < 12; i++) timeline.step(0.1); // 20.2 s
  assert.equal(timeline.getPhase(), 'outro');
  for (let i = 0; i < 35; i++) timeline.step(0.1); // 3.5 s outro complete
  assert.equal(timeline.getPhase(), 'dusk');
  const duskState = timeline.getState();
  assert.equal(duskState.espressoDim, 1);
  assert.equal(duskState.outroBeanSettle, 1);
  assert.equal(duskState.duskTextAlpha, 1);

  const wake = timeline.recordInput(false);
  assert.equal(wake.woke, true);
  for (let i = 0; i < 12; i++) timeline.step(0.1); // 1.2 s wake restore
  assert.equal(timeline.getPhase(), 'hero');
  assert.equal(timeline.getState().espressoDim, 0);

  // Reduced motion skips sequence and yields static hero
  timeline.setReducedMotion(true);
  assert.equal(timeline.activate(99), false);
  assert.equal(timeline.getPhase(), 'hero');
  assert.equal(timeline.getState().overlayActive, false);

  // Hero simulation strictly frees all instances when item switches away from coffee
  const heroSim = new RoastHeroSimulation(ROAST_TARGET_ITEM_ID, 9001);
  assert.equal(heroSim.beans.length, ROAST_PHYSICS.heroBeanCount);
  assert.equal(heroSim.droplets.length, ROAST_PHYSICS.heroDropletCount);
  assert.equal(heroSim.steam.length, ROAST_PHYSICS.heroSteamCount);
  assert.ok(ROAST_TIMING.idleBeforeOutroSec === 20);
  heroSim.setActiveItem('classic');
  assert.equal(heroSim.beans.length, 0);
  assert.equal(heroSim.droplets.length, 0);
  assert.equal(heroSim.steam.length, 0);
});
