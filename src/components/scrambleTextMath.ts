export const CIPHER_GLYPHS = ['%', '@', '+', '0', '>', '#', '/', '*', '='] as const;

export interface ScrambleCharFrame {
  char: string;
  targetChar: string;
  scrambled: boolean;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Evaluates a cipher-scramble decode frame for a target wordmark string.
 * Phase [0, 0.28]: full glyph scramble in terracotta-orange.
 * Phase [0.28, 1.0]: progressive left-to-right character resolution.
 */
export function evaluateScrambleFrame(
  target: string,
  progress01: number,
  tick: number,
  seed = 0
): ScrambleCharFrame[] {
  const p = clamp01(progress01);
  const safeTick = Number.isFinite(tick) ? Math.max(0, Math.floor(tick)) : 0;
  const safeSeed = Number.isFinite(seed) ? Math.max(0, Math.floor(seed)) : 0;
  const len = target.length;

  if (len === 0) return [];
  if (p >= 1) {
    return Array.from(target, (ch) => ({
      char: ch,
      targetChar: ch,
      scrambled: false,
    }));
  }

  const revealRatio = p <= 0.28 ? 0 : (p - 0.28) / 0.72;
  const lockedCount = Math.floor(clamp01(revealRatio) * len);
  const glyphCount = CIPHER_GLYPHS.length;

  return Array.from(target, (ch, idx) => {
    if (ch === ' ') {
      return { char: ' ', targetChar: ' ', scrambled: false };
    }
    if (idx < lockedCount) {
      return { char: ch, targetChar: ch, scrambled: false };
    }
    const glyphIdx = (safeTick + idx * 4 + (idx % 3) + safeSeed) % glyphCount;
    return {
      char: CIPHER_GLYPHS[glyphIdx],
      targetChar: ch,
      scrambled: true,
    };
  });
}
