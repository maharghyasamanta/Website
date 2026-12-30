/**
 * High-detail deterministic procedural PBR textures for "Chicken Pan Fried Momo" (`momo`).
 * Zero external image dependencies — all seeded via mulberry32 + tileable value-noise fbm.
 * Textures max 1024x1024 on desktop, halved to 512x512 on low/mobile/software GL.
 */
import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  aniso: number,
  wrap: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = wrap;
  t.wrapT = wrap;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = Math.min(16, Math.max(1, aniso));
  t.needsUpdate = true;
  return t;
}

/** Deterministic tileable integer hash in [0, 1]. */
function hash2(x: number, y: number, period: number, seed: number): number {
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  let h = Math.imul(px, 374761393) + Math.imul(py, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth tileable 2D value noise in [0, 1]. */
function tileNoise(u: number, v: number, period: number, seed: number): number {
  const fx = u * period;
  const fy = v * period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const n00 = hash2(x0, y0, period, seed);
  const n10 = hash2(x0 + 1, y0, period, seed);
  const n01 = hash2(x0, y0 + 1, period, seed);
  const n11 = hash2(x0 + 1, y0 + 1, period, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/** Multi-octave tileable fbm in [0, 1]. */
function fbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number,
  stretchX: number = 1,
  stretchY: number = 1
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    const px = Math.max(1, Math.round(p * stretchX));
    const py = Math.max(1, Math.round(p * stretchY));
    const sx = tileNoise(u, v * (py / px), px, seed + i * 97);
    sum += sx * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / Math.max(1e-6, norm);
}

/** Build a tangent-space normal map from a grayscale heightfield canvas. */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [nCanvas, nCtx] = makeCanvas(w, h);
  const dst = nCtx.createImageData(w, h);
  const out = dst.data;

  const sample = (x: number, y: number): number => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // 3x3 Sobel kernel for clean low-aliasing normals
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * 0.25 * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * 0.25 * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  nCtx.putImageData(dst, 0, 0);
  return nCanvas;
}

export interface MomoPlateTexturePack {
  slateMap: THREE.CanvasTexture;
  slateNormalMap: THREE.CanvasTexture;
  slateRoughnessMap: THREE.CanvasTexture;
  momoDoughMap: THREE.CanvasTexture;
  momoDoughNormalMap: THREE.CanvasTexture;
  momoBumpMap: THREE.CanvasTexture;
  momoRoughnessMap: THREE.CanvasTexture;
  glazeMap: THREE.CanvasTexture;
  glazeNormalMap: THREE.CanvasTexture;
  glazeRoughnessMap: THREE.CanvasTexture;
  glazeAlphaMap: THREE.CanvasTexture;
  sauceMap: THREE.CanvasTexture;
  sauceNormalMap: THREE.CanvasTexture;
  sauceRoughnessMap: THREE.CanvasTexture;
  corianderMap: THREE.CanvasTexture;
  corianderNormalMap: THREE.CanvasTexture;
  onionOuterMap: THREE.CanvasTexture;
  onionInnerMap: THREE.CanvasTexture;
  bowlOuterMap: THREE.CanvasTexture;
  bowlOuterNormalMap: THREE.CanvasTexture;
  bowlInnerMap: THREE.CanvasTexture;
  chopstickMap: THREE.CanvasTexture;
  chopstickNormalMap: THREE.CanvasTexture;
  burlapMap: THREE.CanvasTexture;
  burlapNormalMap: THREE.CanvasTexture;
  burlapAlphaMap: THREE.CanvasTexture;
  burlapBumpMap: THREE.CanvasTexture;
  stoneTableMap: THREE.CanvasTexture;
  stoneTableNormalMap: THREE.CanvasTexture;
  stoneTableRoughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function createMomoPlateTexturePack(
  maxAniso: number = 8,
  isSoftwareGl: boolean = false
): MomoPlateTexturePack {
  const isCompact =
    isSoftwareGl || (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth < 768);
  const hiSize = isCompact ? 512 : 1024;
  const midSize = isCompact ? 256 : 512;
  const loSize = 256;

  // ---------------------------------------------------------------------------
  // 1. Matte hand-cleaved dark slate plate (#1b1d21 -> #2a2d33, directional fbm)
  // ---------------------------------------------------------------------------
  const [sAlb, sAC] = makeCanvas(hiSize, hiSize);
  const [sHgt, sHC] = makeCanvas(hiSize, hiSize);
  const [sRgh, sRC] = makeCanvas(hiSize, hiSize);
  const sAlbImg = sAC.createImageData(hiSize, hiSize);
  const sHgtImg = sHC.createImageData(hiSize, hiSize);
  const sRghImg = sRC.createImageData(hiSize, hiSize);
  const rngS = mulberry32(2041);

  for (let y = 0; y < hiSize; y++) {
    const v = y / hiSize;
    for (let x = 0; x < hiSize; x++) {
      const u = x / hiSize;
      // Diagonal layered slate cleavage planes
      const ru = u * 0.88 + v * 0.42;
      const rv = -u * 0.42 + v * 0.88;
      const macro = fbm(ru, rv, 4, 4, 17, 1, 2.4);
      const streak = fbm(ru * 1.15, rv * 3.8, 6, 4, 83);
      const micro = tileNoise(u, v, 48, 191);
      // Terraced cleavage ledges
      const ledge = Math.floor(macro * 7) / 7;
      const h = ledge * 0.48 + streak * 0.34 + micro * 0.18;

      // Subtle oily smudges near center (roughness dips 0.56..0.72, elsewhere 0.76..0.90)
      const smudge = fbm(u, v, 3, 3, 409);
      const radial = Math.hypot(u - 0.5, v - 0.5);
      const oilMask = Math.max(0, (smudge - 0.58) * 2.2) * Math.max(0, 1 - radial * 1.9);

      const baseLum = 27 + h * 20 - oilMask * 8 + (streak - 0.5) * 10;
      const i = (y * hiSize + x) * 4;
      sAlbImg.data[i] = clampByte(baseLum * 0.96);
      sAlbImg.data[i + 1] = clampByte(baseLum * 1.01);
      sAlbImg.data[i + 2] = clampByte(baseLum * 1.12);
      sAlbImg.data[i + 3] = 255;

      const hv = clampByte(h * 255);
      sHgtImg.data[i] = hv;
      sHgtImg.data[i + 1] = hv;
      sHgtImg.data[i + 2] = hv;
      sHgtImg.data[i + 3] = 255;

      // Roughness 0.75..0.90 (191..230), dipping gently in oily smudges
      const rvByte = clampByte((0.76 + (1 - streak) * 0.14 - oilMask * 0.18) * 255);
      sRghImg.data[i] = rvByte;
      sRghImg.data[i + 1] = rvByte;
      sRghImg.data[i + 2] = rvByte;
      sRghImg.data[i + 3] = 255;
    }
  }
  sAC.putImageData(sAlbImg, 0, 0);
  sHC.putImageData(sHgtImg, 0, 0);
  sRC.putImageData(sRghImg, 0, 0);

  // Subtle pale slate micro-scuffs and natural mineral flecks
  for (let k = 0; k < 220; k++) {
    const x = rngS() * hiSize;
    const y = rngS() * hiSize;
    const len = 8 + rngS() * 34;
    const ang = -0.35 + (rngS() - 0.5) * 0.5;
    sAC.strokeStyle = rngS() > 0.45 ? 'rgba(66,70,78,0.16)' : 'rgba(18,20,24,0.22)';
    sAC.lineWidth = 0.8 + rngS() * 1.2;
    sAC.beginPath();
    sAC.moveTo(x, y);
    sAC.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    sAC.stroke();
  }
  const slateNormalCanvas = heightToNormalCanvas(sHgt, 4.2);

  // ---------------------------------------------------------------------------
  // 2. Momo dough (#e8b878 -> #d9944a -> #7a4a1e, fine wrinkle normal, matte 0.6)
  // ---------------------------------------------------------------------------
  const [mAlb, mAC] = makeCanvas(hiSize, hiSize);
  const [mHgt, mHC] = makeCanvas(hiSize, hiSize);
  const [mRgh, mRC] = makeCanvas(hiSize, hiSize);
  const mAlbImg = mAC.createImageData(hiSize, hiSize);
  const mHgtImg = mHC.createImageData(hiSize, hiSize);
  const mRghImg = mRC.createImageData(hiSize, hiSize);
  const rngM = mulberry32(8831);

  for (let y = 0; y < hiSize; y++) {
    const v = y / hiSize;
    for (let x = 0; x < hiSize; x++) {
      const u = x / hiSize;
      const macro = fbm(u, v, 5, 4, 311);
      const wrinkle = fbm(u * 2.2, v * 0.85, 10, 3, 521);
      const pores = tileNoise(u, v, 64, 677);

      // Base golden dough transitioning to warm seared orange-brown
      const toast = Math.max(0, Math.min(1, macro * 0.72 + (1 - pores) * 0.22));
      const r = 232 - toast * 80;
      const g = 184 - toast * 92;
      const b = 120 - toast * 74;

      const i = (y * hiSize + x) * 4;
      mAlbImg.data[i] = clampByte(r);
      mAlbImg.data[i + 1] = clampByte(g);
      mAlbImg.data[i + 2] = clampByte(b);
      mAlbImg.data[i + 3] = 255;

      const hByte = clampByte((wrinkle * 0.58 + macro * 0.22 + pores * 0.2) * 255);
      mHgtImg.data[i] = hByte;
      mHgtImg.data[i + 1] = hByte;
      mHgtImg.data[i + 2] = hByte;
      mHgtImg.data[i + 3] = 255;

      // Roughness ~0.56..0.68 for soft wheat dough wrapper
      const rb = clampByte((0.56 + (1 - macro) * 0.12) * 255);
      mRghImg.data[i] = rb;
      mRghImg.data[i + 1] = rb;
      mRghImg.data[i + 2] = rb;
      mRghImg.data[i + 3] = 255;
    }
  }
  mAC.putImageData(mAlbImg, 0, 0);
  mHC.putImageData(mHgtImg, 0, 0);
  mRC.putImageData(mRghImg, 0, 0);

  // Toasted blister spots & dark pan-sear speckles
  for (let k = 0; k < 220; k++) {
    const x = rngM() * hiSize;
    const y = rngM() * hiSize;
    const r = 3 + rngM() * 16;
    const g = mAC.createRadialGradient(x, y, 0, x, y, r);
    if (rngM() > 0.65) {
      g.addColorStop(0, 'rgba(92, 48, 18, 0.58)');
      g.addColorStop(0.6, 'rgba(148, 86, 36, 0.22)');
      g.addColorStop(1, 'rgba(148, 86, 36, 0)');
    } else {
      g.addColorStop(0, 'rgba(244, 206, 148, 0.28)');
      g.addColorStop(1, 'rgba(244, 206, 148, 0)');
    }
    mAC.fillStyle = g;
    mAC.beginPath();
    mAC.arc(x, y, r, 0, Math.PI * 2);
    mAC.fill();
  }
  const momoDoughNormalCanvas = heightToNormalCanvas(mHgt, 2.2);

  // ---------------------------------------------------------------------------
  // 3. Separate Satin Chilli-Garlic Glaze Shell (#7d1409 -> #b72a12, patchy alpha)
  // ---------------------------------------------------------------------------
  const [gAlb, gAC] = makeCanvas(hiSize, hiSize);
  const [gHgt, gHC] = makeCanvas(hiSize, hiSize);
  const [gRgh, gRC] = makeCanvas(hiSize, hiSize);
  const [gAlp, gAlC] = makeCanvas(hiSize, hiSize);
  const gAlbImg = gAC.createImageData(hiSize, hiSize);
  const gHgtImg = gHC.createImageData(hiSize, hiSize);
  const gRghImg = gRC.createImageData(hiSize, hiSize);
  const gAlpImg = gAlC.createImageData(hiSize, hiSize);
  const rngG = mulberry32(4903);

  for (let y = 0; y < hiSize; y++) {
    const v = y / hiSize;
    for (let x = 0; x < hiSize; x++) {
      const u = x / hiSize;
      const patch = fbm(u, v, 5, 4, 907);
      const chunk = fbm(u, v, 14, 3, 1213);
      const fine = tileNoise(u, v, 56, 1543);

      // Rich deep crimson -> fiery chilli red
      const bright = Math.max(0, Math.min(1, chunk * 0.7 + fine * 0.3));
      const r = 122 + bright * 68;
      const g = 18 + bright * 28;
      const b = 8 + bright * 12;

      const i = (y * hiSize + x) * 4;
      gAlbImg.data[i] = clampByte(r);
      gAlbImg.data[i + 1] = clampByte(g);
      gAlbImg.data[i + 2] = clampByte(b);
      gAlbImg.data[i + 3] = 255;

      const gh = clampByte((chunk * 0.65 + fine * 0.35) * 255);
      gHgtImg.data[i] = gh;
      gHgtImg.data[i + 1] = gh;
      gHgtImg.data[i + 2] = gh;
      gHgtImg.data[i + 3] = 255;

      // SATIN roughness 0.45..0.60 (no mirror plastic sheen!)
      const gr = clampByte((0.45 + (1 - chunk) * 0.15) * 255);
      gRghImg.data[i] = gr;
      gRghImg.data[i + 1] = gr;
      gRghImg.data[i + 2] = gr;
      gRghImg.data[i + 3] = 255;

      // Patchy alpha mask ~70-85% coverage modulated by vertex color in shader
      const rawA = Math.max(0, Math.min(1, (patch - 0.16) * 2.2));
      const aByte = clampByte(rawA * 255);
      gAlpImg.data[i] = aByte;
      gAlpImg.data[i + 1] = aByte;
      gAlpImg.data[i + 2] = aByte;
      gAlpImg.data[i + 3] = 255;
    }
  }
  gAC.putImageData(gAlbImg, 0, 0);
  gHC.putImageData(gHgtImg, 0, 0);
  gRC.putImageData(gRghImg, 0, 0);
  gAlC.putImageData(gAlpImg, 0, 0);

  // Chunky minced chilli skins, dark roasted seeds & golden minced garlic bits (1-3 mm)
  for (let k = 0; k < 1400; k++) {
    const x = rngG() * hiSize;
    const y = rngG() * hiSize;
    const rx = 2 + rngG() * (hiSize === 1024 ? 7 : 4);
    const ry = 1.4 + rngG() * (hiSize === 1024 ? 5 : 3);
    const ang = rngG() * Math.PI;
    const kind = rngG();
    if (kind < 0.56) {
      gAC.fillStyle = `rgba(${90 + Math.floor(rngG() * 48)}, ${12 + Math.floor(rngG() * 14)}, ${6 + Math.floor(rngG() * 8)}, 0.92)`;
      gHC.fillStyle = 'rgba(235, 235, 235, 0.85)';
      gRC.fillStyle = 'rgba(135, 135, 135, 0.65)';
    } else if (kind < 0.84) {
      gAC.fillStyle = `rgba(${188 + Math.floor(rngG() * 42)}, ${118 + Math.floor(rngG() * 48)}, ${46 + Math.floor(rngG() * 24)}, 0.88)`;
      gHC.fillStyle = 'rgba(248, 248, 248, 0.85)';
      gRC.fillStyle = 'rgba(155, 155, 155, 0.7)';
    } else {
      gAC.fillStyle = 'rgba(225, 178, 108, 0.86)';
      gHC.fillStyle = 'rgba(252, 252, 252, 0.9)';
      gRC.fillStyle = 'rgba(128, 128, 128, 0.6)';
    }
    gAC.beginPath();
    gAC.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    gAC.fill();
    gHC.beginPath();
    gHC.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    gHC.fill();
    gRC.beginPath();
    gRC.ellipse(x, y, rx * 0.9, ry * 0.9, ang, 0, Math.PI * 2);
    gRC.fill();
  }
  const glazeNormalCanvas = heightToNormalCanvas(gHgt, 4.8);

  // ---------------------------------------------------------------------------
  // 4. Chunky chilli-crisp dipping sauce (#6e0f08 -> #a31a0c)
  // ---------------------------------------------------------------------------
  const [saAlb, saAC] = makeCanvas(midSize, midSize);
  const [saHgt, saHC] = makeCanvas(midSize, midSize);
  const [saRgh, saRC] = makeCanvas(midSize, midSize);
  const rngSa = mulberry32(6017);

  saAC.fillStyle = '#751208';
  saAC.fillRect(0, 0, midSize, midSize);
  saHC.fillStyle = '#787878';
  saHC.fillRect(0, 0, midSize, midSize);
  saRC.fillStyle = '#7a7a7a';
  saRC.fillRect(0, 0, midSize, midSize);

  for (let k = 0; k < 1200; k++) {
    const x = rngSa() * midSize;
    const y = rngSa() * midSize;
    const rx = 2.5 + rngSa() * 8.5;
    const ry = 1.8 + rngSa() * 5.8;
    const ang = rngSa() * Math.PI;
    const p = rngSa();
    if (p < 0.6) {
      saAC.fillStyle = `rgb(${102 + Math.floor(rngSa() * 72)}, ${16 + Math.floor(rngSa() * 18)}, ${8 + Math.floor(rngSa() * 10)})`;
      saHC.fillStyle = `rgba(${165 + Math.floor(rngSa() * 85)}, ${165 + Math.floor(rngSa() * 85)}, ${165 + Math.floor(rngSa() * 85)}, 0.85)`;
      saRC.fillStyle = `rgba(${98 + Math.floor(rngSa() * 42)}, ${98 + Math.floor(rngSa() * 42)}, ${98 + Math.floor(rngSa() * 42)}, 0.72)`;
    } else if (p < 0.88) {
      // Dark roasted chilli flakes
      saAC.fillStyle = `rgb(${64 + Math.floor(rngSa() * 28)}, ${10 + Math.floor(rngSa() * 12)}, 6)`;
      saHC.fillStyle = 'rgba(220,220,220,0.85)';
      saRC.fillStyle = 'rgba(130,130,130,0.72)';
    } else {
      // Minced garlic / chilli seed highlight
      saAC.fillStyle = `rgb(${198 + Math.floor(rngSa() * 34)}, ${118 + Math.floor(rngSa() * 42)}, ${42 + Math.floor(rngSa() * 26)})`;
      saHC.fillStyle = 'rgba(245,245,245,0.9)';
      saRC.fillStyle = 'rgba(122,122,122,0.68)';
    }
    saAC.beginPath();
    saAC.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    saAC.fill();
    saHC.beginPath();
    saHC.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    saHC.fill();
    saRC.beginPath();
    saRC.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    saRC.fill();
  }
  const sauceNormalCanvas = heightToNormalCanvas(saHgt, 5.2);

  // ---------------------------------------------------------------------------
  // 5. Coriander leaf albedo + serrated vein normal (256x256)
  // ---------------------------------------------------------------------------
  const [coAlb, coAC] = makeCanvas(loSize, loSize);
  const [coHgt, coHC] = makeCanvas(loSize, loSize);
  const coGrad = coAC.createLinearGradient(0, 0, 0, loSize);
  coGrad.addColorStop(0, '#4f9937');
  coGrad.addColorStop(0.55, '#3f8a35');
  coGrad.addColorStop(1, '#2c6525');
  coAC.fillStyle = coGrad;
  coAC.fillRect(0, 0, loSize, loSize);
  coHC.fillStyle = '#808080';
  coHC.fillRect(0, 0, loSize, loSize);

  // Branching veins radiating from base stem
  coAC.strokeStyle = 'rgba(168, 212, 118, 0.55)';
  coHC.strokeStyle = 'rgba(220, 220, 220, 0.85)';
  coAC.lineWidth = 3;
  coHC.lineWidth = 4;
  coAC.beginPath();
  coAC.moveTo(loSize * 0.5, loSize * 0.98);
  coAC.lineTo(loSize * 0.5, loSize * 0.14);
  coAC.stroke();
  coHC.beginPath();
  coHC.moveTo(loSize * 0.5, loSize * 0.98);
  coHC.lineTo(loSize * 0.5, loSize * 0.14);
  coHC.stroke();
  for (let v = 0; v < 6; v++) {
    const sy = loSize * (0.24 + v * 0.12);
    const spread = 42 + v * 12;
    for (const dir of [-1, 1]) {
      coAC.lineWidth = 1.6;
      coAC.beginPath();
      coAC.moveTo(loSize * 0.5, sy + 20);
      coAC.quadraticCurveTo(loSize * 0.5 + dir * spread * 0.5, sy, loSize * 0.5 + dir * spread, sy - 24);
      coAC.stroke();
      coHC.lineWidth = 2.6;
      coHC.beginPath();
      coHC.moveTo(loSize * 0.5, sy + 20);
      coHC.quadraticCurveTo(loSize * 0.5 + dir * spread * 0.5, sy, loSize * 0.5 + dir * spread, sy - 24);
      coHC.stroke();
    }
  }
  const corianderNormalCanvas = heightToNormalCanvas(coHgt, 2.8);

  // ---------------------------------------------------------------------------
  // 6. Spring onion two-tone maps (outer dark green / inner pale green)
  // ---------------------------------------------------------------------------
  const [ooC, ooCtx] = makeCanvas(loSize, loSize);
  const [oiC, oiCtx] = makeCanvas(loSize, loSize);
  const rngO = mulberry32(991);
  ooCtx.fillStyle = '#5c8c2b';
  ooCtx.fillRect(0, 0, loSize, loSize);
  oiCtx.fillStyle = '#cfe39b';
  oiCtx.fillRect(0, 0, loSize, loSize);
  for (let x = 0; x < loSize; x += 3) {
    const dv = Math.floor((rngO() - 0.5) * 24);
    ooCtx.fillStyle = `rgb(${clampByte(96 + dv)}, ${clampByte(148 + dv)}, ${clampByte(46 + dv * 0.5)})`;
    ooCtx.fillRect(x, 0, 2, loSize);
    oiCtx.fillStyle = `rgb(${clampByte(206 + dv * 0.5)}, ${clampByte(226 + dv * 0.4)}, ${clampByte(154 + dv * 0.4)})`;
    oiCtx.fillRect(x, 0, 2, loSize);
  }

  // ---------------------------------------------------------------------------
  // 7. Terracotta raw clay outer bowl (#b5654a, rim #c98a73) & teal glaze (#1f4a57)
  // ---------------------------------------------------------------------------
  const [boC, boCtx] = makeCanvas(midSize, midSize);
  const [boH, boHC] = makeCanvas(midSize, midSize);
  const rngB = mulberry32(3197);
  const bog = boCtx.createLinearGradient(0, 0, 0, midSize);
  bog.addColorStop(0.0, '#c98a73');
  bog.addColorStop(0.18, '#b5654a');
  bog.addColorStop(1.0, '#8e4933');
  boCtx.fillStyle = bog;
  boCtx.fillRect(0, 0, midSize, midSize);
  boHC.fillStyle = '#808080';
  boHC.fillRect(0, 0, midSize, midSize);
  for (let y = 0; y < midSize; y += 2) {
    const shade = Math.sin(y * 0.16) * 8 + (rngB() - 0.5) * 10;
    boCtx.fillStyle = `rgba(${clampByte(181 + shade)}, ${clampByte(101 + shade * 0.65)}, ${clampByte(74 + shade * 0.55)}, 0.34)`;
    boCtx.fillRect(0, y, midSize, 2);
    const hv = clampByte(128 + shade * 2.4);
    boHC.fillStyle = `rgb(${hv},${hv},${hv})`;
    boHC.fillRect(0, y, midSize, 2);
  }
  for (let k = 0; k < 260; k++) {
    boCtx.fillStyle = rngB() > 0.5 ? 'rgba(92, 46, 30, 0.25)' : 'rgba(222, 168, 138, 0.20)';
    boCtx.fillRect(rngB() * midSize, rngB() * midSize, 2 + rngB() * 2, 2);
  }
  const bowlOuterNormalCanvas = heightToNormalCanvas(boH, 2.2);

  const [biC, biCtx] = makeCanvas(midSize, midSize);
  const bg = biCtx.createRadialGradient(midSize * 0.5, midSize * 0.5, 16, midSize * 0.5, midSize * 0.5, midSize * 0.55);
  bg.addColorStop(0, '#163844');
  bg.addColorStop(0.6, '#1f4a57');
  bg.addColorStop(1, '#316c7b');
  biCtx.fillStyle = bg;
  biCtx.fillRect(0, 0, midSize, midSize);
  for (let i = 0; i < 220; i++) {
    biCtx.fillStyle = rngB() > 0.5 ? 'rgba(18, 42, 50, 0.14)' : 'rgba(122, 186, 198, 0.12)';
    biCtx.beginPath();
    biCtx.arc(rngB() * midSize, rngB() * midSize, 2 + rngB() * 11, 0, Math.PI * 2);
    biCtx.fill();
  }

  // ---------------------------------------------------------------------------
  // 8. Weathered round wooden chopsticks (#6b5d4d with grain + knots)
  // ---------------------------------------------------------------------------
  const [chC, chCtx] = makeCanvas(midSize, midSize);
  const [chH, chHC] = makeCanvas(midSize, midSize);
  const rngC = mulberry32(5091);
  chCtx.fillStyle = '#6b5d4d';
  chCtx.fillRect(0, 0, midSize, midSize);
  chHC.fillStyle = '#808080';
  chHC.fillRect(0, 0, midSize, midSize);
  for (let x = 0; x < midSize; x += 2) {
    const wave = Math.sin(x * 0.08) * 9 + (rngC() - 0.5) * 18;
    chCtx.fillStyle = `rgb(${clampByte(107 + wave)}, ${clampByte(93 + wave * 0.88)}, ${clampByte(77 + wave * 0.78)})`;
    chCtx.fillRect(x, 0, 2, midSize);
    const hv = clampByte(128 + wave * 2.5);
    chHC.fillStyle = `rgb(${hv},${hv},${hv})`;
    chHC.fillRect(x, 0, 2, midSize);
  }
  // Small wood knots
  for (let k = 0; k < 4; k++) {
    const kx = 24 + rngC() * (midSize - 48);
    const ky = 24 + rngC() * (midSize - 48);
    const kg = chCtx.createRadialGradient(kx, ky, 1, kx, ky, 14);
    kg.addColorStop(0, 'rgba(54, 44, 34, 0.78)');
    kg.addColorStop(1, 'rgba(107, 93, 77, 0)');
    chCtx.fillStyle = kg;
    chCtx.beginPath();
    chCtx.ellipse(kx, ky, 6, 16, 0.05, 0, Math.PI * 2);
    chCtx.fill();
  }
  const chopstickNormalCanvas = heightToNormalCanvas(chH, 2.4);

  // ---------------------------------------------------------------------------
  // 9. Woven jute burlap (#a68a5d, woven thread normal map, frayed alpha edge)
  // ---------------------------------------------------------------------------
  const [juAlb, juAC] = makeCanvas(midSize, midSize);
  const [juAlp, juAlC] = makeCanvas(midSize, midSize);
  const [juBmp, juBC] = makeCanvas(midSize, midSize);
  const rngJ = mulberry32(6613);

  juAC.fillStyle = '#4a3d2a';
  juAC.fillRect(0, 0, midSize, midSize);
  juBC.fillStyle = '#242424';
  juBC.fillRect(0, 0, midSize, midSize);

  const step = Math.round(midSize / 26);
  for (let r = 0; r < midSize; r += step) {
    for (let c = 0; c < midSize; c += step) {
      const over = ((Math.floor(r / step) + Math.floor(c / step)) & 1) === 0;
      const tone = Math.floor((rngJ() - 0.5) * 28);
      const baseR = clampByte(166 + tone);
      const baseG = clampByte(138 + tone * 0.85);
      const baseB = clampByte(93 + tone * 0.7);
      if (over) {
        juAC.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
        juAC.fillRect(c + 1, r, step - 3, step);
        juBC.fillStyle = 'rgb(218,218,218)';
        juBC.fillRect(c + 2, r, step - 5, step);
      } else {
        juAC.fillStyle = `rgb(${clampByte(baseR * 0.9)},${clampByte(baseG * 0.9)},${clampByte(baseB * 0.9)})`;
        juAC.fillRect(c, r + 1, step, step - 3);
        juBC.fillStyle = 'rgb(184,184,184)';
        juBC.fillRect(c, r + 2, step, step - 5);
      }
    }
  }
  juAlC.clearRect(0, 0, midSize, midSize);
  juAlC.fillStyle = '#ffffff';
  const margin = Math.round(midSize * 0.08);
  juAlC.fillRect(margin, margin, midSize - margin * 2, midSize - margin * 2);
  for (let i = 0; i < midSize; i += Math.max(4, Math.floor(step * 0.5))) {
    const ext = 6 + rngJ() * (margin * 0.92);
    juAlC.fillRect(i, margin - ext, Math.max(2, step * 0.34), ext + 3);
    juAlC.fillRect(i, midSize - margin - 2, Math.max(2, step * 0.34), ext);
    juAlC.fillRect(margin - ext, i, ext + 3, Math.max(2, step * 0.34));
    juAlC.fillRect(midSize - margin - 2, i, ext, Math.max(2, step * 0.34));
  }
  const burlapNormalCanvas = heightToNormalCanvas(juBmp, 4.4);

  // ---------------------------------------------------------------------------
  // 10. Dark weathered stone/charcoal tabletop for `momo` (#14161a, aniso 16)
  // ---------------------------------------------------------------------------
  const [stAlb, stAC] = makeCanvas(hiSize, hiSize);
  const [stHgt, stHC] = makeCanvas(hiSize, hiSize);
  const [stRgh, stRC] = makeCanvas(hiSize, hiSize);
  const stAlbImg = stAC.createImageData(hiSize, hiSize);
  const stHgtImg = stHC.createImageData(hiSize, hiSize);
  const stRghImg = stRC.createImageData(hiSize, hiSize);

  for (let y = 0; y < hiSize; y++) {
    const v = y / hiSize;
    for (let x = 0; x < hiSize; x++) {
      const u = x / hiSize;
      const n1 = fbm(u, v, 3, 4, 701);
      const n2 = fbm(u, v, 11, 3, 1013);
      const grain = tileNoise(u, v, 64, 1451);
      const lum = 18 + n1 * 18 + n2 * 10 + (grain - 0.5) * 6;
      const i = (y * hiSize + x) * 4;
      stAlbImg.data[i] = clampByte(lum * 0.94);
      stAlbImg.data[i + 1] = clampByte(lum * 0.99);
      stAlbImg.data[i + 2] = clampByte(lum * 1.12);
      stAlbImg.data[i + 3] = 255;

      const hv = clampByte((n1 * 0.45 + n2 * 0.35 + grain * 0.2) * 255);
      stHgtImg.data[i] = hv;
      stHgtImg.data[i + 1] = hv;
      stHgtImg.data[i + 2] = hv;
      stHgtImg.data[i + 3] = 255;

      const rb = clampByte((0.78 + (1 - n2) * 0.14) * 255);
      stRghImg.data[i] = rb;
      stRghImg.data[i + 1] = rb;
      stRghImg.data[i + 2] = rb;
      stRghImg.data[i + 3] = 255;
    }
  }
  stAC.putImageData(stAlbImg, 0, 0);
  stHC.putImageData(stHgtImg, 0, 0);
  stRC.putImageData(stRghImg, 0, 0);
  const stoneTableNormalCanvas = heightToNormalCanvas(stHgt, 2.4);

  const stoneAniso = Math.min(16, Math.max(maxAniso, 1));
  const slateMap = finalizeTex(sAlb, true, stoneAniso);
  const slateNormalMap = finalizeTex(slateNormalCanvas, false, stoneAniso);
  const slateRoughnessMap = finalizeTex(sRgh, false, stoneAniso);
  const momoDoughMap = finalizeTex(mAlb, true, maxAniso);
  const momoDoughNormalMap = finalizeTex(momoDoughNormalCanvas, false, maxAniso);
  const momoBumpMap = finalizeTex(mHgt, false, maxAniso);
  const momoRoughnessMap = finalizeTex(mRgh, false, maxAniso);
  const glazeMap = finalizeTex(gAlb, true, maxAniso);
  const glazeNormalMap = finalizeTex(glazeNormalCanvas, false, maxAniso);
  const glazeRoughnessMap = finalizeTex(gRgh, false, maxAniso);
  const glazeAlphaMap = finalizeTex(gAlp, false, maxAniso);
  const sauceMap = finalizeTex(saAlb, true, maxAniso);
  const sauceNormalMap = finalizeTex(sauceNormalCanvas, false, maxAniso);
  const sauceRoughnessMap = finalizeTex(saRgh, false, maxAniso);
  const corianderMap = finalizeTex(coAlb, true, maxAniso, THREE.ClampToEdgeWrapping);
  const corianderNormalMap = finalizeTex(corianderNormalCanvas, false, maxAniso, THREE.ClampToEdgeWrapping);
  const onionOuterMap = finalizeTex(ooC, true, maxAniso);
  const onionInnerMap = finalizeTex(oiC, true, maxAniso);
  const bowlOuterMap = finalizeTex(boC, true, maxAniso);
  const bowlOuterNormalMap = finalizeTex(bowlOuterNormalCanvas, false, maxAniso);
  const bowlInnerMap = finalizeTex(biC, true, maxAniso, THREE.ClampToEdgeWrapping);
  const chopstickMap = finalizeTex(chC, true, maxAniso);
  const chopstickNormalMap = finalizeTex(chopstickNormalCanvas, false, maxAniso);
  const burlapMap = finalizeTex(juAlb, true, maxAniso, THREE.ClampToEdgeWrapping);
  const burlapNormalMap = finalizeTex(burlapNormalCanvas, false, maxAniso, THREE.ClampToEdgeWrapping);
  const burlapAlphaMap = finalizeTex(juAlp, false, maxAniso, THREE.ClampToEdgeWrapping);
  const burlapBumpMap = finalizeTex(juBmp, false, maxAniso, THREE.ClampToEdgeWrapping);
  const stoneTableMap = finalizeTex(stAlb, true, stoneAniso);
  const stoneTableNormalMap = finalizeTex(stoneTableNormalCanvas, false, stoneAniso);
  const stoneTableRoughnessMap = finalizeTex(stRgh, false, stoneAniso);

  stoneTableMap.repeat.set(2.4, 2.0);
  stoneTableNormalMap.repeat.set(2.4, 2.0);
  stoneTableRoughnessMap.repeat.set(2.4, 2.0);

  const all = [
    slateMap,
    slateNormalMap,
    slateRoughnessMap,
    momoDoughMap,
    momoDoughNormalMap,
    momoBumpMap,
    momoRoughnessMap,
    glazeMap,
    glazeNormalMap,
    glazeRoughnessMap,
    glazeAlphaMap,
    sauceMap,
    sauceNormalMap,
    sauceRoughnessMap,
    corianderMap,
    corianderNormalMap,
    onionOuterMap,
    onionInnerMap,
    bowlOuterMap,
    bowlOuterNormalMap,
    bowlInnerMap,
    chopstickMap,
    chopstickNormalMap,
    burlapMap,
    burlapNormalMap,
    burlapAlphaMap,
    burlapBumpMap,
    stoneTableMap,
    stoneTableNormalMap,
    stoneTableRoughnessMap,
  ];

  return {
    slateMap,
    slateNormalMap,
    slateRoughnessMap,
    momoDoughMap,
    momoDoughNormalMap,
    momoBumpMap,
    momoRoughnessMap,
    glazeMap,
    glazeNormalMap,
    glazeRoughnessMap,
    glazeAlphaMap,
    sauceMap,
    sauceNormalMap,
    sauceRoughnessMap,
    corianderMap,
    corianderNormalMap,
    onionOuterMap,
    onionInnerMap,
    bowlOuterMap,
    bowlOuterNormalMap,
    bowlInnerMap,
    chopstickMap,
    chopstickNormalMap,
    burlapMap,
    burlapNormalMap,
    burlapAlphaMap,
    burlapBumpMap,
    stoneTableMap,
    stoneTableNormalMap,
    stoneTableRoughnessMap,
    dispose() {
      for (const t of all) t.dispose();
    },
  };
}
