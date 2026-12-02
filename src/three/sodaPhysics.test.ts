import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expDamp,
  computeCursorTilt,
  computeBerryRepulsion,
  computeParallaxOffset,
  computeBerryFloat,
  validateContactForm,
  calculatePackTotal,
  formatInr,
  getNextFlavorId,
  PARALLAX_MULTIPLIERS,
} from './sodaPhysics';

test('expDamp moves monotonically toward target and handles dt <= 0', () => {
  assert.equal(expDamp(2, 10, 5, 0), 2);
  const mid = expDamp(0, 10, 6, 0.1);
  assert.ok(mid > 0 && mid < 10);
  const closer = expDamp(mid, 10, 6, 0.1);
  assert.ok(closer > mid && closer < 10);
});

test('computeCursorTilt matches 40deg horizontal and 20deg vertical cursor range plus switch spin', () => {
  const center = computeCursorTilt(0, 0, 0);
  assert.equal(center.azimuthDeg, 0);
  assert.equal(center.polarDeg, 90);

  const edge = computeCursorTilt(0.5, -0.5, 360);
  assert.equal(edge.azimuthDeg, 380);
  assert.equal(edge.polarDeg, 80);
});

test('computeBerryRepulsion repels away from pointer inside 400px radius and rests outside', () => {
  const far = computeBerryRepulsion(0, 0, 500, 0);
  assert.equal(far.targetRx, 0);
  assert.equal(far.targetRy, 0);
  assert.equal(far.speedMult, 1);

  const near = computeBerryRepulsion(100, 100, 300, 100);
  // Pointer is left of berry, so berry is pushed right (+X)
  assert.ok(near.targetRx > 0);
  assert.equal(near.targetRy, 0);
  assert.ok(near.speedMult > 1);
});

test('computeParallaxOffset scales cleanly with layer multipliers', () => {
  const fg = computeParallaxOffset(0.5, -0.25, PARALLAX_MULTIPLIERS.foregroundBerries);
  const bg = computeParallaxOffset(0.5, -0.25, PARALLAX_MULTIPLIERS.backgroundBerries);
  assert.equal(fg.x, 30);
  assert.equal(fg.y, -15);
  assert.equal(bg.x, -15);
  assert.equal(bg.y, 7.5);
});

test('computeBerryFloat stays within ±15px vertical and ±6deg roll', () => {
  for (let i = 0; i < 9; i++) {
    const sample = computeBerryFloat(1.37, i);
    assert.ok(Math.abs(sample.floatY) <= 15.0001);
    assert.ok(Math.abs(sample.floatAngleDeg) <= 6.0001);
  }
});

test('validateContactForm rejects invalid inputs and accepts complete entries', () => {
  const bad = validateContactForm({ name: 'A', email: 'not-an-email', message: 'hi' });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.name);
  assert.ok(bad.errors.email);
  assert.ok(bad.errors.message);

  const good = validateContactForm({
    name: 'Alex Rivera',
    email: 'alex@dietsoda.co',
    message: 'Interested in stocking Diet Classic, Zero Lime, and Biriyani.',
  });
  assert.equal(good.valid, true);
  assert.deepEqual(good.errors, {});
});

test('calculatePackTotal applies pack discounts accurately', () => {
  const single = calculatePackTotal(249, 1, 2);
  assert.equal(single.subtotal, 498);
  assert.equal(single.total, 498);

  const case24 = calculatePackTotal(249, 24, 1);
  assert.equal(case24.discountRate, 0.15);
  assert.equal(case24.total, 5079.6);

  const biriyaniFeast = calculatePackTotal(1099, 4, 1);
  assert.equal(biriyaniFeast.discountRate, 0.05);
  assert.equal(biriyaniFeast.total, 4176.2);
});

test('formatInr formats Indian Rupee values cleanly', () => {
  assert.equal(formatInr(249), '₹249');
  assert.equal(formatInr(1099), '₹1,099');
  assert.equal(formatInr(4176.2), '₹4,176.20');
});

test('getNextFlavorId cycles forward and backward across 3 items', () => {
  const order = ['classic', 'blue', 'biriyani'] as const;
  assert.equal(getNextFlavorId(order, 'classic', 1), 'blue');
  assert.equal(getNextFlavorId(order, 'blue', 1), 'biriyani');
  assert.equal(getNextFlavorId(order, 'biriyani', 1), 'classic');
  assert.equal(getNextFlavorId(order, 'classic', -1), 'biriyani');
});
