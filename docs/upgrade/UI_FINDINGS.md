# Resutoran UI Audit Findings (T10)

Reviewed surfaces: Landing, Available Menu Grid, Hero Overlay, Ingredient Callouts, Scroll Story, Cart Drawer, Dining Customer View, Dining Restaurant View, Kitchen Board, Floor Plan, and Table Scan View.

## P0 (Critical — Fixed)
- **Kitchen Board distance readability (`src/dining/KitchenBoard.tsx`)**: Column headers (`14px`), table titles (`14px`), line items (`12px`), and elapsed timers (`10.5px`) were too small to read from 1–2m away at the kitchen pass, and action buttons were `36px` tall. Fixed by raising headers/table labels to `16–18px`, line items to `14–15px`, timers to `12px`, and touch targets to `44px` minimum.
- **Kitchen Board status redundancy (`src/dining/KitchenBoard.tsx`)**: Ticket cards relied primarily on column position rather than explicit icon + text status badges. Fixed by rendering `<StatusBadge status={order.status} />` inside every ticket header.
- **WebGL failure recovery (`src/components/SodaSceneCanvas.tsx`, `src/main.tsx`)**: Context loss and runtime errors previously risked blank frames. Fixed with `webglcontextlost`/`webglcontextrestored` static photo fallback (`src/three/webglFallback.ts`) and root `ErrorBoundary`.
- **Bundle blocking landing paint (`src/App.tsx`, `vite.config.ts`)**: `index-*.js` was `1,559.42 kB` (`445.14 kB` gzip) before splitting. Reduced to `372.51 kB` (`94.65 kB` gzip) with isolated `vendor-three`, lazy `DiningPage`, and lazy `vendor-qr`.

## P1 (High — Fixed)
- **Hero Overlay mobile navigation (`src/components/HeroOverlay.tsx`, `src/index.css`)**: Side arrows overlapped mid-screen copy on `390x844` and bottom dashes clipped. Repositioned arrows to `top-[34%]` on mobile with `>= 44px` touch targets and responsive dash width.
- **Ingredient callout readability (`src/components/IngredientCalloutOverlay.tsx`)**: Added subtle desktop side scrims so callout copy holds `>= 4.5:1` contrast over bright 3D studio highlights.
- **Header clutter on landing (`src/components/Header.tsx`)**: Item nav tabs are hidden on the landing view so the editorial entry stays focused and calm.
- **Quick Add friction in cart (`src/components/SectionDrawer.tsx`)**: Converted Quick Add inside `ShopModal` into a collapsible panel so the cart total and checkout action stay immediately visible.
- **Dining scan/floor plan crowding (`src/dining/TableScanView.tsx`, `src/dining/FloorPlan.tsx`, `src/dining/RoomOverview.tsx`)**: Compacted QR to `124px`, constrained floor plan to `max-h-[58vh]`, and replaced loose labels with a structured dark legend bar.

## P2 (Polish / Remaining Minor Items)
- **Keyboard focus ring consistency**: Ensure secondary utility pills across older modal subviews match the `#d9a86c` `:focus-visible` ring now used on arrows and kitchen board actions.
- **Reduced motion coverage**: Major scroll story transitions, spin, scramble, and hero transitions already respect `reduceEffects` / `prefers-reduced-motion`; keep checking custom skin intro animations.
- **Standalone Lighthouse Mobile run**: Standalone `/usr/bin/chromium` is absent in this container environment; baseline Mobile Lighthouse (`Perf 70, A11y 100, BP 100`) was recorded in `docs/upgrade/AUDIT_BEFORE.md`, while final verification uses Playwright Chromium headless captures + bundle chunk reporting.
