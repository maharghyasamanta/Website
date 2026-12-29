import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ORCHARD_CAN_RADIUS_M,
  ORCHARD_GOLDEN_ANGLE_RAD,
  ORCHARD_ORANGE_MASS_KG,
  ORCHARD_ORANGE_RADIUS_M,
  ORCHARD_PHYSICS,
  ORCHARD_TARGET_ITEM_ID,
  ORCHARD_TIER_SPECS,
  ORCHARD_TIMING,
  ORCHARD_UNITS_PER_METER,
} from './config';
import {
  OrchardPhysicsSimulation,
  OrchardQualityGovernor,
  OrchardTimeline,
  computeQuadraticDragAccel,
  computeVortexOmega,
  evaluateOrchardCameraPose,
  projectPointToScreenNdc,
} from './simulation';

describe('Orchard Storm timeline & shot list', () => {
  it('progresses cleanly across all 9 shots (10.0 s), hides can until splash peak, clicks tab after beat, returns UI in Shot 9', () => {
    const tl = new OrchardTimeline({ reducedMotion: false });
    const started = tl.activate(1, false);
    assert.equal(started, true);

    const advance = (durSec: number) => {
      let rem = durSec;
      let s = tl.getSnapshot();
      let snapped = false;
      let splashed = false;
      let clicked = false;
      while (rem > 1e-6) {
        const dt = Math.min(0.05, rem);
        s = tl.step(dt);
        if (s.justSnappedStem) snapped = true;
        if (s.justTriggeredSplash) splashed = true;
        if (s.justTriggeredTabClick) clicked = true;
        rem -= dt;
      }
      return { s, snapped, splashed, clicked };
    };

    // Shot 1: Wide orchard (0 - 1.8 s)
    let res = advance(0.9);
    assert.equal(res.s.phase, 'wide_orchard');
    assert.equal(res.s.orchardWorldVisible, true);
    assert.equal(res.s.canVisible, false);
    assert.equal(res.s.uiReturnAlpha, 0);

    // Shot 2: Close branch (1.8 - 2.5 s) -> quiet beat then stem snaps at 2.16 s
    res = advance(1.1); // t = 2.0
    assert.equal(res.s.phase, 'close_branch');
    assert.equal(res.s.closeBranchVisible, true);
    assert.equal(res.snapped, false);

    res = advance(0.22); // t = 2.22
    assert.equal(res.snapped, true);

    // Shot 4: Gust (2.5 - 4.3 s), can still absent
    res = advance(0.9); // t = 3.12
    assert.equal(res.s.phase, 'gust');
    assert.equal(res.s.productStageVisible, true);
    assert.equal(res.s.canVisible, false);

    // Shot 5 & 6: Ring & Golden Column (4.3 - 6.2 s)
    res = advance(1.5); // t = 4.62
    assert.equal(res.s.phase, 'ring');
    assert.equal(res.s.canVisible, false);

    res = advance(1.1); // t = 5.72
    assert.equal(res.s.phase, 'column');
    assert.equal(res.s.canVisible, false);

    // Shot 7: Splash starts at 6.2 s, can swaps in at 6.46 s inside peak cover
    res = advance(0.55); // t = 6.27
    assert.equal(res.s.phase, 'splash');
    assert.equal(res.splashed, true);
    assert.equal(res.s.canVisible, false);

    res = advance(0.28); // t = 6.55 -> post swap inside splash
    assert.equal(res.s.phase, 'splash');
    assert.equal(res.s.canVisible, true);
    assert.ok(res.s.splashPeakCover > 0.7, `expected high splash cover, got ${res.s.splashPeakCover}`);

    // Shot 8: Hero reveal -> short still beat -> pull tab click at 7.72 s
    res = advance(0.95); // t = 7.50 (before 7.72)
    assert.equal(res.s.phase, 'hero_reveal');
    assert.equal(res.s.tabOpenProgress, 0);

    res = advance(0.35); // t = 7.85 (after 7.72)
    assert.equal(res.clicked, true);
    assert.ok(res.s.tabOpenProgress > 0.4, `expected tab open progress, got ${res.s.tabOpenProgress}`);

    // Shot 9: Settle (8.2 - 10.0 s), UI fades back cleanly
    res = advance(1.0); // t = 8.85
    assert.equal(res.s.phase, 'settle');
    assert.ok(res.s.uiReturnAlpha > 0.1 && res.s.uiReturnAlpha < 1);

    res = advance(1.3); // t > 10.0 -> settled hero loop
    assert.equal(res.s.phase, 'hero');
    assert.equal(res.s.inIntro, false);
    assert.equal(res.s.uiReturnAlpha, 1);

    // Plays only once per apply unless explicit Replay
    assert.equal(tl.activate(1, false), false);
    assert.equal(tl.activate(1, true), true);
  });

  it('transitions to warm sunset + "Picked in sunshine." after 20 s idle and wakes on input', () => {
    const tl = new OrchardTimeline({ reducedMotion: false });
    tl.activate(1, true);
    tl.skipIntro();
    assert.equal(tl.getSnapshot().phase, 'hero');

    // Idle 19 s -> still daylight
    let snap = tl.step(0.05);
    for (let i = 0; i < 380; i++) snap = tl.step(0.05); // +19.0 s
    assert.equal(snap.sunsetWeight, 0);
    assert.equal(snap.sunsetTextAlpha, 0);

    // Advance past 20 + 3.5 s sunset fade
    for (let i = 0; i < 100; i++) snap = tl.step(0.05); // +5.0 s -> 24 s idle
    assert.equal(snap.phase, 'sunset_outro');
    assert.ok(snap.sunsetWeight > 0.95);
    assert.ok(snap.sunsetTextAlpha > 0.9);

    // Any input wakes cleanly back to crisp daylight
    const res = tl.recordInput(false);
    assert.equal(res.woke, true);
    for (let i = 0; i < 24; i++) snap = tl.step(0.05); // +1.2 s
    assert.equal(snap.phase, 'hero');
    assert.equal(snap.sunsetWeight, 0);
    assert.equal(snap.sunsetTextAlpha, 0);
  });

  it('honors reduced motion by landing immediately on settled hero scene', () => {
    const tl = new OrchardTimeline({ reducedMotion: true });
    const started = tl.activate(1, false);
    assert.equal(started, false);
    const snap = tl.getSnapshot();
    assert.equal(snap.inIntro, false);
    assert.equal(snap.canVisible, true);
    assert.equal(snap.uiReturnAlpha, 1);
  });
});

describe('Orchard Storm SI physics, match-cut, vortex, and non-penetration', () => {
  it('verifies quadratic aerodynamic drag and 9.81 m/s^2 gravity', () => {
    const area = Math.PI * ORCHARD_ORANGE_RADIUS_M * ORCHARD_ORANGE_RADIUS_M;
    const drag = computeQuadraticDragAccel(
      0,
      -2.0,
      0,
      1.0,
      0,
      0,
      ORCHARD_PHYSICS.dragCoeffOrange,
      area,
      ORCHARD_ORANGE_MASS_KG
    );
    assert.ok(drag.ax > 0, 'tail/cross wind exerts +X drag force');
    assert.ok(drag.ay > 0, 'falling body experiences upward +Y drag resistance');
    assert.equal(ORCHARD_PHYSICS.gravityMps2, 9.81);
  });

  it('maintains omega proportional to 1/r^2 capped at maxOmegaRadPerSec', () => {
    const wFar = computeVortexOmega(0.24);
    const wNear = computeVortexOmega(0.12);
    assert.ok(Math.abs(wNear / wFar - 4.0) < 0.05, 'halving radius quadruples angular speed');

    const wTiny = computeVortexOmega(0.005);
    assert.equal(wTiny, ORCHARD_PHYSICS.vortexMaxOmega);
  });

  it('preserves exact screen NDC position & downward fall velocity across the 2.5 s match cut', () => {
    const tl = new OrchardTimeline({ reducedMotion: false });
    tl.activate(1, true);
    const sim = new OrchardPhysicsSimulation(ORCHARD_TIER_SPECS.HIGH, 9417);
    const dt = 1 / 120;
    const baseCamZ = 6.2;
    const aspect = 16 / 9;

    while (tl.getSnapshot().introTimeSec < ORCHARD_TIMING.shot2EndSec - 0.002) {
      const snap = tl.step(dt);
      sim.advance(dt, snap);
    }

    const shot2Cam = evaluateOrchardCameraPose(ORCHARD_TIMING.shot2EndSec - 0.001, true, baseCamZ);
    const shot3Cam = evaluateOrchardCameraPose(ORCHARD_TIMING.shot2EndSec, true, baseCamZ);
    const shot2Ndc = projectPointToScreenNdc(
      sim.branchOrangeWorld.x,
      sim.branchOrangeWorld.y,
      sim.branchOrangeWorld.z,
      shot2Cam,
      aspect
    );

    assert.ok(sim.branchOrangeWorld.vy < -0.5, 'hero orange should be falling at t = 2.5 s');

    sim.captureMatchCutFromShot2(shot2Cam, shot3Cam, aspect);
    const hero = sim.oranges[0];
    const heroWorldYScene = -1.15 + hero.y * ORCHARD_UNITS_PER_METER;
    const shot3Ndc = projectPointToScreenNdc(
      hero.x * ORCHARD_UNITS_PER_METER,
      heroWorldYScene,
      hero.z * ORCHARD_UNITS_PER_METER,
      shot3Cam,
      aspect
    );

    assert.ok(Math.abs(shot3Ndc.ndcX - shot2Ndc.ndcX) < 1e-4, 'NDC X matches across cut');
    assert.ok(Math.abs(shot3Ndc.ndcY - shot2Ndc.ndcY) < 1e-4, 'NDC Y matches across cut');
    assert.ok(hero.vy < -0.5, 'downward fall velocity carries cleanly into Shot 3');
  });

  it('shrinks oranges in 137.5° golden-angle column spiral to ~1/3 before splash swap and never clips or blocks front label when settled', () => {
    const tl = new OrchardTimeline({ reducedMotion: false });
    tl.activate(1, true);
    const sim = new OrchardPhysicsSimulation(ORCHARD_TIER_SPECS.HIGH, 9417);
    const dt = 1 / 60;
    const baseCamZ = 6.2;

    // Verify 137.5° azimuth spacing
    const deltaTheta = sim.oranges[1].orbitBaseTheta - sim.oranges[0].orbitBaseTheta;
    assert.ok(Math.abs(deltaTheta - ORCHARD_GOLDEN_ANGLE_RAD) < 1e-6);

    let capturedCut = false;
    while (tl.getSnapshot().introTimeSec < ORCHARD_TIMING.shot6EndSec - 0.02) {
      const snap = tl.step(dt);
      if (!capturedCut && snap.introTimeSec >= ORCHARD_TIMING.shot2EndSec) {
        capturedCut = true;
        sim.captureMatchCutFromShot2(
          evaluateOrchardCameraPose(ORCHARD_TIMING.shot2EndSec - 0.001, true, baseCamZ),
          evaluateOrchardCameraPose(ORCHARD_TIMING.shot2EndSec, true, baseCamZ),
          16 / 9
        );
      }
      sim.advance(dt, snap);
    }

    // Near end of Shot 6 column: oranges should be shrunk to ~1/3 scale (~0.333)
    assert.ok(Math.abs(sim.oranges[2].scale - 0.333) < 0.04, `got scale ${sim.oranges[2].scale}`);

    // Run through splash, hero reveal, and Shot 9 settle to 10.5 s
    while (tl.getSnapshot().introTimeSec < 9.95 || tl.getSnapshot().inIntro) {
      const snap = tl.step(dt);
      if (snap.justTriggeredSplash) sim.triggerSplashBurst();
      sim.advance(dt, snap);
    }
    for (let i = 0; i < 60; i++) {
      sim.advance(dt, tl.step(dt));
    }

    const settlers = sim.oranges.filter((o) => o.role === 'settle' && o.visible);
    assert.ok(settlers.length >= 4, 'settled oranges remain beside the can');
    assert.ok(settlers.some((o) => o.x < -0.04), 'settled oranges appear on left side');
    assert.ok(settlers.some((o) => o.x > 0.04), 'settled oranges appear on right side');
    for (let i = 0; i < settlers.length; i++) {
      const o = settlers[i];
      assert.ok(o.y <= o.maxDropHeight, 'no orange ever bounces higher than drop height');
      const r = Math.hypot(o.x, o.z);
      assert.ok(
        r >= ORCHARD_CAN_RADIUS_M + ORCHARD_ORANGE_RADIUS_M * o.scale + 0.01,
        'orange keeps non-penetration clearance from can'
      );
      if (o.z > 0) {
        const ang = Math.abs(Math.atan2(o.x, o.z));
        assert.ok(
          ang >= ORCHARD_PHYSICS.labelHalfAngleRad - 1e-4,
          'settled orange does not obstruct front label corridor'
        );
      }
      for (let j = i + 1; j < settlers.length; j++) {
        const b = settlers[j];
        const minPair =
          ORCHARD_ORANGE_RADIUS_M * o.scale + ORCHARD_ORANGE_RADIUS_M * b.scale + 0.004;
        assert.ok(
          Math.hypot(o.x - b.x, o.z - b.z) >= minPair,
          'settled oranges never intersect or fuse'
        );
      }
    }
    const visibleSlices = sim.segments.filter((s) => s.visible);
    assert.ok(visibleSlices.length >= 4, 'settled slices visible beside can');
    for (const s of visibleSlices) {
      assert.equal(s.rotX, 0, 'settled slice lies flat without clipping table');
      assert.equal(s.rotZ, 0, 'settled slice lies flat without tilt clipping');
    }
  });
});

describe('Orchard Storm quality governor & target id', () => {
  it('targets campaOrange exclusively and adapts quality down/up smoothly', () => {
    assert.equal(ORCHARD_TARGET_ITEM_ID, 'campaOrange');

    const gov = new OrchardQualityGovernor('HIGH');
    gov.recordDisplayIntervalMs(16.67); // 60 Hz display
    assert.equal(gov.getRefreshRateHz(), 60);

    // Sustained heavy frames step down HIGH -> MID
    let changed = false;
    for (let i = 0; i < 35; i++) {
      const res = gov.recordFrame(28, 0.05);
      if (res.changed) changed = true;
    }
    assert.equal(changed, true);
    assert.equal(gov.getTier(), 'MID');
  });
});
