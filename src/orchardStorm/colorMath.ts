/**
 * Pure color & texture re-grading math for "Orchard Storm".
 * ZERO Three.js imports so unit tests can directly measure palette & hue criteria.
 */

export interface HsvColor {
  hDeg: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

export interface RgbBytes {
  r: number;
  g: number;
  b: number;
}

export function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

export function clampRange(v: number, lo: number, hi: number): number {
  return v <= lo ? lo : v >= hi ? hi : v;
}

export function rgbToHsv(r01: number, g01: number, b01: number): HsvColor {
  const r = clampRange(r01, 0, 1);
  const g = clampRange(g01, 0, 1);
  const b = clampRange(b01, 0, 1);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let hDeg = 0;
  if (d > 1e-6) {
    if (max === r) {
      hDeg = 60 * (((g - b) / d) % 6);
    } else if (max === g) {
      hDeg = 60 * ((b - r) / d + 2);
    } else {
      hDeg = 60 * ((r - g) / d + 4);
    }
  }
  if (hDeg < 0) hDeg += 360;
  const s = max > 1e-6 ? d / max : 0;
  return { hDeg, s, v: max };
}

export function hsvToRgb(hDeg: number, s: number, v: number): { r: number; g: number; b: number } {
  const h = ((hDeg % 360) + 360) % 360;
  const sat = clampRange(s, 0, 1);
  const val = clampRange(v, 0, 1);
  const c = val * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = val - c;

  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) {
    rp = c;
    gp = x;
  } else if (h < 120) {
    rp = x;
    gp = c;
  } else if (h < 180) {
    gp = c;
    bp = x;
  } else if (h < 240) {
    gp = x;
    bp = c;
  } else if (h < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }
  return { r: rp + m, g: gp + m, b: bp + m };
}

/** Relative sRGB -> approximate Rec.709 luminance in [0, 1]. */
export function srgbLuma(r01: number, g01: number, b01: number): number {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r01) + 0.7152 * lin(g01) + 0.0722 * lin(b01);
}

/**
 * Re-grade dark red-leaning peel photo (#da6a0d, 27 deg, 94% sat) at load
 * to natural ripe Nagpur mandarin (#E8872A, ~29-31 deg hue, 0.80-0.88 sat).
 */
export function regradePeelRgb(rByte: number, gByte: number, bByte: number): RgbBytes {
  const hsv = rgbToHsv(rByte / 255, gByte / 255, bByte / 255);
  // Gently align citrus peel hue toward ~30 deg ripe mandarin without losing natural variation
  const targetHue = 30.2;
  const diff = ((targetHue - hsv.hDeg + 540) % 360) - 180;
  const hOut = hsv.s > 0.12 ? hsv.hDeg + diff * 0.62 : targetHue;
  // Pull back over-saturated red clipping while staying rich juicy citrus [0.80..0.88]
  const sOut = hsv.s > 0.15 ? clampRange(0.835 + (hsv.s - 0.92) * 0.36, 0.74, 0.88) : hsv.s;
  // Lift shadowed pores slightly so ACES filmic midtones stay luminous ripe mandarin orange
  const vOut = clampRange(hsv.v * 0.90 + 0.145, 0.15, 0.98);
  const rgb = hsvToRgb(hOut, sOut, vOut);
  return {
    r: clampByte(rgb.r * 255),
    g: clampByte(rgb.g * 255),
    b: clampByte(rgb.b * 255),
  };
}

/**
 * Re-grade dark leaf photo (#42651c) into sunlit citrus foliage green (#4F7A2A, G >= 100)
 * with lifted shadow toe so dark table leaves never read as black cut-outs.
 */
export function regradeLeafRgb(rByte: number, gByte: number, bByte: number): RgbBytes {
  const rOut = clampByte(rByte * 0.95 + 18);
  const gOut = clampByte(gByte * 1.05 + 20);
  const bOut = clampByte(bByte * 1.04 + 14);
  return { r: rOut, g: gOut, b: bOut };
}

/**
 * Re-grade bark albedo toward weathered citrus limb grey-brown (~#6F5E48)
 * with clean shadow lift so close-up fissures remain detailed without crushing black.
 */
export function regradeBarkRgb(rByte: number, gByte: number, bByte: number): RgbBytes {
  const lum = (0.3 * rByte + 0.52 * gByte + 0.18 * bByte) / 255;
  const contrast = clampRange((lum - 0.45) * 1.1 + 0.5, 0.18, 0.95);
  // #6F5E48 = (111, 94, 72) normalized around 0.5 contrast with lifted dark fissures
  const targetR = 111 * (0.64 + contrast * 0.86);
  const targetG = 94 * (0.64 + contrast * 0.86);
  const targetB = 72 * (0.64 + contrast * 0.86);
  return {
    r: clampByte(rByte * 0.28 + targetR * 0.72),
    g: clampByte(gByte * 0.28 + targetG * 0.72),
    b: clampByte(bByte * 0.28 + targetB * 0.72),
  };
}

/**
 * Subtle per-instance mandarin tint multiplier: +/-3% luminance and +/-2 deg hue jitter ONLY.
 * Replaces earlier green/blue suppression that pulled fruit red.
 */
export function computeOrangeInstanceTint(index: number): { r: number; g: number; b: number } {
  const u1 = ((index * 0.6180339887) % 1) * 2 - 1; // [-1, 1]
  const u2 = (((index * 0.3819660113 + 0.27) % 1) * 2) - 1; // [-1, 1]
  const hueDeg = 30.0 + u1 * 2.0; // +/-2 deg jitter around ripe mandarin
  const lumScale = 1.0 + u2 * 0.03; // +/-3% luminance jitter
  const base = hsvToRgb(30.0, 0.83, 0.90);
  const shifted = hsvToRgb(hueDeg, 0.83, 0.90);
  return {
    r: (shifted.r / Math.max(1e-4, base.r)) * lumScale,
    g: (shifted.g / Math.max(1e-4, base.g)) * lumScale,
    b: (shifted.b / Math.max(1e-4, base.b)) * lumScale,
  };
}
