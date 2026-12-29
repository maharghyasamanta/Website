/**
 * Full-window pointer-events-none 2D Canvas overlay for the "Roast Vortex"
 * 6.5 s sequence (RAIN -> FILL -> VORTEX -> POUR IN -> FINISH), drawn ABOVE
 * header, text, and buttons, and automatically cleared & hidden when done.
 */
import { type MutableRefObject, useEffect, useRef } from 'react';
import {
  RoastOverlaySimulation,
  RoastTimeline,
  createDefaultCanAnchor,
  type RoastCanAnchor,
} from './simulation';
import { BEAN_SPRITE_PAD, buildBeanSpriteSheet } from './sprites';

export interface RoastVortexOverlayProps {
  active: boolean;
  applyToken: number;
  reduceEffects: boolean;
  canAnchorRef: MutableRefObject<RoastCanAnchor>;
  onTimelinePhaseChange?: (phase: string) => void;
  onSequenceFinished?: () => void;
}

export default function RoastVortexOverlay({
  active,
  applyToken,
  reduceEffects,
  canAnchorRef,
  onTimelinePhaseChange,
  onSequenceFinished,
}: RoastVortexOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onPhaseRef = useRef(onTimelinePhaseChange);
  onPhaseRef.current = onTimelinePhaseChange;
  const onDoneRef = useRef(onSequenceFinished);
  onDoneRef.current = onSequenceFinished;
  const lastPlayedTokenRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cleanupCanvas = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.style.display = 'none';
      canvas.dataset.active = 'false';
      canvas.dataset.beanCount = '0';
      canvas.dataset.phase = 'idle';
    };

    if (!active || reduceEffects) {
      cleanupCanvas();
      return;
    }

    // Play once each time the skin is applied, not on item-switch-back or scroll-back
    if (lastPlayedTokenRef.current === applyToken) {
      cleanupCanvas();
      return;
    }
    lastPlayedTokenRef.current = applyToken;

    let viewW = Math.max(120, window.innerWidth || 1280);
    let viewH = Math.max(120, window.innerHeight || 720);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl =
          probe.getContext('webgl2') ||
          probe.getContext('webgl') ||
          probe.getContext('experimental-webgl');
        if (!gl) return false;
        const dbg = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info');
        const rendererStr = dbg
          ? String((gl as WebGLRenderingContext).getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
          : String((gl as WebGLRenderingContext).getParameter((gl as WebGLRenderingContext).RENDERER) || '');
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
      } catch {
        return false;
      }
    })();

    const applySize = () => {
      viewW = Math.max(120, window.innerWidth || 1280);
      viewH = Math.max(120, window.innerHeight || 720);
      dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    applySize();

    const sprites = buildBeanSpriteSheet();
    const timeline = new RoastTimeline({ reducedMotion: false });
    timeline.activate(applyToken);
    const sim = new RoastOverlaySimulation(viewW, viewH, 7503 + applyToken);

    canvas.style.display = 'block';
    canvas.dataset.active = 'true';

    let rafId = 0;
    let paceTimerId = 0;
    let disposed = false;
    let lastTime = performance.now();
    const activatedAtMs = lastTime;

    const finishAndDisposeOverlay = () => {
      if (disposed) return;
      disposed = true;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (paceTimerId !== 0) window.clearTimeout(paceTimerId);
      sim.clearAll();
      cleanupCanvas();
      onPhaseRef.current?.('hero');
      onDoneRef.current?.();
    };

    const handleSkip = () => {
      if (disposed || performance.now() - activatedAtMs < 180) return;
      timeline.skipSequence();
      finishAndDisposeOverlay();
    };

    const handleResize = () => {
      applySize();
      sim.resize(viewW, viewH);
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, viewW, viewH);
      const tState = timeline.getState();
      const anchor =
        canAnchorRef.current.rimRadiusPx > 1
          ? canAnchorRef.current
          : createDefaultCanAnchor(viewW, viewH);

      // Draw beans depth-sorted across 3 layers (0 = far, 1 = mid, 2 = near)
      for (let layer = 0; layer <= 2; layer++) {
        for (let i = 0; i < sim.beans.length; i++) {
          const b = sim.beans[i];
          if (!b.active || b.swallowed || b.depthLayer !== layer || b.alpha <= 0.01) continue;
          const sprite = sprites[b.variant]?.[layer] ?? sprites[0][0];
          const dw = b.rx * 2 * BEAN_SPRITE_PAD * b.scale;
          const dh = b.ry * 2 * BEAN_SPRITE_PAD * b.scale;

          // Compute live velocity direction (linear velocity during rain/fill, tangential during vortex)
          let vx = b.vx;
          let vy = b.vy;
          if (tState.phase === 'vortex' && b.vortexR > 4) {
            const tanMag = Math.min(900, b.vortexR * 3.8);
            vx = -Math.sin(b.vortexTheta) * tanMag;
            vy = Math.cos(b.vortexTheta) * tanMag;
          }
          const spd = Math.hypot(vx, vy);

          if (!b.clippedBehindRim && spd > 240) {
            const trailLen = Math.min(18, (spd - 240) * 0.025);
            const invS = 1 / spd;
            ctx.save();
            ctx.globalAlpha = b.alpha * b.opacityLayer * 0.22;
            ctx.translate(b.x - vx * invS * trailLen, b.y - vy * invS * trailLen);
            ctx.rotate(b.angle);
            ctx.drawImage(sprite, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();
          }

          ctx.save();
          if (b.clippedBehindRim) {
            // Swallowed into top opening: clip anything passing below the curved front aluminum lip
            ctx.beginPath();
            ctx.rect(0, 0, viewW, anchor.topY + anchor.rimRadiusPx * 0.22);
            ctx.clip();
          }
          ctx.globalAlpha = b.alpha * b.opacityLayer;
          ctx.translate(b.x, b.y);
          ctx.rotate(b.angle);
          ctx.drawImage(sprite, -dw * 0.5, -dh * 0.5, dw, dh);
          ctx.restore();
        }
      }

      // Phase 5: FINISH (5.6 - 6.5 s): expanding golden light ring + fizz + curling steam
      if (tState.phase === 'finish') {
        if (tState.finishRingAlpha > 0.01) {
          const maxRingR = Math.max(viewW, viewH) * 0.62;
          const ringR = anchor.rimRadiusPx * 1.1 + tState.finishRingProgress * maxRingR;
          ctx.save();
          const grad = ctx.createRadialGradient(
            anchor.centerX,
            anchor.centerY,
            Math.max(2, ringR * 0.72),
            anchor.centerX,
            anchor.centerY,
            ringR * 1.08
          );
          grad.addColorStop(0, 'rgba(252, 211, 77, 0)');
          grad.addColorStop(0.55, `rgba(245, 158, 11, ${0.42 * tState.finishRingAlpha})`);
          grad.addColorStop(0.82, `rgba(254, 243, 199, ${0.72 * tState.finishRingAlpha})`);
          grad.addColorStop(1, 'rgba(252, 211, 77, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = Math.max(4, 18 * (1 - tState.finishRingProgress * 0.6));
          ctx.beginPath();
          ctx.arc(anchor.centerX, anchor.centerY, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        for (let i = 0; i < sim.finishParticles.length; i++) {
          const p = sim.finishParticles[i];
          if (!p.active || p.alpha <= 0.01) continue;
          ctx.save();
          if (p.kind === 'steam') {
            const sg = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.radius);
            sg.addColorStop(0, `rgba(253, 238, 216, ${p.alpha})`);
            sg.addColorStop(1, 'rgba(253, 238, 216, 0)');
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(253, 224, 130, ${p.alpha})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
    };

    const scheduleNext = () => {
      if (disposed || document.hidden) return;
      if (isSoftwareGl) {
        paceTimerId = window.setTimeout(() => {
          paceTimerId = 0;
          if (!disposed && !document.hidden) {
            rafId = window.requestAnimationFrame(tick);
          }
        }, 50);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden) return;
      const totalDt = Math.min(isSoftwareGl ? 0.12 : 0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const subSteps = totalDt > 0.05 ? Math.ceil(totalDt / 0.05) : 1;
      const subDt = totalDt / subSteps;
      const anchor =
        canAnchorRef.current.rimRadiusPx > 1
          ? canAnchorRef.current
          : createDefaultCanAnchor(viewW, viewH);

      for (let s = 0; s < subSteps; s++) {
        timeline.step(subDt);
        const tState = timeline.getState();
        onPhaseRef.current?.(tState.phase);
        canvas.dataset.phase = tState.phase;
        if (!tState.overlayActive) {
          finishAndDisposeOverlay();
          return;
        }
        sim.advance(subDt, tState, anchor);
      }
      canvas.dataset.beanCount = String(sim.getActiveBeanCount());
      drawFrame();
      scheduleNext();
    };

    const startLoop = () => {
      if (disposed || document.hidden || rafId !== 0 || paceTimerId !== 0) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (paceTimerId !== 0) {
          window.clearTimeout(paceTimerId);
          paceTimerId = 0;
        }
      } else {
        startLoop();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('pointerdown', handleSkip, { passive: true });
    window.addEventListener('keydown', handleSkip);
    document.addEventListener('visibilitychange', handleVisibility);

    drawFrame();
    startLoop();

    return () => {
      disposed = true;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (paceTimerId !== 0) window.clearTimeout(paceTimerId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointerdown', handleSkip);
      window.removeEventListener('keydown', handleSkip);
      document.removeEventListener('visibilitychange', handleVisibility);
      sim.clearAll();
      cleanupCanvas();
    };
  }, [active, applyToken, reduceEffects, canAnchorRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="roast-vortex-overlay"
      data-active="false"
      data-bean-count="0"
      data-phase="idle"
      className="fixed inset-0 z-[80] pointer-events-none"
      style={{ display: 'none', width: '100vw', height: '100vh' }}
    />
  );
}
