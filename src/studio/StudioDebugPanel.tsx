/**
 * Dev-only tuning & telemetry overlay for `#studio-debug`.
 * Loaded strictly behind `import.meta.env.DEV` so it is excluded from production bundles.
 * Contains zero external GUI dependencies (no lil-gui).
 */

import { useState } from 'react';
import {
  DEFAULT_STUDIO_TUNING,
  QUALITY_TIER_ORDER,
  TIER_SPECS,
  type QualityTier,
  type StudioTuning,
} from './config';
import type { StudioStatusSnapshot } from './StudioController';

interface StudioDebugPanelProps {
  status: StudioStatusSnapshot | null;
  onChangeQuality: (tier: 'AUTO' | QualityTier) => void;
  onChangeTuning: (partial: Partial<StudioTuning>) => void;
  onTriggerGust: () => void;
  onClose?: () => void;
}

export default function StudioDebugPanel({
  status,
  onChangeQuality,
  onChangeTuning,
  onTriggerGust,
  onClose,
}: StudioDebugPanelProps) {
  const [tuning, setTuning] = useState<StudioTuning>({ ...DEFAULT_STUDIO_TUNING });
  const [showExclusion, setShowExclusion] = useState(false);

  const patch = (p: Partial<StudioTuning>) => {
    setTuning((prev) => ({ ...prev, ...p }));
    onChangeTuning(p);
  };

  return (
    <>
      {showExclusion && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none z-40 border-2 border-dashed border-[#ff6b9e] bg-[#ff6b9e]/10"
          style={{ left: '30%', right: '30%', top: '18%', bottom: '14%' }}
        >
          <span className="text-[10px] font-mono text-[#ff9ec0] px-1">
            LABEL EXCLUSION (+6%)
          </span>
        </div>
      )}

      <aside
        aria-label="Studio Debug Panel"
        className="fixed top-20 left-4 z-50 w-64 rounded-xl bg-[#0e0918]/92 border border-white/15 p-3 text-xs text-white shadow-xl font-mono space-y-2.5"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
          <span className="font-bold tracking-wider text-[#d9a86c]">STUDIO DEBUG</span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-white/60 hover:text-white cursor-pointer px-1"
            >
              x
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1 text-[11px] text-white/80">
          <div>Tier: {status?.tier ?? '—'}</div>
          <div>Flowers: {status?.flowerCount ?? 0}</div>
          <div>Draws: {status?.drawCalls ?? 0}</div>
          <div>Tris/B: {status?.trisPerBloom ?? 0}</div>
          <div>p90 ms: {status?.p90FrameMs ?? 0}</div>
          <div>Budget: {status ? TIER_SPECS[status.tier].maxMemoryMB : 0}M</div>
        </div>

        <div className="border-t border-white/10 pt-1.5 space-y-0.5 text-[10px] text-white/75">
          <div className="uppercase text-white/50 text-[9px] tracking-wider">Active On Device</div>
          <div className="flex justify-between">
            <span>Reflection</span>
            <span className={status?.features.tableReflection ? 'text-emerald-300' : 'text-amber-300'}>
              {status?.features.tableReflection ? 'ON' : 'OFF'}
            </span>
          </div>
          <div className="flex justify-between">
            <span>A2C Edges</span>
            <span className={status?.features.alphaToCoverage ? 'text-emerald-300' : 'text-amber-300'}>
              {status?.features.alphaToCoverage ? 'ON' : 'OFF'}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Ice Transm.</span>
            <span className={status?.features.iceTransmission ? 'text-emerald-300' : 'text-amber-300'}>
              {status?.features.iceTransmission ? 'ON' : 'OFF'}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Depth of Field</span>
            <span className={status?.features.depthOfField ? 'text-emerald-300' : 'text-amber-300'}>
              {status?.features.depthOfField ? 'ON' : 'OFF'}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Renderer</span>
            <span className="text-white/90">
              {status?.features.softwareGl ? 'Software GL' : 'Hardware GPU'}
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-[10px] uppercase text-white/60">Quality</label>
          <div className="flex flex-wrap gap-1">
            {(['AUTO', ...QUALITY_TIER_ORDER] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChangeQuality(q)}
                className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                  status?.preference === q
                    ? 'bg-[#7A5BF0] text-white'
                    : 'bg-white/10 text-white/75 hover:bg-white/20'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[10px] text-white/75">
            <span>Coldness</span>
            <span>{tuning.coldness.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={tuning.coldness}
            onChange={(e) => patch({ coldness: Number(e.target.value) })}
            className="w-full"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[10px] text-white/75">
            <span>Updraft W0</span>
            <span>{tuning.windW0.toFixed(1)} m/s</span>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={tuning.windW0}
            onChange={(e) => patch({ windW0: Number(e.target.value) })}
            className="w-full"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[10px] text-white/75">
            <span>CAMPA Word</span>
            <span>{(tuning.posterWordOpacity * 100).toFixed(1)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.28}
            step={0.005}
            value={tuning.posterWordOpacity}
            onChange={(e) => patch({ posterWordOpacity: Number(e.target.value) })}
            className="w-full"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[10px] text-white/75">
            <span>Bloom</span>
            <span>{tuning.bloomIntensity.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.8}
            step={0.05}
            value={tuning.bloomIntensity}
            onChange={(e) => patch({ bloomIntensity: Number(e.target.value) })}
            className="w-full"
          />
        </label>

        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            type="button"
            onClick={onTriggerGust}
            className="px-2 py-1 rounded bg-[#d0a473] text-[#15100a] font-semibold text-[10px] cursor-pointer"
          >
            Explode Gust
          </button>
          <button
            type="button"
            onClick={() => setShowExclusion((v) => !v)}
            className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] cursor-pointer"
          >
            {showExclusion ? 'Hide Zone' : 'Show Zone'}
          </button>
        </div>
      </aside>
    </>
  );
}
