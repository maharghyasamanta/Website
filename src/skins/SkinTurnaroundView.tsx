/**
 * Debug route `#skin-turnaround`.
 * Renders FRONT (+Z), SIDE (+X), and BACK (-Z) orthographic views side-by-side
 * on a neutral studio-gray background with accurate millimeter rulers so the
 * design can be inspected like a character turnaround sheet.
 */

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, Ruler } from 'lucide-react';
import { createSodaCanRig } from '../three/proceduralModels';
import { createCondensationMaps, createCanLabelTexture } from '../three/proceduralTextures';
import {
  CAN_PHYSICAL_HEIGHT_M,
  LABEL_SAFE_ZONE,
  SCENE_UNITS_PER_METER,
  SKIN_UI_LABEL,
  SODA_CAN_MIN_Y_SCENE,
  ZERO_LIME_FLAVOR_ID,
  skinRegistry,
} from './index';

interface SkinTurnaroundViewProps {
  initialSkinId?: string | null;
  onExit: () => void;
  onEquipInShowcase?: (skinId: string | null) => void;
}

const VIEW_LABELS = [
  { id: 'front', title: 'FRONT (+Z)', angleRad: 0 },
  { id: 'side', title: 'SIDE (+X)', angleRad: Math.PI / 2 },
  { id: 'back', title: 'BACK (−Z)', angleRad: Math.PI },
] as const;

export default function SkinTurnaroundView({
  initialSkinId = 'zero-lime-sakura-bonsai',
  onExit,
  onEquipInShowcase,
}: SkinTurnaroundViewProps) {
  const skins = skinRegistry.getForItem(ZERO_LIME_FLAVOR_ID);
  const [selectedSkinId, setSelectedSkinId] = useState<string | null>(
    initialSkinId && skins.some((s) => s.id === initialSkinId)
      ? initialSkinId
      : 'zero-lime-sakura-bonsai'
  );
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [statsText, setStatsText] = useState('');
  const [rulerSpan, setRulerSpan] = useState<{ minMm: number; maxMm: number }>({
    minMm: -15,
    maxMm: 195,
  });
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0xe6e8ec, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setScissorTest(true);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe6e8ec);

    // Neutral studio lighting matching turnaround inspection needs
    const hemi = new THREE.HemisphereLight(0xffffff, 0x9aa3b2, 1.35);
    const key = new THREE.DirectionalLight(0xfffaf2, 2.2);
    key.position.set(4, 6, 5);
    const fill = new THREE.DirectionalLight(0xdce8ff, 1.15);
    fill.position.set(-5, 3, 2);
    const backLight = new THREE.DirectionalLight(0xffeaf0, 1.25);
    backLight.position.set(0, 4, -6);
    scene.add(hemi, key, fill, backLight);

    // Subtle matte studio drafting ground plane right beneath rocky base
    const groundGeo = new THREE.CircleGeometry(6, 48);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xd5d8de,
      roughness: 0.96,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = SODA_CAN_MIN_Y_SCENE - 0.18;
    scene.add(ground);

    const labelTex = createCanLabelTexture('blue', Math.min(4, renderer.capabilities.getMaxAnisotropy()));
    const condensation = createCondensationMaps();
    const canRig = createSodaCanRig(labelTex, condensation, true);
    scene.add(canRig.root);

    // Optional label-safe zone diagnostic wireframe (±55°, 25–80% body height)
    const safeZoneGeo = new THREE.CylinderGeometry(
      0.695,
      0.695,
      LABEL_SAFE_ZONE.maxYScene - LABEL_SAFE_ZONE.minYScene,
      24,
      1,
      true,
      -LABEL_SAFE_ZONE.halfAngleRad,
      LABEL_SAFE_ZONE.halfAngleRad * 2
    );
    const safeZoneMat = new THREE.MeshBasicMaterial({
      color: 0x059669,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      wireframe: false,
    });
    const safeZoneOverlay = new THREE.Mesh(safeZoneGeo, safeZoneMat);
    safeZoneOverlay.position.y = (LABEL_SAFE_ZONE.minYScene + LABEL_SAFE_ZONE.maxYScene) * 0.5;
    safeZoneOverlay.visible = showSafeZone;
    canRig.root.add(safeZoneOverlay);

    // Mount selected skin
    let skinHandle: ReturnType<typeof skins[number]['build']> | null = null;
    if (selectedSkinId) {
      const def = skinRegistry.getById(selectedSkinId);
      if (def) {
        skinHandle = def.build({ quality: 'high', reduceEffects: true });
        canRig.root.add(skinHandle.root);
        skinHandle.setDissolve(1);
        skinHandle.setVisible(true);
        skinHandle.update({
          dt: 0,
          elapsedSec: 1.8,
          explodedAmount: 0,
          reduceEffects: true,
          quality: 'high',
          canYawRad: 0,
          canYawAccelRadPerSec2: 0,
          dissolve: 1,
          animName: 'idle',
          animProgress: 0,
          animTimeSec: 0,
        });
        setStatsText(
          `${skinHandle.stats.triangles.toLocaleString()} tris · ${skinHandle.stats.drawCalls} draw calls · ${skinHandle.stats.textures} proc textures`
        );
      }
    } else {
      setStatsText('Base Zero Lime can · 0 skin draw calls');
    }

    // Physical height window in scene units (210 mm span: -15 mm .. +195 mm)
    const minYScene = SODA_CAN_MIN_Y_SCENE - 0.015 * SCENE_UNITS_PER_METER;
    const maxYScene = SODA_CAN_MIN_Y_SCENE + 0.195 * SCENE_UNITS_PER_METER;
    const centerY = (minYScene + maxYScene) * 0.5;
    const baseHalfH = (maxYScene - minYScene) * 0.5;
    const minHalfW = 0.072 * SCENE_UNITS_PER_METER; // 144 mm full canopy width guarantee

    const orthoCam = new THREE.OrthographicCamera(-2, 2, baseHalfH, -baseHalfH, 0.1, 30);

    const renderViews = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      renderer.setSize(width, height, false);

      const stacked = width < 580;
      const cols = stacked ? 1 : 3;
      const rows = stacked ? 3 : 1;
      const cellW = Math.floor(width / cols);
      const cellH = Math.floor(height / rows);
      const aspect = Math.max(0.2, cellW / Math.max(1, cellH));

      const fitHalfH = Math.max(baseHalfH, minHalfW / aspect);
      const fitMinMm = ((centerY - fitHalfH) - SODA_CAN_MIN_Y_SCENE) / SCENE_UNITS_PER_METER * 1000;
      const fitMaxMm = ((centerY + fitHalfH) - SODA_CAN_MIN_Y_SCENE) / SCENE_UNITS_PER_METER * 1000;
      setRulerSpan((prev) =>
        Math.abs(prev.minMm - fitMinMm) > 0.5 || Math.abs(prev.maxMm - fitMaxMm) > 0.5
          ? { minMm: fitMinMm, maxMm: fitMaxMm }
          : prev
      );
      orthoCam.top = fitHalfH;
      orthoCam.bottom = -fitHalfH;
      orthoCam.left = -fitHalfH * aspect;
      orthoCam.right = fitHalfH * aspect;
      orthoCam.updateProjectionMatrix();

      renderer.setViewport(0, 0, width, height);
      renderer.setScissor(0, 0, width, height);
      renderer.clear();

      VIEW_LABELS.forEach((view, i) => {
        const vx = stacked ? 0 : i * cellW;
        // WebGL origin is bottom-left
        const vy = stacked ? (2 - i) * cellH : 0;
        renderer.setViewport(vx, vy, cellW, cellH);
        renderer.setScissor(vx, vy, cellW, cellH);

        const dist = 8.0;
        orthoCam.position.set(
          Math.sin(view.angleRad) * dist,
          centerY,
          Math.cos(view.angleRad) * dist
        );
        orthoCam.lookAt(0, centerY, 0);
        renderer.render(scene, orthoCam);
      });
    };

    renderViews();

    const onResize = () => renderViews();
    window.addEventListener('resize', onResize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(renderViews) : null;
    ro?.observe(container);

    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      if (skinHandle) {
        canRig.root.remove(skinHandle.root);
        skinHandle.dispose();
      }
      canRig.root.remove(safeZoneOverlay);
      safeZoneGeo.dispose();
      safeZoneMat.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      canRig.dispose();
      labelTex.dispose();
      condensation.bumpMap.dispose();
      condensation.roughnessMap.dispose();
      renderer.dispose();
    };
  }, [selectedSkinId, showSafeZone]);

  // Millimeter ruler ticks from -15 mm to +195 mm (matches camera vertical framing!)
  const rulerTicks: number[] = [];
  for (let mm = 0; mm <= 180; mm += 10) {
    rulerTicks.push(mm);
  }

  return (
    <div
      data-testid="skin-turnaround-view"
      className="fixed inset-0 z-50 flex flex-col bg-[#e6e8ec] text-[#14171f] overflow-auto"
    >
      {/* Top engineering drafting bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 bg-white/90 px-3 sm:px-6 py-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onExit}
            data-testid="turnaround-back-btn"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-black/15 bg-white hover:bg-black/5 px-3 py-1.5 text-xs font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-archivo text-xs sm:text-sm font-extrabold uppercase tracking-wide truncate">
              {SKIN_UI_LABEL} Turnaround Sheet · Zero Lime (122 mm Can)
            </h1>
            <p className="text-[10.5px] sm:text-[11px] text-black/60 truncate">
              Orthographic FRONT / SIDE / BACK · {statsText || `${Math.round(CAN_PHYSICAL_HEIGHT_M * 1000)} mm scale`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedSkinId(null)}
            className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] ${
              selectedSkinId === null
                ? 'border-[#1d4ed8] bg-[#1d4ed8] text-white'
                : 'border-black/15 bg-white text-black/75 hover:bg-black/5'
            }`}
          >
            Base Can
          </button>
          {skins.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedSkinId(s.id)}
              data-testid={`turnaround-skin-${s.id}`}
              className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] ${
                selectedSkinId === s.id
                  ? 'border-[#1d4ed8] bg-[#1d4ed8] text-white'
                  : 'border-black/15 bg-white text-black/75 hover:bg-black/5'
              }`}
            >
              {s.name} ({s.tier})
            </button>
          ))}
          <button
            type="button"
            aria-pressed={showSafeZone}
            onClick={() => setShowSafeZone((v) => !v)}
            className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
              showSafeZone
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-black/15 bg-white text-black/75 hover:bg-black/5'
            }`}
          >
            <Ruler className="w-3 h-3" aria-hidden="true" />
            <span>Safe Zone</span>
          </button>
          {onEquipInShowcase && (
            <button
              type="button"
              onClick={() => onEquipInShowcase(selectedSkinId)}
              className="min-h-[36px] rounded-lg border border-black/80 bg-[#14171f] hover:bg-black text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8]"
            >
              Open in Showcase
            </button>
          )}
        </div>
      </header>

      {/* Main drafting canvas with synchronized millimeter ruler */}
      <div className="relative flex-1 min-h-[540px] sm:min-h-[420px] flex">
        {/* Left-edge millimeter ruler synchronized to fitted ortho span */}
        <div
          aria-hidden="true"
          className="hidden sm:block relative w-12 shrink-0 border-r border-black/15 bg-white/65 select-none overflow-hidden"
        >
          {rulerTicks.map((mm) => {
            const span = Math.max(1, rulerSpan.maxMm - rulerSpan.minMm);
            const bottomPct = ((mm - rulerSpan.minMm) / span) * 100;
            if (bottomPct < 0 || bottomPct > 100) return null;
            const isMajor = mm % 30 === 0 || mm === 122;
            return (
              <div
                key={mm}
                className="absolute right-0 flex items-center justify-end gap-1"
                style={{ bottom: `${bottomPct}%`, transform: 'translateY(50%)' }}
              >
                {isMajor && (
                  <span className="font-mono text-[9.5px] font-semibold text-black/65">
                    {mm}
                  </span>
                )}
                <span
                  className={`block h-px ${
                    mm === 0 || mm === 122 ? 'w-3.5 bg-[#1d4ed8]' : isMajor ? 'w-2.5 bg-black/55' : 'w-1.5 bg-black/25'
                  }`}
                />
              </div>
            );
          })}
          {/* Special 122 mm callout */}
          <div
            className="absolute left-1 right-0 pointer-events-none"
            style={{
              bottom: `${((122 - rulerSpan.minMm) / Math.max(1, rulerSpan.maxMm - rulerSpan.minMm)) * 100}%`,
              transform: 'translateY(50%)',
            }}
          >
            <span className="inline-block bg-[#1d4ed8] text-white font-mono text-[8.5px] font-bold px-1 rounded-sm">
              122mm
            </span>
          </div>
        </div>

        {/* WebGL multi-ortho canvas */}
        <div className="relative flex-1 min-w-0">
          <div ref={mountRef} className="w-full h-full" />

          {/* Column/row hairlines & view labels */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-1 grid-rows-3 sm:grid-cols-3 sm:grid-rows-1">
            {VIEW_LABELS.map((v, i) => (
              <div
                key={v.id}
                className={`relative flex flex-col justify-between p-2 sm:p-3 ${
                  i > 0 ? 'border-t sm:border-t-0 sm:border-l border-black/12' : ''
                }`}
              >
                <span className="self-start rounded bg-white/85 border border-black/10 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-black/80">
                  {v.title}
                </span>
                <span className="self-end font-mono text-[9.5px] text-black/45 hidden sm:inline">
                  {v.id === 'front' ? 'Label ±55° zone' : v.id === 'back' ? 'Spiral trunk path' : 'Profile clearance'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
