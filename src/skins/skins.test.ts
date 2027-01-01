import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  CAN_EXPLODE_OFFSETS,
  LABEL_SAFE_ZONE,
  MAX_SAFE_FLICKER_HZ,
  SKIN_BUDGETS,
  SKIN_FREQUENCIES_HZ,
  SKIN_TIMING,
  SODA_CAN_MAX_Y_SCENE,
  SODA_CAN_MIN_Y_SCENE,
  ZERO_LIME_FLAVOR_ID,
  sceneYToCanHeightMeters,
} from './config';
import {
  BAMBOO_UNVEIL_SKIN_ID,
  BIRIYANI_FLAVOR_ID,
  CAMPA_COLA_CAN_FLAVOR_ID,
  CAMPA_ORANGE_FLAVOR_ID,
  CAMPA_VIOLET_BLOOM_SKIN_ID,
  COFFEE_FLAVOR_ID,
  DUM_REVEAL_SKIN_ID,
  DYNASTY_LANTERN_SKIN_ID,
  EMERALD_SOVEREIGN_SKIN_ID,
  GLACIAL_SHATTER_SKIN_ID,
  MIDNIGHT_CAFE_SKIN_ID,
  MOMO_CHILLI_OIL_CASCADE_SKIN_ID,
  MOMO_FLAVOR_ID,
  MOMO_SLATE_CLASSIC_SKIN_ID,
  MOMO_TAWA_SIZZLE_SKIN_ID,
  MOMOS_FLAVOR_ID,
  NAGPUR_SUNRISE_SKIN_ID,
  ORCHARD_STORM_SKIN_ID,
  ROAST_VORTEX_SKIN_ID,
  getCatalogById,
  getCatalogForItem,
  getCatalogIds,
} from './catalog';
import { FLAVOR_ORDER } from '../data/flavors';
import {
  buildSakuraBonsaiSkeleton,
  evaluateCatmullRom,
  isInsideLabelSafeZone,
  signedClearanceFromCanMeters,
} from './geometryMath';
import {
  AdaptiveQualityMonitor,
  SkinLifecycleController,
  getStepDownConfig,
} from './lifecycle';
import {
  DEFAULT_PETAL_PARAMS,
  computeAnalyticPlateTerminalSpeed,
  computeWindDivergence,
  countActivePetals,
  createPetalPool,
  spawnPetalAtCrown,
  stepPetalPool,
  stepSinglePetal,
} from './particles';
import {
  parseSkinFromUrlSearch,
  readEquippedSkinId,
  writeEquippedSkinId,
  type StorageLike,
} from './persistence';
import { createPortraitCache } from './portraitCache';
import { createSkinRegistry, getTierFeatures } from './registry';
import {
  computeStrandKineticEnergy,
  computeStrandMaxRelativeError,
  createVerletStrand,
  stepVerletStrand,
} from './springs';
import {
  computeExplodeSkinLayerPose,
  createSkinStateMachine,
  isTransitionLegal,
  skipSkinAnimation,
  stepSkinStateMachine,
  triggerSkinAnimation,
} from './stateMachine';
import {
  SCREEN_PETAL_LIMITS,
  STAR_SKY_TIMING,
  computeStarBrightness,
  createScreenPetalPool,
  evaluateRevealRingState,
  evaluateStarSkyAlpha,
  getTargetScreenPetalCount,
  resizeScreenPetalPool,
  sampleScreenWindPxPerSec,
  stepScreenPetals,
} from './screenOverlayMath';
import type { BuiltSkinHandle, SkinDefinition } from './types';

function makeMockHandle(statsOverride?: Partial<BuiltSkinHandle['stats']>): BuiltSkinHandle {
  let disposed = false;
  return {
    root: {},
    portraitCamera: {},
    stats: {
      geometries: statsOverride?.geometries ?? 3,
      materials: statsOverride?.materials ?? 2,
      textures: statsOverride?.textures ?? 2,
      triangles: statsOverride?.triangles ?? 5000,
      drawCalls: statsOverride?.drawCalls ?? 4,
    },
    update() {},
    setQuality() {},
    setDissolve() {},
    setVisible() {},
    triggerPulse() {},
    dispose() {
      disposed = true;
      void disposed;
    },
  };
}

function makeMockDef(overrides: Partial<SkinDefinition>): SkinDefinition {
  return {
    id: overrides.id ?? 'mock-skin',
    version: overrides.version ?? 1,
    name: overrides.name ?? 'Mock Skin',
    subtitle: overrides.subtitle ?? 'Test skin',
    targetItemId: overrides.targetItemId ?? ZERO_LIME_FLAVOR_ID,
    tier: overrides.tier ?? 'RARE',
    accentHex: overrides.accentHex ?? '#60a5fa',
    previewSwatch: overrides.previewSwatch ?? ['#111', '#222', '#333'],
    build: overrides.build ?? (() => makeMockHandle()),
  };
}

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

// ---------------------------------------------------------------------------
// 1. Registry & Tier Ladder
// ---------------------------------------------------------------------------
test('registry validates unique ids, real menu flavor ids, and supports a 3rd skin', () => {
  const warnings: string[] = [];
  const reg = createSkinRegistry(undefined, (msg) => warnings.push(msg));

  assert.equal(
    reg.register(makeMockDef({ id: 'zero-lime-classic-foil', tier: 'COMMON', targetItemId: ZERO_LIME_FLAVOR_ID })),
    true
  );
  assert.equal(
    reg.register(makeMockDef({ id: 'zero-lime-sakura-bonsai', tier: 'HOLO', targetItemId: ZERO_LIME_FLAVOR_ID })),
    true
  );
  // Adding a 3rd skin requires zero changes to core code
  assert.equal(
    reg.register(makeMockDef({ id: 'classic-cobalt-wave', tier: 'RARE', targetItemId: 'classic' })),
    true
  );

  // Duplicate id rejected
  assert.equal(
    reg.register(makeMockDef({ id: 'zero-lime-sakura-bonsai', tier: 'HOLO', targetItemId: ZERO_LIME_FLAVOR_ID })),
    false
  );
  // Unknown flavor id rejected
  assert.equal(
    reg.register(makeMockDef({ id: 'bad-flavor-skin', tier: 'COMMON', targetItemId: 'does-not-exist' })),
    false
  );
  assert.equal(warnings.length, 2);
  assert.equal(reg.getRejected().length, 2);
  assert.equal(reg.getForItem(ZERO_LIME_FLAVOR_ID).map((s) => s.tier).join(','), 'COMMON,HOLO');

  // Tier ladder capabilities
  assert.equal(getTierFeatures('COMMON').customGeometry, false);
  assert.equal(getTierFeatures('RARE').customGeometry, true);
  assert.equal(getTierFeatures('RARE').particles, false);
  assert.equal(getTierFeatures('HOLO').particles, true);
  assert.equal(getTierFeatures('HOLO').physicsStrands, true);
});

// ---------------------------------------------------------------------------
// 2. Geometry Clearance & Label-Safe Zone (5,000 samples)
// ---------------------------------------------------------------------------
test('Sakura Bonsai trunk and roots maintain >= 0.8 mm clearance and zero points in label-safe zone', () => {
  const skel = buildSakuraBonsaiSkeleton();
  let minClearanceM = Infinity;
  let insideSafeCount = 0;

  // Sample 3,000 points along main trunk + 2,000 points across roots/branches
  for (let i = 0; i < 3000; i++) {
    const t = i / 2999;
    const p = evaluateCatmullRom(skel.trunkPoints, t);
    const rIdx = Math.min(skel.trunkRadii.length - 1, Math.floor(t * (skel.trunkRadii.length - 1)));
    const clearanceM = signedClearanceFromCanMeters(p);
    if (clearanceM < minClearanceM) minClearanceM = clearanceM;
    if (isInsideLabelSafeZone(p)) insideSafeCount++;
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
    assert.ok(skel.trunkRadii[rIdx] > 0);
  }

  let extraSamples = 0;
  for (const root of skel.roots) {
    for (let i = 0; i < 200; i++) {
      const p = evaluateCatmullRom(root.points, i / 199);
      const c = signedClearanceFromCanMeters(p);
      if (c < minClearanceM) minClearanceM = c;
      if (isInsideLabelSafeZone(p)) insideSafeCount++;
      extraSamples++;
    }
  }
  for (const br of skel.branchCurves) {
    for (let i = 0; i < 160; i++) {
      const p = evaluateCatmullRom(br.points, i / 159);
      const c = signedClearanceFromCanMeters(p);
      if (c < minClearanceM) minClearanceM = c;
      if (isInsideLabelSafeZone(p)) insideSafeCount++;
      extraSamples++;
    }
  }

  assert.equal(3000 + extraSamples, 5000);
  assert.ok(
    minClearanceM >= SKIN_BUDGETS.minTrunkClearanceM,
    `Expected min clearance >= ${SKIN_BUDGETS.minTrunkClearanceM} m, got ${minClearanceM.toFixed(6)} m`
  );
  assert.equal(insideSafeCount, 0, 'Zero trunk/root/branch samples may enter front label-safe zone');

  // Verify crown puffs sit above top lid rim (excluding designated lower accents)
  const crownPuffs = skel.puffs.filter((p) => !p.isLowerAccent);
  assert.ok(crownPuffs.length >= 6 && crownPuffs.length <= 9);
  for (const puff of crownPuffs) {
    assert.ok(
      puff.center.y > SODA_CAN_MAX_Y_SCENE,
      `Crown puff ${puff.id} must sit above lid rim`
    );
    assert.equal(isInsideLabelSafeZone(puff.center), false);
  }
  for (const accent of skel.puffs.filter((p) => p.isLowerAccent)) {
    assert.equal(isInsideLabelSafeZone(accent.center), false);
    assert.ok(accent.center.y > LABEL_SAFE_ZONE.minYScene - 0.5);
  }
});

// ---------------------------------------------------------------------------
// 3. Springs (Verlet hanging strands)
// ---------------------------------------------------------------------------
test('Verlet strands stay finite for 100k steps, dissipate energy, keep constraint error < 1%, and stay dt-independent', () => {
  const strand = createVerletStrand({ x: 0.9, y: 1.5, z: 0 }, 6, 0.0065, 0.92, 1 / 120);

  // Give initial sideways kick
  strand.joints[5].x += 0.08;
  strand.joints[4].x += 0.05;
  const initialKE = computeStrandKineticEnergy(strand);
  assert.ok(initialKE >= 0);

  let prevEnergyCheck = Infinity;
  let maxErr = 0;
  for (let i = 0; i < 100_000; i++) {
    stepVerletStrand(strand, {
      dt: 1 / 120,
      windX: 0,
      windZ: 0,
      yawAccelRadPerSec2: 0,
      collideWithCan: true,
    });
    const err = computeStrandMaxRelativeError(strand);
    if (err > maxErr) maxErr = err;
    if (i === 50) prevEnergyCheck = computeStrandKineticEnergy(strand);
    if (i === 400) {
      const keLater = computeStrandKineticEnergy(strand);
      assert.ok(keLater <= prevEnergyCheck + 1e-6, 'Unforced damped strand energy must not grow');
    }
  }

  for (const j of strand.joints) {
    assert.ok(Number.isFinite(j.x) && Number.isFinite(j.y) && Number.isFinite(j.z));
  }
  assert.ok(maxErr < 0.01, `Expected max relative segment error < 1%, got ${(maxErr * 100).toFixed(3)}%`);

  // dt independence check: 1/120 vs 1/240 converge to nearly identical resting pose
  const sA = createVerletStrand({ x: 0.9, y: 1.6, z: 0 }, 6, 0.006, 0.92, 1 / 120);
  const sB = createVerletStrand({ x: 0.9, y: 1.6, z: 0 }, 6, 0.006, 0.92, 1 / 240);
  for (let i = 0; i < 180; i++) stepVerletStrand(sA, { dt: 1 / 120, windX: 1.2, collideWithCan: false });
  for (let i = 0; i < 360; i++) stepVerletStrand(sB, { dt: 1 / 240, windX: 1.2, collideWithCan: false });
  const tipDist = Math.hypot(
    sA.joints[5].x - sB.joints[5].x,
    sA.joints[5].y - sB.joints[5].y,
    sA.joints[5].z - sB.joints[5].z
  );
  assert.ok(tipDist < 0.03, `Expected dt-independent convergence, got delta ${tipDist}`);
});

// ---------------------------------------------------------------------------
// 4. Particles (Pool cap, determinism, terminal velocity, curl divergence)
// ---------------------------------------------------------------------------
test('Petal particles enforce pool cap, determinism, analytic terminal speed, and divergence-free curl wind', () => {
  // Curl-noise divergence check across grid
  let maxAbsDiv = 0;
  for (let ix = -2; ix <= 2; ix++) {
    for (let iy = 0; iy <= 3; iy++) {
      for (let iz = -2; iz <= 2; iz++) {
        const div = computeWindDivergence(ix * 0.03, iy * 0.04, iz * 0.03, 1.37);
        maxAbsDiv = Math.max(maxAbsDiv, Math.abs(div));
      }
    }
  }
  assert.ok(maxAbsDiv < 1e-3, `Expected |∇·u| < 1e-3 s^-1, got ${maxAbsDiv}`);

  // Pool cap & determinism
  const poolA = createPetalPool(40, 42);
  const poolB = createPetalPool(40, 42);
  for (let i = 0; i < 200; i++) {
    stepPetalPool(poolA, 1 / 60, 20, true);
    stepPetalPool(poolB, 1 / 60, 20, true);
  }
  assert.ok(countActivePetals(poolA) <= 40);
  assert.equal(countActivePetals(poolA), countActivePetals(poolB));
  assert.equal(poolA.particles[0].x, poolB.particles[0].x);
  assert.equal(poolA.particles[0].y, poolB.particles[0].y);
  for (const p of poolA.particles) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  }

  // Analytic plate terminal speed within 3%
  const analyticV = computeAnalyticPlateTerminalSpeed(DEFAULT_PETAL_PARAMS);
  const testPool = createPetalPool(1, 7, DEFAULT_PETAL_PARAMS);
  spawnPetalAtCrown(testPool, 0, { x: 0, y: 20, z: 0 });
  const petal = testPool.particles[0];
  petal.vx = 0;
  petal.vy = 0;
  petal.vz = 0;
  petal.nx = 0;
  petal.ny = 1;
  petal.nz = 0;
  petal.maxLifeSec = 30;
  for (let i = 0; i < 6000; i++) {
    stepSinglePetal(petal, 0.001, i * 0.001, DEFAULT_PETAL_PARAMS, false, false);
  }
  const simSpeed = Math.abs(petal.vy);
  const relErr = Math.abs(simSpeed - analyticV) / analyticV;
  assert.ok(
    relErr < 0.03,
    `Expected simulated terminal speed ${simSpeed.toFixed(4)} within 3% of analytic ${analyticV.toFixed(4)}, got ${(relErr * 100).toFixed(2)}%`
  );
});

test('Falling sakura spawns include all 4 atlas variants, whole mini-blossoms, and foreground depth', () => {
  const pool = createPetalPool(500, 1337);
  const variantCounts = [0, 0, 0, 0];
  let foregroundCount = 0;

  for (let i = 0; i < 500; i++) {
    assert.equal(spawnPetalAtCrown(pool, 0.04), true);
    const p = pool.particles[i];
    assert.ok(p.variantIndex >= 0 && p.variantIndex <= 3);
    assert.ok(Number.isFinite(p.flutterPhase) && p.flutterPhase >= 0 && p.flutterPhase <= Math.PI * 2);
    variantCounts[p.variantIndex]++;
    if (p.z > 0.02) foregroundCount++;
  }

  for (let v = 0; v < 4; v++) {
    assert.ok(variantCounts[v] > 20, `Expected variant ${v} to spawn frequently, got ${variantCounts[v]}`);
  }
  const wholeRatio = variantCounts[3] / 500;
  assert.ok(wholeRatio >= 0.07 && wholeRatio <= 0.22, `Expected ~13% whole mini-blossoms, got ${(wholeRatio * 100).toFixed(1)}%`);
  assert.ok(foregroundCount >= 120, `Expected substantial foreground petal spawns (z > 0.02m), got ${foregroundCount}`);
});

// ---------------------------------------------------------------------------
// 5. State Machine
// ---------------------------------------------------------------------------
test('Skin state machine guards transitions, skips cleanly, keeps dissolve monotonic, and respects reduceEffects', () => {
  assert.equal(isTransitionLegal('idle', 'lobbyIntro'), true);
  assert.equal(isTransitionLegal('recall', 'cartPulse'), false);
  assert.equal(isTransitionLegal('recall', 'lobbyIntro'), true);

  const sm = createSkinStateMachine(false);
  assert.equal(triggerSkinAnimation(sm, 'lobbyIntro'), true);
  let prevD = sm.dissolve;
  for (let i = 0; i < 20; i++) {
    stepSkinStateMachine(sm, 0.02);
    assert.ok(sm.dissolve >= prevD, 'Dissolve in must be monotonically non-decreasing');
    assert.ok(sm.dissolve >= 0 && sm.dissolve <= 1);
    prevD = sm.dissolve;
  }

  skipSkinAnimation(sm);
  assert.equal(sm.anim, 'idle');
  assert.equal(sm.dissolve, 1);

  assert.equal(triggerSkinAnimation(sm, 'recall'), true);
  assert.equal(triggerSkinAnimation(sm, 'cartPulse'), false);
  prevD = sm.dissolve;
  for (let i = 0; i < 30; i++) {
    stepSkinStateMachine(sm, 0.02);
    assert.ok(sm.dissolve <= prevD, 'Dissolve out must be monotonically non-increasing');
    prevD = sm.dissolve;
  }
  assert.equal(sm.dissolve, 0);

  // Reduce effects returns static pose & instant dissolve
  const reduced = createSkinStateMachine(true);
  triggerSkinAnimation(reduced, 'lobbyIntro');
  const pose = stepSkinStateMachine(reduced, 0.016);
  assert.equal(reduced.dissolve, 1);
  assert.equal(pose.canopySwayRadX, 0);
  assert.equal(pose.canopySwayRadZ, 0);
  assert.equal(pose.blossomScaleFactor, 1);
});

// ---------------------------------------------------------------------------
// 6. Persistence & URL Param
// ---------------------------------------------------------------------------
test('Skin persistence handles round-trip, corrupted JSON, unknown id, and ?skin= URL param', () => {
  const store = createMemoryStorage();
  const validIds = ['zero-lime-classic-foil', 'zero-lime-sakura-bonsai'];

  assert.equal(writeEquippedSkinId('blue', 'zero-lime-sakura-bonsai', store), true);
  assert.equal(readEquippedSkinId('blue', validIds, store), 'zero-lime-sakura-bonsai');

  // Corrupted JSON falls back cleanly
  store.setItem('resutoran_v1_skin_blue', '{broken-json');
  assert.equal(readEquippedSkinId('blue', validIds, store), null);

  // Unknown id falls back cleanly
  store.setItem('resutoran_v1_skin_blue', JSON.stringify({ skinId: 'ghost-skin' }));
  assert.equal(readEquippedSkinId('blue', validIds, store), null);

  // URL param
  assert.equal(parseSkinFromUrlSearch('?skin=zero-lime-sakura-bonsai', validIds), 'zero-lime-sakura-bonsai');
  assert.equal(parseSkinFromUrlSearch('?skin=unknown', validIds), null);
  assert.equal(parseSkinFromUrlSearch('?skin=off', validIds), null);

  // Clear
  writeEquippedSkinId('blue', null, store);
  assert.equal(readEquippedSkinId('blue', validIds, store), null);
});

// ---------------------------------------------------------------------------
// 7. Lifecycle Disposal Back to Baseline + Adaptive Quality
// ---------------------------------------------------------------------------
test('Equip/unequip/re-equip disposes GPU resources back to baseline after 10s idle', () => {
  const defs = new Map<string, SkinDefinition>([
    ['s1', makeMockDef({ id: 's1', build: () => makeMockHandle({ geometries: 4, materials: 2, textures: 3 }) })],
    ['s2', makeMockDef({ id: 's2', build: () => makeMockHandle({ geometries: 1, materials: 1, textures: 1 }) })],
  ]);
  const ctrl = new SkinLifecycleController((id) => defs.get(id) ?? null);

  assert.equal(ctrl.getCounters().liveHandles, 0);
  ctrl.equip('s1', 'high', false, true);
  assert.equal(ctrl.getCounters().liveGeometries, 4);

  // Unequip -> dissolves out, still cached until 10 s idle
  ctrl.equip(null, 'high', false, false);
  ctrl.step(0.6, false);
  assert.equal(ctrl.getCounters().liveHandles, 1);

  // Re-equip before 10 s cancels pending disposal (no duplicate build!)
  ctrl.equip('s1', 'high', false, true);
  assert.equal(ctrl.getCounters().builds, 1);

  // Unequip & advance 10.5 s -> disposed cleanly back to baseline 0
  ctrl.equip(null, 'high', false, false);
  ctrl.step(0.6, false);
  ctrl.advanceIdleClock(10.5);
  assert.equal(ctrl.getCounters().liveHandles, 0);
  assert.equal(ctrl.getCounters().liveGeometries, 0);
  assert.equal(ctrl.getCounters().liveMaterials, 0);
  assert.equal(ctrl.getCounters().liveTextures, 0);
  assert.equal(ctrl.getCounters().disposals, 1);

  // Graduated 4-step adaptive quality monitor steps down one notch at a time
  const aq = new AdaptiveQualityMonitor('high');
  assert.equal(aq.getStepDownLevel(), 0);
  for (let i = 0; i < 20; i++) aq.recordFrameMsWithLevel(45);
  assert.equal(aq.getStepDownLevel(), 1);
  assert.ok(getStepDownConfig(1).particleScale < 1);
  assert.equal(getStepDownConfig(1).enableStrands, true);

  for (let i = 0; i < 20; i++) aq.recordFrameMsWithLevel(45);
  assert.equal(aq.getStepDownLevel(), 2);
  assert.equal(getStepDownConfig(2).enableStrands, false);
  assert.equal(getStepDownConfig(2).enableSparkle, true);

  for (let i = 0; i < 20; i++) aq.recordFrameMsWithLevel(45);
  assert.equal(aq.getStepDownLevel(), 3);
  assert.equal(getStepDownConfig(3).enableSparkle, false);
  assert.equal(getStepDownConfig(3).lowBlossomLod, false);

  for (let i = 0; i < 20; i++) aq.recordFrameMsWithLevel(45);
  assert.equal(aq.getStepDownLevel(), 4);
  assert.equal(getStepDownConfig(4).lowBlossomLod, true);
  assert.equal(aq.getQuality(), 'low');

  // Sustained fast frames recover one notch cleanly
  for (let i = 0; i < 35; i++) aq.recordFrameMsWithLevel(12);
  assert.equal(aq.getStepDownLevel(), 3);
  assert.equal(aq.getQuality(), 'high');
});

// ---------------------------------------------------------------------------
// 8. Portrait Cache
// ---------------------------------------------------------------------------
test('Portrait cache tracks hits, misses, and invalidates previous versions', () => {
  const revoked: string[] = [];
  const cache = createPortraitCache((url) => revoked.push(url));

  assert.equal(cache.get('sakura', 1), null);
  cache.set('sakura', 1, 'blob:v1');
  assert.equal(cache.get('sakura', 1), 'blob:v1');

  // Version bump replaces & revokes old blob URL
  cache.set('sakura', 2, 'blob:v2');
  assert.equal(cache.get('sakura', 1), null);
  assert.equal(cache.get('sakura', 2), 'blob:v2');
  assert.deepEqual(revoked, ['blob:v1']);

  const stats = cache.getStats();
  assert.equal(stats.hits, 2);
  assert.equal(stats.misses, 2);
  assert.equal(stats.size, 1);

  cache.clear();
  assert.deepEqual(revoked, ['blob:v1', 'blob:v2']);
});

// ---------------------------------------------------------------------------
// 9. Explode Layer Tracking
// ---------------------------------------------------------------------------
test('Explode pose tracks bottomChime offset, keeps bands glued to bodyMesh, and fades organic layers out cleanly', () => {
  const closed = computeExplodeSkinLayerPose(0);
  assert.equal(closed.bottomBaseOffsetY, 0);
  assert.equal(closed.bandOffsetY, 0);
  assert.equal(closed.organicOpacity, 1);
  assert.equal(closed.rockBaseOpacity, 1);
  assert.equal(closed.bandOpacity, 1);

  const mid = computeExplodeSkinLayerPose(0.5);
  assert.equal(mid.bottomBaseOffsetY, CAN_EXPLODE_OFFSETS.bottomChimeY * 0.5);
  assert.equal(mid.bandOffsetY, 0);
  assert.equal(mid.organicOpacity, 0); // already faded before metal layers widely separate
  assert.ok(mid.rockBaseOpacity > 0 && mid.rockBaseOpacity < 1);

  const full = computeExplodeSkinLayerPose(1);
  assert.equal(full.bottomBaseOffsetY, CAN_EXPLODE_OFFSETS.bottomChimeY);
  assert.equal(full.bandOffsetY, 0);
  assert.equal(full.organicOpacity, 0);
  assert.equal(full.rockBaseOpacity, 0);

  // Clamping out-of-range inputs
  assert.equal(computeExplodeSkinLayerPose(-5).bottomBaseOffsetY, 0);
  assert.equal(computeExplodeSkinLayerPose(99).bottomBaseOffsetY, CAN_EXPLODE_OFFSETS.bottomChimeY);
});

// ---------------------------------------------------------------------------
// 10. Photosensitive Flicker Ceiling (< 3 Hz)
// ---------------------------------------------------------------------------
test('All periodic skin shader & motion frequencies stay strictly below 3 Hz', () => {
  const entries = Object.entries(SKIN_FREQUENCIES_HZ);
  assert.ok(entries.length >= 6);
  for (const [name, hz] of entries) {
    assert.ok(
      Number.isFinite(hz) && hz > 0 && hz < MAX_SAFE_FLICKER_HZ,
      `Expected frequency "${name}" to be strictly in (0, ${MAX_SAFE_FLICKER_HZ}) Hz, got ${hz}`
    );
  }
});

// ---------------------------------------------------------------------------
// 11. Intro Skip & WebGL Context-Loss Rebuild
// ---------------------------------------------------------------------------
test('SkinLifecycleController skips intro cleanly and rebuilds active skin on context restoration', () => {
  let introActive = false;
  let dissolveVal = 0;
  let buildCount = 0;
  const def = makeMockDef({
    id: 'sakura',
    build: () => {
      buildCount++;
      return {
        ...makeMockHandle({ geometries: 2, materials: 2, textures: 2 }),
        triggerPulse(anim) {
          if (anim === 'lobbyIntro') introActive = true;
        },
        setDissolve(v) {
          dissolveVal = v;
        },
        isIntroActive() {
          return introActive;
        },
        skipIntro() {
          if (!introActive) return false;
          introActive = false;
          return true;
        },
      };
    },
  });

  const ctrl = new SkinLifecycleController((id) => (id === 'sakura' ? def : null));
  ctrl.equip('sakura', 'high', false, true);
  assert.equal(buildCount, 1);
  assert.equal(ctrl.isIntroActive(), true);
  assert.equal(ctrl.skipIntro(), true);
  assert.equal(ctrl.isIntroActive(), false);
  assert.equal(dissolveVal, 1);
  assert.equal(ctrl.skipIntro(), false);

  // Context loss -> rebuild creates a fresh handle without losing activeSkinId
  ctrl.rebuildActive('high', false);
  assert.equal(buildCount, 2);
  assert.equal(ctrl.getActiveId(), 'sakura');
  assert.equal(ctrl.getCounters().liveHandles, 1);
  assert.equal(ctrl.getCounters().disposals, 1);

  // Zero-Three catalog lists the expected real skins
  assert.deepEqual(getCatalogIds(), [
    'zero-lime-classic-foil',
    'zero-lime-sakura-bonsai',
    CAMPA_VIOLET_BLOOM_SKIN_ID,
    GLACIAL_SHATTER_SKIN_ID,
    EMERALD_SOVEREIGN_SKIN_ID,
    NAGPUR_SUNRISE_SKIN_ID,
    ORCHARD_STORM_SKIN_ID,
    ROAST_VORTEX_SKIN_ID,
    MIDNIGHT_CAFE_SKIN_ID,
    DUM_REVEAL_SKIN_ID,
    BAMBOO_UNVEIL_SKIN_ID,
    DYNASTY_LANTERN_SKIN_ID,
    MOMO_SLATE_CLASSIC_SKIN_ID,
    MOMO_TAWA_SIZZLE_SKIN_ID,
    MOMO_CHILLI_OIL_CASCADE_SKIN_ID,
  ]);

  const violet = getCatalogById(CAMPA_VIOLET_BLOOM_SKIN_ID);
  assert.ok(violet);
  assert.equal(violet.targetItemId, CAMPA_COLA_CAN_FLAVOR_ID);
  assert.equal(violet.tier, 'HOLO');
  const glacial = getCatalogById(GLACIAL_SHATTER_SKIN_ID);
  assert.ok(glacial);
  assert.equal(glacial.targetItemId, CAMPA_COLA_CAN_FLAVOR_ID);
  assert.equal(glacial.tier, 'HOLO');
  const emerald = getCatalogById(EMERALD_SOVEREIGN_SKIN_ID);
  assert.ok(emerald);
  assert.equal(emerald.targetItemId, CAMPA_COLA_CAN_FLAVOR_ID);
  assert.equal(emerald.tier, 'HOLO');
  assert.equal(getCatalogForItem(CAMPA_COLA_CAN_FLAVOR_ID).length, 3);

  const nagpur = getCatalogById(NAGPUR_SUNRISE_SKIN_ID);
  assert.ok(nagpur);
  assert.equal(nagpur.targetItemId, CAMPA_ORANGE_FLAVOR_ID);
  assert.equal(nagpur.tier, 'HOLO');
  const orchard = getCatalogById(ORCHARD_STORM_SKIN_ID);
  assert.ok(orchard);
  assert.equal(orchard.targetItemId, CAMPA_ORANGE_FLAVOR_ID);
  assert.equal(orchard.tier, 'HOLO');
  assert.equal(getCatalogForItem(CAMPA_ORANGE_FLAVOR_ID).length, 2);

  const roast = getCatalogById(ROAST_VORTEX_SKIN_ID);
  assert.ok(roast);
  assert.equal(roast.targetItemId, COFFEE_FLAVOR_ID);
  assert.equal(roast.tier, 'HOLO');

  const cafe = getCatalogById(MIDNIGHT_CAFE_SKIN_ID);
  assert.ok(cafe);
  assert.equal(cafe.targetItemId, COFFEE_FLAVOR_ID);
  assert.equal(cafe.tier, 'HOLO');
  assert.equal(getCatalogForItem(COFFEE_FLAVOR_ID).length, 2);

  const dum = getCatalogById(DUM_REVEAL_SKIN_ID);
  assert.ok(dum);
  assert.equal(dum.targetItemId, BIRIYANI_FLAVOR_ID);
  assert.equal(dum.tier, 'HOLO');
  assert.equal(getCatalogForItem(BIRIYANI_FLAVOR_ID).length, 1);

  const bamboo = getCatalogById(BAMBOO_UNVEIL_SKIN_ID);
  assert.ok(bamboo);
  assert.equal(bamboo.targetItemId, MOMOS_FLAVOR_ID);
  assert.equal(bamboo.tier, 'HOLO');

  const dynasty = getCatalogById(DYNASTY_LANTERN_SKIN_ID);
  assert.ok(dynasty);
  assert.equal(dynasty.targetItemId, MOMOS_FLAVOR_ID);
  assert.equal(dynasty.tier, 'HOLO');
  assert.ok(dynasty.subtitle.startsWith('Legendary'));
  assert.equal(getCatalogForItem(MOMOS_FLAVOR_ID).length, 2);

  // Chicken Pan Fried Momo ('momo') 3-tier skin ladder
  assert.ok(FLAVOR_ORDER.includes(MOMO_FLAVOR_ID));
  const momoSkins = getCatalogForItem(MOMO_FLAVOR_ID);
  assert.equal(momoSkins.length, 3);
  assert.deepEqual(
    momoSkins.map((s) => s.tier),
    ['COMMON', 'RARE', 'HOLO']
  );
  const momoIds = new Set(momoSkins.map((s) => s.id));
  assert.equal(momoIds.size, 3);
  for (const s of momoSkins) {
    assert.equal(s.targetItemId, MOMO_FLAVOR_ID);
    assert.ok(s.version >= 1);
  }
  assert.equal(getCatalogById(MOMO_SLATE_CLASSIC_SKIN_ID)?.tier, 'COMMON');
  assert.equal(getCatalogById(MOMO_TAWA_SIZZLE_SKIN_ID)?.tier, 'RARE');
  assert.equal(getCatalogById(MOMO_CHILLI_OIL_CASCADE_SKIN_ID)?.tier, 'HOLO');

  const mem = createMemoryStorage();
  assert.equal(readEquippedSkinId(CAMPA_COLA_CAN_FLAVOR_ID, getCatalogIds(), mem), null);
  assert.equal(readEquippedSkinId(MOMO_FLAVOR_ID, getCatalogIds(), mem), null);
});

// ---------------------------------------------------------------------------
// 12. Opening Starry Sky, Full-Screen Petal Overlay & 1.2 s Reveal Ring
// ---------------------------------------------------------------------------
test('Opening starry sky follows exact 0.6s fade-in, 4.0s hold, 1.6s fade-out timeline', () => {
  assert.equal(STAR_SKY_TIMING.fadeInSec, 0.6);
  assert.equal(STAR_SKY_TIMING.holdSec, 4.0);
  assert.equal(STAR_SKY_TIMING.fadeOutSec, 1.6);
  assert.equal(STAR_SKY_TIMING.totalSec, 6.2);

  assert.equal(evaluateStarSkyAlpha(-0.5), 0);
  assert.equal(evaluateStarSkyAlpha(0), 0);

  // Fade in is monotonically increasing from 0 to 1
  const a1 = evaluateStarSkyAlpha(0.15);
  const a2 = evaluateStarSkyAlpha(0.3);
  const a3 = evaluateStarSkyAlpha(0.45);
  assert.ok(a1 > 0 && a1 < a2 && a2 < a3 && a3 < 1);

  // Full hold across 0.6s .. 4.6s
  assert.equal(evaluateStarSkyAlpha(0.6), 1);
  assert.equal(evaluateStarSkyAlpha(2.5), 1);
  assert.equal(evaluateStarSkyAlpha(4.6), 1);

  // Fade out is monotonically decreasing from 1 to 0 across 4.6s .. 6.2s
  const f1 = evaluateStarSkyAlpha(5.0);
  const f2 = evaluateStarSkyAlpha(5.4);
  const f3 = evaluateStarSkyAlpha(5.9);
  assert.ok(f1 < 1 && f1 > f2 && f2 > f3 && f3 > 0);
  assert.equal(evaluateStarSkyAlpha(6.2), 0);
  assert.equal(evaluateStarSkyAlpha(10), 0);

  // Star twinkle stays strictly static under reduceEffects
  for (let t = 0; t < 5; t += 0.25) {
    assert.equal(computeStarBrightness(0.85, 1.2, t, 2.0, true), 0.85);
  }
  const bMin = computeStarBrightness(1.0, 0, 0.75, 1.0, false);
  const bMax = computeStarBrightness(1.0, 0, 0.25, 1.0, false);
  assert.ok(bMax > bMin && bMin > 0);
});

test('Full-screen petal overlay scales responsively, drifts left-to-right, and respects reduceEffects', () => {
  // Counts
  assert.equal(getTargetScreenPetalCount(1440, true), 0);
  assert.equal(getTargetScreenPetalCount(390, true), 0);
  assert.equal(getTargetScreenPetalCount(360, false), SCREEN_PETAL_LIMITS.mobileMax);
  assert.equal(getTargetScreenPetalCount(767, false), 30);
  assert.equal(getTargetScreenPetalCount(1440, false), 110);
  assert.ok(getTargetScreenPetalCount(1920, false) <= 110);

  // Wind strictly left-to-right across full cycle
  for (let t = 0; t < 30; t += 0.2) {
    const w = sampleScreenWindPxPerSec(t);
    assert.ok(w.windX > 0, `Expected positive left-to-right wind at t=${t}, got ${w.windX}`);
  }

  // Deterministic left-to-right physics and respawn on right/bottom exit
  const poolA = createScreenPetalPool(48, 1280, 720, 777);
  const poolB = createScreenPetalPool(48, 1280, 720, 777);
  let meanVx = 0;
  for (let i = 0; i < 120; i++) {
    stepScreenPetals(poolA, 1 / 60, i / 60, 1280, 720);
    stepScreenPetals(poolB, 1 / 60, i / 60, 1280, 720);
  }
  for (let i = 0; i < poolA.petals.length; i++) {
    const pa = poolA.petals[i];
    const pb = poolB.petals[i];
    assert.equal(pa.x, pb.x);
    assert.equal(pa.y, pb.y);
    assert.ok(Number.isFinite(pa.x) && Number.isFinite(pa.y) && Number.isFinite(pa.angle));
    meanVx += pa.vx;
  }
  meanVx /= poolA.petals.length;
  assert.ok(meanVx > 50, `Expected strong left-to-right drift, got meanVx=${meanVx}`);

  // Force one petal past right edge and confirm it respawns on the left
  poolA.petals[0].x = 2000;
  stepScreenPetals(poolA, 1 / 60, 2.5, 1280, 720);
  assert.ok(poolA.petals[0].x < 1280, 'Expected petal exiting right edge to wrap back to left/upper-left');

  // Resize clamps cleanly
  resizeScreenPetalPool(poolA, 30, 390, 844);
  assert.equal(poolA.petals.length, 30);
  resizeScreenPetalPool(poolA, 0, 390, 844);
  assert.equal(poolA.petals.length, 0);
});

test('Sakura Bonsai reveal ring rises smoothly in 1.2s and crown stays below top menu clearance', () => {
  assert.equal(SKIN_TIMING.equipSequenceSec, 1.2);

  const minY = SODA_CAN_MIN_Y_SCENE - 0.01;
  const maxY = SODA_CAN_MIN_Y_SCENE + 3.0;
  const r0 = evaluateRevealRingState(0, minY, maxY);
  const r1 = evaluateRevealRingState(0.35, minY, maxY);
  const r2 = evaluateRevealRingState(0.7, minY, maxY);
  const r3 = evaluateRevealRingState(1, minY, maxY);
  assert.equal(r0.yScene, minY);
  assert.equal(r0.opacity, 0);
  assert.ok(r1.yScene > r0.yScene && r2.yScene > r1.yScene && r3.yScene >= r2.yScene);
  assert.ok(r1.opacity > 0.3 && r2.opacity > 0.3);
  assert.equal(r3.opacity, 0);

  // Verify crown puff centers stay compact (<= 0.135 m above base) so canopy clears top Header menu
  const skel = buildSakuraBonsaiSkeleton();
  for (const puff of skel.puffs.filter((p) => !p.isLowerAccent)) {
    const heightM = sceneYToCanHeightMeters(puff.center.y);
    assert.ok(
      heightM <= 0.135,
      `Crown puff ${puff.id} center height ${heightM.toFixed(4)} m exceeds 0.135 m clearance cap`
    );
  }
});

// ---------------------------------------------------------------------------
// 13. Catalog Isolation, Tier Ladder & 50-Cycle Rapid Equip Leak Check
// ---------------------------------------------------------------------------
test('catalog.ts stays free of Three.js imports, all 15 skins obey metadata invariants, and 50 rapid equips leak zero resources', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const catalogSrc = readFileSync(resolve(here, 'catalog.ts'), 'utf8');
  assert.equal(/\bfrom\s+['"]three(\/[^'"]*)?['"]/.test(catalogSrc), false, 'catalog.ts must not import Three.js');
  assert.equal(/\bimport\s+['"]three(\/[^'"]*)?['"]/.test(catalogSrc), false, 'catalog.ts must not import Three.js');

  const ids = getCatalogIds();
  assert.equal(ids.length, 15);
  assert.equal(new Set(ids).size, 15);
  for (const id of ids) {
    const entry = getCatalogById(id);
    assert.ok(entry, `Missing catalog entry for ${id}`);
    assert.ok(FLAVOR_ORDER.includes(entry.targetItemId as (typeof FLAVOR_ORDER)[number]));
    assert.ok(entry.version >= 1);
    assert.ok(['COMMON', 'RARE', 'HOLO'].includes(entry.tier));
    assert.equal(entry.previewSwatch.length, 3);
  }

  // Upgraded skins must have bumped versions (invalidates portrait cache)
  assert.ok((getCatalogById('zero-lime-classic-foil')?.version ?? 0) >= 2);
  assert.ok((getCatalogById('momo-slate-classic')?.version ?? 0) >= 2);
  assert.ok((getCatalogById('momo-tawa-sizzle')?.version ?? 0) >= 2);

  // Strict TIER_FEATURES hierarchy: COMMON < RARE < HOLO
  const common = getTierFeatures('COMMON');
  const rare = getTierFeatures('RARE');
  const holo = getTierFeatures('HOLO');
  assert.equal(common.customGeometry, false);
  assert.equal(common.animatedShader, false);
  assert.equal(common.particles, false);
  assert.equal(common.physicsStrands, false);
  assert.equal(rare.customGeometry, true);
  assert.equal(rare.animatedShader, true);
  assert.equal(rare.particles, false);
  assert.equal(rare.physicsStrands, false);
  assert.equal(holo.particles, true);
  assert.equal(holo.physicsStrands, true);
  assert.equal(holo.introSequence, true);

  // 50 rapid equip/unequip cycles leak zero GPU handles/geometries/materials/textures
  const defs = new Map<string, SkinDefinition>([
    ['sA', makeMockDef({ id: 'sA', tier: 'COMMON', build: () => makeMockHandle({ geometries: 2, materials: 1, textures: 2 }) })],
    ['sB', makeMockDef({ id: 'sB', tier: 'RARE', build: () => makeMockHandle({ geometries: 6, materials: 4, textures: 3 }) })],
    ['sC', makeMockDef({ id: 'sC', tier: 'HOLO', build: () => makeMockHandle({ geometries: 12, materials: 8, textures: 5 }) })],
  ]);
  const ctrl = new SkinLifecycleController((id) => defs.get(id) ?? null);
  const seq = ['sA', 'sB', 'sC', null] as const;
  for (let i = 0; i < 50; i++) {
    ctrl.equip(seq[i % seq.length], i % 2 === 0 ? 'high' : 'low', false, true);
    ctrl.step(0.08, false);
  }
  ctrl.equip(null, 'high', false, false);
  ctrl.step(1.0, false);
  ctrl.advanceIdleClock(11.0);
  const c = ctrl.getCounters();
  assert.equal(c.liveHandles, 0);
  assert.equal(c.liveGeometries, 0);
  assert.equal(c.liveMaterials, 0);
  assert.equal(c.liveTextures, 0);
  assert.equal(c.builds, c.disposals);
});

