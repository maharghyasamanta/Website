import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOLO_PARTICLE_CAP_HIGH,
  HOLO_PARTICLE_CAP_LOW,
  computePortraitDistance,
  createSpringPulseState,
  resolveParticleBudget,
  stepSpringPulse,
  triggerSpringPulse,
} from './index';

test('springPulse settles deterministically and produces identical peak across 60/120/240 Hz', () => {
  const s60 = createSpringPulseState();
  const s120 = createSpringPulseState();
  const s240 = createSpringPulseState();

  triggerSpringPulse(s60, 'cartPulse');
  triggerSpringPulse(s120, 'cartPulse');
  triggerSpringPulse(s240, 'cartPulse');

  let peak60 = 0;
  let peak120 = 0;
  let peak240 = 0;

  for (let i = 0; i < 60; i++) peak60 = Math.max(peak60, stepSpringPulse(s60, 1 / 60, false));
  for (let i = 0; i < 120; i++) peak120 = Math.max(peak120, stepSpringPulse(s120, 1 / 120, false));
  for (let i = 0; i < 240; i++) peak240 = Math.max(peak240, stepSpringPulse(s240, 1 / 240, false));

  assert.ok(peak60 > 0.3);
  assert.ok(Math.abs(peak60 - peak120) < 0.04);
  assert.ok(Math.abs(peak120 - peak240) < 0.02);

  // Reduce effects collapses immediately to 0
  assert.equal(stepSpringPulse(s60, 1 / 60, true), 0);
  assert.equal(s60.active, null);
});

test('resolveParticleBudget enforces hard caps and step-down ladder scaling', () => {
  assert.equal(resolveParticleBudget(1500, 'high', 0, false), HOLO_PARTICLE_CAP_HIGH);
  assert.equal(resolveParticleBudget(1500, 'low', 0, false), HOLO_PARTICLE_CAP_LOW);
  assert.ok(resolveParticleBudget(900, 'high', 1, false) < 400);
  assert.ok(resolveParticleBudget(900, 'high', 4, false) <= 225);
  assert.equal(resolveParticleBudget(900, 'high', 0, true), 0);
});

test('computePortraitDistance scales proportionally with radius and fov', () => {
  const d1 = computePortraitDistance(1.0, 34, 1.28);
  const d2 = computePortraitDistance(2.0, 34, 1.28);
  assert.ok(d1 > 3 && d1 < 5);
  assert.ok(Math.abs(d2 - d1 * 2) < 0.01);
});
