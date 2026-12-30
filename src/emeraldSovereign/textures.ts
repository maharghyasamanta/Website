/**
 * Procedural deterministic canvas textures for "Emerald Sovereign".
 * Zero external network loads — guaranteed 0 404s and crisp high-res PBR shading.
 *
 * Palette:
 * - Main 1: Dark gunmetal / hand-forged iron (#12161B / #242B34 / #434E5C)
 * - Main 2: Emerald arcane energy (#065F46 / #10B981 / #6EE7B7)
 * - Stage: Cracked dark basalt / obsidian (#0C1014 / #19222B)
 * - Original geometric sigil 2x2 atlas (circles, diamonds, angular lines only —
 *   no real-world alphabets, no brand marks, no copied emblems).
 */
import * as THREE from 'three';
import { createSeededRng } from './simulation';

export interface EmeraldTexturePack {
  ironAlbedoMap: THREE.CanvasTexture;
  ironBumpMap: THREE.CanvasTexture;
  ironRoughnessMap: THREE.CanvasTexture;
  ironCrackEmissiveMap: THREE.CanvasTexture;
  obsidianAlbedoMap: THREE.CanvasTexture;
  obsidianBumpMap: THREE.CanvasTexture;
  obsidianRoughnessMap: THREE.CanvasTexture;
  sigilAtlasMap: THREE.CanvasTexture;
  mistSpriteMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  sparkSpriteMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  opts: {
    srgb: boolean;
    repeat?: [number, number];
    wrap?: THREE.Wrapping;
    aniso?: number;
  }
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  const wrap = opts.wrap ?? THREE.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (opts.repeat) {
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  if (opts.aniso) {
    tex.anisotropy = Math.min(8, opts.aniso);
  }
  tex.needsUpdate = true;
  return tex;
}

interface CrackSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  intensity: number;
}

function generateCrackNetwork(
  size: number,
  seed: number,
  trunkCount: number,
  maxDepth: number
): CrackSegment[] {
  const rng = createSeededRng(seed);
  const segs: CrackSegment[] = [];

  const grow = (
    x: number,
    y: number,
    angle: number,
    len: number,
    width: number,
    depth: number,
    intensity: number
  ) => {
    const steps = 3 + Math.floor(rng() * 3);
    let cx = x;
    let cy = y;
    let ca = angle;
    for (let i = 0; i < steps; i++) {
      ca += (rng() - 0.5) * 0.65;
      const stepLen = len / steps;
      const nx = cx + Math.cos(ca) * stepLen;
      const ny = cy + Math.sin(ca) * stepLen;
      segs.push({
        x1: cx,
        y1: cy,
        x2: nx,
        y2: ny,
        width: width * (1 - (i / steps) * 0.25),
        intensity,
      });
      if (depth < maxDepth && rng() > 0.42) {
        const side = rng() > 0.5 ? 1 : -1;
        grow(
          nx,
          ny,
          ca + side * (0.45 + rng() * 0.55),
          len * (0.45 + rng() * 0.25),
          width * 0.58,
          depth + 1,
          intensity * 0.78
        );
      }
      cx = nx;
      cy = ny;
    }
  };

  for (let i = 0; i < trunkCount; i++) {
    const sx = (0.12 + rng() * 0.76) * size;
    const sy = (0.08 + rng() * 0.84) * size;
    const angle = rng() * Math.PI * 2;
    grow(sx, sy, angle, size * (0.22 + rng() * 0.16), size * 0.0085, 0, 1.0);
  }
  return segs;
}

function buildIronMaps(size: number, maxAniso: number) {
  const rng = createSeededRng(4207);
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);
  const [emC, eCtx] = makeCanvas(size, size);

  // Base hammered dark gunmetal
  aCtx.fillStyle = '#1D232B';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#888888'; // ~0.53 roughness base
  rCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Hand-forged hammer peen dimples & subtle brushed grain
  const dimpleCount = Math.floor(size * 0.9);
  for (let i = 0; i < dimpleCount; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = (0.015 + rng() * 0.04) * size;
    const shade = 18 + Math.floor(rng() * 34);
    const ag = aCtx.createRadialGradient(x, y, r * 0.1, x, y, r);
    ag.addColorStop(0, `rgba(${shade}, ${shade + 5}, ${shade + 11}, 0.28)`);
    ag.addColorStop(1, 'rgba(20, 25, 31, 0)');
    aCtx.fillStyle = ag;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();

    const bv = 105 + Math.floor(rng() * 55);
    const bg = bCtx.createRadialGradient(x, y, r * 0.05, x, y, r);
    bg.addColorStop(0, `rgba(${bv}, ${bv}, ${bv}, 0.35)`);
    bg.addColorStop(1, 'rgba(144, 144, 144, 0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();

    const rv = 92 + Math.floor(rng() * 88);
    rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.22)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Subtle horizontal brushed forging scratches
  aCtx.strokeStyle = 'rgba(100, 118, 138, 0.10)';
  rCtx.strokeStyle = 'rgba(70, 70, 70, 0.18)';
  aCtx.lineWidth = Math.max(1, size * 0.0018);
  rCtx.lineWidth = aCtx.lineWidth;
  for (let i = 0; i < 110; i++) {
    const y = rng() * size;
    const x0 = rng() * size * 0.4;
    const x1 = x0 + (0.25 + rng() * 0.5) * size;
    aCtx.beginPath();
    aCtx.moveTo(x0, y);
    aCtx.lineTo(x1, y + (rng() - 0.5) * 6);
    aCtx.stroke();
    rCtx.beginPath();
    rCtx.moveTo(x0, y);
    rCtx.lineTo(x1, y + (rng() - 0.5) * 6);
    rCtx.stroke();
  }

  // Beveled edge seam framing top/bottom edges of each forged plate
  const border = Math.max(4, size * 0.032);
  aCtx.strokeStyle = 'rgba(74, 88, 105, 0.55)';
  aCtx.lineWidth = border;
  aCtx.strokeRect(border * 0.5, border * 0.5, size - border, size - border);
  bCtx.strokeStyle = 'rgba(225, 225, 225, 0.55)';
  bCtx.lineWidth = border;
  bCtx.strokeRect(border * 0.5, border * 0.5, size - border, size - border);
  rCtx.strokeStyle = 'rgba(65, 65, 65, 0.6)'; // burnished plate rim edges
  rCtx.lineWidth = border;
  rCtx.strokeRect(border * 0.5, border * 0.5, size - border, size - border);

  // Branching iron cracks & emerald arcane emissive fissures
  const cracks = generateCrackNetwork(size, 9131, 7, 2);
  for (const s of cracks) {
    // Dark recessed gouge in iron albedo & bump
    aCtx.strokeStyle = 'rgba(6, 12, 11, 0.92)';
    aCtx.lineWidth = s.width * 1.65;
    aCtx.lineCap = 'round';
    aCtx.beginPath();
    aCtx.moveTo(s.x1, s.y1);
    aCtx.lineTo(s.x2, s.y2);
    aCtx.stroke();

    bCtx.strokeStyle = 'rgba(12, 12, 12, 0.95)';
    bCtx.lineWidth = s.width * 1.8;
    bCtx.lineCap = 'round';
    bCtx.beginPath();
    bCtx.moveTo(s.x1, s.y1);
    bCtx.lineTo(s.x2, s.y2);
    bCtx.stroke();

    rCtx.strokeStyle = 'rgba(215, 215, 215, 0.85)';
    rCtx.lineWidth = s.width * 1.6;
    rCtx.lineCap = 'round';
    rCtx.beginPath();
    rCtx.moveTo(s.x1, s.y1);
    rCtx.lineTo(s.x2, s.y2);
    rCtx.stroke();

    // Emissive emerald outer halo
    eCtx.strokeStyle = `rgba(10, 148, 104, ${(0.42 * s.intensity).toFixed(3)})`;
    eCtx.lineWidth = s.width * 3.8;
    eCtx.lineCap = 'round';
    eCtx.beginPath();
    eCtx.moveTo(s.x1, s.y1);
    eCtx.lineTo(s.x2, s.y2);
    eCtx.stroke();

    // Mid emerald core
    eCtx.strokeStyle = `rgba(16, 208, 140, ${(0.9 * s.intensity).toFixed(3)})`;
    eCtx.lineWidth = s.width * 1.55;
    eCtx.beginPath();
    eCtx.moveTo(s.x1, s.y1);
    eCtx.lineTo(s.x2, s.y2);
    eCtx.stroke();

    // Bright hot center filament
    eCtx.strokeStyle = `rgba(167, 243, 208, ${(0.95 * s.intensity).toFixed(3)})`;
    eCtx.lineWidth = Math.max(1, s.width * 0.55);
    eCtx.beginPath();
    eCtx.moveTo(s.x1, s.y1);
    eCtx.lineTo(s.x2, s.y2);
    eCtx.stroke();
  }

  return {
    ironAlbedoMap: finalizeTexture(albedoC, { srgb: true, wrap: THREE.ClampToEdgeWrapping, aniso: maxAniso }),
    ironBumpMap: finalizeTexture(bumpC, { srgb: false, wrap: THREE.ClampToEdgeWrapping, aniso: maxAniso }),
    ironRoughnessMap: finalizeTexture(roughC, { srgb: false, wrap: THREE.ClampToEdgeWrapping, aniso: maxAniso }),
    ironCrackEmissiveMap: finalizeTexture(emC, { srgb: true, wrap: THREE.ClampToEdgeWrapping, aniso: maxAniso }),
  };
}

function buildObsidianMaps(size: number, maxAniso: number) {
  const rng = createSeededRng(7321);
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);

  aCtx.fillStyle = '#0D1216';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#9E9E9E'; // matte/semi-gloss volcanic stone
  rCtx.fillRect(0, 0, size, size);

  // Subtle mineral mottling across basalt slab
  for (let i = 0; i < Math.floor(size * 1.1); i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = (0.02 + rng() * 0.08) * size;
    const v = 12 + Math.floor(rng() * 20);
    const ag = aCtx.createRadialGradient(x, y, 0, x, y, r);
    ag.addColorStop(0, `rgba(${v}, ${v + 6}, ${v + 10}, 0.24)`);
    ag.addColorStop(1, 'rgba(13, 18, 22, 0)');
    aCtx.fillStyle = ag;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();

    const rv = 70 + Math.floor(rng() * 125);
    const rg = rCtx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${rv}, ${rv}, ${rv}, 0.20)`);
    rg.addColorStop(1, 'rgba(158, 158, 158, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();

    const bv = 95 + Math.floor(rng() * 70);
    const bg = bCtx.createRadialGradient(x, y, 0, x, y, r * 0.7);
    bg.addColorStop(0, `rgba(${bv}, ${bv}, ${bv}, 0.22)`);
    bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Natural fractured basalt joints
  const cracks = generateCrackNetwork(size, 5509, 10, 2);
  for (const s of cracks) {
    aCtx.strokeStyle = 'rgba(4, 7, 9, 0.85)';
    aCtx.lineWidth = s.width * 1.4;
    aCtx.lineCap = 'round';
    aCtx.beginPath();
    aCtx.moveTo(s.x1, s.y1);
    aCtx.lineTo(s.x2, s.y2);
    aCtx.stroke();

    // Very subtle dark teal mineral edge catching ambient light
    aCtx.strokeStyle = 'rgba(28, 56, 52, 0.28)';
    aCtx.lineWidth = s.width * 2.2;
    aCtx.beginPath();
    aCtx.moveTo(s.x1, s.y1);
    aCtx.lineTo(s.x2, s.y2);
    aCtx.stroke();

    bCtx.strokeStyle = 'rgba(18, 18, 18, 0.90)';
    bCtx.lineWidth = s.width * 1.7;
    bCtx.lineCap = 'round';
    bCtx.beginPath();
    bCtx.moveTo(s.x1, s.y1);
    bCtx.lineTo(s.x2, s.y2);
    bCtx.stroke();

    rCtx.strokeStyle = 'rgba(220, 220, 220, 0.7)';
    rCtx.lineWidth = s.width * 1.6;
    rCtx.beginPath();
    rCtx.moveTo(s.x1, s.y1);
    rCtx.lineTo(s.x2, s.y2);
    rCtx.stroke();
  }

  return {
    obsidianAlbedoMap: finalizeTexture(albedoC, { srgb: true, repeat: [2, 2], aniso: maxAniso }),
    obsidianBumpMap: finalizeTexture(bumpC, { srgb: false, repeat: [2, 2], aniso: maxAniso }),
    obsidianRoughnessMap: finalizeTexture(roughC, { srgb: false, repeat: [2, 2], aniso: maxAniso }),
  };
}

/**
 * 2x2 atlas of strictly original abstract geometric sigils:
 * - Tile 0 (bottom-left UV 0,0): Concentric ring + rotated diamond + axial ticks
 * - Tile 1 (bottom-right UV 0.5,0): Nested hexagon + inner triad rays
 * - Tile 2 (top-left UV 0,0.5): Split arc rings + central prism dot
 * - Tile 3 (top-right UV 0.5,0.5): Intersected kite chevrons + orbital ring
 * Zero real-world alphabets, zero brand marks, zero copied fictional emblems.
 */
function buildSigilAtlasMap(size: number, maxAniso: number): THREE.CanvasTexture {
  const s = Math.min(512, Math.max(256, size));
  const [canvas, ctx] = makeCanvas(s, s);
  ctx.clearRect(0, 0, s, s);
  const half = s * 0.5;
  const drawGlowStroke = (drawPath: () => void, lw: number) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Outer emerald bloom
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
    ctx.lineWidth = lw * 3.8;
    ctx.beginPath();
    drawPath();
    ctx.stroke();
    // Crisp emerald body
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.95)';
    ctx.lineWidth = lw * 1.45;
    ctx.beginPath();
    drawPath();
    ctx.stroke();
    // Hot pale core
    ctx.strokeStyle = 'rgba(209, 250, 229, 1.0)';
    ctx.lineWidth = lw * 0.55;
    ctx.beginPath();
    drawPath();
    ctx.stroke();
  };

  const lw = Math.max(2, s * 0.0085);
  const r = half * 0.34;

  // Tile 2 (canvas top-left -> UV y 0.5..1): Split orbital rings + prism diamond
  {
    const cx = half * 0.5;
    const cy = half * 0.5;
    drawGlowStroke(() => {
      ctx.arc(cx, cy, r, -0.4, 2.2);
    }, lw);
    drawGlowStroke(() => {
      ctx.arc(cx, cy, r, Math.PI - 0.4, Math.PI + 2.2);
    }, lw);
    drawGlowStroke(() => {
      ctx.moveTo(cx, cy - r * 0.62);
      ctx.lineTo(cx + r * 0.45, cy);
      ctx.lineTo(cx, cy + r * 0.62);
      ctx.lineTo(cx - r * 0.45, cy);
      ctx.closePath();
    }, lw * 0.9);
  }

  // Tile 3 (canvas top-right -> UV x 0.5..1, y 0.5..1): Orbital ring + intersected chevrons
  {
    const cx = half * 1.5;
    const cy = half * 0.5;
    drawGlowStroke(() => {
      ctx.arc(cx, cy, r * 0.88, 0, Math.PI * 2);
    }, lw * 0.85);
    drawGlowStroke(() => {
      ctx.moveTo(cx - r * 0.72, cy - r * 0.32);
      ctx.lineTo(cx, cy + r * 0.58);
      ctx.lineTo(cx + r * 0.72, cy - r * 0.32);
      ctx.moveTo(cx - r * 0.52, cy + r * 0.42);
      ctx.lineTo(cx, cy - r * 0.62);
      ctx.lineTo(cx + r * 0.52, cy + r * 0.42);
    }, lw * 0.9);
  }

  // Tile 0 (canvas bottom-left -> UV x 0..0.5, y 0..0.5): Concentric diamond + ticks
  {
    const cx = half * 0.5;
    const cy = half * 1.5;
    drawGlowStroke(() => {
      ctx.arc(cx, cy, r * 0.46, 0, Math.PI * 2);
    }, lw * 0.9);
    drawGlowStroke(() => {
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
    }, lw);
    drawGlowStroke(() => {
      ctx.moveTo(cx, cy - r * 1.18);
      ctx.lineTo(cx, cy - r * 0.66);
      ctx.moveTo(cx, cy + r * 0.66);
      ctx.lineTo(cx, cy + r * 1.18);
      ctx.moveTo(cx - r * 1.18, cy);
      ctx.lineTo(cx - r * 0.66, cy);
      ctx.moveTo(cx + r * 0.66, cy);
      ctx.lineTo(cx + r * 1.18, cy);
    }, lw * 0.75);
  }

  // Tile 1 (canvas bottom-right -> UV x 0.5..1, y 0..0.5): Regular hexagon + inner radial triad
  {
    const cx = half * 1.5;
    const cy = half * 1.5;
    drawGlowStroke(() => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }, lw);
    drawGlowStroke(() => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
      }
    }, lw * 0.85);
    drawGlowStroke(() => {
      ctx.arc(cx, cy, r * 0.24, 0, Math.PI * 2);
    }, lw * 0.85);
  }

  return finalizeTexture(canvas, {
    srgb: true,
    wrap: THREE.ClampToEdgeWrapping,
    aniso: maxAniso,
  });
}

function buildMistSpriteMap(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  g.addColorStop(0, 'rgba(215, 255, 236, 0.9)');
  g.addColorStop(0.38, 'rgba(72, 187, 138, 0.45)');
  g.addColorStop(0.75, 'rgba(16, 95, 68, 0.14)');
  g.addColorStop(1, 'rgba(8, 32, 24, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

function buildSparkSpriteMap(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 246, 224, 1)');
  g.addColorStop(0.32, 'rgba(255, 148, 56, 0.95)');
  g.addColorStop(0.7, 'rgba(234, 88, 12, 0.35)');
  g.addColorStop(1, 'rgba(234, 88, 12, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

function buildContactShadowMap(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  // Wide soft outer penumbra + tight dark inner umbra (REALISM_RULES §3)
  const wide = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  wide.addColorStop(0, 'rgba(2, 6, 6, 0.72)');
  wide.addColorStop(0.38, 'rgba(3, 8, 8, 0.42)');
  wide.addColorStop(0.72, 'rgba(4, 10, 9, 0.12)');
  wide.addColorStop(1, 'rgba(4, 10, 9, 0)');
  ctx.fillStyle = wide;
  ctx.fillRect(0, 0, 256, 256);

  const tight = ctx.createRadialGradient(128, 128, 4, 128, 128, 56);
  tight.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
  tight.addColorStop(0.6, 'rgba(0, 0, 0, 0.52)');
  tight.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = tight;
  ctx.fillRect(0, 0, 256, 256);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

export function createEmeraldTexturePack(
  maxTexSize: number,
  maxAniso: number
): EmeraldTexturePack {
  const ironSize = Math.min(1024, Math.max(512, maxTexSize));
  const obsidianSize = Math.min(1024, Math.max(512, maxTexSize));
  const iron = buildIronMaps(ironSize, maxAniso);
  const obsidian = buildObsidianMaps(obsidianSize, maxAniso);
  const sigilAtlasMap = buildSigilAtlasMap(maxTexSize, maxAniso);
  const mistSpriteMap = buildMistSpriteMap();
  const contactShadowMap = buildContactShadowMap();
  const sparkSpriteMap = buildSparkSpriteMap();

  const all = [
    iron.ironAlbedoMap,
    iron.ironBumpMap,
    iron.ironRoughnessMap,
    iron.ironCrackEmissiveMap,
    obsidian.obsidianAlbedoMap,
    obsidian.obsidianBumpMap,
    obsidian.obsidianRoughnessMap,
    sigilAtlasMap,
    mistSpriteMap,
    contactShadowMap,
    sparkSpriteMap,
  ];

  return {
    ...iron,
    ...obsidian,
    sigilAtlasMap,
    mistSpriteMap,
    contactShadowMap,
    sparkSpriteMap,
    dispose() {
      for (const t of all) t.dispose();
    },
  };
}
