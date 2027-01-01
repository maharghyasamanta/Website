/**
 * Material Lab: GLSL ES 3.00 offscreen WebGLRenderTarget PBR baker.
 * - Fullscreen triangle quad (GLSL3) -> albedo/roughness + height -> 3x3 Sobel normal map.
 * - Mipmaps + anisotropy + RepeatWrapping for seamless tiling.
 * - Deterministic seed caching keyed by (id, seed, size).
 * - Time-sliced bake queue helper avoiding > 8 ms frame stalls.
 * - Safe fallback returning null on isSoftwareGl or compile/render failure (logged once).
 */
import * as THREE from 'three';
import { copperHammeredPort } from './glslPorts/copperHammered';
import { castIronPort } from './glslPorts/castIron';
import { brushedAluminumPort } from './glslPorts/brushedAluminum';
import { burlapWeavePort } from './glslPorts/burlapWeave';
import { slateFracturePort } from './glslPorts/slateFracture';
import { woodPlanksPort } from './glslPorts/woodPlanks';
import { terracottaGrogPort } from './glslPorts/terracottaGrog';
import { searedDoughPort } from './glslPorts/searedDough';
import { dewFrostPort } from './glslPorts/dewFrost';
import type { BakedMaterialSet, GlslMaterialPort, MaterialLabId } from './glslPorts/types';

export const MATERIAL_LAB_PORTS: Record<MaterialLabId, GlslMaterialPort> = {
  copperHammered: copperHammeredPort,
  castIron: castIronPort,
  brushedAluminum: brushedAluminumPort,
  burlapWeave: burlapWeavePort,
  slateFracture: slateFracturePort,
  woodPlanks: woodPlanksPort,
  terracottaGrog: terracottaGrogPort,
  searedDough: searedDoughPort,
  dewFrost: dewFrostPort,
};

export function makeMaterialCacheKey(id: MaterialLabId, seed: number, size: number): string {
  return `${id}:s${Math.floor(seed)}:${Math.floor(size)}`;
}

export function resolveMaterialLabSize(compactOrLow: boolean): number {
  return compactOrLow ? 512 : 1024;
}

const FULLSCREEN_TRIANGLE_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

function buildSobelFrag(): string {
  return /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D uHeightMap;
uniform vec2 uTexelSize;
uniform float uStrength;
out vec4 fragColor;

float hSample(vec2 offset) {
  return texture(uHeightMap, fract(vUv + offset * uTexelSize)).r;
}

void main() {
  float tl = hSample(vec2(-1.0, -1.0));
  float t  = hSample(vec2( 0.0, -1.0));
  float tr = hSample(vec2( 1.0, -1.0));
  float l  = hSample(vec2(-1.0,  0.0));
  float r  = hSample(vec2( 1.0,  0.0));
  float bl = hSample(vec2(-1.0,  1.0));
  float b  = hSample(vec2( 0.0,  1.0));
  float br = hSample(vec2( 1.0,  1.0));
  float dx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
  float dy = (bl + 2.0 * b + br) - (tl + 2.0 * t + tr);
  vec3 n = normalize(vec3(-dx * uStrength, -dy * uStrength, 1.0));
  fragColor = vec4(n * 0.5 + 0.5, 1.0);
}
`;
}

function buildRoughnessExtractFrag(): string {
  return /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D uAlbedoRough;
out vec4 fragColor;
void main() {
  float r = texture(uAlbedoRough, vUv).a;
  fragColor = vec4(r, r, r, 1.0);
}
`;
}

const cache = new Map<string, BakedMaterialSet>();
const loggedFallbacks = new Set<string>();

function logFallbackOnce(id: string, reason: unknown): void {
  if (loggedFallbacks.has(id)) return;
  loggedFallbacks.add(id);
  console.warn(`[materialLab] falling back to canvas texture for "${id}":`, reason);
}

/**
 * Pure cache inspection & teardown utilities (safe in Node tests without WebGL).
 */
export function getMaterialLabCacheSize(): number {
  return cache.size;
}

export function disposeMaterialLabCache(): number {
  let count = 0;
  for (const [, entry] of cache) {
    entry.dispose();
    count += 1;
  }
  cache.clear();
  return count;
}

export function clearLoggedFallbacks(): void {
  loggedFallbacks.clear();
}

/**
 * Bakes a single GLSL ES 3.00 procedural material port into tileable PBR maps
 * (`map`, `normalMap`, `roughnessMap`) cached by `(id, seed, size)`.
 * Returns `null` cleanly on software WebGL or any compile/bake failure.
 */
export function bakeMaterial(
  renderer: THREE.WebGLRenderer | null,
  id: MaterialLabId,
  opts: {
    seed?: number;
    compactOrLow?: boolean;
    isSoftwareGl?: boolean;
    maxAniso?: number;
    normalStrength?: number;
  } = {}
): BakedMaterialSet | null {
  if (!renderer || opts.isSoftwareGl) return null;
  const port = MATERIAL_LAB_PORTS[id];
  if (!port) return null;

  const seed = opts.seed ?? 1;
  const size = resolveMaterialLabSize(Boolean(opts.compactOrLow));
  const key = makeMaterialCacheKey(id, seed, size);
  const cached = cache.get(key);
  if (cached) return cached;

  const aniso = Math.min(16, Math.max(1, opts.maxAniso ?? 4));
  const strength = opts.normalStrength ?? port.defaultNormalStrength;

  // Oversized single fullscreen triangle (avoids diagonal quad seam)
  const triGeo = new THREE.BufferGeometry();
  triGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  );
  triGeo.setAttribute(
    'uv',
    new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2)
  );
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bakeScene = new THREE.Scene();
  const mesh = new THREE.Mesh(triGeo);
  bakeScene.add(mesh);

  const rtOpts: THREE.RenderTargetOptions = {
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    generateMipmaps: true,
    depthBuffer: false,
    stencilBuffer: false,
    type: THREE.UnsignedByteType,
  };

  let heightRT: THREE.WebGLRenderTarget | null = null;
  let albedoRT: THREE.WebGLRenderTarget | null = null;
  let roughRT: THREE.WebGLRenderTarget | null = null;
  let normalRT: THREE.WebGLRenderTarget | null = null;

  const heightMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { uSeed: { value: seed } },
    vertexShader: FULLSCREEN_TRIANGLE_VERT,
    fragmentShader: port.heightFragmentShader,
    depthTest: false,
    depthWrite: false,
  });

  const albedoMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { uSeed: { value: seed } },
    vertexShader: FULLSCREEN_TRIANGLE_VERT,
    fragmentShader: port.albedoRoughnessFragmentShader,
    depthTest: false,
    depthWrite: false,
  });

  const roughMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { uAlbedoRough: { value: null as THREE.Texture | null } },
    vertexShader: FULLSCREEN_TRIANGLE_VERT,
    fragmentShader: buildRoughnessExtractFrag(),
    depthTest: false,
    depthWrite: false,
  });

  const sobelMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uHeightMap: { value: null as THREE.Texture | null },
      uTexelSize: { value: new THREE.Vector2(1 / size, 1 / size) },
      uStrength: { value: strength },
    },
    vertexShader: FULLSCREEN_TRIANGLE_VERT,
    fragmentShader: buildSobelFrag(),
    depthTest: false,
    depthWrite: false,
  });

  const prevTarget = renderer.getRenderTarget();
  try {
    heightRT = new THREE.WebGLRenderTarget(size, size, rtOpts);
    albedoRT = new THREE.WebGLRenderTarget(size, size, rtOpts);
    roughRT = new THREE.WebGLRenderTarget(size, size, rtOpts);
    normalRT = new THREE.WebGLRenderTarget(size, size, rtOpts);

    mesh.material = heightMat;
    renderer.setRenderTarget(heightRT);
    renderer.clear();
    renderer.render(bakeScene, orthoCam);

    mesh.material = albedoMat;
    renderer.setRenderTarget(albedoRT);
    renderer.clear();
    renderer.render(bakeScene, orthoCam);

    roughMat.uniforms.uAlbedoRough.value = albedoRT.texture;
    mesh.material = roughMat;
    renderer.setRenderTarget(roughRT);
    renderer.clear();
    renderer.render(bakeScene, orthoCam);

    sobelMat.uniforms.uHeightMap.value = heightRT.texture;
    mesh.material = sobelMat;
    renderer.setRenderTarget(normalRT);
    renderer.clear();
    renderer.render(bakeScene, orthoCam);

    // Height scratch target is no longer needed once Sobel normal is derived
    heightRT.dispose();
    heightRT = null;

    albedoRT.texture.colorSpace = THREE.SRGBColorSpace;
    albedoRT.texture.anisotropy = aniso;
    roughRT.texture.colorSpace = THREE.NoColorSpace;
    roughRT.texture.anisotropy = aniso;
    normalRT.texture.colorSpace = THREE.NoColorSpace;
    normalRT.texture.anisotropy = aniso;

    const aRT = albedoRT;
    const rRT = roughRT;
    const nRT = normalRT;

    const result: BakedMaterialSet = {
      key,
      id,
      seed,
      size,
      map: aRT.texture,
      normalMap: nRT.texture,
      roughnessMap: rRT.texture,
      metalness: port.metalness,
      dispose: () => {
        aRT.dispose();
        rRT.dispose();
        nRT.dispose();
        cache.delete(key);
      },
    };
    cache.set(key, result);
    return result;
  } catch (err) {
    heightRT?.dispose();
    albedoRT?.dispose();
    roughRT?.dispose();
    normalRT?.dispose();
    logFallbackOnce(id, err);
    return null;
  } finally {
    renderer.setRenderTarget(prevTarget);
    triGeo.dispose();
    heightMat.dispose();
    albedoMat.dispose();
    roughMat.dispose();
    sobelMat.dispose();
  }
}

/**
 * Pure time-sliced queue runner: runs queued bake callbacks without exceeding
 * `budgetMs` (default 8 ms per animation frame).
 */
export function runTimeSlicedBakeQueue(
  queue: Array<() => void>,
  nowFn: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  budgetMs = 8
): number {
  const start = nowFn();
  let executed = 0;
  while (queue.length > 0) {
    const task = queue.shift();
    if (task) {
      task();
      executed += 1;
    }
    if (nowFn() - start >= budgetMs) {
      break;
    }
  }
  return executed;
}
