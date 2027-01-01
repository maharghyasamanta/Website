export {
  MATERIAL_LAB_PORTS,
  bakeMaterial,
  clearLoggedFallbacks,
  disposeMaterialLabCache,
  getMaterialLabCacheSize,
  makeMaterialCacheKey,
  resolveMaterialLabSize,
  runTimeSlicedBakeQueue,
} from './bakeMaterial';
export type {
  BakedMaterialSet,
  GlslMaterialPort,
  MaterialLabId,
} from './glslPorts/types';
