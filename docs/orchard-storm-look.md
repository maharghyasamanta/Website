# Orchard Storm — Look & Art Direction Bible

**Skin ID:** `campa-orange-orchard-storm` (`campaOrange`)  
**One Feeling:** *"Straight from the orchard, cold and fresh."*  
**Focal Point:** The chilled Campa Orange can (`>= 75%` visible, label `>= 90%` unobstructed, crisp zero-grain focus plane locked to front label).

---

## 1. Colour Palette (Two Main Colours + One Accent)
- **Main Colour 1 — Citrus Foliage Green (`#4F7A2A`):** Sun-transmitting mandarin leaves (`G >= 100` sRGB albedo, lighter silvery-sage underside `#6E9448`, woody midrib `#7F9C4C`), weathered orchard bark `#6F5E48` with pale corky lenticels and dark fissures.
- **Main Colour 2 — Ripe Nagpur Mandarin (`#E8872A`):** Lit-side peel hue `28–32°`, saturation `0.80–0.88`, micro-pitted oil-gland specular break-up, subtle `±3%` luminance & `±2°` hue jitter per fruit (no red-shifting green/blue suppression). Wet translucent pulp wheels (`#F79B26` center to `#E57914` perimeter) ringed by matte cream albedo pith (`#F7EDD1`).
- **Accent — Warm Amber Sun (`#FBBF24` / `0xFFF0D8` key):** Crisp late-morning sunlight and glistening amber juice droplets / splash crown catching rim light.
- **Stage Surface — Weathered Timber Oak (`#735136` lit / `#3C2719` grain shadow):** Grounded oak planks with natural pore roughness, dual directional contact + cast shadows, and subtle amber juice puddle sheen near cut fruit.

## 2. Shared Lighting Plan
- **Key Light (Late-Morning Sun):** `0xFFF0D8` (~5200K warm-neutral sunlight) from upper-left (`[-0.62, 0.58, 0.52]` normalized), tuned so lit mandarin peel reads at `24–34°` hue without clipping (`< 0.97` linear highlights). During the 20 s idle sunset (`uSunsetWeight -> 1.0`), key warms gently toward `0xFFDCA6` / golden dusk with lower elevation (`0.30`).
- **Sky & Shadow Fill (Key-to-Fill ~3:1):** Cooler open-sky zenith (`0xDCEBFF`) + orchard leaf ground bounce (`0x44522E`) so shaded leaves never crush below `0.06` luma and cast shadows hold readable cool-olive detail.
- **Secondary Local Bounce:** Subtle green foliage bounce onto nearby hanging/settled oranges, and warm orange table-top bounce under fruit near the oak surface.
- **Reflections:** Exclusively from backdrop-matched `orchardEnv` PMREM (`skinEnvMaps.ts`) tuned for clean upper-left sun lobe, cool sky dome, foliage wrap, and warm timber floor bounce.
- **Translucency:** Thin-tissue backlit wrap on citrus leaves and thickness-based transmission/subsurface glow on fresh-cut orange wheels (tier-gated).

## 3. Camera, Optical Finish & Motion Blur Policy
- **Lens:** `34–38°` product-photography FOV; `near` plane calibrated (`>= 0.18`) so passing fruit never clips the lens; one focus plane locked to the can label during Shots 8–9 and hero state.
- **No Geometry Stretch:** Solid fruit stays rigid (`scale.x === scale.y === scale.z`, oblate `0.90–0.93` on Y). High-speed motion blur renders cleanly via a half-resolution screen-space velocity mask composited *behind/under* sharp fruit (`MID`–`ULTRA`, disabled on `LOW` and software GL).
- **Shared Filmic Grade:** Subtle barrel edge softness, peripheral vignette, edge-only fine film grain (strictly zero over the can label box), gentler sunset grade (`<= 1.05 / 0.95 / 0.84`), and soft highlight shoulder (`< 0.97` linear).
