/**
 * Full-window pointer-events-none 2D Canvas overlay for the "Midnight Café" skin (Skin 2),
 * weaving both video-referenced animation beats with the rainy frosted café glass:
 * - 0.0 - 1.0 s (intro_fog): Overhead photoreal roasted coffee bean bed parts radially
 *   outward from the Sparkling Coffee can against warm bokeh & fogged glass.
 * - 1.0 - 2.5 s (intro_rain): Slow-motion backlit coffee bean shower + golden roast dust +
 *   billowing espresso crema smoke clouds + clinging/merging/sliding raindrops on glass.
 * - 2.5 - 4.0 s (intro_wipe): Upward sweeping bean flurry clears past top edge as the
 *   fog wipes open radially like a hand on glass.
 * - Hero: thins to subtle corners; passive empty-area drag wipes condensation that slowly
 *   regrows. NEVER blocks scrolling or buttons!
 * - Outro (after 20 s idle, 4 s): glass fogs inward from edges and dims gently.
 */
import { type MutableRefObject, useEffect, useRef } from 'react';
import { BEAN_SPRITE_PAD, buildBeanSpriteSheet } from '../roast/sprites';
import { CAFE_PHYSICS } from './config';
import {
  CAFE_FRESNEL_F0,
  CafeIntroChoreoSimulation,
  CafeTimeline,
  FogWipeGrid,
  GlassRainSimulation,
  RainHeightMap,
  computeGlassFresnel,
} from './simulation';

export interface CafeCanAnchorLike {
  centerX: number;
  centerY: number;
  rimRadiusPx: number;
}

export interface CafeGlassOverlayProps {
  active: boolean;
  applyToken: number;
  reduceEffects: boolean;
  canAnchorRef: MutableRefObject<CafeCanAnchorLike>;
  onPhaseChange?: (phase: string) => void;
  onStayTextAlpha?: (alpha: number) => void;
}

interface BokehOrb {
  nx: number;
  ny: number;
  rNorm: number;
  rgb: string;
  alpha: number;
  driftPhase: number;
}

const INTRO_BOKEH_ORBS: readonly BokehOrb[] = [
  { nx: 0.16, ny: 0.30, rNorm: 0.14, rgb: '245, 158, 11', alpha: 0.30, driftPhase: 0.2 },
  { nx: 0.28, ny: 0.64, rNorm: 0.18, rgb: '30, 96, 148', alpha: 0.44, driftPhase: 1.1 },
  { nx: 0.38, ny: 0.24, rNorm: 0.13, rgb: '244, 114, 182', alpha: 0.22, driftPhase: 2.3 },
  { nx: 0.66, ny: 0.24, rNorm: 0.16, rgb: '196, 222, 255', alpha: 0.46, driftPhase: 0.7 },
  { nx: 0.78, ny: 0.34, rNorm: 0.15, rgb: '45, 212, 191', alpha: 0.30, driftPhase: 3.1 },
  { nx: 0.84, ny: 0.62, rNorm: 0.19, rgb: '18, 64, 118', alpha: 0.46, driftPhase: 1.9 },
  { nx: 0.52, ny: 0.72, rNorm: 0.16, rgb: '125, 178, 224', alpha: 0.28, driftPhase: 2.7 },
  { nx: 0.18, ny: 0.80, rNorm: 0.13, rgb: '28, 72, 120', alpha: 0.34, driftPhase: 4.0 },
  { nx: 0.72, ny: 0.78, rNorm: 0.15, rgb: '45, 180, 196', alpha: 0.32, driftPhase: 0.5 },
];

function sampleBehindGlassColor(nx: number, ny: number, timeSec: number): [number, number, number] {
  let r = 18 + (1 - nx) * 24;
  let g = 16 + Math.sin(ny * Math.PI) * 14;
  let b = 26 + nx * 24;
  for (let i = 0; i < INTRO_BOKEH_ORBS.length; i++) {
    const orb = INTRO_BOKEH_ORBS[i];
    const ox = orb.nx + Math.sin(timeSec * 0.25 + orb.driftPhase) * 0.015;
    const oy = orb.ny + Math.cos(timeSec * 0.2 + orb.driftPhase) * 0.012;
    const dist = Math.hypot((nx - ox) * 1.4, ny - oy);
    const w = Math.max(0, 1 - dist / (orb.rNorm * 1.65));
    if (w <= 0) continue;
    const parts = orb.rgb.split(',').map((s) => Number(s.trim()));
    const boost = w * w * orb.alpha * 1.15;
    r += parts[0] * boost;
    g += parts[1] * boost;
    b += parts[2] * boost;
  }
  return [
    Math.min(255, Math.round(r)),
    Math.min(255, Math.round(g)),
    Math.min(255, Math.round(b)),
  ];
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'button, a, input, select, textarea, label, [role="tab"], [role="dialog"], [role="radiogroup"], [role="button"]'
    )
  );
}

export default function CafeGlassOverlay({
  active,
  applyToken,
  reduceEffects,
  canAnchorRef,
  onPhaseChange,
  onStayTextAlpha,
}: CafeGlassOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onPhaseRef = useRef(onPhaseChange);
  onPhaseRef.current = onPhaseChange;
  const onStayRef = useRef(onStayTextAlpha);
  onStayRef.current = onStayTextAlpha;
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
      canvas.dataset.phase = 'idle';
      canvas.dataset.dropCount = '0';
      onStayRef.current?.(0);
    };

    if (!active || reduceEffects) {
      cleanupCanvas();
      return;
    }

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

    const isMobileLike = (window.innerWidth || 1280) < 768;
    const lowTier = isSoftwareGl || isMobileLike;
    const maxDrops = lowTier ? CAFE_PHYSICS.mobileMaxDrops : CAFE_PHYSICS.desktopMaxDrops;
    const maxTrails = lowTier ? CAFE_PHYSICS.mobileMaxTrails : CAFE_PHYSICS.desktopMaxTrails;
    const beanCount = lowTier ? CAFE_PHYSICS.mobileIntroBeans : CAFE_PHYSICS.desktopIntroBeans;
    const smokeCount = lowTier ? CAFE_PHYSICS.mobileSmokePuffs : CAFE_PHYSICS.desktopSmokePuffs;

    let viewW = Math.max(120, window.innerWidth || 1280);
    let viewH = Math.max(120, window.innerHeight || 720);
    let dpr = lowTier ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    const applySize = () => {
      viewW = Math.max(120, window.innerWidth || 1280);
      viewH = Math.max(120, window.innerHeight || 720);
      dpr = lowTier ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    applySize();

    // Cached 8-variant photoreal roasted coffee bean sprites
    const spriteSheet = buildBeanSpriteSheet();

    // Offscreen low-res condensation mask canvas (bilinearly upscaled to screen for speed)
    const fogCanvas = document.createElement('canvas');
    fogCanvas.width = CAFE_PHYSICS.fogGridW;
    fogCanvas.height = CAFE_PHYSICS.fogGridH;
    const fogCtx = fogCanvas.getContext('2d');
    const fogImg = fogCtx
      ? fogCtx.createImageData(CAFE_PHYSICS.fogGridW, CAFE_PHYSICS.fogGridH)
      : null;

    const timeline = new CafeTimeline({ reducedMotion: Boolean(reduceEffects) });
    const fogGrid = new FogWipeGrid(CAFE_PHYSICS.fogGridW, CAFE_PHYSICS.fogGridH);
    const rainSim = new GlassRainSimulation(maxDrops, maxTrails, 4409 + applyToken);
    const rainHeightMap = new RainHeightMap(128, 72);
    const choreoSim = new CafeIntroChoreoSimulation(beanCount, smokeCount, 2714 + applyToken);

    const shouldPlayIntro = lastPlayedTokenRef.current !== applyToken;
    if (shouldPlayIntro) {
      lastPlayedTokenRef.current = applyToken;
      timeline.activate(applyToken);
      fogGrid.fill(1.0);
    } else {
      // Already played for this skin application -> start straight in subtle hero edge-fog mode
      timeline.activate(applyToken);
      timeline.skipIntro();
      fogGrid.fill(0.0);
      fogGrid.stepRegrow(6, 0, false);
    }

    canvas.style.display = 'block';
    canvas.dataset.active = 'true';

    let rafId = 0;
    let paceTimerId = 0;
    let disposed = false;
    let draggingEmpty = false;
    let lastTime = performance.now();
    const activatedAtMs = lastTime;
    let elapsedSec = 0;
    let lastStayAlpha = -1;

    const handlePointerDown = (e: PointerEvent) => {
      if (disposed) return;
      if (
        performance.now() - activatedAtMs > 200 &&
        timeline.recordInput(true).skipped
      ) {
        rainSim.clear();
        fogGrid.fill(0.0);
        fogGrid.stepRegrow(6, 0, false);
        return;
      }
      if (!isInteractiveTarget(e.target)) {
        draggingEmpty = true;
        fogGrid.wipeCircle(
          e.clientX / Math.max(1, viewW),
          e.clientY / Math.max(1, viewH),
          0.085,
          0.85
        );
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (disposed) return;
      if (draggingEmpty || ((e.buttons & 1) === 1 && !isInteractiveTarget(e.target))) {
        timeline.recordInput(false);
        fogGrid.wipeCircle(
          e.clientX / Math.max(1, viewW),
          e.clientY / Math.max(1, viewH),
          0.075,
          0.65
        );
      } else {
        timeline.recordInput(false);
      }
    };

    const handlePointerUp = () => {
      draggingEmpty = false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (disposed) return;
      if (timeline.recordInput(true).skipped) {
        if (e.key === ' ') {
          e.preventDefault();
        }
        rainSim.clear();
        fogGrid.fill(0.0);
        fogGrid.stepRegrow(0, 0, false);
      }
    };

    const handleResize = () => {
      applySize();
    };

    const drawFrame = () => {
      const tState = timeline.getState();
      ctx.clearRect(0, 0, viewW, viewH);

      // Compute normalized can anchor for radial parting & hand wipe
      const anchor = canAnchorRef.current;
      const anchorNx = anchor.rimRadiusPx > 1 ? anchor.centerX / Math.max(1, viewW) : 0.5;
      const anchorNy = anchor.rimRadiusPx > 1 ? anchor.centerY / Math.max(1, viewH) : 0.46;

      // 1. Blurred night café city bokeh glow behind fogged glass during intro (7-sided rimmed, additive, edge cat-eye squeeze)
      if (tState.introBokehAlpha > 0.01) {
        ctx.save();
        ctx.fillStyle = `rgba(9, 10, 18, ${0.84 * tState.introBokehAlpha})`;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.globalCompositeOperation = 'lighter';

        for (let i = 0; i < INTRO_BOKEH_ORBS.length; i++) {
          const orb = INTRO_BOKEH_ORBS[i];
          const nx = orb.nx + Math.sin(elapsedSec * 0.25 + orb.driftPhase) * 0.015;
          const ny = orb.ny + Math.cos(elapsedSec * 0.2 + orb.driftPhase) * 0.012;
          const ox = nx * viewW;
          const oy = ny * viewH;
          const rad = orb.rNorm * Math.min(viewW, viewH) * 1.15;
          const offX = nx - 0.5;
          const offY = ny - 0.5;
          const offLen = Math.hypot(offX, offY);
          const angleToCenter = Math.atan2(offY, offX);
          const squeezeX = offLen > 0.08 ? Math.max(0.62, 1 - offLen * 0.55) : 1;

          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(angleToCenter);
          ctx.scale(squeezeX, 1);

          const grad = ctx.createRadialGradient(0, 0, rad * 0.1, 0, 0, rad);
          grad.addColorStop(0, `rgba(${orb.rgb}, ${orb.alpha * 0.52 * tState.introBokehAlpha})`);
          grad.addColorStop(0.76, `rgba(${orb.rgb}, ${orb.alpha * 0.78 * tState.introBokehAlpha})`);
          grad.addColorStop(1, `rgba(${orb.rgb}, 0)`);
          ctx.fillStyle = grad;

          ctx.beginPath();
          for (let s = 0; s < 7; s++) {
            const a = (s / 7) * Math.PI * 2;
            const px = Math.cos(a) * rad;
            const py = Math.sin(a) * rad;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 2. Bilinear condensation fog layer from FogWipeGrid
      if (fogCtx && fogImg && (tState.fogStrength > 0.015 || tState.outroEdgeFog > 0.015)) {
        const d = fogImg.data;
        const gData = fogGrid.data;
        const baseAlpha =
          tState.phase === 'intro_fog' || tState.phase === 'intro_rain' || tState.phase === 'intro_wipe'
            ? 0.42
            : tState.phase === 'outro' || tState.phase === 'closed' || tState.phase === 'waking'
            ? 0.52 * Math.max(0.25, tState.outroEdgeFog)
            : 0.30;

        for (let i = 0; i < gData.length; i++) {
          const fog = gData[i];
          const idx = i * 4;
          const colFrac = (i % CAFE_PHYSICS.fogGridW) / CAFE_PHYSICS.fogGridW;
          // Condensation fog borrows warm amber bokeh on left and cool teal/indigo on right
          d[idx] = Math.round(34 - colFrac * 14);
          d[idx + 1] = Math.round(30 + colFrac * 6);
          d[idx + 2] = Math.round(34 + colFrac * 18);
          d[idx + 3] = Math.max(0, Math.min(255, Math.round(fog * baseAlpha * 255)));
        }
        fogCtx.putImageData(fogImg, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        ctx.drawImage(fogCanvas, 0, 0, viewW, viewH);
        ctx.restore();
      }

      // 3. Video-referenced intro choreography: bean bed parting -> slow-mo backlit shower + smoke -> upward sweep
      const choreoVis = choreoSim.evaluate(tState, anchorNx, anchorNy);

      if (tState.phase === 'intro_fog') {
        // Rich dark espresso roast backdrop beneath the packed bean sea that parts radially from the can
        const u = Math.min(1, Math.max(0, tState.seqTimeSec / 1.0));
        const cx = anchorNx * viewW;
        const cy = anchorNy * viewH;
        const maxR = Math.hypot(viewW, viewH) * 0.72;
        const holeR = Math.max(18, u * maxR * 0.62);
        const outerR = Math.max(holeR + 90, maxR * (0.28 + u * 0.78));
        const bedAlpha = (1 - Math.max(0, (u - 0.72) / 0.28)) * 0.94;
        if (bedAlpha > 0.02) {
          const bedGrad = ctx.createRadialGradient(cx, cy, holeR * 0.55, cx, cy, outerR);
          bedGrad.addColorStop(0, 'rgba(14, 8, 5, 0)');
          bedGrad.addColorStop(0.45, `rgba(18, 10, 6, ${bedAlpha * 0.78})`);
          bedGrad.addColorStop(1, `rgba(12, 7, 4, ${bedAlpha})`);
          ctx.fillStyle = bedGrad;
          ctx.fillRect(0, 0, viewW, viewH);
        }
      }

      if (choreoVis.smokeVisible && tState.smokeAlpha > 0.01) {
        // Billowing warm espresso crema / smoke plumes curling across left-center (Video 1 @ 0:07-0:08)
        ctx.save();
        const t = tState.seqTimeSec;
        for (let i = 0; i < choreoSim.smoke.length; i++) {
          const p = choreoSim.smoke[i];
          const driftX = (p.x + Math.sin(t * 0.8 + p.phase) * 0.06 + (t - 1.0) * p.vx) * viewW;
          const driftY = (p.y + (t - 1.0) * p.vy + Math.cos(t * 0.65 + p.phase) * 0.04) * viewH;
          const r = p.radiusNorm * Math.min(viewW, viewH) * (1 + (t - 1.0) * 0.30);
          const a = p.alpha * tState.smokeAlpha * 0.58;
          const grad = ctx.createRadialGradient(driftX, driftY, r * 0.06, driftX, driftY, r);
          const warm = p.warmth;
          const cr = Math.round(186 + warm * 62);
          const cg = Math.round(128 + warm * 54);
          const cb = Math.round(80 + warm * 40);
          grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${a})`);
          grad.addColorStop(0.5, `rgba(${Math.round(cr * 0.7)}, ${Math.round(cg * 0.62)}, ${Math.round(cb * 0.54)}, ${a * 0.5})`);
          grad.addColorStop(1, `rgba(${Math.round(cr * 0.4)}, ${Math.round(cg * 0.35)}, ${Math.round(cb * 0.3)}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(driftX, driftY, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (choreoVis.dustVisible) {
        // Golden amber roast flecks caught in backlight during slow-mo bean shower (Video 1 @ 0:05-0:06)
        ctx.save();
        const t = tState.seqTimeSec;
        for (let i = 0; i < choreoSim.dust.length; i++) {
          const sp = choreoSim.dust[i];
          const sx = (((sp.x + t * sp.vx) % 1) + 1) % 1 * viewW;
          const sy = (((sp.y + t * sp.vy) % 1) + 1) % 1 * viewH;
          const twinkle = 0.55 + 0.45 * Math.sin(t * 4.2 + sp.phase);
          ctx.fillStyle = `rgba(255, 206, 134, ${sp.alpha * twinkle})`;
          ctx.beginPath();
          ctx.arc(sx, sy, sp.radiusPx, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (choreoVis.beansVisible) {
        // Scale beans richly so desktop & phone Beat 1 parting sea feels lush and full
        const baseBeanH = Math.max(66, Math.min(114, Math.min(viewW, viewH) * 0.145));
        for (let layer = 0; layer < 3; layer++) {
          const layerSheet = spriteSheet[layer] || spriteSheet[1];
          for (let i = 0; i < choreoSim.beans.length; i++) {
            const b = choreoSim.beans[i];
            if (b.layer !== layer || b.alpha <= 0.02) continue;
            const sprite = layerSheet[b.variant % layerSheet.length];
            const hPx = baseBeanH * b.scale * BEAN_SPRITE_PAD * (0.86 + layer * 0.14);
            const wPx = hPx * 0.8;
            const bx = b.x * viewW;
            const by = b.y * viewH;
            const speedPx = Math.hypot(b.vx * viewW, b.vy * viewH);

            // Velocity-aligned subtle motion smear along object path when moving quickly
            if (speedPx > 220) {
              const streak = Math.min(18, (speedPx - 220) * 0.028);
              const invS = 1 / speedPx;
              const backX = -b.vx * viewW * invS * streak;
              const backY = -b.vy * viewH * invS * streak;
              ctx.save();
              ctx.globalAlpha = b.alpha * 0.24;
              ctx.translate(bx + backX, by + backY);
              ctx.rotate(b.rot);
              ctx.drawImage(sprite, -wPx * 0.5, -hPx * 0.5, wPx, hPx);
              ctx.restore();
            }

            ctx.save();
            ctx.globalAlpha = b.alpha;
            ctx.translate(bx, by);
            ctx.rotate(b.rot);
            ctx.drawImage(sprite, -wPx * 0.5, -hPx * 0.5, wPx, hPx);
            ctx.restore();
          }
        }
      }

      // 4. Cleared rain trails on glass during rain / wipe
      for (let i = 0; i < rainSim.trails.length; i++) {
        const tr = rainSim.trails[i];
        if (!tr.active || tr.alpha <= 0.02) continue;
        const x = tr.x * viewW;
        const y0 = tr.yTop * viewH;
        const y1 = tr.yBot * viewH;
        const lw = Math.max(1.5, tr.widthNorm * Math.min(viewW, viewH) * 0.45);
        ctx.save();
        ctx.strokeStyle = `rgba(218, 236, 250, ${0.22 * tr.alpha * Math.max(0.25, tState.fogStrength)})`;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y1);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Refractive raindrops on glass using height-map finite-difference normals & F0 = 0.02 Fresnel
      const dropVis =
        tState.phase === 'intro_rain'
          ? 1
          : tState.phase === 'intro_wipe'
          ? 1 - tState.wipeProgress * 0.72
          : tState.phase === 'hero'
          ? 0.22
          : tState.outroEdgeFog * 0.85;
      if (dropVis > 0.04) {
        const panePx = viewH;
        const refractStrength = 0.055;
        for (let i = 0; i < rainSim.drops.length; i++) {
          const d = rainSim.drops[i];
          if (!d.active) continue;
          const px = d.x * viewW;
          const py = d.y * viewH;
          const rPx = Math.max(
            2.2,
            Math.min(11, (d.radiusM / CAFE_PHYSICS.paneHeightM) * panePx * 1.1)
          );
          const stretchY = d.sliding ? 1.38 : 1.08;

          const edgeNormal = rainHeightMap.sampleNormal(
            d.x,
            Math.min(0.99, d.y + 0.012),
            4.2
          );
          const refractedRgb = sampleBehindGlassColor(
            Math.max(0, Math.min(1, d.x + edgeNormal.nx * refractStrength)),
            Math.max(0, Math.min(1, d.y + edgeNormal.ny * refractStrength)),
            elapsedSec
          );
          const invertedTopRgb = sampleBehindGlassColor(
            Math.max(0, Math.min(1, d.x - edgeNormal.nx * refractStrength)),
            Math.max(0, Math.min(1, d.y - 0.08)),
            elapsedSec
          );
          const rimFresnel = computeGlassFresnel(edgeNormal.nz * 0.45, CAFE_FRESNEL_F0);

          ctx.save();
          ctx.globalAlpha = dropVis;
          // Contact dark refraction shadow & outer lens rim
          ctx.fillStyle = 'rgba(6, 10, 18, 0.34)';
          ctx.beginPath();
          ctx.ellipse(px, py + 1.2, rPx, rPx * stretchY, 0, 0, Math.PI * 2);
          ctx.fill();

          // Bent bokeh interior driven by height-map uv + normal.xy * strength refraction
          const refrGrad = ctx.createLinearGradient(
            px,
            py - rPx * stretchY,
            px,
            py + rPx * stretchY
          );
          refrGrad.addColorStop(
            0,
            `rgba(${Math.round(invertedTopRgb[0] * 0.45)}, ${Math.round(invertedTopRgb[1] * 0.45)}, ${Math.round(invertedTopRgb[2] * 0.52)}, 0.52)`
          );
          refrGrad.addColorStop(
            0.55,
            `rgba(${refractedRgb[0]}, ${refractedRgb[1]}, ${refractedRgb[2]}, 0.42)`
          );
          refrGrad.addColorStop(
            1,
            `rgba(${Math.min(255, refractedRgb[0] + 45)}, ${Math.min(255, refractedRgb[1] + 45)}, ${Math.min(255, refractedRgb[2] + 45)}, 0.72)`
          );
          ctx.fillStyle = refrGrad;
          ctx.beginPath();
          ctx.ellipse(px, py, rPx * 0.9, rPx * stretchY * 0.9, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(255, 248, 240, ${Math.min(0.65, 0.14 + rimFresnel * 0.55)})`;
          ctx.lineWidth = 0.75;
          ctx.stroke();

          // Crisp convex highlight glinting from top-left warm lamp angle
          ctx.fillStyle = 'rgba(255, 248, 236, 0.82)';
          ctx.beginPath();
          ctx.arc(px - rPx * 0.28, py - rPx * 0.32, Math.max(0.8, rPx * 0.22), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    };

    const scheduleNext = () => {
      if (disposed || document.hidden) return;
      if (lowTier) {
        paceTimerId = window.setTimeout(() => {
          paceTimerId = 0;
          if (!disposed && !document.hidden) {
            rafId = window.requestAnimationFrame(tick);
          }
        }, 55);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden) return;
      const rawDt = Math.max(0, (now - lastTime) / 1000);
      const dt = Math.min(lowTier ? 0.35 : 0.05, rawDt);
      lastTime = now;
      elapsedSec += dt;

      let rem = dt;
      while (rem > 1e-4) {
        const chunk = Math.min(0.08, rem);
        timeline.step(chunk);
        rem -= chunk;
      }
      const tState = timeline.getState();
      onPhaseRef.current?.(tState.phase);
      canvas.dataset.phase = tState.phase;

      const inIntro =
        tState.phase === 'intro_fog' ||
        tState.phase === 'intro_rain' ||
        tState.phase === 'intro_wipe';

      if (tState.phase === 'intro_rain') {
        rainSim.step(dt, lowTier ? 24 : 42, fogGrid);
        rainHeightMap.stampFromSim(rainSim, CAFE_PHYSICS.paneHeightM);
      } else if (tState.phase === 'intro_wipe') {
        rainSim.step(dt, lowTier ? 12 : 20, fogGrid);
        rainHeightMap.stampFromSim(rainSim, CAFE_PHYSICS.paneHeightM);
        const anchor = canAnchorRef.current;
        const ax = anchor.rimRadiusPx > 1 ? anchor.centerX / Math.max(1, viewW) : 0.5;
        const ay = anchor.rimRadiusPx > 1 ? anchor.centerY / Math.max(1, viewH) : 0.46;
        const rad = 0.06 + tState.wipeProgress * 0.92;
        fogGrid.wipeCircle(ax, ay, rad, 1.0);
      } else if (tState.phase === 'hero') {
        rainSim.step(dt, lowTier ? 1.2 : 2.2);
        rainHeightMap.stampFromSim(rainSim, CAFE_PHYSICS.paneHeightM);
        fogGrid.stepRegrow(dt, 0, false);
      } else if (tState.phase === 'outro' || tState.phase === 'closed' || tState.phase === 'waking') {
        rainSim.step(dt, lowTier ? 2.5 : 5.0);
        rainHeightMap.stampFromSim(rainSim, CAFE_PHYSICS.paneHeightM);
        fogGrid.stepRegrow(dt, tState.outroEdgeFog, false);
      }

      if (Math.abs(tState.stayTextAlpha - lastStayAlpha) > 0.01) {
        lastStayAlpha = tState.stayTextAlpha;
        onStayRef.current?.(tState.stayTextAlpha);
      }

      canvas.dataset.dropCount = String(rainSim.getActiveDropCount());
      drawFrame();
      scheduleNext();
      if (!inIntro && tState.phase === 'hero' && lowTier) {
        return;
      }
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
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    document.addEventListener('visibilitychange', handleVisibility);

    drawFrame();
    startLoop();

    return () => {
      disposed = true;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (paceTimerId !== 0) window.clearTimeout(paceTimerId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      document.removeEventListener('visibilitychange', handleVisibility);
      rainSim.clear();
      rainHeightMap.clear();
      cleanupCanvas();
    };
  }, [active, applyToken, reduceEffects, canAnchorRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="cafe-glass-overlay"
      data-active="false"
      data-phase="idle"
      data-drop-count="0"
      className="fixed inset-0 z-[75] pointer-events-none"
      style={{ display: 'none', width: '100vw', height: '100vh' }}
    />
  );
}
