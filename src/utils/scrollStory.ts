export const STORY_BEAT_COUNT = 3;

export type StoryBeatIndex = 0 | 1 | 2;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Maps normalized chapter scroll progress [0..1] to the active editorial beat:
 * 0 -> 01 · INGREDIENTS
 * 1 -> 02 · TASTE
 * 2 -> 03 · PRICE
 */
export function getStoryBeatIndex(progress: number): StoryBeatIndex {
  const p = clamp01(progress);
  if (p < 0.34) return 0;
  if (p < 0.67) return 1;
  return 2;
}

/**
 * Computes opacity [0..1] for a given beat (0, 1, or 2) at normalized progress [0..1].
 * Under reduced motion the active beat snaps cleanly without crossfade.
 */
export function computeBeatOpacity(
  progress: number,
  beatIndex: StoryBeatIndex,
  reducedMotion: boolean
): number {
  const active = getStoryBeatIndex(progress);
  if (reducedMotion) {
    return active === beatIndex ? 1 : 0;
  }
  const p = clamp01(progress);
  const ranges: ReadonlyArray<[number, number]> = [
    [0.0, 0.34],
    [0.34, 0.67],
    [0.67, 1.0],
  ];
  const [start, end] = ranges[beatIndex];
  const fade = 0.06;
  if (beatIndex === 0) {
    if (p <= end - fade) return 1;
    return clamp01((end - p) / fade);
  }
  if (beatIndex === 2) {
    if (p >= start + fade) return 1;
    return clamp01((p - start) / fade);
  }
  if (p < start) return 0;
  if (p < start + fade) return clamp01((p - start) / fade);
  if (p <= end - fade) return 1;
  return clamp01((end - p) / fade);
}

/**
 * Full 360-degree showcase rotation driven by chapter scroll progress.
 * Returns 0 when prefers-reduced-motion is enabled.
 */
export function computeStorySpinDeg(progress: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  const p = clamp01(progress);
  return p * 360;
}

/**
 * Smoothly explodes layers open across INGREDIENTS -> TASTE on desktop (>= 1024px),
 * holds them open so internal anatomy is easy to inspect, then gently re-assembles
 * toward PRICE end. Disabled on mobile & tablet (< 1024px) and under reduced motion
 * so items remain cleanly assembled while rotating 360°.
 */
export function computeStoryExplode(
  progress: number,
  reducedMotion: boolean,
  viewportWidth: number = 1440
): number {
  if (reducedMotion) return 0;
  if (Number.isFinite(viewportWidth) && viewportWidth < 1024) return 0;
  const p = clamp01(progress);
  if (p <= 0.1) return 0;
  if (p < 0.42) {
    const t = (p - 0.1) / 0.32;
    return t * t * (3 - 2 * t);
  }
  if (p <= 0.76) return 1;
  if (p < 0.96) {
    const t = (p - 0.76) / 0.2;
    return 1 - t * t * (3 - 2 * t);
  }
  return 0;
}

/**
 * Returns the overall normalized progress [0..1] across all chapters.
 */
export function computeOverallStoryProgress(
  chapterIndex: number,
  chapterProgress: number,
  chapterCount: number
): number {
  if (chapterCount <= 0) return 0;
  const clampedIdx = Math.max(0, Math.min(chapterCount - 1, chapterIndex));
  return clamp01((clampedIdx + clamp01(chapterProgress)) / chapterCount);
}

/**
 * Smoothly interpolates camera Z distance across portrait mobile & tablet aspect ratios
 * so 3D cans and dishes stay large and crisp without a harsh cliff at aspect = 0.85.
 * Desktop landscape ratios (aspect >= 1.15) remain exact: 10.2 (table) / 11.0 (studio).
 */
export function computeResponsiveCamZ(aspect: number, isTable: boolean): number {
  const desktopZ = isTable ? 10.2 : 11.0;
  if (!Number.isFinite(aspect) || aspect >= 1.15) {
    return desktopZ;
  }
  const narrowZ = isTable ? 12.6 : 12.0;
  const t = clamp01((1.15 - aspect) / (1.15 - 0.45));
  const smooth = t * t * (3 - 2 * t);
  return desktopZ + (narrowZ - desktopZ) * smooth;
}

export interface StoryViewportFraming {
  scaleMultiplier: number;
  rotZMultiplier: number;
  offsetX: number;
  offsetY: number;
  garnishScaleMultiplier: number;
}

const DESKTOP_STORY_FRAMING: StoryViewportFraming = {
  scaleMultiplier: 1,
  rotZMultiplier: 1,
  offsetX: 0,
  offsetY: 0,
  garnishScaleMultiplier: 1,
};

/**
 * Adjusts 3D item silhouette proportions, posture tilt, and optical center ONLY on
 * mobile (< 640px) and tablet (640px..1023px) viewports in Scroll Story mode so
 * the hero sits cleanly above the bottom-docked title + Ingredients button and
 * floating garnishes accent the item without overpowering it or crowding the chapter rail.
 */
export function computeStoryViewportFraming(
  flavorId: string,
  viewportWidth: number,
  storyActive: boolean
): StoryViewportFraming {
  if (!storyActive || !Number.isFinite(viewportWidth) || viewportWidth >= 1024) {
    return DESKTOP_STORY_FRAMING;
  }

  const isWideDish =
    flavorId === 'biriyani' ||
    flavorId === 'bengali' ||
    flavorId === 'momos' ||
    flavorId === 'momo' ||
    flavorId === 'darjeelingFried' ||
    flavorId === 'darjeelingSteamed' ||
    flavorId === 'spirit';

  if (viewportWidth < 640) {
    return {
      // Uniform multiplier preserves real-world beverage-to-food size ratio
      scaleMultiplier: 0.75,
      rotZMultiplier: 0.65,
      offsetX: isWideDish ? -0.22 : -0.08,
      offsetY: isWideDish ? -0.14 : -0.16,
      garnishScaleMultiplier: 0.48,
    };
  }

  return {
    // Uniform multiplier preserves real-world beverage-to-food size ratio
    scaleMultiplier: 0.88,
    rotZMultiplier: isWideDish ? 0.75 : 0.72,
    offsetX: isWideDish ? -0.08 : -0.04,
    offsetY: isWideDish ? -0.12 : -0.14,
    garnishScaleMultiplier: 0.54,
  };
}
