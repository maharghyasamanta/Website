# REALISM RULES (real-time web skins)

> Apply to every photo-real skin (`Violet Bloom`, `Nagpur Sunrise`, `Roast Vortex`, `Midnight Café`).  
> Paper-craft skins (`Sakura Bonsai` / *Blossom to Can*) keep their own style while still following **Sections 2, 4, 5, 6, and 7**.

---

## 1. Light and colour

- One lighting plan per scene: direction, colour, softness and key-to-fill ratio, shared by backdrop, can, props, particles and table.
- Build reflections from an environment map that matches the backdrop.
- Linear colour space, one tone map, one shared grade. Match black levels.
- Steam, fog and mist take the colour of nearby lights. Never plain grey.
- When a light flickers or moves, every surface it reaches changes in the same frame.
- Bright background light wraps slightly over foreground edges.

---

## 2. Physics

- SI units, fixed time step, seeded randomness.
- Gravity `9.81 m/s2` with air drag. No floating or uneven falling for heavy objects.
- Collisions conserve momentum and lose energy. Nothing bounces higher than it fell.
- Solid objects keep their size and never pass through each other.
- Soft parts lag behind, overshoot and settle.
- Droplets fly in arcs, not rubbery strings. Merged drops conserve volume.
- Poured liquid must leave one place and fill another.
- Steam rises first, then curls, spreads and fades.

---

## 3. Contact, reflection, refraction

- Every resting object has a tight dark contact shadow and a softer wider one.
- Shadows agree in direction and soften with distance from the object.
- Reflections are mirrored views, not copies of the main view.
- Glass and water bend whatever is behind them.

---

## 4. Camera

- Depth of field follows distance from one focus plane.
- Motion blur follows each object's path and speed.
- Distant things have lower contrast.
- Slight distortion, edge fringing, vignette, then one fine grain over the frame.
- One clear camera move at a time.

---

## 5. Design

- One focal point: the can. It has the most contrast, sharpness and saturation.
- Two main colours and one accent per skin.
- Rule of thirds, generous empty space, nothing crowding the edges.
- Darken or blur behind text. Keep the app's existing fonts (`Archivo`, `Manrope`, `Newsreader`).
- Can label, product name, price and buttons stay sharp: no grain or distortion.
- Ease all motion. Open on the strongest image. Keep transitions few and simple.
- Sound is optional, off by default, with a visible mute button.

---

## 6. Check before reporting done

- Step through frame by frame at every contact point: clipping, floating, shadows.
- Trace one light source across three objects.
- Follow one object behind the can: size, shape and speed must match on exit.
- Check portrait and landscape, reduced motion, and 60 fps on a mid-range phone.
- Show screenshots and list every mismatch. If you cannot view the result, say so.

---

## 7. Direction and storytelling (intros, stories, outros)

- Before building, write one sentence: the feeling the viewer should remember.
- Every shot, motion and cut serves that one idea. Remove anything that does not.
- Plan a shot list first: time, shot size, camera move and purpose for each shot.
- Vary shot sizes with purpose: wide for place, medium for action, close for detail.
- Give each moving element one clear job (for example: wind reveals, oranges build).
- Light the can from the side so the camera sees some shadow and depth.
- Cut or transition on movement. Let the next sound start early or the last linger.
- Add a short quiet beat before the big moment and after the reveal.
- Keep continuity: light direction, object positions and travel direction must match across every cut.
- Judge it twice: once with sound off, once listening without watching.
- Shorten anything that drags, even if it looks good.
- Scan the frame edges for popping, clipping or stray objects before calling it done.

---

## Skin Scope & Implementation Mapping

| Skin ID | Name | Module | Applied Sections | Key Compliance Guards |
| :--- | :--- | :--- | :--- | :--- |
| `campa-cola-violet-bloom` | Violet Bloom | `src/studio/` | **1–7 (Photo-real)** | Softbox PMREM env, side key light for can depth, BokehPass DOF locked to can, edge-only CA/grain zeroed over center can label, SI hibiscus aerodynamics + collisions, dual contact shadow |
| `campa-orange-nagpur-sunrise` | Nagpur Sunrise | `src/nagpur/` | **1–7 (Photo-real)** | Orchard golden-hour PMREM env, dawn-to-warmth 3s intro (one feeling: first warm orchard light breaking on cold citrus), light-tinted cold mist, backlight wrap on foliage/blossoms, 1/120 s SI juice arcs & volume-conserving drop merges, dual directional contact shadow + planar `Reflector` |
| `coffee-roast-vortex` | Roast Vortex | `src/roast/` | **1–7 (Photo-real)** | Espresso-chamber PMREM env, single-sentence rush (dark-roast storm converging into a chilled spark), warm-lit coffee steam, path/velocity-aligned motion smear on fast vortex/rain beans, SI fixed-step drag & damped bounce (`e < 1`), crisp center label |
| `coffee-midnight-cafe` | Midnight Café | `src/cafe/` | **1–7 (Photo-real)** | Night bokeh window PMREM env, late-night glass rain wiping open to a quiet neon-and-espresso sanctuary, synced warm lamp/neon steam & window flicker, pouring espresso drains portafilter as cup fill rises to meet streams, `9.81 m/s²` falling beans clearing can & saucer, refracting raindrops, dual directional shadows on can/cup/beans/lamp |
| `zero-lime-sakura-bonsai` | Sakura Bonsai | `src/skins/` | **2, 4, 5, 6, 7 (Paper-craft)** | Calm twilight petals gathering onto brushed chill, fixed-step seeded Verlet + curl/drag SI petals, path/velocity motion smear on gusting petals, center label zone preserved crisp (`±55°`), muted sound opt-in, desktop/mobile verification |
| `momos-bamboo-unveil` | Bamboo Unveil | `src/bambooUnveil/` + `docs/skins/bamboo-unveil.md` | **1–7 (Photo-real)** | Honey-bamboo PMREM env (`bamboo`), soft top-left studio key shared by basket/momos/lid/dish/chopsticks/steam, warm key-tinted steam (`#FFF4E2`), 1/120 s SI clearing-arc lid lift + seeded steam (`< 0.3 Hz`), dual contact shadows, crisp center momo focus box, muted-by-default procedural sound + `Replay` |
| `momos-dynasty-lantern` | Dynasty Lantern | `src/dynastyLantern/` + `docs/skins/dynasty-lantern.md` | **1–7 (Photo-real)** | Night-market/stone-garden PMREM env (`dynasty`), vermilion/lacquer-black/antique-gold palette with cool ink-wash background, synced *tōrō* emissive & light flicker (`< 1.7 Hz`), warm-tinted steam incl. serpentine curl hold, 1/120 s SI Verlet hanging lanterns + damped tray/lid + `9.81 m/s²` petals, dual contact shadows, crisp hero momo focus box, zero written characters, muted-by-default gong-free sound + `Replay` |
| `campa-cola-glacial-shatter` | Glacial Shatter | `src/glacialShatter/` + `docs/skins/glacial-shatter.md` | **1–7 (Photo-real)** | Dedicated cold overcast / walk-in-freezer PMREM env (`glacial`), glacier-blue/frost-white palette + single warm amber crack-leak accent, full-viewport frost creep & opaque whiteout held breath, radial Voronoi fracture peel + `1/120 s` SI rigid shards (`9.81 m/s²`, seeded RNG, momentum-conserving inelastic collisions), `SODA_CAN_BODY_POINTS` lathe ice shell, dual contact shadows on dark slate, `< 3 Hz` idle fog/sparkle (`<= 1.85 Hz`), zero grain/blur/frost inside `LABEL_SAFE_ZONE`, `prefers-reduced-motion` skip-to-hero, muted-by-default procedural ice sound + `Replay` |
| `campa-cola-emerald-sovereign` | Emerald Sovereign | `src/emeraldSovereign/` + `docs/skins/emerald-sovereign.md` | **1–7 (Photo-real)** | Dedicated dim throne-room PMREM env (`emerald`), gunmetal-iron/emerald palette + intro-only spark-orange accent, 3 back-half curved plates from `SODA_CAN_BODY_POINTS` (strictly outside `±55°` `LABEL_SAFE_ZONE`), procedural emissive crack map synced in same frame with dominant emerald practical lights, original 2×2 geometric sigil atlas motes, emerald-tinted low mist on cracked obsidian slab, `1/120 s` SI forging sparks (`9.81 m/s²`, seeded RNG, `e = 0.38` floor bounce), dual contact shadow, `< 3 Hz` idle glow (`<= 1.65 Hz`), zero grain/blur/CA inside `LABEL_SAFE_ZONE`, `prefers-reduced-motion` skip-to-hero, muted-by-default procedural forge sound + `Replay` |
