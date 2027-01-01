import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readJsonStorage, removeStorageKey, writeJsonStorage, type StorageLike } from './storage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('storage helpers', () => {
  it('round-trips versioned payloads and preserves legacy un-versioned reads', () => {
    const mem = createMemoryStorage();
    assert.equal(writeJsonStorage('k1', { count: 3 }, 1, mem), true);
    assert.deepEqual(readJsonStorage('k1', { count: 0 }, 1, mem), { count: 3 });

    // Version mismatch safely returns fallback
    assert.deepEqual(readJsonStorage('k1', { count: 0 }, 2, mem), { count: 0 });

    // Legacy raw payload stays backward compatible
    mem.setItem('legacy', JSON.stringify({ items: ['classic'] }));
    assert.deepEqual(readJsonStorage('legacy', { items: [] as string[] }, 1, mem), {
      items: ['classic'],
    });

    assert.equal(removeStorageKey('k1', mem), true);
    assert.deepEqual(readJsonStorage('k1', { count: 9 }, 1, mem), { count: 9 });
  });

  it('swallows corrupted JSON and throwing storage safely', () => {
    const mem = createMemoryStorage();
    mem.setItem('bad', '{not-json');
    assert.deepEqual(readJsonStorage('bad', { ok: true }, 1, mem), { ok: true });

    const broken: StorageLike = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    assert.equal(readJsonStorage('x', 'fb', 1, broken), 'fb');
    assert.equal(writeJsonStorage('x', 'v', 1, broken), false);
    assert.equal(removeStorageKey('x', broken), false);
  });
});
