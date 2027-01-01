/**
 * Half-resolution mip-LOD frost refraction pass (GLSL ES 3.00) for the Campa Cola
 * "Glacial Shatter" FREEZE LOOK rebuild.
 *
 * Strictly follows the FREEZE LOOK technique:
 * 1. Scene rendered into a half-resolution WebGLRenderTarget with `generateMipmaps = true`
 *    and trilinear filtering (`LinearMipmapLinearFilter` / `LinearFilter`).
 * 2. Blur comes EXCLUSIVELY from `textureLod(tScene, uv + refractOffset, lod)` where
 *    `lod = frostDensity * 5.0`. ZERO multi-tap 2D blur loops.
 * 3. Two seamless tileable maps (macro hammered-glass relief + micro crystalline grain)
 *    plus a tileable spherical-cap bead/nodule map (gated off at stepDown >= 2).
 * 4. Organic domain-warped density field growing from edges & bottom (no circle/rect edge).
 * 5. Stage 1 (0.4–1.2 s): fine grain + beads + sparse twinkle sparkle (Ref B).
 * 6. Stage 2 (1.2–2.0 s): softly rippled relief, heavy mip-LOD blur, teal-blue absorption
 *    (clear -> #8fd0e6 -> #1f5f74, darker near bottom center), warm blurry glow (Ref A).
 * 7. Strictly ZERO fissures/cracks/line strokes before impact (t < 2.0 s).
 * 8. Half-res target is disposed after the intro / once ice falls away.
 */
import * as THREE from 'three';

export const GLACIAL_FROST_VERT_GLSL = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const GLACIAL_FROST_FRAG_GLSL = /* glsl */ `
precision highp float;
precision highp sampler2D;

uniform sampler2D tScene;
uniform sampler2D tMacroRelief;
uniform sampler2D tMicroGrain;
uniform sampler2D tBeads;
uniform sampler2D tFracture;

uniform vec2 uResolution;
uniform float uAspect;
uniform float uTime;
uniform vec2 uCamDrift;

uniform float uFrostProgress;
uniform float uGrainWeight;
uniform float uReliefWeight;
uniform float uClearWindowStrength;
uniform float uWarmGlowAmount;
uniform float uCrackProgress;
uniform float uCrackPrecursor;
uniform float uStepDown;
uniform float uExposure;

in vec2 vUv;
out vec4 fragColor;

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 linearToSrgb(vec3 lin) {
  vec3 lo = lin * 12.92;
  vec3 hi = 1.055 * pow(max(lin, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), lin));
}

// Lightweight periodic analytic warp for organic density growth (zero sharp circle/rect border)
float organicWarp(vec2 uv) {
  float w1 = sin(uv.x * 5.2 + uv.y * 2.1 + 0.4) * cos(uv.y * 4.7 - uv.x * 1.9);
  float w2 = sin(uv.x * 11.3 - uv.y * 7.4 + 1.8) * 0.5;
  return (w1 * 0.65 + w2 * 0.35) * 0.5 + 0.5;
}

void main() {
  vec2 uv = vUv;
  vec2 center = uv - vec2(0.5, 0.5);
  float edgeTop = 1.0 - uv.y;
  float edgeBottom = uv.y;
  float edgeSide = min(uv.x, 1.0 - uv.x);

  // Tile coordinates preserving aspect ratio so relief ripples & fine grain stay natural
  vec2 macroUv = vec2(uv.x * uAspect, uv.y) * 2.15;
  vec2 microUv = vec2(uv.x * uAspect, uv.y) * 4.85;
  vec2 beadUv = vec2(uv.x * uAspect, uv.y) * 3.10;

  vec4 macroTex = texture(tMacroRelief, macroUv);
  vec3 macroN = macroTex.rgb * 2.0 - 1.0;
  float macroH = macroTex.a;

  vec4 microTex = texture(tMicroGrain, microUv);
  vec3 microN = microTex.rgb * 2.0 - 1.0;
  float microH = microTex.a;

  // Beads / droplets gated off at stepDown >= 2
  bool enableBeads = uStepDown < 1.5;
  bool enableDispersion = uStepDown < 1.5;
  bool enableSparkle = uStepDown < 2.5;

  float beadDensityZone = smoothstep(0.95, 0.05, uv.y) * 0.8 + 0.25;
  vec4 beadTex = enableBeads ? texture(tBeads, beadUv) : vec4(0.5, 0.5, 1.0, 0.0);
  vec3 beadN = enableBeads ? (beadTex.rgb * 2.0 - 1.0) : vec3(0.0, 0.0, 1.0);
  float beadMask = enableBeads ? smoothstep(0.18, 0.82, beadTex.a * beadDensityZone) : 0.0;

  // Organic frost density field D(x, t) advancing from bottom & all outer edges
  float warp = organicWarp(uv + macroN.xy * 0.06);
  float bottomWeight = smoothstep(0.0, 0.92, 1.0 - edgeBottom * 0.85);
  float sideWeight = smoothstep(0.0, 0.68, 1.0 - edgeSide * 1.65);
  float topWeight = smoothstep(0.0, 0.62, 1.0 - edgeTop * 1.78);
  float perimeterSeed = max(max(bottomWeight * 1.12, sideWeight * 0.98), topWeight * 0.78);
  float fieldVal = clamp(perimeterSeed * 0.72 + macroH * 0.20 + warp * 0.16, 0.0, 1.0);

  // Advance inward smoothly as uFrostProgress rises from 0 -> 1
  float front = uFrostProgress * 1.52;
  float edgeDensity = smoothstep(1.0 - front, 1.24 - front, fieldVal);
  // Subtle full-film baseline during Stage 2 thickening so whole glass becomes frosted
  float fullFilm = uReliefWeight * (0.76 + 0.24 * macroH);
  float D = clamp(max(edgeDensity * smoothstep(0.0, 0.06, uFrostProgress), fullFilm), 0.0, 1.0);

  // Soft clear-ish window around the can until ~1.6 s (NO hard circle/rectangle border)
  vec2 canOffset = vec2(center.x * uAspect * 1.45, center.y * 0.95);
  float canDist = length(canOffset) + (warp - 0.5) * 0.22;
  float clearHole = (1.0 - smoothstep(0.08, 0.65, canDist)) * uClearWindowStrength;
  D = clamp(D * (1.0 - clearHole * 0.85), 0.0, 1.0);

  // Post-impact shatter opening (STRICTLY inactive for t < 2.0 s)
  float fissureGlow = 0.0;
  float fissureCore = 0.0;
  if (uCrackProgress > 0.001 || uCrackPrecursor > 0.001) {
    vec2 fracUv = clamp(uv + macroN.xy * 0.025, vec2(0.002), vec2(0.998));
    vec3 fracData = texture(tFracture, fracUv).rgb;
    float seam = fracData.r;
    float cellRelease = fracData.g;
    float cellOpen = smoothstep(cellRelease - 0.08, cellRelease + 0.08, uCrackProgress * 1.22);
    D *= (1.0 - cellOpen);

    // Subtle white-blue scattering fissures racing outward from center at 2.0 s
    float frontBand = exp(-pow((cellRelease - uCrackProgress * 1.08) * 5.2, 2.0));
    float precursorBand = smoothstep(0.65, 0.0, length(center)) * uCrackPrecursor;
    float seamStrength = seam * clamp(precursorBand * 1.1 + frontBand * (1.0 - cellOpen * 0.72), 0.0, 1.0);
    fissureGlow = seamStrength;
    fissureCore = pow(seam, 2.6) * seamStrength;
  }

  // Blend macro hammered-glass normal (Ref A) with micro grain & beads (Ref B)
  float microInfluence = uGrainWeight * (0.45 + 0.55 * (1.0 - uReliefWeight * 0.45));
  float macroInfluence = 0.30 + uReliefWeight * 0.95;
  vec3 combinedN = normalize(vec3(
    macroN.xy * macroInfluence + microN.xy * microInfluence * 0.75 + beadN.xy * beadMask * 0.92,
    1.0
  ));

  // Refraction offset + optional R/B chromatic dispersion (up to 1.5 px)
  float refractAmt = 0.036 * D * (0.35 + 0.65 * uReliefWeight);
  vec2 refractOffset = combinedN.xy * refractAmt;
  vec2 safeUv = clamp(uv + refractOffset, vec2(0.002), vec2(0.998));

  // Mip-LOD blur ONLY — ZERO multi-tap 2D blur loops!
  float lod = D * 5.0;
  vec3 sceneCol;
  if (enableDispersion && D > 0.05) {
    float maxDisp = 1.5 / max(1.0, uResolution.x);
    vec2 dispVec = combinedN.xy * (maxDisp * clamp(uReliefWeight * 1.15, 0.0, 1.0) * D);
    float rC = textureLod(tScene, clamp(safeUv + dispVec, vec2(0.002), vec2(0.998)), lod).r;
    float gC = textureLod(tScene, safeUv, lod).g;
    float bC = textureLod(tScene, clamp(safeUv - dispVec, vec2(0.002), vec2(0.998)), lod).b;
    sceneCol = vec3(rC, gC, bC);
  } else {
    sceneCol = textureLod(tScene, safeUv, lod).rgb;
  }

  // Reference A: warm blurry forward-scatter practical glow from high-LOD bright region (1 tap)
  vec3 hiLodCol = textureLod(tScene, clamp(uv + refractOffset * 0.35, vec2(0.002), vec2(0.998)), 5.0).rgb;
  float hiLuma = dot(hiLodCol, vec3(0.2126, 0.7152, 0.0722));
  float brightMask = smoothstep(0.20, 0.78, hiLuma);
  // Soft upper-left practical bias matching Reference A light placement
  float upperLeft = smoothstep(1.05, 0.12, length((uv - vec2(0.28, 0.74)) * vec2(uAspect * 0.85, 1.0)));
  vec3 warmScatter = vec3(1.0, 0.875, 0.749); // #ffdfbf
  vec3 glowAdd = warmScatter * (brightMask * 0.65 + upperLeft * 0.38) * D * uWarmGlowAmount * 0.62;

  // Stage 1 (Ref B) cool grey-blue crystalline grain tint vs Stage 2 (Ref A) teal-blue ice absorption
  vec3 grainTint = vec3(0.49, 0.62, 0.71); // grey-blue in linear-ish space
  vec3 thinTeal = vec3(0.27, 0.63, 0.79);  // #8fd0e6 (linearized feel)
  vec3 thickTeal = vec3(0.015, 0.11, 0.175); // #1f5f74
  vec3 deepBottom = vec3(0.004, 0.018, 0.032); // #0b222e

  // Beer-Lambert-inspired thickness darkening denser near bottom-center (Ref A/B)
  float bottomCenterMass =
    smoothstep(0.82, 0.02, uv.y) * smoothstep(0.76, 0.08, abs(uv.x - 0.5));
  float opticalDepth = clamp(D * (0.50 + 0.55 * macroH + bottomCenterMass * 0.72), 0.0, 1.65);
  vec3 transmittance = exp(-opticalDepth * mix(vec3(0.38, 0.16, 0.12), vec3(1.55, 0.66, 0.48), uReliefWeight));

  // Blend refracted blurred scene with subtle scattering floor so Ref B reads frosty grey-blue
  vec3 frostBase = mix(grainTint, mix(thinTeal, thickTeal, smoothstep(0.18, 0.95, D)), uReliefWeight);
  frostBase = mix(frostBase, deepBottom, bottomCenterMass * (0.36 + 0.44 * uReliefWeight) * D);

  // Preserve the can as a blurred dark-indigo silhouette with soft red smear behind thick ice
  vec3 absorbed = sceneCol * mix(vec3(1.0), transmittance, D * (0.42 + 0.48 * uReliefWeight));
  float scatterFill = D * mix(0.34 * uGrainWeight, 0.46 * uReliefWeight, uReliefWeight);
  // Extra cool micro-grain texture visibility during Stage 1 (Ref B)
  float grainContrast = (microH - 0.38) * 0.34 * (uGrainWeight + 0.25 * uReliefWeight) * D;
  vec3 col = mix(absorbed, frostBase * (0.68 + 0.58 * hiLuma), scatterFill) + glowAdd;
  col += vec3(0.16, 0.24, 0.30) * grainContrast;

  // Tactile hammered-glass oblique diffuse + specular relief shading (Ref A)
  vec3 lightDir = normalize(vec3(-0.55, 0.62, 0.56));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(lightDir + viewDir);
  vec3 reliefN = normalize(vec3(macroN.xy * 1.35 + microN.xy * (0.42 + 0.35 * uGrainWeight), 1.0));
  float reliefShade = (dot(reliefN, lightDir) - 0.56) * D * (0.28 + 0.42 * uReliefWeight);
  col *= (1.0 + clamp(reliefShade, -0.35, 0.38));
  float macroSpec = pow(max(0.0, dot(reliefN, halfVec)), 22.0);
  col += vec3(0.84, 0.94, 1.0) * macroSpec * D * (0.14 + 0.26 * uReliefWeight);

  // Bead / droplet specular highlights (Ref B, gated off at stepDown >= 2)
  if (enableBeads && beadMask > 0.02) {
    float beadSpec = pow(max(0.0, dot(normalize(vec3(beadN.xy, beadN.z)), halfVec)), 40.0);
    float beadRim = pow(1.0 - max(0.0, beadN.z), 2.0);
    col += (vec3(0.92, 0.97, 1.0) * beadSpec * 0.95 + thinTeal * beadRim * 0.16) * beadMask * D;
  }

  // Sparse crisp micro-glint sparkle (<= ~1.8% pixels) twinkling via slow camera push-in drift
  if (enableSparkle && D > 0.10) {
    vec3 driftHalf = normalize(lightDir + normalize(vec3(uCamDrift * 2.4, 1.0)));
    float glintAlign = dot(normalize(vec3(microN.xy * 1.4, 1.0)), driftHalf);
    float glintMask = smoothstep(0.9915, 0.9985, glintAlign);
    // Modulate by high-frequency micro grain peak so glints remain isolated crisp specks
    float spark = glintMask * smoothstep(0.62, 0.92, microH) * D * (0.45 + 0.55 * uGrainWeight);
    col += vec3(0.95, 0.98, 1.0) * spark * 1.15;
  }

  // Post-impact scattering fissures (t >= 2.0 s ONLY): delicate white-blue scattering + faint core
  if (fissureGlow > 0.002) {
    vec3 iceScatter = vec3(0.78, 0.92, 1.0);
    vec3 deepCore = vec3(0.14, 0.30, 0.42);
    col = mix(col, deepCore, fissureCore * 0.22);
    col += iceScatter * fissureGlow * 0.62;
  }

  // Apply exposure + ACES filmic tone map + sRGB encode
  vec3 mapped = linearToSrgb(acesToneMap(col * uExposure));
  fragColor = vec4(mapped, 1.0);
}
`;

export interface GlacialFrostUniformParams {
  timeSec: number;
  aspect: number;
  width: number;
  height: number;
  camDriftX: number;
  camDriftY: number;
  frostProgress: number;
  grainWeight: number;
  reliefWeight: number;
  clearWindowStrength: number;
  warmGlowAmount: number;
  crackProgress: number;
  crackPrecursor: number;
  stepDownLevel: number;
  exposure: number;
}

export class GlacialPostComposer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;
  private readonly quadScene: THREE.Scene;
  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly quadGeo: THREE.BufferGeometry;
  private readonly material: THREE.RawShaderMaterial;
  private readonly quadMesh: THREE.Mesh;

  private freezeTarget: THREE.WebGLRenderTarget | null = null;
  private viewW = 640;
  private viewH = 360;
  private dpr = 1;
  private disposed = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    macroReliefTex: THREE.Texture,
    microGrainTex: THREE.Texture,
    beadReliefTex: THREE.Texture,
    fractureTex: THREE.Texture
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // Fullscreen triangle (zero diagonal seam, 1 draw call)
    this.quadGeo = new THREE.BufferGeometry();
    this.quadGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]),
        3
      )
    );
    this.quadGeo.setAttribute(
      'uv',
      new THREE.BufferAttribute(
        new Float32Array([0, 0, 2, 0, 0, 2]),
        2
      )
    );

    this.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null as THREE.Texture | null },
        tMacroRelief: { value: macroReliefTex },
        tMicroGrain: { value: microGrainTex },
        tBeads: { value: beadReliefTex },
        tFracture: { value: fractureTex },
        uResolution: { value: new THREE.Vector2(640, 360) },
        uAspect: { value: 16 / 9 },
        uTime: { value: 0 },
        uCamDrift: { value: new THREE.Vector2(0, 0) },
        uFrostProgress: { value: 0 },
        uGrainWeight: { value: 0 },
        uReliefWeight: { value: 0 },
        uClearWindowStrength: { value: 1 },
        uWarmGlowAmount: { value: 0 },
        uCrackProgress: { value: 0 },
        uCrackPrecursor: { value: 0 },
        uStepDown: { value: 0 },
        uExposure: { value: renderer.toneMappingExposure || 1.0 },
      },
      vertexShader: GLACIAL_FROST_VERT_GLSL,
      fragmentShader: GLACIAL_FROST_FRAG_GLSL,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.material);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);
  }

  private ensureFreezeTarget(): THREE.WebGLRenderTarget {
    const rw = Math.max(2, Math.floor((this.viewW * this.dpr) * 0.5));
    const rh = Math.max(2, Math.floor((this.viewH * this.dpr) * 0.5));
    if (
      this.freezeTarget &&
      this.freezeTarget.width === rw &&
      this.freezeTarget.height === rh
    ) {
      return this.freezeTarget;
    }
    this.freezeTarget?.dispose();
    this.freezeTarget = new THREE.WebGLRenderTarget(rw, rh, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.freezeTarget.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.freezeTarget.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.material.uniforms.tScene.value = this.freezeTarget.texture;
    return this.freezeTarget;
  }

  /** Dispose the half-res mipmapped render target once ice falls away. */
  releaseFreezeTarget(): void {
    if (this.freezeTarget) {
      this.freezeTarget.dispose();
      this.freezeTarget = null;
      this.material.uniforms.tScene.value = null;
    }
  }

  hasActiveTarget(): boolean {
    return this.freezeTarget !== null;
  }

  setSize(width: number, height: number, dpr: number): void {
    if (this.disposed) return;
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    this.dpr = Math.min(dpr || 1, 2);
    this.material.uniforms.uResolution.value.set(
      this.viewW * this.dpr,
      this.viewH * this.dpr
    );
    this.material.uniforms.uAspect.value = this.viewW / this.viewH;
    if (this.freezeTarget) {
      this.ensureFreezeTarget();
    }
  }

  updateUniforms(params: GlacialFrostUniformParams): void {
    const u = this.material.uniforms;
    u.uTime.value = params.timeSec;
    u.uAspect.value = params.aspect;
    u.uResolution.value.set(
      Math.max(1, params.width * this.dpr),
      Math.max(1, params.height * this.dpr)
    );
    (u.uCamDrift.value as THREE.Vector2).set(params.camDriftX, params.camDriftY);
    u.uFrostProgress.value = params.frostProgress;
    u.uGrainWeight.value = params.grainWeight;
    u.uReliefWeight.value = params.reliefWeight;
    u.uClearWindowStrength.value = params.clearWindowStrength;
    u.uWarmGlowAmount.value = params.warmGlowAmount;
    u.uCrackProgress.value = params.crackProgress;
    u.uCrackPrecursor.value = params.crackPrecursor;
    u.uStepDown.value = params.stepDownLevel;
    u.uExposure.value = params.exposure;
  }

  /**
   * Renders scene through the half-res mip-LOD frost pass when frost/shatter is active.
   * Returns false when inactive (caller renders directly to screen at full native res).
   */
  render(active: boolean): boolean {
    if (this.disposed) return false;
    if (!active) {
      this.releaseFreezeTarget();
      return false;
    }

    const target = this.ensureFreezeTarget();
    const prevTarget = this.renderer.getRenderTarget();
    const prevToneMapping = this.renderer.toneMapping;

    // Render linear scene into half-res mipmapped RT (post shader applies ACES + sRGB once)
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setRenderTarget(target);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // Composite fullscreen frost refraction directly to screen using textureLod
    this.renderer.setRenderTarget(prevTarget);
    this.renderer.toneMapping = prevToneMapping;
    this.renderer.render(this.quadScene, this.quadCamera);
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.releaseFreezeTarget();
    this.quadGeo.dispose();
    this.material.dispose();
  }
}
