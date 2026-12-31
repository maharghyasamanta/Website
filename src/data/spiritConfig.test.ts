import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPIRIT_OPTIONS,
  SPIRIT_ORDER,
  SPIRIT_GLASS_DIMENSIONS_MM,
  validateSpiritId,
  clampIceCubes,
  normalizeOrderOptions,
  getCartLineKey,
  parseCartLineKey,
  formatSpiritOptionsCaption,
  formatSpiritOrderTag,
  solveSpiritLiquidLevelMm,
} from './spiritConfig';

test('spirit options define exact physical colors, attenuation, IOR, and Gin garnish', () => {
  assert.deepEqual(SPIRIT_ORDER, ['rum', 'whisky', 'vodka', 'gin']);
  assert.equal(SPIRIT_OPTIONS.rum.attenuationDistance, 0.07);
  assert.equal(SPIRIT_OPTIONS.whisky.attenuationDistance, 0.09);
  assert.equal(SPIRIT_OPTIONS.vodka.attenuationDistance, 2.0);
  assert.equal(SPIRIT_OPTIONS.gin.attenuationDistance, 2.0);
  assert.equal(SPIRIT_OPTIONS.vodka.ior, 1.333);
  assert.equal(SPIRIT_OPTIONS.gin.ior, 1.34);
  assert.equal(SPIRIT_OPTIONS.gin.hasGarnish, true);
  assert.equal(SPIRIT_OPTIONS.rum.hasGarnish, false);
  assert.equal(SPIRIT_OPTIONS.whisky.hasGarnish, false);
  assert.equal(SPIRIT_OPTIONS.vodka.hasGarnish, false);
});

test('validateSpiritId and clampIceCubes sanitize out-of-range and unknown inputs', () => {
  assert.equal(validateSpiritId('GIN'), 'gin');
  assert.equal(validateSpiritId(' whisky '), 'whisky');
  assert.equal(validateSpiritId('tequila'), 'rum');
  assert.equal(validateSpiritId(undefined), 'rum');

  assert.equal(clampIceCubes(-5), 0);
  assert.equal(clampIceCubes(0), 0);
  assert.equal(clampIceCubes(2.6), 3);
  assert.equal(clampIceCubes(12), 8);
  assert.equal(clampIceCubes(NaN), 2);
});

test('getCartLineKey distinguishes spirit & ice combinations while keeping non-spirit keys plain', () => {
  assert.equal(getCartLineKey('biriyani'), 'biriyani');
  const rum2 = getCartLineKey('spirit', { spirit: 'rum', iceCubes: 2 });
  const gin4 = getCartLineKey('spirit', { spirit: 'gin', iceCubes: 4 });
  assert.notEqual(rum2, gin4);
  assert.equal(rum2, 'spirit::rum::2');
  assert.equal(gin4, 'spirit::gin::4');
  assert.deepEqual(parseCartLineKey(gin4), {
    itemId: 'spirit',
    options: { spirit: 'gin', iceCubes: 4 },
  });
  assert.equal(normalizeOrderOptions('classic', { spirit: 'gin', iceCubes: 3 }), undefined);
});

test('formatSpiritOptionsCaption and formatSpiritOrderTag format Neat and cube counts accurately', () => {
  assert.equal(formatSpiritOptionsCaption({ spirit: 'rum', iceCubes: 0 }), 'Rum · Neat');
  assert.equal(formatSpiritOptionsCaption({ spirit: 'rum', iceCubes: 1 }), 'Rum · On the rocks · 1 cube');
  assert.equal(formatSpiritOptionsCaption({ spirit: 'gin', iceCubes: 4 }), 'Gin · On the rocks · 4 cubes');
  assert.equal(formatSpiritOrderTag({ spirit: 'gin', iceCubes: 3 }), 'Gin · Ice: 3 cubes');
});

test('solveSpiritLiquidLevelMm increases monotonically from 0..8 cubes and stays >= 8mm below rim', () => {
  const maxSafeLevel =
    SPIRIT_GLASS_DIMENSIONS_MM.cavityHeight - SPIRIT_GLASS_DIMENSIONS_MM.rimSafetyClearanceMm;
  let prev = 0;
  for (let ice = 0; ice <= 8; ice++) {
    const level = solveSpiritLiquidLevelMm(ice);
    assert.ok(level > prev, `Expected liquid level for ${ice} cubes (${level}mm) > ${prev}mm`);
    assert.ok(level <= maxSafeLevel, `Expected liquid level (${level}mm) <= ${maxSafeLevel}mm`);
    prev = level;
  }
});
