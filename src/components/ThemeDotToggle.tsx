import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  buildPairedDotParticles,
  clamp01,
  evaluateDotParticle,
  smoothstep01,
  type HomeThemeMode,
  type ThemeWipeOrigin,
} from './themeDotMath';

interface ThemeDotToggleProps {
  theme: HomeThemeMode;
  onToggle: (origin?: ThemeWipeOrigin) => void;
  className?: string;
}

const TRANSITION_MS = 620;

/**
 * Tactile day/night frosted-glass toggle with sweeping corner glow rim
 * and a live canvas dot-matrix morph between crescent moon + stars and radiant sun.
 */
export default function ThemeDotToggle({
  theme,
  onToggle,
  className = '',
}: ThemeDotToggleProps) {
  const targetP = theme === 'light' ? 1 : 0;
  const [animP, setAnimP] = useState<number>(targetP);
  const progressRef = useRef<number>(targetP);
  const rafRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const particles = useMemo(() => buildPairedDotParticles(4207), []);

  // Draw the DPR-scaled dot-matrix moon/sun/scatter frame onto the thumb canvas
  const drawFrame = (p: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Smooth color blend: crisp white (#ffffff) in dark mode -> rich charcoal (#1e1b18) in light mode
    const cMix = smoothstep01(p);
    const r = Math.round(255 + (30 - 255) * cMix);
    const g = Math.round(255 + (27 - 255) * cMix);
    const b = Math.round(255 + (24 - 255) * cMix);

    const pad = w * 0.14;
    const inner = w - pad * 2;
    const cell = inner / 15;

    for (let i = 0; i < particles.length; i++) {
      const ev = evaluateDotParticle(particles[i], p);
      const px = pad + ev.x * inner;
      const py = pad + ev.y * inner;
      const dotW = Math.max(1.2, cell * ev.size);
      const radius = dotW * 0.24;

      // Subtle luminous halo during dark mode or mid-transition burst
      const glowStrength = (1 - cMix) * 0.45 + ev.scatterAmount * 0.32;
      if (glowStrength > 0.08 && i % 2 === 0) {
        ctx.fillStyle =
          cMix < 0.5
            ? `rgba(176, 200, 255, ${(ev.alpha * glowStrength * 0.5).toFixed(3)})`
            : `rgba(255, 190, 95, ${(ev.alpha * ev.scatterAmount * 0.45).toFixed(3)})`;
        ctx.fillRect(px - dotW * 0.8, py - dotW * 0.8, dotW * 1.6, dotW * 1.6);
      }

      ctx.fillStyle = `rgba(${r},${g},${b},${ev.alpha.toFixed(3)})`;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(px - dotW * 0.5, py - dotW * 0.5, dotW, dotW, radius);
      } else {
        ctx.rect(px - dotW * 0.5, py - dotW * 0.5, dotW, dotW);
      }
      ctx.fill();
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(3, typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2);
    const cssSize = 32;
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);
    drawFrame(progressRef.current);
  }, []);

  useLayoutEffect(() => {
    if (
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('theme-wipe-active')
    ) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      progressRef.current = targetP;
      setAnimP(targetP);
      drawFrame(targetP);
    }
  }, [targetP]);

  useEffect(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (
      prefersReduced ||
      (typeof document !== 'undefined' &&
        document.documentElement.classList.contains('theme-wipe-active'))
    ) {
      progressRef.current = targetP;
      setAnimP(targetP);
      drawFrame(targetP);
      return;
    }

    const startP = progressRef.current;
    if (Math.abs(startP - targetP) < 0.001) {
      drawFrame(targetP);
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      const t = clamp01((now - startTime) / TRANSITION_MS);
      const eased = smoothstep01(t);
      const nextP = startP + (targetP - startP) * eased;
      progressRef.current = nextP;
      setAnimP(nextP);
      drawFrame(nextP);

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [targetP]);

  // Interpolate track, thumb, rim arc angle & glow color smoothly with animP
  const k = animP;
  const thumbX = 2 + k * 30; // 2px (left/moon) -> 32px (right/sun)
  const midGlow = Math.sin(k * Math.PI);

  // Glow hue: cool ice-blue/periwinkle (dark) -> crisp white/warm (mid) -> warm amber/orange (light)
  const glowR = Math.round(112 + (255 - 112) * k);
  const glowG = Math.round(142 + (166 - 142) * k);
  const glowB = Math.round(255 + (52 - 255) * k);

  // Conic highlight sweeps around the thumb border from bottom-left (~215deg) to top-right (~42deg)
  const rimAngleDeg = 218 + k * 186;
  const rimColor = `rgba(${glowR}, ${glowG}, ${glowB}, ${(0.95 - midGlow * 0.05).toFixed(2)})`;
  const rimHot = k < 0.5 ? 'rgba(235, 244, 255, 1)' : 'rgba(255, 246, 224, 1)';

  const trackBg = `rgb(${Math.round(17 + (234 - 17) * k)}, ${Math.round(
    19 + (232 - 19) * k
  )}, ${Math.round(25 + (228 - 25) * k)})`;

  const trackBorder =
    k < 0.5
      ? `rgba(255, 255, 255, ${(0.09 + midGlow * 0.08).toFixed(3)})`
      : `rgba(24, 20, 16, ${(0.10 + (1 - k) * 0.06).toFixed(3)})`;

  const thumbBg =
    k < 0.5
      ? `linear-gradient(145deg, rgba(46, 52, 72, 0.88) 0%, rgba(26, 30, 44, 0.94) 100%)`
      : `linear-gradient(145deg, rgba(255, 253, 249, 0.95) 0%, rgba(238, 232, 222, 0.94) 100%)`;

  const thumbBloom =
    k < 0.5
      ? `0 0 14px rgba(108, 138, 255, 0.52), -2px 3px 16px rgba(145, 174, 255, 0.36), inset 0 1px 1px rgba(255,255,255,0.22)`
      : `0 0 14px rgba(255, 152, 34, 0.54), 2px -3px 16px rgba(255, 190, 82, 0.44), inset 0 1px 2px rgba(255,255,255,0.92)`;

  const nextLabel = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button
      ref={buttonRef}
      type="button"
      role="switch"
      aria-checked={theme === 'light'}
      aria-label={nextLabel}
      title={nextLabel}
      data-testid="home-theme-toggle"
      data-theme-mode={theme}
      onClick={() => {
        const rect = buttonRef.current?.getBoundingClientRect();
        if (rect) {
          onToggle({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
        } else {
          onToggle();
        }
      }}
      style={{
        background: trackBg,
        borderColor: trackBorder,
        boxShadow:
          k < 0.5
            ? 'inset 0 2px 6px rgba(0,0,0,0.68), 0 1px 0 rgba(255,255,255,0.06)'
            : 'inset 0 2px 5px rgba(28,22,16,0.12), 0 2px 8px rgba(28,22,16,0.08)',
      }}
      className={`group relative inline-flex h-[36px] w-[66px] shrink-0 items-center rounded-[13px] border p-0 overflow-visible cursor-pointer select-none transition-transform duration-150 active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#e5b378] ${className}`}
    >
      {/* Ambient soft glow halo hugging the active thumb side */}
      <span
        aria-hidden="true"
        style={{
          left: `${thumbX - 4}px`,
          background: `radial-gradient(circle, rgba(${glowR},${glowG},${glowB},${(
            0.44 +
            midGlow * 0.16
          ).toFixed(2)}) 0%, rgba(${glowR},${glowG},${glowB},0) 72%)`,
        }}
        className="pointer-events-none absolute -top-2.5 h-[54px] w-[42px] rounded-full blur-[6px]"
      />

      {/* Sweeping luminous corner rim border wrapper */}
      <span
        aria-hidden="true"
        style={{
          transform: `translate3d(${thumbX}px, 0, 0)`,
          background: `conic-gradient(from ${rimAngleDeg}deg, ${rimHot} 0deg, ${rimColor} 58deg, rgba(${glowR},${glowG},${glowB},0.10) 130deg, transparent 210deg, rgba(${glowR},${glowG},${glowB},0.18) 315deg, ${rimHot} 360deg)`,
          boxShadow: thumbBloom,
        }}
        className="pointer-events-none absolute left-0 top-[1px] h-[32px] w-[32px] rounded-[11px] p-[1.5px] will-change-transform"
      >
        {/* Frosted glass thumb face */}
        <span
          style={{
            background: thumbBg,
          }}
          className="flex h-full w-full items-center justify-center rounded-[9.5px] backdrop-blur-md overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="h-full w-full block pointer-events-none"
          />
        </span>
      </span>
    </button>
  );
}
