/**
 * "Classic Foil" — COMMON tier skin for Zero Lime (`id: 'blue'`).
 * Zero extra heavy geometry: clean metallic foil trim bands at upper collar &
 * lower chime outside the front label-safe zone.
 */

import * as THREE from 'three';
import {
  LABEL_SAFE_ZONE,
  SODA_CAN_BODY_POINTS,
  ZERO_LIME_FLAVOR_ID,
} from '../config';
import { createSeededRng } from '../particles';
import type { BuiltSkinHandle, SkinDefinition } from '../types';

function createFoilBandGeometry(
  yMin: number,
  yMax: number,
  radialOffset = 0.008
): THREE.LatheGeometry {
  // Interpolate exact outer profile from body points
  const sampleR = (y: number) => {
    for (let i = 0; i < SODA_CAN_BODY_POINTS.length - 1; i++) {
      const a = SODA_CAN_BODY_POINTS[i];
      const b = SODA_CAN_BODY_POINTS[i + 1];
      if (y >= a.y && y <= b.y) {
        const t = (y - a.y) / Math.max(1e-6, b.y - a.y);
        return a.r + (b.r - a.r) * t;
      }
    }
    return 0.67;
  };
  const pts = [
    new THREE.Vector2(sampleR(yMin) + radialOffset, yMin),
    new THREE.Vector2(sampleR((yMin + yMax) * 0.5) + radialOffset, (yMin + yMax) * 0.5),
    new THREE.Vector2(sampleR(yMax) + radialOffset, yMax),
  ];
  return new THREE.LatheGeometry(pts, 48, -Math.PI, Math.PI * 2);
}

function createFoilTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 128);
  grad.addColorStop(0, '#a8c8ff');
  grad.addColorStop(0.28, '#ffffff');
  grad.addColorStop(0.55, '#6aa0ff');
  grad.addColorStop(0.82, '#e2efff');
  grad.addColorStop(1, '#9fc2ff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  const rng = createSeededRng(771);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < 42; i++) {
    const x = rng() * 512;
    ctx.lineWidth = 0.8 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export const CLASSIC_FOIL_SKIN: SkinDefinition<THREE.Group, THREE.PerspectiveCamera> = {
  id: 'zero-lime-classic-foil',
  version: 1,
  name: 'Classic Foil',
  subtitle: 'Brushed silver-cobalt collar & punt trim',
  targetItemId: ZERO_LIME_FLAVOR_ID,
  tier: 'COMMON',
  accentHex: '#93c5fd',
  previewSwatch: ['#93c5fd', '#dbeafe', '#1d4ed8'],

  build(): BuiltSkinHandle<THREE.Group, THREE.PerspectiveCamera> {
    const root = new THREE.Group();
    root.name = 'skin-zero-lime-classic-foil';

    const tex = createFoilTexture();
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe6f0ff,
      map: tex,
      metalness: 0.94,
      roughness: 0.16,
      transparent: true,
      opacity: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      envMapIntensity: 1.5,
    });

    // Strictly outside the label-safe vertical band (LABEL_SAFE_ZONE.minYScene..maxYScene)
    const lowerGeo = createFoilBandGeometry(-1.08, LABEL_SAFE_ZONE.minYScene - 0.18, 0.008);
    const upperGeo = createFoilBandGeometry(LABEL_SAFE_ZONE.maxYScene + 0.18, 1.07, 0.008);
    const lowerBand = new THREE.Mesh(lowerGeo, mat);
    const upperBand = new THREE.Mesh(upperGeo, mat);
    root.add(lowerBand, upperBand);

    const portraitCamera = new THREE.PerspectiveCamera(34, 512 / 640, 0.1, 30);
    portraitCamera.position.set(0.35, 0.15, 4.9);
    portraitCamera.lookAt(0, 0.02, 0);

    const tris =
      ((lowerGeo.index?.count ?? lowerGeo.attributes.position.count) +
        (upperGeo.index?.count ?? upperGeo.attributes.position.count)) /
      3;

    return {
      root,
      portraitCamera,
      stats: {
        geometries: 2,
        materials: 1,
        textures: 1,
        triangles: Math.round(tris),
        drawCalls: 2,
      },
      update(frame) {
        // Bands hug bodyMesh (explode offset Y = 0) and remain crisp
        lowerBand.position.y = 0;
        upperBand.position.y = 0;
        mat.opacity = 0.92 * Math.max(0, Math.min(1, frame.dissolve));
        root.visible = frame.dissolve > 0.002;
      },
      setQuality() {
        // Common foil is already ultra-lightweight
      },
      setStepDown() {
        // Common foil has zero dynamic particles/strands/sparkle
      },
      setDissolve(v) {
        mat.opacity = 0.92 * Math.max(0, Math.min(1, v));
        root.visible = v > 0.002;
      },
      setVisible(vis) {
        root.visible = vis;
      },
      triggerPulse() {
        // Common tier has no intro sequence
      },
      skipIntro() {
        return false;
      },
      isIntroActive() {
        return false;
      },
      getActiveParticleCount() {
        return 0;
      },
      dispose() {
        lowerGeo.dispose();
        upperGeo.dispose();
        mat.dispose();
        tex.dispose();
      },
    };
  },
};
