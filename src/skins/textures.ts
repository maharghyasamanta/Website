/**
 * 100% procedural Canvas textures for the Holo Skins system.
 * Zero external image files. Total GPU texture budget kept <= 3 x 1024^2 with mipmaps.
 */

import * as THREE from 'three';
import { SKIN_PALETTE } from './config';
import { createSeededRng } from './particles';

export interface SakuraTextureBundle {
  barkAlbedo: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  blossomAtlas: THREE.CanvasTexture;
  petalSprite: THREE.CanvasTexture;
  holoDetail: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for procedural skin texture');
  }
  return [c, ctx];
}

/**
 * Draw a single crisp, botanical 5-petal cherry blossom (*sakura*) floret
 * with notched obovate petals, translucent blush shading, rose-crimson throat,
 * and radiating golden-tipped stamens.
 */
function drawFivePetalBlossom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rotationRad: number,
  squashX: number,
  palette: { tip: string; mid: string; base: string; throat: string; stamen: string },
  rng: () => number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotationRad);
  ctx.scale(squashX, 1);

  for (let p = 0; p < 5; p++) {
    ctx.save();
    ctx.rotate((p * Math.PI * 2) / 5 + (rng() - 0.5) * 0.08);

    // Subtle per-petal length jitter for natural botanical silhouette
    const pScale = 0.94 + rng() * 0.12;
    const len = radius * pScale;
    const wid = len * 0.44;

    // Classic notched obovate sakura petal radiating from origin
    const tracePetal = () => {
      ctx.beginPath();
      ctx.moveTo(0, -len * 0.06);
      ctx.bezierCurveTo(-wid * 0.72, -len * 0.25, -wid * 1.12, -len * 0.68, -wid * 0.62, -len * 0.96);
      ctx.quadraticCurveTo(-wid * 0.22, -len * 1.06, 0, -len * 0.81); // signature notch!
      ctx.quadraticCurveTo(wid * 0.22, -len * 1.06, wid * 0.62, -len * 0.96);
      ctx.bezierCurveTo(wid * 1.12, -len * 0.68, wid * 0.72, -len * 0.25, 0, -len * 0.06);
      ctx.closePath();
    };

    const grad = ctx.createLinearGradient(0, -len, 0, -len * 0.04);
    grad.addColorStop(0.0, palette.tip);
    grad.addColorStop(0.55, palette.mid);
    grad.addColorStop(1.0, palette.base);
    ctx.fillStyle = grad;
    tracePetal();
    ctx.fill();

    // Soft petal veins fanning outward from throat
    ctx.save();
    tracePetal();
    ctx.clip();
    ctx.strokeStyle = palette.throat;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.8, radius * 0.026);
    for (let v = -2; v <= 2; v++) {
      ctx.globalAlpha = v === 0 ? 0.28 : 0.16;
      ctx.beginPath();
      ctx.moveTo(0, -len * 0.08);
      ctx.quadraticCurveTo(v * wid * 0.25, -len * 0.45, v * wid * 0.36, -len * 0.84);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp soft edge rim so adjacent overlapping petals read distinctly
    ctx.strokeStyle = 'rgba(222, 138, 162, 0.42)';
    ctx.lineWidth = Math.max(0.9, radius * 0.022);
    tracePetal();
    ctx.stroke();

    ctx.restore();
  }

  // Deep rose-crimson blossom center calyx ring
  const cg = ctx.createRadialGradient(0, 0, radius * 0.02, 0, 0, radius * 0.24);
  cg.addColorStop(0, palette.throat);
  cg.addColorStop(0.58, palette.base);
  cg.addColorStop(1, 'rgba(249, 211, 222, 0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();

  // Delicate radiating stamens tipped with warm golden-amber anthers
  const stamenCount = 10 + Math.floor(rng() * 4);
  for (let s = 0; s < stamenCount; s++) {
    const a = (s / stamenCount) * Math.PI * 2 + (rng() - 0.5) * 0.22;
    const sLen = radius * (0.20 + rng() * 0.13);
    const sx = Math.cos(a) * sLen;
    const sy = Math.sin(a) * sLen;
    ctx.strokeStyle = 'rgba(255, 232, 238, 0.88)';
    ctx.lineWidth = Math.max(0.8, radius * 0.022);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(sx, sy);
    ctx.stroke();

    ctx.fillStyle = s % 3 === 0 ? '#E85D75' : palette.stamen;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.2, radius * 0.044), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draw a small closed rose-pink cherry blossom bud emerging from a tiny reddish-brown calyx cup.
 */
function drawSakuraBud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  angleRad: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);

  // Calyx stem
  ctx.strokeStyle = '#5a3228';
  ctx.lineWidth = Math.max(1.6, size * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.65);
  ctx.lineTo(0, size * 0.18);
  ctx.stroke();

  // Deep rose folded bud petals
  const bg = ctx.createLinearGradient(0, -size * 0.9, 0, size * 0.2);
  bg.addColorStop(0, '#FFD4E3');
  bg.addColorStop(0.45, '#F07DA0');
  bg.addColorStop(1, '#BE3856');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.18);
  ctx.bezierCurveTo(-size * 0.48, size * 0.04, -size * 0.42, -size * 0.68, 0, -size * 0.92);
  ctx.bezierCurveTo(size * 0.42, -size * 0.68, size * 0.48, size * 0.04, 0, size * 0.18);
  ctx.closePath();
  ctx.fill();

  // Tiny sepal cup hugging bud base
  ctx.fillStyle = '#593329';
  ctx.beginPath();
  ctx.moveTo(-size * 0.28, size * 0.04);
  ctx.lineTo(0, size * 0.28);
  ctx.lineTo(size * 0.28, size * 0.04);
  ctx.lineTo(size * 0.08, -size * 0.08);
  ctx.lineTo(-size * 0.08, -size * 0.08);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Draw one crisp botanical spray of 5-petal cherry blossoms and pink buds
 * anchored on fine forked dark cherry twigs with clean transparent gaps —
 * NO cotton puffs!
 */
function drawCherryBlossomSpray(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rng: () => number,
  mode: 'balanced' | 'whiteAiry' | 'roseCluster' | 'twigTip'
): void {
  ctx.save();
  ctx.translate(cx, cy);

  const palettes = [
    { tip: '#FFFFFF', mid: '#FFF0F5', base: '#F4ADC3', throat: '#C83B57', stamen: '#FBD36B' },
    { tip: '#FFF7FA', mid: '#FBD5E2', base: '#EB8EAA', throat: '#B92F4B', stamen: '#F8CA5E' },
    { tip: '#FFFFFF', mid: '#FFFAFC', base: '#F9D6E2', throat: '#D14F6B', stamen: '#FFE082' },
    { tip: '#FFF2F6', mid: '#F6BACF', base: '#E47B9A', throat: '#B32B47', stamen: '#F6C453' },
  ];

  // 1. Slender dark cherry twig skeleton connecting the flowers organically
  const twigAngle = (rng() - 0.5) * 0.6;
  ctx.save();
  ctx.rotate(twigAngle);
  ctx.strokeStyle = '#3d281f';
  ctx.lineCap = 'round';

  const drawTwig = (x0: number, y0: number, mx: number, my: number, x1: number, y1: number, w: number) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.stroke();
    // Subtle sunlit bark ridge highlight
    ctx.strokeStyle = 'rgba(132, 96, 78, 0.65)';
    ctx.lineWidth = Math.max(1.0, w * 0.28);
    ctx.beginPath();
    ctx.moveTo(x0, y0 - w * 0.2);
    ctx.quadraticCurveTo(mx, my - w * 0.2, x1, y1 - w * 0.2);
    ctx.stroke();
    ctx.strokeStyle = '#3d281f';
  };

  drawTwig(-radius * 0.84, radius * 0.22, -radius * 0.12, -radius * 0.08, radius * 0.72, -radius * 0.26, 7.0);
  drawTwig(-radius * 0.28, radius * 0.04, -radius * 0.04, -radius * 0.36, radius * 0.18, -radius * 0.68, 4.4);
  drawTwig(radius * 0.12, -radius * 0.08, radius * 0.36, radius * 0.22, radius * 0.56, radius * 0.42, 3.8);
  if (mode !== 'twigTip') {
    drawTwig(-radius * 0.5, radius * 0.12, -radius * 0.6, -radius * 0.24, -radius * 0.42, -radius * 0.52, 3.6);
  }
  ctx.restore();

  // 2. Crisp tiny rose-pink unopened buds peeking between open blooms
  const budCount = mode === 'twigTip' ? 4 : mode === 'roseCluster' ? 5 : 3;
  for (let b = 0; b < budCount; b++) {
    const ba = (b / budCount) * Math.PI * 2 + rng() * 0.8;
    const bd = radius * (0.48 + rng() * 0.28);
    drawSakuraBud(
      ctx,
      Math.cos(ba) * bd,
      Math.sin(ba) * bd,
      radius * (0.095 + rng() * 0.04),
      ba + Math.PI * 0.5 + (rng() - 0.5) * 0.5
    );
  }

  // 3. Individual crisp 5-petal cherry blossoms with intentional spacing so branches show!
  const spots: Array<{ x: number; y: number; r: number; squash: number; palIdx: number }> =
    mode === 'twigTip'
      ? [
          { x: -0.44, y: 0.06, r: 0.28, squash: 0.96, palIdx: 0 },
          { x: 0.02, y: -0.34, r: 0.29, squash: 0.92, palIdx: 2 },
          { x: 0.34, y: -0.02, r: 0.26, squash: 0.86, palIdx: 1 },
          { x: 0.12, y: 0.26, r: 0.23, squash: 0.95, palIdx: 0 },
          { x: -0.14, y: -0.02, r: 0.24, squash: 0.9, palIdx: 2 },
        ]
      : mode === 'whiteAiry'
        ? [
            { x: -0.48, y: -0.16, r: 0.29, squash: 0.94, palIdx: 2 },
            { x: 0.06, y: -0.46, r: 0.28, squash: 0.90, palIdx: 0 },
            { x: 0.46, y: -0.14, r: 0.29, squash: 0.95, palIdx: 2 },
            { x: -0.18, y: 0.28, r: 0.27, squash: 0.92, palIdx: 0 },
            { x: 0.36, y: 0.30, r: 0.25, squash: 0.88, palIdx: 2 },
            { x: 0.02, y: -0.04, r: 0.30, squash: 0.98, palIdx: 0 },
          ]
        : mode === 'roseCluster'
          ? [
              { x: -0.46, y: -0.10, r: 0.30, squash: 0.94, palIdx: 1 },
              { x: 0.14, y: -0.42, r: 0.30, squash: 0.96, palIdx: 3 },
              { x: 0.48, y: 0.02, r: 0.28, squash: 0.88, palIdx: 1 },
              { x: -0.26, y: 0.34, r: 0.29, squash: 0.92, palIdx: 3 },
              { x: 0.26, y: 0.34, r: 0.26, squash: 0.95, palIdx: 0 },
              { x: -0.02, y: 0.0, r: 0.32, squash: 0.98, palIdx: 1 },
            ]
          : [
              { x: -0.50, y: 0.08, r: 0.29, squash: 0.92, palIdx: 0 },
              { x: -0.14, y: -0.42, r: 0.30, squash: 0.95, palIdx: 1 },
              { x: 0.38, y: -0.26, r: 0.28, squash: 0.90, palIdx: 2 },
              { x: 0.44, y: 0.24, r: 0.27, squash: 0.94, palIdx: 0 },
              { x: -0.08, y: 0.34, r: 0.28, squash: 0.96, palIdx: 1 },
              { x: 0.04, y: -0.02, r: 0.31, squash: 0.98, palIdx: 2 },
            ];

  for (const s of spots) {
    // Draw short pedicel stem attaching flower to main twig
    ctx.strokeStyle = '#603c32';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(s.x * radius * 0.45, s.y * radius * 0.45);
    ctx.lineTo(s.x * radius, s.y * radius);
    ctx.stroke();

    drawFivePetalBlossom(
      ctx,
      s.x * radius + (rng() - 0.5) * radius * 0.05,
      s.y * radius + (rng() - 0.5) * radius * 0.05,
      s.r * radius,
      rng() * Math.PI * 2,
      s.squash,
      palettes[s.palIdx],
      rng
    );
  }

  ctx.restore();
}

export function createSakuraTextureBundle(seed = 20260405): SakuraTextureBundle {
  const rng = createSeededRng(seed);

  // 1. Packed Bark (top half: y=0..255 -> UV v=0.5..1.0) + Gritty Stone/Soil
  //    (bottom half: y=256..511 -> UV v=0.0..0.5) albedo & bump maps (512x512).
  //    Bright neutral value range lets vertex colors modulate faithfully!
  const [barkC, barkCtx] = makeCanvas(512, 512);
  const [bumpC, bumpCtx] = makeCanvas(512, 512);
  barkCtx.fillStyle = '#c4b8ae';
  barkCtx.fillRect(0, 0, 512, 256);
  bumpCtx.fillStyle = '#7f7f7f';
  bumpCtx.fillRect(0, 0, 512, 256);

  // Top half: Deeply fluted, fibrous gnarled bonsai bark grain (vertical striations)
  for (let i = 0; i < 820; i++) {
    const x = rng() * 512;
    const y = rng() * 252;
    const w = 1.4 + rng() * 5.2;
    const h = 16 + rng() * 68;
    const bright = rng() < 0.45;
    barkCtx.fillStyle = bright
      ? `rgba(246, 232, 220, ${0.22 + rng() * 0.36})`
      : `rgba(88, 70, 58, ${0.26 + rng() * 0.36})`;
    barkCtx.fillRect(x, y, w, Math.min(h, 256 - y));

    bumpCtx.fillStyle = bright
      ? `rgba(235, 235, 235, ${0.28 + rng() * 0.38})`
      : `rgba(22, 22, 22, ${0.28 + rng() * 0.38})`;
    bumpCtx.fillRect(x, y, w, Math.min(h, 256 - y));
  }

  // Authentic horizontal cherry bark lenticels + tiny stray pink-white blossom dust specks
  for (let i = 0; i < 120; i++) {
    const x = rng() * 512;
    const y = rng() * 246;
    const len = 8 + rng() * 22;
    barkCtx.strokeStyle = `rgba(255, 238, 226, ${0.24 + rng() * 0.30})`;
    barkCtx.lineWidth = 1.0 + rng() * 1.4;
    barkCtx.beginPath();
    barkCtx.moveTo(x, y);
    barkCtx.lineTo(x + len, y + (rng() - 0.5) * 2.2);
    barkCtx.stroke();
  }
  for (let i = 0; i < 55; i++) {
    const x = rng() * 512;
    const y = rng() * 248;
    barkCtx.fillStyle = rng() < 0.65 ? 'rgba(255, 240, 245, 0.55)' : 'rgba(182, 200, 128, 0.38)';
    barkCtx.fillRect(x, y, 1.5 + rng() * 2.5, 1.5 + rng() * 2.5);
  }

  // Bottom half: Crisp granular dark-stone / mineral soil stipple for the rocky base disc!
  barkCtx.fillStyle = '#b4a9a0';
  barkCtx.fillRect(0, 256, 512, 256);
  bumpCtx.fillStyle = '#7b7b7b';
  bumpCtx.fillRect(0, 256, 512, 256);

  for (let i = 0; i < 3600; i++) {
    const x = rng() * 512;
    const y = 258 + rng() * 252;
    const r = 0.8 + rng() * 3.4;
    const roll = rng();
    if (roll < 0.42) {
      barkCtx.fillStyle = `rgba(242, 234, 226, ${0.18 + rng() * 0.32})`;
      bumpCtx.fillStyle = `rgba(225, 225, 225, ${0.28 + rng() * 0.36})`;
    } else if (roll < 0.86) {
      barkCtx.fillStyle = `rgba(74, 62, 54, ${0.22 + rng() * 0.36})`;
      bumpCtx.fillStyle = `rgba(30, 30, 30, ${0.28 + rng() * 0.38})`;
    } else {
      // Subtle mineral pebble fleck
      barkCtx.fillStyle = `rgba(176, 168, 152, ${0.24 + rng() * 0.28})`;
      bumpCtx.fillStyle = `rgba(248, 248, 248, ${0.35 + rng() * 0.35})`;
    }
    barkCtx.beginPath();
    barkCtx.arc(x, y, r, 0, Math.PI * 2);
    barkCtx.fill();
    bumpCtx.beginPath();
    bumpCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    bumpCtx.fill();
  }

  // 2. Botanical 5-petal cherry blossom spray atlas (1024x1024, 2x2 unique twig clusters)
  const [atlasC, atlasCtx] = makeCanvas(1024, 1024);
  atlasCtx.clearRect(0, 0, 1024, 1024);
  // Q0 (top-left in canvas -> UV bottom-left): balanced 5-petal blush spray on dark twig
  drawCherryBlossomSpray(atlasCtx, 256, 256, 232, rng, 'balanced');
  // Q1: airy white cherry blossom spray
  drawCherryBlossomSpray(atlasCtx, 768, 256, 230, rng, 'whiteAiry');
  // Q2: richer rose-pink 5-petal cluster + buds
  drawCherryBlossomSpray(atlasCtx, 256, 768, 232, rng, 'roseCluster');
  // Q3: delicate twig-tip spray with open blooms & buds
  drawCherryBlossomSpray(atlasCtx, 768, 768, 226, rng, 'twigTip');

  // 3. Detailed 2x2 falling sakura petal & mini-blossom atlas (512x512)
  //    Remember CanvasTexture flipY = true:
  //    - UV v in [0.5, 1.0] maps to canvas top half (y=0..256)
  //    - UV v in [0.0, 0.5] maps to canvas bottom half (y=256..512)
  const [petalC, petalCtx] = makeCanvas(512, 512);
  petalCtx.clearRect(0, 0, 512, 512);

  const drawSingleSakuraPetal = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    palette: { tip: string; mid: string; base: string; vein: string; rim: string },
    widthFactor: number,
    curlTwist: number
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(curlTwist);
    ctx.scale(scale * widthFactor, scale);

    // Classic notched obovate cherry blossom silhouette
    const traceOutline = () => {
      ctx.beginPath();
      ctx.moveTo(0, 96);
      ctx.bezierCurveTo(-34, 82, -78, 34, -82, -26);
      ctx.bezierCurveTo(-84, -68, -60, -98, -28, -98);
      ctx.quadraticCurveTo(-11, -98, 0, -68); // crisp signature sakura notch!
      ctx.quadraticCurveTo(11, -98, 28, -98);
      ctx.bezierCurveTo(60, -98, 84, -68, 82, -26);
      ctx.bezierCurveTo(78, 34, 34, 82, 0, 96);
      ctx.closePath();
    };

    // Base translucent gradient from coral-rose stem claw -> blush mid -> snowy tip
    const grad = ctx.createLinearGradient(0, -102, 0, 98);
    grad.addColorStop(0.0, palette.tip);
    grad.addColorStop(0.52, palette.mid);
    grad.addColorStop(0.86, palette.base);
    grad.addColorStop(1.0, palette.vein);
    ctx.fillStyle = grad;
    traceOutline();
    ctx.fill();

    // Soft backlit gossamer inner rim highlight
    ctx.save();
    traceOutline();
    ctx.clip();

    // Delicate radiating silk veins fanning from stem base
    ctx.strokeStyle = palette.vein;
    ctx.lineCap = 'round';
    for (let v = -4; v <= 4; v++) {
      const spread = v * 15;
      ctx.globalAlpha = v === 0 ? 0.34 : 0.16 + (1 - Math.abs(v) / 5) * 0.12;
      ctx.lineWidth = v === 0 ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.moveTo(0, 92);
      ctx.quadraticCurveTo(spread * 0.72, 10, spread * 1.12, -88 + Math.abs(v) * 6);
      ctx.stroke();
    }

    // Subtle curled center crease shadow & sunlit left lobe sheen
    ctx.globalAlpha = 0.24;
    const sheen = ctx.createLinearGradient(-76, -30, 56, 40);
    sheen.addColorStop(0.0, '#FFFFFF');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.62, 'rgba(220,130,158,0.28)');
    sheen.addColorStop(1.0, 'rgba(255,255,255,0.18)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-100, -110, 200, 220);

    // Warm rose-coral basal claw blush
    ctx.globalAlpha = 0.78;
    const cg = ctx.createRadialGradient(0, 82, 2, 0, 74, 48);
    cg.addColorStop(0.0, palette.base);
    cg.addColorStop(0.55, 'rgba(244, 152, 168, 0.35)');
    cg.addColorStop(1.0, 'rgba(244, 182, 200, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 74, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp luminous outer petal edge highlight (prevents muddy edges against dark blue can)
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.72;
    traceOutline();
    ctx.stroke();

    ctx.restore();
  };

  // Q0 (canvas bottom-left -> UV offset 0, 0): Classic snow-white & coral-blush notched petal
  drawSingleSakuraPetal(
    petalCtx,
    128,
    384,
    1.04,
    {
      tip: '#FFFFFF',
      mid: '#FFF0F5',
      base: '#F6BACB',
      vein: '#E8737A',
      rim: 'rgba(255, 255, 255, 0.95)',
    },
    1.0,
    -0.06
  );

  // Q1 (canvas bottom-right -> UV offset 0.5, 0): Graceful slender deep-blush sakura petal
  drawSingleSakuraPetal(
    petalCtx,
    384,
    384,
    1.02,
    {
      tip: '#FFF5F8',
      mid: '#F8CAD8',
      base: '#F091A6',
      vein: '#DA4E5D',
      rim: 'rgba(255, 240, 246, 0.9)',
    },
    0.84,
    0.14
  );

  // Q2 (canvas top-left -> UV offset 0, 0.5): Airy ivory-white curled outer petal
  drawSingleSakuraPetal(
    petalCtx,
    128,
    128,
    1.02,
    {
      tip: '#FFFFFF',
      mid: '#FFFAFC',
      base: '#FBDCE6',
      vein: '#E48D96',
      rim: 'rgba(255, 255, 255, 0.98)',
    },
    1.1,
    0.08
  );

  // Q3 (canvas top-right -> UV offset 0.5, 0.5): Whole delicate 5-petal mini cherry blossom floret!
  petalCtx.save();
  petalCtx.translate(384, 128);
  for (let p = 0; p < 5; p++) {
    petalCtx.save();
    petalCtx.rotate((p * Math.PI * 2) / 5 - 0.18);
    drawSingleSakuraPetal(
      petalCtx,
      0,
      -52,
      0.56,
      {
        tip: '#FFFFFF',
        mid: p % 2 === 0 ? '#FFF2F6' : '#FBE2EB',
        base: '#F29EB2',
        vein: '#DC5362',
        rim: 'rgba(255, 255, 255, 0.92)',
      },
      0.98,
      0
    );
    petalCtx.restore();
  }
  // Coral-crimson blossom center + delicate radiating golden-pink stamens
  const centerGrad = petalCtx.createRadialGradient(0, 0, 2, 0, 0, 24);
  centerGrad.addColorStop(0, '#D93B48');
  centerGrad.addColorStop(0.55, '#F07167');
  centerGrad.addColorStop(1, 'rgba(244, 182, 200, 0)');
  petalCtx.fillStyle = centerGrad;
  petalCtx.beginPath();
  petalCtx.arc(0, 0, 24, 0, Math.PI * 2);
  petalCtx.fill();

  for (let s = 0; s < 12; s++) {
    const a = (s / 12) * Math.PI * 2 + 0.15;
    const len = 18 + (s % 3) * 5;
    const sx = Math.cos(a) * len;
    const sy = Math.sin(a) * len;
    petalCtx.strokeStyle = 'rgba(255, 232, 236, 0.85)';
    petalCtx.lineWidth = 1.6;
    petalCtx.beginPath();
    petalCtx.moveTo(0, 0);
    petalCtx.lineTo(sx, sy);
    petalCtx.stroke();
    petalCtx.fillStyle = s % 2 === 0 ? '#FFD97D' : '#F25C54';
    petalCtx.beginPath();
    petalCtx.arc(sx, sy, 2.8, 0, Math.PI * 2);
    petalCtx.fill();
  }
  petalCtx.restore();

  // 4. Holo detail texture (512x512): sparkle noise + delicate cherry-blossom band line art
  const [holoC, holoCtx] = makeCanvas(512, 512);
  holoCtx.fillStyle = '#08080c';
  holoCtx.fillRect(0, 0, 512, 512);
  // Subtle micro-sparkle dots packed in R channel
  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(rng() * 512);
    const y = Math.floor(rng() * 512);
    const v = Math.floor(140 + rng() * 115);
    const sz = rng() < 0.14 ? 2 : 1;
    holoCtx.fillStyle = `rgb(${v}, ${Math.floor(rng() * 255)}, ${Math.floor(rng() * 255)})`;
    holoCtx.fillRect(x, y, sz, sz);
  }
  // Delicate repeating diagonal sakura wave line work in G channel
  holoCtx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  holoCtx.lineWidth = 2;
  for (let row = 0; row < 4; row++) {
    const yBase = 64 + row * 128;
    holoCtx.beginPath();
    for (let x = 0; x <= 512; x += 8) {
      const y = yBase + Math.sin((x / 512) * Math.PI * 4 + row) * 20;
      if (x === 0) holoCtx.moveTo(x, y);
      else holoCtx.lineTo(x, y);
    }
    holoCtx.stroke();
  }

  const barkAlbedo = finalizeTexture(barkC, true, 1, 1);
  barkAlbedo.wrapS = THREE.RepeatWrapping;
  barkAlbedo.wrapT = THREE.ClampToEdgeWrapping;
  const barkBump = finalizeTexture(bumpC, false, 1, 1);
  barkBump.wrapS = THREE.RepeatWrapping;
  barkBump.wrapT = THREE.ClampToEdgeWrapping;
  const blossomAtlas = finalizeTexture(atlasC, true, 1, 1);
  const petalSprite = finalizeTexture(petalC, true, 1, 1);
  const holoDetail = finalizeTexture(holoC, false, 3, 1);

  return {
    barkAlbedo,
    barkBump,
    blossomAtlas,
    petalSprite,
    holoDetail,
    dispose() {
      barkAlbedo.dispose();
      barkBump.dispose();
      blossomAtlas.dispose();
      petalSprite.dispose();
      holoDetail.dispose();
    },
  };
}
