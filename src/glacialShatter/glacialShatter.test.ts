import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LABEL_SAFE_ZONE,
  MAX_SAFE_FLICKER_HZ,
  SODA_CAN_BODY_POINTS,
} from '../skins/config';
import {
  GLACIAL_CAN_PROFILE,
  GLACIAL_FREQUENCIES_HZ,
  GLACIAL_LAYER_TIMES,
  GLACIAL_PHYSICS,
  GLACIAL_QUALITY_SPECS,
  GLACIAL_SKIN_ID,
  GLACIAL_TARGET_ITEM_ID,
  GLACIAL_TIMING,
  isGlacialEnabledForItem,
} from './config';
import {
  GlacialPhysicsSimulation,
  GlacialTimeline,
  computeQuadraticDragAccel,
  createSeededRng,
  evaluateGlacialCameraPose,
  resolveShardPairCollision,
} from './simulation';

describe('Glacial Shatter config, budgets & safety guards', () => {
  it('targets campaColaCan exclusively with canonical skin id and exact lathe profile reuse', () => {
    assert.equal(GLACIAL_TARGET_ITEM_ID, 'campaColaCan');
    assert.equal(GLACIAL_SKIN_ID, 'campa-cola-glacial-shatter');
    assert.equal(isGlacialEnabledForItem('campaColaCan'), true);
    assert.equal(isGlacialEnabledForItem('campaOrange'), false);
    assert.equal(isGlacialEnabledForItem('coffee'), false);
    assert.equal(GLACIAL_CAN_PROFILE.bodyPoints, SODA_CAN_BODY_POINTS);
    assert.equal(GLACIAL_CAN_PROFILE.labelSafeZone, LABEL_SAFE_ZONE);
  });

  it('keeps all periodic motion/shader frequencies strictly below MAX_SAFE_FLICKER_HZ (3.0 Hz)', () => {
    for (const [name, hz] of Object.entries(GLACIAL_FREQUENCIES_HZ)) {
      assert.ok(
        hz > 0 && hz < MAX_SAFE_FLICKER_HZ,
        `Frequency ${name}=${hz} Hz must be strictly < ${MAX_SAFE_FLICKER_HZ} Hz`
      );
    }
  });

  it('defines HIGH and LOW quality tier specs mirroring DUM_QUALITY_SPECS', () => {
    assert.ok(GLACIAL_QUALITY_SPECS.HIGH.crystalCount > GLACIAL_QUALITY_SPECS.LOW.crystalCount);
    assert.ok(GLACIAL_QUALITY_SPECS.HIGH.shardCount > GLACIAL_QUALITY_SPECS.LOW.shardCount);
    assert.equal(GLACIAL_QUALITY_SPECS.HIGH.enablePostShader, true);
    assert.equal(GLACIAL_QUALITY_SPECS.LOW.enablePostShader, false);
    assert.ok(GLACIAL_QUALITY_SPECS.HIGH.shadowMapSize >= 1024);
    assert.ok(GLACIAL_QUALITY_SPECS.LOW.shadowMapSize >= 512);
    assert.ok(GLACIAL_QUALITY_SPECS.HIGH.textureMaxSize >= GLACIAL_QUALITY_SPECS.LOW.textureMaxSize);
  });

  it('defines continuous, non-overlapping shot beats matching the brief (0–9.0 s)', () => {
    assert.equal(GLACIAL_TIMING.quietStartSec, 0.0);
    assert.equal(GLACIAL_TIMING.quietEndSec, GLACIAL_TIMING.frostStartSec);
    assert.equal(GLACIAL_TIMING.frostEndSec, GLACIAL_TIMING.whiteoutStartSec);
    assert.equal(GLACIAL_TIMING.whiteoutEndSec, GLACIAL_TIMING.shatterStartSec);
    assert.equal(GLACIAL_TIMING.shatterEndSec, GLACIAL_TIMING.settleStartSec);
    assert.equal(GLACIAL_TIMING.settleEndSec, GLACIAL_TIMING.heroStartSec);
    assert.equal(GLACIAL_TIMING.heroEndSec, GLACIAL_TIMING.introTotalSec);
    assert.ok(GLACIAL_LAYER_TIMES.crackPrecursorStartSec >= GLACIAL_TIMING.whiteoutStartSec);
    assert.ok(GLACIAL_LAYER_TIMES.crackPrecursorEndSec <= GLACIAL_TIMING.shatterStartSec);
  });
});

describe('Glacial Shatter timeline & beat progression', () => {
  it('advances through Quiet -> Frost creep -> Whiteout -> Shatter -> Settle -> Hero and never re-triggers without re-equip/replay', () => {
    const tl = new GlacialTimeline({ reducedMotion: false });
    assert.equal(tl.activate(1, false), true);

    const advance = (sec: number) => {
      let rem = sec;
      let snap = tl.getSnapshot();
      let cracked = false;
      let shattered = false;
      let settled = false;
      while (rem > 1e-6) {
        const dt = Math.min(0.05, rem);
        snap = tl.step(dt);
        if (snap.justTriggeredCrack) cracked = true;
        if (snap.justTriggeredShatter) shattered = true;
        if (snap.justTriggeredSettle) settled = true;
        rem -= dt;
      }
      return { snap, cracked, shattered, settled };
    };

    // Beat 1: Quiet (0.0–1.0 s)
    let res = advance(0.5);
    assert.equal(res.snap.phase, 'quiet');
    assert.equal(res.snap.whiteoutOpacity, 0);
    assert.ok(res.snap.fogDensity > 0.2);

    // Beat 2: Frost creep (1.0–3.0 s)
    res = advance(1.5); // t = 2.0 s
    assert.equal(res.snap.phase, 'frost_creep');
    assert.ok(res.snap.frostProgress > 0 && res.snap.frostProgress < 1);
    assert.ok(res.snap.shellOpacity > 0.1);

    // Beat 3: Full opaque whiteout (3.0–4.2 s)
    res = advance(1.5); // t = 3.5 s
    assert.equal(res.snap.phase, 'whiteout');
    assert.equal(res.snap.whiteoutOpacity, 1);
    assert.equal(res.snap.uiReturnAlpha, 0);

    // Crack precursor right before burst (~3.88 s)
    res = advance(0.5); // t = 4.0 s
    assert.equal(res.cracked, true);
    assert.ok(res.snap.crackPrecursor > 0.2);

    // Beat 4: Shatter burst (4.2–6.0 s)
    res = advance(0.45); // t = 4.45 s
    assert.equal(res.snap.phase, 'shatter');
    assert.equal(res.shattered, true);
    assert.ok(res.snap.crackProgress > 0);
    assert.ok(res.snap.motionBlurAmount > 0.2);

    // Beat 5: Settle (6.0–7.5 s) -> condensation builds & UI returns
    res = advance(2.3); // t = 6.75 s
    assert.equal(res.snap.phase, 'settle');
    assert.equal(res.settled, true);
    assert.equal(res.snap.whiteoutOpacity, 0);
    assert.ok(res.snap.condensation > 0.3 && res.snap.condensation < 1);
    assert.ok(res.snap.uiReturnAlpha > 0.2 && res.snap.uiReturnAlpha < 1);

    // Beat 6: Hero reveal -> settled idle (9.0 s+)
    res = advance(2.5); // t = 9.25 s
    assert.equal(res.snap.phase, 'hero');
    assert.equal(res.snap.inIntro, false);
    assert.equal(res.snap.whiteoutOpacity, 0);
    assert.equal(res.snap.uiReturnAlpha, 1);
    assert.equal(res.snap.condensation, 1);

    // Never re-triggers whiteout unless token changes or forced replay
    assert.equal(tl.activate(1, false), false);
    assert.equal(tl.getSnapshot().whiteoutOpacity, 0);
    assert.equal(tl.activate(2, false), true);
    assert.equal(tl.getSnapshot().phase, 'quiet');
  });

  it('honors prefers-reduced-motion by skipping straight to settled hero', () => {
    const tl = new GlacialTimeline({ reducedMotion: true });
    assert.equal(tl.activate(1, false), false);
    const snap = tl.getSnapshot();
    assert.equal(snap.phase, 'hero');
    assert.equal(snap.inIntro, false);
    assert.equal(snap.whiteoutOpacity, 0);
    assert.equal(snap.uiReturnAlpha, 1);
    assert.equal(snap.condensation, 1);
  });
});

describe('Glacial Shatter SI physics, determinism, collisions & label safety', () => {
  it('uses deterministic seeded PRNG, g = 9.81 m/s^2, and quadratic air drag', () => {
    assert.equal(GLACIAL_PHYSICS.gravityMps2, 9.81);
    const r1 = createSeededRng(4819);
    const r2 = createSeededRng(4819);
    for (let i = 0; i < 8; i++) {
      assert.equal(r1(), r2());
    }

    const drag = computeQuadraticDragAccel(1.5, -2.0, 0.5, GLACIAL_PHYSICS.shardDragCoeff, 0.0004, 0.005);
    assert.ok(drag.ax < 0, 'drag opposes +X velocity');
    assert.ok(drag.ay > 0, 'drag opposes downward -Y velocity');
    assert.ok(drag.az < 0, 'drag opposes +Z velocity');
  });

  it('conserves momentum and loses kinetic energy in shard-shard collision', () => {
    const sim = new GlacialPhysicsSimulation(GLACIAL_QUALITY_SPECS.HIGH, 4819);
    sim.triggerShatterBurst();
    const a = sim.shards[0];
    const b = sim.shards[1];
    a.settled = false;
    b.settled = false;
    a.x = 0;
    a.y = 0.08;
    a.z = 0;
    b.x = a.radiusM + b.radiusM - 0.004;
    b.y = 0.08;
    b.z = 0;
    a.vx = 0.8;
    a.vy = 0;
    a.vz = 0;
    b.vx = -0.6;
    b.vy = 0;
    b.vz = 0;

    const pxBefore = a.massKg * a.vx + b.massKg * b.vx;
    const keBefore = 0.5 * a.massKg * a.vx * a.vx + 0.5 * b.massKg * b.vx * b.vx;

    const hit = resolveShardPairCollision(a, b);
    assert.equal(hit, true);

    const pxAfter = a.massKg * a.vx + b.massKg * b.vx;
    const keAfter = 0.5 * a.massKg * a.vx * a.vx + 0.5 * b.massKg * b.vx * b.vx;

    assert.ok(Math.abs(pxAfter - pxBefore) < 1e-9, 'linear momentum conserved');
    assert.ok(keAfter < keBefore, 'inelastic restitution strictly loses energy');
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) >= a.radiusM + b.radiusM - 1e-7);
  });

  it('settles keeper shards flush on slate table outside front LABEL_SAFE_ZONE corridor', () => {
    const tl = new GlacialTimeline({ reducedMotion: false });
    tl.activate(1, true);
    const sim = new GlacialPhysicsSimulation(GLACIAL_QUALITY_SPECS.HIGH, 4819);
    const dt = 1 / 60;
    for (let i = 0; i < Math.round(9.5 / dt); i++) {
      const snap = tl.step(dt);
      sim.stepFrame(dt, snap);
    }

    const keepers = sim.shards.filter((s) => s.isSettledKeeper && s.visible);
    assert.ok(keepers.length >= 6, 'settled keeper shards remain beside the can');
    for (const s of keepers) {
      assert.ok(s.y >= s.halfThickM - 1e-6, 'shard never clips below table top');
      assert.ok(
        Math.hypot(s.x, s.z) >= GLACIAL_PHYSICS.canRadiusM + s.radiusM,
        'shard keeps non-penetration clearance from can'
      );
      if (s.z > 0) {
        const az = Math.abs(Math.atan2(s.x, s.z));
        assert.ok(
          az >= LABEL_SAFE_ZONE.halfAngleRad - 1e-4,
          `settled shard az=${az} stays clear of front LABEL_SAFE_ZONE`
        );
      }
    }
  });

  it('frames portrait and landscape smoothly at hero reveal', () => {
    const landscape = evaluateGlacialCameraPose(9.0, false, 6.2, 16 / 9);
    const portrait = evaluateGlacialCameraPose(9.0, false, 6.2, 9 / 16);
    assert.ok(portrait.posZ > landscape.posZ, 'portrait pulls back so can + shards fit cleanly');
    assert.equal(landscape.fovDeg, 35);
  });
});
