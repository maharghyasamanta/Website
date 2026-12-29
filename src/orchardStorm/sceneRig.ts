/**
 * Photorealistic Three.js scene rig for "Orchard Storm":
 * - Aspect-correct full-frame golden-hour citrus orchard bokeh photo backdrop
 *   (upper-left sun rays + 20 s idle sunset grade, seamless procedural fallback on frame 0)
 * - Weathered rustic golden-walnut oak plank table with bump & roughness maps
 * - Organic sculpted Nagpur mandarins with macro pitted oil-gland peel + 3D star calyx crown
 * - Thin 4.4 mm fresh-cut orange slices with glistening wet juice vesicles + bright peel rim
 * - Glossy veined citrus leaves + glistening amber juice droplets beside fruit & can
 * - Dual directional contact shadows (tight dark AO + softer cast shadow) on can, fruit,
 *   slices, and leaves — all obeying one unified upper-left sun direction.
 */
import * as THREE from 'three';
import {
  ORCHARD_CAN_BOTTOM_Y_SCENE,
  ORCHARD_ORANGE_OBLATE_Y,
  ORCHARD_ORANGE_RADIUS_M,
  ORCHARD_PHYSICS,
  ORCHARD_SLICE_RADIUS_M,
  ORCHARD_SLICE_THICKNESS_M,
  ORCHARD_TABLE_TOP_Y_M,
  ORCHARD_UNITS_PER_METER,
  orchardCanYMToSceneY,
  orchardMetersToScene,
  type OrchardTierSpec,
} from './config';
import { computeOrangeInstanceTint } from './colorMath';
import {
  BRANCH_MAIN_POINTS,
  computeBranchUvScale,
  evalBranchZigZag,
  evalLeafDisplacement,
  evalMainBranchRadius,
  evalMandarinVertex,
  evalSliceDomeOffsetM,
  evalTwigRadius,
} from './geometryMath';
import type { OrchardPhysicsSimulation, OrchardTimelineSnapshot } from './simulation';
import {
  createJuicePuddleTexture,
  createJuiceSplashSheetTex,
  createOrchardLeafMaps,
  createOrchardPeelMaps,
  createOrchardShadowMap,
  createOrchardSliceMaps,
  createOrchardTableMaps,
  loadOrchardPhotoPack,
  type OrchardLeafMaps,
  type OrchardPeelMaps,
  type OrchardPhotoPack,
  type OrchardSliceMaps,
  type OrchardTableMaps,
} from './textures';

export interface OrchardSceneRigOptions {
  spec: OrchardTierSpec;
  isSoftwareGl: boolean;
  wordmarkTexture?: THREE.Texture | null;
  viewAspect?: number;
  onPhotoReady?: () => void;
}

const SKY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Always fill clip space behind all 3D geometry on every shot & aspect ratio
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSunsetWeight;
  uniform float uOrchardOpen;
  uniform float uViewAspect;
  uniform float uHasBackdrop;
  uniform sampler2D uBackdropTex;
  uniform float uHasWide;
  uniform float uWideMode;
  uniform float uWideZoom;
  uniform sampler2D uWideTex;
  uniform float uCloseMode;
  varying vec2 vUv;

  float hash1(float x) {
    return fract(sin(x * 127.1) * 43758.5453123);
  }

  vec2 coverUv(vec2 uv, float viewAspect, float texAspect) {
    vec2 outUv = uv - 0.5;
    if (viewAspect > texAspect) {
      outUv.y *= texAspect / viewAspect;
    } else {
      outUv.x *= viewAspect / texAspect;
    }
    return outUv + 0.5;
  }

  void main() {
    float y = vUv.y;

    // Warm crisp fallback orchard gradient (only visible briefly before photo loads)
    vec3 dayLow = vec3(0.24, 0.28, 0.12);
    vec3 dayMid = vec3(0.62, 0.54, 0.28);
    vec3 dayTop = vec3(0.95, 0.80, 0.48);
    vec3 skyDay = mix(dayLow, dayMid, smoothstep(0.08, 0.48, y));
    skyDay = mix(skyDay, dayTop, smoothstep(0.48, 0.98, y));

    vec3 col = skyDay;

    if (uWideMode > 0.5 && uHasWide > 0.5) {
      // Shot 1: full sunlit wide golden-hour orchard aisle with smooth dolly zoom push-in
      vec2 baseUv = coverUv(vUv, max(0.3, uViewAspect), 16.0 / 9.0);
      vec2 zoomUv = (baseUv - 0.5) / max(1.0, uWideZoom) + 0.5;
      zoomUv = clamp(zoomUv, vec2(0.002), vec2(0.998));
      col = texture2D(uWideTex, zoomUv).rgb * 0.96;

      // Subtle living golden sunbeam breath from upper-left canopy
      float sd = length((vUv - vec2(0.38, 0.88)) * vec2(1.1, 1.0));
      float rayGlow = exp(-sd * 2.8) * (0.12 + 0.03 * sin(uTime * 0.6));
      col += vec3(1.0, 0.82, 0.46) * rayGlow;
    } else if (uHasBackdrop > 0.5) {
      vec2 bgUv = coverUv(vUv, max(0.3, uViewAspect), 16.0 / 9.0);
      // Slight downward shift so lush glowing orange trees rise cleanly above table horizon
      bgUv.y = clamp((bgUv.y - 0.04) * 0.98 + 0.02, 0.002, 0.998);
      vec3 photo = texture2D(uBackdropTex, bgUv).rgb;

      // Keep rich golden-hour orchard foliage contrast while lowering distant haze subtly behind Hero can
      float distSoften = mix(0.06, 0.02, uOrchardOpen) + uCloseMode * 0.24;
      vec3 hazeCol = mix(vec3(0.76, 0.56, 0.26), vec3(0.32, 0.14, 0.10), uSunsetWeight);
      col = mix(photo * 0.90, hazeCol, distSoften);

      // Gentle upper-left atmospheric sun breath matching backdrop rays
      float d = length((vUv - vec2(0.14, 0.88)) * vec2(1.2, 1.0));
      float glow = exp(-d * 2.5) * (0.11 + uCloseMode * 0.09 + 0.02 * sin(uTime * 0.35));
      col += mix(vec3(1.0, 0.78, 0.40), vec3(1.0, 0.44, 0.16), uSunsetWeight) * glow;
    }

    // Smooth cohesive 20 s idle sunset grade
    vec3 duskTint = vec3(0.72, 0.44, 0.34);
    col = mix(col, col * duskTint, uSunsetWeight * 0.88);
    // Subtle dark vignette near upper corners so header nav stays ultra crisp
    float topBar = smoothstep(0.82, 1.0, y) * 0.24;
    col *= (1.0 - topBar);

    col += (hash1(gl_FragCoord.x * 12.9898 + gl_FragCoord.y * 78.233) - 0.5) * 0.005;
    gl_FragColor = vec4(max(vec3(0.015), col), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function injectBacklitTranslucency(
  mat: THREE.MeshPhysicalMaterial,
  sunDirUniform: { value: THREE.Vector3 },
  scatterColorHex: number,
  strength: number
): void {
  const scatterCol = new THREE.Color(scatterColorHex);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOrchardSunDir = sunDirUniform;
    shader.uniforms.uScatterCol = { value: scatterCol };
    shader.uniforms.uScatterStrength = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vOrchardWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 orchardWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  orchardWp = instanceMatrix * orchardWp;
#endif
orchardWp = modelMatrix * orchardWp;
vOrchardWorldPos = orchardWp.xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uOrchardSunDir;
uniform vec3 uScatterCol;
uniform float uScatterStrength;
varying vec3 vOrchardWorldPos;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 oViewDir = normalize(cameraPosition - vOrchardWorldPos);
float oBacklit = pow(clamp(dot(oViewDir, -normalize(uOrchardSunDir)), 0.0, 1.0), 2.4);
float oRim = pow(1.0 - abs(dot(normal, vec3(0.0, 0.0, 1.0))), 1.5);
gl_FragColor.rgb += uScatterCol * (0.28 * oBacklit + 0.14 * oRim) * uScatterStrength * diffuseColor.rgb;
#include <dithering_fragment>`
      );
  };
}

function injectLeafUndersideAndSSS(
  mat: THREE.MeshPhysicalMaterial,
  sunDirUniform: { value: THREE.Vector3 },
  enableSSS: boolean
): void {
  const scatterCol = new THREE.Color(0x88c840);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOrchardSunDir = sunDirUniform;
    shader.uniforms.uScatterCol = { value: scatterCol };
    shader.uniforms.uEnableSSS = { value: enableSSS ? 1.0 : 0.0 };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vLeafWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 leafWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  leafWp = instanceMatrix * leafWp;
#endif
leafWp = modelMatrix * leafWp;
vLeafWorldPos = leafWp.xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uOrchardSunDir;
uniform vec3 uScatterCol;
uniform float uEnableSSS;
varying vec3 vLeafWorldPos;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
// Lighter sage-green underside on leaf backfaces & lifted shadow floor
if (!gl_FrontFacing) {
  diffuseColor.rgb = min(vec3(1.0), diffuseColor.rgb * vec3(1.22, 1.24, 1.12) + vec3(0.04, 0.05, 0.03));
}`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 lViewDir = normalize(cameraPosition - vLeafWorldPos);
float lBack = pow(clamp(dot(lViewDir, -normalize(uOrchardSunDir)), 0.0, 1.0), 2.0);
gl_FragColor.rgb += uScatterCol * (0.28 * lBack + 0.06) * uEnableSSS * diffuseColor.rgb;
#include <dithering_fragment>`
      );
  };
}

function buildMandarinGeometry(
  radius: number,
  segsW: number = 64,
  segsH: number = 48
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, segsW, segsH);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const displaced = evalMandarinVertex(
      x / len,
      y / len,
      z / len,
      radius,
      ORCHARD_ORANGE_OBLATE_Y
    );
    pos.setXYZ(i, displaced.x, displaced.y, displaced.z);
  }
  geo.computeVertexNormals();
  // Average normals across u=0 / u=1 UV wrap seam so no vertical shading crease appears
  const norm = geo.attributes.normal;
  const cols = segsW + 1;
  for (let row = 0; row <= segsH; row++) {
    const i0 = row * cols;
    const i1 = row * cols + segsW;
    const nx = norm.getX(i0) + norm.getX(i1);
    const ny = norm.getY(i0) + norm.getY(i1);
    const nz = norm.getZ(i0) + norm.getZ(i1);
    const l = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / l, ny / l, nz / l);
    norm.setXYZ(i1, nx / l, ny / l, nz / l);
  }
  norm.needsUpdate = true;
  return geo;
}

function buildCalyxGeometry(orangeRadius: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const petals = 5;
  const outerR = orangeRadius * 0.148;
  const innerR = orangeRadius * 0.064;
  for (let i = 0; i < petals * 2; i++) {
    const a = (i / (petals * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: orangeRadius * 0.030,
    bevelEnabled: true,
    bevelThickness: orangeRadius * 0.011,
    bevelSize: orangeRadius * 0.010,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const d = Math.hypot(px, pz) / Math.max(1e-4, outerR);
    pos.setY(i, py + d * d * orangeRadius * 0.022);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildLeafGeometry(
  width: number,
  length: number,
  segsX: number,
  segsY: number,
  anchorAtBase: boolean
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, length, segsX, segsY);
  const pos = geo.attributes.position;
  const halfW = width * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const rawY = pos.getY(i);
    const vY = (rawY + length * 0.5) / Math.max(1e-5, length); // [0..1]
    const uX = lx / Math.max(1e-5, halfW); // [-1..1]
    const disp = evalLeafDisplacement(uX, vY, halfW, length);
    pos.setY(i, anchorAtBase ? vY * length : rawY);
    pos.setZ(i, disp.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Fresh-cut orange sector / wheel geometry (8 mm thick + gentle 0.4 mm flesh dome):
 * - arcSpan = Math.PI * 2 -> full wheel
 * - arcSpan = Math.PI     -> half-moon slice (with diametral cross-section wall)
 * - arcSpan = 0.58 rad    -> fresh citrus wedge
 */
function buildCitrusSectorGeometry(
  radius: number,
  thickness: number,
  arcSpan: number = Math.PI * 2
): THREE.BufferGeometry {
  const isFull = arcSpan >= Math.PI * 2 - 1e-4;
  const halfT = thickness * 0.5;
  const domeH = orchardMetersToScene(evalSliceDomeOffsetM(0));
  const bevelH = thickness * 0.28;
  const bevelR = radius * 0.028;
  const radialSegs = isFull ? 48 : Math.max(14, Math.round((arcSpan / (Math.PI * 2)) * 48));

  const rimPts: Array<[number, number]> = [
    [radius - bevelR * 1.1, -halfT],
    [radius - bevelR * 0.2, -halfT + bevelH * 0.42],
    [radius, -halfT + bevelH],
    [radius + bevelR * 0.14, 0],
    [radius, halfT - bevelH],
    [radius - bevelR * 0.2, halfT - bevelH * 0.42],
    [radius - bevelR * 1.1, halfT],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const rimIndices: number[] = [];
  const capIndices: number[] = [];

  const ringStart: number[] = [];
  for (let p = 0; p < rimPts.length; p++) {
    const [pr, py] = rimPts[p];
    ringStart.push(positions.length / 3);
    const vRim = p / (rimPts.length - 1);
    for (let s = 0; s <= radialSegs; s++) {
      const a = (s / radialSegs) * arcSpan;
      const organic = 1 + 0.011 * Math.sin(a * 5.0 + 0.4) + 0.005 * Math.sin(a * 9.0);
      positions.push(Math.cos(a) * pr * organic, py, Math.sin(a) * pr * organic);
      uvs.push(s / radialSegs, vRim);
    }
  }

  for (let p = 0; p < rimPts.length - 1; p++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = ringStart[p] + s;
      const b = a + 1;
      const c = ringStart[p + 1] + s;
      const d = c + 1;
      rimIndices.push(a, c, b, b, c, d);
    }
  }

  // Planar + 0.4 mm domed radial rings (3 concentric rings so dome curvature shades smoothly)
  const capR = radius - bevelR * 1.02;
  const rFracs = [0.0, 0.45, 0.80, 1.0];
  const buildDomedCap = (isTop: boolean) => {
    const sign = isTop ? 1 : -1;
    const centerIdx = positions.length / 3;
    positions.push(0, sign * (halfT + domeH), 0);
    uvs.push(0.5, 0.5);

    const ringIdxs: number[] = [];
    for (let rf = 1; rf < rFracs.length; rf++) {
      const rFrac = rFracs[rf];
      const dOff = domeH * (1 - rFrac * rFrac);
      ringIdxs.push(positions.length / 3);
      for (let s = 0; s <= radialSegs; s++) {
        const a = (s / radialSegs) * arcSpan;
        const organic = 1 + 0.011 * Math.sin(a * 5.0 + 0.4) + 0.005 * Math.sin(a * 9.0);
        const rr = capR * rFrac * organic;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        positions.push(ca * rr, sign * (halfT + dOff), sa * rr);
        uvs.push(0.5 + ca * rFrac * 0.478, 0.5 + sa * rFrac * 0.478);
      }
    }

    // Center fan
    for (let s = 0; s < radialSegs; s++) {
      if (isTop) capIndices.push(centerIdx, ringIdxs[0] + s + 1, ringIdxs[0] + s);
      else capIndices.push(centerIdx, ringIdxs[0] + s, ringIdxs[0] + s + 1);
    }
    // Outer dome bands
    for (let b = 0; b < ringIdxs.length - 1; b++) {
      for (let s = 0; s < radialSegs; s++) {
        const i0 = ringIdxs[b] + s;
        const i1 = i0 + 1;
        const j0 = ringIdxs[b + 1] + s;
        const j1 = j0 + 1;
        if (isTop) capIndices.push(i0, i1, j0, i1, j1, j0);
        else capIndices.push(i0, j0, i1, i1, j0, j1);
      }
    }
  };

  buildDomedCap(true);
  buildDomedCap(false);

  // Close straight cut walls on half-moons & wedges with flesh UV coordinates
  if (!isFull) {
    const addCutWall = (ang: number, flip: boolean) => {
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const organic = 1 + 0.011 * Math.sin(ang * 5.0 + 0.4) + 0.005 * Math.sin(ang * 9.0);
      const outerX = ca * capR * organic;
      const outerZ = sa * capR * organic;
      const b = positions.length / 3;
      positions.push(0, -halfT - domeH, 0);
      uvs.push(0.5, 0.5);
      positions.push(outerX, -halfT, outerZ);
      uvs.push(0.5 + ca * 0.48, 0.5 + sa * 0.48);
      positions.push(outerX, halfT, outerZ);
      uvs.push(0.5 + ca * 0.48, 0.5 + sa * 0.48);
      positions.push(0, halfT + domeH, 0);
      uvs.push(0.5, 0.5);
      if (flip) capIndices.push(b, b + 1, b + 2, b, b + 2, b + 3);
      else capIndices.push(b, b + 2, b + 1, b, b + 3, b + 2);
    };
    addCutWall(0, true);
    addCutWall(arcSpan, false);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const combined = [...rimIndices, ...capIndices];
  geo.setIndex(combined);
  geo.addGroup(0, rimIndices.length, 0);
  geo.addGroup(rimIndices.length, capIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

const _dummy = new THREE.Object3D();
const _calyxOffset = new THREE.Vector3();
const _velDir = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _stretchQuat = new THREE.Quaternion();
const _eulerQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _tmpCol = new THREE.Color();

export class OrchardSceneRig {
  readonly root = new THREE.Group();
  private spec: OrchardTierSpec;
  private readonly isSoftwareGl: boolean;
  private readonly onPhotoReady?: () => void;

  private readonly peelMaps: OrchardPeelMaps;
  private readonly sliceMaps: OrchardSliceMaps;
  private readonly tableMaps: OrchardTableMaps;
  private readonly leafMaps: OrchardLeafMaps;
  private readonly juicePuddleTex: THREE.CanvasTexture;
  private readonly photoPack: OrchardPhotoPack;
  private readonly splashSheetTex: THREE.CanvasTexture;
  private readonly shadowTex: THREE.CanvasTexture;

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly skyMesh: THREE.Mesh;
  private readonly wordmarkMesh: THREE.Mesh | null = null;
  private readonly wordmarkMat: THREE.MeshBasicMaterial | null = null;

  // Unified 5200K Lighting Plan (matches upper-left sun rays in backdrop.jpg)
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly bounceLight: THREE.PointLight;
  private readonly sunDirUniform = {
    value: new THREE.Vector3(
      ORCHARD_PHYSICS.sunDir[0],
      ORCHARD_PHYSICS.sunDir[1],
      ORCHARD_PHYSICS.sunDir[2]
    ).normalize(),
  };

  // Zone 1: Wide Real Orchard
  private readonly orchardGroup = new THREE.Group();

  // Zone 2: Close Branch & Snapping Hero Orange (Shot 2)
  private readonly branchGroup = new THREE.Group();
  private readonly branchOrangeMesh: THREE.Mesh;
  private readonly branchOrangeMat: THREE.MeshPhysicalMaterial;
  private readonly branchLeafMat: THREE.MeshPhysicalMaterial;
  private branchBarkMat!: THREE.MeshStandardMaterial;
  private readonly branchStemPivot = new THREE.Group();

  // Zone 3: Tabletop Product Stage (Shots 3–9 + Hero Loop)
  private readonly stageGroup = new THREE.Group();
  private readonly tableMat: THREE.MeshPhysicalMaterial;
  private readonly canTightShadow: THREE.Mesh;
  private readonly canSoftShadow: THREE.Mesh;
  private readonly puddleMeshes: THREE.Mesh[] = [];
  private readonly tableDropsMesh: THREE.InstancedMesh;
  private readonly puddleDropMesh: THREE.InstancedMesh;

  // Instanced physics layers
  private stormOrangeMesh: THREE.InstancedMesh;
  private stormOrangeMat: THREE.MeshPhysicalMaterial;
  private orangeCalyxMesh: THREE.InstancedMesh;
  private orangeLeafMesh: THREE.InstancedMesh;
  private leafMat: THREE.MeshPhysicalMaterial;
  private leafShadowMesh: THREE.InstancedMesh;
  private wedgeMesh: THREE.InstancedMesh;
  private halfMoonMesh: THREE.InstancedMesh;
  private orangeWedgeMesh: THREE.InstancedMesh;
  private wedgeMat: THREE.MeshPhysicalMaterial;
  private wedgeSideMat: THREE.MeshPhysicalMaterial;
  private wedgeShadowMesh: THREE.InstancedMesh;
  private orangeAoMesh: THREE.InstancedMesh;
  private orangeShadowMesh: THREE.InstancedMesh;
  private splashDropMesh: THREE.InstancedMesh;
  private splashDropMat: THREE.MeshPhysicalMaterial;
  private splashSheetGroup = new THREE.Group();
  private splashSheetMeshes: THREE.Mesh[] = [];
  private splashSheetMat: THREE.MeshBasicMaterial;
  private condensationMesh: THREE.InstancedMesh;
  private condensationMat: THREE.MeshPhysicalMaterial;

  private readonly peelRScene: number;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(options: OrchardSceneRigOptions) {
    this.spec = options.spec;
    this.isSoftwareGl = options.isSoftwareGl;
    this.onPhotoReady = options.onPhotoReady;
    this.peelRScene = orchardMetersToScene(ORCHARD_ORANGE_RADIUS_M);

    const texSz = this.spec.textureSize;
    this.peelMaps = createOrchardPeelMaps(256);
    this.sliceMaps = createOrchardSliceMaps(texSz);
    this.tableMaps = createOrchardTableMaps(texSz);
    this.tableMaps.map.repeat.set(1.45, 1.15);
    this.tableMaps.bumpMap.repeat.set(1.45, 1.15);
    this.tableMaps.roughnessMap.repeat.set(1.45, 1.15);
    this.leafMaps = createOrchardLeafMaps(256);
    this.juicePuddleTex = createJuicePuddleTexture(256);
    this.splashSheetTex = createJuiceSplashSheetTex(256);
    this.shadowTex = createOrchardShadowMap(256);

    // 1. Full-viewport Golden-Hour Orchard Bokeh Backdrop
    const skyGeo = new THREE.PlaneGeometry(2, 2);
    this.disposables.push(skyGeo);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunsetWeight: { value: 0 },
        uOrchardOpen: { value: 1 },
        uViewAspect: { value: Math.max(0.4, options.viewAspect ?? 16 / 9) },
        uHasBackdrop: { value: 0 },
        uBackdropTex: { value: null },
        uHasWide: { value: 0 },
        uWideMode: { value: 1 },
        uWideZoom: { value: 1 },
        uWideTex: { value: null },
        uCloseMode: { value: 0 },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      depthWrite: false,
      depthTest: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -20;
    this.root.add(this.skyMesh);

    if (options.wordmarkTexture) {
      const wmGeo = new THREE.PlaneGeometry(11.4, 3.8);
      this.disposables.push(wmGeo);
      this.wordmarkMat = new THREE.MeshBasicMaterial({
        map: options.wordmarkTexture,
        transparent: true,
        opacity: 0.03,
        depthWrite: false,
      });
      this.wordmarkMesh = new THREE.Mesh(wmGeo, this.wordmarkMat);
      this.wordmarkMesh.position.set(0, 0.35, -5.2);
      this.root.add(this.wordmarkMesh);
    }

    // 2. Unified 5200K Morning Sunlight (~3:1 key-to-fill, cooler sky fill, warm foliage/oak bounce)
    this.sunLight = new THREE.DirectionalLight(0xfff0d8, 2.38);
    this.sunLight.position.set(
      ORCHARD_PHYSICS.sunDir[0] * 14,
      ORCHARD_PHYSICS.sunDir[1] * 14,
      ORCHARD_PHYSICS.sunDir[2] * 14
    );
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1.0;
    this.sunLight.shadow.camera.far = 28;
    this.sunLight.shadow.camera.left = -4.5;
    this.sunLight.shadow.camera.right = 4.5;
    this.sunLight.shadow.camera.top = 4.5;
    this.sunLight.shadow.camera.bottom = -4.5;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.015;
    this.root.add(this.sunLight);
    this.root.add(this.sunLight.target);

    // Cool sky zenith fill vs warm oak & citrus sunlit ground bounce (~3:1 key-to-fill ratio)
    this.hemiLight = new THREE.HemisphereLight(0xdbe8f8, 0x947448, 0.90);
    this.root.add(this.hemiLight);

    // Warm sunlit oak & orange tabletop bounce light (lifts underside clay into warm tangerine)
    this.bounceLight = new THREE.PointLight(0xfaae46, 0.78, 6.0, 1.45);
    this.bounceLight.position.set(0.0, -0.15, 2.45);
    this.root.add(this.bounceLight);

    // 3. Build Zone 1: Wide Orchard Rows
    this.buildOrchardWorld();

    // 4. Build Zone 2: Close Citrus Branch & Hero Falling Orange (Shot 2)
    const branchBuilt = this.buildCloseBranch();
    this.branchOrangeMesh = branchBuilt.orange;
    this.branchOrangeMat = branchBuilt.orangeMat;
    this.branchLeafMat = branchBuilt.leafMat;

    // 5. Build Zone 3: Weathered Oak Tabletop, Puddle Decal & Contact Shadows
    const stageBuilt = this.buildTableStage();
    this.tableMat = stageBuilt.tableMat;
    this.canTightShadow = stageBuilt.tight;
    this.canSoftShadow = stageBuilt.soft;
    this.tableDropsMesh = stageBuilt.tableDrops;
    this.puddleDropMesh = stageBuilt.puddleDrops;

    // 6. Sculpted Nagpur Mandarins (64x48) + 3D woody calyx crowns
    const orangeGeo = buildMandarinGeometry(
      this.peelRScene,
      this.spec.orangeSegsW,
      this.spec.orangeSegsH
    );
    this.disposables.push(orangeGeo);

    this.stormOrangeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.peelMaps.map,
      bumpMap: this.peelMaps.bumpMap,
      bumpScale: 0.068,
      roughnessMap: this.peelMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0,
      clearcoat: 0.27,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.70,
    });
    this.stormOrangeMesh = new THREE.InstancedMesh(
      orangeGeo,
      this.stormOrangeMat,
      this.spec.stormOrangeCount
    );
    this.stormOrangeMesh.castShadow = !this.isSoftwareGl;
    this.stormOrangeMesh.receiveShadow = !this.isSoftwareGl;
    this.stormOrangeMesh.frustumCulled = false;
    this.stageGroup.add(this.stormOrangeMesh);

    // Per-instance natural ripe citrus jitter (+/-2 deg hue, +/-3% luminance ONLY, no red drift)
    for (let i = 0; i < this.spec.stormOrangeCount; i++) {
      const tint = computeOrangeInstanceTint(i);
      _tmpCol.setRGB(tint.r, tint.g, tint.b);
      this.stormOrangeMesh.setColorAt(i, _tmpCol);
    }
    if (this.stormOrangeMesh.instanceColor) {
      this.stormOrangeMesh.instanceColor.needsUpdate = true;
    }

    const calyxGeo = buildCalyxGeometry(this.peelRScene);
    const calyxMat = new THREE.MeshStandardMaterial({
      color: 0x4b5c2a,
      roughness: 0.84,
      metalness: 0,
    });
    this.disposables.push(calyxGeo, calyxMat);
    this.orangeCalyxMesh = new THREE.InstancedMesh(
      calyxGeo,
      calyxMat,
      this.spec.stormOrangeCount
    );
    this.orangeCalyxMesh.frustumCulled = false;
    this.stageGroup.add(this.orangeCalyxMesh);

    // 10x14 Folded Wavy Citrus Leaves (#4F7A2A + sage underside + backlit SSS)
    const leafGeo = buildLeafGeometry(
      orchardMetersToScene(0.044),
      orchardMetersToScene(0.088),
      this.spec.leafSegsX,
      this.spec.leafSegsY,
      false
    );
    this.disposables.push(leafGeo);

    this.leafMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.leafMaps.map,
      bumpMap: this.leafMaps.bumpMap,
      bumpScale: 0.055,
      roughness: 0.42,
      metalness: 0,
      clearcoat: 0.24,
      clearcoatRoughness: 0.34,
      emissive: new THREE.Color(0x3a5b1d),
      emissiveIntensity: 0.32,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      envMapIntensity: 0.56,
    });
    injectLeafUndersideAndSSS(
      this.leafMat,
      this.sunDirUniform,
      this.spec.enableTranslucency && !this.isSoftwareGl
    );
    this.orangeLeafMesh = new THREE.InstancedMesh(
      leafGeo,
      this.leafMat,
      this.spec.leafCount
    );
    this.orangeLeafMesh.castShadow = !this.isSoftwareGl;
    this.orangeLeafMesh.frustumCulled = false;
    this.stageGroup.add(this.orangeLeafMesh);

    for (let i = 0; i < this.spec.leafCount; i++) {
      const tint = (i * 0.37) % 1;
      _tmpCol.setRGB(
        0.92 + tint * 0.12,
        0.95 + tint * 0.10,
        0.90 + (1 - tint) * 0.10
      );
      this.orangeLeafMesh.setColorAt(i, _tmpCol);
    }
    if (this.orangeLeafMesh.instanceColor) {
      this.orangeLeafMesh.instanceColor.needsUpdate = true;
    }

    const shGeo = new THREE.PlaneGeometry(1, 1);
    shGeo.rotateX(-Math.PI / 2);
    this.disposables.push(shGeo);

    const leafShMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.disposables.push(leafShMat);
    this.leafShadowMesh = new THREE.InstancedMesh(shGeo, leafShMat, this.spec.leafCount);
    this.leafShadowMesh.frustumCulled = false;
    this.stageGroup.add(this.leafShadowMesh);

    // 8 mm Beveled Fresh-Cut Orange Wheels + Half-Moons + Wedges (0.4 mm flesh dome, glossy wet vesicles)
    const sliceRScene = orchardMetersToScene(ORCHARD_SLICE_RADIUS_M);
    const sliceThickScene = orchardMetersToScene(ORCHARD_SLICE_THICKNESS_M);
    const wheelGeo = buildCitrusSectorGeometry(sliceRScene, sliceThickScene, Math.PI * 2);
    const halfGeo = buildCitrusSectorGeometry(sliceRScene, sliceThickScene, Math.PI);
    const wedgeGeo = buildCitrusSectorGeometry(sliceRScene, sliceThickScene * 1.15, 0.62);
    this.disposables.push(wheelGeo, halfGeo, wedgeGeo);

    this.wedgeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.sliceMaps.map,
      bumpMap: this.sliceMaps.bumpMap,
      bumpScale: 0.048,
      roughnessMap: this.sliceMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0,
      clearcoat: 0.16,
      clearcoatRoughness: 0.28,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
      envMapIntensity: 0.14,
    });
    if (this.spec.enableTranslucency && !this.isSoftwareGl) {
      injectBacklitTranslucency(this.wedgeMat, this.sunDirUniform, 0xffaa30, 0.85);
    }
    this.wedgeSideMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.peelMaps.map,
      bumpMap: this.peelMaps.bumpMap,
      bumpScale: 0.058,
      roughnessMap: this.peelMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0,
      clearcoat: 0.24,
      clearcoatRoughness: 0.36,
      envMapIntensity: 0.56,
    });

    this.wedgeMesh = new THREE.InstancedMesh(
      wheelGeo,
      [this.wedgeSideMat, this.wedgeMat],
      4
    );
    this.halfMoonMesh = new THREE.InstancedMesh(
      halfGeo,
      [this.wedgeSideMat, this.wedgeMat],
      2
    );
    this.orangeWedgeMesh = new THREE.InstancedMesh(
      wedgeGeo,
      [this.wedgeSideMat, this.wedgeMat],
      2
    );
    for (const sm of [this.wedgeMesh, this.halfMoonMesh, this.orangeWedgeMesh]) {
      sm.castShadow = !this.isSoftwareGl;
      sm.receiveShadow = !this.isSoftwareGl;
      sm.frustumCulled = false;
      this.stageGroup.add(sm);
    }

    const wedgeShMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    this.disposables.push(wedgeShMat);
    this.wedgeShadowMesh = new THREE.InstancedMesh(
      shGeo,
      wedgeShMat,
      this.spec.segmentCount
    );
    this.wedgeShadowMesh.frustumCulled = false;
    this.stageGroup.add(this.wedgeShadowMesh);

    // Dual Contact Shadows under Oranges: tight dark AO + softer directional cast shadow
    const aoMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    this.disposables.push(aoMat);
    this.orangeAoMesh = new THREE.InstancedMesh(
      shGeo,
      aoMat,
      this.spec.stormOrangeCount
    );
    this.orangeAoMesh.frustumCulled = false;
    this.stageGroup.add(this.orangeAoMesh);

    const castShMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    this.disposables.push(castShMat);
    this.orangeShadowMesh = new THREE.InstancedMesh(
      shGeo,
      castShMat,
      this.spec.stormOrangeCount
    );
    this.orangeShadowMesh.frustumCulled = false;
    this.stageGroup.add(this.orangeShadowMesh);

    // Ballistic Juice Splash Droplets
    const dropGeo = new THREE.SphereGeometry(1, 10, 8);
    this.disposables.push(dropGeo);
    this.splashDropMat = new THREE.MeshPhysicalMaterial({
      color: 0xff9018,
      emissive: 0x5c2200,
      emissiveIntensity: 0.28,
      roughness: 0.05,
      metalness: 0,
      transmission: 0.62,
      ior: 1.34,
      clearcoat: 1.0,
      envMapIntensity: 1.4,
    });
    this.splashDropMesh = new THREE.InstancedMesh(
      dropGeo,
      this.splashDropMat,
      this.spec.splashDropCount
    );
    this.splashDropMesh.frustumCulled = false;
    this.stageGroup.add(this.splashDropMesh);

    // Breaking Thin Radial Splash Sheets (silhouette ring around can core in Shot 7)
    const sheetGeo = new THREE.PlaneGeometry(1.75, 2.55, 5, 5);
    sheetGeo.translate(0, 1.28, 0);
    const sPos = sheetGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const sy = sPos.getY(i);
      const sx = sPos.getX(i);
      sPos.setZ(i, Math.pow(Math.max(0, sy / 2.55), 1.6) * 0.56 - Math.abs(sx) * 0.14);
    }
    sheetGeo.computeVertexNormals();
    this.disposables.push(sheetGeo);

    this.splashSheetMat = new THREE.MeshBasicMaterial({
      map: this.splashSheetTex,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < this.spec.splashSheetCount; i++) {
      const m = new THREE.Mesh(sheetGeo, this.splashSheetMat);
      m.visible = false;
      this.splashSheetMeshes.push(m);
      this.splashSheetGroup.add(m);
    }
    this.stageGroup.add(this.splashSheetGroup);

    // Live Growing Condensation Droplets on the chilled Campa Orange Can
    const condGeo = new THREE.SphereGeometry(1, 8, 8);
    condGeo.scale(1, 1.25, 0.56);
    this.disposables.push(condGeo);
    this.condensationMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1.0,
      ior: 1.333,
      transparent: true,
      opacity: 0.74,
      envMapIntensity: 1.55,
    });
    this.condensationMesh = new THREE.InstancedMesh(
      condGeo,
      this.condensationMat,
      this.spec.condensationDropCount
    );
    this.condensationMesh.frustumCulled = false;
    this.stageGroup.add(this.condensationMesh);

    // 7. Stream in photorealistic macro textures from /assets/orchard/ asynchronously
    this.photoPack = loadOrchardPhotoPack((pack) => {
      this.applyLoadedPhotos(pack);
      this.onPhotoReady?.();
    });
  }

  private applyLoadedPhotos(pack: OrchardPhotoPack): void {
    if (pack.orchardWide) {
      this.skyMat.uniforms.uWideTex.value = pack.orchardWide;
      this.skyMat.uniforms.uHasWide.value = 1.0;
    }
    if (pack.backdrop) {
      this.skyMat.uniforms.uBackdropTex.value = pack.backdrop;
      this.skyMat.uniforms.uHasBackdrop.value = 1.0;
    }
    if (pack.peel) {
      this.stormOrangeMat.map = pack.peel;
      this.branchOrangeMat.map = pack.peel;
      this.wedgeSideMat.map = pack.peel;
      this.stormOrangeMat.needsUpdate = true;
      this.branchOrangeMat.needsUpdate = true;
      this.wedgeSideMat.needsUpdate = true;
    }
    if (pack.peelBump) {
      this.stormOrangeMat.bumpMap = pack.peelBump;
      this.branchOrangeMat.bumpMap = pack.peelBump;
      this.wedgeSideMat.bumpMap = pack.peelBump;
      this.stormOrangeMat.needsUpdate = true;
      this.branchOrangeMat.needsUpdate = true;
      this.wedgeSideMat.needsUpdate = true;
    }
    if (pack.peelRough) {
      this.stormOrangeMat.roughnessMap = pack.peelRough;
      this.branchOrangeMat.roughnessMap = pack.peelRough;
      this.wedgeSideMat.roughnessMap = pack.peelRough;
      this.stormOrangeMat.needsUpdate = true;
      this.branchOrangeMat.needsUpdate = true;
      this.wedgeSideMat.needsUpdate = true;
    }
    if (pack.slice) {
      this.wedgeMat.map = pack.slice;
      this.wedgeMat.emissiveMap = pack.slice;
      this.wedgeMat.needsUpdate = true;
    }
    if (pack.sliceBump) {
      this.wedgeMat.bumpMap = pack.sliceBump;
      this.wedgeMat.needsUpdate = true;
    }
    if (pack.sliceRough) {
      this.wedgeMat.roughnessMap = pack.sliceRough;
      this.wedgeMat.roughness = 1.0;
      this.wedgeMat.needsUpdate = true;
    }
    if (pack.bark) {
      this.branchBarkMat.map = pack.bark;
      this.branchBarkMat.needsUpdate = true;
    }
    if (pack.barkBump) {
      this.branchBarkMat.bumpMap = pack.barkBump;
      this.branchBarkMat.needsUpdate = true;
    }
    if (pack.barkRough) {
      this.branchBarkMat.roughnessMap = pack.barkRough;
      this.branchBarkMat.roughness = 1.0;
      this.branchBarkMat.needsUpdate = true;
    }
    if (pack.table) {
      this.tableMat.map = pack.table;
      this.tableMat.needsUpdate = true;
    }
    if (pack.tableBump) {
      this.tableMat.bumpMap = pack.tableBump;
      this.tableMat.needsUpdate = true;
    }
    if (pack.tableRough) {
      this.tableMat.roughnessMap = pack.tableRough;
      this.tableMat.needsUpdate = true;
    }
    if (pack.leaf) {
      this.leafMat.map = pack.leaf;
      this.branchLeafMat.map = pack.leaf;
      this.leafMat.needsUpdate = true;
      this.branchLeafMat.needsUpdate = true;
    }
    if (pack.leafBump) {
      this.leafMat.bumpMap = pack.leafBump;
      this.branchLeafMat.bumpMap = pack.leafBump;
      this.leafMat.needsUpdate = true;
      this.branchLeafMat.needsUpdate = true;
    }
  }

  setViewAspect(aspect: number): void {
    this.skyMat.uniforms.uViewAspect.value = Math.max(0.4, aspect);
  }

  private buildOrchardWorld(): void {
    this.root.add(this.orchardGroup);
  }

  private buildCloseBranch(): {
    orange: THREE.Mesh;
    orangeMat: THREE.MeshPhysicalMaterial;
    leafMat: THREE.MeshPhysicalMaterial;
  } {
    // Organic zig-zagged citrus limb with monotonic >= 4.8:1 taper and uniform bark UV tiling
    const basePts = BRANCH_MAIN_POINTS.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    const baseCurve = new THREE.CatmullRomCurve3(basePts);
    const segs = 44;
    const radSegs = 14;
    // Build centerline samples with subtle internode zig-zag
    const mainSamples: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const p = baseCurve.getPointAt(t);
      const zz = evalBranchZigZag(t);
      mainSamples.push(new THREE.Vector3(p.x, p.y + zz.dy, p.z + zz.dz));
    }
    const curve = new THREE.CatmullRomCurve3(mainSamples);
    const mainArcLen = curve.getLength();
    const uvScaleMain = computeBranchUvScale(mainArcLen, 0.034);

    const branchGeo = new THREE.TubeGeometry(curve, segs, 1.0, radSegs, false);
    const bPos = branchGeo.attributes.position;
    const bUv = branchGeo.attributes.uv;
    const center = new THREE.Vector3();
    const offset = new THREE.Vector3();
    const leafNodeTs = [0.58, 0.42, 0.30];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      curve.getPointAt(t, center);
      const baseR = evalMainBranchRadius(t);
      // Slight raised bark collar at leaf-scar nodes without breaking overall monotonic taper
      let scarBump = 1.0;
      for (const nt of leafNodeTs) {
        const d = Math.abs(t - nt);
        if (d < 0.025) {
          scarBump += (1 - d / 0.025) * 0.08;
        }
      }
      const r = baseR * scarBump;
      for (let j = 0; j <= radSegs; j++) {
        const idx = i * (radSegs + 1) + j;
        offset.set(bPos.getX(idx) - center.x, bPos.getY(idx) - center.y, bPos.getZ(idx) - center.z);
        offset.multiplyScalar(r);
        bPos.setXYZ(idx, center.x + offset.x, center.y + offset.y, center.z + offset.z);
        // Uniform tube UV density (uRepeat scaled by arcLen / circumference)
        bUv.setXY(idx, t * uvScaleMain.uRepeat, j / radSegs);
      }
    }
    branchGeo.computeVertexNormals();
    this.branchBarkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      bumpScale: 0.065,
      roughness: 0.88,
      metalness: 0,
    });
    this.disposables.push(branchGeo, this.branchBarkMat);
    const branchMesh = new THREE.Mesh(branchGeo, this.branchBarkMat);
    this.branchGroup.add(branchMesh);

    // Build 3 forked citrus side twigs rooted directly inside the main branch surface
    const twigSpecs: Array<{ rootT: number; pts: THREE.Vector3[]; baseR: number; tipR: number }> = [
      {
        rootT: 0.40,
        pts: [
          curve.getPointAt(0.40),
          new THREE.Vector3(0.18, 0.86, -0.05),
          new THREE.Vector3(-0.08, 1.04, -0.07),
          new THREE.Vector3(-0.34, 1.15, -0.04),
        ],
        baseR: 0.022,
        tipR: 0.0052,
      },
      {
        rootT: 0.24,
        pts: [
          curve.getPointAt(0.24),
          new THREE.Vector3(0.82, 0.96, -0.14),
          new THREE.Vector3(0.62, 1.12, -0.10),
        ],
        baseR: 0.024,
        tipR: 0.0056,
      },
      {
        rootT: 0.66,
        pts: [
          curve.getPointAt(0.66),
          new THREE.Vector3(-0.68, 0.54, 0.08),
          new THREE.Vector3(-0.98, 0.48, 0.12),
        ],
        baseR: 0.017,
        tipR: 0.0044,
      },
    ];
    const twigCurves: THREE.CatmullRomCurve3[] = [];
    for (const ts of twigSpecs) {
      const tc = new THREE.CatmullRomCurve3(ts.pts);
      twigCurves.push(tc);
      const tSegs = 18;
      const tRadSegs = 10;
      const tUvScale = computeBranchUvScale(tc.getLength(), (ts.baseR + ts.tipR) * 0.5);
      const tGeo = new THREE.TubeGeometry(tc, tSegs, 1.0, tRadSegs, false);
      const tPos = tGeo.attributes.position;
      const tUv = tGeo.attributes.uv;
      for (let i = 0; i <= tSegs; i++) {
        const u = i / tSegs;
        tc.getPointAt(u, center);
        const r = evalTwigRadius(u, ts.baseR, ts.tipR);
        for (let j = 0; j <= tRadSegs; j++) {
          const idx = i * (tRadSegs + 1) + j;
          offset.set(tPos.getX(idx) - center.x, tPos.getY(idx) - center.y, tPos.getZ(idx) - center.z);
          offset.multiplyScalar(r);
          tPos.setXYZ(idx, center.x + offset.x, center.y + offset.y, center.z + offset.z);
          tUv.setXY(idx, u * tUvScale.uRepeat, j / tRadSegs);
        }
      }
      tGeo.computeVertexNormals();
      this.disposables.push(tGeo);
      this.branchGroup.add(new THREE.Mesh(tGeo, this.branchBarkMat));
    }

    // Close-up citrus leaves with 10x14 segments, 14-deg V-fold, wavy margin & winged petiole
    const leafGeo = buildLeafGeometry(0.24, 0.44, this.spec.leafSegsX, this.spec.leafSegsY, true);
    const bLeafMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.leafMaps.map,
      bumpMap: this.leafMaps.bumpMap,
      bumpScale: 0.055,
      roughness: 0.36,
      clearcoat: 0.34,
      clearcoatRoughness: 0.28,
      emissive: new THREE.Color(0x3a5b1d),
      emissiveIntensity: 0.32,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      envMapIntensity: 0.72,
    });
    injectLeafUndersideAndSSS(
      bLeafMat,
      this.sunDirUniform,
      this.spec.enableTranslucency && !this.isSoftwareGl
    );

    // Winged petiole rooted (-0.012) cleanly inside branch/twig cylinder center (<= 1 mm gap)
    const petioleGeo = new THREE.CylinderGeometry(0.0055, 0.011, 0.068, 7);
    petioleGeo.translate(0, 0.022, 0);
    const wingGeo = new THREE.PlaneGeometry(0.022, 0.036, 2, 2);
    wingGeo.translate(0, 0.038, 0.002);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4f6829, roughness: 0.72 });
    this.disposables.push(leafGeo, bLeafMat, petioleGeo, wingGeo, stemMat);

    const branchLeaves: Array<{ curveIdx: number; t: number; rx: number; ry: number; rz: number; s: number }> = [
      { curveIdx: -1, t: 0.58, rx: 0.25, ry: 0.35, rz: 1.95, s: 1.02 },
      { curveIdx: -1, t: 0.42, rx: 0.20, ry: -0.35, rz: -2.05, s: 1.06 },
      { curveIdx: -1, t: 0.30, rx: -0.15, ry: -0.25, rz: -1.35, s: 0.96 },
      { curveIdx: 0, t: 0.45, rx: 0.18, ry: 0.20, rz: 0.85, s: 0.92 },
      { curveIdx: 0, t: 0.84, rx: 0.28, ry: -0.18, rz: 0.45, s: 0.85 },
      { curveIdx: 1, t: 0.72, rx: 0.22, ry: 0.26, rz: -0.65, s: 0.88 },
      { curveIdx: 2, t: 0.76, rx: -0.18, ry: 0.14, rz: 2.35, s: 0.86 },
    ];
    for (const def of branchLeaves) {
      const node = new THREE.Group();
      const targetCurve = def.curveIdx < 0 ? curve : twigCurves[def.curveIdx];
      const pt = targetCurve.getPointAt(def.t);
      node.position.copy(pt);
      node.rotation.set(def.rx, def.ry, def.rz);

      const petiole = new THREE.Mesh(petioleGeo, stemMat);
      const wing = new THREE.Mesh(wingGeo, bLeafMat);
      const blade = new THREE.Mesh(leafGeo, bLeafMat);
      blade.position.set(0, 0.048, 0);
      blade.scale.setScalar(def.s);
      node.add(petiole, wing, blade);
      this.branchGroup.add(node);
    }

    // Hero fruit pedicel rooted at main branch directly above x = 0 (<= 1 mm contact)
    const pedicelAnchor = new THREE.Vector3();
    let bestAbsX = Infinity;
    const probe = new THREE.Vector3();
    for (let s = 0; s <= 100; s++) {
      curve.getPointAt(s / 100, probe);
      const ax = Math.abs(probe.x);
      if (ax < bestAbsX) {
        bestAbsX = ax;
        pedicelAnchor.copy(probe);
      }
    }
    const orangeY = 0.36;
    const calyxTopY = orangeY + 0.245 * ORCHARD_ORANGE_OBLATE_Y * 0.89;
    const pedicelLenY = calyxTopY - pedicelAnchor.y;
    const pedicelCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.012, 0),
      new THREE.Vector3(0.008, pedicelLenY * 0.42, 0.004),
      new THREE.Vector3(0, pedicelLenY - 0.012, 0),
    ]);
    const stemGeo = new THREE.TubeGeometry(pedicelCurve, 10, 0.012, 8, false);
    this.disposables.push(stemGeo);
    const stem = new THREE.Mesh(stemGeo, stemMat);
    this.branchStemPivot.position.copy(pedicelAnchor);
    this.branchStemPivot.add(stem);
    this.branchGroup.add(this.branchStemPivot);

    // Macro sculpted Hero Orange (64x48) + 3D star calyx crown (Shot 2 close-up)
    const oGeo = buildMandarinGeometry(0.245, this.spec.orangeSegsW, this.spec.orangeSegsH);
    const oMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.peelMaps.map,
      bumpMap: this.peelMaps.bumpMap,
      bumpScale: 0.068,
      roughnessMap: this.peelMaps.roughnessMap,
      roughness: 1.0,
      clearcoat: 0.27,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.72,
    });
    const heroCalyxGeo = buildCalyxGeometry(0.245);
    const heroCalyxMat = new THREE.MeshStandardMaterial({
      color: 0x4b5c2a,
      roughness: 0.84,
      metalness: 0,
    });
    this.disposables.push(oGeo, oMat, heroCalyxGeo, heroCalyxMat);
    const heroOrange = new THREE.Mesh(oGeo, oMat);
    const heroCalyx = new THREE.Mesh(heroCalyxGeo, heroCalyxMat);
    heroCalyx.position.set(0, 0.245 * 0.81, 0);
    heroOrange.add(heroCalyx);
    heroOrange.position.set(0, orangeY, 0);
    this.branchGroup.add(heroOrange);

    this.root.add(this.branchGroup);
    return { orange: heroOrange, orangeMat: oMat, leafMat: bLeafMat };
  }

  private buildTableStage(): {
    tableMat: THREE.MeshPhysicalMaterial;
    tight: THREE.Mesh;
    soft: THREE.Mesh;
    tableDrops: THREE.InstancedMesh;
    puddleDrops: THREE.InstancedMesh;
  } {
    // Weathered rustic golden-walnut oak table extending seamlessly past bottom edge
    const tableGeo = new THREE.BoxGeometry(22, 0.24, 18.2);
    const tableMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.tableMaps.map,
      bumpMap: this.tableMaps.bumpMap,
      bumpScale: 0.045,
      roughnessMap: this.tableMaps.roughnessMap,
      roughness: 0.84,
      metalness: 0.0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.56,
      envMapIntensity: 0.68,
    });
    this.disposables.push(tableGeo, tableMat);
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.set(0, ORCHARD_CAN_BOTTOM_Y_SCENE - 0.12 - 0.01, 1.3);
    tableMesh.receiveShadow = !this.isSoftwareGl;
    this.stageGroup.add(tableMesh);

    // Reflective citrus juice puddles beneath cut slices & wedges (with subtle dried edges)
    const puddleGeo = new THREE.PlaneGeometry(1.42, 1.08);
    puddleGeo.rotateX(-Math.PI / 2);
    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.juicePuddleTex,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.34,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      envMapIntensity: 1.5,
    });
    this.disposables.push(puddleGeo, puddleMat);
    const puddleSpots: Array<[number, number, number]> = [
      [-1.58, 0.44, 0.25],
      [1.62, 0.42, -0.35],
    ];
    for (const [px, pz, rotY] of puddleSpots) {
      const pm = new THREE.Mesh(puddleGeo, puddleMat);
      pm.position.set(px, ORCHARD_CAN_BOTTOM_Y_SCENE - 0.0085, pz);
      pm.rotation.y = rotY;
      pm.visible = this.spec.enableJuicePuddle;
      this.puddleMeshes.push(pm);
      this.stageGroup.add(pm);
    }

    // Dual directional contact shadows directly beneath the Campa Orange can
    const shadowPlaneGeo = new THREE.PlaneGeometry(1, 1);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    this.disposables.push(shadowPlaneGeo);

    const tightMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    const tight = new THREE.Mesh(shadowPlaneGeo, tightMat);
    tight.position.set(0.04, ORCHARD_CAN_BOTTOM_Y_SCENE - 0.002, -0.02);
    tight.scale.set(1.28, 1, 1.24);
    this.stageGroup.add(tight);

    const softMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.50,
      depthWrite: false,
    });
    const soft = new THREE.Mesh(shadowPlaneGeo, softMat);
    soft.position.set(0.92, ORCHARD_CAN_BOTTOM_Y_SCENE - 0.005, -0.42);
    soft.scale.set(3.35, 1, 2.25);
    this.stageGroup.add(soft);

    // Glistening translucent amber citrus juice droplets on the oak tabletop
    const beadCount = 20;
    const beadGeo = new THREE.SphereGeometry(1, 12, 10);
    beadGeo.scale(1, 0.48, 1);
    const beadMat = new THREE.MeshPhysicalMaterial({
      color: 0xffaa28,
      roughness: 0.03,
      metalness: 0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.34,
      transparent: true,
      opacity: 0.76,
      envMapIntensity: 1.85,
    });
    this.disposables.push(beadGeo, beadMat);
    const tableDrops = new THREE.InstancedMesh(beadGeo, beadMat, beadCount);
    const dropSpecs: Array<[number, number, number]> = [
      [-1.12, 1.32, 0.036], [-0.94, 1.44, 0.025], [-1.36, 1.24, 0.030], [-0.74, 1.38, 0.022],
      [0.88, 1.36, 0.034], [1.14, 1.42, 0.026], [1.34, 1.22, 0.029], [0.68, 1.32, 0.021],
      [-0.32, 1.18, 0.022], [0.34, 1.20, 0.024], [-0.18, 1.36, 0.018], [0.22, 1.38, 0.019],
      [-1.82, 0.92, 0.032], [1.84, 0.96, 0.031], [-2.12, 0.72, 0.025], [2.14, 0.76, 0.026],
      [-0.48, 1.46, 0.020], [0.52, 1.48, 0.022], [-1.54, 1.12, 0.024], [1.56, 1.10, 0.024],
    ];
    for (let i = 0; i < beadCount; i++) {
      const [bx, bz, br] = dropSpecs[i];
      _dummy.position.set(bx, ORCHARD_CAN_BOTTOM_Y_SCENE - 0.002 + br * 0.25, bz);
      _dummy.rotation.set(0, i * 1.1, 0);
      _dummy.scale.set(br * (1 + (i % 3) * 0.15), br, br);
      _dummy.updateMatrix();
      tableDrops.setMatrixAt(i, _dummy.matrix);
    }
    tableDrops.instanceMatrix.needsUpdate = true;
    this.stageGroup.add(tableDrops);

    // 8 dynamic arcing volume-conserving puddle droplets
    const puddleDrops = new THREE.InstancedMesh(beadGeo, beadMat, 8);
    puddleDrops.frustumCulled = false;
    this.stageGroup.add(puddleDrops);

    this.disposables.push(tightMat, softMat);
    this.root.add(this.stageGroup);
    return { tableMat, tight, soft, tableDrops, puddleDrops };
  }

  /** Update instanced draw counts when adaptive quality governor changes tiers. */
  setQualitySpec(nextSpec: OrchardTierSpec): void {
    if (nextSpec.tier === this.spec.tier) return;
    this.spec = nextSpec;

    this.stormOrangeMesh.count = nextSpec.stormOrangeCount;
    this.orangeCalyxMesh.count = nextSpec.stormOrangeCount;
    this.orangeLeafMesh.count = nextSpec.leafCount;
    this.leafShadowMesh.count = nextSpec.leafCount;
    this.wedgeShadowMesh.count = nextSpec.segmentCount;
    this.orangeAoMesh.count = nextSpec.stormOrangeCount;
    this.orangeShadowMesh.count = nextSpec.stormOrangeCount;
    this.splashDropMesh.count = nextSpec.splashDropCount;
    this.condensationMesh.count = nextSpec.condensationDropCount;
    for (const pm of this.puddleMeshes) {
      pm.visible = nextSpec.enableJuicePuddle;
    }
  }

  sync(
    sim: OrchardPhysicsSimulation,
    snap: OrchardTimelineSnapshot,
    elapsedSec: number,
    canYawRad: number = 0
  ): void {
    // 1. Sky & Unified Sun Lighting continuity + 20 s idle sunset
    const isWideShot = snap.phase === 'wide_orchard';
    this.skyMat.uniforms.uTime.value = elapsedSec;
    this.skyMat.uniforms.uSunsetWeight.value = snap.sunsetWeight;
    this.skyMat.uniforms.uOrchardOpen.value = snap.orchardWorldVisible ? 1 : 0.45;
    this.skyMat.uniforms.uWideMode.value = isWideShot ? 1.0 : 0.0;
    this.skyMat.uniforms.uCloseMode.value = snap.closeBranchVisible ? 1.0 : 0.0;
    this.skyMat.uniforms.uWideZoom.value =
      1.0 + Math.min(1.0, snap.introTimeSec / 1.8) * 0.14;

    if (this.wordmarkMat) {
      this.wordmarkMat.opacity = snap.productStageVisible
        ? snap.uiReturnAlpha * 0.03 * snap.exitAlpha
        : 0;
    }

    // Unified 5200K sun vector transitioning warmly ONLY on 20s idle sunset
    const sunY = ORCHARD_PHYSICS.sunDir[1] - snap.sunsetWeight * 0.22;
    this.sunLight.position.set(
      ORCHARD_PHYSICS.sunDir[0] * 14,
      sunY * 14,
      ORCHARD_PHYSICS.sunDir[2] * 14
    );
    this.sunDirUniform.value
      .set(ORCHARD_PHYSICS.sunDir[0], sunY, ORCHARD_PHYSICS.sunDir[2])
      .normalize();
    this.sunLight.color.setRGB(
      1.0,
      0.94 - snap.sunsetWeight * 0.20,
      0.845 - snap.sunsetWeight * 0.34
    );
    this.sunLight.intensity = (2.42 - snap.sunsetWeight * 0.65) * snap.exitAlpha;
    this.hemiLight.intensity = (0.90 - snap.sunsetWeight * 0.18) * snap.exitAlpha;
    this.bounceLight.intensity = (snap.canVisible ? 0.78 : 0.38) * snap.exitAlpha;

    // 2. Toggle Zone visibility strictly by shot
    this.orchardGroup.visible = isWideShot;
    this.branchGroup.visible = snap.closeBranchVisible;
    this.stageGroup.visible = snap.productStageVisible;

    if (snap.closeBranchVisible) {
      this.branchOrangeMesh.position.set(
        sim.branchOrangeWorld.x,
        sim.branchOrangeWorld.y,
        sim.branchOrangeWorld.z
      );
      this.branchStemPivot.rotation.z = sim.branchSnapProgress * 0.24;
    }

    if (!snap.productStageVisible) return;

    const canShadowVis = snap.canVisible;
    this.canTightShadow.visible = canShadowVis;
    this.canSoftShadow.visible = canShadowVis;
    this.tableDropsMesh.visible = snap.canVisible;
    for (const pm of this.puddleMeshes) {
      pm.visible = this.spec.enableJuicePuddle && snap.canVisible;
    }

    // 3. Sync Sculpted Oranges (STRICTLY UNIFORM SCALE MATRIX, NO VELOCITY STRETCH) + 3D Star Calyx Crowns
    const baseTableY = ORCHARD_CAN_BOTTOM_Y_SCENE;
    let activeShadows = 0;
    const orangeCount = Math.min(sim.oranges.length, this.spec.stormOrangeCount);
    for (let i = 0; i < orangeCount; i++) {
      const o = sim.oranges[i];
      if (!o.visible) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.stormOrangeMesh.setMatrixAt(i, _dummy.matrix);
        this.orangeCalyxMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      const wx = o.x * ORCHARD_UNITS_PER_METER;
      const wy = baseTableY + (o.y - ORCHARD_TABLE_TOP_Y_M) * ORCHARD_UNITS_PER_METER;
      const wz = o.z * ORCHARD_UNITS_PER_METER;

      _dummy.position.set(wx, wy, wz);
      _euler.set(o.rotX, o.rotY, o.rotZ);
      _eulerQuat.setFromEuler(_euler);
      _dummy.quaternion.copy(_eulerQuat);
      _dummy.scale.setScalar(o.scale);
      _dummy.updateMatrix();
      this.stormOrangeMesh.setMatrixAt(i, _dummy.matrix);

      // Calyx button ALWAYS visible & seated squarely inside stem dimple
      _calyxOffset.set(0, this.peelRScene * 0.81 * o.scale, 0).applyQuaternion(_eulerQuat);
      _dummy.position.set(wx + _calyxOffset.x, wy + _calyxOffset.y, wz + _calyxOffset.z);
      _dummy.quaternion.copy(_eulerQuat);
      _dummy.scale.setScalar(o.scale);
      _dummy.updateMatrix();
      this.orangeCalyxMesh.setMatrixAt(i, _dummy.matrix);

      const hAboveTable = o.y - ORCHARD_ORANGE_RADIUS_M * ORCHARD_ORANGE_OBLATE_Y * o.scale;
      if (hAboveTable < 0.085 && activeShadows < this.spec.stormOrangeCount) {
        const proximity = Math.max(0.15, 1 - hAboveTable / 0.085);
        _dummy.position.set(wx + 0.03, baseTableY - 0.003, wz - 0.02);
        _dummy.quaternion.identity();
        _dummy.scale.set(
          o.scale * 1.18 * proximity,
          1,
          o.scale * 1.08 * proximity
        );
        _dummy.updateMatrix();
        this.orangeAoMesh.setMatrixAt(activeShadows, _dummy.matrix);

        // Directional cast shadow aligned smoothly with sun vector (-0.62, +0.58, +0.52 -> +X, -Z)
        _dummy.position.set(
          wx + hAboveTable * 7.2 + 0.28,
          baseTableY - 0.005,
          wz - hAboveTable * 5.8 - 0.22
        );
        _dummy.scale.set(
          o.scale * 2.05 * (1.25 - proximity * 0.25),
          1,
          o.scale * 1.48 * (1.25 - proximity * 0.25)
        );
        _dummy.updateMatrix();
        this.orangeShadowMesh.setMatrixAt(activeShadows, _dummy.matrix);
        activeShadows++;
      }
    }
    this.stormOrangeMesh.instanceMatrix.needsUpdate = true;
    this.orangeCalyxMesh.instanceMatrix.needsUpdate = true;
    for (let s = activeShadows; s < this.spec.stormOrangeCount; s++) {
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.orangeAoMesh.setMatrixAt(s, _dummy.matrix);
      this.orangeShadowMesh.setMatrixAt(s, _dummy.matrix);
    }
    this.orangeAoMesh.instanceMatrix.needsUpdate = true;
    this.orangeShadowMesh.instanceMatrix.needsUpdate = true;

    // 4. Sync Leaves (uniform matrix scale, table-conforming rest pitch, soft contact shadows)
    const leafCount = Math.min(sim.leaves.length, this.spec.leafCount);
    for (let i = 0; i < leafCount; i++) {
      const l = sim.leaves[i];
      if (!l.visible) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.orangeLeafMesh.setMatrixAt(i, _dummy.matrix);
        this.leafShadowMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const wx = l.x * ORCHARD_UNITS_PER_METER;
      const wy = baseTableY + (l.y - ORCHARD_TABLE_TOP_Y_M) * ORCHARD_UNITS_PER_METER;
      const wz = l.z * ORCHARD_UNITS_PER_METER;

      _dummy.position.set(wx, wy, wz);
      const settlePitch = l.settled ? 0.045 : 0;
      _dummy.rotation.set(l.rotX + settlePitch, l.rotY, l.rotZ);
      _dummy.scale.setScalar(l.scale);
      _dummy.updateMatrix();
      this.orangeLeafMesh.setMatrixAt(i, _dummy.matrix);

      if (l.y - ORCHARD_TABLE_TOP_Y_M < 0.025) {
        _dummy.position.set(wx + 0.04, baseTableY - 0.004, wz - 0.03);
        _dummy.rotation.set(0, -l.rotZ, 0);
        _dummy.scale.set(l.scale * 0.85, 1, l.scale * 1.45);
        _dummy.updateMatrix();
        this.leafShadowMesh.setMatrixAt(i, _dummy.matrix);
      } else {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.leafShadowMesh.setMatrixAt(i, _dummy.matrix);
      }
    }
    this.orangeLeafMesh.instanceMatrix.needsUpdate = true;
    this.leafShadowMesh.instanceMatrix.needsUpdate = true;

    // 5. Sync 8 mm Glistening Orange Wheels + Half-Moons + Wedges + Contact Shadows
    let wheelSlot = 0;
    let halfSlot = 0;
    let wedgeSlot = 0;
    const wedgeCount = Math.min(sim.segments.length, this.spec.segmentCount);
    for (let i = 0; i < wedgeCount; i++) {
      const seg = sim.segments[i];
      if (!seg.visible) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.wedgeShadowMesh.setMatrixAt(i, _dummy.matrix);
        if (seg.kind === 'wheel' && wheelSlot < 4) this.wedgeMesh.setMatrixAt(wheelSlot++, _dummy.matrix);
        else if (seg.kind === 'half' && halfSlot < 2) this.halfMoonMesh.setMatrixAt(halfSlot++, _dummy.matrix);
        else if (seg.kind === 'wedge' && wedgeSlot < 2) this.orangeWedgeMesh.setMatrixAt(wedgeSlot++, _dummy.matrix);
        continue;
      }
      const wx = seg.x * ORCHARD_UNITS_PER_METER;
      const wy = baseTableY + (seg.y - ORCHARD_TABLE_TOP_Y_M) * ORCHARD_UNITS_PER_METER;
      const wz = seg.z * ORCHARD_UNITS_PER_METER;

      _dummy.position.set(wx, wy, wz);
      _dummy.rotation.set(seg.rotX, seg.rotY, seg.rotZ);
      _dummy.scale.setScalar(seg.scale);
      _dummy.updateMatrix();
      if (seg.kind === 'wheel' && wheelSlot < 4) this.wedgeMesh.setMatrixAt(wheelSlot++, _dummy.matrix);
      else if (seg.kind === 'half' && halfSlot < 2) this.halfMoonMesh.setMatrixAt(halfSlot++, _dummy.matrix);
      else if (seg.kind === 'wedge' && wedgeSlot < 2) this.orangeWedgeMesh.setMatrixAt(wedgeSlot++, _dummy.matrix);

      _dummy.position.set(wx + 0.03, baseTableY - 0.0025, wz - 0.02);
      _dummy.rotation.set(0, 0, 0);
      const sFactor = seg.kind === 'wedge' ? 0.72 : seg.kind === 'half' ? 0.92 : 1.10;
      _dummy.scale.set(seg.scale * sFactor, 1, seg.scale * sFactor);
      _dummy.updateMatrix();
      this.wedgeShadowMesh.setMatrixAt(i, _dummy.matrix);
    }
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    while (wheelSlot < 4) this.wedgeMesh.setMatrixAt(wheelSlot++, _dummy.matrix);
    while (halfSlot < 2) this.halfMoonMesh.setMatrixAt(halfSlot++, _dummy.matrix);
    while (wedgeSlot < 2) this.orangeWedgeMesh.setMatrixAt(wedgeSlot++, _dummy.matrix);
    this.wedgeMesh.instanceMatrix.needsUpdate = true;
    this.halfMoonMesh.instanceMatrix.needsUpdate = true;
    this.orangeWedgeMesh.instanceMatrix.needsUpdate = true;
    this.wedgeShadowMesh.instanceMatrix.needsUpdate = true;

    // Sync arcing volume-conserving puddle droplets
    for (let i = 0; i < Math.min(8, sim.puddleDrops.length); i++) {
      const pd = sim.puddleDrops[i];
      if (!pd.active || !this.spec.enableJuicePuddle) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.puddleDropMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const rScene = pd.radiusM * ORCHARD_UNITS_PER_METER;
      const landed = pd.y <= ORCHARD_TABLE_TOP_Y_M + 0.0012;
      _dummy.position.set(
        pd.x * ORCHARD_UNITS_PER_METER,
        orchardCanYMToSceneY(pd.y),
        pd.z * ORCHARD_UNITS_PER_METER
      );
      _dummy.rotation.set(0, i * 0.8, 0);
      // Flatten slightly when hitting oak puddle while conserving drop volume (rx*rz*ry = r^3)
      if (landed) _dummy.scale.set(rScene * 1.45, rScene * 0.475, rScene * 1.45);
      else _dummy.scale.setScalar(rScene);
      _dummy.updateMatrix();
      this.puddleDropMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.puddleDropMesh.instanceMatrix.needsUpdate = true;

    // 6. Sync Ballistic Splash Droplets & Radial Splash Crown Sheets
    const dropCount = Math.min(sim.splashDrops.length, this.spec.splashDropCount);
    for (let i = 0; i < dropCount; i++) {
      const d = sim.splashDrops[i];
      if (!d.active) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.splashDropMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const rScene = d.radiusM * ORCHARD_UNITS_PER_METER;
      const spd = Math.hypot(d.vx, d.vy, d.vz);
      const elongate = 1 + Math.min(0.75, spd * 0.45);
      _dummy.position.set(
        d.x * ORCHARD_UNITS_PER_METER,
        orchardCanYMToSceneY(d.y),
        d.z * ORCHARD_UNITS_PER_METER
      );
      if (spd > 1e-4) {
        _velDir.set(d.vx / spd, d.vy / spd, d.vz / spd);
        _stretchQuat.setFromUnitVectors(_upAxis, _velDir);
        _dummy.quaternion.copy(_stretchQuat);
      } else {
        _dummy.quaternion.identity();
      }
      _dummy.scale.set(rScene, rScene * elongate, rScene);
      _dummy.updateMatrix();
      this.splashDropMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.splashDropMesh.instanceMatrix.needsUpdate = true;

    let maxSheetAlpha = 0;
    for (let i = 0; i < this.splashSheetMeshes.length; i++) {
      const st = sim.splashSheets[i];
      const m = this.splashSheetMeshes[i];
      if (!st || !st.active) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      maxSheetAlpha = Math.max(maxSheetAlpha, st.alpha);
      const rOff = st.reachM * ORCHARD_UNITS_PER_METER * st.scale;
      m.position.set(
        Math.cos(st.angleRad) * rOff,
        baseTableY + 0.35,
        Math.sin(st.angleRad) * rOff
      );
      m.rotation.set(0, -st.angleRad + Math.PI * 0.5, 0);
      m.rotateX(st.tiltOutRad);
      m.scale.set(0.85 * st.scale, 1.05 * st.scale, 0.85 * st.scale);
    }
    this.splashSheetMat.opacity = maxSheetAlpha * 0.62 * snap.exitAlpha;

    // 7. Sync Growing/Sliding Condensation Droplets on the real Campa Orange can
    const condCount = Math.min(sim.condensationDrops.length, this.spec.condensationDropCount);
    const canSurfaceR = 0.481;
    this.condensationMesh.rotation.y = canYawRad;
    for (let i = 0; i < condCount; i++) {
      const c = sim.condensationDrops[i];
      if (!snap.canVisible || !c.active) {
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.condensationMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const rScene = c.radiusM * ORCHARD_UNITS_PER_METER * 0.92;
      _dummy.position.set(
        Math.sin(c.angle) * canSurfaceR,
        baseTableY + (c.yM / 0.13) * 2.18 + 0.12,
        Math.cos(c.angle) * canSurfaceR
      );
      _dummy.rotation.set(0, c.angle, 0);
      _dummy.scale.set(rScene, rScene, rScene);
      _dummy.updateMatrix();
      this.condensationMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.condensationMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.parent?.remove(this.root);
    this.photoPack.dispose();
    this.peelMaps.dispose();
    this.sliceMaps.dispose();
    this.tableMaps.dispose();
    this.leafMaps.dispose();
    this.juicePuddleTex.dispose();
    this.splashSheetTex.dispose();
    this.shadowTex.dispose();
    this.skyMat.dispose();
    this.wordmarkMat?.dispose();
    this.tableMat.dispose();
    this.stormOrangeMat.dispose();
    this.leafMat.dispose();
    this.wedgeMat.dispose();
    this.wedgeSideMat.dispose();
    this.splashDropMat.dispose();
    this.splashSheetMat.dispose();
    this.condensationMat.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
