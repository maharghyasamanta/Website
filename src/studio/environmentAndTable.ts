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
  isReflectionActive: () => boolean;
  isIceVisible: () => boolean;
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
  // Smooth superellipsoid sculpted cube — organic melted edges, zero boxy corners
  const geo = new THREE.BoxGeometry(0.42, 0.36, 0.42, 12, 12, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const p = 3.1;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ax = Math.abs(v.x / 0.21);
    const ay = Math.abs(v.y / 0.18);
    const az = Math.abs(v.z / 0.21);
    const normP = Math.pow(Math.pow(ax, p) + Math.pow(ay, p) + Math.pow(az, p), 1 / p) || 1;
    v.x /= normP;
    v.y /= normP;
    v.z /= normP;
    // Gentle organic hand-cracked melt undulation
    const wobble =
      0.016 * Math.sin(v.x * 13 + seed * 1.7) +
      0.012 * Math.cos(v.y * 11 + seed * 2.3) +
      0.014 * Math.sin(v.z * 14 + seed * 3.1);
    const s = 1 + wobble * 1.8;
    pos.setXYZ(i, v.x * s, v.y * (1 + wobble * 0.9), v.z * s);
  }
  geo.computeVertexNormals();
  return geo;
}

const BlurredTableReflectorShader = {
  uniforms: {
    color: { value: new THREE.Color(0x4b3a52) },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    uResolution: { value: new THREE.Vector2(1024, 576) },
    uOpacity: { value: 0.22 },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vUvRef;
    varying vec2 vPlaneUv;
    void main() {
      vPlaneUv = uv;
      vUvRef = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uOpacity;
    varying vec4 vUvRef;
    varying vec2 vPlaneUv;

    // Interleaved gradient noise dither removes 8-bit reflection banding
    float ign(vec2 p) {
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    }

    void main() {
      vec2 baseUv = vUvRef.xy / max(0.0001, vUvRef.w);
      vec2 centered = vPlaneUv - 0.5;
      float radial = length(centered * vec2(2.2, 2.0));
      float distFade = 1.0 - smoothstep(0.18, 0.92, radial);
      if (distFade <= 0.001) discard;

      // Roughness-based 9-tap soft blur expanding slightly with distance from can center
      float blurPx = mix(2.0, 6.2, smoothstep(0.05, 0.65, radial));
      vec2 texel = blurPx / max(vec2(1.0), uResolution);
      vec3 sum = texture2D(tDiffuse, baseUv).rgb * 0.24;
      sum += texture2D(tDiffuse, baseUv + vec2(texel.x, 0.0)).rgb * 0.12;
      sum += texture2D(tDiffuse, baseUv - vec2(texel.x, 0.0)).rgb * 0.12;
      sum += texture2D(tDiffuse, baseUv + vec2(0.0, texel.y)).rgb * 0.12;
      sum += texture2D(tDiffuse, baseUv - vec2(0.0, texel.y)).rgb * 0.12;
      sum += texture2D(tDiffuse, baseUv + texel).rgb * 0.07;
      sum += texture2D(tDiffuse, baseUv - texel).rgb * 0.07;
      sum += texture2D(tDiffuse, baseUv + vec2(texel.x, -texel.y)).rgb * 0.07;
      sum += texture2D(tDiffuse, baseUv + vec2(-texel.x, texel.y)).rgb * 0.07;

      float dither = (ign(gl_FragCoord.xy) - 0.5) / 255.0;
      vec3 finalCol = sum * color + dither;
      gl_FragColor = vec4(max(finalCol, 0.0), distFade * uOpacity);
    }
  `,
};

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

  // Ambient + hemisphere bounce floor so no hibiscus leaf, calyx, or underside ever renders pure black
  const lowFill = new THREE.HemisphereLight(0xe4d9ff, 0x5f4378, 0.78);
  lightsGroup.add(lowFill);
  const ambientFloor = new THREE.AmbientLight(0xf3ecff, 0.24);
  lightsGroup.add(ambientFloor);

  const backLightDir = new THREE.Vector3(-0.6, 0.45, -0.7).normalize();

  // 3) Full-width unclipped "CAMPA" background wordmark positioned cleanly above can shoulders
  const wordTex = createFullWidthCampaWordTexture(1536, 384);
  disposables.push(wordTex);
  const wordGeo = new THREE.PlaneGeometry(9.8, 2.45);
  const wordMat = new THREE.MeshBasicMaterial({
    map: wordTex,
    transparent: true,
    opacity: 0.045,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(wordGeo, wordMat);
  const wordmarkMesh = new THREE.Mesh(wordGeo, wordMat);
  wordmarkMesh.position.set(0, 1.72, -4.6);
  wordmarkMesh.renderOrder = -20;
  root.add(wordmarkMesh);

  // 4) Subdued satin walnut wood table spanning completely edge-to-edge at 1440x900 & 2560x980
  const tableGroup = new THREE.Group();
  tableGroup.name = 'CampaStudioTable';
  const tableY = STUDIO_TABLE_LAYOUT.tableYInEnv;
  root.add(tableGroup);

  const woodMaps = createStudioWoodTableMaps(spec.tier === 'ULTRA' ? 1024 : 512, maxAnisotropy);
  woodMaps.map.repeat.set(3.2, 1.4);
  woodMaps.normalMap.repeat.set(3.2, 1.4);
  woodMaps.roughnessMap.repeat.set(3.2, 1.4);
  disposables.push(woodMaps);
  const tableGeo = new THREE.PlaneGeometry(24.0, 9.6);
  const tableMat = new THREE.MeshPhysicalMaterial({
    map: woodMaps.map,
    normalMap: woodMaps.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: woodMaps.roughnessMap,
    roughness: 0.56,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.34,
    transparent: false,
    opacity: 1.0,
  });
  disposables.push(tableGeo, tableMat);
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.rotation.x = -Math.PI / 2;
  tableMesh.position.y = tableY;
  tableMesh.receiveShadow = !isSoftwareGl;
  tableGroup.add(tableMesh);

  // Half-to-full-res blurred, distance-faded, dithered planar reflection layered cleanly atop opaque wood
  let reflector: Reflector | null = null;
  if (spec.enablePlanarReflection && !isSoftwareGl) {
    const refW = spec.tier === 'MEDIUM' ? 768 : 1024;
    const refH = spec.tier === 'MEDIUM' ? 432 : 576;
    const refGeo = new THREE.PlaneGeometry(24.0, 9.6);
    reflector = new Reflector(refGeo, {
      clipBias: 0.003,
      textureWidth: refW,
      textureHeight: refH,
      color: 0x624d6e,
      multisample: spec.useMSAA ? 4 : 0,
      shader: BlurredTableReflectorShader,
    });
    const refMat = reflector.material as THREE.ShaderMaterial;
    refMat.transparent = true;
    refMat.depthWrite = false;
    refMat.polygonOffset = true;
    refMat.polygonOffsetFactor = -1;
    refMat.uniforms.uResolution.value.set(refW, refH);
    refMat.uniforms.uOpacity.value = 0.22;
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = tableY + 0.002;
    reflector.renderOrder = 1;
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

  // 5 sculpted rounded frosted ice cubes flanking the can.
  // Strictly gated behind real transmission so low/software tiers NEVER show boxy opaque white squares.
  const iceUseTransmission = spec.enableIceTransmission && !isSoftwareGl;
  const iceGroup = new THREE.Group();
  iceGroup.name = 'CampaStudioIce';
  iceGroup.visible = iceUseTransmission;
  tableGroup.add(iceGroup);

  if (iceUseTransmission) {
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xeef6ff,
      roughness: 0.18,
      metalness: 0.0,
      ior: 1.31,
      thickness: 0.42,
      transmission: 0.92,
      transparent: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      attenuationColor: new THREE.Color('#c8dcff'),
      attenuationDistance: 0.85,
      envMapIntensity: 1.45,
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
      iceGroup.add(cube);

      const puddle = new THREE.Mesh(wetRingGeo, wetRingMat);
      puddle.position.set(p.x, tableY + 0.004, p.z);
      puddle.scale.setScalar(p.s * 0.42);
      puddle.rotation.x = -Math.PI / 2;
      iceGroup.add(puddle);
    });
  }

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
    // Fit all 5 tracked letters ("C A M P A") inside viewport from 320px portrait to 2560px ultrawide
    const visibleWidthAtWordZ = 2 * Math.tan((42 * Math.PI) / 360) * 11.4 * Math.max(0.45, aspect);
    const fitWidthScale = (visibleWidthAtWordZ * 0.86) / 9.8;
    const targetScale = Math.max(0.36, Math.min(1.06, fitWidthScale));
    wordmarkMesh.scale.setScalar(targetScale);
  };

  const update = (
    elapsedSec: number,
    parallaxX: number,
    parallaxY: number,
    reduceEffects: boolean
  ) => {
    if (!reduceEffects) {
      wordmarkMesh.position.x = -parallaxX * 0.24;
      wordmarkMesh.position.y = 1.72 + parallaxY * 0.14;
      if (dustPoints) {
        dustPoints.position.y = Math.sin(elapsedSec * 0.25) * 0.12;
        dustPoints.rotation.y = elapsedSec * 0.02;
      }
      shaftMat.opacity = 0.12 + 0.035 * Math.sin(elapsedSec * 0.5);
    } else {
      wordmarkMesh.position.set(0, 1.72, -4.6);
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
    isReflectionActive: () => Boolean(reflector),
    isIceVisible: () => iceUseTransmission && iceGroup.visible,
    update,
    resize,
    dispose,
  };
}
