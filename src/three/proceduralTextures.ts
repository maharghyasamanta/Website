import * as THREE from 'three';
import type { FlavorId } from '../data/flavors';

/**
 * Repeats a 2D draw callback across 3x3 wrap offsets so procedural textures tile seamlessly.
 */
function drawSeamless(
  size: number,
  x: number,
  y: number,
  draw: (dx: number, dy: number) => void
) {
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      draw(x + ox * size, y + oy * size);
    }
  }
}

/**
 * Draws the shared twin-berry crest and sweeping brand label onto a 2D canvas.
 */
function drawCanArtwork(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  flavor: FlavorId
) {
  const isBlue = flavor === 'blue';

  // Metallic brushed base gradient
  const bg = ctx.createLinearGradient(0, 0, w, h);
  if (isBlue) {
    bg.addColorStop(0, '#092356');
    bg.addColorStop(0.28, '#1645a3');
    bg.addColorStop(0.5, '#1d56c4');
    bg.addColorStop(0.75, '#0f337d');
    bg.addColorStop(1, '#071a42');
  } else {
    bg.addColorStop(0, '#043023');
    bg.addColorStop(0.28, '#0a6d4e');
    bg.addColorStop(0.5, '#0f8b63');
    bg.addColorStop(0.75, '#074e38');
    bg.addColorStop(1, '#03251b');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fine horizontal brushed aluminum sheen lines
  ctx.save();
  for (let y = 0; y < h; y += 2) {
    const alpha = y % 4 === 0 ? 0.032 : 0.012;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillRect(0, y, w, 1);
  }
  ctx.restore();

  // Dynamic diagonal satin highlight ribbons across the wrap
  ctx.save();
  const ribbonGrad = ctx.createLinearGradient(0, h * 0.15, w, h * 0.85);
  ribbonGrad.addColorStop(0, 'rgba(255,255,255,0)');
  ribbonGrad.addColorStop(0.45, isBlue ? 'rgba(56,189,248,0.16)' : 'rgba(52,211,153,0.16)');
  ribbonGrad.addColorStop(0.52, 'rgba(255,255,255,0.22)');
  ribbonGrad.addColorStop(0.6, isBlue ? 'rgba(56,189,248,0.12)' : 'rgba(52,211,153,0.12)');
  ribbonGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = ribbonGrad;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.bezierCurveTo(w * 0.35, h * 0.38, w * 0.65, h * 0.72, w, h * 0.44);
  ctx.lineTo(w, h * 0.64);
  ctx.bezierCurveTo(w * 0.65, h * 0.88, w * 0.35, h * 0.56, 0, h * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Top dark silver-rimmed collar banner
  ctx.save();
  const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.16);
  topGrad.addColorStop(0, isBlue ? '#051536' : '#032018');
  topGrad.addColorStop(1, isBlue ? 'rgba(9,35,86,0)' : 'rgba(4,48,35,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, h * 0.16);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `700 ${Math.round(h * 0.028)}px Manrope, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('PURE ZERO BOTANICAL CRAFT', w * 0.5, h * 0.115);
  ctx.restore();

  // Front face center X = w * 0.5 (due to LatheGeometry phiStart = -Math.PI)
  const cx = w * 0.5;
  const crestY = h * 0.34;
  const crestR = h * 0.135;

  // Crest emblem shield/circle
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(cx, crestY, crestR, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.fillStyle = isBlue ? '#0b3a75' : '#064e3b';
  ctx.beginPath();
  ctx.arc(cx, crestY, crestR * 0.88, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isBlue ? '#38bdf8' : '#34d399';
  ctx.lineWidth = crestR * 0.06;
  ctx.beginPath();
  ctx.arc(cx, crestY, crestR * 0.81, 0, Math.PI * 2);
  ctx.stroke();

  const fruitColorMain = isBlue ? '#2563eb' : '#be123c';
  const fruitColorDark = isBlue ? '#1e3a8a' : '#6b0a26';
  const fruitColorHi = isBlue ? '#93c5fd' : '#fda4af';

  ctx.strokeStyle = isBlue ? '#86efac' : '#a7f3d0';
  ctx.lineWidth = crestR * 0.075;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - crestR * 0.25, crestY + crestR * 0.05);
  ctx.quadraticCurveTo(cx - crestR * 0.05, crestY - crestR * 0.52, cx + crestR * 0.06, crestY - crestR * 0.56);
  ctx.quadraticCurveTo(cx + crestR * 0.2, crestY - crestR * 0.36, cx + crestR * 0.27, crestY + crestR * 0.12);
  ctx.stroke();

  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.ellipse(
    cx + crestR * 0.21,
    crestY - crestR * 0.45,
    crestR * 0.18,
    crestR * 0.08,
    -0.45,
    0,
    Math.PI * 2
  );
  ctx.fill();

  const drawBerry = (bx: number, by: number, br: number) => {
    const fg = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, br * 0.1, bx, by, br);
    fg.addColorStop(0, fruitColorHi);
    fg.addColorStop(0.35, fruitColorMain);
    fg.addColorStop(1, fruitColorDark);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.beginPath();
    ctx.ellipse(bx - br * 0.32, by - br * 0.32, br * 0.22, br * 0.12, -0.6, 0, Math.PI * 2);
    ctx.fill();
  };

  drawBerry(cx - crestR * 0.26, crestY + crestR * 0.18, crestR * 0.28);
  drawBerry(cx + crestR * 0.24, crestY + crestR * 0.22, crestR * 0.31);
  ctx.restore();

  // Flowing script brand mark
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 italic ${Math.round(h * 0.115)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(isBlue ? 'Zero Lime' : 'Diet Soda', cx, h * 0.6);

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#fbcfe8';
  ctx.lineWidth = h * 0.009;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.14, h * 0.635);
  ctx.quadraticCurveTo(cx, h * 0.665, cx + w * 0.14, h * 0.625);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = `700 ${Math.round(h * 0.03)}px Manrope, sans-serif`;
  ctx.fillText(isBlue ? 'KEY LIME & BLUEBERRY' : 'GUARANÁ & CHERRY', cx, h * 0.705);

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = `600 ${Math.round(h * 0.026)}px Inter, sans-serif`;
  ctx.fillText('350ml  ·  ZERO SUGAR', cx, h * 0.79);
  ctx.restore();

  // Back side nutrition facts block
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillRect(w * 0.04, h * 0.28, w * 0.13, h * 0.42);
  ctx.fillStyle = '#09090b';
  ctx.font = `800 ${Math.round(h * 0.025)}px Inter, sans-serif`;
  ctx.fillText('NUTRITION FACTS', w * 0.052, h * 0.33);
  ctx.fillRect(w * 0.05, h * 0.345, w * 0.11, 3);
  ctx.font = `600 ${Math.round(h * 0.02)}px Inter, sans-serif`;
  ctx.fillText('Calories          0', w * 0.052, h * 0.39);
  ctx.fillText('Total Sugars     0g', w * 0.052, h * 0.435);
  ctx.fillText('Sodium         15mg', w * 0.052, h * 0.48);
  ctx.fillText('Natural Extract 120mg', w * 0.052, h * 0.525);
  ctx.fillRect(w * 0.05, h * 0.55, w * 0.11, 2);
  for (let i = 0; i < 22; i++) {
    const bw = i % 3 === 0 ? 4 : 2;
    ctx.fillRect(w * 0.054 + i * 7, h * 0.58, bw, h * 0.08);
  }
  ctx.restore();
}

export function createCanLabelTexture(
  flavor: FlavorId,
  maxAnisotropy: number = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  drawCanArtwork(ctx, canvas.width, canvas.height, flavor);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates seamless condensation droplet + micro-drip bump & roughness maps.
 */
export function createCondensationMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#4a4a4a';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const v = 122 + ((y * 17) % 16);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(0, y, size, 1);
  }

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Seamless micro-mist & primary condensation beads
  for (let i = 0; i < 360; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = i < 240 ? 1.0 + rand() * 2.5 : 2.8 + rand() * 5.2;

    drawSeamless(size, x, y, (dx, dy) => {
      const bg = bCtx.createRadialGradient(dx, dy, 0, dx, dy, r);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.68, '#b8b8b8');
      bg.addColorStop(1, 'rgba(128,128,128,0)');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.arc(dx, dy, r, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = '#080808';
      rCtx.beginPath();
      rCtx.arc(dx, dy, r * 0.9, 0, Math.PI * 2);
      rCtx.fill();
    });
  }

  // Subtle vertical condensation drip streaks
  for (let i = 0; i < 16; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 28 + rand() * 56;
    drawSeamless(size, x, y, (dx, dy) => {
      const sg = rCtx.createLinearGradient(dx, dy, dx, dy + len);
      sg.addColorStop(0, 'rgba(10,10,10,0.9)');
      sg.addColorStop(1, 'rgba(74,74,74,0)');
      rCtx.strokeStyle = sg;
      rCtx.lineWidth = 2.2;
      rCtx.beginPath();
      rCtx.moveTo(dx, dy);
      rCtx.lineTo(dx + (rand() - 0.5) * 4, dy + len);
      rCtx.stroke();
    });
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 1);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 1);

  return { bumpMap, roughnessMap };
}

/**
 * Generates a realistic mottled dark Bing-cherry skin albedo texture.
 */
export function createCherrySkinTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#6a071c');
  grad.addColorStop(0.45, '#9d0b28');
  grad.addColorStop(0.85, '#7e0820');
  grad.addColorStop(1, '#4d0413');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let seed = 313;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 18;
    const deep = rand() > 0.45;
    drawSeamless(size, x, y, (dx, dy) => {
      const g = ctx.createRadialGradient(dx, dy, 0, dx, dy, r);
      g.addColorStop(
        0,
        deep ? `rgba(74, 4, 18, ${0.08 + rand() * 0.1})` : `rgba(210, 32, 68, ${0.06 + rand() * 0.08})`
      );
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Generates a mottled dusty indigo-blue surface texture for 3D blueberries.
 */
export function createBlueberryBloomTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#5a7bb0');
  grad.addColorStop(0.35, '#2b4785');
  grad.addColorStop(0.75, '#1b2e5e');
  grad.addColorStop(1, '#101d40');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let seed = 99;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 18;
    drawSeamless(size, x, y, (dx, dy) => {
      const g = ctx.createRadialGradient(dx, dy, 0, dx, dy, r);
      g.addColorStop(0, `rgba(186, 214, 255, ${0.025 + rand() * 0.035})`);
      g.addColorStop(1, 'rgba(186, 214, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Deterministic spatial saffron marbling field used coherently across 2D rice bed
 * and 3D instanced basmati grains so golden saffron pockets look naturally steamed.
 */
function sampleSaffronField(nx: number, ny: number): number {
  const swirl =
    Math.sin(nx * 5.2 + Math.cos(ny * 4.1) * 1.4) * 0.55 +
    Math.cos(ny * 6.4 - Math.sin(nx * 3.7) * 1.2) * 0.45 +
    Math.sin((nx + ny) * 9.5) * 0.25;
  return swirl;
}

/**
 * Generates high-detail 1024x1024 planar-mapped saffron basmati rice albedo, bump,
 * and ghee-sheen roughness maps with dense overlapping grains and rim occlusion.
 */
export function createSaffronRiceTexture(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Deep toasted-spice crevice background (never exposed flat mud; acts as inter-grain shadow)
  ctx.fillStyle = '#3b1506';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, size, size);

  let seed = 2025;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Helper to draw a slender tapered basmati grain (pointed tips, no blunt ovals)
  const drawGrainPath = (c: CanvasRenderingContext2D, len: number, wid: number) => {
    const hl = len * 0.5;
    const hw = wid * 0.5;
    c.beginPath();
    c.moveTo(-hl, 0);
    c.quadraticCurveTo(-hl * 0.35, -hw * 1.15, 0, -hw);
    c.quadraticCurveTo(hl * 0.35, -hw * 1.15, hl, 0);
    c.quadraticCurveTo(hl * 0.35, hw * 1.15, 0, hw);
    c.quadraticCurveTo(-hl * 0.35, hw * 1.15, -hl, 0);
    c.closePath();
  };

  const deepShadowPalettes = [
    ['#cbb994', '#bfa980', '#d6c6a5'],
    ['#ca9a36', '#b88324', '#d4a74a'],
    ['#b45309', '#9a3412', '#c25e12'],
  ];
  const midPalettes = [
    ['#faf6ea', '#f5eedc', '#efe3c6'],
    ['#fde68a', '#f7cf62', '#f1be42'],
    ['#f59e0b', '#e07612', '#d97706'],
  ];
  const topPalettes = [
    ['#fffef9', '#fdf8e8', '#faf1d6'],
    ['#fef08a', '#fde047', '#fbbf24'],
    ['#fb923c', '#f59e0b', '#ea580c'],
  ];

  // Three dense overlapping grain passes so grains form a true fluffy rice carpet
  const passes = [
    { count: 8000, palettes: deepShadowPalettes, aoAlpha: 0.5, bumpBase: 75, roughHex: '#9e9e9e', lenMin: 13, lenVar: 8, widMin: 3.3, widVar: 1.4 },
    { count: 9000, palettes: midPalettes, aoAlpha: 0.45, bumpBase: 135, roughHex: '#666666', lenMin: 14, lenVar: 9, widMin: 3.1, widVar: 1.3 },
    { count: 7000, palettes: topPalettes, aoAlpha: 0.42, bumpBase: 195, roughHex: '#3c3c3c', lenMin: 15, lenVar: 10, widMin: 2.9, widVar: 1.2 },
  ];

  for (const pass of passes) {
    for (let i = 0; i < pass.count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      // Slight gentle local directional clumping so neighboring grains rest together naturally
      const flowAngle =
        Math.sin((x / size) * 7.5 + (y / size) * 5.2) * 0.65 + (rand() - 0.5) * 2.4;
      const len = pass.lenMin + rand() * pass.lenVar;
      const wid = pass.widMin + rand() * pass.widVar;

      const nx = x / size - 0.5;
      const ny = y / size - 0.5;
      const field = sampleSaffronField(nx, ny) + (rand() - 0.5) * 0.55;
      const pIdx = field > 0.34 ? 2 : field > -0.22 ? 1 : 0;
      const palette = pass.palettes[pIdx];
      const baseColor = palette[Math.floor(rand() * palette.length)];

      // Albedo with soft crevice shadow + warm highlight spine
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(flowAngle);
      ctx.fillStyle = `rgba(38, 12, 3, ${pass.aoAlpha})`;
      ctx.translate(1.1, 1.3);
      drawGrainPath(ctx, len * 1.08, wid * 1.16);
      ctx.fill();
      ctx.translate(-1.1, -1.3);

      const gGrad = ctx.createLinearGradient(-len * 0.5, -wid * 0.5, len * 0.5, wid * 0.5);
      gGrad.addColorStop(0, baseColor);
      gGrad.addColorStop(0.5, pIdx === 0 ? '#ffffff' : baseColor);
      gGrad.addColorStop(1, baseColor);
      ctx.fillStyle = gGrad;
      drawGrainPath(ctx, len, wid);
      ctx.fill();
      ctx.restore();

      // Bump height
      bCtx.save();
      bCtx.translate(x, y);
      bCtx.rotate(flowAngle);
      const bVal = Math.min(255, pass.bumpBase + Math.floor(rand() * 55));
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      drawGrainPath(bCtx, len * 0.94, wid * 0.9);
      bCtx.fill();
      bCtx.restore();

      // Roughness (ghee-glazed top grains reflect softly; deep grains stay matte)
      rCtx.save();
      rCtx.translate(x, y);
      rCtx.rotate(flowAngle);
      rCtx.fillStyle = pass.roughHex;
      drawGrainPath(rCtx, len * 0.88, wid * 0.82);
      rCtx.fill();
      rCtx.restore();
    }
  }

  // Fine caramelized birista flecks, crimson saffron threads, & toasted spice seeds
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const angle = rand() * Math.PI * 2;
    const kind = rand();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (kind < 0.45) {
      ctx.strokeStyle = 'rgba(72, 22, 7, 0.85)';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 5 + rand() * 5, 0, Math.PI * 0.78);
      ctx.stroke();
    } else if (kind < 0.75) {
      ctx.strokeStyle = 'rgba(153, 27, 27, 0.88)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.quadraticCurveTo(0, -2.5, 6, 1);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(20, 83, 45, 0.85)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle rim contact shadow inside the pot border (radial vignette for planar dome)
  const aoGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.34,
    size * 0.5,
    size * 0.5,
    size * 0.51
  );
  aoGrad.addColorStop(0, 'rgba(30, 10, 2, 0)');
  aoGrad.addColorStop(0.75, 'rgba(30, 10, 2, 0.22)');
  aoGrad.addColorStop(1, 'rgba(20, 6, 1, 0.62)');
  ctx.fillStyle = aoGrad;
  ctx.fillRect(0, 0, size, size);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates veined botanical mint leaf albedo and crinkled micro-bump textures.
 */
export function createMintLeafMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, size, 0, 0);
  baseGrad.addColorStop(0, '#14532d');
  baseGrad.addColorStop(0.45, '#166534');
  baseGrad.addColorStop(0.85, '#15803d');
  baseGrad.addColorStop(1, '#22a14d');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  // Crinkled mint leaf surface pebbling
  let seed = 551;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3 + rand() * 7;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(134,239,172,0.08)' : 'rgba(5,46,22,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bg = bCtx.createRadialGradient(x, y, 0, x, y, r);
    bg.addColorStop(0, '#a8a8a8');
    bg.addColorStop(1, 'rgba(120,120,120,0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Central midrib + branching curved pinnate leaf veins
  ctx.strokeStyle = 'rgba(187, 247, 208, 0.34)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.98);
  ctx.lineTo(size * 0.5, size * 0.04);
  ctx.stroke();

  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 4;
  bCtx.beginPath();
  bCtx.moveTo(size * 0.5, size * 0.98);
  bCtx.lineTo(size * 0.5, size * 0.04);
  bCtx.stroke();

  ctx.lineWidth = 2.2;
  bCtx.lineWidth = 2.4;
  for (let i = 1; i <= 6; i++) {
    const vy = size * (0.9 - i * 0.125);
    const tipY = vy - size * 0.14;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(size * 0.5, vy);
      ctx.quadraticCurveTo(size * (0.5 + dir * 0.22), vy - size * 0.03, size * (0.5 + dir * 0.44), tipY);
      ctx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(size * 0.5, vy);
      bCtx.quadraticCurveTo(size * (0.5 + dir * 0.22), vy - size * 0.03, size * (0.5 + dir * 0.44), tipY);
      bCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates fibrous dried-bark albedo, wrinkled ridge bump, and woody roughness maps
 * for 3D Star Anise carpels (Illicium verum).
 */
export function createStarAniseWoodMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base cinnamon-russet dried bark gradient
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#4f1d0b');
  grad.addColorStop(0.35, '#8c3c19');
  grad.addColorStop(0.7, '#9e4720');
  grad.addColorStop(1, '#5a220d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#cfcfcf';
  rCtx.fillRect(0, 0, size, size);

  let seed = 8841;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Organic weathered dried-husk mottling
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 26;
    const pale = rand() > 0.45;
    drawSeamless(size, x, y, (dx, dy) => {
      const g = ctx.createRadialGradient(dx, dy, 0, dx, dy, r);
      g.addColorStop(
        0,
        pale ? `rgba(196, 118, 66, ${0.08 + rand() * 0.1})` : `rgba(42, 13, 4, ${0.12 + rand() * 0.14})`
      );
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Fine longitudinal fibrous bark grain + wrinkled ridges
  for (let i = 0; i < 720; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 32 + rand() * 88;
    const lw = 1.0 + rand() * 2.2;
    const bright = rand() > 0.48;
    drawSeamless(size, x, y, (dx, dy) => {
      ctx.strokeStyle = bright
        ? `rgba(194, 120, 72, ${0.14 + rand() * 0.16})`
        : `rgba(44, 14, 4, ${0.18 + rand() * 0.22})`;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.quadraticCurveTo(
        dx + (rand() - 0.5) * 8,
        dy + len * 0.5,
        dx + (rand() - 0.5) * 6,
        dy + len
      );
      ctx.stroke();

      bCtx.strokeStyle = bright ? 'rgba(225,225,225,0.28)' : 'rgba(38,38,38,0.32)';
      bCtx.lineWidth = lw * 1.1;
      bCtx.beginPath();
      bCtx.moveTo(dx, dy);
      bCtx.lineTo(dx + (rand() - 0.5) * 5, dy + len);
      bCtx.stroke();
    });
  }

  // Subtle transverse dried bark wrinkles & micro-pits
  for (let i = 0; i < 280; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 6 + rand() * 14;
    drawSeamless(size, x, y, (dx, dy) => {
      bCtx.strokeStyle = 'rgba(42,42,42,0.28)';
      bCtx.lineWidth = 1.4;
      bCtx.beginPath();
      bCtx.moveTo(dx - rx, dy);
      bCtx.quadraticCurveTo(dx, dy + (rand() - 0.5) * 5, dx + rx, dy);
      bCtx.stroke();

      rCtx.fillStyle = `rgba(175,175,175,${0.25 + rand() * 0.25})`;
      rCtx.fillRect(dx - rx * 0.5, dy - 1, rx, 2);
    });
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates fibrous striated papery sage-green husk textures for 3D Cardamom pods.
 */
export function createCardamomHuskMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Dried olive-sage husk with warm tawny calyx tips at top & bottom
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#695328');
  grad.addColorStop(0.14, '#7d9b37');
  grad.addColorStop(0.5, '#9ab551');
  grad.addColorStop(0.86, '#769132');
  grad.addColorStop(1, '#5e4921');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  // Longitudinal fibrous cardamom veins
  let seed = 432;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const pale = rand() > 0.4;
    ctx.strokeStyle = pale
      ? `rgba(218, 232, 162, ${0.14 + rand() * 0.16})`
      : `rgba(74, 92, 26, ${0.15 + rand() * 0.16})`;
    ctx.lineWidth = 1.2 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 6, size * 0.33, x + (rand() - 0.5) * 6, size * 0.66, x, size);
    ctx.stroke();

    bCtx.strokeStyle = pale ? 'rgba(210,210,210,0.34)' : 'rgba(55,55,55,0.34)';
    bCtx.lineWidth = 1.4;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x, size);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates seamless hammered-copper patina albedo, bump, and roughness maps
 * with realistic warm rose-copper body and soot-kissed lower base patina.
 */
export function createCopperHammeredMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Vertical heat-patina gradient (base of pot is slightly flame-burnished bronze, top is rich rose-copper)
  const patGrad = aCtx.createLinearGradient(0, size, 0, 0);
  patGrad.addColorStop(0, '#5a230e');
  patGrad.addColorStop(0.2, '#9a441e');
  patGrad.addColorStop(0.55, '#d6743d');
  patGrad.addColorStop(0.88, '#e38750');
  patGrad.addColorStop(1, '#c96f3b');
  aCtx.fillStyle = patGrad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#8a8a8a';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, size, size);

  // Subtle horizontal artisan spinning polish marks (seamless across full width)
  for (let y = 0; y < size; y += 2) {
    aCtx.fillStyle = y % 4 === 0 ? 'rgba(255,220,190,0.035)' : 'rgba(60,20,5,0.03)';
    aCtx.fillRect(0, y, size, 1);
  }

  let seed = 777;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Seamless hammered dimples (wrapping across x = 0..size)
  for (let i = 0; i < 640; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 11;
    const warm = rand() > 0.5;

    for (let ox = -1; ox <= 1; ox++) {
      const dx = x + ox * size;

      const ag = aCtx.createRadialGradient(dx, y, 0, dx, y, r);
      ag.addColorStop(0, warm ? 'rgba(255,205,165,0.08)' : 'rgba(92,32,12,0.09)');
      ag.addColorStop(0.75, 'rgba(0,0,0,0.03)');
      ag.addColorStop(1, 'rgba(0,0,0,0)');
      aCtx.fillStyle = ag;
      aCtx.beginPath();
      aCtx.arc(dx, y, r, 0, Math.PI * 2);
      aCtx.fill();

      const bg = bCtx.createRadialGradient(dx, y, 0, dx, y, r);
      bg.addColorStop(0, '#585858');
      bg.addColorStop(0.72, '#a6a6a6');
      bg.addColorStop(1, 'rgba(138,138,138,0)');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.arc(dx, y, r, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = `rgba(38, 38, 38, ${0.22 + rand() * 0.25})`;
      rCtx.beginPath();
      rCtx.arc(dx, y, r * 0.8, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(2, 1);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.repeat.set(2, 1);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.repeat.set(2, 1);

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates a soft organic radial steam/vapor puff sprite for rising Dum Biriyani aroma.
 */
export function createSteamPuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const g1 = ctx.createRadialGradient(size * 0.5, size * 0.5, 2, size * 0.5, size * 0.5, size * 0.46);
  g1.addColorStop(0, 'rgba(255, 248, 235, 0.42)');
  g1.addColorStop(0.45, 'rgba(254, 243, 219, 0.16)');
  g1.addColorStop(1, 'rgba(254, 243, 219, 0)');
  ctx.fillStyle = g1;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.46, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates high-resolution seamless oiled walnut dining-table plank albedo, bump, and roughness maps.
 */
export function createWalnutTableMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Warm walnut wood planks (4 horizontal planks across tile height)
  const plankCount = 4;
  const plankH = size / plankCount;
  const plankTones = ['#4a2e1b', '#553520', '#412817', '#50321e'];

  for (let p = 0; p < plankCount; p++) {
    const py = p * plankH;
    ctx.fillStyle = plankTones[p];
    ctx.fillRect(0, py, size, plankH);

    // Subtle tonal depth within each plank
    const pGrad = ctx.createLinearGradient(0, py, 0, py + plankH);
    pGrad.addColorStop(0, 'rgba(18, 9, 4, 0.22)');
    pGrad.addColorStop(0.18, 'rgba(120, 74, 40, 0.08)');
    pGrad.addColorStop(0.82, 'rgba(120, 74, 40, 0.05)');
    pGrad.addColorStop(1, 'rgba(16, 8, 3, 0.28)');
    ctx.fillStyle = pGrad;
    ctx.fillRect(0, py, size, plankH);
  }

  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#868686';
  rCtx.fillRect(0, 0, size, size);

  let seed = 919;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Organic horizontal walnut grain fibers & cathedral wave streaks
  for (let p = 0; p < plankCount; p++) {
    const py = p * plankH;
    const waveFreq = 0.008 + rand() * 0.008;
    const waveAmp = 5 + rand() * 9;
    const phase = rand() * Math.PI * 2;

    for (let i = 0; i < 220; i++) {
      const y = py + 4 + rand() * (plankH - 8);
      const dark = rand() > 0.38;
      const lw = 0.8 + rand() * 2.2;
      ctx.strokeStyle = dark
        ? `rgba(26, 13, 6, ${0.14 + rand() * 0.18})`
        : `rgba(148, 96, 56, ${0.09 + rand() * 0.12})`;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 32) {
        const wy = y + Math.sin(x * waveFreq + phase + y * 0.03) * waveAmp;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      bCtx.strokeStyle = dark ? 'rgba(65,65,65,0.28)' : 'rgba(165,165,165,0.22)';
      bCtx.lineWidth = lw;
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 64) {
        const wy = y + Math.sin(x * waveFreq + phase + y * 0.03) * waveAmp;
        if (x === 0) bCtx.moveTo(x, wy);
        else bCtx.lineTo(x, wy);
      }
      bCtx.stroke();

      if (dark) {
        rCtx.strokeStyle = `rgba(195,195,195,${0.18 + rand() * 0.18})`;
        rCtx.lineWidth = lw;
        rCtx.beginPath();
        rCtx.moveTo(0, y);
        rCtx.lineTo(size, y);
        rCtx.stroke();
      }
    }

    // Crisp plank bevel seam groove
    ctx.fillStyle = 'rgba(12, 5, 2, 0.72)';
    ctx.fillRect(0, py, size, 3);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, py, size, 4);
    rCtx.fillStyle = '#e5e5e5';
    rCtx.fillRect(0, py, size, 4);
  }

  // Fine wood vessel pores
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 6 + rand() * 16;
    ctx.fillStyle = 'rgba(20, 9, 4, 0.25)';
    ctx.fillRect(x, y, len, 1);
    bCtx.fillStyle = 'rgba(40,40,40,0.35)';
    bCtx.fillRect(x, y, len, 1);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 2);

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates woven slate-cork coaster & brass-trim trivet textures.
 */
export function createWovenCoasterMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#332b24';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  const step = 8;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const horiz = ((x / step + y / step) | 0) % 2 === 0;
      ctx.fillStyle = horiz ? '#4b3f35' : '#28211c';
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
      bCtx.fillStyle = horiz ? '#bcbcbc' : '#4a4a4a';
      bCtx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates natural oatmeal-cream woven linen napkin textures.
 */
export function createLinenFabricMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#ddd3c2';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < size; i += 3) {
    ctx.fillStyle = i % 6 === 0 ? 'rgba(180, 166, 145, 0.25)' : 'rgba(248, 243, 234, 0.28)';
    ctx.fillRect(0, i, size, 1);
    ctx.fillRect(i, 0, 1, size);

    bCtx.fillStyle = i % 6 === 0 ? '#626262' : '#a8a8a8';
    bCtx.fillRect(0, i, size, 1);
    bCtx.fillRect(i, 0, 1, size);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 4);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 4);

  return { map, bumpMap };
}

/**
 * Generates a soft ambient-occlusion contact shadow decal for grounding items on the wooden table.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(8, 4, 1, 0.78)');
  grad.addColorStop(0.5, 'rgba(10, 5, 2, 0.42)');
  grad.addColorStop(0.8, 'rgba(12, 6, 2, 0.12)');
  grad.addColorStop(1, 'rgba(12, 6, 2, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a photorealistic Campa Cola 200ml wrap-around label texture (1024x512)
 * matching the iconic purple base, angled red-magenta brush splash, bold white CAMPA COLA logotype,
 * "CELEBRATING 50 YEARS" mark, MRP ₹20 badge, and back-side nutrition panel.
 */
export function createCampaLabelTexture(maxAnisotropy: number = 4): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Authentic deep royal Campa violet-purple base wrap
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#3d1570');
  bg.addColorStop(0.25, '#4b1c88');
  bg.addColorStop(0.55, '#552096');
  bg.addColorStop(0.85, '#45177c');
  bg.addColorStop(1, '#330f61');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal wrap-film sheen & micro condensation shimmer
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(0, y, w, 1);
  }

  let seed = 5050;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 140; i++) {
    const dx = rand() * w;
    const dy = rand() * h;
    ctx.fillStyle = `rgba(255,255,255,${0.04 + rand() * 0.1})`;
    ctx.beginPath();
    ctx.arc(dx, dy, 0.7 + rand() * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Front face center (u = 0.52)
  const cx = w * 0.52;

  // Fine vertical seam print mark on left side (as seen on real bottle)
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(w * 0.285, h * 0.62, 2, h * 0.24);

  // Left-side MRP ₹20 Badge (plum-magenta box matching photo)
  const badgeX = w * 0.308;
  const badgeY = h * 0.14;
  const badgeW = 64;
  const badgeH = 120;
  ctx.save();
  ctx.fillStyle = '#7b1970';
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '700 12px Manrope, sans-serif';
  ctx.fillText('MRP', badgeX + badgeW * 0.5, badgeY + 21);
  ctx.font = '900 32px Manrope, sans-serif';
  ctx.fillText('₹20', badgeX + badgeW * 0.5, badgeY + 68);
  ctx.font = '700 8px Inter, sans-serif';
  ctx.fillText('INCL. OF ALL TAXES', badgeX + badgeW * 0.5, badgeY + 100);
  ctx.restore();

  // Top "CELEBRATING 50 YEARS" heading
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '600 17px Manrope, sans-serif';
  ctx.fillText('CELEBRATING', cx - 10, h * 0.22);
  ctx.font = '900 20px Manrope, sans-serif';
  ctx.fillText('50 YEARS', cx - 10, h * 0.285);
  ctx.restore();

  // Dynamic Angled Crimson-to-Magenta Painterly Bristle Brushstroke Splash behind CAMPA
  ctx.save();
  ctx.translate(cx, h * 0.54);
  ctx.rotate(-0.16);

  const splashGrad = ctx.createLinearGradient(-155, 55, 165, -75);
  splashGrad.addColorStop(0, '#e52516');
  splashGrad.addColorStop(0.55, '#dc264f');
  splashGrad.addColorStop(0.85, '#b82e82');
  splashGrad.addColorStop(1, '#9d2b8a');
  ctx.fillStyle = splashGrad;

  ctx.beginPath();
  ctx.moveTo(-148, -42);
  ctx.lineTo(-114, -40);
  ctx.lineTo(-132, -30);
  ctx.lineTo(106, -98);
  ctx.lineTo(146, -120);
  ctx.lineTo(162, -96);
  ctx.lineTo(142, -74);
  ctx.lineTo(168, -60);
  ctx.lineTo(126, 38);
  ctx.lineTo(142, 46);
  ctx.lineTo(-132, 82);
  ctx.lineTo(-152, 62);
  ctx.lineTo(-128, 48);
  ctx.lineTo(-156, 30);
  ctx.lineTo(-134, 14);
  ctx.lineTo(-158, -6);
  ctx.lineTo(-130, -24);
  ctx.closePath();
  ctx.fill();

  // Extra fine painterly dry-brush bristles at ends
  ctx.fillStyle = '#e52516';
  for (let b = 0; b < 5; b++) {
    ctx.fillRect(-162 - b * 4, -20 + b * 18, 22, 4);
  }

  // Bold slanted condensed white CAMPA wordmark + TM
  ctx.shadowColor = 'rgba(24, 0, 14, 0.28)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.scale(0.8, 1.12);
  ctx.transform(1, 0, -0.19, 1, 0, 0);
  ctx.font = '900 106px Manrope, Impact, sans-serif';
  ctx.fillText('CAMPA', 0, 3);
  ctx.restore();

  ctx.shadowColor = 'transparent';
  ctx.font = '800 13px Inter, sans-serif';
  ctx.fillText('TM', 142, -52);
  ctx.restore();

  // Crisp centered COLA nestled directly beneath CAMPA in bottom curve of splash
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '800 32px Manrope, sans-serif';
  ctx.fillText('COLA', cx + 4, h * 0.805);
  ctx.restore();

  // Back side nutrition & batch info (u near 0.08 and 0.92)
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = '700 14px Manrope, sans-serif';
  ctx.fillText('CAMPA COLA · CARBONATED WATER', 36, h * 0.25);
  ctx.font = '500 11px Inter, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fillText('SERVING SIZE: 200 ML', 36, h * 0.33);
  ctx.fillText('ENERGY: 88 KCAL · TOTAL SUGARS: 21.8G', 36, h * 0.39);
  ctx.fillText('CONTAINS CAFFEINE · SERVE CHILLED', 36, h * 0.45);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, h * 0.52, 180, 72);
  ctx.fillText('RECYCLABLE PET BOTTLE', 48, h * 0.62);
  ctx.fillText('CRUSH BOTTLE AFTER USE', 48, h * 0.69);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates an effervescent caramel-cream micro-bubble foam ring texture
 * for the flat liquid top meniscus inside the 200ml Campa Cola PET bottle.
 */
export function createColaFoamTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1d0a04';
  ctx.fillRect(0, 0, size, size);

  let seed = 2026;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const cx = size * 0.5;
  const cy = size * 0.5;
  for (let i = 0; i < 650; i++) {
    const a = rand() * Math.PI * 2;
    const rad = (0.42 + Math.pow(rand(), 0.45) * 0.56) * (size * 0.46);
    const bx = cx + Math.cos(a) * rad;
    const by = cy + Math.sin(a) * rad;
    const br = 1.5 + rand() * 4.5;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(245, 222, 196, 0.72)' : 'rgba(180, 120, 78, 0.65)';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Generates a lacy transparent wrap-around bubble foam collar texture (1024x128)
 * hugging the shoulder meniscus inside the PET bottle wall just like real carbonated cola.
 */
export function createColaFoamBandTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Subtle caramelized cola base froth fading cleanly at top
  const bandGrad = ctx.createLinearGradient(0, h, 0, 0);
  bandGrad.addColorStop(0, 'rgba(58, 28, 14, 0.85)');
  bandGrad.addColorStop(0.32, 'rgba(218, 194, 168, 0.68)');
  bandGrad.addColorStop(0.68, 'rgba(238, 222, 204, 0.38)');
  bandGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, h * 0.38, w, h * 0.62);

  let seed = 9182;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Multi-scale lacy bubble pockets with dark rims + wet white specular dots
  for (let i = 0; i < 1400; i++) {
    const x = rand() * w;
    const t = Math.pow(rand(), 1.35);
    const y = h * (0.94 - t * 0.72);
    const r = 1.6 + (1 - t) * 5.2 * rand();

    ctx.fillStyle =
      rand() > 0.35
        ? `rgba(244, 229, 210, ${0.42 + (1 - t) * 0.36})`
        : `rgba(182, 146, 114, ${0.38 + (1 - t) * 0.32})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(54, 24, 11, ${0.48 + (1 - t) * 0.35})`;
    ctx.lineWidth = Math.max(0.7, r * 0.22);
    ctx.stroke();

    if (r > 2.4) {
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath();
      ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Generates crisp procedural 2D preview thumbnails for the right-side carousel cards
 * so cards have zero external URL dependencies.
 */
export function createCardCanThumbnailDataUrl(flavor: FlavorId): string {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const cx = 120;

  if (flavor === 'campa') {
    // Ground contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, 330, 38, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Ribbed purple screw cap
    ctx.fillStyle = '#7e22ce';
    ctx.beginPath();
    ctx.roundRect(cx - 19, 26, 38, 25, [6, 6, 2, 2]);
    ctx.fill();
    ctx.fillStyle = '#a855f7';
    for (let x = cx - 15; x <= cx + 13; x += 5) {
      ctx.fillRect(x, 28, 2, 21);
    }

    // Slender misty frosted PET neck & shoulder
    const shoulderGrad = ctx.createLinearGradient(cx - 42, 51, cx + 42, 126);
    shoulderGrad.addColorStop(0, 'rgba(226, 232, 240, 0.5)');
    shoulderGrad.addColorStop(0.5, 'rgba(248, 250, 252, 0.78)');
    shoulderGrad.addColorStop(1, 'rgba(148, 163, 184, 0.42)');
    ctx.fillStyle = shoulderGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 16, 51);
    ctx.lineTo(cx + 16, 51);
    ctx.bezierCurveTo(cx + 20, 78, cx + 44, 92, cx + 44, 126);
    ctx.lineTo(cx - 44, 126);
    ctx.bezierCurveTo(cx - 44, 92, cx - 20, 78, cx - 16, 51);
    ctx.closePath();
    ctx.fill();

    // Slender dark fizzy cola torso & pinched waisted petaloid bottom
    const colaGrad = ctx.createLinearGradient(cx - 44, 0, cx + 44, 0);
    colaGrad.addColorStop(0, '#070201');
    colaGrad.addColorStop(0.32, '#240c05');
    colaGrad.addColorStop(0.65, '#130502');
    colaGrad.addColorStop(1, '#060101');
    ctx.fillStyle = colaGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 44, 118);
    ctx.lineTo(cx + 44, 118);
    ctx.lineTo(cx + 44, 224);
    ctx.quadraticCurveTo(cx + 30, 252, cx + 41, 294);
    ctx.quadraticCurveTo(cx + 39, 326, cx + 18, 328);
    ctx.quadraticCurveTo(cx, 320, cx - 18, 328);
    ctx.quadraticCurveTo(cx - 39, 326, cx - 41, 294);
    ctx.quadraticCurveTo(cx - 30, 252, cx - 44, 224);
    ctx.closePath();
    ctx.fill();

    // Fizzy cream foam rim line
    ctx.fillStyle = 'rgba(232, 204, 174, 0.78)';
    ctx.fillRect(cx - 42, 116, 84, 7);

    // Purple wrap label + red splash + CAMPA COLA
    ctx.fillStyle = '#4c1d95';
    ctx.fillRect(cx - 44, 152, 88, 68);
    ctx.save();
    ctx.translate(cx + 3, 184);
    ctx.rotate(-0.15);
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(-34, -15, 68, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 17px Manrope, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CAMPA', 0, 0);
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 9px Manrope, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COLA · 200ml', cx, 211);

    // Glossy PET vertical specular streak
    const gloss = ctx.createLinearGradient(cx - 32, 0, cx - 14, 0);
    gloss.addColorStop(0, 'rgba(255,255,255,0)');
    gloss.addColorStop(0.5, 'rgba(255,255,255,0.24)');
    gloss.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(cx - 32, 86, 18, 230);

    return canvas.toDataURL('image/png');
  }

  if (flavor === 'biriyani') {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(cx + 4, 320, 68, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.45)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const sx = cx + i * 24;
      ctx.beginPath();
      ctx.moveTo(sx, 118);
      ctx.quadraticCurveTo(sx - 10, 92, sx + 4, 68);
      ctx.quadraticCurveTo(sx + 12, 48, sx - 2, 28);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(46, 224, 16, Math.PI * 0.55, Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(194, 224, 16, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();

    const riceGrad = ctx.createRadialGradient(cx - 18, 156, 10, cx, 180, 74);
    riceGrad.addColorStop(0, '#fffbeb');
    riceGrad.addColorStop(0.55, '#fbbf24');
    riceGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = riceGrad;
    ctx.beginPath();
    ctx.ellipse(cx, 192, 68, 56, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    const flecks = [
      [-32, 170, '#fef3c7'],
      [-12, 152, '#dc2626'],
      [18, 164, '#fffbeb'],
      [36, 178, '#7c2d12'],
      [-4, 178, '#f59e0b'],
      [22, 148, '#fef3c7'],
      [-24, 184, '#b91c1c'],
      [8, 182, '#fffbeb'],
    ] as const;
    for (const [dx, py, col] of flecks) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(cx + dx, py, 5, 2.2, dx * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.ellipse(cx - 8, 134, 14, 7, -0.45, 0, Math.PI * 2);
    ctx.ellipse(cx + 9, 136, 13, 6.5, 0.5, 0, Math.PI * 2);
    ctx.fill();

    const potGrad = ctx.createLinearGradient(46, 0, 194, 0);
    potGrad.addColorStop(0, '#451a03');
    potGrad.addColorStop(0.3, '#d97706');
    potGrad.addColorStop(0.5, '#fbbf24');
    potGrad.addColorStop(0.75, '#b45309');
    potGrad.addColorStop(1, '#451a03');

    ctx.fillStyle = potGrad;
    ctx.beginPath();
    ctx.moveTo(46, 192);
    ctx.bezierCurveTo(38, 265, 62, 312, cx, 314);
    ctx.bezierCurveTo(178, 312, 202, 265, 194, 192);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fcd34d';
    ctx.beginPath();
    ctx.ellipse(cx, 192, 76, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold italic 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Biriyani', cx, 256);
    ctx.fillStyle = '#fbcfe8';
    ctx.fillRect(cx - 28, 264, 56, 2.5);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = 'bold 10px Manrope, sans-serif';
    ctx.fillText('SAFFRON DUM', cx, 282);

    return canvas.toDataURL('image/png');
  }

  const isBlue = flavor === 'blue';
  const bodyW = 114;
  const bodyX = cx - bodyW / 2;
  const bodyTop = 68;
  const bodyBottom = 312;

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx + 6, 324, 52, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const neckGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
  neckGrad.addColorStop(0, '#94a3b8');
  neckGrad.addColorStop(0.35, '#f8fafc');
  neckGrad.addColorStop(0.7, '#cbd5e1');
  neckGrad.addColorStop(1, '#64748b');

  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(bodyX + 10, bodyTop - 16);
  ctx.lineTo(bodyX + bodyW - 10, bodyTop - 16);
  ctx.lineTo(bodyX + bodyW, bodyTop + 10);
  ctx.lineTo(bodyX, bodyTop + 10);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(cx, bodyTop - 16, bodyW / 2 - 10, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.stroke();

  const bodyGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
  if (isBlue) {
    bodyGrad.addColorStop(0, '#0c2352');
    bodyGrad.addColorStop(0.32, '#3b82f6');
    bodyGrad.addColorStop(0.55, '#1d4ed8');
    bodyGrad.addColorStop(1, '#081a3d');
  } else {
    bodyGrad.addColorStop(0, '#042f22');
    bodyGrad.addColorStop(0.32, '#10b981');
    bodyGrad.addColorStop(0.55, '#057a55');
    bodyGrad.addColorStop(1, '#022319');
  }

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(bodyX, bodyTop, bodyW, bodyBottom - bodyTop, [10, 10, 14, 14]);
  ctx.fill();

  const sheen = ctx.createLinearGradient(bodyX + 16, 0, bodyX + 42, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.28)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(bodyX + 16, bodyTop + 6, 26, bodyBottom - bodyTop - 12);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, 152, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isBlue ? '#1e40af' : '#065f46';
  ctx.beginPath();
  ctx.arc(cx, 152, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isBlue ? '#60a5fa' : '#f43f5e';
  ctx.beginPath();
  ctx.arc(cx - 7, 156, 7.5, 0, Math.PI * 2);
  ctx.arc(cx + 7, 157, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold italic 18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(isBlue ? 'Zero Lime' : 'Diet Soda', cx, 212);

  ctx.fillStyle = '#fbcfe8';
  ctx.fillRect(cx - 26, 220, 52, 2.5);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 10px Manrope, sans-serif';
  ctx.fillText('ZERO SUGAR', cx, 242);
  ctx.font = '600 9px Inter, sans-serif';
  ctx.fillText('350ml', cx, 286);

  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.roundRect(bodyX + 8, bodyBottom - 4, bodyW - 16, 12, [0, 0, 10, 10]);
  ctx.fill();

  return canvas.toDataURL('image/png');
}
