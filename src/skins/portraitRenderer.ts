/**
 * Offscreen portrait renderer for Holo Skins.
 * Renders a clean 512x640 transparent PNG data URL of each equipped skin on a
 * real Zero Lime 3D can using the skin's own `portraitCamera`, saving and
 * restoring the main renderer's viewport, target, clear color/alpha, and tone mapping.
 */

import * as THREE from 'three';
import { createSodaCanRig } from '../three/proceduralModels';
import { createCondensationMaps, createCanLabelTexture } from '../three/proceduralTextures';
import { skinRegistry, ZERO_LIME_FLAVOR_ID } from './index';
import { createPortraitCache } from './portraitCache';

export const portraitCache = createPortraitCache();

export function renderSkinPortraits(
  renderer: THREE.WebGLRenderer,
  itemId: string = ZERO_LIME_FLAVOR_ID
): Record<string, string> {
  const defs = skinRegistry.getForItem(itemId);
  const out: Record<string, string> = {};
  if (defs.length === 0) return out;

  // Return immediately if every portrait is already cached
  let needRender = false;
  for (const def of defs) {
    const cached = portraitCache.get(def.id, def.version);
    if (cached) {
      out[def.id] = cached;
    } else {
      needRender = true;
    }
  }
  if (!needRender) return out;

  const width = 256;
  const height = 320;
  const rt = new THREE.WebGLRenderTarget(width, height, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    samples: 0,
  });

  // Save main renderer state completely
  const prevTarget = renderer.getRenderTarget();
  const prevViewport = new THREE.Vector4();
  renderer.getViewport(prevViewport);
  const prevScissor = new THREE.Vector4();
  renderer.getScissor(prevScissor);
  const prevScissorTest = renderer.getScissorTest();
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);
  const prevClearAlpha = renderer.getClearAlpha();
  const prevAutoClear = renderer.autoClear;
  const prevToneMapping = renderer.toneMapping;

  const offScene = new THREE.Scene();
  const keyLight = new THREE.DirectionalLight(0xfffaf4, 3.2);
  keyLight.position.set(2.4, 3.6, 5.0);
  const rimLight = new THREE.DirectionalLight(0xb8d4ff, 2.0);
  rimLight.position.set(-2.8, 1.8, -2.0);
  const fillLight = new THREE.HemisphereLight(0xffffff, 0x3b2a3c, 2.1);
  offScene.add(keyLight, rimLight, fillLight);

  const labelTex = createCanLabelTexture('blue', Math.min(4, renderer.capabilities.getMaxAnisotropy()));
  const condensation = createCondensationMaps();
  const canRig = createSodaCanRig(labelTex, condensation, true);
  offScene.add(canRig.root);

  const readBuf = new Uint8Array(width * height * 4);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d');

  try {
    renderer.setRenderTarget(rt);
    renderer.setViewport(0, 0, width, height);
    renderer.setScissorTest(false);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    for (const def of defs) {
      if (out[def.id]) continue;
      const handle = def.build({ quality: 'low', reduceEffects: true });
      canRig.root.add(handle.root);
      handle.setDissolve(1);
      handle.setVisible(true);
      handle.update({
        dt: 0,
        elapsedSec: 1.5,
        explodedAmount: 0,
        reduceEffects: true,
        quality: 'low',
        canYawRad: 0,
        canYawAccelRadPerSec2: 0,
        dissolve: 1,
        animName: 'idle',
        animProgress: 0,
        animTimeSec: 0,
      });

      const cam = handle.portraitCamera;
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
      renderer.clear(true, true, true);
      renderer.render(offScene, cam);

      renderer.readRenderTargetPixels(rt, 0, 0, width, height, readBuf);
      if (ctx) {
        const img = ctx.createImageData(width, height);
        // Flip Y from WebGL bottom-left origin to canvas top-left origin
        for (let y = 0; y < height; y++) {
          const srcRow = (height - 1 - y) * width * 4;
          const dstRow = y * width * 4;
          img.data.set(readBuf.subarray(srcRow, srcRow + width * 4), dstRow);
        }
        ctx.putImageData(img, 0, 0);
        const url = outCanvas.toDataURL('image/png');
        portraitCache.set(def.id, def.version, url);
        out[def.id] = url;
      }

      canRig.root.remove(handle.root);
      handle.dispose();
    }
  } catch (err) {
    console.warn('[HoloSkins] Portrait render skipped:', err);
  } finally {
    // Restore main renderer state verbatim
    renderer.setRenderTarget(prevTarget);
    renderer.setViewport(prevViewport);
    renderer.setScissor(prevScissor);
    renderer.setScissorTest(prevScissorTest);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    renderer.toneMapping = prevToneMapping;

    canRig.dispose();
    labelTex.dispose();
    condensation.bumpMap.dispose();
    condensation.roughnessMap.dispose();
    rt.dispose();
  }

  return out;
}
