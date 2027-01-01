# Holo Skin Turnaround Sheet — Sakura Bonsai (`zero-lime-sakura-bonsai`)

**Target Item:** Zero Lime (`id: 'blue'` in `src/data/flavors.ts`, 350 ml aluminum can)  
**Tier:** `HOLO`  
**Brand / UI Label:** Holo Skins  
**Cosmetic Only:** Does not alter flavor `id`, `name`, `tagline`, `price`, label copy, cart pricing, or orders.  
**Assets:** 100% procedural geometry and canvas-generated textures (zero external images or model files).

---

## 1. Coordinate System & Lathe Profile Derivation

All design measurements below are expressed in **can-local meters** (`base = 0.000 m`, `+Y` up, `+Z` facing front label center, `+X` right). Scene coordinates are converted by a single constant derived directly from `createSodaCanRig` in `src/three/proceduralModels.ts`:

| Property | Scene Units (`proceduralModels.ts`) | Physical Meters |
| --- | ---: | ---: |
| Bottom punt rim (`minY`) | `-1.280` | `0.000 m` |
| Body lower seam | `-1.160` | `0.0057 m` |
| Body max radius (`r = 0.67`) | `0.670` (dia `1.340`) | `0.0316 m` (dia `0.0632 m`) |
| Body upper seam | `+1.120` | `0.1131 m` |
| Top shoulder rim | `+1.270` | `0.1202 m` |
| Top rolled chine outer peak (`maxY`) | `+1.308` | `0.1220 m` |
| **Total Can Height** | **`2.588`** | **`0.1220 m`** |
| **Conversion Scale** | `SCENE_UNITS_PER_METER` = `21.2131` | `1 mm = 0.02121 scene units` |

### Exact Lathe Profile (`r, y` in scene units)
- **Bottom chime:** `(0.00, -1.16) → (0.32, -1.21) → (0.49, -1.28) → (0.54, -1.25) → (0.56, -1.16)`
- **Body:** `(0.56, -1.16) → (0.66, -1.04) → (0.67, -0.96) → (0.67, 0.88) → (0.65, 0.98) → (0.57, 1.12)`
- **Shoulder:** `(0.57, 1.12) → (0.53, 1.22) → (0.54, 1.27)`
- **Top rim torus:** major radius `0.545`, tube radius `0.028` centered at `y = 1.28` (`r_max = 0.573`, `y_max = 1.308`)

---

## 2. Label-Safe Zone

To keep the Zero Lime front label crisp and readable from hero/card angles:

- **Azimuth:** `|angle from +Z| ≤ 55°` (`-55°` to `+55°`, centered at `+Z`)
- **Height band:** `25% – 80%` of body height (`y = -0.590` to `+0.664` scene units, i.e., `0.0325 m` to `0.0916 m` from bottom)
- **Enforcement:**
  - Zero trunk spline points, root buttresses, canopy blossoms, or foil overlay graphics enter this zone.
  - The spiral trunk climbs strictly behind the back arc (`125° – 235°` / `-Z` hemisphere) while passing through `0.0325 m – 0.0916 m`.
  - Holo foil band wraps strictly above `0.098 m` (upper collar/shoulder) and below `0.024 m` (lower chime border).

```
        TOP VIEW (+Y)
            -Z (back)
          .---*---.      <- Spiral trunk climbs here (125°..235°)
        .'         '.
    -X |    CAN      | +X
        '.         .'
          '-\   /-'
      -55°   \ /   +55°
       [LABEL-SAFE +Z]   <- Zero trunk / roots / opaque foil
```

---

## 3. Anatomy & Proportions (Can-Local Meters)

| Part | Placement & Dimensions | Clearance Rule |
| --- | --- | --- |
| **1. Rocky Base Disc** | Centered under punt (`y = -0.008 m` to `0.0015 m`), irregular radius `0.038 – 0.043 m`, noise-displaced top & bevel edge | Sits beneath can; top edge cradles bottom chime |
| **2. Root Buttresses (6)** | Radial flare from base (`r ≈ 0.039 m`) up to lower body (`y = 0.015 – 0.022 m`), tapering `0.0038 → 0.0014 m` | Every sample ≥ `1.2 mm` outside `r(y)` |
| **3. Spiral Bark Trunk** | Catmull-Rom curve from `(back-left base, y = 0.002 m)` curving smoothly around `-Z` to upper shoulder (`y = 0.118 m`), then sweeping above/flanking lid (`y = 0.158 m`), tapering `0.0065 → 0.0018 m` | Offset `2.2 – 3.4 mm` outward from `r(y)` along normal; clears label-safe zone by ≥ `50°` |
| **4. Secondary Branches (4)** | Forking at `t = 0.62, 0.74, 0.85, 0.92` toward left/right/back crown puffs and one short lower-back accent cluster | Above `0.096 m` (lower accent at `y ≈ 0.068 m` on `-Z` back side only) |
| **5. Frosted Blossom Canopy** | 8 crown puffs above/beside lid (`y = 0.125 – 0.172 m`) + 1 small lower back-right cluster (`y ≈ 0.066 m`, `-Z` side), built from instanced alpha-cut frosted flower cards with wrap lighting & subtle coral flecks | Leaves top silhouette recognizable; never occludes front label |
| **6. Hanging Blossom Strands (3)** | Suspended from canopy outer rim (`y ≈ 0.130 – 0.136 m`), 6 Verlet joints (`restLen ≈ 0.0055 m`, damping `0.92`, fixed `dt = 1/120 s`), tip collision vs can lathe profile | Removed on low LOD & static under Reduce Effects |
| **7. Holo Foil Band Overlay** | Lower border & upper collar/shoulder shells offset `+0.45 mm` outside lathe profile | Outside label-safe zone; thin-film hue shift + scan band + micro-sparkle |
| **8. Falling Petals Pool** | Instanced soft sakura petals (`desktop: 120`, `mobile/low: 40`, `reduced: 0`), curl-noise wind + plate lift/flutter + table/can collisions + 0.5 s sleep | Fade over 6 – 10 s lifetime |

---

## 4. Reference Palette

Matched to client reference photograph (`public/assets/aistudio/image_6118b6b5.png`) and tuned to contrast sharply against Zero Lime deep cobalt (`#0F2E8C` / `#1d4ed8`):

- **Blossom Pure White:** `#FFFFFF`
- **Blossom Pale Pink:** `#F9D3DE`, `#F4B6C8`
- **Coral-Red Center/Tip Flecks:** `#F26B4F`, `#E4452F`
- **Dark Bark Trunk:** `#4A3426` (highlight `#6B4A36`)
- **Rocky Base Stone:** `#5A4A3E`
- **Moss Accents:** `#6E7B45`
- **Holo Rim Fresnel:** `#FFD9E4`

---

## 5. Budgets, LODs & Shader Notes

- **Triangles:** ≤ 25,000 total (Sakura Bonsai LOD0 ≈ 11,500 tris; LOD1 ≈ 5,200 tris)
- **Draw Calls:** ≤ 8 total (merged base+roots+trunk+branches = 1, blossom cards `InstancedMesh` = 1, hanging strands merged/instanced = 1, falling petals `InstancedMesh` = 1, holo foil collar + base ring = 2)
- **Textures:** ≤ 3 × `1024²` procedural canvas atlases with mipmaps:
  1. `barkRockAtlas` (albedo + bump/normal + roughness packed/shared — `1024²`)
  2. `blossomCardAtlas` (4× frosted fringed sakura tuft variants w/ coral flecks — `1024²`)
  3. `holoDetailAtlas` (sakura line-art band alpha + micro-sparkle noise — `512²`)
- **LOD Levels:**
  - `LOD 0` (desktop hero / turnaround): full blossom instance count + 3 Verlet strands + up to 120 falling petals
  - `LOD 1` (mobile / far / low quality): −60% blossom instances, 0 hanging strands, 40 falling petals
- **Photosensitivity:** Horizontal scan band sweeps once every `6.0 s` (≈ `0.17 Hz`), twinkle phase ≤ `2.0 Hz`, zero full-screen flashes.

---

## 6. Zero Lime Tier Ladder (`blue`)

| Tier | Skin ID | Version | Features | Budget |
| --- | --- | ---: | --- | --- |
| BASE | `null` | — | Original chilled Zero Lime can | 0 skin draw calls |
| COMMON | `zero-lime-classic-foil` | v2 | Shared brushed-foil gradient + micro-scratch roughness (`0.22–0.44`) + yaw sweep + spring pulse; zero custom geometry/particles | 2 draw calls, 2 proc textures |
| HOLO | `zero-lime-sakura-bonsai` | v1 | Spiral bark trunk, blossom canopy, 3 Verlet strands, falling sakura petals (curl-noise wind), starry sky intro, step-down 0–4 | ≤ 8 draw calls, ≤ 25k tris |

