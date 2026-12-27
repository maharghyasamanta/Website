/**
 * Central Holo Skins registry entry point.
 * Adding a new skin requires ONLY creating a definition file under
 * `src/skins/definitions/` and calling `skinRegistry.register(...)` below.
 */

import type * as THREE from 'three';
import { CLASSIC_FOIL_SKIN } from './definitions/classicFoil';
import { SAKURA_BONSAI_SKIN } from './definitions/sakuraBonsai';
import { createSkinRegistry } from './registry';

export const skinRegistry = createSkinRegistry<THREE.Group, THREE.PerspectiveCamera>();

skinRegistry.register(CLASSIC_FOIL_SKIN);
skinRegistry.register(SAKURA_BONSAI_SKIN);

export * from './config';
export * from './types';
export { getTierFeatures } from './registry';
export {
  readEquippedSkinId,
  writeEquippedSkinId,
  parseSkinFromUrlSearch,
} from './persistence';
