# Look & Art Direction Bible — Dynasty Lantern (`momos-dynasty-lantern`)

> **Item:** Veg Steamed Momos (`momos`)  
> **Tier:** `HOLO` · Card subtitle starts with `Legendary`  
> **One Feeling (`REALISM_RULES.md` §7):** *"A banquet carried across two empires: the lantern-lit night market of an old Chinese capital, resolving into the quiet stone garden of a Kyoto winter."*

---

## 1. Palette Discipline (`REALISM_RULES.md` §5)

- **Main Colour 1 — Vermilion Red (`#C82D1E`):** Translucent ribbed silk lanterns (`#DF3A25` lit / `#8E1B11` deep fold), urushi lacquer rim accents, and subtle warm bounce on the dark cedar table.
- **Main Colour 2 — Lacquer Black (`#141010`):** High-gloss urushi serving tray (`clearcoat: 1.0`, fine micro-scratch roughness variation), aged dark cedar dining surface (`#1B1411`), and low-key framing shadows.
- **Accent — Antique Gold (`#D4A843`):** Cloud-scroll (*xiangyun*) tray corner motifs, geometric lattice trim, lantern caps and tassels, and *seigaiha* / *asanoha* rim bands.
- **Far Background Only — Cool Ink-Wash Blue-Grey (`#0B121C` – `#27364A`):** Layered *sumi-e* mountain silhouettes, night mist, and distant five-tiered pagoda silhouette. Strictly kept behind the foreground dining plane.

## 2. Lighting & Atmosphere (`REALISM_RULES.md` §1)

- **Shared Lighting Rig:** One cohesive warm lantern key (`~2700 K`, `#FFB86C`) matching the hanging red silk lanterns, balanced by a cool ink-wash zenith fill and subtle rear rim wrap.
- **Environment Map:** Dedicated `'dynasty'` PMREM (`src/three/skinEnvMaps.ts`) featuring warm red/amber lantern orbs, cool misty night sky, antique gold rim strip, and dark lacquer under-bounce.
- **Synced Flicker:** The Kyoto stone lantern (*tōrō*) firebox emissive and its paired `PointLight` flicker from the exact same low-frequency dual sine (`0.92 Hz` + `1.65 Hz`, strictly `< 3.0 Hz`).
- **Tinted Steam:** All steam plumes (lid burst, serpentine coil, ambient wisps, incense thread) inherit warm lantern tint (`#FFE3C2`) — never neutral grey.

## 3. Physics & Motion (`REALISM_RULES.md` §2)

- **Fixed Timestep:** `1/120 s` SI accumulator (`maxSubstepsPerFrame: 8`, `maxFrameDtSec: 0.05`).
- **Hanging Lanterns:** Seeded Verlet pendulum chains (4 cord segments, 4 constraint iterations) responding to one shared wind vector.
- **Lacquer Tray & Steamer Lid:** Overdamped tray slide from `+3.6` to `0.0`; clearing-arc steamer lid lift settling flush at the rear-left rest slot with energy-dissipating restitution (`< 1`).
- **Blossom Petals:** Cherry (`#F8D4DC`) and winter plum (`#DF7A96`) petals fall under `9.81 m/s²` gravity with air drag (`2.35`) and flutter, settling on top of the table or tray without tunneling.
- **Serpentine Steam:** Warm steam gathers along an ascending 3D S-curve (`evaluateSerpentineSpine`) during Shot 4 (~1 s hold) before dispersing into soft ambient curls.

## 4. Shot List (12.2 s Skippable Intro)

| Shot | Window | Framing & Move | Action |
| :--- | :--- | :--- | :--- |
| 1 | `0.0 – 1.4 s` | Wide, quiet darkness | Ink-wash mountains, drifting mist, single faint ember glow |
| 2 | `1.4 – 3.4 s` | Slow left-to-right drift | Red silk lanterns ignite sequentially left to right |
| 3 | `3.4 – 5.2 s` | Medium push-in | Glossy lacquer tray glides in; stone *tōrō* warms up |
| 4 | `5.2 – 7.8 s` | Hero pullback | Steamer lid lifts away; steam bursts and curls into a serene serpentine arc (~1 s hold) |
| 5 | `7.8 – 10.0 s` | Gentle rise | Cherry & plum petals drift across; steam thins naturally |
| 6 | `10.0 – 12.2 s` | Product-photo settle | Settles into crisp 3/4 view into open basket; UI & HUD return |

- **Outro Message (after 22 s idle):** `"Two empires. One warm table."`
- **Audio:** Off by default (`Sound: Off`), gong-free Web Audio ambience (wind bed, pentatonic glass chime, paper-lantern creak, steam hiss, tray slide).

## 5. Cultural Motifs Used (Patterns & Form Only)

> **Text / Calligraphy Policy:** **Zero written characters (no Hanzi, kanji, kana, seals, flags, logos, or religious figures)** are drawn anywhere in the 3D scene or procedural textures. Every motif uses geometric pattern or traditional architectural/vessel form only.

### Chinese Motifs
- **Red paper/silk lanterns with gold tassels:** Traditional festival night-market lanterns built with ribbed vermilion silk shading, top/bottom brass rings, and weighted gold tassels hung on Verlet cords.
- **Red-and-black urushi lacquerware tray:** Classic banquet serving tray combining glossy black lacquer base with vermilion recessed walls and micro-scratch specular realism.
- **Carved wooden lattice window screens:** Geometric interlocking rectangular mullion frames flanking the background to filter warm night-market glow.
- **Bronze tripod incense burner:** Minimal three-legged courtyard censer silhouette releasing a thin warm vertical wisp of incense.
- **Cloud-scroll (*xiangyun*) patterns:** Decorative curling gold corner trim painted procedurally around the inner corners of the lacquer tray.
- **Serpentine steam curl:** Auspicious cloud-dragon S-curve formed exclusively from translucent warm-lit steam particles (no solid creature mesh, character, or logo).

### Japanese Motifs
- **Stone garden lantern (*tōrō*):** Weathered granite garden lantern with wide roof, carved firebox window, and softly flickering amber interior light seated in the rear-left gravel bank.
- **Raked dry-garden gravel (*karesansui*):** Concentric ripple normal/roughness map representing raked winter gravel framing the foreground edge and rear sanctuary bank.
- **Ink-wash (*sumi-e*) mountains & distant five-tiered pagoda:** Cool blue-grey layered atmospheric backdrop silhouette establishing winter Kyoto depth without crowding the foreground dish.
- ***Seigaiha* wave & *asanoha* geometric trim:** Repeating scalloped wave and six-pointed star-leaf rim borders applied along the gold edges of the lacquer tray.
- **Cherry blossom & winter plum petals:** Delicate notched drifting petals bridging late-winter plum and early-spring cherry stillness.

## 6. Quality Tiers & Budgets

| Metric | `HIGH` (Hardware WebGL) | `LOW` (Software GL) |
| :--- | :---: | :---: |
| Hanging lanterns | 6 | 4 |
| Drifting petals | 72 | 28 |
| Steam particles | 64 | 32 |
| Post-processing DOF/grain | Enabled (zeroed in hero focus box) | Disabled |
| Shadow map | `1024²` | `512²` |
| Texture cap | `512²` | `512²` |
