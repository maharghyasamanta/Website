export interface SpotlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SpotlightCoords {
  x: number;
  y: number;
  inside: boolean;
  cssX: string;
  cssY: string;
}

/**
 * Computes pointer coordinates relative to a card's bounding box for
 * GPU-friendly radial spotlight and perimeter border-glow tracking.
 */
export function computeSpotlightCoords(
  clientX: number,
  clientY: number,
  rect: SpotlightRect
): SpotlightCoords {
  if (
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY) ||
    !Number.isFinite(rect.left) ||
    !Number.isFinite(rect.top) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return {
      x: 0,
      y: 0,
      inside: false,
      cssX: '-999px',
      cssY: '-999px',
    };
  }

  const rawX = clientX - rect.left;
  const rawY = clientY - rect.top;
  const inside = rawX >= 0 && rawX <= rect.width && rawY >= 0 && rawY <= rect.height;
  const x = Math.max(0, Math.min(rect.width, rawX));
  const y = Math.max(0, Math.min(rect.height, rawY));

  return {
    x,
    y,
    inside,
    cssX: `${x.toFixed(1)}px`,
    cssY: `${y.toFixed(1)}px`,
  };
}
