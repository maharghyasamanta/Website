/**
 * Pure zero-Three unit tests for the "Midnight Café" Holo Skin (`coffee-midnight-cafe`).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAFE_PHYSICS,
  CAFE_SKIN_ID,
  CAFE_TARGET_ITEM_ID,
  CAFE_TIMING,
  isCafeEnabledForItem,
} from './config';
import {
  CAFE_FRESNEL_F0,
  CafeHeroSimulation,
  CafeIntroChoreoSimulation,
  CafeTimeline,
  FogWipeGrid,
  GlassRainSimulation,
  RainHeightMap,
  computeDropHoldingForceN,
  computeDropWeightN,
  computeGlassFresnel,
  createCafeRng,
  dropVolumeM3,
  evaluateNeonFlickerOn,
  mergeDropRadii,
  sampleSteamCurl,
} from './simulation';
import {
  COFFEE_FLAVOR_ID,
  MIDNIGHT_CAFE_SKIN_ID,
  ROAST_VORTEX_SKIN_ID,
  getCatalogById,
  getCatalogForItem,
} from '../skins/catalog';

test('Midnight Café is registered beside Roast Vortex strictly for Sparkling Coffee', () => {
  assert.equal(CAFE_TARGET_ITEM_ID, COFFEE_FLAVOR_ID);
  assert.equal(CAFE_SKIN_ID, MIDNIGHT_CAFE_SKIN_ID);
  assert.equal(isCafeEnabledForItem('coffee'), true);
  assert.equal(isCafeEnabledForItem('classic'), false);
  assert.equal(isCafeEnabledForItem('campaOrange'), false);

  const coffeeSkins = getCatalogForItem(COFFEE_FLAVOR_ID);
  const ids = coffeeSkins.map((s) => s.id);
  assert.ok(ids.includes(ROAST_VORTEX_SKIN_ID));
  assert.ok(ids.includes(MIDNIGHT_CAFE_SKIN_ID));
  assert.equal(getCatalogById(MIDNIGHT_CAFE_SKIN_ID)?.name, 'Midnight Café');
  assert.equal(getCatalogById(MIDNIGHT_CAFE_SKIN_ID)?.targetItemId, COFFEE_FLAVOR_ID);
});

test('CafeTimeline executes exact 4s intro phases, ramps espresso pour, and plays once per token', () => {
  const tl = new CafeTimeline({ reducedMotion: false });
  assert.equal(tl.activate(1), true);
  assert.equal(tl.getPhase(), 'intro_fog');
  assert.equal(tl.getState().espressoPourIntensity, 0);

  tl.step(0.05);
  assert.equal(tl.getPhase(), 'intro_fog');
  assert.ok(tl.getState().introBokehAlpha > 0);

  // Advance past 1.0s into rain / slow-mo bean shower + crema smoke phase
  for (let i = 0; i < 20; i++) tl.step(0.05);
  assert.equal(tl.getPhase(), 'intro_rain');
  for (let i = 0; i < 10; i++) tl.step(0.05);
  assert.ok(tl.getState().smokeAlpha > 0.2, 'crema smoke plume should swell during beat 2');

  // Advance past 2.5s into upward bean sweep / wipe phase
  for (let i = 0; i < 24; i++) tl.step(0.05);
  assert.equal(tl.getPhase(), 'intro_wipe');
  assert.ok(tl.getState().wipeProgress > 0 && tl.getState().wipeProgress < 1);
  assert.ok(tl.getState().espressoPourIntensity > 0.3, 'espresso pour ramps in during wipe');

  // Advance past 4.0s into hero phase
  for (let i = 0; i < 32; i++) tl.step(0.05);
  assert.equal(tl.getPhase(), 'hero');
  assert.equal(tl.getState().wipeProgress, 1);
  assert.equal(tl.getState().espressoPourIntensity, 1);

  // Re-activating with same token skips intro (plays once per application)
  assert.equal(tl.activate(1), false);
  assert.equal(tl.getPhase(), 'hero');

  // New token replays intro
  assert.equal(tl.activate(2), true);
  assert.equal(tl.getPhase(), 'intro_fog');
});

test('CafeIntroChoreoSimulation executes Video 1+2 beats: radial parting, backlit shower+smoke, and upward sweep', () => {
  const tl = new CafeTimeline({ reducedMotion: false });
  tl.activate(1);
  const choreo = new CafeIntroChoreoSimulation(48, 12, 2714);

  // Pick a center-ish bean to confirm radial parting from anchor (0.5, 0.5)
  const midBean = choreo.beans.reduce((best, cur) =>
    Math.hypot(cur.bedX - 0.5, cur.bedY - 0.5) < Math.hypot(best.bedX - 0.5, best.bedY - 0.5)
      ? cur
      : best
  );
  const startDist = Math.hypot(midBean.bedX - 0.5, midBean.bedY - 0.5);

  tl.step(0.05);
  const v0 = choreo.evaluate(tl.getState(), 0.5, 0.5);
  assert.equal(v0.beansVisible, true);
  assert.equal(v0.smokeVisible, false);

  for (let i = 0; i < 16; i++) tl.step(0.05); // t = 0.85s (parting wave passed center)
  choreo.evaluate(tl.getState(), 0.5, 0.5);
  const partedDist = Math.hypot(midBean.x - 0.5, midBean.y - 0.5);
  assert.ok(partedDist > startDist + 0.12, 'beans should part radially outward from can center');

  // Advance to beat 2 (t ~ 1.6s): slow-mo shower + billowing crema smoke + golden dust
  for (let i = 0; i < 16; i++) tl.step(0.05);
  const v2 = choreo.evaluate(tl.getState(), 0.5, 0.5);
  assert.equal(v2.beansVisible, true);
  assert.equal(v2.smokeVisible, true);
  assert.equal(v2.dustVisible, true);

  // Advance to beat 3 (t ~ 3.0s): upward sweep moves beans toward top of screen
  for (let i = 0; i < 28; i++) tl.step(0.05);
  choreo.evaluate(tl.getState(), 0.5, 0.5);
  const yEarlySweep = choreo.beans[0].y;
  for (let i = 0; i < 6; i++) tl.step(0.05);
  choreo.evaluate(tl.getState(), 0.5, 0.5);
  assert.ok(choreo.beans[0].y < yEarlySweep, 'beat 3 beans must sweep upward across screen');

  // Finish into hero: intro overlay beans turn off cleanly
  for (let i = 0; i < 25; i++) tl.step(0.05);
  const vHero = choreo.evaluate(tl.getState(), 0.5, 0.5);
  assert.equal(vHero.beansVisible, false);
});

test('Neon cup flickers on once during hero reveal, then stays steady at 1.0', () => {
  assert.equal(evaluateNeonFlickerOn(0), 0);
  const early = evaluateNeonFlickerOn(0.1);
  const dip = evaluateNeonFlickerOn(0.22);
  const rise = evaluateNeonFlickerOn(0.4);
  assert.ok(early > 0.3 && dip < early && rise > dip, 'expected realistic ballast flicker');
  assert.equal(evaluateNeonFlickerOn(CAFE_TIMING.neonFlickerOnSec), 1);
  assert.equal(evaluateNeonFlickerOn(CAFE_TIMING.neonFlickerOnSec + 5), 1);

  const tl = new CafeTimeline({ reducedMotion: false });
  tl.activate(1);
  tl.skipIntro();
  for (let i = 0; i < 40; i++) tl.step(0.05);
  assert.equal(tl.getState().neonCupLight, 1);
  tl.step(0.1);
  assert.equal(tl.getState().neonCupLight, 1);
});

test('GlassRainSimulation drops stick until heavy enough, then slide with gravity and clear trails', () => {
  const sim = new GlassRainSimulation(24, 64, 1234);
  const fog = new FogWipeGrid(32, 18);
  const small = sim.spawnDrop(0.5, 0.25, CAFE_PHYSICS.dropStickRadiusM * 0.65)!;
  assert.equal(small.sliding, false);
  const startY = small.y;

  sim.step(0.05, 0, fog);
  assert.equal(small.y, startY, 'light drop should cling before reaching critical radius');

  let slid = false;
  for (let i = 0; i < 160; i++) {
    sim.step(0.05, 0, fog);
    if (small.sliding && small.y > startY + 0.04) {
      slid = true;
      break;
    }
  }
  assert.equal(slid, true, 'drop must eventually slide downward once heavy enough');
  assert.ok(fog.sample(0.5, startY + 0.02) < 0.9, 'sliding drop must clear fog behind it');
});

test('Merging raindrops conserve exact spherical-cap volume (r_new = cbrt(r1^3 + r2^3))', () => {
  const r1 = 0.0021;
  const r2 = 0.0026;
  const rMerged = mergeDropRadii(r1, r2);
  const volDiff = Math.abs(dropVolumeM3(rMerged) - (dropVolumeM3(r1) + dropVolumeM3(r2)));
  assert.ok(volDiff < 1e-12, `volume mismatch: ${volDiff}`);

  const sim = new GlassRainSimulation(16, 32, 77);
  sim.spawnDrop(0.5, 0.5, r1);
  sim.spawnDrop(0.502, 0.502, r2);
  assert.equal(sim.getActiveDropCount(), 2);
  sim.step(CAFE_PHYSICS.fixedDt * 2, 0);
  assert.equal(sim.getActiveDropCount(), 1, 'overlapping drops should merge into one');
  const survivor = sim.drops.find((d) => d.active)!;
  const simVol = dropVolumeM3(survivor.radiusM);
  const expectedVol = dropVolumeM3(r1) + dropVolumeM3(r2);
  assert.ok(Math.abs(simVol - expectedVol) < expectedVol * 0.08);
});

test('FogWipeGrid wipes smoothly on drag and slowly regrows condensation', () => {
  const fog = new FogWipeGrid(40, 24, 0.12);
  fog.fill(0.0);
  fog.stepRegrow(1.5, 0, false);
  const edgeBeforeWipe = fog.sample(0.95, 0.95);
  assert.ok(edgeBeforeWipe > 0.05);

  fog.wipeCircle(0.95, 0.95, 0.15, 1.0);
  assert.ok(fog.sample(0.95, 0.95) < edgeBeforeWipe * 0.25);

  fog.stepRegrow(2.0, 0, false);
  assert.ok(fog.sample(0.95, 0.95) > 0.05, 'wiped fog should slowly return');
});

test('Outro waits 20s idle, turns lights off sequentially with neon cup LAST, tapers pour, and wakes on input', () => {
  const tl = new CafeTimeline({ reducedMotion: false });
  tl.activate(1);
  tl.skipIntro();

  for (let i = 0; i < 390; i++) tl.step(0.05);
  assert.equal(tl.getPhase(), 'hero');

  for (let i = 0; i < 15; i++) tl.step(0.05);
  assert.equal(tl.getPhase(), 'outro');

  for (let i = 0; i < 32; i++) tl.step(0.05);
  const mid = tl.getState();
  assert.ok(mid.espressoPourIntensity < 0.3, 'espresso pour should taper off as café closes');
  assert.ok(mid.neonCupLight > mid.windowBokehLight, 'neon cup must stay on longer than window lights');
  assert.ok(mid.neonCupLight > mid.warmLampLight, 'neon cup must stay on longer than warm lamp');
  assert.ok(mid.neonCupLight > mid.coolRimLight, 'neon cup must stay on longer than cool rim');

  for (let i = 0; i < 60; i++) tl.step(0.05);
  assert.equal(tl.getPhase(), 'closed');
  assert.equal(tl.getState().stayTextAlpha, 1);
  assert.equal(tl.getState().espressoPourIntensity, 0);

  const woke = tl.recordInput(false);
  assert.equal(woke.woke, true);
  assert.equal(tl.getPhase(), 'waking');
  for (let i = 0; i < 25; i++) tl.step(0.05);
  assert.equal(tl.getPhase(), 'hero');
  assert.equal(tl.getState().warmLampLight, 1);
  assert.equal(tl.getState().neonCupLight, 1);
  assert.equal(tl.getState().espressoPourIntensity, 1);
  assert.equal(tl.getState().stayTextAlpha, 0);
});

test('Steam rises with buoyancy/curl, hero stray beans fall clear of can, and pools clear on item switch', () => {
  const hero = new CafeHeroSimulation('coffee', 999);
  assert.equal(hero.steam.length, CAFE_PHYSICS.cupSteamCount);
  assert.equal(hero.droplets.length, CAFE_PHYSICS.canDropletCount);
  assert.equal(hero.fizz.length, CAFE_PHYSICS.canFizzCount);
  assert.equal(hero.heroBeans.length, CAFE_PHYSICS.heroDroppingBeanCount);

  const curlA = sampleSteamCurl(0.1, 0.2, 1.0);
  const curlB = sampleSteamCurl(0.1, 0.2, 1.0);
  assert.deepEqual(curlA, curlB, 'curl noise must be deterministic with zero jitter');

  const p0 = hero.steam[0];
  const initialY = p0.y;
  const initialTemp = p0.temp;
  hero.step(0.25, false);
  assert.ok(p0.y > initialY || p0.age < 0.3, 'steam should rise buoyantly');
  assert.ok(p0.temp <= initialTemp, 'steam should cool as it rises');

  // Verify hero dropping beans advance pourFlowPhase and stay clear of can center/label
  assert.ok(hero.pourFlowPhase > 0, 'pourFlowPhase should advance for twin espresso streams');
  for (let i = 0; i < 20; i++) hero.step(0.05, false);
  for (const b of hero.heroBeans) {
    assert.ok(Math.abs(b.xM) >= 0.039, 'dropping beans must stay clear of can radius & label');
    assert.ok(b.yM >= 0.0049, 'dropping beans must rest on counter floor');
  }

  const rA = createCafeRng(42);
  const rB = createCafeRng(42);
  assert.equal(rA(), rB());
  assert.equal(rA(), rB());

  hero.setActiveItem('classic');
  assert.equal(hero.steam.length, 0);
  assert.equal(hero.droplets.length, 0);
  assert.equal(hero.fizz.length, 0);
  assert.equal(hero.heroBeans.length, 0);
});

test('Reduced motion skips intro immediately and freezes hero simulation', () => {
  const tl = new CafeTimeline({ reducedMotion: true });
  assert.equal(tl.activate(1), false);
  assert.equal(tl.getPhase(), 'hero');
  assert.equal(tl.getState().neonCupLight, 1);

  const hero = new CafeHeroSimulation('coffee', 101);
  const beforeY = hero.steam[0].y;
  hero.step(1.0, true);
  assert.equal(hero.steam[0].y, beforeY, 'reduced motion must hold a still scene');
});

test('Poured espresso conserves liquid volume (reservoir + cup = 1) and hero beans clear can & cup', () => {
  const hero = new CafeHeroSimulation('coffee', 555);
  const startCup = hero.cupFillLevel;
  const startRes = hero.reservoirLevel;
  assert.ok(Math.abs(startCup + startRes - 1.0) < 1e-6);

  // Step 3.0s into active pour: cup rises while portafilter reservoir drains by exact equal volume
  for (let i = 0; i < 60; i++) {
    hero.step(0.05, false);
    assert.ok(
      Math.abs(hero.cupFillLevel + hero.reservoirLevel - 1.0) < 1e-6,
      'poured espresso must conserve volume between reservoir and cup'
    );
    for (const b of hero.heroBeans) {
      assert.ok(Math.abs(b.xM) >= 0.04, 'bean must never intersect can wall');
      if (b.yM < 0.044) {
        assert.ok(Math.abs(b.xM - 0.083) >= 0.027, 'bean must never pass through espresso cup');
      }
      assert.ok(b.yM <= 0.22, 'damped bean bounce must never exceed release height');
    }
  }
  assert.ok(hero.cupFillLevel > startCup + 0.2, 'cup must visibly fill during extraction');
  assert.ok(hero.reservoirLevel < startRes - 0.2, 'reservoir must visibly drain by equal amount');
});

test('SI step is 1/120s, weight scales as r^3 vs holding force as r, and RainHeightMap produces valid normals + F0=0.02 Fresnel', () => {
  assert.ok(Math.abs(CAFE_PHYSICS.fixedDt - 1 / 120) < 1e-9);

  // Weight ~ r^3, Holding ~ r, balance point at dropStickRadiusM
  const r1 = CAFE_PHYSICS.dropStickRadiusM * 0.5;
  const r2 = CAFE_PHYSICS.dropStickRadiusM * 2.0;
  assert.ok(Math.abs(computeDropWeightN(r2) / computeDropWeightN(r1) - 64) < 1e-4);
  assert.ok(Math.abs(computeDropHoldingForceN(r2) / computeDropHoldingForceN(r1) - 4) < 1e-4);
  const wStick = computeDropWeightN(CAFE_PHYSICS.dropStickRadiusM);
  const hStick = computeDropHoldingForceN(CAFE_PHYSICS.dropStickRadiusM);
  assert.ok(Math.abs(wStick - hStick) < wStick * 1e-5);

  // Schlick Fresnel F0 = 0.02
  assert.equal(computeGlassFresnel(1.0, CAFE_FRESNEL_F0), 0.02);
  assert.equal(computeGlassFresnel(0.0, CAFE_FRESNEL_F0), 1.0);
  assert.ok(computeGlassFresnel(0.5, CAFE_FRESNEL_F0) > 0.04);

  // RainHeightMap stamps domes + wet trails and returns unit finite-difference normals
  const sim = new GlassRainSimulation(12, 24, 321);
  sim.spawnDrop(0.5, 0.4, 0.0042);
  sim.step(0.15, 0);
  const hmap = new RainHeightMap(128, 72);
  hmap.stampFromSim(sim, CAFE_PHYSICS.paneHeightM);

  const dropX = sim.drops[0].x;
  const dropY = sim.drops[0].y;
  const dropCenterH = hmap.sampleHeight(dropX, dropY);
  assert.ok(dropCenterH > 0.4, 'drop dome peak should stamp cleanly into height map');

  const edgeN = hmap.sampleNormal(dropX + 0.008, dropY, 4.0);
  const len = Math.hypot(edgeN.nx, edgeN.ny, edgeN.nz);
  assert.ok(Math.abs(len - 1) < 1e-5, 'surface normal must be unit length');
  assert.ok(Math.abs(edgeN.nx) > 0.05 || Math.abs(edgeN.ny) > 0.05, 'drop flank must bend normals');

  const flatN = hmap.sampleNormal(0.1, 0.1, 4.0);
  assert.ok(flatN.nz > 0.99, 'dry glass normal points outward cleanly');
});


