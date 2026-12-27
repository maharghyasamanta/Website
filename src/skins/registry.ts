/**
 * Modular skin registry with strict validation rules:
 * - Unique skin IDs
 * - Every `targetItemId` must exist in the menu (`validItemIds`)
 * - Valid tier (`COMMON` | `RARE` | `HOLO`)
 * - Version must be a positive finite integer
 * Invalid entries are rejected with a dev warning instead of crashing.
 * ZERO Three.js imports.
 */

import { FLAVOR_ORDER } from '../data/flavors';
import {
  TIER_FEATURES,
  type SkinDefinition,
  type SkinFeatures,
  type SkinMetadata,
  type SkinRegistryValidationResult,
  type SkinTier,
} from './types';

const VALID_TIERS: readonly SkinTier[] = ['COMMON', 'RARE', 'HOLO'];

export function getTierFeatures(tier: SkinTier): SkinFeatures {
  return TIER_FEATURES[tier];
}

export function validateSkinMetadata(
  skin: SkinMetadata,
  existingIds: ReadonlySet<string>,
  validItemIds: readonly string[] = FLAVOR_ORDER
): SkinRegistryValidationResult {
  const errors: string[] = [];

  if (!skin.id || typeof skin.id !== 'string' || !/^[a-z0-9-]+$/.test(skin.id)) {
    errors.push(`Invalid skin id "${String(skin.id)}" (use lowercase alphanumeric + hyphen).`);
  } else if (existingIds.has(skin.id)) {
    errors.push(`Duplicate skin id "${skin.id}".`);
  }

  if (!skin.name || !skin.name.trim()) {
    errors.push(`Skin "${skin.id}" must have a non-empty name.`);
  }

  if (!Number.isInteger(skin.version) || skin.version < 1) {
    errors.push(`Skin "${skin.id}" version must be an integer >= 1.`);
  }

  if (!validItemIds.includes(skin.targetItemId)) {
    errors.push(
      `Skin "${skin.id}" references unknown targetItemId "${skin.targetItemId}".`
    );
  }

  if (!VALID_TIERS.includes(skin.tier)) {
    errors.push(`Skin "${skin.id}" has invalid tier "${String(skin.tier)}".`);
  }

  return { valid: errors.length === 0, errors };
}

export interface SkinRegistry<TObject3D = unknown, TCamera = unknown> {
  register: (def: SkinDefinition<TObject3D, TCamera>) => boolean;
  getById: (id: string) => SkinDefinition<TObject3D, TCamera> | null;
  getForItem: (itemId: string) => Array<SkinDefinition<TObject3D, TCamera>>;
  getAll: () => Array<SkinDefinition<TObject3D, TCamera>>;
  getIds: () => string[];
  getRejected: () => Array<{ id: string; errors: string[] }>;
}

export function createSkinRegistry<TObject3D = unknown, TCamera = unknown>(
  validItemIds: readonly string[] = FLAVOR_ORDER,
  onWarning?: (message: string) => void
): SkinRegistry<TObject3D, TCamera> {
  const map = new Map<string, SkinDefinition<TObject3D, TCamera>>();
  const rejected: Array<{ id: string; errors: string[] }> = [];

  const warn = (msg: string) => {
    if (onWarning) {
      onWarning(msg);
    } else if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
      console.warn(`[HoloSkins] ${msg}`);
    }
  };

  return {
    register(def) {
      const existing = new Set(map.keys());
      const res = validateSkinMetadata(def, existing, validItemIds);
      if (!res.valid) {
        rejected.push({ id: String(def.id), errors: res.errors });
        warn(`Rejected skin "${def.id}": ${res.errors.join(' ')}`);
        return false;
      }
      map.set(def.id, def);
      return true;
    },

    getById(id) {
      return map.get(id) ?? null;
    },

    getForItem(itemId) {
      const list: Array<SkinDefinition<TObject3D, TCamera>> = [];
      for (const def of map.values()) {
        if (def.targetItemId === itemId) list.push(def);
      }
      // Sort COMMON -> RARE -> HOLO so cards escalate cleanly
      const rank: Record<SkinTier, number> = { COMMON: 0, RARE: 1, HOLO: 2 };
      return list.sort((a, b) => rank[a.tier] - rank[b.tier] || a.name.localeCompare(b.name));
    },

    getAll() {
      return Array.from(map.values());
    },

    getIds() {
      return Array.from(map.keys());
    },

    getRejected() {
      return rejected.slice();
    },
  };
}
