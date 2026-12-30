/**
 * Deterministic procedural PBR textures for "Chicken Pan Fried Momo" (id: `momo`).
 * Zero external image dependencies — all seeded via mulberry32.
 *
 * Visual reference cues:
 * - Rough-edged dark matte slate plate (#23262b, roughness ~0.85, noise normal)
 * - Golden-brown pan-seared dough with charred blister patches & glossy chilli-garlic glaze
 * - Terracotta raw clay outer bowl & teal-blue glazed ceramic interior
 * - Tapered dark weathered wooden chopsticks & frayed woven jute burlap corner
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
  t.anisotropy = Math.min(8, Math.max(1, aniso));
  t.needsUpdate = true;
  return t;
}

/** Build a tangent-space normal map from a grayscale heightfield canvas. */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;
  const [nCanvas, nCtx] = makeCanvas(w, h);
  const dst = nCtx.createImageData(w, h);
  const out = dst.data;

  const sample = (x: number, y: number): number => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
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
  momoBumpMap: THREE.CanvasTexture;
  momoRoughnessMap: THREE.CanvasTexture;
  bowlOuterMap: THREE.CanvasTexture;
  bowlInnerMap: THREE.CanvasTexture;
  chopstickMap: THREE.CanvasTexture;
  burlapMap: THREE.CanvasTexture;
  burlapAlphaMap: THREE.CanvasTexture;
  burlapBumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createMomoPlateTexturePack(maxAniso: number = 4): MomoPlateTexturePack {
  // 1. Matte rough-edged dark slate plate maps (512x512)
  const slateSize = 512;
  const rngS = mulberry32(2041);
  const [sAlb, sAC] = makeCanvas(slateSize, slateSize);
  const [sHgt, sHC] = makeCanvas(slateSize, slateSize);
  const [sRgh, sRC] = makeCanvas(slateSize, slateSize);

  sAC.fillStyle = '#26292f';
  sAC.fillRect(0, 0, slateSize, slateSize);
  sHC.fillStyle = '#808080';
  sHC.fillRect(0, 0, slateSize, slateSize);
  sRC.fillStyle = '#d8d8d8'; // ~0.85 roughness matte slate
  sRC.fillRect(0, 0, slateSize, slateSize);

  // Layered cleaved slate bands
  for (let i = 0; i < 420; i++) {
    const x = rngS() * slateSize;
    const y = rngS() * slateSize;
    const rx = 24 + rngS() * 90;
    const ry = 8 + rngS() * 28;
    const v = 28 + Math.floor(rngS() * 24);
    sAC.fillStyle = `rgba(${v}, ${v + 3}, ${v + 8}, 0.22)`;
    sAC.beginPath();
    sAC.ellipse(x, y, rx, ry, (rngS() - 0.5) * 0.4, 0, Math.PI * 2);
    sAC.fill();

    const hv = 96 + Math.floor(rngS() * 76);
    sHC.fillStyle = `rgba(${hv}, ${hv}, ${hv}, 0.28)`;
    sHC.beginPath();
    sHC.ellipse(x, y, rx, ry, (rngS() - 0.5) * 0.4, 0, Math.PI * 2);
    sHC.fill();

    const rv = 195 + Math.floor(rngS() * 52);
    sRC.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.28)`;
    sRC.beginPath();
    sRC.ellipse(x, y, rx * 0.9, ry * 0.9, (rngS() - 0.5) * 0.4, 0, Math.PI * 2);
    sRC.fill();
  }
  // Subtle oil specks & faint pale knife scuffs near center
  for (let i = 0; i < 140; i++) {
    const x = rngS() * slateSize;
    const y = rngS() * slateSize;
    const r = 1.5 + rngS() * 5;
    sAC.fillStyle = rngS() > 0.65 ? 'rgba(66, 70, 76, 0.22)' : 'rgba(18, 20, 23, 0.26)';
    sAC.beginPath();
    sAC.arc(x, y, r, 0, Math.PI * 2);
    sAC.fill();
    if (rngS() > 0.7) {
      sRC.fillStyle = 'rgba(110, 110, 110, 0.30)'; // tiny glossy oil touch on slate
      sRC.beginPath();
      sRC.arc(x, y, r * 1.1, 0, Math.PI * 2);
      sRC.fill();
    }
  }
  const slateNormalCanvas = heightToNormalCanvas(sHgt, 2.8);

  // 2. Pan-seared golden-brown dough + char spots + chilli-garlic glaze base
  const mSize = 512;
  const rngM = mulberry32(8831);
  const [mAlb, mAC] = makeCanvas(mSize, mSize);
  const [mBmp, mBC] = makeCanvas(mSize, mSize);
  const [mRgh, mRC] = makeCanvas(mSize, mSize);

  const dg = mAC.createLinearGradient(0, 0, 0, mSize);
  dg.addColorStop(0.0, '#c87e3a'); // seared warm top ridge
  dg.addColorStop(0.45, '#d89b52'); // golden pan-fried flank
  dg.addColorStop(0.82, '#e2be84'); // tender pale dough belly
  dg.addColorStop(1.0, '#8d4816'); // crisp golden-brown underside
  mAC.fillStyle = dg;
  mAC.fillRect(0, 0, mSize, mSize);
  mBC.fillStyle = '#808080';
  mBC.fillRect(0, 0, mSize, mSize);
  mRC.fillStyle = '#5c5c5c'; // ~0.36 glossy glazed dough roughness
  mRC.fillRect(0, 0, mSize, mSize);

  // Mottled toasted blisters & deep char spots
  for (let i = 0; i < 260; i++) {
    const x = rngM() * mSize;
    const y = rngM() * mSize;
    const r = 6 + rngM() * 26;
    const isChar = rngM() > 0.78;
    const isGlazeSpot = !isChar && rngM() > 0.45;
    if (isChar) {
      const g = mAC.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(32, 16, 8, 0.78)');
      g.addColorStop(0.6, 'rgba(92, 34, 14, 0.35)');
      g.addColorStop(1, 'rgba(92, 34, 14, 0)');
      mAC.fillStyle = g;
      mRC.fillStyle = 'rgba(130, 130, 130, 0.32)';
    } else if (isGlazeSpot) {
      const g = mAC.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(140, 28, 14, 0.68)');
      g.addColorStop(0.65, 'rgba(194, 56, 26, 0.34)');
      g.addColorStop(1, 'rgba(194, 56, 26, 0)');
      mAC.fillStyle = g;
      mRC.fillStyle = 'rgba(65, 65, 65, 0.42)';
    } else {
      const g = mAC.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(228, 178, 108, 0.42)');
      g.addColorStop(1, 'rgba(228, 178, 108, 0)');
      mAC.fillStyle = g;
      mRC.fillStyle = 'rgba(98, 98, 98, 0.25)';
    }
    mAC.beginPath();
    mAC.arc(x, y, r, 0, Math.PI * 2);
    mAC.fill();
    mRC.beginPath();
    mRC.arc(x, y, r * 0.85, 0, Math.PI * 2);
    mRC.fill();

    const bv = 100 + Math.floor(rngM() * 75);
    mBC.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.24)`;
    mBC.beginPath();
    mBC.arc(x, y, r * 0.7, 0, Math.PI * 2);
    mBC.fill();
  }
  // Fine crushed chilli flake specks embedded in the glaze
  for (let i = 0; i < 220; i++) {
    const x = rngM() * mSize;
    const y = rngM() * mSize;
    mAC.fillStyle = rngM() > 0.35 ? 'rgba(116, 16, 8, 0.85)' : 'rgba(218, 165, 86, 0.7)';
    mAC.beginPath();
    mAC.ellipse(x, y, 2 + rngM() * 3.5, 1 + rngM() * 2, rngM() * Math.PI, 0, Math.PI * 2);
    mAC.fill();
  }

  // 3. Terracotta raw clay outer bowl & teal-blue glazed interior
  const bSize = 256;
  const rngB = mulberry32(3197);
  const [boC, boCtx] = makeCanvas(bSize, bSize);
  boCtx.fillStyle = '#a46f56';
  boCtx.fillRect(0, 0, bSize, bSize);
  for (let y = 0; y < bSize; y += 2) {
    const shade = Math.sin(y * 0.14) * 8 + (rngB() - 0.5) * 10;
    boCtx.fillStyle = `rgba(${Math.round(164 + shade)}, ${Math.round(111 + shade * 0.7)}, ${Math.round(86 + shade * 0.6)}, 0.45)`;
    boCtx.fillRect(0, y, bSize, 2);
  }

  const [biC, biCtx] = makeCanvas(bSize, bSize);
  const bg = biCtx.createRadialGradient(bSize * 0.5, bSize * 0.5, 14, bSize * 0.5, bSize * 0.5, bSize * 0.55);
  bg.addColorStop(0, '#1f535b');
  bg.addColorStop(0.68, '#2d6d75');
  bg.addColorStop(1, '#4c8e94');
  biCtx.fillStyle = bg;
  biCtx.fillRect(0, 0, bSize, bSize);
  for (let i = 0; i < 160; i++) {
    biCtx.fillStyle = rngB() > 0.5 ? 'rgba(20, 48, 52, 0.14)' : 'rgba(130, 198, 200, 0.12)';
    biCtx.beginPath();
    biCtx.arc(rngB() * bSize, rngB() * bSize, 2 + rngB() * 9, 0, Math.PI * 2);
    biCtx.fill();
  }

  // 4. Dark weathered wooden chopsticks grain
  const [chC, chCtx] = makeCanvas(256, 256);
  const rngC = mulberry32(5091);
  chCtx.fillStyle = '#3b332d';
  chCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 2) {
    const d = Math.floor(rngC() * 26) - 10;
    chCtx.fillStyle = `rgba(${62 + d}, ${53 + d}, ${46 + d}, 0.58)`;
    chCtx.fillRect(x, 0, 2, 256);
  }

  // 5. Woven jute burlap with frayed alpha edges (256x256)
  const jSize = 256;
  const rngJ = mulberry32(6613);
  const [juAlb, juAC] = makeCanvas(jSize, jSize);
  const [juAlp, juAlC] = makeCanvas(jSize, jSize);
  const [juBmp, juBC] = makeCanvas(jSize, jSize);

  juAC.fillStyle = '#8b7352';
  juAC.fillRect(0, 0, jSize, jSize);
  juAlC.fillStyle = '#ffffff';
  juAlC.fillRect(0, 0, jSize, jSize);
  juBC.fillStyle = '#505050';
  juBC.fillRect(0, 0, jSize, jSize);

  const step = 10;
  for (let i = 0; i < jSize; i += step) {
    const tone = Math.floor((rngJ() - 0.5) * 24);
    // Warp threads
    juAC.fillStyle = `rgb(${156 + tone}, ${130 + tone}, ${92 + tone})`;
    juAC.fillRect(i + 1, 0, step - 4, jSize);
    juBC.fillStyle = 'rgba(205, 205, 205, 0.85)';
    juBC.fillRect(i + 1, 0, step - 4, jSize);
    // Weft threads
    juAC.fillStyle = `rgb(${138 + tone}, ${114 + tone}, ${80 + tone})`;
    juAC.fillRect(0, i + 1, jSize, step - 4);
    juBC.fillStyle = 'rgba(175, 175, 175, 0.72)';
    juBC.fillRect(0, i + 1, jSize, step - 4);
  }
  // Frayed border mask
  juAlC.clearRect(0, 0, jSize, jSize);
  juAlC.fillStyle = '#ffffff';
  juAlC.fillRect(14, 14, jSize - 28, jSize - 28);
  for (let i = 0; i < jSize; i += 6) {
    const ext = 4 + rngJ() * 11;
    juAlC.fillRect(i, 14 - ext, 3, ext + 2);
    juAlC.fillRect(i, jSize - 14, 3, ext);
    juAlC.fillRect(14 - ext, i, ext + 2, 3);
    juAlC.fillRect(jSize - 14, i, ext, 3);
  }

  const slateMap = finalizeTex(sAlb, true, maxAniso);
  const slateNormalMap = finalizeTex(slateNormalCanvas, false, maxAniso);
  const slateRoughnessMap = finalizeTex(sRgh, false, maxAniso);
  const momoDoughMap = finalizeTex(mAlb, true, maxAniso);
  const momoBumpMap = finalizeTex(mBmp, false, maxAniso);
  const momoRoughnessMap = finalizeTex(mRgh, false, maxAniso);
  const bowlOuterMap = finalizeTex(boC, true, maxAniso);
  const bowlInnerMap = finalizeTex(biC, true, maxAniso, THREE.ClampToEdgeWrapping);
  const chopstickMap = finalizeTex(chC, true, maxAniso);
  const burlapMap = finalizeTex(juAlb, true, maxAniso, THREE.ClampToEdgeWrapping);
  const burlapAlphaMap = finalizeTex(juAlp, false, maxAniso, THREE.ClampToEdgeWrapping);
  const burlapBumpMap = finalizeTex(juBmp, false, maxAniso, THREE.ClampToEdgeWrapping);

  const all = [
    slateMap,
    slateNormalMap,
    slateRoughnessMap,
    momoDoughMap,
    momoBumpMap,
    momoRoughnessMap,
    bowlOuterMap,
    bowlInnerMap,
    chopstickMap,
    burlapMap,
    burlapAlphaMap,
    burlapBumpMap,
  ];

  return {
    slateMap,
    slateNormalMap,
    slateRoughnessMap,
    momoDoughMap,
    momoBumpMap,
    momoRoughnessMap,
    bowlOuterMap,
    bowlInnerMap,
    chopstickMap,
    burlapMap,
    burlapAlphaMap,
    burlapBumpMap,
    dispose() {
      for (const t of all) t.dispose();
    },
  };
}
