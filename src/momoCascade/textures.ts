/**
 * Procedural PBR textures for "Chilli Oil Cascade" night street-stall stage.
 * Zero external image dependencies. Non-emissive albedo stays inside [0.03, 0.90].
 */
import * as THREE from 'three';
import { mulberry32 } from './simulation';

export interface MomoCascadeTexturePack {
  bambooMap: THREE.CanvasTexture;
  bambooNormalMap: THREE.CanvasTexture;
  counterMap: THREE.CanvasTexture;
  counterRoughnessMap: THREE.CanvasTexture;
  oilNormalMap: THREE.CanvasTexture;
  oilPoolMap: THREE.CanvasTexture;
  bokehDiscMap: THREE.CanvasTexture;
  steamPuffMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalize(c: HTMLCanvasElement, srgb: boolean, wrap: THREE.Wrapping = THREE.RepeatWrapping): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = wrap;
  t.wrapT = wrap;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function heightToNormal(heightCanvas: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [nC, nCtx] = makeCanvas(w, h);
  const dst = nCtx.createImageData(w, h);
  const out = dst.data;
  const sample = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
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
  return nC;
}

export function createMomoCascadeTexturePack(): MomoCascadeTexturePack {
  // 1. Woven bamboo steamer (#c9a66b) + weave normal map
  const [bAlb, bAC] = makeCanvas(512, 512);
  const [bHgt, bHC] = makeCanvas(512, 512);
  const rngB = mulberry32(4001);
  bAC.fillStyle = '#a8844c';
  bAC.fillRect(0, 0, 512, 512);
  bHC.fillStyle = '#606060';
  bHC.fillRect(0, 0, 512, 512);
  const band = 16;
  for (let y = 0; y < 512; y += band) {
    for (let x = 0; x < 512; x += band) {
      const over = ((x / band) + (y / band)) % 2 === 0;
      const d = Math.floor((rngB() - 0.5) * 18);
      if (over) {
        bAC.fillStyle = `rgb(${201 + d}, ${166 + d}, ${107 + d})`;
        bAC.fillRect(x, y + 1, band, band - 2);
        bHC.fillStyle = 'rgb(210, 210, 210)';
        bHC.fillRect(x, y + 1, band, band - 2);
      } else {
        bAC.fillStyle = `rgb(${176 + d}, ${140 + d}, ${88 + d})`;
        bAC.fillRect(x + 1, y, band - 2, band);
        bHC.fillStyle = 'rgb(142, 142, 142)';
        bHC.fillRect(x + 1, y, band - 2, band);
      }
    }
  }
  const bambooNormC = heightToNormal(bHgt, 2.4);

  // 2. Dark weathered timber street-stall counter
  const [cAlb, cAC] = makeCanvas(512, 512);
  const [cRgh, cRC] = makeCanvas(512, 512);
  const rngC = mulberry32(4009);
  cAC.fillStyle = '#241c18';
  cAC.fillRect(0, 0, 512, 512);
  cRC.fillStyle = '#bdbdbd';
  cRC.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 3) {
    const shade = Math.sin(y * 0.08) * 6 + (rngC() - 0.5) * 10;
    cAC.fillStyle = `rgba(${Math.round(42 + shade)}, ${Math.round(33 + shade * 0.8)}, ${Math.round(28 + shade * 0.7)}, 0.55)`;
    cAC.fillRect(0, y, 512, 3);
    const rv = 155 + Math.floor(rngC() * 55);
    cRC.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.45)`;
    cRC.fillRect(0, y, 512, 3);
  }
  // Faint oil sheen patches on weathered wood
  for (let i = 0; i < 40; i++) {
    const x = rngC() * 512;
    const y = rngC() * 512;
    const r = 12 + rngC() * 38;
    const rg = cRC.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(65, 65, 65, 0.42)');
    rg.addColorStop(1, 'rgba(180, 180, 180, 0)');
    cRC.fillStyle = rg;
    cRC.beginPath();
    cRC.arc(x, y, r, 0, Math.PI * 2);
    cRC.fill();
  }

  // 3. Scrolling chilli oil stream normal map
  const [oHgt, oHC] = makeCanvas(256, 256);
  const rngO = mulberry32(4021);
  oHC.fillStyle = '#808080';
  oHC.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    const x = rngO() * 256;
    const y = rngO() * 256;
    const rx = 10 + rngO() * 18;
    const ry = 28 + rngO() * 52;
    const v = 90 + Math.floor(rngO() * 90);
    oHC.fillStyle = `rgba(${v}, ${v}, ${v}, 0.32)`;
    oHC.beginPath();
    oHC.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    oHC.fill();
  }
  const oilNormC = heightToNormal(oHgt, 2.2);

  // 4. Glossy spreading chilli-oil pool decal
  const [pC, pCtx] = makeCanvas(256, 256);
  const rngP = mulberry32(4033);
  pCtx.clearRect(0, 0, 256, 256);
  const pg = pCtx.createRadialGradient(128, 128, 18, 128, 128, 118);
  pg.addColorStop(0.0, 'rgba(140, 28, 14, 0.90)');
  pg.addColorStop(0.65, 'rgba(194, 56, 26, 0.78)');
  pg.addColorStop(0.92, 'rgba(140, 28, 14, 0.42)');
  pg.addColorStop(1.0, 'rgba(140, 28, 14, 0)');
  pCtx.fillStyle = pg;
  pCtx.beginPath();
  pCtx.arc(128, 128, 118, 0, Math.PI * 2);
  pCtx.fill();
  for (let i = 0; i < 85; i++) {
    const a = rngP() * Math.PI * 2;
    const r = rngP() * 96;
    pCtx.fillStyle = rngP() > 0.35 ? 'rgba(92, 16, 8, 0.85)' : 'rgba(218, 164, 78, 0.72)';
    pCtx.beginPath();
    pCtx.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 1.5 + rngP() * 3.5, 0, Math.PI * 2);
    pCtx.fill();
  }

  // 5. Warm bokeh string-light disc
  const [kC, kCtx] = makeCanvas(128, 128);
  const kg = kCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  kg.addColorStop(0.0, 'rgba(255, 224, 168, 0.95)');
  kg.addColorStop(0.45, 'rgba(248, 178, 76, 0.55)');
  kg.addColorStop(0.82, 'rgba(218, 112, 34, 0.14)');
  kg.addColorStop(1.0, 'rgba(218, 112, 34, 0)');
  kCtx.fillStyle = kg;
  kCtx.fillRect(0, 0, 128, 128);

  // 6. Warm-tinted soft steam puff
  const [sC, sCtx] = makeCanvas(128, 128);
  const sg = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sg.addColorStop(0.0, 'rgba(240, 214, 186, 0.72)');
  sg.addColorStop(0.5, 'rgba(220, 186, 152, 0.34)');
  sg.addColorStop(1.0, 'rgba(180, 146, 118, 0)');
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, 128, 128);

  const bambooMap = finalize(bAlb, true);
  const bambooNormalMap = finalize(bambooNormC, false);
  const counterMap = finalize(cAlb, true);
  const counterRoughnessMap = finalize(cRgh, false);
  const oilNormalMap = finalize(oilNormC, false);
  const oilPoolMap = finalize(pC, true, THREE.ClampToEdgeWrapping);
  const bokehDiscMap = finalize(kC, true, THREE.ClampToEdgeWrapping);
  const steamPuffMap = finalize(sC, true, THREE.ClampToEdgeWrapping);

  const all = [
    bambooMap,
    bambooNormalMap,
    counterMap,
    counterRoughnessMap,
    oilNormalMap,
    oilPoolMap,
    bokehDiscMap,
    steamPuffMap,
  ];
  return {
    bambooMap,
    bambooNormalMap,
    counterMap,
    counterRoughnessMap,
    oilNormalMap,
    oilPoolMap,
    bokehDiscMap,
    steamPuffMap,
    dispose() {
      for (const t of all) t.dispose();
    },
  };
}
