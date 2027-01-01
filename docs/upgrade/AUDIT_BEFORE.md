# Phase 0 Audit — Baseline ("Before")

## 1. Environment & Build Baseline
- **Lighthouse (Mobile, built `vite preview`)**:
  - Performance: **70** (`FCP: 1.4 s`, `LCP: 1.4 s`, `TBT: 2,930 ms`, `CLS: 0.001`)
  - Accessibility: **100** (note: automated audit only; keyboard/canvas/focus & live-region gaps documented below)
  - Best Practices: **100**
- **Vite Production Build (`npm run build`, Vite 8.3.0 / Rolldown)**:
  - `dist/assets/index-Cf8ZQzUE.js`: `1,559.42 kB` (`445.14 kB` gzip)
  - `dist/assets/proceduralModels-CPoob3XG.js`: `479.08 kB` (`126.13 kB` gzip)
  - `dist/assets/StudioController-C6NPeH7c.js`: `392.75 kB` (`172.20 kB` gzip)
  - `dist/assets/SodaSceneCanvas-BjkE2aZ_.js`: `195.86 kB` (`58.36 kB` gzip)
  - `dist/assets/OrchardStormController-sC11Avn0.js`: `101.20 kB` (`30.93 kB` gzip)
  - `dist/assets/DumRevealController-Dgs0nh3H.js`: `91.48 kB` (`26.95 kB` gzip)
  - `dist/assets/CafeController-ky7b058B.js`: `69.24 kB` (`20.85 kB` gzip)
  - `dist/assets/DynastyLanternController-Cldtdk9n.js`: `60.03 kB` (`19.15 kB` gzip)
  - `dist/assets/NagpurController-3As3cMG6.js`: `52.23 kB` (`15.66 kB` gzip)
  - `dist/assets/GlacialShatterController-Bke-hSvD.js`: `50.56 kB` (`15.51 kB` gzip)
  - `dist/assets/skins-D0XnD72Z.js`: `45.76 kB` (`15.87 kB` gzip)
  - `dist/assets/EmeraldSovereignController-CBu9ySbi.js`: `41.18 kB` (`12.66 kB` gzip)
  - `dist/assets/MomoCascadeController-BYCo6-Nb.js`: `35.18 kB` (`12.21 kB` gzip)
  - `dist/assets/BambooUnveilController-DgxAaPJB.js`: `30.13 kB` (`9.61 kB` gzip)
- **Screenshots Captured**: 68 PNGs in `docs/upgrade/before/` (desktop `1440x900` + mobile `390x844` for landing, cart, dining customer, dining restaurant, story, exploded biriyani, and all 14 `FLAVOR_ORDER` hero & macro frames).

---

## 2. Top 10 3D Realism Flaws
1. **Default `RoomEnvironment` washes out showcase metals & glass (`SodaSceneCanvas.tsx`)**: All hero food & beverage items still share `RoomEnvironment`, giving cans, copper, glaze, and glass uniform gray-white studio reflections instead of warm editorial strip-softboxes, cool rim edge light, and warm table bounce.
2. **Oversaturated, lumpy copper & missing tin interior (`biriyani` handi)**: Copper reads orange-brown (`~#c86a24`) with low-frequency lumpy surface ripples instead of desaturated planished copper (`#b87333`) with high-frequency GLSL hammered normal/roughness variation, dark crevice patina, and contrasting tin-lined interior.
3. **Faceted plate rim & upright geometric herbs (`bengali` & `biriyani`)**: `bengali` plate edge shows polygon teeth / z-fighting against rice; mint/coriander leaves stick vertically out of rice mounds like flat green triangles rather than draped chopped herbs (`04_mudcrack` / natural leaf drape). Egg & aloo look overly smooth/plastic.
4. **Painted stripes & stiff stalks on Darjeeling & Panfried momos (`momo`, `darjeelingFried`)**: Momos resemble glazed red sausages with painted vertical sear stripes; whole green spring onion stems lie stiffly like rods beside a flat jagged lettuce leaf cutout instead of draped scallions and matte steamed/seared pleat dough with patchy satin chili-oil glaze (`clearcoat: ~0.25`, `roughness: 0.45–0.6`).
5. **Hidden momos & floating bamboo steamer (`momos`)**: In `momos-macro-desktop.png`, the camera angle hides the dumplings inside the bamboo wall, and the bamboo steamer floats with a visible gap above a flat black circular disk instead of woven burlap liner + soft contact AO.
6. **Spirit bottle/tumbler label noise & flat glass (`spirit`)**: Paper label has harsh high-contrast pixel speckles; glass outer/inner refraction looks smoky grey instead of clean crisp softbox highlight strips, thick refracting tumbler base, `ior: 1.5`, and cloudy-core `ior: 1.31` ice cubes without sharp polygon corners or dark grounding rings.
7. **Boxy floating condensation & repeating dark table knots (`classic`, `campa`)**: Condensation dots read as tiny crisp white squares/dots hovering over the aluminum and PET bottle; table planks show repeated black knot-hole blotches and wide dark seams without `anisotropy: 16` wood micro-grain.
8. **Underwhelming steam (`biriyani`, `bengali`, `momos`)**: Steam particles are barely visible faint smudges instead of 40–60 camera-facing noise-eroded particles rising, expanding, drifting, and fading (`opacity: 0.10–0.22`) with cheap key-lit warm scattering tint.
9. **Harsh circular black coaster disks & neighbor prop bleed (`bengali`, `biriyani`)**: Every hero prop rests on a sharp-edged dark grey circle disk rather than blended contact shadow + woven burlap/felt pad (`10_weave.glsl`), and neighbor seats on the carousel peek into frame (`momos` steamer visible on right of `bengali-macro`).
10. **Low-contrast backdrop wall artifacts (`campa`)**: The poster backdrop behind the translucent Campa bottle shows low-frequency banded lettering that smudges behind transmission.

---

## 3. Top 10 2D UI/UX Flaws
1. **Mobile Showcase arrow collision (`spirit-hero-mobile.png`)**: On `390x844`, the left/right circular arrows (`#prev`, `#next`) sit directly over the "SPIRIT OF YOUR CHOICE" display headline.
2. **Unreadable exploded callout labels (`exploded-biriyani-desktop.png`)**: Left-side callout copy ("Cast Brass Handi") floats directly over bright wood planks and neighbor props without a subtle dark gradient/backing, failing readability.
3. **Dining Customer auto-opened action sheet (`dining-customer-desktop.png`)**: `#dine/customer` opens a floating "Choose how to continue" tray that overlaps the bottom of the QR card and clips off the viewport fold.
4. **Heavy `1.56 MB` main entry bundle & `2,930 ms` Mobile TBT**: Three.js and all 14 item builders load/build eagerly when entering 3D, yielding Mobile Lighthouse Performance `70` and a multi-second freeze on initial 3D entry in SwiftShader/mobile.
5. **Overstuffed Cart Modal (`cart-desktop.png`)**: `ShopModal` embeds a 14-item "Quick Add Collection" catalog grid inside the checkout dialog, bloating modal height and competing with line-item quantity adjustments and Checkout.
6. **Showcase lower-third headline overlap on smaller viewports**: Huge two-line title overlaps the table edge / garnish props on both mobile and mid-height desktop viewports.
7. **Live Dining Console table map clipping (`dining-restaurant-desktop.png`)**: On `1440x900`, Table 3 is sliced at the bottom edge of the floor canvas and status legend items lack structured contrast cards.
8. **Border radius & gold token inconsistency**: UI mixes `rounded-full` pills, `rounded-sm` hairlines, `rounded-xl`, `rounded-2xl`, and 4 subtly different gold hexes (`#cf9e61`, `#d0a473`, `#e8be84`, `#d9a86c`).
9. **Missing `aria-live` cart announcements & WebGL resilience**: Cart updates have no polite screen-reader announcement, `<canvas>` needs descriptive active-dish `aria-label`, and WebGL context loss (`webglcontextlost`) has no static cached portrait fallback or React `ErrorBoundary`.
10. **Ambiguous header navigation on Landing (`landing-desktop.png`)**: Landing header displays `INGREDIENTS / TASTE / ECO / REVIEWS` drawer tabs that have no active item context on the landing screen.
