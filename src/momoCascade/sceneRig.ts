/**
 * Night street-stall 3D scene rig for "Chilli Oil Cascade" (HOLO skin).
 * Builds:
 * - Dark weathered stall counter with warm key (3200 K) & cool night rim (7200 K)
 * - 3-tier woven bamboo steamer (#c9a66b) with spring-lifted lid
 * - Overhead iron rail carrying 6x14 Verlet dried chilli strings
 * - Warm bokeh string lights
 * - Match-cut billowing warm steam burst
 * - Tilting oil pour bowl + scrolling-normal chilli-oil ribbon + growing oil pool decal
 * - Instanced ballistic oil droplets, splash crowns, chilli flakes, sesame, onion rings, coriander
 * - Subtle base flame-glow flicker capped strictly < 3 Hz (1.45 Hz)
 */
import * as THREE from 'three';
import { MOMO_PLATE } from '../skins/config';
import { MOMO_PHYSICS } from './config';
import {
  mulberry32,
  type MomoCascadeSimulation,
  type MomoTimelineSnapshot,
} from './simulation';
import { createMomoCascadeTexturePack, type MomoCascadeTexturePack } from './textures';

const _dummy = new THREE.Object3D();
const _cOil = new THREE.Color('#b62812');
const _cSplash = new THREE.Color('#dc3a1c');
const _cFlake = new THREE.Color('#7a1609');
const _cSesame = new THREE.Color('#d9b678');
const _cOnion = new THREE.Color('#86b83c');
const _cCoriander = new THREE.Color('#3f8a35');
const _cWetTarget = new THREE.Color('#9a2210');

export class MomoCascadeSceneRig {
  readonly root = new THREE.Group();
  readonly texPack: MomoCascadeTexturePack;

  private readonly steamerGroup = new THREE.Group();
  private readonly steamerLidGroup = new THREE.Group();
  private readonly pourGroup = new THREE.Group();
  private readonly pourBowlGroup = new THREE.Group();
  private readonly oilRibbonMesh: THREE.Mesh;
  private readonly oilPoolMesh: THREE.Mesh;
  private readonly oilPoolMat: THREE.MeshPhysicalMaterial;
  private readonly particleInst: THREE.InstancedMesh;
  private readonly steamSprites: Array<{ mesh: THREE.Sprite; baseX: number; baseZ: number; phase: number; speed: number }> = [];
  private readonly burstSprites: THREE.Sprite[] = [];
  private readonly strandMeshes: THREE.Mesh[] = [];
  private readonly strandGeos: THREE.CylinderGeometry[] = [];
  private readonly flameLight: THREE.PointLight;
  private readonly bokehGroup = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly maxParticles: number;
  private readonly basePlateY = -0.18;

  private readonly momoWetTargets: Array<{ mat: THREE.MeshPhysicalMaterial; origColor: THREE.Color; origRough: number; origCoat: number }> = [];

  constructor(options: {
    maxParticles: number;
    isSoftwareGl: boolean;
    momoMaterials?: THREE.MeshPhysicalMaterial[];
    plateVisibleToggle?: (visible: boolean) => void;
  }) {
    this.maxParticles = options.maxParticles;
    this.root.name = 'momo-cascade-stage';
    this.texPack = createMomoCascadeTexturePack();
    const rng = mulberry32(7331);

    // Snapshot momo base materials for wetness transition 0 -> 1
    if (options.momoMaterials) {
      for (const m of options.momoMaterials) {
        this.momoWetTargets.push({
          mat: m,
          origColor: m.color.clone(),
          origRough: m.roughness,
          origCoat: m.clearcoat,
        });
      }
    }

    // 1. Lighting plan: warm tungsten key (3200 K upper-left), cool night air fill (7200 K), flame glow
    const keyLight = new THREE.DirectionalLight(0xffcfa0, 2.2);
    keyLight.position.set(-2.6, 4.4, 2.4);
    keyLight.castShadow = !options.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    const fillLight = new THREE.HemisphereLight(0x8aa8d6, 0x3b1f14, 0.72);
    this.flameLight = new THREE.PointLight(0xff6b24, 1.35, 6.5, 2.0);
    this.flameLight.position.set(-0.35, 0.28, -0.45);
    this.root.add(keyLight, fillLight, this.flameLight);

    // 2. Dark weathered timber night-stall counter
    const counterGeo = new THREE.BoxGeometry(10.5, 0.36, 7.2);
    const counterMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.texPack.counterMap,
      roughnessMap: this.texPack.counterRoughnessMap,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.45,
    });
    const counterMesh = new THREE.Mesh(counterGeo, counterMat);
    counterMesh.position.set(0, this.basePlateY - 0.19, -0.4);
    counterMesh.receiveShadow = !options.isSoftwareGl;
    this.root.add(counterMesh);
    this.disposables.push(counterGeo, counterMat);

    // Night alley back panel
    const backGeo = new THREE.PlaneGeometry(14, 8);
    const backMat = new THREE.MeshBasicMaterial({ color: 0x0d0909 });
    const backMesh = new THREE.Mesh(backGeo, backMat);
    backMesh.position.set(0, 2.2, -3.5);
    this.root.add(backMesh);
    this.disposables.push(backGeo, backMat);

    // 3. Warm bokeh string lights across top background
    const bulbMat = new THREE.SpriteMaterial({
      map: this.texPack.bokehDiscMap,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.85,
    });
    this.disposables.push(bulbMat);
    for (let i = 0; i < 9; i++) {
      const u = i / 8;
      const x = -3.6 + u * 7.2;
      const y = 2.45 - Math.sin(u * Math.PI) * 0.42;
      const z = -2.45 - (rng() - 0.5) * 0.6;
      const sp = new THREE.Sprite(bulbMat);
      sp.position.set(x, y, z);
      const sz = 0.55 + rng() * 0.42;
      sp.scale.set(sz, sz, 1);
      this.bokehGroup.add(sp);
    }
    this.root.add(this.bokehGroup);

    // 4. Overhead iron rail holding 6x14 Verlet hanging chilli strings
    const railGeo = new THREE.CylinderGeometry(0.032, 0.032, 5.4, 12);
    railGeo.rotateZ(Math.PI / 2);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x222326,
      metalness: 0.85,
      roughness: 0.48,
    });
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.position.set(0, 2.68, -1.72);
    this.root.add(railMesh);
    this.disposables.push(railGeo, railMat);

    const chilliPodMat = new THREE.MeshStandardMaterial({
      color: 0x9c1e10,
      roughness: 0.36,
      metalness: 0.02,
      emissive: 0x2a0502,
      emissiveIntensity: 0.15,
    });
    this.disposables.push(chilliPodMat);
    const totalPods = MOMO_PHYSICS.verletStrandCount * (MOMO_PHYSICS.verletNodesPerStrand - 1);
    for (let i = 0; i < totalPods; i++) {
      const g = new THREE.CylinderGeometry(0.012, 0.028, 0.095, 7);
      const m = new THREE.Mesh(g, chilliPodMat);
      this.root.add(m);
      this.strandMeshes.push(m);
      this.strandGeos.push(g);
      this.disposables.push(g);
    }

    // 5. Three-tier woven bamboo steamer (#c9a66b) for Shots 1–3
    const bambooMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.texPack.bambooMap,
      normalMap: this.texPack.bambooNormalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.55,
    });
    const tierGeo = new THREE.CylinderGeometry(1.18, 1.18, 0.46, 40, 1, false);
    const rimGeo = new THREE.TorusGeometry(1.19, 0.042, 10, 44);
    rimGeo.rotateX(Math.PI / 2);
    const lidGeo = new THREE.CylinderGeometry(1.20, 1.20, 0.16, 40);
    const lidDomeGeo = new THREE.SphereGeometry(1.18, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.25);
    const handleGeo = new THREE.TorusGeometry(0.18, 0.032, 8, 18, Math.PI);

    for (let tier = 0; tier < 3; tier++) {
      const tMesh = new THREE.Mesh(tierGeo, bambooMat);
      tMesh.position.y = 0.23 + tier * 0.46;
      tMesh.castShadow = !options.isSoftwareGl;
      tMesh.receiveShadow = !options.isSoftwareGl;
      const rMesh = new THREE.Mesh(rimGeo, bambooMat);
      rMesh.position.y = 0.44 + tier * 0.46;
      this.steamerGroup.add(tMesh, rMesh);
    }
    const lidBase = new THREE.Mesh(lidGeo, bambooMat);
    const lidDome = new THREE.Mesh(lidDomeGeo, bambooMat);
    lidDome.position.y = -0.78;
    const lidHandle = new THREE.Mesh(handleGeo, bambooMat);
    lidHandle.position.y = 0.22;
    this.steamerLidGroup.add(lidBase, lidDome, lidHandle);
    this.steamerLidGroup.position.set(0, 1.44, 0);
    this.steamerGroup.add(this.steamerLidGroup);
    this.steamerGroup.position.y = this.basePlateY;
    this.root.add(this.steamerGroup);
    this.disposables.push(bambooMat, tierGeo, rimGeo, lidGeo, lidDomeGeo, handleGeo);

    // 6. Tilting oil pour bowl + scrolling-normal ribbon stream (Shot 4)
    const pourBowlGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.24, 0),
        new THREE.Vector2(0.38, 0.16),
        new THREE.Vector2(0.42, 0.30),
        new THREE.Vector2(0.36, 0.30),
        new THREE.Vector2(0.28, 0.10),
        new THREE.Vector2(0, 0.06),
      ],
      32
    );
    const pourBowlMat = new THREE.MeshStandardMaterial({
      color: 0xa46f56,
      roughness: 0.80,
      metalness: 0.0,
    });
    const pourBowlMesh = new THREE.Mesh(pourBowlGeo, pourBowlMat);
    this.pourBowlGroup.add(pourBowlMesh);
    this.pourBowlGroup.position.set(-0.92, 1.18, 0.16);

    const ribbonGeo = new THREE.CylinderGeometry(0.055, 0.088, 1.18, 18, 10, true);
    ribbonGeo.translate(0, -0.59, 0);
    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: 0xb82410,
      normalMap: this.texPack.oilNormalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.10,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.47,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    this.oilRibbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    this.oilRibbonMesh.position.set(-0.56, 1.08, 0.15);
    this.oilRibbonMesh.rotation.z = 0.42;
    this.pourGroup.add(this.pourBowlGroup, this.oilRibbonMesh);
    this.root.add(this.pourGroup);
    this.disposables.push(pourBowlGeo, pourBowlMat, ribbonGeo, ribbonMat);

    // 7. Volume-conserving expanding chilli oil pool decal on slate plate
    const poolGeo = new THREE.CircleGeometry(1, 44);
    poolGeo.rotateX(-Math.PI / 2);
    this.oilPoolMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.texPack.oilPoolMap,
      roughness: 0.09,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.47,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.oilPoolMesh = new THREE.Mesh(poolGeo, this.oilPoolMat);
    this.oilPoolMesh.position.set(0.04, this.basePlateY + MOMO_PLATE.topY + 0.006, 0.02);
    this.oilPoolMesh.scale.setScalar(0.01);
    this.root.add(this.oilPoolMesh);
    this.disposables.push(poolGeo, this.oilPoolMat);

    // 8. Instanced pool for ballistic oil droplets, splash crowns & garnish scatter
    const pGeo = new THREE.SphereGeometry(1, 8, 6);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.04,
    });
    this.particleInst = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleInst.frustumCulled = false;
    for (let i = 0; i < this.maxParticles; i++) {
      _dummy.position.set(0, -20, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, _dummy.matrix);
      this.particleInst.setColorAt(i, _cOil);
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
    this.root.add(this.particleInst);
    this.disposables.push(pGeo, pMat);

    // 9. Warm ambient steam sprites + Shot 3 match-cut steam burst
    for (let i = 0; i < 18; i++) {
      const sMat = new THREE.SpriteMaterial({
        map: this.texPack.steamPuffMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.0,
      });
      const sp = new THREE.Sprite(sMat);
      const bx = (rng() - 0.5) * 1.45;
      const bz = (rng() - 0.5) * 1.15;
      this.root.add(sp);
      this.steamSprites.push({
        mesh: sp,
        baseX: bx,
        baseZ: bz,
        phase: i / 18,
        speed: 0.22 + rng() * 0.14,
      });
      this.disposables.push(sMat);
    }

    for (let i = 0; i < 8; i++) {
      const bMat = new THREE.SpriteMaterial({
        map: this.texPack.steamPuffMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.0,
      });
      const sp = new THREE.Sprite(bMat);
      sp.position.set((rng() - 0.5) * 1.6, 0.75 + rng() * 0.9, 0.45 + rng() * 0.8);
      sp.scale.setScalar(3.4 + rng() * 1.4);
      this.root.add(sp);
      this.burstSprites.push(sp);
      this.disposables.push(bMat);
    }
  }

  update(
    snap: MomoTimelineSnapshot,
    sim: MomoCascadeSimulation,
    elapsedSec: number,
    steamCount: number,
    enableOilGlint: boolean
  ): void {
    // Flame-glow practical flicker strictly < 3 Hz (1.45 Hz)
    this.flameLight.intensity = 1.25 + Math.sin(elapsedSec * MOMO_PHYSICS.flameFlickerHz * Math.PI * 2) * 0.22;

    // Steamer visibility + spring-lifted lid
    this.steamerGroup.visible = snap.steamerVisible;
    this.steamerLidGroup.position.set(snap.lidLift * 0.85, 1.44 + snap.lidLift * 0.95, -snap.lidLift * 0.55);
    this.steamerLidGroup.rotation.set(snap.lidTiltRad * 0.35, snap.lidTiltRad * 0.6, -snap.lidTiltRad);

    // Tilting oil bowl & scrolling normal ribbon
    this.pourGroup.visible = snap.platedVisible && (snap.bowlTiltRad > 0.01 || snap.pourActive);
    this.pourBowlGroup.rotation.z = -snap.bowlTiltRad;
    this.oilRibbonMesh.visible = snap.pourActive;
    if (snap.pourActive) {
      this.oilRibbonMesh.scale.set(snap.pourStrength, 1, snap.pourStrength);
      this.texPack.oilNormalMap.offset.y -= 0.045;
    }

    // Expanding volume-conserving chilli oil pool decal
    if (snap.oilPoolRadius > 0.01 && snap.platedVisible) {
      this.oilPoolMesh.visible = true;
      this.oilPoolMesh.scale.set(snap.oilPoolRadius, 1, snap.oilPoolRadius * 0.94);
      this.oilPoolMat.opacity = Math.min(0.88, snap.wetness * 0.92);
    } else {
      this.oilPoolMesh.visible = false;
    }

    // Glaze wetness ramp 0 -> 1 (satin -> fresh glossy chilli oil coat)
    for (let i = 0; i < this.momoWetTargets.length; i++) {
      const t = this.momoWetTargets[i];
      t.mat.color.copy(t.origColor).lerp(_cWetTarget, snap.wetness * 0.36);
      t.mat.roughness = THREE.MathUtils.lerp(t.origRough, 0.24, snap.wetness);
      t.mat.clearcoat = enableOilGlint ? THREE.MathUtils.lerp(t.origCoat, 0.72, snap.wetness) : 0.35;
      t.mat.clearcoatRoughness = THREE.MathUtils.lerp(0.35, 0.16, snap.wetness);
    }

    // Match cut steam burst
    for (let i = 0; i < this.burstSprites.length; i++) {
      const sp = this.burstSprites[i];
      sp.visible = snap.steamBurstAlpha > 0.01;
      (sp.material as THREE.SpriteMaterial).opacity = snap.steamBurstAlpha * 0.72;
    }

    // Ambient warm steam wisps
    for (let i = 0; i < this.steamSprites.length; i++) {
      const s = this.steamSprites[i];
      if (i >= steamCount) {
        s.mesh.visible = false;
        continue;
      }
      s.mesh.visible = true;
      const u = (elapsedSec * s.speed + s.phase) % 1;
      s.mesh.position.set(
        s.baseX + Math.sin(elapsedSec * 0.8 + i) * 0.18 + u * 0.22,
        (snap.steamerVisible ? 0.55 : 0.15) + u * 1.65,
        s.baseZ + Math.cos(elapsedSec * 0.6 + i * 1.3) * 0.12
      );
      const sc = 0.75 + u * 1.15;
      s.mesh.scale.set(sc, sc, 1);
      const peakOp = snap.steamerVisible ? 0.28 : 0.15;
      (s.mesh.material as THREE.SpriteMaterial).opacity = Math.sin(u * Math.PI) * peakOp;
    }

    // Sync instanced ballistic droplets & garnish particles
    const count = Math.min(this.maxParticles, sim.droplets.length);
    for (let i = 0; i < count; i++) {
      const p = sim.droplets[i];
      if (!p.active) {
        _dummy.position.set(0, -20, 0);
        _dummy.scale.setScalar(0);
      } else {
        _dummy.position.set(p.x, this.basePlateY + p.y, p.z);
        _dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
        if (p.kind === 'oil' || p.kind === 'splash') {
          _dummy.scale.set(p.scale, p.scale * 1.45, p.scale);
          this.particleInst.setColorAt(i, p.kind === 'oil' ? _cOil : _cSplash);
        } else if (p.kind === 'flake') {
          _dummy.scale.set(p.scale * 0.032, p.scale * 0.008, p.scale * 0.024);
          this.particleInst.setColorAt(i, _cFlake);
        } else if (p.kind === 'sesame') {
          _dummy.scale.set(p.scale * 0.014, p.scale * 0.009, p.scale * 0.022);
          this.particleInst.setColorAt(i, _cSesame);
        } else if (p.kind === 'onion') {
          _dummy.scale.set(p.scale * 0.038, p.scale * 0.012, p.scale * 0.038);
          this.particleInst.setColorAt(i, _cOnion);
        } else {
          _dummy.scale.set(p.scale * 0.055, p.scale * 0.007, p.scale * 0.042);
          this.particleInst.setColorAt(i, _cCoriander);
        }
      }
      _dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, _dummy.matrix);
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;

    // Sync 6x14 Verlet hanging chilli strands
    let idx = 0;
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    for (let s = 0; s < sim.strands.length; s++) {
      const nodes = sim.strands[s].nodes;
      for (let n = 0; n < nodes.length - 1; n++) {
        const mesh = this.strandMeshes[idx++];
        if (!mesh) break;
        const a = nodes[n];
        const b = nodes[n + 1];
        mesh.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
        dir.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
        mesh.quaternion.setFromUnitVectors(up, dir);
      }
    }
  }

  dispose(): void {
    // Restore modified momo materials cleanly
    for (const t of this.momoWetTargets) {
      t.mat.color.copy(t.origColor);
      t.mat.roughness = t.origRough;
      t.mat.clearcoat = t.origCoat;
    }
    this.texPack.dispose();
    for (const d of this.disposables) d.dispose();
    this.root.removeFromParent();
  }
}
