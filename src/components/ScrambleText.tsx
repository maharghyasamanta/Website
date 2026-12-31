import { useEffect, useRef, useState } from 'react';
import { evaluateScrambleFrame } from './scrambleTextMath';

interface ScrambleTextProps {
  text: string;
  isLight: boolean;
  triggerSignal?: number;
  className?: string;
}

const DECODE_DURATION_MS = 980;
const GLYPH_TICK_MS = 55;
const HOLD_DURATION_MS = 2800;

/**
 * Cipher-scramble wordmark text: cycles unresolved letters through terracotta-orange
 * symbols (% @ + 0 > # / * =) before resolving cleanly left-to-right.
 */
export default function ScrambleText({
  text,
  isLight,
  triggerSignal = 0,
  className = '',
}: ScrambleTextProps) {
  const [cycle, setCycle] = useState(0);
  const [frameState, setFrameState] = useState<{
    progress: number;
    tick: number;
    seed: number;
    scrambling: boolean;
  }>({
    progress: 1,
    tick: 0,
    seed: 0,
    scrambling: false,
  });

  const rafRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (triggerSignal > 0) {
      setCycle((c) => c + 1);
    }
  }, [triggerSignal]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setFrameState({ progress: 1, tick: 0, seed: 0, scrambling: false });
      return;
    }

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    const startTime = performance.now();
    const seed = cycle * 5 + 1;

    setFrameState({ progress: 0, tick: 0, seed, scrambling: true });

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / DECODE_DURATION_MS);
      const tick = Math.floor(elapsed / GLYPH_TICK_MS);

      if (progress < 1) {
        setFrameState({ progress, tick, seed, scrambling: true });
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        setFrameState({ progress: 1, tick, seed, scrambling: false });
        rafRef.current = null;
        holdTimerRef.current = window.setTimeout(() => {
          setCycle((c) => c + 1);
        }, HOLD_DURATION_MS);
      }
    };

    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    };
  }, [cycle, text]);

  const chars = evaluateScrambleFrame(
    text,
    frameState.progress,
    frameState.tick,
    frameState.seed
  );

  return (
    <span
      data-testid="brand-scramble-text"
      data-scramble-state={frameState.scrambling ? 'scrambling' : 'settled'}
      className={className}
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-block">
        {!frameState.scrambling
          ? text
          : chars.map((cell, idx) =>
              cell.targetChar === ' ' ? (
                <span key={idx}> </span>
              ) : (
                <span key={idx} className="relative inline-flex items-center justify-center">
                  <span className="invisible">{cell.targetChar}</span>
                  <span
                    className={
                      cell.scrambled
                        ? `absolute inset-0 flex items-center justify-center font-mono text-[0.76em] font-bold leading-none ${
                            isLight ? 'text-[#c95428]' : 'text-[#df6a39]'
                          }`
                        : 'absolute inset-0 flex items-center justify-center'
                    }
                  >
                    {cell.char}
                  </span>
                </span>
              )
            )}
      </span>
    </span>
  );
}
