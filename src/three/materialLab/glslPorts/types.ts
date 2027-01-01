import type * as THREE from 'three';

export type MaterialLabId =
  | 'copperHammered'
  | 'castIron'
  | 'brushedAluminum'
  | 'burlapWeave'
  | 'slateFracture'
  | 'woodPlanks'
  | 'terracottaGrog'
  | 'searedDough'
  | 'dewFrost';

export interface GlslMaterialPort {
  id: MaterialLabId;
  sourceRepo: string;
  sourceFiles: readonly string[];
  license: 'MIT';
  portedDate: string;
  defaultNormalStrength: number;
  defaultRoughnessRange: readonly [number, number];
  /** Tileable GLSL ES 3.00 fragment shader writing vec4(albedo.rgb, height) to fragColor and roughness to secondary pack or encoded channel. */
  heightFragmentShader: string;
  /** Optional albedo + roughness GLSL ES 3.00 fragment shader (outputs albedo.rgb, roughness). */
  albedoRoughnessFragmentShader: string;
  /** Default metalness range for PBR target. */
  metalness: number;
}

export interface BakedMaterialSet {
  key: string;
  id: MaterialLabId;
  seed: number;
  size: number;
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  metalness: number;
  dispose: () => void;
}
