/**
 * Core types for the modular Holo Skins architecture.
 * Pure TypeScript — ZERO Three.js imports.
 */

export type SkinTier = 'COMMON' | 'RARE' | 'HOLO';

export type SkinAnimationName =
  | 'idle'
  | 'lobbyIntro'
  | 'recall'
  | 'cartPulse'
  | 'selectPulse';

export type SkinQualityTier = 'high' | 'low';

/**
 * Graduated adaptive step-down ladder:
 *   0 = full fidelity
 *   1 = reduce particle count
 *   2 = disable Verlet hanging strands
 *   3 = disable holo micro-sparkle
 *   4 = low blossom LOD
 */
export type SkinStepDownLevel = 0 | 1 | 2 | 3 | 4;

export interface SkinStepDownConfig {
  readonly level: SkinStepDownLevel;
  readonly label: string;
  readonly particleScale: number;
  readonly enableStrands: boolean;
  readonly enableSparkle: boolean;
  readonly lowBlossomLod: boolean;
}

export interface SkinPerfSnapshot {
  readonly activeSkinId: string | null;
  readonly quality: SkinQualityTier;
  readonly stepDownLevel: SkinStepDownLevel;
  readonly stepDownLabel: string;
  readonly updateCostMs: number;
  readonly avgUpdateCostMs: number;
  readonly activeParticles: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly liveHandles: number;
  readonly introActive: boolean;
}

export interface SkinFeatures {
  readonly recolor: boolean;
  readonly foilOverlay: boolean;
  readonly customGeometry: boolean;
  readonly particles: boolean;
  readonly animatedShader: boolean;
  readonly physicsStrands: boolean;
  readonly customPortrait: boolean;
  readonly introSequence: boolean;
}

export const TIER_FEATURES: Record<SkinTier, SkinFeatures> = {
  COMMON: {
    recolor: true,
    foilOverlay: true,
    customGeometry: false,
    particles: false,
    animatedShader: false,
    physicsStrands: false,
    customPortrait: false,
    introSequence: false,
  },
  RARE: {
    recolor: true,
    foilOverlay: true,
    customGeometry: true,
    particles: false,
    animatedShader: true,
    physicsStrands: false,
    customPortrait: true,
    introSequence: false,
  },
  HOLO: {
    recolor: true,
    foilOverlay: true,
    customGeometry: true,
    particles: true,
    animatedShader: true,
    physicsStrands: true,
    customPortrait: true,
    introSequence: true,
  },
};

export interface SkinMetadata {
  readonly id: string;
  readonly version: number;
  readonly name: string;
  readonly subtitle: string;
  readonly targetItemId: string;
  readonly tier: SkinTier;
  readonly accentHex: string;
  readonly previewSwatch: readonly [string, string, string];
  readonly lockedByDefault?: boolean;
  readonly unlockLabel?: string;
}

export interface SkinFrameInput {
  readonly dt: number;
  readonly elapsedSec: number;
  readonly explodedAmount: number;
  readonly reduceEffects: boolean;
  readonly quality: SkinQualityTier;
  readonly stepDownLevel?: SkinStepDownLevel;
  readonly canYawRad: number;
  readonly canYawAccelRadPerSec2: number;
  readonly dissolve: number;
  readonly animName: SkinAnimationName;
  readonly animProgress: number;
  readonly animTimeSec: number;
}

export interface SkinResourceStats {
  readonly geometries: number;
  readonly materials: number;
  readonly textures: number;
  readonly triangles: number;
  readonly drawCalls: number;
}

/**
 * Runtime contract implemented by Three.js skin builders.
 * Kept typed as `unknown` at the pure-logic boundary so pure modules
 * never import Three.js.
 */
export interface BuiltSkinHandle<TObject3D = unknown, TCamera = unknown> {
  readonly root: TObject3D;
  readonly portraitCamera: TCamera;
  readonly stats: SkinResourceStats;
  update: (frame: SkinFrameInput) => void;
  setQuality: (quality: SkinQualityTier) => void;
  setStepDown?: (level: SkinStepDownLevel) => void;
  setDissolve: (value: number) => void;
  setVisible: (visible: boolean) => void;
  triggerPulse: (anim: Exclude<SkinAnimationName, 'idle'>) => void;
  skipIntro?: () => boolean;
  isIntroActive?: () => boolean;
  getActiveParticleCount?: () => number;
  dispose: () => void;
}

export interface SkinDefinition<TObject3D = unknown, TCamera = unknown>
  extends SkinMetadata {
  readonly build: (options: {
    quality: SkinQualityTier;
    reduceEffects: boolean;
    seed?: number;
  }) => BuiltSkinHandle<TObject3D, TCamera>;
}

export interface SkinRegistryValidationResult {
  readonly valid: boolean;
  readonly errors: string[];
}

export interface SkinPortraitEntry {
  readonly key: string;
  readonly skinId: string;
  readonly version: number;
  readonly dataUrl: string;
  readonly createdAtMs: number;
}
