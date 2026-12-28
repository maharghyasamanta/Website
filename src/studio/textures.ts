/**
 * Procedural GPU textures for the Campa Cola Can studio upgrade.
 * 100% procedural HTML5 Canvas / DataTexture — zero external images or CDN assets.
 */

import * as THREE from 'three';
import { createCampaCanLabelTexture } from '../three/proceduralTextures';
import { HIBISCUS_CONFIG } from './config';

export interface HibiscusTextureSet {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  thickness: THREE.CanvasTexture;
  dispose: () => void;
}

export interface HibiscusLeafTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface StudioWoodTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface CoasterTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface CondensationTextureSet {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  opacityMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const hash = (a: number, b: number) => {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const n00 = hash(xi, yi);
  const n10 = hash(xi + 1, yi);
  const n01 = hash(xi, yi + 1);
  const n11 = hash(xi + 1, yi + 1);
  return (n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v;
}

function fbm2D(x: number, y: number, seed: number, octaves: number = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

/**
 * Generate high-detail white hibiscus petal maps with crimson throat:
 * #B3122F core -> #F27A8C halo -> silky off-white #FCFBF8 by ~45% petal radius,
 * plus radial veins, micro-crepe normal relief, thickness map (for backlit SSS), and roughness.
 */
export function createStudioHibiscusMaps(
  size: 512 | 1024 = 1024,
  maxAnisotropy: number = 8
): HibiscusTextureSet {
  const cAlbedo = document.createElement('canvas');
  const cNormal = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cThick = document.createElement('canvas');
  cAlbedo.width = cNormal.width = cRough.width = cThick.width = size;
  cAlbedo.height = cNormal.height = cRough.height = cThick.height = size;

  const ctxA = cAlbedo.getContext('2d')!;
  const ctxN = cNormal.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const ctxT = cThick.getContext('2d')!;

  const rng = makeRng(44109);

  // Base transparent albedo for crisp alphaToCoverage petal edge
  ctxA.clearRect(0, 0, size, size);

  // Draw broad scalloped heart-like hibiscus petal UV shape (v=0 base throat -> v=1 ruffled tip)
  const tracePetalMask = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(size * 0.44, size * 0.99);
    ctx.bezierCurveTo(size * 0.14, size * 0.86, size * 0.03, size * 0.56, size * 0.07, size * 0.30);
    ctx.bezierCurveTo(size * 0.10, size * 0.12, size * 0.25, size * 0.04, size * 0.38, size * 0.055);
    ctx.quadraticCurveTo(size * 0.44, size * 0.025, size * 0.50, size * 0.048);
    ctx.quadraticCurveTo(size * 0.56, size * 0.02, size * 0.63, size * 0.055);
    ctx.bezierCurveTo(size * 0.77, size * 0.045, size * 0.91, size * 0.14, size * 0.94, size * 0.34);
    ctx.bezierCurveTo(size * 0.97, size * 0.58, size * 0.85, size * 0.87, size * 0.56, size * 0.99);
    ctx.closePath();
  };

  // Fill Albedo inside clipped petal silhouette
  ctxA.save();
  tracePetalMask(ctxA);
  ctxA.clip();

  // Silky warm white body with subtle outer shading for overlapping depth
  const bodyGrad = ctxA.createRadialGradient(
    size * 0.5,
    size * 0.96,
    size * 0.02,
    size * 0.5,
    size * 0.52,
    size * 0.82
  );
  bodyGrad.addColorStop(0.0, '#C82242'); // luminous ruby throat (never crushes to black in shade)
  bodyGrad.addColorStop(0.14, '#DC415C');
  bodyGrad.addColorStop(0.26, HIBISCUS_CONFIG.colors.throatHalo); // #F27A8C
  bodyGrad.addColorStop(0.40, '#FCE6E9');
  bodyGrad.addColorStop(0.48, HIBISCUS_CONFIG.colors.petalWhite);
  bodyGrad.addColorStop(0.86, '#F9F7F4');
  bodyGrad.addColorStop(1.0, '#EFECE7');
  ctxA.fillStyle = bodyGrad;
  ctxA.fillRect(0, 0, size, size);

  // Feathered crimson-rose throat striations radiating from base
  for (let i = 0; i < 64; i++) {
    const t = (i / 63) * 2 - 1;
    const len = size * (0.24 + rng() * 0.22 - Math.abs(t) * 0.05);
    const angle = -Math.PI * 0.5 + t * 0.88;
    const x0 = size * 0.5 + t * size * 0.05;
    const y0 = size * 0.98;
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;
    const g = ctxA.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(148, 12, 36, 0.72)');
    g.addColorStop(0.45, 'rgba(232, 92, 118, 0.34)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctxA.strokeStyle = g;
    ctxA.lineWidth = (size / 512) * (1.2 + rng() * 2.2);
    ctxA.beginPath();
    ctxA.moveTo(x0, y0);
    ctxA.quadraticCurveTo((x0 + x1) * 0.5 + t * size * 0.03, (y0 + y1) * 0.5, x1, y1);
    ctxA.stroke();
  }

  // Fine translucent white/silver radial veins across entire petal face
  for (let i = 0; i < 72; i++) {
    const t = (i / 71) * 2 - 1;
    const x0 = size * 0.5 + t * size * 0.06;
    const y0 = size * 0.97;
    const cx1 = size * 0.5 + t * size * 0.34;
    const cy1 = size * 0.54;
    const x1 = size * 0.5 + t * size * 0.45;
    const y1 = size * (0.04 + Math.abs(t) * 0.16);
    ctxA.strokeStyle = i % 2 === 0 ? 'rgba(205, 198, 194, 0.46)' : 'rgba(255, 255, 255, 0.55)';
    ctxA.lineWidth = (size / 512) * (0.7 + rng() * 0.9);
    ctxA.beginPath();
    ctxA.moveTo(x0, y0);
    ctxA.quadraticCurveTo(cx1, cy1, x1, y1);
    ctxA.stroke();
  }

  // Soft outer rim highlight/translucency cue
  const edgeGlow = ctxA.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.30,
    size * 0.5,
    size * 0.5,
    size * 0.54
  );
  edgeGlow.addColorStop(0, 'rgba(255,255,255,0)');
  edgeGlow.addColorStop(1, 'rgba(220,214,212,0.22)');
  ctxA.fillStyle = edgeGlow;
  ctxA.fillRect(0, 0, size, size);
  ctxA.restore();

  // Dilate edge RGB color into fully transparent texels (prevents dark fringes & white mipmap halos)
  const aImg = ctxA.getImageData(0, 0, size, size);
  const ad = aImg.data;
  for (let i = 0; i < ad.length; i += 4) {
    if (ad[i + 3] < 24) {
      ad[i] = 239;     // #EFECE7 petal edge pearl
      ad[i + 1] = 236;
      ad[i + 2] = 231;
    }
  }
  ctxA.putImageData(aImg, 0, 0);

  // Normal map (neutral #8080ff + radial crepe flutes)
  ctxN.fillStyle = 'rgb(128, 128, 255)';
  ctxN.fillRect(0, 0, size, size);
  const nImg = ctxN.getImageData(0, 0, size, size);
  const nData = nImg.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size - 0.5;
      const dx = u;
      const dy = v - 1.02;
      const ang = Math.atan2(dy, dx);
      const rad = Math.hypot(dx, dy);
      const flute = Math.cos(ang * 34) * (0.28 + 0.6 * (1 - v));
      const crepe = Math.sin(rad * 75 + ang * 8) * 0.14;
      const nx = Math.max(-1, Math.min(1, flute * 0.45 + crepe));
      const ny = Math.max(-1, Math.min(1, Math.sin(rad * 22) * 0.18));
      const idx = (y * size + x) * 4;
      nData[idx] = Math.round(128 + nx * 80);
      nData[idx + 1] = Math.round(128 + ny * 60);
      nData[idx + 2] = 242;
      nData[idx + 3] = 255;
    }
  }
  ctxN.putImageData(nImg, 0, 0);

  // Roughness map (glossy throat -> velvety matte ruffled outer blade)
  const rGrad = ctxR.createLinearGradient(0, size, 0, 0);
  rGrad.addColorStop(0.0, 'rgb(108, 108, 108)'); // ~0.42 glossy throat
  rGrad.addColorStop(0.32, 'rgb(148, 148, 148)'); // ~0.58 silky inner petal
  rGrad.addColorStop(0.75, 'rgb(176, 176, 176)'); // ~0.69 matte velvet outer
  rGrad.addColorStop(1.0, 'rgb(196, 196, 196)'); // ~0.77 delicate ruffled rim
  ctxR.fillStyle = rGrad;
  ctxR.fillRect(0, 0, size, size);

  // Thickness map (thicker fleshy base -> paper-thin translucent outer rim for SSS backlight)
  const tGrad = ctxT.createRadialGradient(
    size * 0.5,
    size * 0.96,
    size * 0.04,
    size * 0.5,
    size * 0.52,
    size * 0.72
  );
  tGrad.addColorStop(0.0, 'rgb(225, 225, 225)');
  tGrad.addColorStop(0.28, 'rgb(165, 165, 165)');
  tGrad.addColorStop(0.68, 'rgb(88, 88, 88)');
  tGrad.addColorStop(1.0, 'rgb(42, 42, 42)');
  ctxT.fillStyle = tGrad;
  ctxT.fillRect(0, 0, size, size);

  const configure = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  };

  const albedo = configure(cAlbedo, true);
  const normal = configure(cNormal, false);
  const roughness = configure(cRough, false);
  const thickness = configure(cThick, false);

  return {
    albedo,
    normal,
    roughness,
    thickness,
    dispose: () => {
      albedo.dispose();
      normal.dispose();
      roughness.dispose();
      thickness.dispose();
    },
  };
}

/**
 * Procedural serrated ovate Hibiscus rosa-sinensis leaf albedo + vein bump maps
 * with alpha cutout so leaves look organic and detailed instead of flat green triangles.
 */
export function createStudioHibiscusLeafMaps(
  size: 256 | 512 = 256,
  maxAnisotropy: number = 4
): HibiscusLeafTextureSet {
  const cMap = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cBump.width = size;
  cMap.height = cBump.height = size;
  const ctx = cMap.getContext('2d')!;
  const bCtx = cBump.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(112, 112, 112)';
  bCtx.fillRect(0, 0, size, size);

  const traceSerratedLeaf = (c: CanvasRenderingContext2D) => {
    const cx = size * 0.5;
    const steps = 16;
    c.beginPath();
    c.moveTo(cx, size * 0.96);
    // Right serrated edge from petiole base to acuminate tip
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const y = size * (0.96 - t * 0.90);
      const baseW = Math.sin(Math.pow(t, 0.72) * Math.PI) * size * 0.36;
      const tooth = t > 0.16 && t < 0.92 ? (i % 2 === 0 ? size * 0.032 : -size * 0.008) : 0;
      c.lineTo(cx + baseW + tooth, y);
    }
    // Left serrated edge returning to petiole base
    for (let i = steps - 1; i >= 1; i--) {
      const t = i / steps;
      const y = size * (0.96 - t * 0.90);
      const baseW = Math.sin(Math.pow(t, 0.72) * Math.PI) * size * 0.36;
      const tooth = t > 0.16 && t < 0.92 ? (i % 2 === 0 ? size * 0.032 : -size * 0.008) : 0;
      c.lineTo(cx - baseW - tooth, y);
    }
    c.closePath();
  };

  ctx.save();
  traceSerratedLeaf(ctx);
  ctx.clip();

  // Rich botanical emerald-to-olive gradient
  const leafGrad = ctx.createLinearGradient(0, size * 0.95, 0, size * 0.06);
  leafGrad.addColorStop(0.0, '#244A1E');
  leafGrad.addColorStop(0.35, '#2E5E27');
  leafGrad.addColorStop(0.75, '#3D7531');
  leafGrad.addColorStop(1.0, '#4E863A');
  ctx.fillStyle = leafGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle darker edge vignette for natural botanical depth
  const rim = ctx.createRadialGradient(
    size * 0.5,
    size * 0.52,
    size * 0.1,
    size * 0.5,
    size * 0.52,
    size * 0.48
  );
  rim.addColorStop(0, 'rgba(92, 148, 62, 0.22)');
  rim.addColorStop(0.7, 'rgba(28, 62, 22, 0.05)');
  rim.addColorStop(1, 'rgba(18, 42, 14, 0.35)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, size, size);

  // Central midrib vein (color + bump)
  ctx.strokeStyle = 'rgba(148, 194, 98, 0.72)';
  ctx.lineWidth = Math.max(1.5, size * 0.015);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.96);
  ctx.lineTo(size * 0.5, size * 0.09);
  ctx.stroke();

  bCtx.strokeStyle = 'rgb(215, 215, 215)';
  bCtx.lineWidth = Math.max(2, size * 0.018);
  bCtx.beginPath();
  bCtx.moveTo(size * 0.5, size * 0.96);
  bCtx.lineTo(size * 0.5, size * 0.09);
  bCtx.stroke();

  // Paired pinnate lateral veins curving toward serrated tips
  const veinPairs = 7;
  for (let i = 1; i <= veinPairs; i++) {
    const t = i / (veinPairs + 1.2);
    const y0 = size * (0.90 - t * 0.72);
    const span = Math.sin(Math.pow(t, 0.74) * Math.PI) * size * 0.33;
    const y1 = y0 - size * 0.095;
    for (const dir of [-1, 1]) {
      ctx.strokeStyle = 'rgba(126, 174, 82, 0.45)';
      ctx.lineWidth = Math.max(0.8, size * 0.007 * (1 - t * 0.35));
      ctx.beginPath();
      ctx.moveTo(size * 0.5, y0);
      ctx.quadraticCurveTo(size * 0.5 + dir * span * 0.52, y0 - size * 0.025, size * 0.5 + dir * span, y1);
      ctx.stroke();

      bCtx.strokeStyle = 'rgb(168, 168, 168)';
      bCtx.lineWidth = Math.max(1, size * 0.008);
      bCtx.beginPath();
      bCtx.moveTo(size * 0.5, y0);
      bCtx.quadraticCurveTo(size * 0.5 + dir * span * 0.52, y0 - size * 0.025, size * 0.5 + dir * span, y1);
      bCtx.stroke();
    }
  }
  ctx.restore();

  // Dilate botanical green RGB into transparent texels so leaves never get dark/white mipmap halos
  const lImg = ctx.getImageData(0, 0, size, size);
  const ld = lImg.data;
  for (let i = 0; i < ld.length; i += 4) {
    if (ld[i + 3] < 24) {
      ld[i] = 54;
      ld[i + 1] = 104;
      ld[i + 2] = 44;
    }
  }
  ctx.putImageData(lImg, 0, 0);

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.generateMipmaps = true;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.generateMipmaps = true;
  bumpMap.needsUpdate = true;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Generate a crisp tier-scaled Campa Cola Can label texture (4096 / 2048 / 1024)
 * preserving the EXACT existing label artwork and text ("CELEBRATING 50 YEARS", "CAMPA", "COLA").
 */
export function createStudioCampaLabelTexture(
  resolution: 1024 | 2048 | 4096,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const baseTex = createCampaCanLabelTexture('cola', maxAnisotropy);
  if (resolution === 2048) {
    baseTex.generateMipmaps = true;
    baseTex.minFilter = THREE.LinearMipmapLinearFilter;
    baseTex.magFilter = THREE.LinearFilter;
    baseTex.anisotropy = maxAnisotropy;
    return baseTex;
  }

  const w = resolution;
  const h = resolution / 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(baseTex.image as HTMLCanvasElement, 0, 0, w, h);

  // Add subtle micro-sharpening sheen pass on 4096 ULTRA
  if (resolution === 4096) {
    ctx.fillStyle = 'rgba(255,255,255,0.012)';
    for (let y = 0; y < h; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }
  }
  baseTex.dispose();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural condensation droplet normal, roughness, and opacity maps for the chilled purple can.
 */
export function createStudioCondensationMaps(
  size: number = 512,
  maxAnisotropy: number = 4
): CondensationTextureSet {
  const cN = document.createElement('canvas');
  const cR = document.createElement('canvas');
  const cO = document.createElement('canvas');
  cN.width = cR.width = cO.width = size;
  cN.height = cR.height = cO.height = size;
  const ctxN = cN.getContext('2d')!;
  const ctxR = cR.getContext('2d')!;
  const ctxO = cO.getContext('2d')!;

  ctxN.fillStyle = 'rgb(128,128,255)';
  ctxN.fillRect(0, 0, size, size);
  ctxR.fillStyle = 'rgb(138,138,138)'; // satin-matte misty aluminum between droplets
  ctxR.fillRect(0, 0, size, size);
  ctxO.fillStyle = 'rgb(30,30,30)';
  ctxO.fillRect(0, 0, size, size);

  const rng = makeRng(80881);
  // Micro-mist beads
  for (let i = 0; i < 650; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.8 + rng() * 2.2;
    ctxR.fillStyle = 'rgb(34,34,34)';
    ctxR.beginPath();
    ctxR.arc(x, y, r, 0, Math.PI * 2);
    ctxR.fill();
    ctxO.fillStyle = `rgb(${110 + Math.round(rng() * 80)},${110},${110})`;
    ctxO.beginPath();
    ctxO.arc(x, y, r, 0, Math.PI * 2);
    ctxO.fill();
  }

  // Hero dome water droplets with radial normal bevels
  for (let i = 0; i < 190; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 2.6 + Math.pow(rng(), 2.1) * 7.8;
    const ry = rx * (1.1 + rng() * 0.4);
    const grad = ctxN.createRadialGradient(x, y, rx * 0.1, x, y, ry);
    grad.addColorStop(0, 'rgba(128, 128, 255, 0.95)');
    grad.addColorStop(0.6, 'rgba(182, 165, 232, 0.85)');
    grad.addColorStop(1, 'rgba(128, 128, 255, 0)');
    ctxN.fillStyle = grad;
    ctxN.beginPath();
    ctxN.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctxN.fill();

    ctxR.fillStyle = 'rgb(16,16,16)'; // mirror-wet droplet
    ctxR.beginPath();
    ctxR.ellipse(x, y, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
    ctxR.fill();

    ctxO.fillStyle = 'rgb(240,240,240)';
    ctxO.beginPath();
    ctxO.ellipse(x, y, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
    ctxO.fill();
  }

  const make = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = maxAnisotropy;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  const normalMap = make(cN);
  const roughnessMap = make(cR);
  const opacityMap = make(cO);
  return {
    normalMap,
    roughnessMap,
    opacityMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
      opacityMap.dispose();
    },
  };
}

/**
 * Subdued satin walnut wood table maps (contrast reduced to ~55%, warm gray-brown,
 * varied plank widths, fbm cathedral grain, knots, dark seam gaps).
 */
export function createStudioWoodTableMaps(
  size: number = 1024,
  maxAnisotropy: number = 8
): StudioWoodTextureSet {
  const cMap = document.createElement('canvas');
  const cNorm = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cMap.width = cNorm.width = cRough.width = size;
  cMap.height = cNorm.height = cRough.height = size;

  const ctxM = cMap.getContext('2d')!;
  const ctxN = cNorm.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;

  const mImg = ctxM.createImageData(size, size);
  const nImg = ctxN.createImageData(size, size);
  const rImg = ctxR.createImageData(size, size);
  const md = mImg.data;
  const nd = nImg.data;
  const rd = rImg.data;

  // Varied horizontal plank boundaries
  const plankBounds = [0, 0.14, 0.31, 0.49, 0.65, 0.84, 1.0];
  const plankSeeds = [11, 29, 47, 67, 89, 113];
  const plankBaseShade = [0.95, 1.03, 0.92, 1.05, 0.97, 1.0];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    let plankIdx = 0;
    while (plankIdx < plankBounds.length - 2 && v >= plankBounds[plankIdx + 1]) {
      plankIdx++;
    }
    const pLo = plankBounds[plankIdx];
    const pHi = plankBounds[plankIdx + 1];
    const pLocal = (v - pLo) / Math.max(1e-4, pHi - pLo);
    const seamDist = Math.min(pLocal, 1 - pLocal) * (pHi - pLo);
    const inGap = seamDist < 0.0045;
    const pSeed = plankSeeds[plankIdx];
    const shade = plankBaseShade[plankIdx];

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      if (inGap) {
        md[idx] = 28;
        md[idx + 1] = 23;
        md[idx + 2] = 20;
        md[idx + 3] = 255;
        nd[idx] = 128;
        nd[idx + 1] = 90;
        nd[idx + 2] = 210;
        nd[idx + 3] = 255;
        rd[idx] = 232;
        rd[idx + 1] = 232;
        rd[idx + 2] = 232;
        rd[idx + 3] = 255;
        continue;
      }

      // Cathedral fbm grain along X — restored visible wood grain at ~55% of original contrast
      const warp = fbm2D(u * 3.5, v * 12.0, pSeed, 3) * 0.45;
      const ring = Math.sin(((pLocal - 0.5) * 20.0 + warp * 9.5) * Math.PI) * 0.5 + 0.5;
      const fine = fbm2D(u * 30.0, v * 6.5, pSeed + 5, 3);
      const grain = 0.78 + (ring * 0.30 + fine * 0.22 - 0.26) * 0.55;
      const r = Math.min(255, Math.round(112 * grain * shade));
      const g = Math.min(255, Math.round(93 * grain * shade));
      const b = Math.min(255, Math.round(78 * grain * shade));

      md[idx] = r;
      md[idx + 1] = g;
      md[idx + 2] = b;
      md[idx + 3] = 255;

      const nx = 128 + Math.round((fine - 0.5) * 30);
      const ny = 128 + Math.round((ring - 0.5) * 26);
      nd[idx] = nx;
      nd[idx + 1] = ny;
      nd[idx + 2] = 246;
      nd[idx + 3] = 255;

      // Satin varnish roughness around 0.46 with subtle grain sheen variation
      const roughByte = Math.round((0.38 + (1 - ring) * 0.16 + fine * 0.08) * 255);
      rd[idx] = roughByte;
      rd[idx + 1] = roughByte;
      rd[idx + 2] = roughByte;
      rd[idx + 3] = 255;
    }
  }

  ctxM.putImageData(mImg, 0, 0);
  ctxN.putImageData(nImg, 0, 0);
  ctxR.putImageData(rImg, 0, 0);

  const make = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = maxAnisotropy;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    return t;
  };
  const map = make(cMap, true);
  const normalMap = make(cNorm, false);
  const roughnessMap = make(cRough, false);
  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Embossed dark cork / leatherette coaster texture set.
 */
export function createStudioCoasterMaps(
  size: number = 512,
  maxAnisotropy: number = 4
): CoasterTextureSet {
  const cM = document.createElement('canvas');
  const cB = document.createElement('canvas');
  const cR = document.createElement('canvas');
  cM.width = cB.width = cR.width = size;
  cM.height = cB.height = cR.height = size;
  const ctxM = cM.getContext('2d')!;
  const ctxB = cB.getContext('2d')!;
  const ctxR = cR.getContext('2d')!;

  ctxM.fillStyle = '#382a23';
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#c8c8c8';
  ctxR.fillRect(0, 0, size, size);

  const rng = makeRng(52091);
  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 3.8;
    const shade = 48 + Math.round(rng() * 34);
    ctxM.fillStyle = `rgb(${shade + 12},${shade},${shade - 6})`;
    ctxM.beginPath();
    ctxM.ellipse(x, y, r, r * 0.72, rng() * Math.PI, 0, Math.PI * 2);
    ctxM.fill();

    const b = 95 + Math.round(rng() * 75);
    ctxB.fillStyle = `rgb(${b},${b},${b})`;
    ctxB.beginPath();
    ctxB.arc(x, y, r * 0.7, 0, Math.PI * 2);
    ctxB.fill();
  }

  // Embossed stitched double rim
  ctxM.strokeStyle = 'rgba(204, 168, 128, 0.36)';
  ctxM.lineWidth = 3;
  ctxM.beginPath();
  ctxM.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
  ctxM.stroke();
  ctxB.strokeStyle = '#e5e5e5';
  ctxB.lineWidth = 5;
  ctxB.beginPath();
  ctxB.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
  ctxB.stroke();

  const make = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = maxAnisotropy;
    t.needsUpdate = true;
    return t;
  };
  const map = make(cM, true);
  const bumpMap = make(cB, false);
  const roughnessMap = make(cR, false);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Soft radial wet ring / meltwater puddle texture */
export function createWetRingTexture(size: number = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.24, size / 2, size / 2, size * 0.44);
  g.addColorStop(0, 'rgba(20, 14, 24, 0.0)');
  g.addColorStop(0.52, 'rgba(215, 224, 255, 0.13)');
  g.addColorStop(0.76, 'rgba(255, 255, 255, 0.20)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Full-width editorial "CAMPA" background wordmark texture (subtle opacity, soft blur)
 * with generous side padding and expanded letter tracking so all 5 letters (C-A-M-P-A)
 * read cleanly at every aspect ratio from 320 px portrait to 2560 px ultrawide.
 */
export function createFullWidthCampaWordTexture(
  w: number = 1536,
  h: number = 384
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w * 0.5, h * 0.54);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.filter = 'blur(2.5px)';
  ctx.fillStyle = 'rgba(232, 212, 255, 0.90)';
  ctx.font = '900 220px Archivo, Manrope, Impact, sans-serif';
  // Render individual tracked letters inside 84% of canvas width so every glyph reads clearly
  const letters = ['C', 'A', 'M', 'P', 'A'];
  const span = w * 0.78;
  for (let i = 0; i < letters.length; i++) {
    const u = i / (letters.length - 1) - 0.5;
    ctx.fillText(letters[i], u * span, 0);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft contact shadow blob texture */
export function createSoftContactShadowTexture(size: number = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.49);
  g.addColorStop(0.0, 'rgba(8, 3, 18, 0.65)');
  g.addColorStop(0.45, 'rgba(10, 4, 22, 0.34)');
  g.addColorStop(1.0, 'rgba(10, 4, 22, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}
