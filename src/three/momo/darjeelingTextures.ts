import * as THREE from 'three';
import { momoFbm2, momoMulberry32 } from './momoPiece';

export interface DarjeelingTexturePack {
  boardMap: THREE.CanvasTexture;
  boardNormalMap: THREE.CanvasTexture;
  boardRoughnessMap: THREE.CanvasTexture;
  bowlMap: THREE.CanvasTexture;
  bowlNormalMap: THREE.CanvasTexture;
  sauceMap: THREE.CanvasTexture;
  sauceNormalMap: THREE.CanvasTexture;
  sauceRoughnessMap: THREE.CanvasTexture;
  lettuceMap: THREE.CanvasTexture;
  lettuceNormalMap: THREE.CanvasTexture;
  lettuceAlphaMap: THREE.CanvasTexture;
  onionMap: THREE.CanvasTexture;
  onionNormalMap: THREE.CanvasTexture;
  plankTableMap: THREE.CanvasTexture;
  plankTableNormalMap: THREE.CanvasTexture;
  plankTableRoughnessMap: THREE.CanvasTexture;
  doughSearedMap: THREE.CanvasTexture;
  doughSearedNormalMap: THREE.CanvasTexture;
  doughSearedRoughnessMap: THREE.CanvasTexture;
  doughSteamedMap: THREE.CanvasTexture;
  doughSteamedNormalMap: THREE.CanvasTexture;
  doughSteamedRoughnessMap: THREE.CanvasTexture;
  glazeMap: THREE.CanvasTexture;
  glazeNormalMap: THREE.CanvasTexture;
  glazeRoughnessMap: THREE.CanvasTexture;
  glazeAlphaMap: THREE.CanvasTexture;
  tightShadowTex: THREE.CanvasTexture;
  wideShadowTex: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  aniso: number,
  colorSpace: THREE.ColorSpace,
  repeatX: number = 1,
  repeatY: number = 1,
  wrap: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

function heightFieldToNormalCanvas(
  heights: Float32Array,
  w: number,
  h: number,
  strength: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (heights[y * w + xp] - heights[y * w + xm]) * strength;
      const dy = (heights[yp * w + x] - heights[ym * w + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * w + x) * 4;
      d[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function createSoftDiscCanvas(innerCss: string, outerCss: string, size: number = 128): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 2, size * 0.5, size * 0.5, size * 0.48);
  g.addColorStop(0, innerCss);
  g.addColorStop(0.52, outerCss);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/**
 * Generates all procedural <=1024px (desktop) / <=512px (compact) textures for the
 * Darjeeling Panfried & Steamed momo walnut-board scenes.
 */
export function createDarjeelingTexturePack(
  maxAniso: number,
  compact: boolean
): DarjeelingTexturePack {
  const aniso = compact ? Math.min(4, maxAniso) : Math.min(16, maxAniso);
  const hiSize = compact ? 512 : 1024;
  const midSize = compact ? 256 : 512;

  // 1. Oiled Walnut Paddle Board (#8b5a3c -> #a06a45, straight longitudinal grain, tiny dark handle scorch)
  const boardC = document.createElement('canvas');
  boardC.width = hiSize;
  boardC.height = hiSize;
  const bCtx = boardC.getContext('2d')!;
  const bImg = bCtx.createImageData(hiSize, hiSize);
  const bR = document.createElement('canvas');
  bR.width = hiSize;
  bR.height = hiSize;
  const bRCtx = bR.getContext('2d')!;
  const bRImg = bRCtx.createImageData(hiSize, hiSize);
  const bH = new Float32Array(hiSize * hiSize);

  for (let y = 0; y < hiSize; y++) {
    const v = y / hiSize;
    for (let x = 0; x < hiSize; x++) {
      const u = x / hiSize;
      const idx = y * hiSize + x;
      const warp = momoFbm2(u * 3.2, v * 4.5, 301) * 0.06;
      const fiber = Math.sin((v + warp) * 76.0 + momoFbm2(u * 6.0, v * 28.0, 311) * 2.2) * 0.5 + 0.5;
      const cathedral = Math.sin((v + warp * 1.8) * 18.0 + u * 2.2) * 0.5 + 0.5;
      const pore = Math.max(0, momoFbm2(u * 26.0, v * 84.0, 331)) * 0.6;
      const microWear = momoFbm2(u * 14.0, v * 14.0, 349) * 0.5 + 0.5;

      // Subtle small dark toasted scorch / branding near left handle zone (u < 0.24)
      const scorchDist = Math.hypot((u - 0.14) * 2.2, (v - 0.5) * 3.4);
      const scorch = Math.exp(-Math.pow(scorchDist / 0.36, 2)) * 0.32;

      const mixTone = Math.max(0, Math.min(1, fiber * 0.48 + cathedral * 0.34 + microWear * 0.18));
      let r = 132 + mixTone * 32 - pore * 22;
      let g = 84 + mixTone * 24 - pore * 16;
      let b = 56 + mixTone * 16 - pore * 11;
      r *= 1 - scorch * 0.45;
      g *= 1 - scorch * 0.52;
      b *= 1 - scorch * 0.55;

      // Oiled center knife marks / damp sheen spot
      const oilPatch = Math.max(0, momoFbm2(u * 4.5 + 2.1, v * 4.5 - 1.3, 367)) * 0.18;
      const rough = Math.round(Math.max(92, Math.min(176, (0.50 + pore * 0.16 - oilPatch) * 255)));

      const p4 = idx * 4;
      bImg.data[p4] = Math.round(Math.max(12, Math.min(245, r)));
      bImg.data[p4 + 1] = Math.round(Math.max(8, Math.min(240, g)));
      bImg.data[p4 + 2] = Math.round(Math.max(6, Math.min(235, b)));
      bImg.data[p4 + 3] = 255;

      bRImg.data[p4] = rough;
      bRImg.data[p4 + 1] = rough;
      bRImg.data[p4 + 2] = rough;
      bRImg.data[p4 + 3] = 255;

      bH[idx] = fiber * 0.45 - pore * 0.55 + cathedral * 0.18;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  bRCtx.putImageData(bRImg, 0, 0);
  const boardMap = finalizeTexture(boardC, aniso, THREE.SRGBColorSpace, 1, 1, THREE.ClampToEdgeWrapping);
  const boardNormalMap = finalizeTexture(
    heightFieldToNormalCanvas(bH, hiSize, hiSize, 1.85),
    aniso,
    THREE.NoColorSpace,
    1,
    1,
    THREE.ClampToEdgeWrapping
  );
  const boardRoughnessMap = finalizeTexture(bR, aniso, THREE.NoColorSpace, 1, 1, THREE.ClampToEdgeWrapping);

  // 2. Turned Dark Wood Bowl (#4a2c1a concentric lathe rings)
  const bowlC = document.createElement('canvas');
  bowlC.width = midSize;
  bowlC.height = midSize;
  const bwCtx = bowlC.getContext('2d')!;
  const bwImg = bwCtx.createImageData(midSize, midSize);
  const bwH = new Float32Array(midSize * midSize);
  for (let y = 0; y < midSize; y++) {
    const v = y / midSize;
    for (let x = 0; x < midSize; x++) {
      const u = x / midSize;
      const idx = y * midSize + x;
      const ring = Math.sin(v * 82.0 + momoFbm2(u * 4.0, v * 12.0, 409) * 1.4) * 0.5 + 0.5;
      const grain = momoFbm2(u * 16.0, v * 42.0, 419) * 0.5 + 0.5;
      const r = 64 + ring * 18 + grain * 12;
      const g = 38 + ring * 11 + grain * 8;
      const b = 22 + ring * 7 + grain * 5;
      const p4 = idx * 4;
      bwImg.data[p4] = Math.round(r);
      bwImg.data[p4 + 1] = Math.round(g);
      bwImg.data[p4 + 2] = Math.round(b);
      bwImg.data[p4 + 3] = 255;
      bwH[idx] = ring * 0.55 + grain * 0.45;
    }
  }
  bwCtx.putImageData(bwImg, 0, 0);
  const bowlMap = finalizeTexture(bowlC, aniso, THREE.SRGBColorSpace);
  const bowlNormalMap = finalizeTexture(heightFieldToNormalCanvas(bwH, midSize, midSize, 1.35), aniso, THREE.NoColorSpace);

  // 3. Chunky Tomato-Chilli Dip (#d9361a -> #e85a1a w/ crushed seeds & pulp texture)
  const sauceC = document.createElement('canvas');
  sauceC.width = midSize;
  sauceC.height = midSize;
  const sCtx = sauceC.getContext('2d')!;
  const sImg = sCtx.createImageData(midSize, midSize);
  const sR = document.createElement('canvas');
  sR.width = midSize;
  sR.height = midSize;
  const sRCtx = sR.getContext('2d')!;
  const sRImg = sRCtx.createImageData(midSize, midSize);
  const sH = new Float32Array(midSize * midSize);
  const seedRng = momoMulberry32(523);
  const seeds = Array.from({ length: 46 }, () => ({
    u: seedRng(),
    v: seedRng(),
    r: 0.012 + seedRng() * 0.014,
    isSeed: seedRng() > 0.65,
  }));

  for (let y = 0; y < midSize; y++) {
    const v = y / midSize;
    for (let x = 0; x < midSize; x++) {
      const u = x / midSize;
      const idx = y * midSize + x;
      const pulp = momoFbm2(u * 14.0, v * 14.0, 541) * 0.5 + 0.5;
      const swirl = momoFbm2(u * 6.5, v * 6.5, 557) * 0.5 + 0.5;
      let r = 196 + pulp * 42;
      let g = 46 + swirl * 44;
      let b = 20 + swirl * 14;
      let hVal = pulp * 0.72 + swirl * 0.28;
      let rough = 0.22 - pulp * 0.09;

      for (let k = 0; k < seeds.length; k++) {
        const sd = seeds[k];
        const d = Math.hypot(u - sd.u, v - sd.v);
        if (d < sd.r) {
          const w = 1 - d / sd.r;
          if (sd.isSeed) {
            r = r * (1 - w * 0.4) + 238 * (w * 0.4);
            g = g * (1 - w * 0.4) + 178 * (w * 0.4);
            b = b * (1 - w * 0.4) + 74 * (w * 0.4);
          } else {
            r *= 1 - w * 0.35;
            g *= 1 - w * 0.45;
          }
          hVal += w * 0.38;
        }
      }
      const p4 = idx * 4;
      sImg.data[p4] = Math.round(Math.min(250, r));
      sImg.data[p4 + 1] = Math.round(Math.min(220, g));
      sImg.data[p4 + 2] = Math.round(Math.min(180, b));
      sImg.data[p4 + 3] = 255;
      const rByte = Math.round(Math.max(28, Math.min(96, rough * 255)));
      sRImg.data[p4] = rByte;
      sRImg.data[p4 + 1] = rByte;
      sRImg.data[p4 + 2] = rByte;
      sRImg.data[p4 + 3] = 255;
      sH[idx] = hVal;
    }
  }
  sCtx.putImageData(sImg, 0, 0);
  sRCtx.putImageData(sRImg, 0, 0);
  const sauceMap = finalizeTexture(sauceC, aniso, THREE.SRGBColorSpace);
  const sauceNormalMap = finalizeTexture(heightFieldToNormalCanvas(sH, midSize, midSize, 2.4), aniso, THREE.NoColorSpace);
  const sauceRoughnessMap = finalizeTexture(sR, aniso, THREE.NoColorSpace);

  // 4. Ruffled Lettuce Leaf (#8fc24a body -> #c8e08a crisp pale veins & frilly margins)
  const letC = document.createElement('canvas');
  letC.width = midSize;
  letC.height = midSize;
  const lCtx = letC.getContext('2d')!;
  const lImg = lCtx.createImageData(midSize, midSize);
  const letA = document.createElement('canvas');
  letA.width = midSize;
  letA.height = midSize;
  const laCtx = letA.getContext('2d')!;
  const laImg = laCtx.createImageData(midSize, midSize);
  const lH = new Float32Array(midSize * midSize);

  for (let y = 0; y < midSize; y++) {
    const v = y / midSize; // 0 = base stem, 1 = frilly outer margin
    for (let x = 0; x < midSize; x++) {
      const u = x / midSize;
      const idx = y * midSize + x;
      const cx = u - 0.5;
      const cy = v - 0.46;
      const ang = Math.atan2(cy, cx);
      const rad = Math.hypot(cx * 1.12, cy * 0.96);
      const frill =
        Math.sin(ang * 13.0 + 0.4) * 0.038 +
        Math.cos(ang * 23.0 - 0.9) * 0.024 +
        momoFbm2(u * 12.0, v * 12.0, 613) * 0.026;
      const edgeLimit = 0.40 + frill * (0.35 + 0.65 * v);
      const alpha = rad <= edgeLimit ? 255 : Math.max(0, Math.round((1 - (rad - edgeLimit) / 0.03) * 255));

      // Main center rib + diagonal secondary veins
      const midRib = Math.exp(-Math.pow(cx / (0.045 - v * 0.024), 2)) * (1 - Math.max(0, v - 0.85) * 4.5);
      const veinDist = Math.abs(Math.sin((v - Math.abs(cx) * 0.85) * 24.0));
      const sideVein = Math.exp(-Math.pow(veinDist / 0.14, 2)) * Math.max(0, 1 - Math.abs(cx) * 2.1);
      const vein = Math.max(midRib, sideVein * 0.55);
      const bladeTex = momoFbm2(u * 18.0, v * 18.0, 631) * 0.5 + 0.5;

      const edgePale = Math.max(0, Math.min(1, (rad / Math.max(0.1, edgeLimit) - 0.48) * 1.7));
      const paleMix = Math.max(vein * 0.82, edgePale * 0.58);
      const r = 114 + paleMix * 84 + bladeTex * 18;
      const g = 178 + paleMix * 46 + bladeTex * 16;
      const b = 56 + paleMix * 74 + bladeTex * 10;

      const p4 = idx * 4;
      lImg.data[p4] = Math.round(Math.min(242, r));
      lImg.data[p4 + 1] = Math.round(Math.min(242, g));
      lImg.data[p4 + 2] = Math.round(Math.min(210, b));
      lImg.data[p4 + 3] = 255;

      laImg.data[p4] = alpha;
      laImg.data[p4 + 1] = alpha;
      laImg.data[p4 + 2] = alpha;
      laImg.data[p4 + 3] = 255;

      lH[idx] = vein * 0.72 + Math.sin(u * 42 + v * 18) * 0.14 + bladeTex * 0.18;
    }
  }
  lCtx.putImageData(lImg, 0, 0);
  laCtx.putImageData(laImg, 0, 0);
  const lettuceMap = finalizeTexture(letC, aniso, THREE.SRGBColorSpace, 1, 1, THREE.ClampToEdgeWrapping);
  const lettuceNormalMap = finalizeTexture(
    heightFieldToNormalCanvas(lH, midSize, midSize, 1.9),
    aniso,
    THREE.NoColorSpace,
    1,
    1,
    THREE.ClampToEdgeWrapping
  );
  const lettuceAlphaMap = finalizeTexture(letA, aniso, THREE.NoColorSpace, 1, 1, THREE.ClampToEdgeWrapping);

  // 5. Long Spring Onion Stalks (smooth white root base -> #6ab23a crisp longitudinal fibers)
  const onC = document.createElement('canvas');
  onC.width = midSize;
  onC.height = midSize;
  const oCtx = onC.getContext('2d')!;
  const oImg = oCtx.createImageData(midSize, midSize);
  const oH = new Float32Array(midSize * midSize);
  for (let y = 0; y < midSize; y++) {
    const v = y / midSize;
    for (let x = 0; x < midSize; x++) {
      const u = x / midSize; // u runs along stalk length (0 = white bulb, 1 = green tip)
      const idx = y * midSize + x;
      const fiber = Math.sin(v * 92.0 + momoFbm2(u * 5.0, v * 18.0, 701) * 1.4) * 0.5 + 0.5;
      const whiteToGreen = Math.max(0, Math.min(1, (u - 0.14) / 0.28));
      const smooth = whiteToGreen * whiteToGreen * (3 - 2 * whiteToGreen);
      const r = 244 * (1 - smooth) + (96 + fiber * 22) * smooth;
      const g = 239 * (1 - smooth) + (170 + fiber * 26) * smooth;
      const b = 224 * (1 - smooth) + (54 + fiber * 16) * smooth;
      const p4 = idx * 4;
      oImg.data[p4] = Math.round(r);
      oImg.data[p4 + 1] = Math.round(g);
      oImg.data[p4 + 2] = Math.round(b);
      oImg.data[p4 + 3] = 255;
      oH[idx] = fiber * 0.85;
    }
  }
  oCtx.putImageData(oImg, 0, 0);
  const onionMap = finalizeTexture(onC, aniso, THREE.SRGBColorSpace, 1, 1, THREE.ClampToEdgeWrapping);
  const onionNormalMap = finalizeTexture(
    heightFieldToNormalCanvas(oH, midSize, midSize, 1.35),
    aniso,
    THREE.NoColorSpace,
    1,
    1,
    THREE.ClampToEdgeWrapping
  );

  // 6. Dark Painted Wood Plank Tabletop (#111214 w/ subtle warm-brown wear #1a1512, 4 planks/tile)
  const ptC = document.createElement('canvas');
  ptC.width = hiSize;
  ptC.height = hiSize;
  const ptCtx = ptC.getContext('2d')!;
  const ptImg = ptCtx.createImageData(hiSize, hiSize);
  const ptR = document.createElement('canvas');
  ptR.width = hiSize;
  ptR.height = hiSize;
  const ptRCtx = ptR.getContext('2d')!;
  const ptRImg = ptRCtx.createImageData(hiSize, hiSize);
  const ptH = new Float32Array(hiSize * hiSize);

  const scratchRng = momoMulberry32(811);
  const scratches = Array.from({ length: 24 }, () => ({
    x0: scratchRng(),
    y0: scratchRng(),
    dx: (scratchRng() - 0.5) * 0.25,
    dy: (scratchRng() - 0.5) * 0.06,
  }));

  for (let y = 0; y < hiSize; y++) {
    const v = y / hiSize;
    const plankPhase = (v * 4) % 1;
    const plankIdx = Math.floor(v * 4);
    const plankDistEdge = Math.min(plankPhase, 1 - plankPhase);
    const seamMask = plankDistEdge < 0.022 ? 1 - plankDistEdge / 0.022 : 0;

    for (let x = 0; x < hiSize; x++) {
      const u = x / hiSize;
      const idx = y * hiSize + x;
      const uShifted = (u + plankIdx * 0.37) % 1;
      const warp = momoFbm2(uShifted * 4.2, plankPhase * 3.5, 821 + plankIdx * 17) * 0.08;
      const woodGrain = Math.sin((plankPhase + warp) * 52.0) * 0.5 + 0.5;
      const brushWear = momoFbm2(uShifted * 14.0, v * 28.0, 839 + plankIdx * 23) * 0.5 + 0.5;
      const warmSpot = Math.max(0, momoFbm2(uShifted * 3.4, v * 6.0, 853)) * 0.72;

      // Dark painted charcoal #111214 blending subtly into worn dark brown #1a1512
      let r = 16 + warmSpot * 11 + woodGrain * 4 + brushWear * 3;
      let g = 17 + warmSpot * 6 + woodGrain * 3.5 + brushWear * 2.5;
      let b = 19 + warmSpot * 2 + woodGrain * 3 + brushWear * 2.2;

      r *= 1 - seamMask * 0.65;
      g *= 1 - seamMask * 0.65;
      b *= 1 - seamMask * 0.65;

      const rough = Math.round(
        Math.max(138, Math.min(225, (0.70 + (1 - brushWear) * 0.08 + seamMask * 0.14) * 255))
      );
      const p4 = idx * 4;
      ptImg.data[p4] = Math.round(r);
      ptImg.data[p4 + 1] = Math.round(g);
      ptImg.data[p4 + 2] = Math.round(b);
      ptImg.data[p4 + 3] = 255;
      ptRImg.data[p4] = rough;
      ptRImg.data[p4 + 1] = rough;
      ptRImg.data[p4 + 2] = rough;
      ptRImg.data[p4 + 3] = 255;
      ptH[idx] = woodGrain * 0.38 - seamMask * 1.35 + brushWear * 0.15;
    }
  }
  // Faint pale micro-scratches across planks
  for (const sc of scratches) {
    const steps = 40;
    for (let s = 0; s <= steps; s++) {
      const fx = ((sc.x0 + sc.dx * (s / steps)) % 1 + 1) % 1;
      const fy = ((sc.y0 + sc.dy * (s / steps)) % 1 + 1) % 1;
      const px = Math.floor(fx * (hiSize - 1));
      const py = Math.floor(fy * (hiSize - 1));
      const p4 = (py * hiSize + px) * 4;
      ptImg.data[p4] = Math.min(54, ptImg.data[p4] + 10);
      ptImg.data[p4 + 1] = Math.min(50, ptImg.data[p4 + 1] + 9);
      ptImg.data[p4 + 2] = Math.min(46, ptImg.data[p4 + 2] + 8);
      ptH[py * hiSize + px] -= 0.18;
    }
  }
  ptCtx.putImageData(ptImg, 0, 0);
  ptRCtx.putImageData(ptRImg, 0, 0);
  // Tabletop plane is 20 × 15 units; repeatY = 15 / (1.80 * 4) = 2.0833 -> exact 1.80-unit plank width
  const plankRepX = 2.4;
  const plankRepY = 15 / (1.8 * 4);
  const plankTableMap = finalizeTexture(ptC, aniso, THREE.SRGBColorSpace, plankRepX, plankRepY);
  const plankTableNormalMap = finalizeTexture(
    heightFieldToNormalCanvas(ptH, hiSize, hiSize, 1.45),
    aniso,
    THREE.NoColorSpace,
    plankRepX,
    plankRepY
  );
  const plankTableRoughnessMap = finalizeTexture(ptR, aniso, THREE.NoColorSpace, plankRepX, plankRepY);

  // 7. Seared & Steamed Dough + Wet Glaze Detail Maps
  const dSearedC = document.createElement('canvas');
  dSearedC.width = midSize;
  dSearedC.height = midSize;
  const dsCtx = dSearedC.getContext('2d')!;
  const dsImg = dsCtx.createImageData(midSize, midSize);
  const dsR = document.createElement('canvas');
  dsR.width = midSize;
  dsR.height = midSize;
  const dsRCtx = dsR.getContext('2d')!;
  const dsRImg = dsRCtx.createImageData(midSize, midSize);
  const dsH = new Float32Array(midSize * midSize);

  const dSteamC = document.createElement('canvas');
  dSteamC.width = midSize;
  dSteamC.height = midSize;
  const dtCtx = dSteamC.getContext('2d')!;
  const dtImg = dtCtx.createImageData(midSize, midSize);
  const dtR = document.createElement('canvas');
  dtR.width = midSize;
  dtR.height = midSize;
  const dtRCtx = dtR.getContext('2d')!;
  const dtRImg = dtRCtx.createImageData(midSize, midSize);
  const dtH = new Float32Array(midSize * midSize);

  const glzC = document.createElement('canvas');
  glzC.width = midSize;
  glzC.height = midSize;
  const gCtx = glzC.getContext('2d')!;
  const gImg = gCtx.createImageData(midSize, midSize);
  const glzR = document.createElement('canvas');
  glzR.width = midSize;
  glzR.height = midSize;
  const gRCtx = glzR.getContext('2d')!;
  const gRImg = gRCtx.createImageData(midSize, midSize);
  const glzA = document.createElement('canvas');
  glzA.width = midSize;
  glzA.height = midSize;
  const gACtx = glzA.getContext('2d')!;
  const gAImg = gACtx.createImageData(midSize, midSize);
  const gH = new Float32Array(midSize * midSize);

  for (let y = 0; y < midSize; y++) {
    const v = y / midSize;
    for (let x = 0; x < midSize; x++) {
      const u = x / midSize;
      const idx = y * midSize + x;
      const p4 = idx * 4;

      // Seared dough micro-blisters & flour tooth
      const blister = momoFbm2(u * 22.0, v * 22.0, 907) * 0.5 + 0.5;
      const grain = momoFbm2(u * 48.0, v * 48.0, 911) * 0.5 + 0.5;
      const dsShade = Math.round(230 + blister * 22 - grain * 12);
      dsImg.data[p4] = dsShade;
      dsImg.data[p4 + 1] = Math.round(dsShade * 0.97);
      dsImg.data[p4 + 2] = Math.round(dsShade * 0.93);
      dsImg.data[p4 + 3] = 255;
      const dsRough = Math.round((0.46 + (1 - blister) * 0.24) * 255);
      dsRImg.data[p4] = dsRough;
      dsRImg.data[p4 + 1] = dsRough;
      dsRImg.data[p4 + 2] = dsRough;
      dsRImg.data[p4 + 3] = 255;
      dsH[idx] = blister * 0.65 + grain * 0.35;

      // Steamed silky dough + patchy moisture sheen (roughness 0.35..0.52)
      const silk = momoFbm2(u * 14.0, v * 14.0, 929) * 0.5 + 0.5;
      const damp = Math.max(0, momoFbm2(u * 5.4 + 1.2, v * 5.4 - 0.8, 941));
      const dtShade = Math.round(244 + silk * 10);
      dtImg.data[p4] = dtShade;
      dtImg.data[p4 + 1] = Math.round(dtShade * 0.99);
      dtImg.data[p4 + 2] = Math.round(dtShade * 0.97);
      dtImg.data[p4 + 3] = 255;
      const dtRough = Math.round(Math.max(89, Math.min(136, (0.50 - damp * 0.16) * 255)));
      dtRImg.data[p4] = dtRough;
      dtRImg.data[p4 + 1] = dtRough;
      dtRImg.data[p4 + 2] = dtRough;
      dtRImg.data[p4 + 3] = 255;
      dtH[idx] = silk * 0.35 + grain * 0.15;

      // Glossy red oil glaze coat (#d2380f -> #e85a1a) w/ organic patchy breakup
      const glzFlow = momoFbm2(u * 8.5, v * 11.5, 953) * 0.5 + 0.5;
      const glzSpeck = momoFbm2(u * 28.0, v * 28.0, 967) * 0.5 + 0.5;
      const gr = Math.round(224 + glzFlow * 26);
      const gg = Math.round(205 + glzFlow * 34);
      const gb = Math.round(196 + glzFlow * 28);
      gImg.data[p4] = gr;
      gImg.data[p4 + 1] = gg;
      gImg.data[p4 + 2] = gb;
      gImg.data[p4 + 3] = 255;
      const gRough = Math.round((0.18 + glzSpeck * 0.16) * 255);
      gRImg.data[p4] = gRough;
      gRImg.data[p4 + 1] = gRough;
      gRImg.data[p4 + 2] = gRough;
      gRImg.data[p4 + 3] = 255;
      // Patchy coat so golden seared pleats peek cleanly through liquid glaze!
      const coat = Math.max(0, Math.min(1, (glzFlow * 0.8 + glzSpeck * 0.25 - 0.16) / 0.55));
      const gAlpha = Math.round(coat * 255);
      gAImg.data[p4] = gAlpha;
      gAImg.data[p4 + 1] = gAlpha;
      gAImg.data[p4 + 2] = gAlpha;
      gAImg.data[p4 + 3] = 255;
      gH[idx] = glzFlow * 0.55 + glzSpeck * 0.45;
    }
  }
  dsCtx.putImageData(dsImg, 0, 0);
  dsRCtx.putImageData(dsRImg, 0, 0);
  dtCtx.putImageData(dtImg, 0, 0);
  dtRCtx.putImageData(dtRImg, 0, 0);
  gCtx.putImageData(gImg, 0, 0);
  gRCtx.putImageData(gRImg, 0, 0);
  gACtx.putImageData(gAImg, 0, 0);

  const doughSearedMap = finalizeTexture(dSearedC, aniso, THREE.SRGBColorSpace);
  const doughSearedNormalMap = finalizeTexture(
    heightFieldToNormalCanvas(dsH, midSize, midSize, 1.15),
    aniso,
    THREE.NoColorSpace
  );
  const doughSearedRoughnessMap = finalizeTexture(dsR, aniso, THREE.NoColorSpace);

  const doughSteamedMap = finalizeTexture(dSteamC, aniso, THREE.SRGBColorSpace);
  const doughSteamedNormalMap = finalizeTexture(
    heightFieldToNormalCanvas(dtH, midSize, midSize, 0.55),
    aniso,
    THREE.NoColorSpace
  );
  const doughSteamedRoughnessMap = finalizeTexture(dtR, aniso, THREE.NoColorSpace);

  const glazeMap = finalizeTexture(glzC, aniso, THREE.SRGBColorSpace);
  const glazeNormalMap = finalizeTexture(
    heightFieldToNormalCanvas(gH, midSize, midSize, 1.4),
    aniso,
    THREE.NoColorSpace
  );
  const glazeRoughnessMap = finalizeTexture(glzR, aniso, THREE.NoColorSpace);
  const glazeAlphaMap = finalizeTexture(glzA, aniso, THREE.NoColorSpace);

  const tightShadowTex = finalizeTexture(
    createSoftDiscCanvas('rgba(5,4,4,0.92)', 'rgba(5,4,4,0.34)'),
    1,
    THREE.SRGBColorSpace,
    1,
    1,
    THREE.ClampToEdgeWrapping
  );
  const wideShadowTex = finalizeTexture(
    createSoftDiscCanvas('rgba(5,4,4,0.58)', 'rgba(5,4,4,0.0)'),
    1,
    THREE.SRGBColorSpace,
    1,
    1,
    THREE.ClampToEdgeWrapping
  );

  const all: THREE.Texture[] = [
    boardMap,
    boardNormalMap,
    boardRoughnessMap,
    bowlMap,
    bowlNormalMap,
    sauceMap,
    sauceNormalMap,
    sauceRoughnessMap,
    lettuceMap,
    lettuceNormalMap,
    lettuceAlphaMap,
    onionMap,
    onionNormalMap,
    plankTableMap,
    plankTableNormalMap,
    plankTableRoughnessMap,
    doughSearedMap,
    doughSearedNormalMap,
    doughSearedRoughnessMap,
    doughSteamedMap,
    doughSteamedNormalMap,
    doughSteamedRoughnessMap,
    glazeMap,
    glazeNormalMap,
    glazeRoughnessMap,
    glazeAlphaMap,
    tightShadowTex,
    wideShadowTex,
  ];

  return {
    boardMap,
    boardNormalMap,
    boardRoughnessMap,
    bowlMap,
    bowlNormalMap,
    sauceMap,
    sauceNormalMap,
    sauceRoughnessMap,
    lettuceMap,
    lettuceNormalMap,
    lettuceAlphaMap,
    onionMap,
    onionNormalMap,
    plankTableMap,
    plankTableNormalMap,
    plankTableRoughnessMap,
    doughSearedMap,
    doughSearedNormalMap,
    doughSearedRoughnessMap,
    doughSteamedMap,
    doughSteamedNormalMap,
    doughSteamedRoughnessMap,
    glazeMap,
    glazeNormalMap,
    glazeRoughnessMap,
    glazeAlphaMap,
    tightShadowTex,
    wideShadowTex,
    dispose: () => {
      for (let i = 0; i < all.length; i++) {
        all[i].dispose();
      }
    },
  };
}
