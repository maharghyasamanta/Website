import * as THREE from 'three';
import type { FlavorId } from '../data/flavors';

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

  // Subtle horizontal brushed metallic bands
  ctx.save();
  for (let y = 0; y < h; y += 3) {
    const alpha = y % 6 === 0 ? 0.035 : 0.015;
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

  // Top dark silver-rimmed collar banner ("ORIGINAL ZERO SUGAR")
  ctx.save();
  const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.16);
  topGrad.addColorStop(0, isBlue ? '#051536' : '#032018');
  topGrad.addColorStop(1, isBlue ? 'rgba(9,35,86,0)' : 'rgba(4,48,35,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, h * 0.16);

  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = `700 ${Math.round(h * 0.028)}px Manrope, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('PURE ZERO BOTANICAL CRAFT', w * 0.5, h * 0.115);
  ctx.restore();

  // Front face center X = w * 0.5 (due to LatheGeometry phiStart = -Math.PI)
  const cx = w * 0.5;
  const crestY = h * 0.34;
  const crestR = h * 0.135;

  // Crest emblem shield/circle (white outer ring + deep inner backdrop)
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;

  // Silver/white ring
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(cx, crestY, crestR, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.fillStyle = isBlue ? '#0b3a75' : '#064e3b';
  ctx.beginPath();
  ctx.arc(cx, crestY, crestR * 0.88, 0, Math.PI * 2);
  ctx.fill();

  // Accent inner ring
  ctx.strokeStyle = isBlue ? '#38bdf8' : '#34d399';
  ctx.lineWidth = crestR * 0.06;
  ctx.beginPath();
  ctx.arc(cx, crestY, crestR * 0.81, 0, Math.PI * 2);
  ctx.stroke();

  // Stylized twin fruit inside crest (cherries for classic, blueberries for zero lime)
  const fruitColorMain = isBlue ? '#2563eb' : '#e11d48';
  const fruitColorDark = isBlue ? '#1e3a8a' : '#881337';
  const fruitColorHi = isBlue ? '#93c5fd' : '#fda4af';

  // Stem arc
  ctx.strokeStyle = isBlue ? '#86efac' : '#a7f3d0';
  ctx.lineWidth = crestR * 0.075;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - crestR * 0.25, crestY + crestR * 0.05);
  ctx.quadraticCurveTo(cx - crestR * 0.05, crestY - crestR * 0.52, cx + crestR * 0.06, crestY - crestR * 0.56);
  ctx.quadraticCurveTo(cx + crestR * 0.2, crestY - crestR * 0.36, cx + crestR * 0.27, crestY + crestR * 0.12);
  ctx.stroke();

  // Small leaf at stem top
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

    // Specular dot
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(bx - br * 0.32, by - br * 0.32, br * 0.22, br * 0.12, -0.6, 0, Math.PI * 2);
    ctx.fill();
  };

  drawBerry(cx - crestR * 0.26, crestY + crestR * 0.18, crestR * 0.28);
  drawBerry(cx + crestR * 0.24, crestY + crestR * 0.22, crestR * 0.31);
  ctx.restore();

  // Flowing script brand mark ("Soda" + "DIET")
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 italic ${Math.round(h * 0.115)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(isBlue ? 'Zero Lime' : 'Diet Soda', cx, h * 0.6);

  // Subtle pink accent underline swoosh
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = isBlue ? '#fbcfe8' : '#fbcfe8';
  ctx.lineWidth = h * 0.009;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.14, h * 0.635);
  ctx.quadraticCurveTo(cx, h * 0.665, cx + w * 0.14, h * 0.625);
  ctx.stroke();

  // Subtitle + volume specs
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = `700 ${Math.round(h * 0.03)}px Manrope, sans-serif`;
  ctx.fillText(isBlue ? 'KEY LIME & BLUEBERRY' : 'GUARANÁ & CHERRY', cx, h * 0.705);

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = `600 ${Math.round(h * 0.026)}px Inter, sans-serif`;
  ctx.fillText('350ml  ·  ZERO SUGAR', cx, h * 0.79);
  ctx.restore();

  // Back side nutrition facts block (at u = 0.05..0.18 and u = 0.85..0.95)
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
  // Mini barcode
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
 * Generates paired condensation droplet bump & roughness maps for realistic chilled metal look.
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

  // Base brushed metal grain
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#484848'; // Smooth satin metallic (~0.28 roughness)
  rCtx.fillRect(0, 0, size, size);

  // Horizontal micro-brush streaks
  for (let y = 0; y < size; y += 2) {
    const v = 120 + ((y * 17) % 18);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(0, y, size, 1);
  }

  // Deterministic pseudo-random water condensation droplets
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.5 + rand() * 5.5;

    // Raised dome on bump map
    const bg = bCtx.createRadialGradient(x, y, 0, x, y, r);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.7, '#b5b5b5');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();

    // Very glossy wet droplet on roughness map (dark = glossy)
    rCtx.fillStyle = '#0c0c0c';
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    rCtx.fill();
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

  // Soft waxy atmospheric bloom mottling
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 18;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(186, 214, 255, ${0.025 + rand() * 0.035})`);
    g.addColorStop(1, 'rgba(186, 214, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a rich saffron-stained aged basmati rice procedural CanvasTexture for the 3D Biriyani dome.
 */
export function createSaffronRiceTexture(maxAnisotropy: number = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e7c17a';
  ctx.fillRect(0, 0, size, size);

  let seed = 2025;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const grainColors = ['#fffbeb', '#fef3c7', '#fde68a', '#f59e0b', '#d97706', '#fbbf24'];

  // Layered individual basmati grains
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const angle = rand() * Math.PI * 2;
    const len = 7 + rand() * 7;
    const wid = 1.8 + rand() * 1.1;
    const color = grainColors[Math.floor(rand() * grainColors.length)];

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(120, 53, 15, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0.8, 0.8, len * 0.5, wid * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, len * 0.5, wid * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Caramelized birista onion slivers, saffron threads, and mint flecks
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const angle = rand() * Math.PI * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const kind = rand();
    if (kind < 0.45) {
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(-5, -1, 10, 2);
    } else if (kind < 0.78) {
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-4, -0.8, 8, 1.5);
    } else {
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates paired hammered-copper bump and roughness maps for the Biriyani Handi pot.
 */
export function createCopperHammeredMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#404040';
  rCtx.fillRect(0, 0, size, size);

  let seed = 777;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 9;
    const g = bCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, '#5a5a5a');
    g.addColorStop(0.75, '#a8a8a8');
    g.addColorStop(1, 'rgba(136,136,136,0)');
    bCtx.fillStyle = g;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();

    rCtx.fillStyle = `rgba(36, 36, 36, ${0.25 + rand() * 0.25})`;
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    rCtx.fill();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 2);

  return { bumpMap, roughnessMap };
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

  if (flavor === 'biriyani') {
    // Drop shadow behind copper handi
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(cx + 4, 320, 68, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle rising steam wisps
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

    // Brass side handles
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(46, 224, 16, Math.PI * 0.55, Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(194, 224, 16, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();

    // Saffron Basmati Rice Mound
    const riceGrad = ctx.createRadialGradient(cx - 18, 156, 10, cx, 180, 74);
    riceGrad.addColorStop(0, '#fffbeb');
    riceGrad.addColorStop(0.55, '#fbbf24');
    riceGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = riceGrad;
    ctx.beginPath();
    ctx.ellipse(cx, 192, 68, 56, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Grain flecks on rice mound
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

    // Fresh Mint Garnish on Crown
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.ellipse(cx - 8, 134, 14, 7, -0.45, 0, Math.PI * 2);
    ctx.ellipse(cx + 9, 136, 13, 6.5, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Copper Handi Belly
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

    // Brass rim collar
    ctx.fillStyle = '#fcd34d';
    ctx.beginPath();
    ctx.ellipse(cx, 192, 76, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Front crest label on pot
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

  // Drop shadow behind can
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx + 6, 324, 52, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Aluminum top neck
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

  // Rim oval
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(cx, bodyTop - 16, bodyW / 2 - 10, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Main body gradient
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

  // Specular vertical highlight bar
  const sheen = ctx.createLinearGradient(bodyX + 16, 0, bodyX + 42, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.28)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(bodyX + 16, bodyTop + 6, 26, bodyBottom - bodyTop - 12);

  // Center emblem circle
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, 152, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isBlue ? '#1e40af' : '#065f46';
  ctx.beginPath();
  ctx.arc(cx, 152, 22, 0, Math.PI * 2);
  ctx.fill();

  // Twin berries in emblem
  ctx.fillStyle = isBlue ? '#60a5fa' : '#f43f5e';
  ctx.beginPath();
  ctx.arc(cx - 7, 156, 7.5, 0, Math.PI * 2);
  ctx.arc(cx + 7, 157, 8, 0, Math.PI * 2);
  ctx.fill();

  // Brand title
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

  // Bottom aluminum chime
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.roundRect(bodyX + 8, bodyBottom - 4, bodyW - 16, 12, [0, 0, 10, 10]);
  ctx.fill();

  return canvas.toDataURL('image/png');
}
