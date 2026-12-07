import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { FLAVORS, type FlavorId } from '../data/flavors';
import {
  createCanLabelTexture,
  createCondensationMaps,
  createCherrySkinTexture,
  createBlueberryBloomTexture,
  createSaffronRiceTexture,
  createCopperHammeredMaps,
  createSteamPuffTexture,
  createMintLeafMaps,
  createStarAniseWoodMaps,
  createCardamomHuskMaps,
} from '../three/proceduralTextures';
import {
  createSodaCanRig,
  createBiriyaniHandiRig,
  createSharedBerryResources,
  createCompositeBerryGroup,
  createCompositeLeafGroup,
} from '../three/proceduralModels';
import {
  expDamp,
  computeCursorTilt,
  computeBerryRepulsion,
  computeBerryFloat,
  computeParallaxOffset,
  PARALLAX_MULTIPLIERS,
} from '../three/sodaPhysics';

export interface SodaSceneProps {
  flavor: FlavorId;
  autoSpin: boolean;
  exploded: boolean;
  resetSignal: number;
  onSwitchingChange?: (switching: boolean) => void;
}

interface BerryInstanceState {
  group: THREE.Group;
  cherrySub: THREE.Group;
  blueberrySub: THREE.Group;
  starAniseSub: THREE.Group;
  basePos: THREE.Vector3;
  targetOffset: THREE.Vector2;
  currentRepulsion: THREE.Vector2;
  angle: number;
  baseScale: number;
  isForeground: boolean;
  implodeProgress: number; // 0 = normal, 1 = imploded at center
  implodeScale: number;
  index: number;
}

interface LeafInstanceState {
  group: THREE.Group;
  basePos: THREE.Vector3;
  baseScale: number;
  baseRot: THREE.Euler;
  index: number;
}

interface BubbleState {
  x: number;
  y: number;
  z: number;
  speed: number;
  scale: number;
  driftPhase: number;
}

// Module-scope scratch math objects to prevent GC inside render loop
const _projVec = new THREE.Vector3();
const _targetFogColor = new THREE.Color();
const _dummy = new THREE.Object3D();

const BERRY_LAYOUT: Array<{
  x: number;
  y: number;
  z: number;
  scale: number;
  fg: boolean;
}> = [
  // Foreground berries (z > 1.2)
  { x: -2.05, y: 1.05, z: 2.1, scale: 0.92, fg: true }, // b1
  { x: -0.78, y: -0.52, z: 2.5, scale: 0.48, fg: true }, // b2
  { x: 1.45, y: 0.85, z: 2.35, scale: 1.08, fg: true }, // b3
  { x: -0.18, y: 1.72, z: 1.65, scale: 0.65, fg: true }, // b4
  { x: -2.85, y: -1.35, z: 1.85, scale: 0.56, fg: true }, // b5
  { x: 2.65, y: -0.15, z: 1.95, scale: 0.78, fg: true }, // b6
  // Background berries (z < -1.2)
  { x: -1.15, y: 1.55, z: -1.8, scale: 0.46, fg: false }, // b7
  { x: 0.95, y: -0.15, z: -2.1, scale: 0.42, fg: false }, // b8
  { x: -1.65, y: -1.55, z: -1.9, scale: 0.44, fg: false }, // b9
];

const LEAF_LAYOUT: Array<{
  x: number;
  y: number;
  z: number;
  scale: number;
  rot: [number, number, number];
}> = [
  { x: -3.2, y: 1.85, z: -2.6, scale: 0.7, rot: [0.3, 0.6, -0.4] },
  { x: 3.1, y: 0.55, z: -3.2, scale: 1.25, rot: [-0.2, -0.5, 0.5] },
  { x: 2.6, y: -1.35, z: -2.5, scale: 0.85, rot: [0.4, 0.3, 1.1] },
  { x: -2.9, y: -1.8, z: -3.1, scale: 1.1, rot: [-0.3, 0.8, -0.9] },
];

export default function SodaSceneCanvas({
  flavor,
  autoSpin,
  exploded,
  resetSignal,
  onSwitchingChange,
}: SodaSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Mutable refs so React UI updates never tear down WebGL
  const stateRef = useRef({
    flavor,
    autoSpin,
    exploded,
    isSwitching: false,
    switchSpinDeg: 0,
    explodedValue: 0,
    autoSpinAngle: 0,
  });
  stateRef.current.autoSpin = autoSpin;
  stateRef.current.exploded = exploded;

  const sceneHooksRef = useRef<{
    triggerFlavorSwitch: (nextFlavor: FlavorId) => void;
    resetCamera: () => void;
  } | null>(null);

  const onSwitchingRef = useRef(onSwitchingChange);
  onSwitchingRef.current = onSwitchingChange;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL probe
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      preserveDrawingBuffer: isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialFlavorCfg = FLAVORS[stateRef.current.flavor];
    scene.fog = new THREE.FogExp2(initialFlavorCfg.fogHex, 0.032);

    // Resolution-independent radial gradient backdrop inside WebGL
    const bgUniforms = {
      uInner: { value: new THREE.Color(initialFlavorCfg.bgInner) },
      uMid: { value: new THREE.Color(initialFlavorCfg.bgMid) },
      uOuter: { value: new THREE.Color(initialFlavorCfg.bgOuter) },
    };
    const bgGeo = new THREE.PlaneGeometry(2, 2);
    const bgMat = new THREE.ShaderMaterial({
      uniforms: bgUniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.9999, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform vec3 uInner;
        uniform vec3 uMid;
        uniform vec3 uOuter;
        void main() {
          float d = length((vUv - 0.5) * vec2(1.18, 1.0)) * 1.48;
          vec3 col = mix(uInner, uMid, smoothstep(0.0, 0.48, d));
          col = mix(col, uOuter, smoothstep(0.48, 1.02, d));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    const bgMesh = new THREE.Mesh(bgGeo, bgMat);
    bgMesh.frustumCulled = false;
    bgMesh.renderOrder = -100;
    scene.add(bgMesh);

    const aspect = width / height;
    const camera = new THREE.PerspectiveCamera(32, aspect, 0.1, 100);
    const getCamZ = (asp: number) => (asp < 0.85 ? 13.8 : 9.5);
    const defaultCamPos = new THREE.Vector3(0, 0.08, getCamZ(aspect));
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.72;

    // 2. Studio Environment Map via RoomEnvironment + PMREMGenerator
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // 3. Warm/Cool 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x9be7ff, 0x052822, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.9);
    keyLight.position.set(5, 6.5, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.15);
    rimLight.position.set(-5.5, 3, -4.5);
    scene.add(rimLight);

    const pinkAccentLight = new THREE.PointLight(0xfbcfe8, 2.2, 16, 1.5);
    pinkAccentLight.position.set(-2.5, -2.2, 4.2);
    scene.add(pinkAccentLight);

    // 4. Procedural Textures & Composite Models
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const classicTex = createCanLabelTexture('classic', maxAniso);
    const blueTex = createCanLabelTexture('blue', maxAniso);
    const condensationMaps = createCondensationMaps();
    const cherrySkinTex = createCherrySkinTexture();
    const blueberryBloomTex = createBlueberryBloomTexture();
    const riceMaps = createSaffronRiceTexture(maxAniso);
    const copperMaps = createCopperHammeredMaps(maxAniso);
    const steamPuffTex = createSteamPuffTexture();
    const mintMaps = createMintLeafMaps(maxAniso);
    const aniseMaps = createStarAniseWoodMaps(maxAniso);
    const cardamomMaps = createCardamomHuskMaps(maxAniso);

    const canPivot = new THREE.Group();
    const initialFlavor = stateRef.current.flavor;
    canPivot.rotation.z = initialFlavor === 'biriyani' ? -0.14 : -0.42;
    canPivot.scale.setScalar(initialFlavor === 'biriyani' ? 1.48 : 1.42);
    scene.add(canPivot);

    const initialTex = initialFlavor === 'blue' ? blueTex : classicTex;
    const canRig = createSodaCanRig(initialTex, condensationMaps, isSoftwareGl);
    const biriyaniRig = createBiriyaniHandiRig(
      riceMaps,
      copperMaps,
      steamPuffTex,
      isSoftwareGl,
      mintMaps
    );
    canRig.root.visible = initialFlavor !== 'biriyani';
    biriyaniRig.root.visible = initialFlavor === 'biriyani';
    canPivot.add(canRig.root, biriyaniRig.root);

    // Entrance fade/float scale
    canPivot.position.y = -0.08;

    const sharedBerryRes = createSharedBerryResources(cherrySkinTex, blueberryBloomTex, {
      aniseMaps,
      cardamomMaps,
      leafMaps: mintMaps,
    });

    const berriesFGGroup = new THREE.Group();
    const berriesBGGroup = new THREE.Group();
    const leavesBGGroup = new THREE.Group();
    scene.add(leavesBGGroup, berriesBGGroup, berriesFGGroup);

    const applyOrbiterFlavor = (
      b: {
        cherrySub: THREE.Group;
        blueberrySub: THREE.Group;
        starAniseSub: THREE.Group;
      },
      f: FlavorId
    ) => {
      b.cherrySub.visible = f === 'classic';
      b.blueberrySub.visible = f === 'blue';
      b.starAniseSub.visible = f === 'biriyani';
    };

    const berryStates: BerryInstanceState[] = BERRY_LAYOUT.map((cfg, i) => {
      const { group, cherrySub, blueberrySub, starAniseSub } =
        createCompositeBerryGroup(sharedBerryRes, i);
      applyOrbiterFlavor({ cherrySub, blueberrySub, starAniseSub }, initialFlavor);

      group.position.set(cfg.x, cfg.y, cfg.z);
      group.scale.setScalar(cfg.scale);
      (cfg.fg ? berriesFGGroup : berriesBGGroup).add(group);

      return {
        group,
        cherrySub,
        blueberrySub,
        starAniseSub,
        basePos: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
        targetOffset: new THREE.Vector2(0, 0),
        currentRepulsion: new THREE.Vector2(0, 0),
        angle: (i * 47) % 360,
        baseScale: cfg.scale,
        isForeground: cfg.fg,
        implodeProgress: 0,
        implodeScale: 1,
        index: i,
      };
    });

    const leafStates: LeafInstanceState[] = LEAF_LAYOUT.map((cfg, i) => {
      const group = createCompositeLeafGroup(sharedBerryRes);
      group.position.set(cfg.x, cfg.y, cfg.z);
      group.scale.setScalar(cfg.scale);
      group.rotation.set(...cfg.rot);
      leavesBGGroup.add(group);
      return {
        group,
        basePos: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
        baseScale: cfg.scale,
        baseRot: new THREE.Euler(...cfg.rot),
        index: i,
      };
    });

    // 5. Instanced 3D Soda Bubbles (48 bubbles > 20 threshold -> InstancedMesh)
    const bubbleCount = 48;
    const bubbleGeo = new THREE.SphereGeometry(0.055, 14, 14);
    const bubbleMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      envMapIntensity: 1.8,
    });
    const bubblesInstanced = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
    bubblesInstanced.frustumCulled = false;
    scene.add(bubblesInstanced);

    const bubbleStates: BubbleState[] = Array.from({ length: bubbleCount }, (_, i) => ({
      x: ((i * 73) % 100) / 10 - 5,
      y: ((i * 37) % 100) / 14 - 3.5,
      z: ((i * 29) % 40) / 10 - 2.2,
      speed: 0.35 + ((i * 19) % 10) * 0.055,
      scale: 0.45 + ((i * 13) % 10) * 0.095,
      driftPhase: i * 0.7,
    }));

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 6. Pointer & Parallax State
    const pointer = { x: 0, y: 0, px: width / 2, py: height / 2 };
    const currentMouse = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.px = e.clientX;
      pointer.py = e.clientY;
      pointer.x = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      pointer.y = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let viewW = width;
    let viewH = height;

    const handleResize = () => {
      if (!container) return;
      viewW = container.clientWidth || window.innerWidth;
      viewH = container.clientHeight || window.innerHeight;
      const asp = viewW / Math.max(1, viewH);
      camera.aspect = asp;
      camera.position.z = getCamZ(asp);
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH);
    };
    window.addEventListener('resize', handleResize);

    // WebGL context loss safety
    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    // 7. Choreographed Flavor Switch (Can 720deg spin + texture swap + Berry Implode/Explode)
    const triggerFlavorSwitch = (nextFlavor: FlavorId) => {
      if (stateRef.current.isSwitching || stateRef.current.flavor === nextFlavor) return;

      stateRef.current.isSwitching = true;
      stateRef.current.flavor = nextFlavor;
      document.body.dataset.switching = 'true';
      document.body.dataset.flavor = nextFlavor;
      onSwitchingRef.current?.(true);

      const cfg = FLAVORS[nextFlavor];
      const body = document.body;
      body.classList.remove('blue-theme', 'biriyani-theme');
      if (nextFlavor === 'blue') body.classList.add('blue-theme');
      else if (nextFlavor === 'biriyani') body.classList.add('biriyani-theme');

      gsap.to(body, {
        '--bg-inner': cfg.bgInner,
        '--bg-mid': cfg.bgMid,
        '--bg-outer': cfg.bgOuter,
        duration: 1.5,
        ease: 'power2.inOut',
      });

      gsap.to(canPivot.rotation, {
        z: nextFlavor === 'biriyani' ? -0.14 : -0.42,
        duration: 1.2,
        ease: 'power2.inOut',
      });
      gsap.to(canPivot.scale, {
        x: nextFlavor === 'biriyani' ? 1.48 : 1.42,
        y: nextFlavor === 'biriyani' ? 1.48 : 1.42,
        z: nextFlavor === 'biriyani' ? 1.48 : 1.42,
        duration: 1.2,
        ease: 'power2.inOut',
      });

      const targetInner = new THREE.Color(cfg.bgInner);
      const targetMid = new THREE.Color(cfg.bgMid);
      const targetOuter = new THREE.Color(cfg.bgOuter);
      gsap.to(bgUniforms.uInner.value, {
        r: targetInner.r,
        g: targetInner.g,
        b: targetInner.b,
        duration: 1.5,
        ease: 'power2.inOut',
      });
      gsap.to(bgUniforms.uMid.value, {
        r: targetMid.r,
        g: targetMid.g,
        b: targetMid.b,
        duration: 1.5,
        ease: 'power2.inOut',
      });
      gsap.to(bgUniforms.uOuter.value, {
        r: targetOuter.r,
        g: targetOuter.g,
        b: targetOuter.b,
        duration: 1.5,
        ease: 'power2.inOut',
      });

      // Can/Handi 720-degree spin + peak model/texture swap
      const spinProxy = { val: 0, blur: 0 };
      gsap.to(spinProxy, {
        val: 360,
        blur: isSoftwareGl ? 0 : 8,
        duration: 0.6,
        ease: 'power2.in',
        onUpdate: () => {
          stateRef.current.switchSpinDeg = spinProxy.val;
          if (!isSoftwareGl) {
            renderer.domElement.style.filter = `blur(${spinProxy.blur.toFixed(1)}px)`;
          }
        },
        onComplete: () => {
          const isBiriyani = nextFlavor === 'biriyani';
          canRig.root.visible = !isBiriyani;
          biriyaniRig.root.visible = isBiriyani;
          if (!isBiriyani) {
            canRig.bodyMaterial.map = nextFlavor === 'blue' ? blueTex : classicTex;
            canRig.bodyMaterial.needsUpdate = true;
          }

          gsap.to(spinProxy, {
            val: 720,
            blur: 0,
            duration: 1.5,
            ease: 'back.out(0.7)',
            onUpdate: () => {
              stateRef.current.switchSpinDeg = spinProxy.val;
              if (!isSoftwareGl) {
                renderer.domElement.style.filter = `blur(${spinProxy.blur.toFixed(1)}px)`;
              }
            },
            onComplete: () => {
              stateRef.current.switchSpinDeg = 0;
              renderer.domElement.style.filter = 'none';
            },
          });
        },
      });

      // Floating items Implode -> Swap (Cherry <-> Blueberry <-> Star Anise) -> Explode to new positions
      let completedCount = 0;
      berryStates.forEach((b) => {
        const nextOffX = (Math.random() - 0.5) * 1.1;
        const nextOffY = (Math.random() - 0.5) * 1.1;

        const tl = gsap.timeline();
        tl.to(b, {
          implodeProgress: 1,
          implodeScale: 0.08,
          duration: 0.5,
          ease: 'power2.in',
          onComplete: () => {
            applyOrbiterFlavor(b, nextFlavor);
          },
        })
          .to(b, { duration: 0.3 })
          .to(b, {
            implodeProgress: 0,
            implodeScale: 1,
            duration: 0.9,
            ease: 'back.out(1.5)',
            onStart: () => {
              b.targetOffset.set(nextOffX, nextOffY);
            },
            onComplete: () => {
              b.currentRepulsion.set(0, 0);
              completedCount++;
              if (completedCount === berryStates.length) {
                stateRef.current.isSwitching = false;
                document.body.dataset.switching = 'false';
                onSwitchingRef.current?.(false);
              }
            },
          });
      });
    };

    const resetCamera = () => {
      const asp = viewW / Math.max(1, viewH);
      gsap.to(camera.position, {
        x: defaultCamPos.x,
        y: defaultCamPos.y,
        z: getCamZ(asp),
        duration: 0.7,
        ease: 'power2.out',
        onUpdate: () => controls.update(),
      });
    };

    sceneHooksRef.current = { triggerFlavorSwitch, resetCamera };

    // 8. Animation Loop (GPU rAF vs Software WebGL afterDraw pacing)
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(() => {
            if (!disposed) frameId = requestAnimationFrame(cb);
          }, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = now * 0.001;

      const st = stateRef.current;

      // Damped mouse interpolation
      currentMouse.x = expDamp(currentMouse.x, pointer.x, 3.2, dt);
      currentMouse.y = expDamp(currentMouse.y, pointer.y, 3.2, dt);

      // Auto-spin + cursor tilt on hero can
      if (st.autoSpin && !st.isSwitching) {
        st.autoSpinAngle = (st.autoSpinAngle + dt * 36) % 360;
      }
      const tilt = computeCursorTilt(
        currentMouse.x,
        currentMouse.y,
        st.switchSpinDeg + st.autoSpinAngle
      );
      canRig.root.rotation.y = tilt.yawRad;
      canRig.root.rotation.x = tilt.pitchRad;
      biriyaniRig.root.rotation.y = tilt.yawRad;
      biriyaniRig.root.rotation.x = tilt.pitchRad;
      canPivot.position.y = Math.sin(elapsed * 1.05) * 0.14;

      // Smooth exploded-view separation + rising dum steam
      const targetExplode = st.exploded ? 1 : 0;
      st.explodedValue = expDamp(st.explodedValue, targetExplode, 7, dt);
      canRig.setExplodedAmount(st.explodedValue);
      biriyaniRig.setExplodedAmount(st.explodedValue);
      if (biriyaniRig.root.visible) {
        biriyaniRig.updateSteam(elapsed);
      }

      // Smooth horizon fog & particle atmosphere transition
      if (scene.fog instanceof THREE.FogExp2) {
        _targetFogColor.setHex(FLAVORS[st.flavor].fogHex);
        scene.fog.color.lerp(_targetFogColor, 1 - Math.exp(-3 * dt));
      }
      _targetFogColor.setHex(st.flavor === 'biriyani' ? 0xfcd34d : 0xffffff);
      bubbleMat.color.lerp(_targetFogColor, 1 - Math.exp(-3 * dt));
      bubbleMat.opacity = expDamp(
        bubbleMat.opacity,
        st.flavor === 'biriyani' ? 0.22 : 0.44,
        3,
        dt
      );

      // Layer parallax
      const fgPx = computeParallaxOffset(
        currentMouse.x,
        currentMouse.y,
        PARALLAX_MULTIPLIERS.foregroundBerries
      );
      const bgPx = computeParallaxOffset(
        currentMouse.x,
        currentMouse.y,
        PARALLAX_MULTIPLIERS.backgroundBerries
      );
      const leafPx = computeParallaxOffset(
        currentMouse.x,
        currentMouse.y,
        PARALLAX_MULTIPLIERS.leaves
      );

      berriesFGGroup.position.set(fgPx.x * 0.006, -fgPx.y * 0.006, 0);
      berriesBGGroup.position.set(bgPx.x * 0.006, -bgPx.y * 0.006, 0);
      leavesBGGroup.position.set(leafPx.x * 0.006, -leafPx.y * 0.006, 0);

      // Update composite berries (repulsion + float + implode/explode)
      for (let i = 0; i < berryStates.length; i++) {
        const b = berryStates[i];
        const targetX = b.basePos.x + b.targetOffset.x;
        const targetY = b.basePos.y + b.targetOffset.y;
        const targetZ = b.basePos.z;

        let repX = 0;
        let repY = 0;
        let speedMult = 1;

        if (!st.isSwitching) {
          _projVec.set(targetX, targetY, targetZ).project(camera);
          const screenX = ((_projVec.x + 1) * 0.5) * viewW;
          const screenY = ((-_projVec.y + 1) * 0.5) * viewH;

          const rep = computeBerryRepulsion(pointer.px, pointer.py, screenX, screenY);
          b.currentRepulsion.x = expDamp(b.currentRepulsion.x, rep.targetRx, 6, dt);
          b.currentRepulsion.y = expDamp(b.currentRepulsion.y, rep.targetRy, 6, dt);
          speedMult = rep.speedMult;
          repX = b.currentRepulsion.x * 0.008;
          repY = -b.currentRepulsion.y * 0.008;
        }

        b.angle += 12 * speedMult * dt;
        const harmonic = computeBerryFloat(elapsed, b.index);
        const floatWorldY = harmonic.floatY * 0.007;

        const px = THREE.MathUtils.lerp(targetX + repX, 0, b.implodeProgress);
        const py = THREE.MathUtils.lerp(targetY + repY + floatWorldY, 0, b.implodeProgress);
        const pz = THREE.MathUtils.lerp(targetZ, 0, b.implodeProgress);

        b.group.position.set(px, py, pz);
        b.group.scale.setScalar(b.baseScale * b.implodeScale);
        b.group.rotation.y = (b.angle * Math.PI) / 180;
        b.group.rotation.z = (harmonic.floatAngleDeg * Math.PI) / 180;
        b.group.rotation.x = Math.sin(elapsed * 0.8 + i) * 0.18;
      }

      // Update background leaves
      for (let i = 0; i < leafStates.length; i++) {
        const l = leafStates[i];
        const dur = 10 + i * 2;
        const phase = (elapsed + i * 1.2) * ((Math.PI * 2) / dur);
        l.group.position.set(
          l.basePos.x + Math.cos(phase * 0.5) * 0.14,
          l.basePos.y + Math.sin(phase) * 0.18,
          l.basePos.z
        );
        l.group.rotation.z = l.baseRot.z + Math.sin(phase * 0.3) * 0.25;
      }

      // Update instanced rising soda bubbles
      for (let i = 0; i < bubbleCount; i++) {
        const bs = bubbleStates[i];
        bs.y += bs.speed * dt;
        if (bs.y > 3.6) {
          bs.y = -3.6;
        }
        const driftX = Math.sin(elapsed * 0.9 + bs.driftPhase) * 0.18;
        _dummy.position.set(bs.x + driftX, bs.y, bs.z);
        _dummy.scale.setScalar(bs.scale);
        _dummy.updateMatrix();
        bubblesInstanced.setMatrixAt(i, _dummy.matrix);
      }
      bubblesInstanced.instanceMatrix.needsUpdate = true;

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      canRig.dispose();
      biriyaniRig.dispose();
      sharedBerryRes.dispose();
      classicTex.dispose();
      blueTex.dispose();
      riceMaps.map.dispose();
      riceMaps.bumpMap.dispose();
      riceMaps.roughnessMap.dispose();
      copperMaps.map.dispose();
      copperMaps.bumpMap.dispose();
      copperMaps.roughnessMap.dispose();
      steamPuffTex.dispose();
      mintMaps.map.dispose();
      mintMaps.bumpMap.dispose();
      aniseMaps.map.dispose();
      aniseMaps.bumpMap.dispose();
      aniseMaps.roughnessMap.dispose();
      cardamomMaps.map.dispose();
      cardamomMaps.bumpMap.dispose();
      cherrySkinTex.dispose();
      condensationMaps.bumpMap.dispose();
      condensationMaps.roughnessMap.dispose();
      blueberryBloomTex.dispose();
      bubbleGeo.dispose();
      bubbleMat.dispose();
      bgGeo.dispose();
      bgMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Trigger flavor transition when prop changes
  useEffect(() => {
    if (sceneHooksRef.current && stateRef.current.flavor !== flavor) {
      sceneHooksRef.current.triggerFlavorSwitch(flavor);
    }
  }, [flavor]);

  // Reset camera when signal increments
  useEffect(() => {
    if (resetSignal > 0) {
      sceneHooksRef.current?.resetCamera();
    }
  }, [resetSignal]);

  return (
    <div
      ref={mountRef}
      data-testid="soda-3d-canvas"
      className="fixed inset-0 z-10 pointer-events-auto"
      aria-label="Interactive 3D Diet Soda Can Showcase"
    />
  );
}
