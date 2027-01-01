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

export type CampaCanVariant = 'lemon' | 'cola' | 'orange';

export type PosterBackdropMode =
  | 'campa-violet'
  | 'campa-lemon'
  | 'campa-orange'
  | 'refreshing-violet';

/**
 * Generates high-resolution 2048x1024 transparent editorial backdrop typography
 * rendered directly behind the 3D hero product inside the WebGL scene:
 * - 'campa-*': 3 stacked bold condensed CAMPA rows glowing behind sleek cans
 * - 'refreshing-violet': Massive condensed REFRESHING spanning behind the PET bottle
 */
export function createPosterBackdropTexture(
  mode: PosterBackdropMode,
  maxAnisotropy: number = 4
): THREE.CanvasTexture {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  if (mode === 'refreshing-violet') {
    // Moody poster-grade giant condensed "REFRESHING" across full width
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const grad = ctx.createLinearGradient(0, h * 0.14, 0, h * 0.86);
    grad.addColorStop(0, 'rgba(130, 56, 214, 0.22)');
    grad.addColorStop(0.28, 'rgba(154, 72, 240, 0.44)');
    grad.addColorStop(0.68, 'rgba(104, 34, 178, 0.26)');
    grad.addColorStop(1, 'rgba(54, 16, 98, 0.04)');
    ctx.fillStyle = grad;
    ctx.translate(w * 0.5, h * 0.49);
    ctx.scale(0.84, 1.56);
    ctx.font = '900 330px Archivo, Impact, sans-serif';
    ctx.fillText('REFRESHING', 0, 0);
    ctx.restore();
  } else {
    const colors =
      mode === 'campa-lemon'
        ? {
            top: 'rgba(232, 244, 128, 0.52)',
            mid: 'rgba(248, 255, 196, 0.34)',
            bot: 'rgba(180, 196, 24, 0.08)',
            glow: 'rgba(218, 232, 60, 0.28)',
          }
        : mode === 'campa-orange'
        ? {
            top: 'rgba(255, 200, 120, 0.54)',
            mid: 'rgba(255, 224, 172, 0.36)',
            bot: 'rgba(220, 108, 16, 0.08)',
            glow: 'rgba(248, 146, 40, 0.28)',
          }
        : {
            top: 'rgba(236, 152, 255, 0.62)',
            mid: 'rgba(248, 214, 255, 0.42)',
            bot: 'rgba(164, 72, 228, 0.08)',
            glow: 'rgba(196, 86, 255, 0.34)',
          };

    const rows = [
      { y: h * 0.2, alpha: 1.0 },
      { y: h * 0.48, alpha: 0.84 },
      { y: h * 0.76, alpha: 0.34 },
    ];

    rows.forEach((row, idx) => {
      ctx.save();
      ctx.globalAlpha = row.alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = colors.glow;
      ctx.shadowBlur = idx === 0 ? 28 : 18;
      const g = ctx.createLinearGradient(0, row.y - 120, 0, row.y + 120);
      g.addColorStop(0, colors.top);
      g.addColorStop(0.55, colors.mid);
      g.addColorStop(1, colors.bot);
      ctx.fillStyle = g;
      ctx.translate(w * 0.5, row.y);
      ctx.scale(1.16, 1.08);
      ctx.font = '900 286px Archivo, Impact, sans-serif';
      ctx.fillText('CAMPA', 0, 0);
      ctx.restore();
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-resolution 2048x1024 sleek metallic wrap textures for the three
 * Campa 50-Year heritage cans: Lemon (yellow/green), Cola (purple/crimson-magenta),
 * and Orange (golden-orange/deep crimson) matching the poster artwork with dewy condensation.
 */
export function createCampaCanLabelTexture(
  variant: CampaCanVariant,
  maxAnisotropy: number = 4
): THREE.CanvasTexture {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const palette =
    variant === 'lemon'
      ? {
          bgStops: ['#9ea905', '#c2cc0c', '#d5de14', '#b6c009', '#8e9704'],
          slashStops: ['#065421', '#0a6f2e', '#0e8537', '#054a1e'],
          bristleLeft: '#0c7831',
          bristleRight: '#05451b',
          headerText: '#0d2611',
          flavorLine1: 'LEMON',
          flavorLine2: 'FLAVOURED',
          flavorText: '#0b220e',
          stampGrad: ['#086629', '#0c7d33', '#05491c'],
          panelBg: 'rgba(248, 252, 224, 0.94)',
          panelAccent: '#0c6b2d',
          barcodeNum: '8 906163 451029',
        }
      : variant === 'orange'
      ? {
          bgStops: ['#8a3602', '#b84f05', '#d4650a', '#ae4804', '#7a2e02'],
          slashStops: ['#781210', '#961915', '#681111', '#4d0c0e'],
          bristleLeft: '#a31c16',
          bristleRight: '#570e0f',
          headerText: '#fffaf0',
          flavorLine1: 'ORANGE',
          flavorLine2: 'FLAVOURED',
          flavorText: '#fff9ed',
          stampGrad: ['#851512', '#a11c16', '#5c0f0e'],
          panelBg: 'rgba(255, 246, 232, 0.94)',
          panelAccent: '#8a1712',
          barcodeNum: '8 906163 451036',
        }
      : {
          bgStops: ['#1e0940', '#331268', '#421a82', '#2d0f5e', '#170633'],
          slashStops: ['#c91b18', '#c21636', '#9e1d58', '#681566'],
          bristleLeft: '#d12420',
          bristleRight: '#7c1c75',
          headerText: '#ffffff',
          flavorLine1: 'COLA',
          flavorLine2: '',
          flavorText: '#ffffff',
          stampGrad: ['#c6202c', '#bd1d3d', '#8c1c5a'],
          panelBg: 'rgba(248, 244, 255, 0.94)',
          panelAccent: '#3e187a',
          barcodeNum: '8 906163 451012',
        };

  // Brushed metallic base wrap gradient across cylinder circumference
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, palette.bgStops[0]);
  bg.addColorStop(0.22, palette.bgStops[1]);
  bg.addColorStop(0.5, palette.bgStops[2]);
  bg.addColorStop(0.78, palette.bgStops[3]);
  bg.addColorStop(1, palette.bgStops[4]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical metallic specular sheen band on shoulders & flanks
  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
  vGrad.addColorStop(0.08, 'rgba(255,255,255,0.08)');
  vGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
  vGrad.addColorStop(0.92, 'rgba(0,0,0,0.06)');
  vGrad.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  // Fine horizontal brushed aluminum grain lines
  for (let y = 0; y < h; y += 2) {
    const a = y % 4 === 0 ? 0.024 : 0.01;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fillRect(0, y, w, 1);
  }

  // Deterministic chilled condensation mist + 3D-shaded water droplets across the aluminum sleeve
  let seed = variant === 'lemon' ? 7101 : variant === 'orange' ? 7303 : 7202;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const dx = rand() * w;
    const dy = rand() * h;
    const r = 0.8 + rand() * 2.1;
    ctx.fillStyle =
      rand() > 0.35
        ? `rgba(255,255,255,${0.06 + rand() * 0.16})`
        : `rgba(0,0,0,${0.05 + rand() * 0.08})`;
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---------------------------------------------------------------------------
  // FRONT HERO FACE (cx = w * 0.50 -> faces camera with LatheGeometry phiStart = -PI)
  // ---------------------------------------------------------------------------
  const cx = w * 0.5;

  // Dynamic diagonal painterly dry-brush slash sweeping bottom-left to top-right
  ctx.save();
  ctx.translate(cx + 4, h * 0.53);
  ctx.rotate(-0.56);

  // Subtle dark contact depth beneath the bold painted slash
  ctx.save();
  ctx.translate(6, 12);
  ctx.fillStyle = 'rgba(10, 2, 18, 0.24)';
  ctx.beginPath();
  ctx.roundRect(-258, -118, 516, 236, 38);
  ctx.fill();
  ctx.restore();

  const slashGrad = ctx.createLinearGradient(-260, 120, 260, -120);
  slashGrad.addColorStop(0, palette.slashStops[0]);
  slashGrad.addColorStop(0.36, palette.slashStops[1]);
  slashGrad.addColorStop(0.72, palette.slashStops[2]);
  slashGrad.addColorStop(1, palette.slashStops[3]);
  ctx.fillStyle = slashGrad;

  ctx.beginPath();
  ctx.moveTo(-252, -96);
  ctx.lineTo(-190, -126);
  ctx.lineTo(-124, -108);
  ctx.lineTo(-42, -138);
  ctx.lineTo(48, -116);
  ctx.lineTo(132, -140);
  ctx.lineTo(208, -112);
  ctx.lineTo(276, -122);
  ctx.lineTo(246, -54);
  ctx.lineTo(286, -12);
  ctx.lineTo(248, 38);
  ctx.lineTo(278, 86);
  ctx.lineTo(212, 122);
  ctx.lineTo(136, 108);
  ctx.lineTo(54, 138);
  ctx.lineTo(-36, 114);
  ctx.lineTo(-120, 140);
  ctx.lineTo(-198, 112);
  ctx.lineTo(-270, 124);
  ctx.lineTo(-244, 62);
  ctx.lineTo(-288, 14);
  ctx.lineTo(-250, -40);
  ctx.closePath();
  ctx.fill();

  // Sharp dry-brush bristle tips flying off left & right ends
  ctx.fillStyle = palette.bristleLeft;
  for (let i = 0; i < 9; i++) {
    const by = -94 + i * 24;
    const bw = 34 + rand() * 58;
    ctx.fillRect(-252 - bw * 0.72, by, bw, 7 + rand() * 9);
  }
  ctx.fillStyle = palette.bristleRight;
  for (let i = 0; i < 9; i++) {
    const by = -96 + i * 24;
    const bw = 34 + rand() * 58;
    ctx.fillRect(240 - bw * 0.16, by, bw, 7 + rand() * 9);
  }
  ctx.restore();

  // Crisp centered "CELEBRATING 50 YEARS" perched directly above the diagonal slash
  ctx.save();
  ctx.translate(cx - 24, h * 0.215);
  ctx.fillStyle = palette.headerText;
  ctx.textAlign = 'center';
  if (variant !== 'lemon') {
    ctx.shadowColor = 'rgba(0,0,0,0.58)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;
  }
  ctx.font = '800 28px Manrope, sans-serif';
  ctx.fillText('CELEBRATING', 0, 0);
  ctx.font = '900 34px Manrope, sans-serif';
  ctx.fillText('50 YEARS', 0, 35);
  ctx.restore();

  // Iconic bold slanted white "CAMPA" wordmark nestled cleanly inside the diagonal slash
  ctx.save();
  ctx.translate(cx + 4, h * 0.53);
  ctx.rotate(-0.56);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(12, 4, 22, 0.48)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.scale(0.84, 1.24);
  ctx.transform(1, 0, -0.16, 1, 0, 0);
  ctx.font = '900 162px Archivo, Manrope, Impact, sans-serif';
  ctx.fillText('CAMPA', 0, 4);
  ctx.restore();

  ctx.shadowColor = 'transparent';
  ctx.font = '800 21px Inter, sans-serif';
  ctx.fillText('TM', 236, -80);
  ctx.restore();

  // Bottom flavour name ("COLA" / "LEMON FLAVOURED" / "ORANGE FLAVOURED") centered cleanly below slash
  ctx.save();
  ctx.translate(cx + 26, h * 0.805);
  ctx.fillStyle = palette.flavorText;
  ctx.textAlign = 'center';
  if (variant !== 'lemon') {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
  }
  if (palette.flavorLine2) {
    ctx.font = '900 46px Archivo, Manrope, sans-serif';
    ctx.fillText(palette.flavorLine1, 0, 0);
    ctx.font = '900 30px Manrope, sans-serif';
    ctx.fillText(palette.flavorLine2, 0, 36);
  } else {
    ctx.font = '900 58px Archivo, Manrope, sans-serif';
    ctx.fillText(palette.flavorLine1, 0, 14);
  }
  ctx.restore();

  // Realistic 3D-shaded chilled condensation droplets over artwork (matching Poster 1)
  for (let i = 0; i < 165; i++) {
    const dx = cx - 340 + rand() * 680;
    const dy = 38 + rand() * (h - 76);
    const r = 2.4 + Math.pow(rand(), 1.9) * 8.2;
    const ry = r * (1.05 + rand() * 0.34);

    // Drop shadow underneath bead
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(dx + 1.4, dy + 2.4, r * 0.96, ry * 0.94, 0, 0, Math.PI * 2);
    ctx.fill();

    // Translucent water lens with subtle rim refraction
    const dGrad = ctx.createRadialGradient(dx - r * 0.28, dy - ry * 0.28, r * 0.08, dx, dy, ry);
    dGrad.addColorStop(0, 'rgba(255,255,255,0.42)');
    dGrad.addColorStop(0.55, 'rgba(255,255,255,0.12)');
    dGrad.addColorStop(0.86, 'rgba(0,0,0,0.22)');
    dGrad.addColorStop(1, 'rgba(255,255,255,0.34)');
    ctx.fillStyle = dGrad;
    ctx.beginPath();
    ctx.ellipse(dx, dy, r, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp bright pinpoint highlight
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.arc(dx - r * 0.32, dy - ry * 0.32, Math.max(0.8, r * 0.24), 0, Math.PI * 2);
    ctx.fill();
  }

  // Front green vegetarian square dot mark near bottom-left of hero face
  ctx.save();
  const vegX = cx - 216;
  const vegY = h * 0.855;
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.fillRect(vegX, vegY, 34, 34);
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 4;
  ctx.strokeRect(vegX + 2, vegY + 2, 30, 30);
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.arc(vegX + 17, vegY + 17, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ---------------------------------------------------------------------------
  // RIGHT SIDE HERITAGE STAMP
  // ---------------------------------------------------------------------------
  const sx = w * 0.725;
  const sy = h * 0.27;
  const sw = 210;
  const sh = 420;
  ctx.save();
  const stGrad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
  stGrad.addColorStop(0, palette.stampGrad[0]);
  stGrad.addColorStop(0.55, palette.stampGrad[1]);
  stGrad.addColorStop(1, palette.stampGrad[2]);
  ctx.fillStyle = stGrad;
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 16);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px Manrope, sans-serif';
  ctx.fillText('REFRESH WITH', sx + sw / 2, sy + 72);
  ctx.font = '900 30px Archivo, Manrope, sans-serif';
  ctx.fillText('THE GREAT', sx + sw / 2, sy + 116);
  ctx.fillText('INDIAN', sx + sw / 2, sy + 152);
  ctx.fillText('TASTE', sx + sw / 2, sy + 188);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '700 20px Manrope, sans-serif';
  ctx.fillText('EST. 1972', sx + sw / 2, sy + 244);
  ctx.fillRect(sx + 48, sy + 264, sw - 96, 2.5);
  ctx.font = '700 18px Inter, sans-serif';
  ctx.fillText('SERVE CHILLED', sx + sw / 2, sy + 306);
  ctx.font = '900 26px Manrope, sans-serif';
  ctx.fillText('250 ml', sx + sw / 2, sy + 356);
  ctx.restore();

  // ---------------------------------------------------------------------------
  // BACK PANEL NUTRITION & BARCODE
  // ---------------------------------------------------------------------------
  ctx.save();
  const px = w * 0.04;
  const py = h * 0.25;
  const pw = w * 0.2;
  const ph = h * 0.56;
  ctx.fillStyle = palette.panelBg;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 14);
  ctx.fill();

  ctx.fillStyle = palette.panelAccent;
  ctx.textAlign = 'left';
  ctx.font = '800 20px Inter, sans-serif';
  ctx.fillText('NUTRITION INFO', px + 22, py + 42);
  ctx.fillRect(px + 22, py + 54, pw - 44, 3);

  ctx.fillStyle = '#18181b';
  ctx.font = '600 16px Inter, sans-serif';
  const rows: Array<[string, string]> = [
    ['Serve Size', '250ml Can'],
    ['Energy', variant === 'cola' ? '108 kcal' : '112 kcal'],
    ['Carbohydrate', variant === 'cola' ? '27g' : '28g'],
    ['Total Sugars', variant === 'cola' ? '26.5g' : '27.5g'],
    ['Sodium', '18mg'],
  ];
  rows.forEach(([k, v], i) => {
    const ry = py + 94 + i * 38;
    ctx.textAlign = 'left';
    ctx.fillText(k, px + 22, ry);
    ctx.textAlign = 'right';
    ctx.fillText(v, px + pw - 22, ry);
    ctx.fillStyle = 'rgba(24,24,27,0.14)';
    ctx.fillRect(px + 22, ry + 11, pw - 44, 1);
    ctx.fillStyle = '#18181b';
  });

  // Barcode
  const bx = px + 26;
  const by = py + 332;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx, by, pw - 52, 114);
  ctx.fillStyle = '#111827';
  for (let i = 0; i < 42; i++) {
    const bw = i % 4 === 0 ? 4 : i % 3 === 0 ? 3 : 1.8;
    ctx.fillRect(bx + 18 + i * 7.2, by + 16, bw, 70);
  }
  ctx.textAlign = 'center';
  ctx.font = '700 14px Inter, sans-serif';
  ctx.fillText(palette.barcodeNum, bx + (pw - 52) / 2, by + 104);

  ctx.fillStyle = '#18181b';
  ctx.font = '700 16px Inter, sans-serif';
  ctx.fillText('CARBONATED WATER · 250ml', px + pw / 2, py + ph - 32);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates the high-resolution Paper Boat Zero — Sparkling Coffee (Dark Roast)
 * 300ml sleek aluminum can sleeve texture with espresso matte finish, top roasted
 * coffee bean cluster, golden script "zero" wordmark, right-side icon strip,
 * and back compliance/nutrition panel.
 */
export function createCoffeeCanLabelTexture(
  maxAnisotropy: number = 4
): THREE.CanvasTexture {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  let seed = 31047;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Deep satin-matte espresso dark-roast base wrap
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, '#120905');
  bg.addColorStop(0.22, '#24140c');
  bg.addColorStop(0.45, '#3b2316');
  bg.addColorStop(0.55, '#351f14');
  bg.addColorStop(0.78, '#1f110a');
  bg.addColorStop(1, '#120905');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical roasted coffee warmth radiating behind the front crest
  const heroGlow = ctx.createRadialGradient(w * 0.5, h * 0.44, h * 0.04, w * 0.5, h * 0.46, w * 0.25);
  heroGlow.addColorStop(0, 'rgba(138, 78, 38, 0.36)');
  heroGlow.addColorStop(0.55, 'rgba(72, 38, 19, 0.16)');
  heroGlow.addColorStop(1, 'rgba(18, 9, 5, 0)');
  ctx.fillStyle = heroGlow;
  ctx.fillRect(0, 0, w, h);

  // Delicate matte-sleeve micro-grain so the can never reads as sterile flat plastic
  for (let i = 0; i < 4200; i++) {
    const gx = rand() * w;
    const gy = rand() * h;
    const alpha = 0.014 + rand() * 0.02;
    ctx.fillStyle = rand() > 0.48 ? `rgba(255, 224, 190, ${alpha})` : `rgba(8, 3, 1, ${alpha * 1.4})`;
    ctx.fillRect(gx, gy, 1.5, 1.5);
  }

  // Helper to paint an illustrated roasted coffee bean
  const drawCoffeeBean = (
    bx: number,
    by: number,
    rx: number,
    ry: number,
    angle: number,
    tone: number
  ) => {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(angle);

    // Soft drop shadow behind bean
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(3, 7, rx * 1.02, ry * 1.02, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich roasted body gradient
    const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.32, rx * 0.1, 0, 0, rx * 1.15);
    if (tone === 0) {
      g.addColorStop(0, '#a66838');
      g.addColorStop(0.45, '#5e3117');
      g.addColorStop(1, '#241006');
    } else if (tone === 1) {
      g.addColorStop(0, '#be7a42');
      g.addColorStop(0.48, '#6e3a1b');
      g.addColorStop(1, '#291208');
    } else {
      g.addColorStop(0, '#7d4a26');
      g.addColorStop(0.5, '#3e1e0e');
      g.addColorStop(1, '#170904');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Signature curved center seam cleft
    ctx.strokeStyle = '#140703';
    ctx.lineWidth = Math.max(2, ry * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-rx * 0.86, 0);
    ctx.bezierCurveTo(-rx * 0.25, -ry * 0.26, rx * 0.25, ry * 0.26, rx * 0.86, 0);
    ctx.stroke();

    // Subtle caramel edge highlight on upper ridge
    ctx.strokeStyle = 'rgba(244, 198, 138, 0.28)';
    ctx.lineWidth = Math.max(1.2, ry * 0.06);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.56, -ry * 0.35);
    ctx.quadraticCurveTo(0, -ry * 0.65, rx * 0.52, -ry * 0.32);
    ctx.stroke();

    ctx.restore();
  };

  // Helper to paint fresh green coffee leaves tucking out of the bean cluster
  const drawCoffeeLeaf = (lx: number, ly: number, len: number, wid: number, angle: number) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);
    const lg = ctx.createLinearGradient(-len * 0.2, 0, len, 0);
    lg.addColorStop(0, '#1e461d');
    lg.addColorStop(0.5, '#46822b');
    lg.addColorStop(1, '#78b83d');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.32, -wid, len * 0.72, -wid * 0.85, len, 0);
    ctx.bezierCurveTo(len * 0.72, wid * 0.85, len * 0.32, wid, 0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(215, 245, 170, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(len * 0.88, 0);
    ctx.stroke();
    ctx.restore();
  };

  // Top decorative band: rich roasted coffee beans, leaves & sparkling cream splashes
  const cx = w * 0.5;
  ctx.save();
  // Darkened upper collar vignette
  const topVignette = ctx.createLinearGradient(0, 0, 0, h * 0.29);
  topVignette.addColorStop(0, 'rgba(10, 4, 2, 0.82)');
  topVignette.addColorStop(1, 'rgba(10, 4, 2, 0)');
  ctx.fillStyle = topVignette;
  ctx.fillRect(0, 0, w, h * 0.29);

  // Delicate ivory splash ribbons fanning under the top bean garland
  for (let i = 0; i < 60; i++) {
    const sx = w * 0.22 + rand() * w * 0.56;
    const sy = h * 0.04 + rand() * h * 0.21;
    const sr = 2 + rand() * 8.5;
    ctx.fillStyle = rand() > 0.35
      ? `rgba(248, 232, 198, ${0.14 + rand() * 0.34})`
      : `rgba(245, 200, 64, ${0.16 + rand() * 0.28})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fresh green coffee leaves flanking the top bean garland
  drawCoffeeLeaf(cx - 210, h * 0.14, 96, 32, -2.55);
  drawCoffeeLeaf(cx - 110, h * 0.11, 88, 28, -2.15);
  drawCoffeeLeaf(cx + 120, h * 0.12, 94, 30, -0.58);
  drawCoffeeLeaf(cx + 220, h * 0.16, 86, 28, -0.25);
  drawCoffeeLeaf(cx - 320, h * 0.09, 76, 24, 2.7);
  drawCoffeeLeaf(cx + 315, h * 0.09, 76, 24, 0.42);

  // Top garland of roasted beans (concentrated across front hero & sides)
  const heroBeans: Array<[number, number, number, number, number, number]> = [
    [cx - 275, h * 0.1, 44, 30, 0.35, 0],
    [cx - 200, h * 0.075, 48, 33, -0.55, 1],
    [cx - 125, h * 0.12, 46, 31, 0.62, 2],
    [cx - 48, h * 0.068, 52, 36, -0.22, 0],
    [cx + 38, h * 0.088, 50, 34, 0.44, 1],
    [cx + 118, h * 0.062, 47, 32, -0.68, 2],
    [cx + 195, h * 0.115, 49, 34, 0.28, 0],
    [cx + 278, h * 0.085, 44, 30, -0.45, 1],
    [cx - 360, h * 0.135, 38, 26, -0.35, 2],
    [cx + 365, h * 0.135, 38, 26, 0.5, 0],
    [cx - 86, h * 0.19, 34, 23, -0.75, 1],
    [cx + 92, h * 0.185, 35, 24, 0.72, 0],
    // Subtle wrap continuation beans toward rear edges
    [cx - 485, h * 0.085, 36, 24, 0.4, 0],
    [cx + 485, h * 0.09, 36, 24, -0.35, 2],
    [w * 0.09, h * 0.08, 36, 24, -0.25, 1],
    [w * 0.92, h * 0.085, 36, 24, 0.35, 0],
  ];
  for (const [bx, by, rx, ry, ang, tone] of heroBeans) {
    drawCoffeeBean(bx, by, rx, ry, ang, tone);
  }

  // Sparkling crisp effervescent white foam bubbles cascading over beans
  for (let i = 0; i < 95; i++) {
    const bx = cx - 350 + rand() * 700;
    const by = h * 0.02 + rand() * h * 0.24;
    const r = 1.6 + rand() * 6.5;
    ctx.strokeStyle = `rgba(255, 248, 232, ${0.42 + rand() * 0.45})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 252, 245, ${0.28 + rand() * 0.3})`;
    ctx.beginPath();
    ctx.arc(bx - r * 0.28, by - r * 0.28, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // ---- FRONT BRAND LOCKUP (x = cx) ----
  // White regal Paper Boat crown logo
  ctx.save();
  ctx.translate(cx, h * 0.335);
  ctx.fillStyle = '#fff9ee';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  // Boat-shaped origami crown silhouette
  ctx.beginPath();
  ctx.moveTo(-42, 4);
  ctx.lineTo(-28, -24);
  ctx.lineTo(-8, -8);
  ctx.lineTo(0, -34);
  ctx.lineTo(8, -8);
  ctx.lineTo(28, -24);
  ctx.lineTo(42, 4);
  ctx.lineTo(26, 14);
  ctx.lineTo(-26, 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-30, 18, 60, 5);
  ctx.restore();

  // "paper boat" rounded crisp lowercase wordmark
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fffaf0';
  ctx.font = `700 ${Math.round(h * 0.068)}px Outfit, Manrope, sans-serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.42)';
  ctx.shadowBlur = 10;
  ctx.fillText('paper boat', cx, h * 0.428);
  ctx.restore();

  // Iconic bold golden-yellow brush/script "zero" wordmark
  ctx.save();
  ctx.translate(cx, h * 0.562);
  ctx.rotate(-0.045);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.52)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;

  const zeroGrad = ctx.createLinearGradient(-150, -70, 150, 70);
  zeroGrad.addColorStop(0, '#ffe35c');
  zeroGrad.addColorStop(0.45, '#f5c624');
  zeroGrad.addColorStop(1, '#dc9c18');
  ctx.fillStyle = zeroGrad;
  ctx.font = `900 italic ${Math.round(h * 0.215)}px Georgia, "Times New Roman", serif`;
  ctx.fillText('zero', 0, 0);

  // Thin crisp underline swash beneath "zero"
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255, 224, 96, 0.78)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-142, 66);
  ctx.quadraticCurveTo(0, 84, 150, 56);
  ctx.stroke();

  // 4-point golden sparkle stars accentuating the brush script
  const drawSparkle = (sx: number, sy: number, s: number) => {
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.moveTo(sx, sy - s);
    ctx.quadraticCurveTo(sx + s * 0.16, sy - s * 0.16, sx + s, sy);
    ctx.quadraticCurveTo(sx + s * 0.16, sy + s * 0.16, sx, sy + s);
    ctx.quadraticCurveTo(sx - s * 0.16, sy + s * 0.16, sx - s, sy);
    ctx.quadraticCurveTo(sx - s * 0.16, sy - s * 0.16, sx, sy - s);
    ctx.fill();
  };
  drawSparkle(182, -52, 20);
  drawSparkle(154, -80, 10);
  drawSparkle(-184, 18, 12);
  ctx.restore();

  // Stacked uppercase flavor titles
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6dfad';
  ctx.font = `800 ${Math.round(h * 0.044)}px Manrope, Inter, sans-serif`;
  ctx.fillText('SPARKLING COFFEE', cx, h * 0.715);

  ctx.fillStyle = '#e5aa3b';
  ctx.font = `700 ${Math.round(h * 0.036)}px Manrope, Inter, sans-serif`;
  ctx.fillText('DARK ROAST', cx, h * 0.768);

  // Subtle gold hairline accent + NO SUGAR | NO CALORIES
  ctx.strokeStyle = 'rgba(229, 170, 59, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 172, h * 0.808);
  ctx.lineTo(cx + 172, h * 0.808);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 244, 218, 0.92)';
  ctx.font = `700 ${Math.round(h * 0.025)}px Inter, sans-serif`;
  ctx.fillText('NO SUGAR   |   NO CALORIES', cx, h * 0.858);

  // Fine lower brass band border
  ctx.strokeStyle = 'rgba(244, 198, 72, 0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.935);
  ctx.lineTo(w, h * 0.935);
  ctx.stroke();
  ctx.restore();

  // ---- RIGHT SIDE VERTICAL ICON STRIP (matching video) ----
  const stripX = w * 0.72;
  const icons: Array<{ y: number; glyph: string; l1: string; l2: string }> = [
    { y: 0.28, glyph: '75', l1: '75mg Caffeine', l2: 'Per Serve' },
    { y: 0.41, glyph: 'drop', l1: 'Tasty', l2: 'Hydration.' },
    { y: 0.54, glyph: 'zero', l1: 'Not. One. Bit.', l2: 'Of Sugar.' },
    { y: 0.67, glyph: 'leaf', l1: 'No Aspartame.', l2: 'No Guilt.' },
    { y: 0.8, glyph: 'bolt', l1: 'Mid Day', l2: 'Energy' },
  ];
  ctx.save();
  for (const item of icons) {
    const iy = h * item.y;
    ctx.strokeStyle = '#e7b547';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(stripX, iy, 32, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f5cb5c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (item.glyph === '75') {
      ctx.font = '800 22px Inter, sans-serif';
      ctx.fillText('75', stripX, iy - 5);
      ctx.font = '700 11px Inter, sans-serif';
      ctx.fillText('mg', stripX, iy + 13);
    } else if (item.glyph === 'drop') {
      ctx.beginPath();
      ctx.moveTo(stripX, iy - 16);
      ctx.quadraticCurveTo(stripX + 14, iy + 2, stripX, iy + 16);
      ctx.quadraticCurveTo(stripX - 14, iy + 2, stripX, iy - 16);
      ctx.fill();
    } else if (item.glyph === 'zero') {
      ctx.font = '800 20px Inter, sans-serif';
      ctx.fillText('0g', stripX, iy + 1);
    } else if (item.glyph === 'leaf') {
      ctx.beginPath();
      ctx.ellipse(stripX, iy, 13, 7, -0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(stripX - 10, iy + 7);
      ctx.lineTo(stripX + 10, iy - 7);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(stripX + 3, iy - 16);
      ctx.lineTo(stripX - 10, iy + 2);
      ctx.lineTo(stripX + 1, iy + 2);
      ctx.lineTo(stripX - 3, iy + 16);
      ctx.lineTo(stripX + 10, iy - 2);
      ctx.lineTo(stripX - 1, iy - 2);
      ctx.closePath();
      ctx.fill();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8e6bd';
    ctx.font = '700 17px Inter, sans-serif';
    ctx.fillText(item.l1, stripX + 46, iy - 8);
    ctx.fillStyle = 'rgba(244, 214, 152, 0.8)';
    ctx.font = '500 15px Inter, sans-serif';
    ctx.fillText(item.l2, stripX + 46, iy + 12);
  }
  ctx.fillStyle = 'rgba(244, 214, 152, 0.72)';
  ctx.font = '600 12px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('STORE IN COOL & DRY PLACE.', stripX + 34, h * 0.895);
  ctx.restore();

  // ---- BACK PANEL COMPLIANCE, NUTRITION TABLE, QR & BARCODE ----
  ctx.save();
  const px = w * 0.04;
  const py = h * 0.24;
  const pw = w * 0.22;
  const ph = h * 0.64;

  ctx.fillStyle = 'rgba(25, 13, 8, 0.88)';
  ctx.strokeStyle = 'rgba(231, 181, 71, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 14);
  ctx.fill();
  ctx.stroke();

  // Caffeine / sweetener advisory
  ctx.fillStyle = '#f8e6bd';
  ctx.font = '800 15px Inter, sans-serif';
  ctx.fillText('CONTAINS CAFFEINE.', px + 22, py + 36);
  ctx.fillStyle = 'rgba(248, 230, 189, 0.82)';
  ctx.font = '600 12px Inter, sans-serif';
  ctx.fillText('CONTAINS NON-CALORIC SWEETENER.', px + 22, py + 58);
  ctx.font = '400 11px Inter, sans-serif';
  ctx.fillStyle = 'rgba(236, 208, 162, 0.72)';
  ctx.fillText('Contains a mixture of Erythritol and Sucralose.', px + 22, py + 80);

  // Nutrition Facts box
  const nx = px + 20;
  const ny = py + 104;
  const nw = pw - 40;
  ctx.fillStyle = 'rgba(255, 246, 224, 0.94)';
  ctx.beginPath();
  ctx.roundRect(nx, ny, nw, 248, 8);
  ctx.fill();

  ctx.fillStyle = '#1b0f08';
  ctx.font = '800 18px Inter, sans-serif';
  ctx.fillText('NUTRITION FACTS', nx + 14, ny + 28);
  ctx.fillRect(nx + 14, ny + 38, nw - 28, 3);
  ctx.font = '600 14px Inter, sans-serif';
  const rows: Array<[string, string]> = [
    ['Serve Size', '300ml (1 Can)'],
    ['Energy', '0 kcal'],
    ['Total Carbohydrate', '0g'],
    ['Total Sugars', '0g'],
    ['Added Sugars', '0g'],
    ['Caffeine', '75mg'],
    ['Sodium', '18mg'],
  ];
  rows.forEach(([k, v], i) => {
    const ry = ny + 64 + i * 26;
    ctx.textAlign = 'left';
    ctx.fillText(k, nx + 14, ry);
    ctx.textAlign = 'right';
    ctx.fillText(v, nx + nw - 14, ry);
    ctx.fillStyle = 'rgba(27,15,8,0.16)';
    ctx.fillRect(nx + 14, ry + 7, nw - 28, 1);
    ctx.fillStyle = '#1b0f08';
  });

  // Mini QR code matrix + Barcode
  ctx.textAlign = 'left';
  const qx = px + 24;
  const qy = py + 382;
  ctx.fillStyle = '#fff9ee';
  ctx.fillRect(qx, qy, 92, 92);
  ctx.fillStyle = '#160b06';
  for (let r = 0; r < 11; r++) {
    for (let c = 0; c < 11; c++) {
      const corner = (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
      if (corner || ((r * 7 + c * 13) % 5 < 2)) {
        ctx.fillRect(qx + 8 + c * 7, qy + 8 + r * 7, 5.5, 5.5);
      }
    }
  }

  // Barcode stripes
  const bx = qx + 114;
  ctx.fillStyle = '#fff9ee';
  ctx.fillRect(bx, qy + 4, 240, 84);
  ctx.fillStyle = '#160b06';
  for (let i = 0; i < 36; i++) {
    const bw = i % 4 === 0 ? 4 : i % 3 === 0 ? 3 : 1.8;
    ctx.fillRect(bx + 12 + i * 6, qy + 12, bw, 56);
  }
  ctx.font = '600 11px Inter, sans-serif';
  ctx.fillText('8 906073 785412', bx + 64, qy + 80);

  // Net Quantity + Veg square badge + manufacturer text
  ctx.fillStyle = '#f8e6bd';
  ctx.font = '700 17px Inter, sans-serif';
  ctx.fillText('NET QUANTITY: 300ml', px + 24, py + 528);

  // Green veg dot mark
  ctx.strokeStyle = '#4ade80';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(px + pw - 58, py + 506, 28, 28);
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.arc(px + pw - 44, py + 520, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(248, 230, 189, 0.72)';
  ctx.font = '600 12px Inter, sans-serif';
  ctx.fillText('CAFFEINATED BEVERAGE', px + 24, py + 560);
  ctx.font = '400 11px Inter, sans-serif';
  ctx.fillText('Mkt. by Hector Beverages Pvt. Ltd.', px + 24, py + 586);
  ctx.restore();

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
  rCtx.fillStyle = '#404040';
  rCtx.fillRect(0, 0, size, size);

  // Subtle chill mist band across mid-body so droplets read cleanly without harsh dots
  const mistGrad = rCtx.createLinearGradient(0, 0, 0, size);
  mistGrad.addColorStop(0, 'rgba(72,72,72,0.55)');
  mistGrad.addColorStop(0.28, 'rgba(116,116,116,0.68)');
  mistGrad.addColorStop(0.78, 'rgba(128,128,128,0.64)');
  mistGrad.addColorStop(1, 'rgba(70,70,70,0.55)');
  rCtx.fillStyle = mistGrad;
  rCtx.fillRect(0, 0, size, size);

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Soft hemispherical micro-mist & primary condensation beads (smooth dome falloff, zero square artifacts)
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const isLarge = i >= 290;
    const r = isLarge ? 3.2 + rand() * 5.6 : 1.1 + rand() * 2.2;
    const stretchY = isLarge ? 1.18 + rand() * 0.25 : 1.04;

    drawSeamless(size, x, y, (dx, dy) => {
      bCtx.save();
      bCtx.translate(dx, dy);
      bCtx.scale(1, stretchY);
      const bg = bCtx.createRadialGradient(0, -r * 0.14, 0, 0, 0, r);
      bg.addColorStop(0, 'rgba(244,244,244,0.92)');
      bg.addColorStop(0.58, 'rgba(184,184,184,0.75)');
      bg.addColorStop(0.88, 'rgba(136,136,136,0.28)');
      bg.addColorStop(1, 'rgba(128,128,128,0)');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.arc(0, 0, r, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();

      rCtx.save();
      rCtx.translate(dx, dy);
      rCtx.scale(1, stretchY);
      const rg = rCtx.createRadialGradient(0, 0, 0, 0, 0, r * 0.96);
      rg.addColorStop(0, 'rgba(8,8,8,0.92)');
      rg.addColorStop(0.76, 'rgba(18,18,18,0.62)');
      rg.addColorStop(1, 'rgba(80,80,80,0)');
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
      rCtx.fill();
      rCtx.restore();
    });
  }

  // Soft vertical condensation drip trails
  for (let i = 0; i < 18; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 34 + rand() * 68;
    drawSeamless(size, x, y, (dx, dy) => {
      const sg = rCtx.createLinearGradient(dx, dy, dx, dy + len);
      sg.addColorStop(0, 'rgba(12,12,12,0.82)');
      sg.addColorStop(0.75, 'rgba(24,24,24,0.45)');
      sg.addColorStop(1, 'rgba(90,90,90,0)');
      rCtx.strokeStyle = sg;
      rCtx.lineCap = 'round';
      rCtx.lineWidth = 2.4;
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

  // Deep warm roasted crevice shadow so individual ivory & golden basmati grains pop crisply
  ctx.fillStyle = '#3a220c';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e8e8e8';
  rCtx.fillRect(0, 0, size, size);

  let seed = 2025;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Rich sunny saffron-turmeric marbling tint underneath the rice grains
  for (let i = 0; i < 42; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 64 + rand() * 116;
    const field = sampleSaffronField(px / size - 0.5, py / size - 0.5);
    const g = ctx.createRadialGradient(px, py, 6, px, py, rad);
    g.addColorStop(
      0,
      field > 0.14 ? 'rgba(204, 114, 10, 0.58)' : 'rgba(196, 174, 130, 0.42)'
    );
    g.addColorStop(1, 'rgba(58, 34, 12, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Helper to draw a slender tapered basmati grain (pointed tips, clean silhouette)
  const drawGrainPath = (c: CanvasRenderingContext2D, len: number, wid: number) => {
    const hl = len * 0.5;
    const hw = wid * 0.5;
    c.beginPath();
    c.moveTo(-hl, 0);
    c.quadraticCurveTo(-hl * 0.34, -hw * 1.14, 0, -hw);
    c.quadraticCurveTo(hl * 0.34, -hw * 1.14, hl, 0);
    c.quadraticCurveTo(hl * 0.34, hw * 1.14, 0, hw);
    c.quadraticCurveTo(-hl * 0.34, hw * 1.14, -hl, 0);
    c.closePath();
  };

  // Warm non-clipped ivory-cream, rich sunny saffron-yellow & deep golden-amber basmati palettes
  const deepShadowPalettes = [
    ['#b8a684', '#a89674', '#c4b290'],
    ['#b88218', '#a06e10', '#c69022'],
    ['#984c08', '#803c04', '#aa5a0e'],
  ];
  const midPalettes = [
    ['#dfd2b6', '#d4c4a2', '#e6dac0'],
    ['#e5ac20', '#d49812', '#f0b82c'],
    ['#cc6a0e', '#b45808', '#da7a16'],
  ];
  const topPalettes = [
    ['#efe5cc', '#e5d8bc', '#daccac'],
    ['#f5c438', '#e6ad1a', '#d89a12'],
    ['#de7e12', '#ca6608', '#b45204'],
  ];

  // Three crisp high-contrast overlapping passes (fast solid fills — sharp grains, much faster load)
  const passes = [
    { count: 6500, palettes: deepShadowPalettes, aoAlpha: 0.58, bumpBase: 72, roughHex: '#c8c8c8', lenMin: 18, lenVar: 11, widMin: 4.2, widVar: 1.5 },
    { count: 7200, palettes: midPalettes, aoAlpha: 0.52, bumpBase: 148, roughHex: '#a4a4a4', lenMin: 19, lenVar: 11, widMin: 4.0, widVar: 1.4 },
    { count: 5500, palettes: topPalettes, aoAlpha: 0.44, bumpBase: 222, roughHex: '#888888', lenMin: 19, lenVar: 10, widMin: 3.7, widVar: 1.2 },
  ];

  for (const pass of passes) {
    for (let i = 0; i < pass.count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const flowAngle =
        Math.sin((x / size) * 7.5 + (y / size) * 5.2) * 0.65 + (rand() - 0.5) * 2.4;
      const len = pass.lenMin + rand() * pass.lenVar;
      const wid = pass.widMin + rand() * pass.widVar;

      const nx = x / size - 0.5;
      const ny = y / size - 0.5;
      const field = sampleSaffronField(nx, ny) + (rand() - 0.5) * 0.52;
      const pIdx = field > 0.24 ? 2 : field > -0.28 ? 1 : 0;
      const palette = pass.palettes[pIdx];
      const baseColor = palette[Math.floor(rand() * palette.length)];

      // Albedo with rich dark crevice shadow for crisp individual grain separation
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(flowAngle);
      ctx.fillStyle = `rgba(42, 20, 6, ${pass.aoAlpha})`;
      ctx.translate(1.2, 1.4);
      drawGrainPath(ctx, len * 1.07, wid * 1.18);
      ctx.fill();
      ctx.translate(-1.2, -1.4);
      ctx.fillStyle = baseColor;
      drawGrainPath(ctx, len, wid);
      ctx.fill();
      ctx.restore();

      // Bump height
      bCtx.save();
      bCtx.translate(x, y);
      bCtx.rotate(flowAngle);
      const bVal = Math.min(255, pass.bumpBase + Math.floor(rand() * 48));
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      drawGrainPath(bCtx, len * 0.94, wid * 0.9);
      bCtx.fill();
      bCtx.restore();

      // Roughness (cooked basmati stays soft-matte so overhead light doesn't blow out highlights)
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
  for (let i = 0; i < 280; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const angle = rand() * Math.PI * 2;
    const kind = rand();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (kind < 0.45) {
      ctx.strokeStyle = 'rgba(78, 26, 8, 0.84)';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 5 + rand() * 5, 0, Math.PI * 0.78);
      ctx.stroke();
    } else if (kind < 0.78) {
      ctx.strokeStyle = 'rgba(162, 28, 28, 0.88)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.quadraticCurveTo(0, -2.5, 6, 1);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(21, 94, 48, 0.85)';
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
    size * 0.36,
    size * 0.5,
    size * 0.5,
    size * 0.51
  );
  aoGrad.addColorStop(0, 'rgba(30, 10, 2, 0)');
  aoGrad.addColorStop(0.75, 'rgba(30, 10, 2, 0.16)');
  aoGrad.addColorStop(1, 'rgba(25, 8, 2, 0.52)');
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
  baseGrad.addColorStop(0, '#175428');
  baseGrad.addColorStop(0.42, '#247c3a');
  baseGrad.addColorStop(0.82, '#349e49');
  baseGrad.addColorStop(1, '#4dbb5d');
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
 * Generates seamless hand-hammered antique copper albedo (#b87333), bump, normal, and
 * roughness (0.22-0.50) maps with fine planished hammer facets, faint smudge variation,
 * and darker patina near base crevices. No honeycomb Voronoi patterns.
 */
export function createCopperHammeredMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.Texture;
} {
  const w = 512;
  const h = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;

  let seed = 777;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Overlapping fine hand-struck planished hammer facets (caldera/05_hammered density, zero lumpiness)
  const heights = new Float32Array(w * h);
  const wear = new Float32Array(w * h);
  const dentCount = 2600;
  for (let i = 0; i < dentCount; i++) {
    const cx = rand() * w;
    const cy = rand() * h;
    const rx = 3.2 + rand() * 4.4;
    const ry = rx * (0.76 + rand() * 0.42);
    const depth = 0.06 + rand() * 0.11;
    const rot = rand() * Math.PI;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const minX = Math.floor(cx - rx - 1);
    const maxX = Math.ceil(cx + rx + 1);
    const minY = Math.max(0, Math.floor(cy - ry - 1));
    const maxY = Math.min(h - 1, Math.ceil(cy + ry + 1));

    for (let py = minY; py <= maxY; py++) {
      const dy = py - cy;
      for (let px = minX; px <= maxX; px++) {
        const wx = ((px % w) + w) % w;
        const dx = px - cx;
        const lx = (dx * cosR + dy * sinR) / rx;
        const ly = (-dx * sinR + dy * cosR) / ry;
        const r2 = lx * lx + ly * ly;
        if (r2 < 1.0) {
          const bowl = Math.pow(1 - r2, 1.9) * depth;
          const idx = py * w + wx;
          heights[idx] -= bowl;
          wear[idx] = Math.min(1, wear[idx] + bowl * 1.4);
        }
      }
    }
  }

  // Fine lathe spinning lines + micro brush
  for (let py = 0; py < h; py++) {
    const spin = Math.sin(py * 1.1) * 0.008 + Math.cos(py * 3.4) * 0.005;
    for (let px = 0; px < w; px++) {
      const idx = py * w + px;
      heights[idx] += spin + (rand() - 0.5) * 0.006;
    }
  }

  // Bake tangent-space normalMap from fine hammer height field
  const normData = new Uint8Array(w * h * 4);
  const strength = 1.15;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const xL = (px - 1 + w) % w;
      const xR = (px + 1) % w;
      const yU = Math.max(0, py - 1);
      const yD = Math.min(h - 1, py + 1);
      const dx = (heights[py * w + xR] - heights[py * w + xL]) * strength;
      const dy = (heights[yD * w + px] - heights[yU * w + px]) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const off = (py * w + px) * 4;
      normData[off] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      normData[off + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      normData[off + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      normData[off + 3] = 255;
    }
  }

  const aImg = aCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  // Target desaturated antique copper centered around #b87333 (184, 115, 51)
  for (let py = 0; py < h; py++) {
    const vFromBottom = 1 - py / h;
    // Darker tarnished patina near lower hearth base and faint crevice darkening near top rim fold
    const baseSoot = vFromBottom < 0.24 ? Math.pow(1 - vFromBottom / 0.24, 1.55) : 0;
    const rimCrevice = vFromBottom > 0.89 ? (vFromBottom - 0.89) / 0.11 : 0;
    const tarnish = Math.min(0.65, baseSoot * 0.58 + rimCrevice * 0.24);

    for (let px = 0; px < w; px++) {
      const idx = py * w + px;
      const u = px / w;
      const d = wear[idx];
      const off = idx * 4;

      // Faint low-frequency hand-smudge & oil patina variation
      const smudge =
        Math.sin(u * Math.PI * 2 * 3.0 + Math.cos(vFromBottom * 9.0) * 1.1) * 0.5 +
        Math.cos(u * Math.PI * 2 * 7.0 - vFromBottom * 12.0) * 0.35 +
        Math.sin(vFromBottom * 18.0 + u * Math.PI * 2 * 2.0) * 0.15;

      // Desaturated antique planished copper (#b87333 base) with subtle warm crevice patina
      const heatTone = 0.94 + d * 0.06 + smudge * 0.035;
      const baseR = (182 * (1 - tarnish) + 84 * tarnish) * heatTone;
      const baseG = (120 * (1 - tarnish) + 58 * tarnish) * heatTone;
      const baseB = (74 * (1 - tarnish) + 42 * tarnish) * heatTone;

      aImg.data[off] = Math.max(0, Math.min(255, Math.round(baseR + (rand() - 0.5) * 3)));
      aImg.data[off + 1] = Math.max(0, Math.min(255, Math.round(baseG + (rand() - 0.5) * 2)));
      aImg.data[off + 2] = Math.max(0, Math.min(255, Math.round(baseB + (rand() - 0.5) * 2)));
      aImg.data[off + 3] = 255;

      const bumpVal = Math.max(0, Math.min(255, Math.round(128 + heights[idx] * 280)));
      bImg.data[off] = bumpVal;
      bImg.data[off + 1] = bumpVal;
      bImg.data[off + 2] = bumpVal;
      bImg.data[off + 3] = 255;

      // Remap roughness strictly into 0.22..0.50 (56..128) with smudge variation & patina
      const roughNorm = Math.max(
        0.22,
        Math.min(0.50, 0.30 + d * 0.05 + smudge * 0.05 + tarnish * 0.14 + (rand() - 0.5) * 0.015)
      );
      const roughByte = Math.round(roughNorm * 255);
      rImg.data[off] = roughByte;
      rImg.data[off + 1] = roughByte;
      rImg.data[off + 2] = roughByte;
      rImg.data[off + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(2, 1);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.repeat.set(2, 1);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.repeat.set(2, 1);
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = new THREE.DataTexture(normData, w, h, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  normalMap.repeat.set(2, 1);
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.anisotropy = maxAnisotropy;
  normalMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap, normalMap };
}

/**
 * Generates a soft noise-eroded billowing steam/vapor puff sprite with strictly zero edge clipping.
 */
export function createSteamPuffTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const hash2 = (x: number, y: number): number => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const noise2 = (x: number, y: number): number => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x: number, y: number): number => {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < 4; i++) {
      val += amp * noise2(x * freq, y * freq);
      freq *= 2.02;
      amp *= 0.5;
    }
    return val;
  };

  for (let py = 0; py < size; py++) {
    const ny = (py / size - 0.5) * 2;
    for (let px = 0; px < size; px++) {
      const nx = (px / size - 0.5) * 2;
      const dist = Math.hypot(nx * 1.06, ny * 0.96);
      const radial = Math.max(0, 1 - dist);
      const mask = radial * radial * (3 - 2 * radial);
      const n = fbm(px * 0.022 + 3.1, py * 0.022 + 7.4);
      const alpha = Math.max(0, Math.min(1, mask * (n * 1.35 - 0.12)));
      const off = (py * size + px) * 4;
      img.data[off] = 255;
      img.data[off + 1] = 247;
      img.data[off + 2] = 236;
      img.data[off + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates high-resolution seamless rustic reclaimed wood plank albedo, bump, and roughness maps
 * running vertically (along table Z depth toward the camera), with weathered taupe-walnut grain,
 * dark fissures, knots, cross-saw chatter marks, and deep matte roughness.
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

  let seed = 4073;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Base weathered reclaimed taupe-walnut plank surface (matches rustic pub plank table)
  const bgGrad = ctx.createLinearGradient(0, 0, size, 0);
  bgGrad.addColorStop(0, '#4f4033');
  bgGrad.addColorStop(0.22, '#6b5846');
  bgGrad.addColorStop(0.5, '#7a6550');
  bgGrad.addColorStop(0.76, '#5c4a3a');
  bgGrad.addColorStop(1, '#46382b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#8a8a8a';
  bCtx.fillRect(0, 0, size, size);
  // Predominantly matte weathered wood (roughness ~0.78-0.96)
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  // Subtle plank edge darkening along left/right edges so individual 3D slabs feel naturally beveled
  const leftBevel = ctx.createLinearGradient(0, 0, 56, 0);
  leftBevel.addColorStop(0, 'rgba(14, 10, 7, 0.72)');
  leftBevel.addColorStop(0.45, 'rgba(22, 16, 11, 0.25)');
  leftBevel.addColorStop(1, 'rgba(22, 16, 11, 0)');
  ctx.fillStyle = leftBevel;
  ctx.fillRect(0, 0, 56, size);

  const rightBevel = ctx.createLinearGradient(size - 56, 0, size, 0);
  rightBevel.addColorStop(0, 'rgba(22, 16, 11, 0)');
  rightBevel.addColorStop(0.55, 'rgba(22, 16, 11, 0.25)');
  rightBevel.addColorStop(1, 'rgba(14, 10, 7, 0.75)');
  ctx.fillStyle = rightBevel;
  ctx.fillRect(size - 56, 0, 56, size);

  // Soft sunlit ridge streaks down the center of the plank
  const wornHighlight = ctx.createLinearGradient(0, 0, size, 0);
  wornHighlight.addColorStop(0, 'rgba(165, 140, 112, 0)');
  wornHighlight.addColorStop(0.32, 'rgba(165, 140, 112, 0.14)');
  wornHighlight.addColorStop(0.58, 'rgba(182, 156, 126, 0.18)');
  wornHighlight.addColorStop(0.85, 'rgba(140, 118, 94, 0.08)');
  wornHighlight.addColorStop(1, 'rgba(140, 118, 94, 0)');
  ctx.fillStyle = wornHighlight;
  ctx.fillRect(0, 0, size, size);

  // Vertical fibrous weathered grain running down the length of the plank
  for (let i = 0; i < 620; i++) {
    const x = rand() * size;
    const isHighlight = rand() > 0.56;
    const isDeep = !isHighlight && rand() > 0.65;
    const lw = isDeep ? 1.8 + rand() * 3.8 : 0.8 + rand() * 2.4;
    const waveFreq = 0.005 + rand() * 0.009;
    const waveAmp = 4 + rand() * 14;
    const phase = rand() * Math.PI * 2;

    if (isDeep) {
      ctx.strokeStyle = `rgba(18, 13, 9, ${0.32 + rand() * 0.34})`;
      bCtx.strokeStyle = `rgba(28, 28, 28, ${0.42 + rand() * 0.3})`;
      rCtx.strokeStyle = `rgba(240, 240, 240, ${0.38 + rand() * 0.3})`;
    } else if (isHighlight) {
      ctx.strokeStyle = `rgba(168, 142, 112, ${0.14 + rand() * 0.22})`;
      bCtx.strokeStyle = `rgba(205, 205, 205, ${0.26 + rand() * 0.24})`;
      rCtx.strokeStyle = `rgba(155, 155, 155, ${0.22 + rand() * 0.18})`;
    } else {
      ctx.strokeStyle = `rgba(38, 28, 20, ${0.18 + rand() * 0.24})`;
      bCtx.strokeStyle = `rgba(72, 72, 72, ${0.28 + rand() * 0.2})`;
      rCtx.strokeStyle = `rgba(218, 218, 218, ${0.25 + rand() * 0.2})`;
    }

    ctx.lineWidth = lw;
    bCtx.lineWidth = lw;
    rCtx.lineWidth = lw;

    ctx.beginPath();
    bCtx.beginPath();
    rCtx.beginPath();
    for (let y = 0; y <= size; y += 32) {
      const wx = x + Math.sin(y * waveFreq + phase) * waveAmp;
      if (y === 0) {
        ctx.moveTo(wx, y);
        bCtx.moveTo(wx, y);
        rCtx.moveTo(wx, y);
      } else {
        ctx.lineTo(wx, y);
        bCtx.lineTo(wx, y);
        rCtx.lineTo(wx, y);
      }
    }
    ctx.stroke();
    bCtx.stroke();
    rCtx.stroke();
  }

  // Subtle organic wood knots with gentle concentric bark rings (no harsh black blotches)
  for (let k = 0; k < 2; k++) {
    const kx = 180 + rand() * (size - 360);
    const ky = 140 + rand() * (size - 280);
    const rx = 18 + rand() * 18;
    const ry = 48 + rand() * 52;

    for (let ring = 4; ring >= 0; ring--) {
      const scale = 1 + ring * 0.44;
      ctx.save();
      ctx.translate(kx, ky);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx * scale, 0, Math.PI * 2);
      ctx.strokeStyle =
        ring === 0
          ? 'rgba(32, 22, 14, 0.34)'
          : `rgba(44, 32, 22, ${0.18 - ring * 0.03})`;
      ctx.lineWidth = ring === 0 ? 3.5 : 2.0;
      ctx.stroke();
      if (ring === 0) {
        ctx.fillStyle = 'rgba(38, 27, 18, 0.24)';
        ctx.fill();
      }
      ctx.restore();

      bCtx.save();
      bCtx.translate(kx, ky);
      bCtx.scale(1, ry / rx);
      bCtx.beginPath();
      bCtx.arc(0, 0, rx * scale, 0, Math.PI * 2);
      bCtx.strokeStyle = ring === 0 ? 'rgba(36,36,36,0.45)' : 'rgba(65,65,65,0.28)';
      bCtx.lineWidth = 2.4;
      bCtx.stroke();
      bCtx.restore();
    }
  }

  // Reclaimed plank longitudinal seasoning splits / cracks
  for (let c = 0; c < 18; c++) {
    const cx = 42 + rand() * (size - 84);
    const cy = rand() * size;
    const len = 110 + rand() * 340;
    const lw = 1.6 + rand() * 3.4;

    ctx.strokeStyle = `rgba(12, 8, 5, ${0.58 + rand() * 0.34})`;
    ctx.lineWidth = lw;
    ctx.beginPath();
    bCtx.strokeStyle = '#0c0c0c';
    bCtx.lineWidth = lw * 1.4;
    bCtx.beginPath();
    rCtx.strokeStyle = '#f2f2f2';
    rCtx.lineWidth = lw * 1.5;
    rCtx.beginPath();

    let curX = cx;
    for (let y = cy; y <= Math.min(size, cy + len); y += 24) {
      curX += (rand() - 0.5) * 4.2;
      if (y === cy) {
        ctx.moveTo(curX, y);
        bCtx.moveTo(curX, y);
        rCtx.moveTo(curX, y);
      } else {
        ctx.lineTo(curX, y);
        bCtx.lineTo(curX, y);
        rCtx.lineTo(curX, y);
      }
    }
    ctx.stroke();
    bCtx.stroke();
    rCtx.stroke();
  }

  // Rough-sawn cross-grain chatter & distress marks
  for (let s = 0; s < 130; s++) {
    const sy = rand() * size;
    const sx = rand() * size * 0.7;
    const sw = 40 + rand() * 240;
    const isLight = rand() > 0.62;
    ctx.fillStyle = isLight
      ? `rgba(176, 152, 122, ${0.06 + rand() * 0.08})`
      : `rgba(22, 15, 10, ${0.12 + rand() * 0.16})`;
    ctx.fillRect(sx, sy, sw, 1 + rand() * 2.2);
    bCtx.fillStyle = isLight ? 'rgba(190,190,190,0.22)' : 'rgba(35,35,35,0.3)';
    bCtx.fillRect(sx, sy, sw, 1.5);
  }

  // Fine open-pore wood stipple
  for (let i = 0; i < 2400; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const plen = 8 + rand() * 22;
    ctx.fillStyle = `rgba(18, 12, 8, ${0.16 + rand() * 0.24})`;
    ctx.fillRect(px, py, 1.2, plen);
    bCtx.fillStyle = 'rgba(32,32,32,0.36)';
    bCtx.fillRect(px, py, 1.4, plen);
  }

  // Subtle horizontal plank bevel seam tint at top/bottom edge for clean vertical tiling
  ctx.fillStyle = 'rgba(12, 8, 5, 0.35)';
  ctx.fillRect(0, 0, size, 3);
  ctx.fillRect(0, size - 3, size, 3);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 2);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 2);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 2);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates interlaced warp/weft woven felt-burlap coaster textures (10_weave style).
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
  const aImg = ctx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const cells = 24;
  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const gx = u * cells;
      const gy = v * cells;
      const cx = Math.floor(gx);
      const cy = Math.floor(gy);
      const fx = gx - cx;
      const fy = gy - cy;
      const checker = (cx + cy) & 1;

      const warpArch = Math.sin(fy * Math.PI) * Math.max(0, 1 - Math.abs(fx - 0.5) * 1.48);
      const weftArch = Math.sin(fx * Math.PI) * Math.max(0, 1 - Math.abs(fy - 0.5) * 1.48);
      const strand = checker === 0 ? warpArch : weftArch;
      const fiber = Math.sin((checker === 0 ? fx : fy) * 18.0 + (cx * 7 + cy * 13)) * 0.08;
      const weaveShade = Math.max(0, Math.min(1, strand * 0.85 + 0.15 + fiber));

      const off = (py * size + px) * 4;
      const warmShift = checker === 0 ? 1.04 : 0.92;
      aImg.data[off] = Math.round(Math.min(255, (34 + weaveShade * 44) * warmShift));
      aImg.data[off + 1] = Math.round(Math.min(255, (28 + weaveShade * 36) * warmShift));
      aImg.data[off + 2] = Math.round(Math.min(255, (23 + weaveShade * 28) * warmShift));
      aImg.data[off + 3] = 255;

      const bumpByte = Math.round(Math.min(255, Math.max(0, 46 + weaveShade * 176)));
      bImg.data[off] = bumpByte;
      bImg.data[off + 1] = bumpByte;
      bImg.data[off + 2] = bumpByte;
      bImg.data[off + 3] = 255;
    }
  }
  ctx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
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
 * Generates a photorealistic 360° Campa Cola bottle wrap-around label texture (2048x512)
 * matching all 4 reference views:
 * - Front (u = 0.50): Royal violet-purple base, CELEBRATING 50 YEARS, angled red-to-magenta brushstroke, CAMPA™ + COLA (no front MRP badge)
 * - Right side (u = 0.73): Red brush stamp with bubbles + REFRESH WITH THE GREAT INDIAN TASTE
 * - Back-right (u = 0.88): Veg symbol + CARBONATED WATER, small angled CAMPA™ badge, Customer Care box, SEE BOTTLE, MADE IN INDIA
 * - Back-left (u = 0.00..0.30): CONTAINS CAFFEINE Nutrition Facts, Manufacturer/Marketed by, fssai, Ingredients, NET QUANTITY 200 ml, PET recycle + vertical barcode
 */
export function createCampaLabelTexture(maxAnisotropy: number = 4): THREE.CanvasTexture {
  const w = 2048;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Authentic deep royal Campa violet-purple base wrap
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#3f1b73');
  bg.addColorStop(0.22, '#4d228a');
  bg.addColorStop(0.54, '#562796');
  bg.addColorStop(0.84, '#441c7a');
  bg.addColorStop(1, '#341361');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal wrap-film sheen & fine cold condensation speckles
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.024)';
    ctx.fillRect(0, y, w, 1);
  }
  let seed = 5050;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 240; i++) {
    const dx = rand() * w;
    const dy = rand() * h;
    ctx.fillStyle = `rgba(255,255,255,${0.03 + rand() * 0.08})`;
    ctx.beginPath();
    ctx.arc(dx, dy, 0.7 + rand() * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---------------------------------------------------------------------------
  // 1. FRONT FACE (u = 0.50 -> x = 1024): Clean royal purple flanks + brush + CAMPA™ + COLA
  // ---------------------------------------------------------------------------
  const frontCx = w * 0.5;

  // Dynamic Angled Crimson-to-Coral-to-Magenta Brushstroke spanning nearly full label height
  ctx.save();
  ctx.translate(frontCx + 10, h * 0.51);
  ctx.rotate(-0.26);

  const splashGrad = ctx.createLinearGradient(-220, 120, 230, -140);
  splashGrad.addColorStop(0, '#df2b24');
  splashGrad.addColorStop(0.45, '#dc243b');
  splashGrad.addColorStop(0.78, '#bd2c6b');
  splashGrad.addColorStop(1, '#842882');
  ctx.fillStyle = splashGrad;

  ctx.beginPath();
  ctx.moveTo(-224, -74);
  ctx.lineTo(-182, -70);
  ctx.lineTo(-206, -54);
  ctx.lineTo(132, -206);
  ctx.lineTo(205, -238);
  ctx.lineTo(234, -205);
  ctx.lineTo(202, -162);
  ctx.lineTo(240, -135);
  ctx.lineTo(175, 118);
  ctx.lineTo(204, 134);
  ctx.lineTo(-175, 224);
  ctx.lineTo(-215, 188);
  ctx.lineTo(-182, 162);
  ctx.lineTo(-226, 128);
  ctx.lineTo(-194, 96);
  ctx.lineTo(-234, 60);
  ctx.lineTo(-198, 28);
  ctx.lineTo(-236, -12);
  ctx.lineTo(-202, -40);
  ctx.closePath();
  ctx.fill();

  // Painterly dry-brush bristle streaks on left & top-right edge
  ctx.fillStyle = '#e33b35';
  for (let b = 0; b < 6; b++) {
    ctx.fillRect(-256 - (b % 3) * 10, -48 + b * 36, 36, 6);
  }
  ctx.fillStyle = '#97328c';
  for (let b = 0; b < 4; b++) {
    ctx.fillRect(184 + b * 6, -222 + b * 32, 34, 6);
  }
  ctx.restore();

  // Top "CELEBRATING 50+ YEARS" mark matching Poster 2
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(20, 4, 34, 0.42)';
  ctx.shadowBlur = 6;
  ctx.font = '700 22px Manrope, sans-serif';
  ctx.fillText('CELEBRATING', frontCx - 16, h * 0.145);
  ctx.font = '900 28px Manrope, sans-serif';
  ctx.fillText('50+ YEARS', frontCx - 16, h * 0.215);
  ctx.restore();

  // Bold slanted condensed white CAMPA wordmark + TM
  ctx.save();
  ctx.translate(frontCx + 4, h * 0.53);
  ctx.rotate(-0.18);
  ctx.shadowColor = 'rgba(22, 0, 18, 0.34)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.scale(0.84, 1.18);
  ctx.transform(1, 0, -0.2, 1, 0, 0);
  ctx.font = '900 148px Manrope, Impact, sans-serif';
  ctx.fillText('CAMPA', 0, 4);
  ctx.restore();

  ctx.shadowColor = 'transparent';
  ctx.font = '800 18px Inter, sans-serif';
  ctx.fillText('TM', 206, -74);
  ctx.restore();

  // Crisp centered white COLA directly below CAMPA
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '900 44px Manrope, sans-serif';
  ctx.fillText('COLA', frontCx - 4, h * 0.855);
  ctx.restore();

  // Crisp green veg dot mark on lower-right matching Poster 2
  ctx.save();
  const vegX = frontCx + 154;
  const vegY = h * 0.72;
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.fillRect(vegX, vegY, 34, 34);
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 4;
  ctx.strokeRect(vegX + 2, vegY + 2, 30, 30);
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.arc(vegX + 17, vegY + 17, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle chilled condensation droplets over PET wrap
  for (let i = 0; i < 65; i++) {
    const dx = frontCx - 250 + rand() * 500;
    const dy = 24 + rand() * (h - 48);
    const r = 1.8 + Math.pow(rand(), 1.8) * 4.5;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.arc(dx + 1, dy + 1.4, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.beginPath();
    ctx.arc(dx - r * 0.25, dy - r * 0.25, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---------------------------------------------------------------------------
  // 2. RIGHT SIDE STAMP (u = 0.69..0.78 -> x = 1413..1598): "REFRESH WITH THE GREAT INDIAN TASTE"
  // ---------------------------------------------------------------------------
  const stampX = w * 0.692;
  const stampY = h * 0.14;
  const stampW = 190;
  const stampH = 334;
  ctx.save();
  const stampGrad = ctx.createLinearGradient(stampX, stampY, stampX + stampW, stampY + stampH);
  stampGrad.addColorStop(0, '#dd313c');
  stampGrad.addColorStop(0.6, '#d92f46');
  stampGrad.addColorStop(1, '#c52b58');
  ctx.fillStyle = stampGrad;
  ctx.beginPath();
  ctx.moveTo(stampX + 6, stampY + 12);
  ctx.lineTo(stampX + stampW - 8, stampY + 4);
  ctx.lineTo(stampX + stampW - 2, stampY + stampH - 10);
  ctx.lineTo(stampX + 4, stampY + stampH - 2);
  ctx.closePath();
  ctx.fill();

  // Effervescent white fizz bubbles rising off top-right of the stamp
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(stampX + stampW - 26, stampY + 14, 7.5, 0, Math.PI * 2);
  ctx.arc(stampX + stampW - 6, stampY - 10, 5.5, 0, Math.PI * 2);
  ctx.arc(stampX + stampW - 44, stampY - 4, 3.8, 0, Math.PI * 2);
  ctx.arc(stampX + stampW + 10, stampY + 26, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px Manrope, sans-serif';
  ctx.fillText('REFRESH', stampX + stampW * 0.5, stampY + 56);
  ctx.font = '700 20px Manrope, sans-serif';
  ctx.fillText('WITH THE', stampX + stampW * 0.5, stampY + 86);

  ctx.save();
  ctx.translate(stampX + stampW * 0.5, stampY + 216);
  ctx.transform(1, 0, -0.2, 1, 0, 0);
  ctx.font = '900 44px Manrope, Impact, sans-serif';
  ctx.fillText('GREAT', 0, -64);
  ctx.fillText('INDIAN', 0, -10);
  ctx.fillText('TASTE', 0, 44);
  ctx.restore();
  ctx.restore();

  // ---------------------------------------------------------------------------
  // 3. BACK-RIGHT LEGAL PANEL (u = 0.80..0.97 -> x = 1638..1986)
  // ---------------------------------------------------------------------------
  const brX = w * 0.808;
  ctx.save();
  // Green Vegetarian Symbol box + label
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(brX, h * 0.095, 58, 58);
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 4;
  ctx.strokeRect(brX + 4, h * 0.095 + 4, 50, 50);
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.arc(brX + 29, h * 0.095 + 29, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '700 10px Inter, sans-serif';
  ctx.fillText('CARBONATED WATER', brX - 6, h * 0.236);

  // Small slanted red CAMPA™ pill beside veg dot
  ctx.save();
  ctx.translate(brX + 186, h * 0.16);
  ctx.rotate(-0.22);
  ctx.fillStyle = '#df313d';
  ctx.fillRect(-74, -26, 148, 52);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.transform(1, 0, -0.18, 1, 0, 0);
  ctx.font = '900 34px Manrope, sans-serif';
  ctx.fillText('CAMPA', -4, 2);
  ctx.font = '800 9px Inter, sans-serif';
  ctx.fillText('TM', 62, -12);
  ctx.restore();

  // Contact Customer Care bordered box
  ctx.strokeStyle = 'rgba(255,255,255,0.72)';
  ctx.lineWidth = 2;
  ctx.strokeRect(brX, h * 0.34, 314, 114);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 14px Manrope, sans-serif';
  ctx.fillText('CONTACT CUSTOMER CARE CELL AT:', brX + 14, h * 0.4);
  ctx.font = '500 13px Inter, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('PO BOX NO. 2673, MUMBAI-400002.', brX + 14, h * 0.455);
  ctx.fillText('1800 891 0002  |  CC.RC@RIL.COM', brX + 14, h * 0.515);

  // Manufacturing / MRP See Bottle block + Bold MADE IN INDIA
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '600 13px Inter, sans-serif';
  ctx.fillText('FOR DATE OF MANUFACTURING, USE BY', brX, h * 0.635);
  ctx.fillText('DATE, BATCH NO., UNIT SALE PRICE &', brX, h * 0.685);
  ctx.fillText('MRP ₹ (INCL. OF ALL TAXES): SEE BOTTLE', brX, h * 0.735);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px Manrope, sans-serif';
  ctx.fillText('MADE IN INDIA', brX, h * 0.86);

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '600 9px Inter, sans-serif';
  ctx.fillText('USE THIS PRODUCT AS PART OF A BALANCED DIET & HEALTHY LIFESTYLE.', brX, h * 0.925);
  ctx.restore();

  // ---------------------------------------------------------------------------
  // 4. BACK-LEFT NUTRITION, MANUFACTURER, INGREDIENTS & BARCODE (u = 0.00..0.31 -> x = 12..635)
  // ---------------------------------------------------------------------------
  const blX = 24;
  ctx.save();
  // "CONTAINS CAFFEINE" + Nutritional Facts Table
  const nutW = 310;
  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 2;
  ctx.strokeRect(blX, h * 0.075, nutW, 250);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '800 22px Manrope, sans-serif';
  ctx.fillText('"CONTAINS CAFFEINE"', blX + nutW * 0.5, h * 0.135);

  ctx.beginPath();
  ctx.moveTo(blX, h * 0.16);
  ctx.lineTo(blX + nutW, h * 0.16);
  ctx.stroke();

  ctx.font = '700 11px Inter, sans-serif';
  ctx.fillText('NUTRITIONAL FACTS (APPROX. VALUES)', blX + nutW * 0.5, h * 0.196);
  ctx.font = '600 11px Inter, sans-serif';
  ctx.fillText('SERVING: 200ml, 1 SERVING IN THIS PACK', blX + nutW * 0.5, h * 0.232);

  // Column divider lines
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(blX, h * 0.252);
  ctx.lineTo(blX + nutW, h * 0.252);
  ctx.moveTo(blX + 168, h * 0.252);
  ctx.lineTo(blX + 168, h * 0.563);
  ctx.moveTo(blX + 236, h * 0.252);
  ctx.lineTo(blX + 236, h * 0.563);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '700 11px Inter, sans-serif';
  ctx.fillText('PER', blX + 188, h * 0.285);
  ctx.fillText('100ml', blX + 182, h * 0.312);
  ctx.fillText('%RDA*', blX + 248, h * 0.285);
  ctx.fillText('SERV.', blX + 250, h * 0.312);

  const nutRows: [string, string, string][] = [
    ['ENERGY', '43 kcal', '4.3%'],
    ['CARBOHYDRATE', '10.6 g', '-'],
    ['TOTAL SUGARS', '10.6 g', '-'],
    ['ADDED SUGARS', '10.6 g', '42%'],
    ['PROTEIN', '0 g', '-'],
    ['FAT', '0 g', '-'],
    ['SODIUM', '14 mg', '1%'],
  ];
  nutRows.forEach(([label, per100, rda], idx) => {
    const ry = h * (0.35 + idx * 0.032);
    ctx.beginPath();
    ctx.moveTo(blX, ry - 13);
    ctx.lineTo(blX + nutW, ry - 13);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, blX + 8, ry);
    ctx.fillText(per100, blX + 178, ry);
    ctx.fillText(rda, blX + 252, ry);
  });

  // Manufacturer & Marketed By + FSSAI beneath Nutrition Facts
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '700 11px Inter, sans-serif';
  ctx.fillText('STORE IN COOL & DRY PLACE, AWAY FROM DIRECT SUNLIGHT', blX, h * 0.615);
  ctx.fillText('MANUFACTURED BY: ASIAN BEVERAGES PRIVATE LIMITED', blX, h * 0.662);
  ctx.font = '500 10px Inter, sans-serif';
  ctx.fillText('NO. 10/5-C, KODIKAMPALAYAM ROAD, NALLUR, CHENNAI - 602026', blX, h * 0.698);
  ctx.font = '700 11px Inter, sans-serif';
  ctx.fillText('MARKETED BY: RELIANCE RETAIL LTD.', blX, h * 0.752);
  ctx.font = '500 10px Inter, sans-serif';
  ctx.fillText('3RD FLOOR, COURT HOUSE, LOKMANYA TILAK MARG, MUMBAI - 400002', blX, h * 0.788);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 800 22px Manrope, sans-serif';
  ctx.fillText('fssai', blX + 14, h * 0.875);
  ctx.font = '600 11px Inter, sans-serif';
  ctx.fillText('Lic. No. 10012022001275', blX + 14, h * 0.922);

  // Ingredients + NET QUANTITY 200 ml + PET Recycle + Vertical Barcode (right side of back-left panel)
  const ingX = blX + nutW + 24;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '700 11px Inter, sans-serif';
  ctx.fillText('INGREDIENTS: CARBONATED WATER, SUGAR,', ingX, h * 0.11);
  ctx.font = '500 11px Inter, sans-serif';
  ctx.fillText('ACIDITY REGULATORS (338, 330(ii)), CAFFEINE', ingX, h * 0.145);
  ctx.fillText('(9.4 mg/100ml), COLOUR (150d), PRESERVATIVE', ingX, h * 0.18);
  ctx.fillText('(211), NATURAL FLAVOURING SUBSTANCES.', ingX, h * 0.215);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 12px Inter, sans-serif';
  ctx.fillText('NET QUANTITY', ingX + 95, h * 0.305);
  ctx.font = '900 30px Manrope, sans-serif';
  ctx.fillText('200 ml', ingX + 82, h * 0.382);

  // Crush bottle icon + PET (1) triangle
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ingX + 38, h * 0.59, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = '700 10px Inter, sans-serif';
  ctx.fillText('CRUSH', ingX + 20, h * 0.598);

  // Recycling triangle
  ctx.beginPath();
  ctx.moveTo(ingX + 38, h * 0.735);
  ctx.lineTo(ingX + 60, h * 0.805);
  ctx.lineTo(ingX + 16, h * 0.805);
  ctx.closePath();
  ctx.stroke();
  ctx.font = '800 11px Inter, sans-serif';
  ctx.fillText('1', ingX + 34, h * 0.788);
  ctx.font = '600 9px Inter, sans-serif';
  ctx.fillText('RECYCLABLE', ingX + 10, h * 0.848);

  // Authentic vertical white Barcode box
  const bcX = ingX + 106;
  const bcY = h * 0.455;
  const bcW = 112;
  const bcH = 224;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bcX, bcY, bcW, bcH);

  ctx.fillStyle = '#111111';
  let barY = bcY + 12;
  while (barY < bcY + bcH - 12) {
    const barThick = 1 + Math.floor(rand() * 3.6);
    if (rand() > 0.36) {
      ctx.fillRect(bcX + 10, barY, bcW - 30, barThick);
    }
    barY += barThick + 1.5;
  }
  ctx.save();
  ctx.translate(bcX + bcW - 8, bcY + bcH * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.font = '700 11px monospace';
  ctx.fillText('8 901512 908176', 0, 0);
  ctx.restore();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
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

  const cx = size * 0.5;
  const cy = size * 0.5;
  const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.5);
  baseGrad.addColorStop(0, '#1f0702');
  baseGrad.addColorStop(0.66, '#2d0c05');
  baseGrad.addColorStop(0.88, '#4a1b0d');
  baseGrad.addColorStop(1, '#7a3c20');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  let seed = 2026;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 480; i++) {
    const a = rand() * Math.PI * 2;
    const rad = (0.68 + Math.pow(rand(), 0.55) * 0.3) * (size * 0.48);
    const bx = cx + Math.cos(a) * rad;
    const by = cy + Math.sin(a) * rad;
    const br = 0.9 + rand() * 2.5;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(245, 224, 198, 0.62)' : 'rgba(196, 136, 92, 0.54)';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Generates a subtle translucent high-fill meniscus bubble ring texture (1024x128)
 * hugging the upper cola edge right beneath the clear conical PET collar.
 */
export function createColaFoamBandTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  const bandGrad = ctx.createLinearGradient(0, h, 0, 0);
  bandGrad.addColorStop(0, 'rgba(66, 26, 12, 0.72)');
  bandGrad.addColorStop(0.28, 'rgba(220, 192, 162, 0.45)');
  bandGrad.addColorStop(0.65, 'rgba(240, 224, 206, 0.16)');
  bandGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, h * 0.48, w, h * 0.52);

  let seed = 9182;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 850; i++) {
    const x = rand() * w;
    const t = Math.pow(rand(), 1.45);
    const y = h * (0.94 - t * 0.56);
    const r = 1.2 + (1 - t) * 3.4 * rand();

    ctx.fillStyle =
      rand() > 0.35
        ? `rgba(246, 232, 214, ${0.34 + (1 - t) * 0.3})`
        : `rgba(186, 146, 112, ${0.3 + (1 - t) * 0.28})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    if (r > 1.8) {
      ctx.fillStyle = 'rgba(255,255,255,0.66)';
      ctx.beginPath();
      ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.25, 0, Math.PI * 2);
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
  const isBiryani =
    flavor === 'biriyani' ||
    flavor === 'bengali' ||
    flavor === 'momos' ||
    flavor === 'momo' ||
    flavor === 'darjeelingFried' ||
    flavor === 'darjeelingSteamed';
  const canvas = document.createElement('canvas');
  canvas.width = isBiryani ? 280 : 220;
  canvas.height = isBiryani ? 200 : 260;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const cx = canvas.width * 0.5;

  if (flavor === 'campa') {
    // Ground contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(cx + 2, 240, 34, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Indigo-violet ribbed screw cap (fully visible with clean top margin)
    ctx.fillStyle = '#5436a6';
    ctx.beginPath();
    ctx.roundRect(cx - 14, 16, 28, 19, [4, 4, 2, 2]);
    ctx.fill();
    ctx.fillStyle = '#8b6ee0';
    for (let x = cx - 11; x <= cx + 9; x += 4) {
      ctx.fillRect(x, 18, 1.6, 15);
    }

    // Crystal-clear conical collar above high cola fill
    const collarGrad = ctx.createLinearGradient(cx - 22, 35, cx + 22, 52);
    collarGrad.addColorStop(0, 'rgba(226, 232, 240, 0.5)');
    collarGrad.addColorStop(0.5, 'rgba(248, 250, 252, 0.86)');
    collarGrad.addColorStop(1, 'rgba(148, 163, 184, 0.42)');
    ctx.fillStyle = collarGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 12, 35);
    ctx.lineTo(cx + 12, 35);
    ctx.lineTo(cx + 22, 52);
    ctx.lineTo(cx - 22, 52);
    ctx.closePath();
    ctx.fill();

    // High-fill dark reddish-mahogany cola torso & contoured PET waist
    const colaGrad = ctx.createLinearGradient(cx - 34, 0, cx + 34, 0);
    colaGrad.addColorStop(0, '#160502');
    colaGrad.addColorStop(0.35, '#46180d');
    colaGrad.addColorStop(0.68, '#2b0d06');
    colaGrad.addColorStop(1, '#120301');
    ctx.fillStyle = colaGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 22, 52);
    ctx.lineTo(cx + 22, 52);
    ctx.bezierCurveTo(cx + 33, 68, cx + 35, 84, cx + 35, 106);
    ctx.lineTo(cx + 35, 164);
    ctx.quadraticCurveTo(cx + 25, 185, cx + 33, 214);
    ctx.quadraticCurveTo(cx + 31, 238, cx + 14, 239);
    ctx.quadraticCurveTo(cx, 233, cx - 14, 239);
    ctx.quadraticCurveTo(cx - 31, 238, cx - 33, 214);
    ctx.quadraticCurveTo(cx - 25, 185, cx - 35, 164);
    ctx.lineTo(cx - 35, 106);
    ctx.bezierCurveTo(cx - 35, 84, cx - 33, 68, cx - 22, 52);
    ctx.closePath();
    ctx.fill();

    // Criss-cross PET shoulder glints
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    for (let y = 62; y <= 98; y += 11) {
      ctx.beginPath();
      ctx.moveTo(cx - 27, y);
      ctx.lineTo(cx + 27, y + 8);
      ctx.moveTo(cx + 27, y);
      ctx.lineTo(cx - 27, y + 8);
      ctx.stroke();
    }

    // Royal purple wrap label + Celebrating 50 Years + crimson-magenta splash + CAMPA COLA
    ctx.fillStyle = '#5a2d98';
    ctx.fillRect(cx - 35, 108, 70, 56);
    ctx.save();
    ctx.translate(cx + 1, 136);
    ctx.rotate(-0.18);
    const thGrad = ctx.createLinearGradient(-28, 14, 28, -14);
    thGrad.addColorStop(0, '#e33b35');
    thGrad.addColorStop(1, '#9b318a');
    ctx.fillStyle = thGrad;
    ctx.fillRect(-28, -18, 56, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 14.5px Manrope, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CAMPA', 0, 1);
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '700 4.8px Manrope, sans-serif';
    ctx.fillText('CELEBRATING 50 YEARS', cx - 1, 117);
    ctx.font = '800 7.5px Manrope, sans-serif';
    ctx.fillText('COLA', cx + 2, 158);

    // Glossy PET vertical specular highlight
    const gloss = ctx.createLinearGradient(cx - 25, 0, cx - 11, 0);
    gloss.addColorStop(0, 'rgba(255,255,255,0)');
    gloss.addColorStop(0.5, 'rgba(255,255,255,0.24)');
    gloss.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(cx - 25, 54, 14, 178);

    return canvas.toDataURL('image/png');
  }

  if (
    flavor === 'campaLemon' ||
    flavor === 'campaColaCan' ||
    flavor === 'campaOrange'
  ) {
    // Sleek 250ml metallic Campa Heritage Cans matching the reference trio
    const bodyW = 74;
    const bodyX = cx - bodyW / 2;
    const bodyTop = 26;
    const bodyBottom = 232;

    const p =
      flavor === 'campaLemon'
        ? {
            body: ['#c9d312', '#f1f548', '#d7df1a', '#b6c10e'],
            slash: ['#0d7432', '#179948'],
            topText: '#143018',
            label1: 'LEMON',
            label2: 'FLAVOURED',
            labelColor: '#132815',
          }
        : flavor === 'campaOrange'
        ? {
            body: ['#b85409', '#f59f24', '#da7612', '#a84706'],
            slash: ['#9c1d18', '#751818'],
            topText: '#fff8ec',
            label1: 'ORANGE',
            label2: 'FLAVOURED',
            labelColor: '#fff7e8',
          }
        : {
            body: ['#2b1058', '#5626a0', '#3f197b', '#220b45'],
            slash: ['#df2b24', '#862583'],
            topText: '#ffffff',
            label1: 'COLA',
            label2: '',
            labelColor: '#ffffff',
          };

    // Ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, 242, 37, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Brushed silver sleek lid & neck
    const lidGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
    lidGrad.addColorStop(0, '#94a3b8');
    lidGrad.addColorStop(0.35, '#f8fafc');
    lidGrad.addColorStop(0.7, '#cbd5e1');
    lidGrad.addColorStop(1, '#64748b');

    ctx.fillStyle = lidGrad;
    ctx.beginPath();
    ctx.moveTo(bodyX + 6, bodyTop - 11);
    ctx.lineTo(bodyX + bodyW - 6, bodyTop - 11);
    ctx.lineTo(bodyX + bodyW, bodyTop + 7);
    ctx.lineTo(bodyX, bodyTop + 7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(cx, bodyTop - 11, bodyW / 2 - 6, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Clipped metallic sleek can body
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bodyX, bodyTop, bodyW, bodyBottom - bodyTop, [7, 7, 10, 10]);
    ctx.clip();

    const bodyGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
    bodyGrad.addColorStop(0, p.body[0]);
    bodyGrad.addColorStop(0.35, p.body[1]);
    bodyGrad.addColorStop(0.68, p.body[2]);
    bodyGrad.addColorStop(1, p.body[3]);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(bodyX, bodyTop, bodyW, bodyBottom - bodyTop);

    // Diagonal brushstroke slash matching Poster 1
    ctx.save();
    ctx.translate(cx, 134);
    ctx.rotate(-0.56);
    const sGrad = ctx.createLinearGradient(-34, 16, 34, -16);
    sGrad.addColorStop(0, p.slash[0]);
    sGrad.addColorStop(1, p.slash[1]);
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.moveTo(-36, -16);
    ctx.lineTo(-16, -21);
    ctx.lineTo(14, -18);
    ctx.lineTo(36, -21);
    ctx.lineTo(34, 16);
    ctx.lineTo(14, 21);
    ctx.lineTo(-14, 18);
    ctx.lineTo(-36, 21);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Celebrating 50 years header centered cleanly above slash
    ctx.fillStyle = p.topText;
    ctx.textAlign = 'center';
    ctx.font = '700 5.4px Manrope, sans-serif';
    ctx.fillText('CELEBRATING', cx, bodyTop + 42);
    ctx.font = '900 6.4px Manrope, sans-serif';
    ctx.fillText('50 YEARS', cx, bodyTop + 50);

    // Diagonal white CAMPA wordmark
    ctx.save();
    ctx.translate(cx, 134);
    ctx.rotate(-0.56);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 18.5px Archivo, Manrope, sans-serif';
    ctx.fillText('CAMPA', 0, 0);
    ctx.restore();

    // Flavour title centered below slash
    ctx.fillStyle = p.labelColor;
    ctx.textAlign = 'center';
    if (p.label2) {
      ctx.font = '900 7.6px Archivo, Manrope, sans-serif';
      ctx.fillText(p.label1, cx + 2, 198);
      ctx.font = '700 5.2px Manrope, sans-serif';
      ctx.fillText(p.label2, cx + 2, 205);
    } else {
      ctx.font = '900 9.4px Archivo, Manrope, sans-serif';
      ctx.fillText(p.label1, cx + 2, 200);
    }

    // Green veg mark
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bodyX + 7, bodyBottom - 19, 9, 9);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bodyX + 7.5, bodyBottom - 18.5, 8, 8);
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(bodyX + 11.5, bodyBottom - 14.5, 2, 0, Math.PI * 2);
    ctx.fill();

    // Metallic cylinder vertical highlight sheen
    const sheen = ctx.createLinearGradient(bodyX + 8, 0, bodyX + 26, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(bodyX + 8, bodyTop, 18, bodyBottom - bodyTop);

    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  if (flavor === 'coffee') {
    // Sleek slim 300ml Paper Boat Zero Sparkling Coffee (Dark Roast) matte can
    const bodyW = 74;
    const bodyX = cx - bodyW / 2;
    const bodyTop = 26;
    const bodyBottom = 232;

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, 242, 37, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Brushed silver 202 sleek lid & shoulder neck
    const lidGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
    lidGrad.addColorStop(0, '#94a3b8');
    lidGrad.addColorStop(0.35, '#f8fafc');
    lidGrad.addColorStop(0.7, '#cbd5e1');
    lidGrad.addColorStop(1, '#64748b');

    ctx.fillStyle = lidGrad;
    ctx.beginPath();
    ctx.moveTo(bodyX + 6, bodyTop - 11);
    ctx.lineTo(bodyX + bodyW - 6, bodyTop - 11);
    ctx.lineTo(bodyX + bodyW, bodyTop + 7);
    ctx.lineTo(bodyX, bodyTop + 7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(cx, bodyTop - 11, bodyW / 2 - 6, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Matte dark espresso body wrap
    const coffeeGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
    coffeeGrad.addColorStop(0, '#140a05');
    coffeeGrad.addColorStop(0.34, '#472a1a');
    coffeeGrad.addColorStop(0.62, '#2d190f');
    coffeeGrad.addColorStop(1, '#120804');
    ctx.fillStyle = coffeeGrad;
    ctx.beginPath();
    ctx.roundRect(bodyX, bodyTop, bodyW, bodyBottom - bodyTop, [7, 7, 10, 10]);
    ctx.fill();

    // Top roasted coffee bean garland silhouettes
    const beans: Array<[number, number, number, number, number]> = [
      [cx - 22, bodyTop + 18, 9, 6, 0.4],
      [cx - 5, bodyTop + 14, 10, 6.5, -0.3],
      [cx + 12, bodyTop + 18, 9.5, 6, 0.5],
      [cx + 26, bodyTop + 15, 8, 5.5, -0.4],
    ];
    for (const [bx, by, rx, ry, rot] of beans) {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(rot);
      ctx.fillStyle = '#6e3a1b';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1b0b04';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.7, 0);
      ctx.quadraticCurveTo(0, 2, rx * 0.7, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Small green leaf accent
    ctx.fillStyle = '#4d8f2d';
    ctx.beginPath();
    ctx.ellipse(cx + 22, bodyTop + 26, 7, 3, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // White crown + paper boat
    ctx.fillStyle = '#fff9ee';
    ctx.beginPath();
    ctx.moveTo(cx - 10, 92);
    ctx.lineTo(cx - 6, 84);
    ctx.lineTo(cx, 89);
    ctx.lineTo(cx, 81);
    ctx.lineTo(cx + 6, 89);
    ctx.lineTo(cx + 10, 84);
    ctx.lineTo(cx + 10, 92);
    ctx.closePath();
    ctx.fill();
    ctx.font = '700 10.5px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('paper boat', cx, 108);

    // Golden script "zero"
    ctx.save();
    ctx.translate(cx, 134);
    ctx.rotate(-0.05);
    ctx.fillStyle = '#f5c624';
    ctx.font = '900 italic 28px Georgia, serif';
    ctx.fillText('zero', 0, 6);
    ctx.restore();

    ctx.fillStyle = '#f6dfad';
    ctx.font = '800 6.8px Manrope, sans-serif';
    ctx.fillText('SPARKLING COFFEE', cx, 166);
    ctx.fillStyle = '#e5aa3b';
    ctx.font = '700 6.4px Manrope, sans-serif';
    ctx.fillText('DARK ROAST', cx, 177);
    ctx.fillStyle = 'rgba(255,244,218,0.84)';
    ctx.font = '600 5.6px Inter, sans-serif';
    ctx.fillText('NO SUGAR | 300ml', cx, 206);

    // Bottom silver aluminum chime
    ctx.fillStyle = lidGrad;
    ctx.beginPath();
    ctx.roundRect(bodyX + 6, bodyBottom - 3, bodyW - 12, 9, [0, 0, 7, 7]);
    ctx.fill();

    return canvas.toDataURL('image/png');
  }

  if (flavor === 'biriyani') {
    // Contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, 180, 74, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Soft rising aromatic steam wisps
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.45)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const sx = cx + i * 24;
      ctx.beginPath();
      ctx.moveTo(sx, 54);
      ctx.quadraticCurveTo(sx - 9, 38, sx + 4, 24);
      ctx.quadraticCurveTo(sx + 10, 15, sx - 2, 8);
      ctx.stroke();
    }
    ctx.restore();

    // Brass side handles
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(cx - 72, 112, 13, Math.PI * 0.55, Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 72, 112, 13, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();

    // Fluffy saffron basmati rice dome
    const riceGrad = ctx.createRadialGradient(cx - 18, 66, 8, cx, 84, 68);
    riceGrad.addColorStop(0, '#fffbeb');
    riceGrad.addColorStop(0.55, '#fbbf24');
    riceGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = riceGrad;
    ctx.beginPath();
    ctx.ellipse(cx, 94, 64, 46, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    const flecks = [
      [-32, 74, '#fef3c7'],
      [-12, 62, '#dc2626'],
      [18, 70, '#fffbeb'],
      [36, 82, '#7c2d12'],
      [-4, 82, '#f59e0b'],
      [22, 60, '#fef3c7'],
      [-24, 86, '#b91c1c'],
      [8, 86, '#fffbeb'],
    ] as const;
    for (const [dx, py, col] of flecks) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(cx + dx, py, 4.5, 2, dx * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mint garnish
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.ellipse(cx + 26, 54, 10, 5, 0.35, 0, Math.PI * 2);
    ctx.ellipse(cx + 37, 59, 9.5, 4.8, 0.8, 0, Math.PI * 2);
    ctx.fill();

    // Roasted Chicken Drumstick (Leg Piece) crowning the handi
    ctx.save();
    ctx.translate(cx - 4, 52);
    ctx.rotate(-0.2);

    ctx.fillStyle = '#f5efe0';
    ctx.beginPath();
    ctx.roundRect(12, -4, 24, 8, 3.5);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(36, -3, 4.5, 0, Math.PI * 2);
    ctx.arc(36, 3, 4.5, 0, Math.PI * 2);
    ctx.fill();

    const legGrad = ctx.createRadialGradient(-9, -6, 2, -5, 0, 28);
    legGrad.addColorStop(0, '#f59e0b');
    legGrad.addColorStop(0.45, '#c2410c');
    legGrad.addColorStop(0.85, '#7c2d12');
    legGrad.addColorStop(1, '#451405');
    ctx.fillStyle = legGrad;
    ctx.beginPath();
    ctx.ellipse(-5, 0, 23, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(69, 10, 10, 0.72)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-15, -6);
    ctx.lineTo(-8, 5);
    ctx.moveTo(-4, -7);
    ctx.lineTo(2, 4);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 245, 220, 0.44)';
    ctx.beginPath();
    ctx.ellipse(-10, -5, 8, 2.8, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Hammered copper handi body
    const potGrad = ctx.createLinearGradient(cx - 72, 0, cx + 72, 0);
    potGrad.addColorStop(0, '#451a03');
    potGrad.addColorStop(0.3, '#d97706');
    potGrad.addColorStop(0.5, '#fbbf24');
    potGrad.addColorStop(0.75, '#b45309');
    potGrad.addColorStop(1, '#451a03');

    ctx.fillStyle = potGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 70, 94);
    ctx.bezierCurveTo(cx - 78, 145, cx - 54, 178, cx, 179);
    ctx.bezierCurveTo(cx + 54, 178, cx + 78, 145, cx + 70, 94);
    ctx.closePath();
    ctx.fill();

    // Flared brass rim
    ctx.fillStyle = '#fcd34d';
    ctx.beginPath();
    ctx.ellipse(cx, 94, 72, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold italic 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Chicken Biriyani', cx, 140);
    ctx.fillStyle = '#fbcfe8';
    ctx.fillRect(cx - 24, 146, 48, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 8px Manrope, sans-serif';
    ctx.fillText('COPPER HANDI DUM', cx, 160);

    return canvas.toDataURL('image/png');
  }

  if (flavor === 'momos') {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx + 2, 160, 88, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b98952';
    ctx.beginPath();
    ctx.roundRect(cx - 72, 92, 144, 62, 12);
    ctx.fill();
    ctx.fillStyle = '#4e8a26';
    ctx.beginPath();
    ctx.ellipse(cx, 94, 64, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.fillStyle = '#dfd0b4';
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 28, 92 + Math.sin(a) * 10, 18, 10, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  if (flavor === 'momo') {
    const cy = 102;
    ctx.save();
    // Soft plate drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy + 54, 96, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rough-edged dark slate plate
    ctx.fillStyle = '#23262b';
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const chip = 1 + Math.sin(a * 7 + 0.4) * 0.024 + Math.cos(a * 13) * 0.015;
      const px = cx + Math.cos(a) * 86 * chip;
      const py = cy + Math.sin(a) * 58 * chip;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,206,214,0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Terracotta bowl with teal interior & chilli crisp
    ctx.fillStyle = '#a46f56';
    ctx.beginPath();
    ctx.ellipse(cx - 46, cy + 8, 22, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b6f78';
    ctx.beginPath();
    ctx.ellipse(cx - 46, cy + 7, 18, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8c1c0e';
    ctx.beginPath();
    ctx.ellipse(cx - 46, cy + 8, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // 6 golden-brown glazed crescent momos
    const spots = [
      [8, -28, 0.25],
      [42, -12, -0.7],
      [4, -2, 1.0],
      [46, 16, 1.9],
      [12, 28, -1.2],
      [-16, -22, 2.2],
    ];
    for (const [dx, dy, rot] of spots) {
      ctx.save();
      ctx.translate(cx + dx, cy + dy);
      ctx.rotate(rot);
      const mg = ctx.createRadialGradient(-3, -4, 2, 0, 0, 22);
      mg.addColorStop(0, '#e3ae62');
      mg.addColorStop(0.55, '#c2381a');
      mg.addColorStop(1, '#58150a');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,158,0.42)';
      ctx.lineWidth = 1;
      for (let p = -10; p <= 10; p += 5) {
        ctx.beginPath();
        ctx.moveTo(p, -9);
        ctx.lineTo(p * 0.85, -1);
        ctx.stroke();
      }
      // Spring onion & coriander garnish
      ctx.fillStyle = '#86b83c';
      ctx.fillRect(-6, -3, 4, 4);
      ctx.fillStyle = '#3f8a35';
      ctx.beginPath();
      ctx.arc(5, 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  if (flavor === 'darjeelingFried' || flavor === 'darjeelingSteamed') {
    const cy = 104;
    const isFried = flavor === 'darjeelingFried';
    ctx.save();
    ctx.translate(cx + 8, cy);
    ctx.rotate(-0.18);

    // Soft walnut board drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.roundRect(-92, -38, 174, 88, 14);
    ctx.fill();

    // Paddle handle (left) + hang hole
    const wg = ctx.createLinearGradient(-136, -42, 86, 46);
    wg.addColorStop(0, '#72462d');
    wg.addColorStop(0.5, '#996542');
    wg.addColorStop(1, '#7a4d32');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.roundRect(-130, -10, 56, 20, 9);
    ctx.roundRect(-84, -40, 168, 80, 12);
    ctx.fill();
    ctx.fillStyle = '#141110';
    ctx.beginPath();
    ctx.arc(-118, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Subtle routed rim
    ctx.strokeStyle = 'rgba(235,190,145,0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-78, -34, 156, 68, 9);
    ctx.stroke();

    // Ruffled green lettuce tucked behind left shoulder
    ctx.fillStyle = '#7eb842';
    ctx.beginPath();
    ctx.ellipse(-44, -14, 24, 15, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a8d46e';
    ctx.beginPath();
    ctx.ellipse(-36, -18, 16, 9, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Turned dark hardwood sauce bowl + chunky tomato-chilli dip
    ctx.fillStyle = '#472a18';
    ctx.beginPath();
    ctx.arc(-52, 8, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cf3518';
    ctx.beginPath();
    ctx.arc(-52, 8, 14, 0, Math.PI * 2);
    ctx.fill();

    // Spring onion stalks along top edge
    ctx.strokeStyle = '#6db53c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-42, -26);
    ctx.quadraticCurveTo(10, -33, 64, -23);
    ctx.stroke();

    // Five slim Darjeeling crescent momos
    const spots = isFried
      ? [
          [-16, 12, 0.32],
          [8, -6, -0.22],
          [24, 18, 0.55],
          [44, -2, -0.38],
          [60, 16, 0.18],
        ]
      : [
          [-12, 16, 0.28],
          [22, 20, 0.04],
          [56, 15, -0.28],
          [6, -6, 0.18],
          [42, -5, -0.18],
        ];
    for (const [dx, dy, rot] of spots) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(rot);
      const mg = ctx.createRadialGradient(-2, -3, 1.5, 0, 0, 18);
      if (isFried) {
        mg.addColorStop(0, '#eeb974');
        mg.addColorStop(0.6, '#d24014');
        mg.addColorStop(1, '#7a250a');
      } else {
        mg.addColorStop(0, '#faf3e4');
        mg.addColorStop(0.65, '#e8dcc3');
        mg.addColorStop(1, '#cbb99a');
      }
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isFried ? 'rgba(255,214,158,0.45)' : 'rgba(130,112,86,0.34)';
      ctx.lineWidth = 0.9;
      for (let p = -10; p <= 10; p += 4) {
        ctx.beginPath();
        ctx.moveTo(p, -6);
        ctx.lineTo(p * 0.85, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  if (flavor === 'bengali') {
    // Ground platter shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(cx + 4, 158, 102, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Generous scalloped white porcelain dinner plate centered cleanly (no baked-in pill)
    ctx.save();
    ctx.translate(cx, 106);
    const scallops = 24;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const flute = 1 + 0.036 * Math.cos(a * scallops);
      const px = Math.cos(a) * 108 * flute;
      const py = Math.sin(a) * 66 * flute;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const plateGrad = ctx.createRadialGradient(-22, -18, 14, 0, 0, 114);
    plateGrad.addColorStop(0, '#ffffff');
    plateGrad.addColorStop(0.76, '#f8fafc');
    plateGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = plateGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner bright ivory & sunny saffron-yellow basmati bed
    const riceGrad = ctx.createRadialGradient(-12, -10, 12, 0, 2, 94);
    riceGrad.addColorStop(0, '#fefce8');
    riceGrad.addColorStop(0.55, '#fde047');
    riceGrad.addColorStop(1, '#eab308');
    ctx.fillStyle = riceGrad;
    ctx.beginPath();
    ctx.ellipse(0, -4, 88, 52, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 54; i++) {
      const rx = Math.sin(i * 17.3) * 68;
      const ry = Math.cos(i * 11.7) * 38 - 4;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(i * 0.9);
      ctx.fillStyle = i % 2 === 0 ? '#fffbeb' : '#d97706';
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.2, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Kolkata braised golden-tan chicken leg piece (left)
    ctx.save();
    ctx.translate(-34, -4);
    ctx.rotate(0.5);
    ctx.fillStyle = '#f3ead3';
    ctx.beginPath();
    ctx.roundRect(12, -4.5, 26, 9, 3.5);
    ctx.fill();
    const chGrad = ctx.createRadialGradient(-10, -5, 2, -7, 0, 28);
    chGrad.addColorStop(0, '#dfba84');
    chGrad.addColorStop(0.55, '#b67d44');
    chGrad.addColorStop(1, '#78481d');
    ctx.fillStyle = chGrad;
    ctx.beginPath();
    ctx.ellipse(-7, 0, 26, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Whole boiled white egg (top-right)
    ctx.save();
    ctx.translate(22, -26);
    ctx.rotate(0.28);
    const eggGrad = ctx.createRadialGradient(-5, -6, 2, 0, 0, 22);
    eggGrad.addColorStop(0, '#ffffff');
    eggGrad.addColorStop(0.75, '#f5efe2');
    eggGrad.addColorStop(1, '#d6cbb8');
    ctx.fillStyle = eggGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Signature golden-yellow braised Bengali aloo (bottom-right)
    ctx.save();
    ctx.translate(28, 12);
    const alooGrad = ctx.createRadialGradient(-7, -7, 2, 0, 0, 30);
    alooGrad.addColorStop(0, '#facc15');
    alooGrad.addColorStop(0.65, '#ca8a04');
    alooGrad.addColorStop(1, '#92400e');
    ctx.fillStyle = alooGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 22, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();

    return canvas.toDataURL('image/png');
  }

  if (flavor === 'spirit') {
    // Ground walnut bar shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(cx - 18, 236, 36, 7.5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 30, 238, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Behind-left craft spirit bottle
    const bx = cx - 28;
    // Matte black ribbed screw cap + collar
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.roundRect(bx - 10, 24, 20, 22, [3, 3, 1, 1]);
    ctx.fill();
    ctx.fillStyle = '#27272a';
    ctx.fillRect(bx - 11, 47, 22, 4);

    // Bottle glass body + sloped shoulder
    const bottleGlass = ctx.createLinearGradient(bx - 26, 0, bx + 26, 0);
    bottleGlass.addColorStop(0, '#361a08');
    bottleGlass.addColorStop(0.32, '#8b4714');
    bottleGlass.addColorStop(0.68, '#5e2b09');
    bottleGlass.addColorStop(1, '#261104');
    ctx.fillStyle = bottleGlass;
    ctx.beginPath();
    ctx.moveTo(bx - 9, 51);
    ctx.lineTo(bx + 9, 51);
    ctx.lineTo(bx + 10, 74);
    ctx.quadraticCurveTo(bx + 26, 86, bx + 27, 108);
    ctx.lineTo(bx + 27, 224);
    ctx.quadraticCurveTo(bx + 27, 234, bx + 18, 234);
    ctx.lineTo(bx - 18, 234);
    ctx.quadraticCurveTo(bx - 27, 234, bx - 27, 224);
    ctx.lineTo(bx - 27, 108);
    ctx.quadraticCurveTo(bx - 26, 86, bx - 10, 74);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 228, 196, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Cream cotton bottle label with gold rule border
    ctx.fillStyle = '#f3ebd8';
    ctx.beginPath();
    ctx.roundRect(bx - 22, 118, 44, 58, 2);
    ctx.fill();
    ctx.strokeStyle = '#c59b43';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bx - 19, 121, 38, 52);
    ctx.fillStyle = '#1c150f';
    ctx.font = '700 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPIRIT', bx, 145);
    ctx.fillStyle = '#735e47';
    ctx.font = '600 5.5px Georgia, serif';
    ctx.fillText('60 ML', bx, 159);

    // Foreground-right heavy-base rocks tumbler
    const gx = cx + 28;
    const gTop = 148;
    const gBot = 236;
    const gTopHalf = 30;
    const gBotHalf = 25;

    // Amber spirit liquid inside tumbler
    const liqGrad = ctx.createLinearGradient(gx - 26, 174, gx + 26, 222);
    liqGrad.addColorStop(0, '#c2701c');
    liqGrad.addColorStop(0.55, '#964910');
    liqGrad.addColorStop(1, '#5d2907');
    ctx.fillStyle = liqGrad;
    ctx.beginPath();
    ctx.moveTo(gx - 27, 176);
    ctx.lineTo(gx + 27, 176);
    ctx.lineTo(gx + 23, 220);
    ctx.lineTo(gx - 23, 220);
    ctx.closePath();
    ctx.fill();

    // Two crystal ice cubes inside
    ctx.fillStyle = 'rgba(232, 245, 255, 0.56)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1;
    ctx.save();
    ctx.translate(gx - 9, 186);
    ctx.rotate(-0.18);
    ctx.fillRect(-9, -9, 18, 18);
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
    ctx.save();
    ctx.translate(gx + 10, 182);
    ctx.rotate(0.22);
    ctx.fillRect(-9, -9, 18, 18);
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();

    // Thick glass shell & heavy optical base
    ctx.strokeStyle = 'rgba(232, 245, 250, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx - gTopHalf, gTop);
    ctx.lineTo(gx - gBotHalf, gBot);
    ctx.lineTo(gx + gBotHalf, gBot);
    ctx.lineTo(gx + gTopHalf, gTop);
    ctx.stroke();

    // Heavy 15mm optical glass base block
    ctx.fillStyle = 'rgba(220, 238, 245, 0.36)';
    ctx.beginPath();
    ctx.roundRect(gx - 24, 220, 48, 15, 3);
    ctx.fill();

    // Elliptical glass rim highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(gx, gTop, gTopHalf, 6, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  // Diet Classic & Zero Lime 350ml brushed aluminum cans (fully visible top-to-bottom)
  const isBlue = flavor === 'blue';
  const bodyW = 92;
  const bodyX = cx - bodyW / 2;
  const bodyTop = 34;
  const bodyBottom = 228;

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(cx + 4, 240, 44, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const neckGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
  neckGrad.addColorStop(0, '#94a3b8');
  neckGrad.addColorStop(0.35, '#f8fafc');
  neckGrad.addColorStop(0.7, '#cbd5e1');
  neckGrad.addColorStop(1, '#64748b');

  // Tapered aluminum top shoulder
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(bodyX + 8, bodyTop - 13);
  ctx.lineTo(bodyX + bodyW - 8, bodyTop - 13);
  ctx.lineTo(bodyX + bodyW, bodyTop + 8);
  ctx.lineTo(bodyX, bodyTop + 8);
  ctx.closePath();
  ctx.fill();

  // Rolled aluminum top rim & subtle pull tab detail
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(cx, bodyTop - 13, bodyW / 2 - 8, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(cx + 2, bodyTop - 13, 10, 2.6, 0, 0, Math.PI * 2);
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
  ctx.roundRect(bodyX, bodyTop, bodyW, bodyBottom - bodyTop, [8, 8, 12, 12]);
  ctx.fill();

  const sheen = ctx.createLinearGradient(bodyX + 12, 0, bodyX + 34, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.28)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(bodyX + 12, bodyTop + 5, 22, bodyBottom - bodyTop - 10);

  // Twin-berry crest emblem
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, 100, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isBlue ? '#1e40af' : '#065f46';
  ctx.beginPath();
  ctx.arc(cx, 100, 17.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isBlue ? '#60a5fa' : '#f43f5e';
  ctx.beginPath();
  ctx.arc(cx - 5.5, 103, 6, 0, Math.PI * 2);
  ctx.arc(cx + 5.5, 104, 6.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold italic 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(isBlue ? 'Zero Lime' : 'Diet Soda', cx, 148);

  ctx.fillStyle = '#fbcfe8';
  ctx.fillRect(cx - 21, 155, 42, 2);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = 'bold 8.5px Manrope, sans-serif';
  ctx.fillText('ZERO SUGAR', cx, 172);
  ctx.font = '600 8px Inter, sans-serif';
  ctx.fillText('350ml', cx, 208);

  // Brushed aluminum base bevel
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.roundRect(bodyX + 7, bodyBottom - 3, bodyW - 14, 10, [0, 0, 8, 8]);
  ctx.fill();

  return canvas.toDataURL('image/png');
}

/**
 * Generates surface melt bump/roughness maps plus a feathered internal frost-fissure
 * and micro-bubble RGBA texture so ice cubes look crystalline rather than boxy.
 */
export function createIceCrystalMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  frostCoreMap: THREE.CanvasTexture;
} {
  const size = 256;

  // Deterministic PRNG so textures remain consistent across reloads
  let seed = 42197;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1. Surface Bump Map: smooth liquid-melt ripples and gentle thermal undulations
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 42; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const len = 36 + rand() * 88;
    const angle = (rand() - 0.5) * 1.4;
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;
    const shade = Math.round(108 + rand() * 48);
    drawSeamless(size, 0, 0, (dx, dy) => {
      bCtx.strokeStyle = `rgba(${shade},${shade},${shade},0.34)`;
      bCtx.lineWidth = 4 + rand() * 14;
      bCtx.lineCap = 'round';
      bCtx.beginPath();
      bCtx.moveTo(x0 + dx, y0 + dy);
      bCtx.quadraticCurveTo(
        (x0 + x1) * 0.5 + dx + (rand() - 0.5) * 18,
        (y0 + y1) * 0.5 + dy + (rand() - 0.5) * 18,
        x1 + dx,
        y1 + dy
      );
      bCtx.stroke();
    });
  }

  for (let i = 0; i < 18; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 10 + rand() * 24;
    drawSeamless(size, cx, cy, (dx, dy) => {
      const g = bCtx.createRadialGradient(dx, dy, 1, dx, dy, r);
      const peak = i % 2 === 0 ? 'rgba(162,162,162,0.28)' : 'rgba(96,96,96,0.28)';
      g.addColorStop(0, peak);
      g.addColorStop(1, 'rgba(128,128,128,0)');
      bCtx.fillStyle = g;
      bCtx.beginPath();
      bCtx.arc(dx, dy, r, 0, Math.PI * 2);
      bCtx.fill();
    });
  }

  // 2. Surface Roughness Map: mirror-wet clear exterior with subtle misty frost patches
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#0c0c0c';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 24; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 12 + rand() * 34;
    drawSeamless(size, cx, cy, (dx, dy) => {
      const g = rCtx.createRadialGradient(dx, dy, 1, dx, dy, r);
      const alpha = 0.12 + rand() * 0.18;
      g.addColorStop(0, `rgba(110,110,110,${alpha})`);
      g.addColorStop(0.65, `rgba(60,60,60,${alpha * 0.45})`);
      g.addColorStop(1, 'rgba(12,12,12,0)');
      rCtx.fillStyle = g;
      rCtx.beginPath();
      rCtx.arc(dx, dy, r, 0, Math.PI * 2);
      rCtx.fill();
    });
  }

  // 3. Feathered Internal Frost Fissures & Trapped Micro-Bubbles (RGBA transparent)
  const frostCanvas = document.createElement('canvas');
  frostCanvas.width = size;
  frostCanvas.height = size;
  const fCtx = frostCanvas.getContext('2d')!;
  fCtx.clearRect(0, 0, size, size);

  const half = size * 0.5;
  // Subtle translucent freezer-mist core (kept restrained so cubes stay crystal clear)
  for (let i = 0; i < 8; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = rand() * size * 0.14;
    const cx = half + Math.cos(angle) * dist;
    const cy = half + Math.sin(angle) * dist;
    const r = 18 + rand() * 34;
    const g = fCtx.createRadialGradient(cx, cy, 2, cx, cy, r);
    const a = 0.045 + rand() * 0.075;
    g.addColorStop(0, `rgba(244, 250, 255, ${a})`);
    g.addColorStop(0.55, `rgba(220, 240, 255, ${a * 0.4})`);
    g.addColorStop(1, 'rgba(220, 240, 255, 0)');
    fCtx.fillStyle = g;
    fCtx.beginPath();
    fCtx.arc(cx, cy, r, 0, Math.PI * 2);
    fCtx.fill();
  }

  // Sharp angular internal crystalline fracture planes / ice veins
  for (let i = 0; i < 26; i++) {
    const startA = rand() * Math.PI * 2;
    const startR = rand() * size * 0.2;
    const x0 = half + Math.cos(startA) * startR;
    const y0 = half + Math.sin(startA) * startR;
    const len = 22 + rand() * 54;
    const segA = startA + (rand() - 0.5) * 1.3;
    const x1 = x0 + Math.cos(segA) * len;
    const y1 = y0 + Math.sin(segA) * len;

    const grad = fCtx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.5, 'rgba(224, 242, 254, 0.52)');
    grad.addColorStop(1, 'rgba(224, 242, 254, 0)');
    fCtx.strokeStyle = grad;
    fCtx.lineWidth = 0.7 + rand() * 1.4;
    fCtx.lineCap = 'round';
    fCtx.beginPath();
    fCtx.moveTo(x0, y0);
    fCtx.lineTo((x0 + x1) * 0.5 + (rand() - 0.5) * 14, (y0 + y1) * 0.5 + (rand() - 0.5) * 14);
    fCtx.lineTo(x1, y1);
    fCtx.stroke();
  }

  // Tiny scattered frozen micro air-bubbles (crisply sparkled, not clustered blobs)
  for (let i = 0; i < 36; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.6) * size * 0.32;
    const bx = half + Math.cos(angle) * dist;
    const by = half + Math.sin(angle) * dist;
    const br = 0.9 + rand() * 2.4;
    const bg = fCtx.createRadialGradient(bx - br * 0.3, by - br * 0.3, 0.15, bx, by, br);
    bg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    bg.addColorStop(0.55, 'rgba(224, 242, 254, 0.42)');
    bg.addColorStop(1, 'rgba(224, 242, 254, 0)');
    fCtx.fillStyle = bg;
    fCtx.beginPath();
    fCtx.arc(bx, by, br, 0, Math.PI * 2);
    fCtx.fill();
  }

  // Soft circular edge vignette mask so internal planes have zero rectangular outline
  fCtx.globalCompositeOperation = 'destination-in';
  const maskGrad = fCtx.createRadialGradient(half, half, size * 0.08, half, half, size * 0.46);
  maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
  maskGrad.addColorStop(0.7, 'rgba(255,255,255,0.75)');
  maskGrad.addColorStop(1, 'rgba(255,255,255,0)');
  fCtx.fillStyle = maskGrad;
  fCtx.fillRect(0, 0, size, size);
  fCtx.globalCompositeOperation = 'source-over';

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.needsUpdate = true;

  const frostCoreMap = new THREE.CanvasTexture(frostCanvas);
  frostCoreMap.colorSpace = THREE.SRGBColorSpace;
  frostCoreMap.needsUpdate = true;

  return { bumpMap, roughnessMap, frostCoreMap };
}

/**
 * Generates caramelized tandoori/masala roast chicken skin diffuse, blister bump, and ghee sheen roughness maps.
 */
export function createChickenDrumstickMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Warm golden-amber honey-tandoori roasted skin base (matches reference photo)
  const baseGrad = dCtx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#a84410');
  baseGrad.addColorStop(0.28, '#dc7b1e');
  baseGrad.addColorStop(0.55, '#eb992b');
  baseGrad.addColorStop(0.82, '#c86014');
  baseGrad.addColorStop(1, '#5e1d08');
  dCtx.fillStyle = baseGrad;
  dCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle rendered oil/ghee glistening base (matte char blisters painted brighter below)
  rCtx.fillStyle = '#686868';
  rCtx.fillRect(0, 0, size, size);

  let seed = 88421;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Warm golden roasted meat domes & rich mahogany masala glaze gradients
  for (let i = 0; i < 110; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 24 + rand() * 54;
    const ry = 18 + rand() * 38;
    const rot = rand() * Math.PI;
    const mode = rand();
    drawSeamless(size, cx, cy, (dx, dy) => {
      dCtx.save();
      dCtx.translate(dx, dy);
      dCtx.rotate(rot);
      const g = dCtx.createRadialGradient(0, 0, 2, 0, 0, rx);
      if (mode > 0.56) {
        // Warm glowing amber-honey highlight domes
        g.addColorStop(0, 'rgba(246, 174, 62, 0.52)');
        g.addColorStop(0.55, 'rgba(218, 122, 30, 0.24)');
        g.addColorStop(1, 'rgba(218, 122, 30, 0)');
      } else {
        // Deep reddish-mahogany tandoori masala glaze pools
        g.addColorStop(0, 'rgba(128, 32, 8, 0.62)');
        g.addColorStop(0.55, 'rgba(98, 24, 6, 0.30)');
        g.addColorStop(1, 'rgba(98, 24, 6, 0)');
      }
      dCtx.fillStyle = g;
      dCtx.scale(1, ry / rx);
      dCtx.beginPath();
      dCtx.arc(0, 0, rx, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.restore();

      rCtx.fillStyle = mode > 0.56 ? 'rgba(66,66,66,0.34)' : 'rgba(92,92,92,0.36)';
      rCtx.beginPath();
      rCtx.ellipse(dx, dy, rx * 0.65, ry * 0.65, rot, 0, Math.PI * 2);
      rCtx.fill();
    });
  }

  // Subtle roasted poultry skin striation
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const len = 18 + rand() * 44;
    const y = rand() * size;
    const dark = rand() > 0.42;
    drawSeamless(size, x, y, (dx, dy) => {
      dCtx.strokeStyle = dark ? 'rgba(62, 18, 5, 0.28)' : 'rgba(248, 178, 72, 0.22)';
      dCtx.lineWidth = 1.2 + rand() * 2.1;
      dCtx.lineCap = 'round';
      dCtx.beginPath();
      dCtx.moveTo(dx, dy);
      dCtx.quadraticCurveTo(dx + (rand() - 0.5) * 10, dy + len * 0.5, dx + (rand() - 0.5) * 8, dy + len);
      dCtx.stroke();

      bCtx.strokeStyle = dark ? 'rgba(54,54,54,0.34)' : 'rgba(196,196,196,0.34)';
      bCtx.lineWidth = 1.2 + rand() * 1.8;
      bCtx.beginPath();
      bCtx.moveTo(dx, dy);
      bCtx.lineTo(dx + (rand() - 0.5) * 6, dy + len);
      bCtx.stroke();
    });
  }

  // Crisp, irregular blackened tandoor blister clusters (tight organic shapes, not giant blurry circles)
  for (let i = 0; i < 240; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 5 + rand() * 22;
    const ry = 4 + rand() * 15;
    const rot = rand() * Math.PI;
    const heavy = rand() > 0.32;
    drawSeamless(size, cx, cy, (dx, dy) => {
      dCtx.save();
      dCtx.translate(dx, dy);
      dCtx.rotate(rot);
      const g = dCtx.createRadialGradient(0, 0, 1, 0, 0, rx);
      if (heavy) {
        g.addColorStop(0, 'rgba(18, 6, 2, 0.94)');
        g.addColorStop(0.55, 'rgba(42, 12, 4, 0.78)');
        g.addColorStop(0.84, 'rgba(104, 28, 7, 0.36)');
        g.addColorStop(1, 'rgba(104, 28, 7, 0)');
      } else {
        g.addColorStop(0, 'rgba(56, 15, 5, 0.76)');
        g.addColorStop(0.65, 'rgba(116, 36, 9, 0.36)');
        g.addColorStop(1, 'rgba(116, 36, 9, 0)');
      }
      dCtx.fillStyle = g;
      dCtx.scale(1, ry / rx);
      dCtx.beginPath();
      dCtx.arc(0, 0, rx, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.restore();

      // Matte dry crisp roughness on char blisters contrasting with glistening golden glaze
      rCtx.fillStyle = heavy ? 'rgba(232,232,232,0.72)' : 'rgba(176,176,176,0.48)';
      rCtx.beginPath();
      rCtx.ellipse(dx, dy, rx * 0.72, ry * 0.72, rot, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.fillStyle = heavy ? 'rgba(218,218,218,0.52)' : 'rgba(164,164,164,0.34)';
      bCtx.beginPath();
      bCtx.ellipse(dx, dy, rx * 0.56, ry * 0.56, rot, 0, Math.PI * 2);
      bCtx.fill();
    });
  }

  // Diagonal roasted masala score lines (dark caramelized seam with crisp rim)
  for (let i = 0; i < 6; i++) {
    const gy = (i / 6) * size + 24;
    const gx = rand() * size * 0.45;
    const len = size * (0.20 + rand() * 0.24);
    const tilt = -0.46 + (rand() - 0.5) * 0.22;
    drawSeamless(size, gx, gy, (dx, dy) => {
      dCtx.save();
      dCtx.translate(dx, dy);
      dCtx.rotate(tilt);
      dCtx.strokeStyle = 'rgba(22, 6, 2, 0.72)';
      dCtx.lineWidth = 6 + rand() * 6;
      dCtx.lineCap = 'round';
      dCtx.beginPath();
      dCtx.moveTo(0, 0);
      dCtx.lineTo(len, 0);
      dCtx.stroke();

      dCtx.strokeStyle = 'rgba(226, 134, 34, 0.34)';
      dCtx.lineWidth = 2.5;
      dCtx.beginPath();
      dCtx.moveTo(2, -4);
      dCtx.lineTo(len - 2, -4);
      dCtx.stroke();
      dCtx.restore();
    });
  }

  // Crisp roasted skin blister puckering, poultry pores & toasted masala spice flecks
  for (let i = 0; i < 1100; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.2 + rand() * 3.8;
    const mode = rand();
    drawSeamless(size, x, y, (dx, dy) => {
      const shade = mode > 0.48 ? 208 : 54;
      bCtx.fillStyle = `rgba(${shade},${shade},${shade},0.56)`;
      bCtx.beginPath();
      bCtx.arc(dx, dy, r, 0, Math.PI * 2);
      bCtx.fill();

      if (mode > 0.62) {
        dCtx.fillStyle = 'rgba(255, 196, 98, 0.28)';
      } else if (mode > 0.28) {
        dCtx.fillStyle = 'rgba(24, 7, 2, 0.56)';
      } else {
        // Chili/spice fleck speck
        dCtx.fillStyle = 'rgba(168, 36, 10, 0.62)';
      }
      dCtx.beginPath();
      dCtx.arc(dx, dy, r * 0.85, 0, Math.PI * 2);
      dCtx.fill();
    });
  }

  // Crushed Kashmiri chili, black peppercorn, roasted cumin & fine cilantro herb specks
  for (let i = 0; i < 520; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 1.1 + rand() * 2.8;
    const ry = 0.7 + rand() * 1.7;
    const rot = rand() * Math.PI;
    const roll = rand();
    const col =
      roll < 0.38
        ? '#3b0a06'
        : roll < 0.66
        ? '#991b1b'
        : roll < 0.84
        ? '#6b2c0c'
        : '#166534';
    drawSeamless(size, x, y, (dx, dy) => {
      dCtx.fillStyle = col;
      dCtx.beginPath();
      dCtx.ellipse(dx, dy, rx, ry, rot, 0, Math.PI * 2);
      dCtx.fill();

      bCtx.fillStyle = 'rgba(210,210,210,0.48)';
      bCtx.beginPath();
      bCtx.ellipse(dx, dy, rx, ry, rot, 0, Math.PI * 2);
      bCtx.fill();
    });
  }

  const map = new THREE.CanvasTexture(diffCanvas);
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
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

function createOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Generates planar Kolkata / Bengali Biryani steamed basmati maps:
 * airy ivory-white & sunny saffron-yellow marbling with subtle ghee luster and zero dark masala muddiness.
 */
export function createBengaliRiceTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const diffCanvas = createOffscreenCanvas(size, size);
  const bumpCanvas = createOffscreenCanvas(size, size);
  const roughCanvas = createOffscreenCanvas(size, size);

  const dCtx = diffCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  let seed = 7711;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  dCtx.fillStyle = '#a4894d';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a4a4a4';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 42; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 110 + rand() * 190;
    const patch = dCtx.createRadialGradient(px, py, 10, px, py, rad);
    if (rand() > 0.42) {
      patch.addColorStop(0, 'rgba(202, 138, 4, 0.42)');
      patch.addColorStop(1, 'rgba(202, 138, 4, 0)');
    } else {
      patch.addColorStop(0, 'rgba(232, 214, 168, 0.36)');
      patch.addColorStop(1, 'rgba(232, 214, 168, 0)');
    }
    dCtx.fillStyle = patch;
    dCtx.fillRect(0, 0, size, size);
  }

  for (let pass = 0; pass < 3; pass++) {
    const count = pass === 0 ? 11500 : pass === 1 ? 11000 : 9000;
    for (let i = 0; i < count; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const nx = (gx / size - 0.5) * 2;
      const ny = (gy / size - 0.5) * 2;
      const angle = Math.sin(nx * 5.2 + ny * 3.8) * 1.1 + (rand() - 0.5) * 2.5;
      const len = 13 + rand() * 9;
      const wid = 3.0 + rand() * 1.6;

      const swirl =
        Math.sin(nx * 4.5 + Math.cos(ny * 4.2) * 1.3) * 0.55 +
        Math.cos(ny * 5.8 - Math.sin(nx * 3.9) * 1.2) * 0.45 +
        (rand() - 0.5) * 0.55;

      let baseCol: string;
      let coreCol: string;
      if (swirl > 0.1) {
        baseCol = pass === 0 ? '#b47808' : '#d49a0c';
        coreCol = pass === 2 ? '#f3c623' : '#e4ae14';
      } else if (swirl > -0.18) {
        baseCol = pass === 0 ? '#ceb060' : '#e6ca72';
        coreCol = '#f7e59d';
      } else {
        baseCol = pass === 0 ? '#d8ccb0' : '#ece2c8';
        coreCol = '#f8f2e2';
      }

      dCtx.save();
      dCtx.translate(gx, gy);
      dCtx.rotate(angle);
      dCtx.fillStyle = 'rgba(72, 46, 12, 0.36)';
      dCtx.beginPath();
      dCtx.ellipse(0.9, 1.1, len * 0.52, wid * 0.56, 0, 0, Math.PI * 2);
      dCtx.fill();

      dCtx.fillStyle = baseCol;
      dCtx.beginPath();
      dCtx.ellipse(0, 0, len * 0.5, wid * 0.5, 0, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.fillStyle = coreCol;
      dCtx.beginPath();
      dCtx.ellipse(0, -wid * 0.08, len * 0.36, wid * 0.25, 0, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.restore();

      bCtx.save();
      bCtx.translate(gx, gy);
      bCtx.rotate(angle);
      bCtx.fillStyle = pass === 2 ? '#e2e2e2' : '#bcbcbc';
      bCtx.beginPath();
      bCtx.ellipse(0, 0, len * 0.48, wid * 0.48, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();

      rCtx.save();
      rCtx.translate(gx, gy);
      rCtx.rotate(angle);
      rCtx.fillStyle = rand() > 0.45 ? '#6e6e6e' : '#868686';
      rCtx.beginPath();
      rCtx.ellipse(0, 0, len * 0.48, wid * 0.48, 0, 0, Math.PI * 2);
      rCtx.fill();
      rCtx.restore();
    }
  }

  const map = new THREE.CanvasTexture(diffCanvas);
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
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates golden turmeric-saffron simmered Bengali Chandramukhi Potato (Aloo) PBR maps.
 */
export function createGoldenAlooMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const diffCanvas = createOffscreenCanvas(size, size);
  const bumpCanvas = createOffscreenCanvas(size, size);
  const roughCanvas = createOffscreenCanvas(size, size);

  const dCtx = diffCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  let seed = 8821;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  dCtx.fillStyle = '#c87e0c';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#686868';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 16 + rand() * 38;
    const ry = 14 + rand() * 32;
    const rot = rand() * Math.PI;
    const tint = rand();
    const col =
      tint < 0.4
        ? 'rgba(146, 74, 8, 0.36)'
        : tint < 0.76
        ? 'rgba(210, 134, 10, 0.32)'
        : 'rgba(235, 166, 20, 0.28)';
    drawSeamless(size, x, y, (dx, dy) => {
      dCtx.save();
      dCtx.translate(dx, dy);
      dCtx.rotate(rot);
      dCtx.fillStyle = col;
      dCtx.beginPath();
      dCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.restore();

      rCtx.save();
      rCtx.translate(dx, dy);
      rCtx.rotate(rot);
      rCtx.fillStyle = tint < 0.4 ? 'rgba(76,76,76,0.26)' : 'rgba(118,118,118,0.22)';
      rCtx.beginPath();
      rCtx.ellipse(0, 0, rx * 0.8, ry * 0.8, 0, 0, Math.PI * 2);
      rCtx.fill();
      rCtx.restore();
    });
  }

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.2 + rand() * 3.4;
    drawSeamless(size, x, y, (dx, dy) => {
      bCtx.fillStyle = rand() > 0.5 ? 'rgba(155,155,155,0.4)' : 'rgba(90,90,90,0.4)';
      bCtx.beginPath();
      bCtx.arc(dx, dy, r, 0, Math.PI * 2);
      bCtx.fill();
    });
  }

  const map = new THREE.CanvasTexture(diffCanvas);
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
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates golden-tan Kolkata kewra & yogurt braised chicken drumstick PBR maps.
 */
export function createBengaliChickenMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const diffCanvas = createOffscreenCanvas(size, size);
  const bumpCanvas = createOffscreenCanvas(size, size);
  const roughCanvas = createOffscreenCanvas(size, size);

  const dCtx = diffCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  let seed = 9341;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  dCtx.fillStyle = '#ad7c49';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#8e8e8e';
  rCtx.fillRect(0, 0, size, size);

  // Longitudinal fibrous cooked chicken muscle grain
  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 30 + rand() * 75;
    const dark = rand() > 0.45;
    drawSeamless(size, x, y, (dx, dy) => {
      dCtx.strokeStyle = dark ? 'rgba(84, 46, 18, 0.28)' : 'rgba(220, 178, 124, 0.24)';
      dCtx.lineWidth = 1.2 + rand() * 2.0;
      dCtx.beginPath();
      dCtx.moveTo(dx, dy);
      dCtx.quadraticCurveTo(dx + (rand() - 0.5) * 6, dy + len * 0.5, dx + (rand() - 0.5) * 5, dy + len);
      dCtx.stroke();

      bCtx.strokeStyle = dark ? 'rgba(58,58,58,0.34)' : 'rgba(176,176,176,0.34)';
      bCtx.lineWidth = 1.4 + rand() * 1.6;
      bCtx.beginPath();
      bCtx.moveTo(dx, dy);
      bCtx.lineTo(dx + (rand() - 0.5) * 5, dy + len);
      bCtx.stroke();
    });
  }

  for (let i = 0; i < 200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 14 + rand() * 34;
    const ry = 10 + rand() * 24;
    const rot = rand() * Math.PI;
    const roll = rand();
    const col =
      roll < 0.38
        ? 'rgba(104, 58, 22, 0.36)'
        : roll < 0.72
        ? 'rgba(202, 152, 92, 0.32)'
        : 'rgba(148, 96, 48, 0.3)';
    drawSeamless(size, x, y, (dx, dy) => {
      dCtx.save();
      dCtx.translate(dx, dy);
      dCtx.rotate(rot);
      dCtx.fillStyle = col;
      dCtx.beginPath();
      dCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.restore();

      rCtx.fillStyle = roll < 0.38 ? 'rgba(108,108,108,0.26)' : 'rgba(148,148,148,0.22)';
      rCtx.beginPath();
      rCtx.ellipse(dx, dy, rx * 0.7, ry * 0.7, rot, 0, Math.PI * 2);
      rCtx.fill();
    });
  }

  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.4 + rand() * 3.5;
    drawSeamless(size, x, y, (dx, dy) => {
      const s = rand() > 0.45 ? 168 : 82;
      bCtx.fillStyle = `rgba(${s},${s},${s},0.42)`;
      bCtx.beginPath();
      bCtx.arc(dx, dy, r, 0, Math.PI * 2);
      bCtx.fill();
    });
  }

  const map = new THREE.CanvasTexture(diffCanvas);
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
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates roasted dark-espresso coffee bean PBR diffuse & bump maps
 * for floating Studio beans and tabletop garnish props.
 */
export function createCoffeeBeanMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const diffCanvas = createOffscreenCanvas(size, size);
  const bumpCanvas = createOffscreenCanvas(size, size);
  const dCtx = diffCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;

  let seed = 55109;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const bg = dCtx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#4f2814');
  bg.addColorStop(0.5, '#3b1c0c');
  bg.addColorStop(1, '#261006');
  dCtx.fillStyle = bg;
  dCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Roasted organic blotches & warm caramel micro-pores
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 14;
    const lighter = rand() > 0.45;
    drawSeamless(size, x, y, (dx, dy) => {
      dCtx.fillStyle = lighter ? 'rgba(130, 74, 36, 0.24)' : 'rgba(24, 9, 4, 0.28)';
      dCtx.beginPath();
      dCtx.arc(dx, dy, r, 0, Math.PI * 2);
      dCtx.fill();

      bCtx.fillStyle = lighter ? 'rgba(162,162,162,0.28)' : 'rgba(92,92,92,0.28)';
      bCtx.beginPath();
      bCtx.arc(dx, dy, r * 0.65, 0, Math.PI * 2);
      bCtx.fill();
    });
  }

  // Deep central curved coffee bean crease
  dCtx.strokeStyle = '#120602';
  dCtx.lineWidth = 14;
  dCtx.lineCap = 'round';
  dCtx.beginPath();
  dCtx.moveTo(0, size * 0.5);
  dCtx.bezierCurveTo(size * 0.3, size * 0.36, size * 0.7, size * 0.64, size, size * 0.5);
  dCtx.stroke();

  bCtx.strokeStyle = '#1e1e1e';
  bCtx.lineWidth = 18;
  bCtx.lineCap = 'round';
  bCtx.beginPath();
  bCtx.moveTo(0, size * 0.5);
  bCtx.bezierCurveTo(size * 0.3, size * 0.36, size * 0.7, size * 0.64, size, size * 0.5);
  bCtx.stroke();

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates a luminous, finely veined ruffled ray-floret texture for Cornflowers
 * so violet-periwinkle and magenta-violet instance colors contrast crisply against
 * dark cola and deep purple backdrop lighting.
 */
export function createCornflowerPetalTexture(maxAnisotropy: number = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = createOffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Ruffled toothed ray-floret silhouette (base at bottom y = size*0.95, notched fringe at top y = size*0.06)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(size * 0.44, size * 0.96);
  ctx.quadraticCurveTo(size * 0.25, size * 0.56, size * 0.14, size * 0.2);
  ctx.lineTo(size * 0.28, size * 0.08);
  ctx.lineTo(size * 0.38, size * 0.18);
  ctx.lineTo(size * 0.5, size * 0.04);
  ctx.lineTo(size * 0.62, size * 0.18);
  ctx.lineTo(size * 0.72, size * 0.08);
  ctx.lineTo(size * 0.86, size * 0.2);
  ctx.quadraticCurveTo(size * 0.75, size * 0.56, size * 0.56, size * 0.96);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, size * 0.96, 0, size * 0.04);
  grad.addColorStop(0, '#c6bfff');
  grad.addColorStop(0.45, '#eceaff');
  grad.addColorStop(0.85, '#ffffff');
  grad.addColorStop(1, '#f4f0ff');
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle botanical striations / petal ridges
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 2.2;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(size * (0.5 + i * 0.015), size * 0.95);
    ctx.quadraticCurveTo(
      size * (0.5 + i * 0.045),
      size * 0.52,
      size * (0.5 + i * 0.09),
      size * 0.08
    );
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a velvety rounded teardrop petal texture for Forget-Me-Nots with a bright rim
 * and luminous pale throat near the yellow corona eye.
 */
export function createForgetMeNotPetalTexture(maxAnisotropy: number = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = createOffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.96);
  ctx.bezierCurveTo(
    size * 0.1,
    size * 0.72,
    size * 0.08,
    size * 0.14,
    size * 0.5,
    size * 0.06
  );
  ctx.bezierCurveTo(
    size * 0.92,
    size * 0.14,
    size * 0.9,
    size * 0.72,
    size * 0.5,
    size * 0.96
  );
  ctx.closePath();

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.88,
    size * 0.04,
    size * 0.5,
    size * 0.42,
    size * 0.56
  );
  grad.addColorStop(0, '#f4f6ff');
  grad.addColorStop(0.24, '#e2e9ff');
  grad.addColorStop(0.84, '#d8e2ff');
  grad.addColorStop(1, '#eef2ff');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.92);
    ctx.quadraticCurveTo(
      size * (0.5 + i * 0.06),
      size * 0.5,
      size * (0.5 + i * 0.11),
      size * 0.14
    );
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-detail procedural albedo (with alpha cutout scalloped margin) and
 * linear radial-vein bump maps for a White Hibiscus petal matching the reference photo:
 * crisp silky white outer lobes, soft silver-grey fold shading, fine radiating veins,
 * and a deep crimson-burgundy throat feathering sharply outward from the petal base.
 */
export function createWhiteHibiscusPetalMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = createOffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const bumpCanvas = createOffscreenCanvas(size, size);
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 8842;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Sculpt wide obovate hibiscus petal silhouette with delicate ruffled outer margin
  // Base is at (0.5, 0.96); outer broad ruffled margin spans near y = 0.06..0.16
  const tracePetalPath = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(size * 0.5, size * 0.97);
    c.bezierCurveTo(
      size * 0.34,
      size * 0.86,
      size * 0.04,
      size * 0.58,
      size * 0.08,
      size * 0.24
    );
    // Ruffled scalloped outer rim (left -> center -> right)
    const rimPts: Array<[number, number]> = [
      [0.11, 0.16],
      [0.18, 0.14],
      [0.24, 0.09],
      [0.33, 0.09],
      [0.41, 0.055],
      [0.5, 0.078],
      [0.59, 0.052],
      [0.68, 0.092],
      [0.76, 0.084],
      [0.84, 0.145],
      [0.91, 0.175],
      [0.935, 0.25],
    ];
    for (let i = 0; i < rimPts.length; i++) {
      const [px, py] = rimPts[i];
      const prev = i === 0 ? [0.08, 0.24] : rimPts[i - 1];
      const cx = (prev[0] + px) * 0.5 * size;
      const cy = (prev[1] + py) * 0.5 * size - (i % 2 === 0 ? 5 : -4);
      c.quadraticCurveTo(cx, cy, px * size, py * size);
    }
    c.bezierCurveTo(
      size * 0.97,
      size * 0.58,
      size * 0.66,
      size * 0.86,
      size * 0.5,
      size * 0.97
    );
    c.closePath();
  };

  ctx.save();
  tracePetalPath(ctx);
  ctx.clip();

  // Base silky luminous white with gentle cool-grey margin contour so petals read distinctly against dark cola/purple
  const baseGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.92,
    size * 0.05,
    size * 0.5,
    size * 0.44,
    size * 0.66
  );
  baseGrad.addColorStop(0, '#fcfcfc');
  baseGrad.addColorStop(0.5, '#f6f7f9');
  baseGrad.addColorStop(0.84, '#e9ecf1');
  baseGrad.addColorStop(1, '#dcdfe6');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle cool-slate side pleat shadows matching the reference photo's overlapped petal creases
  const leftFold = ctx.createLinearGradient(size * 0.05, size * 0.4, size * 0.42, size * 0.48);
  leftFold.addColorStop(0, 'rgba(130, 138, 148, 0.36)');
  leftFold.addColorStop(0.45, 'rgba(165, 172, 182, 0.14)');
  leftFold.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = leftFold;
  ctx.fillRect(0, 0, size * 0.45, size);

  const rightFold = ctx.createLinearGradient(size * 0.95, size * 0.4, size * 0.58, size * 0.48);
  rightFold.addColorStop(0, 'rgba(138, 144, 154, 0.32)');
  rightFold.addColorStop(0.45, 'rgba(168, 174, 184, 0.12)');
  rightFold.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = rightFold;
  ctx.fillRect(size * 0.55, 0, size * 0.45, size);

  // Fine silky radiating pleats & veins across the entire white petal
  const veinCount = 52;
  for (let i = 0; i < veinCount; i++) {
    const t = i / (veinCount - 1) - 0.5; // -0.5 .. +0.5
    const baseX = size * (0.5 + t * 0.16);
    const ctrlX = size * (0.5 + t * 0.62 + (rand() - 0.5) * 0.03);
    const tipX = size * (0.5 + t * 0.98 + (rand() - 0.5) * 0.04);
    const tipY = size * (0.04 + Math.abs(t) * 0.24);
    const isMajor = i % 3 === 0;

    ctx.beginPath();
    ctx.moveTo(baseX, size * 0.96);
    ctx.quadraticCurveTo(ctrlX, size * 0.46, tipX, tipY);
    ctx.strokeStyle = isMajor
      ? 'rgba(155, 162, 172, 0.34)'
      : 'rgba(182, 188, 198, 0.22)';
    ctx.lineWidth = isMajor ? 2.4 : 1.15;
    ctx.stroke();

    // Bright silky ridge highlight right next to each dark furrow
    ctx.beginPath();
    ctx.moveTo(baseX + 2.2, size * 0.96);
    ctx.quadraticCurveTo(ctrlX + 2.4, size * 0.46, tipX + 2.2, tipY);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = isMajor ? 1.8 : 0.9;
    ctx.stroke();

    // Corresponding bump groove & ridge
    bCtx.beginPath();
    bCtx.moveTo(baseX, size * 0.96);
    bCtx.quadraticCurveTo(ctrlX, size * 0.46, tipX, tipY);
    bCtx.strokeStyle = isMajor ? 'rgba(65, 65, 65, 0.55)' : 'rgba(95, 95, 95, 0.35)';
    bCtx.lineWidth = isMajor ? 3.2 : 1.5;
    bCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(baseX + 2.6, size * 0.96);
    bCtx.quadraticCurveTo(ctrlX + 2.8, size * 0.46, tipX + 2.6, tipY);
    bCtx.strokeStyle = isMajor ? 'rgba(235, 235, 235, 0.65)' : 'rgba(200, 200, 200, 0.38)';
    bCtx.lineWidth = isMajor ? 2.6 : 1.2;
    bCtx.stroke();
  }

  // Deep crimson-burgundy center eye / throat radiating cleanly upward from the base
  const throatGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.98,
    size * 0.02,
    size * 0.5,
    size * 0.89,
    size * 0.31
  );
  throatGrad.addColorStop(0, '#4a0610');
  throatGrad.addColorStop(0.28, '#7a0d1d');
  throatGrad.addColorStop(0.56, '#a91b2f');
  throatGrad.addColorStop(0.76, 'rgba(182, 36, 56, 0.52)');
  throatGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = throatGrad;
  ctx.fillRect(0, size * 0.54, size, size * 0.46);

  // Feathered crimson-burgundy vein streaks bursting sharply out of the throat eye
  const streakCount = 46;
  for (let i = 0; i < streakCount; i++) {
    const t = i / (streakCount - 1) - 0.5;
    const len = 0.24 + Math.pow(rand(), 1.3) * 0.22 - Math.abs(t) * 0.14;
    const startX = size * (0.5 + t * 0.14);
    const midX = size * (0.5 + t * 0.38 + (rand() - 0.5) * 0.015);
    const endX = size * (0.5 + t * 0.64 + (rand() - 0.5) * 0.02);
    const endY = size * Math.max(0.46, 0.96 - len);

    const sGrad = ctx.createLinearGradient(startX, size * 0.96, endX, endY);
    sGrad.addColorStop(0, 'rgba(82, 8, 19, 0.92)');
    sGrad.addColorStop(0.55, 'rgba(155, 22, 42, 0.68)');
    sGrad.addColorStop(1, 'rgba(205, 58, 76, 0)');
    ctx.beginPath();
    ctx.moveTo(startX, size * 0.97);
    ctx.quadraticCurveTo(midX, size * (0.96 - len * 0.52), endX, endY);
    ctx.strokeStyle = sGrad;
    ctx.lineWidth = 1.4 + rand() * 2.2;
    ctx.stroke();
  }

  // Soft crisp white highlight rim around outer scalloped tips so petals pop off purple stage glow
  tracePetalPath(ctx);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Generates crisp procedural albedo (alpha-cutout slender lance-shaped petal) and
 * linear midrib bump maps for a Coffea arabica (Coffee Flower) petal matching the
 * reference photos: pure waxy ivory-white star lobes, subtle longitudinal midrib,
 * soft pearl shading at the edges, and a faint pale sage-cream nectar throat.
 */
export function createCoffeeFlowerPetalMaps(maxAnisotropy: number = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = createOffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const bumpCanvas = createOffscreenCanvas(size, size);
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Slender oblong-lanceolate coffee blossom petal silhouette:
  // Narrow base at (0.5, 0.97), gentle convex sides, softly pointed tip at (0.5, 0.05)
  const tracePetalPath = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(size * 0.5, size * 0.97);
    c.bezierCurveTo(
      size * 0.34,
      size * 0.9,
      size * 0.19,
      size * 0.62,
      size * 0.24,
      size * 0.28
    );
    c.quadraticCurveTo(size * 0.29, size * 0.085, size * 0.5, size * 0.045);
    c.quadraticCurveTo(size * 0.71, size * 0.085, size * 0.76, size * 0.28);
    c.bezierCurveTo(
      size * 0.81,
      size * 0.62,
      size * 0.66,
      size * 0.9,
      size * 0.5,
      size * 0.97
    );
    c.closePath();
  };

  ctx.save();
  tracePetalPath(ctx);
  ctx.clip();

  // Luminous waxy ivory-white petal surface with delicate pearl-cream depth toward sides
  const baseGrad = ctx.createLinearGradient(size * 0.26, 0, size * 0.74, 0);
  baseGrad.addColorStop(0, '#eaeae4');
  baseGrad.addColorStop(0.2, '#f9f9f6');
  baseGrad.addColorStop(0.5, '#ffffff');
  baseGrad.addColorStop(0.8, '#f6f6f2');
  baseGrad.addColorStop(1, '#e6e7e0');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Delicate pale cream-sage nectar throat glow right at the base tube
  const throatGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.96,
    size * 0.01,
    size * 0.5,
    size * 0.91,
    size * 0.24
  );
  throatGrad.addColorStop(0, '#c8cfa0');
  throatGrad.addColorStop(0.45, '#e7ead1');
  throatGrad.addColorStop(0.8, 'rgba(248, 249, 244, 0.35)');
  throatGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = throatGrad;
  ctx.fillRect(0, size * 0.62, size, size * 0.38);

  // Subtle fine silky longitudinal veins converging gently toward the tip
  for (let i = -8; i <= 8; i++) {
    const t = i / 8;
    const isMid = i === 0;
    const baseX = size * (0.5 + t * 0.08);
    const ctrlX = size * (0.5 + t * 0.2);
    const tipX = size * (0.5 + t * 0.11);
    const tipY = size * (0.07 + Math.abs(t) * 0.12);

    ctx.beginPath();
    ctx.moveTo(baseX, size * 0.96);
    ctx.quadraticCurveTo(ctrlX, size * 0.52, tipX, tipY);
    ctx.strokeStyle = isMid
      ? 'rgba(210, 214, 204, 0.42)'
      : 'rgba(216, 220, 212, 0.24)';
    ctx.lineWidth = isMid ? 4.2 : 1.8;
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(baseX, size * 0.96);
    bCtx.quadraticCurveTo(ctrlX, size * 0.52, tipX, tipY);
    bCtx.strokeStyle = isMid ? 'rgba(235, 235, 235, 0.72)' : 'rgba(190, 190, 190, 0.35)';
    bCtx.lineWidth = isMid ? 6 : 2.2;
    bCtx.stroke();
  }

  // Gentle crisp bright white rim highlight along edges so star petals pop off dark coffee backdrop
  tracePetalPath(ctx);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

export interface MomosPbrTexturePack {
  bambooWall: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  bambooLid: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  momoDough: { map: THREE.CanvasTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.CanvasTexture };
  lettuce: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  chiliDip: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  chopstick: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  slate: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  dispose: () => void;
}

function momosPrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates honey-tan woven bamboo steamer maps, pleated pepper-flecked momo dough maps,
 * crisp lettuce leaf maps, glossy dark-red chili chutney, chopsticks, and dark slate table maps.
 */
export function createMomosTexturePack(maxAnisotropy: number = 4): MomosPbrTexturePack {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Bamboo steamer basket wall (two horizontal split-bamboo bands + binding stitch seam + fiber grain)
  const makeBambooWall = () => {
    const w = 512;
    const h = 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const b = document.createElement('canvas');
    b.width = w;
    b.height = h;
    const bCtx = b.getContext('2d')!;
    const r = document.createElement('canvas');
    r.width = w;
    r.height = h;
    const rCtx = r.getContext('2d')!;
    const rand = momosPrng(4011);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#b5844a');
    grad.addColorStop(0.08, '#cca064');
    grad.addColorStop(0.47, '#bd8b50');
    grad.addColorStop(0.50, '#784e24'); // double-band overlap crease
    grad.addColorStop(0.54, '#cfa368');
    grad.addColorStop(0.92, '#be8d52');
    grad.addColorStop(1.0, '#8d6232');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = '#b4b4b4';
    rCtx.fillRect(0, 0, w, h);

    // Fine horizontal bamboo vascular fibers
    for (let y = 0; y < h; y++) {
      const bandSeam = Math.exp(-Math.pow((y - h * 0.5) / 4.2, 2));
      const stripe = (rand() - 0.5) * 18 + Math.sin(y * 0.42) * 5;
      if (stripe > 0) {
        ctx.fillStyle = `rgba(242, 214, 158, ${Math.min(0.24, stripe * 0.012)})`;
      } else {
        ctx.fillStyle = `rgba(88, 52, 20, ${Math.min(0.26, -stripe * 0.012 + bandSeam * 0.45)})`;
      }
      ctx.fillRect(0, y, w, 1);

      const bv = Math.max(20, Math.min(240, Math.round(128 + stripe * 2.1 - bandSeam * 90)));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, w, 1);

      const rv = Math.max(130, Math.min(220, Math.round(176 - stripe * 1.1 + bandSeam * 35)));
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(0, y, w, 1);
    }

    // Subtle organic wood flecks & vertical bamboo node streaks
    for (let i = 0; i < 480; i++) {
      const fx = rand() * w;
      const fy = rand() * h;
      const fw = 6 + rand() * 34;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(92, 54, 22, 0.14)' : 'rgba(245, 220, 175, 0.12)';
      ctx.fillRect(fx, fy, fw, 1 + rand() * 1.4);
    }

    // Vertical woven bamboo staple stitch at front seam (matches product photo)
    const stitchX = w * 0.5;
    ctx.strokeStyle = '#6f4720';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(stitchX, h * 0.56);
    ctx.lineTo(stitchX, h * 0.78);
    ctx.stroke();
    ctx.strokeStyle = '#e0b97e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(stitchX - 1.2, h * 0.57);
    ctx.lineTo(stitchX - 1.2, h * 0.77);
    ctx.stroke();
    bCtx.fillStyle = '#e6e6e6';
    bCtx.fillRect(stitchX - 2, h * 0.56, 4, h * 0.22);

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.anisotropy = aniso;
    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.ClampToEdgeWrapping;
    bumpMap.anisotropy = aniso;
    const roughnessMap = new THREE.CanvasTexture(r);
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
    roughnessMap.anisotropy = aniso;
    return { map, bumpMap, roughnessMap };
  };

  // 2. Woven criss-cross bamboo lid top
  const makeBambooLid = () => {
    const s = 512;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const b = document.createElement('canvas');
    b.width = s;
    b.height = s;
    const bCtx = b.getContext('2d')!;
    const r = document.createElement('canvas');
    r.width = s;
    r.height = s;
    const rCtx = r.getContext('2d')!;
    const rand = momosPrng(4099);

    ctx.fillStyle = '#6f4822';
    ctx.fillRect(0, 0, s, s);
    bCtx.fillStyle = '#303030';
    bCtx.fillRect(0, 0, s, s);
    rCtx.fillStyle = '#cccccc';
    rCtx.fillRect(0, 0, s, s);

    const step = 32;
    for (let gy = 0; gy < s / step; gy++) {
      for (let gx = 0; gx < s / step; gx++) {
        const horiz = (gx + gy) % 2 === 0;
        const x = gx * step;
        const y = gy * step;
        const shade = (rand() - 0.5) * 20;
        const cr = Math.min(255, Math.max(0, Math.round(198 + shade)));
        const cg = Math.min(255, Math.max(0, Math.round(150 + shade * 0.8)));
        const cb = Math.min(255, Math.max(0, Math.round(92 + shade * 0.5)));
        const g = horiz
          ? ctx.createLinearGradient(x, y, x, y + step)
          : ctx.createLinearGradient(x, y, x + step, y);
        g.addColorStop(0, `rgb(${Math.round(cr * 0.72)},${Math.round(cg * 0.72)},${Math.round(cb * 0.72)})`);
        g.addColorStop(0.5, `rgb(${cr},${cg},${cb})`);
        g.addColorStop(1, `rgb(${Math.round(cr * 0.68)},${Math.round(cg * 0.68)},${Math.round(cb * 0.68)})`);
        ctx.fillStyle = g;
        ctx.fillRect(x + 1, y + 1, step - 2, step - 2);

        bCtx.fillStyle = horiz ? '#c8c8c8' : '#a4a4a4';
        bCtx.fillRect(x + 2, y + 2, step - 4, step - 4);
        const rv = 158 + Math.round((rand() - 0.5) * 26);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x + 1, y + 1, step - 2, step - 2);
      }
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = aniso;
    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.anisotropy = aniso;
    const roughnessMap = new THREE.CanvasTexture(r);
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.anisotropy = aniso;
    return { map, bumpMap, roughnessMap };
  };

  // 3. Pale creamy steamed momo dough with pepper/herb speckles & pinched seam pleats normal map
  const makeMomoDough = () => {
    const s = 512;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const r = document.createElement('canvas');
    r.width = s;
    r.height = s;
    const rCtx = r.getContext('2d')!;
    const heights = new Float32Array(s * s);
    const rand = momosPrng(7741);

    const aImg = ctx.createImageData(s, s);
    const rImg = rCtx.createImageData(s, s);

    for (let y = 0; y < s; y++) {
      const v = y / s; // 0 bottom/belly -> 1 top seam crest
      for (let x = 0; x < s; x++) {
        const u = x / s; // 0 tip -> 1 plump tail along crescent
        const distToSeam = Math.abs(v - 0.5) * 2; // 0 at top ridge seam, 1 at belly
        const pleatBand = Math.exp(-Math.pow(distToSeam * 3.1, 2));
        const pleatWave = Math.sin(u * Math.PI * 2 * 9.0 + distToSeam * 1.4);
        const pleatH = pleatWave * pleatBand * 0.72;
        const seamRidge = Math.exp(-Math.pow(distToSeam * 11.0, 2)) * 0.55;
        const doughVar = Math.sin(u * 18 + Math.cos(v * 14) * 1.2) * 0.08 + (rand() - 0.5) * 0.06;
        heights[y * s + x] = pleatH + seamRidge + doughVar;

        // Warm creamy-beige steamed wrapper (#e4d3b5 belly, slight warm shadow lower, crisp cream ridge)
        const baseR = 230 - distToSeam * 14 + seamRidge * 18 + pleatWave * pleatBand * 7;
        const baseG = 212 - distToSeam * 16 + seamRidge * 14 + pleatWave * pleatBand * 5;
        const baseB = 179 - distToSeam * 20 + seamRidge * 9 + pleatWave * pleatBand * 4;
        const off = (y * s + x) * 4;
        aImg.data[off] = Math.max(0, Math.min(255, Math.round(baseR + (rand() - 0.5) * 8)));
        aImg.data[off + 1] = Math.max(0, Math.min(255, Math.round(baseG + (rand() - 0.5) * 7)));
        aImg.data[off + 2] = Math.max(0, Math.min(255, Math.round(baseB + (rand() - 0.5) * 6)));
        aImg.data[off + 3] = 255;

        // Light moist steam sheen: roughness 0.42–0.58 (glossy curves, slightly softer in pleat creases)
        const roughByte = Math.round((0.44 + (1 - Math.max(0, pleatWave)) * pleatBand * 0.14 + (rand() - 0.5) * 0.05) * 255);
        rImg.data[off] = roughByte;
        rImg.data[off + 1] = roughByte;
        rImg.data[off + 2] = roughByte;
        rImg.data[off + 3] = 255;
      }
    }
    ctx.putImageData(aImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    // Subtle dark cracked black-pepper & veg-herb flecks visible on/through the steamed wrapper (exact photo match!)
    for (let i = 0; i < 420; i++) {
      const px = rand() * s;
      const py = rand() * s;
      const pr = 0.7 + rand() * 1.9;
      ctx.fillStyle =
        rand() > 0.25
          ? `rgba(48, 36, 26, ${0.38 + rand() * 0.42})`
          : `rgba(74, 88, 44, ${0.32 + rand() * 0.30})`;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Build normal map from pleat height field
    const nData = new Uint8Array(s * s * 4);
    const sample = (xx: number, yy: number) => heights[(((yy % s) + s) % s) * s + (((xx % s) + s) % s)];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const dx = (sample(x - 1, y) - sample(x + 1, y)) * 4.5;
        const dy = (sample(x, y - 1) - sample(x, y + 1)) * 4.5;
        const dz = 1;
        const inv = 1 / Math.hypot(dx, dy, dz);
        const off = (y * s + x) * 4;
        nData[off] = Math.round((dx * inv * 0.5 + 0.5) * 255);
        nData[off + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
        nData[off + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
        nData[off + 3] = 255;
      }
    }
    const normalMap = new THREE.DataTexture(nData, s, s, THREE.RGBAFormat);
    normalMap.colorSpace = THREE.NoColorSpace;
    normalMap.wrapS = THREE.RepeatWrapping;
    normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.generateMipmaps = true;
    normalMap.minFilter = THREE.LinearMipmapLinearFilter;
    normalMap.magFilter = THREE.LinearFilter;
    normalMap.anisotropy = aniso;
    normalMap.needsUpdate = true;

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = aniso;
    const roughnessMap = new THREE.CanvasTexture(r);
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.anisotropy = aniso;
    return { map, normalMap, roughnessMap };
  };

  // 4. Crisp romaine lettuce leaf cutout with pale raised rib & veins
  const makeLettuce = () => {
    const s = 512;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const b = document.createElement('canvas');
    b.width = s;
    b.height = s;
    const bCtx = b.getContext('2d')!;
    ctx.clearRect(0, 0, s, s);
    bCtx.fillStyle = '#000000';
    bCtx.fillRect(0, 0, s, s);

    const traceLeaf = (target: CanvasRenderingContext2D) => {
      target.beginPath();
      target.moveTo(s * 0.5, s * 0.96);
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const y = s * (0.94 - t * 0.86);
        const w = Math.sin(Math.pow(t, 0.72) * Math.PI) * s * 0.36;
        const ruffle = Math.sin(t * 28.0) * 14 * Math.sin(t * Math.PI);
        target.lineTo(s * 0.5 + w + ruffle, y);
      }
      for (let i = 24; i >= 0; i--) {
        const t = i / 24;
        const y = s * (0.94 - t * 0.86);
        const w = Math.sin(Math.pow(t, 0.72) * Math.PI) * s * 0.36;
        const ruffle = Math.cos(t * 26.0) * 14 * Math.sin(t * Math.PI);
        target.lineTo(s * 0.5 - w - ruffle, y);
      }
      target.closePath();
    };

    traceLeaf(ctx);
    const lg = ctx.createLinearGradient(0, s, 0, 0);
    lg.addColorStop(0.0, '#9fc458');
    lg.addColorStop(0.28, '#6ca42c');
    lg.addColorStop(0.68, '#3f7f1e');
    lg.addColorStop(1.0, '#2d6215');
    ctx.fillStyle = lg;
    ctx.fill();

    traceLeaf(bCtx);
    bCtx.fillStyle = '#707070';
    bCtx.fill();

    // Subtle crinkled leaf mottle for realistic romaine variation
    const lRand = momosPrng(6123);
    ctx.save();
    traceLeaf(ctx);
    ctx.clip();
    for (let i = 0; i < 420; i++) {
      const mx = lRand() * s;
      const my = lRand() * s;
      const mr = 6 + lRand() * 20;
      ctx.fillStyle = lRand() > 0.45 ? 'rgba(138, 188, 62, 0.14)' : 'rgba(38, 82, 16, 0.16)';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Softened raised pale midrib & branching crinkly veins
    ctx.strokeStyle = 'rgba(196, 218, 126, 0.48)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.94);
    ctx.lineTo(s * 0.5, s * 0.18);
    ctx.stroke();

    bCtx.strokeStyle = '#d8d8d8';
    bCtx.lineWidth = 12;
    bCtx.beginPath();
    bCtx.moveTo(s * 0.5, s * 0.94);
    bCtx.lineTo(s * 0.5, s * 0.18);
    bCtx.stroke();

    ctx.lineWidth = 2.2;
    bCtx.lineWidth = 4;
    for (let i = 1; i <= 9; i++) {
      const y = s * (0.86 - i * 0.08);
      const span = Math.sin((i / 10) * Math.PI) * s * 0.28;
      ctx.strokeStyle = 'rgba(176, 206, 102, 0.28)';
      bCtx.strokeStyle = '#bcbcbc';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 0.5, y);
        ctx.quadraticCurveTo(s * 0.5 + dir * span * 0.55, y - 10, s * 0.5 + dir * span, y - 28);
        ctx.stroke();
        bCtx.beginPath();
        bCtx.moveTo(s * 0.5, y);
        bCtx.quadraticCurveTo(s * 0.5 + dir * span * 0.55, y - 10, s * 0.5 + dir * span, y - 28);
        bCtx.stroke();
      }
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = aniso;
    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.anisotropy = aniso;
    return { map, bumpMap };
  };

  // 5. Glossy dark-red chili-garlic chutney with chili flakes & seeds
  const makeChiliDip = () => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const b = document.createElement('canvas');
    b.width = s;
    b.height = s;
    const bCtx = b.getContext('2d')!;
    const r = document.createElement('canvas');
    r.width = s;
    r.height = s;
    const rCtx = r.getContext('2d')!;
    const rand = momosPrng(9153);

    ctx.fillStyle = '#7e1a0b';
    ctx.fillRect(0, 0, s, s);
    bCtx.fillStyle = '#787878';
    bCtx.fillRect(0, 0, s, s);
    rCtx.fillStyle = '#242424'; // ultra-glossy oil surface (~0.14 roughness)
    rCtx.fillRect(0, 0, s, s);

    for (let i = 0; i < 650; i++) {
      const px = rand() * s;
      const py = rand() * s;
      const rad = 1.5 + rand() * 5.2;
      const roll = rand();
      if (roll > 0.85) {
        ctx.fillStyle = 'rgba(218, 128, 62, 0.82)'; // chili seeds
      } else if (roll > 0.45) {
        ctx.fillStyle = 'rgba(176, 36, 16, 0.65)';
      } else {
        ctx.fillStyle = 'rgba(84, 14, 6, 0.72)';
      }
      ctx.beginPath();
      ctx.ellipse(px, py, rad, rad * 0.65, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = roll > 0.5 ? '#c0c0c0' : '#404040';
      bCtx.beginPath();
      bCtx.arc(px, py, rad * 0.65, 0, Math.PI * 2);
      bCtx.fill();
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = aniso;
    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.anisotropy = aniso;
    const roughnessMap = new THREE.CanvasTexture(r);
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.anisotropy = aniso;
    return { map, bumpMap, roughnessMap };
  };

  // 6. Pale bamboo chopsticks with crisp white-and-blue decorative handle band (lower-right photo match)
  const makeChopstick = () => {
    const w = 64;
    const h = 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const b = document.createElement('canvas');
    b.width = w;
    b.height = h;
    const bCtx = b.getContext('2d')!;
    const rand = momosPrng(3321);

    ctx.fillStyle = '#c49257';
    ctx.fillRect(0, 0, w, h);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);

    for (let x = 0; x < w; x++) {
      const grain = (rand() - 0.5) * 20;
      ctx.fillStyle = grain > 0 ? 'rgba(242,212,158,0.16)' : 'rgba(96,58,24,0.18)';
      ctx.fillRect(x, 0, 1, h);
      const bv = Math.round(128 + grain * 1.8);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, 0, 1, h);
    }

    // White & blue ceramic paint band near thick butt end (top in UV)
    ctx.fillStyle = '#edf1f5';
    ctx.fillRect(0, 0, w, h * 0.14);
    ctx.fillStyle = '#2d4e8a';
    ctx.fillRect(0, h * 0.04, w, h * 0.032);
    ctx.fillRect(0, h * 0.095, w, h * 0.018);

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = aniso;
    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.anisotropy = aniso;
    return { map, bumpMap };
  };

  // 7. Dark moody warm-brown textured slate/stone tabletop (exact photo backdrop mood)
  const makeSlate = () => {
    const s = 512;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    const b = document.createElement('canvas');
    b.width = s;
    b.height = s;
    const bCtx = b.getContext('2d')!;
    const r = document.createElement('canvas');
    r.width = s;
    r.height = s;
    const rCtx = r.getContext('2d')!;
    const rand = momosPrng(5507);

    ctx.fillStyle = '#332824';
    ctx.fillRect(0, 0, s, s);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, s, s);
    rCtx.fillStyle = '#b8b8b8';
    rCtx.fillRect(0, 0, s, s);

    for (let i = 0; i < 1400; i++) {
      const px = rand() * s;
      const py = rand() * s;
      const rad = 4 + rand() * 26;
      const lit = rand() > 0.48;
      const col = lit
        ? `rgba(82, 68, 60, ${0.035 + rand() * 0.055})`
        : `rgba(24, 18, 16, ${0.045 + rand() * 0.075})`;
      const bv = lit ? 148 : 108;
      const rv = lit ? 168 : 204;
      // Wrap blotches across tile borders for truly seamless repeating slate
      for (const ox of [-s, 0, s]) {
        for (const oy of [-s, 0, s]) {
          const cx = px + ox;
          const cy = py + oy;
          if (cx + rad < 0 || cx - rad > s || cy + rad < 0 || cy - rad > s) continue;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
          bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.10)`;
          bCtx.beginPath();
          bCtx.arc(cx, cy, rad * 0.85, 0, Math.PI * 2);
          bCtx.fill();
          rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.09)`;
          rCtx.beginPath();
          rCtx.arc(cx, cy, rad * 0.85, 0, Math.PI * 2);
          rCtx.fill();
        }
      }
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2);
    map.anisotropy = aniso;
    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2, 2);
    bumpMap.anisotropy = aniso;
    const roughnessMap = new THREE.CanvasTexture(r);
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(2, 2);
    roughnessMap.anisotropy = aniso;
    return { map, bumpMap, roughnessMap };
  };

  const bambooWall = makeBambooWall();
  const bambooLid = makeBambooLid();
  const momoDough = makeMomoDough();
  const lettuce = makeLettuce();
  const chiliDip = makeChiliDip();
  const chopstick = makeChopstick();
  const slate = makeSlate();

  return {
    bambooWall,
    bambooLid,
    momoDough,
    lettuce,
    chiliDip,
    chopstick,
    slate,
    dispose: () => {
      bambooWall.map.dispose();
      bambooWall.bumpMap.dispose();
      bambooWall.roughnessMap.dispose();
      bambooLid.map.dispose();
      bambooLid.bumpMap.dispose();
      bambooLid.roughnessMap.dispose();
      momoDough.map.dispose();
      momoDough.normalMap.dispose();
      momoDough.roughnessMap.dispose();
      lettuce.map.dispose();
      lettuce.bumpMap.dispose();
      chiliDip.map.dispose();
      chiliDip.bumpMap.dispose();
      chiliDip.roughnessMap.dispose();
      chopstick.map.dispose();
      chopstick.bumpMap.dispose();
      slate.map.dispose();
      slate.bumpMap.dispose();
      slate.roughnessMap.dispose();
    },
  };
}

