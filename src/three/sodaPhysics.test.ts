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
  filterFlavorIdsByCategory,
  computeTablePlacement,
  stepLiquidSlosh,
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
  const single = calculatePackTotal(60, 1, 2);
  assert.equal(single.subtotal, 120);
  assert.equal(single.total, 120);

  const case24 = calculatePackTotal(60, 24, 1);
  assert.equal(case24.discountRate, 0.15);
  assert.equal(case24.total, 1224);

  const biriyaniFeast = calculatePackTotal(150, 4, 1);
  assert.equal(biriyaniFeast.discountRate, 0.05);
  assert.equal(biriyaniFeast.total, 570);
});

test('formatInr formats Indian Rupee values cleanly', () => {
  assert.equal(formatInr(60), '₹60');
  assert.equal(formatInr(150), '₹150');
  assert.equal(formatInr(1419.3), '₹1,419.30');
});

test('getNextFlavorId cycles forward and backward across 5 items', () => {
  const order = ['classic', 'blue', 'campa', 'biriyani', 'bengali'] as const;
  assert.equal(getNextFlavorId(order, 'classic', 1), 'blue');
  assert.equal(getNextFlavorId(order, 'blue', 1), 'campa');
  assert.equal(getNextFlavorId(order, 'campa', 1), 'biriyani');
  assert.equal(getNextFlavorId(order, 'biriyani', 1), 'bengali');
  assert.equal(getNextFlavorId(order, 'bengali', 1), 'classic');
  assert.equal(getNextFlavorId(order, 'classic', -1), 'bengali');
});

test('filterFlavorIdsByCategory separates drinks and biryani while preserving order', () => {
  const order = ['classic', 'blue', 'campa', 'biriyani', 'bengali'] as const;
  const lookup = {
    classic: { category: 'drinks' as const },
    blue: { category: 'drinks' as const },
    campa: { category: 'drinks' as const },
    biriyani: { category: 'biryani' as const },
    bengali: { category: 'biryani' as const },
  };
  assert.deepEqual(filterFlavorIdsByCategory(order, lookup, 'all'), [
    'classic',
    'blue',
    'campa',
    'biriyani',
    'bengali',
  ]);
  assert.deepEqual(filterFlavorIdsByCategory(order, lookup, 'drinks'), [
    'classic',
    'blue',
    'campa',
  ]);
  assert.deepEqual(filterFlavorIdsByCategory(order, lookup, 'biryani'), [
    'biriyani',
    'bengali',
  ]);
});

test('computeTablePlacement places soda can, campa 200ml bottle, biriyani handi, and bengali platter flush on coaster surface', () => {
  const tableTopY = -1.16;
  const coasterH = 0.036;
  const coasterTopY = tableTopY + coasterH;

  const soda = computeTablePlacement(false, tableTopY, coasterH);
  const sodaBottomY = soda.pivotY - soda.baseOffsetLocal * soda.scale;
  assert.ok(Math.abs(sodaBottomY - coasterTopY) < 1e-6);

  const campa = computeTablePlacement('campa', tableTopY, coasterH);
  const campaBottomY = campa.pivotY - campa.baseOffsetLocal * campa.scale;
  assert.ok(Math.abs(campaBottomY - coasterTopY) < 1e-6);
  assert.ok(campa.coasterScale < soda.coasterScale);

  const biriyani = computeTablePlacement(true, tableTopY, coasterH);
  const biriyaniBottomY = biriyani.pivotY - biriyani.baseOffsetLocal * biriyani.scale;
  assert.ok(Math.abs(biriyaniBottomY - coasterTopY) < 1e-6);
  assert.ok(biriyani.coasterScale > soda.coasterScale);

  const bengali = computeTablePlacement('bengali', tableTopY, coasterH);
  const bengaliBottomY = bengali.pivotY - bengali.baseOffsetLocal * bengali.scale;
  assert.ok(Math.abs(bengaliBottomY - coasterTopY) < 1e-6);
  assert.ok(bengali.coasterScale > biriyani.coasterScale);
});

test('stepLiquidSlosh stays frozen on dt <= 0 and sloshes toward target gravity slope', () => {
  const slosh = { slopeX: 0, slopeZ: 0, velX: 0, velZ: 0 };
  stepLiquidSlosh(slosh, -0.35, 0.2, 0);
  assert.equal(slosh.slopeX, 0);
  assert.equal(slosh.slopeZ, 0);

  let maxAbsVel = 0;
  for (let i = 0; i < 40; i++) {
    stepLiquidSlosh(slosh, -0.35, 0.2, 1 / 60);
    maxAbsVel = Math.max(maxAbsVel, Math.abs(slosh.velX));
  }
  assert.ok(maxAbsVel > 0.5);
  assert.ok(slosh.slopeX < -0.2);
  assert.ok(slosh.slopeZ > 0.1);

  for (let i = 0; i < 240; i++) {
    stepLiquidSlosh(slosh, -0.35, 0.2, 1 / 60);
  }
  assert.ok(Math.abs(slosh.slopeX - -0.35) < 0.02);
  assert.ok(Math.abs(slosh.slopeZ - 0.2) < 0.02);

  // Rapid movement impulse immediately kicks liquid velocity & slope away from rest
  stepLiquidSlosh(slosh, -0.35, 0.2, 1 / 60, 1.1, -0.8);
  assert.ok(Math.abs(slosh.velX) > 0.7);
  assert.ok(Math.abs(slosh.velZ) > 0.5);
});
