# Glacial Shatter — Look & Art Direction Bible

**Skin ID:** `campa-cola-glacial-shatter` (`campaColaCan`)  
**One Feeling:** *"The whole world goes silent and freezes solid — then it cracks open and the can is colder, clearer, and more alive than before."*  
**Focal Point:** The chilled Campa Cola can (`>= 75%` visible once settled, front `LABEL_SAFE_ZONE` `±55°` strictly clear of frost, ice shards, blur, vignette, and film grain).

---

## 1. Colour Palette (Two Main Colours + One Accent)
- **Main Colour 1 — Glacier Blue (`#1B4D7E` / `#5BA4CF` / `#9CD3F0`):** Deep cold studio sky cavity, refractive ice shell tint, faceted translucent shatter shards, and cold ambient fog haze (`#BFE0F7` — never plain grey).
- **Main Colour 2 — Frost White (`#C9DFEE` / `#EAF4FB` / `#F5FAFE`):** Recursive dendritic rime ice crystals encroaching from all four screen edges, tactile whiteout shell (modulated with cool blue corner depth, never flat `#FFFFFF`), fine ice dust, and crisp condensation beads.
- **Accent — Warm Amber Crack Leak (`#F5A65B` / `#FFD29A`):** Single warm practical light leaking subtly through hairline Voronoi fracture seams during the `3.88–4.20 s` pre-shatter beat and casting a restrained warm rim touch onto the low-left flank of the chilled can.
- **Stage Surface — Frost-Dusted Dark Basalt Slate (`#121B26` / `#1C2938`):** Grounded matte/damp slate slab seated flush at `SODA_CAN_MIN_Y_SCENE` (`-1.28`), receiving crisp dark contact + soft wide directional shadows under both the can and resting ice shards.

## 2. Shared Lighting Plan
- **Key Light (Cold Overcast Sky / Walk-in Freezer):** `#DCEEFF` from upper-left front (`[-0.58, 0.62, 0.53]` normalized, intensity `2.85`) driving can highlights, ice shell Fresnel edges, faceted shard refraction glints, and tight PCF shadows (`shadowMapSize`: `1024` HIGH / `512` LOW).
- **Hemisphere Fill (Key-to-Fill ~3:1):** Cool zenith sky (`#8FBDE6`) + dark cold slate bounce (`#182433`, intensity `0.88`) so shaded sides retain crisp cylindrical form without crushing blacks.
- **Rim Backlight:** `#A6D6FA` from `[0.46, 0.42, -0.78]` (intensity `1.45`) carving clean edge separation across the can shoulder, ice shell, and low curling fog wisps.
- **Single Warm Practical Accent:** `#F5A65B` point light tucked at `[-1.15, -0.35, 1.05]` pulsing gently (`<= 1.85 Hz`, strictly `< 3 Hz`) during the crack precursor and easing back to a quiet `0.22` warmth after settle.
- **Reflections:** Exclusively from the dedicated `'glacial'` PMREM environment map in `src/three/skinEnvMaps.ts` (`createBackdropPMREM`), tuned for overcast blue-white softboxes, cool steel fill, crisp rim strip, and a single warm crack-leak orb.

## 3. Camera, Optical Finish & Motion Blur Policy
- **Lens & Shot List (`GLACIAL_TIMING`):** `35°` product-photography FOV with one clean move per beat:
  1. Quiet beat (`0.0–1.0 s`): slight poised push-in as cold mist curls in.
  2. Frost creep (`1.0–3.0 s`): tightening anticipation as dendritic rime grows inward from all 4 screen edges.
  3. Full whiteout (`3.0–4.2 s`): opaque frosted held-breath silence; warm crack precursor at `3.88–4.20 s`.
  4. Shatter burst (`4.2–6.0 s`): subtle outward recoil as radial Voronoi fractures split and rigid SI shards (`g = 9.81 m/s²`, `1/120 s` fixed step, seeded RNG) fly outward with non-penetrating collisions.
  5. Settle (`6.0–7.5 s`): dust/wisps fade, condensation beads brighten on can shoulders/base, UI chrome fades back smoothly.
  6. Hero reveal (`7.5–9.0 s`): locked focus plane on the front can label (`LABEL_SAFE_ZONE` completely sharp).
  7. Outro idle loop (`9.0 s+`): drifting cold fog and occasional frost-crackle sparkles capped strictly under `3.0 Hz` (`<= 1.85 Hz`). Never re-triggers the whiteout unless re-equipped or replayed.
- **Motion Blur & Post Stack (`src/glacialShatter/postShader.ts`):** Radial velocity-aligned smear active strictly in the outer band during the `4.2–5.25 s` shatter burst; slight edge CA, peripheral DOF, cool vignette, and one fine film grain strictly zeroed inside `LABEL_SAFE_ZONE`.
- **Typography & Audio:** Keeps the app's existing fonts (`Archivo` / `Plus Jakarta Sans` / `Cormorant Garamond` from `src/index.css`). Procedural Web Audio (`src/glacialShatter/audio.ts`) is strictly **muted by default** with a visible `Sound: Off / On` toggle and `Replay` button.
- **Reduced Motion:** `prefers-reduced-motion` skips directly to the settled hero state (`phase: 'hero'`, `uiReturnAlpha: 1`, zero whiteout).
