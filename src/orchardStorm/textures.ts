/**
 * Textures for "Orchard Storm":
 * - Immediate procedural PBR fallbacks (safe on frame 0 and in non-DOM/unit contexts)
 * - Seamless photorealistic macro photo textures loaded from /assets/orchard/
 *   (golden-hour orchard bokeh plate, weathered oak planks, pitted Nagpur mandarin peel,
 *    glistening fresh-cut orange cross-section, glossy veined citrus leaf)
 */
import * as THREE from 'three';
import {
  clampByte,
  regradeBarkRgb,
  regradeLeafRgb,
  regradePeelRgb,
  rgbToHsv,
  hsvToRgb,
} from './colorMath';

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finishTex(
  tex: THREE.CanvasTexture,
  srgb: boolean,
  maxAniso: number = 8,
  repeat: boolean = false
): THREE.CanvasTexture {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(8, maxAniso);
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function texToCanvas(
  tex: THREE.Texture,
  maxDim: number = 512
): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const img = tex.image as { width?: number; height?: number } | undefined;
  const srcW = img?.width ?? 256;
  const srcH = img?.height ?? 256;
  if (!srcW || !srcH) return null;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(16, Math.round(srcW * scale));
  const h = Math.max(16, Math.round(srcH * scale));
  const [c, ctx] = makeCanvas(w, h);
  ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
  return [c, ctx];
}

/** Re-grade peel.jpg to ripe #E8872A without crushing oil-gland pore micro-contrast. */
function buildEnhancedPeelAlbedo(tex: THREE.Texture): THREE.CanvasTexture | null {
  const res = texToCanvas(tex, 512);
  if (!res) return null;
  const [c, ctx] = res;
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const out = regradePeelRgb(d[i], d[i + 1], d[i + 2]);
    d[i] = out.r;
    d[i + 1] = out.g;
    d[i + 2] = out.b;
  }
  ctx.putImageData(imgData, 0, 0);
  const outTex = new THREE.CanvasTexture(c);
  outTex.repeat.copy(tex.repeat);
  return finishTex(outTex, true, 8, true);
}

/**
 * Calibrate oil-gland peel roughness: pores stay ~0.62, raised oil-gland domes ~0.42
 * so specular highlights crisp up like real citrus rind instead of dry matte clay.
 */
function buildEnhancedPeelRoughness(tex: THREE.Texture): THREE.CanvasTexture | null {
  const res = texToCanvas(tex, 512);
  if (!res) return null;
  const [c, ctx] = res;
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255;
    // Remap [0..1] into calibrated [0.40 .. 0.62] oil-gland range (mean ~0.49)
    const r01 = 0.40 + lum * 0.22;
    const b = clampByte(r01 * 255);
    d[i] = b;
    d[i + 1] = b;
    d[i + 2] = b;
  }
  ctx.putImageData(imgData, 0, 0);
  const outTex = new THREE.CanvasTexture(c);
  outTex.repeat.copy(tex.repeat);
  return finishTex(outTex, false, 8, true);
}

/** Lift red-orange slice photo to warm juicy orange (29-32 deg), brighten pith & vesicle highlights. */
function buildEnhancedSliceAlbedo(tex: THREE.Texture): THREE.CanvasTexture | null {
  const res = texToCanvas(tex, 512);
  if (!res) return null;
  const [c, ctx] = res;
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  const w = c.width;
  const h = c.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.49;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const dx = x - cx;
      const dy = y - cy;
      const rNorm = Math.hypot(dx, dy) / maxR;
      const hsv = rgbToHsv(d[idx] / 255, d[idx + 1] / 255, d[idx + 2] / 255);

      if ((hsv.s < 0.34 && hsv.v > 0.66) || (rNorm >= 0.84 && rNorm <= 0.94 && hsv.v > 0.62)) {
        // Cream pith ring & radial membranes: crisp warm ivory (#FAF0D8)
        d[idx] = clampByte(d[idx] * 0.40 + 250 * 0.60);
        d[idx + 1] = clampByte(d[idx + 1] * 0.40 + 240 * 0.60);
        d[idx + 2] = clampByte(d[idx + 2] * 0.40 + 216 * 0.60);
      } else {
        // Rich juicy amber-orange citrus pulp with deep vesicle contrast
        const diff = ((29.5 - hsv.hDeg + 540) % 360) - 180;
        const hOut = hsv.hDeg + diff * 0.58;
        const sOut = Math.min(0.95, Math.max(0.76, hsv.s * 1.04));
        const radialLift = rNorm < 0.78 ? 0.03 * (1 - rNorm / 0.78) : 0;
        const vOut = Math.min(0.90, Math.max(0.22, hsv.v * 0.92 + 0.015 + radialLift));
        const rgb = hsvToRgb(hOut, sOut, vOut);
        d[idx] = clampByte(rgb.r * 255);
        d[idx + 1] = clampByte(rgb.g * 255);
        d[idx + 2] = clampByte(rgb.b * 255);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return finishTex(new THREE.CanvasTexture(c), true, 8, false);
}

/** Remap slice roughness so cut pulp glistens wet (0.28..0.42) while pith ring stays spongy (~0.80). */
function buildEnhancedSliceRoughness(tex: THREE.Texture): THREE.CanvasTexture | null {
  const res = texToCanvas(tex, 512);
  if (!res) return null;
  const [c, ctx] = res;
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  const w = c.width;
  const h = c.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.min(w, h) * 0.49;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const rNorm = Math.hypot(x - cx, y - cy) / maxR;
      const lum = (0.3 * d[idx] + 0.59 * d[idx + 1] + 0.11 * d[idx + 2]) / 255;
      // Pith ring ~0.82..0.93 is dry matte, pulp interiors 0.28..0.42 wet glossy
      const pithWeight = rNorm >= 0.82 && rNorm <= 0.93 ? 1 : 0;
      const targetR = pithWeight > 0 ? 0.80 : 0.28 + lum * 0.14;
      const b = clampByte(targetR * 255);
      d[idx] = b;
      d[idx + 1] = b;
      d[idx + 2] = b;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return finishTex(new THREE.CanvasTexture(c), false, 8, false);
}

/** Build sunlit #4F7A2A top leaf + lighter sage-green underside texture preserving photo alpha. */
function buildEnhancedLeafPair(tex: THREE.Texture): {
  top: THREE.CanvasTexture;
  underside: THREE.CanvasTexture;
} | null {
  const resTop = texToCanvas(tex, 512);
  const resUnder = texToCanvas(tex, 512);
  if (!resTop || !resUnder) return null;
  const [ct, ctxT] = resTop;
  const [cu, ctxU] = resUnder;

  const imgT = ctxT.getImageData(0, 0, ct.width, ct.height);
  const imgU = ctxU.getImageData(0, 0, cu.width, cu.height);
  const dt = imgT.data;
  const du = imgU.data;

  for (let i = 0; i < dt.length; i += 4) {
    const out = regradeLeafRgb(dt[i], dt[i + 1], dt[i + 2]);
    dt[i] = out.r;
    dt[i + 1] = out.g;
    dt[i + 2] = out.b;

    // Lighter sunlit-sage underside
    du[i] = clampByte(out.r * 1.18 + 20);
    du[i + 1] = clampByte(out.g * 1.14 + 22);
    du[i + 2] = clampByte(out.b * 1.24 + 18);
  }
  ctxT.putImageData(imgT, 0, 0);
  ctxU.putImageData(imgU, 0, 0);

  // Subtle bright central midrib highlight across leaf length
  const addMidrib = (ctx: CanvasRenderingContext2D, w: number, h: number, col: string) => {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(2, w * 0.015);
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.06);
    ctx.lineTo(w * 0.5, h * 0.94);
    ctx.stroke();
    ctx.restore();
  };
  addMidrib(ctxT, ct.width, ct.height, 'rgba(182, 214, 128, 0.42)');
  addMidrib(ctxU, cu.width, cu.height, 'rgba(218, 236, 174, 0.56)');

  return {
    top: finishTex(new THREE.CanvasTexture(ct), true, 8, false),
    underside: finishTex(new THREE.CanvasTexture(cu), true, 8, false),
  };
}

/** Boost leaf midrib + lateral vein relief for strong natural raking specular & bump response. */
function buildEnhancedLeafBump(tex: THREE.Texture): THREE.CanvasTexture | null {
  const res = texToCanvas(tex, 512);
  if (!res) return null;
  const [c, ctx] = res;
  const w = c.width;
  const h = c.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 128 + (d[i] - 128) * 1.35;
    const b = clampByte(v);
    d[i] = b;
    d[i + 1] = b;
    d[i + 2] = b;
  }
  ctx.putImageData(img, 0, 0);

  // Overlay crisp central midrib + curved secondary pinnate veins
  ctx.strokeStyle = 'rgba(235, 235, 235, 0.55)';
  ctx.lineWidth = Math.max(2, w * 0.016);
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.06);
  ctx.lineTo(w * 0.5, h * 0.94);
  ctx.stroke();

  ctx.lineWidth = Math.max(1.2, w * 0.008);
  ctx.strokeStyle = 'rgba(215, 215, 215, 0.36)';
  for (let v = 1; v <= 7; v++) {
    const vy = h * (0.14 + v * 0.105);
    const span = w * 0.31 * Math.sin((v / 8) * Math.PI);
    ctx.beginPath();
    ctx.moveTo(w * 0.5, vy);
    ctx.quadraticCurveTo(w * 0.5 - span * 0.5, vy - h * 0.035, w * 0.5 - span, vy - h * 0.075);
    ctx.moveTo(w * 0.5, vy);
    ctx.quadraticCurveTo(w * 0.5 + span * 0.5, vy - h * 0.035, w * 0.5 + span, vy - h * 0.075);
    ctx.stroke();
  }
  return finishTex(new THREE.CanvasTexture(c), false, 8, false);
}

/** Re-grade citrus bark photo toward weathered #6F5E48 with subtle lenticels and longitudinal fissures. */
function buildEnhancedBarkAlbedo(tex: THREE.Texture): THREE.CanvasTexture | null {
  const res = texToCanvas(tex, 512);
  if (!res) return null;
  const [c, ctx] = res;
  const w = c.width;
  const h = c.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const out = regradeBarkRgb(d[i], d[i + 1], d[i + 2]);
    d[i] = out.r;
    d[i + 1] = out.g;
    d[i + 2] = out.b;
  }
  ctx.putImageData(img, 0, 0);

  // Add subtle weathered longitudinal citrus bark fissures & pale horizontal lenticels
  for (let i = 0; i < 36; i++) {
    const x = hash2d(i, 3.1) * w;
    const y = hash2d(i, 8.7) * h;
    const len = 10 + hash2d(i, 2.2) * 26;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(64, 52, 38, 0.34)' : 'rgba(154, 138, 114, 0.26)';
    ctx.lineWidth = i % 3 === 0 ? 1.5 : 1.0;
    ctx.beginPath();
    if (i % 2 === 0) {
      // Longitudinal fissure along U
      ctx.moveTo(x, y);
      ctx.lineTo(x + len * 1.4, y + (hash2d(i, 5.5) - 0.5) * 4);
    } else {
      // Corky citrus lenticel dash
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2, y + 6 + hash2d(i, 6.1) * 8);
    }
    ctx.stroke();
  }
  const outTex = new THREE.CanvasTexture(c);
  outTex.repeat.copy(tex.repeat);
  return finishTex(outTex, true, 8, true);
}

export interface OrchardPhotoPack {
  orchardWide: THREE.Texture | null;
  backdrop: THREE.Texture | null;
  peel: THREE.Texture | null;
  peelBump: THREE.Texture | null;
  peelRough: THREE.Texture | null;
  slice: THREE.Texture | null;
  sliceBump: THREE.Texture | null;
  sliceRough: THREE.Texture | null;
  bark: THREE.Texture | null;
  barkBump: THREE.Texture | null;
  barkRough: THREE.Texture | null;
  table: THREE.Texture | null;
  tableBump: THREE.Texture | null;
  tableRough: THREE.Texture | null;
  leaf: THREE.Texture | null;
  leafUnderside: THREE.Texture | null;
  leafBump: THREE.Texture | null;
  dispose: () => void;
}

/**
 * Loads all photorealistic orchard assets asynchronously, re-grades & caches
 * albedo/roughness/bump maps in Canvas, and invokes `onAssetReady` per texture.
 */
export function loadOrchardPhotoPack(
  onAssetReady: (pack: OrchardPhotoPack) => void
): OrchardPhotoPack {
  const pack: OrchardPhotoPack = {
    orchardWide: null,
    backdrop: null,
    peel: null,
    peelBump: null,
    peelRough: null,
    slice: null,
    sliceBump: null,
    sliceRough: null,
    bark: null,
    barkBump: null,
    barkRough: null,
    table: null,
    tableBump: null,
    tableRough: null,
    leaf: null,
    leafUnderside: null,
    leafBump: null,
    dispose: () => {
      disposed = true;
      for (const tex of loadedTextures) {
        tex.dispose();
      }
      loadedTextures.length = 0;
    },
  };

  let disposed = false;
  const loadedTextures: THREE.Texture[] = [];

  if (typeof Image === 'undefined') {
    return pack;
  }

  const loader = new THREE.TextureLoader();
  const base = '/assets/orchard/';

  const registerTex = (tex: THREE.Texture) => {
    loadedTextures.push(tex);
    return tex;
  };

  const loadOne = (
    key: Exclude<keyof OrchardPhotoPack, 'dispose' | 'leafUnderside'>,
    file: string,
    srgb: boolean,
    repeat: boolean,
    repeatX: number = 1,
    repeatY: number = 1
  ) => {
    loader.load(
      base + file,
      (rawTex) => {
        if (disposed) {
          rawTex.dispose();
          return;
        }
        rawTex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        rawTex.anisotropy = 8;
        if (repeat) {
          rawTex.wrapS = rawTex.wrapT = THREE.RepeatWrapping;
          rawTex.repeat.set(repeatX, repeatY);
        } else {
          rawTex.wrapS = rawTex.wrapT = THREE.ClampToEdgeWrapping;
        }
        rawTex.generateMipmaps = true;
        rawTex.minFilter = THREE.LinearMipmapLinearFilter;
        rawTex.magFilter = THREE.LinearFilter;
        rawTex.needsUpdate = true;

        let finalTex: THREE.Texture = rawTex;
        if (key === 'peel') {
          const enh = buildEnhancedPeelAlbedo(rawTex);
          if (enh) {
            rawTex.dispose();
            finalTex = enh;
          }
        } else if (key === 'peelRough') {
          const enh = buildEnhancedPeelRoughness(rawTex);
          if (enh) {
            rawTex.dispose();
            finalTex = enh;
          }
        } else if (key === 'slice') {
          const enh = buildEnhancedSliceAlbedo(rawTex);
          if (enh) {
            rawTex.dispose();
            finalTex = enh;
          }
        } else if (key === 'sliceRough') {
          const enh = buildEnhancedSliceRoughness(rawTex);
          if (enh) {
            rawTex.dispose();
            finalTex = enh;
          }
        } else if (key === 'leaf') {
          const pair = buildEnhancedLeafPair(rawTex);
          if (pair) {
            rawTex.dispose();
            finalTex = pair.top;
            pack.leafUnderside = registerTex(pair.underside);
          }
        } else if (key === 'leafBump') {
          const enh = buildEnhancedLeafBump(rawTex);
          if (enh) {
            rawTex.dispose();
            finalTex = enh;
          }
        } else if (key === 'bark') {
          const enh = buildEnhancedBarkAlbedo(rawTex);
          if (enh) {
            rawTex.dispose();
            finalTex = enh;
          }
        }

        pack[key] = registerTex(finalTex);
        onAssetReady(pack);
      },
      undefined,
      () => {
        // Keep procedural fallback if asset fails to load
      }
    );
  };

  loadOne('orchardWide', 'orchard_wide.jpg', true, false);
  loadOne('backdrop', 'backdrop.jpg', true, false);
  loadOne('peel', 'peel.jpg', true, true, 2.0, 1.0);
  loadOne('peelBump', 'peel_bump.jpg', false, true, 2.0, 1.0);
  loadOne('peelRough', 'peel_rough.jpg', false, true, 2.0, 1.0);
  loadOne('slice', 'slice.png', true, false);
  loadOne('sliceBump', 'slice_bump.jpg', false, false);
  loadOne('sliceRough', 'slice_rough.jpg', false, false);
  loadOne('bark', 'bark.jpg', true, true, 1.0, 1.0);
  loadOne('barkBump', 'bark_bump.jpg', false, true, 1.0, 1.0);
  loadOne('barkRough', 'bark_rough.jpg', false, true, 1.0, 1.0);
  loadOne('table', 'table.jpg', true, true, 1.55, 1.85);
  loadOne('tableBump', 'table_bump.jpg', false, true, 1.55, 1.85);
  loadOne('tableRough', 'table_rough.jpg', false, true, 1.55, 1.85);
  loadOne('leaf', 'leaf.png', true, false);
  loadOne('leafBump', 'leaf_bump.jpg', false, false);

  return pack;
}

export interface OrchardPeelMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createOrchardPeelMaps(size: number = 256): OrchardPeelMaps {
  const [ac, actx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);

  // Ripe mandarin base (#E8872A)
  actx.fillStyle = '#E8872A';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#929292';
  bctx.fillRect(0, 0, size, size);
  // Oil-gland citrus wax roughness (~0.45 raised rind, ~0.60 in pores)
  rctx.fillStyle = '#737373';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 95; i++) {
    const x = hash2d(i, 1.3) * size;
    const y = hash2d(i, 4.7) * size;
    const rad = size * (0.045 + hash2d(i, 2.9) * 0.085);
    const g = actx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(248,162,56,0.22)' : 'rgba(202,107,26,0.20)');
    g.addColorStop(1, 'rgba(232,135,42,0)');
    actx.fillStyle = g;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();
  }

  const pores = Math.round((size / 256) * 1650);
  for (let i = 0; i < pores; i++) {
    const x = hash2d(i * 2.9, 6.1) * size;
    const y = hash2d(i * 1.7, 14.2) * size;
    const pr = 0.8 + hash2d(i, 8.3) * 1.35;
    bctx.fillStyle = 'rgba(28,28,28,0.68)';
    bctx.beginPath();
    bctx.arc(x, y, pr, 0, Math.PI * 2);
    bctx.fill();

    actx.fillStyle = 'rgba(186,92,16,0.20)';
    actx.beginPath();
    actx.arc(x, y, pr * 0.9, 0, Math.PI * 2);
    actx.fill();

    rctx.fillStyle = 'rgba(158,158,158,0.52)';
    rctx.beginPath();
    rctx.arc(x, y, pr, 0, Math.PI * 2);
    rctx.fill();
  }

  return {
    map: finishTex(new THREE.CanvasTexture(ac), true, 8, true),
    bumpMap: finishTex(new THREE.CanvasTexture(bc), false, 8, true),
    roughnessMap: finishTex(new THREE.CanvasTexture(rc), false, 8, true),
    dispose: function () {
      this.map.dispose();
      this.bumpMap.dispose();
      this.roughnessMap.dispose();
    },
  };
}

export interface OrchardSliceMaps {
  map: THREE.CanvasTexture;
  thicknessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createOrchardSliceMaps(size: number = 512): OrchardSliceMaps {
  const [ac, actx] = makeCanvas(size, size);
  const [tc, tctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;
  const R = size * 0.485;

  // Thin bright mandarin peel outer rim
  actx.fillStyle = '#E8872A';
  actx.fillRect(0, 0, size, size);
  tctx.fillStyle = '#181818';
  tctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#808080'; // ~0.50 peel rim
  rctx.fillRect(0, 0, size, size);

  // Visible ~8% spongy cream pith ring inside peel rim
  actx.fillStyle = '#F7EDD1';
  actx.beginPath();
  actx.arc(cx, cy, R * 0.925, 0, Math.PI * 2);
  actx.fill();

  rctx.fillStyle = '#C6C6C6'; // ~0.78 pith roughness
  rctx.beginPath();
  rctx.arc(cx, cy, R * 0.925, 0, Math.PI * 2);
  rctx.fill();

  // Juicy mandarin flesh interior
  const pulpGrad = actx.createRadialGradient(cx, cy, R * 0.08, cx, cy, R * 0.84);
  pulpGrad.addColorStop(0, '#FFD472');
  pulpGrad.addColorStop(0.32, '#FAA528');
  pulpGrad.addColorStop(0.8, '#ED8216');
  pulpGrad.addColorStop(1, '#D46A10');
  actx.fillStyle = pulpGrad;
  actx.beginPath();
  actx.arc(cx, cy, R * 0.835, 0, Math.PI * 2);
  actx.fill();

  // Wet juicy cut flesh (roughness ~0.26 -> byte 66)
  rctx.fillStyle = '#424242';
  rctx.beginPath();
  rctx.arc(cx, cy, R * 0.835, 0, Math.PI * 2);
  rctx.fill();

  const tGrad = tctx.createRadialGradient(cx, cy, R * 0.12, cx, cy, R * 0.84);
  tGrad.addColorStop(0, '#ECECEC');
  tGrad.addColorStop(0.65, '#FFFFFF');
  tGrad.addColorStop(0.92, '#A5A5A5');
  tGrad.addColorStop(1, '#1A1A1A');
  tctx.fillStyle = tGrad;
  tctx.beginPath();
  tctx.arc(cx, cy, R * 0.83, 0, Math.PI * 2);
  tctx.fill();

  // 10 crisp radial segments with wet plump juice vesicles (lighter centers) + cream septa
  const segs = 10;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const pad = 0.042;
    const vCount = size >= 512 ? 42 : 24;
    for (let v = 0; v < vCount; v++) {
      const f = hash2d(i * 19 + v, 4.1);
      const va = a0 + pad + hash2d(v, i * 7 + 1.1) * (a1 - a0 - pad * 2);
      const vr = R * 0.15 + f * (R * 0.65);
      const vx = cx + Math.cos(va) * vr;
      const vy = cy + Math.sin(va) * vr;
      const rx = (size / 512) * (4.6 + hash2d(v, 7.2) * 4.5);
      const ry = (size / 512) * (1.8 + hash2d(i, v) * 1.6);

      actx.save();
      actx.translate(vx, vy);
      actx.rotate(va);
      // Darker wall then lighter plump juice center
      actx.fillStyle = v % 3 === 0 ? 'rgba(255,232,148,0.48)' : 'rgba(222,102,12,0.22)';
      actx.beginPath();
      actx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      actx.fill();
      actx.fillStyle = 'rgba(255, 240, 175, 0.34)';
      actx.beginPath();
      actx.ellipse(0, 0, rx * 0.52, ry * 0.52, 0, 0, Math.PI * 2);
      actx.fill();
      actx.restore();

      bctx.save();
      bctx.translate(vx, vy);
      bctx.rotate(va);
      bctx.fillStyle = 'rgba(224,224,224,0.46)';
      bctx.beginPath();
      bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();

      rctx.save();
      rctx.translate(vx, vy);
      rctx.rotate(va);
      rctx.fillStyle = 'rgba(46,46,46,0.5)'; // ultra glossy droplet centers (~0.18 roughness)
      rctx.beginPath();
      rctx.ellipse(0, 0, rx * 0.58, ry * 0.58, 0, 0, Math.PI * 2);
      rctx.fill();
      rctx.restore();
    }

    // Crisp cream membrane wall + center pith hub
    actx.strokeStyle = '#F7EDD1';
    actx.lineWidth = Math.max(2, size * 0.013);
    actx.beginPath();
    actx.moveTo(cx + Math.cos(a0) * R * 0.05, cy + Math.sin(a0) * R * 0.05);
    actx.lineTo(cx + Math.cos(a0) * R * 0.91, cy + Math.sin(a0) * R * 0.91);
    actx.stroke();

    rctx.strokeStyle = '#B8B8B8';
    rctx.lineWidth = Math.max(2, size * 0.013);
    rctx.beginPath();
    rctx.moveTo(cx + Math.cos(a0) * R * 0.05, cy + Math.sin(a0) * R * 0.05);
    rctx.lineTo(cx + Math.cos(a0) * R * 0.91, cy + Math.sin(a0) * R * 0.91);
    rctx.stroke();

    tctx.strokeStyle = 'rgba(36,36,36,0.9)';
    tctx.lineWidth = Math.max(2, size * 0.014);
    tctx.beginPath();
    tctx.moveTo(cx + Math.cos(a0) * R * 0.06, cy + Math.sin(a0) * R * 0.06);
    tctx.lineTo(cx + Math.cos(a0) * R * 0.91, cy + Math.sin(a0) * R * 0.91);
    tctx.stroke();
  }

  // Central cream pith star
  actx.fillStyle = '#F7EDD1';
  actx.beginPath();
  actx.arc(cx, cy, R * 0.075, 0, Math.PI * 2);
  actx.fill();

  return {
    map: finishTex(new THREE.CanvasTexture(ac), true, 8),
    thicknessMap: finishTex(new THREE.CanvasTexture(tc), false, 8),
    bumpMap: finishTex(new THREE.CanvasTexture(bc), false, 8),
    roughnessMap: finishTex(new THREE.CanvasTexture(rc), false, 8),
    dispose: function () {
      this.map.dispose();
      this.thicknessMap.dispose();
      this.bumpMap.dispose();
      this.roughnessMap.dispose();
    },
  };
}

export interface OrchardTableMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createOrchardTableMaps(size: number = 512): OrchardTableMaps {
  const [ac, actx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);

  const planks = 6;
  const pH = size / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * pH;
    const tone = 0.88 + hash2d(p, 5.1) * 0.24;
    actx.fillStyle = `rgb(${Math.round(114 * tone)},${Math.round(78 * tone)},${Math.round(48 * tone)})`;
    actx.fillRect(0, y0, size, pH);
    bctx.fillStyle = '#848484';
    bctx.fillRect(0, y0, size, pH);
    const rv = 128 + Math.round(hash2d(p, 2.2) * 32);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, y0, size, pH);

    for (let s = 0; s < 52; s++) {
      const sy = y0 + (s / 52) * pH;
      const amp = 1.1 + hash2d(p * 12 + s, 3.3) * 2.6;
      const freq = 0.011 + hash2d(s, p + 4) * 0.012;
      const ph = hash2d(p, s * 2.9) * Math.PI * 2;
      actx.strokeStyle = s % 3 === 0 ? 'rgba(46,28,16,0.30)' : 'rgba(162,118,76,0.22)';
      actx.lineWidth = 1.1;
      actx.beginPath();
      for (let x = 0; x <= size; x += 14) {
        const yy = sy + Math.sin(x * freq + ph) * amp;
        if (x === 0) actx.moveTo(x, yy);
        else actx.lineTo(x, yy);
      }
      actx.stroke();

      bctx.strokeStyle = s % 2 === 0 ? 'rgba(60,60,60,0.3)' : 'rgba(170,170,170,0.18)';
      bctx.beginPath();
      for (let x = 0; x <= size; x += 14) {
        const yy = sy + Math.sin(x * freq + ph) * amp;
        if (x === 0) bctx.moveTo(x, yy);
        else bctx.lineTo(x, yy);
      }
      bctx.stroke();
    }

    if (p > 0) {
      actx.fillStyle = '#26160C';
      actx.fillRect(0, y0 - 2, size, 4);
      bctx.fillStyle = '#222222';
      bctx.fillRect(0, y0 - 2, size, 4);
    }
  }

  return {
    map: finishTex(new THREE.CanvasTexture(ac), true, 8, true),
    bumpMap: finishTex(new THREE.CanvasTexture(bc), false, 8, true),
    roughnessMap: finishTex(new THREE.CanvasTexture(rc), false, 8, true),
    dispose: function () {
      this.map.dispose();
      this.bumpMap.dispose();
      this.roughnessMap.dispose();
    },
  };
}

export interface OrchardLeafMaps {
  map: THREE.CanvasTexture;
  undersideMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createOrchardLeafMaps(size: number = 256): OrchardLeafMaps {
  const [ac, actx] = makeCanvas(size, size);
  const [uc, uctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const [mc, mctx] = makeCanvas(size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  mctx.clearRect(0, 0, size, size);

  mctx.fillStyle = '#ffffff';
  mctx.beginPath();
  mctx.moveTo(size * 0.5, size * 0.04);
  mctx.bezierCurveTo(size * 0.87, size * 0.25, size * 0.88, size * 0.69, size * 0.5, size * 0.96);
  mctx.bezierCurveTo(size * 0.12, size * 0.69, size * 0.13, size * 0.25, size * 0.5, size * 0.04);
  mctx.closePath();
  mctx.fill();

  // Bright #4F7A2A sunlit green palette (never below ~0.06 shadow floor)
  const lg = actx.createLinearGradient(0, 0, size, size);
  lg.addColorStop(0, '#6E9448');
  lg.addColorStop(0.5, '#4F7A2A');
  lg.addColorStop(1, '#3D6220');
  actx.fillStyle = lg;
  actx.fillRect(0, 0, size, size);

  const ug = uctx.createLinearGradient(0, 0, size, size);
  ug.addColorStop(0, '#8DB065');
  ug.addColorStop(0.5, '#729A4B');
  ug.addColorStop(1, '#5D8138');
  uctx.fillStyle = ug;
  uctx.fillRect(0, 0, size, size);

  const paintVeins = (ctx: CanvasRenderingContext2D, midCol: string, veinCol: string) => {
    ctx.strokeStyle = midCol;
    ctx.lineWidth = Math.max(2, size * 0.018);
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.07);
    ctx.lineTo(size * 0.5, size * 0.95);
    ctx.stroke();

    for (let v = 1; v <= 7; v++) {
      const vy = size * (0.14 + v * 0.105);
      const span = size * (0.33 * Math.sin((v / 8) * Math.PI));
      ctx.strokeStyle = veinCol;
      ctx.lineWidth = Math.max(1, size * 0.009);
      ctx.beginPath();
      ctx.moveTo(size * 0.5, vy);
      ctx.quadraticCurveTo(size * 0.5 - span * 0.5, vy - size * 0.04, size * 0.5 - span, vy - size * 0.08);
      ctx.moveTo(size * 0.5, vy);
      ctx.quadraticCurveTo(size * 0.5 + span * 0.5, vy - size * 0.04, size * 0.5 + span, vy - size * 0.08);
      ctx.stroke();
    }
  };
  paintVeins(actx, 'rgba(182, 214, 128, 0.78)', 'rgba(148, 190, 102, 0.48)');
  paintVeins(uctx, 'rgba(220, 238, 180, 0.85)', 'rgba(188, 214, 146, 0.55)');
  paintVeins(bctx, '#ECECEC', '#C6C6C6');

  const aImg = actx.getImageData(0, 0, size, size);
  const uImg = uctx.getImageData(0, 0, size, size);
  const mImg = mctx.getImageData(0, 0, size, size);
  for (let i = 0; i < aImg.data.length; i += 4) {
    aImg.data[i + 3] = mImg.data[i + 3];
    uImg.data[i + 3] = mImg.data[i + 3];
  }
  actx.putImageData(aImg, 0, 0);
  uctx.putImageData(uImg, 0, 0);

  return {
    map: finishTex(new THREE.CanvasTexture(ac), true, 8),
    undersideMap: finishTex(new THREE.CanvasTexture(uc), true, 8),
    bumpMap: finishTex(new THREE.CanvasTexture(bc), false, 8),
    dispose: function () {
      this.map.dispose();
      this.undersideMap.dispose();
      this.bumpMap.dispose();
    },
  };
}

/** Reflective wet juice puddle decal with subtle darker dried sugar-amber rim on table oak. */
export function createJuicePuddleTexture(size: number = 256): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;
  const baseR = size * 0.36;

  // Build organic multi-lobe puddle silhouette
  ctx.save();
  ctx.beginPath();
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const lobe = 1 + 0.14 * Math.sin(a * 3 + 0.6) + 0.08 * Math.cos(a * 5 - 1.1);
    const r = baseR * lobe;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(cx, cy, baseR * 0.12, cx, cy, baseR * 1.18);
  grad.addColorStop(0.0, 'rgba(232, 135, 32, 0.44)');
  grad.addColorStop(0.68, 'rgba(218, 118, 20, 0.36)');
  // Slight dried tacky rim before feathering out
  grad.addColorStop(0.88, 'rgba(176, 84, 12, 0.52)');
  grad.addColorStop(1.0, 'rgba(176, 84, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  return finishTex(new THREE.CanvasTexture(c), true, 8, false);
}

export function createJuiceSplashSheetTex(size: number = 256): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const bottom = size * 0.90;

  const bodyGrad = ctx.createLinearGradient(0, bottom, 0, size * 0.08);
  bodyGrad.addColorStop(0.0, 'rgba(220, 108, 12, 0.0)');
  bodyGrad.addColorStop(0.22, 'rgba(244, 144, 24, 0.74)');
  bodyGrad.addColorStop(0.62, 'rgba(232, 122, 18, 0.56)');
  bodyGrad.addColorStop(1.0, 'rgba(216, 94, 10, 0.0)');
  ctx.fillStyle = bodyGrad;

  // Slender feathered liquid splash tendrils that pinch at both ends (zero capsule bottom edge)
  ctx.beginPath();
  ctx.moveTo(size * 0.43, bottom);
  ctx.bezierCurveTo(size * 0.30, size * 0.64, size * 0.27, size * 0.32, size * 0.34, size * 0.14);
  ctx.quadraticCurveTo(size * 0.41, size * 0.44, size * 0.46, size * 0.56);
  ctx.quadraticCurveTo(size * 0.49, size * 0.24, size * 0.51, size * 0.06);
  ctx.quadraticCurveTo(size * 0.55, size * 0.28, size * 0.57, size * 0.52);
  ctx.quadraticCurveTo(size * 0.63, size * 0.30, size * 0.70, size * 0.16);
  ctx.bezierCurveTo(size * 0.75, size * 0.38, size * 0.70, size * 0.66, size * 0.57, bottom);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 44; i++) {
    const px = size * (0.20 + hash2d(i, 3.1) * 0.60);
    const py = size * (0.06 + hash2d(i, 7.9) * 0.68);
    const rad = 1.1 + hash2d(i, 2.4) * 3.1;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 130, 0.86)' : 'rgba(244, 138, 28, 0.80)';
    ctx.beginPath();
    ctx.ellipse(px, py, rad * 0.7, rad * 1.25, (hash2d(i, 9.1) - 0.5) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  return finishTex(new THREE.CanvasTexture(c), true, 4);
}

export function createOrchardShadowMap(size: number = 256): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  const r = size * 0.5;
  const g = ctx.createRadialGradient(r, r, r * 0.06, r, r, r * 0.96);
  g.addColorStop(0, 'rgba(14, 8, 4, 0.92)');
  g.addColorStop(0.32, 'rgba(14, 8, 4, 0.62)');
  g.addColorStop(0.64, 'rgba(14, 8, 4, 0.22)');
  g.addColorStop(1, 'rgba(14, 8, 4, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return finishTex(new THREE.CanvasTexture(c), true, 2);
}
