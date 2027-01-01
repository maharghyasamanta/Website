/**
 * Pure portrait camera framing helper computing safe distance for a bounding sphere.
 * ZERO Three.js imports.
 */
export function computePortraitDistance(
  boundingRadius: number,
  fovDeg: number,
  paddingFactor = 1.28
): number {
  const r = Math.max(0.05, Number.isFinite(boundingRadius) ? boundingRadius : 1);
  const fovRad = ((Number.isFinite(fovDeg) ? fovDeg : 34) * Math.PI) / 180;
  const halfTan = Math.max(0.1, Math.tan(fovRad * 0.5));
  return (r / halfTan) * Math.max(1.05, paddingFactor);
}
