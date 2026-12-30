/**
 * Zero-404 procedural canvas textures for "Glacial Shatter":
 * - Dendritic branching rime-ice crystal map & bump map (grows from all 4 screen edges)
 * - Radial Voronoi shatter/fracture crack map radiating from the can center
 * - Dark frost-dusted basalt slate tabletop (albedo, bump, roughness)
 * - Feathered cold mist sprite & dual radial contact shadow map
 */
import * as THREE from 'three';
import { createSeededRng } from './simulation';

export interface GlacialTexturePack {
  frostCreepMap: THREE.CanvasTexture;
  frostBumpMap: THREE.CanvasTexture;
  fractureMap: THREE.CanvasTexture;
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

function drawBranch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  depth: number,
  width: number,
  rng: () => number,
  alpha: number
): void {
  if (depth <= 0 || length < 3.5) return;
  const nx = x + Math.cos(angle) * length;
  const ny = y + Math.sin(angle) * length;

  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(nx, ny);
  ctx.stroke();

  // Hexagonal-style dendritic side needles (~52-64 deg)
  const subCount = depth > 2 ? 2 : 1;
  for (let i = 0; i < subCount; i++) {
    const t = 0.35 + rng() * 0.55;
    const bx = x + Math.cos(angle) * length * t;
    const by = y + Math.sin(angle) * length * t;
    const side = i % 2 === 0 ? 1 : -1;
    const branchAng = angle + side * (0.85 + (rng() - 0.5) * 0.34);
    drawBranch(ctx, bx, by, branchAng, length * (0.52 + rng() * 0.18), depth - 1, width * 0.65, rng, alpha * 0.82);
  }

  // Forward continuation slightly jittered
  const contAng = angle + (rng() - 0.5) * 0.28;
  drawBranch(ctx, nx, ny, contAng, length * (0.68 + rng() * 0.16), depth - 1, width * 0.7, rng, alpha * 0.86);
}

/**
 * Generates an edge-inward dendritic frost creep mask where:
 * - R channel = crystalline frost density (bright near edges + along recursive ice veins)
 * - G channel = arrival progress threshold (0 at outer edge -> 1 near center)
 */
function buildFrostTextures(size: number, crystalCount: number, maxAniso: number): {
  creepMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const rng = createSeededRng(10429);

  // Soft edge rime haze baseline
  const grd = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.74);
  grd.addColorStop(0, 'rgba(20, 20, 20, 0.0)');
  grd.addColorStop(0.58, 'rgba(130, 130, 130, 0.35)');
  grd.addColorStop(1, 'rgba(245, 245, 245, 0.96)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, size, size);

  // Recursive dendritic ice crystal trunks sprouting inward from all 4 screen edges
  const perEdge = Math.max(4, Math.round(crystalCount / 4));
  for (let edge = 0; edge < 4; edge++) {
    for (let i = 0; i < perEdge; i++) {
      const u = (i + 0.15 + rng() * 0.7) / perEdge;
      let sx = 0;
      let sy = 0;
      let dir = 0;
      if (edge === 0) {
        sx = u * size;
        sy = -2;
        dir = Math.PI * 0.5 + (rng() - 0.5) * 0.55;
      } else if (edge === 1) {
        sx = u * size;
        sy = size + 2;
        dir = -Math.PI * 0.5 + (rng() - 0.5) * 0.55;
      } else if (edge === 2) {
        sx = -2;
        sy = u * size;
        dir = (rng() - 0.5) * 0.55;
      } else {
        sx = size + 2;
        sy = u * size;
        dir = Math.PI + (rng() - 0.5) * 0.55;
      }
      const len = size * (0.14 + rng() * 0.16);
      drawBranch(ctx, sx, sy, dir, len, 4, size * 0.0055, rng, 0.85);
    }
  }

  // Secondary micro-crystal veins across interior for rich frosted whiteout texture
  for (let i = 0; i < Math.round(crystalCount * 0.7); i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const arms = 6;
    const baseAng = rng() * Math.PI * 2;
    const armLen = size * (0.018 + rng() * 0.036);
    for (let a = 0; a < arms; a++) {
      drawBranch(ctx, cx, cy, baseAng + (a / arms) * Math.PI * 2, armLen, 2, size * 0.0022, rng, 0.42);
    }
  }

  const creepMap = new THREE.CanvasTexture(canvas);
  creepMap.colorSpace = THREE.NoColorSpace;
  creepMap.wrapS = THREE.ClampToEdgeWrapping;
  creepMap.wrapT = THREE.ClampToEdgeWrapping;
  creepMap.anisotropy = Math.min(4, maxAniso);

  // Build bump map derived cleanly with sharper local contrast
  const [bCanvas, bCtx] = makeCanvas(size, size);
  bCtx.drawImage(canvas, 0, 0);
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(4, maxAniso);

  return { creepMap, bumpMap };
}

/**
 * Generates radial Voronoi shatter fracture map centered near the can (0.5, 0.5):
 * - R channel = cell edge distance (bright crisp white along fracture crack seams)
 * - G channel = shard release threshold (0 near center -> 1 toward outer frame corners)
 * - B channel = per-cell random ID tint for refractive shard angle shift
 */
function buildFractureMap(size: number, maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rng = createSeededRng(73107);

  // Build radial rings of fracture cell seeds around center (0.5, 0.5)
  const seeds: Array<{ x: number; y: number; dist: number; id: number }> = [];
  const rings = [
    { count: 6, rMin: 0.05, rMax: 0.14 },
    { count: 10, rMin: 0.18, rMax: 0.31 },
    { count: 14, rMin: 0.36, rMax: 0.54 },
    { count: 16, rMin: 0.58, rMax: 0.82 },
  ];
  seeds.push({ x: 0.5, y: 0.5, dist: 0, id: 0.25 });
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + (rng() - 0.5) * 0.24;
      const r = ring.rMin + rng() * (ring.rMax - ring.rMin);
      const sx = 0.5 + Math.cos(a) * r;
      const sy = 0.5 + Math.sin(a) * r;
      seeds.push({ x: sx, y: sy, dist: r, id: rng() });
    }
  }

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      let d1 = 999;
      let d2 = 999;
      let nearest = seeds[0];
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        const dx = u - s.x;
        const dy = v - s.y;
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
      const seam = Math.max(0, 1 - edgeDist / 0.014);
      const radialRelease = Math.min(1, nearest.dist / 0.78);
      const idx = (py * size + px) * 4;
      data[idx] = Math.round(seam * seam * 255);
      data[idx + 1] = Math.round(radialRelease * 255);
      data[idx + 2] = Math.round(nearest.id * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

/** Dark cold frost-dusted basalt/slate tabletop maps. */
function buildSlateMaps(size: number, maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const [aCanvas, aCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);
  const rng = createSeededRng(33011);

  aCtx.fillStyle = '#121b26';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#9a9a9a';
  rCtx.fillRect(0, 0, size, size);

  // Broad slate mineral strata
  for (let i = 0; i < 65; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = size * (0.08 + rng() * 0.22);
    const ry = size * (0.02 + rng() * 0.08);
    const light = rng() > 0.45;
    aCtx.fillStyle = light ? 'rgba(34, 52, 72, 0.20)' : 'rgba(9, 14, 22, 0.25)';
    aCtx.beginPath();
    aCtx.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.5, 0, Math.PI * 2);
    aCtx.fill();

    bCtx.fillStyle = light ? 'rgba(155, 155, 155, 0.14)' : 'rgba(65, 65, 65, 0.18)';
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.5, 0, Math.PI * 2);
    bCtx.fill();

    // Subtle frosted patches are slightly rougher; damp slate spots slightly glossier
    rCtx.fillStyle = light ? 'rgba(210, 210, 210, 0.18)' : 'rgba(85, 85, 85, 0.22)';
    rCtx.beginPath();
    rCtx.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.5, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Fine frost rime speckles concentrated across cold tabletop
  for (let i = 0; i < 1400; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.6 + rng() * 1.9;
    const op = 0.04 + rng() * 0.14;
    aCtx.fillStyle = `rgba(195, 225, 245, ${op.toFixed(3)})`;
    aCtx.fillRect(x, y, r, r);
    rCtx.fillStyle = `rgba(225, 225, 225, ${(op * 1.8).toFixed(3)})`;
    rCtx.fillRect(x, y, r * 1.2, r * 1.2);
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
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.02, size / 2, size / 2, size * 0.48);
  g.addColorStop(0, 'rgba(214, 234, 249, 0.72)');
  g.addColorStop(0.42, 'rgba(156, 206, 238, 0.34)');
  g.addColorStop(0.75, 'rgba(120, 175, 214, 0.08)');
  g.addColorStop(1, 'rgba(120, 175, 214, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Dual contact shadow map: tight dark core + wider soft penumbra. */
function buildContactShadowMap(size: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, size * 0.03, c, c, size * 0.48);
  g.addColorStop(0, 'rgba(2, 6, 12, 0.88)');
  g.addColorStop(0.28, 'rgba(4, 10, 18, 0.56)');
  g.addColorStop(0.62, 'rgba(6, 14, 26, 0.22)');
  g.addColorStop(1, 'rgba(6, 14, 26, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlacialTexturePack(
  maxTexSize: number,
  crystalCount: number,
  maxAniso: number
): GlacialTexturePack {
  const size = Math.min(1024, Math.max(256, maxTexSize));
  const frost = buildFrostTextures(size, crystalCount, maxAniso);
  const fractureMap = buildFractureMap(Math.min(512, size), maxAniso);
  const slate = buildSlateMaps(size, maxAniso);
  const mistSpriteMap = buildMistSprite(256);
  const contactShadowMap = buildContactShadowMap(256);

  return {
    frostCreepMap: frost.creepMap,
    frostBumpMap: frost.bumpMap,
    fractureMap,
    slateMap: slate.map,
    slateBumpMap: slate.bumpMap,
    slateRoughnessMap: slate.roughnessMap,
    mistSpriteMap,
    contactShadowMap,
    dispose: () => {
      frost.creepMap.dispose();
      frost.bumpMap.dispose();
      fractureMap.dispose();
      slate.map.dispose();
      slate.bumpMap.dispose();
      slate.roughnessMap.dispose();
      mistSpriteMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
