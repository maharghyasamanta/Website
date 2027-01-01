# Resutoran Skins Upgrade & Ultra 4K Report

## Summary
- **Skins Inventory**: 15 skins across 7 menu items (`blue`, `campaColaCan`, `campaOrange`, `coffee`, `biriyani`, `momos`, `momo`). All skin IDs, exported APIs, hash routes, and persisted equip/cart/orders formats preserved.
- **Shared Skin Kit (`src/skins/kit/`)**: Built dt-independent 120 Hz spring pulse helper, brushed-foil procedural PBR material (`0.22–0.44` micro-scratch roughness + yaw sweep), particle pool budget helper (`900` high / `350` low), and portrait framing helper (`kit` chunk: `2.99 kB` / `1.38 kB` gzip).
- **Upgraded Tier Skins (version bumped for portrait cache invalidation)**:
  - `zero-lime-classic-foil` (`COMMON`, v2) — shared brushed-foil kit + spring pulse (`2` draw calls, `2` proc textures).
  - `momo-slate-classic` (`COMMON`, v2) — shared brushed-foil kit + spring pulse + exact material restore on dispose.
  - `momo-tawa-sizzle` (`RARE`, v2) — 120 Hz fixed-substep spring pulses across all 4 pulses.
- **Ultra 4K / 240 Hz Adaptive Mode (`src/perf/`)**:
  - Opt-in `Balanced / Ultra 4K` persisted toggle in `SkinsPanel` (`resutoran_v1_quality_mode`), disabled on compact viewports, reduced motion, and software WebGL with `"Needs a high-end GPU"` notice.
  - Native 4K pixel ratio clamping (capped at `3840×2160`), 1-second display refresh detection (snaps `60/75/90/120/144/165/180/240 Hz`), and hysteresis-backed dynamic resolution scaling (`1.00 → 0.50` in `0.05` steps before escalating `stepDownLevel 1 → 4`).
  - `?perf=1` diagnostic overlay (`PerfOverlay.tsx`) with FPS, avg/p95/p99 ms, detected Hz, render scale, drawing buffer size, draw calls, triangles, skin update ms, step-down LOD, and CSV export.

## Verification
- **TypeScript / Tests / Build**: `npx tsc --noEmit && npm run lint && npm test && npm run build` passed (`216/216` tests, `0` failures; `package.json` test glob updated so `src/skins/kit/kit.test.ts` runs automatically).
- **Catalog & Leak Checks (`src/skins/skins.test.ts`)**: Confirmed `src/skins/catalog.ts` contains zero Three.js imports, all 15 skins satisfy metadata and `TIER_FEATURES` ladder invariants, and 50 rapid equip/unequip cycles via `SkinLifecycleController` return `liveHandles/liveGeometries/liveMaterials/liveTextures` to `0`.
- **Browser Screenshots (Headless Chromium / SwiftShader Software GL, zero console/WebGL errors)**:
  - `docs/upgrade/skins-after/classic-foil-v2-desktop.png` (`1440×900`, `?perf=1&skin=zero-lime-classic-foil#showcase`): `16 FPS / 60 Hz`, `64.4 / 125.1 / 125.1 ms`, `100%` scale, `1440×900` buffer, `275` draws, `101,570` tris, `LOD 0/4`.
  - `docs/upgrade/skins-after/showcase-perf-desktop.png` (`1440×900`, Campa Lemon base): `15 FPS / 60 Hz`, `65.6 / 127.2 / 127.2 ms`, `288` draws, `97,636` tris, `LOD 0/4`.
  - `docs/upgrade/skins-after/skins-panel-desktop.png` (`1440×900`): `BASE / COMMON / HOLO` cards, portraits, `Quality [Balanced | Ultra 4K]` toggle, `44px` close button.
  - `docs/upgrade/skins-after/skins-panel-mobile-dialog.png` (`390×844`): clean mobile reflow, `Ultra 4K` disabled with `"Desktop only"`.

## Unverified Real-Hardware Metrics & Verification Steps
No physical GPU, 4K display, or 120–240 Hz panel is available in this container. The following remain **`UNVERIFIED`**:
- Hardware GPU frame times (idle / intro / equip) for all 15 skins.
- Native `3840×2160` Ultra 4K rendering throughput and `120–240 Hz` pacing.
- WebGL2 `EXT_disjoint_timer_query_webgl2` GPU time (displays `N/A` in headless Chromium).
- Real-device visual re-captures of all 12 HOLO skins and `momo-slate-classic` / `momo-tawa-sizzle` (`playwright` screenshot timed out once during software-GL momo transition).

**How to verify on a 4K / high-refresh desktop GPU**:
1. Open the app with `?perf=1#showcase` on a desktop browser with hardware WebGL enabled.
2. Open **Holo Skins**, toggle **Quality → Ultra 4K**, confirm `Buffer` scales toward `3840×2160` and `Hz` snaps to your display (`120`/`144`/`165`/`240 Hz`).
3. Switch across items and skins, wait 5 seconds per skin, and click **Export CSV** in the bottom-left overlay to record `avgMs/p95Ms/p99Ms/drawCalls/triangles/stepDownLevel`.
