import type { FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../utils/cardThumbnails';

const DEFAULT_FALLBACK_PATHS: Partial<Record<FlavorId, string>> = {
  biriyani: '/src/assets/images/chicken_biriyani_card_1798223839649.jpg',
  bengali: '/src/assets/images/bengali_biryani_card_1798223838676.jpg',
  momos: '/assets/aistudio/image_2f586e9b.png',
};

/**
 * Returns a reliable static image source (photo or procedural 2D card render)
 * for display if WebGL is unavailable or its context is temporarily lost.
 */
export function resolveWebglFallbackSrc(
  flavor: FlavorId,
  overrides?: Partial<Record<FlavorId, string>>,
  canvasFallback?: (id: FlavorId) => string
): string {
  const override = overrides?.[flavor];
  if (override) return override;
  const staticPath = DEFAULT_FALLBACK_PATHS[flavor];
  if (staticPath) return staticPath;
  const gen = canvasFallback ?? createCardCanThumbnailDataUrl;
  return gen(flavor);
}

export interface ContextEventTargetLike {
  addEventListener: (type: string, listener: (e: Event) => void) => void;
  removeEventListener: (type: string, listener: (e: Event) => void) => void;
}

/**
 * Binds `webglcontextlost` and `webglcontextrestored` listeners safely,
 * calling `preventDefault()` on loss so browsers can attempt restoration.
 */
export function bindWebglContextListeners(
  target: ContextEventTargetLike,
  onLost: () => void,
  onRestored: () => void
): () => void {
  const handleLost = (e: Event) => {
    if (typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    onLost();
  };
  const handleRestored = () => {
    onRestored();
  };
  target.addEventListener('webglcontextlost', handleLost);
  target.addEventListener('webglcontextrestored', handleRestored);
  return () => {
    target.removeEventListener('webglcontextlost', handleLost);
    target.removeEventListener('webglcontextrestored', handleRestored);
  };
}
