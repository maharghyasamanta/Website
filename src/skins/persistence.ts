/**
 * Safe persistence helpers for equipped skin selections and `?skin=` URL param.
 * ZERO Three.js imports.
 */

export const SKIN_STORAGE_PREFIX = 'resutoran_v1_skin_';

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export function getSkinStorageKey(itemId: string): string {
  return `${SKIN_STORAGE_PREFIX}${itemId}`;
}

export function readEquippedSkinId(
  itemId: string,
  validSkinIds: readonly string[],
  storage?: StorageLike | null
): string | null {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return null;
  try {
    const raw = store.getItem(getSkinStorageKey(itemId));
    if (!raw) return null;
    // Accept either raw string id or JSON `{ skinId }` envelope for forward compatibility
    let parsedId: string | null = null;
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      const obj = JSON.parse(trimmed) as unknown;
      if (obj && typeof obj === 'object' && 'skinId' in obj) {
        const candidate = (obj as { skinId?: unknown }).skinId;
        if (typeof candidate === 'string') parsedId = candidate;
      }
    } else {
      parsedId = trimmed;
    }
    if (!parsedId || !validSkinIds.includes(parsedId)) {
      return null;
    }
    return parsedId;
  } catch {
    return null;
  }
}

export function writeEquippedSkinId(
  itemId: string,
  skinId: string | null,
  storage?: StorageLike | null
): boolean {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return false;
  try {
    const key = getSkinStorageKey(itemId);
    if (skinId === null) {
      store.removeItem(key);
    } else {
      store.setItem(key, JSON.stringify({ skinId }));
    }
    return true;
  } catch {
    return false;
  }
}

export function parseSkinFromUrlSearch(
  search: string,
  validSkinIds: readonly string[]
): string | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    const candidate = params.get('skin')?.trim();
    if (!candidate) return null;
    if (candidate.toLowerCase() === 'none' || candidate.toLowerCase() === 'off') {
      return null;
    }
    return validSkinIds.includes(candidate) ? candidate : null;
  } catch {
    return null;
  }
}
