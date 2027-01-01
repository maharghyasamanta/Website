export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Reads JSON from localStorage (or custom StorageLike) safely with schema-version
 * support. Seamlessly accepts legacy un-versioned payloads for backward compatibility.
 */
export function readJsonStorage<T>(
  key: string,
  fallback: T,
  expectedVersion = 1,
  storage: StorageLike | null = getDefaultStorage()
): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      '__v' in parsed &&
      'data' in parsed
    ) {
      const envelope = parsed as { __v: unknown; data: T };
      if (typeof envelope.__v === 'number' && envelope.__v === expectedVersion) {
        return envelope.data;
      }
      return fallback;
    }
    // Backward compatibility with legacy un-enveloped payloads
    return parsed as T;
  } catch {
    return fallback;
  }
}

/**
 * Writes JSON safely inside a try/catch envelope so quota errors or restricted
 * private browsing modes never crash the application.
 */
export function writeJsonStorage<T>(
  key: string,
  value: T,
  version = 1,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify({ __v: version, data: value }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Removes a storage entry safely without throwing in restricted environments.
 */
export function removeStorageKey(
  key: string,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
