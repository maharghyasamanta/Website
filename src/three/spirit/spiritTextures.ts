import * as THREE from 'three';
import { SPIRIT_OPTIONS, SPIRIT_ORDER, type SpiritId } from '../../data/spiritConfig';

export interface SpiritTexturePack {
  labelMaps: Record<SpiritId, THREE.CanvasTexture>;
  labelNormalMap: THREE.DataTexture;
  labelRoughnessMap: THREE.CanvasTexture;
  condensationNormalMap: THREE.DataTexture;
  condensationRoughnessMap: THREE.CanvasTexture;
  limeSliceMap: THREE.CanvasTexture;
  limeSliceAlphaMap: THREE.CanvasTexture;
  juniperMap: THREE.CanvasTexture;
  walnutMap: THREE.CanvasTexture;
  walnutRoughnessMap: THREE.CanvasTexture;
  wetRingMap: THREE.CanvasTexture;
  bokehBackdropMap: THREE.CanvasTexture;
  iceFrostCoreMap: THREE.CanvasTexture;
  dryLeafMap: THREE.CanvasTexture;
  dispose: () => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function heightGridToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const hL = heights[y * size + xm];
      const hR = heights[y * size + xp];
      const hU = heights[ym * size + x];
      const hD = heights[yp * size + x];
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const nz = 1.0;
      const len = Math.hypot(dx, dy, nz) || 1;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createBottleLabelCanvas(
  spirit: SpiritId,
  size: number,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const spec = SPIRIT_OPTIONS[spirit];
  const rand = mulberry32(4109 + spec.labelWord.charCodeAt(0));

  // Warm cream cotton paper base
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#f6efde');
  bg.addColorStop(0.5, '#efe4cc');
  bg.addColorStop(1, '#e7d9bc');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle delicate cotton paper fibers (soft low-contrast grain so serif label stays crisp)
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 4 + rand() * 14;
    const ang = rand() * Math.PI;
    ctx.strokeStyle =
      rand() > 0.45 ? 'rgba(138, 118, 86, 0.032)' : 'rgba(255, 252, 244, 0.14)';
    ctx.lineWidth = 0.7 + rand() * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Soft edge aging vignette
  const edgeShade = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.22,
    size * 0.5,
    size * 0.5,
    size * 0.72
  );
  edgeShade.addColorStop(0, 'rgba(0,0,0,0)');
  edgeShade.addColorStop(1, 'rgba(92, 68, 38, 0.14)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(0, 0, size, size);

  // Double antique gold foil border
  const padOut = size * 0.07;
  const padIn = size * 0.092;
  ctx.strokeStyle = '#c59b43';
  ctx.lineWidth = Math.max(2, size * 0.008);
  ctx.strokeRect(padOut, padOut, size - padOut * 2, size - padOut * 2);

  ctx.strokeStyle = '#977229';
  ctx.lineWidth = Math.max(1, size * 0.0032);
  ctx.strokeRect(padIn, padIn, size - padIn * 2, size - padIn * 2);

  // Minimal geometric diamond crest at top center (non-brand artisanal mark)
  const cx = size * 0.5;
  ctx.save();
  ctx.translate(cx, size * 0.24);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#b48a34';
  ctx.lineWidth = Math.max(1.4, size * 0.0045);
  const d = size * 0.036;
  ctx.strokeRect(-d, -d, d * 2, d * 2);
  ctx.fillStyle = '#c59b43';
  ctx.fillRect(-d * 0.35, -d * 0.35, d * 0.7, d * 0.7);
  ctx.restore();

  // Horizontal decorative hairlines above & below spirit title
  ctx.strokeStyle = 'rgba(130, 98, 42, 0.52)';
  ctx.lineWidth = Math.max(1, size * 0.0025);
  ctx.beginPath();
  ctx.moveTo(size * 0.2, size * 0.35);
  ctx.lineTo(size * 0.8, size * 0.35);
  ctx.moveTo(size * 0.2, size * 0.64);
  ctx.lineTo(size * 0.8, size * 0.64);
  ctx.stroke();

  // Strictly generic serif spirit word only: RUM, WHISKY, VODKA, or GIN
  ctx.fillStyle = '#1c150f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleFontPx = spec.labelWord === 'WHISKY' ? size * 0.135 : size * 0.155;
  ctx.font = `700 ${Math.round(titleFontPx)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(spec.labelWord, cx, size * 0.495);

  // Subtle gold embossed highlight shadow on serif text
  ctx.fillStyle = 'rgba(197, 155, 67, 0.22)';
  ctx.fillText(spec.labelWord, cx + size * 0.002, size * 0.497);

  // Crisp tasting note / measure caption (no brand / no watermark)
  ctx.fillStyle = '#4e3e2d';
  ctx.font = `600 ${Math.round(size * 0.036)}px Georgia, "Times New Roman", serif`;
  ctx.fillText('60 ML  ·  HAND-POURED MEASURE', cx, size * 0.72);

  ctx.fillStyle = '#735e47';
  ctx.font = `500 ${Math.round(size * 0.029)}px Georgia, "Times New Roman", serif`;
  const sub =
    spirit === 'rum'
      ? 'AGED MOLASSES RESERVE'
      : spirit === 'whisky'
      ? 'SINGLE MALT CHARACTER'
      : spirit === 'vodka'
      ? 'TRIPLE-FILTERED NEAT OR ROCKS'
      : 'BOTANICAL JUNIPER & LIME';
  ctx.fillText(sub, cx, size * 0.79);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createLabelPaperMaps(size: number, maxAniso: number) {
  const heights = new Float32Array(size * size);
  const rand = mulberry32(8317);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const weave =
        Math.sin(x * 0.42) * 0.14 +
        Math.cos(y * 0.39) * 0.14 +
        (rand() - 0.5) * 0.42;
      heights[y * size + x] = weave;
    }
  }
  const labelNormalMap = heightGridToNormalTexture(heights, size, 1.45);
  labelNormalMap.anisotropy = maxAniso;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#d4d4d4'; // ~0.83 matte cotton paper roughness
  rCtx.fillRect(0, 0, size, size);
  const padOut = size * 0.07;
  // Metallic gold foil border is glossier (~0.25 roughness)
  rCtx.strokeStyle = '#404040';
  rCtx.lineWidth = Math.max(2, size * 0.01);
  rCtx.strokeRect(padOut, padOut, size - padOut * 2, size - padOut * 2);

  const labelRoughnessMap = new THREE.CanvasTexture(rCanvas);
  labelRoughnessMap.anisotropy = maxAniso;
  labelRoughnessMap.needsUpdate = true;

  return { labelNormalMap, labelRoughnessMap };
}

function createSpiritCondensationMaps(size: number, maxAniso: number) {
  const heights = new Float32Array(size * size);
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  // Mostly sleek polished crystal glass (low roughness ~0.07) with subtle chilled mist gradient
  const mist = rCtx.createLinearGradient(0, 0, 0, size);
  mist.addColorStop(0, '#121212');
  mist.addColorStop(0.28, '#202020');
  mist.addColorStop(0.76, '#363636');
  mist.addColorStop(1, '#181818');
  rCtx.fillStyle = mist;
  rCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(9903);
  const addBead = (cx: number, cy: number, rx: number, ry: number, heightAmp: number) => {
    const x0 = Math.max(0, Math.floor(cx - rx - 1));
    const x1 = Math.min(size - 1, Math.ceil(cx + rx + 1));
    const y0 = Math.max(0, Math.floor(cy - ry - 1));
    const y1 = Math.min(size - 1, Math.ceil(cy + ry + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1) {
          const dome = Math.sqrt(1 - d2) * heightAmp;
          const idx = y * size + x;
          if (dome > heights[idx]) heights[idx] = dome;
        }
      }
    }
    // Droplet itself is slick smooth water
    rCtx.fillStyle = '#080808';
    rCtx.beginPath();
    rCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    rCtx.fill();
  };

  // Fine condensation mist beads in middle/lower chilled band
  const beadCount = Math.round(size * 1.15);
  for (let i = 0; i < beadCount; i++) {
    const cx = rand() * size;
    const cy = size * (0.24 + rand() * 0.68);
    const r = (size / 512) * (1.1 + rand() * 2.3);
    addBead(cx, cy, r, r * (1.05 + rand() * 0.35), 0.72 + rand() * 0.4);
  }

  // Gravity water drip trails
  for (let t = 0; t < 16; t++) {
    const x = rand() * size;
    const startY = size * (0.32 + rand() * 0.35);
    const len = size * (0.14 + rand() * 0.28);
    const steps = 12;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const y = Math.min(size - 3, startY + f * len);
      const r = (size / 512) * (1.1 + f * 1.7);
      addBead(x + Math.sin(f * 3.1 + t) * 1.8, y, r, r * 1.35, 0.55 + f * 0.55);
    }
  }

  const condensationNormalMap = heightGridToNormalTexture(heights, size, 2.2);
  condensationNormalMap.anisotropy = maxAniso;

  const condensationRoughnessMap = new THREE.CanvasTexture(rCanvas);
  condensationRoughnessMap.wrapS = THREE.RepeatWrapping;
  condensationRoughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  condensationRoughnessMap.anisotropy = maxAniso;
  condensationRoughnessMap.needsUpdate = true;

  return { condensationNormalMap, condensationRoughnessMap };
}

function createLimeWheelMaps(size: number, maxAniso: number) {
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const R = size * 0.47;

  ctx.fillStyle = '#2b6b1c';
  ctx.fillRect(0, 0, size, size);

  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  aCtx.fillStyle = '#ffffff';
  aCtx.beginPath();
  aCtx.arc(cx, cy, R, 0, Math.PI * 2);
  aCtx.fill();

  // Outer emerald rind
  ctx.fillStyle = '#2a6f1b';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();

  // Cream pith ring
  ctx.fillStyle = '#ebf0d6';
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.9, 0, Math.PI * 2);
  ctx.fill();

  // 10 translucent radial citrus segments
  const segCount = 10;
  for (let i = 0; i < segCount; i++) {
    const a0 = (i / segCount) * Math.PI * 2 + 0.045;
    const a1 = ((i + 1) / segCount) * Math.PI * 2 - 0.045;
    const grad = ctx.createRadialGradient(cx, cy, R * 0.08, cx, cy, R * 0.84);
    grad.addColorStop(0, '#c6e86b');
    grad.addColorStop(0.55, '#92cb3e');
    grad.addColorStop(1, '#589c22');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos((a0 + a1) * 0.5) * R * 0.08, cy + Math.sin((a0 + a1) * 0.5) * R * 0.08);
    ctx.arc(cx, cy, R * 0.83, a0, a1);
    ctx.closePath();
    ctx.fill();

    // Translucent alpha slightly thinner inside citrus juice vesicles
    aCtx.fillStyle = '#c8c8c8';
    aCtx.beginPath();
    aCtx.moveTo(cx, cy);
    aCtx.arc(cx, cy, R * 0.83, a0, a1);
    aCtx.closePath();
    aCtx.fill();
  }

  // Center pith hub
  ctx.fillStyle = '#e7ecd2';
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.09, 0, Math.PI * 2);
  ctx.fill();

  const limeSliceMap = new THREE.CanvasTexture(cCanvas);
  limeSliceMap.colorSpace = THREE.SRGBColorSpace;
  limeSliceMap.anisotropy = maxAniso;
  limeSliceMap.needsUpdate = true;

  const limeSliceAlphaMap = new THREE.CanvasTexture(aCanvas);
  limeSliceAlphaMap.anisotropy = maxAniso;
  limeSliceAlphaMap.needsUpdate = true;

  return { limeSliceMap, limeSliceAlphaMap };
}

function createJuniperTexture(size: number, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(2249);

  ctx.fillStyle = '#1b2640';
  ctx.fillRect(0, 0, size, size);

  // Dusty pale waxy bloom mottling
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (size / 256) * (3 + rand() * 14);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(130, 152, 188, 0.24)');
    g.addColorStop(1, 'rgba(130, 152, 188, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createWalnutCounterMaps(size: number, maxAniso: number) {
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  // Rich dark oiled walnut (#2a1a10)
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#7c7c7c'; // ~0.48 oiled satin wood roughness
  rCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(5519);
  for (let i = 0; i < 380; i++) {
    const y = rand() * size;
    const thickness = (size / 512) * (1 + rand() * 4.5);
    const wave = (rand() - 0.5) * 18;
    const dark = rand() > 0.42;
    ctx.strokeStyle = dark ? 'rgba(18, 9, 4, 0.34)' : 'rgba(72, 44, 24, 0.24)';
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y + wave * 0.4);
    ctx.stroke();

    rCtx.strokeStyle = dark ? 'rgba(155, 155, 155, 0.16)' : 'rgba(92, 92, 92, 0.22)';
    rCtx.lineWidth = thickness;
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    rCtx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y + wave * 0.4);
    rCtx.stroke();
  }

  // Plank seam lines
  for (const frac of [0.33, 0.67]) {
    const y = size * frac;
    ctx.fillStyle = 'rgba(8, 4, 2, 0.62)';
    ctx.fillRect(0, y, size, Math.max(1.5, size * 0.004));
    rCtx.fillStyle = '#b4b4b4';
    rCtx.fillRect(0, y, size, Math.max(1.5, size * 0.004));
  }

  const walnutMap = new THREE.CanvasTexture(cCanvas);
  walnutMap.colorSpace = THREE.SRGBColorSpace;
  walnutMap.wrapS = THREE.RepeatWrapping;
  walnutMap.wrapT = THREE.RepeatWrapping;
  walnutMap.anisotropy = maxAniso;
  walnutMap.needsUpdate = true;

  const walnutRoughnessMap = new THREE.CanvasTexture(rCanvas);
  walnutRoughnessMap.wrapS = THREE.RepeatWrapping;
  walnutRoughnessMap.wrapT = THREE.RepeatWrapping;
  walnutRoughnessMap.anisotropy = maxAniso;
  walnutRoughnessMap.needsUpdate = true;

  return { walnutMap, walnutRoughnessMap };
}

function createWetRingTexture(size: number, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Subtle glossy annular condensation ring without stark white rim halo
  const ring = ctx.createRadialGradient(cx, cy, size * 0.25, cx, cy, size * 0.46);
  ring.addColorStop(0, 'rgba(210, 224, 238, 0.02)');
  ring.addColorStop(0.62, 'rgba(220, 232, 245, 0.10)');
  ring.addColorStop(0.76, 'rgba(235, 242, 250, 0.16)');
  ring.addColorStop(0.88, 'rgba(180, 195, 210, 0.05)');
  ring.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = ring;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createBokehBackdropTexture(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = Math.round(size * 0.65);
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const rand = mulberry32(7103);

  // Warm dark bar back-wall gradient
  const bg = ctx.createRadialGradient(w * 0.52, h * 0.46, w * 0.04, w * 0.5, h * 0.5, w * 0.62);
  bg.addColorStop(0, '#442612');
  bg.addColorStop(0.45, '#1d1008');
  bg.addColorStop(1, '#070403');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft out-of-focus botanical foliage silhouettes behind glass/bottle
  for (let i = 0; i < 14; i++) {
    const x = rand() * w;
    const y = h * (0.25 + rand() * 0.65);
    const rx = w * (0.06 + rand() * 0.11);
    const ry = h * (0.14 + rand() * 0.22);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rand() - 0.5) * 1.1);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(22, 34, 18, 0.34)');
    g.addColorStop(1, 'rgba(22, 34, 18, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Warm bar bokeh light circles (lanterns / distant candles)
  for (let i = 0; i < 24; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.82;
    const r = w * (0.025 + rand() * 0.055);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const warm = rand() > 0.25;
    g.addColorStop(0, warm ? 'rgba(255, 194, 110, 0.24)' : 'rgba(186, 214, 248, 0.14)');
    g.addColorStop(0.68, warm ? 'rgba(232, 146, 60, 0.14)' : 'rgba(130, 168, 224, 0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Softly feather outer edges into complete transparency so no plane border is ever visible
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.18, w * 0.5, h * 0.5, w * 0.49);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(0.65, 'rgba(0,0,0,0.82)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createIceFrostCoreTexture(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(3191);

  ctx.fillStyle = '#dfe9f3';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 95; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (size / 256) * (6 + rand() * 26);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDryLeafTexture(size: number, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#6b4222');
  g.addColorStop(0.5, '#543318');
  g.addColorStop(1, '#3b210e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(30, 14, 5, 0.45)';
  ctx.lineWidth = Math.max(1.2, size * 0.01);
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.08);
  ctx.lineTo(size * 0.5, size * 0.92);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createSpiritTexturePack(
  maxAniso: number = 4,
  compact: boolean = false
): SpiritTexturePack {
  const labelSize = compact ? 512 : 1024;
  const detailSize = compact ? 256 : 512;

  const labelMaps = {} as Record<SpiritId, THREE.CanvasTexture>;
  for (const id of SPIRIT_ORDER) {
    labelMaps[id] = createBottleLabelCanvas(id, labelSize, maxAniso);
  }

  const { labelNormalMap, labelRoughnessMap } = createLabelPaperMaps(detailSize, maxAniso);
  const { condensationNormalMap, condensationRoughnessMap } = createSpiritCondensationMaps(
    detailSize,
    maxAniso
  );
  const { limeSliceMap, limeSliceAlphaMap } = createLimeWheelMaps(detailSize, maxAniso);
  const juniperMap = createJuniperTexture(compact ? 128 : 256, maxAniso);
  const { walnutMap, walnutRoughnessMap } = createWalnutCounterMaps(detailSize, maxAniso);
  const wetRingMap = createWetRingTexture(compact ? 128 : 256, maxAniso);
  const bokehBackdropMap = createBokehBackdropTexture(detailSize);
  const iceFrostCoreMap = createIceFrostCoreTexture(compact ? 128 : 256);
  const dryLeafMap = createDryLeafTexture(compact ? 128 : 256, maxAniso);

  const all: THREE.Texture[] = [
    ...Object.values(labelMaps),
    labelNormalMap,
    labelRoughnessMap,
    condensationNormalMap,
    condensationRoughnessMap,
    limeSliceMap,
    limeSliceAlphaMap,
    juniperMap,
    walnutMap,
    walnutRoughnessMap,
    wetRingMap,
    bokehBackdropMap,
    iceFrostCoreMap,
    dryLeafMap,
  ];

  return {
    labelMaps,
    labelNormalMap,
    labelRoughnessMap,
    condensationNormalMap,
    condensationRoughnessMap,
    limeSliceMap,
    limeSliceAlphaMap,
    juniperMap,
    walnutMap,
    walnutRoughnessMap,
    wetRingMap,
    bokehBackdropMap,
    iceFrostCoreMap,
    dryLeafMap,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
