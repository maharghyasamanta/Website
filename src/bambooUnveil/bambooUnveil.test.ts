import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BAMBOO_FREQUENCIES_HZ,
  BAMBOO_PHYSICS,
  BAMBOO_QUALITY_SPECS,
  BAMBOO_TIMING,
  BAMBOO_UNVEIL_SKIN_ID,
  MOMOS_TARGET_ITEM_ID,
  bambooMetersToScene,
  bambooSceneToMeters,
  isBambooUnveilEnabledForItem,
} from './config';
import {
  BambooPhysicsSimulation,
  BambooTimeline,
  evaluateBambooCameraPose,
} from './simulation';

describe('Bamboo Unveil configuration & SI invariants', () => {
  it('scopes strictly to Veg Steamed Momos (momos) with skin id momos-bamboo-unveil', () => {
    assert.equal(MOMOS_TARGET_ITEM_ID, 'momos');
    assert.equal(BAMBOO_UNVEIL_SKIN_ID, 'momos-bamboo-unveil');
    assert.equal(isBambooUnveilEnabledForItem('momos'), true);
    assert.equal(isBambooUnveilEnabledForItem('biriyani'), false);
    assert.equal(isBambooUnveilEnabledForItem('classic'), false);
  });

  it('uses fixed 1/120 s step, 9.81 m/s^2 gravity, reversible units, and < 3 Hz flicker frequencies', () => {
    assert.ok(Math.abs(BAMBOO_PHYSICS.fixedStepSec - 1 / 120) < 1e-9);
    assert.equal(BAMBOO_PHYSICS.gravityMps2, 9.81);
    const meters = 0.104;
    assert.ok(Math.abs(bambooSceneToMeters(bambooMetersToScene(meters)) - meters) < 1e-9);

    for (const [name, hz] of Object.entries(BAMBOO_FREQUENCIES_HZ)) {
      assert.ok(hz > 0 && hz < 3.0, `${name} (${hz} Hz) must stay strictly below 3 Hz`);
    }
  });
});

describe('Bamboo Unveil 4-shot timeline, skip, replay, outro & reduced motion', () => {
  it('progresses cleanly across all 4 shots (0..9.0 s) into hero with continuous camera handoff', () => {
    const tl = new BambooTimeline({ reducedMotion: false });
    assert.equal(tl.activate(1, false), true);

    const checks = [
      { t: 0.6, shot: 1, phase: 'shot1_closed' },
      { t: 3.4, shot: 2, phase: 'shot2_lift' },
      { t: 6.2, shot: 3, phase: 'shot3_settle' },
      { t: 8.2, shot: 4, phase: 'shot4_hero_arrive' },
    ] as const;

    let elapsed = 0;
    for (const c of checks) {
      while (elapsed < c.t) {
        tl.step(1 / 60);
        elapsed += 1 / 60;
      }
      const snap = tl.getSnapshot();
      assert.equal(snap.shotIndex, c.shot);
      assert.equal(snap.phase, c.phase);
      assert.equal(snap.inIntro, true);
    }

    while (elapsed < BAMBOO_TIMING.introTotalSec + 0.1) {
      tl.step(1 / 60);
      elapsed += 1 / 60;
    }
    const endSnap = tl.getSnapshot();
    assert.equal(endSnap.phase, 'hero');
    assert.equal(endSnap.inIntro, false);
    assert.equal(endSnap.uiReturnAlpha, 1);

    const endIntroCam = evaluateBambooCameraPose(BAMBOO_TIMING.introTotalSec, true, 6.2, 16 / 9);
    const heroCam = evaluateBambooCameraPose(BAMBOO_TIMING.introTotalSec, false, 6.2, 16 / 9);
    assert.ok(Math.abs(endIntroCam.posX - heroCam.posX) < 1e-6);
    assert.ok(Math.abs(endIntroCam.posY - heroCam.posY) < 1e-6);
    assert.ok(Math.abs(endIntroCam.posZ - heroCam.posZ) < 1e-6);
  });

  it('plays once per apply unless forced via Replay and respects reducedMotion', () => {
    const tl = new BambooTimeline();
    assert.equal(tl.activate(1, false), true);
    assert.equal(tl.activate(1, false), false);
    assert.equal(tl.activate(1, true), true);

    const reduced = new BambooTimeline({ reducedMotion: true });
    assert.equal(reduced.activate(1, true), false);
    assert.equal(reduced.getSnapshot().phase, 'hero');
    assert.equal(reduced.getSnapshot().uiReturnAlpha, 1);
  });

  it('skips cleanly on input and runs 20 s idle outro then wakes back to hero', () => {
    const tl = new BambooTimeline();
    tl.activate(1, false);
    tl.step(1.2);
    assert.equal(tl.recordInput(true).skipped, true);
    assert.equal(tl.getSnapshot().phase, 'hero');

    for (let i = 0; i < 410; i++) tl.step(0.05);
    assert.equal(tl.getSnapshot().phase, 'outro_closing');

    for (let i = 0; i < 60; i++) tl.step(0.05);
    assert.ok(tl.getSnapshot().outroLidClosed > 0.99);
    assert.ok(tl.getSnapshot().outroTextAlpha > 0.99);

    assert.equal(tl.recordInput(false).woke, true);
    assert.equal(tl.getSnapshot().phase, 'hero');
  });
});

describe('Bamboo Unveil physics (lid lift arc & steam phases)', () => {
  it('lifts lid smoothly off basket to upper-left perch while triggering seam hiss then steam burst', () => {
    const tl = new BambooTimeline();
    const sim = new BambooPhysicsSimulation(BAMBOO_QUALITY_SPECS.HIGH, 8421);
    tl.activate(1, true);

    let sawSeam = false;
    let sawBurst = false;
    let peakArcY = 0;

    const dt = 1 / 60;
    for (let t = 0; t <= BAMBOO_TIMING.introTotalSec + 0.1; t += dt) {
      const snap = tl.step(dt);
      sim.stepFrame(dt, snap);
      peakArcY = Math.max(peakArcY, sim.lidY);
      if (t >= 0.6 && t <= 1.8 && sim.steamParticles.some((p) => p.active && p.mode === 'seam')) {
        sawSeam = true;
      }
      if (t >= 2.8 && t <= 4.4 && sim.steamParticles.some((p) => p.active && p.mode === 'burst')) {
        sawBurst = true;
      }
    }

    assert.equal(sawSeam, true, 'thin steam whispers from seam while lid is closed');
    assert.equal(sawBurst, true, 'billowing steam bursts upward when lid lifts');
    assert.ok(peakArcY > 1.2, 'lid arcs clearly above basket rim with zero clipping');
    assert.ok(Math.abs(sim.lidX - BAMBOO_PHYSICS.lidRestXScene) < 0.05);
    assert.ok(Math.abs(sim.lidZ - BAMBOO_PHYSICS.lidRestZScene) < 0.05);
  });
});
