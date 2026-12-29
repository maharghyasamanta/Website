/**
 * Backdrop-matched PMREM environment maps for photo-real Holo Skins so every
 * metallic rim, glass raindrop, condensation bead, slice pulp, and ceramic cup
 * reflects the same world lighting as its sky/window backdrop.
 */
import * as THREE from 'three';

export type SkinBackdropEnvKind = 'nagpur' | 'roast' | 'cafe';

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
  } else {
    // 'cafe' — Night café window: amber, teal & rose bokeh + warm lamp + dark wooden counter
    envScene.background = new THREE.Color('#090b17');
    addPanel(18, 10, [0, 2.2, -8], [0, 0, 0], 0x11162a, 0.85);
    addOrb(1.8, [-3.4, 2.4, -6.5], 0xf59e0b, 2.1);
    addOrb(1.6, [3.2, 2.2, -6.5], 0x2dd4bf, 1.9);
    addOrb(1.5, [4.0, 3.8, -6.5], 0xf472b6, 1.6);
    addOrb(1.3, [-1.4, 3.6, -6.5], 0xf59e0b, 1.5);
    // Warm amber table lamp lobe on left/front-right, cool teal/rose neon rim on right/back
    addPanel(6, 9, [-6.5, 1.6, 2.5], [0, 0.5, 0], 0xffb35c, 1.85);
    addPanel(6, 9, [6.5, 1.4, -2.0], [0, 0.5, 0], 0x2dd4bf, 1.85);
    addPanel(5, 7, [3.8, 2.6, -5.0], [0, 0.5, 0], 0xf472b6, 1.35);
    addPanel(16, 16, [0, -4.0, 0], [0, 0, 0], 0x281811, 0.52);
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
