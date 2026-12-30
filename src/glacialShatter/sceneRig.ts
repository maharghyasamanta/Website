/**
 * Three.js scene graph for "Glacial Shatter" (<= 8 draw calls, <= 25,000 tris):
 * - Shared cold overcast lighting rig + single warm amber crack-leak accent (REALISM_RULES §1)
 * - Frost-dusted basalt slate tabletop seated flush at SODA_CAN_MIN_Y_SCENE (-1.28)
 * - Translucent refractive ice shell built directly from SODA_CAN_BODY_POINTS lathe profile
 * - Faceted rigid ExtrudeGeometry ice shards in a single InstancedMesh
 * - Dual contact shadow under can + instanced soft contact shadows under settled shards
 * - Low curling cold-tinted fog wisps (InstancedMesh) & fine ice dust/sparkle motes (Points)
 * - Optional camera-facing frosted whiteout fallback quad when postShader is disabled (LOW / software GL)
 */
import * as THREE from 'three';
import {
  GLACIAL_FREQUENCIES_HZ,
  GLACIAL_LIGHTING,
  GLACIAL_PALETTE,
  GLACIAL_PHYSICS,
  glacialMetersToScene,
  type GlacialTierSpec,
} from './config';
import {
  SODA_CAN_BODY_POINTS,
  SODA_CAN_SHOULDER_POINTS,
} from '../skins/config';
import {
  createGlacialTexturePack,
  type GlacialTexturePack,
} from './textures';
import type { GlacialPhysicsSimulation, GlacialTimelineSnapshot } from './simulation';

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

  private readonly shellMesh: THREE.Mesh;
  private readonly shellMat: THREE.MeshPhysicalMaterial;
  private readonly shardsMesh: THREE.InstancedMesh;
  private readonly shardShadowsMesh: THREE.InstancedMesh;
  private readonly mistMesh: THREE.InstancedMesh;
  private readonly mistMat: THREE.MeshBasicMaterial;
  private readonly dustPoints: THREE.Points;
  private readonly dustMat: THREE.PointsMaterial;
  private readonly dustPosAttr: THREE.BufferAttribute;
  private readonly fallbackQuad: THREE.Mesh | null = null;
  private readonly fallbackMat: THREE.ShaderMaterial | null = null;
  private readonly condensationGroup: THREE.Group;
  private readonly condensationMat: THREE.MeshPhysicalMaterial;
  private readonly backdropMat: THREE.ShaderMaterial;

  constructor(options: GlacialSceneRigOptions) {
    this.spec = options.spec;
    this.isSoftwareGl = options.isSoftwareGl;
    this.root.name = 'glacial-shatter-rig';

    this.textures = createGlacialTexturePack(
      options.spec.textureMaxSize,
      options.spec.crystalCount,
      options.maxAniso
    );

    // 1. Shared lighting rig (cold blue-white key + cool fill + rim + warm amber crack accent)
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
    this.keyLight.shadow.mapSize.set(options.spec.shadowMapSize, options.spec.shadowMapSize);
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
      7.5,
      1.7
    );
    this.accentLight.position.set(
      GLACIAL_LIGHTING.accentPos[0],
      GLACIAL_LIGHTING.accentPos[1],
      GLACIAL_LIGHTING.accentPos[2]
    );
    this.root.add(this.accentLight);

    // 2. Deep glacier-blue cold studio backdrop sphere (1 draw call)
    const bgGeo = new THREE.SphereGeometry(26, 24, 18);
    this.backdropMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#091320') },
        uMid: { value: new THREE.Color('#133252') },
        uHorizon: { value: new THREE.Color('#275982') },
        uWarmLeak: { value: new THREE.Color(GLACIAL_PALETTE.accentAmber) },
        uAccentStrength: { value: 0.14 },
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
        uniform vec3 uWarmLeak;
        uniform float uAccentStrength;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.32, 0.62, h));
          col = mix(col, uTop, smoothstep(0.58, 0.92, h));
          // Subtle warm crack-leak glow low-left mirroring the single practical accent
          float warmSpot = pow(max(0.0, dot(vDir, normalize(vec3(-0.55, -0.14, -0.82)))), 8.0);
          col += uWarmLeak * warmSpot * uAccentStrength;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.geos.push(bgGeo);
    this.mats.push(this.backdropMat);
    const bgMesh = new THREE.Mesh(bgGeo, this.backdropMat);
    bgMesh.renderOrder = -10;
    this.root.add(bgMesh);

    // 3. Cold frost-dusted slate tabletop slab seated flush at SODA_CAN_MIN_Y_SCENE
    const tableGeo = new THREE.CylinderGeometry(8.2, 8.6, 0.24, 48);
    const tableMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.slateMap,
      bumpMap: this.textures.slateBumpMap,
      bumpScale: 0.028,
      roughnessMap: this.textures.slateRoughnessMap,
      roughness: 0.76,
      metalness: 0.08,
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
      opacity: 0.72,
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

    // 5. Translucent ice shell built directly from the canonical SODA_CAN_BODY_POINTS lathe profile
    const shellProfile: THREE.Vector2[] = [];
    for (const p of SODA_CAN_BODY_POINTS) {
      shellProfile.push(new THREE.Vector2(p.r + 0.055, p.y));
    }
    for (const p of SODA_CAN_SHOULDER_POINTS) {
      shellProfile.push(new THREE.Vector2(p.r + 0.05, p.y + 0.015));
    }
    const shellGeo = new THREE.LatheGeometry(shellProfile, 32);
    shellGeo.computeVertexNormals();
    this.shellMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(GLACIAL_PALETTE.frostBright),
      emissive: new THREE.Color(GLACIAL_PALETTE.glacierMid),
      emissiveIntensity: 0.18,
      bumpMap: this.textures.frostBumpMap,
      bumpScale: 0.045,
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.14,
      ior: 1.31, // real water-ice refractive index
      thickness: 0.35,
      transmission: options.isSoftwareGl ? 0 : 0.78,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.geos.push(shellGeo);
    this.mats.push(this.shellMat);
    this.shellMesh = new THREE.Mesh(shellGeo, this.shellMat);
    this.shellMesh.renderOrder = 4;
    this.shellMesh.visible = false;
    this.root.add(this.shellMesh);

    // 6. Subtle condensation bead rings forming on the revealed can shoulder/body flanks (outside front label)
    this.condensationGroup = new THREE.Group();
    const beadGeo = new THREE.SphereGeometry(0.024, 6, 5);
    this.condensationMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6f4ff,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      ior: 1.33,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.geos.push(beadGeo);
    this.mats.push(this.condensationMat);
    const beadMesh = new THREE.InstancedMesh(beadGeo, this.condensationMat, 36);
    for (let i = 0; i < 36; i++) {
      // Cluster on shoulder & lower base bands, keeping front LABEL_SAFE_ZONE completely clear
      const isShoulder = i < 18;
      const angle = ((i % 18) / 18) * Math.PI * 2;
      const y = isShoulder ? 0.88 + (i % 3) * 0.08 : -0.92 + (i % 3) * 0.085;
      const r = isShoulder ? 0.658 : 0.671;
      _pos.set(Math.sin(angle) * r, y, Math.cos(angle) * r);
      _euler.set(0, angle, 0);
      _quat.setFromEuler(_euler);
      const s = 0.72 + ((i * 37) % 10) * 0.055;
      _scale.set(s * 0.85, s * 1.15, s * 0.52);
      _mat4.compose(_pos, _quat, _scale);
      beadMesh.setMatrixAt(i, _mat4);
    }
    beadMesh.instanceMatrix.needsUpdate = true;
    beadMesh.renderOrder = 3;
    this.condensationGroup.add(beadMesh);
    this.root.add(this.condensationGroup);

    // 7. Faceted rigid ExtrudeGeometry crystalline ice shards (1 InstancedMesh draw call)
    const shardShape = new THREE.Shape();
    shardShape.moveTo(0, 0.24);
    shardShape.lineTo(0.16, 0.08);
    shardShape.lineTo(0.12, -0.2);
    shardShape.lineTo(-0.04, -0.25);
    shardShape.lineTo(-0.18, -0.05);
    shardShape.lineTo(-0.13, 0.16);
    shardShape.closePath();

    const shardGeo = new THREE.ExtrudeGeometry(shardShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.018,
      bevelThickness: 0.018,
    });
    shardGeo.center();
    shardGeo.computeVertexNormals();

    const shardMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(GLACIAL_PALETTE.glacierIce),
      roughness: 0.12,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      ior: 1.31,
      thickness: 0.28,
      transmission: options.isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: options.isSoftwareGl ? 0.76 : 0.94,
    });
    this.geos.push(shardGeo);
    this.mats.push(shardMat);
    this.shardsMesh = new THREE.InstancedMesh(shardGeo, shardMat, options.spec.shardCount);
    this.shardsMesh.castShadow = !options.isSoftwareGl;
    this.shardsMesh.receiveShadow = !options.isSoftwareGl;
    this.shardsMesh.frustumCulled = false;
    this.shardsMesh.renderOrder = 5;
    for (let i = 0; i < options.spec.shardCount; i++) {
      _color.set(i % 3 === 0 ? GLACIAL_PALETTE.frostBright : GLACIAL_PALETTE.glacierIce);
      this.shardsMesh.setColorAt(i, _color);
    }
    if (this.shardsMesh.instanceColor) this.shardsMesh.instanceColor.needsUpdate = true;
    this.root.add(this.shardsMesh);

    // 8. Soft contact shadows under settled keeper shards (1 InstancedMesh draw call)
    const shShadowGeo = new THREE.PlaneGeometry(0.55, 0.55);
    const shShadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadowMap,
      transparent: true,
      opacity: 0.48,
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

    // 9. Low curling cold-tinted fog wisps drifting behind the can (1 InstancedMesh draw call)
    const mistGeo = new THREE.PlaneGeometry(1.0, 0.65);
    this.mistMat = new THREE.MeshBasicMaterial({
      map: this.textures.mistSpriteMap,
      color: new THREE.Color('#BFE0F7'),
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.geos.push(mistGeo);
    this.mats.push(this.mistMat);
    this.mistMesh = new THREE.InstancedMesh(mistGeo, this.mistMat, options.spec.mistCount);
    this.mistMesh.frustumCulled = false;
    this.mistMesh.renderOrder = 1;
    this.root.add(this.mistMesh);

    // 10. Fine ice dust & occasional frost-crackle sparkle motes (1 Points draw call)
    const dustGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(options.spec.dustCount * 3);
    this.dustPosAttr = new THREE.BufferAttribute(positions, 3);
    dustGeo.setAttribute('position', this.dustPosAttr);
    this.dustMat = new THREE.PointsMaterial({
      color: 0xeaf4fb,
      size: 0.055,
      map: this.textures.mistSpriteMap,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.geos.push(dustGeo);
    this.mats.push(this.dustMat);
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.renderOrder = 6;
    this.root.add(this.dustPoints);

    // 11. Full-screen frost/whiteout quad fallback when post-shader is disabled (LOW / software GL)
    if (!options.spec.enablePostShader || options.isSoftwareGl) {
      const quadGeo = new THREE.PlaneGeometry(2, 2);
      this.fallbackMat = new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tFrost: { value: this.textures.frostCreepMap },
          tFracture: { value: this.textures.fractureMap },
          uFrostProgress: { value: 0 },
          uWhiteout: { value: 0 },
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
          uniform sampler2D tFrost;
          uniform sampler2D tFracture;
          uniform float uFrostProgress;
          uniform float uWhiteout;
          uniform float uCrackProgress;
          uniform float uCrackPrecursor;
          varying vec2 vUv;
          void main() {
            float frostTex = texture2D(tFrost, vUv).r;
            vec3 fracData = texture2D(tFracture, vUv).rgb;
            float seam = fracData.r;
            float cellRelease = fracData.g;
            float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)) * 2.0;
            float frostReach = smoothstep(
              clamp(uFrostProgress * 1.18 - frostTex * 0.42, 0.0, 1.2),
              clamp(uFrostProgress * 1.18 - frostTex * 0.42 - 0.16, -0.2, 1.0),
              edgeDist
            );
            float frostMask = clamp(frostReach * (0.45 + 0.55 * frostTex) * smoothstep(0.0, 0.08, uFrostProgress), 0.0, 1.0);
            float cellOpen = smoothstep(cellRelease - 0.10, cellRelease + 0.06, uCrackProgress * 1.18);
            float alpha = clamp(max(frostMask * (1.0 - cellOpen * 0.92), uWhiteout * (1.0 - cellOpen)), 0.0, 1.0);
            vec3 iceCol = mix(vec3(0.58, 0.80, 0.93), vec3(0.94, 0.97, 1.0), smoothstep(0.15, 0.85, frostTex));
            float r = length(vUv - 0.5);
            float seamGlow = seam * clamp(smoothstep(0.55, 0.0, r) * uCrackPrecursor * 1.35 + exp(-pow((cellRelease - uCrackProgress * 1.05) * 6.0, 2.0)) * smoothstep(0.0, 0.12, uCrackProgress) * (1.0 - cellOpen * 0.6), 0.0, 1.0);
            iceCol += vec3(0.96, 0.72, 0.46) * seamGlow * 0.75;
            alpha = clamp(alpha + seamGlow * 0.6, 0.0, 1.0);
            if (alpha < 0.005) discard;
            gl_FragColor = vec4(iceCol, alpha);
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
  }

  sync(
    sim: GlacialPhysicsSimulation,
    snap: GlacialTimelineSnapshot,
    elapsedSec: number,
    camera: THREE.Camera
  ): void {
    // 1. Sync shared warm crack-leak accent (strictly capped < 3 Hz pulse)
    const crackPulse =
      1.0 + Math.sin(elapsedSec * Math.PI * 2 * GLACIAL_FREQUENCIES_HZ.crackPulse) * 0.08 * snap.crackPrecursor;
    this.accentLight.intensity =
      (GLACIAL_LIGHTING.accentBaseIntensity +
        (GLACIAL_LIGHTING.accentCrackPeakIntensity - GLACIAL_LIGHTING.accentBaseIntensity) *
          snap.accentCrackLight) *
      crackPulse;
    this.backdropMat.uniforms.uAccentStrength.value = 0.10 + snap.accentCrackLight * 0.18;

    // 2. Sync translucent ice shell around exact can lathe profile
    this.shellMesh.visible = snap.shellOpacity > 0.01;
    if (this.shellMesh.visible) {
      this.shellMat.opacity = this.isSoftwareGl
        ? snap.shellOpacity * 0.58
        : snap.shellOpacity * 0.88;
      const expand = 1.0 + snap.shellBreak * 0.16;
      this.shellMesh.scale.set(expand, 1.0 + snap.shellBreak * 0.08, expand);
    }

    // 3. Sync condensation beads on revealed can flanks/shoulder
    this.condensationMat.opacity = snap.condensation * (this.isSoftwareGl ? 0.55 : 0.78);

    // 4. Sync rigid faceted ice shards & settled shard contact shadows
    let shadowIdx = 0;
    for (let i = 0; i < sim.shards.length; i++) {
      const s = sim.shards[i];
      if (!s.visible) {
        _scale.set(0, 0, 0);
        _pos.set(0, -100, 0);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        this.shardsMesh.setMatrixAt(i, _mat4);
      } else {
        _pos.set(
          glacialMetersToScene(s.x),
          GLACIAL_PHYSICS.tableTopYScene + glacialMetersToScene(s.y),
          glacialMetersToScene(s.z)
        );
        _euler.set(s.rotX, s.rotY, s.rotZ);
        _quat.setFromEuler(_euler);
        _scale.set(s.scaleX, s.scaleY, s.scaleZ);
        _mat4.compose(_pos, _quat, _scale);
        this.shardsMesh.setMatrixAt(i, _mat4);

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
    }
    while (shadowIdx < this.spec.settledShardCount) {
      _scale.set(0, 0, 0);
      _pos.set(0, -100, 0);
      _quat.identity();
      _mat4.compose(_pos, _quat, _scale);
      this.shardShadowsMesh.setMatrixAt(shadowIdx, _mat4);
      shadowIdx++;
    }
    this.shardsMesh.instanceMatrix.needsUpdate = true;
    this.shardShadowsMesh.instanceMatrix.needsUpdate = true;

    // 5. Sync low curling cold fog wisps behind the can (frequencies strictly < 3 Hz)
    this.mistMat.opacity = 0.08 + snap.fogDensity * 0.24;
    for (let i = 0; i < sim.mist.length; i++) {
      const m = sim.mist[i];
      const driftX = Math.sin(elapsedSec * Math.PI * 2 * m.speedHz + m.phase) * 0.65 * m.driftSign;
      const liftY = Math.cos(elapsedSec * Math.PI * 2 * GLACIAL_FREQUENCIES_HZ.coldFogDrift + m.phase) * 0.14;
      _pos.set(m.baseX + driftX, m.baseY + liftY, m.baseZ);
      _quat.copy(camera.quaternion);
      const sx = m.scale * (1.0 + snap.fogDensity * 0.22);
      _scale.set(sx, sx * 0.72, 1);
      _mat4.compose(_pos, _quat, _scale);
      this.mistMesh.setMatrixAt(i, _mat4);
    }
    this.mistMesh.instanceMatrix.needsUpdate = true;

    // 6. Sync fine ice dust & subtle ambient frost-crackle sparkle (< 3 Hz)
    const sparkleWave =
      0.82 + 0.18 * Math.sin(elapsedSec * Math.PI * 2 * GLACIAL_FREQUENCIES_HZ.frostSparkle);
    this.dustMat.opacity = snap.dustOpacity * sparkleWave;
    const arr = this.dustPosAttr.array as Float32Array;
    for (let i = 0; i < sim.dust.length; i++) {
      const d = sim.dust[i];
      const floatOff = d.isAmbientSparkle
        ? Math.sin(elapsedSec * Math.PI * 2 * GLACIAL_FREQUENCIES_HZ.microSway + d.phase) * 0.06
        : 0;
      arr[i * 3] = glacialMetersToScene(d.x);
      arr[i * 3 + 1] = GLACIAL_PHYSICS.tableTopYScene + glacialMetersToScene(d.y) + floatOff;
      arr[i * 3 + 2] = glacialMetersToScene(d.z);
    }
    this.dustPosAttr.needsUpdate = true;

    // 7. Sync LOW / software-GL frosted overlay fallback quad when postShader is disabled
    if (this.fallbackQuad && this.fallbackMat) {
      const activeOverlay =
        snap.frostProgress > 0.005 ||
        snap.whiteoutOpacity > 0.005 ||
        snap.crackPrecursor > 0.005;
      this.fallbackQuad.visible = activeOverlay;
      if (activeOverlay) {
        this.fallbackMat.uniforms.uFrostProgress.value = snap.frostProgress;
        this.fallbackMat.uniforms.uWhiteout.value = snap.whiteoutOpacity;
        this.fallbackMat.uniforms.uCrackProgress.value = snap.crackProgress;
        this.fallbackMat.uniforms.uCrackPrecursor.value = snap.crackPrecursor;
      }
    }
  }

  dispose(): void {
    this.textures.dispose();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.root.clear();
  }
}
