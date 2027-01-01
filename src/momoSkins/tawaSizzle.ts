/**
 * RARE Skin 2 for "Chicken Pan Fried Momo" (`momo`): Tawa Sizzle
 * Tier budget: <= 12 draw calls, <= 25k triangles, <= 4 textures (<= 512x512).
 *
 * Strictly adheres to TIER_FEATURES.RARE:
 * - Replaces slate plate (hides base plateMesh while equipped; restores on dispose).
 * - Shallow dished seasoned cast-iron tawa (1.12x plate radius, 0.07 lip, bevelled rim)
 *   + beveled tapered walnut handle (#4a2e1a, wood-grain map, 2 iron rivets + bracket).
 * - Glossy pooled oil film disc (MeshPhysicalMaterial clearcoat 1, ior 1.47, thin-film sheen drift).
 * - Additive procedural heat-haze quad rising over the pan (no render targets).
 * - Glaze highlight sweep every ~4.5 s via onBeforeCompile uniform mask (cleanly restored on dispose).
 * - lobbyIntro slides tawa in from right (0.8 s ease-out cubic + subtle settle); selectPulse sizzle
 *   flare (0.6 s); cartPulse spring-nudges handle 3 deg.
 * - customPortrait camera at 35 deg elevated 3/4 view framing tawa + handle.
 * - Honors reduceEffects (no haze, no sweep, static sheen).
 */
import * as THREE from 'three';
import { MOMO_PLATE } from '../skins/config';
import { createSeededRng } from '../skins/particles';
import {
  createSpringPulseState,
  stepSpringPulse,
  triggerSpringPulse,
} from '../skins/kit';
import type {
  BuiltSkinHandle,
  SkinAnimationName,
  SkinFrameInput,
  SkinQualityTier,
  SkinStepDownLevel,
} from '../skins/types';
import type { MomoPlateRig } from '../three/proceduralModels';

interface CastIronMaps {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
}

function createCastIronMaps(seed: number): CastIronMaps {
  const size = 512;
  const rng = createSeededRng(seed);
  const make = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return [c, c.getContext('2d')!] as const;
  };
  const [albC, aCtx] = make();
  const [rghC, rCtx] = make();
  const [hgtC, hCtx] = make();

  // Seasoning gradient: deep charcoal center -> slightly warmer rust-brown rim flecks
  const ag = aCtx.createRadialGradient(size * 0.5, size * 0.5, 24, size * 0.5, size * 0.5, size * 0.52);
  ag.addColorStop(0.0, '#1e1f22');
  ag.addColorStop(0.72, '#2a2a2c');
  ag.addColorStop(1.0, '#3a2c24');
  aCtx.fillStyle = ag;
  aCtx.fillRect(0, 0, size, size);

  // Roughness centered 0.55–0.70 with spatial variation
  rCtx.fillStyle = '#9e9e9e'; // ~0.62
  rCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  // Concentric lathe/machining seasoning rings
  for (let r = 8; r < size * 0.52; r += 3.5) {
    const alpha = 0.06 + rng() * 0.08;
    const tone = rng() > 0.5 ? 58 : 26;
    aCtx.strokeStyle = `rgba(${tone}, ${tone}, ${tone + 2}, ${alpha})`;
    aCtx.lineWidth = 1.1;
    aCtx.beginPath();
    aCtx.arc(size * 0.5, size * 0.5, r, 0, Math.PI * 2);
    aCtx.stroke();

    const rv = 140 + Math.floor(rng() * 44);
    rCtx.strokeStyle = `rgba(${rv}, ${rv}, ${rv}, 0.25)`;
    rCtx.beginPath();
    rCtx.arc(size * 0.5, size * 0.5, r, 0, Math.PI * 2);
    rCtx.stroke();
  }

  // Pores and seasoned micro-flecks (heavier rust-brown patina near outer rim)
  for (let i = 0; i < 650; i++) {
    const a = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * size * 0.5;
    const x = size * 0.5 + Math.cos(a) * dist;
    const y = size * 0.5 + Math.sin(a) * dist;
    const rad = 0.9 + rng() * 3.2;
    const isRimRust = dist > size * 0.36 && rng() > 0.62;
    aCtx.fillStyle = isRimRust
      ? 'rgba(92, 54, 34, 0.34)'
      : rng() > 0.5
      ? 'rgba(18, 19, 21, 0.42)'
      : 'rgba(64, 65, 68, 0.26)';
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();

    const hv = 90 + Math.floor(rng() * 80);
    hCtx.fillStyle = `rgba(${hv}, ${hv}, ${hv}, 0.38)`;
    hCtx.beginPath();
    hCtx.arc(x, y, rad, 0, Math.PI * 2);
    hCtx.fill();

    const rv = isRimRust ? 192 : 132 + Math.floor(rng() * 48);
    rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.34)`;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Convert height canvas to tangent-space normal map
  const src = hCtx.getImageData(0, 0, size, size).data;
  const [nC, nCtx] = make();
  const dst = nCtx.createImageData(size, size);
  const out = dst.data;
  const sample = (x: number, y: number) => src[((y + size) % size * size + (x + size) % size) * 4] / 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * 2.2;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * 2.2;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      out[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  nCtx.putImageData(dst, 0, 0);

  const finalize = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  return {
    albedo: finalize(albC, true),
    roughness: finalize(rghC, false),
    normal: finalize(nC, false),
  };
}

function createWalnutWoodTexture(seed: number): THREE.CanvasTexture {
  const rng = createSeededRng(seed);
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4a2e1a';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    const shift = Math.sin(y * 0.16) * 14 + (rng() - 0.5) * 12;
    ctx.fillStyle = `rgba(${Math.round(74 + shift)}, ${Math.round(46 + shift * 0.65)}, ${Math.round(26 + shift * 0.45)}, 0.55)`;
    ctx.fillRect(0, y, w, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export interface TawaSizzleBuildOptions {
  rig: MomoPlateRig;
  quality: SkinQualityTier;
  reduceEffects: boolean;
  seed?: number;
}

export function buildTawaSizzleSkin(
  options: TawaSizzleBuildOptions
): BuiltSkinHandle<THREE.Group, THREE.PerspectiveCamera> {
  const { rig, seed = 8842 } = options;
  const root = new THREE.Group();
  root.name = 'momo-tawa-sizzle-overlay';

  // 35 deg elevated 3/4 portrait camera framing tawa + riveted walnut handle
  const portraitCamera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
  portraitCamera.position.set(1.35, 2.85, 3.85);
  portraitCamera.lookAt(0.28, 0.10, 0);

  const prevPlateVisible = rig.plateMesh.visible;
  rig.plateMesh.visible = false;

  const tawaRadius = MOMO_PLATE.radius * 1.12;
  const lipHeight = 0.09;
  const castMaps = createCastIronMaps(seed);
  const woodTex = createWalnutWoodTexture(seed + 77);

  // 1. Shallow dished seasoned cast-iron tawa (beveled lip profile)
  const tawaPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(tawaRadius * 0.86, 0.0),
    new THREE.Vector2(tawaRadius * 0.94, 0.025),
    new THREE.Vector2(tawaRadius, lipHeight + 0.068),
    new THREE.Vector2(tawaRadius + 0.015, lipHeight + 0.085),
    new THREE.Vector2(tawaRadius - 0.025, lipHeight + 0.092),
    new THREE.Vector2(tawaRadius * 0.90, MOMO_PLATE.topY - 0.008),
    new THREE.Vector2(0.0, MOMO_PLATE.topY - 0.012),
  ];
  const tawaGeo = new THREE.LatheGeometry(tawaPts, 64);
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: castMaps.albedo,
    roughnessMap: castMaps.roughness,
    normalMap: castMaps.normal,
    normalScale: new THREE.Vector2(0.72, 0.72),
    metalness: 0.9,
    roughness: 1.0, // map carries ~0.55–0.70
    transparent: true,
    opacity: 1.0,
    envMapIntensity: 1.05,
  });
  const tawaMesh = new THREE.Mesh(tawaGeo, ironMat);
  tawaMesh.castShadow = true;
  tawaMesh.receiveShadow = true;
  root.add(tawaMesh);

  // 2. Riveted walnut handle assembly extending along +X (pivoted at rim for 3 deg cartPulse nudge)
  const handlePivot = new THREE.Group();
  handlePivot.position.set(tawaRadius - 0.02, lipHeight + 0.072, 0);

  const tangGeo = new THREE.BoxGeometry(0.42, 0.028, 0.22);
  tangGeo.translate(0.18, 0.0, 0);
  const tangMat = new THREE.MeshStandardMaterial({
    color: 0x3b3d42,
    metalness: 0.88,
    roughness: 0.42,
    transparent: true,
    opacity: 1.0,
  });
  const tangMesh = new THREE.Mesh(tangGeo, tangMat);

  // Beveled tapered walnut grip
  const gripGeo = new THREE.BoxGeometry(1.18, 0.095, 0.24, 4, 2, 2);
  const gPos = gripGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i); // -0.59..0.59
    const y = gPos.getY(i);
    const z = gPos.getZ(i);
    const u = (x + 0.59) / 1.18;
    const widen = 0.82 + Math.sin(u * Math.PI * 0.85) * 0.30;
    const bevel = Math.abs(y) > 0.03 ? 0.86 : 1.0;
    gPos.setXYZ(i, x + 0.84, y * (0.9 + u * 0.2), z * widen * bevel);
  }
  gripGeo.computeVertexNormals();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woodTex,
    roughness: 0.62,
    metalness: 0.0,
    transparent: true,
    opacity: 1.0,
    envMapIntensity: 0.55,
  });
  const gripMesh = new THREE.Mesh(gripGeo, woodMat);
  gripMesh.position.y = 0.015;
  gripMesh.rotation.z = 0.06;
  gripMesh.castShadow = true;

  const rivetGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.045, 16);
  const rivetMat = new THREE.MeshStandardMaterial({
    color: 0x7b7e84,
    metalness: 0.92,
    roughness: 0.32,
    transparent: true,
    opacity: 1.0,
  });
  const rivetA = new THREE.Mesh(rivetGeo, rivetMat);
  rivetA.position.set(0.38, 0.056, -0.05);
  const rivetB = new THREE.Mesh(rivetGeo, rivetMat);
  rivetB.position.set(0.38, 0.056, 0.05);

  handlePivot.add(tangMesh, gripMesh, rivetA, rivetB);
  root.add(handlePivot);

  // 3. Oil film disc around momos with subtle amber->teal thin-film hue drift shader (0.08 intensity)
  const oilGeo = new THREE.CircleGeometry(tawaRadius * 0.84, 56);
  oilGeo.rotateX(-Math.PI / 2);
  const oilMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e0f07,
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    ior: 1.47,
    transparent: true,
    opacity: 0.68,
    envMapIntensity: 0.85,
  });
  const oilMesh = new THREE.Mesh(oilGeo, oilMat);
  oilMesh.position.y = MOMO_PLATE.topY - 0.005;
  root.add(oilMesh);

  const sheenUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.08 },
    uOpacity: { value: 1.0 },
  };
  const sheenMat = new THREE.ShaderMaterial({
    uniforms: sheenUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p) * 2.0;
        float mask = smoothstep(1.0, 0.25, r);
        float wave = sin(p.x * 7.0 + uTime * 0.9) * cos(p.y * 6.0 - uTime * 0.7) * 0.5 + 0.5;
        vec3 amber = vec3(0.95, 0.56, 0.14);
        vec3 teal = vec3(0.18, 0.76, 0.72);
        vec3 col = mix(amber, teal, wave);
        gl_FragColor = vec4(col * uIntensity, mask * uOpacity * (0.55 + 0.45 * wave));
      }
    `,
  });
  const sheenMesh = new THREE.Mesh(oilGeo, sheenMat);
  sheenMesh.position.y = MOMO_PLATE.topY - 0.001;
  root.add(sheenMesh);

  // 4. Additive noise-gradient heat haze quad rising gently over the pan (no render targets)
  const hazeUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.22 },
  };
  const hazeGeo = new THREE.PlaneGeometry(tawaRadius * 1.9, 1.35);
  const hazeMat = new THREE.ShaderMaterial({
    uniforms: hazeUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float w1 = sin(vUv.x * 16.0 + uTime * 1.8 + vUv.y * 8.0) * 0.5 + 0.5;
        float w2 = sin(vUv.x * 29.0 - uTime * 2.4 + vUv.y * 14.0) * 0.5 + 0.5;
        float plume = (w1 * 0.6 + w2 * 0.4);
        float edge = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
        float vert = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
        vec3 warmCol = mix(vec3(0.96, 0.48, 0.12), vec3(0.95, 0.80, 0.58), vUv.y);
        gl_FragColor = vec4(warmCol * plume * 0.42, edge * vert * plume * uOpacity);
      }
    `,
  });
  const hazeMesh = new THREE.Mesh(hazeGeo, hazeMat);
  hazeMesh.position.set(0, 0.72, -0.15);
  root.add(hazeMesh);

  // 5. Glaze highlight sweep every ~4.5 s via onBeforeCompile uniform mask (restored on dispose)
  const glazeSweepUniforms = {
    uSweepPos: { value: -1.5 },
    uSweepStrength: { value: 0.32 },
  };
  const origOnBeforeCompile = rig.momoMaterials.map((m) => m.onBeforeCompile);
  const origCacheKey = rig.momoMaterials.map((m) => m.customProgramCacheKey);
  for (let i = 0; i < rig.momoMaterials.length; i++) {
    const m = rig.momoMaterials[i];
    m.customProgramCacheKey = () => `tawa-sizzle-sweep-${i}`;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uSweepPos = glazeSweepUniforms.uSweepPos;
      shader.uniforms.uSweepStrength = glazeSweepUniforms.uSweepStrength;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vTawaLocalPos;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvTawaLocalPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uSweepPos;\nuniform float uSweepStrength;\nvarying vec3 vTawaLocalPos;'
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float tawaBand = exp(-pow((vTawaLocalPos.x - uSweepPos) * 2.8, 2.0));
           totalEmissiveRadiance += vec3(0.95, 0.54, 0.16) * tawaBand * uSweepStrength;`
        );
    };
    m.needsUpdate = true;
  }

  let dissolve = 1.0;
  const pulse = createSpringPulseState();
  let introT = 0.8; // lobbyIntro runs when triggered
  let introActive = false;
  let handleAngle = 0;
  let handleVel = 0;
  let disposed = false;

  const setDissolve = (value: number) => {
    dissolve = Math.max(0, Math.min(1, value));
    ironMat.opacity = dissolve;
    woodMat.opacity = dissolve;
    tangMat.opacity = dissolve;
    rivetMat.opacity = dissolve;
    oilMat.opacity = 0.72 * dissolve;
    sheenUniforms.uOpacity.value = dissolve;
    hazeUniforms.uOpacity.value = 0.22 * dissolve;
    root.visible = dissolve > 0.005;
  };

  const triggerPulse = (anim: Exclude<SkinAnimationName, 'idle'>) => {
    triggerSpringPulse(pulse, anim);
    if (anim === 'lobbyIntro') {
      introT = 0;
      introActive = true;
    } else if (anim === 'cartPulse') {
      handleVel += 0.95;
    } else if (anim === 'recall') {
      handleVel -= 0.75;
    } else if (anim === 'selectPulse') {
      handleVel += 0.42;
    }
  };

  const update = (frame: SkinFrameInput) => {
    if (disposed) return;
    const dt = Math.min(frame.dt, 0.05);

    // Handle damped spring nudge (target 0, settles cleanly after ~3 deg peak)
    const k = 110;
    const d = 14;
    handleVel += (-k * handleAngle - d * handleVel) * dt;
    handleAngle += handleVel * dt;
    handlePivot.rotation.z = Math.max(-0.08, Math.min(0.08, handleAngle));

    // lobbyIntro slide from right over 0.8 s ease-out with slight settle
    if (introActive && !frame.reduceEffects) {
      introT += dt;
      const p = Math.min(1, introT / 0.8);
      const easeOutBack = 1 - Math.pow(1 - p, 3) + Math.sin(p * Math.PI) * (1 - p) * 0.09;
      root.position.x = (1 - easeOutBack) * 2.4;
      if (p >= 1) {
        introActive = false;
        root.position.x = 0;
      }
    } else {
      root.position.x = 0;
      introActive = false;
    }

    // Shared dt-independent spring flare (identical envelope at 60/120/240 Hz)
    const flare = Math.max(0, Math.min(1.2, stepSpringPulse(pulse, dt, frame.reduceEffects)));

    const eff = frame.dissolve * dissolve;
    const solidDepth = eff > 0.5;
    ironMat.opacity = eff;
    ironMat.depthWrite = solidDepth;
    woodMat.opacity = eff;
    woodMat.depthWrite = solidDepth;
    tangMat.opacity = eff;
    tangMat.depthWrite = solidDepth;
    rivetMat.opacity = eff;
    rivetMat.depthWrite = solidDepth;
    oilMat.opacity = 0.72 * eff;
    sheenUniforms.uOpacity.value = eff;

    if (frame.reduceEffects) {
      hazeMesh.visible = false;
      sheenUniforms.uTime.value = 0;
      sheenUniforms.uIntensity.value = 0.05;
      glazeSweepUniforms.uSweepStrength.value = 0;
    } else {
      hazeMesh.visible = eff > 0.02;
      hazeUniforms.uTime.value = frame.elapsedSec;
      hazeUniforms.uOpacity.value = (0.18 + flare * 0.24) * eff;
      sheenUniforms.uTime.value = frame.elapsedSec;
      sheenUniforms.uIntensity.value = 0.08 + flare * 0.08;
      // Glaze highlight sweep every ~4.5 s
      const cycle = (frame.elapsedSec % 4.5) / 1.1;
      glazeSweepUniforms.uSweepPos.value = cycle <= 1 ? -1.8 + cycle * 3.6 : 4.0;
      glazeSweepUniforms.uSweepStrength.value = (0.28 + flare * 0.35) * eff;
    }

    root.visible = eff > 0.005;
  };

  const triCount =
    ((tawaGeo.index?.count ?? 0) +
      (tangGeo.index?.count ?? 0) +
      (gripGeo.index?.count ?? 0) +
      (rivetGeo.index?.count ?? 0) * 2 +
      (oilGeo.index?.count ?? 0) * 2 +
      (hazeGeo.index?.count ?? 0)) /
    3;

  return {
    root,
    portraitCamera,
    stats: {
      geometries: 6,
      materials: 7,
      textures: 4,
      triangles: Math.round(triCount),
      drawCalls: 8,
    },
    update,
    setQuality: (_q: SkinQualityTier) => {},
    setStepDown: (lvl: SkinStepDownLevel) => {
      hazeMesh.visible = lvl < 4;
    },
    setDissolve,
    setVisible: (visible: boolean) => {
      root.visible = visible;
    },
    triggerPulse,
    skipIntro: () => {
      if (!introActive) return false;
      introActive = false;
      root.position.x = 0;
      return true;
    },
    isIntroActive: () => introActive,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      rig.plateMesh.visible = prevPlateVisible;
      for (let i = 0; i < rig.momoMaterials.length; i++) {
        rig.momoMaterials[i].onBeforeCompile = origOnBeforeCompile[i];
        rig.momoMaterials[i].customProgramCacheKey = origCacheKey[i];
        rig.momoMaterials[i].needsUpdate = true;
      }
      tawaGeo.dispose();
      tangGeo.dispose();
      gripGeo.dispose();
      rivetGeo.dispose();
      oilGeo.dispose();
      hazeGeo.dispose();
      ironMat.dispose();
      tangMat.dispose();
      woodMat.dispose();
      rivetMat.dispose();
      oilMat.dispose();
      sheenMat.dispose();
      hazeMat.dispose();
      castMaps.albedo.dispose();
      castMaps.roughness.dispose();
      castMaps.normal.dispose();
      woodTex.dispose();
      root.removeFromParent();
    },
  };
}
