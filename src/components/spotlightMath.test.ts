import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSpotlightCoords } from './spotlightMath';

test('computeSpotlightCoords returns local coordinates when pointer is inside bounds', () => {
  const res = computeSpotlightCoords(245, 310, {
    left: 100,
    top: 200,
    width: 400,
    height: 180,
  });

  assert.equal(res.inside, true);
  assert.equal(res.x, 145);
  assert.equal(res.y, 110);
  assert.equal(res.cssX, '145.0px');
  assert.equal(res.cssY, '110.0px');
});

test('computeSpotlightCoords clamps coordinates and marks inside=false when pointer is outside', () => {
  const res = computeSpotlightCoords(620, 180, {
    left: 100,
    top: 200,
    width: 400,
    height: 180,
  });

  assert.equal(res.inside, false);
  assert.equal(res.x, 400);
  assert.equal(res.y, 0);
  assert.equal(res.cssX, '400.0px');
  assert.equal(res.cssY, '0.0px');
});

test('computeSpotlightCoords handles invalid rects or non-finite pointers safely', () => {
  const zeroRect = computeSpotlightCoords(50, 50, {
    left: 0,
    top: 0,
    width: 0,
    height: 100,
  });
  assert.equal(zeroRect.inside, false);
  assert.equal(zeroRect.cssX, '-999px');

  const nanCoord = computeSpotlightCoords(Number.NaN, 50, {
    left: 0,
    top: 0,
    width: 200,
    height: 100,
  });
  assert.equal(nanCoord.inside, false);
  assert.equal(nanCoord.cssY, '-999px');
});
