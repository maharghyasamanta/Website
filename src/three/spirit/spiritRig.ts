import * as THREE from 'three';
import {
  clampIceCubes,
  DEFAULT_ICE_CUBES,
  DEFAULT_SPIRIT_ID,
  MAX_ICE_CUBES,
  solveSpiritLiquidLevelMm,
  SPIRIT_OPTIONS,
  type SpiritId,
} from '../../data/spiritConfig';
import {
  buildBottleCapGeometry,
  buildBottleGlassGeometry,
  buildBottleLabelGeometry,
  buildBottleLiquidGeometry,
  buildDryLeafGeometry,
  buildIceCubeGeometry,
  buildIceFrostCoreGeometry,
  buildJuniperBerryGeometry,
  buildLimeWheelGeometries,
  buildTumblerGlassGeometry,
  createMorphableLiquidColumn,
  MM_TO_UNIT,
} from './spiritGeo';
import { createSpiritTexturePack, type SpiritTexturePack } from './spiritTextures';

export interface SpiritRigHandle {
  root: THREE.Group;
  setOptions: (spirit: SpiritId, iceCubes: number, audioMuted?: boolean) => void;
  setExplodedAmount: (amount: number) => void;
  setTableModeAmount: (amount: number) => void;
  update: (elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

interface CubePose {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}

/**
 * Hand-tuned deterministic resting poses for counts 1..8 inside the rocks tumbler
 * (inner base radius 0.285, inner top radius 0.350, floor y=0.15, cube side=0.24).
 * Every cube sits strictly inside the glass cavity with organic tilts (<=12 deg) and yaws.
 */
const CUBE_POSITIONS_BY_COUNT: Record<number, readonly CubePose[]> = {
  0: [],
  1: [{ x: 0.055, y: 0.278, z: 0.032, rx: 0.14, ry: 0.24, rz: -0.11 }],
  2: [
    { x: -0.095, y: 0.275, z: 0.024, rx: 0.09, ry: 0.22, rz: 0.12 },
    { x: 0.118, y: 0.292, z: -0.038, rx: -0.11, ry: -0.19, rz: -0.14 },
  ],
  3: [
    { x: -0.105, y: 0.274, z: 0.072, rx: 0.08, ry: 0.21, rz: 0.09 },
    { x: 0.112, y: 0.282, z: 0.058, rx: -0.09, ry: -0.18, rz: -0.10 },
    { x: 0.006, y: 0.288, z: -0.126, rx: 0.12, ry: 0.14, rz: 0.06 },
  ],
  4: [
    { x: -0.108, y: 0.272, z: 0.098, rx: 0.07, ry: 0.25, rz: 0.08 },
    { x: 0.110, y: 0.286, z: 0.088, rx: -0.08, ry: -0.14, rz: -0.09 },
    { x: -0.096, y: 0.294, z: -0.106, rx: 0.10, ry: -0.22, rz: 0.07 },
    { x: 0.116, y: 0.276, z: -0.102, rx: -0.07, ry: 0.19, rz: -0.11 },
  ],
  5: [
    { x: -0.112, y: 0.272, z: 0.102, rx: 0.06, ry: 0.22, rz: 0.07 },
    { x: 0.114, y: 0.280, z: 0.096, rx: -0.07, ry: -0.16, rz: -0.08 },
    { x: -0.104, y: 0.284, z: -0.108, rx: 0.09, ry: -0.21, rz: 0.06 },
    { x: 0.112, y: 0.274, z: -0.102, rx: -0.06, ry: 0.17, rz: -0.09 },
    { x: 0.012, y: 0.506, z: 0.014, rx: 0.15, ry: 0.32, rz: -0.14 },
  ],
  6: [
    { x: -0.112, y: 0.272, z: 0.102, rx: 0.06, ry: 0.22, rz: 0.07 },
    { x: 0.114, y: 0.280, z: 0.096, rx: -0.07, ry: -0.16, rz: -0.08 },
    { x: -0.104, y: 0.284, z: -0.108, rx: 0.09, ry: -0.21, rz: 0.06 },
    { x: 0.112, y: 0.274, z: -0.102, rx: -0.06, ry: 0.17, rz: -0.09 },
    { x: -0.098, y: 0.502, z: 0.022, rx: 0.14, ry: 0.26, rz: 0.11 },
    { x: 0.114, y: 0.514, z: -0.028, rx: -0.13, ry: -0.24, rz: -0.12 },
  ],
  7: [
    { x: -0.112, y: 0.272, z: 0.102, rx: 0.06, ry: 0.22, rz: 0.07 },
    { x: 0.114, y: 0.280, z: 0.096, rx: -0.07, ry: -0.16, rz: -0.08 },
    { x: -0.104, y: 0.284, z: -0.108, rx: 0.09, ry: -0.21, rz: 0.06 },
    { x: 0.112, y: 0.274, z: -0.102, rx: -0.06, ry: 0.17, rz: -0.09 },
    { x: -0.108, y: 0.504, z: 0.072, rx: 0.11, ry: 0.20, rz: 0.09 },
    { x: 0.112, y: 0.512, z: 0.062, rx: -0.10, ry: -0.18, rz: -0.11 },
    { x: 0.004, y: 0.518, z: -0.116, rx: 0.13, ry: 0.12, rz: 0.06 },
  ],
  8: [
    { x: -0.112, y: 0.272, z: 0.102, rx: 0.06, ry: 0.22, rz: 0.07 },
    { x: 0.114, y: 0.280, z: 0.096, rx: -0.07, ry: -0.16, rz: -0.08 },
    { x: -0.104, y: 0.284, z: -0.108, rx: 0.09, ry: -0.21, rz: 0.06 },
    { x: 0.112, y: 0.274, z: -0.102, rx: -0.06, ry: 0.17, rz: -0.09 },
    { x: -0.112, y: 0.504, z: 0.092, rx: 0.09, ry: -0.15, rz: 0.08 },
    { x: 0.110, y: 0.512, z: 0.086, rx: -0.08, ry: 0.21, rz: -0.09 },
    { x: -0.102, y: 0.516, z: -0.098, rx: 0.11, ry: 0.18, rz: 0.07 },
    { x: 0.114, y: 0.508, z: -0.094, rx: -0.09, ry: -0.22, rz: -0.10 },
  ],
};

interface IceCubeSlot {
  group: THREE.Group;
  outerMesh: THREE.Mesh;
  frostCore: THREE.Mesh;
  fracturePlane: THREE.Mesh;
  active: boolean;
  dropTimer: number; // >= 0 while dropping in (0..0.45)
  fadeAlpha: number;
  currentPose: CubePose;
  targetPose: CubePose;
  phaseOffset: number;
}

interface SplashDropState {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
}

function playCrystalClinkSound() {
  try {
    if (typeof window === 'undefined') return;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;

    // Two delicate high glass-chime partials
    const freqs = [2420, 3890];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.985, now + 0.22);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.06 : 0.035, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    });

    window.setTimeout(() => {
      void ctx.close();
    }, 350);
  } catch {
    // Ignore autoplay / browser AudioContext restrictions
  }
}

export function createSpiritRig(opts: {
  maxAniso: number;
  isSoftwareGl: boolean;
  compact: boolean;
}): SpiritRigHandle {
  const { maxAniso, isSoftwareGl, compact } = opts;
  const texPack: SpiritTexturePack = createSpiritTexturePack(maxAniso, compact);

  const root = new THREE.Group();
  const stageGroup = new THREE.Group();
  // Studio mode centers the bottle+glass visually; Table mode lerps this to 0.0 flush on coaster
  stageGroup.position.set(0, -0.9, 0);
  root.add(stageGroup);

  const disposables: Array<{ dispose: () => void }> = [texPack];

  // --- Showcase-only bar environment (oiled walnut counter, bokeh back-wall, wet ring, caustic glow, dry leaves) ---
  const showcaseStageProps = new THREE.Group();
  stageGroup.add(showcaseStageProps);

  // Dark oiled walnut bar counter (#2a1a10) extending smoothly across the stage with top surface flush at y = 0
  const counterGeo = new THREE.BoxGeometry(13.6, 0.24, 5.2);
  const counterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.walnutMap,
    roughnessMap: texPack.walnutRoughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.72,
  });
  const counterMesh = new THREE.Mesh(counterGeo, counterMat);
  counterMesh.position.set(-0.2, -0.12, -0.45);
  counterMesh.receiveShadow = !isSoftwareGl;
  showcaseStageProps.add(counterMesh);
  disposables.push(counterGeo, counterMat);

  // Recessed solid bar apron underneath the walnut overhang lip so tall viewports (e.g. Scroll Story) stay grounded
  const counterApronGeo = new THREE.BoxGeometry(14.0, 3.8, 4.65);
  const counterApronMat = new THREE.MeshStandardMaterial({
    color: 0x0e0805,
    roughness: 0.9,
    metalness: 0.04,
    envMapIntensity: 0.25,
  });
  const counterApronMesh = new THREE.Mesh(counterApronGeo, counterApronMat);
  counterApronMesh.position.set(-0.2, -2.14, -0.72);
  showcaseStageProps.add(counterApronMesh);
  disposables.push(counterApronGeo, counterApronMat);

  // Soft pre-blurred warm bokeh foliage depth-of-field bar backdrop (wide & edge-feathered)
  const bokehGeo = new THREE.PlaneGeometry(18.0, 11.5);
  const bokehMat = new THREE.MeshBasicMaterial({
    map: texPack.bokehBackdropMap,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const bokehMesh = new THREE.Mesh(bokehGeo, bokehMat);
  bokehMesh.position.set(-0.2, 2.35, -3.5);
  showcaseStageProps.add(bokehMesh);
  disposables.push(bokehGeo, bokehMat);

  // Two dark dry leaves resting on the front-left corner of the walnut slab
  const leafGeo = buildDryLeafGeometry();
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.dryLeafMap,
    roughness: 0.76,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const dryLeafPositions = [
    { x: -1.42, z: 0.72, rotY: 0.42, scale: 1.0 },
    { x: -1.18, z: 0.86, rotY: -0.68, scale: 0.82 },
  ];
  dryLeafPositions.forEach((lp) => {
    const m = new THREE.Mesh(leafGeo, leafMat);
    m.position.set(lp.x, 0.008, lp.z);
    m.rotation.y = lp.rotY;
    m.scale.setScalar(lp.scale);
    showcaseStageProps.add(m);
  });
  disposables.push(leafGeo, leafMat);

  // --- Shared Glass & Liquid Materials (Dual HW Physical + SwiftShader SW Fallback) ---
  const glassMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xd8ecf5,
        transparent: true,
        opacity: 0.16,
        roughness: 0.04,
        metalness: 0.18,
        normalMap: texPack.condensationNormalMap,
        normalScale: new THREE.Vector2(0.08, 0.08),
        envMapIntensity: 1.45,
        depthWrite: false,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transmission: 1.0,
        ior: 1.5,
        roughness: 0.04,
        roughnessMap: texPack.condensationRoughnessMap,
        normalMap: texPack.condensationNormalMap,
        normalScale: new THREE.Vector2(0.08, 0.08),
        thickness: 0.16,
        attenuationColor: new THREE.Color('#ebf5f2'),
        attenuationDistance: 4.5,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        specularIntensity: 1.0,
        envMapIntensity: 1.5,
        depthWrite: false,
      });

  const heavyBaseMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xc2dce6,
        transparent: true,
        opacity: 0.38,
        roughness: 0.04,
        metalness: 0.22,
        envMapIntensity: 1.75,
      })
    : glassMat;

  const initSpec = SPIRIT_OPTIONS[DEFAULT_SPIRIT_ID];
  const tumblerLiquidMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color(initSpec.softwareGlColor),
        transparent: true,
        opacity: initSpec.softwareGlOpacity,
        roughness: 0.06,
        metalness: 0.05,
        envMapIntensity: 0.65,
        depthWrite: false,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(initSpec.liquidColor),
        transmission: 1.0,
        ior: initSpec.ior,
        roughness: 0.02,
        thickness: 0.46,
        attenuationColor: new THREE.Color(initSpec.attenuationColor),
        attenuationDistance: initSpec.attenuationDistance * 10,
        specularIntensity: 1.0,
        envMapIntensity: 1.4,
      });

  const bottleLiquidMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color(initSpec.bottleLiquidColor),
        transparent: true,
        opacity: initSpec.id === 'vodka' || initSpec.id === 'gin' ? 0.16 : 0.88,
        roughness: 0.06,
        metalness: 0.04,
        envMapIntensity: 0.55,
        depthWrite: false,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(initSpec.bottleLiquidColor),
        transmission: 1.0,
        ior: initSpec.ior,
        roughness: 0.02,
        thickness: 0.56,
        attenuationColor: new THREE.Color(initSpec.bottleAttenuationColor),
        attenuationDistance: initSpec.bottleAttenuationDistance * 10,
        specularIntensity: 1.0,
        envMapIntensity: 1.4,
      });

  disposables.push(glassMat, tumblerLiquidMat, bottleLiquidMat);
  if (heavyBaseMat !== glassMat) disposables.push(heavyBaseMat);

  // --- 1. HERO ROCKS TUMBLER GROUP (Foreground-Right) ---
  const tumblerGroup = new THREE.Group();
  tumblerGroup.position.set(0.36, 0, 0.24);
  stageGroup.add(tumblerGroup);

  // Wet ring decal & subtle floor caustic under tumbler
  const wetRingGeo = new THREE.PlaneGeometry(0.92, 0.92);
  wetRingGeo.rotateX(-Math.PI / 2);
  const wetRingMat = new THREE.MeshBasicMaterial({
    map: texPack.wetRingMap,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const wetRingMesh = new THREE.Mesh(wetRingGeo, wetRingMat);
  wetRingMesh.position.set(0.36, 0.002, 0.24);
  showcaseStageProps.add(wetRingMesh);

  const causticGeo = new THREE.PlaneGeometry(0.96, 0.96);
  causticGeo.rotateX(-Math.PI / 2);
  const causticMat = new THREE.MeshBasicMaterial({
    color: 0xffa042,
    map: texPack.wetRingMap,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const causticMesh = new THREE.Mesh(causticGeo, causticMat);
  causticMesh.position.set(0.39, 0.003, 0.28);
  showcaseStageProps.add(causticMesh);
  disposables.push(wetRingGeo, wetRingMat, causticGeo, causticMat);

  // Heavy optical bottom crystal prism insert inside the 15 mm glass base
  const baseCrystalGeo = new THREE.CylinderGeometry(0.268, 0.260, 0.118, 36);
  const baseCrystalMesh = new THREE.Mesh(baseCrystalGeo, heavyBaseMat);
  baseCrystalMesh.position.y = 0.066;
  baseCrystalMesh.renderOrder = 1;
  tumblerGroup.add(baseCrystalMesh);
  disposables.push(baseCrystalGeo);

  // Dynamic morphable spirit liquid column
  const liquidColumn = createMorphableLiquidColumn(compact ? 48 : 64);
  const liquidMesh = new THREE.Mesh(liquidColumn.geometry, tumblerLiquidMat);
  liquidMesh.renderOrder = 2;
  tumblerGroup.add(liquidMesh);
  disposables.push(liquidColumn.geometry);

  // Crisp luminous surface meniscus ring so clear spirits (Vodka/Gin) always read visibly
  const meniscusGeo = new THREE.TorusGeometry(0.305, 0.006, 12, 56);
  meniscusGeo.rotateX(Math.PI / 2);
  const meniscusMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.58,
    roughness: 0.05,
    metalness: 0.18,
    envMapIntensity: 2.0,
    depthWrite: false,
  });
  const meniscusMesh = new THREE.Mesh(meniscusGeo, meniscusMat);
  meniscusMesh.renderOrder = 4;
  tumblerGroup.add(meniscusMesh);
  disposables.push(meniscusGeo, meniscusMat);

  // Expanding concentric surface ripple ring triggered when an ice cube drops in
  const rippleGeo = new THREE.RingGeometry(0.04, 0.068, 40);
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
  rippleMesh.visible = false;
  rippleMesh.renderOrder = 5;
  tumblerGroup.add(rippleMesh);
  disposables.push(rippleGeo, rippleMat);

  // Outer hollow thick-walled crystal tumbler shell
  const tumblerGeo = buildTumblerGlassGeometry(compact ? 48 : 72);
  const tumblerMesh = new THREE.Mesh(tumblerGeo, glassMat);
  tumblerMesh.renderOrder = 6;
  tumblerMesh.castShadow = !isSoftwareGl;
  tumblerGroup.add(tumblerMesh);
  disposables.push(tumblerGeo);

  // --- 2. ICE CUBES (0..8 pre-allocated slots + internal frost cores + fissure wafers + air bubbles) ---
  const iceClusterGroup = new THREE.Group();
  tumblerGroup.add(iceClusterGroup);

  const iceMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xdff2ff,
        transparent: true,
        opacity: 0.62,
        roughness: 0.08,
        metalness: 0.12,
        envMapIntensity: 1.5,
        depthWrite: false,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transmission: 1.0,
        ior: 1.31,
        roughness: 0.08,
        thickness: 0.24,
        attenuationColor: new THREE.Color('#e6f4ff'),
        attenuationDistance: 2.2,
        clearcoat: 0.9,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.55,
      });

  const frostCoreMat = new THREE.MeshStandardMaterial({
    color: 0xf4faff,
    map: texPack.iceFrostCoreMap,
    transparent: true,
    opacity: 0.28,
    roughness: 0.44,
    metalness: 0.0,
    depthWrite: false,
  });

  const fractureMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const frostCoreGeo = buildIceFrostCoreGeometry();
  const fractureGeo = new THREE.PlaneGeometry(0.145, 0.145);
  disposables.push(iceMat, frostCoreMat, fractureMat, frostCoreGeo, fractureGeo);

  const iceSlots: IceCubeSlot[] = [];
  for (let i = 0; i < MAX_ICE_CUBES; i++) {
    const slotGroup = new THREE.Group();
    const cubeGeo = buildIceCubeGeometry(i);
    disposables.push(cubeGeo);

    const outerMesh = new THREE.Mesh(cubeGeo, iceMat);
    outerMesh.renderOrder = 3;
    const frostCore = new THREE.Mesh(frostCoreGeo, frostCoreMat);
    frostCore.renderOrder = 2;
    const fracturePlane = new THREE.Mesh(fractureGeo, fractureMat);
    fracturePlane.rotation.set(0.62 + i * 0.4, 0.45 + i * 0.3, 0.3);
    fracturePlane.renderOrder = 2;

    slotGroup.add(frostCore, fracturePlane, outerMesh);
    slotGroup.visible = false;
    iceClusterGroup.add(slotGroup);

    iceSlots.push({
      group: slotGroup,
      outerMesh,
      frostCore,
      fracturePlane,
      active: false,
      dropTimer: -1,
      fadeAlpha: 0,
      currentPose: { x: 0, y: 0.28, z: 0, rx: 0, ry: 0, rz: 0 },
      targetPose: { x: 0, y: 0.28, z: 0, rx: 0, ry: 0, rz: 0 },
      phaseOffset: i * 1.15,
    });
  }

  // Instanced trapped air micro-bubbles inside the 8 ice cubes (32 bubbles total)
  const bubbleCount = 32;
  const airBubbleGeo = new THREE.SphereGeometry(0.0085, 8, 8);
  const airBubbleMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.62,
  });
  const airBubblesInstanced = new THREE.InstancedMesh(airBubbleGeo, airBubbleMat, bubbleCount);
  airBubblesInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  airBubblesInstanced.renderOrder = 3;
  iceClusterGroup.add(airBubblesInstanced);
  disposables.push(airBubbleGeo, airBubbleMat);

  const bubbleOffsets = Array.from({ length: bubbleCount }, (_, i) => ({
    cubeIdx: i % MAX_ICE_CUBES,
    ox: (((i * 37) % 100) / 100 - 0.5) * 0.11,
    oy: (((i * 53) % 100) / 100 - 0.5) * 0.11,
    oz: (((i * 71) % 100) / 100 - 0.5) * 0.11,
    scale: 0.6 + (((i * 19) % 100) / 100) * 0.75,
  }));

  // --- Transient splash droplets on ice add ---
  const splashCount = 8;
  const splashGeo = new THREE.SphereGeometry(0.011, 8, 8);
  const splashMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    roughness: 0.06,
    metalness: 0.12,
  });
  const splashInstanced = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
  splashInstanced.visible = false;
  splashInstanced.renderOrder = 7;
  tumblerGroup.add(splashInstanced);
  disposables.push(splashGeo, splashMat);

  const splashDrops: SplashDropState[] = Array.from({ length: splashCount }, () => ({
    active: false,
    life: 0,
    maxLife: 0.42,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    scale: 1,
  }));

  // --- 3. GIN BOTANICAL GARNISH (Lime Wheel on Rim + 3 Floating Juniper Berries) ---
  const ginGarnishGroup = new THREE.Group();
  tumblerGroup.add(ginGarnishGroup);

  const { pulpDiscGeo, rindGeo } = buildLimeWheelGeometries();
  const limePulpMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.limeSliceMap,
    alphaMap: texPack.limeSliceAlphaMap,
    transparent: true,
    alphaTest: 0.08,
    roughness: 0.24,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const limeRindMat = new THREE.MeshStandardMaterial({
    color: 0x2c6e1b,
    roughness: 0.56,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const limeWheelGroup = new THREE.Group();
  const pulpMesh = new THREE.Mesh(pulpDiscGeo, limePulpMat);
  const rindMesh = new THREE.Mesh(rindGeo, limeRindMat);
  limeWheelGroup.add(pulpMesh, rindMesh);
  limeWheelGroup.position.set(0.32, 0.945, 0.08);
  limeWheelGroup.rotation.set(0.92, -0.35, -0.48);
  limeWheelGroup.renderOrder = 7;
  ginGarnishGroup.add(limeWheelGroup);
  disposables.push(pulpDiscGeo, rindGeo, limePulpMat, limeRindMat);

  const juniperGeo = buildJuniperBerryGeometry();
  const juniperMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.juniperMap,
    roughness: 0.68,
    metalness: 0.04,
  });
  const juniperAnchors = [
    { x: -0.15, z: 0.12, phase: 0.4, scale: 1.28 },
    { x: 0.14, z: -0.13, phase: 2.1, scale: 1.18 },
    { x: -0.02, z: -0.16, phase: 4.0, scale: 1.15 },
  ];
  const juniperMeshes = juniperAnchors.map((ja) => {
    const jm = new THREE.Mesh(juniperGeo, juniperMat);
    jm.position.set(ja.x, 0.42, ja.z);
    jm.scale.setScalar(ja.scale);
    jm.renderOrder = 3;
    ginGarnishGroup.add(jm);
    return jm;
  });
  disposables.push(juniperGeo, juniperMat);

  // --- 4. CRAFT SPIRIT BOTTLE (Behind-Left) ---
  const bottleGroup = new THREE.Group();
  bottleGroup.position.set(-0.84, 0, -0.5);
  bottleGroup.rotation.y = 0.28;
  stageGroup.add(bottleGroup);

  const bottleLiquidGeo = buildBottleLiquidGeometry(compact ? 36 : 48);
  const bottleLiquidMesh = new THREE.Mesh(bottleLiquidGeo, bottleLiquidMat);
  bottleLiquidMesh.renderOrder = 2;
  bottleGroup.add(bottleLiquidMesh);
  disposables.push(bottleLiquidGeo);

  const bottleGlassGeo = buildBottleGlassGeometry(compact ? 40 : 64);
  const bottleGlassMesh = new THREE.Mesh(bottleGlassGeo, glassMat);
  bottleGlassMesh.renderOrder = 4;
  bottleGlassMesh.castShadow = !isSoftwareGl;
  bottleGroup.add(bottleGlassMesh);
  disposables.push(bottleGlassGeo);

  // Textured cream cotton paper bottle label (~1.2 deg subtle tilt, curled top-right corner)
  const bottleLabelGeo = buildBottleLabelGeometry();
  const bottleLabelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.labelMaps[DEFAULT_SPIRIT_ID],
    normalMap: texPack.labelNormalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: texPack.labelRoughnessMap,
    roughness: 1.0,
    metalness: 0.08,
    side: THREE.DoubleSide,
    envMapIntensity: 0.85,
  });
  const bottleLabelMesh = new THREE.Mesh(bottleLabelGeo, bottleLabelMat);
  bottleLabelMesh.position.set(0, 1.15, 0);
  bottleLabelMesh.rotation.z = 0.021; // ~1.2 deg slight hand-applied imperfection
  bottleLabelMesh.renderOrder = 5;
  bottleGroup.add(bottleLabelMesh);
  disposables.push(bottleLabelGeo, bottleLabelMat);

  // Matte black ribbed screw cap + lower tamper ring
  const bottleCapGroup = new THREE.Group();
  const { capGeo, tamperRingGeo } = buildBottleCapGeometry(compact ? 32 : 48);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x16161a,
    roughness: 0.56,
    metalness: 0.16,
    envMapIntensity: 0.85,
  });
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.y = 2.86;
  const tamperRingMesh = new THREE.Mesh(tamperRingGeo, capMat);
  tamperRingMesh.position.y = 2.685;
  bottleCapGroup.add(capMesh, tamperRingMesh);
  bottleGroup.add(bottleCapGroup);
  disposables.push(capGeo, tamperRingGeo, capMat);

  // --- Runtime Animation State ---
  let targetSpirit: SpiritId = DEFAULT_SPIRIT_ID;
  let targetIce = DEFAULT_ICE_CUBES;
  let audioMuted = true;
  let explodedAmount = 0;
  let tableModeAmount = 0;

  let currentLevelMm = solveSpiritLiquidLevelMm(DEFAULT_ICE_CUBES);
  let targetLevelMm = currentLevelMm;

  const curLiquidColor = new THREE.Color(
    isSoftwareGl ? initSpec.softwareGlColor : initSpec.liquidColor
  );
  const tgtLiquidColor = curLiquidColor.clone();
  const curAttenColor = new THREE.Color(initSpec.attenuationColor);
  const tgtAttenColor = curAttenColor.clone();
  const curBottleColor = new THREE.Color(initSpec.bottleLiquidColor);
  const tgtBottleColor = curBottleColor.clone();
  const curBottleAtten = new THREE.Color(initSpec.bottleAttenuationColor);
  const tgtBottleAtten = curBottleAtten.clone();

  let curOpacity = initSpec.softwareGlOpacity;
  let tgtOpacity = initSpec.softwareGlOpacity;
  let curBottleOpacity = initSpec.id === 'vodka' || initSpec.id === 'gin' ? 0.16 : 0.88;
  let tgtBottleOpacity = curBottleOpacity;
  let curAttenDist = initSpec.attenuationDistance * 10;
  let tgtAttenDist = curAttenDist;
  let curIor = initSpec.ior;
  let tgtIor = curIor;

  let garnishBlend = initSpec.hasGarnish ? 1 : 0;
  let rippleAge = -1;

  const _dummy = new THREE.Object3D();
  const _causticTarget = new THREE.Color('#ff9d3b');

  // Seed initial active ice cubes immediately so initial render shows 2 cubes
  const syncIceSlots = (nextIce: number, animateDrop: boolean) => {
    const poses = CUBE_POSITIONS_BY_COUNT[nextIce] ?? [];
    for (let i = 0; i < MAX_ICE_CUBES; i++) {
      const slot = iceSlots[i];
      if (i < nextIce) {
        const pose = poses[i] ?? poses[poses.length - 1];
        const newlyAdded = !slot.active;
        slot.active = true;
        slot.targetPose = pose;
        if (newlyAdded) {
          slot.group.visible = true;
          slot.fadeAlpha = 1;
          if (animateDrop) {
            slot.dropTimer = 0;
            slot.currentPose = { ...pose, y: 1.04 };
          } else {
            slot.dropTimer = -1;
            slot.currentPose = { ...pose };
          }
        }
      } else {
        slot.active = false;
        slot.dropTimer = -1;
        if (!animateDrop) {
          slot.fadeAlpha = 0;
          slot.group.visible = false;
        }
      }
    }
  };
  syncIceSlots(DEFAULT_ICE_CUBES, false);
  liquidColumn.setLevelMm(currentLevelMm);
  meniscusMesh.position.y =
    0.15 + Math.max(0.06, currentLevelMm * MM_TO_UNIT) + 0.004;

  const triggerSplashAndRipple = () => {
    rippleAge = 0;
    rippleMesh.visible = true;
    const surfY = 0.15 + currentLevelMm * MM_TO_UNIT + 0.006;
    for (let i = 0; i < splashCount; i++) {
      const d = splashDrops[i];
      const ang = (i / splashCount) * Math.PI * 2 + i * 0.35;
      const spd = 0.18 + ((i * 29) % 10) * 0.015;
      d.active = true;
      d.life = 0;
      d.maxLife = 0.36 + (i % 3) * 0.05;
      d.x = Math.cos(ang) * 0.04;
      d.y = surfY;
      d.z = Math.sin(ang) * 0.04;
      d.vx = Math.cos(ang) * spd;
      d.vy = 0.56 + (i % 4) * 0.09;
      d.vz = Math.sin(ang) * spd;
      d.scale = 0.7 + (i % 3) * 0.25;
    }
    splashInstanced.visible = true;
  };

  const setOptions = (spirit: SpiritId, nextIceRaw: number, nextAudioMuted: boolean = true) => {
    audioMuted = nextAudioMuted;
    const nextIce = clampIceCubes(nextIceRaw);
    const prevIce = targetIce;
    const spiritChanged = spirit !== targetSpirit;
    const iceChanged = nextIce !== prevIce;

    targetSpirit = spirit;
    targetIce = nextIce;
    targetLevelMm = solveSpiritLiquidLevelMm(nextIce);

    if (spiritChanged) {
      const spec = SPIRIT_OPTIONS[spirit];
      bottleLabelMat.map = texPack.labelMaps[spirit];
      bottleLabelMat.needsUpdate = true;

      tgtLiquidColor.set(isSoftwareGl ? spec.softwareGlColor : spec.liquidColor);
      tgtAttenColor.set(spec.attenuationColor);
      tgtBottleColor.set(spec.bottleLiquidColor);
      tgtBottleAtten.set(spec.bottleAttenuationColor);
      tgtOpacity = spec.softwareGlOpacity;
      tgtBottleOpacity = spec.id === 'vodka' || spec.id === 'gin' ? 0.16 : 0.88;
      tgtAttenDist = spec.attenuationDistance * 10;
      tgtIor = spec.ior;
    }

    if (iceChanged) {
      const addedCube = nextIce > prevIce;
      syncIceSlots(nextIce, true);
      if (addedCube) {
        triggerSplashAndRipple();
        if (!audioMuted) {
          playCrystalClinkSound();
        }
      }
    }
  };

  const setExplodedAmount = (amount: number) => {
    explodedAmount = Math.max(0, Math.min(1, amount));
  };

  const setTableModeAmount = (amount: number) => {
    tableModeAmount = Math.max(0, Math.min(1, amount));
  };

  const update = (elapsedSec: number, dtRaw: number) => {
    const maxStep = isSoftwareGl ? 0.24 : 0.05;
    const dt = Math.min(maxStep, Math.max(0.001, dtRaw));
    const dampFast = 1 - Math.exp(-8.5 * dt);
    const dampColor = 1 - Math.exp(-6.5 * dt);

    // 1. Stage positioning (Studio elevated showcase center vs flush on coaster in Table Mode)
    stageGroup.position.y = THREE.MathUtils.lerp(-0.9, 0.0, tableModeAmount);
    showcaseStageProps.visible = tableModeAmount < 0.35;

    // 2. Exploded Anatomy Layering vs Table Mode grounding
    const tExplode = explodedAmount;
    tumblerGroup.position.set(
      THREE.MathUtils.lerp(0.32, 0.14, tableModeAmount) + 0.22 * tExplode,
      0.04 * tExplode,
      THREE.MathUtils.lerp(0.24, 0.12, tableModeAmount)
    );
    liquidMesh.position.y = 0.22 * tExplode;
    meniscusMesh.position.y =
      0.15 + Math.max(0.06, currentLevelMm * MM_TO_UNIT) + 0.004 + 0.22 * tExplode;
    iceClusterGroup.position.y = 0.56 * tExplode;
    ginGarnishGroup.position.y = 0.32 * tExplode;

    // In Table Mode, bottle rests just behind-left of the coaster directly on the walnut table top (y = -0.05)
    bottleGroup.position.set(
      THREE.MathUtils.lerp(-0.76, -0.68, tableModeAmount) - 0.16 * tExplode,
      THREE.MathUtils.lerp(0.0, -0.045, tableModeAmount) + 0.08 * tExplode,
      THREE.MathUtils.lerp(-0.42, -0.40, tableModeAmount)
    );
    bottleCapGroup.position.y = 0.68 * tExplode;

    // 3. Smooth Liquid Displacement + Crossfade Spirit Optical Properties
    if (Math.abs(currentLevelMm - targetLevelMm) > 0.01) {
      currentLevelMm += (targetLevelMm - currentLevelMm) * dampFast;
      liquidColumn.setLevelMm(currentLevelMm);
    }
    const surfY = 0.15 + Math.max(0.06, currentLevelMm * MM_TO_UNIT);
    const rAtSurf =
      0.285 + ((0.35 - 0.285) * Math.max(0, surfY - 0.15)) / 0.8;
    meniscusMesh.scale.setScalar((rAtSurf - 0.004) / 0.305);

    curLiquidColor.lerp(tgtLiquidColor, dampColor);
    curAttenColor.lerp(tgtAttenColor, dampColor);
    curBottleColor.lerp(tgtBottleColor, dampColor);
    curBottleAtten.lerp(tgtBottleAtten, dampColor);
    curOpacity += (tgtOpacity - curOpacity) * dampColor;
    curBottleOpacity += (tgtBottleOpacity - curBottleOpacity) * dampColor;
    curAttenDist += (tgtAttenDist - curAttenDist) * dampColor;
    curIor += (tgtIor - curIor) * dampColor;

    tumblerLiquidMat.color.copy(curLiquidColor);
    bottleLiquidMat.color.copy(curBottleColor);
    if (isSoftwareGl) {
      tumblerLiquidMat.opacity = curOpacity;
      bottleLiquidMat.opacity = curBottleOpacity;
    } else {
      const tw = tumblerLiquidMat as THREE.MeshPhysicalMaterial;
      const bw = bottleLiquidMat as THREE.MeshPhysicalMaterial;
      tw.attenuationColor.copy(curAttenColor);
      tw.attenuationDistance = curAttenDist;
      tw.ior = curIor;
      bw.attenuationColor.copy(curBottleAtten);
      bw.attenuationDistance = curAttenDist * 0.85;
      bw.ior = curIor;
    }

    // Tint floor caustic glow with spirit hue
    _causticTarget.set(
      targetSpirit === 'rum'
        ? '#ff8c2e'
        : targetSpirit === 'whisky'
        ? '#ffba52'
        : targetSpirit === 'gin'
        ? '#cdebd8'
        : '#d4e6f8'
    );
    causticMat.color.lerp(_causticTarget, dampColor);
    causticMat.opacity = targetSpirit === 'vodka' || targetSpirit === 'gin' ? 0.14 : 0.24;

    // 4. Ice Cube Drop / Float / Removal Animation & Bubble Placement
    let anyBubbleVisible = false;
    for (let i = 0; i < MAX_ICE_CUBES; i++) {
      const slot = iceSlots[i];
      if (!slot.active && slot.fadeAlpha <= 0.01) {
        slot.group.visible = false;
        continue;
      }

      if (slot.active) {
        slot.fadeAlpha = Math.min(1, slot.fadeAlpha + dt * 5.0);
        if (slot.dropTimer >= 0) {
          slot.dropTimer += dt;
          const dur = 0.45;
          const p = Math.min(1, slot.dropTimer / dur);
          // Ease-in drop + 1 subtle damped splash bounce
          const easeY =
            p < 0.72
              ? (p / 0.72) * (p / 0.72)
              : 1 - Math.sin(((p - 0.72) / 0.28) * Math.PI) * 0.075;
          const dropY = THREE.MathUtils.lerp(1.04, slot.targetPose.y, easeY);
          slot.currentPose.x += (slot.targetPose.x - slot.currentPose.x) * dampFast;
          slot.currentPose.y = dropY;
          slot.currentPose.z += (slot.targetPose.z - slot.currentPose.z) * dampFast;
          if (p >= 1) slot.dropTimer = -1;
        } else {
          slot.currentPose.x += (slot.targetPose.x - slot.currentPose.x) * dampFast;
          slot.currentPose.y += (slot.targetPose.y - slot.currentPose.y) * dampFast;
          slot.currentPose.z += (slot.targetPose.z - slot.currentPose.z) * dampFast;
        }
        slot.currentPose.rx += (slot.targetPose.rx - slot.currentPose.rx) * dampFast;
        slot.currentPose.ry += (slot.targetPose.ry - slot.currentPose.ry) * dampFast;
        slot.currentPose.rz += (slot.targetPose.rz - slot.currentPose.rz) * dampFast;
      } else {
        slot.fadeAlpha = Math.max(0, slot.fadeAlpha - dt * 4.5);
        slot.currentPose.y += dt * 0.85;
        if (slot.fadeAlpha <= 0.01) {
          slot.group.visible = false;
        }
      }

      const bob =
        slot.active && slot.dropTimer < 0
          ? Math.sin(elapsedSec * 1.45 + slot.phaseOffset) * 0.003
          : 0;
      const fanOut = tExplode * 0.14;
      const fanAngle = (i / Math.max(1, targetIce)) * Math.PI * 2;
      slot.group.position.set(
        slot.currentPose.x + Math.cos(fanAngle) * fanOut,
        slot.currentPose.y + bob + (i >= 4 ? 0.12 * tExplode : 0),
        slot.currentPose.z + Math.sin(fanAngle) * fanOut
      );
      slot.group.rotation.set(
        slot.currentPose.rx,
        slot.currentPose.ry,
        slot.currentPose.rz
      );
      slot.group.scale.setScalar(Math.max(0.01, slot.fadeAlpha));
      if (slot.fadeAlpha > 0.02) anyBubbleVisible = true;
    }

    airBubblesInstanced.visible = anyBubbleVisible;
    if (anyBubbleVisible) {
      for (let i = 0; i < bubbleCount; i++) {
        const b = bubbleOffsets[i];
        const slot = iceSlots[b.cubeIdx];
        if (!slot.group.visible || slot.fadeAlpha <= 0.08) {
          _dummy.scale.setScalar(0);
          _dummy.updateMatrix();
          airBubblesInstanced.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        _dummy.position.set(
          slot.group.position.x + b.ox * slot.fadeAlpha,
          slot.group.position.y + b.oy * slot.fadeAlpha,
          slot.group.position.z + b.oz * slot.fadeAlpha
        );
        _dummy.scale.setScalar(b.scale * slot.fadeAlpha);
        _dummy.updateMatrix();
        airBubblesInstanced.setMatrixAt(i, _dummy.matrix);
      }
      airBubblesInstanced.instanceMatrix.needsUpdate = true;
    }

    // 5. Expanding Concentric Surface Ripple + Splash Droplets
    if (rippleAge >= 0) {
      rippleAge += dt;
      const frac = rippleAge / 0.65;
      if (frac >= 1) {
        rippleAge = -1;
        rippleMesh.visible = false;
      } else {
        rippleMesh.position.y = surfY + 0.005 + 0.22 * tExplode;
        rippleMesh.scale.setScalar(0.8 + frac * 4.2);
        rippleMat.opacity = (1 - frac) * 0.45;
      }
    }

    let anySplash = false;
    for (let i = 0; i < splashCount; i++) {
      const d = splashDrops[i];
      if (!d.active) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        splashInstanced.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      d.life += dt;
      if (d.life >= d.maxLife) {
        d.active = false;
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        splashInstanced.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      anySplash = true;
      d.vy -= 3.4 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      const fade = 1 - d.life / d.maxLife;
      _dummy.position.set(d.x, d.y + 0.22 * tExplode, d.z);
      _dummy.scale.setScalar(d.scale * fade);
      _dummy.updateMatrix();
      splashInstanced.setMatrixAt(i, _dummy.matrix);
    }
    splashInstanced.visible = anySplash;
    if (anySplash) {
      splashInstanced.instanceMatrix.needsUpdate = true;
    }

    // 6. Gin Lime Wheel & Juniper Berries Smooth Toggle
    const targetGarnish = SPIRIT_OPTIONS[targetSpirit].hasGarnish ? 1 : 0;
    garnishBlend += (targetGarnish - garnishBlend) * dampFast;
    ginGarnishGroup.visible = garnishBlend > 0.02;
    if (ginGarnishGroup.visible) {
      limeWheelGroup.scale.setScalar(garnishBlend);
      juniperAnchors.forEach((ja, idx) => {
        const jm = juniperMeshes[idx];
        const floatY = surfY - 0.018 + Math.sin(elapsedSec * 1.6 + ja.phase) * 0.004;
        jm.position.y = floatY + 0.22 * tExplode;
        jm.scale.setScalar(ja.scale * garnishBlend);
      });
    }
  };

  return {
    root,
    setOptions,
    setExplodedAmount,
    setTableModeAmount,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
