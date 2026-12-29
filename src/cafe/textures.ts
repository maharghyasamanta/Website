/**
 * Procedural zero-network textures for the "Midnight Café" Holo Skin 3D scene:
 * - Dark varnished walnut/mahogany wooden counter (albedo, bump, roughness)
 * - Rich tiger-striped espresso crema top for the small ceramic cup
 * - Soft contact shadow ellipse
 * - Wispy steam cloud sprite
 */
import * as THREE from 'three';

export interface CounterWoodMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function createDarkWoodCounterMaps(): CounterWoodMaps {
  const w = 512;
  const h = 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  const plankCount = 4;

  for (let py = 0; py < h; py++) {
    const v = py / h;
    const plankIdx = Math.floor(v * plankCount);
    const plankV = (v * plankCount) % 1;
    const seamDist = Math.min(plankV, 1 - plankV);
    const inSeam = seamDist < 0.022 ? 1 - seamDist / 0.022 : 0;
    const plankTone = 0.88 + hash2(plankIdx, 7.1) * 0.24;

    for (let px = 0; px < w; px++) {
      const u = px / w;
      const idx = (py * w + px) * 4;

      const warp = noise2(u * 4.5 + plankIdx * 3.1, v * 12) * 0.65;
      const grain =
        Math.sin((v * 58 + warp * 5.2 + plankIdx * 11.4) * Math.PI) * 0.5 + 0.5;
      const fine = noise2(u * 44, v * 140 + plankIdx * 17);
      const wave = grain * 0.62 + fine * 0.26 + noise2(u * 6, v * 16) * 0.12;

      const seamDark = 1 - inSeam * 0.68;
      // Rich dark espresso walnut/mahogany palette
      const r = (28 + wave * 34) * plankTone * seamDark;
      const g = (17 + wave * 20) * plankTone * seamDark;
      const b = (13 + wave * 13) * plankTone * seamDark;

      cImg.data[idx] = Math.max(0, Math.min(255, r));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, g));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, b));
      cImg.data[idx + 3] = 255;

      const bump = Math.max(0, Math.min(255, 132 + (wave - 0.5) * 65 - inSeam * 95));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;

      // Varnished bar counter: glossy lacquer highlights (~0.24) with satin grain (~0.48)
      const rough = Math.max(
        48,
        Math.min(210, 64 + (1 - wave) * 58 + inSeam * 90)
      );
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.2, 1.0);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.2, 1.0);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.2, 1.0);
  roughnessMap.needsUpdate = true;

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

export function createEspressoCremaTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px - cx) / (size * 0.5);
      const dy = (py - cy) / (size * 0.5);
      const r = Math.hypot(dx, dy);
      const theta = Math.atan2(dy, dx);
      const swirl = noise2(
        dx * 3.8 + Math.cos(theta + r * 3.6) * 0.9 + 5,
        dy * 3.8 + Math.sin(theta + r * 3.6) * 0.9 + 5
      );
      const tiger = noise2(r * 14 + swirl * 2.5, theta * 2.2 + 7);
      const edgeRing = Math.max(0, Math.min(1, (r - 0.62) / 0.34));
      const cremaMix = Math.max(0, Math.min(1, 0.25 + swirl * 0.52 + edgeRing * 0.35 + tiger * 0.22));
      const idx = (py * size + px) * 4;
      img.data[idx] = Math.round(42 + cremaMix * 138);
      img.data[idx + 1] = Math.round(22 + cremaMix * 78);
      img.data[idx + 2] = Math.round(11 + cremaMix * 32);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle soft foam meniscus highlight near the rim
  const grad = ctx.createRadialGradient(cx * 0.85, cy * 0.82, size * 0.08, cx, cy, size * 0.5);
  grad.addColorStop(0, 'rgba(255, 224, 178, 0.08)');
  grad.addColorStop(0.84, 'rgba(186, 118, 56, 0.0)');
  grad.addColorStop(0.95, 'rgba(232, 178, 112, 0.26)');
  grad.addColorStop(1, 'rgba(65, 34, 16, 0.4)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const r = size * 0.5;
  const g = ctx.createRadialGradient(r, r, r * 0.08, r, r, r);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  g.addColorStop(0.45, 'rgba(0, 0, 0, 0.34)');
  g.addColorStop(0.78, 'rgba(0, 0, 0, 0.08)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createSoftSteamTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const lobes: ReadonlyArray<[number, number, number, number]> = [
    [0.50, 0.50, 0.44, 0.72],
    [0.39, 0.46, 0.30, 0.50],
    [0.61, 0.42, 0.28, 0.46],
    [0.48, 0.62, 0.26, 0.42],
  ];
  for (const [lx, ly, lr, alpha] of lobes) {
    const cx = lx * size;
    const cy = ly * size;
    const r = lr * size;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(255, 250, 244, ${alpha})`);
    g.addColorStop(0.45, `rgba(248, 240, 232, ${alpha * 0.48})`);
    g.addColorStop(0.82, `rgba(235, 228, 224, ${alpha * 0.10})`);
    g.addColorStop(1, 'rgba(235, 228, 224, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
