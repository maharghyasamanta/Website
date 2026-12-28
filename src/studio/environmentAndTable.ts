/**
 * Campa Cola Can studio lighting, procedural PMREM softbox environment,
 * subdued walnut wood table with half-res planar reflection, wet ring,
 * cork coaster, 5 irregular frosted ice cubes (never blocking label),
 * tier-gated volumetric rim light shafts + 60 dust motes, and
 * full-width unclipped "CAMPA" background wordmark.
 */

import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { STUDIO_TABLE_LAYOUT, type TierSpec } from './config';
import {
  createFullWidthCampaWordTexture,
  createSoftContactShadowTexture,
  createStudioCoasterMaps,
  createStudioWoodTableMaps,
  createWetRingTexture,
} from './textures';

export interface StudioEnvironmentHandle {
  root: THREE.Group;
  lightsGroup: THREE.Group;
  wordmarkMesh: THREE.Mesh;
  pmremTexture: THREE.Texture;
  backLightDir: THREE.Vector3;
  setTableVisible: (visible: boolean) => void;
  setWordmarkOpacity: (opacity: number) => void;
  update: (elapsedSec: number, parallaxX: number, parallaxY: number, reduceEffects: boolean) => void;
  resize: (aspect: number) => void;
  dispose: () => void;
}

/** Build procedural softbox studio scene -> PMREM cubemap with strip lights L/R, overhead octabox & floor bounce. */
function buildStudioSoftboxEnv(renderer: THREE.WebGLRenderer): {
  texture: THREE.Texture;
  dispose: () => void;
} {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#0c0519');

  const stripGeo = new THREE.PlaneGeometry(1.6, 8);
  const octaGeo = new THREE.CircleGeometry(3.2, 8);
  const floorGeo = new THREE.PlaneGeometry(18, 18);

  // Cool-white rim strips behind-left & behind-right outlining both can edges
  const coolRimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#E8F0FF').multiplyScalar(1.95), side: THREE.DoubleSide });
  const rimLeft = new THREE.Mesh(stripGeo, coolRimMat);
  rimLeft.position.set(-4.2, 1.8, -3.5);
  rimLeft.lookAt(0, 1.2, 0);
  envScene.add(rimLeft);

  const rimRight = new THREE.Mesh(stripGeo, coolRimMat);
  rimRight.position.set(4.2, 1.8, -3.5);
  rimRight.lookAt(0, 1.2, 0);
  envScene.add(rimRight);

  // Warm-neutral front key softbox
  const keyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff5e8').multiplyScalar(1.5), side: THREE.DoubleSide });
  const keyBox = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 5.5), keyMat);
  keyBox.position.set(4.0, 2.5, 4.5);
  keyBox.lookAt(0, 0.8, 0);
  envScene.add(keyBox);

  // Magenta-pink kicker behind-left
  const magMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff55b8').multiplyScalar(1.75), side: THREE.DoubleSide });
  const kicker = new THREE.Mesh(stripGeo, magMat);
  kicker.position.set(-5.0, 0.6, -1.8);
  kicker.lookAt(0, 1.0, 0);
  envScene.add(kicker);

  // Overhead octabox
  const octaMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#f4eeff').multiplyScalar(1.15), side: THREE.DoubleSide });
  const octa = new THREE.Mesh(octaGeo, octaMat);
  octa.position.set(0, 6.2, 0.5);
  octa.rotation.x = Math.PI / 2;
  envScene.add(octa);

  // Subtle purple floor bounce
  const floorMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#261248'), side: THREE.DoubleSide });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.set(0, -3.0, 0);
  floor.rotation.x = -Math.PI / 2;
  envScene.add(floor);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();

  stripGeo.dispose();
  octaGeo.dispose();
  floorGeo.dispose();
  keyBox.geometry.dispose();
  coolRimMat.dispose();
  keyMat.dispose();
  magMat.dispose();
  octaMat.dispose();
  floorMat.dispose();

  return {
    texture: rt.texture,
    dispose: () => rt.dispose(),
  };
}

function buildRoundedIceCubeGeo(seed: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(0.42, 0.36, 0.42, 5, 5, 5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Soft organic pillow-rounding + subtle hand-cracked asymmetry
    const n = v.clone().normalize();
    const wobble =
      0.018 * Math.sin(v.x * 11 + seed * 1.7) +
      0.015 * Math.cos(v.y * 9 + seed * 2.3) +
      0.016 * Math.sin(v.z * 12 + seed * 3.1);
    const len = v.length();
    v.lerp(n.multiplyScalar(0.28 + wobble), 0.36);
    if (len > 0) pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createStudioEnvironmentAndTable(
  renderer: THREE.WebGLRenderer,
  spec: TierSpec,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): StudioEnvironmentHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  root.name = 'CampaStudioEnvironment';

  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'CampaStudioLights';
  root.add(lightsGroup);

  // 1) Procedural softbox PMREM environment
  const env = buildStudioSoftboxEnv(renderer);
  disposables.push(env);

  // 2) Studio Lighting Rig:
  //    Warm-neutral key + magenta-pink kicker behind-left + dual cool-white rim strips (#E8F0FF) + low fill
  const useRectArea = spec.enableRectAreaLights && !isSoftwareGl;
  if (useRectArea) {
    RectAreaLightUniformsLib.init();
    const keyArea = new THREE.RectAreaLight(0xfff4e6, 2.1, 3.2, 4.4);
    keyArea.position.set(3.4, 2.7, 3.2);
    keyArea.lookAt(0, 0.25, 0);
    lightsGroup.add(keyArea);

    const rimLeftArea = new THREE.RectAreaLight(0xe8f0ff, 2.2, 0.9, 4.6);
    rimLeftArea.position.set(-2.6, 1.65, -2.5);
    rimLeftArea.lookAt(0, 0.45, 0);
    lightsGroup.add(rimLeftArea);

    const rimRightArea = new THREE.RectAreaLight(0xe8f0ff, 2.2, 0.9, 4.6);
    rimRightArea.position.set(2.6, 1.65, -2.5);
    rimRightArea.lookAt(0, 0.45, 0);
    lightsGroup.add(rimRightArea);
  }

  const keyDir = new THREE.DirectionalLight(0xfff6eb, useRectArea ? 1.1 : 1.85);
  keyDir.position.set(3.8, 4.6, 3.4);
  keyDir.castShadow = !isSoftwareGl && spec.tier !== 'MINIMAL';
  keyDir.shadow.mapSize.set(spec.shadowMapSize, spec.shadowMapSize);
  keyDir.shadow.camera.near = 1;
  keyDir.shadow.camera.far = 14;
  keyDir.shadow.camera.left = -2.6;
  keyDir.shadow.camera.right = 2.6;
  keyDir.shadow.camera.top = 3.0;
  keyDir.shadow.camera.bottom = -2.2;
  keyDir.shadow.bias = -0.0004;
  keyDir.shadow.normalBias = 0.025;
  lightsGroup.add(keyDir);

  // Dual cool-white rim directional lights (#E8F0FF) outlining BOTH can edges cleanly
  const rimStripL = new THREE.DirectionalLight(0xe8f0ff, 1.35);
  rimStripL.position.set(-3.8, 1.4, -2.8);
  lightsGroup.add(rimStripL);

  const rimStripR = new THREE.DirectionalLight(0xe8f0ff, 1.25);
  rimStripR.position.set(3.8, 1.4, -2.6);
  lightsGroup.add(rimStripR);

  // Magenta-pink kicker behind-left for signature Campa purple contrast
  const magentaKicker = new THREE.DirectionalLight(0xff4db8, 1.1);
  magentaKicker.position.set(-3.2, 0.3, -3.5);
  lightsGroup.add(magentaKicker);

  const lowFill = new THREE.HemisphereLight(0xd9ccff, 0x221036, 0.36);
  lightsGroup.add(lowFill);

  const backLightDir = new THREE.Vector3(-0.6, 0.45, -0.7).normalize();

  // 3) Full-width unclipped "CAMPA" background wordmark (10–14% opacity, blurred, 0.3x parallax)
  const wordTex = createFullWidthCampaWordTexture(1536, 512);
  disposables.push(wordTex);
  const wordGeo = new THREE.PlaneGeometry(8.6, 2.86);
  const wordMat = new THREE.MeshBasicMaterial({
    map: wordTex,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(wordGeo, wordMat);
  const wordmarkMesh = new THREE.Mesh(wordGeo, wordMat);
  wordmarkMesh.position.set(0, 0.72, -4.6);
  wordmarkMesh.renderOrder = -20;
  root.add(wordmarkMesh);

  // 4) Subdued satin walnut wood table + optional half-res planar reflection + wet ring + cork coaster + ice
  const tableGroup = new THREE.Group();
  tableGroup.name = 'CampaStudioTable';
  const tableY = STUDIO_TABLE_LAYOUT.tableYInEnv;
  root.add(tableGroup);

  const woodMaps = createStudioWoodTableMaps(spec.tier === 'ULTRA' ? 1024 : 512, maxAnisotropy);
  disposables.push(woodMaps);
  const tableGeo = new THREE.PlaneGeometry(10.5, 6.8);
  const tableMat = new THREE.MeshPhysicalMaterial({
    map: woodMaps.map,
    normalMap: woodMaps.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: woodMaps.roughnessMap,
    roughness: 0.72,
    metalness: 0.0,
    clearcoat: 0.03,
    clearcoatRoughness: 0.85,
    envMapIntensity: 0.25,
    transparent: spec.enablePlanarReflection && !isSoftwareGl,
    opacity: spec.enablePlanarReflection && !isSoftwareGl ? 0.9 : 1.0,
  });
  disposables.push(tableGeo, tableMat);
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.rotation.x = -Math.PI / 2;
  tableMesh.position.y = tableY;
  tableMesh.receiveShadow = !isSoftwareGl;
  tableGroup.add(tableMesh);

  // Half-res blurred planar reflection beneath semi-translucent table finish (disabled on LOW / softwareGL)
  let reflector: Reflector | null = null;
  if (spec.enablePlanarReflection && !isSoftwareGl) {
    const refGeo = new THREE.PlaneGeometry(9.0, 5.5);
    reflector = new Reflector(refGeo, {
      clipBias: 0.004,
      textureWidth: 512,
      textureHeight: 288,
      color: 0x3b2c40,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = tableY - 0.003;
    tableGroup.add(reflector);
    disposables.push(refGeo, reflector);
  }

  // Embossed cork/leatherette coaster directly under can
  const coasterMaps = createStudioCoasterMaps(512, maxAnisotropy);
  disposables.push(coasterMaps);
  const coasterGeo = new THREE.CylinderGeometry(
    STUDIO_TABLE_LAYOUT.coasterRadiusUnits,
    STUDIO_TABLE_LAYOUT.coasterBottomRadiusUnits,
    STUDIO_TABLE_LAYOUT.coasterHeightUnits,
    48
  );
  const coasterMat = new THREE.MeshStandardMaterial({
    map: coasterMaps.map,
    bumpMap: coasterMaps.bumpMap,
    bumpScale: 0.015,
    roughnessMap: coasterMaps.roughnessMap,
    roughness: 0.82,
    metalness: 0.04,
  });
  disposables.push(coasterGeo, coasterMat);
  const coaster = new THREE.Mesh(coasterGeo, coasterMat);
  coaster.position.y = tableY + STUDIO_TABLE_LAYOUT.coasterHeightUnits * 0.5;
  coaster.castShadow = !isSoftwareGl;
  coaster.receiveShadow = !isSoftwareGl;
  tableGroup.add(coaster);

  // Wet ring decal & soft contact shadow grounded flush
  const wetTex = createWetRingTexture(256);
  const contactTex = createSoftContactShadowTexture(256);
  disposables.push(wetTex, contactTex);

  const wetRingGeo = new THREE.PlaneGeometry(1.75, 1.75);
  const wetRingMat = new THREE.MeshBasicMaterial({
    map: wetTex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const wetRing = new THREE.Mesh(wetRingGeo, wetRingMat);
  wetRing.rotation.x = -Math.PI / 2;
  wetRing.position.set(0, tableY + 0.003, 0);
  tableGroup.add(wetRing);
  disposables.push(wetRingGeo, wetRingMat);

  const contactGeo = new THREE.PlaneGeometry(2.2, 2.2);
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(contactGeo, contactMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, tableY + 0.044, 0);
  tableGroup.add(contactShadow);
  disposables.push(contactGeo, contactMat);

  // 5 irregular frosted ice cubes flanking the can (NEVER directly in front of the center label!)
  const iceUseTransmission = spec.enableIceTransmission && !isSoftwareGl;
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2ff,
    emissive: new THREE.Color('#1c2842'),
    emissiveIntensity: iceUseTransmission ? 0.0 : 0.16,
    roughness: iceUseTransmission ? 0.16 : 0.09,
    metalness: iceUseTransmission ? 0.02 : 0.14,
    ior: 1.31,
    thickness: iceUseTransmission ? 0.35 : 0.0,
    transmission: iceUseTransmission ? 0.88 : 0.0,
    transparent: true,
    opacity: iceUseTransmission ? 1.0 : 0.68,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    attenuationColor: new THREE.Color('#c8dcff'),
    attenuationDistance: 0.9,
    envMapIntensity: 1.65,
  });
  disposables.push(iceMat);

  STUDIO_TABLE_LAYOUT.icePlacements.forEach((p, idx) => {
    const geo = buildRoundedIceCubeGeo(idx + 3);
    disposables.push(geo);
    const cube = new THREE.Mesh(geo, iceMat);
    cube.position.set(p.x, tableY + STUDIO_TABLE_LAYOUT.iceCenterHeightFactor * p.s, p.z);
    cube.rotation.set(0.06 * (idx % 2 === 0 ? 1 : -1), p.ry, 0.04);
    cube.scale.setScalar(p.s);
    cube.castShadow = !isSoftwareGl;
    cube.receiveShadow = !isSoftwareGl;
    tableGroup.add(cube);

    // Subtle puddle halo under each ice cube
    const puddle = new THREE.Mesh(wetRingGeo, wetRingMat);
    puddle.position.set(p.x, tableY + 0.004, p.z);
    puddle.scale.setScalar(p.s * 0.44);
    puddle.rotation.x = -Math.PI / 2;
    tableGroup.add(puddle);
  });

  // 5) Tier-gated soft feathered volumetric rim light shafts (zero hard rectangular edges)
  const shaftsGroup = new THREE.Group();
  shaftsGroup.visible = spec.enableLightShafts;
  const shaftCanvas = document.createElement('canvas');
  shaftCanvas.width = 128;
  shaftCanvas.height = 256;
  const sCtx = shaftCanvas.getContext('2d');
  if (sCtx) {
    const img = sCtx.createImageData(128, 256);
    for (let y = 0; y < 256; y++) {
      const v = y / 255;
      // Smoothly fade in from top and dissolve out toward the table
      const vertFade = Math.pow(Math.sin(Math.PI * v), 1.35) * (1 - 0.35 * v);
      for (let x = 0; x < 128; x++) {
        const u = (x / 127) * 2 - 1;
        // Soft Gaussian horizontal beam falloff reaching 0 well before the edges
        const edgePin = Math.max(0, 1 - u * u);
        const horizFade = Math.exp(-3.8 * u * u) * edgePin * edgePin;
        const alpha = Math.max(0, Math.min(255, Math.round(horizFade * vertFade * 255)));
        const idx = (y * 128 + x) * 4;
        img.data[idx] = 228;
        img.data[idx + 1] = 204;
        img.data[idx + 2] = 255;
        img.data[idx + 3] = alpha;
      }
    }
    sCtx.putImageData(img, 0, 0);
  }
  const shaftTex = new THREE.CanvasTexture(shaftCanvas);
  shaftTex.needsUpdate = true;

  const shaftGeo = new THREE.PlaneGeometry(2.35, 5.8);
  const shaftMat = new THREE.MeshBasicMaterial({
    map: shaftTex,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  disposables.push(shaftTex, shaftGeo, shaftMat);
  for (let i = 0; i < 2; i++) {
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(i === 0 ? -1.85 : 1.85, 1.05, -2.55);
    shaft.rotation.z = i === 0 ? -0.34 : 0.34;
    shaftsGroup.add(shaft);
  }
  root.add(shaftsGroup);

  // 6) Rim-lit floating dust motes (60 on ULTRA/HIGH, 28 MEDIUM, 0 LOW)
  let dustPoints: THREE.Points | null = null;
  if (spec.dustMoteCount > 0) {
    const positions = new Float32Array(spec.dustMoteCount * 3);
    for (let i = 0; i < spec.dustMoteCount; i++) {
      positions[i * 3 + 0] = (((i * 73) % 100) / 100 - 0.5) * 5.2;
      positions[i * 3 + 1] = -0.8 + (((i * 41) % 100) / 100) * 3.4;
      positions[i * 3 + 2] = -2.2 + (((i * 59) % 100) / 100) * 3.4;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xf4e8ff,
      size: 0.032,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    dustPoints = new THREE.Points(dustGeo, dustMat);
    root.add(dustPoints);
    disposables.push(dustGeo, dustMat);
  }

  const resize = (aspect: number) => {
    // Keep all 5 letters of "CAMPA" comfortably visible from 320px portrait up to 2560px ultrawide
    const targetScale = aspect < 0.8 ? 0.44 : aspect < 1.15 ? 0.72 : Math.min(1.18, 0.78 + aspect * 0.14);
    wordmarkMesh.scale.setScalar(targetScale);
  };

  const update = (
    elapsedSec: number,
    parallaxX: number,
    parallaxY: number,
    reduceEffects: boolean
  ) => {
    if (!reduceEffects) {
      wordmarkMesh.position.x = -parallaxX * 0.3;
      wordmarkMesh.position.y = 0.72 + parallaxY * 0.18;
      if (dustPoints) {
        dustPoints.position.y = Math.sin(elapsedSec * 0.25) * 0.12;
        dustPoints.rotation.y = elapsedSec * 0.02;
      }
      shaftMat.opacity = 0.12 + 0.035 * Math.sin(elapsedSec * 0.5);
    } else {
      wordmarkMesh.position.set(0, 0.72, -4.6);
      if (dustPoints) dustPoints.visible = false;
    }
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
    root.removeFromParent();
  };

  return {
    root,
    lightsGroup,
    wordmarkMesh,
    pmremTexture: env.texture,
    backLightDir,
    setTableVisible: (visible: boolean) => {
      tableGroup.visible = visible;
    },
    setWordmarkOpacity: (opacity: number) => {
      wordMat.opacity = Math.max(0, Math.min(0.4, opacity));
    },
    update,
    resize,
    dispose,
  };
}
