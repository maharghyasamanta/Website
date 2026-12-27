/**
 * Pure-logic cache for rendered skin portrait thumbnails keyed by `${skinId}@v${version}`.
 * Handles hit/miss counters, invalidation on version bump, and optional revoke callback.
 * ZERO Three.js imports.
 */

import type { SkinPortraitEntry } from './types';

export interface PortraitCache {
  get: (skinId: string, version: number) => string | null;
  set: (skinId: string, version: number, dataUrl: string, nowMs?: number) => SkinPortraitEntry;
  has: (skinId: string, version: number) => boolean;
  invalidateSkin: (skinId: string) => number;
  clear: () => void;
  getStats: () => { hits: number; misses: number; size: number };
}

export function makePortraitCacheKey(skinId: string, version: number): string {
  return `${skinId}@v${version}`;
}

export function createPortraitCache(
  onRevoke?: (url: string) => void
): PortraitCache {
  const entries = new Map<string, SkinPortraitEntry>();
  let hits = 0;
  let misses = 0;

  const revokeIfNeeded = (entry: SkinPortraitEntry) => {
    if (onRevoke && entry.dataUrl.startsWith('blob:')) {
      onRevoke(entry.dataUrl);
    }
  };

  return {
    get(skinId, version) {
      const key = makePortraitCacheKey(skinId, version);
      const entry = entries.get(key);
      if (entry) {
        hits++;
        return entry.dataUrl;
      }
      misses++;
      return null;
    },

    set(skinId, version, dataUrl, nowMs = Date.now()) {
      const key = makePortraitCacheKey(skinId, version);
      // Invalidate any stale versions for this same skinId
      for (const [k, existing] of entries.entries()) {
        if (existing.skinId === skinId && k !== key) {
          revokeIfNeeded(existing);
          entries.delete(k);
        }
      }
      const existing = entries.get(key);
      if (existing && existing.dataUrl !== dataUrl) {
        revokeIfNeeded(existing);
      }
      const entry: SkinPortraitEntry = {
        key,
        skinId,
        version,
        dataUrl,
        createdAtMs: nowMs,
      };
      entries.set(key, entry);
      return entry;
    },

    has(skinId, version) {
      return entries.has(makePortraitCacheKey(skinId, version));
    },

    invalidateSkin(skinId) {
      let removed = 0;
      for (const [k, entry] of entries.entries()) {
        if (entry.skinId === skinId) {
          revokeIfNeeded(entry);
          entries.delete(k);
          removed++;
        }
      }
      return removed;
    },

    clear() {
      for (const entry of entries.values()) {
        revokeIfNeeded(entry);
      }
      entries.clear();
    },

    getStats() {
      return { hits, misses, size: entries.size };
    },
  };
}
