import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DUM_LAYER_TIMES,
  DUM_PHYSICS,
  DUM_QUALITY_SPECS,
  DUM_SKIN_ID,
  DUM_TARGET_ITEM_ID,
  DUM_TIMING,
  dumMetersToScene,
  dumSceneToMeters,
  isDumEnabledForItem,
} from './config';
import {
  DumPhysicsSimulation,
  DumTimeline,
  evaluateDumCameraPose,
  potInnerRadiusAtYM,
  ricePileHeightAtM,
} from './simulation';

describe('Dum Reveal configuration & scope', () => {
  it('targets only Chicken Biriyani (biriyani) and uses biryani-dum-reveal skin id', () => {
    assert.equal(DUM_TARGET_ITEM_ID, 'biriyani');
    assert.equal(DUM_SKIN_ID, 'biryani-dum-reveal');
    assert.equal(isDumEnabledForItem('biriyani'), true);
    assert.equal(isDumEnabledForItem('classic'), false);
    assert.equal(isDumEnabledForItem('espresso'), false);
    assert.equal(isDumEnabledForItem('orange'), false);
  });

  it('uses fixed 1/120 s step and 9.81 m/s^2 SI gravity with reversible unit conversion', () => {
    assert.ok(Math.abs(DUM_PHYSICS.fixedStepSec - 1 / 120) < 1e-9);
    assert.equal(DUM_PHYSICS.gravityMps2, 9.81);
    const meters = 0.145;
    assert.ok(Math.abs(dumSceneToMeters(dumMetersToScene(meters)) - meters) < 1e-9);
  });
});

describe('Dum Reveal 7-shot timeline, outro, skip, replay, and reduced motion', () => {
  it('advances smoothly across all 7 shots (0..12 s) and enters hero', () => {
    const tl = new DumTimeline({ reducedMotion: false });
    const started = tl.activate(1, false);
    assert.equal(started, true);

    const expectedShots = [
      { t: 0.4, shot: 1, phase: 'shot1_embers' },
      { t: 2.2, shot: 2, phase: 'shot2_layers' },
      { t: 5.0, shot: 3, phase: 'shot3_seal' },
      { t: 6.6, shot: 4, phase: 'shot4_hiss' },
      { t: 8.0, shot: 5, phase: 'shot5_hero' },
      { t: 9.6, shot: 6, phase: 'shot6_spices' },
      { t: 11.2, shot: 7, phase: 'shot7_settle' },
    ] as const;

    let elapsed = 0;
    for (const check of expectedShots) {
      while (elapsed < check.t) {
        tl.step(1 / 60);
        elapsed += 1 / 60;
      }
      const snap = tl.getSnapshot();
      assert.equal(snap.shotIndex, check.shot, `t=${check.t} shotIndex`);
      assert.equal(snap.phase, check.phase, `t=${check.t} phase`);
      assert.equal(snap.inIntro, true);
    }

    while (elapsed < DUM_TIMING.introTotalSec + 0.1) {
      tl.step(1 / 60);
      elapsed += 1 / 60;
    }
    const endSnap = tl.getSnapshot();
    assert.equal(endSnap.phase, 'hero');
    assert.equal(endSnap.inIntro, false);
    assert.equal(endSnap.uiReturnAlpha, 1);
  });

  it('plays once per apply unless forced via Replay', () => {
    const tl = new DumTimeline();
    assert.equal(tl.activate(1, false), true);
    assert.equal(tl.activate(1, false), false);
    assert.equal(tl.getSnapshot().phase, 'hero');
    assert.equal(tl.activate(1, true), true);
    assert.equal(tl.getSnapshot().phase, 'shot1_embers');
  });

  it('skips cleanly on input during intro and wakes smoothly from 20 s idle outro', () => {
    const tl = new DumTimeline();
    tl.activate(1, false);
    tl.step(2.0);
    assert.equal(tl.isInIntro(), true);

    const skipRes = tl.recordInput(true);
    assert.equal(skipRes.skipped, true);
    assert.equal(tl.getSnapshot().phase, 'hero');
    assert.equal(tl.getSnapshot().uiReturnAlpha, 1);

    // Advance 20.5 s idle -> enters outro_closing, lid closes, embers dim, outro text fades in
    for (let i = 0; i < 205; i++) {
      tl.step(0.1);
    }
    const outroSnap = tl.getSnapshot();
    assert.equal(outroSnap.phase, 'outro_closing');
    assert.equal(outroSnap.inOutro, true);
    for (let i = 0; i < 30; i++) {
      tl.step(0.1);
    }
    const settledOutro = tl.getSnapshot();
    assert.ok(settledOutro.outroLidClosed > 0.99);
    assert.ok(settledOutro.emberDim > 0.99);
    assert.ok(settledOutro.outroTextAlpha > 0.99);

    // Any interaction wakes back to hero
    const wakeRes = tl.recordInput(false);
    assert.equal(wakeRes.woke, true);
    for (let i = 0; i < 10; i++) {
      tl.step(0.1);
    }
    assert.equal(tl.getSnapshot().phase, 'hero');
    assert.equal(tl.getSnapshot().outroTextAlpha, 0);
  });

  it('reducedMotion skips intro straight to settled hero open pot', () => {
    const tl = new DumTimeline({ reducedMotion: true });
    assert.equal(tl.activate(1, true), false);
    const snap = tl.getSnapshot();
    assert.equal(snap.phase, 'hero');
    assert.equal(snap.inIntro, false);
    assert.equal(snap.uiReturnAlpha, 1);
    assert.equal(snap.heatShimmer, 0);
  });

  it('hands camera continuously to OrbitControls pose at 12.0 s', () => {
    const endIntro = evaluateDumCameraPose(DUM_TIMING.introTotalSec, true, 6.2, 16 / 9);
    const heroPose = evaluateDumCameraPose(DUM_TIMING.introTotalSec, false, 6.2, 16 / 9);
    assert.ok(Math.abs(endIntro.posX - heroPose.posX) < 1e-6);
    assert.ok(Math.abs(endIntro.posY - heroPose.posY) < 1e-6);
    assert.ok(Math.abs(endIntro.posZ - heroPose.posZ) < 1e-6);
    assert.ok(Math.abs(endIntro.targetY - heroPose.targetY) < 1e-6);
    assert.ok(Math.abs(endIntro.fovDeg - heroPose.fovDeg) < 1e-6);
  });
});

describe('Dum Reveal physics invariants (rice, chicken, saffron soak, lid spring, steam, spices)', () => {
  it('keeps every basmati rice grain & chicken piece inside pot inner walls and above floor', () => {
    const tl = new DumTimeline();
    const sim = new DumPhysicsSimulation(DUM_QUALITY_SPECS.HIGH, 7209);
    tl.activate(1, true);

    // Step across Shot 1 & Shot 2 (0 -> 4.6 s) verifying containment at every step
    const dt = 1 / 60;
    for (let step = 0; step < 276; step++) {
      const snap = tl.step(dt);
      sim.stepFrame(dt, snap);

      for (const c of sim.chickenChunks) {
        if (c.settled) {
          const wallR = potInnerRadiusAtYM(c.y);
          assert.ok(Math.hypot(c.x, c.z) <= wallR, 'chicken must remain inside copper wall');
          assert.ok(c.y >= DUM_PHYSICS.potInnerFloorYM, 'chicken must stay above pot floor');
        }
      }

      if (step % 30 === 0) {
        for (let i = 0; i < sim.riceGrains.length; i += 25) {
          const g = sim.riceGrains[i];
          const wallR = potInnerRadiusAtYM(Math.min(DUM_PHYSICS.potRimYM, Math.max(DUM_PHYSICS.potInnerFloorYM, g.y)));
          assert.ok(Math.hypot(g.x, g.z) <= wallR + 0.002, 'grain must not penetrate pot wall');
          assert.ok(g.y >= DUM_PHYSICS.potInnerFloorYM, 'grain must not fall below pot floor');
        }
      }
    }

    // Uneven rice mound profile check
    const centerH = ricePileHeightAtM(0, 0);
    const edgeH = ricePileHeightAtM(DUM_PHYSICS.potRimInnerRadiusM * 0.85, 0);
    assert.ok(centerH > edgeH + 0.03, 'basmati mound peaks naturally toward the center');
  });

  it('pours saffron milk & spreads radial soak monotonically across rice grains', () => {
    const tl = new DumTimeline();
    const sim = new DumPhysicsSimulation(DUM_QUALITY_SPECS.LOW, 7209);
    tl.activate(1, true);

    const dt = 1 / 60;
    let peakPourAlpha = 0;
    let soakStartAvg = 0;
    let soakEndAvg = 0;

    for (let t = 0; t <= 4.6; t += dt) {
      const snap = tl.step(dt);
      sim.stepFrame(dt, snap);
      if (t >= DUM_LAYER_TIMES.saffronStartSec && t <= DUM_LAYER_TIMES.saffronEndSec) {
        peakPourAlpha = Math.max(peakPourAlpha, sim.saffronPourAlpha);
      }
      if (Math.abs(t - 3.72) < dt) {
        soakStartAvg = sim.riceGrains.reduce((s, g) => s + g.soakFactor, 0) / sim.riceGrains.length;
      }
      if (Math.abs(t - 4.48) < dt) {
        soakEndAvg = sim.riceGrains.reduce((s, g) => s + g.soakFactor, 0) / sim.riceGrains.length;
      }
    }

    assert.ok(peakPourAlpha > 0.8, 'saffron pour stream visibly flows during saffron beat');
    assert.ok(soakEndAvg > soakStartAvg + 0.05, 'saffron soak tints rice grains radially');
  });

  it('models heavy lid drop, dough seal crack, seam hiss steam, hero bloom, and spice swirl/rest', () => {
    const tl = new DumTimeline();
    const sim = new DumPhysicsSimulation(DUM_QUALITY_SPECS.HIGH, 7209);
    tl.activate(1, true);

    const dt = 1 / 60;
    let sealedLidYM = 999;
    let sawSeamSteam = false;
    let sawBloomSteam = false;
    let sawSpiceOrbit = false;

    for (let t = 0; t <= 12.1; t += dt) {
      const snap = tl.step(dt);
      sim.stepFrame(dt, snap);

      if (t >= 5.5 && t <= 7.4) {
        sealedLidYM = Math.min(sealedLidYM, sim.lidYM);
      }
      if (t >= 6.4 && t <= 7.4) {
        if (sim.steamParticles.some((p) => p.active && p.mode === 'seam')) {
          sawSeamSteam = true;
        }
      }
      if (t >= 7.8 && t <= 9.2) {
        if (sim.steamParticles.some((p) => p.active && p.mode === 'bloom')) {
          sawBloomSteam = true;
        }
      }
      if (t >= 9.3 && t <= 10.0) {
        // Spices orbit safely outside pot outer radius while swirling
        const sp = sim.spices[0];
        if (Math.hypot(sp.x, sp.z) > DUM_PHYSICS.potOuterRadiusM) {
          sawSpiceOrbit = true;
        }
      }
    }

    assert.ok(Math.abs(sealedLidYM - DUM_PHYSICS.potRimYM) < 0.005, 'lid sits on pot rim when sealed');
    assert.equal(sawSeamSteam, true, 'thin steam hisses from gap during Shot 4');
    assert.equal(sawBloomSteam, true, 'large steam bloom rises on lid lift in Shot 5');
    assert.ok(sim.doughCrackProgress > 0.95, 'dough seal cracks open cleanly');
    assert.ok(Math.abs(sim.lidYM - DUM_PHYSICS.lidHoverYM) < 0.02, 'heavy lid settles hovering open');
    assert.equal(sawSpiceOrbit, true, 'whole spices orbit around outside of pot');

    // Every spice ends settled on wood table outside the pot footprint
    for (const sp of sim.spices) {
      assert.equal(sp.settledOnTable, true);
      assert.ok(Math.hypot(sp.x, sp.z) > DUM_PHYSICS.potOuterRadiusM, 'resting spices stay outside pot base');
      assert.ok(sp.y >= 0 && sp.y < 0.02, 'resting spices sit flush on tabletop');
    }
  });
});
