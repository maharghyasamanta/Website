/**
 * Lightweight zero-Three.js skin metadata catalog used on the landing route
 * so the main bundle never pulls Three.js skin builders, shaders, or textures.
 */

import {
  BAMBOO_UNVEIL_SKIN_ID,
  BIRIYANI_FLAVOR_ID,
  CAMPA_COLA_CAN_FLAVOR_ID,
  CAMPA_ORANGE_FLAVOR_ID,
  CAMPA_VIOLET_BLOOM_SKIN_ID,
  COFFEE_FLAVOR_ID,
  DUM_REVEAL_SKIN_ID,
  DYNASTY_LANTERN_SKIN_ID,
  EMERALD_SOVEREIGN_SKIN_ID,
  GLACIAL_SHATTER_SKIN_ID,
  MIDNIGHT_CAFE_SKIN_ID,
  MOMOS_FLAVOR_ID,
  NAGPUR_SUNRISE_SKIN_ID,
  ORCHARD_STORM_SKIN_ID,
  ROAST_VORTEX_SKIN_ID,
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
  {
    id: CAMPA_VIOLET_BLOOM_SKIN_ID,
    version: 1,
    name: 'Violet Bloom',
    subtitle: 'Softbox studio rig, frosted ice, walnut table & drifting white hibiscus',
    targetItemId: CAMPA_COLA_CAN_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#A78BFA',
    previewSwatch: ['#7A5BF0', '#F4D9FF', '#B3122F'],
  },
  {
    id: GLACIAL_SHATTER_SKIN_ID,
    version: 1,
    name: 'Glacial Shatter',
    subtitle: 'Full-screen whiteout freeze, branching rime frost, fracture burst & crisp cold condensation',
    targetItemId: CAMPA_COLA_CAN_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#5BA4CF',
    previewSwatch: ['#1B4D7E', '#EAF4FB', '#F5A65B'],
  },
  {
    id: EMERALD_SOVEREIGN_SKIN_ID,
    version: 1,
    name: 'Emerald Sovereign',
    subtitle: 'Cracked forged iron plating, emerald arcane fissures, drifting sigils & dark obsidian base',
    targetItemId: CAMPA_COLA_CAN_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#10B981',
    previewSwatch: ['#161A20', '#10B981', '#FF7A24'],
  },
  {
    id: NAGPUR_SUNRISE_SKIN_ID,
    version: 1,
    name: 'Nagpur Sunrise',
    subtitle: 'Golden-hour orchard, translucent orange slices, blossoms & fireflies',
    targetItemId: CAMPA_ORANGE_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#F59E0B',
    previewSwatch: ['#D97706', '#FEF3C7', '#1E293B'],
  },
  {
    id: ORCHARD_STORM_SKIN_ID,
    version: 1,
    name: 'Orchard Storm',
    subtitle: '9-shot sunlit orchard fall, gust vortex, juice crown splash & pull-tab reveal',
    targetItemId: CAMPA_ORANGE_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#F27405',
    previewSwatch: ['#1C3D1E', '#F27405', '#FBBF24'],
  },
  {
    id: ROAST_VORTEX_SKIN_ID,
    version: 1,
    name: 'Roast Vortex',
    subtitle: 'Cascading dark-roast bean downpour, spiral funnel, fizz ring & curling steam',
    targetItemId: COFFEE_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#D97706',
    previewSwatch: ['#2B160B', '#D97706', '#FEF3C7'],
  },
  {
    id: MIDNIGHT_CAFE_SKIN_ID,
    version: 1,
    name: 'Midnight Café',
    subtitle: 'Fogged rainy glass, bokeh night window, neon cup & reflecting dark wood counter',
    targetItemId: COFFEE_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#2DD4BF',
    previewSwatch: ['#160E0C', '#F59E0B', '#2DD4BF'],
  },
  {
    id: DUM_REVEAL_SKIN_ID,
    version: 1,
    name: 'Dum Reveal',
    subtitle: 'Hand-hammered copper handi on coals, layered basmati soak, dough crack, steam bloom & whole spices',
    targetItemId: BIRIYANI_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#D97706',
    previewSwatch: ['#C67343', '#F2A922', '#26140D'],
  },
  {
    id: BAMBOO_UNVEIL_SKIN_ID,
    version: 1,
    name: 'Bamboo Unveil',
    subtitle: 'Two-tier bamboo steamer, lifted lid, billowing warm steam, pleated momos, chili dip & chopsticks',
    targetItemId: MOMOS_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#C8A068',
    previewSwatch: ['#B88B52', '#4F7A28', '#8B1F0C'],
  },
  {
    id: DYNASTY_LANTERN_SKIN_ID,
    version: 1,
    name: 'Dynasty Lantern',
    subtitle: 'Legendary · Red silk lanterns, lacquer tray, stone tōrō, raked gravel, serpentine steam & blossom petals',
    targetItemId: MOMOS_FLAVOR_ID,
    tier: 'HOLO',
    accentHex: '#D4A843',
    previewSwatch: ['#C82D1E', '#141010', '#D4A843'],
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
  BAMBOO_UNVEIL_SKIN_ID,
  BIRIYANI_FLAVOR_ID,
  CAMPA_COLA_CAN_FLAVOR_ID,
  CAMPA_ORANGE_FLAVOR_ID,
  CAMPA_VIOLET_BLOOM_SKIN_ID,
  COFFEE_FLAVOR_ID,
  DUM_REVEAL_SKIN_ID,
  DYNASTY_LANTERN_SKIN_ID,
  EMERALD_SOVEREIGN_SKIN_ID,
  GLACIAL_SHATTER_SKIN_ID,
  MIDNIGHT_CAFE_SKIN_ID,
  MOMOS_FLAVOR_ID,
  NAGPUR_SUNRISE_SKIN_ID,
  ORCHARD_STORM_SKIN_ID,
  ROAST_VORTEX_SKIN_ID,
  SKINS_REQUIRE_UNLOCK,
  SKIN_TOP_TIER_TAG,
  SKIN_UI_LABEL,
  ZERO_LIME_FLAVOR_ID,
  parseSkinFromUrlSearch,
  readEquippedSkinId,
  writeEquippedSkinId,
};
