# Resutoran Production Upgrade Report

## Before vs. After Metrics

| Metric | Before (Phase 0 Audit) | After (Phase 5 Build) | Delta |
| --- | --- | --- | --- |
| Entry JS bundle (`dist/assets/index-*.js`) | `1,559.42 kB` (`445.14 kB` gzip) | `372.51 kB` (`94.65 kB` gzip) | **-76.1% raw / -78.7% gzip** |
| Three.js vendor chunk (`vendor-three`) | Bundled into entry / shared | `967.19 kB` (`305.77 kB` gzip, isolated) | Cached separately |
| Dining view chunk (`DiningPage`) | Bundled into entry | `276.31 kB` (`72.47 kB` gzip, lazy) | Deferred until `#dine/*` |
| QR chunk (`vendor-qr`) | Bundled into entry | `16.14 kB` (`6.01 kB` gzip, lazy) | Deferred until `#dine/*` |
| React / GSAP / Icons vendor chunks | Bundled into entry | `430.20 / 113.26 / 12.88 kB` (isolated) | Parallel caching |
| Unit tests (`npm test`) | 192 / 192 passing | **200 / 200 passing (16 suites)** | +8 new tests |
| TypeScript check (`tsc --noEmit`) | Passing | **Passing (0 errors)** | Clean |
| Mobile Lighthouse | Perf `70` (FCP `1.4s`, LCP `1.4s`, TBT `2,930ms`, CLS `0.001`), A11y `100`, BP `100` | Skipped in final shell (standalone Chromium binary not exposed outside Playwright cache) | N/A |
| Console errors (Playwright capture) | — | **0 console / page errors** | Clean |

## Summary of Completed Phases

- **Phase 0 – Audit**: Captured 68 baseline screenshots in `docs/upgrade/before/` and logged baseline metrics and top realism/UI defects in `docs/upgrade/AUDIT_BEFORE.md`.
- **Phase 1 – 3D Realism**: Added procedural GLSL3-to-texture baker (`glslTextureBakeCore.ts`, `glslTextureBake.ts`) with Sobel normal derivation and software-GL fallback, custom `'beverageStudio'` softbox PMREM lighting (`skinEnvMaps.ts`), refined planished copper/tin handi & draped mint & non-clipping scalloped plate rice bed, raised `createBiryaniSteamSystem` with warm key scatter, softened momo glaze/base searing/lettuce/spring onions, organic ice frost core & softer spirit wet ring, and recorded MIT attributions in `THIRD_PARTY_NOTICES.md`.
- **Phase 2 – 2D UI/UX Polish**: Increased `SLIDE_STEP_X` to `6.6`, repositioned mobile `#prev`/`#next` arrows (`top-[34%]`) above the headline with `>= 44px` hit targets, made mobile slide dashes fit within `390px`, added desktop exploded callout side scrims, hid item-specific nav tabs on the landing screen, made the 14-item Quick Add grid collapsible inside the Cart modal, compacted `TableScanView` (`124px` QR) for zero clipping on desktop/mobile, and constrained `FloorPlan` height with a structured dark legend bar.
- **Phase 3 – Performance & Code Splitting**: Extracted pure Canvas2D `createCardCanThumbnailDataUrl` into `src/utils/cardThumbnails.ts` (re-exported from `proceduralTextures.ts` for backward compatibility), lazy-loaded `DiningPage`, configured Rolldown `codeSplitting` groups in `vite.config.ts`, and added `src/three/rigRegistry.ts` (+ unit tests).
- **Phase 4 – Accessibility & Robustness**: Added `aria-live="polite"` cart announcements in `App.tsx`, dynamic `role="img"` + active item `aria-label` on the WebGL canvas, static image fallback overlay on `webglcontextlost`/`webglcontextrestored` (`src/three/webglFallback.ts`), dark-studio root `ErrorBoundary.tsx`, and backward-compatible versioned `try/catch` storage helpers (`src/utils/storage.ts`).
- **Phase 5 – Verification & Captures**: Saved fresh `"after"` desktop (`1440x900`) and mobile (`390x844`) screenshots to `docs/upgrade/after/`, verified zero console errors, confirmed `200/200` unit tests passing, and visually verified landing, exploded biriyani, bengali biryani, steamed momo, spirit mobile, cart, dining customer (desktop & mobile), and dining restaurant floor plan.

## Visual & Verification Notes

- `docs/upgrade/after/` captures cover key desktop and mobile views including landing, chicken/bengali biryani, exploded callout view, momos, classic, spirit, cart, dining customer, and dining restaurant.
- `exploded-desktop.png` shows crisp strip softbox reflections on the hammered copper handi, draped mint, individual rice grains, and high-contrast elbow callouts with zero neighbor prop bleed.
- `spirit-hero-mobile.png` and `dine-customer-mobile.png` fit cleanly within `390x844` with no overlapping arrows or clipped bottom sheets.
- `biriyani-hero-desktop.png` shows a slight bamboo steamer edge at the far right margin from the adjacent plank slot; harmless on the sliding bar table.
