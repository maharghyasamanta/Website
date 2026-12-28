/**
 * Procedural PBR canvas textures for the "Nagpur Sunrise" Holo Skin.
 * Zero external network assets; works deterministically offline.
 */
import * as THREE from 'three';

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTex(tex: THREE.CanvasTexture, srgb: boolean, maxAniso = 4): THREE.CanvasTexture {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export interface OrangeSliceTextureSet {
  map: THREE.CanvasTexture;
  thicknessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createOrangeSliceMaps(size: number = 512): OrangeSliceTextureSet {
  const [albedoC, actx] = makeCanvas(size, size);
  const [thickC, tctx] = makeCanvas(size, size);
  const [bumpC, bctx] = makeCanvas(size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;
  const R = size * 0.485;

  // Base fill
  actx.fillStyle = '#EE7B14';
  actx.fillRect(0, 0, size, size);
  tctx.fillStyle = '#000000';
  tctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Outer pitted peel ring
  const peelGrad = actx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R);
  peelGrad.addColorStop(0, '#E36B0D');
  peelGrad.addColorStop(1, '#CC5805');
  actx.fillStyle = peelGrad;
  actx.beginPath();
  actx.arc(cx, cy, R, 0, Math.PI * 2);
  actx.fill();

  // White pith ring
  actx.fillStyle = '#FCF4DF';
  actx.beginPath();
  actx.arc(cx, cy, R * 0.905, 0, Math.PI * 2);
  actx.fill();

  // Inner pulp ring base
  const pulpGrad = actx.createRadialGradient(cx, cy, R * 0.08, cx, cy, R * 0.84);
  pulpGrad.addColorStop(0, '#F6C25A');
  pulpGrad.addColorStop(0.28, '#F89B22');
  pulpGrad.addColorStop(0.75, '#EB6E0C');
  pulpGrad.addColorStop(1, '#D85E08');
  actx.fillStyle = pulpGrad;
  actx.beginPath();
  actx.arc(cx, cy, R * 0.835, 0, Math.PI * 2);
  actx.fill();

  // Thickness map: brightest (thinnest/most translucent) inside juice vesicles, dark on pith/peel
  tctx.fillStyle = '#181818';
  tctx.beginPath();
  tctx.arc(cx, cy, R * 0.92, 0, Math.PI * 2);
  tctx.fill();

  const thickGrad = tctx.createRadialGradient(cx, cy, R * 0.14, cx, cy, R * 0.83);
  thickGrad.addColorStop(0, '#E6E6E6');
  thickGrad.addColorStop(0.65, '#FFFFFF');
  thickGrad.addColorStop(0.95, '#B0B0B0');
  thickGrad.addColorStop(1, '#202020');
  tctx.fillStyle = thickGrad;
  tctx.beginPath();
  tctx.arc(cx, cy, R * 0.825, 0, Math.PI * 2);
  tctx.fill();

  // 10 crisp radial orange segments with tiny juice vesicles
  const segments = 10;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const pad = 0.042;
    const rIn = R * 0.145;
    const rOut = R * 0.815;

    // Slight tonal variation per segment
    const shade = 0.9 + hash2d(i, 3.1) * 0.2;
    const gSeg = actx.createRadialGradient(cx, cy, rIn, cx, cy, rOut);
    gSeg.addColorStop(0, `rgba(255, 198, 72, ${0.88 * shade})`);
    gSeg.addColorStop(0.55, `rgba(244, 134, 20, ${0.95})`);
    gSeg.addColorStop(1, `rgba(218, 92, 10, ${0.96})`);
    actx.fillStyle = gSeg;
    actx.beginPath();
    actx.arc(cx, cy, rOut, a0 + pad, a1 - pad);
    actx.arc(cx, cy, rIn, a1 - pad * 2.1, a0 + pad * 2.1, true);
    actx.closePath();
    actx.fill();

    // Raised translucent juice vesicles (cells) radiating within segment
    const vesicleCount = size >= 512 ? 42 : 24;
    for (let v = 0; v < vesicleCount; v++) {
      const f = hash2d(i * 17 + v, 5.7);
      const fracA = 0.08 + hash2d(v, i * 11 + 1.3) * 0.84;
      const va = a0 + pad + fracA * (a1 - a0 - pad * 2);
      const vr = rIn + 6 + f * (rOut - rIn - 12);
      const vx = cx + Math.cos(va) * vr;
      const vy = cy + Math.sin(va) * vr;
      const rx = (size / 512) * (4.5 + hash2d(v, 9.2) * 5.0);
      const ry = (size / 512) * (1.8 + hash2d(i, v) * 1.6);

      actx.save();
      actx.translate(vx, vy);
      actx.rotate(va);
      actx.fillStyle =
        v % 2 === 0 ? 'rgba(255, 224, 128, 0.34)' : 'rgba(215, 86, 6, 0.24)';
      actx.beginPath();
      actx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      actx.fill();
      actx.restore();

      bctx.save();
      bctx.translate(vx, vy);
      bctx.rotate(va);
      bctx.fillStyle = v % 3 === 0 ? 'rgba(215,215,215,0.45)' : 'rgba(175,175,175,0.35)';
      bctx.beginPath();
      bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    }

    // Creamy white dividing membrane
    actx.strokeStyle = '#FCF1D6';
    actx.lineWidth = Math.max(2, size * 0.011);
    actx.beginPath();
    actx.moveTo(cx + Math.cos(a0) * R * 0.06, cy + Math.sin(a0) * R * 0.06);
    actx.lineTo(cx + Math.cos(a0) * R * 0.89, cy + Math.sin(a0) * R * 0.89);
    actx.stroke();

    // Membrane blocks translucency slightly in thickness map
    tctx.strokeStyle = 'rgba(42, 42, 42, 0.9)';
    tctx.lineWidth = Math.max(2, size * 0.013);
    tctx.beginPath();
    tctx.moveTo(cx + Math.cos(a0) * R * 0.06, cy + Math.sin(a0) * R * 0.06);
    tctx.lineTo(cx + Math.cos(a0) * R * 0.91, cy + Math.sin(a0) * R * 0.91);
    tctx.stroke();

    bctx.strokeStyle = '#B8B8B8';
    bctx.lineWidth = Math.max(2, size * 0.011);
    bctx.beginPath();
    bctx.moveTo(cx + Math.cos(a0) * R * 0.06, cy + Math.sin(a0) * R * 0.06);
    bctx.lineTo(cx + Math.cos(a0) * R * 0.89, cy + Math.sin(a0) * R * 0.89);
    bctx.stroke();
  }

  // Fluffy center pith star
  actx.fillStyle = '#FDF6E3';
  actx.beginPath();
  actx.arc(cx, cy, R * 0.125, 0, Math.PI * 2);
  actx.fill();
  tctx.fillStyle = '#2A2A2A';
  tctx.beginPath();
  tctx.arc(cx, cy, R * 0.125, 0, Math.PI * 2);
  tctx.fill();

  const map = configureTex(new THREE.CanvasTexture(albedoC), true);
  const thicknessMap = configureTex(new THREE.CanvasTexture(thickC), false);
  const bumpMap = configureTex(new THREE.CanvasTexture(bumpC), false);
  return {
    map,
    thicknessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      thicknessMap.dispose();
      bumpMap.dispose();
    },
  };
}

export interface OrangePeelTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createOrangePeelMaps(size: number = 256): OrangePeelTextureSet {
  const [albedoC, actx] = makeCanvas(size, size);
  const [bumpC, bctx] = makeCanvas(size, size);
  const [roughC, rctx] = makeCanvas(size, size);

  actx.fillStyle = '#E87311';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#929292';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#7A7A7A';
  rctx.fillRect(0, 0, size, size);

  // Subtle dappled ripe citrus colour variation
  for (let i = 0; i < 90; i++) {
    const x = hash2d(i, 1.1) * size;
    const y = hash2d(i, 2.7) * size;
    const rad = size * (0.04 + hash2d(i, 4.3) * 0.08);
    const g = actx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(255,155,34,0.22)' : 'rgba(196,78,6,0.18)');
    g.addColorStop(1, 'rgba(232,115,17,0)');
    actx.fillStyle = g;
    actx.beginPath();
    actx.arc(x, y, rad, 0, Math.PI * 2);
    actx.fill();
  }

  // Oil-gland dimples (pitted Nagpur mandarin rind)
  const pores = Math.round((size / 256) * 900);
  for (let i = 0; i < pores; i++) {
    const x = hash2d(i * 3.1, 7.7) * size;
    const y = hash2d(i * 2.3, 13.4) * size;
    const pr = 1.0 + hash2d(i, 5.1) * 1.8;
    bctx.fillStyle = 'rgba(38, 38, 38, 0.55)';
    bctx.beginPath();
    bctx.arc(x, y, pr, 0, Math.PI * 2);
    bctx.fill();

    actx.fillStyle = 'rgba(175, 72, 6, 0.16)';
    actx.beginPath();
    actx.arc(x, y, pr * 0.9, 0, Math.PI * 2);
    actx.fill();

    rctx.fillStyle = 'rgba(165, 165, 165, 0.42)';
    rctx.beginPath();
    rctx.arc(x, y, pr, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = configureTex(new THREE.CanvasTexture(albedoC), true);
  const bumpMap = configureTex(new THREE.CanvasTexture(bumpC), false);
  const roughnessMap = configureTex(new THREE.CanvasTexture(roughC), false);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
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

export interface WoodenCrateTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createWoodenCrateMaps(size: number = 512): WoodenCrateTextureSet {
  const [albedoC, actx] = makeCanvas(size, size);
  const [bumpC, bctx] = makeCanvas(size, size);
  const [roughC, rctx] = makeCanvas(size, size);

  const plankCount = 5;
  const plankH = size / plankCount;

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const tone = 0.86 + hash2d(p, 2.4) * 0.28;
    const r = Math.round(64 * tone);
    const g = Math.round(42 * tone);
    const b = Math.round(27 * tone);
    actx.fillStyle = `rgb(${r},${g},${b})`;
    actx.fillRect(0, y0, size, plankH);

    bctx.fillStyle = '#888888';
    bctx.fillRect(0, y0, size, plankH);

    // Satin-wet base roughness (darker = glossier wet streaks)
    rctx.fillStyle = `rgb(${95 + Math.round(hash2d(p, 8.1) * 32)},${95 + Math.round(hash2d(p, 8.1) * 32)},${95 + Math.round(hash2d(p, 8.1) * 32)})`;
    rctx.fillRect(0, y0, size, plankH);

    // Fine wood grain fibers
    for (let s = 0; s < 58; s++) {
      const sy = y0 + (s / 58) * plankH;
      const amp = 1.2 + hash2d(p * 10 + s, 4.9) * 3.0;
      const freq = 0.012 + hash2d(s, p + 1) * 0.014;
      const ph = hash2d(p, s * 3.7) * Math.PI * 2;
      actx.strokeStyle =
        s % 3 === 0 ? 'rgba(28, 16, 9, 0.28)' : 'rgba(116, 76, 46, 0.16)';
      actx.lineWidth = 1 + hash2d(s, 9.4) * 1.4;
      actx.beginPath();
      for (let x = 0; x <= size; x += 12) {
        const yy = sy + Math.sin(x * freq + ph) * amp;
        if (x === 0) actx.moveTo(x, yy);
        else actx.lineTo(x, yy);
      }
      actx.stroke();

      bctx.strokeStyle =
        s % 2 === 0 ? 'rgba(65,65,65,0.28)' : 'rgba(165,165,165,0.18)';
      bctx.lineWidth = 1.2;
      bctx.beginPath();
      for (let x = 0; x <= size; x += 12) {
        const yy = sy + Math.sin(x * freq + ph) * amp;
        if (x === 0) bctx.moveTo(x, yy);
        else bctx.lineTo(x, yy);
      }
      bctx.stroke();
    }

    // Damp patches across the crate top
    for (let d = 0; d < 6; d++) {
      const dx = hash2d(p * 7 + d, 11.2) * size;
      const dy = y0 + (0.2 + hash2d(d, p * 5.3) * 0.6) * plankH;
      const dr = size * (0.08 + hash2d(d, p + 3) * 0.1);
      const rg = rctx.createRadialGradient(dx, dy, 0, dx, dy, dr);
      rg.addColorStop(0, 'rgba(32,32,32,0.75)'); // glossy wet puddle
      rg.addColorStop(1, 'rgba(105,105,105,0)');
      rctx.fillStyle = rg;
      rctx.beginPath();
      rctx.arc(dx, dy, dr, 0, Math.PI * 2);
      rctx.fill();

      const ag = actx.createRadialGradient(dx, dy, 0, dx, dy, dr);
      ag.addColorStop(0, 'rgba(18, 10, 6, 0.25)');
      ag.addColorStop(1, 'rgba(18, 10, 6, 0)');
      actx.fillStyle = ag;
      actx.beginPath();
      actx.arc(dx, dy, dr, 0, Math.PI * 2);
      actx.fill();
    }

    // Plank seam groove
    if (p > 0) {
      actx.fillStyle = '#180E08';
      actx.fillRect(0, y0 - 2.5, size, 5);
      bctx.fillStyle = '#181818';
      bctx.fillRect(0, y0 - 2.5, size, 5);
      rctx.fillStyle = '#383838';
      rctx.fillRect(0, y0 - 2.5, size, 5);
    }
  }

  const map = configureTex(new THREE.CanvasTexture(albedoC), true);
  const bumpMap = configureTex(new THREE.CanvasTexture(bumpC), false);
  const roughnessMap = configureTex(new THREE.CanvasTexture(roughC), false);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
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

export interface CitrusLeafTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createCitrusLeafMaps(size: number = 256): CitrusLeafTextureSet {
  const [albedoC, actx] = makeCanvas(size, size);
  const [bumpC, bctx] = makeCanvas(size, size);

  actx.clearRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Fill background with deep green so mipmaps never bleed white halos around alpha edge
  actx.fillStyle = '#1D3E1F';
  actx.fillRect(0, 0, size, size);

  // Draw leaf body gradient (alpha inside mask will be carved by destination-in or direct alpha fill)
  const [maskC, mctx] = makeCanvas(size, size);
  mctx.clearRect(0, 0, size, size);
  mctx.fillStyle = '#ffffff';
  mctx.beginPath();
  mctx.moveTo(size * 0.5, size * 0.04);
  mctx.bezierCurveTo(size * 0.86, size * 0.24, size * 0.90, size * 0.68, size * 0.5, size * 0.95);
  mctx.bezierCurveTo(size * 0.10, size * 0.68, size * 0.14, size * 0.24, size * 0.5, size * 0.04);
  mctx.closePath();
  mctx.fill();

  const lg = actx.createLinearGradient(0, 0, size, size);
  lg.addColorStop(0, '#2B5B28');
  lg.addColorStop(0.5, '#1D3F1E');
  lg.addColorStop(1, '#122914');
  actx.fillStyle = lg;
  actx.fillRect(0, 0, size, size);

  // Central midrib & lateral veins
  actx.strokeStyle = 'rgba(98, 152, 78, 0.72)';
  actx.lineWidth = Math.max(2, size * 0.018);
  actx.beginPath();
  actx.moveTo(size * 0.5, size * 0.06);
  actx.lineTo(size * 0.5, size * 0.94);
  actx.stroke();

  bctx.strokeStyle = '#E0E0E0';
  bctx.lineWidth = Math.max(2, size * 0.02);
  bctx.beginPath();
  bctx.moveTo(size * 0.5, size * 0.06);
  bctx.lineTo(size * 0.5, size * 0.94);
  bctx.stroke();

  for (let v = 1; v <= 7; v++) {
    const vy = size * (0.12 + v * 0.105);
    const span = size * (0.34 * Math.sin((v / 8) * Math.PI));
    actx.strokeStyle = 'rgba(78, 128, 62, 0.42)';
    actx.lineWidth = Math.max(1, size * 0.008);
    actx.beginPath();
    actx.moveTo(size * 0.5, vy);
    actx.quadraticCurveTo(size * 0.5 - span * 0.55, vy - size * 0.04, size * 0.5 - span, vy - size * 0.08);
    actx.moveTo(size * 0.5, vy);
    actx.quadraticCurveTo(size * 0.5 + span * 0.55, vy - size * 0.04, size * 0.5 + span, vy - size * 0.08);
    actx.stroke();

    bctx.strokeStyle = 'rgba(200,200,200,0.45)';
    bctx.lineWidth = Math.max(1, size * 0.009);
    bctx.beginPath();
    bctx.moveTo(size * 0.5, vy);
    bctx.quadraticCurveTo(size * 0.5 - span * 0.55, vy - size * 0.04, size * 0.5 - span, vy - size * 0.08);
    bctx.moveTo(size * 0.5, vy);
    bctx.quadraticCurveTo(size * 0.5 + span * 0.55, vy - size * 0.04, size * 0.5 + span, vy - size * 0.08);
    bctx.stroke();
  }

  // Copy crisp leaf alpha channel from mask
  const aImg = actx.getImageData(0, 0, size, size);
  const mImg = mctx.getImageData(0, 0, size, size);
  for (let i = 0; i < aImg.data.length; i += 4) {
    aImg.data[i + 3] = mImg.data[i + 3];
  }
  actx.putImageData(aImg, 0, 0);

  const map = configureTex(new THREE.CanvasTexture(albedoC), true);
  const bumpMap = configureTex(new THREE.CanvasTexture(bumpC), false);
  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

export function createSoftGlowSprite(size: number = 128): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  const r = size * 0.5;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,252,240,0.68)');
  g.addColorStop(0.62, 'rgba(255,244,218,0.18)');
  g.addColorStop(1, 'rgba(255,244,218,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return configureTex(new THREE.CanvasTexture(c), true, 1);
}

export function createContactShadowMap(size: number = 256): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  const r = size * 0.5;
  const g = ctx.createRadialGradient(r, r, r * 0.14, r, r, r * 0.94);
  g.addColorStop(0, 'rgba(10, 6, 4, 0.85)');
  g.addColorStop(0.42, 'rgba(10, 6, 4, 0.52)');
  g.addColorStop(0.75, 'rgba(10, 6, 4, 0.14)');
  g.addColorStop(1, 'rgba(10, 6, 4, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return configureTex(new THREE.CanvasTexture(c), true, 1);
}
