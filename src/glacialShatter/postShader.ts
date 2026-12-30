/**
 * Single-pass GPU optical & full-screen whiteout composite for "Glacial Shatter":
 * - Frost creep (1.0–3.0 s): branching rime crystals accelerate from all 4 screen edges inward
 *   with crisp crystalline refraction over the background
 * - Full whiteout (3.0–4.2 s): opaque frosted glacier-white held breath + faint warm amber
 *   hairline fracture precursor radiating near the can center
 * - Shatter burst (4.2–5.55 s): Voronoi cells split & clear outward with brief velocity-aligned
 *   radial streak smear strictly OUTSIDE the sharp center label zone
 * - Hero / Idle (7.5 s+): cool blue grade, subtle edge DOF & CA, vignette, and one fine grain —
 *   ALL STRICTLY ZEROED inside LABEL_SAFE_ZONE so the can label stays razor-sharp!
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const GLACIAL_COMPOSITE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tFrost: { value: null as THREE.Texture | null },
    tFracture: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uFrostProgress: { value: 0 },
    uWhiteout: { value: 0 },
    uCrackProgress: { value: 0 },
    uCrackPrecursor: { value: 0 },
    uMotionBlur: { value: 0 },
    uGrainIntensity: { value: 0.014 },
    uFocusBox: { value: new THREE.Vector4(0.36, 0.25, 0.64, 0.72) },
    uFocusProtect: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tFrost;
    uniform sampler2D tFracture;
    uniform float uTime;
    uniform float uFrostProgress;
    uniform float uWhiteout;
    uniform float uCrackProgress;
    uniform float uCrackPrecursor;
    uniform float uMotionBlur;
    uniform float uGrainIntensity;
    uniform vec4 uFocusBox;
    uniform float uFocusProtect;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float focusMask(vec2 uv) {
      if (uFocusProtect <= 0.01) return 0.0;
      float feather = 0.065;
      float mx = smoothstep(uFocusBox.x - feather, uFocusBox.x, uv.x) *
                 (1.0 - smoothstep(uFocusBox.z, uFocusBox.z + feather, uv.x));
      float my = smoothstep(uFocusBox.y - feather, uFocusBox.y, uv.y) *
                 (1.0 - smoothstep(uFocusBox.w, uFocusBox.w + feather, uv.y));
      return clamp(mx * my * uFocusProtect, 0.0, 1.0);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float r = length(center);
      float r2 = dot(center, center);

      // Zero optical finish inside LABEL_SAFE_ZONE during settled hero reveal
      float settleProtect = 1.0 - smoothstep(0.05, 0.35, uWhiteout);
      float sharpMask = focusMask(vUv) * settleProtect;
      float outerWeight = 1.0 - sharpMask;

      // Sample procedural branching frost & Voronoi radial fracture textures
      float frostTex = texture2D(tFrost, vUv).r;
      vec3 fracData = texture2D(tFracture, vUv).rgb;
      float seam = fracData.r;
      float cellRelease = fracData.g;
      float cellId = fracData.b;

      // Edge-inward distance metric (0 at 4 edges, 1 at center)
      float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)) * 2.0;
      float frostReach = smoothstep(
        clamp(uFrostProgress * 1.18 - frostTex * 0.42, 0.0, 1.2),
        clamp(uFrostProgress * 1.18 - frostTex * 0.42 - 0.16, -0.2, 1.0),
        edgeDist
      );
      float frostMask = clamp(frostReach * (0.45 + 0.55 * frostTex) * smoothstep(0.0, 0.08, uFrostProgress), 0.0, 1.0);

      // Fracture peel opens outward from near the can center as uCrackProgress rises
      float cellOpen = smoothstep(cellRelease - 0.10, cellRelease + 0.06, uCrackProgress * 1.18);
      float intactIceShell = clamp(uWhiteout * (1.0 - cellOpen), 0.0, 1.0);
      float combinedIce = clamp(max(frostMask * (1.0 - cellOpen * 0.92), intactIceShell), 0.0, 1.0);

      // Refraction distortion behind intact frost crystals & edge shards
      vec2 refractOffset = (vec2(frostTex - 0.5, cellId - 0.5)) * (0.018 * combinedIce * outerWeight);
      vec2 safeUv = clamp(vUv + refractOffset, vec2(0.001), vec2(0.999));

      // Subtle chromatic aberration strictly at outer periphery
      vec2 caVec = center * (0.0028 * r2 * outerWeight);
      vec3 baseCol = vec3(
        texture2D(tDiffuse, clamp(safeUv + caVec, 0.001, 0.999)).r,
        texture2D(tDiffuse, safeUv).g,
        texture2D(tDiffuse, clamp(safeUv - caVec, 0.001, 0.999)).b
      );

      // Velocity-aligned radial motion smear during active shatter burst (outer band only)
      if (uMotionBlur > 0.02 && outerWeight > 0.02) {
        vec2 radialDir = r > 1e-4 ? center / r : vec2(0.0);
        vec2 mbStep = radialDir * (0.014 * uMotionBlur * outerWeight * smoothstep(0.08, 0.42, r));
        vec3 s1 = texture2D(tDiffuse, clamp(safeUv - mbStep, 0.001, 0.999)).rgb;
        vec3 s2 = texture2D(tDiffuse, clamp(safeUv - mbStep * 2.0, 0.001, 0.999)).rgb;
        vec3 s3 = texture2D(tDiffuse, clamp(safeUv + mbStep, 0.001, 0.999)).rgb;
        baseCol = mix(baseCol, (baseCol * 0.40 + s1 * 0.25 + s2 * 0.15 + s3 * 0.20), 0.58 * uMotionBlur);
      }

      // Soft peripheral DOF blur keeping the central can label razor sharp
      float edgeBlur = smoothstep(0.08, 0.38, r2) * 0.28 * outerWeight;
      if (edgeBlur > 0.01) {
        vec2 o = vec2(0.0021 * edgeBlur);
        vec3 b1 = texture2D(tDiffuse, clamp(safeUv + vec2(o.x, o.y), 0.001, 0.999)).rgb;
        vec3 b2 = texture2D(tDiffuse, clamp(safeUv + vec2(-o.x, o.y), 0.001, 0.999)).rgb;
        vec3 b3 = texture2D(tDiffuse, clamp(safeUv + vec2(o.x, -o.y), 0.001, 0.999)).rgb;
        vec3 b4 = texture2D(tDiffuse, clamp(safeUv + vec2(-o.x, -o.y), 0.001, 0.999)).rgb;
        baseCol = mix(baseCol, (b1 + b2 + b3 + b4) * 0.25, 0.45 * edgeBlur);
      }

      // Cool glacier color grade & gentle vignette (label protected)
      vec3 coolGrade = mix(vec3(1.0), vec3(0.95, 0.99, 1.04), 0.55 * outerWeight);
      baseCol *= coolGrade;
      float vig = 1.0 - smoothstep(0.24, 0.78, r2) * 0.30 * outerWeight;
      baseCol *= vig;

      // Frosted glacier-white surface color (Two main colors: frost white + glacier blue)
      vec3 frostWhite = vec3(0.93, 0.97, 1.0);
      vec3 glacierBlue = vec3(0.56, 0.78, 0.92);
      float crystalFacet = clamp(frostTex * 0.75 + cellId * 0.25, 0.0, 1.0);
      vec3 iceCol = mix(glacierBlue, frostWhite, smoothstep(0.15, 0.85, crystalFacet));

      // Subtle cool rim darkening toward screen corners inside the whiteout so it feels tactile, not flat #fff
      float edgeDepth = smoothstep(0.15, 0.85, r2);
      iceCol = mix(iceCol, vec3(0.76, 0.88, 0.96), edgeDepth * 0.45);

      // Composite full-screen frost creep & whiteout
      vec3 comp = mix(baseCol, iceCol, combinedIce);

      // Crisp crystalline crack edge glint + single warm amber practical leak accent peeking through cracks
      float nearCrackFront = exp(-pow((cellRelease - uCrackProgress * 1.05) * 6.0, 2.0));
      float precursorZone = smoothstep(0.55, 0.0, r) * uCrackPrecursor;
      float seamGlow = seam * clamp(precursorZone * 1.35 + nearCrackFront * smoothstep(0.0, 0.12, uCrackProgress) * (1.0 - cellOpen * 0.6), 0.0, 1.0);
      vec3 warmAmber = vec3(0.96, 0.65, 0.36);
      vec3 glintWhite = vec3(0.96, 0.99, 1.0);
      comp += mix(glintWhite, warmAmber, 0.52) * seamGlow * 0.85;

      // Fine organic film grain strictly outside LABEL_SAFE_ZONE
      float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 90.0) - 0.5) * uGrainIntensity;
      comp += grain * outerWeight;

      gl_FragColor = vec4(clamp(comp, 0.0, 1.0), 1.0);
    }
  `,
};

export class GlacialPostComposer {
  private readonly composer: EffectComposer;
  private readonly pass: ShaderPass;
  private disposed = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    frostTex: THREE.Texture,
    fractureTex: THREE.Texture
  ) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.pass = new ShaderPass(GLACIAL_COMPOSITE_SHADER);
    this.pass.uniforms.tFrost.value = frostTex;
    this.pass.uniforms.tFracture.value = fractureTex;
    this.composer.addPass(this.pass);
  }

  setSize(width: number, height: number, dpr: number): void {
    if (this.disposed) return;
    this.composer.setPixelRatio(Math.min(dpr, 2));
    this.composer.setSize(Math.max(1, width), Math.max(1, height));
  }

  updateUniforms(params: {
    timeSec: number;
    frostProgress: number;
    whiteoutOpacity: number;
    crackProgress: number;
    crackPrecursor: number;
    motionBlurAmount: number;
    grainIntensity: number;
    focusProtect: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }): void {
    const u = this.pass.uniforms;
    u.uTime.value = params.timeSec;
    u.uFrostProgress.value = params.frostProgress;
    u.uWhiteout.value = params.whiteoutOpacity;
    u.uCrackProgress.value = params.crackProgress;
    u.uCrackPrecursor.value = params.crackPrecursor;
    u.uMotionBlur.value = params.motionBlurAmount;
    u.uGrainIntensity.value = params.grainIntensity;
    u.uFocusProtect.value = params.focusProtect;
    (u.uFocusBox.value as THREE.Vector4).set(
      params.minX,
      params.minY,
      params.maxX,
      params.maxY
    );
  }

  render(): void {
    if (!this.disposed) {
      this.composer.render();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pass.dispose();
    this.composer.dispose();
  }
}
