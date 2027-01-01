# Campa Cola Glacial Shatter — Skin Audit & Rebuild Notes

## Located Skin & Module Folder
- **Item**: Campa Cola Can (`CAMPA_COLA_CAN_FLAVOR_ID = 'campaColaCan'`)
- **Skin ID**: `campa-cola-glacial-shatter` (`GLACIAL_SHATTER_SKIN_ID`, preserved unchanged)
- **Catalog entry**: `src/skins/catalog.ts` (current `version: 1` → will bump to `version: 2`)
- **Folder**: `src/glacialShatter/`
  - `config.ts` — pure constants, timing, physics, quality tiers, palette (zero Three.js imports)
  - `simulation.ts` — pure deterministic RNG, timeline, physics simulation (zero Three.js imports)
  - `textures.ts` — procedural crack/frost/slate/shadow maps
  - `postShader.ts` — full-screen ice refraction / frost / dispersion composite
  - `sceneRig.ts` — Three.js scene graph, instanced shards, table, lighting, fog
  - `audio.ts` — synthesized WebAudio (muted by default)
  - `GlacialShatterController.ts` — lifecycle orchestrator (`setState`, `replay`, `toggleMute`, `skipIntro`, `isIntroActive`, `seekForTest`, `getActiveParticleCount`, `dispose`)
  - `glacialShatter.test.ts` — `node:test` unit tests
- **App wiring**:
  - `src/components/SodaSceneCanvas.tsx` (lazy imports `GlacialShatterController`, exposes `window.__glacialSeek` in DEV)
  - `src/App.tsx` (Replay `data-testid="glacial-replay-btn"`, Sound `data-testid="glacial-mute-btn"`)

## Current Anti-Slop Root Causes (to Eliminate)
1. **Line-art cracks & flat opaque whiteout**: `textures.ts` draws straight canvas `lineTo` veins and uniform radial Voronoi seams; `postShader.ts` mixes into flat blue/white with additive amber seam glow. No bevelled crack depth, dark interior, Sobel-normal refraction, thickness absorption, dispersion, or trapped bubbles.
2. **Ghost / double silhouette on can**: `sceneRig.ts` renders an enlarged translucent `LatheGeometry` `shellMesh` (`r + 0.055`) with `emissive: glacierMid`. Must be completely removed.
3. **Blue glow puddles & additive dust orbs**: `sceneRig.ts` adds 16 blue `mistMesh` sprites and additive `dustPoints` using the same round soft glow texture. Replace with a single subtle cold mist puff on shatter/settle and restrained low-lying horizon fog.
4. **Generic unlit hexagon shards**: One repeated 6-vertex extrusion scaled randomly, with costly per-instance `transmission`. Replace with real convex Voronoi polygon pieces extruded 6–20 mm (scene-scaled) with bevels matching cracked cells, rendered via `InstancedMesh` + `MeshPhysicalMaterial` (`#cfe8ff`, roughness `0.06–0.12`, clearcoat `1`, IOR `1.31`, `onBeforeCompile` edge darkening & internal glints, zero per-instance transmission passes).
5. **Flat dark cylinder table**: Replace low-res painted ellipse canvas slab with a dark wet slate / black acrylic reflective surface showing the can reflection and faint warm floor kicker.
6. **Timeline too long (9.0 s)**: Rebuild to the crisp **~4.2–5.1 s** camera-filmed shatter shot list:
   - `0.0–0.4 s` WIDE (can alone on dark wet surface, slow push-in)
   - `0.4–1.4 s` FROST CLOSES IN (feathery fractal frost from edges + hairline cracks from 3–5 edge origins)
   - `1.4–1.9 s` FULL FREEZE (ice covers lens, small clear refracted/magnified window around can, low ice-creak swell)
   - `1.9–2.3 s` IMPACT (sharp crack front races outward from center + secondary branches, thud, 2-frame rim flash, cracks widen)
   - `2.3–3.2 s` SHATTER (Voronoi cells detach small-near/large-far, fly past camera rotating; outer ice lingers then falls)
   - `3.2–4.2 s` FALL AND SETTLE (shards fall, bounce, skid, sleep; tiny chips scatter; one cold mist puff)
   - `4.2–5.1+ s` HOLD (can idle, rim-lit, ~40–60 resting shards, subtle wet patches forming slowly)
7. **Reference study**: Read-only optional shader ideas ported from procedural GLSL fracture/frost principles (jittered Lloyd-relaxed Voronoi, multi-octave feathery dendritic frost, Sobel height-field normals, Beer-Lambert blue-green absorption, chromatic dispersion ≤ 1.5 px).
