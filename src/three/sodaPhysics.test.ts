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
  TABLE_TURN_CONSTANTS,
  normalizeSignedAngleRad,
  computeCarouselStepDelta,
  computeCarouselSeatVisuals,
  computeCarouselLayout,
  computeSeatWorldTransform,
  evaluateTableTurnFrame,
  PARALLAX_MULTIPLIERS,
  CAMPA_CAN_STUDIO_HIBISCUS_LAYOUT,
  CAMPA_CAN_TABLE_HIBISCUS_ANCHORS,
  COFFEE_STUDIO_FLOWER_LAYOUT,
  COFFEE_TABLE_FLOWER_ANCHORS,
  createHibiscusSpringState,
  evaluateCampaCanHibiscusFloat,
  evaluateCoffeeFlowerFloat,
  stepHibiscusSpring,
  triggerHibiscusBloomImpulse,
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

test('getNextFlavorId cycles forward and backward across 6 items', () => {
  const order = ['classic', 'blue', 'campa', 'coffee', 'biriyani', 'bengali'] as const;
  assert.equal(getNextFlavorId(order, 'classic', 1), 'blue');
  assert.equal(getNextFlavorId(order, 'blue', 1), 'campa');
  assert.equal(getNextFlavorId(order, 'campa', 1), 'coffee');
  assert.equal(getNextFlavorId(order, 'coffee', 1), 'biriyani');
  assert.equal(getNextFlavorId(order, 'biriyani', 1), 'bengali');
  assert.equal(getNextFlavorId(order, 'bengali', 1), 'classic');
  assert.equal(getNextFlavorId(order, 'classic', -1), 'bengali');
});

test('filterFlavorIdsByCategory separates drinks and biryani while preserving order', () => {
  const order = ['classic', 'blue', 'campa', 'coffee', 'biriyani', 'bengali'] as const;
  const lookup = {
    classic: { category: 'drinks' as const },
    blue: { category: 'drinks' as const },
    campa: { category: 'drinks' as const },
    coffee: { category: 'drinks' as const },
    biriyani: { category: 'biryani' as const },
    bengali: { category: 'biryani' as const },
  };
  assert.deepEqual(filterFlavorIdsByCategory(order, lookup, 'all'), [
    'classic',
    'blue',
    'campa',
    'coffee',
    'biriyani',
    'bengali',
  ]);
  assert.deepEqual(filterFlavorIdsByCategory(order, lookup, 'drinks'), [
    'classic',
    'blue',
    'campa',
    'coffee',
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

  const coffee = computeTablePlacement('coffee', tableTopY, coasterH);
  const coffeeBottomY = coffee.pivotY - coffee.baseOffsetLocal * coffee.scale;
  assert.ok(Math.abs(coffeeBottomY - coasterTopY) < 1e-6);
  assert.ok(coffee.coasterScale < soda.coasterScale);

  const biriyani = computeTablePlacement(true, tableTopY, coasterH);
  const biriyaniBottomY = biriyani.pivotY - biriyani.baseOffsetLocal * biriyani.scale;
  assert.ok(Math.abs(biriyaniBottomY - coasterTopY) < 1e-6);
  assert.ok(biriyani.coasterScale > soda.coasterScale);

  const bengali = computeTablePlacement('bengali', tableTopY, coasterH);
  const bengaliBottomY = bengali.pivotY - bengali.baseOffsetLocal * bengali.scale;
  assert.ok(Math.abs(bengaliBottomY - coasterTopY) < 1e-6);
  assert.ok(bengali.coasterScale > biriyani.coasterScale);

  // Verify every item remains flush on its scaled coaster and coaster stays flush on walnut table during rotation
  for (const s of [0.35, 0.68, 0.85, 1.0]) {
    const seatOffsetY = tableTopY * (1 - s);
    const coasterBottomWorldY = seatOffsetY + s * tableTopY;
    const coasterTopWorldY = seatOffsetY + s * (tableTopY + coasterH);
    assert.ok(Math.abs(coasterBottomWorldY - tableTopY) < 1e-6);
    for (const p of [soda, campa, coffee, biriyani, bengali]) {
      const scaledPivotY = tableTopY + (p.pivotY - tableTopY) * s;
      const itemBottomWorldY = scaledPivotY - p.baseOffsetLocal * p.scale * s;
      assert.ok(Math.abs(itemBottomWorldY - coasterTopWorldY) < 1e-6);
    }
  }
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

test('computeSeatWorldTransform places active seat at origin and adjacent seats sliding straight horizontally', () => {
  const { PIVOT_Z, SEAT_RADIUS, STEP_ANGLE_RAD, SLIDE_STEP_X } = TABLE_TURN_CONSTANTS;

  const front = computeSeatWorldTransform(-0.8, 0.8, PIVOT_Z, SEAT_RADIUS, STEP_ANGLE_RAD);
  assert.ok(Math.abs(front.x) < 1e-6);
  assert.ok(Math.abs(front.z) < 1e-6);
  assert.ok(Math.abs(front.facingYaw) < 1e-6);

  const rightSeat = computeSeatWorldTransform(STEP_ANGLE_RAD, 0, PIVOT_Z, SEAT_RADIUS, STEP_ANGLE_RAD);
  assert.ok(Math.abs(rightSeat.x - SLIDE_STEP_X) < 1e-6);
  assert.equal(rightSeat.z, 0);
  assert.equal(rightSeat.facingYaw, 0);

  const leftSeat = computeSeatWorldTransform(-STEP_ANGLE_RAD, 0, PIVOT_Z, SEAT_RADIUS, STEP_ANGLE_RAD);
  assert.ok(Math.abs(leftSeat.x + SLIDE_STEP_X) < 1e-6);
  assert.equal(leftSeat.z, 0);
  assert.equal(leftSeat.facingYaw, 0);
});

test('evaluateTableTurnFrame eases monotonically from start angle to target angle and finishes cleanly', () => {
  const from = 0;
  const to = -TABLE_TURN_CONSTANTS.STEP_ANGLE_RAD;

  const start = evaluateTableTurnFrame(0, from, to);
  assert.equal(start.angle, from);
  assert.equal(start.done, false);
  assert.equal(start.outVisible, true);

  const mid = evaluateTableTurnFrame(TABLE_TURN_CONSTANTS.DURATION_SEC * 0.45, from, to);
  assert.ok(mid.angle < from && mid.angle > to);
  assert.ok(mid.angularVel < 0);
  assert.equal(mid.inScale, 1);

  const end = evaluateTableTurnFrame(TABLE_TURN_CONSTANTS.DURATION_SEC, from, to);
  assert.equal(end.angle, to);
  assert.equal(end.done, true);
  assert.equal(end.outVisible, false);
  assert.equal(end.angularVel, 0);
});

test('normalizeSignedAngleRad wraps angles cleanly into [-PI, PI]', () => {
  assert.ok(Math.abs(normalizeSignedAngleRad(0)) < 1e-6);
  assert.ok(Math.abs(normalizeSignedAngleRad(Math.PI * 2)) < 1e-6);
  const wrapped = normalizeSignedAngleRad(Math.PI * 1.5);
  assert.ok(Math.abs(wrapped - -Math.PI * 0.5) < 1e-6);
});

test('computeCarouselStepDelta honors neighbor direction and picks shortest arc for jumps', () => {
  assert.equal(computeCarouselStepDelta(0, 1, 6, 1), 1);
  assert.equal(computeCarouselStepDelta(0, 5, 6, -1), -1);
  assert.equal(computeCarouselStepDelta(0, 4, 6, 1), -2);
  assert.equal(computeCarouselStepDelta(0, 2, 6, 1), 2);
});

test('computeCarouselSeatVisuals shows center hero at 1.0x and left/right flanking seats at ~0.68x', () => {
  const step = TABLE_TURN_CONSTANTS.STEP_ANGLE_RAD;
  const center = computeCarouselSeatVisuals(0);
  assert.equal(center.visible, true);
  assert.ok(Math.abs(center.scale - 1.0) < 1e-6);

  const right = computeCarouselSeatVisuals(step);
  const left = computeCarouselSeatVisuals(-step);
  assert.equal(right.visible, true);
  assert.equal(left.visible, true);
  assert.ok(Math.abs(right.scale - TABLE_TURN_CONSTANTS.FLANK_SCALE) < 1e-3);
  assert.ok(Math.abs(left.scale - TABLE_TURN_CONSTANTS.FLANK_SCALE) < 1e-3);

  const back = computeCarouselSeatVisuals(Math.PI);
  assert.equal(back.visible, false);
  assert.equal(back.scale, 0);

  const explodedFlank = computeCarouselSeatVisuals(step, 1);
  assert.equal(explodedFlank.visible, false);
});

test('computeCarouselLayout builds even 4-seat beverages ring and 2-seat food arc while keeping 6-seat default', () => {
  const allLayout = computeCarouselLayout(6);
  assert.equal(allLayout.wraps, true);
  assert.equal(allLayout.seatAngles.length, 6);
  assert.ok(Math.abs(allLayout.stepAngleRad - TABLE_TURN_CONSTANTS.STEP_ANGLE_RAD) < 1e-6);

  const drinksLayout = computeCarouselLayout(4);
  assert.equal(drinksLayout.wraps, true);
  assert.equal(drinksLayout.seatAngles.length, 4);
  const drinkFlank = computeCarouselSeatVisuals(
    drinksLayout.stepAngleRad,
    0,
    drinksLayout.stepAngleRad,
    drinksLayout.visibleHalfArcRad
  );
  assert.equal(drinkFlank.visible, true);
  assert.ok(Math.abs(drinkFlank.scale - TABLE_TURN_CONSTANTS.FLANK_SCALE) < 1e-3);
  const drinkBack = computeCarouselSeatVisuals(
    Math.PI,
    0,
    drinksLayout.stepAngleRad,
    drinksLayout.visibleHalfArcRad
  );
  assert.equal(drinkBack.visible, false);

  const foodLayout = computeCarouselLayout(2);
  assert.equal(foodLayout.wraps, false);
  assert.equal(foodLayout.seatAngles.length, 2);
  const foodPair = computeCarouselSeatVisuals(
    foodLayout.seatAngles[1],
    0,
    foodLayout.stepAngleRad,
    foodLayout.visibleHalfArcRad
  );
  assert.equal(foodPair.visible, true);
  assert.ok(Math.abs(foodPair.scale - TABLE_TURN_CONSTANTS.FLANK_SCALE) < 1e-3);
});

test('Campa Cola Can floating White Hibiscus anchors maintain clearance and respond to interactive spring impulses', () => {
  assert.ok(CAMPA_CAN_STUDIO_HIBISCUS_LAYOUT.length >= 6);
  assert.ok(CAMPA_CAN_TABLE_HIBISCUS_ANCHORS.length >= 6);

  for (const studioSpot of CAMPA_CAN_STUDIO_HIBISCUS_LAYOUT) {
    assert.ok(studioSpot.scale > 0.3 && studioSpot.scale < 1.0);
    assert.ok(Math.hypot(studioSpot.x, studioSpot.y) > 0.9);
  }

  for (const anchor of CAMPA_CAN_TABLE_HIBISCUS_ANCHORS) {
    assert.ok(anchor.y >= 0.45, 'tabletop White Hibiscus should hover well above coaster');
    const radialDist = Math.hypot(anchor.x, anchor.z);
    assert.ok(radialDist > 0.58, 'tabletop White Hibiscus should clear the can shell');
    const p0 = evaluateCampaCanHibiscusFloat(anchor, 0);
    const p1 = evaluateCampaCanHibiscusFloat(anchor, 2.35);
    assert.ok(Math.abs(p1.y - anchor.y) <= anchor.bobAmp + 1e-6);
    assert.ok(Math.abs(p1.x - anchor.x) <= anchor.driftAmp + 1e-6);
    assert.ok(Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0);
  }

  // Verify 2nd-order interactive bloom & bounce spring returns cleanly to rest
  const spring = createHibiscusSpringState(0.5);
  triggerHibiscusBloomImpulse(spring, 2.4, 1.5, -0.8, 7.5, 4.0);
  assert.ok(spring.vx > 0 && spring.spinVel > 5 && spring.scaleVel > 2);

  for (let i = 0; i < 60; i++) {
    stepHibiscusSpring(spring, 1 / 60, 0, 0, 0, false);
  }
  assert.ok(Math.abs(spring.ox) < 0.08);
  assert.ok(Math.abs(spring.oy) < 0.08);
  assert.ok(Math.abs(spring.scaleOffset) < 0.05);
  assert.ok(Number.isFinite(spring.spinAngle));

  // Verify hover gently elevates bloom scale
  for (let i = 0; i < 40; i++) {
    stepHibiscusSpring(spring, 1 / 60, 0.1, 0, 0, true);
  }
  assert.ok(spring.hoverBlend > 0.85);
  assert.ok(spring.scaleOffset > 0.1);
});

test('Sparkling Coffee floating Coffee Flower anchors maintain clearance and bounded drift', () => {
  assert.ok(COFFEE_STUDIO_FLOWER_LAYOUT.length >= 6);
  assert.ok(COFFEE_TABLE_FLOWER_ANCHORS.length >= 6);

  for (const studioSpot of COFFEE_STUDIO_FLOWER_LAYOUT) {
    assert.ok(studioSpot.scale > 0.3 && studioSpot.scale < 1.0);
    assert.ok(Math.hypot(studioSpot.x, studioSpot.y) > 0.9);
  }

  for (const anchor of COFFEE_TABLE_FLOWER_ANCHORS) {
    assert.ok(anchor.y >= 0.45, 'tabletop Coffee Flower should hover cleanly above coaster and beans');
    assert.ok(Math.hypot(anchor.x, anchor.z) > 0.58, 'tabletop Coffee Flower should clear the can shell');
    const p0 = evaluateCoffeeFlowerFloat(anchor, 0);
    const p1 = evaluateCoffeeFlowerFloat(anchor, 2.1);
    assert.ok(Math.abs(p1.y - anchor.y) <= anchor.bobAmp + 1e-6);
    assert.ok(Math.abs(p1.x - anchor.x) <= anchor.driftAmp + 1e-6);
    assert.ok(Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0);
  }
});
