/**
 * Lightweight zero-Three.js skin metadata catalog used on the landing route
 * so the main bundle never pulls Three.js skin builders, shaders, or textures.
 */

import {
  SKINS_REQUIRE_UNLOCK,
  SKIN_TOP_TIER_TAG,
  SKIN_UI_LABEL,
  ZERO_LIME_FLAVOR_ID,
} from './config';
import {
  parseSkinFromUrlSearch,
  readEquippedSkinId,
  writeEquippedSkinId,
} from './persistence';
import type { SkinMetadata } from './types';

export const SKIN_CATALOG: readonly SkinMetadata[] = [
  {
    id: 'zero-lime-classic-foil',
    version: 1,
    name: 'Classic Foil',
    subtitle: 'Brushed silver-cobalt collar & punt trim',
    targetItemId: ZERO_LIME_FLAVOR_ID,
    tier: 'COMMON',
    accentHex: '#93c5fd',
    previewSwatch: ['#93c5fd', '#dbeafe', '#1d4ed8'],
  },
  {
    id: 'zero-lime-sakura-bonsai',
    version: 1,
    name: 'Sakura Bonsai',
    subtitle: 'Flowering miniature cherry tree, holo band & drifting petals',
    targetItemId: ZERO_LIME_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#F4B6C8',
    previewSwatch: ['#FFFFFF', '#F4B6C8', '#F26B4F'],
  },
] as const;

export function getCatalogIds(): string[] {
  return SKIN_CATALOG.map((s) => s.id);
}

export function getCatalogForItem(itemId: string): SkinMetadata[] {
  return SKIN_CATALOG.filter((s) => s.targetItemId === itemId);
}

export function getCatalogById(id: string): SkinMetadata | null {
  return SKIN_CATALOG.find((s) => s.id === id) ?? null;
}

export type { SkinPerfSnapshot } from './types';

export {
  SKINS_REQUIRE_UNLOCK,
  SKIN_TOP_TIER_TAG,
  SKIN_UI_LABEL,
  ZERO_LIME_FLAVOR_ID,
  parseSkinFromUrlSearch,
  readEquippedSkinId,
  writeEquippedSkinId,
};
