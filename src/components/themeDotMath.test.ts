import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMoonDots,
  buildPairedDotParticles,
  buildSunDots,
  computeThemeWipeGeometry,
  evaluateDotParticle,
} from './themeDotMath';

test('buildMoonDots and buildSunDots generate dense normalized dot-matrix icons inside [0, 1]', () => {
  const moon = buildMoonDots();
  const sun = buildSunDots();

  assert.ok(moon.length >= 25, `expected rich crescent moon dots, got ${moon.length}`);
  assert.ok(sun.length >= 25, `expected rich sun dots, got ${sun.length}`);

  for (const pt of [...moon, ...sun]) {
    assert.ok(pt.x >= 0 && pt.x <= 1, `x out of bounds: ${pt.x}`);
    assert.ok(pt.y >= 0 && pt.y <= 1, `y out of bounds: ${pt.y}`);
    assert.ok(pt.size > 0 && pt.size <= 1.2);
    assert.ok(pt.alpha > 0 && pt.alpha <= 1);
  }
});

test('evaluateDotParticle settles exactly on moon at 0, scatters at 0.5, and settles on sun at 1', () => {
  const particles = buildPairedDotParticles(4207);
  assert.ok(particles.length >= 30);

  let maxMidScatter = 0;
  for (const p of particles) {
    const atMoon = evaluateDotParticle(p, 0);
    const atMid = evaluateDotParticle(p, 0.5);
    const atSun = evaluateDotParticle(p, 1);

    assert.ok(Math.abs(atMoon.x - p.from.x) < 1e-6);
    assert.ok(Math.abs(atMoon.y - p.from.y) < 1e-6);
    assert.equal(atMoon.scatterAmount, 0);

    assert.ok(Math.abs(atSun.x - p.to.x) < 1e-6);
    assert.ok(Math.abs(atSun.y - p.to.y) < 1e-6);
    assert.ok(Math.abs(atSun.scatterAmount) < 1e-6);

    maxMidScatter = Math.max(maxMidScatter, atMid.scatterAmount);
  }

  assert.ok(maxMidScatter > 0.8, 'particles should visibly burst/scatter mid-transition');
});

test('computeThemeWipeGeometry calculates farthest corner radius from toggle origin', () => {
  const g = computeThemeWipeGeometry(1050, 36, 1280, 800);
  assert.equal(g.cx, 1050);
  assert.equal(g.cy, 36);
  const expected = Math.hypot(1050, 800 - 36);
  assert.ok(Math.abs(g.endRadius - expected) < 1e-6);

  const clamped = computeThemeWipeGeometry(-40, 2000, 1280, 800);
  assert.equal(clamped.cx, 0);
  assert.equal(clamped.cy, 800);
  assert.ok(Math.abs(clamped.endRadius - Math.hypot(1280, 800)) < 1e-6);
});
