# Bamboo Unveil — Look & Art Direction Bible

**Skin ID:** `momos-bamboo-unveil` (`momos`)  
**Item:** Veg Steamed Momos (category `biryani` / Food, `isVeg: true`, ₹140, 6 pcs)  
**One Feeling:** *"Freshly lifted steam revealing five hand-pleated dumplings, warm and quiet."*  
**Focal Point:** The open honey-tan bamboo steamer basket holding five hand-pleated crescent momos in a radial star over crisp romaine lettuce (`>= 80%` unobstructed in hero state, zero grain over the center focus box).

---

## 1. Reference Matching (`/assets/aistudio/image_2f586e9b.png`)
- **Two-tier woven bamboo steamer:** Open bottom basket centered in frame with double horizontal woven bands and front vertical staple stitch at `+Z`. Second tier / lid rests **upper-left** behind/beside the open basket (never perched on top in hero state).
- **Five hand-pleated crescent momos:** Radial flower/star layout with tapered points converging inward toward center, plump curved outer backs, physical pleated top seam crest, creamy-beige steamed dough (`#DFD0B4`–`#B9A484`), tiny dark cracked black-pepper/herb flecks, subtle moist steam sheen (`roughness` `0.44–0.58`).
- **Romaine lettuce liner:** Crisp overlapping bright green leaves (`#3F7D20`–`#6EA82F`) with pale ribbed veins lining the floor and curved inner rim around the dumplings.
- **Lower-left chili dip dish:** Small beveled black square ceramic dish (`#161414`) with a corner divider ridge, filled with glossy dark-red chili-garlic chutney (`#8B1F0C`, low roughness `~0.14`) and chopped green scallion garnish.
- **Lower-right chopsticks:** Pair of light honey-wood tapered shafts resting diagonally, finished with a white-and-blue ceramic decorative handle band near the upper-right ends.
- **Table & backdrop:** Dark moody textured warm-brown slate/stone surface (`#332824`) with soft directional top-left studio lighting and shallow depth of field.
- **Vegetarian mark:** Standard green-dot-in-white-square FSSAI vegetarian mark rendered bottom-right in HTML UI overlay when `isVeg` is true.

## 2. Colour Palette (Two Main Colours + One Accent)
- **Main Colour 1 — Honey Bamboo & Steamed Dough (`#C49558` / `#DFD0B4`):** Warm organic tan weave (`#784E24` seam shadow) harmonizing with pale peppered momo dough.
- **Main Colour 2 — Warm Charcoal Slate (`#332824`):** Matte dark stone backdrop and table surface providing calm negative space and crisp figure-ground contrast.
- **Accent — Fresh Romaine & Chili-Garlic Crimson (`#6EA82F` / `#8B1F0C`):** Crisp green lettuce bed framing the dumplings and glossy dark-red dipping sauce punctuating the lower-left foreground.
- **Steam Tint:** Warm key-tinted `#FFF4E2` (never neutral grey).

## 3. Shared Lighting Plan
- **Key Light (Soft Top-Left Studio):** Warm-neutral key matching the `bamboo` PMREM environment map (`skinEnvMaps.ts`, `0xFFE8CC` upper-left softbox lobe), casting soft directional shadows toward lower-right.
- **Fill & Ground Bounce:** Muted warm-cool studio ambient fill + dark slate ground bounce so the front bamboo staple stitch and shadowed pleat valleys keep readable detail without crushing blacks.
- **Rim Backlight:** Subtle warm rim separating steam wisps and the pleated seam ridges from the dark slate backdrop.
- **Contact Shadows:** Tight dark contact shadow + softer wider shadow under the open basket, resting upper-left lid (dynamic during lift arc), chili dish, and chopsticks.

## 4. Shot List (9.0 s Intro + 20 s Idle Outro)
| Shot | Time (s) | Framing & Move | Purpose |
| :--- | :--- | :--- | :--- |
| 1 — Closed Steam | `0.0 – 2.2` | Close low-3/4 (`FOV 34°`) slowly gliding inward | Quiet anticipation: closed steamer, subtle warm seam hiss escaping the rim |
| 2 — Lid Lift | `2.2 – 5.2` | Pull back to elevated medium-3/4 (`FOV 37°`) | Lid lifts smoothly on a high clearing arc to the upper-left perch; billowing warm-lit steam blooms out |
| 3 — Reveal & Settle | `5.2 – 7.4` | Glide up toward product-photo hero angle | Steam thins into delicate ambient wisps as the five pleated momos emerge clearly |
| 4 — Hero Arrive | `7.4 – 9.0` | Smooth arrival (`FOV 38°`) into continuous `OrbitControls` handoff | Exact product-photo framing; page UI fades back in cleanly |
| Outro (Idle 20 s) | `idle >= 20 s` | Gentle hold while lid closes (`2.2 s`) | Quiet fade to `"Steamed fresh. Best warm."`; any input wakes immediately back to Hero |

## 5. Physics, Frequencies & Budgets
- **SI Physics (`src/bambooUnveil/config.ts` & `simulation.ts`):**
  - Fixed time step: `1 / 120 s` (`maxSubstepsPerFrame: 8`, `maxFrameDtSec: 0.05 s`)
  - Gravity: `9.81 m/s²`, scale `10.0 scene units / m`
  - Basket: radius `0.104 m`, height `0.056 m`; lid mass `0.24 kg`
  - High clearing sine-arc lift (`+1.18` scene units peak) so the lid never intersects the open basket rim or dumplings.
  - Seeded PRNG (`mulberry32`) for deterministic steam plumes.
- **Idle Animation Frequencies (all `< 3.0 Hz`):**
  - `steamCurlHz`: `0.26 Hz`
  - `steamSwayHz`: `0.19 Hz`
  - `ambientWispHz`: `0.14 Hz`
  - `keyLightBreatheHz`: `0.11 Hz`
- **Quality Tiers & Performance Budgets:**
  - `HIGH`: 56 steam puffs, single-pass DOF/grade post-shader enabled, `1024` shadow map, `40x24` momo loft segments.
  - `LOW`: 30 steam puffs, post-shader bypassed, `512` shadow map, `32x20` momo loft segments.
  - Budgets: `<= 80` draw calls (HIGH), `<= 45,000` triangles, `<= 256 MB` memory.
- **Lazy Loading & Controls:** `BambooUnveilController` is dynamically imported only when selected. Sound (`BambooSoundEngine`: procedural bamboo clack & steam hiss) defaults to **OFF** with a visible `Sound: Off` mute toggle alongside `Replay`.
