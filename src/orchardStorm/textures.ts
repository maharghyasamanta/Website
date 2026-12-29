/**
 * Textures for "Orchard Storm":
 * - Immediate procedural PBR fallbacks (safe on frame 0 and in non-DOM/unit contexts)
 * - Seamless photorealistic macro photo textures loaded from /assets/orchard/
 *   (golden-hour orchard bokeh plate, weathered oak planks, pitted Nagpur mandarin peel,
 *    glistening fresh-cut orange cross-section, glossy veined citrus leaf)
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
  return [c, c.getContext('2d')!];
}

function finishTex(
  tex: THREE.CanvasTexture,
  srgb: boolean,
  maxAniso: number = 4,
  repeat: boolean = false
): THREE.CanvasTexture {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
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
  leafBump: THREE.Texture | null;
  dispose: () => void;
}

/**
 * Loads all photorealistic orchard assets asynchronously and invokes `onAssetReady`
 * as each image completes so materials upgrade smoothly without blocking first paint.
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

  const loadOne = (
    key: Exclude<keyof OrchardPhotoPack, 'dispose'>,
    file: string,
    srgb: boolean,
    repeat: boolean,
    repeatX: number = 1,
    repeatY: number = 1
  ) => {
    loader.load(
      base + file,
      (tex) => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = 4;
        if (repeat) {
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(repeatX, repeatY);
        } else {
          tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        }
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        loadedTextures.push(tex);
        pack[key] = tex;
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
  loadOne('bark', 'bark.jpg', true, true, 3.0, 1.0);
  loadOne('barkBump', 'bark_bump.jpg', false, true, 3.0, 1.0);
  loadOne('barkRough', 'bark_rough.jpg', false, true, 3.0, 1.0);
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

  actx.fillStyle = '#E66E0A';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);
  // Natural citrus waxy-matte roughness (~0.52 base, pitted pores matte)
  rctx.fillStyle = '#888888';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 95; i++) {
    const x = hash2d(i, 1.3) * size;
    const y = hash2d(i, 4.7) * size;
    const rad = size * (0.045 + hash2d(i, 2.9) * 0.085);
    const g = actx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(248,142,26,0.24)' : 'rgba(186,68,4,0.22)');
    g.addColorStop(1, 'rgba(230,110,10,0)');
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

    actx.fillStyle = 'rgba(155,58,4,0.22)';
    actx.beginPath();
    actx.arc(x, y, pr * 0.9, 0, Math.PI * 2);
    actx.fill();

    rctx.fillStyle = 'rgba(185,185,185,0.48)';
    rctx.beginPath();
    rctx.arc(x, y, pr, 0, Math.PI * 2);
    rctx.fill();
  }

  return {
    map: finishTex(new THREE.CanvasTexture(ac), true, 4, true),
    bumpMap: finishTex(new THREE.CanvasTexture(bc), false, 4, true),
    roughnessMap: finishTex(new THREE.CanvasTexture(rc), false, 4, true),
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
  dispose: () => void;
}

export function createOrchardSliceMaps(size: number = 512): OrchardSliceMaps {
  const [ac, actx] = makeCanvas(size, size);
  const [tc, tctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;
  const R = size * 0.485;

  actx.fillStyle = '#F28612';
  actx.fillRect(0, 0, size, size);
  tctx.fillStyle = '#181818';
  tctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  actx.fillStyle = '#FDF4DC';
  actx.beginPath();
  actx.arc(cx, cy, R * 0.91, 0, Math.PI * 2);
  actx.fill();

  const pulpGrad = actx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 0.84);
  pulpGrad.addColorStop(0, '#FFCD62');
  pulpGrad.addColorStop(0.32, '#FA9518');
  pulpGrad.addColorStop(0.8, '#EC6E06');
  pulpGrad.addColorStop(1, '#CC5204');
  actx.fillStyle = pulpGrad;
  actx.beginPath();
  actx.arc(cx, cy, R * 0.835, 0, Math.PI * 2);
  actx.fill();

  const tGrad = tctx.createRadialGradient(cx, cy, R * 0.12, cx, cy, R * 0.84);
  tGrad.addColorStop(0, '#EBEBEB');
  tGrad.addColorStop(0.65, '#FFFFFF');
  tGrad.addColorStop(0.92, '#A5A5A5');
  tGrad.addColorStop(1, '#1A1A1A');
  tctx.fillStyle = tGrad;
  tctx.beginPath();
  tctx.arc(cx, cy, R * 0.83, 0, Math.PI * 2);
  tctx.fill();

  const segs = 10;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const pad = 0.04;
    const vCount = size >= 512 ? 36 : 20;
    for (let v = 0; v < vCount; v++) {
      const f = hash2d(i * 19 + v, 4.1);
      const va = a0 + pad + hash2d(v, i * 7 + 1.1) * (a1 - a0 - pad * 2);
      const vr = R * 0.16 + f * (R * 0.64);
      const vx = cx + Math.cos(va) * vr;
      const vy = cy + Math.sin(va) * vr;
      const rx = (size / 512) * (4.4 + hash2d(v, 7.2) * 4.5);
      const ry = (size / 512) * (1.7 + hash2d(i, v) * 1.6);
      actx.save();
      actx.translate(vx, vy);
      actx.rotate(va);
      actx.fillStyle = v % 2 === 0 ? 'rgba(255,226,125,0.38)' : 'rgba(205,74,4,0.24)';
      actx.beginPath();
      actx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      actx.fill();
      actx.restore();

      bctx.save();
      bctx.translate(vx, vy);
      bctx.rotate(va);
      bctx.fillStyle = 'rgba(210,210,210,0.4)';
      bctx.beginPath();
      bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    }
    actx.strokeStyle = '#FDF4DC';
    actx.lineWidth = Math.max(2, size * 0.012);
    actx.beginPath();
    actx.moveTo(cx + Math.cos(a0) * R * 0.06, cy + Math.sin(a0) * R * 0.06);
    actx.lineTo(cx + Math.cos(a0) * R * 0.90, cy + Math.sin(a0) * R * 0.90);
    actx.stroke();

    tctx.strokeStyle = 'rgba(36,36,36,0.9)';
    tctx.lineWidth = Math.max(2, size * 0.014);
    tctx.beginPath();
    tctx.moveTo(cx + Math.cos(a0) * R * 0.06, cy + Math.sin(a0) * R * 0.06);
    tctx.lineTo(cx + Math.cos(a0) * R * 0.91, cy + Math.sin(a0) * R * 0.91);
    tctx.stroke();
  }

  return {
    map: finishTex(new THREE.CanvasTexture(ac), true, 4),
    thicknessMap: finishTex(new THREE.CanvasTexture(tc), false, 4),
    bumpMap: finishTex(new THREE.CanvasTexture(bc), false, 4),
    dispose: function () {
      this.map.dispose();
      this.thicknessMap.dispose();
      this.bumpMap.dispose();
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
    actx.fillStyle = `rgb(${Math.round(112 * tone)},${Math.round(74 * tone)},${Math.round(42 * tone)})`;
    actx.fillRect(0, y0, size, pH);
    bctx.fillStyle = '#848484';
    bctx.fillRect(0, y0, size, pH);
    rctx.fillStyle = `rgb(${120 + Math.round(hash2d(p, 2.2) * 32)},${120 + Math.round(hash2d(p, 2.2) * 32)},${120 + Math.round(hash2d(p, 2.2) * 32)})`;
    rctx.fillRect(0, y0, size, pH);

    for (let s = 0; s < 52; s++) {
      const sy = y0 + (s / 52) * pH;
      const amp = 1.1 + hash2d(p * 12 + s, 3.3) * 2.6;
      const freq = 0.011 + hash2d(s, p + 4) * 0.012;
      const ph = hash2d(p, s * 2.9) * Math.PI * 2;
      actx.strokeStyle = s % 3 === 0 ? 'rgba(42,24,12,0.34)' : 'rgba(162,114,72,0.20)';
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
      actx.fillStyle = '#26140A';
      actx.fillRect(0, y0 - 2, size, 4);
      bctx.fillStyle = '#222222';
      bctx.fillRect(0, y0 - 2, size, 4);
    }
  }

  return {
    map: finishTex(new THREE.CanvasTexture(ac), true, 4, true),
    bumpMap: finishTex(new THREE.CanvasTexture(bc), false, 4, true),
    roughnessMap: finishTex(new THREE.CanvasTexture(rc), false, 4, true),
    dispose: function () {
      this.map.dispose();
      this.bumpMap.dispose();
      this.roughnessMap.dispose();
    },
  };
}

export interface OrchardLeafMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createOrchardLeafMaps(size: number = 256): OrchardLeafMaps {
  const [ac, actx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const [mc, mctx] = makeCanvas(size, size);

  actx.fillStyle = '#234C22';
  actx.fillRect(0, 0, size, size);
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

  const lg = actx.createLinearGradient(0, 0, size, size);
  lg.addColorStop(0, '#3C7534');
  lg.addColorStop(0.5, '#255024');
  lg.addColorStop(1, '#163417');
  actx.fillStyle = lg;
  actx.fillRect(0, 0, size, size);

  actx.strokeStyle = 'rgba(130, 184, 96, 0.72)';
  actx.lineWidth = Math.max(2, size * 0.018);
  actx.beginPath();
  actx.moveTo(size * 0.5, size * 0.07);
  actx.lineTo(size * 0.5, size * 0.95);
  actx.stroke();

  bctx.strokeStyle = '#E0E0E0';
  bctx.lineWidth = Math.max(2, size * 0.02);
  bctx.beginPath();
  bctx.moveTo(size * 0.5, size * 0.07);
  bctx.lineTo(size * 0.5, size * 0.95);
  bctx.stroke();

  for (let v = 1; v <= 7; v++) {
    const vy = size * (0.14 + v * 0.105);
    const span = size * (0.33 * Math.sin((v / 8) * Math.PI));
    actx.strokeStyle = 'rgba(104,158,78,0.45)';
    actx.lineWidth = Math.max(1, size * 0.009);
    actx.beginPath();
    actx.moveTo(size * 0.5, vy);
    actx.quadraticCurveTo(size * 0.5 - span * 0.5, vy - size * 0.04, size * 0.5 - span, vy - size * 0.08);
    actx.moveTo(size * 0.5, vy);
    actx.quadraticCurveTo(size * 0.5 + span * 0.5, vy - size * 0.04, size * 0.5 + span, vy - size * 0.08);
    actx.stroke();
  }

  const aImg = actx.getImageData(0, 0, size, size);
  const mImg = mctx.getImageData(0, 0, size, size);
  for (let i = 0; i < aImg.data.length; i += 4) {
    aImg.data[i + 3] = mImg.data[i + 3];
  }
  actx.putImageData(aImg, 0, 0);

  return {
    map: finishTex(new THREE.CanvasTexture(ac), true, 4),
    bumpMap: finishTex(new THREE.CanvasTexture(bc), false, 4),
    dispose: function () {
      this.map.dispose();
      this.bumpMap.dispose();
    },
  };
}

export function createJuiceSplashSheetTex(size: number = 256): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const bottom = size * 0.96;

  const bodyGrad = ctx.createRadialGradient(cx, bottom * 0.85, size * 0.05, cx, bottom * 0.45, size * 0.48);
  bodyGrad.addColorStop(0, 'rgba(255, 162, 24, 0.98)');
  bodyGrad.addColorStop(0.55, 'rgba(242, 116, 5, 0.92)');
  bodyGrad.addColorStop(1, 'rgba(220, 82, 4, 0)');
  ctx.fillStyle = bodyGrad;

  ctx.beginPath();
  ctx.moveTo(size * 0.22, bottom);
  ctx.bezierCurveTo(size * 0.14, size * 0.55, size * 0.18, size * 0.28, size * 0.34, size * 0.16);
  ctx.lineTo(size * 0.44, size * 0.32);
  ctx.lineTo(size * 0.52, size * 0.08);
  ctx.lineTo(size * 0.62, size * 0.28);
  ctx.lineTo(size * 0.74, size * 0.18);
  ctx.bezierCurveTo(size * 0.86, size * 0.38, size * 0.85, size * 0.62, size * 0.78, bottom);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 48; i++) {
    const px = size * (0.12 + hash2d(i, 3.1) * 0.76);
    const py = size * (0.04 + hash2d(i, 7.9) * 0.62);
    const rad = 1.6 + hash2d(i, 2.4) * 5.2;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 130, 0.9)' : 'rgba(244, 128, 12, 0.88)';
    ctx.beginPath();
    ctx.ellipse(px, py, rad * 0.75, rad * 1.25, (hash2d(i, 9.1) - 0.5) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  return finishTex(new THREE.CanvasTexture(c), true, 2);
}

export function createOrchardShadowMap(size: number = 256): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  const r = size * 0.5;
  const g = ctx.createRadialGradient(r, r, r * 0.06, r, r, r * 0.96);
  g.addColorStop(0, 'rgba(12, 6, 2, 0.92)');
  g.addColorStop(0.32, 'rgba(12, 6, 2, 0.62)');
  g.addColorStop(0.64, 'rgba(12, 6, 2, 0.22)');
  g.addColorStop(1, 'rgba(12, 6, 2, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return finishTex(new THREE.CanvasTexture(c), true, 1);
}
