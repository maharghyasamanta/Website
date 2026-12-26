# レストラン Resutoran — Interactive 3D Menu & Dine-In Ordering App

Welcome to **Resutoran** — a modern web app that lets restaurant guests explore drinks and slow-cooked biryanis in **interactive 3D**, scroll through a guided visual food story, and place live **table-side orders** straight from their browser with zero logins or app downloads.

Whether you are a café owner looking to showcase signature items, a designer exploring interactive 3D menus, or a developer extending the project, this guide explains everything in plain, everyday language.

---

## Table of Contents

1. [What This App Does (In Simple Terms)](#what-this-app-does-in-simple-terms)
2. [Main Modes & Experiences](#main-modes--experiences)
3. [Full Menu Catalog](#full-menu-catalog)
4. [Walk-In Table & Kitchen System](#walk-in-table--kitchen-system)
5. [Direct Web Links (Routes)](#direct-web-links-routes)
6. [How the Project Is Organized](#how-the-project-is-organized)
7. [How to Run It on Your Computer](#how-to-run-it-on-your-computer)
8. [Running Automated Checks & Tests](#running-automated-checks--tests)
9. [Easy Ways to Customize the Menu & Tables](#easy-ways-to-customize-the-menu--tables)
10. [Technology Used](#technology-used)

---

## What This App Does (In Simple Terms)

Most digital restaurant menus are static lists or PDF files. **Resutoran** turns the menu into an interactive digital dining table:

- **See every drink and dish in 3D:** Every soda can, glass/PET bottle, copper biryani handi, and Kolkata biryani platter is rendered in real time inside your browser—complete with condensation, floating fruit or ice cubes, rising steam, and ambient lighting that changes color to match the item.
- **Inspect ingredients visually:** Guests can "explode" an item apart into layers (like lifting the copper lid off a biryani pot or floating the pull-tab off a chilled can) to read exact ingredient notes.
- **Order directly from a table:** Diners can pick their table on a visual room map (or scan a printed QR code on their table), add items to their order, send it to the kitchen, and watch preparation updates in real time.
- **Manage orders as restaurant staff:** Staff get a dedicated live dashboard showing active tables, incoming order alerts, a kitchen preparation board, printable table QR sheets, and a live menu price editor.

---

## Main Modes & Experiences

Resutoran offers four connected experiences that you can switch between anytime from the top header or menu buttons:

### 1. Home Menu (`#home`)
- Displays the restaurant welcome header with live date and time, active kitchen order count, Customer/Restaurant role cards, and quick filters for **All (9)**, **Beverages (7)**, and **Food (2)**.
- Lets guests add items straight to their bag (`+ Add to cart`), jump into an item's **Scroll Story**, open the **3D Showcase**, or go straight to **Order at Table**.

### 2. 3D Showcase (`#showcase`)
- Places every menu item on a rotating 3D showcase turntable.
- **Controls & Actions:**
  - **Left / Right Arrows & Bottom Dashes:** Swipe or step cleanly from one item to the next, automatically shifting the stage lighting and color theme.
  - **Explode Layers (*The Ingredient Ballet*):** Separates the selected dish or drink into floating 3D parts with crisp callout lines explaining key ingredients.
  - **+ Add to cart:** Sends an animated thumbnail flying cleanly into your top-right **Cart** badge.
  - **Learn More:** Opens a modal dialog with tabs for **Ingredients**, **Taste**, **Eco**, and **Reviews**, plus quick-add to cart.
  - **← Scroll Story:** Positioned directly between the item title and the action buttons to jump back to that item's chapter in Scroll Story mode.
  - **3D Studio Dock (Desktop/Tablet bottom-right):** Lets you toggle **Studio View vs. Table Camera**, **Auto-Spin**, **Exploded View**, or **Reset View**.

### 3. Guided Scroll Story (`#story`)
- A full-screen, chapter-by-chapter vertical story covering all **9 menu items** plus a **Menu Summary** grid at the bottom.
- As you scroll down each item's chapter, the 3D object rotates a full **360°** across three storytelling beats:
  1. **01 · Ingredients** — Origin, highlights, and key nutritional or spice notes.
  2. **02 · Taste** — Flavor bars and tasting profile. On desktop (`1024px+`), the 3D layers gently open as you scroll; on mobile and tablet, the item stays cleanly assembled while rotating so it remains compact and easy to view.
  3. **03 · Price** — Unit price, size, pack size options (`1 · 6 · 12 · 24` for drinks; `1 · 2 · 4 · 6` for biryanis), and **Add to cart** / **3D ↗** controls.
- On phones and tablets, a compact action row keeps **Ingredients**, **+ Add to cart**, and **3D ↗** within thumb reach.

### 4. Walk-In Dine-In & Staff Kitchen Dashboard (`#dine`)
- Designed for real table-side ordering without accounts, passwords, or backend setup.
- All table orders, notifications, and custom prices sync instantaneously between open browser tabs on the same device using `localStorage` and `BroadcastChannel`.

---

## Full Menu Catalog

All 9 signature items live in `src/data/flavors.ts`:

| # | Item Name | Category | Portion / Size | Price | Highlights |
|---|-----------|----------|----------------|-------|------------|
| 01 | **Diet Classic** | Beverage | `350ml` Can | **₹60** | Zero Sugar · Amazonian guaraná & wild tart cherry |
| 02 | **Zero Lime** | Beverage | `350ml` Can | **₹60** | Key Lime & Nordic blueberry · Zero sugar |
| 03 | **Campa Cola** | Beverage | `200ml` Bottle | **₹20** | Celebrating 50 Years · Classic Indian caramel cola fizz |
| 04 | **Campa Lemon** | Beverage | `250ml` Can | **₹40** | Celebrating 50 Years · Zesty lemon sparkle |
| 05 | **Campa Cola Can** | Beverage | `250ml` Can | **₹40** | Celebrating 50 Years · Bold caramel cola in a sleek can |
| 06 | **Campa Orange** | Beverage | `250ml` Can | **₹40** | Celebrating 50 Years · Sweet juicy orange soda |
| 07 | **Sparkling Coffee** | Beverage | `300ml` Can | **₹60** | Paper Boat Zero · Dark roast sparkle · 75mg caffeine |
| 08 | **Chicken Biriyani** | Food | `480g` Handi | **₹150** | Sealed copper handi · Tandoori chicken leg & saffron |
| 09 | **Bengali Biryani** | Food | `520g` Plate | **₹180** | Kolkata dum style · Saffron aloo, boiled egg & chicken chaap |

- **Cart & Multi-Unit Quantities:** Inside **Your Cart**, adjust item quantities (`-` / `+` / remove), add more items via the **Quick Add Collection**, or tap **Place Order**. Items from your showcase cart can also be copied straight into a dine-in table order.

---

## Walk-In Table & Kitchen System

### For Guests (`#dine/customer`)
1. Open **Order at Table** from the header or landing screen.
2. Pick your table on the **interactive dining room map**:
   - **Table 1** — Window area (2 seats, code `1111`)
   - **Table 2** — Family area (4 seats, code `2222`)
   - **Table 3** — Banquet area (6 seats, code `3333`)
   - **Table 4** — Terrace area (4 seats, code `4444`)
3. Optionally select a seat number, add your name, or include kitchen notes (like extra spicy or less ice).
4. Submit your order and follow its live status (**New** → **Preparing** → **Ready** → **Served**). You can cancel `New` orders before the kitchen begins preparing them.

### For Restaurant Staff (`#dine/restaurant`)
Switch into the **Restaurant View** console to manage service across four tabs (plus **Delivered History** below):
1. **Live Room:** Interactive floor map highlighting active tables and seats, open session totals, and a **Notification Bell** with optional sound chimes and browser alerts.
2. **Kitchen:** Four-column board (**New**, **Preparing**, **Ready**, **Served**) to move tickets through **Start preparing**, **Mark ready**, **Mark served**, or cancel active tickets.
3. **Tables:** Per-table occupancy status, unique rotating table session IDs, **Bill out** controls to clear finished tables, and printable QR code cards (`qrcode.react`) pointing to `#dine/customer/table-1` through `#dine/customer/table-4`.
4. **Prices:** Edit any item's INR price live or reset back to defaults—previously placed orders keep their original billed amounts.

---

## Direct Web Links (Routes)

Because Resutoran uses hash-based navigation, you can bookmark or share any view directly:

| URL Hash | Opens |
|----------|-------|
| `#home` (or no hash) | Main Menu & Walk-In Hub |
| `#showcase` | 3D Showcase (all 9 items) |
| `#beverages` or `#drinks` | 3D Showcase filtered to drinks only |
| `#food` or `#biryani` | 3D Showcase filtered to biryanis only |
| `#story` | Scroll Story starting at item 01 |
| `#story/<itemId>` | Scroll Story jumped to a specific item (e.g. `#story/bengali`, `#story/coffee`) |
| `#dine/customer` | Guest table picker & ordering view |
| `#dine/customer/table-1` | Guest ordering pre-selected for Table 1 (`table-1` to `table-4`) |
| `#dine/restaurant` | Staff & Kitchen live operations board |

---

## How the Project Is Organized

```text
.
├── README.md                   # This guide
├── index.html                  # Page shell, metadata, and Google Fonts (Archivo, Manrope, Newsreader)
├── metadata.json               # App name, description, and platform capabilities
├── package.json                # Project dependencies and npm scripts
├── vite.config.ts              # Vite bundler and Tailwind CSS plugin setup
├── tsconfig.json               # TypeScript compiler configuration
├── public/                     # Static public image assets
└── src/
    ├── main.tsx                # Application entry point
    ├── App.tsx                 # Top-level routing, cart state, 3D stage coordination
    ├── index.css               # Global theme variables, typography styles, studio surfaces
    ├── assets/                 # Dish photography cards used in menus and animations
    ├── data/
    │   └── flavors.ts          # Complete menu data, ingredients, taste scores, 3D callouts & themes
    ├── components/
    │   ├── Header.tsx          # Top navigation bar, Mode Switchers, Cart & Order at Table pills
    │   ├── LandingView.tsx     # Walk-in home hub and category filter bar
    │   ├── AvailableMenuSection.tsx # Responsive menu grid cards
    │   ├── SodaSceneCanvas.tsx # Real-time Three.js 3D renderer, lighting, turntable & physics loop
    │   ├── HeroOverlay.tsx     # 3D Showcase title, + Add to cart, Learn More, arrows & Scroll Story button
    │   ├── IngredientCalloutOverlay.tsx # SVG callout elbow lines during Explode Layers mode
    │   ├── ControlsDock.tsx    # Collapsible 3D Studio controls panel
    │   ├── SectionDrawer.tsx   # Modal dialogs for details (Ingredients, Taste, Eco, Reviews), Cart & Contact
    │   └── ScrollStoryView.tsx # Vertical chapter scroll experience & Menu Summary
    ├── three/
    │   ├── proceduralModels.ts # Custom 3D geometry builders for cans, bottles, handi & biryani platters
    │   ├── proceduralTextures.ts # High-resolution canvas textures and drink/can artwork labels
    │   ├── sodaPhysics.ts      # Physics math, slosh simulation, table placement & carousel math
    │   └── sodaPhysics.test.ts # Unit tests for 3D physics and carousel layout
    ├── dining/
    │   ├── config.ts           # Floor plan layout, table definitions, order limits & feature flags
    │   ├── orders.ts           # Order state machine, validation, billing totals & price overrides
    │   ├── realtime.ts         # Multi-tab atomic sync adapter (BroadcastChannel + localStorage)
    │   ├── storage.ts          # Browser storage helpers
    │   ├── alerts.ts           # Notification chimes and browser alert helpers
    │   ├── useDining.ts        # React hook connecting live dining state and room alerts
    │   ├── DiningPage.tsx      # Guest / Staff dining wrapper
    │   ├── CustomerView.tsx    # Guest table ordering experience
    │   ├── RestaurantView.tsx  # Staff dashboard (Room, Kitchen, QR Codes, Prices)
    │   ├── ...                 # FloorPlan, KitchenBoard, RoomOverview, OrderTracker, TableCodesPrint, etc.
    │   └── orders.test.ts      # Unit tests for dining validation, totals, and workflows
    └── utils/
        ├── calloutLayout.ts    # Staggered label positioning for 3D callout lines
        ├── scrollStory.ts      # Scroll beat calculation, viewport framing & explode rules
        ├── sliderMotion.ts     # Slide transition easing, ghost streaks & flying cart arc math
        └── *.test.ts           # Unit tests for callouts, scroll story & slider motion
```

---

## How to Run It on Your Computer

### 1. Make Sure You Have Node.js Installed
You will need **Node.js** (version 18 or newer works well). Check by opening a terminal and running:

```bash
node -v
```

### 2. Install Project Packages
From the project folder, install everything the app needs:

```bash
npm install
```

### 3. Start the App Locally
Launch the live development server on port `3000`:

```bash
npm run dev
```

Then open your web browser and visit **`http://localhost:3000`**.

### 4. Build a Production Version
To bundle an optimized static build in the `dist/` folder:

```bash
npm run build
```

You can preview the built site locally using:

```bash
npm run preview
```

---

## Running Automated Checks & Tests

This project includes type-checking and **48 automated unit tests** covering 3D table placement, liquid slosh, carousel geometry, scroll-story responsive framing, slide animations, and dining-order validation:

- **Check TypeScript types (lint):**
  ```bash
  npm run lint
  ```
- **Run all 48 unit tests:**
  ```bash
  npm test
  ```

---

## Easy Ways to Customize the Menu & Tables

- **Edit Menu Items, Prices, or Descriptions:** Open `src/data/flavors.ts` to adjust item names, INR prices, portion labels, ingredient lists, taste bar scores, or background lighting colors.
- **Edit Tables, Seating, or Order Rules:** Open `src/dining/config.ts` to:
  - Add, rename, or move tables on the room floor plan (`TABLES`).
  - Turn on a demo 4-digit staff PIN lock (`STAFF_PIN_ENABLED: true`, default `STAFF_PIN: '4821'`).
  - Require guests to enter their table's 4-digit confirmation code (`TABLE_CODE_REQUIRED: true`).
  - Adjust order cooldown timers (`ORDER_COOLDOWN_SECONDS`) or item quantity limits (`ORDER_LIMITS`).

---

## Technology Used

- **React 19 & TypeScript** — Clean component architecture and strong type safety.
- **Tailwind CSS v4** — Utility-first styling for responsive mobile, tablet, and desktop layouts.
- **Three.js** — Real-time procedural 3D cans, bottles, copper handi pots, biryani platters, steam, lighting, and reflections with zero external 3D `.glb` file downloads.
- **GSAP & Motion** — Smooth scroll-triggered 3D choreography and UI transitions.
- **Lucide React & QRCode.react** — Crisp icons and printable table QR codes.
- **Vite** — Fast local development and optimized production bundling.
