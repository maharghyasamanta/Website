/**
 * Dev-only performance overlay displaying per-frame Holo Skin update cost
 * and active graduated step-down ladder level.
 * Strictly gated behind `import.meta.env.DEV` so production builds omit it.
 */

import type { SkinPerfSnapshot } from './types';

interface SkinPerfOverlayProps {
  stats: SkinPerfSnapshot | null;
}

export default function SkinPerfOverlay({ stats }: SkinPerfOverlayProps) {
  if (!import.meta.env.DEV || !stats || !stats.activeSkinId) return null;

  return (
    <aside
      aria-label="Holo Skin dev performance overlay"
      data-testid="skin-perf-overlay"
      className="hidden sm:block fixed bottom-3 left-3 z-40 pointer-events-none rounded-lg border border-white/15 bg-black/75 backdrop-blur-md px-2.5 py-2 font-mono text-[10px] leading-relaxed text-white/90 shadow-lg"
    >
      <div className="flex items-center justify-between gap-4 text-[#F4B6C8] font-bold">
        <span>SKIN PERF (DEV)</span>
        <span>LOD {stats.stepDownLevel}/4</span>
      </div>
      <div className="mt-0.5 text-white/80">
        {stats.activeSkinId}
      </div>
      <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-white/75">
        <span>Update</span>
        <span className="text-right text-white">
          {stats.updateCostMs.toFixed(2)} ms
        </span>
        <span>Avg</span>
        <span className="text-right text-white">
          {stats.avgUpdateCostMs.toFixed(2)} ms
        </span>
        <span>Step</span>
        <span className="text-right text-white">{stats.stepDownLabel}</span>
        <span>
          {stats.activeSkinId.includes('sakura')
            ? 'Petals'
            : stats.activeSkinId.includes('cafe')
            ? 'Drops'
            : 'Particles'}
        </span>
        <span className="text-right text-white">{stats.activeParticles}</span>
        <span>Draws</span>
        <span className="text-right text-white">{stats.drawCalls}</span>
        <span>Tris</span>
        <span className="text-right text-white">
          {stats.triangles.toLocaleString()}
        </span>
      </div>
    </aside>
  );
}
