/**
 * Full-screen transparent 2D canvas overlay rendering cherry blossom petals
 * flying LEFT-to-RIGHT across the entire viewport IN FRONT of cans, text, and buttons.
 *
 * - Single fixed canvas with `pointer-events: none` so every UI control remains clickable
 * - 100% procedural code-drawn notched petals & mini 5-petal blossoms (zero image files)
 * - Depth-layered parallax (~30 on phones, up to 110 on desktop)
 * - Disabled completely under `reduceEffects` / `prefers-reduced-motion`
 * - Pauses `requestAnimationFrame` while tab is hidden (`document.hidden`)
 */

import { useEffect, useRef } from 'react';
import {
  createScreenPetalPool,
  getTargetScreenPetalCount,
  resizeScreenPetalPool,
  stepScreenPetals,
  type ScreenPetalPool,
} from './screenOverlayMath';

interface SakuraPetalOverlayProps {
  active: boolean;
  reduceEffects: boolean;
}

const PETAL_PALETTES = [
  { tip: '#FFFFFF', mid: '#FFF1F6', base: '#F7B8CC', vein: '#E47285', rim: 'rgba(255,255,255,0.92)' },
  { tip: '#FFF8FA', mid: '#FAD1DF', base: '#EE95AE', vein: '#D9536A', rim: 'rgba(255,244,248,0.88)' },
  { tip: '#FFFFFF', mid: '#FFF7FA', base: '#FCDCE7', vein: '#E58A9B', rim: 'rgba(255,255,255,0.95)' },
  { tip: '#FFF2F6', mid: '#F6C2D4', base: '#E987A2', vein: '#D24C64', rim: 'rgba(255,240,246,0.86)' },
] as const;

function drawNotchedPetalPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(0, 25);
  ctx.bezierCurveTo(-9, 21, -20, 9, -21, -6);
  ctx.bezierCurveTo(-22, -18, -15, -26, -7, -26);
  ctx.quadraticCurveTo(-3, -26, 0, -18); // crisp sakura notch
  ctx.quadraticCurveTo(3, -26, 7, -26);
  ctx.bezierCurveTo(15, -26, 22, -18, 21, -6);
  ctx.bezierCurveTo(20, 9, 9, 21, 0, 25);
  ctx.closePath();
}

function buildPetalSprite(
  variant: 0 | 1 | 2 | 3,
  palette: (typeof PETAL_PALETTES)[number]
): HTMLCanvasElement {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.translate(size * 0.5, size * 0.5);

  if (variant === 3) {
    // Whole delicate 5-petal mini cherry blossom
    for (let p = 0; p < 5; p++) {
      ctx.save();
      ctx.rotate((p * Math.PI * 2) / 5);
      ctx.translate(0, -13);
      ctx.scale(0.54, 0.56);
      const grad = ctx.createLinearGradient(0, -26, 0, 24);
      grad.addColorStop(0, palette.tip);
      grad.addColorStop(0.58, palette.mid);
      grad.addColorStop(1, palette.base);
      ctx.fillStyle = grad;
      drawNotchedPetalPath(ctx);
      ctx.fill();
      ctx.strokeStyle = palette.rim;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
    // Rose-crimson throat + golden stamens
    const cg = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 7);
    cg.addColorStop(0, '#CC3A52');
    cg.addColorStop(0.6, '#EC7A8C');
    cg.addColorStop(1, 'rgba(247,184,204,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();

    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2;
      const sx = Math.cos(a) * 6.5;
      const sy = Math.sin(a) * 6.5;
      ctx.strokeStyle = 'rgba(255,235,240,0.85)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.fillStyle = s % 2 === 0 ? '#FFE082' : '#F46A6A';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }

  const widthFactor = variant === 1 ? 0.82 : variant === 2 ? 1.08 : 0.96;
  const tilt = variant === 1 ? 0.14 : variant === 2 ? -0.1 : 0.0;
  ctx.rotate(tilt);
  ctx.scale(widthFactor, 1.0);

  const grad = ctx.createLinearGradient(0, -26, 0, 26);
  grad.addColorStop(0.0, palette.tip);
  grad.addColorStop(0.55, palette.mid);
  grad.addColorStop(0.88, palette.base);
  grad.addColorStop(1.0, palette.vein);
  ctx.fillStyle = grad;
  drawNotchedPetalPath(ctx);
  ctx.fill();

  ctx.save();
  drawNotchedPetalPath(ctx);
  ctx.clip();
  ctx.strokeStyle = palette.vein;
  ctx.lineCap = 'round';
  for (let v = -2; v <= 2; v++) {
    ctx.globalAlpha = v === 0 ? 0.28 : 0.16;
    ctx.lineWidth = v === 0 ? 1.1 : 0.7;
    ctx.beginPath();
    ctx.moveTo(0, 24);
    ctx.quadraticCurveTo(v * 4, 2, v * 7, -21);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = palette.rim;
  ctx.lineWidth = 1.25;
  ctx.globalAlpha = 0.78;
  drawNotchedPetalPath(ctx);
  ctx.stroke();

  return c;
}

export default function SakuraPetalOverlay({
  active,
  reduceEffects,
}: SakuraPetalOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shouldRender = active && !reduceEffects;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!shouldRender) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.dataset.petalCount = '0';
      return;
    }

    // Build 4 variants x 4 subtle tints once as crisp procedural offscreen sprites
    const sprites: HTMLCanvasElement[][] = [0, 1, 2, 3].map((v) =>
      PETAL_PALETTES.map((pal) => buildPetalSprite(v as 0 | 1 | 2 | 3, pal))
    );

    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, viewW < 768 ? 1.5 : 2);

    const applySize = () => {
      viewW = Math.max(1, window.innerWidth);
      viewH = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, viewW < 768 ? 1.5 : 2);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    applySize();

    const pool: ScreenPetalPool = createScreenPetalPool(
      getTargetScreenPetalCount(viewW, false),
      viewW,
      viewH,
      20261227
    );
    // Sort far-to-near so nearer petals naturally layer in front
    pool.petals.sort((a, b) => a.depth - b.depth);
    canvas.dataset.petalCount = String(pool.petals.length);

    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsedSec = 0;

    const handleResize = () => {
      applySize();
      const target = getTargetScreenPetalCount(viewW, false);
      resizeScreenPetalPool(pool, target, viewW, viewH);
      pool.petals.sort((a, b) => a.depth - b.depth);
      canvas.dataset.petalCount = String(pool.petals.length);
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, viewW, viewH);
      const petals = pool.petals;
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        const sprite = sprites[p.variant]?.[p.tintIndex] ?? sprites[0][0];
        // Fluttering 3D tumble foreshortening along local X axis (strictly < 1.3 Hz)
        const tumble = Math.cos(elapsedSec * Math.PI * 2 * p.tiltFreqHz + p.tiltPhase);
        const scaleX = p.variant === 3 ? 0.72 + 0.28 * Math.abs(tumble) : 0.28 + 0.72 * Math.abs(tumble);
        const scaleY = p.variant === 3 ? 0.85 + 0.15 * Math.sin(p.flutterPhase + elapsedSec * 1.4) : 1.0;
        const drawS = p.sizePx * 1.15;

        const spd = Math.hypot(p.vx, p.vy);
        if (spd > 155) {
          const lag = Math.min(10, (spd - 155) * 0.055);
          const invS = 1 / spd;
          ctx.save();
          ctx.globalAlpha = p.opacity * 0.24;
          ctx.translate(p.x - p.vx * invS * lag, p.y - p.vy * invS * lag);
          ctx.rotate(p.angle);
          ctx.scale(scaleX, scaleY);
          ctx.drawImage(sprite, -drawS * 0.5, -drawS * 0.5, drawS, drawS);
          ctx.restore();
        }

        ctx.save();
        ctx.globalAlpha = p.opacity;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(scaleX, scaleY);
        ctx.drawImage(sprite, -drawS * 0.5, -drawS * 0.5, drawS, drawS);
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsedSec += dt;

      stepScreenPetals(pool, dt, elapsedSec, viewW, viewH);
      drawFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (disposed || document.hidden || rafId !== 0) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    // Draw first frame immediately so petals appear smoothly without waiting a frame
    drawFrame();
    startLoop();

    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [shouldRender]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="sakura-petal-overlay"
      data-active={shouldRender ? 'true' : 'false'}
      className="fixed inset-0 z-[70] pointer-events-none"
      style={{
        display: shouldRender ? 'block' : 'none',
        width: '100vw',
        height: '100vh',
      }}
    />
  );
}
