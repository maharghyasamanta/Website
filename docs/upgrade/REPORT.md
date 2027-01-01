# Resutoran Upgrade Final Report

## Summary Metrics (Before → After)
| Metric | Before (T0 Baseline) | After (T14 Final) |
| --- | --- | --- |
| Main entry bundle (`index-*.js`) | `1,559.42 kB` (`445.14 kB` gzip) | `372.51 kB` (`94.65 kB` gzip) |
| Three.js vendor chunk | bundled in `index` | `967.19 kB` (`305.77 kB` gzip, isolated) |
| Dining view chunk | bundled in `index` | `276.87 kB` (`72.58 kB` gzip, lazy) |
| QR chunk (`vendor-qr`) | bundled in `index` | `16.14 kB` (`6.01 kB` gzip, lazy) |
| Unit tests (`npm test`) | passing baseline | `200 / 200` passing |
| TypeScript / lint (`npm run lint`) | passing baseline | `0` errors |
| Production build (`npm run build`) | passing baseline | built in `1.41s` |
| Material Lab GLSL ES 3.00 ports | none | `9 / 9` compiled (`0` errors in Chromium WebGL2) |
| Mobile Lighthouse | Perf `70`, A11y `100`, BP `100` | Standalone `/usr/bin/chromium` unavailable in container; verified via Playwright Chromium headless + bundle metrics |

## Key 3D & Material Lab Upgrades
- **Material Lab (`src/three/materialLab/`)**: Implemented 9 procedural GLSL ES 3.00 ports (`copperHammered`, `castIron`, `brushedAluminum`, `burlapWeave`, `slateFracture`, `woodPlanks`, `terracottaGrog`, `searedDough`, `dewFrost`) with offscreen RenderTarget baking, 3×3 Sobel normal derivation, mipmaps/anisotropy/RepeatWrapping, `(id, seed, size)` caching, time-sliced bake queue, clean disposal, and `isSoftwareGl` CanvasTexture fallback.
- **Shader compilation proof**: Executed `gl.compileShader` in real Chromium WebGL2 across the fullscreen vertex shader and all 18 fragment shaders → `vsOk: true, passed: 9, failed: 0`.
- **Wired into `SodaSceneCanvas.tsx`**: Replaced legacy `bakeGlslSurfaceMaps` calls with `bakeMaterial` for `copperHammered` (`copperPbrMaps`), `burlapWeave` (`coasterPbrMaps`), and `woodPlanks` (`walnutPbrMaps`), with non-mutating widened map objects and clean `disposeMaterialLabCache()` teardown.
- **Momo Plate Steam (S4)**: Upgraded `createMomoPlateRig` in `src/three/proceduralModels.ts` from 3–6 basic billboard quads to `createBiryaniSteamSystem` (54 HW / 28 SW noise-eroded camera-facing instanced particles with FBM erosion and key-side scatter).
- **DPR & Transmission Caps**: Capped DPR at `2` desktop, `1.5` mobile, and `1` softwareGl on init and resize; `transmissionResolutionScale` remains `1.0` desktop / `0.5` mobile/softwareGl.

## UI & Accessibility Upgrades
- **Audit (`docs/upgrade/UI_FINDINGS.md`)**: Logged P0/P1/P2 findings across landing, menu grid, hero overlay, scroll story, cart, dining customer/restaurant, and kitchen board.
- **Kitchen Board (`src/dining/KitchenBoard.tsx`)**: Upgraded for 1–2m kitchen-pass legibility with `16–18px` column/table headers, `14–15px` line items, explicit `<StatusBadge />` per ticket (icon + text + color), `12px` elapsed timers, `>= 44px` touch buttons, and visible keyboard focus rings.
- **Previously verified UI upgrades retained**: Landing instant paint without 3D blocking, mobile hero arrow positioning & `>= 44px` targets, ingredient callout side scrims, collapsible Quick Add in cart, compact `124px` QR, capped `max-h-[58vh]` floor plan, `webglcontextlost` static photo fallback, and root `ErrorBoundary`.

## Fallbacks & Remaining Notes
- **Software WebGL (`isSoftwareGl`)**: Automatically skips offscreen GLSL baking and uses deterministic CanvasTexture maps so headless/SwiftShader contexts render without stalls or errors (`0` console errors verified on `#story/biriyani`).
- **Remaining P2 notes**: Standardize `#d9a86c` focus rings on secondary utility pills in legacy modal subviews; re-run standalone Mobile Lighthouse when a standalone Chrome binary is available.

## Credits
- Procedural shader techniques adapted from **gokayfem/glsl-studies** (MIT) and **gokayfem/caldera** (MIT) — verbatim licenses recorded in `THIRD_PARTY_NOTICES.md`.
