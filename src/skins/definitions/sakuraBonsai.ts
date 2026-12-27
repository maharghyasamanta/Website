/**
 * "Sakura Bonsai" — HOLO tier premium skin for Zero Lime (`id: 'blue'`).
 * Procedural miniature flowering sakura bonsai growing from a mossy rocky base
 * around the back of the can, keeping the front ±55° label completely unobstructed.
 *
 * Budgets:
 * - Triangles: ~11,500 (LOD0), ~5,200 (LOD1) — budget <= 25,000
 * - Draw calls: <= 8 (merged woody+rock base = 1, instanced blossoms = 1,
 *   hanging strands = 1, falling petals = 1, holo foil collar + base = 2,
 *   intro/cart pulse ring = 1 -> max 7 draw calls!)
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  LABEL_SAFE_ZONE,
  SCENE_UNITS_PER_METER,
  SKIN_BUDGETS,
  SKIN_FREQUENCIES_HZ,
  SKIN_PALETTE,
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
  rng?: () => number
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

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Subtle organic gnarl bump without NaN risk
      const ripple =
        1 +
        Math.sin(theta * 3 + t * 14.0) * roughNoiseAmp +
        Math.cos(theta * 5 - t * 9.0) * roughNoiseAmp * 0.45 +
        (rng ? (rng() - 0.5) * roughNoiseAmp * 0.25 : 0);
      const r = Math.max(0.004, baseR * ripple);

      const vx = p.x + r * (cosT * N.x + sinT * B.x);
      const vy = p.y + r * (cosT * N.y + sinT * B.y);
      const vz = p.z + r * (cosT * N.z + sinT * B.z);

      positions.push(vx, vy, vz);
      uvs.push(u * 1.4, t * 3.2);

      // Slight vertical & ridge color modulation
      const blend = Math.max(0, Math.min(1, 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(theta * 2 + t * 6))));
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
 * Irregular noise-displaced rocky base disc sitting beneath the can punt
 * with moss accents (#6E7B45) painted directly into vertex colors.
 */
function buildRockyBaseGeometry(
  radiusScene: number,
  heightScene: number
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radiusScene * 0.94, radiusScene * 1.04, heightScene, 36, 4);
  // Position so top sits right under the can punt (SODA_CAN_MIN_Y_SCENE)
  geo.translate(0, SODA_CAN_MIN_Y_SCENE - heightScene * 0.48, 0);

  const pos = geo.attributes.position;
  const colAttr = new Float32Array(pos.count * 3);
  const cRock = new THREE.Color(SKIN_PALETTE.rockBase);
  const cDark = new THREE.Color('#392d25');
  const cMoss = new THREE.Color(SKIN_PALETTE.mossAccent);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const radial = Math.hypot(x, z);
    const normR = radial / Math.max(0.001, radiusScene);

    // Organic craggy rock rim & undulating top lip
    const rimNoise =
      Math.sin(angle * 5.0) * 0.045 +
      Math.cos(angle * 9.0 + 0.7) * 0.03 +
      Math.sin(angle * 13.0 - 0.4) * 0.018;
    const scaleR = 1 + rimNoise * Math.min(1, normR);
    const nx = x * scaleR;
    const nz = z * scaleR;

    const topBias = Math.max(0, Math.min(1, (y - (SODA_CAN_MIN_Y_SCENE - heightScene)) / Math.max(0.001, heightScene)));
    // Slight mounding around the trunk side (-Z back-left)
    const trunkSide = Math.max(0, Math.min(1, (-nz / Math.max(0.001, radiusScene) + 0.35) * 0.75));
    const ny =
      y +
      topBias *
        (Math.sin(angle * 7.0) * 0.015 + Math.cos(angle * 4.0) * 0.01 + trunkSide * 0.03);

    pos.setXYZ(i, nx, ny, nz);

    const mossMask =
      topBias > 0.65 && normR > 0.42
        ? Math.max(0, Math.sin(angle * 3.0 + 1.2) * 0.55 + Math.cos(angle * 7.0) * 0.35)
        : 0;
    tmp.copy(cDark).lerp(cRock, Math.max(0, Math.min(1, 0.35 + topBias * 0.65)));
    if (mossMask > 0.18) {
      tmp.lerp(cMoss, Math.min(0.82, mossMask));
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
 * Create a thin curved card geometry mapped to one quadrant of the 2x2 blossom atlas.
 * Using `PlaneGeometry(w, h, 2, 2)` gently cupped adds parallax volume from every angle.
 */
function buildBlossomCardGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 2, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r2 = Math.max(0, Math.min(1, x * x + y * y));
    pos.setZ(i, (0.25 - r2) * 0.22);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Build a 2x2 atlas quadrant UV offset attribute so one InstancedMesh displays all
 * 4 unique frosted blossom tufts in a single draw call.
 */
function createAtlasUvMaterial(
  blossomAtlas: THREE.CanvasTexture,
  uDissolve: { value: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: blossomAtlas,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
    emissive: new THREE.Color('#3a1520'),
    emissiveIntensity: 0.08,
  });

  mat.customProgramCacheKey = () => 'sakura-blossom-card-v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDissolve = uDissolve;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aAtlasOffset;
        varying vec2 vAtlasUv;
        varying float vCardHeightNorm;`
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
          float h = instWorld.y + 2.65;
        #else
          float h = transformed.y + 1.28;
        #endif
        vCardHeightNorm = clamp(h / 4.2 + (instSeed - 0.5) * 0.08, 0.0, 1.0);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uDissolve;
        varying vec2 vAtlasUv;
        varying float vCardHeightNorm;`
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
        // Balanced backlit petal translucency preserving pink blush & coral-red flecks
        float blossomEdge = (uDissolve < 0.999 && uDissolve > 0.001)
          ? smoothstep(0.08, 0.0, abs(vCardHeightNorm - uDissolve))
          : 0.0;
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.14, 0.10, 0.12) + vec3(1.0, 0.85, 0.9) * blossomEdge * 1.1;`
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
      bumpScale: 0.024,
      roughness: 0.92,
      metalness: 0.04,
      transparent: true,
      opacity: 1,
    });
    const rockyBaseMesh = new THREE.Mesh(rockyBaseGeo, rockyBaseMat);
    rockyBaseMesh.name = 'sakura-rocky-base';
    root.add(rockyBaseMesh);

    const woodyParts: THREE.BufferGeometry[] = [];
    woodyParts.push(
      normalizeForMerge(
        buildTaperedTubeGeometry(
          skeleton.trunkPoints,
          skeleton.trunkRadii,
          44,
          12,
          SKIN_PALETTE.barkDark,
          SKIN_PALETTE.barkHighlight,
          0.11,
          rng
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
            SKIN_PALETTE.barkDark,
            SKIN_PALETTE.barkHighlight,
            0.09,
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
            12,
            8,
            SKIN_PALETTE.barkDark,
            SKIN_PALETTE.rockBase,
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
      bumpScale: 0.024,
      roughness: 0.88,
      metalness: 0.04,
      transparent: true,
      opacity: 1,
    });
    barkMat.customProgramCacheKey = () => 'sakura-bark-dissolve-v1';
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
          vBarkHeightNorm = clamp((position.y - (${SODA_CAN_MIN_Y_SCENE.toFixed(3)})) / 3.7, 0.0, 1.0);`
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
            ? smoothstep(0.07, 0.0, abs(vBarkHeightNorm - uDissolve))
            : 0.0;
          gl_FragColor.rgb += vec3(1.0, 0.85, 0.9) * barkEdge * 1.15;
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

    const tints = [
      new THREE.Color(SKIN_PALETTE.sakuraWhite),
      new THREE.Color(SKIN_PALETTE.sakuraPalePink),
      new THREE.Color(SKIN_PALETTE.sakuraBlushPink),
      new THREE.Color('#FFEFF4'),
    ];

    for (const puff of skeleton.puffs) {
      for (let i = 0; i < puff.cardCount; i++) {
        // Fibonacci-ish noisy shell sampling for lush rounded frosted clusters
        const theta = rng() * Math.PI * 2;
        const cosPhi = Math.max(-1, Math.min(1, rng() * 2 - 1));
        const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
        const shellR = Math.pow(rng(), 0.42);
        const px = puff.center.x + sinPhi * Math.cos(theta) * puff.radii.x * shellR;
        const py = puff.center.y + cosPhi * puff.radii.y * shellR;
        const pz = puff.center.z + sinPhi * Math.sin(theta) * puff.radii.z * shellR;

        // Per-instance ±5% brightness jitter matching spec
        const baseTint = tints[Math.floor(rng() * tints.length)].clone();
        const jitter = 0.95 + rng() * 0.1;
        baseTint.multiplyScalar(jitter);

        const qIdx = Math.floor(rng() * 4);
        cardData.push({
          pos: new THREE.Vector3(px, py, pz),
          rot: new THREE.Euler(
            (rng() - 0.5) * 1.1,
            rng() * Math.PI * 2,
            (rng() - 0.5) * 1.1
          ),
          scale: (puff.isLowerAccent ? 0.017 : 0.022 + rng() * 0.013) * SCENE_UNITS_PER_METER,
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
    // Place crown cards on canopyPivot origin (slightly above lid rim) so gentle sway pivots naturally
    const pivotOrigin = new THREE.Vector3(0, SODA_CAN_MIN_Y_SCENE + 0.125 * SCENE_UNITS_PER_METER, -0.005 * SCENE_UNITS_PER_METER);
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
      const q = i % 4;
      strandOffsets[i * 2] = (q % 2) * 0.5;
      strandOffsets[i * 2 + 1] = Math.floor(q / 2) * 0.5;
    }
    strandGeo.setAttribute(
      'aAtlasOffset',
      new THREE.InstancedBufferAttribute(strandOffsets, 2)
    );
    const strandMesh = new THREE.InstancedMesh(strandGeo, blossomMat, strandNodeTotal);
    strandMesh.name = 'sakura-hanging-strands';
    strandMesh.visible = quality === 'high';
    for (let i = 0; i < strandNodeTotal; i++) {
      strandMesh.setColorAt(i, tints[i % tints.length]);
    }
    if (strandMesh.instanceColor) strandMesh.instanceColor.needsUpdate = true;
    root.add(strandMesh);

    const syncStrandInstances = () => {
      let idx = 0;
      for (let s = 0; s < strands.length; s++) {
        const st = strands[s];
        const baseScale = skeleton.strands[s].blossomScaleM * SCENE_UNITS_PER_METER;
        for (let j = 0; j < st.joints.length; j++) {
          const jt = st.joints[j];
          dummy.position.set(jt.x, jt.y, jt.z);
          // Alternate angle slightly down strand for natural hanging tassel look
          dummy.rotation.set(0.18 * (j % 2 === 0 ? 1 : -1), j * 0.95 + s * 1.1, 0);
          const taper = j === 0 ? 0.65 : j === st.joints.length - 1 ? 0.92 : 1.08;
          dummy.scale.setScalar(baseScale * taper * (1.28));
          dummy.updateMatrix();
          strandMesh.setMatrixAt(idx++, dummy.matrix);
        }
      }
      strandMesh.instanceMatrix.needsUpdate = true;
    };
    syncStrandInstances();

    // -----------------------------------------------------------------------
    // 4. Pooled Falling Sakura Petals (1 InstancedMesh draw call)
    // -----------------------------------------------------------------------
    const maxPetals = SKIN_BUDGETS.desktopMaxPetals;
    const petalPool = createPetalPool(maxPetals, seed + 91);
    const petalGeo = new THREE.PlaneGeometry(0.0115 * SCENE_UNITS_PER_METER, 0.014 * SCENE_UNITS_PER_METER);
    petalGeo.rotateX(-Math.PI / 2); // Align plate normal with +Y
    const petalMat = new THREE.MeshStandardMaterial({
      map: textures.petalSprite,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      roughness: 0.62,
      metalness: 0.0,
      depthWrite: false,
      emissive: new THREE.Color('#f4b6c8'),
      emissiveIntensity: 0.14,
    });
    const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, maxPetals);
    petalMesh.name = 'sakura-falling-petals';
    petalMesh.frustumCulled = false;
    const upAxis = new THREE.Vector3(0, 1, 0);
    const targetNormal = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const yawQuat = new THREE.Quaternion();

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
      petalMesh.visible = dissolve > 0.02 && cap > 0;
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
        const s = p.scale * p.opacity * dissolve * explodeFade;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        petalMesh.setMatrixAt(activeIdx, dummy.matrix);
        petalMesh.setColorAt(activeIdx, tints[p.tintIndex % tints.length]);
        activeIdx++;
      }
      petalMesh.count = activeIdx;
      liveParticleCount = activeIdx;
      petalMesh.instanceMatrix.needsUpdate = true;
      if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;
    };
    root.add(petalMesh);

    // Seed a handful of gently drifting petals immediately so turnaround/first frame looks alive
    if (!reduceEffects) {
      triggerPetalBurst(petalPool, quality === 'low' ? 10 : 22, undefined, 0.05);
      for (let i = 0; i < 45; i++) {
        stepPetalPool(petalPool, 0.03, 0, false);
      }
    }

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
    const pulseRingGeo = new THREE.RingGeometry(0.84, 1.04, 48);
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
    portraitCamera.position.set(0.65, 0.85, 7.6);
    portraitCamera.lookAt(0, 0.56, 0);

    // Compute accurate triangle count
    const rockyTris = (rockyBaseGeo.index?.count ?? rockyBaseGeo.attributes.position.count) / 3;
    const woodyTris = mergedWoodyGeo.attributes.position.count / 3;
    const blossomTris = (blossomGeo.index?.count ?? blossomGeo.attributes.position.count) / 3;
    const foilTris = mergedFoilGeo.attributes.position.count / 3;
    const totalTris = Math.round(
      rockyTris + woodyTris + blossomTris * totalBlossoms + 2 * strandNodeTotal + 2 * maxPetals + foilTris + 96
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
        geometries: 6, // rockyBase, mergedWoody, blossom, strand, petal, mergedFoil
        materials: 6, // rockyBase, bark, blossom, petal, holo, pulseRing
        textures: 5,
        triangles: totalTris,
        drawCalls: 7,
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

        const pose = stepSkinStateMachine(sm, frame.dt);
        const explodePose = computeExplodeSkinLayerPose(frame.explodedAmount);
        const effDissolve = Math.min(sm.dissolve, frame.dissolve);
        const organicDissolve = effDissolve * explodePose.organicOpacity;

        setDissolve(effDissolve);
        if (effDissolve <= 0.002) {
          liveParticleCount = 0;
          return;
        }

        // Explode layer tracking: rocky base follows bottomChime (-0.34*t), foil bands hug bodyMesh (0)
        rockyBaseMesh.position.y = explodePose.bottomBaseOffsetY;
        rockyBaseMat.opacity = effDissolve * explodePose.rockBaseOpacity;
        rockyBaseMesh.visible = rockyBaseMat.opacity > 0.01;
        holoBandMesh.position.y = explodePose.bandOffsetY;

        // Organic trunk & canopy fade gracefully before metal layers separate
        barkMat.opacity = organicDissolve;
        woodyMesh.visible = organicDissolve > 0.01;
        uDissolve.value = organicDissolve;
        canopyPivot.visible = organicDissolve > 0.01;

        // Subtle crown breathing & two-sine sway (zero under Reduce effects)
        canopyPivot.rotation.set(pose.canopySwayRadX, 0, pose.canopySwayRadZ);
        canopyPivot.scale.setScalar(pose.blossomScaleFactor * explodePose.canopyScale);

        // Intro yaw flourish on the whole skin wrapper (0 under Reduce effects)
        root.rotation.y = pose.introYawRad;

        // Intro / cart base petal ring pulse
        if (pose.baseRingPulse > 0.01 && !frame.reduceEffects && explodePose.organicOpacity > 0.25) {
          pulseRing.visible = true;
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

        // Falling petal pool simulation (scaled by step-down level 1+)
        if (!frame.reduceEffects && explodePose.organicOpacity > 0.05) {
          const baseSpawn = activeQuality === 'low' ? 3.5 : 8.0;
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
        mergedFoilGeo.dispose();
        pulseRingGeo.dispose();
        rockyBaseMat.dispose();
        barkMat.dispose();
        blossomMat.dispose();
        petalMat.dispose();
        pulseRingMat.dispose();
        holoHandle.dispose();
        textures.dispose();
      },
    };
  },
};
