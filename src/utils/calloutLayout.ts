export type CalloutSide = 'left' | 'right';

export interface AnatomyCalloutSpec {
  id: string;
  label: string;
  detail: string;
  side: CalloutSide;
  /** Item-local position when assembled */
  localAnchor: [number, number, number];
  /** Vertical offset added when exploded = 1 */
  explodeLiftY: number;
}

export interface ElbowGeometry {
  anchorX: number;
  anchorY: number;
  kneeX: number;
  kneeY: number;
  endX: number;
  endY: number;
  labelX: number;
  labelY: number;
  textAnchor: 'start' | 'end';
  pathLength: number;
}

/**
 * Computes architectural elbow leader-line geometry from a projected 3D point
 * to an aligned outer left/right editorial callout margin with vertical de-collision.
 */
export function resolveStaggeredCalloutSlots(
  projectedAnchors: Array<{ y: number; side: CalloutSide }>,
  minY: number,
  maxY: number,
  minGap: number = 58
): number[] {
  const slots = projectedAnchors.map((p) => Math.max(minY, Math.min(maxY, p.y)));

  for (const side of ['left', 'right'] as const) {
    const indices = projectedAnchors
      .map((p, idx) => ({ idx, y: slots[idx], side: p.side }))
      .filter((item) => item.side === side)
      .sort((a, b) => a.y - b.y);

    for (let i = 1; i < indices.length; i++) {
      const prev = indices[i - 1];
      const curr = indices[i];
      if (slots[curr.idx] - slots[prev.idx] < minGap) {
        slots[curr.idx] = slots[prev.idx] + minGap;
      }
    }

    // Clamp bottom overflow upward if staggered labels pushed past maxY
    for (let i = indices.length - 1; i >= 0; i--) {
      const curr = indices[i];
      if (slots[curr.idx] > maxY) {
        slots[curr.idx] = maxY;
      }
      if (i > 0) {
        const prev = indices[i - 1];
        if (slots[curr.idx] - slots[prev.idx] < minGap) {
          slots[prev.idx] = Math.max(minY, slots[curr.idx] - minGap);
        }
      }
    }
  }

  return slots;
}

/**
 * Computes crisp 3-point elbow coordinates (dot anchor -> diagonal knee -> outer label shelf)
 * for SVG architectural ingredient callouts.
 */
export function computeElbowCalloutGeometry(
  anchorX: number,
  anchorY: number,
  targetLabelY: number,
  side: CalloutSide,
  viewportWidth: number
): ElbowGeometry {
  const isLeft = side === 'left';
  const marginX = Math.max(150, Math.min(350, viewportWidth * 0.24));
  const shelfX = isLeft ? marginX : viewportWidth - marginX;

  const dy = targetLabelY - anchorY;
  const kneeDx = Math.max(26, Math.min(72, Math.abs(shelfX - anchorX) * 0.36));
  const kneeX = isLeft
    ? Math.min(anchorX - 18, Math.max(shelfX + 24, anchorX - kneeDx))
    : Math.max(anchorX + 18, Math.min(shelfX - 24, anchorX + kneeDx));
  const kneeY = targetLabelY - dy * 0.12;

  const endX = shelfX;
  const endY = targetLabelY;

  const seg1 = Math.hypot(kneeX - anchorX, kneeY - anchorY);
  const seg2 = Math.hypot(endX - kneeX, endY - kneeY);

  return {
    anchorX,
    anchorY,
    kneeX,
    kneeY,
    endX,
    endY,
    labelX: isLeft ? endX - 12 : endX + 12,
    labelY: endY,
    textAnchor: isLeft ? 'end' : 'start',
    pathLength: Number((seg1 + seg2).toFixed(2)),
  };
}
