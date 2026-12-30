# Emerald Sovereign — Look & Art Direction Bible

- **Skin ID**: `campa-cola-emerald-sovereign`
- **Display Name**: Emerald Sovereign
- **Target Item**: Campa Cola Can (`campaColaCan`)
- **Tier**: `HOLO` (additive alongside `campa-cola-violet-bloom` and `campa-cola-glacial-shatter`)
- **Module**: `src/emeraldSovereign/` (lazy-loaded chunk, zero main-bundle Three.js bloat)

---

## 1. One Feeling (`REALISM_RULES.md` §7)

> *"A fallen throne-room sorcerer-king reaches out through cracked iron and green fire to claim this can as his own."*

Original dark armored sorcerer-tyrant aesthetic using generic iconography only: cracked hand-forged gunmetal iron plating, pulsing emerald arcane fissures, and original geometric sigils (circles, diamonds, hexagons, angular chevrons). Zero copyrighted character masks, cloaks, insignia, real alphabets, or brand marks.

---

## 2. Palette & Lighting Plan (§1, §5)

- **Main 1 — Dark Gunmetal / Forged Iron**: `#12161B` / `#242B34` / `#434E5C`
- **Main 2 — Emerald Arcane Green**: `#065F46` / `#10B981` / `#6EE7B7` (dominant practical light source)
- **Accent — Hot Spark-Orange**: `#FF7A24` / `#FDBA74` (**forging intro only**, strictly `0` once settled)
- **Stage Ground**: Cracked dark basalt/obsidian slab (`#0C1014` / `#19222B`) flush at `SODA_CAN_MIN_Y_SCENE` (`-1.28`).
- **PMREM Environment**: Dedicated cold dim-throne-room environment (`'emerald'`) in `src/three/skinEnvMaps.ts`.
- **Single-Frame Sync**: Emerald practical point lights, iron crack `emissiveIntensity`, obsidian surface bounce, backdrop dome glow, and rune pulses update together in the exact same frame (`< 3 Hz` ceiling; max `1.65 Hz`).

---

## 3. Shot List & Beat Timing (~3.8 s one-time equip intro)

| Beat | Window | Action & Purpose |
| :--- | :--- | :--- |
| 1. Dim Anticipation | `0.00–0.55 s` | Obsidian slab holds cool silence; thin emerald mist curls inward around the can base. |
| 2. Iron Forging | `0.55–1.95 s` | 3 curved back-half armor plates slam radially onto the can at `0.85 s`, `1.24 s`, and `1.62 s`, throwing seeded ballistic orange spark showers (`g = 9.81 m/s²`, fixed `1/120 s` step). |
| 3. Rune Ignition | `1.95–3.15 s` | Emerald crack energy floods upward through plate fissures while geometric sigil motes ignite sequentially beside and behind the can. |
| 4. Settle | `3.15–3.80 s` | Spark accent drops to `0`, camera locks straight onto the front label, full UI restores cleanly (`uiReturnAlpha === 1`). |
| 5. Calm Idle Loop | `3.80 s+` | Slow breathing emerald fissure glow (`0.36 Hz`), stately drifting sigils, low pooling mist. No re-trigger unless re-equipped or `Replay` is pressed. |

`prefers-reduced-motion` skips directly to the settled hero idle state with `sparkFlash = 0` and `uiReturnAlpha = 1`.

---

## 4. Label Protection & Realism Guards (§2–§5)

- **Back-Half Plating Geometry**: 3 curved plates derived directly from `SODA_CAN_BODY_POINTS`, centered at `-118°`, `180°`, and `+118°` (`arc = 1.28 rad`). Closest edge starts at `±81.3°`, keeping `LABEL_SAFE_ZONE` (`±55°`) 100% unobstructed.
- **Post-Processing Finish**: Single-pass `EffectComposer` + `ShaderPass` applies subtle peripheral DOF, edge CA, throne-room vignette, emerald atmosphere wash, and fine grain — strictly zeroed inside focus box `(0.35, 0.24, 0.65, 0.72)`.
- **Dual Contact Shadow**: Tight dark umbra + soft wide penumbra seated beneath the can base.
- **Draw-Call Budget**: 7 draw calls total (backdrop, obsidian slab, contact shadow, instanced iron plates, instanced 2×2 sigil atlas motes, instanced emerald mist, intro-only spark `Points`).
- **Audio**: Procedural Web Audio (`src/emeraldSovereign/audio.ts`) with deep stone rumble, forged plate slam clangs, and crystalline rune chime — **muted by default**, toggled via the visible top-right `Sound: Off / On` button.

---

## 5. Verification & Dev Inspection

- Run unit tests: `npm test` (`src/emeraldSovereign/emeraldSovereign.test.ts`).
- Manual dev timeline scrubbing: `window.__emeraldSeek(tSec)` (`null` resumes live loop) in `import.meta.env.DEV`.
