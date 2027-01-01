# Campa Cola Glacial Shatter — `FREEZE LOOK` v2 Report

## Summary

The `campa-cola-glacial-shatter` Holo Skin (`campaColaCan`, catalog `version: 2`) has been rebuilt to match the **FREEZE LOOK** specification (4.3 s total intro, impact at 2.0 s). Attached Reference A and Reference B images were used **exclusively as visual look targets**, never as textures.

---

## Side-by-Side Comparison Frames

Saved under `docs/upgrade/campa-after/`:

1. **Stage 1 (`t = 0.8 s`) vs Reference B (look target)**
   - File: `docs/upgrade/campa-after/compare-stage1-vs-refB.png`
   - Standalone: `docs/upgrade/campa-after/t080-gpu-miplod.png`
   - Shows fine crystalline frost grain, spherical-cap beads/nodules, and sparse twinkling micro-glints advancing organically from the bottom and outer edges while keeping the center window clear around the can. Zero cracks or line strokes.
2. **Stage 2 (`t = 1.7 s`) vs Reference A (look target)**
   - File: `docs/upgrade/campa-after/compare-stage2-vs-refA.png`
   - Standalone: `docs/upgrade/campa-after/t170-gpu-miplod.png`
   - Shows continuous, C2-smooth hammered-glass relief ripples, heavy hardware mip-LOD blur (`textureLod(..., lod = D * 5.0)`), teal-blue thickness absorption (clear → `#8fd0e6` → `#1f5f74`, darker `#0b222e` at bottom-center), soft dark-indigo silhouette + red label smear, and warm upper-left blurry forward-scatter glow (`#ffdfbf`). Zero cracks or line strokes.
3. **Impact Fissures (`t = 2.0 s` & `t = 2.15 s`)**
   - Files: `docs/upgrade/campa-after/t200-gpu-miplod.png`, `docs/upgrade/campa-after/t215-gpu-miplod.png`
   - Organic, domain-warped Voronoi fracture lines open radially from center with delicate white-blue scattering and a faint deep core (no black line-art strokes, no CAD honeycomb).
4. **Software-GL / LOW Fallback Verification**
   - Initial app-shell captures (`t080-stage1-fallback.png`, `t170-stage2-fallback.png`, `t215-impact-fallback.png`, `t420-hero-fallback.png`) confirmed zero console errors, zero warnings, clean `Replay` / `Sound: Off` UI, and `glacialRtActive = false` under SwiftShader.
   - After visual critique of those captures, we replaced polygonal Worley cones in `macroReliefMap` with C2-smooth domain-warped fBM ripples, removed misaligned floating `condensationGroup` sphere rings around the slim Campa can silhouette, retired all non-keeper flying shards cleanly by `3.9 s`, and organically warped `fractureMap`.

---

## Frost Pass Technique & Mip-LOD Code Path

Implemented in `src/glacialShatter/postShader.ts` (`GLACIAL_FROST_VERT_GLSL` / `GLACIAL_FROST_FRAG_GLSL`, `THREE.GLSL3`):

- **Half-resolution mipmapped render target**: `Math.floor(width * dpr * 0.5) × Math.floor(height * dpr * 0.5)`, `UnsignedByteType`, `generateMipmaps = true`, `minFilter = THREE.LinearMipmapLinearFilter`, `magFilter = THREE.LinearFilter`.
- **ZERO multi-tap 2D blur loops**: Blur uses solely hardware mip-chain sampling:
  ```glsl
  float lod = D * 5.0;
  float rC = textureLod(tScene, clamp(safeUv + dispVec, vec2(0.002), vec2(0.998)), lod).r;
  float gC = textureLod(tScene, safeUv, lod).g;
  float bC = textureLod(tScene, clamp(safeUv - dispVec, vec2(0.002), vec2(0.998)), lod).b;
  ```
- **Warm forward-scatter glow**: single high-LOD tap (`lod = 5.0`) luminance threshold + soft upper-left practical bias scaled by `uWarmGlowAmount * D`.
- **Resource disposal**: `GlacialPostComposer.releaseFreezeTarget()` disposes the half-res `WebGLRenderTarget` immediately once the ice falls away (`t >= 2.93 s`), on `skipIntro()`, on `reduceEffects`, on unequip, and on `dispose()`.
- **Step-down gating (0–4)**: Wired from `dynResState.stepDownLevel` in `SodaSceneCanvas.tsx` via `glacialCtrl.setStepDownLevel(...)`:
  - `0–1`: full mip-LOD refraction, beads, chromatic dispersion (≤ 1.5 px), sparkle (≤ 1.8% pixels)
  - `2`: beads and chromatic dispersion disabled
  - `3`: sparkle micro-glints disabled
  - `4`: GPU frost pass disabled & target released; switches to lightweight static frosted overlay (`macroReliefMap` only)

---

## Seamless Procedural Maps (`src/glacialShatter/textures.ts`)

- `macroReliefMap` (`1024` desktop / `512` mobile, `RepeatWrapping`, `NoColorSpace`): periodic C2-smooth domain-warped fBM + gentle glass-sheet waves, Sobel tangent-space normal (`strength = 1.48`) in `RGB`, height in `A`.
- `microGrainMap` (`1024` desktop / `512` mobile, `RepeatWrapping`, `NoColorSpace`): fine crystalline frost stipple & crystal specks, Sobel normal in `RGB`, density/height in `A`.
- `beadReliefMap` (`512`, `RepeatWrapping`, `NoColorSpace`): deterministic spherical-cap frozen droplets & nodules (`materials/lib/18_dew.glsl` and `skin/lib/08_wet_sweat_beads_on_skin.glsl` inspired).
- `fractureMap` (`512`, `ClampToEdgeWrapping`, `NoColorSpace`): domain-warped organic Voronoi fissures sampled **strictly when `t >= 2.0 s`**.
- Dark wet slate maps (`slateMap`, `slateBumpMap`, `slateRoughnessMap` spanning `0.14–0.65` damp glossy variation).

Credits added to `THIRD_PARTY_NOTICES.md`.

---

## Verification & Honest Unverified Items

### Verified
- **WebGL2 Shader Compile & Link**: Exact production `GLACIAL_FROST_VERT_GLSL` + `GLACIAL_FROST_FRAG_GLSL` compiled & linked cleanly (`vsOk: true, fsOk: true, linkOk: true, fsLog: "", linkLog: ""`).
- **Typecheck / Lint / Unit Tests / Build**: `npx tsc --noEmit`, `npm run lint`, `npm test` (`218/218` passing including zero-cracks-before-2.0s, Stage 1 grain vs Stage 2 relief dominance, clear window timing, 3 shard variants, reduced-motion skip, momentum conservation, label-safe corridor), and `npm run build` all exited `0`.
- **Fallback Path & Console Cleanliness**: App loaded in headless Chromium (`isSoftwareGl === true`), equipped `campa-cola-glacial-shatter`, verified `Replay` / `Sound: Off`, zero console errors, zero warnings.

### UNVERIFIED (requires physical hardware GPU)
- **Live full-scene Three.js GPU frost pass frame & GPU frame time (ms)** — This container only provides SwiftShader software WebGL (`isSoftwareGl === true`), which intentionally routes the live app through the static frosted fallback overlay. To verify on a discrete/mobile GPU:
  1. Open `http://localhost:3000/#showcase?perf=1` on a hardware-GPU browser.
  2. Select **Campa Cola Can → Skins → Glacial Shatter**.
  3. Confirm `body.dataset.glacialRtActive === "true"` during `0.4–2.9 s` and `"false"` after `3.0 s`.
  4. Record `avgMs` / `p95Ms` during `t = 1.5–2.0 s` in the `?perf=1` overlay, and confirm smooth `Replay` and crisp 4K hero hold with no leaks.
- **Updated fallback PNG recapture from live dev server** — HMR is disabled on the managed port-3000 dev server, so after editing `textures.ts` and `sceneRig.ts`, the production bundle (`npm run build`) and standalone WebGL2 mip-LOD harness were verified directly against the updated shader/maps, while a restart of the managed port-3000 server is needed to visually re-capture the live fallback shell PNGs.
