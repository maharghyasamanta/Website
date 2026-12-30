/**
 * Lightweight texture helpers for "Bamboo Unveil" (reuses createMomosTexturePack
 * from src/three/proceduralTextures.ts to avoid duplicating textures).
 */
import * as THREE from 'three';

export function createBambooShadowDiscTexture(
  innerColor: string = 'rgba(6, 3, 1, 0.80)',
  midColor: string = 'rgba(8, 4, 2, 0.34)'
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 4, half, half, half);
  g.addColorStop(0.0, innerColor);
  g.addColorStop(0.55, midColor);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBambooSteamPuffTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 4, half, half, half);
  g.addColorStop(0.0, 'rgba(255, 248, 236, 0.92)');
  g.addColorStop(0.38, 'rgba(252, 242, 224, 0.58)');
  g.addColorStop(0.72, 'rgba(244, 230, 208, 0.22)');
  g.addColorStop(1.0, 'rgba(240, 226, 204, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
