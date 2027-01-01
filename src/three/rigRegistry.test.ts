import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RigRegistry, resolveRigCategory } from './rigRegistry';

describe('rigRegistry', () => {
  it('maps flavor ids into coarse GPU rig categories', () => {
    assert.equal(resolveRigCategory('classic'), 'beverage');
    assert.equal(resolveRigCategory('campa'), 'beverage');
    assert.equal(resolveRigCategory('coffee'), 'beverage');
    assert.equal(resolveRigCategory('biriyani'), 'biriyani');
    assert.equal(resolveRigCategory('bengali'), 'biriyani');
    assert.equal(resolveRigCategory('momos'), 'momos');
    assert.equal(resolveRigCategory('darjeelingFried'), 'momos');
    assert.equal(resolveRigCategory('spirit'), 'spirit');
  });

  it('builds rigs lazily once and disposes selectively or completely', () => {
    const reg = new RigRegistry<{ id: string; disposed: boolean; dispose: () => void }>();
    const counts = new Map<string, number>();

    for (const id of ['beverage', 'biriyani', 'momos']) {
      reg.register(id, () => {
        counts.set(id, (counts.get(id) ?? 0) + 1);
        const rec = {
          id,
          disposed: false,
          dispose() {
            rec.disposed = true;
          },
        };
        return rec;
      });
    }

    assert.equal(reg.stats().builtCount, 0);
    const bev1 = reg.getOrCreate('beverage');
    const bev2 = reg.getOrCreate('beverage');
    assert.strictEqual(bev1, bev2);
    assert.equal(counts.get('beverage'), 1);

    const bir = reg.getOrCreate('biriyani');
    const momo = reg.getOrCreate('momos');
    assert.equal(reg.stats().builtCount, 3);

    const removed = reg.disposeAllExcept(['beverage']);
    assert.equal(removed, 2);
    assert.equal(bev1.disposed, false);
    assert.equal(bir.disposed, true);
    assert.equal(momo.disposed, true);
    assert.deepEqual(reg.stats().builtIds, ['beverage']);

    const cleared = reg.disposeAll();
    assert.equal(cleared, 1);
    assert.equal(bev1.disposed, true);
    assert.equal(reg.stats().builtCount, 0);
  });
});
