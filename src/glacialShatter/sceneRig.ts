/**
 * Three.js scene graph for the Campa Cola "Glacial Shatter" FREEZE LOOK rebuild:
 * - Softbox key/rim + upper-left warm practical light matching Reference A glow
 * - Dark wet slate / acrylic reflective tabletop seated flush at SODA_CAN_MIN_Y_SCENE
 * - Dual contact shadow under the can + instanced soft contact shadows under settled shards
 * - 3 irregular convex bevelled Voronoi polygon shard shapes (frosted face roughness ~0.58,
 *   clear polished bevelled sides roughness ~0.05, zero per-instance transmission passes)
 * - Ghost enlarged shell, blue mist puddles, and additive dust orbs permanently REMOVED
 * - Subtle condensation droplets along can shoulder/base (outside LABEL_SAFE_ZONE)
 * - Restrained low horizon mist puffs (2–3 soft wisps only)
 * - LOW / software-GL / stepDown-4 static frosted fallback overlay using macroReliefMap ONLY
 *   (same colour grading & timing, ZERO cracks/line strokes before t = 2.0 s)
 */
import * as THREE from 'three';
import {
  GLACIAL_FREQUENCIES_HZ,
  GLACIAL_FROST_OPTICS,
  GLACIAL_LIGHTING,
  GLACIAL_PALETTE,
  GLACIAL_PHYSICS,
  glacialMetersToScene,
  type GlacialTierSpec,
} from './config';
import {
  createGlacialTexturePack,
  type GlacialTexturePack,
} from './textures';
import type {
  GlacialPhysicsSimulation,
  GlacialTimelineSnapshot,
} from './simulation';

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

export interface GlacialSceneRigOptions {
  spec: GlacialTierSpec;
  isSoftwareGl: boolean;
  maxAniso: number;
}

function buildVoronoiShardGeometry(variant: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  if (variant === 0) {
    shape.moveTo(-0.04, 0.23);
    shape.lineTo(0.14, 0.14);
    shape.lineTo(0.18, -0.06);
    shape.lineTo(0.05, -0.22);
    shape.lineTo(-0.14, -0.15);
    shape.lineTo(-0.19, 0.08);
  } else if (variant === 1) {
    shape.moveTo(0.02, 0.25);
    shape.lineTo(0.19, 0.06);
    shape.lineTo(0.11, -0.18);
    shape.lineTo(-0.12, -0.21);
    shape.lineTo(-0.16, 0.03);
  } else {
    shape.moveTo(-0.09, 0.21);
    shape.lineTo(0.12, 0.18);
    shape.lineTo(0.21, -0.02);
    shape.lineTo(0.08, -0.19);
    shape.lineTo(-0.11, -0.14);
    shape.lineTo(-0.18, 0.02);
    shape.lineTo(-0.14, 0.14);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.016,
    bevelThickness: 0.016,
    curveSegments: 1,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export class GlacialSceneRig {
  public readonly root = new THREE.Group();
  public readonly textures: GlacialTexturePack;

  private readonly spec: GlacialTierSpec;
  private readonly isSoftwareGl: boolean;
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];

  private readonly keyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly accentLight: THREE.PointLight;

  private readonly shardMeshes: THREE.InstancedMesh[] = [];
  private readonly shardCapacities: number[] = [];
  private readonly shardShadowsMesh: THREE.InstancedMesh;
  private readonly mistMesh: THREE.InstancedMesh;
  private readonly mistMat: THREE.MeshBasicMaterial;
  private readonly fallbackQuad: THREE.Mesh;
  private readonly fallbackMat: THREE.ShaderMaterial;
  private readonly backdropMat: THREE.ShaderMaterial;

  private forceFallbackOverlay = false;

  constructor(options: GlacialSceneRigOptions) {
    this.spec = options.spec;
    this.isSoftwareGl = options.isSoftwareGl;
    this.root.name = 'glacial-shatter-rig';

    this.textures = createGlacialTexturePack(
      options.spec.textureMaxSize,
      options.spec.beadCount,
      options.maxAniso
    );

    // 1. Softbox-inspired cold lighting + warm upper-left practical light (Ref A)
    this.keyLight = new THREE.DirectionalLight(
      GLACIAL_LIGHTING.keyColorHex,
      GLACIAL_LIGHTING.keyIntensity
    );
    this.keyLight.position.set(
      GLACIAL_LIGHTING.keyDir[0] * 8,
      GLACIAL_LIGHTING.keyDir[1] * 8,
      GLACIAL_LIGHTING.keyDir[2] * 8
    );
    this.keyLight.castShadow = !options.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(
      options.spec.shadowMapSize,
      options.spec.shadowMapSize
    );
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    this.keyLight.shadow.camera.left = -3.8;
    this.keyLight.shadow.camera.right = 3.8;
    this.keyLight.shadow.camera.top = 3.8;
    this.keyLight.shadow.camera.bottom = -3.8;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.root.add(this.keyLight);

    this.hemiLight = new THREE.HemisphereLight(
      GLACIAL_LIGHTING.hemiSkyHex,
      GLACIAL_LIGHTING.hemiGroundHex,
      GLACIAL_LIGHTING.hemiIntensity
    );
    this.root.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(
      GLACIAL_LIGHTING.rimColorHex,
      GLACIAL_LIGHTING.rimIntensity
    );
    this.rimLight.position.set(
      GLACIAL_LIGHTING.rimDir[0] * 7,
      GLACIAL_LIGHTING.rimDir[1] * 7,
      GLACIAL_LIGHTING.rimDir[2] * 7
    );
    this.root.add(this.rimLight);

    this.accentLight = new THREE.PointLight(
      GLACIAL_LIGHTING.accentColorHex,
      GLACIAL_LIGHTING.accentBaseIntensity,
      9.0,
      1.5
    );
    this.accentLight.position.set(
      GLACIAL_LIGHTING.accentPos[0],
      GLACIAL_LIGHTING.accentPos[1],
      GLACIAL_LIGHTING.accentPos[2]
    );
    this.root.add(this.accentLight);

    // 2. Deep teal-indigo studio backdrop sphere with upper-left warm practical bloom (Ref A)
    const bgGeo = new THREE.SphereGeometry(26, 24, 18);
    this.backdropMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#0a1c29') },
        uMid: { value: new THREE.Color('#164156') },
        uHorizon: { value: new THREE.Color('#255c72') },
        uWarmGlow: { value: new THREE.Color(GLACIAL_PALETTE.warmGlowHex) },
        uAccentStrength: { value: 0.42 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uWarmGlow;
        uniform float uAccentStrength;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.30, 0.62, h));
          col = mix(col, uTop, smoothstep(0.60, 0.94, h));
          // Upper-left warm practical glow that blurs softly through thick frosted glass (Ref A)
          float warmSpot = pow(max(0.0, dot(vDir, normalize(vec3(-0.48, 0.28, -0.83)))), 6.0);
          col += uWarmGlow * warmSpot * uAccentStrength;
          // Cool upper-right fill matching soft cyan rim behind ice
          float coolSpot = pow(max(0.0, dot(vDir, normalize(vec3(0.55, 0.34, -0.76)))), 5.0);
          col += vec3(0.34, 0.68, 0.84) * coolSpot * 0.22;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.geos.push(bgGeo);
    this.mats.push(this.backdropMat);
    const bgMesh = new THREE.Mesh(bgGeo, this.backdropMat);
    bgMesh.renderOrder = -10;
    this.root.add(bgMesh);

    // 3. Dark wet slate / acrylic reflective tabletop seated flush at SODA_CAN_MIN_Y_SCENE
    const tableGeo = new THREE.CylinderGeometry(8.5, 8.8, 0.24, 48);
    const tableMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.slateMap,
      bumpMap: this.textures.slateBumpMap,
      bumpScale: 0.016,
      roughnessMap: this.textures.slateRoughnessMap,
      roughness: 0.85, // multiplies roughnessMap range (0.14–0.65)
      metalness: 0.14,
      clearcoat: 0.48,
      clearcoatRoughness: 0.22,
    });
    this.geos.push(tableGeo);
    this.mats.push(tableMat);
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.y = GLACIAL_PHYSICS.tableTopYScene - 0.12;
    tableMesh.receiveShadow = !options.isSoftwareGl;
    this.root.add(tableMesh);

    // 4. Tight dark + wide soft dual contact shadow beneath the can
    const canShadowGeo = new THREE.PlaneGeometry(2.65, 2.65);
    const canShadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadowMap,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.geos.push(canShadowGeo);
    this.mats.push(canShadowMat);
    const canShadow = new THREE.Mesh(canShadowGeo, canShadowMat);
    canShadow.rotation.x = -Math.PI / 2;
    canShadow.position.set(0.08, GLACIAL_PHYSICS.tableTopYScene + 0.004, -0.06);
    this.root.add(canShadow);

    // 5. Real bevelled Voronoi polygon shards (3 irregular variants, frosted front + clear bevel)
    // (Floating condensation sphere rings removed — the can's own procedural droplet map handles wet beads flush.)
    const frostedFaceMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#b6d9e8'),
      normalMap: this.textures.macroReliefMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this.textures.microGrainMap,
      roughness: 0.62, // frosted front face (0.5–0.7 target)
      metalness: 0.02,
      clearcoat: 0.22,
      clearcoatRoughness: 0.35,
      ior: GLACIAL_FROST_OPTICS.iceIor,
      transparent: true,
      opacity: 0.88,
    });
    const clearBevelMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#dff3ff'),
      roughness: GLACIAL_FROST_OPTICS.polishedBevelRoughness, // ~0.05 polished clear bevel
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: GLACIAL_FROST_OPTICS.iceIor,
      transparent: true,
      opacity: 0.78,
    });
    this.mats.push(frostedFaceMat, clearBevelMat);

    const perVariantMax = Math.ceil(options.spec.shardCount / 3) + 2;
    for (let v = 0; v < 3; v++) {
      const geo = buildVoronoiShardGeometry(v);
      this.geos.push(geo);
      const mesh = new THREE.InstancedMesh(
        geo,
        [frostedFaceMat, clearBevelMat],
        perVariantMax
      );
      mesh.castShadow = !options.isSoftwareGl;
      mesh.receiveShadow = !options.isSoftwareGl;
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      for (let i = 0; i < perVariantMax; i++) {
        _color.set(
          (i + v) % 3 === 0
            ? GLACIAL_PALETTE.frostThinTint
            : GLACIAL_PALETTE.frostGrainGreyBlue
        );
        mesh.setColorAt(i, _color);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.shardMeshes.push(mesh);
      this.shardCapacities.push(perVariantMax);
      this.root.add(mesh);
    }

    // 7. Soft contact shadows under settled keeper shards
    const shShadowGeo = new THREE.PlaneGeometry(0.55, 0.55);
    const shShadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadowMap,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.geos.push(shShadowGeo);
    this.mats.push(shShadowMat);
    this.shardShadowsMesh = new THREE.InstancedMesh(
      shShadowGeo,
      shShadowMat,
      options.spec.settledShardCount
    );
    this.shardShadowsMesh.frustumCulled = false;
    this.root.add(this.shardShadowsMesh);

    // 8. Restrained low-horizon cold mist wisps (only 2–3 soft layers, NO blue glow puddles)
    const mistGeo = new THREE.PlaneGeometry(1.0, 0.52);
    this.mistMat = new THREE.MeshBasicMaterial({
      map: this.textures.mistSpriteMap,
      color: new THREE.Color('#b6d4e6'),
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.geos.push(mistGeo);
    this.mats.push(this.mistMat);
    this.mistMesh = new THREE.InstancedMesh(
      mistGeo,
      this.mistMat,
      options.spec.mistCount
    );
    this.mistMesh.frustumCulled = false;
    this.mistMesh.renderOrder = 1;
    this.root.add(this.mistMesh);

    // 9. Static LOW / software-GL / stepDown-4 frosted overlay (macroReliefMap ONLY + analytic fine grain, zero cracks < 2.0 s)
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this.fallbackMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tMacroRelief: { value: this.textures.macroReliefMap },
        tFracture: { value: this.textures.fractureMap },
        uAspect: { value: 16 / 9 },
        uFrostProgress: { value: 0 },
        uGrainWeight: { value: 0 },
        uReliefWeight: { value: 0 },
        uClearWindowStrength: { value: 1 },
        uWarmGlowAmount: { value: 0 },
        uCrackProgress: { value: 0 },
        uCrackPrecursor: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMacroRelief;
        uniform sampler2D tFracture;
        uniform float uAspect;
        uniform float uFrostProgress;
        uniform float uGrainWeight;
        uniform float uReliefWeight;
        uniform float uClearWindowStrength;
        uniform float uWarmGlowAmount;
        uniform float uCrackProgress;
        uniform float uCrackPrecursor;
        varying vec2 vUv;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        float organicWarp(vec2 uv) {
          float w1 = sin(uv.x * 5.2 + uv.y * 2.1 + 0.4) * cos(uv.y * 4.7 - uv.x * 1.9);
          float w2 = sin(uv.x * 11.3 - uv.y * 7.4 + 1.8) * 0.5;
          return (w1 * 0.65 + w2 * 0.35) * 0.5 + 0.5;
        }

        void main() {
          vec2 uv = vUv;
          vec2 center = uv - 0.5;
          vec2 macroUv = vec2(uv.x * uAspect, uv.y) * 2.15;
          vec4 mTex = texture2D(tMacroRelief, macroUv);
          vec3 mN = mTex.rgb * 2.0 - 1.0;
          float mH = mTex.a;

          float warp = organicWarp(uv + mN.xy * 0.04);
          float bottomWeight = smoothstep(0.0, 0.88, 1.0 - uv.y * 0.92);
          float sideWeight = smoothstep(0.0, 0.58, 1.0 - min(uv.x, 1.0 - uv.x) * 1.85);
          float topWeight = smoothstep(0.0, 0.52, 1.0 - (1.0 - uv.y) * 1.95);
          float fieldVal = clamp(max(max(bottomWeight * 1.08, sideWeight * 0.96), topWeight * 0.72) * 0.72 + mH * 0.20 + warp * 0.16, 0.0, 1.0);

          float front = uFrostProgress * 1.52;
          float edgeDensity = smoothstep(1.0 - front, 1.24 - front, fieldVal);
          float fullFilm = uReliefWeight * (0.78 + 0.22 * mH);
          float D = clamp(max(edgeDensity * smoothstep(0.0, 0.06, uFrostProgress), fullFilm), 0.0, 1.0);

          vec2 canOffset = vec2(center.x * uAspect * 1.45, center.y * 0.95);
          float clearHole = (1.0 - smoothstep(0.08, 0.65, length(canOffset) + (warp - 0.5) * 0.22)) * uClearWindowStrength;
          D = clamp(D * (1.0 - clearHole * 0.85), 0.0, 1.0);

          // Strictly ZERO fissures/lines before t = 2.0 s
          float fissureGlow = 0.0;
          if (uCrackProgress > 0.001 || uCrackPrecursor > 0.001) {
            vec2 fracUv = clamp(uv + mN.xy * 0.025, vec2(0.002), vec2(0.998));
            vec3 fracData = texture2D(tFracture, fracUv).rgb;
            float seam = fracData.r;
            float cellRelease = fracData.g;
            float cellOpen = smoothstep(cellRelease - 0.08, cellRelease + 0.08, uCrackProgress * 1.22);
            D *= (1.0 - cellOpen);
            float frontBand = exp(-pow((cellRelease - uCrackProgress * 1.08) * 5.2, 2.0));
            float precursorBand = smoothstep(0.65, 0.0, length(center)) * uCrackPrecursor;
            fissureGlow = seam * clamp(precursorBand * 1.1 + frontBand * (1.0 - cellOpen * 0.72), 0.0, 1.0);
          }

          // Match Ref B grey-blue tint (Stage 1) -> Ref A teal-blue soft hammered glass (Stage 2)
          vec3 grainTint = vec3(0.62, 0.72, 0.79); // cool grey-blue
          vec3 thinTeal = vec3(0.56, 0.82, 0.90);  // #8fd0e6
          vec3 thickTeal = vec3(0.12, 0.37, 0.45); // #1f5f74
          vec3 deepBottom = vec3(0.04, 0.13, 0.18); // #0b222e

          float bottomCenterMass = smoothstep(0.75, 0.05, uv.y) * smoothstep(0.68, 0.08, abs(uv.x - 0.5));
          vec3 col = mix(grainTint, mix(thinTeal, thickTeal, smoothstep(0.18, 0.95, D)), uReliefWeight);
          col = mix(col, deepBottom, bottomCenterMass * (0.28 + 0.36 * uReliefWeight) * D);

          // Soft translucent rippled-glass sheen from gentle macro normal
          vec3 lightDir = normalize(vec3(-0.55, 0.62, 0.56));
          float spec = pow(max(0.0, dot(normalize(vec3(mN.xy * 0.95, 1.0)), normalize(lightDir + vec3(0.0, 0.0, 1.0)))), 14.0);
          col += vec3(0.84, 0.94, 0.99) * spec * D * (0.10 + 0.18 * uReliefWeight);

          // Upper-left warm forward-scatter glow matching Ref A
          float upperLeft = smoothstep(1.05, 0.10, length((uv - vec2(0.28, 0.74)) * vec2(uAspect * 0.85, 1.0)));
          col += vec3(1.0, 0.875, 0.749) * upperLeft * uWarmGlowAmount * D * 0.56;

          // Fine granular frost stipple + sparse crisp micro-glints for Stage 1 (Ref B)
          float fineGrain = hash12(floor(gl_FragCoord.xy * 0.65));
          float medGrain = hash12(floor(gl_FragCoord.xy * 0.25) + 17.3);
          float stipple = (fineGrain * 0.65 + medGrain * 0.35 - 0.5) * 0.24 * uGrainWeight * D;
          float spark = step(0.986, fineGrain) * smoothstep(0.65, 0.95, medGrain) * uGrainWeight * D * 0.75;
          col += vec3(0.80, 0.88, 0.94) * (stipple + spark);

          if (fissureGlow > 0.002) {
            col += vec3(0.82, 0.93, 1.0) * fissureGlow * 0.62;
          }

          float alpha = clamp(D * (0.62 * uGrainWeight + 0.86 * uReliefWeight + 0.18 * (1.0 - uReliefWeight)) + fissureGlow * 0.65, 0.0, 0.92);
          if (alpha < 0.006) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.geos.push(quadGeo);
    this.mats.push(this.fallbackMat);
    this.fallbackQuad = new THREE.Mesh(quadGeo, this.fallbackMat);
    this.fallbackQuad.frustumCulled = false;
    this.fallbackQuad.renderOrder = 999;
    this.fallbackQuad.visible = false;
    this.root.add(this.fallbackQuad);
  }

  setFallbackForced(force: boolean): void {
    this.forceFallbackOverlay = force;
  }

  sync(
    sim: GlacialPhysicsSimulation,
    snap: GlacialTimelineSnapshot,
    elapsedSec: number,
    camera: THREE.Camera,
    aspect: number = 16 / 9
  ): void {
    // 1. Lighting & backdrop warm practical glow
    const crackPulse =
      1.0 +
      Math.sin(elapsedSec * Math.PI * 2 * GLACIAL_FREQUENCIES_HZ.crackPulse) *
        0.08 *
        snap.crackPrecursor;
    this.accentLight.intensity =
      (GLACIAL_LIGHTING.accentBaseIntensity +
        (GLACIAL_LIGHTING.accentCrackPeakIntensity -
          GLACIAL_LIGHTING.accentBaseIntensity) *
          snap.accentCrackLight) *
      crackPulse;
    this.backdropMat.uniforms.uAccentStrength.value =
      0.34 + snap.warmGlowAmount * 0.36 + snap.accentCrackLight * 0.22;

    // 2. Distribute bevelled Voronoi shards across the 3 irregular geometry InstancedMeshes
    const counts = [0, 0, 0];
    let shadowIdx = 0;

    for (let i = 0; i < sim.shards.length; i++) {
      const s = sim.shards[i];
      if (!s.visible) continue;
      const v = s.variantIndex % 3;
      const mesh = this.shardMeshes[v];
      const slot = counts[v];
      if (slot >= this.shardCapacities[v]) continue;

      _pos.set(
        glacialMetersToScene(s.x),
        GLACIAL_PHYSICS.tableTopYScene + glacialMetersToScene(s.y),
        glacialMetersToScene(s.z)
      );
      _euler.set(s.rotX, s.rotY, s.rotZ);
      _quat.setFromEuler(_euler);
      _scale.set(s.scaleX, s.scaleY, s.scaleZ);
      _mat4.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(slot, _mat4);
      counts[v] = slot + 1;

      if (s.isSettledKeeper && shadowIdx < this.spec.settledShardCount) {
        const heightClear = Math.max(0, s.y - s.halfThickM);
        const fade = Math.max(0, 1 - heightClear * 6.5);
        _pos.set(
          glacialMetersToScene(s.x) + 0.04,
          GLACIAL_PHYSICS.tableTopYScene + 0.005,
          glacialMetersToScene(s.z) - 0.03
        );
        _euler.set(-Math.PI / 2, 0, 0);
        _quat.setFromEuler(_euler);
        const sr = Math.max(s.scaleX, s.scaleY) * (1.0 + heightClear * 3.0) * fade;
        _scale.set(sr, sr, 1);
        _mat4.compose(_pos, _quat, _scale);
        this.shardShadowsMesh.setMatrixAt(shadowIdx, _mat4);
        shadowIdx++;
      }
    }

    for (let v = 0; v < 3; v++) {
      const mesh = this.shardMeshes[v];
      mesh.count = counts[v];
      mesh.instanceMatrix.needsUpdate = true;
    }

    while (shadowIdx < this.spec.settledShardCount) {
      _scale.set(0, 0, 0);
      _pos.set(0, -100, 0);
      _quat.identity();
      _mat4.compose(_pos, _quat, _scale);
      this.shardShadowsMesh.setMatrixAt(shadowIdx, _mat4);
      shadowIdx++;
    }
    this.shardShadowsMesh.instanceMatrix.needsUpdate = true;

    // 4. Restrained cold horizon mist wisps (subtle only — no blue puddles)
    this.mistMat.opacity = Math.min(0.22, snap.dustOpacity * 0.34 + 0.06);
    for (let i = 0; i < sim.mist.length; i++) {
      const m = sim.mist[i];
      const driftX =
        Math.sin(elapsedSec * Math.PI * 2 * m.speedHz + m.phase) *
        0.55 *
        m.driftSign;
      const liftY =
        Math.cos(
          elapsedSec * Math.PI * 2 * GLACIAL_FREQUENCIES_HZ.coldFogDrift +
            m.phase
        ) * 0.1;
      _pos.set(m.baseX + driftX, m.baseY + liftY, m.baseZ);
      _quat.copy(camera.quaternion);
      const sx = m.scale * (1.0 + snap.fogDensity * 0.18);
      _scale.set(sx, sx * 0.62, 1);
      _mat4.compose(_pos, _quat, _scale);
      this.mistMesh.setMatrixAt(i, _mat4);
    }
    this.mistMesh.instanceMatrix.needsUpdate = true;

    // 5. Fallback overlay quad (active ONLY when postShader is disabled / software GL / stepDown 4)
    const useFallback =
      !this.spec.enablePostShader ||
      this.isSoftwareGl ||
      this.forceFallbackOverlay;
    const activeOverlay =
      useFallback &&
      snap.inIntro &&
      (snap.frostProgress > 0.005 ||
        snap.whiteoutOpacity > 0.005 ||
        snap.grainWeight > 0.005 ||
        snap.reliefWeight > 0.005 ||
        snap.crackPrecursor > 0.005);
    this.fallbackQuad.visible = activeOverlay;
    if (activeOverlay) {
      const u = this.fallbackMat.uniforms;
      u.uAspect.value = aspect;
      u.uFrostProgress.value = snap.frostProgress;
      u.uGrainWeight.value = snap.grainWeight;
      u.uReliefWeight.value = snap.reliefWeight;
      u.uClearWindowStrength.value = snap.clearWindowStrength;
      u.uWarmGlowAmount.value = snap.warmGlowAmount;
      u.uCrackProgress.value = snap.crackProgress;
      u.uCrackPrecursor.value = snap.crackPrecursor;
    }
  }

  dispose(): void {
    this.textures.dispose();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.root.clear();
  }
}
