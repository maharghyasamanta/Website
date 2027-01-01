/**
 * ?perf=1 diagnostic overlay displaying rolling FPS, avg/p95/p99 frame time,
 * detected display Hz, dynamic render scale, drawing buffer size, draw calls,
 * triangles, skin update ms, optional WebGL2 GPU ms, step-down level & CSV export.
 */
import type { PerfCsvRow, RenderQualityMode } from './index';
import { formatPerfCsv } from './frameStats';

export interface LivePerfOverlayData {
  readonly skinId: string | null;
  readonly qualityMode: RenderQualityMode;
  readonly fps: number;
  readonly avgMs: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  readonly refreshHz: number;
  readonly renderScale: number;
  readonly bufferWidth: number;
  readonly bufferHeight: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly skinUpdateMs: number;
  readonly gpuMs: number | null;
  readonly stepDownLevel: number;
}

interface PerfOverlayProps {
  visible: boolean;
  data: LivePerfOverlayData | null;
  recordedRows?: readonly PerfCsvRow[];
}

export default function PerfOverlay({ visible, data, recordedRows = [] }: PerfOverlayProps) {
  if (!visible || !data) return null;

  const handleExportCsv = () => {
    const rows: PerfCsvRow[] =
      recordedRows.length > 0
        ? [...recordedRows]
        : [
            {
              skinId: data.skinId ?? 'base',
              qualityMode: data.qualityMode,
              phase: 'idle',
              avgMs: data.avgMs,
              p95Ms: data.p95Ms,
              p99Ms: data.p99Ms,
              skinUpdateMs: data.skinUpdateMs,
              gpuMs: data.gpuMs,
              refreshHz: data.refreshHz,
              renderScale: data.renderScale,
              drawCalls: data.drawCalls,
              triangles: data.triangles,
              stepDownLevel: data.stepDownLevel,
            },
          ];
    const csv = formatPerfCsv(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resutoran-perf-${data.skinId ?? 'base'}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <aside
      data-testid="perf-overlay"
      aria-label="Performance diagnostics overlay"
      className="fixed bottom-3 left-3 z-50 rounded-xl border border-[#e8be84]/35 bg-[#090b10]/90 backdrop-blur-md px-3 py-2.5 font-mono text-[10.5px] leading-relaxed text-white/90 shadow-xl min-w-[235px]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-1.5 mb-1.5">
        <span className="font-bold text-[#e8be84] uppercase tracking-wider">
          PERF · {data.qualityMode.toUpperCase()}
        </span>
        <span className="text-white font-bold tabular-nums">
          {data.fps.toFixed(0)} FPS / {data.refreshHz} Hz
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 tabular-nums">
        <span className="text-white/60">Skin</span>
        <span className="text-right truncate max-w-[120px]">{data.skinId ?? 'base'}</span>
        <span className="text-white/60">Frame avg/p95/p99</span>
        <span className="text-right">
          {data.avgMs.toFixed(1)}/{data.p95Ms.toFixed(1)}/{data.p99Ms.toFixed(1)} ms
        </span>
        <span className="text-white/60">Skin update</span>
        <span className="text-right">{data.skinUpdateMs.toFixed(2)} ms</span>
        <span className="text-white/60">GPU time</span>
        <span className="text-right">
          {data.gpuMs !== null && Number.isFinite(data.gpuMs)
            ? `${data.gpuMs.toFixed(2)} ms`
            : 'N/A'}
        </span>
        <span className="text-white/60">Render scale</span>
        <span className="text-right">{(data.renderScale * 100).toFixed(0)}%</span>
        <span className="text-white/60">Buffer</span>
        <span className="text-right">
          {data.bufferWidth}×{data.bufferHeight}
        </span>
        <span className="text-white/60">Draws / Tris</span>
        <span className="text-right">
          {data.drawCalls} / {data.triangles.toLocaleString()}
        </span>
        <span className="text-white/60">Step-down</span>
        <span className="text-right">LOD {data.stepDownLevel}/4</span>
      </div>
      <button
        type="button"
        onClick={handleExportCsv}
        className="mt-2 w-full rounded-md border border-[#e8be84]/35 bg-[#e8be84]/12 hover:bg-[#e8be84]/22 py-1 text-[10px] font-bold uppercase tracking-wider text-[#f3cfa5] cursor-pointer"
      >
        Export CSV
      </button>
    </aside>
  );
}
