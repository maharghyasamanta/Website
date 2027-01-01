/**
 * Pure allocation-free rolling frame-time statistics (avg / p95 / p99 / fps)
 * and CSV exporter for ?perf=1 diagnostics.
 * ZERO Three.js imports.
 */

export interface FrameStatsSnapshot {
  readonly sampleCount: number;
  readonly avgMs: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  readonly fps: number;
  readonly minMs: number;
  readonly maxMs: number;
}

export class RollingFrameStats {
  private readonly buffer: Float32Array;
  private readonly scratch: Float32Array;
  private head = 0;
  private count = 0;
  private sum = 0;

  constructor(private readonly capacity = 180) {
    const cap = Math.max(8, Math.floor(capacity));
    this.buffer = new Float32Array(cap);
    this.scratch = new Float32Array(cap);
  }

  record(frameMs: number): void {
    if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 1000) return;
    if (this.count < this.buffer.length) {
      this.buffer[this.head] = frameMs;
      this.sum += frameMs;
      this.count++;
    } else {
      this.sum -= this.buffer[this.head];
      this.buffer[this.head] = frameMs;
      this.sum += frameMs;
    }
    this.head = (this.head + 1) % this.buffer.length;
  }

  reset(): void {
    this.head = 0;
    this.count = 0;
    this.sum = 0;
    this.buffer.fill(0);
  }

  getSnapshot(): FrameStatsSnapshot {
    if (this.count === 0) {
      return { sampleCount: 0, avgMs: 0, p95Ms: 0, p99Ms: 0, fps: 0, minMs: 0, maxMs: 0 };
    }
    const n = this.count;
    for (let i = 0; i < n; i++) {
      this.scratch[i] = this.buffer[i];
    }
    // Sort active slice in-place without allocating a JS array
    const slice = this.scratch.subarray(0, n);
    slice.sort();
    const avgMs = this.sum / n;
    const p95Idx = Math.min(n - 1, Math.floor(n * 0.95));
    const p99Idx = Math.min(n - 1, Math.floor(n * 0.99));
    return {
      sampleCount: n,
      avgMs,
      p95Ms: slice[p95Idx],
      p99Ms: slice[p99Idx],
      fps: avgMs > 1e-4 ? 1000 / avgMs : 0,
      minMs: slice[0],
      maxMs: slice[n - 1],
    };
  }
}

export interface PerfCsvRow {
  readonly skinId: string;
  readonly qualityMode: 'balanced' | 'ultra';
  readonly phase: 'idle' | 'intro' | 'equip';
  readonly avgMs: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  readonly skinUpdateMs: number;
  readonly gpuMs: number | null;
  readonly refreshHz: number;
  readonly renderScale: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly stepDownLevel: number;
}

export function formatPerfCsv(rows: readonly PerfCsvRow[]): string {
  const header =
    'skinId,qualityMode,phase,avgMs,p95Ms,p99Ms,skinUpdateMs,gpuMs,refreshHz,renderScale,drawCalls,triangles,stepDownLevel';
  const lines = rows.map((r) =>
    [
      r.skinId,
      r.qualityMode,
      r.phase,
      r.avgMs.toFixed(2),
      r.p95Ms.toFixed(2),
      r.p99Ms.toFixed(2),
      r.skinUpdateMs.toFixed(3),
      r.gpuMs !== null && Number.isFinite(r.gpuMs) ? r.gpuMs.toFixed(3) : 'UNAVAILABLE',
      r.refreshHz,
      r.renderScale.toFixed(2),
      r.drawCalls,
      r.triangles,
      r.stepDownLevel,
    ].join(',')
  );
  return [header, ...lines].join('\n');
}
