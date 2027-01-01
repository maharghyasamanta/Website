/**
 * Deterministic, seamless procedural textures for the Campa Cola "Glacial Shatter"
 * FREEZE LOOK rebuild.
 *
 * Study credits (see THIRD_PARTY_NOTICES.md):
 * - Macro hammered-glass relief: periodic domain-warped fBM + softened Worley cells
 *   inspired by `gokayfem/glsl-studies` `sculpt/lib/05_hammered.glsl`.
 * - Micro crystalline grain: multi-scale frost noise inspired by `materials/lib/09_frost.glsl`.
 * - Beads / ice nodules: spherical-cap droplet height & normals inspired by
 *   `materials/lib/18_dew.glsl` and `skin/lib/08_wet_sweat_beads_on_skin.glsl`.
 *
 * Strictly NO line-drawn frost veins / strokes — frost is grain, relief, and blur only.
 * The Voronoi fracture map is sampled ONLY for post-impact shatter (t >= 2.0 s).
 */
import * as THREE from 'three';
import { createSeededRng } from './simulation';

export interface GlacialTexturePack {
  macroReliefMap: THREE.DataTexture;
  microGrainMap: THREE.DataTexture;
  beadReliefMap: THREE.DataTexture;
  fractureMap: THREE.DataTexture;
  slateMap: THREE.CanvasTexture;
  slateBumpMap: THREE.CanvasTexture;
  slateRoughnessMap: THREE.CanvasTexture;
  mistSpriteMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/** Fast deterministic periodic 2D integer hash returning [0, 1). */
function hash2Periodic(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Seamless tileable value noise over [0, 1)^2 with given integer lattice period. */
function tileValueNoise(u: number, v: number, period: number, seed: number): number {
  const fx = u * period;
  const fy = v * period;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fade(fx - ix);
  const ty = fade(fy - iy);

  const a = hash2Periodic(ix, iy, period, seed);
  const b = hash2Periodic(ix + 1, iy, period, seed);
  const c = hash2Periodic(ix, iy + 1, period, seed);
  const d = hash2Periodic(ix + 1, iy + 1, period, seed);

  const ab = a + (b - a) * tx;
  const cd = c + (d - c) * tx;
  return ab + (cd - ab) * ty;
}

function tileFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += tileValueNoise(u, v, p, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

/** Bake tangent-space Sobel normal (RGB) + height (A) from a tileable height buffer. */
function packSobelNormalAndHeight(
  height: Float32Array,
  size: number,
  strength: number
): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const mask = size - 1;
  const isPow2 = (size & mask) === 0;
  const at = (x: number, y: number): number => {
    const wx = isPow2 ? x & mask : ((x % size) + size) % size;
    const wy = isPow2 ? y & mask : ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const gx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const gy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const gz = 1.0;
      const invLen = 1.0 / Math.hypot(gx, gy, gz);

      const nx = -gx * invLen;
      const ny = -gy * invLen;
      const nz = gz * invLen;

      const idx = (y * size + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = Math.round(Math.max(0, Math.min(1, height[y * size + x])) * 255);
    }
  }
  return out;
}

function makeTileableDataTexture(
  data: Uint8Array,
  size: number,
  maxAniso: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/**
 * MACRO RELIEF (Reference A target):
 * Soft, continuous, low-contrast hammered-glass / rippled-ice undulations.
 * Uses pure periodic domain-warped fBM + soft smoothstepped sinusoidal waves
 * (NO sharp Voronoi cell ridges / polygonal cobbles!).
 */
function buildMacroReliefMap(size: number, maxAniso: number): THREE.DataTexture {
  const height = new Float32Array(size * size);
  const invSize = 1 / size;
  const twoPi = Math.PI * 2;

  for (let py = 0; py < size; py++) {
    const v = py * invSize;
    for (let px = 0; px < size; px++) {
      const u = px * invSize;

      // Soft periodic domain warp (completely C2-smooth, zero angular kinks)
      const wx = tileFbm(u + 0.13, v + 0.29, 4, 3, 101) - 0.5;
      const wy = tileFbm(u + 0.61, v + 0.07, 4, 3, 211) - 0.5;
      const wu = u + wx * 0.11;
      const wv = v + wy * 0.11;

      // Multi-scale undulating hammered-glass ripples
      const broad = tileFbm(wu, wv, 8, 3, 307);
      const med = tileFbm(wu + 0.37, wv - 0.19, 16, 3, 509);
      const fine = tileFbm(wu - 0.21, wv + 0.43, 32, 2, 701);

      // Gentle directional glass-sheet wave modulation
      const wave =
        0.5 +
        0.25 * Math.sin(twoPi * (wu * 5.0 + wx * 1.4)) * Math.cos(twoPi * (wv * 4.0 + wy * 1.2)) +
        0.15 * Math.sin(twoPi * (wu * 9.0 - wv * 7.0 + med * 0.8));

      height[py * size + px] = Math.max(
        0,
        Math.min(1, broad * 0.34 + med * 0.32 + fine * 0.22 + wave * 0.12)
      );
    }
  }

  // Tactile hammered-glass undulations (C2-smooth fBM, zero polygonal Voronoi kinks)
  const packed = packSobelNormalAndHeight(height, size, 1.48);
  return makeTileableDataTexture(packed, size, maxAniso);
}

/**
 * MICRO GRAIN (Reference B target):
 * Fine crystalline frost grain & granular ice stipple noise.
 * RGB = tangent-space normal, A = grain height/density mask.
 */
function buildMicroGrainMap(size: number, maxAniso: number): THREE.DataTexture {
  const height = new Float32Array(size * size);
  const invSize = 1 / size;

  for (let py = 0; py < size; py++) {
    const v = py * invSize;
    for (let px = 0; px < size; px++) {
      const u = px * invSize;

      const patch = tileValueNoise(u, v, 24, 613);
      const coarse = tileValueNoise(u + 0.11, v + 0.47, 48, 811);
      const mid = tileValueNoise(u + 0.37, v + 0.19, 96, 919);
      const fine = hash2Periodic(px, py, size, 1201);
      const specks = Math.pow(fine, 2.2) * (0.5 + 0.5 * mid);
      const grain = mid * 0.42 + coarse * 0.30 + fine * 0.28;
      const clump = Math.max(0, Math.min(1, (patch - 0.22) * 1.35));

      height[py * size + px] = Math.max(
        0,
        Math.min(1, clump * 0.28 + grain * 0.54 + specks * 0.42)
      );
    }
  }

  const packed = packSobelNormalAndHeight(height, size, 1.45);
  return makeTileableDataTexture(packed, size, maxAniso);
}

/**
 * BEAD / NODULE RELIEF (Reference B target):
 * Dense tiny spherical-cap frozen droplets & ice nodules with crisp dome normals.
 * Gated off cleanly in the shader at stepDown >= 2.
 */
function buildBeadReliefMap(size: number, beadCount: number, maxAniso: number): THREE.DataTexture {
  const height = new Float32Array(size * size);
  const rng = createSeededRng(90437);

  const count = Math.max(120, beadCount * 6);
  const beads: Array<{ u: number; v: number; r: number; h: number }> = [];
  for (let i = 0; i < count; i++) {
    const isMed = i < Math.round(count * 0.16);
    const r = isMed ? 0.011 + rng() * 0.010 : 0.004 + rng() * 0.006;
    beads.push({
      u: rng(),
      v: rng(),
      r,
      h: isMed ? 0.72 + rng() * 0.24 : 0.45 + rng() * 0.45,
    });
  }

  for (let i = 0; i < beads.length; i++) {
    const b = beads[i];
    const rPx = Math.max(1, Math.ceil(b.r * size));
    const cx = Math.floor(b.u * size);
    const cy = Math.floor(b.v * size);
    const invR = 1 / (b.r * size);

    for (let dy = -rPx; dy <= rPx; dy++) {
      const py = (((cy + dy) % size) + size) % size;
      const ny = dy * invR;
      for (let dx = -rPx; dx <= rPx; dx++) {
        const nx = dx * invR;
        const d2 = nx * nx + ny * ny;
        if (d2 >= 1.0) continue;
        const dome = Math.sqrt(1.0 - d2) * b.h;
        const px = (((cx + dx) % size) + size) % size;
        const idx = py * size + px;
        if (dome > height[idx]) {
          height[idx] = dome;
        }
      }
    }
  }

  const packed = packSobelNormalAndHeight(height, size, 2.25);
  return makeTileableDataTexture(packed, size, maxAniso);
}

/**
 * Generates irregular organic Voronoi shatter fracture map centered near the can (0.5, 0.5).
 * Sampled STRICTLY at/after impact (t >= 2.0 s) — NEVER drawn before impact!
 * - R channel = delicate white-blue scattering fissure profile
 * - G channel = radial release threshold (0 near center -> 1 toward outer frame corners)
 * - B channel = per-cell random ID for shard angle shift
 */
function buildFractureMap(size: number, maxAniso: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = createSeededRng(73107);

  const seeds: Array<{ x: number; y: number; dist: number; id: number }> = [];
  const rings = [
    { count: 5, rMin: 0.06, rMax: 0.16 },
    { count: 9, rMin: 0.19, rMax: 0.34 },
    { count: 13, rMin: 0.35, rMax: 0.56 },
    { count: 15, rMin: 0.56, rMax: 0.84 },
  ];
  seeds.push({ x: 0.5, y: 0.5, dist: 0, id: 0.25 });
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + (rng() - 0.5) * 0.45;
      const r = ring.rMin + rng() * (ring.rMax - ring.rMin);
      seeds.push({
        x: 0.5 + Math.cos(a) * r,
        y: 0.5 + Math.sin(a) * r,
        dist: r,
        id: rng(),
      });
    }
  }

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      // Domain-warp coordinates slightly so cracks read organic rather than honeycomb CAD lines
      const wu = u + (tileFbm(u, v, 8, 2, 1301) - 0.5) * 0.048;
      const wv = v + (tileFbm(u + 0.41, v + 0.17, 8, 2, 1451) - 0.5) * 0.048;

      let d1 = 999;
      let d2 = 999;
      let nearest = seeds[0];
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        const dx = wu - s.x;
        const dy = wv - s.y;
        const d = Math.hypot(dx, dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          nearest = s;
        } else if (d < d2) {
          d2 = d;
        }
      }
      const edgeDist = d2 - d1;
      const seam = Math.max(0, 1 - edgeDist / 0.011);
      const radialRelease = Math.min(1, nearest.dist / 0.78);
      const idx = (py * size + px) * 4;
      data[idx] = Math.round(Math.pow(seam, 2.2) * 255);
      data[idx + 1] = Math.round(radialRelease * 255);
      data[idx + 2] = Math.round(nearest.id * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Dark wet slate tabletop maps with subtle damp specular variation (0.14–0.65 roughness). */
function buildSlateMaps(size: number, maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const [aCanvas, aCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);
  const rng = createSeededRng(33011);

  aCtx.fillStyle = '#0d141c';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);
  // Base mid-roughness damp slate (~0.45)
  rCtx.fillStyle = '#747474';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = size * (0.08 + rng() * 0.24);
    const ry = size * (0.03 + rng() * 0.09);
    const damp = rng() > 0.48;
    aCtx.fillStyle = damp ? 'rgba(18, 28, 38, 0.30)' : 'rgba(6, 10, 15, 0.34)';
    aCtx.beginPath();
    aCtx.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.6, 0, Math.PI * 2);
    aCtx.fill();

    bCtx.fillStyle = damp ? 'rgba(138, 138, 138, 0.12)' : 'rgba(72, 72, 72, 0.18)';
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.6, 0, Math.PI * 2);
    bCtx.fill();

    // Damp patches drop down toward glossy 0.14 (#242424); drier slate rises toward 0.65 (#a6a6a6)
    rCtx.fillStyle = damp ? 'rgba(36, 36, 36, 0.42)' : 'rgba(166, 166, 166, 0.28)';
    rCtx.beginPath();
    rCtx.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.6, 0, Math.PI * 2);
    rCtx.fill();
  }

  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.6 + rng() * 1.4;
    const op = 0.03 + rng() * 0.08;
    aCtx.fillStyle = `rgba(170, 208, 232, ${op.toFixed(3)})`;
    aCtx.fillRect(x, y, r, r);
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = Math.min(8, maxAniso);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = Math.min(8, maxAniso);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = Math.min(8, maxAniso);

  return { map, bumpMap, roughnessMap };
}

function buildMistSprite(size: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.02,
    size / 2,
    size / 2,
    size * 0.48
  );
  g.addColorStop(0, 'rgba(196, 224, 240, 0.56)');
  g.addColorStop(0.45, 'rgba(143, 208, 230, 0.24)');
  g.addColorStop(0.78, 'rgba(31, 95, 116, 0.06)');
  g.addColorStop(1, 'rgba(31, 95, 116, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildContactShadowMap(size: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, size * 0.03, c, c, size * 0.48);
  g.addColorStop(0, 'rgba(2, 6, 12, 0.90)');
  g.addColorStop(0.28, 'rgba(4, 10, 18, 0.58)');
  g.addColorStop(0.62, 'rgba(6, 14, 26, 0.20)');
  g.addColorStop(1, 'rgba(6, 14, 26, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlacialTexturePack(
  maxTexSize: number,
  beadCount: number,
  maxAniso: number
): GlacialTexturePack {
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
  const macroSize = Math.min(isMobile ? 512 : 1024, Math.max(256, maxTexSize));
  const microSize = Math.min(isMobile ? 512 : 1024, Math.max(256, maxTexSize));
  const beadSize = Math.min(512, macroSize);
  const slateSize = Math.min(512, macroSize);

  const macroReliefMap = buildMacroReliefMap(macroSize, maxAniso);
  const microGrainMap = buildMicroGrainMap(microSize, maxAniso);
  const beadReliefMap = buildBeadReliefMap(beadSize, beadCount, maxAniso);
  const fractureMap = buildFractureMap(512, maxAniso);
  const slate = buildSlateMaps(slateSize, maxAniso);
  const mistSpriteMap = buildMistSprite(256);
  const contactShadowMap = buildContactShadowMap(256);

  return {
    macroReliefMap,
    microGrainMap,
    beadReliefMap,
    fractureMap,
    slateMap: slate.map,
    slateBumpMap: slate.bumpMap,
    slateRoughnessMap: slate.roughnessMap,
    mistSpriteMap,
    contactShadowMap,
    dispose: () => {
      macroReliefMap.dispose();
      microGrainMap.dispose();
      beadReliefMap.dispose();
      fractureMap.dispose();
      slate.map.dispose();
      slate.bumpMap.dispose();
      slate.roughnessMap.dispose();
      mistSpriteMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
