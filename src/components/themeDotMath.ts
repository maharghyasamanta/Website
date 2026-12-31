/**
 * Pure dot-matrix glyph coordinates and scatter-morph math for ThemeDotToggle.
 * Zero DOM/React imports so this module runs directly under `node:test`.
 */

export type HomeThemeMode = 'dark' | 'light';

export interface ThemeWipeOrigin {
  readonly x: number;
  readonly y: number;
}

export interface ThemeWipeGeometry {
  readonly cx: number;
  readonly cy: number;
  readonly endRadius: number;
}

export interface DotPoint {
  /** Normalized grid coordinate in [0, 1] inside the thumb icon box */
  readonly x: number;
  readonly y: number;
  /** Relative square pixel size multiplier */
  readonly size: number;
  /** Alpha weight (0..1) so faint crescent edge pixels & stars feel textured */
  readonly alpha: number;
}

export interface PairedDotParticle {
  readonly from: DotPoint;
  readonly to: DotPoint;
  /** Deterministic scatter direction unit vector */
  readonly scatterX: number;
  readonly scatterY: number;
  /** Deterministic scatter amplitude in normalized box units */
  readonly scatterAmp: number;
  /** Small per-particle stagger offset in [0, 0.18] */
  readonly delay: number;
  /** Slight rotation angle for mid-flight twinkling */
  readonly spin: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function smoothstep01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * Generates the crisp dot-matrix crescent moon + subtle upper-right twinkling stars
 * matching the reference toggle video (15x15 grid).
 */
export function buildMoonDots(): DotPoint[] {
  const N = 15;
  const dots: DotPoint[] = [];
  const cx = 6.7;
  const cy = 7.7;
  const outerR = 4.9;
  const cutX = 9.05;
  const cutY = 6.0;
  const cutR = 4.15;

  for (let row = 0; row < N; row++) {
    for (let col = 0; col < N; col++) {
      const x = col + 0.5;
      const y = row + 0.5;
      const dOuter = Math.hypot(x - cx, y - cy);
      const dCut = Math.hypot(x - cutX, y - cutY);
      if (dOuter <= outerR && dCut >= cutR) {
        // Slightly fade inner crescent edge for rich halftone depth like the video
        const edgeFade = clamp01((dCut - cutR) / 1.15);
        dots.push({
          x: x / N,
          y: y / N,
          size: 0.72 + edgeFade * 0.24,
          alpha: 0.62 + edgeFade * 0.38,
        });
      } else if (dOuter <= outerR && dCut >= cutR - 1.1 && dCut < cutR) {
        // Soft halftone stipple inside the bite for the exact textured crescent glow
        if ((row + col) % 2 === 0) {
          dots.push({
            x: x / N,
            y: y / N,
            size: 0.48,
            alpha: 0.28,
          });
        }
      }
    }
  }

  // Two crisp tiny 4-point dot-matrix stars in the upper-right cutout
  const stars: Array<[number, number, number, number]> = [
    [10.8, 3.2, 0.78, 0.92],
    [10.8, 2.2, 0.48, 0.58],
    [10.8, 4.2, 0.48, 0.58],
    [9.8, 3.2, 0.48, 0.58],
    [11.8, 3.2, 0.48, 0.58],
    [12.7, 5.4, 0.56, 0.75],
    [8.4, 2.0, 0.44, 0.48],
  ];
  for (const [sx, sy, size, alpha] of stars) {
    dots.push({ x: sx / N, y: sy / N, size, alpha });
  }

  return dots;
}

/**
 * Generates the crisp dot-matrix sun (rounded core + 8 radiating dot rays)
 * matching the reference toggle video (15x15 grid).
 */
export function buildSunDots(): DotPoint[] {
  const N = 15;
  const dots: DotPoint[] = [];
  const cx = 7.5;
  const cy = 7.5;

  // Rounded pixel core (~5x5 with trimmed corners)
  for (let row = 5; row <= 9; row++) {
    for (let col = 5; col <= 9; col++) {
      const dx = Math.abs(col + 0.5 - cx);
      const dy = Math.abs(row + 0.5 - cy);
      if (dx + dy <= 3.1) {
        dots.push({
          x: (col + 0.5) / N,
          y: (row + 0.5) / N,
          size: 0.84,
          alpha: 1,
        });
      }
    }
  }

  // 4 cardinal rays (N, S, E, W — 3 crisp tapered dots each)
  const cardinalDirs = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ];
  for (const [dx, dy] of cardinalDirs) {
    for (let step = 3.5; step <= 5.5; step += 1.0) {
      const k = (step - 3.5) / 2.0;
      dots.push({
        x: (cx + dx * step) / N,
        y: (cy + dy * step) / N,
        size: 0.76 - k * 0.22,
        alpha: 0.96 - k * 0.14,
      });
    }
  }

  // 4 diagonal rays (NE, NW, SE, SW — 2 crisp dots each)
  const diagDirs = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [dx, dy] of diagDirs) {
    for (let step = 2.75; step <= 4.05; step += 1.05) {
      const k = step > 3.2 ? 1 : 0;
      dots.push({
        x: (cx + dx * step) / N,
        y: (cy + dy * step) / N,
        size: k === 0 ? 0.68 : 0.52,
        alpha: k === 0 ? 0.92 : 0.76,
      });
    }
  }

  return dots;
}

/**
 * Deterministically pairs moon and sun dots into morphable particles with outward scatter vectors.
 */
export function buildPairedDotParticles(seed: number = 4207): PairedDotParticle[] {
  const moon = buildMoonDots();
  const sun = buildSunDots();
  const count = Math.max(moon.length, sun.length);
  const rng = mulberry32(seed);

  const particles: PairedDotParticle[] = [];
  for (let i = 0; i < count; i++) {
    const from = moon[i % moon.length];
    const to = sun[i % sun.length];
    const angle = rng() * Math.PI * 2;
    particles.push({
      from,
      to,
      scatterX: Math.cos(angle),
      scatterY: Math.sin(angle),
      scatterAmp: 0.08 + rng() * 0.19,
      delay: rng() * 0.16,
      spin: (rng() - 0.5) * Math.PI,
    });
  }
  return particles;
}

export interface EvaluatedParticle {
  x: number;
  y: number;
  size: number;
  alpha: number;
  scatterAmount: number;
}

/**
 * Evaluates a single particle at normalized transition progress p in [0 (moon/dark), 1 (sun/light)].
 */
export function evaluateDotParticle(p: PairedDotParticle, rawProgress: number): EvaluatedParticle {
  const progress = clamp01(rawProgress);
  // Apply staggered ease per particle so the cloud feels organic and fluid
  const localT = clamp01((progress - p.delay * 0.5) / (1 - p.delay * 0.5));
  const eased = smoothstep01(localT);
  const scatter = Math.sin(localT * Math.PI); // 0 at ends, 1 at exact mid-transition

  const x = p.from.x + (p.to.x - p.from.x) * eased + p.scatterX * p.scatterAmp * scatter;
  const y = p.from.y + (p.to.y - p.from.y) * eased + p.scatterY * p.scatterAmp * scatter;
  const baseSize = p.from.size + (p.to.size - p.from.size) * eased;
  const size = Math.max(0.28, baseSize * (1 - scatter * 0.28));
  const baseAlpha = p.from.alpha + (p.to.alpha - p.from.alpha) * eased;
  const alpha = clamp01(baseAlpha * (1 - scatter * 0.18));

  return { x, y, size, alpha, scatterAmount: scatter };
}

/**
 * Computes the origin (cx, cy) and full-screen covering endRadius for a circular
 * View Transition clip-path wipe starting from the theme toggle button.
 */
export function computeThemeWipeGeometry(
  originX: number,
  originY: number,
  viewportWidth: number,
  viewportHeight: number
): ThemeWipeGeometry {
  const vw = Math.max(1, Number.isFinite(viewportWidth) ? viewportWidth : 1280);
  const vh = Math.max(1, Number.isFinite(viewportHeight) ? viewportHeight : 800);
  const cx = Math.max(0, Math.min(vw, Number.isFinite(originX) ? originX : vw - 180));
  const cy = Math.max(0, Math.min(vh, Number.isFinite(originY) ? originY : 36));
  const endRadius = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy));
  return { cx, cy, endRadius };
}
