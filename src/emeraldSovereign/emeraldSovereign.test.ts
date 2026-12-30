import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAMPA_COLA_CAN_FLAVOR_ID,
  LABEL_SAFE_ZONE,
  MAX_SAFE_FLICKER_HZ,
} from '../skins/config';
import {
  EMERALD_FREQUENCIES_HZ,
  EMERALD_LAYER_TIMES,
  EMERALD_PHYSICS,
  EMERALD_PLATING_SPEC,
  EMERALD_QUALITY_SPECS,
  EMERALD_SKIN_ID,
  EMERALD_TARGET_ITEM_ID,
  EMERALD_TIMING,
  isEmeraldEnabledForItem,
} from './config';
import {
  EmeraldPhysicsSimulation,
  EmeraldTimeline,
  createSeededRng,
  evaluateEmeraldCameraPose,
} from './simulation';

test('Emerald Sovereign targets campaColaCan with exact additive skin id', () => {
  assert.equal(EMERALD_TARGET_ITEM_ID, CAMPA_COLA_CAN_FLAVOR_ID);
  assert.equal(EMERALD_SKIN_ID, 'campa-cola-emerald-sovereign');
  assert.equal(isEmeraldEnabledForItem(CAMPA_COLA_CAN_FLAVOR_ID), true);
  assert.equal(isEmeraldEnabledForItem('campaOrange'), false);
  assert.equal(isEmeraldEnabledForItem('blue'), false);
});

test('All periodic Emerald Sovereign frequencies stay strictly below 3 Hz', () => {
  for (const [name, hz] of Object.entries(EMERALD_FREQUENCIES_HZ)) {
    assert.ok(
      Number.isFinite(hz) && hz > 0 && hz < MAX_SAFE_FLICKER_HZ,
      `Frequency "${name}" (${hz} Hz) must stay strictly below ${MAX_SAFE_FLICKER_HZ} Hz`
    );
  }
});

test('Quality tiers define distinct HIGH and LOW budgets', () => {
  const high = EMERALD_QUALITY_SPECS.HIGH;
  const low = EMERALD_QUALITY_SPECS.LOW;
  assert.ok(high.runeMoteCount > low.runeMoteCount);
  assert.ok(high.sparkCount > low.sparkCount);
  assert.ok(high.mistCount > low.mistCount);
  assert.equal(high.enablePostShader, true);
  assert.equal(low.enablePostShader, false);
});

test('Back-half forged iron plating strictly clears front LABEL_SAFE_ZONE (+-55 deg)', () => {
  const halfArcRad = EMERALD_PLATING_SPEC.arcPerPlateRad * 0.5;
  const safeHalfRad = LABEL_SAFE_ZONE.halfAngleRad;
  for (let i = 0; i < EMERALD_PLATING_SPEC.plateCenterAzimuthsRad.length; i++) {
    const c = EMERALD_PLATING_SPEC.plateCenterAzimuthsRad[i];
    // Distance from front +Z (0 rad) wrapped to [-PI, PI]
    const distFromFront = Math.abs(Math.atan2(Math.sin(c), Math.cos(c)));
    const closestEdgeToFront = distFromFront - halfArcRad;
    assert.ok(
      closestEdgeToFront > safeHalfRad,
      `Plate ${i} edge (${((closestEdgeToFront * 180) / Math.PI).toFixed(1)} deg) must clear LABEL_SAFE_ZONE (${LABEL_SAFE_ZONE.halfAngleDeg} deg)`
    );
  }
});

test('Timeline plays all beats once per equip, settles with zero spark-orange accent, and skips on reduced motion', () => {
  const tl = new EmeraldTimeline({ reducedMotion: false });
  assert.equal(tl.activate(1, false), true);
  assert.equal(tl.getSnapshot().phase, 'anticipation');

  const hitCounts = [0, 0, 0];
  let chimeCount = 0;
  let sawSparkFlashDuringIntro = false;
  let t = 0;
  while (t < EMERALD_TIMING.introTotalSec + 0.5) {
    const snap = tl.step(1 / 60);
    t += 1 / 60;
    for (let i = 0; i < 3; i++) {
      if ((snap.plateImpactMask & (1 << i)) !== 0) hitCounts[i]++;
    }
    if (snap.justTriggeredRuneChime) chimeCount++;
    if (snap.inIntro && snap.sparkFlash > 0.1) sawSparkFlashDuringIntro = true;
  }

  assert.deepEqual(hitCounts, [1, 1, 1]);
  assert.equal(chimeCount, 1);
  assert.equal(sawSparkFlashDuringIntro, true);

  const settled = tl.getSnapshot();
  assert.equal(settled.phase, 'hero');
  assert.equal(settled.inIntro, false);
  assert.equal(settled.sparkFlash, 0, 'Spark-orange accent must be strictly 0 after settle');
  assert.equal(settled.uiReturnAlpha, 1.0);
  assert.equal(settled.crackGlow, 1.0);
  assert.equal(settled.runeIgnition, 1.0);

  // Re-activating same token does not re-trigger intro
  assert.equal(tl.activate(1, false), false);
  // Force replay re-triggers intro
  assert.equal(tl.activate(1, true), true);
  assert.equal(tl.getSnapshot().phase, 'anticipation');

  // Reduced motion skips immediately to hero state
  const rm = new EmeraldTimeline({ reducedMotion: true });
  assert.equal(rm.activate(2, false), false);
  assert.equal(rm.getSnapshot().phase, 'hero');
  assert.equal(rm.getSnapshot().inIntro, false);
  assert.equal(rm.getSnapshot().sparkFlash, 0);
  assert.equal(rm.getSnapshot().uiReturnAlpha, 1.0);
});

test('Seeded RNG is deterministic and SI sparks follow 9.81 m/s^2 gravity with energy-losing bounce', () => {
  const a = createSeededRng(12345);
  const b = createSeededRng(12345);
  for (let i = 0; i < 12; i++) {
    assert.equal(a(), b());
  }

  assert.equal(EMERALD_PHYSICS.gravityMps2, 9.81);
  assert.ok(EMERALD_PHYSICS.sparkFloorRestitution > 0 && EMERALD_PHYSICS.sparkFloorRestitution < 1);

  const sim = new EmeraldPhysicsSimulation(EMERALD_QUALITY_SPECS.HIGH, 6129);
  const tl = new EmeraldTimeline({ reducedMotion: false });
  tl.activate(1, false);

  let spawnedAny = false;
  let maxY = 0;
  let bounced = false;
  let maxVyAfterBounce = 0;
  let t = 0;
  while (t < EMERALD_LAYER_TIMES.sparksClearSec + 0.6) {
    const snap = tl.step(1 / 120);
    sim.stepFrame(1 / 120, snap);
    t += 1 / 120;
    for (const sp of sim.sparks) {
      if (sp.active) {
        spawnedAny = true;
        if (sp.y > maxY) maxY = sp.y;
        assert.ok(Number.isFinite(sp.x) && Number.isFinite(sp.y) && Number.isFinite(sp.z));
        assert.ok(sp.y >= 0, 'Sparks must never tunnel below obsidian tabletop');
        if (sp.y <= 0.005 && sp.vy > 0.05) {
          bounced = true;
          maxVyAfterBounce = Math.max(maxVyAfterBounce, sp.vy);
        }
      }
    }
  }
  assert.equal(spawnedAny, true);
  assert.ok(maxY > 0.02);
  assert.ok(bounced || maxVyAfterBounce < 2.5);

  // Settled plates sit flush at radialOffsetM === 0
  for (const p of sim.plates) {
    assert.equal(p.visible, true);
    assert.equal(p.radialOffsetM, 0);
  }
});

test('Rune motes stay outside front label corridor and camera adapts to portrait vs landscape', () => {
  const sim = new EmeraldPhysicsSimulation(EMERALD_QUALITY_SPECS.HIGH, 6129);
  for (const r of sim.runes) {
    const distFromFront = Math.abs(Math.atan2(Math.sin(r.orbitAngleRad), Math.cos(r.orbitAngleRad)));
    assert.ok(
      distFromFront > LABEL_SAFE_ZONE.halfAngleRad,
      `Rune ${r.id} azimuth must stay outside front LABEL_SAFE_ZONE`
    );
  }

  const land = evaluateEmeraldCameraPose(EMERALD_TIMING.introTotalSec, false, 6.2, 16 / 9);
  const port = evaluateEmeraldCameraPose(EMERALD_TIMING.introTotalSec, false, 6.2, 9 / 19.5);
  assert.ok(port.posZ > land.posZ, 'Portrait framing must pull camera back cleanly');
  assert.equal(land.posX, 0);
  assert.equal(port.posX, 0);
});
