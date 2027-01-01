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
  GLACIAL_FROST_OPTICS,
  GLACIAL_LAYER_TIMES,
  GLACIAL_PHYSICS,
  GLACIAL_QUALITY_SPECS,
  GLACIAL_SKIN_ID,
  GLACIAL_TARGET_ITEM_ID,
  GLACIAL_TIMING,
  GLACIAL_VERSION,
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

describe('Glacial Shatter FREEZE LOOK config, budgets & safety guards', () => {
  it('targets campaColaCan exclusively at v2 with exact lathe profile reuse', () => {
    assert.equal(GLACIAL_TARGET_ITEM_ID, 'campaColaCan');
    assert.equal(GLACIAL_SKIN_ID, 'campa-cola-glacial-shatter');
    assert.equal(GLACIAL_VERSION, 2);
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

  it('enforces FREEZE LOOK optics budgets (mip-LOD blur 5.0, <= 1.5px dispersion, <= 2% sparkle, frosted/bevel roughness)', () => {
    assert.equal(GLACIAL_FROST_OPTICS.maxBlurLod, 5.0);
    assert.ok(GLACIAL_FROST_OPTICS.maxDispersionPx <= 1.5);
    assert.ok(GLACIAL_FROST_OPTICS.maxSparkleFraction <= 0.02);
    assert.ok(
      GLACIAL_FROST_OPTICS.frostedFaceRoughnessMin >= 0.5 &&
        GLACIAL_FROST_OPTICS.frostedFaceRoughnessMax <= 0.7
    );
    assert.equal(GLACIAL_FROST_OPTICS.polishedBevelRoughness, 0.05);
  });

  it('defines HIGH and LOW quality tier specs with proper fallback gating', () => {
    assert.ok(GLACIAL_QUALITY_SPECS.HIGH.beadCount > GLACIAL_QUALITY_SPECS.LOW.beadCount);
    assert.ok(GLACIAL_QUALITY_SPECS.HIGH.shardCount > GLACIAL_QUALITY_SPECS.LOW.shardCount);
    assert.equal(GLACIAL_QUALITY_SPECS.HIGH.enablePostShader, true);
    assert.equal(GLACIAL_QUALITY_SPECS.LOW.enablePostShader, false);
    assert.ok(GLACIAL_QUALITY_SPECS.HIGH.textureMaxSize >= GLACIAL_QUALITY_SPECS.LOW.textureMaxSize);
    assert.ok(GLACIAL_QUALITY_SPECS.HIGH.mistCount <= 4, 'no blue puddle spam');
  });

  it('defines continuous, non-overlapping FREEZE LOOK beats (0–4.3 s, impact at 2.0 s)', () => {
    assert.equal(GLACIAL_TIMING.quietStartSec, 0.0);
    assert.equal(GLACIAL_TIMING.quietEndSec, 0.4);
    assert.equal(GLACIAL_TIMING.frostStartSec, 0.4);
    assert.equal(GLACIAL_TIMING.frostEndSec, 1.2);
    assert.equal(GLACIAL_TIMING.whiteoutStartSec, 1.2);
    assert.equal(GLACIAL_TIMING.whiteoutEndSec, 2.0);
    assert.equal(GLACIAL_TIMING.shatterStartSec, 2.0);
    assert.equal(GLACIAL_TIMING.shatterEndSec, 2.9);
    assert.equal(GLACIAL_TIMING.settleStartSec, 2.9);
    assert.equal(GLACIAL_TIMING.settleEndSec, 3.9);
    assert.equal(GLACIAL_TIMING.heroStartSec, 3.9);
    assert.equal(GLACIAL_TIMING.heroEndSec, 4.3);
    assert.equal(GLACIAL_TIMING.introTotalSec, 4.3);
    assert.ok(GLACIAL_LAYER_TIMES.crackPrecursorStartSec >= 2.0);
  });
});

describe('Glacial Shatter FREEZE LOOK timeline & zero-cracks-before-impact invariant', () => {
  it('progresses WIDE -> Stage 1 (Ref B) -> Stage 2 (Ref A) -> Impact (2.0s) -> Settle -> Hero', () => {
    const tl = new GlacialTimeline({ reducedMotion: false });
    assert.equal(tl.activate(1, false), true);

    const advance = (sec: number) => {
      let rem = sec;
      let snap = tl.getSnapshot();
      let cracked = false;
      let shattered = false;
      let settled = false;
      while (rem > 1e-6) {
        const dt = Math.min(0.02, rem);
        snap = tl.step(dt);
        if (snap.justTriggeredCrack) cracked = true;
        if (snap.justTriggeredShatter) shattered = true;
        if (snap.justTriggeredSettle) settled = true;
        if (snap.introTimeSec < 2.0 - 1e-4) {
          assert.equal(
            snap.crackProgress,
            0,
            `ZERO cracks before 2.0 s (t=${snap.introTimeSec})`
          );
          assert.equal(
            snap.crackPrecursor,
            0,
            `ZERO crack precursor before 2.0 s (t=${snap.introTimeSec})`
          );
          assert.equal(snap.shellOpacity, 0, 'ghost shell remains eliminated');
        }
        rem -= dt;
      }
      return { snap, cracked, shattered, settled };
    };

    // WIDE (0.0–0.4 s)
    let res = advance(0.2);
    assert.equal(res.snap.phase, 'quiet');
    assert.equal(res.snap.frostProgress, 0);
    assert.equal(res.snap.grainWeight, 0);
    assert.equal(res.snap.reliefWeight, 0);

    // Stage 1: Crystalline frost (Ref B) at t = 0.8 s
    res = advance(0.6); // t = 0.8 s
    assert.equal(res.snap.phase, 'frost_creep');
    assert.ok(res.snap.grainWeight > res.snap.reliefWeight, 'grain dominates Stage 1');
    assert.ok(res.snap.grainWeight > 0.35);
    assert.equal(res.snap.reliefWeight, 0);
    assert.ok(res.snap.clearWindowStrength > 0.9, 'center window stays clear in Stage 1');

    // Stage 2: Softly rippled thickening ice (Ref A) — window still soft at t = 1.4 s
    res = advance(0.6); // t = 1.4 s
    assert.equal(res.snap.phase, 'whiteout');
    assert.ok(res.snap.clearWindowStrength > 0.5, 'soft clear window holds past 1.4 s');

    // Stage 2 peak (Ref A) at t = 1.7 s
    res = advance(0.3); // t = 1.7 s
    assert.equal(res.snap.phase, 'whiteout');
    assert.ok(res.snap.reliefWeight > res.snap.grainWeight, 'macro relief dominates Stage 2');
    assert.ok(res.snap.warmGlowAmount > 0.5, 'warm practical glow rises in Stage 2');
    assert.equal(res.cracked, false, 'still zero cracks at 1.7 s');

    // Impact & Shatter (2.0–2.9 s)
    res = advance(0.45); // t = 2.15 s
    assert.equal(res.snap.phase, 'shatter');
    assert.equal(res.cracked, true);
    assert.equal(res.shattered, true);
    assert.ok(res.snap.crackProgress > 0);
    assert.ok(res.snap.motionBlurAmount > 0.15);

    // Settle (2.9–3.9 s)
    res = advance(1.15); // t = 3.3 s
    assert.equal(res.snap.phase, 'settle');
    assert.equal(res.settled, true);
    assert.equal(res.snap.whiteoutOpacity, 0);
    assert.ok(res.snap.condensation > 0.25 && res.snap.condensation < 1);
    assert.ok(res.snap.uiReturnAlpha > 0.2 && res.snap.uiReturnAlpha < 1);

    // Hero Hold (3.9–4.3+ s)
    res = advance(1.2); // t = 4.5 s
    assert.equal(res.snap.phase, 'hero');
    assert.equal(res.snap.inIntro, false);
    assert.equal(res.snap.whiteoutOpacity, 0);
    assert.equal(res.snap.clearWindowStrength, 1);
    assert.equal(res.snap.uiReturnAlpha, 1);
    assert.equal(res.snap.condensation, 1);

    // Never re-triggers without token change or forced replay
    assert.equal(tl.activate(1, false), false);
    assert.equal(tl.activate(2, false), true);
    assert.equal(tl.getSnapshot().phase, 'quiet');
  });

  it('honors prefers-reduced-motion by skipping straight to settled hero with zero freeze', () => {
    const tl = new GlacialTimeline({ reducedMotion: true });
    assert.equal(tl.activate(1, false), false);
    const snap = tl.getSnapshot();
    assert.equal(snap.phase, 'hero');
    assert.equal(snap.inIntro, false);
    assert.equal(snap.whiteoutOpacity, 0);
    assert.equal(snap.grainWeight, 0);
    assert.equal(snap.reliefWeight, 0);
    assert.equal(snap.uiReturnAlpha, 1);
    assert.equal(snap.condensation, 1);
  });
});

describe('Glacial Shatter SI physics, determinism, bevelled shard variants & label safety', () => {
  it('uses deterministic seeded PRNG, g = 9.81 m/s^2, and quadratic air drag', () => {
    assert.equal(GLACIAL_PHYSICS.gravityMps2, 9.81);
    const r1 = createSeededRng(4819);
    const r2 = createSeededRng(4819);
    for (let i = 0; i < 8; i++) {
      assert.equal(r1(), r2());
    }

    const drag = computeQuadraticDragAccel(
      1.5,
      -2.0,
      0.5,
      GLACIAL_PHYSICS.shardDragCoeff,
      0.0004,
      0.005
    );
    assert.ok(drag.ax < 0);
    assert.ok(drag.ay > 0);
    assert.ok(drag.az < 0);
  });

  it('assigns all 3 irregular convex Voronoi shard variants deterministically', () => {
    const sim = new GlacialPhysicsSimulation(GLACIAL_QUALITY_SPECS.HIGH, 4819);
    const seen = new Set(sim.shards.map((s) => s.variantIndex));
    assert.deepEqual([...seen].sort(), [0, 1, 2]);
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
    assert.ok(Math.abs(pxAfter - pxBefore) < 1e-9);
    assert.ok(keAfter < keBefore);
  });

  it('settles keeper shards flush on dark wet slate outside front LABEL_SAFE_ZONE corridor', () => {
    const tl = new GlacialTimeline({ reducedMotion: false });
    tl.activate(1, true);
    const sim = new GlacialPhysicsSimulation(GLACIAL_QUALITY_SPECS.HIGH, 4819);
    const dt = 1 / 60;
    for (let i = 0; i < Math.round(5.0 / dt); i++) {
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

  it('frames portrait and landscape smoothly at hero reveal and pushes in during freeze', () => {
    const wide = evaluateGlacialCameraPose(0.0, true, 6.2, 16 / 9);
    const fullFreeze = evaluateGlacialCameraPose(1.9, true, 6.2, 16 / 9);
    assert.ok(fullFreeze.posZ < wide.posZ, 'camera pushes in smoothly during 0–2.0 s');

    const landscape = evaluateGlacialCameraPose(4.3, false, 6.2, 16 / 9);
    const portrait = evaluateGlacialCameraPose(4.3, false, 6.2, 9 / 16);
    assert.ok(portrait.posZ > landscape.posZ, 'portrait pulls back so can + shards fit cleanly');
    assert.equal(landscape.fovDeg, 35);
  });
});
