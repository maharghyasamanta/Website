/**
 * Three.js scene graph for "Emerald Sovereign" (7 draw calls <= 8, well under 25,000 tris):
 * 1. Dim throne-room obsidian dome backdrop (ShaderMaterial)
 * 2. Cracked dark basalt/obsidian tabletop slab flush at SODA_CAN_MIN_Y_SCENE (-1.28)
 * 3. Tight dark + soft wide dual contact shadow under the can
 * 4. 3 curved forged-iron armor plates strictly on the back half (InstancedMesh, derived
 *    from SODA_CAN_BODY_POINTS lathe profile; emerald emissive crack map synced in same frame)
 * 5. Original geometric sigil rune-motes hovering outside front corridor (1 InstancedMesh draw)
 * 6. Low emerald-tinted mist wisps pooling around can base (1 InstancedMesh draw)
 * 7. Transient hot spark-orange shower (Points, intro only — hidden once settled)
 */
import * as THREE from 'three';
import {
  EMERALD_FREQUENCIES_HZ,
  EMERALD_LIGHTING,
  EMERALD_PALETTE,
  EMERALD_PHYSICS,
  EMERALD_PLATING_SPEC,
  emeraldMetersToScene,
  type EmeraldTierSpec,
} from './config';
import { SODA_CAN_BODY_POINTS } from '../skins/config';
import { createEmeraldTexturePack, type EmeraldTexturePack } from './textures';
import type { EmeraldPhysicsSimulation, EmeraldTimelineSnapshot } from './simulation';

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

export interface EmeraldSceneRigOptions {
  spec: EmeraldTierSpec;
  isSoftwareGl: boolean;
  maxAniso: number;
}

export class EmeraldSceneRig {
  public readonly root = new THREE.Group();
  public readonly textures: EmeraldTexturePack;

  private readonly spec: EmeraldTierSpec;
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];

  private readonly coolKeyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly emeraldLeftLight: THREE.PointLight;
  private readonly emeraldRightLight: THREE.PointLight;
  private readonly sparkLight: THREE.PointLight;

  private readonly backdropMat: THREE.ShaderMaterial;
  private readonly platesMesh: THREE.InstancedMesh;
  private readonly platesMat: THREE.MeshStandardMaterial;
  private readonly runesMesh: THREE.InstancedMesh;
  private readonly runesMat: THREE.ShaderMaterial;
  private readonly runeAlphaAttr: THREE.InstancedBufferAttribute;
  private readonly mistMesh: THREE.InstancedMesh;
  private readonly mistMat: THREE.MeshBasicMaterial;
  private readonly sparkPoints: THREE.Points;
  private readonly sparkMat: THREE.PointsMaterial;
  private readonly sparkPosAttr: THREE.BufferAttribute;
  private readonly tableMat: THREE.MeshStandardMaterial;

  constructor(options: EmeraldSceneRigOptions) {
    this.spec = options.spec;
    this.root.name = 'emerald-sovereign-rig';

    this.textures = createEmeraldTexturePack(
      options.spec.textureMaxSize,
      options.maxAniso
    );

    // 1. Shared throne-room lighting plan (cool dim fill + dominant emerald crack-light + intro spark accent)
    this.coolKeyLight = new THREE.DirectionalLight(
      EMERALD_LIGHTING.coolKeyColorHex,
      EMERALD_LIGHTING.coolKeyIntensity
    );
    this.coolKeyLight.position.set(
      EMERALD_LIGHTING.coolKeyDir[0] * 7.5,
      EMERALD_LIGHTING.coolKeyDir[1] * 7.5,
      EMERALD_LIGHTING.coolKeyDir[2] * 7.5
    );
    this.coolKeyLight.castShadow = !options.isSoftwareGl;
    this.coolKeyLight.shadow.mapSize.set(options.spec.shadowMapSize, options.spec.shadowMapSize);
    this.coolKeyLight.shadow.camera.near = 1;
    this.coolKeyLight.shadow.camera.far = 20;
    this.coolKeyLight.shadow.camera.left = -3.6;
    this.coolKeyLight.shadow.camera.right = 3.6;
    this.coolKeyLight.shadow.camera.top = 3.6;
    this.coolKeyLight.shadow.camera.bottom = -3.6;
    this.coolKeyLight.shadow.bias = -0.0005;
    this.coolKeyLight.shadow.normalBias = 0.02;
    this.root.add(this.coolKeyLight);

    this.hemiLight = new THREE.HemisphereLight(
      EMERALD_LIGHTING.hemiSkyHex,
      EMERALD_LIGHTING.hemiGroundHex,
      EMERALD_LIGHTING.hemiIntensity
    );
    this.root.add(this.hemiLight);

    this.emeraldLeftLight = new THREE.PointLight(
      EMERALD_LIGHTING.emeraldColorHex,
      EMERALD_LIGHTING.emeraldIdleMinIntensity,
      8.5,
      1.65
    );
    this.emeraldLeftLight.position.set(
      EMERALD_LIGHTING.emeraldLightPos[0],
      EMERALD_LIGHTING.emeraldLightPos[1],
      EMERALD_LIGHTING.emeraldLightPos[2]
    );
    this.root.add(this.emeraldLeftLight);

    this.emeraldRightLight = new THREE.PointLight(
      EMERALD_LIGHTING.emeraldColorHex,
      EMERALD_LIGHTING.emeraldIdleMinIntensity * 0.85,
      8.0,
      1.65
    );
    this.emeraldRightLight.position.set(
      EMERALD_LIGHTING.emeraldRightLightPos[0],
      EMERALD_LIGHTING.emeraldRightLightPos[1],
      EMERALD_LIGHTING.emeraldRightLightPos[2]
    );
    this.root.add(this.emeraldRightLight);

    // Transient spark-orange accent — strictly 0 outside forging impacts
    this.sparkLight = new THREE.PointLight(
      EMERALD_LIGHTING.sparkAccentHex,
      0,
      6.5,
      1.8
    );
    this.sparkLight.position.set(0.0, 0.35, -0.78);
    this.root.add(this.sparkLight);

    // Draw call 1: Dim throne-room obsidian dome backdrop with emerald practical bounce
    const bgGeo = new THREE.SphereGeometry(26, 24, 18);
    this.backdropMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#06090D') },
        uMid: { value: new THREE.Color('#0C1318') },
        uHorizon: { value: new THREE.Color('#132122') },
        uEmeraldBounce: { value: new THREE.Color(EMERALD_PALETTE.emeraldCore) },
        uSparkTint: { value: new THREE.Color(EMERALD_PALETTE.sparkHot) },
        uEmeraldStrength: { value: 0.22 },
        uSparkStrength: { value: 0.0 },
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
        uniform vec3 uEmeraldBounce;
        uniform vec3 uSparkTint;
        uniform float uEmeraldStrength;
        uniform float uSparkStrength;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.32, 0.62, h));
          col = mix(col, uTop, smoothstep(0.60, 0.94, h));
          // Subtle emerald practical spill behind the armored back half
          float emSpot = pow(max(0.0, dot(vDir, normalize(vec3(0.0, -0.05, -1.0)))), 5.0);
          col += uEmeraldBounce * emSpot * uEmeraldStrength;
          // Transient warm spark-orange spill only during forging slams
          col += uSparkTint * emSpot * uSparkStrength * 0.28;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.geos.push(bgGeo);
    this.mats.push(this.backdropMat);
    const bgMesh = new THREE.Mesh(bgGeo, this.backdropMat);
    bgMesh.renderOrder = -10;
    this.root.add(bgMesh);

    // Draw call 2: Cracked dark basalt / obsidian tabletop slab flush at -1.28
    const tableGeo = new THREE.CylinderGeometry(8.2, 8.6, 0.24, 48);
    this.tableMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#D8E2E0'),
      map: this.textures.obsidianAlbedoMap,
      bumpMap: this.textures.obsidianBumpMap,
      bumpScale: 0.036,
      roughnessMap: this.textures.obsidianRoughnessMap,
      roughness: 0.72,
      metalness: 0.14,
      emissive: new THREE.Color(EMERALD_PALETTE.emeraldDeep),
      emissiveIntensity: 0.06,
    });
    this.geos.push(tableGeo);
    this.mats.push(this.tableMat);
    const tableMesh = new THREE.Mesh(tableGeo, this.tableMat);
    tableMesh.position.y = EMERALD_PHYSICS.tableTopYScene - 0.12;
    tableMesh.receiveShadow = !options.isSoftwareGl;
    this.root.add(tableMesh);

    // Draw call 3: Tight dark + wide soft dual contact shadow beneath the can
    const shadowGeo = new THREE.PlaneGeometry(2.75, 2.75);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadowMap,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.geos.push(shadowGeo);
    this.mats.push(shadowMat);
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0.06, EMERALD_PHYSICS.tableTopYScene + 0.004, -0.05);
    this.root.add(shadowMesh);

    // Draw call 4: 3 curved hand-forged dark iron armor plates covering the back half
    // Built directly from canonical SODA_CAN_BODY_POINTS lathe profile with beveled forged lips.
    const offset = EMERALD_PLATING_SPEC.plateRadialOffsetScene;
    const thick = EMERALD_PLATING_SPEC.plateThicknessScene;
    const plateProfile: THREE.Vector2[] = [];
    // Slight inward beveled lip at bottom
    const pFirst = SODA_CAN_BODY_POINTS[0];
    plateProfile.push(new THREE.Vector2(pFirst.r + offset * 0.45, pFirst.y + 0.05));
    for (let i = 0; i < SODA_CAN_BODY_POINTS.length; i++) {
      const p = SODA_CAN_BODY_POINTS[i];
      // Trim slightly inside bottom/top chime so the plate hugs the cylindrical barrel naturally
      const y = i === 0 ? p.y + 0.08 : i === SODA_CAN_BODY_POINTS.length - 1 ? p.y - 0.04 : p.y;
      plateProfile.push(new THREE.Vector2(p.r + offset + thick * 0.5, y));
    }
    const pLast = SODA_CAN_BODY_POINTS[SODA_CAN_BODY_POINTS.length - 1];
    plateProfile.push(new THREE.Vector2(pLast.r + offset * 0.45, pLast.y - 0.02));

    const plateArc = EMERALD_PLATING_SPEC.arcPerPlateRad;
    // LatheGeometry: phi=0 points along +Z; center arc on +Z then rotate each instance to back half
    const plateGeo = new THREE.LatheGeometry(
      plateProfile,
      16,
      -plateArc * 0.5,
      plateArc
    );
    plateGeo.computeVertexNormals();

    this.platesMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#CFD7DF'),
      map: this.textures.ironAlbedoMap,
      bumpMap: this.textures.ironBumpMap,
      bumpScale: 0.042,
      roughnessMap: this.textures.ironRoughnessMap,
      roughness: 0.58,
      metalness: 0.86,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveMap: this.textures.ironCrackEmissiveMap,
      emissiveIntensity: 0.0,
      side: THREE.DoubleSide,
    });
    this.geos.push(plateGeo);
    this.mats.push(this.platesMat);
    this.platesMesh = new THREE.InstancedMesh(
      plateGeo,
      this.platesMat,
      EMERALD_PLATING_SPEC.plateCount
    );
    this.platesMesh.castShadow = !options.isSoftwareGl;
    this.platesMesh.receiveShadow = !options.isSoftwareGl;
    this.platesMesh.frustumCulled = false;
    this.root.add(this.platesMesh);

    // Draw call 5: Slow-drifting original geometric sigil rune-motes (2x2 atlas in 1 draw call)
    const runeGeo = new THREE.PlaneGeometry(0.24, 0.24);
    const tileArray = new Float32Array(options.spec.runeMoteCount);
    const alphaArray = new Float32Array(options.spec.runeMoteCount);
    for (let i = 0; i < options.spec.runeMoteCount; i++) {
      tileArray[i] = i % 4;
      alphaArray[i] = 0;
    }
    runeGeo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tileArray, 1));
    this.runeAlphaAttr = new THREE.InstancedBufferAttribute(alphaArray, 1);
    runeGeo.setAttribute('aAlpha', this.runeAlphaAttr);

    this.runesMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        tSigil: { value: this.textures.sigilAtlasMap },
        uTint: { value: new THREE.Color(EMERALD_PALETTE.emeraldBright) },
      },
      vertexShader: /* glsl */ `
        attribute float aTile;
        attribute float aAlpha;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          float tx = mod(aTile, 2.0);
          float ty = floor(aTile / 2.0);
          vUv = uv * 0.5 + vec2(tx * 0.5, ty * 0.5);
          vAlpha = aAlpha;
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSigil;
        uniform vec3 uTint;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec4 tex = texture2D(tSigil, vUv);
          float a = tex.a * vAlpha;
          if (a <= 0.01) discard;
          gl_FragColor = vec4(mix(tex.rgb, uTint, 0.35), a);
        }
      `,
    });
    this.geos.push(runeGeo);
    this.mats.push(this.runesMat);
    this.runesMesh = new THREE.InstancedMesh(
      runeGeo,
      this.runesMat,
      options.spec.runeMoteCount
    );
    this.runesMesh.frustumCulled = false;
    this.runesMesh.renderOrder = 3;
    this.root.add(this.runesMesh);

    // Draw call 6: Thin emerald-tinted mist pooling low around the can's base
    const mistGeo = new THREE.PlaneGeometry(1.0, 0.58);
    this.mistMat = new THREE.MeshBasicMaterial({
      map: this.textures.mistSpriteMap,
      color: new THREE.Color('#27B580'),
      transparent: true,
      opacity: 0.28,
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

    // Draw call 7: Forging spark-orange shower (Points, strictly intro only)
    const sparkGeo = new THREE.BufferGeometry();
    const sparkPositions = new Float32Array(options.spec.sparkCount * 3);
    this.sparkPosAttr = new THREE.BufferAttribute(sparkPositions, 3);
    sparkGeo.setAttribute('position', this.sparkPosAttr);
    this.sparkMat = new THREE.PointsMaterial({
      map: this.textures.sparkSpriteMap,
      color: new THREE.Color(EMERALD_PALETTE.sparkTip),
      size: 0.14,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.geos.push(sparkGeo);
    this.mats.push(this.sparkMat);
    this.sparkPoints = new THREE.Points(sparkGeo, this.sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.sparkPoints.renderOrder = 6;
    this.sparkPoints.visible = false;
    this.root.add(this.sparkPoints);
  }

  sync(
    sim: EmeraldPhysicsSimulation,
    snap: EmeraldTimelineSnapshot,
    elapsedSec: number,
    camera: THREE.Camera
  ): void {
    // Calm arcane emerald breathing (< 3 Hz)
    const breathe =
      0.86 +
      0.14 * Math.sin(elapsedSec * Math.PI * 2 * EMERALD_FREQUENCIES_HZ.crackBreathe) +
      0.04 * Math.sin(elapsedSec * Math.PI * 2 * EMERALD_FREQUENCIES_HZ.crackRipple);
    const emeraldPower = snap.crackGlow * breathe;

    // 1. Sync shared lights & material glow in the EXACT same frame (REALISM_RULES §1)
    const lightIntensity =
      EMERALD_LIGHTING.emeraldBaseIntensity * emeraldPower;
    this.emeraldLeftLight.intensity = lightIntensity;
    this.emeraldRightLight.intensity = lightIntensity * 0.85;
    this.sparkLight.intensity = EMERALD_LIGHTING.sparkAccentPeakIntensity * snap.sparkFlash;

    this.backdropMat.uniforms.uEmeraldStrength.value = 0.08 + emeraldPower * 0.24;
    this.backdropMat.uniforms.uSparkStrength.value = snap.sparkFlash;
    this.tableMat.emissiveIntensity = 0.03 + emeraldPower * 0.12;
    this.platesMat.emissiveIntensity = emeraldPower * 2.25 + snap.sparkFlash * 0.4;

    // 2. Sync 3 curved forged-iron plates on the back half
    for (let i = 0; i < sim.plates.length; i++) {
      const p = sim.plates[i];
      if (!p.visible) {
        _scale.set(0, 0, 0);
        _pos.set(0, -100, 0);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        this.platesMesh.setMatrixAt(i, _mat4);
        continue;
      }
      const radOut = emeraldMetersToScene(p.radialOffsetM);
      const shake =
        p.settleShake > 0.01
          ? Math.sin(elapsedSec * 65 + i * 2.1) * p.settleShake * 0.028
          : 0;
      const dist = radOut + shake;
      _pos.set(
        Math.sin(p.targetAzimuthRad) * dist,
        0,
        Math.cos(p.targetAzimuthRad) * dist
      );
      _euler.set(0, p.targetAzimuthRad, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      this.platesMesh.setMatrixAt(i, _mat4);
    }
    this.platesMesh.instanceMatrix.needsUpdate = true;

    // 3. Sync original geometric sigil rune-motes hovering beside/behind can
    const alphaArr = this.runeAlphaAttr.array as Float32Array;
    for (let i = 0; i < sim.runes.length; i++) {
      const r = sim.runes[i];
      const igniteProgress = Math.max(
        0,
        Math.min(1, (snap.runeIgnition - r.igniteAt) / 0.28)
      );
      const pulse =
        0.74 +
        0.26 *
          Math.sin(elapsedSec * Math.PI * 2 * EMERALD_FREQUENCIES_HZ.runePulse + r.bobPhase);
      alphaArr[i] = igniteProgress * pulse * 0.92;

      if (alphaArr[i] <= 0.01) {
        _scale.set(0, 0, 0);
        _pos.set(0, -100, 0);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        this.runesMesh.setMatrixAt(i, _mat4);
        continue;
      }

      // Gentle bounded sway strictly keeping motes outside the front ±55° label safe corridor
      const sway =
        Math.sin(elapsedSec * Math.PI * 2 * EMERALD_FREQUENCIES_HZ.runeOrbit + r.bobPhase) * 0.16;
      const az = r.orbitAngleRad + sway;
      const radScene = emeraldMetersToScene(r.orbitRadiusM);
      const yScene =
        EMERALD_PHYSICS.tableTopYScene +
        emeraldMetersToScene(r.baseYM) +
        Math.sin(elapsedSec * Math.PI * 2 * EMERALD_FREQUENCIES_HZ.runeBob + r.bobPhase) * 0.075;

      _pos.set(Math.sin(az) * radScene, yScene, Math.cos(az) * radScene);
      _quat.copy(camera.quaternion);
      const sc = r.scale * (0.75 + 0.25 * igniteProgress);
      _scale.set(sc, sc, 1);
      _mat4.compose(_pos, _quat, _scale);
      this.runesMesh.setMatrixAt(i, _mat4);
    }
    this.runesMesh.instanceMatrix.needsUpdate = true;
    this.runeAlphaAttr.needsUpdate = true;

    // 4. Sync emerald-tinted mist pooling low around the can base
    this.mistMat.opacity = 0.04 + snap.mistOpacity * (0.28 + emeraldPower * 0.10);
    for (let i = 0; i < sim.mist.length; i++) {
      const m = sim.mist[i];
      const driftX =
        Math.sin(elapsedSec * Math.PI * 2 * EMERALD_FREQUENCIES_HZ.mistDrift + m.phase) *
        0.52 *
        m.driftSign;
      const liftY =
        Math.cos(elapsedSec * Math.PI * 2 * (EMERALD_FREQUENCIES_HZ.mistDrift * 0.8) + m.phase) *
        0.06;
      _pos.set(m.baseX + driftX, m.baseY + liftY, m.baseZ);
      _quat.copy(camera.quaternion);
      const sx = m.scale * (0.95 + snap.mistOpacity * 0.18);
      _scale.set(sx, sx * 0.62, 1);
      _mat4.compose(_pos, _quat, _scale);
      this.mistMesh.setMatrixAt(i, _mat4);
    }
    this.mistMesh.instanceMatrix.needsUpdate = true;

    // 5. Sync transient forging spark-orange shower (hidden once settled)
    let anyActiveSpark = false;
    const arr = this.sparkPosAttr.array as Float32Array;
    for (let i = 0; i < sim.sparks.length; i++) {
      const sp = sim.sparks[i];
      if (!sp.active) {
        arr[i * 3] = 0;
        arr[i * 3 + 1] = -100;
        arr[i * 3 + 2] = 0;
      } else {
        anyActiveSpark = true;
        arr[i * 3] = emeraldMetersToScene(sp.x);
        arr[i * 3 + 1] = EMERALD_PHYSICS.tableTopYScene + emeraldMetersToScene(sp.y);
        arr[i * 3 + 2] = emeraldMetersToScene(sp.z);
      }
    }
    this.sparkPoints.visible = anyActiveSpark;
    if (anyActiveSpark) {
      this.sparkPosAttr.needsUpdate = true;
      this.sparkMat.opacity = Math.max(0.35, 0.95 * (snap.inIntro ? 1 : 0));
    }
  }

  getSpec(): EmeraldTierSpec {
    return this.spec;
  }

  dispose(): void {
    this.textures.dispose();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.root.clear();
  }
}
