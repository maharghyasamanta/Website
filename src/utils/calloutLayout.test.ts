import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeElbowCalloutGeometry,
  resolveStaggeredCalloutSlots,
} from './calloutLayout';

test('resolveStaggeredCalloutSlots separates overlapping same-side callouts while keeping bounds', () => {
  const slots = resolveStaggeredCalloutSlots(
    [
      { y: 200, side: 'left' },
      { y: 210, side: 'left' },
      { y: 260, side: 'right' },
      { y: 490, side: 'right' },
    ],
    120,
    500,
    60
  );

  assert.equal(slots.length, 4);
  assert.ok(slots[1] - slots[0] >= 60);
  assert.ok(slots[2] >= 120 && slots[3] <= 500);
});

test('computeElbowCalloutGeometry builds outer left/right elbow paths cleanly', () => {
  const left = computeElbowCalloutGeometry(640, 220, 210, 'left', 1440);
  assert.equal(left.textAnchor, 'end');
  assert.ok(left.kneeX < left.anchorX);
  assert.ok(left.endX < left.kneeX);
  assert.ok(left.labelX < left.endX);
  assert.ok(left.pathLength > 40);

  const right = computeElbowCalloutGeometry(800, 250, 260, 'right', 1440);
  assert.equal(right.textAnchor, 'start');
  assert.ok(right.kneeX > right.anchorX);
  assert.ok(right.endX > right.kneeX);
  assert.ok(right.labelX > right.endX);
  assert.ok(right.pathLength > 40);
});
