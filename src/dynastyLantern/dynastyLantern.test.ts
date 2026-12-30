/**
 * Pure unit tests for the "Dynasty Lantern" Legendary HOLO skin
 * (Veg Steamed Momos: flavor `momos`, skin id `momos-dynasty-lantern`).
 * ZERO Three.js imports so this runs directly under `node:test`.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAMBOO_UNVEIL_SKIN_ID,
  DYNASTY_LANTERN_SKIN_ID as CATALOG_DYNASTY_ID,
  MOMOS_FLAVOR_ID,
  getCatalogById,
  getCatalogForItem,
} from '../skins/catalog';
import {
  DYNASTY_BUDGETS,
  DYNASTY_FREQUENCIES_HZ,
  DYNASTY_LANTERN_SKIN_ID,
  DYNASTY_LAYER_TIMES,
  DYNASTY_MAX_SAFE_FLICKER_HZ,
  DYNASTY_PALETTE,
  DYNASTY_PHYSICS,
  DYNASTY_QUALITY_SPECS,
  DYNASTY_TABLE_TOP_Y_SCENE,
  DYNASTY_TARGET_ITEM_ID,
  MOMOS_DYNASTY_TIMING,
  dynastyMetersToScene,
  isDynastyLanternEnabledForItem,
} from './config';
import {
  DynastyPhysicsSimulation,
  DynastyTimeline,
  evaluateDynastyCameraPose,
  evaluateSerpentineSpine,
} from './simulation';

test('Dynasty Lantern catalog metadata is strictly additive and Legendary HOLO', () => {
  assert.equal(DYNASTY_LANTERN_SKIN_ID, 'momos-dynasty-lantern');
  assert.equal(CATALOG_DYNASTY_ID, DYNASTY_LANTERN_SKIN_ID);
  assert.equal(DYNASTY_TARGET_ITEM_ID, MOMOS_FLAVOR_ID);
  assert.equal(isDynastyLanternEnabledForItem('momos'), true);
  assert.equal(isDynastyLanternEnabledForItem('biriyani'), false);

  const entry = getCatalogById(DYNASTY_LANTERN_SKIN_ID);
  assert.ok(entry, 'Dynasty Lantern must be registered in SKIN_CATALOG');
  assert.equal(entry.name, 'Dynasty Lantern');
  assert.equal(entry.targetItemId, MOMOS_FLAVOR_ID);
  assert.equal(entry.tier, 'HOLO');
  assert.ok(
    entry.subtitle.startsWith('Legendary'),
    `Subtitle should start with "Legendary", got: ${entry.subtitle}`
  );
  assert.deepEqual(entry.previewSwatch, [
    DYNASTY_PALETTE.vermilion,
    DYNASTY_PALETTE.lacquerBlack,
    DYNASTY_PALETTE.antiqueGold,
  ]);

  // Additive check: Bamboo Unveil remains intact alongside Dynasty Lantern
  const momoSkins = getCatalogForItem(MOMOS_FLAVOR_ID);
  assert.equal(momoSkins.length, 2);
  assert.ok(momoSkins.some((s) => s.id === BAMBOO_UNVEIL_SKIN_ID));
  assert.ok(momoSkins.some((s) => s.id === DYNASTY_LANTERN_SKIN_ID));
});

test('Dynasty Lantern quality specs, budgets, and flicker frequencies obey limits', () => {
  assert.equal(DYNASTY_QUALITY_SPECS.HIGH.tier, 'HIGH');
  assert.equal(DYNASTY_QUALITY_SPECS.LOW.tier, 'LOW');
  assert.ok(DYNASTY_QUALITY_SPECS.HIGH.petalCount >= DYNASTY_QUALITY_SPECS.LOW.petalCount);
  assert.ok(DYNASTY_QUALITY_SPECS.HIGH.lanternCount >= DYNASTY_QUALITY_SPECS.LOW.lanternCount);
  assert.ok(DYNASTY_QUALITY_SPECS.HIGH.steamCount >= DYNASTY_QUALITY_SPECS.LOW.steamCount);
  assert.equal(DYNASTY_QUALITY_SPECS.LOW.enablePostShader, false);

  assert.ok(DYNASTY_BUDGETS.maxTriangles <= 25_000);
  assert.ok(DYNASTY_BUDGETS.maxDrawCalls <= 8);
  assert.equal(DYNASTY_PHYSICS.gravityMps2, 9.81);
  assert.ok(DYNASTY_PHYSICS.fixedStepSec <= 1 / 60);
  assert.ok(DYNASTY_PHYSICS.lidRestitution < 1);
  assert.ok(DYNASTY_PHYSICS.trayRestitution < 1);

  for (const [key, hz] of Object.entries(DYNASTY_FREQUENCIES_HZ)) {
    assert.ok(
      hz > 0 && hz < DYNASTY_MAX_SAFE_FLICKER_HZ,
      `Frequency ${key} (${hz} Hz) must be strictly below ${DYNASTY_MAX_SAFE_FLICKER_HZ} Hz`
    );
  }
});

test('6-shot Dynasty timeline ignites lanterns left-to-right, holds outro, and respects reduced motion', () => {
  const tl = new DynastyTimeline({ reducedMotion: false, lanternCount: 6 });
  assert.equal(tl.activate(1, false), true);
  assert.equal(tl.isInIntro(), true);

  const stepTo = (targetSec: number) => {
    let snap = tl.getSnapshot();
    while (snap.inIntro && snap.introTimeSec < targetSec - 1e-4) {
      snap = tl.step(Math.min(1 / 60, targetSec - snap.introTimeSec));
    }
    return snap;
  };

  // Shot 1: dark mist & single faint ember, no lanterns lit yet
  let snap = stepTo(0.6);
  assert.equal(snap.shotIndex, 1);
  assert.ok(snap.lanternGlows.every((g) => g === 0));

  // Mid Shot 2: left lanterns ignite before right lanterns
  snap = stepTo(2.2);
  assert.equal(snap.shotIndex, 2);
  assert.ok(snap.lanternGlows[0] > snap.lanternGlows[5]);

  // Mid Shot 4: lid lifted, dragon hold active in window
  snap = stepTo(DYNASTY_LAYER_TIMES.steamDragonHoldStartSec + 0.4);
  assert.equal(snap.shotIndex, 4);
  assert.ok(snap.dragonCurlAlpha > 0.5, 'Serpentine steam dragon hold should peak in Shot 4');

  // Step past intro end into hero
  for (let i = 0; i < 600 && tl.isInIntro(); i++) {
    snap = tl.step(1 / 60);
  }
  assert.equal(snap.inIntro, false);
  assert.equal(snap.phase, 'hero');
  assert.equal(snap.uiReturnAlpha, 1);
  assert.ok(snap.lanternGlows.every((g) => g > 0.95));

  // Reduced motion jumps straight to hero with settled state
  const rm = new DynastyTimeline({ reducedMotion: true, lanternCount: 6 });
  assert.equal(rm.activate(2, false), false);
  const rmSnap = rm.getSnapshot();
  assert.equal(rmSnap.phase, 'hero');
  assert.equal(rmSnap.inIntro, false);
  assert.equal(rmSnap.uiReturnAlpha, 1);
});

test('Dynasty physics keeps Verlet lanterns bounded, dampens tray & lid, and grounds petals', () => {
  const spec = DYNASTY_QUALITY_SPECS.HIGH;
  const sim = new DynastyPhysicsSimulation(spec, 9027);
  const tl = new DynastyTimeline({ reducedMotion: false, lanternCount: spec.lanternCount });
  tl.activate(1, true);

  let maxPetalDepthBelowTable = 0;
  let maxTrayOvershootPastRest = 0;

  // Simulate full 12.2 s intro at 60 Hz frame steps
  const totalSteps = Math.ceil((MOMOS_DYNASTY_TIMING.introTotalSec + 1.5) * 60);
  for (let i = 0; i < totalSteps; i++) {
    const snap = tl.step(1 / 60);
    sim.stepFrame(1 / 60, snap);
    if (sim.trayX < DYNASTY_PHYSICS.trayRestXScene) {
      maxTrayOvershootPastRest = Math.max(
        maxTrayOvershootPastRest,
        DYNASTY_PHYSICS.trayRestXScene - sim.trayX
      );
    }
    for (const p of sim.petals) {
      if (p.active && p.settled) {
        const below = DYNASTY_TABLE_TOP_Y_SCENE - p.y;
        if (below > maxPetalDepthBelowTable) maxPetalDepthBelowTable = below;
      }
    }
  }

  // Tray arrives flush at rest without wild overshoot
  assert.ok(Math.abs(sim.trayX - DYNASTY_PHYSICS.trayRestXScene) < 0.05);
  assert.ok(maxTrayOvershootPastRest < 0.25);

  // Steamer lid clears the basket rim on lift and settles flush at resting offset
  assert.ok(Math.abs(sim.lidX - DYNASTY_PHYSICS.lidRestXLocal) < 0.08);
  assert.ok(Math.abs(sim.lidZ - DYNASTY_PHYSICS.lidRestZLocal) < 0.08);
  assert.ok(Math.abs(sim.lidY) < 0.02);
  assert.ok(sim.lidMaxBounceHeight > DYNASTY_PHYSICS.lidClosedYLocal);

  // Hanging lantern Verlet chains maintain finite length and non-NaN bounds
  for (const l of sim.lanterns) {
    const first = l.nodes[0];
    const last = l.nodes[l.nodes.length - 1];
    const maxLen = dynastyMetersToScene(l.cordLengthM) * 1.15;
    const dist = Math.hypot(last.x - first.x, last.y - first.y, last.z - first.z);
    assert.ok(Number.isFinite(dist) && dist <= maxLen, `Lantern ${l.index} cord exceeded length`);
  }

  // Settled petals never tunnel beneath the table surface
  assert.ok(
    maxPetalDepthBelowTable <= 0.015,
    `Petal tunneled below table by ${maxPetalDepthBelowTable}`
  );
});

test('Serpentine steam spine and camera poses are smooth and aspect-aware', () => {
  const head = evaluateSerpentineSpine(0.0, 6.5);
  const mid = evaluateSerpentineSpine(0.5, 6.5);
  const tail = evaluateSerpentineSpine(1.0, 6.5);
  assert.ok(tail.y > mid.y && mid.y > head.y, 'Spine should ascend cleanly');
  assert.ok(mid.radius > tail.radius, 'Spine should taper toward the wispy tail');

  const wide = evaluateDynastyCameraPose(12.2, false, 6.2, 16 / 9);
  const portrait = evaluateDynastyCameraPose(12.2, false, 6.2, 9 / 16);
  assert.ok(portrait.posZ > wide.posZ, 'Portrait framing must pull camera back');
  assert.equal(wide.fovDeg, 40);
});
