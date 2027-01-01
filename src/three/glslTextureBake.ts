/**
 * Offscreen WebGLRenderTarget GLSL surface baker (runs once on GPU load, disposes
 * bake pass resources immediately, and falls back gracefully on software WebGL).
 */
import * as THREE from 'three';
import {
  buildSobelNormalFragmentShader,
  buildSurfaceStudyFragmentShader,
  resolveBakeResolution,
  type GlslSurfaceStudyKind,
} from './glslTextureBakeCore';

export interface BakedGlslSurfaceMaps {
  surfaceTarget: THREE.WebGLRenderTarget;
  normalTarget: THREE.WebGLRenderTarget;
  heightRoughnessMap: THREE.Texture;
  normalMap: THREE.Texture;
  dispose: () => void;
}

const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export function bakeGlslSurfaceMaps(
  renderer: THREE.WebGLRenderer | null,
  kind: GlslSurfaceStudyKind,
  opts: {
    compact: boolean;
    isSoftwareGl: boolean;
    maxAniso?: number;
    normalStrength?: number;
  }
): BakedGlslSurfaceMaps | null {
  if (!renderer || opts.isSoftwareGl) return null;
  const { width, height } = resolveBakeResolution(opts.compact);
  const aniso = Math.min(16, Math.max(1, opts.maxAniso ?? 4));
  const strength = opts.normalStrength ?? (kind === 'hammered' ? 2.2 : kind === 'weave' ? 1.8 : 1.4);

  let surfaceTarget: THREE.WebGLRenderTarget | null = null;
  let normalTarget: THREE.WebGLRenderTarget | null = null;
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bakeScene = new THREE.Scene();

  const studyMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: buildSurfaceStudyFragmentShader(kind),
    depthTest: false,
    depthWrite: false,
  });

  const sobelMat = new THREE.ShaderMaterial({
    uniforms: {
      uHeightMap: { value: null as THREE.Texture | null },
      uTexelSize: { value: new THREE.Vector2(1 / width, 1 / height) },
      uStrength: { value: strength },
    },
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: buildSobelNormalFragmentShader(),
    depthTest: false,
    depthWrite: false,
  });

  const quadMesh = new THREE.Mesh(quadGeo, studyMat);
  bakeScene.add(quadMesh);

  const prevTarget = renderer.getRenderTarget();
  try {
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
    surfaceTarget = new THREE.WebGLRenderTarget(width, height, rtOpts);
    normalTarget = new THREE.WebGLRenderTarget(width, height, rtOpts);

    // Pass 1: bake multi-channel height / roughness / mask surface study
    renderer.setRenderTarget(surfaceTarget);
    renderer.clear();
    renderer.render(bakeScene, orthoCam);

    // Pass 2: derive tangent-space normal map via 3x3 Sobel kernel
    sobelMat.uniforms.uHeightMap.value = surfaceTarget.texture;
    quadMesh.material = sobelMat;
    renderer.setRenderTarget(normalTarget);
    renderer.clear();
    renderer.render(bakeScene, orthoCam);

    surfaceTarget.texture.colorSpace = THREE.NoColorSpace;
    surfaceTarget.texture.anisotropy = aniso;
    normalTarget.texture.colorSpace = THREE.NoColorSpace;
    normalTarget.texture.anisotropy = aniso;

    const st = surfaceTarget;
    const nt = normalTarget;
    return {
      surfaceTarget: st,
      normalTarget: nt,
      heightRoughnessMap: st.texture,
      normalMap: nt.texture,
      dispose: () => {
        st.dispose();
        nt.dispose();
      },
    };
  } catch {
    surfaceTarget?.dispose();
    normalTarget?.dispose();
    return null;
  } finally {
    renderer.setRenderTarget(prevTarget);
    quadGeo.dispose();
    studyMat.dispose();
    sobelMat.dispose();
  }
}
