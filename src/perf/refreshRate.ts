/**
 * Display refresh-rate snapper & 1-second rAF detector.
 * Snaps measured display rates to 60/75/90/120/144/165/180/240 Hz.
 * ZERO Three.js imports.
 */

export const SUPPORTED_REFRESH_RATES = [60, 75, 90, 120, 144, 165, 180, 240] as const;
export type SupportedRefreshHz = (typeof SUPPORTED_REFRESH_RATES)[number];

export function snapRefreshRateHz(rawHz: number): SupportedRefreshHz {
  if (!Number.isFinite(rawHz) || rawHz <= 0) return 60;
  let best: SupportedRefreshHz = 60;
  let bestDiff = Infinity;
  for (let i = 0; i < SUPPORTED_REFRESH_RATES.length; i++) {
    const candidate = SUPPORTED_REFRESH_RATES[i];
    const diff = Math.abs(rawHz - candidate);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = candidate;
    }
  }
  return best;
}

export function frameBudgetMs(hz: number): number {
  const safeHz = Math.max(30, Math.min(240, Number.isFinite(hz) ? hz : 60));
  return 1000 / safeHz;
}

export function resolveUltraTargetHz(detectedHz: number): number {
  const snapped = snapRefreshRateHz(detectedHz);
  return Math.min(240, snapped);
}

export function estimateRefreshFromDeltas(deltasMs: readonly number[]): SupportedRefreshHz {
  const valid: number[] = [];
  for (let i = 0; i < deltasMs.length; i++) {
    const d = deltasMs[i];
    if (Number.isFinite(d) && d >= 3.0 && d <= 25.0) {
      valid.push(d);
    }
  }
  if (valid.length < 4) return 60;
  valid.sort((a, b) => a - b);
  const median = valid[Math.floor(valid.length * 0.5)];
  return snapRefreshRateHz(1000 / median);
}

/**
 * Samples rAF deltas for ~durationMs (default 1000 ms) and resolves snapped Hz.
 * Returns a cleanup cancel function.
 */
export function detectDisplayRefreshRate(
  onDetected: (hz: SupportedRefreshHz) => void,
  durationMs = 1000
): () => void {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    onDetected(60);
    return () => {};
  }
  let cancelled = false;
  let rafId = 0;
  let startMs = 0;
  let lastMs = 0;
  const deltas: number[] = [];

  const tick = (now: number) => {
    if (cancelled) return;
    if (startMs === 0) {
      startMs = now;
      lastMs = now;
      rafId = window.requestAnimationFrame(tick);
      return;
    }
    const dt = now - lastMs;
    lastMs = now;
    if (dt >= 3 && dt <= 25) {
      deltas.push(dt);
    }
    if (now - startMs >= durationMs || deltas.length >= 120) {
      onDetected(estimateRefreshFromDeltas(deltas));
      return;
    }
    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    window.cancelAnimationFrame(rafId);
  };
}
