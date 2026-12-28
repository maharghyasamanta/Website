/**
 * Composition Director: pure function enforcing studio framing rules.
 * - Label exclusion zone = projected label screen rect + 6% padding
 * - Soft repulsion pushes drifting hibiscus flowers clear of the CAMPA splash label
 * - Asymmetric diagonal flow weighted from upper-left to lower-right (rule of thirds)
 * - Depth band allocation: 2–3 close DOF, 3–4 focal plane, rest far/small
 *
 * Zero Three.js dependencies so node:test runs directly via tsx.
 */

export interface ScreenRect {
  left: number;   // normalized [0..1]
  right: number;  // normalized [0..1]
  top: number;    // normalized [0..1]
  bottom: number; // normalized [0..1]
}

export interface DirectedFlowerState {
  id: number;
  screenX: number; // [0..1]
  screenY: number; // [0..1]
  radiusScreen: number;
  depthBand: 0 | 1 | 2;
  /** Repulsion impulse in normalized screen space */
  repulseX: number;
  repulseY: number;
  /** True if outside padded label exclusion zone */
  clearOfLabel: boolean;
}

export interface CompositionResult {
  paddedExclusionRect: ScreenRect;
  flowers: DirectedFlowerState[];
  labelClearFraction: number;
  asymmetryScore: number; // positive = upper-left -> lower-right diagonal
  depthBandCounts: { close: number; focal: number; far: number };
}

export function padScreenRect(rect: ScreenRect, padding: number = 0.06): ScreenRect {
  return {
    left: Math.max(0, rect.left - padding),
    right: Math.min(1, rect.right + padding),
    top: Math.max(0, rect.top - padding),
    bottom: Math.min(1, rect.bottom + padding),
  };
}

export function isPointInsideRect(x: number, y: number, rect: ScreenRect): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

/**
 * Compute ideal rule-of-thirds anchor points for an asymmetric upper-left -> lower-right sweep.
 */
export function getDiagonalAnchor(index: number, total: number): { x: number; y: number; depthBand: 0 | 1 | 2 } {
  const closeCount = Math.min(total, total >= 9 ? 3 : total >= 4 ? 2 : 1);
  const focalCount = Math.min(
    Math.max(0, total - closeCount),
    total >= 9 ? 4 : Math.max(1, total - closeCount)
  );
  const depthBand: 0 | 1 | 2 =
    index < closeCount ? 0 : index < closeCount + focalCount ? 1 : 2;

  // Hand-tuned asymmetric diagonal band from upper-left (0.14..0.34, 0.16..0.46)
  // to lower-right (0.68..0.88, 0.56..0.84) avoiding the center label.
  const u = total > 1 ? index / (total - 1) : 0.25;
  if (u < 0.54) {
    const k = u / 0.54;
    return {
      x: 0.13 + k * 0.21,
      y: 0.18 + k * 0.34,
      depthBand,
    };
  }
  const k = (u - 0.54) / 0.46;
  return {
    x: 0.67 + k * 0.21,
    y: 0.54 + k * 0.29,
    depthBand,
  };
}

/**
 * Evaluate composition rules and return soft repulsion vectors + label-safe clamped coordinates.
 */
export function directComposition(
  flowers: ReadonlyArray<{ id: number; screenX: number; screenY: number; radiusScreen?: number; depthBand?: 0 | 1 | 2 }>,
  labelRect: ScreenRect,
  padding: number = 0.06
): CompositionResult {
  const padded = padScreenRect(labelRect, padding);
  const cx = (padded.left + padded.right) * 0.5;
  const cy = (padded.top + padded.bottom) * 0.5;
  const halfW = (padded.right - padded.left) * 0.5;
  const halfH = (padded.bottom - padded.top) * 0.5;

  const directed: DirectedFlowerState[] = [];
  let clearCount = 0;
  let upperLeftWeight = 0;
  let lowerRightWeight = 0;
  let upperRightWeight = 0;
  let lowerLeftWeight = 0;
  const depthBandCounts = { close: 0, focal: 0, far: 0 };

  const total = flowers.length;
  for (let i = 0; i < total; i++) {
    const f = flowers[i];
    const anchor = getDiagonalAnchor(i, total);
    const band = f.depthBand ?? anchor.depthBand;
    if (band === 0) depthBandCounts.close++;
    else if (band === 1) depthBandCounts.focal++;
    else depthBandCounts.far++;

    const rad = f.radiusScreen ?? 0.035;
    let sx = f.screenX;
    let sy = f.screenY;
    let repulseX = 0;
    let repulseY = 0;

    // Expanded box accounting for flower radius
    const expRect: ScreenRect = {
      left: padded.left - rad * 0.4,
      right: padded.right + rad * 0.4,
      top: padded.top - rad * 0.4,
      bottom: padded.bottom + rad * 0.4,
    };

    const inside = isPointInsideRect(sx, sy, expRect);
    if (inside) {
      // Push laterally toward nearer left/right edge (preserves vertical diagonal flow)
      const distLeft = sx - expRect.left;
      const distRight = expRect.right - sx;
      const signX = distLeft <= distRight ? -1 : 1;
      const pushX = (signX < 0 ? distLeft : distRight) + 0.018;
      repulseX = signX * pushX * 3.2;
      sx = signX < 0 ? expRect.left - 0.018 : expRect.right + 0.018;
      // Subtle vertical nudge reinforcing upper-left -> lower-right
      repulseY = signX < 0 ? -0.06 : 0.06;
    } else {
      // Soft halo repulsion inside 4% margin outside exclusion zone
      const dx = sx - cx;
      const dy = sy - cy;
      const nx = Math.abs(dx) - halfW;
      const ny = Math.abs(dy) - halfH;
      const haloDist = Math.hypot(Math.max(0, nx), Math.max(0, ny));
      if (haloDist < 0.045) {
        const s = (0.045 - haloDist) / 0.045;
        repulseX += Math.sign(dx || anchor.x - cx) * s * 0.25;
        repulseY += Math.sign(dy || anchor.y - cy) * s * 0.12;
      }
    }

    // Clamp inside safe viewport margins
    sx = Math.max(0.05, Math.min(0.95, sx));
    sy = Math.max(0.10, Math.min(0.92, sy));

    const clearOfLabel = !isPointInsideRect(sx, sy, padded);
    if (clearOfLabel) clearCount++;

    if (sx < 0.5 && sy < 0.5) upperLeftWeight++;
    else if (sx >= 0.5 && sy >= 0.5) lowerRightWeight++;
    else if (sx >= 0.5 && sy < 0.5) upperRightWeight++;
    else lowerLeftWeight++;

    directed.push({
      id: f.id,
      screenX: sx,
      screenY: sy,
      radiusScreen: rad,
      depthBand: band,
      repulseX,
      repulseY,
      clearOfLabel,
    });
  }

  const primaryDiag = upperLeftWeight + lowerRightWeight;
  const antiDiag = upperRightWeight + lowerLeftWeight;
  const asymmetryScore = total > 0 ? (primaryDiag - antiDiag) / total : 0;

  return {
    paddedExclusionRect: padded,
    flowers: directed,
    labelClearFraction: total > 0 ? clearCount / total : 1,
    asymmetryScore,
    depthBandCounts,
  };
}
