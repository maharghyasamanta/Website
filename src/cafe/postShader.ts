/**
 * Single-pass optical camera finish for "Midnight Café" (GPU path).
 * - Linear color pipeline up to OutputPass (one ACESFilmic tone map, one SRGB transfer)
 * - Depth-of-field following distance from ONE focus plane centered on the Sparkling Coffee can
 * - Slight optical edge barrel distortion & chromatic fringing outside the protected can label
 * - Cohesive espresso-teal-amber grade + matched blacks + soft vignette + fine grain LAST
 * - Strictly preserves center Sparkling Coffee can label sharpness (`uLabelBox`)
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const CAFE_OPTICAL_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uFocusDist: { value: 7.5 },
    uCameraNear: { value: 0.1 },
    uCameraFar: { value: 100.0 },
    uDofStrength: { value: 0.45 },
    uWarmLampLight: { value: 1.0 },
    uCoolRimLight: { value: 1.0 },
    uNeonCupLight: { value: 1.0 },
    uLabelBox: { value: new THREE.Vector4(0.41, 0.28, 0.59, 0.72) },
    uLabelProtect: { value: 1.0 },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>

    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform float uTime;
    uniform float uFocusDist;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uDofStrength;
    uniform float uWarmLampLight;
    uniform float uCoolRimLight;
    uniform float uNeonCupLight;
    uniform vec4 uLabelBox;
    uniform float uLabelProtect;
    uniform vec2 uTexelSize;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float labelMask(vec2 uv) {
      if (uLabelProtect <= 0.01) return 0.0;
      float feather = 0.042;
      float mx = smoothstep(uLabelBox.x - feather, uLabelBox.x, uv.x) *
                 (1.0 - smoothstep(uLabelBox.z, uLabelBox.z + feather, uv.x));
      float my = smoothstep(uLabelBox.y - feather, uLabelBox.y, uv.y) *
                 (1.0 - smoothstep(uLabelBox.w, uLabelBox.w + feather, uv.y));
      return clamp(mx * my * uLabelProtect, 0.0, 1.0);
    }

    float readLinearDepthDist(vec2 uv) {
      float fragCoordZ = texture2D(tDepth, uv).x;
      float viewZ = perspectiveDepthToViewZ(fragCoordZ, uCameraNear, uCameraFar);
      return -viewZ;
    }

    void main() {
      vec2 center = vUv - 0.5;
      float r2 = dot(center, center);
      float sharpLabel = labelMask(vUv);
      float outerWeight = 1.0 - sharpLabel;

      // Slight barrel lens curvature near outer edges (zero distortion over can label)
      vec2 lensUv = 0.5 + center * (1.0 + 0.016 * r2 * outerWeight);
      vec2 safeUv = clamp(lensUv, vec2(0.001), vec2(0.999));

      // Subtle lateral chromatic fringing near outer frame edges only
      vec2 caVec = center * (0.0024 * r2 * outerWeight);
      float colR = texture2D(tDiffuse, clamp(safeUv + caVec, 0.001, 0.999)).r;
      float colG = texture2D(tDiffuse, safeUv).g;
      float colB = texture2D(tDiffuse, clamp(safeUv - caVec, 0.001, 0.999)).b;
      vec3 col = vec3(colR, colG, colB);

      // Single focus-plane DOF based on optical distance from the can focus plane
      float pixelDist = readLinearDepthDist(safeUv);
      float depthDelta = abs(pixelDist - uFocusDist) / max(1.0, uFocusDist);
      float cocDepth = smoothstep(0.08, 0.65, depthDelta);
      float cocRadial = smoothstep(0.08, 0.38, r2) * 0.45;
      float coc = clamp(max(cocDepth, cocRadial) * uDofStrength * outerWeight, 0.0, 1.0);

      if (coc > 0.015) {
        vec2 o1 = uTexelSize * (1.8 + coc * 3.8);
        vec2 o2 = o1 * 1.85;
        vec3 s0 = texture2D(tDiffuse, clamp(safeUv + vec2(o1.x, 0.0), 0.001, 0.999)).rgb;
        vec3 s1 = texture2D(tDiffuse, clamp(safeUv - vec2(o1.x, 0.0), 0.001, 0.999)).rgb;
        vec3 s2 = texture2D(tDiffuse, clamp(safeUv + vec2(0.0, o1.y), 0.001, 0.999)).rgb;
        vec3 s3 = texture2D(tDiffuse, clamp(safeUv - vec2(0.0, o1.y), 0.001, 0.999)).rgb;
        vec3 s4 = texture2D(tDiffuse, clamp(safeUv + vec2(o2.x, o2.y), 0.001, 0.999)).rgb;
        vec3 s5 = texture2D(tDiffuse, clamp(safeUv + vec2(-o2.x, o2.y), 0.001, 0.999)).rgb;
        vec3 s6 = texture2D(tDiffuse, clamp(safeUv + vec2(o2.x, -o2.y), 0.001, 0.999)).rgb;
        vec3 s7 = texture2D(tDiffuse, clamp(safeUv + vec2(-o2.x, -o2.y), 0.001, 0.999)).rgb;
        vec3 dofAvg = (s0 + s1 + s2 + s3) * 0.14 + (s4 + s5 + s6 + s7) * 0.11;
        col = mix(col, dofAvg, coc * 0.62);
      }

      // Linear cohesive Midnight Café colour grade: espresso shadows, teal night balance, warm amber highlights
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.95, 0.98, 1.04);
      vec3 highlightTint = mix(vec3(1.02, 0.99, 0.96), vec3(1.05, 0.98, 0.91), uWarmLampLight);
      col *= mix(shadowTint, highlightTint, smoothstep(0.04, 0.55, luma));

      // Keep focal point (the can) contrasty and punchy while softening distant glare subtly
      float centerFocusBoost = mix(1.0, 1.05, sharpLabel);
      col *= centerFocusBoost;

      // Natural optical vignette
      float vig = 1.0 - smoothstep(0.22, 0.80, r2) * 0.28 * outerWeight;
      col *= vig;

      // Matched linear black floor + fine organic film grain LAST (zero grain on protected label)
      col = max(col, vec3(0.0025, 0.0022, 0.0032));
      float grain = (hash12(gl_FragCoord.xy + fract(uTime * 19.7) * 100.0) - 0.5) * 0.014;
      col += grain * outerWeight * (0.35 + 0.65 * smoothstep(0.0, 0.25, luma));

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

export class CafePostComposer {
  private readonly composer: EffectComposer;
  private readonly gradePass: ShaderPass;
  private readonly outputPass: OutputPass;
  private readonly depthTexture: THREE.DepthTexture;
  private readonly renderTarget1: THREE.WebGLRenderTarget;
  private readonly renderTarget2: THREE.WebGLRenderTarget;
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const size = renderer.getSize(new THREE.Vector2());
    const dpr = Math.min(renderer.getPixelRatio(), 2);
    const pw = Math.max(2, Math.round(size.width * dpr));
    const ph = Math.max(2, Math.round(size.height * dpr));

    this.depthTexture = new THREE.DepthTexture(pw, ph, THREE.UnsignedIntType);
    this.depthTexture.minFilter = THREE.NearestFilter;
    this.depthTexture.magFilter = THREE.NearestFilter;

    // rt1 has no depth attachment (write destination for fullscreen gradePass)
    this.renderTarget1 = new THREE.WebGLRenderTarget(pw, ph, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this.renderTarget1.texture.name = 'CafeComposer.rt1';

    // rt2 owns the scene DepthTexture written by RenderPass
    this.renderTarget2 = new THREE.WebGLRenderTarget(pw, ph, {
      type: THREE.HalfFloatType,
      depthBuffer: true,
      depthTexture: this.depthTexture,
    });
    this.renderTarget2.texture.name = 'CafeComposer.rt2';

    this.composer = new EffectComposer(renderer, this.renderTarget1);
    this.composer.renderTarget2.dispose();
    this.composer.renderTarget2 = this.renderTarget2;
    this.composer.readBuffer = this.renderTarget2;
    this.composer.writeBuffer = this.renderTarget1;
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(size.width, size.height);

    this.composer.addPass(new RenderPass(scene, camera));
    this.gradePass = new ShaderPass(CAFE_OPTICAL_GRADE_SHADER);
    this.gradePass.uniforms.tDepth.value = this.depthTexture;
    (this.gradePass.uniforms.uTexelSize.value as THREE.Vector2).set(1 / pw, 1 / ph);
    this.composer.addPass(this.gradePass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  setSize(width: number, height: number, dpr: number): void {
    if (this.disposed) return;
    const safeDpr = Math.min(dpr, 2);
    const pw = Math.max(2, Math.round(width * safeDpr));
    const ph = Math.max(2, Math.round(height * safeDpr));
    this.composer.setPixelRatio(safeDpr);
    this.composer.setSize(Math.max(1, width), Math.max(1, height));
    (this.gradePass.uniforms.uTexelSize.value as THREE.Vector2).set(1 / pw, 1 / ph);
  }

  updateUniforms(params: {
    timeSec: number;
    focusDist: number;
    cameraNear: number;
    cameraFar: number;
    dofStrength: number;
    warmLampLight: number;
    coolRimLight: number;
    neonCupLight: number;
    labelProtect: number;
    labelMinX: number;
    labelMinY: number;
    labelMaxX: number;
    labelMaxY: number;
  }): void {
    const u = this.gradePass.uniforms;
    u.uTime.value = params.timeSec;
    u.uFocusDist.value = Math.max(1.5, params.focusDist);
    u.uCameraNear.value = params.cameraNear;
    u.uCameraFar.value = params.cameraFar;
    u.uDofStrength.value = params.dofStrength;
    u.uWarmLampLight.value = params.warmLampLight;
    u.uCoolRimLight.value = params.coolRimLight;
    u.uNeonCupLight.value = params.neonCupLight;
    u.uLabelProtect.value = params.labelProtect;
    (u.uLabelBox.value as THREE.Vector4).set(
      params.labelMinX,
      params.labelMinY,
      params.labelMaxX,
      params.labelMaxY
    );
  }

  render(): void {
    if (!this.disposed) {
      // Ensure RenderPass writes scene+depth into renderTarget2, and gradePass writes to depth-free renderTarget1
      this.composer.readBuffer = this.renderTarget2;
      this.composer.writeBuffer = this.renderTarget1;
      this.composer.render();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.gradePass.dispose();
    this.outputPass.dispose();
    this.depthTexture.dispose();
    this.renderTarget1.dispose();
    this.renderTarget2.dispose();
    this.composer.dispose();
  }
}
