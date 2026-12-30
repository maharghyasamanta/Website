/**
 * Procedural zero-dependency PBR textures for "Dynasty Lantern" (`momos-dynasty-lantern`):
 * - Glossy black & vermilion urushi lacquerware with micro-scratches and
 *   antique-gold seigaiha wave, asanoha geometric, and cloud-scroll border trim
 * - Translucent ribbed vermilion silk lantern paper
 * - Karesansui raked dry-garden gravel with concentric ripple normal map
 * - Sumi-e ink-wash mountain layers & distant misty pagoda silhouette
 * - Dark aged cedar banquet table & weathered Kyoto granite stone lantern maps
 * - Warm steam puff, dual contact shadow disc, and blossom petal shape
 *
 * Strictly patterns and form only: zero characters, logos, or flags.
 */
import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureColorTex(canvas: HTMLCanvasElement, maxAniso: number, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function configureLinearTex(canvas: HTMLCanvasElement, maxAniso: number, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Converts a grayscale height canvas to a tangent-space normal canvas. */
function heightToNormalCanvas(src: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const sctx = src.getContext('2d')!;
  const sdata = sctx.getImageData(0, 0, w, h).data;
  const [out, octx] = makeCanvas(w, h);
  const oimg = octx.createImageData(w, h);
  const od = oimg.data;

  const sample = (x: number, y: number): number => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return sdata[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (y * w + x) * 4;
      od[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      od[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      od[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      od[idx + 3] = 255;
    }
  }
  octx.putImageData(oimg, 0, 0);
  return out;
}

export interface DynastyPbrSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface DynastyTexturePack {
  lacquerTray: DynastyPbrSet;
  lacquerTrim: THREE.CanvasTexture;
  lanternSilk: THREE.CanvasTexture;
  lanternMask: THREE.CanvasTexture;
  gravel: DynastyPbrSet;
  woodTable: DynastyPbrSet;
  stone: DynastyPbrSet;
  inkBackdrop: THREE.CanvasTexture;
  steamPuff: THREE.CanvasTexture;
  petalAlpha: THREE.CanvasTexture;
  wideShadow: THREE.CanvasTexture;
  tightShadow: THREE.CanvasTexture;
  dispose: () => void;
}

/** Glossy black-and-red urushi lacquer tray with gold seigaiha/asanoha rim & micro-scratches. */
function createLacquerTrayMaps(size: number, maxAniso: number): DynastyPbrSet {
  const rng = seeded(1931);
  const [col, c] = makeCanvas(size, size);
  const [hgt, h] = makeCanvas(size, size);
  const [rgh, r] = makeCanvas(size, size);

  // Base rich lacquer-black center with warm vermilion inner bevel halo
  const bg = c.createRadialGradient(size * 0.5, size * 0.5, size * 0.14, size * 0.5, size * 0.5, size * 0.62);
  bg.addColorStop(0, '#130e0e');
  bg.addColorStop(0.72, '#1a1110');
  bg.addColorStop(0.90, '#461410');
  bg.addColorStop(1, '#7c1a12');
  c.fillStyle = bg;
  c.fillRect(0, 0, size, size);

  h.fillStyle = '#808080';
  h.fillRect(0, 0, size, size);
  r.fillStyle = '#242424'; // ultra-glossy urushi base (~0.14 roughness)
  r.fillRect(0, 0, size, size);

  // Subtle translucent mottling inside urushi layers
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = size * (0.04 + rng() * 0.12);
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rng() > 0.62 ? 'rgba(130, 24, 16, 0.08)' : 'rgba(28, 16, 14, 0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, rad, 0, Math.PI * 2);
    c.fill();
  }

  // Fine antique-gold border frame with subtle cloud-scroll curls at corners
  const pad = size * 0.045;
  c.strokeStyle = 'rgba(212, 168, 67, 0.90)';
  c.lineWidth = Math.max(2, size * 0.011);
  c.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

  c.strokeStyle = 'rgba(212, 168, 67, 0.48)';
  c.lineWidth = Math.max(1, size * 0.004);
  const pad2 = pad + size * 0.022;
  c.strokeRect(pad2, pad2, size - pad2 * 2, size - pad2 * 2);

  // Subtle recessed seigaiha concentric wave inlay along top & bottom inner trim band
  c.save();
  c.strokeStyle = 'rgba(212, 168, 67, 0.36)';
  c.lineWidth = 1.25;
  const waveR = size * 0.032;
  for (let row = 0; row < 2; row++) {
    const yBase = row === 0 ? pad2 + waveR * 0.95 : size - pad2 - waveR * 0.15;
    for (let x = pad2; x < size - pad2; x += waveR * 1.45) {
      for (let ring = 1; ring <= 3; ring++) {
        c.beginPath();
        c.arc(x + waveR * 0.72, yBase, (waveR * ring) / 3, Math.PI, 0, false);
        c.stroke();
      }
    }
  }
  c.restore();

  // Four corner cloud-scroll spiral motifs (Chinese auspicious xiangyun pattern, zero text)
  const drawCornerScroll = (cx: number, cy: number, sx: number, sy: number) => {
    c.save();
    c.translate(cx, cy);
    c.scale(sx, sy);
    c.strokeStyle = 'rgba(232, 194, 98, 0.85)';
    c.lineWidth = Math.max(1.5, size * 0.006);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(size * 0.04, 0, size * 0.055, size * 0.022, size * 0.035, size * 0.038);
    c.bezierCurveTo(size * 0.018, size * 0.050, size * 0.006, size * 0.030, size * 0.020, size * 0.022);
    c.stroke();
    c.restore();
  };
  const cp = pad2 + size * 0.014;
  drawCornerScroll(cp, cp, 1, 1);
  drawCornerScroll(size - cp, cp, -1, 1);
  drawCornerScroll(cp, size - cp, 1, -1);
  drawCornerScroll(size - cp, size - cp, -1, -1);

  // Fine believable wipe micro-scratches across lacquer roughness & normal height
  for (let i = 0; i < 160; i++) {
    const x1 = rng() * size;
    const y1 = rng() * size;
    const ang = (rng() - 0.5) * 0.9 + (i % 3 === 0 ? Math.PI * 0.5 : 0);
    const len = size * (0.04 + rng() * 0.22);
    const x2 = x1 + Math.cos(ang) * len;
    const y2 = y1 + Math.sin(ang) * len;

    h.strokeStyle = rng() > 0.5 ? 'rgba(110,110,110,0.42)' : 'rgba(150,150,150,0.34)';
    h.lineWidth = 0.85;
    h.beginPath();
    h.moveTo(x1, y1);
    h.lineTo(x2, y2);
    h.stroke();

    r.strokeStyle = `rgba(92,92,92,${(0.16 + rng() * 0.22).toFixed(2)})`;
    r.lineWidth = 1.0;
    r.beginPath();
    r.moveTo(x1, y1);
    r.lineTo(x2, y2);
    r.stroke();
  }

  const map = configureColorTex(col, maxAniso);
  const normalMap = configureLinearTex(heightToNormalCanvas(hgt, 1.5), maxAniso);
  const roughnessMap = configureLinearTex(rgh, maxAniso);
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

/** Seigaiha wave + asanoha geometric trim strip wrapping the raised tray outer rim. */
function createLacquerTrimTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const [col, c] = makeCanvas(w, h);
  c.fillStyle = '#9c1e14';
  c.fillRect(0, 0, w, h);

  // Top & bottom lacquer gold bead bands
  c.fillStyle = '#d4a843';
  c.fillRect(0, 0, w, 12);
  c.fillRect(0, h - 12, w, 12);
  c.fillStyle = '#140f0e';
  c.fillRect(0, 12, w, 10);
  c.fillRect(0, h - 22, w, 10);

  // Alternating seigaiha waves and asanoha star lattice
  c.strokeStyle = '#e6c064';
  c.lineWidth = 1.8;
  const tile = 64;
  for (let x = 0; x < w; x += tile) {
    if ((x / tile) % 2 === 0) {
      // Seigaiha waves
      for (let r = 8; r <= 30; r += 7) {
        c.beginPath();
        c.arc(x + tile * 0.5, h * 0.62, r, Math.PI, 0, false);
        c.stroke();
      }
    } else {
      // Asanoha geometric star-diamond
      const cx = x + tile * 0.5;
      const cy = h * 0.5;
      const rad = 26;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        c.moveTo(cx, cy);
        c.lineTo(px, py);
      }
      c.stroke();
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.closePath();
      c.stroke();
    }
  }
  return configureColorTex(col, maxAniso, true);
}

/** Ribbed vermilion silk palace lantern texture + translucency rib thickness mask. */
function createLanternSilkMaps(maxAniso: number): { silk: THREE.CanvasTexture; mask: THREE.CanvasTexture } {
  const w = 256;
  const h = 256;
  const [col, c] = makeCanvas(w, h);
  const [msk, m] = makeCanvas(w, h);

  const vg = c.createLinearGradient(0, 0, 0, h);
  vg.addColorStop(0.0, '#7c170f');
  vg.addColorStop(0.18, '#c6281c');
  vg.addColorStop(0.50, '#e84729');
  vg.addColorStop(0.82, '#c6281c');
  vg.addColorStop(1.0, '#74140d');
  c.fillStyle = vg;
  c.fillRect(0, 0, w, h);

  m.fillStyle = '#d8d8d8';
  m.fillRect(0, 0, w, h);

  // Fine woven silk cross-hatch
  c.strokeStyle = 'rgba(255, 224, 178, 0.08)';
  c.lineWidth = 1;
  for (let x = 0; x < w; x += 6) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.stroke();
  }

  // Horizontal bamboo hoop ribs (thicker/darker in translucency mask!)
  for (let i = 1; i < 12; i++) {
    const y = (i / 12) * h;
    c.strokeStyle = 'rgba(56, 12, 8, 0.55)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();

    m.strokeStyle = '#363636';
    m.lineWidth = 3.2;
    m.beginPath();
    m.moveTo(0, y);
    m.lineTo(w, y);
    m.stroke();
  }

  // Vertical golden rib seams
  c.strokeStyle = 'rgba(218, 172, 74, 0.35)';
  c.lineWidth = 1.6;
  for (let i = 0; i < 8; i++) {
    const x = (i / 8) * w;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.stroke();
  }

  return {
    silk: configureColorTex(col, maxAniso, true),
    mask: configureLinearTex(msk, maxAniso, true),
  };
}

/** Karesansui raked dry-garden gravel with concentric ripple normal map. */
function createRakedGravelMaps(size: number, maxAniso: number): DynastyPbrSet {
  const rng = seeded(4821);
  const [col, c] = makeCanvas(size, size);
  const [hgt, h] = makeCanvas(size, size);
  const [rgh, r] = makeCanvas(size, size);

  c.fillStyle = '#4e4d49';
  c.fillRect(0, 0, size, size);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, size, size);
  r.fillStyle = '#e0e0e0'; // matte dry gravel
  r.fillRect(0, 0, size, size);

  const cImg = c.getImageData(0, 0, size, size);
  const hImg = h.getImageData(0, 0, size, size);
  const rImg = r.getImageData(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Blend parallel garden rake lines with concentric wave ripple around center
      const d = Math.hypot((u - 0.5) * 1.4, v - 0.5);
      const wave =
        d < 0.42
          ? Math.sin(d * 68.0)
          : Math.sin((v * 26.0 + Math.sin(u * Math.PI * 2) * 0.45) * Math.PI);
      const grain = (rng() - 0.5) * 0.24;
      const elev = Math.max(0, Math.min(1, 0.5 + wave * 0.34 + grain));

      const idx = (y * size + x) * 4;
      const shade = Math.round(58 + elev * 54 + (rng() - 0.5) * 14);
      cImg.data[idx] = Math.min(255, Math.max(0, shade + 2));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, shade));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, shade - 4));
      cImg.data[idx + 3] = 255;

      const hv = Math.round(elev * 255);
      hImg.data[idx] = hv;
      hImg.data[idx + 1] = hv;
      hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;

      const rv = Math.round(212 + (1 - elev) * 32);
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }
  c.putImageData(cImg, 0, 0);
  h.putImageData(hImg, 0, 0);
  r.putImageData(rImg, 0, 0);

  const map = configureColorTex(col, maxAniso, true);
  map.repeat.set(3, 2);
  const normalMap = configureLinearTex(heightToNormalCanvas(hgt, 2.8), maxAniso, true);
  normalMap.repeat.set(3, 2);
  const roughnessMap = configureLinearTex(rgh, maxAniso, true);
  roughnessMap.repeat.set(3, 2);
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

/** Dark aged cedar banquet table with subtle wood pore grain and satiny patina. */
function createAgedCedarWoodMaps(size: number, maxAniso: number): DynastyPbrSet {
  const rng = seeded(7712);
  const [col, c] = makeCanvas(size, size);
  const [hgt, h] = makeCanvas(size, size);
  const [rgh, r] = makeCanvas(size, size);

  c.fillStyle = '#1b1411';
  c.fillRect(0, 0, size, size);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, size, size);
  r.fillStyle = '#929292';
  r.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const band = Math.sin((y / size) * Math.PI * 16 + Math.sin(y * 0.04) * 2.2) * 0.5 + 0.5;
    const tone = Math.round(18 + band * 16);
    c.fillStyle = `rgb(${tone + 10}, ${tone + 2}, ${tone - 1})`;
    c.fillRect(0, y, size, 1);

    const hv = Math.round(115 + band * 26);
    h.fillStyle = `rgb(${hv},${hv},${hv})`;
    h.fillRect(0, y, size, 1);

    const rv = Math.round(108 + (1 - band) * 58);
    r.fillStyle = `rgb(${rv},${rv},${rv})`;
    r.fillRect(0, y, size, 1);
  }

  // Fine wood fibers & subtle plank seam
  for (let i = 0; i < 420; i++) {
    const y = rng() * size;
    c.fillStyle = rng() > 0.5 ? 'rgba(62, 38, 28, 0.24)' : 'rgba(8, 5, 4, 0.32)';
    c.fillRect(rng() * size, y, size * (0.08 + rng() * 0.3), 1);
  }
  c.fillStyle = 'rgba(4,2,2,0.72)';
  c.fillRect(0, size * 0.5, size, 2);
  h.fillStyle = '#202020';
  h.fillRect(0, size * 0.5, size, 2);

  const map = configureColorTex(col, maxAniso, true);
  map.repeat.set(2, 2);
  const normalMap = configureLinearTex(heightToNormalCanvas(hgt, 1.8), maxAniso, true);
  normalMap.repeat.set(2, 2);
  const roughnessMap = configureLinearTex(rgh, maxAniso, true);
  roughnessMap.repeat.set(2, 2);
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

/** Weathered granite stone texture for Kyoto garden lantern (tōrō). */
function createWeatheredStoneMaps(size: number, maxAniso: number): DynastyPbrSet {
  const rng = seeded(6029);
  const [col, c] = makeCanvas(size, size);
  const [hgt, h] = makeCanvas(size, size);
  const [rgh, r] = makeCanvas(size, size);

  c.fillStyle = '#68635c';
  c.fillRect(0, 0, size, size);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, size, size);
  r.fillStyle = '#d4d4d4';
  r.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = 1 + rng() * 2.5;
    const light = rng() > 0.5;
    c.fillStyle = light ? 'rgba(138, 132, 122, 0.34)' : 'rgba(42, 38, 34, 0.36)';
    c.fillRect(x, y, s, s);
    h.fillStyle = light ? 'rgba(175,175,175,0.4)' : 'rgba(72,72,72,0.4)';
    h.fillRect(x, y, s, s);
  }
  // Subtle aged moss flecks near lower skirt
  for (let i = 0; i < 120; i++) {
    const x = rng() * size;
    const y = size * (0.65 + rng() * 0.35);
    c.fillStyle = 'rgba(76, 94, 56, 0.24)';
    c.beginPath();
    c.arc(x, y, 2 + rng() * 8, 0, Math.PI * 2);
    c.fill();
  }

  const map = configureColorTex(col, maxAniso, true);
  const normalMap = configureLinearTex(heightToNormalCanvas(hgt, 2.2), maxAniso, true);
  const roughnessMap = configureLinearTex(rgh, maxAniso, true);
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

/** Multi-layer sumi-e ink-wash mountains + misty Kyoto pagoda silhouette (far background). */
function createInkWashBackdropTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [col, c] = makeCanvas(w, h);

  // Cool ink-wash blue-grey winter night sky gradient
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#091019');
  sky.addColorStop(0.45, '#162131');
  sky.addColorStop(0.75, '#263649');
  sky.addColorStop(1.0, '#141922');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  // Soft pale misty moon halo upper-right (cool winter moonlight)
  const moon = c.createRadialGradient(w * 0.78, h * 0.22, 6, w * 0.78, h * 0.22, h * 0.28);
  moon.addColorStop(0, 'rgba(220, 232, 248, 0.42)');
  moon.addColorStop(0.28, 'rgba(130, 158, 192, 0.14)');
  moon.addColorStop(1, 'rgba(22, 33, 49, 0)');
  c.fillStyle = moon;
  c.fillRect(0, 0, w, h);

  // Helper drawing ink-wash mountain ridge silhouette fading into mist
  const drawRidge = (baseY: number, amp: number, freq: number, phase: number, fillTop: string, fillBot: string) => {
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      const u = x / w;
      const y =
        baseY -
        Math.sin(u * Math.PI * freq + phase) * amp -
        Math.sin(u * Math.PI * (freq * 2.3) + phase * 1.7) * (amp * 0.36) -
        Math.cos(u * Math.PI * (freq * 4.1) + phase) * (amp * 0.12);
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.closePath();
    const g = c.createLinearGradient(0, baseY - amp * 1.5, 0, h);
    g.addColorStop(0, fillTop);
    g.addColorStop(0.75, fillBot);
    g.addColorStop(1, 'rgba(20, 26, 36, 0.92)');
    c.fillStyle = g;
    c.fill();
  };

  drawRidge(h * 0.50, 74, 2.2, 0.4, 'rgba(42, 58, 78, 0.58)', 'rgba(20, 30, 44, 0.10)');
  drawRidge(h * 0.61, 62, 2.8, 1.9, 'rgba(28, 39, 54, 0.78)', 'rgba(18, 26, 38, 0.18)');

  // Distant 5-tiered Japanese pagoda silhouette nestled on mid-left misty ridge
  const px = w * 0.25;
  const py = h * 0.58;
  c.save();
  c.fillStyle = 'rgba(16, 22, 32, 0.88)';
  // Central spire (sōrin)
  c.fillRect(px - 1.2, py - 92, 2.4, 22);
  // 5 gently widening curved eaves
  for (let tier = 0; tier < 5; tier++) {
    const ty = py - 70 + tier * 15;
    const ew = 16 + tier * 6.5;
    const bw = 9 + tier * 3.2;
    c.beginPath();
    c.moveTo(px - ew, ty + 6);
    c.quadraticCurveTo(px - ew * 0.45, ty + 1, px - bw * 0.6, ty - 2);
    c.lineTo(px + bw * 0.6, ty - 2);
    c.quadraticCurveTo(px + ew * 0.45, ty + 1, px + ew, ty + 6);
    c.lineTo(px + bw, ty + 13);
    c.lineTo(px - bw, ty + 13);
    c.closePath();
    c.fill();
  }
  c.restore();

  // Horizontal sumi-e mist veils softening base of mountains & pagoda
  const mist1 = c.createLinearGradient(0, h * 0.52, 0, h * 0.76);
  mist1.addColorStop(0, 'rgba(180, 198, 220, 0)');
  mist1.addColorStop(0.5, 'rgba(155, 174, 196, 0.18)');
  mist1.addColorStop(1, 'rgba(20, 26, 36, 0)');
  c.fillStyle = mist1;
  c.fillRect(0, h * 0.52, w, h * 0.24);

  drawRidge(h * 0.72, 40, 3.1, 3.2, 'rgba(18, 22, 30, 0.92)', 'rgba(12, 14, 18, 0.98)');

  return configureColorTex(col, maxAniso);
}

/** Soft layered warm-ready steam puff sprite. */
function createSteamPuffTexture(): THREE.CanvasTexture {
  const s = 128;
  const [c, ctx] = makeCanvas(s, s);
  const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.05, s * 0.5, s * 0.5, s * 0.48);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  g.addColorStop(0.42, 'rgba(255, 246, 232, 0.55)');
  g.addColorStop(0.75, 'rgba(255, 238, 214, 0.18)');
  g.addColorStop(1.0, 'rgba(255, 238, 214, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Notched cherry/plum blossom petal alpha mask. */
function createPetalAlphaTexture(): THREE.CanvasTexture {
  const s = 64;
  const [c, ctx] = makeCanvas(s, s);
  ctx.clearRect(0, 0, s, s);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s * 0.94);
  ctx.bezierCurveTo(s * 0.10, s * 0.74, s * 0.08, s * 0.18, s * 0.42, s * 0.08);
  ctx.quadraticCurveTo(s * 0.5, s * 0.22, s * 0.58, s * 0.08);
  ctx.bezierCurveTo(s * 0.92, s * 0.18, s * 0.90, s * 0.74, s * 0.5, s * 0.94);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createShadowDisc(inner: string, mid: string): THREE.CanvasTexture {
  const s = 128;
  const [c, ctx] = makeCanvas(s, s);
  const g = ctx.createRadialGradient(s * 0.5, s * 0.5, 0, s * 0.5, s * 0.5, s * 0.5);
  g.addColorStop(0.0, inner);
  g.addColorStop(0.54, mid);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createDynastyTexturePack(maxSize: number, maxAniso: number): DynastyTexturePack {
  const sz = Math.min(512, Math.max(256, maxSize));
  const lacquerTray = createLacquerTrayMaps(sz, maxAniso);
  const lacquerTrim = createLacquerTrimTexture(maxAniso);
  const { silk: lanternSilk, mask: lanternMask } = createLanternSilkMaps(maxAniso);
  const gravel = createRakedGravelMaps(Math.min(512, sz), maxAniso);
  const woodTable = createAgedCedarWoodMaps(Math.min(512, sz), maxAniso);
  const stone = createWeatheredStoneMaps(Math.min(512, sz), maxAniso);
  const inkBackdrop = createInkWashBackdropTexture(maxAniso);
  const steamPuff = createSteamPuffTexture();
  const petalAlpha = createPetalAlphaTexture();
  const wideShadow = createShadowDisc('rgba(4,2,1,0.44)', 'rgba(8,4,2,0.18)');
  const tightShadow = createShadowDisc('rgba(2,1,0,0.88)', 'rgba(4,2,1,0.38)');

  return {
    lacquerTray,
    lacquerTrim,
    lanternSilk,
    lanternMask,
    gravel,
    woodTable,
    stone,
    inkBackdrop,
    steamPuff,
    petalAlpha,
    wideShadow,
    tightShadow,
    dispose: () => {
      lacquerTray.dispose();
      lacquerTrim.dispose();
      lanternSilk.dispose();
      lanternMask.dispose();
      gravel.dispose();
      woodTable.dispose();
      stone.dispose();
      inkBackdrop.dispose();
      steamPuff.dispose();
      petalAlpha.dispose();
      wideShadow.dispose();
      tightShadow.dispose();
    },
  };
}
