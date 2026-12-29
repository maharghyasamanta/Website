/**
 * Procedural PBR textures & tangent-space normal maps for "Dum Reveal".
 * Fixes honeycomb copper by generating genuine irregular overlapping hand-hammered
 * peen indentations baked into tangent-space normalMap + warm tarnish maps.
 * Properly marks color textures with THREE.SRGBColorSpace and linear data maps
 * (normalMap, roughnessMap) with THREE.NoColorSpace.
 */
import * as THREE from 'three';

function createPrng(seedInit: number): () => number {
  let a = seedInit >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function heightFieldToNormalMap(
  heights: Float32Array,
  w: number,
  h: number,
  strength: number,
  wrapX: boolean,
  wrapY: boolean,
  maxAniso: number
): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  const sample = (x: number, y: number): number => {
    const sx = wrapX ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));
    const sy = wrapY ? ((y % h) + h) % h : Math.max(0, Math.min(h - 1, y));
    return heights[sy * w + sx];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);
      const dx = (hR - hL) * strength;
      const dy = (hD - hU) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const off = (y * w + x) * 4;
      data[off] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[off + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[off + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[off + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = wrapX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrapY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export interface CopperPbrMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates authentic uneven hand-hammered copper maps (NO honeycomb Voronoi).
 * Overlapping irregular spherical hammer peens + brush striations + subtle soot tarnish.
 */
export function createHammeredCopperMaps(
  size: number,
  maxAniso: number,
  hasBaseSoot: boolean
): CopperPbrMaps {
  const w = Math.min(1024, Math.max(256, size));
  const h = Math.round(w * 0.5);
  const rand = createPrng(hasBaseSoot ? 91823 : 44517);

  const heights = new Float32Array(w * h);
  const dentWear = new Float32Array(w * h);

  // Overlapping hand-struck shallow planished hammer indentations (soft dished dimples, no noisy craters)
  const dentCount = Math.round((w * h) / 92);
  for (let i = 0; i < dentCount; i++) {
    const cx = rand() * w;
    const cy = rand() * h;
    const rx = (w / 512) * (5.2 + rand() * 6.8);
    const ry = rx * (0.76 + rand() * 0.44);
    const depth = 0.14 + rand() * 0.22;
    const rot = rand() * Math.PI;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const minX = Math.floor(cx - rx - 2);
    const maxX = Math.ceil(cx + rx + 2);
    const minY = Math.max(0, Math.floor(cy - ry - 2));
    const maxY = Math.min(h - 1, Math.ceil(cy + ry + 2));

    for (let py = minY; py <= maxY; py++) {
      const dy = py - cy;
      for (let px = minX; px <= maxX; px++) {
        const wx = ((px % w) + w) % w;
        const dx = px - cx;
        const lx = (dx * cosR + dy * sinR) / rx;
        const ly = (-dx * sinR + dy * cosR) / ry;
        const r2 = lx * lx + ly * ly;
        if (r2 < 1.0) {
          const bowl = Math.pow(1 - r2, 1.85) * depth;
          const idx = py * w + wx;
          heights[idx] -= bowl * 0.38;
          dentWear[idx] = Math.min(1, dentWear[idx] + bowl * 0.48);
        }
      }
    }
  }

  // Fine lathe spinning lines + micro-grain
  for (let py = 0; py < h; py++) {
    const spinBand =
      Math.sin(py * 0.85) * 0.015 +
      Math.sin(py * 2.1 + 0.7) * 0.008;
    for (let px = 0; px < w; px++) {
      const idx = py * w + px;
      heights[idx] += spinBand + (rand() - 0.5) * 0.01;
    }
  }

  const normalMap = heightFieldToNormalMap(heights, w, h, 1.28, true, false, maxAniso);
  normalMap.repeat.set(2, 1);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(w, h);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(w, h);

  for (let py = 0; py < h; py++) {
    const vFromBottom = 1 - py / h;
    const sootFade = hasBaseSoot ? Math.max(0, Math.min(1, (vFromBottom - 0.01) / 0.16)) : 1.0;
    const heatPatina = hasBaseSoot
      ? Math.sin(vFromBottom * 14.0) * 0.02 + (1 - sootFade) * 0.14
      : 0;

    for (let px = 0; px < w; px++) {
      const idx = py * w + px;
      const wear = dentWear[idx];
      const off = idx * 4;

      // Warm burnished copper body transitioning subtly into hearth-smoked bronze on lowest rim
      const sootW = hasBaseSoot
        ? Math.max(0, 1 - sootFade + Math.sin((px / w) * Math.PI * 2 * 5 + py * 0.05) * 0.08)
        : 0;
      const sootClamp = Math.max(0, Math.min(0.68, sootW));

      const baseR = 220 + wear * 14 - heatPatina * 12;
      const baseG = 136 + wear * 12 - heatPatina * 10;
      const baseB = 84 + wear * 8 - heatPatina * 8;

      const r = baseR * (1 - sootClamp) + 74 * sootClamp + (rand() - 0.5) * 3;
      const g = baseG * (1 - sootClamp) + 42 * sootClamp + (rand() - 0.5) * 2;
      const b = baseB * (1 - sootClamp) + 26 * sootClamp + (rand() - 0.5) * 2;

      aImg.data[off] = Math.max(0, Math.min(255, Math.round(r)));
      aImg.data[off + 1] = Math.max(0, Math.min(255, Math.round(g)));
      aImg.data[off + 2] = Math.max(0, Math.min(255, Math.round(b)));
      aImg.data[off + 3] = 255;

      // Smooth satin-burnished copper roughness (~0.30..0.42), smoky base ~0.64
      const rVal =
        0.30 +
        wear * 0.09 +
        sootClamp * 0.30 +
        (rand() - 0.5) * 0.03;
      const rByte = Math.max(58, Math.min(220, Math.round(rVal * 255)));
      rImg.data[off] = rByte;
      rImg.data[off + 1] = rByte;
      rImg.data[off + 2] = rByte;
      rImg.data[off + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(2, 1);
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.repeat.set(2, 1);
  roughnessMap.anisotropy = maxAniso;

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

export interface StandardPbrMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Rough, spiced, moist masala-coated chicken texture (zero plastic gloss).
 */
export function createMasalaChickenMaps(size: number, maxAniso: number): StandardPbrMaps {
  const s = Math.min(512, Math.max(256, size));
  const rand = createPrng(3104);
  const heights = new Float32Array(s * s);

  // Coarse masala spice clumps & char blisters
  for (let i = 0; i < 650; i++) {
    const cx = rand() * s;
    const cy = rand() * s;
    const rad = 2.5 + rand() * 8.5;
    const amp = (rand() - 0.35) * 0.65;
    const x0 = Math.floor(cx - rad);
    const x1 = Math.ceil(cx + rad);
    const y0 = Math.floor(cy - rad);
    const y1 = Math.ceil(cy + rad);
    for (let y = y0; y <= y1; y++) {
      const wy = ((y % s) + s) % s;
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const wx = ((x % s) + s) % s;
        const dx = x - cx;
        const d2 = (dx * dx + dy * dy) / (rad * rad);
        if (d2 < 1) {
          heights[wy * s + wx] += (1 - d2) * amp;
        }
      }
    }
  }
  for (let i = 0; i < heights.length; i++) {
    heights[i] += (rand() - 0.5) * 0.25;
  }

  const normalMap = heightFieldToNormalMap(heights, s, s, 4.2, true, true, maxAniso);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = s;
  aCanvas.height = s;
  const aCtx = aCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(s, s);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = s;
  rCanvas.height = s;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(s, s);

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const idx = y * s + x;
      const hVal = heights[idx];
      const charNoise =
        Math.sin(x * 0.055 + Math.cos(y * 0.048) * 1.4) * 0.5 +
        Math.cos(y * 0.072 - x * 0.032) * 0.5;
      const spiceSpeck = rand();

      // Roasted Kashmiri red-rust masala + browned ghee sear + occasional dark char spots
      let r = 166 + hVal * 26;
      let g = 62 + hVal * 18;
      let b = 22 + hVal * 8;

      if (charNoise > 0.42) {
        const c = Math.min(1, (charNoise - 0.42) * 1.9);
        r = r * (1 - c) + 46 * c;
        g = g * (1 - c) + 19 * c;
        b = b * (1 - c) + 10 * c;
      } else if (spiceSpeck > 0.94) {
        // Crushed coriander / black peppercorn flecks
        r = 58;
        g = 36;
        b = 18;
      } else if (spiceSpeck < 0.08) {
        // Warm turmeric / saffron masala glints
        r = 212;
        g = 118;
        b = 26;
      }

      const off = idx * 4;
      aImg.data[off] = Math.max(0, Math.min(255, Math.round(r)));
      aImg.data[off + 1] = Math.max(0, Math.min(255, Math.round(g)));
      aImg.data[off + 2] = Math.max(0, Math.min(255, Math.round(b)));
      aImg.data[off + 3] = 255;

      // Rough spice paste matte (0.72..0.88) with slightly damp oil pockets (0.48)
      const rough = charNoise < -0.25 ? 0.48 + rand() * 0.08 : 0.72 + rand() * 0.16;
      const rByte = Math.round(rough * 255);
      rImg.data[off] = rByte;
      rImg.data[off + 1] = rByte;
      rImg.data[off + 2] = rByte;
      rImg.data[off + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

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

/**
 * Kneaded wheat dough (`atta`) collar maps for the sealed rim.
 */
export function createAttaDoughMaps(size: number, maxAniso: number): StandardPbrMaps {
  const s = Math.min(512, Math.max(256, size));
  const rand = createPrng(5201);
  const heights = new Float32Array(s * s);

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const pinch = Math.sin(x * 0.14 + Math.sin(y * 0.09) * 1.6) * 0.35;
      const flour = (rand() - 0.5) * 0.18;
      heights[y * s + x] = pinch + flour;
    }
  }
  const normalMap = heightFieldToNormalMap(heights, s, s, 2.8, true, true, maxAniso);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = s;
  aCanvas.height = s;
  const aCtx = aCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(s, s);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = s;
  rCanvas.height = s;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(s, s);

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const idx = y * s + x;
      const toast = Math.max(0, Math.sin(x * 0.04 + y * 0.05) * 0.5 + 0.3);
      const flourDust = rand() > 0.88 ? 1 : 0;
      const r = 216 - toast * 36 + flourDust * 22;
      const g = 186 - toast * 48 + flourDust * 22;
      const b = 138 - toast * 54 + flourDust * 22;
      const off = idx * 4;
      aImg.data[off] = Math.min(255, Math.round(r));
      aImg.data[off + 1] = Math.min(255, Math.round(g));
      aImg.data[off + 2] = Math.min(255, Math.round(b));
      aImg.data[off + 3] = 255;

      const rByte = Math.round((0.84 + (rand() - 0.5) * 0.1) * 255);
      rImg.data[off] = rByte;
      rImg.data[off + 1] = rByte;
      rImg.data[off + 2] = rByte;
      rImg.data[off + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 1);
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 1);
  roughnessMap.anisotropy = maxAniso;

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

/**
 * Rich dark walnut tabletop maps with warm wood grain & subtle satin oil sheen.
 */
export function createDarkWoodTableMaps(size: number, maxAniso: number): StandardPbrMaps {
  const s = Math.min(1024, Math.max(512, size));
  const rand = createPrng(8039);
  const heights = new Float32Array(s * s);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = s;
  aCanvas.height = s;
  const aCtx = aCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(s, s);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = s;
  rCanvas.height = s;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(s, s);

  for (let y = 0; y < s; y++) {
    const plankId = Math.floor((y / s) * 3);
    const seamDist = Math.abs(((y / s) * 3) % 1 - 0.5);
    const plankEdge = seamDist > 0.494 ? 1 : 0;
    const plankShift = plankId * 37.3;

    for (let x = 0; x < s; x++) {
      const idx = y * s + x;
      const u = x / s;
      const v = y / s;

      const wave =
        Math.sin((v * 18 + Math.sin(u * 3.8 + plankShift) * 0.55) * Math.PI) * 0.5 +
        Math.sin((v * 46 + u * 1.9 + plankShift) * Math.PI) * 0.22 +
        (rand() - 0.5) * 0.1;

      const finePore = rand() > 0.95 ? -0.14 : 0;
      heights[idx] = wave * 0.22 + finePore - plankEdge * 0.22;

      const grainT = Math.max(0, Math.min(1, wave * 0.46 + 0.5));
      const darkSeam = plankEdge * 0.24;
      const r = (42 + grainT * 28) * (1 - darkSeam);
      const g = (25 + grainT * 16) * (1 - darkSeam);
      const b = (16 + grainT * 10) * (1 - darkSeam);

      const off = idx * 4;
      aImg.data[off] = Math.round(r);
      aImg.data[off + 1] = Math.round(g);
      aImg.data[off + 2] = Math.round(b);
      aImg.data[off + 3] = 255;

      // Soft matte-oiled walnut timber (0.58 on satin ridges, 0.78 in pores)
      const rough = 0.58 + (1 - grainT) * 0.18 + plankEdge * 0.16;
      const rByte = Math.round(Math.min(1, rough) * 255);
      rImg.data[off] = rByte;
      rImg.data[off + 1] = rByte;
      rImg.data[off + 2] = rByte;
      rImg.data[off + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = heightFieldToNormalMap(heights, s, s, 1.05, true, true, maxAniso);
  normalMap.repeat.set(2, 2);

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = maxAniso;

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

export interface HerbCutoutMaps {
  mintMap: THREE.CanvasTexture;
  corianderMap: THREE.CanvasTexture;
  bayLeafMap: THREE.CanvasTexture;
  cinnamonMap: THREE.CanvasTexture;
  cardamomMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates crisp botanical leaf cutout maps (mint, coriander, bay leaf) & woody spice maps
 * (cinnamon bark, ribbed green cardamom) so leaves & spices read recognisably in macro views.
 */
export function createHerbAndSpiceTextures(maxAniso: number): HerbCutoutMaps {
  // 1. Serrated veined fresh Mint leaf cutout (RGBA transparent outside blade)
  const drawMint = (): THREE.CanvasTexture => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, s, s);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.94);
    const teeth = 11;
    for (let i = 1; i <= teeth; i++) {
      const t = i / teeth;
      const y = s * (0.94 - t * 0.86);
      const w = Math.sin(t * Math.PI * 0.96) * s * 0.34;
      const tooth = i < teeth ? 7 : 0;
      ctx.lineTo(s * 0.5 + w + tooth, y + 4);
      ctx.lineTo(s * 0.5 + w * 0.88, y - 3);
    }
    ctx.lineTo(s * 0.5, s * 0.06);
    for (let i = teeth; i >= 1; i--) {
      const t = i / teeth;
      const y = s * (0.94 - t * 0.86);
      const w = Math.sin(t * Math.PI * 0.96) * s * 0.34;
      const tooth = i < teeth ? 7 : 0;
      ctx.lineTo(s * 0.5 - w * 0.88, y - 3);
      ctx.lineTo(s * 0.5 - w - tooth, y + 4);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, s, 0, 0);
    grad.addColorStop(0, '#1e5b27');
    grad.addColorStop(0.5, '#2b7d37');
    grad.addColorStop(1, '#3ea048');
    ctx.fillStyle = grad;
    ctx.fill();

    // Central midrib & pinnate veins
    ctx.strokeStyle = 'rgba(155, 224, 145, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.93);
    ctx.lineTo(s * 0.5, s * 0.11);
    ctx.stroke();

    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(130, 206, 122, 0.44)';
    for (let i = 1; i <= 7; i++) {
      const y = s * (0.86 - i * 0.1);
      const span = Math.sin((i / 8) * Math.PI) * s * 0.24;
      ctx.beginPath();
      ctx.moveTo(s * 0.5, y);
      ctx.quadraticCurveTo(s * 0.5 + span * 0.55, y - 8, s * 0.5 + span, y - 20);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.5, y);
      ctx.quadraticCurveTo(s * 0.5 - span * 0.55, y - 8, s * 0.5 - span, y - 20);
      ctx.stroke();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  };

  // 2. Scalloped ruffled Coriander (cilantro) fan leaf cutout
  const drawCoriander = (): THREE.CanvasTexture => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, s, s);

    // Stem
    ctx.strokeStyle = '#4ea644';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.96);
    ctx.lineTo(s * 0.5, s * 0.52);
    ctx.stroke();

    // 3 scalloped lobed leaflets
    const drawLobe = (cx: number, cy: number, rx: number, ry: number, rot: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      const scallops = 7;
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const rMod = 0.86 + 0.16 * Math.abs(Math.sin(a * scallops * 0.5));
        const px = Math.cos(a) * rx * rMod;
        const py = Math.sin(a) * ry * rMod;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#3d9941';
      ctx.fill();
      ctx.strokeStyle = '#73cb68';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    };
    drawLobe(s * 0.5, s * 0.28, 42, 46, 0);
    drawLobe(s * 0.28, s * 0.48, 36, 38, -0.55);
    drawLobe(s * 0.72, s * 0.48, 36, 38, 0.55);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  };

  // 3. Dried olive-sage Bay Leaf texture
  const drawBayLeaf = (): THREE.CanvasTexture => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, s, s);

    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.94);
    ctx.bezierCurveTo(s * 0.84, s * 0.72, s * 0.82, s * 0.26, s * 0.5, s * 0.06);
    ctx.bezierCurveTo(s * 0.18, s * 0.26, s * 0.16, s * 0.72, s * 0.5, s * 0.94);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, s, 0, 0);
    grad.addColorStop(0, '#5a6332');
    grad.addColorStop(0.55, '#6d783d');
    grad.addColorStop(1, '#7e884b');
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp paler central spine + veins
    ctx.strokeStyle = 'rgba(205, 206, 146, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.93);
    ctx.lineTo(s * 0.5, s * 0.08);
    ctx.stroke();

    ctx.lineWidth = 1.3;
    ctx.strokeStyle = 'rgba(182, 186, 124, 0.45)';
    for (let i = 1; i <= 6; i++) {
      const y = s * (0.85 - i * 0.11);
      const span = Math.sin((i / 7) * Math.PI) * s * 0.22;
      ctx.beginPath();
      ctx.moveTo(s * 0.5, y);
      ctx.quadraticCurveTo(s * 0.5 + span * 0.5, y - 6, s * 0.5 + span, y - 16);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.5, y);
      ctx.quadraticCurveTo(s * 0.5 - span * 0.5, y - 6, s * 0.5 - span, y - 16);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  };

  // 4. Cinnamon bark longitudinal grain
  const drawCinnamon = (): THREE.CanvasTexture => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const rand = createPrng(991);
    ctx.fillStyle = '#733819';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 180; i++) {
      const x = rand() * s;
      ctx.strokeStyle =
        rand() > 0.5 ? 'rgba(148, 86, 46, 0.48)' : 'rgba(62, 26, 10, 0.42)';
      ctx.lineWidth = 1 + rand() * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(
        x + (rand() - 0.5) * 14,
        s * 0.35,
        x + (rand() - 0.5) * 14,
        s * 0.7,
        x + (rand() - 0.5) * 8,
        s
      );
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  };

  // 5. Ribbed Green Cardamom fibrous pod texture
  const drawCardamom = (): THREE.CanvasTexture => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#78984a';
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 6) {
      const v = Math.sin((x / s) * Math.PI * 16);
      ctx.fillStyle =
        v > 0 ? 'rgba(176, 198, 118, 0.32)' : 'rgba(72, 98, 38, 0.34)';
      ctx.fillRect(x, 0, 3, s);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  };

  const mintMap = drawMint();
  const corianderMap = drawCoriander();
  const bayLeafMap = drawBayLeaf();
  const cinnamonMap = drawCinnamon();
  const cardamomMap = drawCardamom();

  return {
    mintMap,
    corianderMap,
    bayLeafMap,
    cinnamonMap,
    cardamomMap,
    dispose: () => {
      mintMap.dispose();
      corianderMap.dispose();
      bayLeafMap.dispose();
      cinnamonMap.dispose();
      cardamomMap.dispose();
    },
  };
}

/**
 * Soft radial contact-shadow texture for pot, coals brazier & spices.
 */
export function createDumShadowMap(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.05, s * 0.5, s * 0.5, s * 0.49);
  g.addColorStop(0, 'rgba(6, 3, 1, 0.92)');
  g.addColorStop(0.52, 'rgba(8, 4, 2, 0.48)');
  g.addColorStop(1, 'rgba(8, 4, 2, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Fluffy cooked basmati rice bed cushion maps so the base mound reads as tightly packed
 * individual rice grains & saffron/ghee marbling underneath the 3D instanced grain layer.
 */
export function createCookedRiceBedMaps(size: number, maxAniso: number): StandardPbrMaps {
  const s = Math.min(512, Math.max(256, size));
  const rand = createPrng(6143);
  const heights = new Float32Array(s * s);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = s;
  aCanvas.height = s;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.fillStyle = '#ddd0b2';
  aCtx.fillRect(0, 0, s, s);

  const grainPal = ['#f5ebd5', '#ebdcb9', '#e5c158', '#d98a28', '#c66816'];
  for (let i = 0; i < 2400; i++) {
    const gx = rand() * s;
    const gy = rand() * s;
    const ang = rand() * Math.PI * 2;
    const len = 4 + rand() * 5;
    const wid = 1.4 + rand() * 0.9;
    aCtx.save();
    aCtx.translate(gx, gy);
    aCtx.rotate(ang);
    aCtx.fillStyle = grainPal[Math.floor(Math.pow(rand(), 1.4) * grainPal.length)];
    aCtx.beginPath();
    aCtx.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.restore();

    const ix = Math.floor(gx) % s;
    const iy = Math.floor(gy) % s;
    heights[iy * s + ix] += 0.55;
  }

  // Blur heights gently for organic packed grain normal ripples
  for (let i = 0; i < heights.length; i++) {
    heights[i] += (rand() - 0.5) * 0.2;
  }
  const normalMap = heightFieldToNormalMap(heights, s, s, 2.2, true, true, maxAniso);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = s;
  rCanvas.height = s;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(184, 184, 184)';
  rCtx.fillRect(0, 0, s, s);

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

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

/**
 * Soft wispy organic curl steam sprite (no circular polka-dot edges).
 */
export function createDumSteamTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);

  const wisp = (cx: number, cy: number, rx: number, ry: number, alpha: number, rot: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, `rgba(255, 250, 242, ${alpha})`);
    g.addColorStop(0.5, `rgba(248, 238, 224, ${alpha * 0.52})`);
    g.addColorStop(1, 'rgba(248, 238, 224, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  wisp(s * 0.50, s * 0.54, 54, 102, 0.36, 0.16);
  wisp(s * 0.40, s * 0.44, 40, 82, 0.28, -0.26);
  wisp(s * 0.60, s * 0.42, 36, 76, 0.25, 0.30);
  wisp(s * 0.48, s * 0.28, 44, 58, 0.22, -0.10);
  wisp(s * 0.52, s * 0.68, 42, 54, 0.22, 0.08);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
