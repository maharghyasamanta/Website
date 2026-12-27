/**
 * 100% procedural Canvas textures for the Holo Skins system.
 * Zero external image files. Total GPU texture budget kept <= 3 x 1024^2 with mipmaps.
 */

import * as THREE from 'three';
import { SKIN_PALETTE } from './config';
import { createSeededRng } from './particles';

export interface SakuraTextureBundle {
  barkAlbedo: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  blossomAtlas: THREE.CanvasTexture;
  petalSprite: THREE.CanvasTexture;
  holoDetail: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for procedural skin texture');
  }
  return [c, ctx];
}

/**
 * Draw one airy, irregular, feathery flocked sakura tuft matching the client's
 * miniature bonsai reference photo:
 * - Asymmetric multi-lobe snow-white & whisper-pink cottony clouds (NOT round discs!)
 * - Crisp radiating micro-fibers & delicate barbed wisps breaking the silhouette
 * - Vivid angular coral-red / vermilion blossom chips (#F25E44 / #E0422B) nestled unevenly
 * - Optional faint dark twig line peeking through the center for unmistakable realism
 */
function drawFrostedBlossomTuft(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rng: () => number,
  coralDensity: number,
  withTwig: boolean,
  isWispyEdge = false
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Build 4-6 asymmetric sub-lobe centers so silhouette reads organic & cloud-like
  const lobeCount = isWispyEdge ? 5 : 6;
  const lobes: Array<{ x: number; y: number; r: number }> = [
    { x: 0, y: 0, r: radius * (isWispyEdge ? 0.34 : 0.42) },
  ];
  for (let i = 0; i < lobeCount; i++) {
    const a = (i / lobeCount) * Math.PI * 2 + (rng() - 0.5) * 0.55;
    const dist = radius * (isWispyEdge ? 0.24 + rng() * 0.26 : 0.22 + rng() * 0.24);
    lobes.push({
      x: Math.cos(a) * dist,
      y: Math.sin(a) * dist,
      r: radius * (isWispyEdge ? 0.2 + rng() * 0.14 : 0.24 + rng() * 0.16),
    });
  }

  // Optional delicate dark bonsai twig peeking faintly beneath the snow-pink fluff
  if (withTwig) {
    ctx.save();
    ctx.strokeStyle = 'rgba(66, 46, 36, 0.88)';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2.6, radius * 0.022);
    const a0 = rng() * Math.PI * 2;
    const x1 = Math.cos(a0) * radius * 0.58;
    const y1 = Math.sin(a0) * radius * 0.58;
    const x2 = -Math.cos(a0) * radius * 0.22;
    const y2 = -Math.sin(a0) * radius * 0.22;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) * 0.45 + 14, (y1 + y2) * 0.45 - 10, x2, y2);
    ctx.stroke();
    // Side fork
    ctx.lineWidth = Math.max(1.8, radius * 0.013);
    ctx.beginPath();
    ctx.moveTo(x1 * 0.3, y1 * 0.3);
    ctx.lineTo(x1 * 0.3 + Math.cos(a0 + 1.05) * radius * 0.34, y1 * 0.3 + Math.sin(a0 + 1.05) * radius * 0.34);
    ctx.stroke();
    ctx.restore();
  }

  // Airy snow-white & whisper-blush cloudy under-floccules clustered on sub-lobes
  const puffCount = isWispyEdge ? 46 : 64;
  for (let i = 0; i < puffCount; i++) {
    const lobe = lobes[Math.floor(rng() * lobes.length)];
    const a = rng() * Math.PI * 2;
    const d = Math.pow(rng(), 0.78) * lobe.r * 0.95;
    const px = lobe.x + Math.cos(a) * d;
    const py = lobe.y + Math.sin(a) * d;
    const r = radius * (isWispyEdge ? 0.065 + rng() * 0.095 : 0.075 + rng() * 0.115);
    const tone = rng();
    const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
    if (tone < 0.58) {
      // Pure luminous snowy sakura white!
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      grad.addColorStop(0.55, 'rgba(255, 245, 249, 0.84)');
      grad.addColorStop(1, 'rgba(252, 228, 238, 0)');
    } else if (tone < 0.84) {
      // Delicate whisper-pink sakura petal blush
      grad.addColorStop(0, 'rgba(252, 224, 236, 0.96)');
      grad.addColorStop(0.6, 'rgba(246, 194, 214, 0.78)');
      grad.addColorStop(1, 'rgba(242, 174, 198, 0)');
    } else {
      // Soft rose interior depth pocket (keeps cloud volume sculptural on light & dark!)
      grad.addColorStop(0, 'rgba(238, 172, 196, 0.92)');
      grad.addColorStop(1, 'rgba(232, 158, 186, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Abundant crisp feathered flocking filaments radiating outward from each sub-lobe
  ctx.lineCap = 'round';
  const fiberCount = isWispyEdge ? 260 : 220;
  for (let i = 0; i < fiberCount; i++) {
    const lobe = lobes[Math.floor(rng() * lobes.length)];
    const a = rng() * Math.PI * 2;
    const startR = rng() * lobe.r * 0.72;
    const len = radius * (isWispyEdge ? 0.11 + rng() * 0.32 : 0.08 + rng() * 0.25);
    const sx = lobe.x + Math.cos(a) * startR;
    const sy = lobe.y + Math.sin(a) * startR;
    const jitter = (rng() - 0.5) * 0.42;
    const ex = sx + Math.cos(a + jitter) * len;
    const ey = sy + Math.sin(a + jitter) * len;
    // Clamp safely inside quadrant margin
    const maxD = radius * 0.96;
    const ed = Math.hypot(ex, ey);
    const fx = ed > maxD ? (ex / ed) * maxD : ex;
    const fy = ed > maxD ? (ey / ed) * maxD : ey;

    ctx.strokeStyle =
      rng() < 0.62
        ? `rgba(255, 255, 255, ${0.7 + rng() * 0.3})`
        : `rgba(248, 206, 222, ${0.65 + rng() * 0.32})`;
    ctx.lineWidth = Math.max(1.0, radius * (0.009 + rng() * 0.015));
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(fx, fy);
    ctx.stroke();

    // Barbed feathery side-fluff ticks for unmistakable flocked-bonsai edge texture
    if (rng() < 0.55) {
      const midX = sx + (fx - sx) * (0.4 + rng() * 0.35);
      const midY = sy + (fy - sy) * (0.4 + rng() * 0.35);
      const sideA = a + jitter + (rng() < 0.5 ? 0.85 : -0.85);
      const tickL = Math.min(len * (0.28 + rng() * 0.28), radius * 0.14);
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.lineTo(midX + Math.cos(sideA) * tickL, midY + Math.sin(sideA) * tickL);
      ctx.stroke();
    }
  }

  // Delicate clustered 5-petal mini sakura blooms nestled among the white fuzz
  const floretCount = isWispyEdge ? 10 : 14;
  for (let i = 0; i < floretCount; i++) {
    const lobe = lobes[Math.floor(rng() * lobes.length)];
    const a = rng() * Math.PI * 2;
    const d = rng() * lobe.r * 0.72;
    const fx = lobe.x + Math.cos(a) * d;
    const fy = lobe.y + Math.sin(a) * d;
    const fr = radius * (0.048 + rng() * 0.048);
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(rng() * Math.PI * 2);
    for (let p = 0; p < 5; p++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.fillStyle =
        rng() < 0.58 ? 'rgba(255, 255, 255, 0.96)' : 'rgba(250, 214, 228, 0.94)';
      ctx.beginPath();
      ctx.ellipse(fr * 0.62, 0, fr * 0.54, fr * 0.33, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rng() < 0.45 ? '#F05032' : '#F6BCCF';
    ctx.beginPath();
    ctx.arc(0, 0, fr * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Signature crisp coral-red / vermilion blossom flecks (#F05032 / #DC351E / #FF6E50)
  // Painted clearly ON TOP in organic sparse clusters so they pop vibrantly like the photo!
  const fleckClusters = Math.max(3, Math.round(9 * coralDensity));
  for (let cl = 0; cl < fleckClusters; cl++) {
    const lobe = lobes[Math.floor(rng() * lobes.length)];
    const ca = rng() * Math.PI * 2;
    const cd = rng() * lobe.r * 0.80;
    const clX = lobe.x + Math.cos(ca) * cd;
    const clY = lobe.y + Math.sin(ca) * cd;
    const chipsInCluster = 2 + Math.floor(rng() * 3);
    for (let k = 0; k < chipsInCluster; k++) {
      const fx = clX + (rng() - 0.5) * radius * 0.11;
      const fy = clY + (rng() - 0.5) * radius * 0.11;
      const fw = radius * (0.032 + rng() * 0.058);
      const fh = fw * (0.50 + rng() * 0.48);
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(rng() * Math.PI);
      const colRoll = rng();
      ctx.fillStyle =
        colRoll < 0.46
          ? '#F05032'
          : colRoll < 0.80
            ? '#DC351E'
            : '#FF7052';
      ctx.globalAlpha = 0.94 + rng() * 0.06;
      ctx.beginPath();
      ctx.moveTo(-fw, -fh * 0.2);
      ctx.lineTo(-fw * 0.25, -fh);
      ctx.lineTo(fw * 0.65, -fh * 0.55);
      ctx.lineTo(fw, fh * 0.25);
      ctx.lineTo(fw * 0.15, fh);
      ctx.lineTo(-fw * 0.55, fh * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Crisp bright snowy crystalline tips around the wispy perimeter
  for (let i = 0; i < 72; i++) {
    const lobe = lobes[Math.floor(rng() * lobes.length)];
    const a = rng() * Math.PI * 2;
    const d = lobe.r * (0.45 + rng() * 0.65);
    const px = lobe.x + Math.cos(a) * d;
    const py = lobe.y + Math.sin(a) * d;
    if (Math.hypot(px, py) > radius * 0.94) continue;
    const rr = Math.max(1.2, radius * (0.008 + rng() * 0.015));
    ctx.fillStyle = rng() < 0.78 ? 'rgba(255,255,255,0.95)' : 'rgba(250,214,226,0.88)';
    ctx.beginPath();
    ctx.arc(px, py, rr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function createSakuraTextureBundle(seed = 20260405): SakuraTextureBundle {
  const rng = createSeededRng(seed);

  // 1. Packed Bark (top half: y=0..255 -> UV v=0.5..1.0) + Gritty Stone/Soil
  //    (bottom half: y=256..511 -> UV v=0.0..0.5) albedo & bump maps (512x512).
  //    Bright neutral value range lets vertex colors modulate faithfully!
  const [barkC, barkCtx] = makeCanvas(512, 512);
  const [bumpC, bumpCtx] = makeCanvas(512, 512);
  barkCtx.fillStyle = '#c4b8ae';
  barkCtx.fillRect(0, 0, 512, 256);
  bumpCtx.fillStyle = '#7f7f7f';
  bumpCtx.fillRect(0, 0, 512, 256);

  // Top half: Deeply fluted, fibrous gnarled bonsai bark grain (vertical striations)
  for (let i = 0; i < 820; i++) {
    const x = rng() * 512;
    const y = rng() * 252;
    const w = 1.4 + rng() * 5.2;
    const h = 16 + rng() * 68;
    const bright = rng() < 0.45;
    barkCtx.fillStyle = bright
      ? `rgba(246, 232, 220, ${0.22 + rng() * 0.36})`
      : `rgba(88, 70, 58, ${0.26 + rng() * 0.36})`;
    barkCtx.fillRect(x, y, w, Math.min(h, 256 - y));

    bumpCtx.fillStyle = bright
      ? `rgba(235, 235, 235, ${0.28 + rng() * 0.38})`
      : `rgba(22, 22, 22, ${0.28 + rng() * 0.38})`;
    bumpCtx.fillRect(x, y, w, Math.min(h, 256 - y));
  }

  // Authentic horizontal cherry bark lenticels + tiny stray pink-white blossom dust specks
  for (let i = 0; i < 120; i++) {
    const x = rng() * 512;
    const y = rng() * 246;
    const len = 8 + rng() * 22;
    barkCtx.strokeStyle = `rgba(255, 238, 226, ${0.24 + rng() * 0.30})`;
    barkCtx.lineWidth = 1.0 + rng() * 1.4;
    barkCtx.beginPath();
    barkCtx.moveTo(x, y);
    barkCtx.lineTo(x + len, y + (rng() - 0.5) * 2.2);
    barkCtx.stroke();
  }
  for (let i = 0; i < 55; i++) {
    const x = rng() * 512;
    const y = rng() * 248;
    barkCtx.fillStyle = rng() < 0.65 ? 'rgba(255, 240, 245, 0.55)' : 'rgba(182, 200, 128, 0.38)';
    barkCtx.fillRect(x, y, 1.5 + rng() * 2.5, 1.5 + rng() * 2.5);
  }

  // Bottom half: Crisp granular dark-stone / mineral soil stipple for the rocky base disc!
  barkCtx.fillStyle = '#b4a9a0';
  barkCtx.fillRect(0, 256, 512, 256);
  bumpCtx.fillStyle = '#7b7b7b';
  bumpCtx.fillRect(0, 256, 512, 256);

  for (let i = 0; i < 3600; i++) {
    const x = rng() * 512;
    const y = 258 + rng() * 252;
    const r = 0.8 + rng() * 3.4;
    const roll = rng();
    if (roll < 0.42) {
      barkCtx.fillStyle = `rgba(242, 234, 226, ${0.18 + rng() * 0.32})`;
      bumpCtx.fillStyle = `rgba(225, 225, 225, ${0.28 + rng() * 0.36})`;
    } else if (roll < 0.86) {
      barkCtx.fillStyle = `rgba(74, 62, 54, ${0.22 + rng() * 0.36})`;
      bumpCtx.fillStyle = `rgba(30, 30, 30, ${0.28 + rng() * 0.38})`;
    } else {
      // Subtle mineral pebble fleck
      barkCtx.fillStyle = `rgba(176, 168, 152, ${0.24 + rng() * 0.28})`;
      bumpCtx.fillStyle = `rgba(248, 248, 248, ${0.35 + rng() * 0.35})`;
    }
    barkCtx.beginPath();
    barkCtx.arc(x, y, r, 0, Math.PI * 2);
    barkCtx.fill();
    bumpCtx.beginPath();
    bumpCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    bumpCtx.fill();
  }

  // 2. Frosted blossom cluster atlas (1024x1024, 2x2 unique asymmetric tufts)
  const [atlasC, atlasCtx] = makeCanvas(1024, 1024);
  atlasCtx.clearRect(0, 0, 1024, 1024);
  // Q0 (top-left in canvas -> UV bottom-left): balanced snow-pink + coral + delicate twig
  drawFrostedBlossomTuft(atlasCtx, 256, 256, 236, rng, 1.0, true, false);
  // Q1: airy pure snow-white & whisper blush, sparse coral sparks
  drawFrostedBlossomTuft(atlasCtx, 768, 256, 234, rng, 0.5, false, false);
  // Q2: richer vermilion coral accents + inner dark twig fork
  drawFrostedBlossomTuft(atlasCtx, 256, 768, 236, rng, 1.35, true, false);
  // Q3: ultra-feathery wispy edge cluster for jagged cloud silhouettes
  drawFrostedBlossomTuft(atlasCtx, 768, 768, 238, rng, 0.85, false, true);

  // 3. Detailed 2x2 falling sakura petal & mini-blossom atlas (512x512)
  //    Remember CanvasTexture flipY = true:
  //    - UV v in [0.5, 1.0] maps to canvas top half (y=0..256)
  //    - UV v in [0.0, 0.5] maps to canvas bottom half (y=256..512)
  const [petalC, petalCtx] = makeCanvas(512, 512);
  petalCtx.clearRect(0, 0, 512, 512);

  const drawSingleSakuraPetal = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    palette: { tip: string; mid: string; base: string; vein: string; rim: string },
    widthFactor: number,
    curlTwist: number
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(curlTwist);
    ctx.scale(scale * widthFactor, scale);

    // Classic notched obovate cherry blossom silhouette
    const traceOutline = () => {
      ctx.beginPath();
      ctx.moveTo(0, 96);
      ctx.bezierCurveTo(-34, 82, -78, 34, -82, -26);
      ctx.bezierCurveTo(-84, -68, -60, -98, -28, -98);
      ctx.quadraticCurveTo(-11, -98, 0, -68); // crisp signature sakura notch!
      ctx.quadraticCurveTo(11, -98, 28, -98);
      ctx.bezierCurveTo(60, -98, 84, -68, 82, -26);
      ctx.bezierCurveTo(78, 34, 34, 82, 0, 96);
      ctx.closePath();
    };

    // Base translucent gradient from coral-rose stem claw -> blush mid -> snowy tip
    const grad = ctx.createLinearGradient(0, -102, 0, 98);
    grad.addColorStop(0.0, palette.tip);
    grad.addColorStop(0.52, palette.mid);
    grad.addColorStop(0.86, palette.base);
    grad.addColorStop(1.0, palette.vein);
    ctx.fillStyle = grad;
    traceOutline();
    ctx.fill();

    // Soft backlit gossamer inner rim highlight
    ctx.save();
    traceOutline();
    ctx.clip();

    // Delicate radiating silk veins fanning from stem base
    ctx.strokeStyle = palette.vein;
    ctx.lineCap = 'round';
    for (let v = -4; v <= 4; v++) {
      const spread = v * 15;
      ctx.globalAlpha = v === 0 ? 0.34 : 0.16 + (1 - Math.abs(v) / 5) * 0.12;
      ctx.lineWidth = v === 0 ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.moveTo(0, 92);
      ctx.quadraticCurveTo(spread * 0.72, 10, spread * 1.12, -88 + Math.abs(v) * 6);
      ctx.stroke();
    }

    // Subtle curled center crease shadow & sunlit left lobe sheen
    ctx.globalAlpha = 0.24;
    const sheen = ctx.createLinearGradient(-76, -30, 56, 40);
    sheen.addColorStop(0.0, '#FFFFFF');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.62, 'rgba(220,130,158,0.28)');
    sheen.addColorStop(1.0, 'rgba(255,255,255,0.18)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-100, -110, 200, 220);

    // Warm rose-coral basal claw blush
    ctx.globalAlpha = 0.78;
    const cg = ctx.createRadialGradient(0, 82, 2, 0, 74, 48);
    cg.addColorStop(0.0, palette.base);
    cg.addColorStop(0.55, 'rgba(244, 152, 168, 0.35)');
    cg.addColorStop(1.0, 'rgba(244, 182, 200, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 74, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp luminous outer petal edge highlight (prevents muddy edges against dark blue can)
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.72;
    traceOutline();
    ctx.stroke();

    ctx.restore();
  };

  // Q0 (canvas bottom-left -> UV offset 0, 0): Classic snow-white & coral-blush notched petal
  drawSingleSakuraPetal(
    petalCtx,
    128,
    384,
    1.04,
    {
      tip: '#FFFFFF',
      mid: '#FFF0F5',
      base: '#F6BACB',
      vein: '#E8737A',
      rim: 'rgba(255, 255, 255, 0.95)',
    },
    1.0,
    -0.06
  );

  // Q1 (canvas bottom-right -> UV offset 0.5, 0): Graceful slender deep-blush sakura petal
  drawSingleSakuraPetal(
    petalCtx,
    384,
    384,
    1.02,
    {
      tip: '#FFF5F8',
      mid: '#F8CAD8',
      base: '#F091A6',
      vein: '#DA4E5D',
      rim: 'rgba(255, 240, 246, 0.9)',
    },
    0.84,
    0.14
  );

  // Q2 (canvas top-left -> UV offset 0, 0.5): Airy ivory-white curled outer petal
  drawSingleSakuraPetal(
    petalCtx,
    128,
    128,
    1.02,
    {
      tip: '#FFFFFF',
      mid: '#FFFAFC',
      base: '#FBDCE6',
      vein: '#E48D96',
      rim: 'rgba(255, 255, 255, 0.98)',
    },
    1.1,
    0.08
  );

  // Q3 (canvas top-right -> UV offset 0.5, 0.5): Whole delicate 5-petal mini cherry blossom floret!
  petalCtx.save();
  petalCtx.translate(384, 128);
  for (let p = 0; p < 5; p++) {
    petalCtx.save();
    petalCtx.rotate((p * Math.PI * 2) / 5 - 0.18);
    drawSingleSakuraPetal(
      petalCtx,
      0,
      -52,
      0.56,
      {
        tip: '#FFFFFF',
        mid: p % 2 === 0 ? '#FFF2F6' : '#FBE2EB',
        base: '#F29EB2',
        vein: '#DC5362',
        rim: 'rgba(255, 255, 255, 0.92)',
      },
      0.98,
      0
    );
    petalCtx.restore();
  }
  // Coral-crimson blossom center + delicate radiating golden-pink stamens
  const centerGrad = petalCtx.createRadialGradient(0, 0, 2, 0, 0, 24);
  centerGrad.addColorStop(0, '#D93B48');
  centerGrad.addColorStop(0.55, '#F07167');
  centerGrad.addColorStop(1, 'rgba(244, 182, 200, 0)');
  petalCtx.fillStyle = centerGrad;
  petalCtx.beginPath();
  petalCtx.arc(0, 0, 24, 0, Math.PI * 2);
  petalCtx.fill();

  for (let s = 0; s < 12; s++) {
    const a = (s / 12) * Math.PI * 2 + 0.15;
    const len = 18 + (s % 3) * 5;
    const sx = Math.cos(a) * len;
    const sy = Math.sin(a) * len;
    petalCtx.strokeStyle = 'rgba(255, 232, 236, 0.85)';
    petalCtx.lineWidth = 1.6;
    petalCtx.beginPath();
    petalCtx.moveTo(0, 0);
    petalCtx.lineTo(sx, sy);
    petalCtx.stroke();
    petalCtx.fillStyle = s % 2 === 0 ? '#FFD97D' : '#F25C54';
    petalCtx.beginPath();
    petalCtx.arc(sx, sy, 2.8, 0, Math.PI * 2);
    petalCtx.fill();
  }
  petalCtx.restore();

  // 4. Holo detail texture (512x512): sparkle noise + delicate cherry-blossom band line art
  const [holoC, holoCtx] = makeCanvas(512, 512);
  holoCtx.fillStyle = '#08080c';
  holoCtx.fillRect(0, 0, 512, 512);
  // Subtle micro-sparkle dots packed in R channel
  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(rng() * 512);
    const y = Math.floor(rng() * 512);
    const v = Math.floor(140 + rng() * 115);
    const sz = rng() < 0.14 ? 2 : 1;
    holoCtx.fillStyle = `rgb(${v}, ${Math.floor(rng() * 255)}, ${Math.floor(rng() * 255)})`;
    holoCtx.fillRect(x, y, sz, sz);
  }
  // Delicate repeating diagonal sakura wave line work in G channel
  holoCtx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  holoCtx.lineWidth = 2;
  for (let row = 0; row < 4; row++) {
    const yBase = 64 + row * 128;
    holoCtx.beginPath();
    for (let x = 0; x <= 512; x += 8) {
      const y = yBase + Math.sin((x / 512) * Math.PI * 4 + row) * 20;
      if (x === 0) holoCtx.moveTo(x, y);
      else holoCtx.lineTo(x, y);
    }
    holoCtx.stroke();
  }

  const barkAlbedo = finalizeTexture(barkC, true, 1, 1);
  barkAlbedo.wrapS = THREE.RepeatWrapping;
  barkAlbedo.wrapT = THREE.ClampToEdgeWrapping;
  const barkBump = finalizeTexture(bumpC, false, 1, 1);
  barkBump.wrapS = THREE.RepeatWrapping;
  barkBump.wrapT = THREE.ClampToEdgeWrapping;
  const blossomAtlas = finalizeTexture(atlasC, true, 1, 1);
  const petalSprite = finalizeTexture(petalC, true, 1, 1);
  const holoDetail = finalizeTexture(holoC, false, 3, 1);

  return {
    barkAlbedo,
    barkBump,
    blossomAtlas,
    petalSprite,
    holoDetail,
    dispose() {
      barkAlbedo.dispose();
      barkBump.dispose();
      blossomAtlas.dispose();
      petalSprite.dispose();
      holoDetail.dispose();
    },
  };
}
