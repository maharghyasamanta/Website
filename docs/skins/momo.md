# Chicken Pan Fried Momo (`momo`) — 3-Tier Skin Ladder

One-sentence idea (HOLO): **"Every bite is soaked in fire."**

All geometry, PBR textures, shaders, physics, particles, and WebAudio synthesis are 100% procedural (zero external image, model, or audio assets).

## Tier Comparison Table

| Property | Base Item (`momo`) | Skin 1 — **Slate Classic** (`COMMON`) | Skin 2 — **Tawa Sizzle** (`RARE`) | Skin 3 — **Chilli Oil Cascade** (`HOLO`) |
| --- | --- | --- | --- | --- |
| **Skin ID** | — | `momo-slate-classic` | `momo-tawa-sizzle` | `momo-chilli-oil-cascade` |
| **Geometry** | Irregular matte dark slate plate, 6 pleated crescent momos (9–12 pleats), hollow spring-onion rings, coriander leaves, terracotta+teal bowl with 90 instanced chilli-crisp flakes, chopsticks, frayed jute burlap | Reuses base plate/bowl + adds brushed gold foil lathe rim ring & bowl lip ring sampled from `MOMO_PLATE` | Hides base slate plate; replaces with seasoned cast-iron tawa lathe (`1.12x` radius, `0.07` lip) + riveted tapered walnut handle + glossy oil film disc | Full night street-stall stage: weathered timber counter, 3-tier bamboo steamer with spring-lifted lid, tilting pour bowl + oil ribbon, oil pool decal, iron rail + 6×14 Verlet chilli-pod strings, 9 bokeh lights |
| **Shaders & Materials** | Linear PBR, ACES Filmic, `MeshPhysicalMaterial` glaze clearcoat `0.62`, sheen rim glow on thin dough, spatially varying roughness & micro-normals | Recolors slate/glaze/bowl cleanly (restored on dispose) + brushed gold anisotropic foil | Cast-iron 512×512 procedural albedo/roughness/normal maps, clearcoat `1.0` / IOR `1.47` oil film with drifting thin-film sheen, additive heat haze quad, `onBeforeCompile` glaze sweep every `4.5 s` | Scrolling-normal oil ribbon, volume-conserving expanding oil pool decal, wetness transition (`0→1`), custom post pass (bloom `0.92`, DOF, vignette `0.20`, edge CA `1.15 px`, luminance-weighted grain `0.9%`) |
| **Motion & Intro** | Gentle idle tilt + warm-tinted rising steam wisps + explode view offsets | `selectPulse` (`0.45 s`), `cartPulse` (`0.40 s`, ×1.4) | `lobbyIntro` slide (`0.8 s`), `selectPulse` flare (`0.6 s`), `cartPulse` `3°` handle spring nudge, `35°` 3/4 portrait camera | 7-shot contiguous `0.0–9.0 s` choreography (FOV `34°`, single focus plane, `1.45 Hz` flame flicker `< 3 Hz`), spring lid lift with ~12% overshoot, match-cut steam burst; UI fades cleanly back in shot 7 |
| **Particles & Physics** | Steam sprites only | None (`0`) | None (heat haze quad only) | SI physics (`g = 9.81 m/s²`, fixed step `1/120 s`, drag, energy-losing bounce, crown splash, log-normal `σ ≈ 0.35` variation). Caps: `900` high / `350` low, step-down levels `0–4`. `6×14` Verlet hanging chilli strings |
| **Audio** | None | None | None | 3-layer WebAudio synth (room tone, lid clank / sizzle / pour glug, oil drip). Strictly muted by default; visible `momo-mute-btn` & `momo-replay-btn`; peak capped `≤ -6 dBFS` (`0.50` linear) |
| **Loading / Budget** | Loaded with scene | Lazy chunk `momoSkins` (`v2`, shared brushed-foil kit, `2` draw calls, `2` textures, spring pulse) | Lazy chunk `momoSkins` (`v2`, `8` draw calls, `4` textures `≤ 512×512`, 120 Hz fixed-substep spring pulses) | Dedicated lazy chunk `MomoCascadeController-*.js` (`0` Three.js in `config.ts`, `simulation.ts`, `catalog.ts`) |
| **Reduced Motion** | Static/reduced motion honored | Instant pulse safe | Disables haze, sweep, sheen drift | Skips intro straight to calm settled hero view |

## Realism Pack Notes & Limitations

- Constants verified by unit tests (`src/momoCascade/momoCascade.test.ts` and `src/skins/skins.test.ts`):
  - Contiguous 7-shot timeline `0.0–9.0 s`
  - Particle caps `900` (high) / `350` (low), step-down `0–4`
  - Gravity `9.81 m/s²`, fixed step `1/120 s`, energy-losing bounces, oil volume conservation
  - Lens & grade: FOV `34°` (`28–40°`), vignette `0.20` (`≤ 25%`), edge CA `1.15 px` (`≤ 1.5 px`), luminance-weighted grain `0.9%` (`0.5–1.5%`), protected label/UI zone
  - Flame flicker `1.45 Hz` (`< 3 Hz`)
  - Audio peak `≤ 0.50` linear (`-6 dBFS`), muted by default
- Known limitations in this environment: no headless browser or physical phone GPU capture tool is available here, so rendered screenshots, pixel clipping histograms, and measured phone frame rates are unverified visually.
