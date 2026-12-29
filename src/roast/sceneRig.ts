/**
 * Lazy-loaded Three.js 3D rig for the "Roast Vortex" Holo Skin Hero Loop & Outro:
 * - Sculpted glossy dark-roast coffee beans with S-curved centre crease (InstancedMesh, 4 colour variants)
 * - Gentle curling coffee steam puffs above the can top aperture
 * - Sparkling rising golden fizz pearls
 * - Cold condensation droplets clinging to the Paper Boat Zero Dark Roast sleeve (label untouched)
 * - Warm amber rim lights & cool espresso fill that dim to deep espresso brown in Outro
 */
import * as THREE from 'three';
import { ROAST_PALETTE, ROAST_PHYSICS } from './config';
import type { RoastHeroSimulation, RoastTimelineState } from './simulation';

const CAN_BOTTOM_Y_SCENE = -1.3;
const CAN_HEIGHT_SCENE = 2.725;
const CAN_HEIGHT_M = 0.135;
const UNITS_PER_M = CAN_HEIGHT_SCENE / CAN_HEIGHT_M;
const CAN_BODY_RADIUS_SCENE = 0.566;

function mToScene(m: number): number {
  return m * UNITS_PER_M;
}

function canYMToSceneY(yM: number): number {
  return CAN_BOTTOM_Y_SCENE + yM * UNITS_PER_M;
}

export interface PhotorealCoffeeBeanMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createPhotorealCoffeeBeanGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 28, 22);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y; // -1..1
    const polePinch = 1.0 - 0.14 * Math.pow(Math.abs(ny), 2.3);
    const kidneyBend = Math.sin(ny * Math.PI * 0.9) * 0.045;
    x = x * 0.72 * polePinch + kidneyBend;
    const isCreaseSide = z > 0;
    z *= isCreaseSide ? 0.34 : 0.66;

    // Tight crinkled S-split cleft + plump asymmetric rounded shoulders
    if (isCreaseSide) {
      const sCurveX =
        Math.sin(ny * Math.PI * 0.94) * 0.088 +
        Math.sin(ny * 7.5 + 0.6) * 0.014;
      const dx = x - sCurveX;
      const adx = Math.abs(dx);
      const tipPinch = 1.0 - Math.pow(Math.abs(ny), 3.2);
      const groove =
        Math.exp(-(dx * dx) / (0.048 * 0.048)) * (0.28 + 0.72 * tipPinch);
      const shoulder =
        Math.exp(-Math.pow((adx - 0.145) / 0.115, 2)) * (1 - ny * ny * 0.32);
      z += shoulder * 0.078 - groove * 0.22;
    }

    pos.setXYZ(i, x, ny * 1.09, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function beanHash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function beanNoise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = beanHash2(ix, iy);
  const b = beanHash2(ix + 1, iy);
  const c = beanHash2(ix, iy + 1);
  const d = beanHash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function createPhotorealCoffeeBeanMaps(): PhotorealCoffeeBeanMaps {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let py = 0; py < size; py++) {
    const v = py / size; // 0..1 pole to pole
    const ny = (v - 0.5) * 2;
    const tipFade = 1 - Math.max(0, (Math.abs(ny) - 0.65) / 0.35);
    const sMeridian =
      0.25 + Math.sin(ny * Math.PI * 0.94) * 0.022 + Math.sin(ny * 8.2) * 0.004;

    for (let px = 0; px < size; px++) {
      const u = px / size;
      const idx = (py * size + px) * 4;

      const nLow = beanNoise2(u * 8 + 1.2, v * 9 + 3.4);
      const nMid = beanNoise2(u * 18 + nLow * 2.1, v * 20 - nLow * 1.4);
      const nPore = beanNoise2(u * 42 - 2.3, v * 46 + 1.7);

      // Wrap distance around u = sMeridian (front crease seam of SphereGeometry)
      let du = Math.abs(u - sMeridian);
      if (du > 0.5) du = 1 - du;

      const slitJagged = (beanNoise2(v * 26 + 4.0, 2.3) - 0.5) * 0.008;
      const effDu = Math.max(0, du + slitJagged);
      const inCrease = Math.max(0, 1 - effDu / 0.024) * tipFade;
      const chaffBreak = Math.max(0, Math.min(1, (beanNoise2(v * 22 + 5.7, 9.1) - 0.32) * 2.4));
      const inChaff = Math.max(0, 1 - effDu / 0.009) * chaffBreak * tipFade;

      // Rich roasted mahogany base mottled with espresso oil patches
      const mottle = nLow * 0.55 + nMid * 0.35 + nPore * 0.10;
      let r = 82 + mottle * 86;
      let g = 36 + mottle * 44;
      let b = 15 + mottle * 19;

      // Crease wall occlusion + warm golden-tan silverskin inside crack
      const wallDark = inCrease * (1 - inChaff) * 0.68;
      r = r * (1 - wallDark) + 206 * inChaff * 0.72;
      g = g * (1 - wallDark) + 158 * inChaff * 0.68;
      b = b * (1 - wallDark) + 98 * inChaff * 0.62;

      cImg.data[idx] = Math.max(0, Math.min(255, r));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, g));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, b));
      cImg.data[idx + 3] = 255;

      // Bump: organic roast pores & gentle crease depression
      const poreDip = nPore < 0.3 ? (nPore - 0.3) * 140 : 0;
      const bump = Math.max(0, Math.min(255, 138 + (mottle - 0.5) * 84 + poreDip - inCrease * 95));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;

      // Roughness: glossy oil patches (0.20) vs dry matte chaff/crease (0.85)
      const rough = Math.max(
        40,
        Math.min(235, 62 + (1 - nLow) * 76 + inCrease * 90 + inChaff * 45)
      );
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.needsUpdate = true;

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

function createSoftPuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const r = size * 0.5;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(255, 245, 232, 0.92)');
  g.addColorStop(0.35, 'rgba(248, 226, 200, 0.45)');
  g.addColorStop(0.75, 'rgba(220, 185, 148, 0.10)');
  g.addColorStop(1, 'rgba(220, 185, 148, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const BEAN_TINTS = [0x8d4a26, 0x6e3518, 0xa2592c, 0x552711];

export class RoastSceneRig {
  readonly root = new THREE.Group();
  private readonly beanMesh: THREE.InstancedMesh;
  private readonly beanMat: THREE.MeshPhysicalMaterial;
  private readonly dropletMesh: THREE.InstancedMesh;
  private readonly dropletMat: THREE.MeshPhysicalMaterial;
  private readonly fizzMesh: THREE.InstancedMesh;
  private readonly fizzMat: THREE.MeshBasicMaterial;
  private readonly steamPoints: THREE.Points;
  private readonly steamMat: THREE.PointsMaterial;
  private readonly finishRingMesh: THREE.Mesh;
  private readonly finishRingMat: THREE.MeshBasicMaterial;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly amberRimLeft: THREE.DirectionalLight;
  private readonly amberRimRight: THREE.DirectionalLight;
  private readonly espressoWashLight: THREE.PointLight;

  private readonly beanMaps: PhotorealCoffeeBeanMaps;
  private readonly puffTex: THREE.CanvasTexture;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();

  private readonly canOverlayGroup = new THREE.Group();
  private readonly lightsGroup = new THREE.Group();

  constructor(canRoot?: THREE.Object3D, pivotRoot?: THREE.Object3D) {
    this.root.name = 'RoastVortexRig';
    this.canOverlayGroup.name = 'RoastVortexPivotRig';
    this.beanMaps = createPhotorealCoffeeBeanMaps();
    this.puffTex = createSoftPuffTexture();

    // 1. Warm amber rim lighting + cool espresso studio contrast
    this.hemiLight = new THREE.HemisphereLight('#FFE6C4', '#160B06', 0.72);
    this.keyLight = new THREE.DirectionalLight('#FFF0DA', 1.65);
    this.keyLight.position.set(2.4, 2.5, 3.0);
    this.amberRimLeft = new THREE.DirectionalLight(ROAST_PALETTE.amberRim, 2.45);
    this.amberRimLeft.position.set(-4.2, 1.4, -2.4);
    this.amberRimRight = new THREE.DirectionalLight('#FFB84D', 2.25);
    this.amberRimRight.position.set(4.2, 1.2, -2.4);
    this.espressoWashLight = new THREE.PointLight('#6B3415', 1.4, 9);
    this.espressoWashLight.position.set(0, -1.2, 2.4);
    this.root.add(
      this.hemiLight,
      this.keyLight,
      this.amberRimLeft,
      this.amberRimRight,
      this.espressoWashLight
    );

    // 2. Slow-floating 3D glossy dark-roast beans with S-shaped centre crease
    const beanGeo = createPhotorealCoffeeBeanGeometry();
    this.geometries.push(beanGeo);
    this.beanMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.beanMaps.map,
      bumpMap: this.beanMaps.bumpMap,
      bumpScale: 0.036,
      roughnessMap: this.beanMaps.roughnessMap,
      roughness: 0.65,
      metalness: 0.03,
      clearcoat: 0.62,
      clearcoatRoughness: 0.28,
      transparent: true,
      opacity: 1,
    });
    this.materials.push(this.beanMat);
    this.beanMesh = new THREE.InstancedMesh(
      beanGeo,
      this.beanMat,
      ROAST_PHYSICS.heroBeanCount
    );
    this.beanMesh.count = 0;
    this.beanMesh.frustumCulled = false;
    for (let i = 0; i < ROAST_PHYSICS.heroBeanCount; i++) {
      this._color.setHex(BEAN_TINTS[i % BEAN_TINTS.length]);
      this.beanMesh.setColorAt(i, this._color);
    }
    if (this.beanMesh.instanceColor) this.beanMesh.instanceColor.needsUpdate = true;
    this.canOverlayGroup.add(this.beanMesh);

    // 3. Cold condensation droplets clinging to the can cylinder
    const dropGeo = new THREE.SphereGeometry(1, 8, 6);
    this.geometries.push(dropGeo);
    this.dropletMat = new THREE.MeshPhysicalMaterial({
      color: '#FFF8F0',
      roughness: 0.05,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.62,
    });
    this.materials.push(this.dropletMat);
    this.dropletMesh = new THREE.InstancedMesh(
      dropGeo,
      this.dropletMat,
      ROAST_PHYSICS.heroDropletCount
    );
    this.dropletMesh.count = 0;
    this.dropletMesh.frustumCulled = false;
    (canRoot ?? this.canOverlayGroup).add(this.dropletMesh);

    // 4. Sparkling golden fizz pearls rising from top opening
    const fizzGeo = new THREE.SphereGeometry(0.016, 6, 5);
    this.geometries.push(fizzGeo);
    this.fizzMat = new THREE.MeshBasicMaterial({
      color: '#FDE082',
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(this.fizzMat);
    this.fizzMesh = new THREE.InstancedMesh(
      fizzGeo,
      this.fizzMat,
      ROAST_PHYSICS.heroFizzCount
    );
    this.fizzMesh.count = 0;
    this.fizzMesh.frustumCulled = false;
    this.canOverlayGroup.add(this.fizzMesh);

    // 5. Gentle curling coffee steam puffs
    const steamGeo = new THREE.BufferGeometry();
    steamGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(ROAST_PHYSICS.heroSteamCount * 3), 3)
    );
    this.geometries.push(steamGeo);
    this.steamMat = new THREE.PointsMaterial({
      map: this.puffTex,
      color: '#F5E6D3',
      size: 0.48,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.materials.push(this.steamMat);
    this.steamPoints = new THREE.Points(steamGeo, this.steamMat);
    this.steamPoints.frustumCulled = false;
    this.canOverlayGroup.add(this.steamPoints);

    // 6. Golden finish pulse ring behind can
    const ringGeo = new THREE.RingGeometry(0.75, 0.94, 48);
    this.geometries.push(ringGeo);
    this.finishRingMat = new THREE.MeshBasicMaterial({
      color: '#F59E0B',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(this.finishRingMat);
    this.finishRingMesh = new THREE.Mesh(ringGeo, this.finishRingMat);
    this.finishRingMesh.position.set(0, 0.05, -0.45);
    this.finishRingMesh.visible = false;
    this.canOverlayGroup.add(this.finishRingMesh);

    if (pivotRoot) {
      pivotRoot.add(this.canOverlayGroup);
    } else {
      this.root.add(this.canOverlayGroup);
    }
    this.root.add(this.lightsGroup);
  }

  sync(sim: RoastHeroSimulation, state: RoastTimelineState): void {
    const inPreFinishOverlay =
      state.phase === 'rain' ||
      state.phase === 'fill' ||
      state.phase === 'vortex' ||
      state.phase === 'pour';

    const dim = state.espressoDim;
    // Deep espresso dim during outro (lights remain gently lit on can & golden accents)
    this.hemiLight.intensity = 0.72 * (1 - dim * 0.72);
    this.keyLight.intensity = 1.65 * (1 - dim * 0.68);
    const rimMul = inPreFinishOverlay ? 0.45 : 1 - dim * 0.52;
    this.amberRimLeft.intensity = 2.45 * rimMul;
    this.amberRimRight.intensity = 2.25 * rimMul;
    this.espressoWashLight.intensity = 1.4 * (1 - dim * 0.45);

    // Finish golden ring inside 3D scene
    if (state.phase === 'finish' && state.finishRingAlpha > 0.01) {
      this.finishRingMesh.visible = true;
      this.finishRingMesh.scale.setScalar(1.0 + state.finishRingProgress * 3.6);
      this.finishRingMat.opacity = state.finishRingAlpha * 0.65;
    } else {
      this.finishRingMesh.visible = false;
      this.finishRingMat.opacity = 0;
    }

    // Hero beans hidden until FINISH / HERO / OUTRO so they never clash with full-screen vortex beans
    if (inPreFinishOverlay) {
      this.beanMesh.count = 0;
      this.fizzMesh.count = 0;
      this.steamPoints.visible = false;
    } else {
      let bCount = 0;
      for (let i = 0; i < sim.beans.length && bCount < this.beanMesh.instanceMatrix.count; i++) {
        const b = sim.beans[i];
        this._dummy.position.set(mToScene(b.pos.x), canYMToSceneY(b.pos.y), mToScene(b.pos.z));
        this._dummy.rotation.set(b.rot.x, b.rot.y, b.rot.z);
        const s = 0.16 * b.scale;
        this._dummy.scale.setScalar(s);
        this._dummy.updateMatrix();
        this.beanMesh.setMatrixAt(bCount++, this._dummy.matrix);
      }
      this.beanMesh.count = bCount;
      this.beanMesh.instanceMatrix.needsUpdate = true;

      // Fizz pearls above top aperture
      let fCount = 0;
      for (let i = 0; i < sim.fizz.length && fCount < this.fizzMesh.instanceMatrix.count; i++) {
        const f = sim.fizz[i];
        if (!f.active || f.alpha <= 0.02) continue;
        this._dummy.position.set(mToScene(f.x), canYMToSceneY(f.y), mToScene(f.z));
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.setScalar(f.scale * (0.6 + f.alpha * 0.5));
        this._dummy.updateMatrix();
        this.fizzMesh.setMatrixAt(fCount++, this._dummy.matrix);
      }
      this.fizzMesh.count = fCount;
      this.fizzMesh.instanceMatrix.needsUpdate = true;
      this.fizzMat.opacity =
        (state.phase === 'finish' ? 0.92 : 0.65) * (1 - dim * 0.7);

      // Gentle curling steam
      this.steamPoints.visible = true;
      const sAttr = this.steamPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sim.steam.length && i < sAttr.count; i++) {
        const s = sim.steam[i];
        sAttr.setXYZ(i, mToScene(s.x), canYMToSceneY(s.y), mToScene(s.z));
      }
      sAttr.needsUpdate = true;
      this.steamMat.opacity =
        (state.phase === 'finish' ? 0.34 : 0.20) * (1 - dim * 0.65);
      this._color.set('#F7E3C6').lerp(new THREE.Color('#9E6332'), dim * 0.78);
      this.steamMat.color.copy(this._color);
    }

    // Cold droplets always visible on the can surface
    let dCount = 0;
    for (
      let i = 0;
      i < sim.droplets.length && dCount < this.dropletMesh.instanceMatrix.count;
      i++
    ) {
      const d = sim.droplets[i];
      this._dummy.position.set(
        Math.sin(d.angle) * CAN_BODY_RADIUS_SCENE,
        canYMToSceneY(d.yM),
        Math.cos(d.angle) * CAN_BODY_RADIUS_SCENE
      );
      this._dummy.rotation.set(0, 0, 0);
      const rs = mToScene(d.radiusM);
      this._dummy.scale.set(rs * 0.85, rs * (d.sliding ? 1.45 : 1.05), rs * 0.45);
      this._dummy.updateMatrix();
      this.dropletMesh.setMatrixAt(dCount++, this._dummy.matrix);
    }
    this.dropletMesh.count = dCount;
    this.dropletMesh.instanceMatrix.needsUpdate = true;
    this.dropletMat.opacity = 0.62 * (1 - dim * 0.35);
  }

  dispose(): void {
    this.dropletMesh.removeFromParent();
    this.canOverlayGroup.removeFromParent();
    this.root.removeFromParent();
    this.beanMesh.count = 0;
    this.dropletMesh.count = 0;
    this.fizzMesh.count = 0;
    this.beanMaps.dispose();
    this.puffTex.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}
