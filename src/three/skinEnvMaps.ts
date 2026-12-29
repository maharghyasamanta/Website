/**
 * Backdrop-matched PMREM environment maps for photo-real Holo Skins so every
 * metallic rim, glass raindrop, condensation bead, slice pulp, and ceramic cup
 * reflects the same world lighting as its sky/window backdrop.
 */
import * as THREE from 'three';

export type SkinBackdropEnvKind = 'nagpur' | 'roast' | 'cafe' | 'orchard' | 'dum';

export interface BackdropEnvHandle {
  texture: THREE.Texture;
  dispose: () => void;
}

export function createBackdropPMREM(
  renderer: THREE.WebGLRenderer,
  kind: SkinBackdropEnvKind
): BackdropEnvHandle {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    colorHex: number,
    intensity: number
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    geos.push(geo);
    mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(m);
  };

  const addOrb = (
    radius: number,
    pos: [number, number, number],
    colorHex: number,
    intensity: number
  ) => {
    const geo = new THREE.SphereGeometry(radius, 12, 10);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
    });
    geos.push(geo);
    mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    envScene.add(m);
  };

  if (kind === 'nagpur') {
    envScene.background = new THREE.Color('#271c15');
    // Golden-hour sky dome + warm cream horizon behind the orchard crate
    addPanel(20, 9, [0, 3.5, -9], [0, 1, 0], 0xf59e0b, 1.35);
    addPanel(20, 6, [0, 7.5, 0], [0, 0, 0], 0x3b4a3c, 0.7);
    addOrb(2.4, [0, 2.6, -7.2], 0xffe4a8, 2.8);
    // Warm left/right golden orchard rim bounce + damp wooden crate floor
    addPanel(6, 10, [-7.5, 1.5, -2.5], [0, 1, 0], 0xffb347, 1.85);
    addPanel(6, 10, [7.5, 1.5, -2.5], [0, 1, 0], 0xffb347, 1.85);
    addPanel(10, 8, [0, 1.8, 8], [0, 1, 0], 0xfff0d4, 0.65);
    addPanel(18, 18, [0, -4.5, 0], [0, 0, 0], 0x3d2614, 0.55);
  } else if (kind === 'roast') {
    envScene.background = new THREE.Color('#140904');
    // Deep espresso chamber + paired amber rim softboxes + dark mahogany counter bounce
    addPanel(18, 10, [0, 2.5, -8], [0, 0, 0], 0x261209, 0.75);
    addPanel(5.5, 11, [-6.8, 1.2, -1.8], [0, 0.5, 0], 0xf59e0b, 2.2);
    addPanel(5.5, 11, [6.8, 1.0, -1.8], [0, 0.5, 0], 0xffb84d, 2.0);
    addPanel(9, 6, [0, 6.8, 2.2], [0, 0, 0], 0xffe6c4, 0.85);
    addPanel(8, 7, [0, 0.6, 7.5], [0, 0, 0], 0x8b4c24, 0.5);
    addPanel(16, 16, [0, -4.2, 0], [0, 0, 0], 0x1b0b04, 0.45);
  } else if (kind === 'orchard') {
    // 'orchard' — 5200K upper-left morning sun + cool zenith sky + citrus foliage + timber bounce
    envScene.background = new THREE.Color('#2d4222');
    addPanel(22, 10, [0, 3.6, -9], [0, 0.8, 0], 0xf7d288, 1.32);
    addPanel(20, 6, [0, 7.8, 0], [0, 0, 0], 0xd4e5f7, 0.88);
    // Upper-left 5200K key sun lobe matching ORCHARD_PHYSICS.sunDir (-0.62, 0.58, 0.52)
    addOrb(2.2, [-5.6, 5.2, 4.7], 0xfff0d8, 2.85);
    addPanel(7, 9, [-6.8, 2.6, 3.5], [0, 0.4, 0], 0xffe4b8, 1.48);
    // Citrus foliage shadow fill + subtle warm mandarin bounce + weathered bark/oak table floor
    addPanel(7, 9, [6.8, 1.8, 1.5], [0, 0.4, 0], 0x4f7a2a, 1.16);
    addPanel(5, 7, [5.4, 0.5, 4.0], [0, 0.2, 0], 0xe8872a, 0.98);
    addPanel(16, 16, [0, -4.4, 0], [0, 0, 0], 0x6f5e48, 0.62);
  } else if (kind === 'dum') {
    // 'dum' — Dum Reveal warm hearth room: soft ember floor, warm key upper-left, cream front fill, subtle cool right rim
    envScene.background = new THREE.Color('#2b170e');
    addPanel(22, 12, [0, 2.5, -8.5], [0, 0, 0], 0x3b2013, 0.92);
    addPanel(16, 8, [0, 7.2, 0], [0, 0, 0], 0x5c3a26, 0.80);
    // Broad warm front softbox so curved copper never drops into pitch-black mirror patches
    addPanel(14, 9, [0, 1.4, 8.2], [0, 0, 0], 0xebc193, 0.95);
    addOrb(2.6, [-5.0, 4.5, 3.8], 0xffe8c6, 2.25);
    addPanel(8, 10, [-6.5, 2.8, 2.5], [0, 0.4, 0], 0xffcc8a, 1.45);
    // Subtle cool night rim on right for hammered rim edge separation
    addPanel(6.5, 9.5, [6.8, 1.8, -1.2], [0, 0.3, 0], 0x9fc2f2, 1.05);
    // Soft warm charcoal-amber under-bounce (never harsh crimson)
    addPanel(14, 14, [0, -4.0, 0], [0, 0, 0], 0xa44a16, 0.58);
  } else {
    // 'cafe' — Starry sea-facing night window: deep indigo sky, silver moon upper-right, warm lamp left, cool teal & rose neon accents
    envScene.background = new THREE.Color('#040814');
    addPanel(20, 10, [0, 2.8, -8.5], [0, 0, 0], 0x0a1c36, 0.95);
    addPanel(20, 5, [0, -1.2, -8.5], [0, 0, 0], 0x051526, 0.85);
    // Silver-blue moon lobe upper-right matching the sea-facing window horizon
    addOrb(1.8, [3.2, 3.0, -6.8], 0xcfe4ff, 2.45);
    addOrb(1.5, [-2.4, 2.4, -6.2], 0xf472b6, 0.95);
    // Warm amber table lamp lobe on left, cool teal ocean moonlight & subtle rose neon lobes on right
    addPanel(6.5, 9.5, [-6.5, 1.2, 2.4], [0, 0.4, 0], 0xffb35c, 2.05);
    addPanel(6.5, 9.5, [6.5, 1.4, -1.2], [0, 0.4, 0], 0x45d7e8, 1.95);
    addPanel(5.5, 7.5, [4.8, 2.4, -3.8], [0, 0.5, 0], 0x9ab8f5, 1.35);
    addPanel(16, 16, [0, -4.0, 0], [0, 0, 0], 0x201510, 0.55);
  }

  const target = pmrem.fromScene(envScene, 0.045);
  pmrem.dispose();
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();

  return {
    texture: target.texture,
    dispose: () => {
      target.dispose();
    },
  };
}
