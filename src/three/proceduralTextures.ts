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
 * Generates high-detail 1024x1024 seamless saffron basmati rice albedo, bump, and ghee roughness maps.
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

  // Rich spice-masala shadow bed between grains
  ctx.fillStyle = '#78350f';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#262626';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  let seed = 2025;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Saffron-marbled patches across the rice bed
  const grainPalettes = [
    ['#fffdf5', '#fef9e7', '#fef3c7'], // White long-grain basmati
    ['#fde68a', '#fcd34d', '#fbbf24'], // Pale saffron yellow
    ['#f59e0b', '#d97706', '#ea580c'], // Deep Kashmiri saffron orange
  ];

  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const angle = rand() * Math.PI * 2;
    const len = 14 + rand() * 14;
    const wid = 3.2 + rand() * 1.8;

    // Spatial saffron clustering for natural dum marbling
    const clusterVal =
      Math.sin((x / size) * Math.PI * 4) * Math.cos((y / size) * Math.PI * 4) +
      (rand() - 0.5) * 0.9;
    const pIdx = clusterVal > 0.3 ? 2 : clusterVal > -0.25 ? 1 : 0;
    const palette = grainPalettes[pIdx];
    const color = palette[Math.floor(rand() * palette.length)];

    drawSeamless(size, x, y, (dx, dy) => {
      // Albedo grain with soft ambient occlusion outline
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(angle);
      ctx.fillStyle = 'rgba(69, 26, 3, 0.45)';
      ctx.beginPath();
      ctx.ellipse(1.2, 1.5, len * 0.54, wid * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();

      const gGrad = ctx.createLinearGradient(-len * 0.5, -wid * 0.5, len * 0.5, wid * 0.5);
      gGrad.addColorStop(0, color);
      gGrad.addColorStop(0.5, '#fffdf7');
      gGrad.addColorStop(1, color);
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, len * 0.5, wid * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Bump height (bright ridge along grain spine)
      bCtx.save();
      bCtx.translate(dx, dy);
      bCtx.rotate(angle);
      const bVal = 145 + Math.floor(rand() * 95);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.beginPath();
      bCtx.ellipse(0, 0, len * 0.48, wid * 0.46, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();

      // Roughness (ghee-coated grains have subtle sheen ~0.38 vs crevices ~0.85)
      rCtx.save();
      rCtx.translate(dx, dy);
      rCtx.rotate(angle);
      rCtx.fillStyle = '#5c5c5c';
      rCtx.beginPath();
      rCtx.ellipse(0, 0, len * 0.44, wid * 0.4, 0, 0, Math.PI * 2);
      rCtx.fill();
      rCtx.restore();
    });
  }

  // Caramelized birista onion slivers, crimson saffron threads, and chopped coriander/mint
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const angle = rand() * Math.PI * 2;
    const kind = rand();
    drawSeamless(size, x, y, (dx, dy) => {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(angle);
      if (kind < 0.48) {
        ctx.strokeStyle = '#5c1d0c';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 8 + rand() * 5, 0, Math.PI * 0.85);
        ctx.stroke();
      } else if (kind < 0.78) {
        ctx.strokeStyle = '#b91c1c';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.quadraticCurveTo(0, -3, 7, 1);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.ellipse(0, 0, 6, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  return { map, bumpMap, roughnessMap };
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
