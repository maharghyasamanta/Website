/**
 * Three.js scene rig for "Bamboo Unveil" (Veg Steamed Momos: `momos-bamboo-unveil`).
 * Reuses the exact sculpted bamboo basket, 5 crescent pleated momos, romaine lettuce,
 * glossy dark-red chili dip dish, and honey wood chopsticks from proceduralModels.ts,
 * adding an animated second-tier bamboo lid, dark moody slate tabletop, dual contact shadows,
 * top-left directional food-commercial key light, and view-space noise-eroded steam.
 */
import * as THREE from 'three';
import {
  BAMBOO_FREQUENCIES_HZ,
  BAMBOO_PALETTE,
  BAMBOO_TABLE_TOP_Y_SCENE,
  type BambooTierSpec,
} from './config';
import type { BambooPhysicsSimulation, BambooTimelineSnapshot } from './simulation';
import { createBambooShadowDiscTexture, createBambooSteamPuffTexture } from './textures';
import { createMomosTexturePack, type MomosPbrTexturePack } from '../three/proceduralTextures';
import {
  createBambooBasketGroup,
  createChiliDishGroup,
  createChopsticksGroup,
  createLettuceLeafGeometry,
  createPleatedMomoGeometry,
} from '../three/proceduralModels';

export interface BambooSceneRigOptions {
  spec: BambooTierSpec;
  isSoftwareGl: boolean;
  maxAniso: number;
}

export class BambooSceneRig {
  public readonly root = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly texPack: MomosPbrTexturePack;
  private readonly lidGroup: THREE.Group;
  private readonly lidGroundShadow: THREE.Mesh;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly steamMesh: THREE.InstancedMesh;
  private readonly steamMat: THREE.ShaderMaterial;
  private readonly steamOffsetAttr: THREE.InstancedBufferAttribute;
  private readonly steamScaleAttr: THREE.InstancedBufferAttribute;
  private readonly steamOpacAttr: THREE.InstancedBufferAttribute;
  private readonly steamSeedAttr: THREE.InstancedBufferAttribute;
  private readonly steamLifeAttr: THREE.InstancedBufferAttribute;
  private readonly steamRotAttr: THREE.InstancedBufferAttribute;
  private readonly steamCount: number;

  constructor(opts: BambooSceneRigOptions) {
    const { spec, isSoftwareGl, maxAniso } = opts;
    this.texPack = createMomosTexturePack(maxAniso);
    this.steamCount = spec.steamCount;

    const stage = new THREE.Group();
    stage.position.y = BAMBOO_TABLE_TOP_Y_SCENE;
    this.root.add(stage);

    // 1. Dark moody textured warm-brown slate/stone backdrop tabletop matching reference photo
    const slateMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.texPack.slate.map,
      bumpMap: this.texPack.slate.bumpMap,
      bumpScale: 0.018,
      roughnessMap: this.texPack.slate.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.36,
    });
    const slateGeo = new THREE.PlaneGeometry(16, 16);
    slateGeo.rotateX(-Math.PI / 2);
    const slateMesh = new THREE.Mesh(slateGeo, slateMat);
    slateMesh.position.y = -0.002;
    slateMesh.receiveShadow = !isSoftwareGl;
    stage.add(slateMesh);
    this.disposables.push(slateMat, slateGeo);

    // 2. Dual contact shadows (wide soft + tight dark) grounding props on slate
    const wideShadowTex = createBambooShadowDiscTexture('rgba(6,3,1,0.42)', 'rgba(8,4,2,0.16)');
    const tightShadowTex = createBambooShadowDiscTexture('rgba(4,2,1,0.84)', 'rgba(6,3,1,0.34)');
    const wideShadowMat = new THREE.MeshBasicMaterial({
      map: wideShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const tightShadowMat = new THREE.MeshBasicMaterial({
      map: tightShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.90,
    });
    this.disposables.push(wideShadowTex, tightShadowTex, wideShadowMat, tightShadowMat);

    const addDualShadow = (parent: THREE.Object3D, x: number, z: number, wideSize: number, tightSize: number) => {
      const wg = new THREE.PlaneGeometry(wideSize, wideSize);
      wg.rotateX(-Math.PI / 2);
      const wm = new THREE.Mesh(wg, wideShadowMat);
      wm.position.set(x + 0.06, 0.001, z + 0.08);

      const tg = new THREE.PlaneGeometry(tightSize, tightSize);
      tg.rotateX(-Math.PI / 2);
      const tm = new THREE.Mesh(tg, tightShadowMat);
      tm.position.set(x + 0.02, 0.002, z + 0.03);
      parent.add(wm, tm);
      this.disposables.push(wg, tg);
      return tm;
    };

    // 3. Open honey-tan woven bamboo steamer bottom basket
    const basket = createBambooBasketGroup(
      this.texPack,
      1.04,
      0.56,
      0.068,
      false,
      isSoftwareGl,
      this.disposables
    );
    stage.add(basket);
    addDualShadow(stage, 0, 0, 2.95, 2.38);

    // 4. Crisp romaine lettuce bed lining the basket interior
    const lettuceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.texPack.lettuce.map,
      bumpMap: this.texPack.lettuce.bumpMap,
      bumpScale: 0.022,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.52,
      metalness: 0.0,
      envMapIntensity: 0.58,
    });
    const leafGeoA = createLettuceLeafGeometry(0.76, 1.02, 0.28, 0.4);
    const leafGeoB = createLettuceLeafGeometry(0.72, 0.96, 0.26, 1.9);
    const floorLeafGeo = new THREE.CircleGeometry(0.95, 28);
    floorLeafGeo.rotateX(-Math.PI / 2);
    const floorLeafMat = new THREE.MeshStandardMaterial({
      color: 0x3b761c,
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.42,
    });
    this.disposables.push(lettuceMat, leafGeoA, leafGeoB, floorLeafGeo, floorLeafMat);

    const lettuceGroup = new THREE.Group();
    const floorLeaf = new THREE.Mesh(floorLeafGeo, floorLeafMat);
    floorLeaf.position.y = 0.078;
    lettuceGroup.add(floorLeaf);

    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.14;
      const leaf = new THREE.Mesh(i % 2 === 0 ? leafGeoA : leafGeoB, lettuceMat);
      const rad = i % 2 === 0 ? 0.48 : 0.40;
      leaf.position.set(Math.cos(a) * rad, 0.10 + (i % 3) * 0.02, Math.sin(a) * rad);
      leaf.rotation.y = -a + Math.PI * 0.5;
      leaf.rotation.x = 0.34 + (i % 2) * 0.14;
      leaf.rotation.z = Math.sin(i * 2.1) * 0.16;
      leaf.scale.setScalar(1.02 + (i % 3) * 0.07);
      leaf.castShadow = !isSoftwareGl;
      leaf.receiveShadow = !isSoftwareGl;
      lettuceGroup.add(leaf);
    }
    stage.add(lettuceGroup);

    // 5. 5 crescent-shaped hand-pleated steamed momos in radial flower/star pattern
    const momoMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.texPack.momoDough.map,
      normalMap: this.texPack.momoDough.normalMap,
      normalScale: new THREE.Vector2(0.76, 0.76),
      roughnessMap: this.texPack.momoDough.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      clearcoat: 0.28,
      clearcoatRoughness: 0.38,
      sheen: 0.26,
      sheenRoughness: 0.60,
      sheenColor: new THREE.Color('#f7ecda'),
      envMapIntensity: 0.82,
    });
    this.disposables.push(momoMat);

    for (let i = 0; i < 5; i++) {
      const geo = createPleatedMomoGeometry(0.74, 0.36, 0.34, spec.momoUSegs, spec.momoVSegs, i * 1.37);
      this.disposables.push(geo);
      const mesh = new THREE.Mesh(geo, momoMat);
      const angle = -Math.PI * 0.5 + (i / 5) * Math.PI * 2 + (i === 0 ? -0.05 : 0);
      const rad = 0.45;
      mesh.position.set(Math.cos(angle) * rad, 0.168, Math.sin(angle) * rad);
      mesh.rotation.y = -angle;
      mesh.rotation.z = Math.sin(i * 2.7) * 0.04;
      const sc = 0.96 + (i % 3) * 0.045;
      mesh.scale.set(sc, 1.0 + (i % 2) * 0.04, sc);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = !isSoftwareGl;
      stage.add(mesh);
    }

    // 6. Animated upper woven bamboo lid tier (starts closed, arcs to upper-left resting perch!)
    this.lidGroup = createBambooBasketGroup(
      this.texPack,
      1.045,
      0.50,
      0.062,
      true,
      isSoftwareGl,
      this.disposables
    );
    stage.add(this.lidGroup);
    this.lidGroundShadow = addDualShadow(stage, 0, 0, 2.38, 2.02);

    // 7. Lower-left black square ceramic chili-garlic chutney dish
    const chiliDish = createChiliDishGroup(this.texPack, isSoftwareGl, this.disposables);
    chiliDish.position.set(-1.38, 0, 0.86);
    chiliDish.rotation.y = 0.56;
    stage.add(chiliDish);
    addDualShadow(stage, -1.38, 0.86, 1.48, 1.08);

    // 8. Lower-right diagonal honey wood chopsticks with white-blue handle band
    const chopsticks = createChopsticksGroup(this.texPack, isSoftwareGl, this.disposables);
    chopsticks.position.set(1.06, 0, 1.12);
    chopsticks.rotation.y = 0.62;
    stage.add(chopsticks);

    // 9. Soft top-left directional food-studio lighting + subtle steam backlight rim
    this.keyLight = new THREE.DirectionalLight('#fff2de', 2.45);
    this.keyLight.position.set(-3.4, 5.2, 2.6);
    if (!isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(spec.shadowMapSize, spec.shadowMapSize);
      this.keyLight.shadow.camera.near = 1.0;
      this.keyLight.shadow.camera.far = 16;
      const d = 3.6;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0006;
      this.keyLight.shadow.normalBias = 0.025;
    }
    const hemiFill = new THREE.HemisphereLight('#d6cbbd', '#241a15', 0.62);
    this.rimLight = new THREE.DirectionalLight('#ffe4bc', 1.15);
    this.rimLight.position.set(2.4, 2.8, -3.6);
    stage.add(this.keyLight, hemiFill, this.rimLight);

    // 10. View-space billboarded noise-eroded steam particle system tinted warm by top-left key
    const puffTex = createBambooSteamPuffTexture();
    const steamGeo = new THREE.PlaneGeometry(1, 1);
    const offsets = new Float32Array(this.steamCount * 3);
    const scales = new Float32Array(this.steamCount);
    const opacs = new Float32Array(this.steamCount);
    const seeds = new Float32Array(this.steamCount);
    const lives = new Float32Array(this.steamCount);
    const rots = new Float32Array(this.steamCount);

    this.steamOffsetAttr = new THREE.InstancedBufferAttribute(offsets, 3);
    this.steamScaleAttr = new THREE.InstancedBufferAttribute(scales, 1);
    this.steamOpacAttr = new THREE.InstancedBufferAttribute(opacs, 1);
    this.steamSeedAttr = new THREE.InstancedBufferAttribute(seeds, 1);
    this.steamLifeAttr = new THREE.InstancedBufferAttribute(lives, 1);
    this.steamRotAttr = new THREE.InstancedBufferAttribute(rots, 1);

    steamGeo.setAttribute('aOffset', this.steamOffsetAttr);
    steamGeo.setAttribute('aScale', this.steamScaleAttr);
    steamGeo.setAttribute('aOpacity', this.steamOpacAttr);
    steamGeo.setAttribute('aSeed', this.steamSeedAttr);
    steamGeo.setAttribute('aLife', this.steamLifeAttr);
    steamGeo.setAttribute('aRot', this.steamRotAttr);

    this.steamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uTex: { value: puffTex },
        uTint: { value: new THREE.Color(BAMBOO_PALETTE.steamWarmTint) },
        uDim: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aOffset;
        attribute float aScale;
        attribute float aOpacity;
        attribute float aSeed;
        attribute float aLife;
        attribute float aRot;
        varying vec2 vUv;
        varying float vOpacity;
        varying float vSeed;
        varying float vLife;
        void main() {
          vUv = uv;
          vOpacity = aOpacity;
          vSeed = aSeed;
          vLife = aLife;
          float c = cos(aRot);
          float s = sin(aRot);
          vec2 rPos = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * vec2(aScale, aScale * 1.18);
          vec4 mvCenter = modelViewMatrix * vec4(aOffset, 1.0);
          mvCenter.xy += rPos;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        uniform vec3 uTint;
        uniform float uTime;
        uniform float uDim;
        varying vec2 vUv;
        varying float vOpacity;
        varying float vSeed;
        varying float vLife;

        float h21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
            mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float s = 0.0;
          float a = 0.5;
          for (int i = 0; i < 3; i++) {
            s += a * vnoise(p);
            p *= 2.04;
            a *= 0.5;
          }
          return s;
        }

        void main() {
          if (vOpacity <= 0.004) discard;
          float r = length(vUv - 0.5) * 2.0;
          if (r >= 1.0) discard;
          float radial = pow(clamp(1.0 - r, 0.0, 1.0), 1.45);
          vec2 nUv = vUv * 2.4 + vec2(vSeed * 4.3 + sin(uTime * 0.25 + vSeed) * 0.22, -uTime * 0.22 - vLife * 1.2);
          float erode = smoothstep(0.08, 0.66, fbm(nUv));
          float texA = texture2D(uTex, vUv).a;
          float alpha = clamp(radial * erode * texA * vOpacity, 0.0, 0.82);
          if (alpha <= 0.002) discard;
          // Slightly brighter on upper-left to match directional key light
          float keySide = clamp(1.0 - vUv.x * 0.35 + (1.0 - vUv.y) * 0.16, 0.72, 1.12);
          vec3 col = uTint * keySide * (1.0 - uDim * 0.45);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.steamMesh = new THREE.InstancedMesh(steamGeo, this.steamMat, this.steamCount);
    this.steamMesh.frustumCulled = false;
    this.steamMesh.renderOrder = 8;
    stage.add(this.steamMesh);
    this.disposables.push(puffTex, steamGeo, this.steamMat);
  }

  sync(sim: BambooPhysicsSimulation, snap: BambooTimelineSnapshot, elapsedSec: number): void {
    // 1. Update animated upper-left resting bamboo lid
    this.lidGroup.position.set(sim.lidX, sim.lidY, sim.lidZ);
    this.lidGroup.rotation.set(sim.lidTiltX, sim.lidYaw, sim.lidTiltZ);
    // Slightly scale lid down once perched upper-left so it reads like a natural background tier
    const s = THREE.MathUtils.lerp(1.0, 0.86, sim.lidLiftProgress);
    this.lidGroup.scale.setScalar(s);

    // Move resting lid ground contact shadow along XZ & fade as it arcs upward
    this.lidGroundShadow.position.set(sim.lidX + 0.02, 0.002, sim.lidZ + 0.03);
    this.lidGroundShadow.visible = sim.lidY < 0.7;

    // 2. Subtle slow (< 3 Hz) breathing key light intensity & outro dimming
    const breathe = 1 + Math.sin(elapsedSec * BAMBOO_FREQUENCIES_HZ.keyLightBreatheHz * Math.PI * 2) * 0.03;
    const dimMult = 1 - snap.steamTintDim * 0.48;
    this.keyLight.intensity = 2.45 * breathe * dimMult;
    this.rimLight.intensity = (1.15 + snap.steamBurstAlpha * 0.65) * dimMult;

    // 3. Push instanced steam particle attributes
    this.steamMat.uniforms.uTime.value = elapsedSec;
    this.steamMat.uniforms.uDim.value = snap.steamTintDim;

    const offsets = this.steamOffsetAttr.array as Float32Array;
    const scales = this.steamScaleAttr.array as Float32Array;
    const opacs = this.steamOpacAttr.array as Float32Array;
    const seeds = this.steamSeedAttr.array as Float32Array;
    const lives = this.steamLifeAttr.array as Float32Array;
    const rots = this.steamRotAttr.array as Float32Array;

    for (let i = 0; i < this.steamCount; i++) {
      const p = sim.steamParticles[i];
      offsets[i * 3] = p.x;
      offsets[i * 3 + 1] = p.y;
      offsets[i * 3 + 2] = p.z;
      scales[i] = p.scale;
      opacs[i] = p.active ? p.opacity : 0;
      seeds[i] = p.seed;
      lives[i] = p.life;
      rots[i] = p.rot;
    }

    this.steamOffsetAttr.needsUpdate = true;
    this.steamScaleAttr.needsUpdate = true;
    this.steamOpacAttr.needsUpdate = true;
    this.steamSeedAttr.needsUpdate = true;
    this.steamLifeAttr.needsUpdate = true;
    this.steamRotAttr.needsUpdate = true;
  }

  dispose(): void {
    this.texPack.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}
