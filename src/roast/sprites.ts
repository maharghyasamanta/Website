/**
 * Pre-rendered photorealistic procedural dark-roast Arabica coffee bean sprites
 * (8 distinct silhouettes & angles x 3 depth layers):
 * - 4 front-creased faces with varied roast levels (espresso, French mahogany,
 *   walnut-chestnut, burnt sienna), tight crinkled S-split, broken golden-tan
 *   chaff/silverskin inside the cleft, organic pinched tips, and domain-warped
 *   roast pores + glossy oil highlights.
 * - 2 three-quarter angled beans (crease shifted asymmetrically toward the rim).
 * - 2 smooth rounded dorsal backs (no crease, plump glossy dome).
 * Soft drop shadow fades strictly to zero inside canvas bounds (no box clipping).
 */

export const BEAN_SPRITE_PAD = 1.34;

type BeanPose = 'front' | 'quarter' | 'back';

interface BeanVariantProfile {
  pose: BeanPose;
  /** Lit shoulder albedo (rich warm roasted chestnut / sienna / mahogany) */
  litRgb: readonly [number, number, number];
  /** Midtone body albedo */
  midRgb: readonly [number, number, number];
  /** Deep shadowed curve / rim albedo */
  darkRgb: readonly [number, number, number];
  /** Silverskin / chaff filament peeking out inside the split */
  chaffRgb: readonly [number, number, number];
  curveAmp: number;
  skew: number;
  creaseShift: number;
  widthScale: number;
  seed: number;
  oilGloss: number;
  /** Higher = tighter glossy studio reflection */
  specPower: number;
}

const BEAN_VARIANTS: readonly BeanVariantProfile[] = [
  // 0: Front — rich French mahogany roast
  {
    pose: 'front',
    litRgb: [134, 66, 28],
    midRgb: [68, 30, 12],
    darkRgb: [22, 9, 4],
    chaffRgb: [194, 146, 86],
    curveAmp: 0.088,
    skew: 0.16,
    creaseShift: 0.0,
    widthScale: 0.96,
    seed: 11.3,
    oilGloss: 1.05,
    specPower: 42,
  },
  // 1: Front — dark espresso obsidian roast (oily sheen)
  {
    pose: 'front',
    litRgb: [96, 44, 18],
    midRgb: [46, 19, 8],
    darkRgb: [14, 5, 2],
    chaffRgb: [168, 118, 66],
    curveAmp: -0.076,
    skew: -0.22,
    creaseShift: 0.02,
    widthScale: 0.92,
    seed: 27.9,
    oilGloss: 1.28,
    specPower: 52,
  },
  // 2: Front — warm walnut-copper roast (golden chaff visible)
  {
    pose: 'front',
    litRgb: [152, 78, 32],
    midRgb: [82, 37, 15],
    darkRgb: [26, 11, 5],
    chaffRgb: [216, 170, 102],
    curveAmp: 0.095,
    skew: -0.11,
    creaseShift: -0.02,
    widthScale: 1.0,
    seed: 43.7,
    oilGloss: 0.88,
    specPower: 34,
  },
  // 3: Front — deep burnt-chocolate roast (tight pinched seam)
  {
    pose: 'front',
    litRgb: [116, 53, 21],
    midRgb: [58, 24, 10],
    darkRgb: [18, 7, 3],
    chaffRgb: [186, 134, 76],
    curveAmp: -0.084,
    skew: 0.29,
    creaseShift: 0.01,
    widthScale: 0.94,
    seed: 59.1,
    oilGloss: 1.14,
    specPower: 46,
  },
  // 4: 3/4 angled — crease shifted left, plump glossy right lobe
  {
    pose: 'quarter',
    litRgb: [140, 70, 29],
    midRgb: [72, 32, 13],
    darkRgb: [21, 8, 3],
    chaffRgb: [204, 154, 92],
    curveAmp: 0.068,
    skew: 0.14,
    creaseShift: -0.34,
    widthScale: 0.86,
    seed: 73.4,
    oilGloss: 1.12,
    specPower: 48,
  },
  // 5: 3/4 angled — dark espresso, crease shifted right
  {
    pose: 'quarter',
    litRgb: [106, 48, 20],
    midRgb: [50, 21, 9],
    darkRgb: [15, 6, 3],
    chaffRgb: [176, 126, 72],
    curveAmp: -0.064,
    skew: -0.18,
    creaseShift: 0.36,
    widthScale: 0.84,
    seed: 89.2,
    oilGloss: 1.24,
    specPower: 54,
  },
  // 6: Smooth rounded dorsal back — rich roasted chestnut
  {
    pose: 'back',
    litRgb: [146, 74, 30],
    midRgb: [76, 34, 14],
    darkRgb: [23, 9, 4],
    chaffRgb: [190, 140, 82],
    curveAmp: 0.0,
    skew: 0.19,
    creaseShift: 0.0,
    widthScale: 0.93,
    seed: 103.8,
    oilGloss: 1.18,
    specPower: 50,
  },
  // 7: Smooth rounded dorsal back — velvet dark espresso
  {
    pose: 'back',
    litRgb: [98, 44, 18],
    midRgb: [46, 19, 8],
    darkRgb: [14, 5, 2],
    chaffRgb: [160, 112, 62],
    curveAmp: 0.0,
    skew: -0.21,
    creaseShift: 0.0,
    widthScale: 0.9,
    seed: 127.5,
    oilGloss: 1.32,
    specPower: 58,
  },
];

let cachedSpriteSheet: HTMLCanvasElement[][] | null = null;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash2(ix: number, iy: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, seed: number): number {
  return (
    valueNoise2D(x, y, seed) * 0.52 +
    valueNoise2D(x * 2.07 + 3.7, y * 2.07 - 1.9, seed + 7.3) * 0.28 +
    valueNoise2D(x * 4.31 - 2.1, y * 4.31 + 5.4, seed + 19.1) * 0.14 +
    valueNoise2D(x * 8.7 + 1.1, y * 8.7 - 3.3, seed + 31.7) * 0.06
  );
}

interface SampleHeightOut {
  insideDist: number;
  height: number;
  creaseDist: number;
  signedCrease: number;
  splitMask: number;
  chaffMask: number;
  microNoise: number;
  poreNoise: number;
  wrinkle: number;
  lipRough: number;
}

function evaluateBeanSurface(
  u: number,
  v: number,
  pal: BeanVariantProfile
): SampleHeightOut {
  // Asymmetric kidney/oval bend so adjacent beans never read like identical eggs
  const kidneyBend = 0.055 * Math.sin(v * Math.PI * 0.92 + pal.skew) + 0.018 * (v * v - 0.35) * Math.sign(pal.skew || 1);
  const uw = (u - kidneyBend) / pal.widthScale;

  // Natural gentle taper at top & bottom poles (slightly pointed like real Arabica)
  const polePinch = 1.0 - 0.16 * Math.pow(Math.abs(v), 2.35);
  const edgeWave = (valueNoise2D(uw * 2.1 + 5.1, v * 2.2 + 2.8, pal.seed) - 0.5) * 0.06;

  // Crinkled, organic S-split path (domain-warped with low + mid fBM, never a smooth sine)
  const warpLow = (valueNoise2D(v * 3.1 + 4.0, pal.seed * 0.4, pal.seed + 3.3) - 0.5) * 0.058;
  const warpFine = (valueNoise2D(v * 9.8 - 1.7, pal.seed * 0.7, pal.seed + 17.5) - 0.5) * 0.022;
  const sCurveU =
    pal.creaseShift +
    pal.curveAmp * Math.sin(v * Math.PI * 0.95 + pal.skew * 0.8) +
    warpLow +
    warpFine;

  const dSigned = uw - sCurveU;
  const dAbs = Math.abs(dSigned);

  // Subtle pole notch only on creased views where the split terminates
  const hasCrease = pal.pose !== 'back';
  const tipNotch = hasCrease
    ? 0.055 * Math.exp(-dSigned * dSigned * 28) * smoothstep(0.72, 1.0, Math.abs(v))
    : 0;
  const widthHalf = Math.max(0.32, polePinch - tipNotch + edgeWave);

  const r2 = (uw / widthHalf) * (uw / widthHalf) + v * v;
  const insideDist = Math.sqrt(Math.max(0, r2));

  if (insideDist >= 1.05) {
    return {
      insideDist,
      height: 0,
      creaseDist: dAbs,
      signedCrease: dSigned,
      splitMask: 0,
      chaffMask: 0,
      microNoise: 0.5,
      poreNoise: 0.5,
      wrinkle: 0,
      lipRough: 0,
    };
  }

  // Plump asymmetric dome profile
  const baseDome = Math.pow(Math.max(0, 1.0 - clamp(r2, 0, 1)), 0.54);
  const asymmetricBoost =
    pal.pose === 'quarter'
      ? clamp((uw - pal.creaseShift) * 0.24, -0.06, 0.14)
      : 0.025 * Math.sin(uw * 2.2 + pal.skew);

  // Domain-warped organic cellular texture & radial roast shrinkage wrinkles
  const wx = uw * 3.8 + 4.3;
  const wy = v * 4.4 + 2.7;
  const dWarp = fbm2D(wx, wy, pal.seed + 2.1);
  const micro = fbm2D(wx + dWarp * 1.4, wy + dWarp * 1.1, pal.seed + 9.4);
  const poreNoise = valueNoise2D(uw * 15.0 + dWarp * 2.4, v * 16.5 - dWarp * 1.8, pal.seed + 23.7);
  const tinyPit = valueNoise2D(uw * 31.0 - 1.3, v * 33.0 + 4.2, pal.seed + 41.9);

  // Creased bean anatomy: tight crinkled split, uneven shoulders, subtle radiating folds
  let splitMask = 0;
  let chaffMask = 0;
  let canyon = 0;
  let shoulders = 0;
  let wrinkle = (micro - 0.5) * 0.044;
  let lipRough = 0;

  if (hasCrease) {
    // Variable slit width along length — pinches near tips and opens slightly in center
    const slitWidthNoise = valueNoise2D(v * 6.5 + 1.2, pal.seed, pal.seed + 14.3);
    const tipPinch = 1.0 - smoothstep(0.62, 0.96, Math.abs(v));
    const slitHalfW = 0.022 + slitWidthNoise * 0.024 * (0.45 + 0.55 * tipPinch);

    // Jagged inner edge displacement so the split never reads as a painted stripe
    const edgeJagged = (valueNoise2D(v * 18.0 + 3.1, uw * 6.0, pal.seed + 37.2) - 0.5) * 0.024;
    const effDist = Math.max(0, dAbs + edgeJagged);

    // Tight inner crack (dark crevice) + gentle beveled shoulders
    splitMask = (1.0 - smoothstep(slitHalfW * 0.45, slitHalfW * 1.95, effDist)) * (0.35 + 0.65 * tipPinch);
    lipRough = Math.exp(-Math.pow((effDist - slitHalfW * 2.1) / 0.065, 2));

    // Broken warm papery chaff / silverskin trapped inside the cleft
    const chaffBreak = smoothstep(0.28, 0.72, valueNoise2D(v * 13.5 + 2.0, pal.seed * 0.9, pal.seed + 51.4));
    const chaffOffset = dSigned - (slitWidthNoise - 0.5) * 0.014;
    chaffMask =
      (1.0 - smoothstep(0.002, slitHalfW * 0.92, Math.abs(chaffOffset))) *
      chaffBreak *
      (0.22 + 0.78 * tipPinch) *
      (1.0 - smoothstep(0.72, 0.95, Math.abs(v)));

    // Height profile: deep narrow pinch + rounded puffy lips on both sides
    canyon = -0.34 * Math.exp(-(effDist * effDist) / Math.max(0.0005, slitHalfW * slitHalfW * 2.1));
    shoulders =
      0.115 *
      Math.exp(-Math.pow((effDist - 0.135) / 0.11, 2)) *
      (1.0 - 0.28 * v * v);

    // Organic irregular wrinkles radiating perpendicularly from the crease lips
    const radAngle = v * 11.0 + micro * 5.2 + dWarp * 3.1;
    const radFold = Math.sin(radAngle) * Math.exp(-effDist * 4.4) * (0.5 + 0.5 * lipRough);
    wrinkle += radFold * 0.032 + (tinyPit - 0.5) * 0.016;
  } else {
    // Smooth rounded dorsal back: subtle longitudinal roast sheen & soft natural dimples
    const dorsalWave = (fbm2D(uw * 2.4 + 1.0, v * 5.8 - 2.0, pal.seed + 15.2) - 0.5) * 0.032;
    wrinkle += dorsalWave + (tinyPit - 0.5) * 0.012;
  }

  // Subtle pitted oil pores (smooth depressions, not woven noise)
  const porePit = poreNoise < 0.28 ? (poreNoise - 0.28) * 0.065 : 0;
  const height = Math.max(
    0,
    baseDome * 0.90 + asymmetricBoost + shoulders + canyon * (0.35 + 0.65 * baseDome) + wrinkle + porePit
  );

  return {
    insideDist,
    height,
    creaseDist: dAbs,
    signedCrease: dSigned,
    splitMask,
    chaffMask,
    microNoise: micro,
    poreNoise,
    wrinkle,
    lipRough,
  };
}

export function buildBeanSpriteSheet(): HTMLCanvasElement[][] {
  if (cachedSpriteSheet) return cachedSpriteSheet;

  const w = 128;
  const h = 160;
  const rx = (w * 0.5) / BEAN_SPRITE_PAD;
  const ry = (h * 0.5) / BEAN_SPRITE_PAD;
  const cx = w * 0.5;
  const cy = h * 0.5;

  // Dual softbox lighting: warm key upper-left + crisp cool-amber rim lower-right
  const l1Len = Math.hypot(-0.42, -0.54, 0.73);
  const l1x = -0.42 / l1Len;
  const l1y = -0.54 / l1Len;
  const l1z = 0.73 / l1Len;

  const h1Len = Math.hypot(l1x, l1y, l1z + 1.0);
  const hv1x = l1x / h1Len;
  const hv1y = l1y / h1Len;
  const hv1z = (l1z + 1.0) / h1Len;

  const l2Len = Math.hypot(0.68, 0.34, 0.42);
  const l2x = 0.68 / l2Len;
  const l2y = 0.34 / l2Len;
  const l2z = 0.42 / l2Len;

  const h2Len = Math.hypot(l2x, l2y, l2z + 1.0);
  const hv2x = l2x / h2Len;
  const hv2y = l2y / h2Len;
  const hv2z = (l2z + 1.0) / h2Len;

  cachedSpriteSheet = BEAN_VARIANTS.map((pal) =>
    ([0, 1, 2] as const).map((layer) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return c;

      // Soft ambient contact shadow STRICTLY contained within canvas edges (zero box clipping!)
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const epsU = 1.5 / rx;
      const epsV = 1.5 / ry;
      const depthDarken = layer === 0 ? 0.76 : layer === 1 ? 0.90 : 1.0;
      const specMul = (layer === 2 ? 1.08 : layer === 1 ? 0.80 : 0.44) * pal.oilGloss;

      const shCx = cx + 2.5;
      const shCy = cy + 4.5;
      const shRx = rx * 1.12;
      const shRy = ry * 1.09;

      for (let py = 0; py < h; py++) {
        const v = (py - cy) / ry;
        const sv = (py - shCy) / shRy;
        for (let px = 0; px < w; px++) {
          const u = (px - cx) / rx;
          const su = (px - shCx) / shRx;
          const idx = (py * w + px) * 4;

          // Compute soft radial shadow that hits EXACT 0 before canvas boundary
          const sr = Math.sqrt(su * su + sv * sv);
          const shAlpha =
            sr < 1.0 ? Math.pow(1.0 - smoothstep(0.45, 1.0, sr), 1.45) * 0.56 : 0;

          const s = evaluateBeanSurface(u, v, pal);
          if (s.insideDist >= 1.0) {
            if (shAlpha > 0.002) {
              data[idx] = 8;
              data[idx + 1] = 3;
              data[idx + 2] = 1;
              data[idx + 3] = clamp255(shAlpha * 255);
            }
            continue;
          }

          const bodyAlpha = smoothstep(1.0, 0.96, s.insideDist);
          const sR = evaluateBeanSurface(u + epsU, v, pal);
          const sD = evaluateBeanSurface(u, v + epsV, pal);

          // Normal vector from heightmap gradient
          const gx = (sR.height - s.height) * 4.4;
          const gy = (sD.height - s.height) * 4.4;
          const nz = 1.0;
          const nLen = Math.hypot(-gx, -gy, nz);
          const nx = -gx / nLen;
          const ny = -gy / nLen;
          const nzn = nz / nLen;

          const ndotl1 = Math.max(0, nx * l1x + ny * l1y + nzn * l1z);
          const ndotl2 = Math.max(0, nx * l2x + ny * l2y + nzn * l2z);
          const ndoth1 = Math.max(0, nx * hv1x + ny * hv1y + nzn * hv1z);
          const ndoth2 = Math.max(0, nx * hv2x + ny * hv2y + nzn * hv2z);

          // Natural cavity occlusion inside the tight cleft and rounded underside
          const creaseAO = 1.0 - s.splitMask * 0.68;
          const rimAO = 0.28 + 0.72 * smoothstep(1.0, 0.55, s.insideDist);
          const cavityAO = creaseAO * rimAO;

          // Roast colour variation across dome (no flat uniform tan!)
          const roastMottle = (s.microNoise - 0.5) * 0.34;
          const toneMix = clamp(
            ndotl1 * 0.78 + roastMottle - 0.08 - s.wrinkle * 1.15 - s.lipRough * 0.08,
            0,
            1
          );
          let r: number;
          let g: number;
          let b: number;
          if (toneMix < 0.50) {
            const k = toneMix / 0.50;
            r = pal.darkRgb[0] + (pal.midRgb[0] - pal.darkRgb[0]) * k;
            g = pal.darkRgb[1] + (pal.midRgb[1] - pal.darkRgb[1]) * k;
            b = pal.darkRgb[2] + (pal.midRgb[2] - pal.darkRgb[2]) * k;
          } else {
            const k = (toneMix - 0.50) / 0.50;
            r = pal.midRgb[0] + (pal.litRgb[0] - pal.midRgb[0]) * k;
            g = pal.midRgb[1] + (pal.litRgb[1] - pal.midRgb[1]) * k;
            b = pal.midRgb[2] + (pal.litRgb[2] - pal.midRgb[2]) * k;
          }

          // Subtle darker toasted lip right along the split + broken warm chaff filament inside
          const lipChar = s.splitMask * (1.0 - s.chaffMask);
          r = r * (1.0 - lipChar * 0.62) * (1.0 - s.chaffMask * 0.28) + pal.chaffRgb[0] * s.chaffMask * 0.78;
          g = g * (1.0 - lipChar * 0.65) * (1.0 - s.chaffMask * 0.28) + pal.chaffRgb[1] * s.chaffMask * 0.75;
          b = b * (1.0 - lipChar * 0.68) * (1.0 - s.chaffMask * 0.28) + pal.chaffRgb[2] * s.chaffMask * 0.70;

          // Diffuse + warm backlit rim + glossy natural coffee oil highlights
          const diffBoost = (0.30 + ndotl1 * 1.10 + ndotl2 * 0.34) * cavityAO * depthDarken;

          // Patchy natural oil sheen so highlight looks organic rather than plastic
          const oilPatch = 0.58 + 0.42 * smoothstep(0.32, 0.74, s.microNoise);
          const specPrimary =
            Math.pow(ndoth1, pal.specPower) *
            specMul *
            oilPatch *
            (1.0 - s.splitMask * 0.9) *
            smoothstep(0.99, 0.72, s.insideDist);
          const specBroad =
            Math.pow(ndoth1, 14) *
            0.22 *
            specMul *
            cavityAO *
            oilPatch;
          const specSecondary =
            Math.pow(ndoth2, 28) *
            0.36 *
            specMul *
            cavityAO *
            smoothstep(0.99, 0.68, s.insideDist);

          const rimGlow =
            Math.pow(1.0 - nzn, 2.5) * ndotl2 * 0.28 * cavityAO * depthDarken;

          const outR = clamp255(
            r * diffBoost +
              (specPrimary * 255 + specBroad * 225) * 0.82 +
              specSecondary * 240 +
              rimGlow * 195
          );
          const outG = clamp255(
            g * diffBoost +
              (specPrimary * 230 + specBroad * 172) * 0.76 +
              specSecondary * 185 +
              rimGlow * 112
          );
          const outB = clamp255(
            b * diffBoost +
              (specPrimary * 192 + specBroad * 124) * 0.68 +
              specSecondary * 138 +
              rimGlow * 52
          );

          // Alpha composite bean pixel cleanly over its own contained soft shadow
          const invA = 1.0 - bodyAlpha;
          const outA = bodyAlpha + shAlpha * invA;
          data[idx] = clamp255((outR * bodyAlpha + 8 * shAlpha * invA) / Math.max(1e-4, outA));
          data[idx + 1] = clamp255((outG * bodyAlpha + 3 * shAlpha * invA) / Math.max(1e-4, outA));
          data[idx + 2] = clamp255((outB * bodyAlpha + 1 * shAlpha * invA) / Math.max(1e-4, outA));
          data[idx + 3] = clamp255(outA * 255);
        }
      }

      ctx.putImageData(img, 0, 0);
      return c;
    })
  );
  return cachedSpriteSheet;
}
