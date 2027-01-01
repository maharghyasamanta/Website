export type RigCategoryKey = 'beverage' | 'biriyani' | 'momos' | 'spirit';

export interface DisposableRig {
  dispose: () => void;
}

/**
 * Maps a showcase flavor ID into its coarse GPU rig bucket so off-category
 * procedural geometries and textures can be built lazily and disposed cleanly.
 */
export function resolveRigCategory(flavorId: string): RigCategoryKey {
  if (flavorId === 'biriyani' || flavorId === 'bengali') return 'biriyani';
  if (
    flavorId === 'momos' ||
    flavorId === 'momo' ||
    flavorId === 'darjeelingFried' ||
    flavorId === 'darjeelingSteamed'
  ) {
    return 'momos';
  }
  if (flavorId === 'spirit') return 'spirit';
  return 'beverage';
}

export interface RigRegistryStats {
  builtCount: number;
  builtIds: string[];
}

/**
 * Lightweight lazy-construction cache for category/item 3D rigs.
 * Guarantees each rig is built at most once per active session and exposes
 * deterministic per-key and full disposal hooks.
 */
export class RigRegistry<T extends DisposableRig> {
  private readonly builders = new Map<string, () => T>();
  private readonly instances = new Map<string, T>();

  register(key: string, builder: () => T): void {
    this.builders.set(key, builder);
  }

  has(key: string): boolean {
    return this.instances.has(key);
  }

  getOrCreate(key: string): T {
    const existing = this.instances.get(key);
    if (existing) return existing;
    const builder = this.builders.get(key);
    if (!builder) {
      throw new Error(`No rig builder registered for key "${key}"`);
    }
    const created = builder();
    this.instances.set(key, created);
    return created;
  }

  peek(key: string): T | null {
    return this.instances.get(key) ?? null;
  }

  disposeOne(key: string): boolean {
    const inst = this.instances.get(key);
    if (!inst) return false;
    this.instances.delete(key);
    inst.dispose();
    return true;
  }

  disposeAllExcept(keepKeys: Iterable<string>): number {
    const keep = new Set(keepKeys);
    let disposed = 0;
    for (const [key, inst] of this.instances.entries()) {
      if (keep.has(key)) continue;
      this.instances.delete(key);
      inst.dispose();
      disposed += 1;
    }
    return disposed;
  }

  disposeAll(): number {
    let disposed = 0;
    for (const [key, inst] of this.instances.entries()) {
      this.instances.delete(key);
      inst.dispose();
      disposed += 1;
    }
    return disposed;
  }

  stats(): RigRegistryStats {
    const builtIds = Array.from(this.instances.keys());
    return {
      builtCount: builtIds.length,
      builtIds,
    };
  }
}
