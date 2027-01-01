# Resutoran Skins Inventory (K0) & Ladder Audit (K1)

All 15 existing skins across 7 menu items. Every skin ID, export, route, and storage key is preserved verbatim.

## Full Skin Inventory (K0)

| Item (`targetItemId`) | Skin ID | Name | Tier | Version | Folder / Entry | Known Flaws / Gaps |
| --- | --- | --- | --- | --- | --- | --- |
| `blue` (Zero Lime) | `zero-lime-classic-foil` | Classic Foil | COMMON | 1 | `src/skins/definitions/classicFoil.ts` | Static canvas foil texture; no yaw-responsive specular sweep; no `selectPulse`/`cartPulse` response; no brushed-roughness map. |
| `blue` (Zero Lime) | `zero-lime-sakura-bonsai` | Sakura Bonsai | HOLO | 1 | `src/skins/definitions/sakuraBonsai.ts` | Rich flagship HOLO; verify Ultra 4K budget & step-down ladder. |
| `campaColaCan` | `campa-violet-bloom` | Violet Bloom | HOLO | 1 | `src/studio/` | Full studio HOLO; verify Ultra/Balanced budget & dynamic-res behavior. |
| `campaColaCan` | `campa-glacial-shatter` | Glacial Shatter | HOLO | 1 | `src/glacialShatter/` | Full HOLO with whiteout freeze; verify step-down & disposal. |
| `campaColaCan` | `campa-emerald-sovereign` | Emerald Sovereign | HOLO | 1 | `src/emeraldSovereign/` | Full HOLO with arcane fissures; verify step-down & disposal. |
| `campaOrange` | `campa-nagpur-sunrise` | Nagpur Sunrise | HOLO | 1 | `src/nagpur/` | Full orchard HOLO; verify step-down & disposal. |
| `campaOrange` | `campa-orchard-storm` | Orchard Storm | HOLO | 1 | `src/orchardStorm/` | 9-shot HOLO; verify step-down & disposal. |
| `coffee` | `coffee-roast-vortex` | Roast Vortex | HOLO | 1 | `src/roast/` | Full bean downpour HOLO; verify step-down & disposal. |
| `coffee` | `coffee-midnight-cafe` | Midnight Café | HOLO | 1 | `src/cafe/` | Rainy glass bokeh HOLO; verify step-down & disposal. |
| `biriyani` | `biriyani-dum-reveal` | Dum Reveal | HOLO | 1 | `src/dumReveal/` | Copper handi HOLO; verify Material Lab copper & step-down. |
| `momos` | `momos-bamboo-unveil` | Bamboo Unveil | HOLO | 1 | `src/bambooUnveil/` | Two-tier steamer HOLO; verify step-down & disposal. |
| `momos` | `momos-dynasty-lantern` | Dynasty Lantern | HOLO | 1 | `src/dynastyLantern/` | Legendary red silk lantern HOLO; verify step-down & disposal. |
| `momo` (Chicken Pan Fried Momo) | `momo-slate-classic` | Slate Classic | COMMON | 1 | `src/momoSkins/slateClassic.ts` | Brushed gold foil lacks roughness variation & yaw-responsive sweep; linear pulse tween instead of spring-smoothed sweep. |
| `momo` (Chicken Pan Fried Momo) | `momo-tawa-sizzle` | Tawa Sizzle | RARE | 1 | `src/momoSkins/tawaSizzle.ts` | Good cast-iron tawa + heat haze; ensure spring-driven pulses across all 4 pulses and zero per-frame allocations. |
| `momo` (Chicken Pan Fried Momo) | `momo-chilli-oil-cascade` | Chilli Oil Cascade | HOLO | 1 | `src/momoCascade/` | Full night street stall HOLO; verify step-down & disposal. |

## Ladder Audit (K1) — Target Ladder per Item

1. **Zero Lime (`blue`)**: `Classic Foil` (COMMON) gains anisotropic brushed-foil shader kit with micro-scratch roughness map, 4-stop gradient, yaw-responsive sweep & `selectPulse`/`cartPulse` (v2) **<** `Sakura Bonsai` (HOLO) full miniature tree, Verlet strands, particles & opening star sky.
2. **Campa Cola Can (`campaColaCan`)**: All 3 skins are HOLO peers with distinct moods (`Violet Bloom` studio softbox, `Glacial Shatter` rime freeze, `Emerald Sovereign` obsidian/emerald). No lower-tier inversion; keep clear visual separation.
3. **Campa Orange (`campaOrange`)**: Both HOLO skins differentiate cleanly (`Nagpur Sunrise` golden-hour calm vs `Orchard Storm` 9-shot kinetic splash).
4. **Sparkling Coffee (`coffee`)**: Both HOLO skins differentiate cleanly (`Roast Vortex` kinetic bean funnel vs `Midnight Café` rainy neon night counter).
5. **Chicken Biriyani (`biriyani`)**: Single flagship HOLO (`Dum Reveal`) on hammered copper handi.
6. **Steamed Momos (`momos`)**: Escalating HOLO pair (`Bamboo Unveil` authentic steamer vs `Dynasty Lantern` legendary silk-lantern ritual).
7. **Chicken Pan Fried Momo (`momo`)**: Complete 3-tier ladder: `Slate Classic` (COMMON v2: anisotropic brushed gold foil + roughness scratches + yaw sweep + spring pulses) **<** `Tawa Sizzle` (RARE v2: seasoned cast-iron tawa, riveted walnut handle, animated thin-film oil sheen + heat haze, custom portrait, spring pulses, NO particles) **<** `Chilli Oil Cascade` (HOLO: night stall steamer reveal, chilli-oil pour, garnish scatter, hanging chilli strands, WebAudio).
