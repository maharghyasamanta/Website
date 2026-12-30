import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { FLAVORS, FLAVOR_ORDER } from '../../data/flavors';
import { getCatalogForItem } from '../../skins/catalog';
import { computeStoryViewportFraming } from '../../utils/scrollStory';
import { computeTablePlacement } from '../sodaPhysics';
import { createMomoPiece, DARJEELING_BOARD } from './index';

test('Darjeeling Panfried and Steamed Momos are wired cleanly in momos category with no skins', () => {
  const momoIdx = FLAVOR_ORDER.indexOf('momo');
  const friedIdx = FLAVOR_ORDER.indexOf('darjeelingFried');
  const steamedIdx = FLAVOR_ORDER.indexOf('darjeelingSteamed');
  assert.ok(momoIdx >= 0);
  assert.equal(friedIdx, momoIdx + 1);
  assert.equal(steamedIdx, momoIdx + 2);

  const fried = FLAVORS.darjeelingFried;
  assert.equal(fried.category, 'momos');
  assert.equal(fried.name, 'Panfried Darjeeling Momo');
  assert.equal(fried.shortNote, 'Panfried');
  assert.equal(fried.volumeLabel, '5 pcs');
  assert.equal(fried.price, 120);
  assert.equal(fried.isVeg, false);
  assert.equal(fried.bgInner, '#5a1c0c');
  assert.equal(fried.bgMid, '#240a05');
  assert.equal(fried.bgOuter, '#070302');
  assert.equal(fried.fogHex, 0x180a05);
  assert.equal(fried.canAccentHex, '#f97316');
  assert.deepEqual(
    fried.anatomyCallouts.map((c) => c.label.toLowerCase()),
    ['crisp seared base', 'red chilli glaze', 'chopped herbs', 'dipping sauce']
  );

  const steamed = FLAVORS.darjeelingSteamed;
  assert.equal(steamed.category, 'momos');
  assert.equal(steamed.name, 'Steamed Darjeeling Momo');
  assert.equal(steamed.shortNote, 'Steamed');
  assert.equal(steamed.volumeLabel, '5 pcs');
  assert.equal(steamed.price, 100);
  assert.equal(steamed.isVeg, false);
  assert.equal(steamed.bgInner, '#3a3226');
  assert.equal(steamed.bgMid, '#17130e');
  assert.equal(steamed.bgOuter, '#060504');
  assert.equal(steamed.fogHex, 0x120f0a);
  assert.equal(steamed.canAccentHex, '#f5e6c8');
  assert.deepEqual(
    steamed.anatomyCallouts.map((c) => c.label.toLowerCase()),
    ['thin translucent wrapper', 'juicy chicken filling', 'spring onion', 'tomato-chilli dip']
  );

  assert.equal(getCatalogForItem('darjeelingFried').length, 0);
  assert.equal(getCatalogForItem('darjeelingSteamed').length, 0);
});

test('Darjeeling momos use wide-dish story framing and flush tabletop placement', () => {
  const tableTopY = -1.16;
  const coasterH = 0.036;
  const coasterTopY = tableTopY + coasterH;

  for (const id of ['darjeelingFried', 'darjeelingSteamed'] as const) {
    const p = computeTablePlacement(id, tableTopY, coasterH);
    assert.equal(p.scale, 1.04);
    assert.equal(p.baseOffsetLocal, 0.0);
    assert.ok(Math.abs(p.pivotY - coasterTopY) < 1e-6);

    const mobile = computeStoryViewportFraming(id, 390, true);
    const desktop = computeStoryViewportFraming(id, 1440, true);
    assert.ok(mobile.scaleMultiplier < desktop.scaleMultiplier);
    assert.ok(mobile.offsetX < 0);
  }

  assert.ok(DARJEELING_BOARD.bodyWidth > 2.0 && DARJEELING_BOARD.bodyDepth >= 1.5);
});

test('Darjeeling fried and steamed momo procedural geometries stay well below triangle budget and reduce in compact mode', () => {
  const countTris = (geo: THREE.BufferGeometry) =>
    geo.index ? geo.index.count / 3 : geo.getAttribute('position').count / 3;

  const friedHi = createMomoPiece('darjeelingFried', 2101, { compact: false });
  const friedLo = createMomoPiece('darjeelingFried', 2101, { compact: true });
  assert.ok(friedHi.glazeGeo);
  const fried5Tris = (countTris(friedHi.doughGeo) + countTris(friedHi.glazeGeo!)) * 5;
  const fried5CompactTris = (countTris(friedLo.doughGeo) + countTris(friedLo.glazeGeo!)) * 5;
  assert.ok(fried5Tris < 120_000, `Expected 5 fried momos well below 200k tris, got ${fried5Tris}`);
  assert.ok(fried5CompactTris < fried5Tris * 0.55);

  const steamedHi = createMomoPiece('darjeelingSteamed', 3101, { compact: false });
  const steamedLo = createMomoPiece('darjeelingSteamed', 3101, { compact: true });
  assert.equal(steamedHi.glazeGeo, undefined);
  assert.ok(steamedHi.doughGeo.getAttribute('aThinness'), 'Steamed momo must include aThinness SSS attribute');
  const steamed5Tris = countTris(steamedHi.doughGeo) * 5;
  const steamed5CompactTris = countTris(steamedLo.doughGeo) * 5;
  assert.ok(steamed5Tris < 120_000, `Expected 5 steamed momos well below 200k tris, got ${steamed5Tris}`);
  assert.ok(steamed5CompactTris < steamed5Tris * 0.55);

  friedHi.doughGeo.dispose();
  friedHi.glazeGeo?.dispose();
  friedLo.doughGeo.dispose();
  friedLo.glazeGeo?.dispose();
  steamedHi.doughGeo.dispose();
  steamedLo.doughGeo.dispose();
});
