# Resutoran Interactive Dining & 3D Culinary Showcase — Full Design, Workflow & System Blueprint

**Resutoran (レストラン)** unifies a luxury culinary landing hub, a procedural 3D WebGL stage, a GSAP Scroll Story narrative, and a synchronized walk-in table ordering & restaurant kitchen system inside a single client-first React 19 + TypeScript application. This document provides the **as-built screen designs, visual token system, end-to-end architecture workflows, and complete technical/data blueprint** covering everything implemented today with zero code changes planned.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> **Blueprint Baseline**: Every screen layout, workflow, entity schema, guardrail, and UI token documented below reflects the **live, verified production codebase** as currently running, with no pending modifications.

- **Complete Scope**: Covers all four hash-routed experience modes (`Landing Hub`, `3D Stage`, `Scroll Story`, and `Dining Workspace` for Guests and Restaurant Staff).
- **Screen Designs & Wireframes**: Includes visual composition diagrams, layout grids, palette tokens, and typographic scales for every view.
- **Architecture Workflows & Data Blueprint**: Details cross-view routing, lazy Three.js/WebGL lifecycle, atomic `localStorage` + `BroadcastChannel` transactions, rotating unique table IDs, live price overrides, and state machine transitions.

---

## 1. Overview & Core Concept

- **What It Does**: Showcases **9 signature items** (`7` zero-sugar craft sodas & Campa 50-Year heritage drinks + `2` slow-cooked dum biryanis) across three exploration lenses—scrollable Menu Grid, interactive 360° 3D Studio Stage, and pinned Scroll Story chapters—connected seamlessly to a live walk-in dining engine (`4` dining tables, `16` total seats).
- **Primary Personas**:
  - **Walk-In Diners & Shoppers**: Inspect dishes/drinks in 3D, add items to the showcase bag, or select a table & seat (`#dine/customer`) to send special-noted orders straight to the kitchen and watch real-time status updates.
  - **Restaurant Front-of-House & Kitchen Operators**: Monitor floor occupancy (`#dine/restaurant`), receive instant incoming audio/visual alerts, advance kitchen tickets (`New` → `Preparing` → `Ready` → `Served`), print per-table QR cards, adjust live menu prices, and audit the Delivered Order History.
- **Key Value**: Combines high-craft 3D food/beverage presentation with resilient zero-login table operations backed by pure, deterministic state logic.

---

## 2. Visual Designs & UI Screen Blueprints

### A. Design System Tokens & Palette

| Token / Role | Value / Palette | Applied Surfaces & Purpose |
| :--- | :--- | :--- |
| **Canvas Ground** | `#0b0e14` / `#070b12` | Global viewport backdrop, Landing, Dining, and Scroll Story summary ground |
| **Elevated Studio Card** | `#121620` (active `#171c28`) | Role cards, menu cards, Customer/Restaurant consoles, Price rows |
| **Glass & Modal Surfaces** | `rgba(8–28, 6–24, 5–32, 0.86–0.97)` | Theme-reactive drawers, Cart/Shop modals, sticky Order summary, Table panel |
| **Primary Caramel Gold** | `#d0a473` / Hover `#dbb283` / Light `#e8be84` | Primary CTAs (`Order at Table`, `Cart`, `Add to cart`), active tabs, kickers |
| **Caramel Border Line** | `#cf9e61` (`rgba(207,158,97,0.28–0.55)`) | Secondary outline actions, table ID chips, modal edge framing |
| **Semantic Status** | Emerald `#10b981` · Crimson `#b91c1c` · Amber `#f59e0b` | `Available`/`Served`/`Ready`, `Occupied`/`Cancelled`, `Order active`/`Preparing` |
| **Flavor Lighting Pairs** | Dynamic Radial `--bg-inner` → `--bg-mid` → `--bg-outer` | Flavor-specific atmospheric backdrop shifting smoothly (`1.2s` cubic ease) |
| **Display Face** | `Archivo` (760–900 Black Condensed/Extended) | Stage hero headlines, Floor/Console titles, section numerals |
| **Body & Controls Face** | `Manrope` (400–700) | Descriptions, menu item titles, form fields, buttons, table cells |
| **Editorial & Numeric** | `Newsreader` (Semibold / Italic) + `tabular-nums` Monospace | Brand wordmark, culinary taglines, `₹` INR prices, timestamps, Table IDs |

### B. Screen Design Wireframes (Desktop `1440×900` & Mobile `390×844` Reflow)

#### 1. Persistent Global Header & Navigation Shell

```text
┌─────────────────────────────────────────────────────────────────────────────────┐
│ レストラン              Ingredients   Taste   Eco   Reviews   [Scroll story] [Contact]  [Order at Table (N)] [Cart (K)] │
│ Resutoran  [<- Menu*]                                                           │
└─────────────────────────────────────────────────────────────────────────────────┘
  * [<- Menu] appears contextually in Scroll Story & 3D Showcase; stacks cleanly on mobile.
```

#### 2. Landing Hub (`#home` / `/`) — Unified Entry & Menu Grid (Default View)

```text
┌─────────────────────────────────────────────────────────────────────────────────┐
│                          WALK-IN DINE-IN SERVICE                                │
│                          Resutoran Table & Menu                                 │
│      Chilled craft sodas, Campa 50-Year heritage cans & slow-cooked biryanis    │
│                         Saturday, 26-12-26 · HH:MM AM                           │
│                                                                                 │
│   ┌───────────────────────────────────┐   ┌───────────────────────────────────┐ │
│   │ [Icon] Customer View              │   │ [Icon] Restaurant View   [N new]  │ │
│   │ Browse drinks/biryanis, pick      │   │ Live floor & kitchen desk, alerts,│ │
│   │ table/seat, track kitchen live.   │   │ Kanban board, QR, Pricing, History│ │
│   │ ───────────────────────────────── │   │ ───────────────────────────────── │ │
│   │ [ Open Customer View -> ]         │   │ [ Open Restaurant View -> ] 0 act │ │
│   └───────────────────────────────────┘   └───────────────────────────────────┘ │
│                                                                                 │
│   Available Menu   [All (9)] [Beverages (7)] [Food (2)]     [Grid | Scroll story]│
│   ───────────────────────────────────────────────────────────────────────────── │
│   FOOD · DUM BIRYANI                                                   2 dishes │
│   ┌──────────────────────────────────┐  ┌──────────────────────────────────┐    │
│   │ [Handi Img] Chicken Biriyani  -> │  │ [Plate Img] Bengali Biryani   -> │    │
│   │ ₹150                [+ Add]      │  │ ₹180                 [+ Add]     │    │
│   └──────────────────────────────────┘  └──────────────────────────────────┘    │
│   BEVERAGES · CHILLED CRAFT & CAMPA                                    7 drinks │
│   [ Compact 2-to-4 Column Responsive Beverage Grid Cards w/ Quick-Add & 3D ]    │
└─────────────────────────────────────────────────────────────────────────────────┘
```

#### 3. Interactive 3D Studio Stage (`#showcase` / `#beverages` / `#food`)

```text
┌─────────────────────────────────────────────────────────────────────────────────┐
│  [Global Header Overlay w/ Subtle Top Scrim]                                    │
│                                                                                 │
│                        [ Floating Ingredient Callouts ]                         │
│                    (projected leader lines when Exploded)                       │
│                                                                                 │
│                           ╭───────────────────╮                                 │
│                           │  3D Procedural    │                                 │
│                           │  Can/Bottle/Handi │       [ < ]           [ > ]     │
│                           │  + Floating Spices│                                 │
│                           │  on Walnut Coaster│       ── ── ── ── ── (dashes)   │
│  CATEGORY KICKER          ╰───────────────────╯                                 │
│  ITEM HERO TITLE                                                                │
│  Editorial italic tagline · ₹Price · Volume                                     │
│  [ Order Now -> ]  [ Inspect Layers ]                                           │
│                                                                                 │
│        ( Controls Dock: [Table View] [Auto-Spin] [Explode] [Reset] )            │
└─────────────────────────────────────────────────────────────────────────────────┘
```

#### 4. Scroll Story Mode (`#story`) — Pinned Chapter + Progress Rail

```text
┌─────────────────────────────────────────────────────────────────────────────────┐
│  01 / 09 · BEVERAGE · ZERO SUGAR                                          (o)   │
│  DIET CLASSIC                                                             (o)   │
│  Crisp Botanical Guarana & Tart Cherry                                    (*)   │
│                                             ╭─────────────────╮           (o)   │
│  ┌───────────────────────────────────┐      │  Live Scrubbed  │           (o)   │
│  │ 01 INGREDIENTS  02 TASTE  03 PRICE│      │  3D Object:     │           (o)   │
│  │ ▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░ │      │  Spin 0°..360°  │           (o)   │
│  │                                   │      │  Explode 0..1..0│           (o)   │
│  │ Active Beat Panel                 │      ╰─────────────────╯           (o)   │
│  │ (Ingredients list / Taste bars /  │                                    < >   │
│  │  Effective ₹Price + [Add to cart])│      [Scroll to rotate hint]      Rail   │
│  └───────────────────────────────────┘                                          │
│                                                                                 │
│  [Scrolls down through 9 chapters into full 3-column Menu Summary Matrix]       │
└─────────────────────────────────────────────────────────────────────────────────┘
```

#### 5. Customer View (`#dine/customer` & `#dine/customer/table-N`)

```text
┌── HUB MODE (No Table Selected) ─────────────────────────────────────────────────┐
│  ┌───────────────────────────────────┐   ┌───────────────────────────────────┐  │
│  │ [●] Available Menu                │   │ [ ] Which table are you at?       │  │
│  └───────────────────────────────────┘   └───────────────────────────────────┘  │
│  Active Tab Panel: Full Available Menu Grid  OR  Visual Floor Picker + Cards   │
└── SEATED TABLE MODE (#dine/customer/table-1) ───────────────────────────────────┘
│  [<- Change table]  TABLE 1  [ID: T1-GYFK]  ·  Window · 2 seats                 │
│  ┌──────────────────────────────────────────┐ ┌──────────────────────────────┐  │
│  │ Menu [All | Drinks | Biryani]            │ │ YOUR ORDER  (Sticky / Sheet) │  │
│  │ ┌─────────────────┐ ┌─────────────────┐  │ │ [Import showcased cart (N)]  │  │
│  │ │ Chicken Biriyani│ │ Diet Classic    │  │ │ Seat: (Whole) (1) (2)        │  │
│  │ │ ₹210   [- 1 +]  │ │ ₹60     [+ Add] │  │ │ Guest Name · Order Note      │  │
│  │ │ [Note input...] │ └─────────────────┘  │ │ Line items + Remove/Clear    │  │
│  │ └─────────────────┘                      │ │ Subtotal: ₹210  [Place Order]│  │
│  │ Live Order Tracker (New/Prep/Ready/Served│ └──────────────────────────────┘  │
│  └──────────────────────────────────────────┘                                   │
```

#### 6. Restaurant View (`#dine/restaurant`) — Full Console + Bottom Delivered History

```text
┌─────────────────────────────────────────────────────────────────────────────────┐
│  RESTAURANT OPERATIONS          [Live Room | Kitchen | Tables | Prices] [Alerts]│
│  LIVE DINING CONSOLE                                                            │
│  [Notice Banner: ORD-2001 delivered! Table 1 unique ID rotated to T1-CS5P]      │
│                                                                                 │
│  Tab 1 (Live Room): [5 KPI Cards] + [Interactive Floor Plan] + [Table Panel]    │
│  Tab 2 (Kitchen):   [New] | [Preparing] | [Ready] | [Served] Kanban Columns     │
│  Tab 3 (Tables):    [4 Table Cards w/ ID: T#-XXXX + Bill Out] + [QR Print]      │
│  Tab 4 (Prices):    [Menu Pricing Grid w/ ₹ Input, Save, Custom tag, Reset All] │
│  ────────────────────────────────────────────────────────────────────────────── │
│  DELIVERED ORDER HISTORY (Always visible at bottom)       [N orders] [₹Revenue] │
│  ┌────────────────────────────────────────────────────────────────────────────┐ │
│  │ ORDER     | TABLE          | TABLE ID   | ITEMS & GUEST       | TOTAL |TIME│ │
│  │ ORD-2001  | Table 1 · St 1 | [T1-GYFK]  | 1× Chicken Biriyani |  ₹210 |Time│ │
│  └────────────────────────────────────────────────────────────────────────────┘ │
│  (On mobile <768px, table converts seamlessly into zero-overflow stacked cards)  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Key Product Decisions & Trade-Offs

- **Local-First Synchronized Multi-Tab State**:
  - *Chosen Approach*: Atomic `localStorage` read-modify-write transactions paired with `BroadcastChannel` + native `storage` listeners.
  - *Why*: Eliminates backend provisioning/auth friction so any browser tab acting as a guest seat and any tab acting as the kitchen console stay synchronized in milliseconds.
- **Lazy Three.js Canvas Mounting & Procedural Generation**:
  - *Chosen Approach*: Defers WebGLRenderer creation until entering `#showcase` or `#story`, synthesizing cans, contour PET bottles, copper handis, ceramic platters, and normal/roughness maps procedurally in-browser.
  - *Why*: Zero broken external `.glb` or texture URLs and immediate initial render speed on Landing and Dining views.
- **Rotating Unique Table IDs with Historical Snapshots**:
  - *Chosen Approach*: Active tables hold generated Crockford-encoded IDs (`T1-XXXX`) in `activeTableIds`. Transitioning an order to `served` or closing a table rotates the table to a guaranteed collision-free ID while preserving the `tableCodeId` snapshot inside completed orders.
  - *Why*: Prevents replay/confusion between consecutive guest seatings while keeping **Delivered Order History** forensically accurate.
- **Live Price Overrides vs. Frozen Order Totals**:
  - *Chosen Approach*: Restaurant price adjustments mutate `priceOverrides`, dynamically updating menu displays, showcase pricing, scroll chapters, and cart subtotals via `getEffectivePrice()`, leaving past and in-flight orders untouched.
  - *Why*: Protects accounting integrity for previously placed kitchen tickets.

---

## 4. Technical Architecture & Architecture Workflows

### A. System Component & State Boundary Diagram

```text
┌───────────────────────────────────────────────────────────────────────────────┐
│                         UI PRESENTATION & VIEW ROUTER                         │
│   Hash Listener (#home / '' -> Landing | #story/:id | #showcase | #dine/*)    │
└──────────┬───────────────────────┬───────────────────────┬────────────────────┘
           │                       │                       │
           ▼                       ▼                       ▼
┌─────────────────────┐ ┌─────────────────────┐ ┌───────────────────────────────┐
│  LANDING & MODALS   │ │  3D & STORY ENGINE  │ │       DINING WORKSPACE        │
│ · Header Navigation │ │ · Lazy WebGL Canvas │ │ · Customer Hub (Menu/Tables)  │
│ · Role Entry Cards  │ │ · Procedural Rigs & │ │ · Table Cart & Order Tracker  │
│ · Available Menu    │ │   Surface Textures  │ │ · Live Room Floor SVG + Panel │
│ · SectionDrawer     │ │ · Carousel & Liquid │ │ · 4-Col Kitchen Kanban Board  │
│ · Shop & Contact    │ │   Slosh Physics     │ │ · Tables + QR Print + Prices  │
│   Modals            │ │ · GSAP ScrollTrigger│ │ · Delivered Order History Log │
└──────────┬──────────┘ └──────────┬──────────┘ └───────────────┬───────────────┘
           │                       │                            │
           └───────────────────────┼────────────────────────────┘
                                   ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                     UNIFIED APPLICATION & SYNC ENGINE                         │
│ · App Cart State + Effective Price Catalog Resolver (Catalog + Overrides)     │
│ · Dining Hook (useDining): Toast Queue, Highlight Timers, Sound/Web Notifs    │
│ · Pure Domain Rules Engines (Orders Engine · Physics Math · Scroll Story Math)│
│ · Realtime Sync Adapter <==> BroadcastChannel + Atomic localStorage Storage   │
└───────────────────────────────────────────────────────────────────────────────┘
```

### B. End-to-End Architecture Workflows

#### Workflow 1: Customer Ordering → Cross-Tab Sync → Kitchen Completion → Table ID Rotation

```text
  [Guest Tab: Customer View]                 [Sync Adapter]              [Staff Tab: Restaurant View]
  ──────────────────────────                 ──────────────              ──────────────────────────
  1. Select Table (e.g. Table 1)
     Shows active ID: T1-GYFK
  2. Add items w/ live price overrides
     + optional Seat, Guest Name, Notes
  3. Click [Place Order]
        │
        ├──► transact(placeOrder):
        │    · Validates table, seat, name, notes, 15s cooldown, <=3 New orders
        │    · Freezes line prices & snapshots active tableCodeId ("T1-GYFK")
        │    · Opens or reuses TableSession (`SES-1001+`)
        │    · Creates Order (`ORD-2001+`) & unread Notification (`NTF-3001+`)
        │    · Persists atomically to localStorage
        │         │
        │         └──► BroadcastChannel + storage event ──────────────────► 4. Updates KPIs, Floor Plan
        │                                                                      triggers 10s highlight ring,
        │                                                                      optional audio chime, Toast
        │                                                                   5. Staff clicks [Start preparing]
        │                                                                      -> [Mark ready] (alerts Guest/Staff)
        │                                                                      -> [Mark served]
        │         ◄── BroadcastChannel + storage event ◄─────────────────────┘
        │                                                                      transitionOrderStatus('served'):
  6. Order Tracker shows "Served"                                              · Sets servedAt timestamp
     Table badge reflects new ID                                               · Allocates NEW unique Table ID
                                                                                 (e.g. T1-CS5P) != T1-GYFK
                                                                               · Appends row to Delivered Order
                                                                                 History retaining OLD ID T1-GYFK
                                                                               · Shows notice banner w/ new ID
```

#### Workflow 2: Live Menu Price Editing & Propagation

```text
  [Restaurant -> Prices Tab]
        │
        ├──► Validate input: integer INR only (`₹1` .. `₹9999`)
        │      └─► Invalid -> Inline field error; state unchanged
        │
        └──► Valid -> transact(setMenuPriceOverride):
               · Deletes override if equal to catalog default, else saves integer override
               · Persists & broadcasts updated `priceOverrides`
                     │
                     ├──► Live Updates: Landing Grid · Customer Menu · Table Cart
                     │                  Scroll Story Beats/Summary · 3D Hero · ShopModal
                     └──► Isolated: Existing/past `DiningOrder` price snapshots stay frozen
```

#### Workflow 3: Interactive 3D Showcase & GSAP Scroll Story Orchestration

```text
  View Transition (#showcase or #story)
        │
        ├──► Mounts Three.js WebGL Stage (RoomEnvironment + 3-pt lighting + walnut table)
        │
        ├──► Showcase Mode:
        │      · Smooth rotary carousel turns (`evaluateTableTurnFrame`) across catalog
        │      · Mouse parallax, berry cursor repulsion, continuous liquid caramel slosh
        │      · [Explode] lifts model parts & updates DOM `IngredientCalloutOverlay` coordinates
        │
        └──► Scroll Story Mode:
               · Dedicated scroller owns 9 tall chapter sections + Menu Summary section
               · GSAP `ScrollTrigger` maps chapter scroll progress [0..1]:
               │   ├── 0.00–0.38 -> Beat 01 · INGREDIENTS
               │   ├── 0.34–0.72 -> Beat 02 · TASTE (metric bar gauges)
               │   └── 0.68–1.00 -> Beat 03 · PRICE (effective INR + Add to cart)
               └── Writes `spinDeg (0..360)` and smooth `explode (0->1->0)` into mutable refs
                   waking Three.js frames via `storyWakeRef` with zero React re-renders/frame
```

---

## 5. System & Data Blueprint Reference

### A. Core Domain Schemas & State Blueprint

```text
FlavorConfig (Immutable Base Catalog · 9 Items)
├── id: FlavorId ('classic' | 'blue' | 'campa' | 'campaLemon' | 'campaColaCan' | 'campaOrange' | 'coffee' | 'biriyani' | 'bengali')
├── category: 'drinks' | 'biryani'
├── price: number (Base INR: 20, 40, 60, 150, 180)
├── volumeLabel, heroLines, tagline, packSizes, bgInner/bgMid/bgOuter, fogHex, can hexes
├── ingredients[]: { name, detail, amount }
├── tasteProfile[]: { label, score }
└── anatomyCallouts[]: { id, label, detail, side, localAnchor[x,y,z], explodeLiftY }

DiningState (Persisted Shared Ledger · `resutoran_v1_dining_data`, version: 1)
├── orders: DiningOrder[]
│     ├── id ('ORD-2001+'), sessionId, tableId, tableLabel, tableCodeId (snapshot)
│     ├── seat (1..N | null), guestName, orderNote, deviceId
│     ├── items: { itemId, name, unitPriceInr, qty, lineTotalInr, note }[]
│     ├── totalUnits, totalInr, status ('new'|'preparing'|'ready'|'served'|'cancelled')
│     └── createdAt, updatedAt, readyAt, servedAt, cancelledAt, cancelledBy, history[]
├── sessions: TableSession[]
│     └── { id ('SES-1001+'), tableId, tableCodeId, openedAt, closedAt, orderIds[] }
├── notifications: DiningNotification[]
│     └── { id ('NTF-3001+'), kind, orderId, tableId, tableLabel, seat, guestName, itemsSummary, totalInr, message, createdAt, seen }
├── activeTableIds: Record<string, string>  ──► e.g., { 'table-1': 'T1-GYFK', ... }
├── priceOverrides: Partial<Record<FlavorId, number>>
└── counters: { nextOrderNumber, nextSessionNumber, nextNotificationNumber, nextTableTokenNumber }

DeviceDiningState (`resutoran_v1_dining_device`)
└── { deviceId, selectedTableId, selectedSeat, guestName, orderNote, draft[], lastOrderAt, myOrderIdsByTable }

DiningPreferences (`resutoran_v1_dining_prefs`)
└── { soundEnabled: boolean, browserNotificationsEnabled: boolean }
```

### B. Deterministic Rules, State Machines & Guardrails Blueprint

- **Order Transition State Machine**:
  - `Staff Allowed`: `new → {preparing, cancelled}`, `preparing → {ready, cancelled}`, `ready → {served}`, `served → ∅`, `cancelled → ∅`.
  - `Customer Allowed`: `new → {cancelled}`, all later states → `∅`.
- **Unique Rotating Table ID Generator**:
  - Alphabet: `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (32 ambiguity-free characters).
  - Format: `T<TableNum>-<4-char Knuth multiplicative hash of sequence counter>`.
  - Guarantee: `allocateNextTableId()` advances sequence tokens until the candidate differs from both the previous table ID and every other active table's ID, triggered automatically on `nextStatus === 'served'` or **Bill out** (`closeTableSession()`).
- **Validation & Anti-Spam Guardrails**:
  - Item quantity: `1`–`20` per line; max `25` units and `₹25,000` per order; guest name `≤40` Unicode-letter/punctuation chars; item note `≤120` chars; order note `≤200` chars; `15s` per-device cooldown; max `3` concurrent `new` orders per table; menu prices `₹1`–`₹9,999` integer INR.
- **Verification Gates**:
  - `47` deterministic unit tests (`node:test`) spanning order engine, rotation uniqueness, price overrides, 3D carousel/slosh/placement math, callout slot collision prevention, and scroll-story interpolation.
  - Strict TypeScript type checking (`tsc --noEmit`), Vite production bundling (`vite build`), and multi-viewport headless Chromium behavioral verification (`1440×900` desktop & `390×844` mobile) with zero console errors or horizontal overflow.

---

## 6. Upcoming Website Upgrades & Feature Log

This file is the living architecture and design blueprint for Resutoran inside the repository. As upcoming features are designed and implemented on the website, this document will be incrementally updated alongside each change.

- **Restaurant View — "Bill out" Table Settlement**: Replaced `"Close table"` with `"Bill out"` across the Live Room `TablePanel` and `Tables` tab session cards, displaying the settled `₹` total in the confirmation notice upon freeing the table and rotating its unique `T#-XXXX` ID (and aligning open-order block messages with `"Cannot bill out while..."`).
- **Scroll Story as Primary Item Tap Animation**: Kept `LandingView` (`Resutoran Table & Menu`) as the default landing page at `/` and `#home`, while wiring every menu item tap (`onSelectItem`) to launch **Scroll Story (`#story/<itemId>`)** pre-scrolled directly to that item's 3D chapter (360° scroll-scrubbed rotation + exploded layer animation + `01 INGREDIENTS` / `02 TASTE` / `03 PRICE` beats), with optional `3D` studio orbit jump inside each chapter.
- **Scroll Story — Mobile & Tablet `Ingredients` Button Toggle**: On mobile and tablet viewports (`< 1024px`), collapsed the Scroll Story Beat Card (`01 INGREDIENTS` / `02 TASTE` / `03 PRICE`) behind an interactive bottom-left royal double burnished-gold corner-bracket `Ingredients` toggle button (`aria-expanded`) so the 3D item stage remains unobstructed by default, while desktop (`>= 1024px`) continues displaying the Beat Card expanded.
- **Full-Bleed 3D Backdrop & Scrollbar Fit**: Enforced `color-scheme: dark`, `100dvh` full-viewport sizing, hidden native scrollbars inside `ScrollStoryView` (`.no-scrollbar`, deferring chapter feedback cleanly to the right-side progress rail), and `ResizeObserver` + non-inline-pixel-overwriting Three.js `setSize(..., false)` so the studio backdrop stretches cleanly 100% edge-to-edge on all devices with zero white scrollbar gutter.
- **Scroll Story — Mobile & Tablet Title Placement & 3D Shape Framing (`< 1024px`)**: Positioned the Scroll Story chapter heading (alongside live `₹` price & portion label) directly above the `Ingredients` button on mobile and tablet (`justify-end lg:justify-between`) to keep the upper 3D item stage completely unobstructed, updated Chicken Biriyani copy to `Tandoori Chicken Piece Dum & Toasted Whole Spices`, and refined responsive 3D scale, tilt posture, and optical center (`computeStoryViewportFraming`) for wide dishes and slim beverage cans/bottles without altering desktop layout.
- **Holo Skins Realism Standards (`IMPLEMENTATION PLAN/REALISM_RULES.md`)**: Enforced the shared real-time web skins realism constitution inside `/IMPLEMENTATION PLAN/REALISM_RULES.md`—applying Sections 1–6 to photo-real skins (`Violet Bloom`, `Nagpur Sunrise`, `Roast Vortex`, `Midnight Café`) and Sections 2, 4, 5, and 6 to paper-craft (`Sakura Bonsai`): backdrop-matched PMREM reflections, single shared tone map & linear grading, light-tinted steam/fog/mist, strict SI liquid/droplet/bean physics conservation, dual directional contact shadows, droplet refraction, velocity-aligned motion smear, crisp center can-label & UI keepout, and desktop/mobile inspection.
- **Upgrade Resources & Tool Evaluation (`IMPLEMENTATION PLAN/UPGRADE_RESOURCES.md`)**: Catalogued the 19 evaluated GitHub repositories, license checks, recommended add-ons (`MeshPhysicalMaterial`, custom PMREM softbox environments, Playwright QC, N8AO/postprocessing, Blender/photogrammetry roadmap), and usage instructions for `gokayfem/glsl-studies`, `caldera`, `impeccable`, and `unslop`, along with open verification items (`kevintngo/looseleaf`, `tegaki`/`hairline`/`ascii`/`pixelcore`, and `canvas-ui` licensing).
- **6-Phase Production Upgrade (`docs/upgrade/REPORT.md` & `THIRD_PARTY_NOTICES.md`)**: Completed Phases 0–5 covering baseline audit (`docs/upgrade/before/`), GLSL3-to-texture procedural baking (`src/three/glslTextureBakeCore.ts`, `src/three/glslTextureBake.ts`) with Sobel normal derivation & software-GL fallback, `'beverageStudio'` softbox PMREM lighting (`src/three/skinEnvMaps.ts`), refined copper/tin handi, flattened draped mint, non-clipping scalloped plate rice bed, key-lit steam, softened momo glaze/searing, and organic ice frost cores. Polished 2D desktop/mobile UI (wider `SLIDE_STEP_X: 6.6`, cleared mobile arrows `>= 44px`, responsive dashes, exploded callout side scrims, clean landing header, collapsible Cart Quick Add, compact QR check-in card, full-frame floor plan), extracted pure Canvas2D thumbnails (`src/utils/cardThumbnails.ts`), lazy-loaded `DiningPage`, configured Rolldown `codeSplitting` (`index-*.js` reduced from `1,559.42 kB` / `445.14 kB` gzip to `372.51 kB` / `94.65 kB` gzip), added `src/three/rigRegistry.ts`, `aria-live="polite"` cart announcements, dynamic canvas `role="img"` labels, WebGL context-loss fallback (`src/three/webglFallback.ts`), root `ErrorBoundary.tsx`, and versioned `try/catch` storage helpers (`src/utils/storage.ts`). Verified with `tsc --noEmit`, `vite build`, `200/200` unit tests (`16` suites), and `docs/upgrade/after/` Playwright captures (`0` console errors).
