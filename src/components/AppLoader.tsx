import { useEffect, useRef, useState } from 'react';
import { evaluateScrambleFrame } from './scrambleTextMath';
import type { HomeThemeMode } from './themeDotMath';

interface AppLoaderProps {
  variant?: 'boot' | 'suspense';
  theme?: HomeThemeMode;
  text?: string;
  onComplete?: () => void;
}

const MIN_SCRAMBLE_MS = 480;
const DECODE_SWEEP_MS = 680;
const HOLD_SETTLED_MS = 220;
const FADE_OUT_MS = 300;
const GLYPH_TICK_MS = 55;
const MAX_READY_WAIT_MS = 2000;

/**
 * Full-screen cipher-scramble loader rendered strictly while loading
 * (initial app/font load or lazy 3D scene Suspense fallback), never after.
 */
export default function AppLoader({
  variant = 'boot',
  theme = 'dark',
  text = 'LOADING',
  onComplete,
}: AppLoaderProps) {
  const isLight = theme === 'light';
  const [exiting, setExiting] = useState(false);
  const [frameState, setFrameState] = useState<{
    progress: number;
    tick: number;
  }>({
    progress: 0,
    tick: 0,
  });

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setFrameState({ progress: 1, tick: 0 });
      if (variant === 'boot') {
        const t1 = window.setTimeout(() => setExiting(true), 80);
        const t2 = window.setTimeout(() => onCompleteRef.current?.(), 260);
        return () => {
          window.clearTimeout(t1);
          window.clearTimeout(t2);
        };
      }
      return;
    }

    let disposed = false;
    let rafId: number | null = null;
    let holdTimer: number | null = null;
    let exitTimer: number | null = null;
    const startTime = performance.now();
    let appReadyAt: number | null = null;

    if (variant === 'boot') {
      const markReady = () => {
        if (disposed || appReadyAt !== null) return;
        const now = performance.now();
        appReadyAt = Math.max(now, startTime + MIN_SCRAMBLE_MS);
      };

      const checkReady = async () => {
        try {
          if (typeof document !== 'undefined') {
            if (document.readyState !== 'complete') {
              await new Promise<void>((resolve) => {
                const onLoad = () => {
                  window.removeEventListener('load', onLoad);
                  resolve();
                };
                window.addEventListener('load', onLoad, { once: true });
                window.setTimeout(resolve, MAX_READY_WAIT_MS);
              });
            }
            if ('fonts' in document && document.fonts?.ready) {
              await Promise.race([
                document.fonts.ready,
                new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
              ]);
            }
          }
        } catch {
          // fall through cleanly
        }
        markReady();
      };

      void checkReady();
      const hardTimeout = window.setTimeout(markReady, MAX_READY_WAIT_MS);

      const tickFrame = (now: number) => {
        if (disposed) return;
        const elapsed = now - startTime;
        const tick = Math.floor(elapsed / GLYPH_TICK_MS);

        if (appReadyAt === null || now < appReadyAt) {
          // Still loading: keep glyphs cycling in cipher state (progress < 0.28)
          setFrameState({ progress: 0.12, tick });
          rafId = window.requestAnimationFrame(tickFrame);
          return;
        }

        const decodeElapsed = now - appReadyAt;
        const sweepT = Math.min(1, decodeElapsed / DECODE_SWEEP_MS);
        const progress = 0.28 + sweepT * 0.72;

        if (sweepT < 1) {
          setFrameState({ progress, tick });
          rafId = window.requestAnimationFrame(tickFrame);
          return;
        }

        setFrameState({ progress: 1, tick });
        rafId = null;

        holdTimer = window.setTimeout(() => {
          if (disposed) return;
          setExiting(true);
          exitTimer = window.setTimeout(() => {
            if (!disposed) onCompleteRef.current?.();
          }, FADE_OUT_MS);
        }, HOLD_SETTLED_MS);
      };

      rafId = window.requestAnimationFrame(tickFrame);

      return () => {
        disposed = true;
        window.clearTimeout(hardTimeout);
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        if (holdTimer !== null) window.clearTimeout(holdTimer);
        if (exitTimer !== null) window.clearTimeout(exitTimer);
      };
    }

    // Suspense fallback variant: continuously loops cipher decode ONLY while chunk is loading
    const CYCLE_MS = 1400;
    const stepSuspense = (now: number) => {
      if (disposed) return;
      const elapsed = now - startTime;
      const tick = Math.floor(elapsed / GLYPH_TICK_MS);
      const phase = (elapsed % CYCLE_MS) / CYCLE_MS;
      const progress = phase < 0.72 ? phase / 0.72 : 1;
      setFrameState({ progress, tick });
      rafId = window.requestAnimationFrame(stepSuspense);
    };

    rafId = window.requestAnimationFrame(stepSuspense);
    return () => {
      disposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [variant]);

  const chars = evaluateScrambleFrame(text, frameState.progress, frameState.tick, 2);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Resutoran"
      data-testid={variant === 'boot' ? 'app-loader' : 'scene-loader'}
      data-loader-phase={frameState.progress >= 1 ? 'settled' : 'loading'}
      className={`fixed inset-0 flex flex-col items-center justify-center transition-opacity duration-300 motion-reduce:transition-none ${
        variant === 'boot' ? 'z-[100]' : 'z-[60]'
      } ${exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'} ${
        isLight
          ? 'bg-[#f4f2ee] text-[#181614]'
          : variant === 'suspense'
            ? 'bg-[#090b10]/92 backdrop-blur-sm text-[#f5f4ef]'
            : 'bg-[#090b10] text-[#f5f4ef]'
      }`}
    >
      <span
        className={`font-mono text-[10px] font-medium tracking-[0.34em] uppercase mb-3 ${
          isLight ? 'text-[#9e6728]' : 'text-[#e5b378]'
        }`}
      >
        レストラン
      </span>
      <div className="font-mono text-[clamp(1.65rem,3.6vw,2.35rem)] font-bold tracking-[0.26em] uppercase leading-none flex items-center justify-center">
        {chars.map((cell, idx) =>
          cell.targetChar === ' ' ? (
            <span key={idx} className="w-[0.45em]" />
          ) : (
            <span
              key={idx}
              className={`inline-flex items-center justify-center w-[1.05ch] transition-colors duration-100 ${
                cell.scrambled
                  ? isLight
                    ? 'text-[#c95428]'
                    : 'text-[#df6a39]'
                  : isLight
                    ? 'text-[#181614]'
                    : 'text-[#f5f4ef]'
              }`}
            >
              {cell.char}
            </span>
          )
        )}
      </div>
    </div>
  );
}
