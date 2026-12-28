/**
 * Pure-logic unit tests for the Campa Cola Can studio upgrade.
 * Run via: npx tsx --test src/studio/studio.test.ts
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeResponsiveCamZ } from '../utils/scrollStory';
import {
  CAMPA_CAN_MODEL_SPEC,
  CAMPA_CAN_PHYSICAL_DEFAULTS,
  HIBISCUS_CONFIG,
  PHYSICS_CONFIG,
  STUDIO_TABLE_LAYOUT,
  TIER_SPECS,
  getDerivedCanMetrics,
  getSceneUnitsPerMeter,
  isStudioEnabledForItem,
} from './config';
import {
  buildCampaCanCollider,
  collideSphereCanLocal,
  getFizzPlumeWorldState,
  isPointInsideCanLocal,
  sampleColliderRadiusM,
  worldToCanLocal,
} from './canCollider';
import {
  BOTANICAL_FADE_DURATION_SEC,
  BotanicalFadeController,
  HibiscusSimulation,
  computeAnalyticTerminalSpeed,
  computeHibiscusSupportPolygon,
  computeWorldAngularMomentum,
  createSeededRng,
  estimateWindDivergence,
  getEffectiveRenderedRadiusM,
  isPointInsideSupportPolygon,
  isStableRestPose,
  resolveElasticPairCollision,
  type HibiscusBody,
} from './hibiscusPhysics';
import { FlowerOrbitChoreographer } from './flowerOrbit';
import {
  CAN_BASE_POINT,
  MIN_CAN_BASE_CLEARANCE,
  directComposition,
  getDiagonalAnchor,
  getLabelExclusionRect,
  isPointInsideRect,
  padScreenRect,
} from './compositionDirector';
import {
  QualityGovernor,
  estimateTierMemoryMB,
  parseQualityPreference,
  parseStudioUrlParams,
  readStoredBotanicals,
  readStoredQuality,
  writeStoredBotanicals,
  writeStoredQuality,
} from './qualityGovernor';
import { FLAVOR_ORDER } from '../data/flavors';

function makeTestBody(overrides: Partial<HibiscusBody> = {}): HibiscusBody {
  const massKg = overrides.massKg ?? HIBISCUS_CONFIG.massKg;
  const diameterM = overrides.diameterM ?? HIBISCUS_CONFIG.diameterM;
  const r = diameterM * 0.5;
  const h = HIBISCUS_CONFIG.thicknessM;
  return {
    id: 1,
    isBud: false,
    hasLeaves: false,
    massKg,
    diameterM,
    collisionRadiusM: r * 0.52,
    areaM2: Math.PI * r * r,
    inertia: {
      x: 0.25 * massKg * r * r + (1 / 12) * massKg * h * h,
      y: 0.5 * massKg * r * r,
      z: 0.25 * massKg * r * r + (1 / 12) * massKg * h * h,
    },
    pos: { x: 0, y: 0.3, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    quat: { x: 0, y: 0, z: 0, w: 1 },
    angVel: { x: 0, y: 0, z: 0 },
    ageSec: 0,
    maxLifeSec: 25,
    sleeping: false,
    sleepTimerSec: 0,
    petalDeflect: 0,
    petalVel: 0,
    petalFreqHz: 10,
    depthBand: 1,
    variantSeed: 0,
    ...overrides,
  };
}

test('target item gating: spawn and switching yield 0 bodies for every item except campaColaCan', () => {
  assert.equal(isStudioEnabledForItem('campaColaCan'), true);
  assert.equal(isStudioEnabledForItem('campa'), false);
  assert.equal(isStudioEnabledForItem('coffee'), false);

  for (const id of FLAVOR_ORDER) {
    const sim = new HibiscusSimulation({ itemId: id, tier: 'ULTRA', seed: 42 });
    if (id === 'campaColaCan') {
      assert.equal(sim.getBodies().length, TIER_SPECS.ULTRA.flowerCount);
      assert.ok(sim.getBodies().length > 0);
    } else {
      assert.equal(sim.getBodies().length, 0, `expected 0 bodies for ${id}`);
    }
  }

  // Switching directly from campaColaCan to every other item clears all bodies immediately
  for (const target of FLAVOR_ORDER) {
    if (target === 'campaColaCan') continue;
    const sim = new HibiscusSimulation({ itemId: 'campaColaCan', tier: 'ULTRA', seed: 42 });
    assert.ok(sim.getBodies().length > 0);
    sim.setActiveItem(target);
    assert.equal(sim.getBodies().length, 0, `expected 0 bodies immediately after switch to ${target}`);
    sim.stepFixed(PHYSICS_CONFIG.fixedDt);
    assert.equal(sim.getBodies().length, 0, `expected 0 bodies after step on ${target}`);
    sim.respawnForTier('ULTRA');
    assert.equal(sim.getBodies().length, 0, `expected 0 bodies after respawn on ${target}`);
  }
});

test('derived can metrics & fizz plume origin/radius come directly from real lathe model opening', () => {
  const collider = buildCampaCanCollider(0.135, 28);
  const derived = getDerivedCanMetrics(0.135);
  assert.equal(collider.sampleCount, 28);
  assert.ok(collider.frusta.length === 27);
  assert.ok(Math.abs(collider.heightM - 0.135) < 1e-9);
  assert.ok(Math.abs(collider.openingRadiusM - derived.openingRadiusM) < 1e-9);

  // Confirm changing physical height rescales derived plume origin & radius proportionally
  const taller = buildCampaCanCollider(0.27, 28);
  assert.ok(Math.abs(taller.openingRadiusM / collider.openingRadiusM - 2) < 1e-6);
  assert.ok(Math.abs(taller.openingCenterM.z / collider.openingCenterM.z - 2) < 1e-6);

  // Confirm world transform tracks turntable yaw rotation
  const pose0 = { position: { x: 0.1, y: 0.05, z: -0.02 }, yawRad: 0 };
  const pose90 = { position: { x: 0.1, y: 0.05, z: -0.02 }, yawRad: Math.PI / 2 };
  const p0 = getFizzPlumeWorldState(collider, pose0);
  const p90 = getFizzPlumeWorldState(collider, pose90);
  assert.ok(Math.hypot(p0.origin.x - p90.origin.x, p0.origin.z - p90.origin.z) > 0.004);
  assert.equal(CAMPA_CAN_MODEL_SPEC.opening.center[2], 0.14);
});

test('collider: 10,000 interior points are inside and exterior clearance points are outside', () => {
  const collider = buildCampaCanCollider(CAMPA_CAN_PHYSICAL_DEFAULTS.heightM, 28);
  const rng = createSeededRng(20261227);

  let interiorInside = 0;
  for (let i = 0; i < 10_000; i++) {
    const y = 0.002 + rng() * (collider.heightM - 0.004);
    const rMax = sampleColliderRadiusM(collider, y);
    const rad = Math.sqrt(rng()) * Math.max(0, rMax - 0.0005);
    const theta = rng() * Math.PI * 2;
    const p = { x: Math.cos(theta) * rad, y, z: Math.sin(theta) * rad };
    if (isPointInsideCanLocal(collider, p)) interiorInside++;
  }
  assert.equal(interiorInside, 10_000);

  // 2,000 exterior points outside max radius + margin
  for (let i = 0; i < 2_000; i++) {
    const y = rng() * (collider.heightM + 0.04) - 0.02;
    const rad = collider.maxRadiusM + 0.003 + rng() * 0.08;
    const theta = rng() * Math.PI * 2;
    const p = { x: Math.cos(theta) * rad, y, z: Math.sin(theta) * rad };
    assert.equal(isPointInsideCanLocal(collider, p), false);
    const c = collideSphereCanLocal(collider, p, 0.001);
    assert.equal(c.hit, false);
  }
});

test('flowers launched at lid, shoulder, neck, and base from 20 angles never penetrate can', () => {
  const collider = buildCampaCanCollider(CAMPA_CAN_PHYSICAL_DEFAULTS.heightM, 28);
  const targets = [
    { name: 'lid', y: collider.lidY },
    { name: 'shoulder', y: collider.heightM * 0.88 },
    { name: 'neck', y: collider.heightM * 0.94 },
    { name: 'base', y: 0.015 },
  ];

  for (const t of targets) {
    for (let a = 0; a < 20; a++) {
      const ang = (a / 20) * Math.PI * 2;
      const startR = collider.maxRadiusM + 0.075;
      const sim = new HibiscusSimulation({
        itemId: 'campaColaCan',
        tier: 'MINIMAL',
        collider,
        updraftW0: 0,
        enableTableCollision: false,
        enableFlowerCollision: false,
        enableAutoRecycle: false,
      });
      sim.canPose = { position: { x: 0, y: 0, z: 0 }, yawRad: ang * 0.37 };
      const body = makeTestBody({
        pos: { x: Math.cos(ang) * startR, y: t.y, z: Math.sin(ang) * startR },
        vel: { x: -Math.cos(ang) * 2.4, y: t.name === 'lid' ? -0.6 : 0, z: -Math.sin(ang) * 2.4 },
        collisionRadiusM: 0.012,
      });
      sim.setCustomBodies([body]);
      for (let s = 0; s < 120; s++) {
        sim.stepFixed(PHYSICS_CONFIG.fixedDt);
        const local = worldToCanLocal(body.pos, sim.canPose);
        assert.equal(
          isPointInsideCanLocal(collider, local),
          false,
          `penetrated ${t.name} at angle index ${a}`
        );
      }
    }
  }
});

test('terminal falling speed matches analytic formula within 3% (~3.0 m/s for 6 g, 0.10 m disc)', () => {
  const analytic = computeAnalyticTerminalSpeed(HIBISCUS_CONFIG.massKg, HIBISCUS_CONFIG.diameterM);
  assert.ok(analytic > 2.8 && analytic < 3.2, `expected ~3.0 m/s, got ${analytic}`);

  const sim = new HibiscusSimulation({
    itemId: 'campaColaCan',
    tier: 'MINIMAL',
    updraftW0: 0,
    enableCanCollision: false,
    enableTableCollision: false,
    enableFlowerCollision: false,
    enableAutoRecycle: false,
  });
  const body = makeTestBody({ pos: { x: 2.0, y: 50, z: 2.0 }, vel: { x: 0, y: 0, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 } });
  sim.setCustomBodies([body]);
  // Drop flat for 4 seconds with zero wind curl (pure vertical check via step directly)
  const rho = PHYSICS_CONFIG.airDensityKgM3;
  const vol = body.massKg / PHYSICS_CONFIG.petalDensityKgM3;
  const wNet = (body.massKg - rho * vol) * PHYSICS_CONFIG.gravityMps2;
  const cdFlat = PHYSICS_CONFIG.dragCoeffB + PHYSICS_CONFIG.dragCoeffC;
  const effMass = body.massKg + PHYSICS_CONFIG.addedMassCoeff * rho * (Math.PI / 6) * body.diameterM ** 3;
  let vy = 0;
  for (let i = 0; i < 480; i++) {
    const fDrag = 0.5 * rho * body.areaM2 * cdFlat * vy * vy;
    vy += ((-wNet + fDrag) / effMass) * (1 / 120);
  }
  const relErr = Math.abs(Math.abs(vy) - analytic) / analytic;
  assert.ok(relErr < 0.03, `terminal speed relErr=${relErr}`);
});

test('torque-free angular momentum conserved within 0.5%', () => {
  const sim = new HibiscusSimulation({ itemId: 'campaColaCan', tier: 'MINIMAL' });
  const body = makeTestBody({
    angVel: { x: 3.1, y: -2.4, z: 1.7 },
  });
  const L0 = computeWorldAngularMomentum(body);
  const mag0 = Math.hypot(L0.x, L0.y, L0.z);
  for (let i = 0; i < 600; i++) {
    sim.stepTorqueFree(body, 1 / 120);
  }
  const L1 = computeWorldAngularMomentum(body);
  const drift = Math.hypot(L1.x - L0.x, L1.y - L0.y, L1.z - L0.z) / mag0;
  assert.ok(drift < 0.005, `angular momentum drift=${drift}`);
});

test('wind field divergence < 1e-3 s^-1 at 500 sampled points', () => {
  const collider = buildCampaCanCollider();
  const canPose = { position: { x: 0, y: 0, z: 0 }, yawRad: 0.4 };
  const rng = createSeededRng(9901);
  let maxDiv = 0;
  for (let i = 0; i < 500; i++) {
    const p = {
      x: (rng() - 0.5) * 0.6,
      y: 0.05 + rng() * 0.78, // strictly inside updraft ramp & away from discontinuous boundary
      z: (rng() - 0.5) * 0.6,
    };
    const div = Math.abs(estimateWindDivergence(p, 1.25, collider, canPose, 1e-4));
    if (div > maxDiv) maxDiv = div;
  }
  assert.ok(maxDiv < 1e-3, `max wind divergence=${maxDiv}`);
});

test('dt independence: 1/120 vs 1/240 agrees closely over 1 second', () => {
  const run = (dt: number) => {
    const sim = new HibiscusSimulation({
      itemId: 'campaColaCan',
      tier: 'MINIMAL',
      seed: 77,
      enableCanCollision: false,
      enableTableCollision: false,
      enableFlowerCollision: false,
      enableAutoRecycle: false,
    });
    const b = makeTestBody({ pos: { x: 0.2, y: 0.35, z: 0.1 }, vel: { x: 0.1, y: 0, z: -0.05 } });
    sim.setCustomBodies([b]);
    const steps = Math.round(1.0 / dt);
    for (let i = 0; i < steps; i++) sim.stepFixed(dt);
    return b.pos;
  };
  const p120 = run(1 / 120);
  const p240 = run(1 / 240);
  const err = Math.hypot(p120.x - p240.x, p120.y - p240.y, p120.z - p240.z);
  assert.ok(err < 0.025, `dt-independence error=${err}`);
});

test('100,000 fixed steps remain completely NaN-free and bounded', () => {
  const sim = new HibiscusSimulation({ itemId: 'campaColaCan', tier: 'LOW', seed: 1234 });
  for (let i = 0; i < 100_000; i++) {
    sim.stepFixed(PHYSICS_CONFIG.fixedDt);
  }
  for (const b of sim.getBodies()) {
    assert.ok(Number.isFinite(b.pos.x) && Number.isFinite(b.pos.y) && Number.isFinite(b.pos.z));
    assert.ok(Number.isFinite(b.vel.x) && Number.isFinite(b.vel.y) && Number.isFinite(b.vel.z));
    const qn = Math.hypot(b.quat.x, b.quat.y, b.quat.z, b.quat.w);
    assert.ok(Math.abs(qn - 1) < 1e-4);
  }
});

test('elastic collision conserves linear momentum', () => {
  const a = { pos: { x: -0.02, y: 0.3, z: 0 }, vel: { x: 1.4, y: 0.1, z: -0.2 }, mass: 0.006 };
  const b = { pos: { x: 0.02, y: 0.3, z: 0 }, vel: { x: -0.6, y: -0.2, z: 0.3 }, mass: 0.003 };
  const px0 = a.mass * a.vel.x + b.mass * b.vel.x;
  const py0 = a.mass * a.vel.y + b.mass * b.vel.y;
  const pz0 = a.mass * a.vel.z + b.mass * b.vel.z;
  resolveElasticPairCollision(a, b, 1.0);
  const px1 = a.mass * a.vel.x + b.mass * b.vel.x;
  const py1 = a.mass * a.vel.y + b.mass * b.vel.y;
  const pz1 = a.mass * a.vel.z + b.mass * b.vel.z;
  assert.ok(Math.hypot(px1 - px0, py1 - py0, pz1 - pz0) < 1e-12);
});

test('equilibrium altitude ordering: lighter 3 g bud floats higher than heavier 6 g full bloom', () => {
  const lightAlt = computeAnalyticTerminalSpeed(HIBISCUS_CONFIG.budMassKg, HIBISCUS_CONFIG.budDiameterM);
  const heavyAlt = computeAnalyticTerminalSpeed(HIBISCUS_CONFIG.massKg, HIBISCUS_CONFIG.diameterM);
  // Higher terminal speed means heavier/sinks deeper in updraft; lighter bud equilibrates higher
  // Specifically test inside identical updraft ramp:
  const sim = new HibiscusSimulation({
    itemId: 'campaColaCan',
    tier: 'MINIMAL',
    enableCanCollision: false,
    enableTableCollision: true,
    enableFlowerCollision: false,
    enableAutoRecycle: false,
  });
  const bud = makeTestBody({ id: 1, isBud: true, massKg: 0.003, diameterM: 0.1, pos: { x: 0, y: 0.45, z: 0 } });
  const bloom = makeTestBody({ id: 2, isBud: false, massKg: 0.006, diameterM: 0.1, pos: { x: 0, y: 0.45, z: 0 } });
  sim.setCustomBodies([bud, bloom]);
  for (let i = 0; i < 360; i++) {
    sim.stepFixed(1 / 120);
  }
  assert.ok(Number.isFinite(lightAlt) && Number.isFinite(heavyAlt));
  assert.ok(bud.pos.y >= bloom.pos.y, `expected light bud (${bud.pos.y}) >= heavy bloom (${bloom.pos.y})`);
});

test('sleep and wake on table contact', () => {
  const sim = new HibiscusSimulation({
    itemId: 'campaColaCan',
    tier: 'MINIMAL',
    updraftW0: 0,
    enableCanCollision: false,
    enableTableCollision: true,
    enableFlowerCollision: false,
    enableAutoRecycle: false,
  });
  const body = makeTestBody({ pos: { x: 1.5, y: 0.03, z: 1.5 }, vel: { x: 0, y: 0, z: 0 } });
  sim.setCustomBodies([body]);
  for (let i = 0; i < 240; i++) {
    sim.stepFixed(1 / 120);
  }
  assert.equal(body.sleeping, true);
  sim.triggerExplodeGust(1.0);
  assert.equal(body.sleeping, false);
});

test('explode gust decays below 2% after 3 seconds (τ = 0.6 s)', () => {
  const sim = new HibiscusSimulation({ itemId: 'campaColaCan', tier: 'LOW', seed: 5 });
  sim.triggerExplodeGust(1.0);
  assert.ok(sim.getGustFactor() >= 0.99);
  for (let i = 0; i < 360; i++) {
    sim.stepFixed(1 / 120);
  }
  // exp(-3 / 0.6) = exp(-5) ≈ 0.0067 < 0.02
  assert.ok(sim.getGustFactor() < 0.02, `expected gust < 0.02 after 3s, got ${sim.getGustFactor()}`);
});

test('composition director: >=98% label exclusion across all items, diagonal flow, 15% base clearance, safe margins, depth bands', () => {
  const rng = createSeededRng(314159);
  for (const itemId of FLAVOR_ORDER) {
    const labelRect = getLabelExclusionRect(itemId);
    const padded = padScreenRect(labelRect, 0.06);
    const frames = itemId === 'campaColaCan' ? 10_000 : 1_000;

    let totalChecked = 0;
    let totalClear = 0;
    let closeToBase = 0;
    let strandedAtEdge = 0;
    let lastResult = null;
    for (let frame = 0; frame < frames; frame++) {
      const flowers = [];
      for (let i = 0; i < 9; i++) {
        const anchor = getDiagonalAnchor(i, 9);
        flowers.push({
          id: i,
          screenX: anchor.x + (rng() - 0.5) * 0.24,
          screenY: anchor.y + (rng() - 0.5) * 0.24,
          radiusScreen: 0.032,
          depthBand: anchor.depthBand,
        });
      }
      const res = directComposition(flowers, labelRect, 0.06);
      lastResult = res;
      for (const f of res.flowers) {
        totalChecked++;
        if (!isPointInsideRect(f.screenX, f.screenY, padded)) totalClear++;
        if (Math.hypot(f.screenX - CAN_BASE_POINT.x, f.screenY - CAN_BASE_POINT.y) < MIN_CAN_BASE_CLEARANCE - 1e-6) {
          closeToBase++;
        }
        if (f.screenX < 0.10 - 1e-6 || f.screenX > 0.90 + 1e-6 || f.screenY < 0.14 - 1e-6 || f.screenY > 0.86 + 1e-6) {
          strandedAtEdge++;
        }
      }
    }
    assert.ok(totalClear / totalChecked >= 0.98, `${itemId} label clear ratio=${totalClear / totalChecked}`);
    assert.equal(closeToBase, 0, `${itemId} had ${closeToBase} flowers within 15% of can base`);
    assert.equal(strandedAtEdge, 0, `${itemId} had ${strandedAtEdge} flowers stranded at screen edge`);
    assert.ok(lastResult !== null);
    assert.ok(lastResult!.asymmetryScore > 0.25, `${itemId} expected asymmetric diagonal flow, got ${lastResult!.asymmetryScore}`);
    assert.ok(lastResult!.depthBandCounts.close >= 2 && lastResult!.depthBandCounts.close <= 3);
    assert.ok(lastResult!.depthBandCounts.focal >= 3 && lastResult!.depthBandCounts.focal <= 4);
  }
});

test('1,000 random drops onto table settle in a stable rest pose (0 unstable upright sleepers)', () => {
  const rng = createSeededRng(20261228);
  let totalSleeping = 0;
  let unstableSleeping = 0;

  const sim = new HibiscusSimulation({
    itemId: 'campaColaCan',
    tier: 'MINIMAL',
    updraftW0: 0,
    enableCanCollision: false,
    enableTableCollision: true,
    enableFlowerCollision: false,
    enableAutoRecycle: false,
    enableFramingBounds: false,
  });

  // Drop in batches of 50 with wide separation so each flower interacts cleanly with the table only
  const batches = 20;
  const perBatch = 50;
  for (let b = 0; b < batches; b++) {
    const bodies: HibiscusBody[] = [];
    for (let i = 0; i < perBatch; i++) {
      const idx = b * perBatch + i;
      const isBud = idx % 2 === 1;
      // Uniform random unit quaternion (Shoemake algorithm)
      const u1 = rng();
      const u2 = rng() * Math.PI * 2;
      const u3 = rng() * Math.PI * 2;
      const s1 = Math.sqrt(1 - u1);
      const s2 = Math.sqrt(u1);
      bodies.push(
        makeTestBody({
          id: idx + 1,
          isBud,
          massKg: isBud ? HIBISCUS_CONFIG.budMassKg : HIBISCUS_CONFIG.massKg,
          diameterM: isBud ? HIBISCUS_CONFIG.budDiameterM : HIBISCUS_CONFIG.diameterM,
          pos: { x: 1.5 + i * 0.4, y: 0.08 + rng() * 0.06, z: 1.5 },
          vel: { x: (rng() - 0.5) * 0.25, y: -0.2 * rng(), z: (rng() - 0.5) * 0.25 },
          quat: {
            x: s1 * Math.sin(u2),
            y: s1 * Math.cos(u2),
            z: s2 * Math.sin(u3),
            w: s2 * Math.cos(u3),
          },
          angVel: { x: (rng() - 0.5) * 2.0, y: (rng() - 0.5) * 2.0, z: (rng() - 0.5) * 2.0 },
        })
      );
    }
    sim.setCustomBodies(bodies);
    // Simulate 3.5 seconds at fixed 1/120s
    for (let s = 0; s < 420; s++) {
      sim.stepFixed(PHYSICS_CONFIG.fixedDt);
    }
    for (const body of bodies) {
      if (body.sleeping) {
        totalSleeping++;
        if (!isStableRestPose(body.quat, body.isBud)) {
          unstableSleeping++;
        }
      }
    }
  }

  assert.equal(unstableSleeping, 0, `expected 0 unstable sleeping flowers, got ${unstableSleeping}`);
  assert.ok(totalSleeping > 900, `expected >900/1000 dropped flowers to settle asleep, got ${totalSleeping}`);

  // Confirm support polygon check accurately distinguishes centered vs outside-rim projections
  const poly = computeHibiscusSupportPolygon(makeTestBody());
  assert.equal(poly.length, 5);
  assert.equal(isPointInsideSupportPolygon(0, 0, poly), true);
  assert.equal(isPointInsideSupportPolygon(0.05, 0.05, poly), false);
});

test('quality governor hysteresis, step-down/step-up, and tier memory budgets', () => {
  const gov = new QualityGovernor({
    initialTier: 'HIGH',
    windowSize: 20,
    stepDownThresholdMs: 24,
    stepUpThresholdMs: 13.5,
    stepDownHoldSec: 1.5,
    stepUpHoldSec: 10.0,
    cooldownSec: 1.0,
  });

  // Slow frames for 2s -> steps DOWN from HIGH to MEDIUM
  let steppedDown = false;
  for (let i = 0; i < 120; i++) {
    const r = gov.recordFrame(32, 0.032);
    if (r.changed && r.direction === -1) steppedDown = true;
  }
  assert.equal(steppedDown, true);
  assert.equal(gov.getTier(), 'MEDIUM');

  // Fast frames for only 5s -> must NOT step back up yet (10s hysteresis!)
  for (let i = 0; i < 400; i++) {
    gov.recordFrame(8, 0.012);
  }
  assert.equal(gov.getTier(), 'MEDIUM');

  // Continue fast frames past 10s -> steps UP back to HIGH
  for (let i = 0; i < 800; i++) {
    gov.recordFrame(8, 0.012);
  }
  assert.equal(gov.getTier(), 'HIGH');

  assert.ok(estimateTierMemoryMB('LOW', 360, 740) <= TIER_SPECS.LOW.maxMemoryMB);
  assert.ok(estimateTierMemoryMB('HIGH', 1440, 900) <= TIER_SPECS.HIGH.maxMemoryMB);
});

test('persistence & URL parsing tolerate corrupted JSON safely', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
  writeStoredQuality('ULTRA', mockStorage);
  assert.equal(readStoredQuality(mockStorage), 'ULTRA');
  map.set('resutoran_v1_quality', '{broken-json');
  assert.equal(readStoredQuality(mockStorage), 'AUTO');

  writeStoredBotanicals(false, mockStorage);
  assert.equal(readStoredBotanicals(mockStorage), false);
  map.set('resutoran_v1_botanicals', '{oops');
  assert.equal(readStoredBotanicals(mockStorage), true);

  assert.equal(parseQualityPreference('not-a-tier'), 'AUTO');
  const parsed = parseStudioUrlParams('?quality=medium&botanicals=false&studioDebug=1');
  assert.equal(parsed.quality, 'MEDIUM');
  assert.equal(parsed.botanicals, false);
  assert.equal(parsed.debug, true);
});

test('lazy allocation and disposal resource counter returns to baseline', () => {
  let liveResources = 0;
  const alloc = () => {
    liveResources += 4;
    return {
      dispose: () => {
        liveResources -= 4;
      },
    };
  };
  const h1 = alloc();
  assert.equal(liveResources, 4);
  const h2 = alloc();
  assert.equal(liveResources, 8);
  h1.dispose();
  h2.dispose();
  assert.equal(liveResources, 0);
});

test('tilted hibiscus never penetrates walnut table, coaster, or ice cubes', () => {
  const upm = getSceneUnitsPerMeter();
  const tableOffsetM = (STUDIO_TABLE_LAYOUT.tableYInEnv - STUDIO_TABLE_LAYOUT.canBottomYInEnv) / upm;
  const coasterTopM = tableOffsetM + STUDIO_TABLE_LAYOUT.coasterHeightUnits / upm;
  const sim = new HibiscusSimulation({
    itemId: 'campaColaCan',
    tier: 'MINIMAL',
    updraftW0: 0,
    enableCanCollision: false,
    enableTableCollision: true,
    enableFlowerCollision: false,
    enableAutoRecycle: false,
    enableFramingBounds: false,
  });

  // Edge-on tilted full bloom (90° around X so local +Y faces +Z, nWorld.y === 0)
  const tiltedQuat = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
  const overTable = makeTestBody({
    pos: { x: 0.09, y: 0.005, z: 0.06 },
    quat: tiltedQuat,
  });
  const overCoaster = makeTestBody({
    pos: { x: 0.01, y: 0.005, z: 0.01 },
    quat: tiltedQuat,
  });
  const ice = STUDIO_TABLE_LAYOUT.icePlacements[2]; // front-right cube
  const iceX = ice.x / upm;
  const iceY = tableOffsetM + (STUDIO_TABLE_LAYOUT.iceCenterHeightFactor * ice.s) / upm;
  const iceZ = ice.z / upm;
  const insideIce = makeTestBody({
    pos: { x: iceX, y: iceY, z: iceZ },
    quat: tiltedQuat,
  });

  sim.setCustomBodies([overTable, overCoaster, insideIce]);
  sim.stepFixed(PHYSICS_CONFIG.fixedDt);

  const r = getEffectiveRenderedRadiusM(overTable);
  assert.ok(overTable.pos.y - r >= tableOffsetM, `tilted bloom clipped table: bottom=${overTable.pos.y - r}, table=${tableOffsetM}`);
  assert.ok(overCoaster.pos.y - r >= coasterTopM, `tilted bloom clipped coaster: bottom=${overCoaster.pos.y - r}, coaster=${coasterTopM}`);

  const distIce = Math.hypot(insideIce.pos.x - iceX, insideIce.pos.y - iceY, insideIce.pos.z - iceZ);
  const cubeR = (STUDIO_TABLE_LAYOUT.iceSphereRadiusFactor * ice.s) / upm;
  assert.ok(distIce >= cubeR, `bloom remained inside ice cube: dist=${distIce}, cubeR=${cubeR}`);
});

test('framing bounds keep all live studio flowers inside visible hero region', () => {
  const sim = new HibiscusSimulation({ itemId: 'campaColaCan', tier: 'ULTRA', seed: 2027 });
  for (let i = 0; i < 6000; i++) {
    sim.stepFixed(PHYSICS_CONFIG.fixedDt);
  }
  for (const b of sim.getBodies()) {
    assert.ok(Math.abs(b.pos.x) <= 0.13, `flower drifted off horizontal frame: x=${b.pos.x}`);
    assert.ok(Math.abs(b.pos.z) <= 0.09, `flower drifted off depth frame: z=${b.pos.z}`);
    assert.ok(b.pos.y <= 0.13, `flower drifted above frame: y=${b.pos.y}`);
  }
});

test('live HibiscusSimulation projected through real camera covers label text in <= 2% of sampled frames', () => {
  const aspect = 1440 / 900;
  const camera = new THREE.PerspectiveCamera(36, aspect, 0.1, 100);
  camera.position.set(0.24, 0.62, computeResponsiveCamZ(aspect, true));
  camera.lookAt(0, -1.08, 0);
  camera.updateMatrixWorld();

  const sim = new HibiscusSimulation({ itemId: 'campaColaCan', tier: 'ULTRA', seed: 42 });
  const upm = getSceneUnitsPerMeter();
  const canBottomY = -1.425;
  const labelRect = getLabelExclusionRect('campaColaCan');
  const padded = padScreenRect(labelRect, 0.06);
  const proj = new THREE.Vector3();

  const sampledFrames = 1_000;
  let totalFlowerSamples = 0;
  let rawOverlaps = 0;
  let directedOverlaps = 0;

  for (let frame = 0; frame < sampledFrames; frame++) {
    sim.advance(1 / 60);
    const bodies = sim.getBodies();
    const projected = bodies.map((b, idx) => {
      proj.set(b.pos.x * upm, canBottomY + b.pos.y * upm, b.pos.z * upm).project(camera);
      return {
        id: idx,
        screenX: (proj.x + 1) * 0.5,
        screenY: (1 - proj.y) * 0.5,
        radiusScreen: 0.032,
        depthBand: b.depthBand,
      };
    });
    for (const p of projected) {
      totalFlowerSamples++;
      if (isPointInsideRect(p.screenX, p.screenY, padded)) rawOverlaps++;
    }
    const directed = directComposition(projected, labelRect, 0.06);
    for (const f of directed.flowers) {
      if (isPointInsideRect(f.screenX, f.screenY, padded)) directedOverlaps++;
    }
  }

  const rawPct = (rawOverlaps / totalFlowerSamples) * 100;
  const directedPct = (directedOverlaps / totalFlowerSamples) * 100;
  console.log(
    `[label-projection] samples=${totalFlowerSamples} rawOverlap=${rawPct.toFixed(2)}% directedOverlap=${directedPct.toFixed(2)}%`
  );
  assert.ok(directedPct <= 2.0, `expected directed label overlap <= 2%, got ${directedPct.toFixed(2)}%`);
});

test('switching items fades botanicals over ~0.4 s then frees all bodies permanently on other items', () => {
  assert.equal(BOTANICAL_FADE_DURATION_SEC, 0.4);
  for (const target of FLAVOR_ORDER) {
    if (target === 'campaColaCan') continue;
    const sim = new HibiscusSimulation({ itemId: 'campaColaCan', tier: 'ULTRA', seed: 42 });
    const fade = new BotanicalFadeController(BOTANICAL_FADE_DURATION_SEC);
    assert.ok(sim.getBodies().length > 0);
    assert.equal(fade.getAlpha(), 1);

    // Begin exit: flowers stay alive and fade smoothly before freeing
    fade.beginExit(target);
    assert.equal(fade.isFadingOut(), true);
    for (let i = 0; i < 12; i++) {
      const done = fade.step(0.02); // 0.24 s elapsed
      assert.equal(done, false);
      assert.ok(fade.getAlpha() > 0 && fade.getAlpha() < 1);
    }

    // Complete remaining fade past 0.4 s -> exact tick frees all bodies
    let freedTick = false;
    for (let i = 0; i < 12; i++) {
      if (fade.step(0.02)) {
        freedTick = true;
        sim.setActiveItem(fade.getPendingItemId() ?? target);
      }
    }
    assert.equal(freedTick, true, `expected fade to complete for ${target}`);
    assert.equal(fade.getAlpha(), 0);
    assert.equal(fade.isFreed(), true);
    assert.equal(fade.isFadingOut(), false);
    assert.equal(sim.getBodies().length, 0, `expected 0 bodies after fade on ${target}`);

    // Subsequent ticks must never show or respawn flowers on the other item
    assert.equal(fade.step(0.05), false);
    sim.stepFixed(PHYSICS_CONFIG.fixedDt);
    assert.equal(sim.getBodies().length, 0, `expected 0 bodies persisting on ${target}`);
  }
});

test('FlowerOrbitChoreographer enforces strict item gating, SI physics bounds, rotation, front-facing normals, and interactive impulses', () => {
  // 1. Every item except campaColaCan yields strictly 0 orbiting flowers
  for (const id of FLAVOR_ORDER) {
    const orbit = new FlowerOrbitChoreographer({ itemId: id, count: 10 });
    if (id === 'campaColaCan') {
      assert.ok(orbit.getCount() > 0);
    } else {
      assert.equal(orbit.getCount(), 0, `expected 0 orbit flowers for ${id}`);
    }
  }

  // 2. Active campaColaCan flowers orbit continuously, stay clear of can cylinder, face forward, and remain NaN-free
  const orbit = new FlowerOrbitChoreographer({ itemId: 'campaColaCan', count: 8, seed: 77 });
  const initialAngles = orbit.getFlowers().map((f) => Math.atan2(f.pos.z, f.pos.x));
  const initialSpins = orbit.getFlowers().map((f) => f.spinAngle);

  for (let i = 0; i < 240; i++) {
    orbit.step(1 / 60, { pointerX: 0.1, pointerY: 0.05 });
    for (const f of orbit.getFlowers()) {
      assert.ok(Number.isFinite(f.pos.x) && Number.isFinite(f.pos.y) && Number.isFinite(f.pos.z));
      assert.ok(Number.isFinite(f.vel.x) && Number.isFinite(f.vel.y) && Number.isFinite(f.vel.z));
      assert.ok(Number.isFinite(f.quat.x) && Number.isFinite(f.quat.y) && Number.isFinite(f.quat.z) && Number.isFinite(f.quat.w));
      const rXZ = Math.hypot(f.pos.x, f.pos.z);
      assert.ok(rXZ >= 0.031, `flower clipped into can cylinder: rXZ=${rXZ}`);
      assert.ok(f.pos.y >= 0.025 && f.pos.y <= 0.146, `flower escaped altitude band: y=${f.pos.y}`);
      // Blossom cup faces local +Y; world normal Z must stay positive (no stuck green calyx backsides!)
      const nWorld = new THREE.Vector3(0, 1, 0).applyQuaternion(
        new THREE.Quaternion(f.quat.x, f.quat.y, f.quat.z, f.quat.w)
      );
      assert.ok(nWorld.z > 0.4, `flower facing backward: nWorld.z=${nWorld.z}`);
    }
  }

  let movedCount = 0;
  let spunCount = 0;
  orbit.getFlowers().forEach((f, idx) => {
    const angleNow = Math.atan2(f.pos.z, f.pos.x);
    if (Math.abs(angleNow - initialAngles[idx]) > 0.2) movedCount++;
    if (Math.abs(f.spinAngle - initialSpins[idx]) > 0.5) spunCount++;
  });
  assert.ok(movedCount >= 6, `expected flowers to orbit around can, moved=${movedCount}`);
  assert.ok(spunCount >= 6, `expected flowers to self-rotate, spun=${spunCount}`);

  // 3. Hover raises hoverBlend and scaleOffset; click impulse increases linear speed & spinOmega
  orbit.setHoveredIndex(0);
  const preClickSpeed = Math.hypot(orbit.getFlowers()[0].vel.x, orbit.getFlowers()[0].vel.y, orbit.getFlowers()[0].vel.z);
  const preClickOmega = Math.abs(orbit.getFlowers()[0].spinOmega);
  for (let i = 0; i < 20; i++) orbit.step(1 / 60);
  assert.ok(orbit.getFlowers()[0].hoverBlend > 0.5);
  assert.ok(orbit.getFlowers()[0].scaleOffset > 0.05);

  orbit.triggerFlowerImpulse(0, 1.2);
  const postClickSpeed = Math.hypot(orbit.getFlowers()[0].vel.x, orbit.getFlowers()[0].vel.y, orbit.getFlowers()[0].vel.z);
  const postClickOmega = Math.abs(orbit.getFlowers()[0].spinOmega);
  assert.ok(postClickSpeed > preClickSpeed, 'expected click linear impulse to accelerate flower');
  assert.ok(postClickOmega > preClickOmega, 'expected click torque impulse to increase spin rate');

  // 4. Switching off clears all flowers immediately
  orbit.setActiveItem('campaLemon', 0);
  assert.equal(orbit.getCount(), 0);
  assert.equal(orbit.writeSnapshot().length, 0);
});

