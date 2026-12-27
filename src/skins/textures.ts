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
 * Draw one feathery, flocked/frosted sakura blossom tuft matching the client's reference photo:
 * airy white & pale-pink crystalline wisps + tiny 5-petal blooms + crisp coral-red flecks.
 */
function drawFrostedBlossomTuft(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rng: () => number,
  coralDensity: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Soft cloudy under-volume for dense flocked core
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.pow(rng(), 0.72) * radius * 0.62;
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d;
    const r = radius * (0.1 + rng() * 0.16);
    const tone = rng();
    const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
    if (tone < 0.42) {
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(0.65, 'rgba(252, 232, 240, 0.72)');
      grad.addColorStop(1, 'rgba(249, 211, 222, 0)');
    } else if (tone < 0.8) {
      grad.addColorStop(0, 'rgba(252, 226, 236, 0.95)');
      grad.addColorStop(0.65, 'rgba(244, 182, 200, 0.68)');
      grad.addColorStop(1, 'rgba(244, 182, 200, 0)');
    } else {
      grad.addColorStop(0, 'rgba(255, 244, 248, 0.92)');
      grad.addColorStop(1, 'rgba(239, 178, 198, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine radial frosted filaments / crystalline wisps radiating out of the silhouette
  ctx.lineCap = 'round';
  for (let i = 0; i < 190; i++) {
    const a = rng() * Math.PI * 2;
    const startR = rng() * radius * 0.56;
    const len = radius * (0.09 + rng() * 0.34);
    const sx = Math.cos(a) * startR;
    const sy = Math.sin(a) * startR;
    const jitter = (rng() - 0.5) * 0.45;
    const ex = Math.cos(a + jitter) * (startR + len);
    const ey = Math.sin(a + jitter) * (startR + len);
    ctx.strokeStyle =
      rng() < 0.58
        ? `rgba(255, 255, 255, ${0.55 + rng() * 0.42})`
        : `rgba(249, 211, 222, ${0.5 + rng() * 0.42})`;
    ctx.lineWidth = Math.max(0.8, radius * (0.008 + rng() * 0.016));
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Occasional barbed side-fluff ticks
    if (rng() < 0.42) {
      const midX = (sx + ex) * 0.55;
      const midY = (sy + ey) * 0.55;
      const sideA = a + jitter + (rng() < 0.5 ? 0.9 : -0.9);
      const tickL = len * (0.28 + rng() * 0.28);
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.lineTo(midX + Math.cos(sideA) * tickL, midY + Math.sin(sideA) * tickL);
      ctx.stroke();
    }
  }

  // Tiny clustered 5-petal sakura florets for close-up readability
  const floretCount = 16;
  for (let i = 0; i < floretCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.pow(rng(), 0.78) * radius * 0.68;
    const fx = Math.cos(a) * d;
    const fy = Math.sin(a) * d;
    const fr = radius * (0.055 + rng() * 0.055);
    const baseRot = rng() * Math.PI * 2;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(baseRot);
    for (let p = 0; p < 5; p++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.fillStyle =
        rng() < 0.55 ? 'rgba(255, 255, 255, 0.94)' : 'rgba(249, 211, 222, 0.92)';
      ctx.beginPath();
      ctx.ellipse(fr * 0.62, 0, fr * 0.55, fr * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rng() < 0.45 ? SKIN_PALETTE.sakuraCoralLight : '#F8C6D4';
    ctx.beginPath();
    ctx.arc(0, 0, fr * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Signature sharp coral-red flecks (#F26B4F / #E4452F) matching reference photo
  const fleckCount = Math.round(28 * coralDensity);
  for (let i = 0; i < fleckCount; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.pow(rng(), 0.76) * radius * 0.74;
    const fx = Math.cos(a) * d;
    const fy = Math.sin(a) * d;
    const fw = radius * (0.025 + rng() * 0.055);
    const fh = fw * (0.42 + rng() * 0.55);
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(rng() * Math.PI);
    ctx.fillStyle = rng() < 0.56 ? SKIN_PALETTE.sakuraCoralLight : SKIN_PALETTE.sakuraCoralDeep;
    ctx.globalAlpha = 0.72 + rng() * 0.26;
    ctx.beginPath();
    ctx.moveTo(-fw, 0);
    ctx.lineTo(-fw * 0.3, -fh);
    ctx.lineTo(fw * 0.55, -fh * 0.6);
    ctx.lineTo(fw, 0.2 * fh);
    ctx.lineTo(fw * 0.2, fh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Crisp bright frosty outer rim flecks
  for (let i = 0; i < 65; i++) {
    const a = rng() * Math.PI * 2;
    const d = radius * (0.42 + rng() * 0.44);
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d;
    const rr = Math.max(1.2, radius * (0.008 + rng() * 0.018));
    ctx.fillStyle = rng() < 0.7 ? 'rgba(255,255,255,0.92)' : 'rgba(244,182,200,0.88)';
    ctx.beginPath();
    ctx.arc(px, py, rr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function createSakuraTextureBundle(seed = 20260405): SakuraTextureBundle {
  const rng = createSeededRng(seed);

  // 1. Bark + rocky stone detail albedo & bump (512x512)
  // Painted in bright neutral value range so vertex colors (#4A3426 / #6B4A36 / #5A4A3E / #6E7B45)
  // modulate it faithfully without double-darkening in linear space!
  const [barkC, barkCtx] = makeCanvas(512, 512);
  const [bumpC, bumpCtx] = makeCanvas(512, 512);
  barkCtx.fillStyle = '#c8beb6';
  barkCtx.fillRect(0, 0, 512, 512);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 512, 512);

  // Striated gnarled bonsai bark grain
  for (let i = 0; i < 950; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const w = 1.5 + rng() * 6.5;
    const h = 18 + rng() * 78;
    const bright = rng() < 0.48;
    barkCtx.fillStyle = bright
      ? `rgba(248, 236, 224, ${0.22 + rng() * 0.34})`
      : `rgba(116, 98, 86, ${0.2 + rng() * 0.3})`;
    barkCtx.fillRect(x, y, w, h);

    bumpCtx.fillStyle = bright
      ? `rgba(225, 225, 225, ${0.22 + rng() * 0.32})`
      : `rgba(38, 38, 38, ${0.2 + rng() * 0.32})`;
    bumpCtx.fillRect(x, y, w, h);
  }

  // Subtle horizontal lenticels (authentic cherry bark detail)
  for (let i = 0; i < 160; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const len = 10 + rng() * 28;
    barkCtx.strokeStyle = `rgba(255, 240, 228, ${0.28 + rng() * 0.32})`;
    barkCtx.lineWidth = 1.2 + rng() * 1.4;
    barkCtx.beginPath();
    barkCtx.moveTo(x, y);
    barkCtx.lineTo(x + len, y + (rng() - 0.5) * 2.5);
    barkCtx.stroke();
  }

  // Bright mossy highlight grain near base/top
  for (let i = 0; i < 140; i++) {
    const x = rng() * 512;
    const y = rng() < 0.5 ? rng() * 62 : 450 + rng() * 62;
    const r = 2 + rng() * 6;
    barkCtx.fillStyle = `rgba(195, 212, 145, ${0.22 + rng() * 0.25})`;
    barkCtx.beginPath();
    barkCtx.arc(x, y, r, 0, Math.PI * 2);
    barkCtx.fill();
  }

  // 2. Frosted blossom cluster atlas (1024x1024, 2x2 unique tufts)
  const [atlasC, atlasCtx] = makeCanvas(1024, 1024);
  atlasCtx.clearRect(0, 0, 1024, 1024);
  drawFrostedBlossomTuft(atlasCtx, 256, 256, 232, rng, 1.0);
  drawFrostedBlossomTuft(atlasCtx, 768, 256, 230, rng, 0.75);
  drawFrostedBlossomTuft(atlasCtx, 256, 768, 232, rng, 1.25);
  drawFrostedBlossomTuft(atlasCtx, 768, 768, 226, rng, 0.55);

  // 3. Single falling sakura petal sprite (256x256)
  const [petalC, petalCtx] = makeCanvas(256, 256);
  petalCtx.clearRect(0, 0, 256, 256);
  petalCtx.save();
  petalCtx.translate(128, 134);
  const pg = petalCtx.createLinearGradient(0, -104, 0, 96);
  pg.addColorStop(0, '#FFFFFF');
  pg.addColorStop(0.55, SKIN_PALETTE.sakuraPalePink);
  pg.addColorStop(1, SKIN_PALETTE.sakuraBlushPink);
  petalCtx.fillStyle = pg;
  petalCtx.beginPath();
  petalCtx.moveTo(0, 94);
  petalCtx.bezierCurveTo(-66, 62, -92, -32, -48, -94);
  petalCtx.quadraticCurveTo(-18, -106, 0, -72);
  petalCtx.quadraticCurveTo(18, -106, 48, -94);
  petalCtx.bezierCurveTo(92, -32, 66, 62, 0, 94);
  petalCtx.closePath();
  petalCtx.fill();

  // Tiny coral-red base blush matching the bonsai flecks
  const cg = petalCtx.createRadialGradient(0, 74, 2, 0, 74, 34);
  cg.addColorStop(0, 'rgba(242, 107, 79, 0.65)');
  cg.addColorStop(1, 'rgba(242, 107, 79, 0)');
  petalCtx.fillStyle = cg;
  petalCtx.beginPath();
  petalCtx.arc(0, 74, 34, 0, Math.PI * 2);
  petalCtx.fill();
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

  const barkAlbedo = finalizeTexture(barkC, true, 2, 2);
  const barkBump = finalizeTexture(bumpC, false, 2, 2);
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
