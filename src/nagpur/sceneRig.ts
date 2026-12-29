/**
 * Three.js scene rig for the "Nagpur Sunrise" Holo Skin.
 * Lazy-loaded inside src/nagpur/NagpurController.ts so the landing route stays lean.
 */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  NAGPUR_CAN_BOTTOM_Y_SCENE,
  NAGPUR_CAN_RADIUS_M,
  NAGPUR_CRATE_TOP_Y_M,
  NAGPUR_UNITS_PER_METER,
  nagpurCanYMToSceneY,
  nagpurMetersToScene,
  type NagpurTierSpec,
} from './config';
import type { NagpurSimulation, NagpurTimelineSnapshot } from './simulation';
import {
  createCitrusLeafMaps,
  createContactShadowMap,
  createOrangePeelMaps,
  createOrangeSliceMaps,
  createSoftGlowSprite,
  createWoodenCrateMaps,
  type CitrusLeafTextureSet,
  type OrangePeelTextureSet,
  type OrangeSliceTextureSet,
  type WoodenCrateTextureSet,
} from './textures';

export interface NagpurSceneRigOptions {
  spec: NagpurTierSpec;
  isSoftwareGl: boolean;
  dpr: number;
  width: number;
  height: number;
  wordmarkTexture?: THREE.Texture | null;
}

const SKY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSunHeight;
  uniform float uCoolBlue;
  uniform float uRose;
  uniform float uIndigo;
  uniform float uAlpha;
  uniform vec2 uSunOffset;
  varying vec2 vUv;

  float hash1(float x) {
    return fract(sin(x * 127.1) * 43758.5453123);
  }

  float orchardTreeLine(float x) {
    float h = 0.0;
    h += sin(x * 11.0 + 0.4) * 0.032;
    h += sin(x * 23.0 + 1.9) * 0.022;
    h += sin(x * 41.0 + 3.2) * 0.012;
    // Soft canopy domes representing Nagpur orange groves
    float canopy = abs(sin(x * 7.2 + 0.6));
    h += pow(canopy, 0.55) * 0.068;
    return 0.25 + h;
  }

  void main() {
    vec2 uv = vUv;
    float y = uv.y;

    // Golden-hour base gradient (cream horizon -> amber gold -> warm olive dusk)
    vec3 goldLow = vec3(0.99, 0.87, 0.62);
    vec3 goldMid = vec3(0.94, 0.56, 0.14);
    vec3 goldTop = vec3(0.18, 0.22, 0.19);
    vec3 skyGold = mix(goldLow, goldMid, smoothstep(0.18, 0.55, y));
    skyGold = mix(skyGold, goldTop, smoothstep(0.52, 0.98, y));

    // Cool blue pre-dawn palette (intro 0.0–1.0 s)
    vec3 blueLow = vec3(0.19, 0.28, 0.46);
    vec3 blueMid = vec3(0.10, 0.16, 0.30);
    vec3 blueTop = vec3(0.04, 0.07, 0.16);
    vec3 skyBlue = mix(blueLow, blueMid, smoothstep(0.15, 0.55, y));
    skyBlue = mix(skyBlue, blueTop, smoothstep(0.52, 0.98, y));

    // Dusk indigo palette (outro 0.0–4.0 s)
    vec3 indLow = vec3(0.24, 0.17, 0.32);
    vec3 indMid = vec3(0.11, 0.12, 0.26);
    vec3 indTop = vec3(0.05, 0.06, 0.15);
    vec3 skyInd = mix(indLow, indMid, smoothstep(0.18, 0.56, y));
    skyInd = mix(skyInd, indTop, smoothstep(0.54, 0.98, y));

    vec3 col = mix(skyGold, skyBlue, clamp(uCoolBlue, 0.0, 1.0));
    col = mix(col, skyInd, clamp(uIndigo, 0.0, 1.0));

    // Soft rose horizon band during sunrise & sunset transitions
    vec3 roseCol = vec3(0.84, 0.42, 0.41);
    float roseBand = exp(-pow((y - 0.34) / 0.19, 2.0));
    col = mix(col, roseCol, clamp(uRose * roseBand * 0.72, 0.0, 0.65));

    // Soft blurred sun glow (no hard-edged ray stripes)
    vec2 sunPos = vec2(0.5 + uSunOffset.x * 0.08, 0.24 + uSunHeight * 0.30 + uSunOffset.y * 0.04);
    vec2 d = (uv - sunPos) * vec2(1.45, 1.0);
    float dist = length(d);
    float sunDisc = smoothstep(0.11, 0.025, dist);
    float sunHalo = exp(-dist * 3.1);
    float sunVeil = exp(-dist * 1.45);
    vec3 sunCoreColor = mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.95, 0.78), clamp(uSunHeight, 0.0, 1.0));
    float sunVis = (1.0 - uCoolBlue * 0.72) * (1.0 - uIndigo * 0.45);
    col += sunCoreColor * sunDisc * 0.58 * sunVis;
    col += vec3(0.98, 0.68, 0.26) * sunHalo * 0.42 * sunVis;
    col += vec3(0.96, 0.55, 0.22) * sunVeil * 0.16 * sunVis;

    // Distant blurred Nagpur orchard silhouette (two soft parallax planes)
    float backTree = orchardTreeLine(uv.x + 0.14 + uSunOffset.x * 0.012);
    float backMask = 1.0 - smoothstep(backTree - 0.022, backTree + 0.045, y);
    vec3 backSilCol = mix(vec3(0.08, 0.14, 0.09), vec3(0.06, 0.09, 0.16), uCoolBlue * 0.7 + uIndigo * 0.5);
    col = mix(col, backSilCol, backMask * 0.62);

    float frontTree = orchardTreeLine(uv.x * 1.35 + 1.8 + uSunOffset.x * 0.024) - 0.055;
    float frontMask = 1.0 - smoothstep(frontTree - 0.018, frontTree + 0.028, y);
    vec3 frontSilCol = mix(vec3(0.04, 0.08, 0.05), vec3(0.03, 0.05, 0.10), uCoolBlue * 0.7 + uIndigo * 0.6);
    col = mix(col, frontSilCol, frontMask * 0.88);

    // Subtle atmospheric haze right above the orchard line
    float mist = exp(-pow((y - 0.28) / 0.11, 2.0)) * (0.20 + 0.10 * sin(uTime * 0.25));
    vec3 mistCol = mix(vec3(0.99, 0.82, 0.54), vec3(0.42, 0.36, 0.58), uIndigo);
    col += mistCol * mist * (1.0 - uCoolBlue * 0.6);

    // Subtle anti-banding dither
    float grain = (hash1(gl_FragCoord.x * 12.9898 + gl_FragCoord.y * 78.233) - 0.5) * 0.009;
    col = max(vec3(0.01), col + grain);

    gl_FragColor = vec4(col, uAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const SLICE_CAP_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SLICE_CAP_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uThicknessMap;
  uniform vec3 uSunPos;
  uniform vec3 uSunColor;
  uniform float uWarmth;
  uniform float uAlpha;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float thinness = texture2D(uThicknessMap, vUv).r;
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunPos - vWorldPos);

    // Ensure double-sided lighting (no dark silhouettes)
    float NdotL = abs(dot(N, L));
    float wrapLight = clamp((NdotL + 0.45) / 1.45, 0.0, 1.0);

    // Thickness-based backlit translucency: sun shines brightly through orange pulp!
    float backLit = pow(clamp(dot(V, -L) * 0.5 + 0.5, 0.0, 1.0), 2.4);
    float sss = thinness * (0.28 + backLit * 1.15) * (0.35 + 0.65 * uWarmth);

    // Soft ambient floor so pulp never turns black
    vec3 ambient = tex.rgb * vec3(0.42, 0.36, 0.30);
    vec3 diffuse = tex.rgb * uSunColor * wrapLight * 0.78;
    vec3 transCol = vec3(1.0, 0.64, 0.14) * sss * (0.45 + tex.rgb * 0.85);

    // Wet juicy specular sheen
    vec3 H = normalize(L + V);
    float spec = pow(max(abs(dot(N, H)), 0.0), 42.0) * 0.24 * thinness;

    vec3 color = ambient + diffuse + transCol + vec3(1.0, 0.96, 0.84) * spec;
    gl_FragColor = vec4(color, uAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class NagpurSceneRig {
  readonly root = new THREE.Group();
  private spec: NagpurTierSpec;
  private readonly isSoftwareGl: boolean;
  private dpr: number;
  private viewW: number;
  private viewH: number;

  private readonly sliceMaps: OrangeSliceTextureSet;
  private readonly peelMaps: OrangePeelTextureSet;
  private readonly crateMaps: WoodenCrateTextureSet;
  private readonly leafMaps: CitrusLeafTextureSet;
  private readonly glowTex: THREE.CanvasTexture;
  private readonly contactShadowTex: THREE.CanvasTexture;

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly skyMesh: THREE.Mesh;
  private readonly wordmarkMat: THREE.MeshBasicMaterial | null = null;
  private readonly wordmarkMesh: THREE.Mesh | null = null;

  private readonly crateGroup = new THREE.Group();
  private crateMat: THREE.MeshStandardMaterial;
  private reflector: Reflector | null = null;
  private contactShadowMat: THREE.MeshBasicMaterial;

  private readonly wholeOrangeMesh: THREE.Mesh;
  private readonly wholeOrangeMat: THREE.MeshStandardMaterial;

  private readonly sliceCapMat: THREE.ShaderMaterial;
  private readonly slicePeelMat: THREE.MeshStandardMaterial;
  private readonly slicesGroup = new THREE.Group();
  private sliceMeshes: THREE.Group[] = [];

  private blossomGroup = new THREE.Group();
  private blossomMeshes: THREE.Group[] = [];
  private blossomPetalMat: THREE.MeshPhysicalMaterial;
  private blossomStamenMat: THREE.MeshStandardMaterial;

  private leafMesh: THREE.InstancedMesh;
  private leafMat: THREE.MeshPhysicalMaterial;

  private dropletMesh: THREE.InstancedMesh;
  private dropletMat: THREE.MeshPhysicalMaterial;

  private splashMesh: THREE.InstancedMesh;
  private splashMat: THREE.MeshBasicMaterial;

  private condensationMesh: THREE.InstancedMesh;
  private condensationMat: THREE.MeshPhysicalMaterial;

  private fireflyMesh: THREE.InstancedMesh;
  private fireflyMat: THREE.MeshBasicMaterial;

  private mistPoints: THREE.Points;
  private mistMat: THREE.PointsMaterial;
  private mistBasePositions: Float32Array;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLeftLight: THREE.DirectionalLight;
  private readonly rimRightLight: THREE.DirectionalLight;
  private readonly warmFillLight: THREE.PointLight;

  private readonly _dummy = new THREE.Object3D();
  private readonly _upVec = new THREE.Vector3(0, 1, 0);
  private readonly _velDir = new THREE.Vector3();
  private readonly _color = new THREE.Color();
  private readonly _sunPos = new THREE.Vector3(0, 2.2, -5.2);
  private readonly _sunColor = new THREE.Color('#FFBA52');

  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  constructor(options: NagpurSceneRigOptions) {
    this.spec = options.spec;
    this.isSoftwareGl = options.isSoftwareGl;
    this.dpr = Math.min(options.dpr || 1, 2);
    this.viewW = Math.max(1, options.width);
    this.viewH = Math.max(1, options.height);
    this.root.name = 'NagpurSunriseRig';

    const texSize = this.spec.textureSize;
    this.sliceMaps = createOrangeSliceMaps(texSize);
    this.peelMaps = createOrangePeelMaps(Math.min(256, texSize));
    this.crateMaps = createWoodenCrateMaps(texSize);
    this.leafMaps = createCitrusLeafMaps(Math.min(256, texSize));
    this.glowTex = createSoftGlowSprite(128);
    this.contactShadowTex = createContactShadowMap(256);

    // 1. Blurred golden-hour Nagpur orchard sky dome (zero hard ray stripes)
    const skyGeo = new THREE.PlaneGeometry(34, 20);
    this.disposableGeometries.push(skyGeo);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSunHeight: { value: 1 },
        uCoolBlue: { value: 0 },
        uRose: { value: 0 },
        uIndigo: { value: 0 },
        uAlpha: { value: 1 },
        uSunOffset: { value: new THREE.Vector2(0, 0) },
      },
    });
    this.disposableMaterials.push(this.skyMat);
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyMesh.position.set(0, 0.9, -9.5);
    this.skyMesh.renderOrder = -10;
    this.root.add(this.skyMesh);

    if (options.wordmarkTexture) {
      const wmGeo = new THREE.PlaneGeometry(18, 10.5);
      this.disposableGeometries.push(wmGeo);
      this.wordmarkMat = new THREE.MeshBasicMaterial({
        map: options.wordmarkTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.05,
        color: '#FFF4DC',
      });
      this.disposableMaterials.push(this.wordmarkMat);
      this.wordmarkMesh = new THREE.Mesh(wmGeo, this.wordmarkMat);
      this.wordmarkMesh.position.set(0, 0.55, -8.8);
      this.wordmarkMesh.renderOrder = -8;
      this.root.add(this.wordmarkMesh);
    }

    // 2. Golden-hour & cool blue lighting rig with dual edge rim lights
    this.hemiLight = new THREE.HemisphereLight('#FFE6B0', '#2D2118', 0.85);
    this.sunLight = new THREE.DirectionalLight('#FFC66E', 2.4);
    this.sunLight.position.set(0.4, 2.4, -4.5);
    this.rimLeftLight = new THREE.DirectionalLight('#FFAF3A', 2.2);
    this.rimLeftLight.position.set(-4.2, 0.4, -1.8);
    this.rimRightLight = new THREE.DirectionalLight('#FFAF3A', 2.2);
    this.rimRightLight.position.set(4.2, 0.4, -1.8);
    this.warmFillLight = new THREE.PointLight('#FFF0D4', 1.65, 12);
    this.warmFillLight.position.set(-2.1, 1.45, 3.8);
    this.root.add(
      this.hemiLight,
      this.sunLight,
      this.rimLeftLight,
      this.rimRightLight,
      this.warmFillLight
    );

    // 3. Wet wooden crate top (low profile) + contact shadow + DPR-capped reflection
    const crateW = 14.5;
    const crateD = 7.4;
    const crateH = 0.28;
    const crateGeo = new THREE.BoxGeometry(crateW, crateH, crateD);
    this.disposableGeometries.push(crateGeo);
    this.crateMaps.map.repeat.set(2.4, 1.2);
    this.crateMaps.bumpMap.repeat.set(2.4, 1.2);
    this.crateMaps.roughnessMap.repeat.set(2.4, 1.2);
    this.crateMat = new THREE.MeshStandardMaterial({
      map: this.crateMaps.map,
      bumpMap: this.crateMaps.bumpMap,
      bumpScale: 0.028,
      roughnessMap: this.crateMaps.roughnessMap,
      roughness: 0.46,
      metalness: 0.08,
      transparent: true,
      opacity: 1,
    });
    this.disposableMaterials.push(this.crateMat);
    const crateMesh = new THREE.Mesh(crateGeo, this.crateMat);
    crateMesh.position.set(0, NAGPUR_CAN_BOTTOM_Y_SCENE - crateH * 0.5, 0.2);
    this.crateGroup.add(crateMesh);

    const shadowGeo = new THREE.PlaneGeometry(2.8, 2.5);
    const tightShadowGeo = new THREE.PlaneGeometry(1.38, 1.38);
    this.disposableGeometries.push(shadowGeo, tightShadowGeo);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    });
    this.disposableMaterials.push(this.contactShadowMat);
    // Softer wider directional shadow cast forward (+z) opposite the rear sun
    const shadowMesh = new THREE.Mesh(shadowGeo, this.contactShadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, NAGPUR_CAN_BOTTOM_Y_SCENE + 0.003, 0.24);
    // Tight dark contact occlusion directly beneath the can base ring
    const tightShadowMesh = new THREE.Mesh(tightShadowGeo, this.contactShadowMat);
    tightShadowMesh.rotation.x = -Math.PI / 2;
    tightShadowMesh.position.set(0, NAGPUR_CAN_BOTTOM_Y_SCENE + 0.005, 0.02);
    this.crateGroup.add(shadowMesh, tightShadowMesh);

    // Subtle DPR-capped planar reflection when hardware GPU & tier allows
    if (this.spec.enableReflection && !this.isSoftwareGl) {
      const reflGeo = new THREE.PlaneGeometry(crateW - 0.1, crateD - 0.1);
      this.disposableGeometries.push(reflGeo);
      const texW = Math.max(128, Math.min(1024, Math.round(this.viewW * this.dpr * 0.5)));
      const texH = Math.max(128, Math.min(1024, Math.round(this.viewH * this.dpr * 0.5)));
      this.reflector = new Reflector(reflGeo, {
        clipBias: 0.004,
        textureWidth: texW,
        textureHeight: texH,
        color: 0x5c402c,
      });
      this.reflector.rotation.x = -Math.PI / 2;
      this.reflector.position.set(0, NAGPUR_CAN_BOTTOM_Y_SCENE + 0.0025, 0.2);
      const rMat = this.reflector.material as THREE.Material;
      if ('transparent' in rMat) {
        (rMat as THREE.ShaderMaterial).transparent = true;
        if ((rMat as THREE.ShaderMaterial).uniforms?.opacity) {
          (rMat as THREE.ShaderMaterial).uniforms.opacity.value = 0.16;
        }
      }
      this.crateGroup.add(this.reflector);
    }
    this.root.add(this.crateGroup);

    // 4. Whole orange sphere behind the can (splits at intro 2.2 s, becomes setting sun on outro)
    const orangeGeo = new THREE.SphereGeometry(0.95, 32, 24);
    this.disposableGeometries.push(orangeGeo);
    this.wholeOrangeMat = new THREE.MeshStandardMaterial({
      map: this.peelMaps.map,
      bumpMap: this.peelMaps.bumpMap,
      bumpScale: 0.032,
      roughnessMap: this.peelMaps.roughnessMap,
      roughness: 0.62,
      metalness: 0.0,
      emissive: new THREE.Color('#E36B0D'),
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0,
    });
    this.disposableMaterials.push(this.wholeOrangeMat);
    this.wholeOrangeMesh = new THREE.Mesh(orangeGeo, this.wholeOrangeMat);
    this.wholeOrangeMesh.position.set(0, 0.55, -1.65);
    this.wholeOrangeMesh.visible = false;
    this.root.add(this.wholeOrangeMesh);

    // 5. Orange slices with thickness-based backlit pulp translucency
    this.sliceCapMat = new THREE.ShaderMaterial({
      vertexShader: SLICE_CAP_VERT,
      fragmentShader: SLICE_CAP_FRAG,
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: this.sliceMaps.map },
        uThicknessMap: { value: this.sliceMaps.thicknessMap },
        uSunPos: { value: this._sunPos },
        uSunColor: { value: this._sunColor },
        uWarmth: { value: 1 },
        uAlpha: { value: 1 },
      },
    });
    this.slicePeelMat = new THREE.MeshStandardMaterial({
      map: this.peelMaps.map,
      bumpMap: this.peelMaps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.68,
      metalness: 0,
      transparent: true,
      opacity: 1,
    });
    this.disposableMaterials.push(this.sliceCapMat, this.slicePeelMat);
    this.buildSliceMeshes(this.spec.sliceCount);
    this.root.add(this.slicesGroup);

    // 6. Orange blossoms (five waxy white petals + yellow stamens)
    this.blossomPetalMat = new THREE.MeshPhysicalMaterial({
      color: '#FFFBF2',
      emissive: '#3D2B18',
      emissiveIntensity: 0.12,
      roughness: 0.36,
      metalness: 0,
      clearcoat: 0.28,
      clearcoatRoughness: 0.25,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1,
    });
    this.blossomStamenMat = new THREE.MeshStandardMaterial({
      color: '#F6C42F',
      emissive: '#C98A12',
      emissiveIntensity: 0.35,
      roughness: 0.48,
      transparent: true,
      opacity: 1,
    });
    this.disposableMaterials.push(this.blossomPetalMat, this.blossomStamenMat);
    this.buildBlossomMeshes(this.spec.blossomCount);
    this.root.add(this.blossomGroup);

    // 7. Glossy dark citrus leaves with V-shaped central fold (instanced)
    const leafGeo = this.createFoldedCitrusLeafGeometry();
    this.disposableGeometries.push(leafGeo);
    this.leafMat = new THREE.MeshPhysicalMaterial({
      map: this.leafMaps.map,
      bumpMap: this.leafMaps.bumpMap,
      bumpScale: 0.018,
      roughness: 0.26,
      metalness: 0.04,
      clearcoat: 0.58,
      clearcoatRoughness: 0.2,
      side: THREE.DoubleSide,
      alphaTest: 0.32,
      transparent: true,
      opacity: 1,
    });
    this.disposableMaterials.push(this.leafMat);
    this.leafMesh = new THREE.InstancedMesh(leafGeo, this.leafMat, Math.max(1, this.spec.leafCount));
    this.leafMesh.count = 0;
    this.leafMesh.frustumCulled = false;
    this.root.add(this.leafMesh);

    // 8. Pooled juice droplets (volume-preserving stretch along velocity)
    const dropGeo = new THREE.SphereGeometry(1, 10, 8);
    this.disposableGeometries.push(dropGeo);
    this.dropletMat = new THREE.MeshPhysicalMaterial({
      color: '#F7931E',
      emissive: '#CC6208',
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.9,
    });
    this.disposableMaterials.push(this.dropletMat);
    this.dropletMesh = new THREE.InstancedMesh(
      dropGeo,
      this.dropletMat,
      Math.max(1, this.spec.maxDroplets)
    );
    this.dropletMesh.count = 0;
    this.dropletMesh.frustumCulled = false;
    this.root.add(this.dropletMesh);

    // 9. Pooled splash rings on wet crate top
    const splashGeo = new THREE.RingGeometry(0.68, 1.0, 20);
    splashGeo.rotateX(-Math.PI / 2);
    this.disposableGeometries.push(splashGeo);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: '#FFB44C',
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposableMaterials.push(this.splashMat);
    this.splashMesh = new THREE.InstancedMesh(
      splashGeo,
      this.splashMat,
      Math.max(1, this.spec.maxSplashes)
    );
    this.splashMesh.count = 0;
    this.splashMesh.frustumCulled = false;
    this.root.add(this.splashMesh);

    // 10. Condensation drops on the can wall (never mutates label texture!)
    const condGeo = new THREE.SphereGeometry(1, 8, 6);
    this.disposableGeometries.push(condGeo);
    this.condensationMat = new THREE.MeshPhysicalMaterial({
      color: '#FFF9EC',
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.58,
    });
    this.disposableMaterials.push(this.condensationMat);
    this.condensationMesh = new THREE.InstancedMesh(
      condGeo,
      this.condensationMat,
      Math.max(1, this.spec.condensationDrops)
    );
    this.condensationMesh.count = 0;
    this.condensationMesh.frustumCulled = false;
    this.root.add(this.condensationMesh);

    // 11. Dusk fireflies among leaves
    const ffGeo = new THREE.SphereGeometry(0.022, 8, 6);
    this.disposableGeometries.push(ffGeo);
    this.fireflyMat = new THREE.MeshBasicMaterial({
      color: '#FFE37A',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposableMaterials.push(this.fireflyMat);
    this.fireflyMesh = new THREE.InstancedMesh(
      ffGeo,
      this.fireflyMat,
      Math.max(1, this.spec.fireflyCount)
    );
    this.fireflyMesh.count = 0;
    this.fireflyMesh.frustumCulled = false;
    this.root.add(this.fireflyMesh);

    // 12. Cold mist & tap zest spray particles
    const mCount = Math.max(1, this.spec.mistParticles);
    this.mistBasePositions = new Float32Array(mCount * 3);
    const mistPos = new Float32Array(mCount * 3);
    for (let i = 0; i < mCount; i++) {
      const ang = (i / mCount) * Math.PI * 2;
      const rad = 0.72 + (i % 5) * 0.32;
      const x = Math.cos(ang) * rad;
      const y = -1.1 + ((i * 0.37) % 2.1);
      const z = Math.sin(ang) * 0.58 - 0.15;
      this.mistBasePositions[i * 3] = x;
      this.mistBasePositions[i * 3 + 1] = y;
      this.mistBasePositions[i * 3 + 2] = z;
      mistPos[i * 3] = x;
      mistPos[i * 3 + 1] = y;
      mistPos[i * 3 + 2] = z;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
    this.disposableGeometries.push(mistGeo);
    this.mistMat = new THREE.PointsMaterial({
      map: this.glowTex,
      color: '#FFF1D6',
      size: 0.72,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.disposableMaterials.push(this.mistMat);
    this.mistPoints = new THREE.Points(mistGeo, this.mistMat);
    this.root.add(this.mistPoints);
  }

  private createFoldedCitrusLeafGeometry(): THREE.BufferGeometry {
    const geo = new THREE.PlaneGeometry(0.66, 0.92, 6, 8);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      // V-shaped central midrib fold + gentle longitudinal arch
      const foldZ = Math.abs(x) * 0.24 - (y * y) * 0.16;
      pos.setZ(i, foldZ);
    }
    geo.computeVertexNormals();
    return geo;
  }

  private buildSliceMeshes(count: number): void {
    const capGeo = new THREE.CircleGeometry(1, 32);
    const bandGeo = new THREE.CylinderGeometry(1, 1, 0.22, 32, 1, true);
    bandGeo.rotateX(Math.PI / 2);
    this.disposableGeometries.push(capGeo, bandGeo);

    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      const frontCap = new THREE.Mesh(capGeo, this.sliceCapMat);
      frontCap.position.z = 0.11;
      const backCap = new THREE.Mesh(capGeo, this.sliceCapMat);
      backCap.rotation.y = Math.PI;
      backCap.position.z = -0.11;
      const rim = new THREE.Mesh(bandGeo, this.slicePeelMat);
      g.add(rim, frontCap, backCap);
      this.slicesGroup.add(g);
      this.sliceMeshes.push(g);
    }
  }

  private buildBlossomMeshes(count: number): void {
    const petalShape = new THREE.Shape();
    petalShape.moveTo(0, 0);
    petalShape.bezierCurveTo(0.09, 0.08, 0.10, 0.24, 0, 0.30);
    petalShape.bezierCurveTo(-0.10, 0.24, -0.09, 0.08, 0, 0);
    const petalGeo = new THREE.ShapeGeometry(petalShape, 8);
    // Slight wax cup curvature
    const pp = petalGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i);
      const y = pp.getY(i);
      pp.setZ(i, Math.pow(y, 1.6) * 0.16 - x * x * 0.35);
    }
    petalGeo.computeVertexNormals();

    const stamenGeo = new THREE.SphereGeometry(0.022, 6, 5);
    this.disposableGeometries.push(petalGeo, stamenGeo);

    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      for (let p = 0; p < 5; p++) {
        const pm = new THREE.Mesh(petalGeo, this.blossomPetalMat);
        pm.rotation.z = (p / 5) * Math.PI * 2;
        pm.rotation.x = 0.28;
        g.add(pm);
      }
      for (let s = 0; s < 6; s++) {
        const sa = (s / 6) * Math.PI * 2;
        const sm = new THREE.Mesh(stamenGeo, this.blossomStamenMat);
        sm.position.set(Math.cos(sa) * 0.036, Math.sin(sa) * 0.036, 0.032);
        g.add(sm);
      }
      const centerDot = new THREE.Mesh(stamenGeo, this.blossomStamenMat);
      centerDot.scale.setScalar(1.3);
      centerDot.position.set(0, 0, 0.028);
      g.add(centerDot);
      this.blossomGroup.add(g);
      this.blossomMeshes.push(g);
    }
  }

  resize(width: number, height: number, dpr: number): void {
    this.viewW = Math.max(1, width);
    this.viewH = Math.max(1, height);
    this.dpr = Math.min(dpr || 1, 2);
    if (this.reflector) {
      const rt = this.reflector.getRenderTarget();
      const tw = Math.max(128, Math.min(1024, Math.round(this.viewW * this.dpr * 0.5)));
      const th = Math.max(128, Math.min(1024, Math.round(this.viewH * this.dpr * 0.5)));
      if (rt.width !== tw || rt.height !== th) {
        rt.setSize(tw, th);
      }
    }
  }

  sync(
    sim: NagpurSimulation,
    timeline: NagpurTimelineSnapshot,
    elapsedSec: number,
    parallaxX: number,
    parallaxY: number
  ): void {
    const a = timeline.exitAlpha;
    this.root.visible = a > 0.002;
    if (!this.root.visible) return;

    // Sky uniforms
    this.skyMat.uniforms.uTime.value = elapsedSec;
    this.skyMat.uniforms.uSunHeight.value = timeline.sunHeight;
    this.skyMat.uniforms.uCoolBlue.value = timeline.coolBlueWeight;
    this.skyMat.uniforms.uRose.value = timeline.roseWeight;
    this.skyMat.uniforms.uIndigo.value = timeline.indigoWeight;
    this.skyMat.uniforms.uAlpha.value = a;
    this.skyMat.uniforms.uSunOffset.value.set(parallaxX, parallaxY);
    if (this.wordmarkMat) {
      this.wordmarkMat.opacity = 0.05 * a;
    }
    if (this.wordmarkMesh) {
      this.wordmarkMesh.position.set(-parallaxX * 0.25, 0.55 + parallaxY * 0.14, -8.8);
    }

    // Sun position shifts slightly with pointer/tilt & sunrise/sunset height
    this._sunPos.set(
      parallaxX * 1.4,
      -0.4 + timeline.sunHeight * 2.4 + parallaxY * 0.6,
      -5.2
    );
    this.sunLight.position.copy(this._sunPos);

    // Light colour shifts: cool blue -> warm amber -> rose -> dusk indigo
    this._sunColor.set('#FFBA52');
    if (timeline.coolBlueWeight > 0.01) {
      this._color.set('#5C87C9');
      this._sunColor.lerp(this._color, timeline.coolBlueWeight * 0.85);
    }
    if (timeline.roseWeight > 0.01) {
      this._color.set('#E67C73');
      this._sunColor.lerp(this._color, timeline.roseWeight * 0.45);
    }
    if (timeline.indigoWeight > 0.01) {
      this._color.set('#5B62A8');
      this._sunColor.lerp(this._color, timeline.indigoWeight * 0.72);
    }
    this.sunLight.color.copy(this._sunColor);
    this.sunLight.intensity = (0.75 + timeline.sunHeight * 1.95) * a;

    // Warm rim lights sweep smoothly up both can edges during intro 1.0–2.2 s
    const rimY = -1.2 + timeline.rimSweep * 2.4;
    this.rimLeftLight.position.set(-4.2, rimY, -1.8);
    this.rimRightLight.position.set(4.2, rimY, -1.8);
    const rimInt = (0.35 + timeline.rimSweep * 2.35) * (1 - timeline.indigoWeight * 0.55) * a;
    this.rimLeftLight.intensity = rimInt;
    this.rimRightLight.intensity = rimInt;
    this.hemiLight.intensity = (0.48 + timeline.sunHeight * 0.45) * a;
    this.warmFillLight.intensity = (0.85 + timeline.sunHeight * 0.85) * a;

    // Bright rear sunrise wraps warmly around foreground citrus leaves & waxy blossoms
    this.leafMat.emissive.copy(this._sunColor).multiplyScalar(0.11 + timeline.sunHeight * 0.14);
    this.blossomPetalMat.emissive.copy(this._sunColor).multiplyScalar(0.14 + timeline.sunHeight * 0.12);

    // Crate opacity & reflection
    this.crateMat.opacity = a;
    this.contactShadowMat.opacity = 0.62 * a;
    if (this.reflector) {
      this.reflector.visible = a > 0.15;
    }

    // Whole orange behind can (intro split & outro setting sun)
    const woVis = timeline.wholeOrangeVisibility * a;
    this.wholeOrangeMesh.visible = woVis > 0.02;
    this.wholeOrangeMat.opacity = woVis;
    this.wholeOrangeMesh.position.set(
      parallaxX * 0.18,
      nagpurCanYMToSceneY(sim.wholeOrangePos.y) - (1 - timeline.sunHeight) * 0.65,
      nagpurMetersToScene(sim.wholeOrangePos.z) - 0.18
    );
    this.wholeOrangeMat.emissiveIntensity = 0.15 + timeline.indigoWeight * 0.55;

    // Orange slices
    this.sliceCapMat.uniforms.uSunPos.value.copy(this._sunPos);
    this.sliceCapMat.uniforms.uSunColor.value.copy(this._sunColor);
    this.sliceCapMat.uniforms.uWarmth.value = timeline.skyWarmth;
    this.sliceCapMat.uniforms.uAlpha.value = a * Math.min(1, timeline.sliceSplit * 1.15);
    this.slicePeelMat.opacity = a * Math.min(1, timeline.sliceSplit * 1.15);
    for (let i = 0; i < this.sliceMeshes.length; i++) {
      const m = this.sliceMeshes[i];
      const s = sim.slices[i];
      if (!s || timeline.sliceSplit < 0.03) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      m.position.set(
        nagpurMetersToScene(s.pos.x),
        nagpurCanYMToSceneY(s.pos.y),
        nagpurMetersToScene(s.pos.z)
      );
      m.rotation.set(s.rot.x, s.rot.y, s.rot.z);
      m.scale.setScalar(nagpurMetersToScene(s.radiusM) * (0.45 + 0.55 * timeline.sliceSplit));
    }

    // Orange blossoms
    this.blossomPetalMat.opacity = a;
    this.blossomStamenMat.opacity = a;
    for (let i = 0; i < this.blossomMeshes.length; i++) {
      const m = this.blossomMeshes[i];
      const b = sim.blossoms[i];
      if (!b) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      m.position.set(
        nagpurMetersToScene(b.pos.x),
        nagpurCanYMToSceneY(b.pos.y),
        nagpurMetersToScene(b.pos.z)
      );
      m.rotation.set(b.tiltX, b.yaw, b.tiltZ);
      m.scale.setScalar(b.scale * 0.92);
    }

    // Glossy citrus leaves (disable alphaTest while fading out so opacity reaches 0 cleanly)
    const fading = a < 0.99;
    this.leafMat.alphaTest = fading ? 0 : 0.32;
    this.leafMat.opacity = a;
    let lCount = 0;
    for (let i = 0; i < sim.leaves.length && lCount < this.leafMesh.instanceMatrix.count; i++) {
      const b = sim.leaves[i];
      this._dummy.position.set(
        nagpurMetersToScene(b.pos.x),
        nagpurCanYMToSceneY(b.pos.y),
        nagpurMetersToScene(b.pos.z)
      );
      this._dummy.rotation.set(b.tiltX, b.yaw, b.tiltZ);
      this._dummy.scale.setScalar(b.scale * 0.95);
      this._dummy.updateMatrix();
      this.leafMesh.setMatrixAt(lCount++, this._dummy.matrix);
    }
    this.leafMesh.count = lCount;
    this.leafMesh.instanceMatrix.needsUpdate = true;

    // Velocity-stretched juice droplets (conserving volume: scaleParallel * scalePerp^2 === 1)
    this.dropletMat.opacity = 0.88 * a;
    let dCount = 0;
    for (let i = 0; i < sim.droplets.length && dCount < this.dropletMesh.instanceMatrix.count; i++) {
      const d = sim.droplets[i];
      if (!d.active) continue;
      this._dummy.position.set(
        nagpurMetersToScene(d.pos.x),
        nagpurCanYMToSceneY(d.pos.y),
        nagpurMetersToScene(d.pos.z)
      );
      this._velDir.set(d.vel.x, d.vel.y, d.vel.z);
      if (this._velDir.lengthSq() > 1e-6) {
        this._velDir.normalize();
        this._dummy.quaternion.setFromUnitVectors(this._upVec, this._velDir);
      } else {
        this._dummy.quaternion.identity();
      }
      const rScene = nagpurMetersToScene(d.baseRadiusM);
      this._dummy.scale.set(
        rScene * d.scalePerp,
        rScene * d.scaleParallel,
        rScene * d.scalePerp
      );
      this._dummy.updateMatrix();
      this.dropletMesh.setMatrixAt(dCount++, this._dummy.matrix);
    }
    this.dropletMesh.count = dCount;
    this.dropletMesh.instanceMatrix.needsUpdate = true;

    // Splash rings on crate top
    let spCount = 0;
    for (let i = 0; i < sim.splashes.length && spCount < this.splashMesh.instanceMatrix.count; i++) {
      const sp = sim.splashes[i];
      if (!sp.active) continue;
      this._dummy.position.set(
        nagpurMetersToScene(sp.x),
        nagpurCanYMToSceneY(NAGPUR_CRATE_TOP_Y_M) + 0.008,
        nagpurMetersToScene(sp.z)
      );
      this._dummy.quaternion.identity();
      this._dummy.scale.setScalar(nagpurMetersToScene(sp.radiusM));
      this._dummy.updateMatrix();
      this.splashMesh.setMatrixAt(spCount++, this._dummy.matrix);
    }
    this.splashMesh.count = spCount;
    this.splashMesh.instanceMatrix.needsUpdate = true;
    this.splashMat.opacity = 0.65 * a;

    // Condensation drops hugging the can radius
    this.condensationMat.opacity = 0.56 * a;
    let cCount = 0;
    const canR = nagpurMetersToScene(NAGPUR_CAN_RADIUS_M) + 0.008;
    for (
      let i = 0;
      i < sim.condensation.length && cCount < this.condensationMesh.instanceMatrix.count;
      i++
    ) {
      const c = sim.condensation[i];
      this._dummy.position.set(
        Math.sin(c.angle) * canR,
        nagpurCanYMToSceneY(c.yM),
        Math.cos(c.angle) * canR
      );
      this._dummy.quaternion.identity();
      const rs = nagpurMetersToScene(c.radiusM);
      this._dummy.scale.set(rs * 0.85, rs * (c.sliding ? 1.45 : 1.05), rs * 0.45);
      this._dummy.updateMatrix();
      this.condensationMesh.setMatrixAt(cCount++, this._dummy.matrix);
    }
    this.condensationMesh.count = cCount;
    this.condensationMesh.instanceMatrix.needsUpdate = true;

    // Fireflies among leaves during dusk
    this.fireflyMat.opacity = timeline.fireflyAlpha * a;
    let fCount = 0;
    if (timeline.fireflyAlpha > 0.02) {
      for (let i = 0; i < sim.fireflies.length && fCount < this.fireflyMesh.instanceMatrix.count; i++) {
        const ff = sim.fireflies[i];
        this._dummy.position.set(
          nagpurMetersToScene(ff.x),
          nagpurCanYMToSceneY(ff.y),
          nagpurMetersToScene(ff.z)
        );
        this._dummy.quaternion.identity();
        this._dummy.scale.setScalar(0.6 + ff.brightness * 0.9);
        this._dummy.updateMatrix();
        this.fireflyMesh.setMatrixAt(fCount++, this._dummy.matrix);
      }
    }
    this.fireflyMesh.count = fCount;
    this.fireflyMesh.instanceMatrix.needsUpdate = true;

    // Cold mist & tap zest spray
    const posAttr = this.mistPoints.geometry.attributes.position as THREE.BufferAttribute;
    const burstExpand = 1.0 + sim.zestMistPulse * 0.95;
    for (let i = 0; i < posAttr.count; i++) {
      const bx = this.mistBasePositions[i * 3];
      const by = this.mistBasePositions[i * 3 + 1];
      const bz = this.mistBasePositions[i * 3 + 2];
      posAttr.setXYZ(
        i,
        bx * burstExpand + Math.sin(elapsedSec * 0.42 + i) * 0.12,
        by + Math.cos(elapsedSec * 0.35 + i * 0.7) * 0.08 + sim.zestMistPulse * 0.25,
        bz
      );
    }
    posAttr.needsUpdate = true;
    this.mistMat.opacity = Math.min(0.45, (0.14 + sim.zestMistPulse * 0.24) * a);
    this.mistMat.size = 0.68 + sim.zestMistPulse * 0.35;
    // Cold mist always inherits the colour of nearby sunrise/dusk lights (never plain grey)
    this.mistMat.color.set('#FFE4B8');
    if (timeline.coolBlueWeight > 0.01) {
      this._color.set('#8EB8EC');
      this.mistMat.color.lerp(this._color, timeline.coolBlueWeight * 0.85);
    }
    if (timeline.roseWeight > 0.01) {
      this._color.set('#F4A99A');
      this.mistMat.color.lerp(this._color, timeline.roseWeight * 0.45);
    }
    if (timeline.indigoWeight > 0.01) {
      this._color.set('#9E98DC');
      this.mistMat.color.lerp(this._color, timeline.indigoWeight * 0.72);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.leafMesh.count = 0;
    this.dropletMesh.count = 0;
    this.splashMesh.count = 0;
    this.condensationMesh.count = 0;
    this.fireflyMesh.count = 0;

    if (this.reflector) {
      this.reflector.getRenderTarget().dispose();
      this.reflector.dispose?.();
      this.reflector = null;
    }

    this.sliceMaps.dispose();
    this.peelMaps.dispose();
    this.crateMaps.dispose();
    this.leafMaps.dispose();
    this.glowTex.dispose();
    this.contactShadowTex.dispose();

    for (const g of this.disposableGeometries) g.dispose();
    for (const m of this.disposableMaterials) m.dispose();
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;

    void NAGPUR_UNITS_PER_METER;
  }
}
