/**
 * "Sakura Bonsai" — HOLO tier premium skin for Zero Lime (`id: 'blue'`).
 * Procedural miniature flowering sakura bonsai growing from a mossy rocky base
 * around the back of the can, keeping the front ±55° label completely unobstructed.
 *
 * Budgets:
 * - Triangles: ~13,500 (LOD0), ~6,400 (LOD1) — budget <= 25,000
 * - Draw calls: <= 8 (rocky base = 1, merged woody = 1, instanced blossoms = 1,
 *   hanging strands = 1, falling 3D petals = 1, holo foil bands = 1,
 *   intro/cart pulse ring = 1, ambient bokeh pollen motes = 1 -> 8 draw calls!)
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  LABEL_SAFE_ZONE,
  SCENE_UNITS_PER_METER,
  SKIN_BUDGETS,
  SKIN_FREQUENCIES_HZ,
  SKIN_PALETTE,
  SKIN_TIMING,
  SODA_CAN_BODY_POINTS,
  SODA_CAN_MIN_Y_SCENE,
  ZERO_LIME_FLAVOR_ID,
} from '../config';
import {
  buildSakuraBonsaiSkeleton,
  sampleProfileAtY,
  type Vec3,
} from '../geometryMath';
import { createHoloFoilMaterial } from '../holoMaterial';
import { getStepDownConfig } from '../lifecycle';
import {
  createPetalPool,
  createSeededRng,
  stepPetalPool,
  triggerPetalBurst,
} from '../particles';
import {
  createVerletStrand,
  stepVerletStrand,
  type VerletStrandState,
} from '../springs';
import {
  computeExplodeSkinLayerPose,
  createSkinStateMachine,
  skipSkinAnimation,
  stepSkinStateMachine,
  triggerSkinAnimation,
} from '../stateMachine';
import { createSakuraTextureBundle } from '../textures';
import { evaluateRevealRingState } from '../screenOverlayMath';
import type {
  BuiltSkinHandle,
  SkinAnimationName,
  SkinDefinition,
  SkinQualityTier,
  SkinStepDownLevel,
} from '../types';

function toVec3(p: Vec3): THREE.Vector3 {
  return new THREE.Vector3(p.x, p.y, p.z);
}

/**
 * Build a variable-radius tapered tube along a CatmullRom spline with guaranteed
 * finite normals and vertex colors (so trunk, branches, roots, and rock base
 * merge cleanly into a single draw call!).
 */
function buildTaperedTubeGeometry(
  points: readonly Vec3[],
  radii: readonly number[],
  tubularSegments: number,
  radialSegments: number,
  baseColorHex: string,
  highlightHex: string,
  roughNoiseAmp = 0.08,
  rng?: () => number,
  baseFluteAmp = 0.0
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(toVec3));
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const cBase = new THREE.Color(baseColorHex);
  const cHigh = new THREE.Color(highlightHex);
  const tmpColor = new THREE.Color();

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const sampleRadius = (t: number) => {
    const scaled = t * (radii.length - 1);
    const i0 = Math.min(radii.length - 2, Math.floor(scaled));
    const u = scaled - i0;
    return radii[i0] * (1 - u) + radii[i0 + 1] * u;
  };

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const baseR = sampleRadius(t);
    const fluteWeight = baseFluteAmp > 0 ? Math.exp(-t * 6.5) * baseFluteAmp : 0;

    // Ping-pong V strictly inside top bark band [0.55..0.95] so zero bleed into stone band
    const ping = Math.abs(((t * 2.2) % 2) - 1);
    const vCoord = 0.55 + ping * 0.40;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Sculptural fluted bark grain + organic nebari root-flare ridges near base
      const flute = fluteWeight * Math.sin(theta * 5 + t * 5.0);
      const ripple =
        1 +
        flute +
        Math.sin(theta * 3 + t * 14.0) * roughNoiseAmp +
        Math.cos(theta * 5 - t * 9.0) * roughNoiseAmp * 0.45 +
        (rng ? (rng() - 0.5) * roughNoiseAmp * 0.25 : 0);
      const r = Math.max(0.003, baseR * ripple);

      const vx = p.x + r * (cosT * N.x + sinT * B.x);
      const vy = p.y + r * (cosT * N.y + sinT * B.y);
      const vz = p.z + r * (cosT * N.z + sinT * B.z);

      positions.push(vx, vy, vz);
      uvs.push(u * 1.4, vCoord);

      // Deeper crevice darkening in bark valleys, warm highlight on ridges
      const ridge = 0.5 + 0.5 * Math.sin(theta * 2 + t * 6 + flute * 3.0);
      const blend = Math.max(0, Math.min(1, 0.2 + 0.65 * ridge));
      tmpColor.copy(cBase).lerp(cHigh, blend);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Low, organic, rounded-edge dark stone/earth slab sitting beneath the can punt
 * matching the rough hand-sculpted miniature bonsai base in the reference photo.
 * Uses planar top-projected UVs strictly inside the gritty stone band [0.04..0.46].
 */
function buildRockyBaseGeometry(
  radiusScene: number,
  heightScene: number
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radiusScene * 0.90, radiusScene * 1.04, heightScene, 48, 6);
  // Sit flush beneath can punt (bottom slightly recessed below ground rim)
  geo.translate(0, SODA_CAN_MIN_Y_SCENE - heightScene * 0.45, 0);

  const pos = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  const colAttr = new Float32Array(pos.count * 3);
  const cRock = new THREE.Color('#564a40');
  const cDark = new THREE.Color('#2c241e');
  const cPebble = new THREE.Color('#6c5e51');
  const cMoss = new THREE.Color('#566037');
  const tmp = new THREE.Color();

  const yBottom = SODA_CAN_MIN_Y_SCENE - heightScene * 0.95;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const radial = Math.hypot(x, z);
    const normR = Math.min(1.2, radial / Math.max(0.001, radiusScene));
    const hNorm = Math.max(0, Math.min(1, (y - yBottom) / Math.max(0.001, heightScene)));

    // Organic craggy oval outline & softly rounded dome shoulder (no stiff hockey-puck bevel!)
    const rimNoise =
      Math.sin(angle * 3.0 + 0.4) * 0.042 +
      Math.cos(angle * 7.0 - 0.8) * 0.028 +
      Math.sin(angle * 13.0 + 1.1) * 0.015;
    // Slight soft shoulder roll at top edge
    const edgeRound = hNorm > 0.65 && normR > 0.72 ? (hNorm - 0.65) * 0.14 : 0;
    const scaleR = (1 + rimNoise * Math.min(1, normR)) * (1 - edgeRound);
    const nx = x * scaleR;
    const nz = z * scaleR;

    // Gentle soil mound rising subtly beneath the back-left trunk/root flare
    const moundBias = Math.max(
      0,
      Math.min(1, ((-nz - nx * 0.35) / Math.max(0.001, radiusScene) + 0.25) * 0.8)
    );
    const pebbly =
      Math.sin(nx * 14.0 + nz * 11.0) * 0.008 +
      Math.cos(nx * 23.0 - nz * 19.0) * 0.004;
    const topLip =
      hNorm > 0.2
        ? hNorm * (pebbly + moundBias * 0.042 * (1 - Math.max(0, normR - 0.65)))
        : 0;
    const ny = y + topLip;

    pos.setXYZ(i, nx, ny, nz);

    // Map UV strictly inside gritty mineral stone band (v in [0.05, 0.45])
    const uStone = (nx / (radiusScene * 2.2)) + 0.5;
    const vStone = 0.06 + Math.max(0, Math.min(1, nz / (radiusScene * 2.2) + 0.5)) * 0.38;
    uvAttr.setXY(i, uStone, vStone);

    // Natural dark earthy shading with restrained olive moss tucked near back roots
    const crevice = 0.5 + 0.5 * Math.sin(angle * 9.0 + nx * 12.0);
    tmp.copy(cDark).lerp(cRock, Math.max(0, Math.min(1, 0.3 + hNorm * 0.58 + crevice * 0.18)));
    if (normR > 0.78 && hNorm > 0.35 && crevice > 0.68) {
      tmp.lerp(cPebble, 0.32);
    }
    const mossMask =
      hNorm > 0.58 && moundBias > 0.38 && normR > 0.45
        ? Math.max(0, Math.sin(angle * 4.0 + 1.0) * 0.45 + Math.cos(angle * 8.0) * 0.3)
        : 0;
    if (mossMask > 0.25) {
      tmp.lerp(cMoss, Math.min(0.45, mossMask * 0.55));
    }
    // Contact darkening directly beneath can rim
    if (hNorm > 0.7 && normR < 0.76) {
      tmp.multiplyScalar(0.76);
    }
    colAttr[i * 3] = tmp.r;
    colAttr[i * 3 + 1] = tmp.g;
    colAttr[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colAttr, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Create a volumetric crossed double-card tuft (2 gently cupped quads intersecting
 * at ~70° = 4 triangles per instance!) so blossom clouds read fluffy and lush
 * from EVERY viewing angle with zero disappearing edge-on paper planes!
 */
function buildBlossomCardGeometry(): THREE.BufferGeometry {
  const buildCupped = (rotY: number, tiltX: number): THREE.BufferGeometry => {
    const q = new THREE.PlaneGeometry(1, 1, 1, 1);
    q.rotateX(tiltX);
    q.rotateY(rotY);
    return q.toNonIndexed();
  };
  const a = buildCupped(0, 0.18);
  const b = buildCupped(1.22, -0.22); // ~70° cross angle
  const merged = mergeGeometries([a, b], false);
  a.dispose();
  b.dispose();
  if (!merged) {
    return new THREE.PlaneGeometry(1, 1);
  }
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Build a sculpted 3D cupped, arched, and subtly twisted sakura petal (4x4 = 32 tris).
 * Looks organic from every tumbling angle — never flat paper shards.
 */
function buildSculptedPetalGeometry(): THREE.BufferGeometry {
  const w = 0.0135 * SCENE_UNITS_PER_METER;
  const h = 0.0165 * SCENE_UNITS_PER_METER;
  const geo = new THREE.PlaneGeometry(w, h, 4, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (w * 0.5); // [-1, 1] lateral
    const ny = y / (h * 0.5); // [-1, 1] stem claw -> notched tip

    // Natural saucer cupping across width
    const cup = 0.0022 * SCENE_UNITS_PER_METER * (nx * nx);
    // Gentle longitudinal S-arch
    const arch =
      0.0013 * SCENE_UNITS_PER_METER * Math.sin(ny * 1.45) -
      0.00065 * SCENE_UNITS_PER_METER * (ny * ny);
    // Subtle upturned notched-tip curl
    const tipCurl =
      ny > 0.35
        ? 0.00125 * SCENE_UNITS_PER_METER * Math.pow((ny - 0.35) / 0.65, 2) * (1 - 0.32 * nx * nx)
        : 0;
    // Slight diagonal wind-caught twist
    const twist = 0.00085 * SCENE_UNITS_PER_METER * nx * ny;

    pos.setZ(i, cup + arch + tipCurl + twist);
  }
  geo.rotateX(-Math.PI / 2); // Align broadside face normal with +Y
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Build a 2x2 atlas quadrant UV offset attribute so one InstancedMesh displays all
 * 4 unique feathery sakura tufts in a single draw call with soft cloud wrap lighting.
 */
function createAtlasUvMaterial(
  blossomAtlas: THREE.CanvasTexture,
  uDissolve: { value: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: blossomAtlas,
    alphaTest: 0.30,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.0,
    emissive: new THREE.Color('#ffebf2'),
    emissiveIntensity: 0.012,
  });

  mat.customProgramCacheKey = () => 'sakura-blossom-card-v5';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDissolve = uDissolve;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aAtlasOffset;
        varying vec2 vAtlasUv;
        varying float vCardHeightNorm;
        varying float vCardUp;`
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vAtlasUv = uv * 0.5 + aAtlasOffset;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float instSeed = fract(sin(dot(aAtlasOffset + float(gl_InstanceID) * 0.137, vec2(12.9898, 78.233))) * 43758.5453);
        #ifdef USE_INSTANCING
          vec4 instWorld = instanceMatrix * vec4(transformed, 1.0);
          float worldLocalY = instWorld.y + (${ (SODA_CAN_MIN_Y_SCENE + 0.120 * SCENE_UNITS_PER_METER).toFixed(3) });
          float h = worldLocalY - (${SODA_CAN_MIN_Y_SCENE.toFixed(3)});
          vCardUp = clamp((instWorld.y + 0.25) * 1.4 + 0.5, 0.0, 1.0);
        #else
          float h = transformed.y - (${SODA_CAN_MIN_Y_SCENE.toFixed(3)});
          vCardUp = clamp(transformed.y * 0.5 + 0.5, 0.0, 1.0);
        #endif
        vCardHeightNorm = clamp(h / 3.18 + (instSeed - 0.5) * 0.14, 0.0, 1.0);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uDissolve;
        varying vec2 vAtlasUv;
        varying float vCardHeightNorm;
        varying float vCardUp;`
      )
      .replace(
        '#include <map_fragment>',
        `vec4 sampledDiffuseColor = texture2D( map, vAtlasUv );
        diffuseColor *= sampledDiffuseColor;
        if (uDissolve < 0.999 && vCardHeightNorm > uDissolve) {
          discard;
        }`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        // Crisp 5-petal cherry blossom lighting with delicate rose-blush translucency
        float crownLift = mix(0.92, 1.14, vCardUp);
        float blossomEdge = (uDissolve < 0.999 && uDissolve > 0.001)
          ? smoothstep(0.085, 0.0, abs(vCardHeightNorm - uDissolve))
          : 0.0;
        reflectedLight.directDiffuse = reflectedLight.directDiffuse * crownLift
          + diffuseColor.rgb * mix(vec3(0.09, 0.06, 0.08), vec3(0.18, 0.14, 0.16), vCardUp)
          + vec3(1.0, 0.80, 0.90) * blossomEdge * 1.25;`
      );
  };

  return mat;
}

/**
 * Create a thin foil trim band hugging the real body lathe profile strictly outside
 * the front label-safe zone.
 */
function buildProfileBandGeo(yMin: number, yMax: number, offsetScene = 0.01): THREE.LatheGeometry {
  const sampleR = (y: number) => {
    for (let i = 0; i < SODA_CAN_BODY_POINTS.length - 1; i++) {
      const a = SODA_CAN_BODY_POINTS[i];
      const b = SODA_CAN_BODY_POINTS[i + 1];
      if (y >= a.y && y <= b.y) {
        const t = (y - a.y) / Math.max(1e-6, b.y - a.y);
        return a.r + (b.r - a.r) * t;
      }
    }
    return sampleProfileAtY(y).r;
  };
  const mid = (yMin + yMax) * 0.5;
  const pts = [
    new THREE.Vector2(sampleR(yMin) + offsetScene, yMin),
    new THREE.Vector2(sampleR(mid) + offsetScene, mid),
    new THREE.Vector2(sampleR(yMax) + offsetScene, yMax),
  ];
  return new THREE.LatheGeometry(pts, 52, -Math.PI, Math.PI * 2);
}

/**
 * Ensure all attributes match cleanly before calling `mergeGeometries`.
 */
function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  }
  if (!geo.attributes.color) {
    const c = new Float32Array(geo.attributes.position.count * 3);
    c.fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  raw.dispose();
  return geo;
}

export const SAKURA_BONSAI_SKIN: SkinDefinition<THREE.Group, THREE.PerspectiveCamera> = {
  id: 'zero-lime-sakura-bonsai',
  version: 1,
  name: 'Sakura Bonsai',
  subtitle: 'Flowering miniature cherry tree, holo band & drifting petals',
  targetItemId: ZERO_LIME_FLAVOR_ID,
  tier: 'HOLO',
  accentHex: '#F4B6C8',
  previewSwatch: ['#FFFFFF', '#F4B6C8', '#F26B4F'],

  build({ quality, reduceEffects, seed = 20260405 }): BuiltSkinHandle<THREE.Group, THREE.PerspectiveCamera> {
    const rng = createSeededRng(seed);
    const textures = createSakuraTextureBundle(seed);
    const skeleton = buildSakuraBonsaiSkeleton();
    const sm = createSkinStateMachine(reduceEffects);
    sm.dissolve = 1;
    sm.targetDissolve = 1;

    const root = new THREE.Group();
    root.name = 'skin-zero-lime-sakura-bonsai';

    const canopyPivot = new THREE.Group();
    canopyPivot.name = 'sakura-canopy-pivot';
    root.add(canopyPivot);

    const uDissolve = { value: 1 };

    // -----------------------------------------------------------------------
    // 1. Rocky Base (tracks bottomChime on explode) + Merged Trunk/Branches/Roots
    // -----------------------------------------------------------------------
    const rockyBaseGeo = buildRockyBaseGeometry(
      skeleton.rockBaseRadiusScene,
      skeleton.rockBaseHeightScene
    );
    const rockyBaseMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: textures.barkAlbedo,
      bumpMap: textures.barkBump,
      bumpScale: 0.036,
      roughness: 0.97,
      metalness: 0.02,
      transparent: true,
      opacity: 1,
    });
    rockyBaseMat.customProgramCacheKey = () => 'sakura-rock-dissolve-v1';
    rockyBaseMat.onBeforeCompile = (shader) => {
      shader.uniforms.uDissolve = uDissolve;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying float vRockHeightNorm;`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\nvRockHeightNorm = clamp((position.y - (${SODA_CAN_MIN_Y_SCENE.toFixed(3)})) / 3.18, 0.0, 1.0);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uDissolve;\nvarying float vRockHeightNorm;`)
        .replace(
          '#include <dithering_fragment>',
          `if (uDissolve < 0.999 && vRockHeightNorm > uDissolve + 0.04) { discard; }
           float rockEdge = (uDissolve < 0.999 && uDissolve > 0.001) ? smoothstep(0.07, 0.0, abs(vRockHeightNorm - uDissolve)) : 0.0;
           gl_FragColor.rgb += vec3(1.0, 0.78, 0.88) * rockEdge * 0.95;
           #include <dithering_fragment>`
        );
    };
    const rockyBaseMesh = new THREE.Mesh(rockyBaseGeo, rockyBaseMat);
    rockyBaseMesh.name = 'sakura-rocky-base';
    root.add(rockyBaseMesh);

    const woodyParts: THREE.BufferGeometry[] = [];
    woodyParts.push(
      normalizeForMerge(
        buildTaperedTubeGeometry(
          skeleton.trunkPoints,
          skeleton.trunkRadii,
          52,
          14,
          '#332217',
          '#61422f',
          0.11,
          rng,
          0.16 // sculptural fluted nebari flare!
        )
      )
    );
    for (const br of skeleton.branchCurves) {
      woodyParts.push(
        normalizeForMerge(
          buildTaperedTubeGeometry(
            br.points,
            br.radii,
            18,
            8,
            '#332217',
            '#5e402d',
            0.09,
            rng
          )
        )
      );
    }
    for (const tw of skeleton.twigs) {
      woodyParts.push(
        normalizeForMerge(
          buildTaperedTubeGeometry(
            tw.points,
            tw.radii,
            10,
            6,
            '#2b1c13',
            '#4f3525',
            0.07,
            rng
          )
        )
      );
    }
    for (const rt of skeleton.roots) {
      woodyParts.push(
        normalizeForMerge(
          buildTaperedTubeGeometry(
            rt.points,
            rt.radii,
            14,
            8,
            '#302016',
            '#573d2e',
            0.12,
            rng
          )
        )
      );
    }

    const mergedWoodyGeo = mergeGeometries(woodyParts, false);
    for (const p of woodyParts) p.dispose();
    if (!mergedWoodyGeo) {
      throw new Error('Failed to merge Sakura Bonsai woody geometry');
    }

    const barkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: textures.barkAlbedo,
      bumpMap: textures.barkBump,
      bumpScale: 0.034,
      roughness: 0.92,
      metalness: 0.02,
      transparent: true,
      opacity: 1,
    });
    barkMat.customProgramCacheKey = () => 'sakura-bark-dissolve-v3';
    barkMat.onBeforeCompile = (shader) => {
      shader.uniforms.uDissolve = uDissolve;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying float vBarkHeightNorm;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vBarkHeightNorm = clamp((position.y - (${SODA_CAN_MIN_Y_SCENE.toFixed(3)})) / 3.18, 0.0, 1.0);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uDissolve;
          varying float vBarkHeightNorm;`
        )
        .replace(
          '#include <dithering_fragment>',
          `
          if (uDissolve < 0.999 && vBarkHeightNorm > uDissolve) {
            discard;
          }
          float barkEdge = (uDissolve < 0.999 && uDissolve > 0.001)
            ? smoothstep(0.075, 0.0, abs(vBarkHeightNorm - uDissolve))
            : 0.0;
          gl_FragColor.rgb += vec3(1.0, 0.80, 0.90) * barkEdge * 1.25;
          #include <dithering_fragment>`
        );
    };
    const woodyMesh = new THREE.Mesh(mergedWoodyGeo, barkMat);
    woodyMesh.name = 'sakura-trunk-and-base';
    root.add(woodyMesh);

    // -----------------------------------------------------------------------
    // 2. Instanced Frosted Blossom Puffs (1 draw call, 2 LOD counts)
    // -----------------------------------------------------------------------
    const cardData: Array<{
      pos: THREE.Vector3;
      rot: THREE.Euler;
      scale: number;
      tint: THREE.Color;
      atlasU: number;
      atlasV: number;
      isCrown: boolean;
    }> = [];

    // Delicate blush-pink & pearl-white cherry blossom tints for strong contrast against dark night & blue sky
    const tints = [
      new THREE.Color('#FFFFFF'),
      new THREE.Color('#FDE2EC'),
      new THREE.Color('#F6BFD3'),
      new THREE.Color('#EE9BB9'),
    ];

    for (const puff of skeleton.puffs) {
      for (let i = 0; i < puff.cardCount; i++) {
        // Fluffy asymmetric cloud sampling (slightly denser outer shell for crisp lacy rim!)
        const theta = rng() * Math.PI * 2;
        const cosPhi = Math.max(-1, Math.min(1, rng() * 2 - 1));
        const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
        const shellR = Math.pow(rng(), 0.48);
        const px = puff.center.x + sinPhi * Math.cos(theta) * puff.radii.x * shellR;
        const py = puff.center.y + cosPhi * puff.radii.y * shellR;
        const pz = puff.center.z + sinPhi * Math.sin(theta) * puff.radii.z * shellR;

        // Per-instance ±5% brightness jitter + subtle underside blush shading
        const baseTint = tints[Math.floor(rng() * tints.length)].clone();
        const heightShade = 0.90 + (cosPhi * 0.5 + 0.5) * 0.12;
        const jitter = (0.95 + rng() * 0.1) * heightShade;
        baseTint.multiplyScalar(jitter);

        // Bias outer shell toward Q3 (ultra-wispy feathered fringe tuft!)
        // and Q0/Q2 (with coral flecks & delicate twig) inside the cloud!
        const qIdx =
          shellR > 0.72 && rng() < 0.65
            ? 3
            : rng() < 0.28
              ? 2
              : rng() < 0.55
                ? 1
                : 0;
        const cardScaleM = puff.isLowerAccent
          ? 0.0155 + rng() * 0.0055
          : (0.0165 + rng() * 0.0075) * (shellR > 0.72 ? 0.92 : 1.05);

        cardData.push({
          pos: new THREE.Vector3(px, py, pz),
          rot: new THREE.Euler(
            (rng() - 0.5) * 1.15,
            rng() * Math.PI * 2,
            (rng() - 0.5) * 1.05
          ),
          scale: cardScaleM * SCENE_UNITS_PER_METER,
          tint: baseTint,
          atlasU: (qIdx % 2) * 0.5,
          atlasV: Math.floor(qIdx / 2) * 0.5,
          isCrown: !puff.isLowerAccent,
        });
      }
    }

    const totalBlossoms = cardData.length;
    const lowLodBlossoms = Math.max(12, Math.round(totalBlossoms * 0.4));

    const blossomGeo = buildBlossomCardGeometry();
    const atlasOffsets = new Float32Array(totalBlossoms * 2);
    for (let i = 0; i < totalBlossoms; i++) {
      atlasOffsets[i * 2] = cardData[i].atlasU;
      atlasOffsets[i * 2 + 1] = cardData[i].atlasV;
    }
    blossomGeo.setAttribute(
      'aAtlasOffset',
      new THREE.InstancedBufferAttribute(atlasOffsets, 2)
    );

    const blossomMat = createAtlasUvMaterial(textures.blossomAtlas, uDissolve);
    const blossomInstanced = new THREE.InstancedMesh(
      blossomGeo,
      blossomMat,
      totalBlossoms
    );
    blossomInstanced.name = 'sakura-blossom-canopy';

    const dummy = new THREE.Object3D();
    // Place crown cards on canopyPivot origin (just above lid rim) so gentle sway pivots naturally
    const pivotOrigin = new THREE.Vector3(0, SODA_CAN_MIN_Y_SCENE + 0.120 * SCENE_UNITS_PER_METER, -0.005 * SCENE_UNITS_PER_METER);
    canopyPivot.position.copy(pivotOrigin);

    for (let i = 0; i < totalBlossoms; i++) {
      const c = cardData[i];
      dummy.position.copy(c.pos).sub(pivotOrigin);
      dummy.rotation.copy(c.rot);
      dummy.scale.setScalar(c.scale);
      dummy.updateMatrix();
      blossomInstanced.setMatrixAt(i, dummy.matrix);
      blossomInstanced.setColorAt(i, c.tint);
    }
    blossomInstanced.instanceMatrix.needsUpdate = true;
    if (blossomInstanced.instanceColor) blossomInstanced.instanceColor.needsUpdate = true;
    blossomInstanced.count = quality === 'low' ? lowLodBlossoms : totalBlossoms;
    canopyPivot.add(blossomInstanced);

    // -----------------------------------------------------------------------
    // 3. 3 Hanging Blossom Strands (Verlet chains -> 1 InstancedMesh draw call)
    // -----------------------------------------------------------------------
    const strands: VerletStrandState[] = skeleton.strands.map((spec) =>
      createVerletStrand(spec.anchor, spec.jointCount, spec.segmentLenM, 0.92, 1 / 120)
    );
    const strandNodeTotal = skeleton.strands.reduce((sum, s) => sum + s.jointCount, 0);
    const strandGeo = new THREE.PlaneGeometry(1, 1);
    const strandOffsets = new Float32Array(strandNodeTotal * 2);
    for (let i = 0; i < strandNodeTotal; i++) {
      // Bias strongly toward Q3 (ultra-feathery wispy edge cluster -> UV 0.5, 0)
      // and Q1 (airy snow-white tuft -> UV 0.5, 0.5) so hanging wisps feel lacy & delicate
      const useWispy = i % 3 !== 1;
      strandOffsets[i * 2] = 0.5;
      strandOffsets[i * 2 + 1] = useWispy ? 0.0 : 0.5;
    }
    strandGeo.setAttribute(
      'aAtlasOffset',
      new THREE.InstancedBufferAttribute(strandOffsets, 2)
    );
    const strandMesh = new THREE.InstancedMesh(strandGeo, blossomMat, strandNodeTotal);
    strandMesh.name = 'sakura-hanging-strands';
    strandMesh.visible = quality === 'high';
    for (let i = 0; i < strandNodeTotal; i++) {
      strandMesh.setColorAt(i, tints[i % 2]);
    }
    if (strandMesh.instanceColor) strandMesh.instanceColor.needsUpdate = true;
    root.add(strandMesh);

    const strandTaperTable = [0.56, 0.70, 0.54, 0.36];
    const syncStrandInstances = () => {
      let idx = 0;
      for (let s = 0; s < strands.length; s++) {
        const st = strands[s];
        const baseScale = skeleton.strands[s].blossomScaleM * SCENE_UNITS_PER_METER;
        for (let j = 0; j < st.joints.length; j++) {
          const jt = st.joints[j];
          dummy.position.set(jt.x, jt.y, jt.z);
          // Delicate feathered tilt alternating down each weeping cherry wisp
          dummy.rotation.set(
            0.28 * (j % 2 === 0 ? 1 : -1),
            j * 1.15 + s * 1.3,
            j % 2 === 0 ? 0.16 : -0.16
          );
          const taper = strandTaperTable[Math.min(strandTaperTable.length - 1, j)];
          dummy.scale.setScalar(baseScale * taper * 0.94);
          dummy.updateMatrix();
          strandMesh.setMatrixAt(idx++, dummy.matrix);
        }
      }
      strandMesh.instanceMatrix.needsUpdate = true;
    };
    syncStrandInstances();

    // -----------------------------------------------------------------------
    // 4. Pooled Sculpted 3D Falling Sakura Petals & Mini Blossoms (1 draw call)
    // -----------------------------------------------------------------------
    const maxPetals = SKIN_BUDGETS.desktopMaxPetals;
    const petalPool = createPetalPool(maxPetals, seed + 91);
    const petalGeo = buildSculptedPetalGeometry();
    const petalOffsetData = new Float32Array(maxPetals * 2);
    const petalMetaData = new Float32Array(maxPetals * 2);
    const petalOffsetAttr = new THREE.InstancedBufferAttribute(petalOffsetData, 2);
    const petalMetaAttr = new THREE.InstancedBufferAttribute(petalMetaData, 2);
    petalGeo.setAttribute('aPetalOffset', petalOffsetAttr);
    petalGeo.setAttribute('aPetalMeta', petalMetaAttr);

    const petalUniforms = {
      uTime: { value: 0 },
      uDissolve: { value: 1 },
      uReduceEffects: { value: reduceEffects ? 1 : 0 },
    };

    const petalMat = new THREE.MeshStandardMaterial({
      map: textures.petalSprite,
      transparent: true,
      alphaTest: 0.03,
      side: THREE.DoubleSide,
      roughness: 0.52,
      metalness: 0.0,
      depthWrite: false,
      emissive: new THREE.Color('#ffdce7'),
      emissiveIntensity: 0.1,
    });
    petalMat.customProgramCacheKey = () => 'sakura-petal-sss-v2';
    petalMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = petalUniforms.uTime;
      shader.uniforms.uDissolve = petalUniforms.uDissolve;
      shader.uniforms.uReduceEffects = petalUniforms.uReduceEffects;

      const flutterHz = Number.isFinite(SKIN_FREQUENCIES_HZ.petalFlutter)
        ? SKIN_FREQUENCIES_HZ.petalFlutter
        : 1.45;
      const shimmerHz = Number.isFinite(SKIN_FREQUENCIES_HZ.petalShimmer)
        ? SKIN_FREQUENCIES_HZ.petalShimmer
        : 0.42;
      const flutterOmega = (flutterHz * Math.PI * 2).toFixed(4);
      const shimmerOmega = (shimmerHz * Math.PI * 2).toFixed(4);

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec2 aPetalOffset;
          attribute vec2 aPetalMeta;
          varying vec2 vPetalUv;
          varying float vPetalPhase;
          varying float vPetalAlpha;
          varying float vPetalTip;
          uniform float uTime;
          uniform float uReduceEffects;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          vPetalUv = uv * 0.5 + aPetalOffset;
          vPetalPhase = aPetalMeta.x;
          vPetalAlpha = aPetalMeta.y;
          vPetalTip = clamp(uv.y, 0.0, 1.0);`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float isBlossom = step(0.25, aPetalOffset.x) * step(0.25, aPetalOffset.y);
          float edgeMask = mix(abs(uv.x - 0.5) * 2.0 * (0.4 + 0.6 * uv.y), length(uv - vec2(0.5)) * 1.8, isBlossom);
          float flexAmp = mix(0.018, 0.008, isBlossom) * (1.0 - uReduceEffects);
          transformed.y += sin(uTime * ${flutterOmega} + vPetalPhase + uv.y * 2.4) * edgeMask * flexAmp;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uDissolve;
          uniform float uReduceEffects;
          varying vec2 vPetalUv;
          varying float vPetalPhase;
          varying float vPetalAlpha;
          varying float vPetalTip;`
        )
        .replace(
          '#include <map_fragment>',
          `vec4 sampledDiffuseColor = texture2D( map, vPetalUv );
          diffuseColor *= sampledDiffuseColor;
          diffuseColor.a *= vPetalAlpha * uDissolve;`
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          // View-space backlit subsurface translucency + pearlescent Fresnel rim glow
          vec3 backLightV = normalize(vec3(0.25, 0.68, -0.69));
          float sssBack = pow(clamp(dot(-geometryViewDir, backLightV), 0.0, 1.0), 2.0);
          float rim = pow(clamp(1.0 - abs(dot(normalize(normal), geometryViewDir)), 0.0, 1.0), 2.1);
          float shimmer = (0.5 + 0.5 * sin(uTime * ${shimmerOmega} + vPetalPhase * 1.7)) * (1.0 - uReduceEffects);
          vec3 sssTint = mix(vec3(1.0, 0.74, 0.83), vec3(1.0, 0.96, 0.98), vPetalTip);
          reflectedLight.directDiffuse = reflectedLight.directDiffuse * 1.05
            + diffuseColor.rgb * 0.28
            + sssTint * (sssBack * 0.42 + rim * (0.34 + 0.14 * shimmer));`
        );
    };

    const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, maxPetals);
    petalMesh.name = 'sakura-falling-petals';
    petalMesh.frustumCulled = false;
    const upAxis = new THREE.Vector3(0, 1, 0);
    const targetNormal = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const yawQuat = new THREE.Quaternion();

    // UV offsets matching the 2x2 procedural petal atlas (flipY = true)
    const petalAtlasQuadrants: ReadonlyArray<readonly [number, number]> = [
      [0.0, 0.0], // Q0: Classic snow-white & coral-blush notched petal
      [0.5, 0.0], // Q1: Slender deep-blush sakura petal
      [0.0, 0.5], // Q2: Airy ivory-white curled outer petal
      [0.5, 0.5], // Q3: Whole 5-petal mini cherry blossom floret
    ];

    let liveParticleCount = 0;
    const syncPetalInstances = (
      dissolve: number,
      reduce: boolean,
      q: SkinQualityTier,
      stepLevel: SkinStepDownLevel,
      explodeFade: number
    ) => {
      if (reduce || explodeFade <= 0.02) {
        petalMesh.visible = false;
        petalMesh.count = 0;
        liveParticleCount = 0;
        return;
      }
      const stepCfg = getStepDownConfig(stepLevel);
      const baseCap = q === 'low' ? SKIN_BUDGETS.mobileMaxPetals : SKIN_BUDGETS.desktopMaxPetals;
      const cap = Math.max(0, Math.round(baseCap * stepCfg.particleScale));
      const effFade = dissolve * explodeFade;
      petalUniforms.uDissolve.value = effFade;
      petalMesh.visible = effFade > 0.02 && cap > 0;
      let activeIdx = 0;
      for (let i = 0; i < petalPool.particles.length && activeIdx < cap; i++) {
        const p = petalPool.particles[i];
        if (!p.active || p.opacity <= 0.01) continue;
        dummy.position.set(
          p.x * SCENE_UNITS_PER_METER,
          SODA_CAN_MIN_Y_SCENE + p.y * SCENE_UNITS_PER_METER,
          p.z * SCENE_UNITS_PER_METER
        );
        targetNormal.set(p.nx, p.ny, p.nz).normalize();
        quat.setFromUnitVectors(upAxis, targetNormal);
        yawQuat.setFromAxisAngle(upAxis, p.yaw);
        dummy.quaternion.copy(quat).multiply(yawQuat);
        // True alpha fading in shader — keep natural physical petal scale!
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        petalMesh.setMatrixAt(activeIdx, dummy.matrix);
        petalMesh.setColorAt(activeIdx, tints[p.tintIndex % tints.length]);
        const qOff = petalAtlasQuadrants[p.variantIndex % 4];
        petalOffsetData[activeIdx * 2] = qOff[0];
        petalOffsetData[activeIdx * 2 + 1] = qOff[1];
        petalMetaData[activeIdx * 2] = p.flutterPhase;
        petalMetaData[activeIdx * 2 + 1] = p.opacity;
        activeIdx++;
      }
      petalMesh.count = activeIdx;
      liveParticleCount = activeIdx;
      petalMesh.instanceMatrix.needsUpdate = true;
      petalOffsetAttr.needsUpdate = true;
      petalMetaAttr.needsUpdate = true;
      if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;
    };
    root.add(petalMesh);

    // Seed a graceful floating cascade immediately so first frame / turnaround sheet looks alive
    if (!reduceEffects) {
      triggerPetalBurst(petalPool, quality === 'low' ? 14 : 32, undefined, 0.055);
      for (let i = 0; i < 65; i++) {
        stepPetalPool(petalPool, 0.035, 0, false);
      }
      syncPetalInstances(1, false, quality, quality === 'low' ? 4 : 0, 1);
    }

    // -----------------------------------------------------------------------
    // 4b. Ambient Sakura-Pollen & Blush Bokeh Motes (8th draw call, 0 textures!)
    // -----------------------------------------------------------------------
    const maxBokeh = 36;
    const bokehPos = new Float32Array(maxBokeh * 3);
    const bokehPhase = new Float32Array(maxBokeh);
    const bokehSpeed = new Float32Array(maxBokeh);
    const bokehSize = new Float32Array(maxBokeh);
    const bokehColor = new Float32Array(maxBokeh * 3);
    const bokehPalette = [
      new THREE.Color('#FFE7B8'), // warm golden pollen
      new THREE.Color('#FFF5F8'), // pearl snow blush
      new THREE.Color('#F7B8CC'), // soft sakura rose
    ];
    for (let i = 0; i < maxBokeh; i++) {
      // Bias slightly toward front/sides so motes shimmer cleanly across the dark blue can
      const angle = (rng() - 0.5) * Math.PI * 1.45;
      const radM = 0.034 + rng() * 0.062;
      const yM = 0.015 + rng() * 0.175;
      bokehPos[i * 3] = Math.sin(angle) * radM * SCENE_UNITS_PER_METER;
      bokehPos[i * 3 + 1] = SODA_CAN_MIN_Y_SCENE + yM * SCENE_UNITS_PER_METER;
      bokehPos[i * 3 + 2] = Math.cos(angle) * radM * SCENE_UNITS_PER_METER;
      bokehPhase[i] = rng() * Math.PI * 2;
      bokehSpeed[i] = 0.06 + rng() * 0.08;
      bokehSize[i] = 0.7 + rng() * 1.5;
      const col = bokehPalette[i % bokehPalette.length];
      bokehColor[i * 3] = col.r;
      bokehColor[i * 3 + 1] = col.g;
      bokehColor[i * 3 + 2] = col.b;
    }
    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
    bokehGeo.setAttribute('aPhase', new THREE.BufferAttribute(bokehPhase, 1));
    bokehGeo.setAttribute('aSpeed', new THREE.BufferAttribute(bokehSpeed, 1));
    bokehGeo.setAttribute('aSize', new THREE.BufferAttribute(bokehSize, 1));
    bokehGeo.setAttribute('aColor', new THREE.BufferAttribute(bokehColor, 3));
    bokehGeo.setDrawRange(0, quality === 'low' ? 16 : maxBokeh);

    const bokehUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: reduceEffects ? 0 : 0.72 },
      uBaseSize: { value: 14.0 },
      uReduceEffects: { value: reduceEffects ? 1 : 0 },
    };
    const bokehHz = Number.isFinite(SKIN_FREQUENCIES_HZ.bokehTwinkle)
      ? SKIN_FREQUENCIES_HZ.bokehTwinkle
      : 0.34;
    const bokehOmega = (bokehHz * Math.PI * 2).toFixed(4);
    const bokehMat = new THREE.ShaderMaterial({
      uniforms: bokehUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aPhase;
        attribute float aSpeed;
        attribute float aSize;
        attribute vec3 aColor;
        uniform float uTime;
        uniform float uBaseSize;
        uniform float uReduceEffects;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float t = uTime * (1.0 - uReduceEffects);
          // Lazy diagonal breeze drift wrapping gently around the can height
          float span = 3.8;
          float yRel = p.y - (${SODA_CAN_MIN_Y_SCENE.toFixed(3)});
          yRel = mod(yRel - t * aSpeed * 1.15 + span, span);
          p.y = (${SODA_CAN_MIN_Y_SCENE.toFixed(3)}) + yRel;
          p.x += sin(t * 0.42 + aPhase) * 0.22;
          p.z += cos(t * 0.31 + aPhase * 1.3) * 0.16;

          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPos;
          gl_PointSize = clamp(aSize * uBaseSize * (7.5 / max(1.5, -mvPos.z)), 3.0, 32.0);
          vColor = aColor;
          float edgeFade = smoothstep(0.0, 0.45, yRel) * smoothstep(span, span - 0.55, yRel);
          float twinkle = 0.55 + 0.45 * sin(uTime * ${bokehOmega} + aPhase * 2.1);
          vAlpha = edgeFade * mix(1.0, twinkle, 1.0 - uReduceEffects);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
          if (d > 1.0) discard;
          float halo = smoothstep(1.0, 0.0, d);
          float core = exp(-d * d * 5.2);
          float ring = smoothstep(0.92, 0.72, d) * smoothstep(0.45, 0.72, d) * 0.24;
          float alpha = (core * 0.52 + halo * 0.22 + ring) * vAlpha * uOpacity;
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
    });
    const bokehPoints = new THREE.Points(bokehGeo, bokehMat);
    bokehPoints.name = 'sakura-bokeh-motes';
    bokehPoints.frustumCulled = false;
    bokehPoints.visible = !reduceEffects;
    root.add(bokehPoints);

    // -----------------------------------------------------------------------
    // 5. HOLO Iridescent Foil Collar & Punt Bands (merged = 1 draw call!)
    // -----------------------------------------------------------------------
    const holoHandle = createHoloFoilMaterial({
      holoTex: textures.holoDetail,
      baseColorHex: '#c8d8ff',
      opacity: 0.72,
      cacheKey: 'sakura-bonsai-holo-v2',
    });
    const upperFoilRaw = buildProfileBandGeo(LABEL_SAFE_ZONE.maxYScene + 0.16, 1.09, 0.015);
    const lowerFoilRaw = buildProfileBandGeo(-1.08, LABEL_SAFE_ZONE.minYScene - 0.16, 0.015);
    const mergedFoilGeo = mergeGeometries(
      [normalizeForMerge(upperFoilRaw), normalizeForMerge(lowerFoilRaw)],
      false
    );
    if (!mergedFoilGeo) {
      throw new Error('Failed to merge Sakura Bonsai holo foil bands');
    }
    const holoBandMesh = new THREE.Mesh(mergedFoilGeo, holoHandle.material);
    holoBandMesh.name = 'sakura-holo-bands';
    root.add(holoBandMesh);

    // -----------------------------------------------------------------------
    // 6. Intro / Cart Pulse Base Ring (1 draw call, hidden when idle)
    // -----------------------------------------------------------------------
    const pulseRingGeo = new THREE.RingGeometry(0.88, 0.98, 64);
    pulseRingGeo.rotateX(-Math.PI / 2);
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(SKIN_PALETTE.holoRim),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
    pulseRing.position.y = SODA_CAN_MIN_Y_SCENE - 0.01;
    pulseRing.visible = false;
    root.add(pulseRing);

    const portraitCamera = new THREE.PerspectiveCamera(34, 512 / 640, 0.1, 30);
    portraitCamera.position.set(0.55, 0.52, 7.2);
    portraitCamera.lookAt(0, 0.28, 0);

    // Compute accurate triangle count
    const rockyTris = (rockyBaseGeo.index?.count ?? rockyBaseGeo.attributes.position.count) / 3;
    const woodyTris = mergedWoodyGeo.attributes.position.count / 3;
    const blossomTris = (blossomGeo.index?.count ?? blossomGeo.attributes.position.count) / 3;
    const petalTris = (petalGeo.index?.count ?? petalGeo.attributes.position.count) / 3;
    const foilTris = mergedFoilGeo.attributes.position.count / 3;
    const totalTris = Math.round(
      rockyTris +
        woodyTris +
        blossomTris * totalBlossoms +
        2 * strandNodeTotal +
        petalTris * maxPetals +
        foilTris +
        96
    );

    let activeQuality: SkinQualityTier = quality;
    let activeStepDown: SkinStepDownLevel = quality === 'low' ? 4 : 0;

    const applyLodVisibility = () => {
      const cfg = getStepDownConfig(activeStepDown);
      // Full material & blossom quality retained under Reduce effects on desktop
      const useLowBlossoms = sm.reducedEffects
        ? activeQuality === 'low'
        : activeQuality === 'low' || cfg.lowBlossomLod;
      blossomInstanced.count = useLowBlossoms ? lowLodBlossoms : totalBlossoms;
      holoHandle.uniforms.uSparkleEnable.value = !sm.reducedEffects && cfg.enableSparkle ? 1 : 0;
    };

    const setQuality = (nextQ: SkinQualityTier) => {
      activeQuality = nextQ;
      applyLodVisibility();
    };

    const setStepDown = (level: SkinStepDownLevel) => {
      activeStepDown = level;
      applyLodVisibility();
    };

    const setDissolve = (val: number) => {
      const clamped = Math.max(0, Math.min(1, val));
      uDissolve.value = clamped;
      barkMat.opacity = clamped;
      rockyBaseMat.opacity = clamped;
      holoHandle.uniforms.uDissolve.value = clamped;
      root.visible = clamped > 0.002;
    };

    const triggerPulse = (anim: Exclude<SkinAnimationName, 'idle'>) => {
      triggerSkinAnimation(sm, anim);
      if (sm.reducedEffects) return;
      if (anim === 'lobbyIntro') {
        triggerPetalBurst(petalPool, activeQuality === 'low' ? 14 : 36, undefined, 0.14);
      } else if (anim === 'cartPulse') {
        triggerPetalBurst(petalPool, 18, { x: 0, y: 0.015, z: 0 }, 0.16);
      } else if (anim === 'selectPulse') {
        triggerPetalBurst(petalPool, 10, undefined, 0.11);
      }
    };

    const skipIntro = (): boolean => {
      if (sm.anim !== 'lobbyIntro') return false;
      skipSkinAnimation(sm);
      setDissolve(1);
      root.rotation.y = 0;
      pulseRing.visible = false;
      return true;
    };

    const isIntroActive = (): boolean => sm.anim === 'lobbyIntro';

    return {
      root,
      portraitCamera,
      stats: {
        geometries: 7, // rockyBase, mergedWoody, blossom, strand, petal, mergedFoil, bokeh
        materials: 7, // rockyBase, bark, blossom, petal, holo, pulseRing, bokeh
        textures: 5,
        triangles: totalTris,
        drawCalls: 8,
      },
      update(frame) {
        sm.reducedEffects = frame.reduceEffects;
        if (frame.stepDownLevel !== undefined && frame.stepDownLevel !== activeStepDown) {
          activeStepDown = frame.stepDownLevel;
        }
        if (frame.quality !== activeQuality) {
          activeQuality = frame.quality;
        }
        applyLodVisibility();

        const isLobbyIntro = sm.anim === 'lobbyIntro' && !frame.reduceEffects;
        const introProgress = isLobbyIntro
          ? Math.min(1, sm.animTimeSec / Math.max(0.01, SKIN_TIMING.equipSequenceSec))
          : 1;
        // During the 1.2s equip sequence, sweep reveal monotonically bottom-to-top
        // instead of letting the faster 0.5s lifecycle crossfade clamp it.
        const pose = stepSkinStateMachine(sm, frame.dt);
        const explodePose = computeExplodeSkinLayerPose(frame.explodedAmount);
        const effDissolve = isLobbyIntro
          ? Math.max(0.004, introProgress)
          : Math.min(sm.dissolve, frame.dissolve);
        const organicDissolve = effDissolve * explodePose.organicOpacity;

        setDissolve(effDissolve);
        if (effDissolve <= 0.002) {
          liveParticleCount = 0;
          return;
        }

        // Explode layer tracking: rocky base follows bottomChime (-0.34*t), foil bands hug bodyMesh (0)
        rockyBaseMesh.position.y = explodePose.bottomBaseOffsetY;
        rockyBaseMat.opacity = (isLobbyIntro ? 1 : effDissolve) * explodePose.rockBaseOpacity;
        rockyBaseMesh.visible = rockyBaseMat.opacity > 0.01;
        holoBandMesh.position.y = explodePose.bandOffsetY;

        // Organic trunk & canopy fade gracefully before metal layers separate
        barkMat.opacity = isLobbyIntro ? explodePose.organicOpacity : organicDissolve;
        woodyMesh.visible = organicDissolve > 0.01;
        uDissolve.value = organicDissolve;
        canopyPivot.visible = organicDissolve > 0.01;

        // Subtle crown breathing & two-sine sway (zero under Reduce effects)
        canopyPivot.rotation.set(pose.canopySwayRadX, 0, pose.canopySwayRadZ);
        canopyPivot.scale.setScalar(pose.blossomScaleFactor * explodePose.canopyScale);

        // Keep bonsai anchored strictly behind the can (-Z arc) during reveal so trunk never crosses front label
        root.rotation.y = 0;

        // Rising luminous ring from base to canopy top over 1.2s during equip; flat base pulse on cart/select
        if (isLobbyIntro && explodePose.organicOpacity > 0.25) {
          const revealRing = evaluateRevealRingState(
            introProgress,
            SODA_CAN_MIN_Y_SCENE - 0.01,
            SODA_CAN_MIN_Y_SCENE + 0.145 * SCENE_UNITS_PER_METER
          );
          pulseRing.visible = revealRing.opacity > 0.01;
          pulseRing.position.y = revealRing.yScene;
          pulseRing.scale.setScalar(revealRing.scale);
          pulseRingMat.opacity = revealRing.opacity * 0.68;
        } else if (pose.baseRingPulse > 0.01 && !frame.reduceEffects && explodePose.organicOpacity > 0.25) {
          pulseRing.visible = true;
          pulseRing.position.y = SODA_CAN_MIN_Y_SCENE - 0.01;
          const expand = 1 + (1 - pose.baseRingPulse * 0.55) * 0.9;
          pulseRing.scale.setScalar(expand);
          pulseRingMat.opacity = pose.baseRingPulse * 0.65 * effDissolve;
        } else {
          pulseRing.visible = false;
        }

        // HOLO shader uniforms (all periodic frequencies strictly < 3 Hz)
        holoHandle.uniforms.uTime.value = frame.elapsedSec;
        holoHandle.uniforms.uScanProgress.value = pose.scanBandProgress;
        holoHandle.uniforms.uReduceEffects.value = frame.reduceEffects ? 1 : 0;

        // Hanging strands physics (step-down level 2 disables; static pose under Reduce effects)
        const stepCfg = getStepDownConfig(activeStepDown);
        const allowStrands =
          explodePose.organicOpacity > 0.05 &&
          (frame.reduceEffects ? activeQuality === 'high' : activeQuality === 'high' && stepCfg.enableStrands);
        strandMesh.visible = allowStrands;
        if (allowStrands && !frame.reduceEffects) {
          const windX = Math.sin(frame.elapsedSec * Math.PI * 2 * SKIN_FREQUENCIES_HZ.strandWindX) * 0.85;
          const windZ = Math.cos(frame.elapsedSec * Math.PI * 2 * SKIN_FREQUENCIES_HZ.strandWindZ) * 0.6;
          for (let i = 0; i < strands.length; i++) {
            stepVerletStrand(strands[i], {
              dt: frame.dt,
              windX,
              windZ,
              yawAccelRadPerSec2: frame.canYawAccelRadPerSec2,
              collideWithCan: true,
            });
          }
          syncStrandInstances();
        }

        // Falling petal pool simulation & subsurface shader uniforms (scaled by step-down level 1+)
        petalUniforms.uTime.value = frame.elapsedSec;
        petalUniforms.uReduceEffects.value = frame.reduceEffects ? 1 : 0;
        if (!frame.reduceEffects && explodePose.organicOpacity > 0.05) {
          const baseSpawn = activeQuality === 'low' ? 5.5 : 13.5;
          stepPetalPool(
            petalPool,
            frame.dt,
            baseSpawn * stepCfg.particleScale,
            effDissolve > 0.7 && explodePose.organicOpacity > 0.7
          );
        }
        syncPetalInstances(
          effDissolve,
          frame.reduceEffects,
          activeQuality,
          activeStepDown,
          explodePose.organicOpacity
        );

        // Ambient luminous bokeh motes (hidden under Reduce effects, explode, or heavy step-down)
        const allowBokeh =
          !frame.reduceEffects &&
          explodePose.organicOpacity > 0.05 &&
          activeStepDown < 3 &&
          effDissolve > 0.05;
        bokehPoints.visible = allowBokeh;
        if (allowBokeh) {
          bokehGeo.setDrawRange(0, activeQuality === 'low' ? 16 : maxBokeh);
          bokehUniforms.uTime.value = frame.elapsedSec;
          bokehUniforms.uOpacity.value = 0.72 * effDissolve * explodePose.organicOpacity;
          bokehUniforms.uReduceEffects.value = 0;
        }
      },
      setQuality,
      setStepDown,
      setDissolve,
      setVisible(vis) {
        root.visible = vis;
      },
      triggerPulse,
      skipIntro,
      isIntroActive,
      getActiveParticleCount() {
        return liveParticleCount;
      },
      dispose() {
        rockyBaseGeo.dispose();
        mergedWoodyGeo.dispose();
        blossomGeo.dispose();
        strandGeo.dispose();
        petalGeo.dispose();
        bokehGeo.dispose();
        mergedFoilGeo.dispose();
        pulseRingGeo.dispose();
        rockyBaseMat.dispose();
        barkMat.dispose();
        blossomMat.dispose();
        petalMat.dispose();
        bokehMat.dispose();
        pulseRingMat.dispose();
        holoHandle.dispose();
        textures.dispose();
      },
    };
  },
};
