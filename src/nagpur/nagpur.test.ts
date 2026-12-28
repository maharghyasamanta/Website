import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NAGPUR_CAN_HEIGHT_M,
  NAGPUR_CRATE_TOP_Y_M,
  NAGPUR_PHYSICS,
  NAGPUR_TARGET_ITEM_ID,
  NAGPUR_TIER_SPECS,
  NAGPUR_TIMING,
  isNagpurEnabledForItem,
} from './config';
import {
  NagpurQualityGovernor,
  NagpurSimulation,
  NagpurTimeline,
  computeDropletStretch,
  computeLabelAndCanSteering,
  snapRefreshRateHz,
} from './simulation';

function stepTimeline(tl: NagpurTimeline, seconds: number, dt = 1 / 60) {
  const steps = Math.ceil(seconds / dt);
  let burstCount = 0;
  let exitCompleted = false;
  for (let i = 0; i < steps; i++) {
    const ev = tl.step(Math.min(dt, seconds - i * dt));
    if (ev.triggerCrownBurst) burstCount++;
    if (ev.exitComplete) exitCompleted = true;
  }
  return { burstCount, exitCompleted };
}

test('Nagpur Sunrise timeline runs exact 3.0s intro phases, skip, 20s idle, 4.0s outro, 1.0s wake, and 0.4s exit', () => {
  const tl = new NagpurTimeline({ reducedMotion: false });
  assert.equal(tl.getPhase(), 'intro');

  // 0.0–1.0 s: dark orchard cool blue
  stepTimeline(tl, 0.5);
  const sBlue = tl.getSnapshot();
  assert.ok(sBlue.coolBlueWeight > 0.9, 'cool blue dominates early intro');
  assert.equal(sBlue.sunHeight, 0);

  // 1.0–2.2 s: sunrise & rim sweep up both can edges
  stepTimeline(tl, 1.1); // t = 1.6 s
  const sRise = tl.getSnapshot();
  assert.ok(sRise.sunHeight > 0.3 && sRise.sunHeight < 0.75, 'sun rising smoothly');
  assert.ok(sRise.rimSweep > 0.3 && sRise.rimSweep < 0.75, 'rim sweeping smoothly');

  // 2.2–3.0 s: orange splits and crown burst fires once
  const burstRes = stepTimeline(tl, 1.45); // t = 3.05 s -> enters hero
  assert.equal(burstRes.burstCount, 1, 'juice crown burst fires exactly once at split');
  assert.equal(tl.getPhase(), 'hero');

  // 20 s without input starts 4.0 s outro
  stepTimeline(tl, NAGPUR_TIMING.idleBeforeOutroSec + 0.05);
  assert.equal(tl.getPhase(), 'outro');

  // 3.0–4.0 s outro fades in "Until the next sunrise." text and settles blossoms
  stepTimeline(tl, 3.5);
  const sOutro = tl.getSnapshot();
  assert.ok(sOutro.blossomSettle > 0.95, 'blossoms settled onto crate');
  assert.ok(sOutro.duskTextAlpha > 0.4 && sOutro.duskTextAlpha < 0.85, 'dusk text fading in 3-4s');
  assert.ok(sOutro.wholeOrangeVisibility > 0.9, 'slices merged back into whole orange');

  stepTimeline(tl, 0.6); // completes 4.0 s outro -> holds dusk
  assert.equal(tl.getPhase(), 'dusk');
  assert.equal(tl.getSnapshot().duskTextAlpha, 1);

  // Any input during dusk plays 1.0 s sunrise back to hero
  assert.equal(tl.recordInput(false), true);
  assert.equal(tl.getPhase(), 'waking');
  stepTimeline(tl, NAGPUR_TIMING.wakeSunriseSec + 0.05);
  assert.equal(tl.getPhase(), 'hero');

  // Skip intro works immediately
  tl.reset();
  assert.equal(tl.isIntroActive(), true);
  assert.equal(tl.skipIntro(), true);
  assert.equal(tl.getPhase(), 'hero');

  // 0.4 s fade-out before disposing GPU resources
  tl.beginExit();
  assert.equal(tl.isExiting(), true);
  stepTimeline(tl, 0.2);
  const midFade = tl.getSnapshot().exitAlpha;
  assert.ok(midFade > 0.35 && midFade < 0.65, `expected mid fade alpha ~0.5, got ${midFade}`);
  const endExit = stepTimeline(tl, 0.25);
  assert.equal(endExit.exitCompleted, true);
  assert.equal(tl.getPhase(), 'disposed');
  assert.equal(tl.getSnapshot().exitAlpha, 0);
});

test('Reduced motion renders still golden-hour hero with no intro or outro', () => {
  const tl = new NagpurTimeline({ reducedMotion: true });
  assert.equal(tl.getPhase(), 'hero');
  const s = tl.getSnapshot();
  assert.equal(s.sunHeight, 1);
  assert.equal(s.sliceSplit, 1);
  assert.equal(s.duskTextAlpha, 0);
  stepTimeline(tl, 30);
  assert.equal(tl.getPhase(), 'hero', 'never enters outro under reduced motion');
});

test('Strict item scoping and cleanup yields zero bodies on every non-campaOrange item', () => {
  const otherItems = [
    'classic',
    'zeroLime',
    'campa',
    'campaLemon',
    'campaColaCan',
    'coffee',
    'biriyani',
    'bengali',
  ];
  const sim = new NagpurSimulation({
    itemId: NAGPUR_TARGET_ITEM_ID,
    spec: NAGPUR_TIER_SPECS.HIGH,
    seed: 101,
  });
  assert.ok(sim.slices.length >= 4 && sim.slices.length <= 5);
  assert.ok(sim.blossoms.length >= 5 && sim.blossoms.length <= 7);
  assert.ok(sim.leaves.length >= 6 && sim.leaves.length <= 8);

  for (const id of otherItems) {
    assert.equal(isNagpurEnabledForItem(id), false);
    sim.setActiveItem(id);
    assert.equal(sim.slices.length, 0, `${id} should have zero slices`);
    assert.equal(sim.blossoms.length, 0, `${id} should have zero blossoms`);
    assert.equal(sim.leaves.length, 0, `${id} should have zero leaves`);
    assert.equal(sim.droplets.length, 0, `${id} should have zero droplets`);
    assert.equal(sim.condensation.length, 0, `${id} should have zero condensation drops`);
    assert.equal(sim.fireflies.length, 0, `${id} should have zero fireflies`);
  }
});

test('Juice droplets obey gravity 9.81 m/s^2, quadratic drag, volume-preserving stretch, and splash on crate', () => {
  for (const speed of [0, 0.25, 0.8, 1.6, 3.2, 10]) {
    const st = computeDropletStretch(speed);
    const vol = st.scaleParallel * st.scalePerp * st.scalePerp;
    assert.ok(Math.abs(vol - 1.0) < 1e-6, `volume not conserved at speed=${speed}: ${vol}`);
  }

  const sim = new NagpurSimulation({
    itemId: NAGPUR_TARGET_ITEM_ID,
    spec: NAGPUR_TIER_SPECS.HIGH,
    seed: 77,
  });
  const heroSnap = new NagpurTimeline({ reducedMotion: true }).getSnapshot();

  // Launch a single controlled droplet straight down from 0.10 m and verify gravity + drag
  const d = sim.droplets[0];
  d.active = true;
  d.pos = { x: 0.08, y: 0.10, z: 0 };
  d.vel = { x: 0, y: 0, z: 0 };
  d.baseRadiusM = 0.0025;
  d.life = 0;
  d.maxLife = 2;

  const dt = NAGPUR_PHYSICS.fixedDt;
  sim.stepFixed(dt, heroSnap);
  assert.ok(
    Math.abs(d.vel.y - -NAGPUR_PHYSICS.gravityMps2 * dt) < 0.005,
    `first step vy should match -g*dt, got ${d.vel.y}`
  );

  // Advance until it strikes the wet wooden crate and creates a splash ring
  let hitSplash = false;
  for (let i = 0; i < 60; i++) {
    sim.stepFixed(dt, heroSnap);
    if (sim.splashes.some((sp) => sp.active)) {
      hitSplash = true;
      break;
    }
  }
  assert.equal(d.active, false, 'droplet retired on hitting crate');
  assert.equal(hitSplash, true, 'splash ring spawned when droplet hit crate');

  // Verify quadratic drag slows horizontal high-speed drop relative to drag-free motion
  const d2 = sim.droplets[1];
  d2.active = true;
  d2.pos = { x: 0.05, y: 0.12, z: 0 };
  d2.vel = { x: 5.0, y: 0, z: 0 };
  d2.baseRadiusM = 0.002;
  d2.life = 0;
  d2.maxLife = 2;
  sim.stepFixed(dt, heroSnap);
  assert.ok(d2.vel.x < 5.0, 'quadratic air drag must decelerate horizontal velocity');
});

test('Label & can steering smoothly clears front CAMPA label without teleporting', () => {
  // Right in front of the CAMPA label -> pushes laterally away & stays speed/accel bounded
  const steer = computeLabelAndCanSteering({ x: 0.01, y: 0.065, z: 0.032 }, 0.018);
  assert.ok(steer.ax > 0, 'pushes +X when x >= 0 inside front label zone');
  assert.ok(
    Math.hypot(steer.ax, steer.ay, steer.az) <= NAGPUR_PHYSICS.steerMaxAccelMps2 + 1e-6,
    'steering acceleration stays bounded'
  );

  // Run 1200 hero steps (~10 s) and check all slices stay outside can core and label box
  const sim = new NagpurSimulation({
    itemId: NAGPUR_TARGET_ITEM_ID,
    spec: NAGPUR_TIER_SPECS.ULTRA,
    seed: 42,
  });
  const tl = new NagpurTimeline({ reducedMotion: true });
  const snap = tl.getSnapshot();
  let violations = 0;
  let totalSamples = 0;
  for (let i = 0; i < 1200; i++) {
    sim.stepFixed(NAGPUR_PHYSICS.fixedDt, snap);
    if (i > 120 && i % 4 === 0) {
      for (const s of sim.slices) {
        totalSamples++;
        const inFrontLabel =
          s.pos.z > 0.015 &&
          Math.abs(s.pos.x) < 0.04 &&
          s.pos.y > NAGPUR_PHYSICS.labelMinYM &&
          s.pos.y < NAGPUR_PHYSICS.labelMaxYM;
        if (inFrontLabel) violations++;
      }
    }
  }
  const coverRate = violations / Math.max(1, totalSamples);
  assert.ok(coverRate <= 0.02, `expected <= 2% label overlap rate, got ${(coverRate * 100).toFixed(2)}%`);

  // Verify blossoms & leaves settle onto crate during outro
  const outroSnap = { ...snap, phase: 'outro' as const, blossomSettle: 1, sliceSplit: 0 };
  for (let i = 0; i < 360; i++) {
    sim.stepFixed(NAGPUR_PHYSICS.fixedDt, outroSnap);
  }
  for (const b of sim.blossoms) {
    assert.ok(b.pos.y < NAGPUR_CRATE_TOP_Y_M + 0.015, 'blossoms settle low onto crate');
  }
  assert.ok(NAGPUR_CAN_HEIGHT_M > 0.12 && NAGPUR_CAN_HEIGHT_M < 0.14);
});

test('Tap can wobble oscillates and settles, and condensation grows & slides', () => {
  const sim = new NagpurSimulation({
    itemId: NAGPUR_TARGET_ITEM_ID,
    spec: NAGPUR_TIER_SPECS.MID,
    seed: 9,
  });
  const snap = new NagpurTimeline({ reducedMotion: true }).getSnapshot();
  const initialDropR = sim.condensation[0].radiusM;
  sim.triggerCanTap();
  assert.equal(sim.zestMistPulse, 1.0);
  for (let i = 0; i < 360; i++) {
    sim.stepFixed(NAGPUR_PHYSICS.fixedDt, snap);
  }
  assert.ok(Math.abs(sim.wobbleAngleZ) < 0.08, 'damped wobble settles smoothly');
  assert.ok(sim.zestMistPulse < 0.01, 'zest mist fades out smoothly');
  assert.ok(sim.condensation[0].radiusM >= initialDropR || sim.condensation[0].sliding);
});

test('Quality governor measures real refresh rate and steps both down and up', () => {
  assert.equal(snapRefreshRateHz(16.6), 60);
  assert.equal(snapRefreshRateHz(11.1), 90);
  assert.equal(snapRefreshRateHz(8.3), 120);
  assert.equal(snapRefreshRateHz(6.9), 144);

  const gov = new NagpurQualityGovernor('HIGH');
  // Real 60 Hz display cadence (16.6 ms vsync)
  for (let i = 0; i < 12; i++) gov.recordDisplayIntervalMs(16.6);
  assert.equal(gov.getRefreshRateHz(), 60);

  // Feed 60 Hz slow frames (~24 ms) -> steps DOWN
  let steppedDown = false;
  for (let i = 0; i < 120; i++) {
    const res = gov.recordFrame(24, 0.05);
    if (res.changed && res.tier === 'MID') steppedDown = true;
  }
  assert.equal(steppedDown, true, 'steps down when frame times exceed 60 Hz budget');

  // Feed fast render times (~10 ms, well under 60 Hz budget) -> steps UP
  let steppedUp = false;
  for (let i = 0; i < 200; i++) {
    const res = gov.recordFrame(10, 0.05);
    if (res.changed && res.tier === 'HIGH') steppedUp = true;
  }
  assert.equal(steppedUp, true, 'steps back up when frame headroom recovers on 60 Hz');

  // Real 120 Hz display cadence (8.3 ms vsync) -> 12 ms frame time now triggers step DOWN
  const gov120 = new NagpurQualityGovernor('HIGH');
  for (let i = 0; i < 12; i++) gov120.recordDisplayIntervalMs(8.3);
  assert.equal(gov120.getRefreshRateHz(), 120);
  let downOn120 = false;
  for (let i = 0; i < 120; i++) {
    const res = gov120.recordFrame(12, 0.05);
    if (res.changed && res.tier === 'MID') downOn120 = true;
  }
  assert.equal(downOn120, true, '12 ms frames exceed 120 Hz budget and step down');
});
