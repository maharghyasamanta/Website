# Third-Party Notices & Procedural Shader Credits

This project keeps zero external runtime assets copied verbatim into production bundles; all procedural GLSL surface studies, PBR map baking pipelines, and UI audit workflows derive techniques from and credit the following MIT / Apache-2.0 open-source projects:

1. **gokayfem/glsl-studies** (MIT License) — https://github.com/gokayfem/glsl-studies
   - Adapted shader modules referenced in `docs/upgrade/PORT_NOTES.md`:
     - `sculpt/lib/05_hammered.glsl` (hammered copper planishing ridges & crown facets)
     - `wear/lib/05_copper_verdigris_runoff.glsl` & `wear/lib/08_greasy_fingerprint_ridges.glsl`
     - `metals/lib/05_sand_cast_iron_stipple_and_parting_line.glsl` (cast iron stipple)
     - `metals/lib/01_radial_turned_brushed_aluminum.glsl` (brushed aluminum rims)
     - `sculpt/lib/10_weave.glsl` (burlap warp/weft interlaced threads)
     - `sculpt/lib/09_strata.glsl`, `12_facetnoise.glsl`, `13_chiseledge.glsl`, `15_fracture.glsl` (slate)
     - `construction/lib/04_tongue_and_groove_boards.glsl`, `wear/lib/01_directional_scuff_scratches.glsl` (wood)
     - `ceramics/lib/05_unglazed_terracotta_with_grog.glsl`, `01_crazed_celadon_crackle_glaze.glsl` (ceramics)
     - `food/lib/10_deep_fried_blistered_batter.glsl`, `wear/lib/15_charring_front.glsl` (seared dough/char)
     - `materials/lib/17_coiling.glsl`, `interfaces/lib/02_oil_over_water.glsl` (chilli oil/sauce)
     - `materials/lib/18_dew.glsl`, `materials/lib/09_frost.glsl` (condensation/frost)
     - `skin/lib/08_wet_sweat_beads_on_skin.glsl` (spherical-cap ice beads/nodules)
     - `optics/lib/05_frosted_transmissive_diffuser.glsl` (frosted glass scattering optics)
     - `volumes/lib/02_self_shadowed_plume.glsl`, `18_mist_against_backdrop.glsl` (steam)
     - `sculpt/lib/20_wrinkle.glsl` (lettuce ruffles), `fibres/lib/04_torn_paper_edge.glsl` (label paper)
   - Also credits referenced in upstream `credit.md`: Dave Hoskins (*Hash without Sine*, MIT), Inigo Quilez (SDF & smooth min primitives), Krzysztof Narkowicz (ACES filmic curve, CC0/MIT).

   ```text
   MIT License

   Copyright (c) 2026 Gökay Aydoğan

   Permission is hereby granted, free of charge, to any person obtaining a copy
   of this software and associated documentation files (the "Software"), to deal
   in the Software without restriction, including without limitation the rights
   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   copies of the Software, and to permit persons to whom the Software is
   furnished to do so, subject to the following conditions:

   The above copyright notice and this permission notice shall be included in all
   copies or substantial portions of the Software.

   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
   SOFTWARE.
   ```

2. **gokayfem/caldera** (MIT License) — https://github.com/gokayfem/caldera
   - Multi-channel PBR surface map architecture (height, albedo, roughness, metallic, AO, Sobel-derived tangent-space normal maps) modeled after `scripts/bake.py` & planished-copper study.

   ```text
   MIT License

   Copyright (c) 2026 gokayfem

   Permission is hereby granted, free of charge, to any person obtaining a copy
   of this software and associated documentation files (the "Software"), to deal
   in the Software without restriction, including without limitation the rights
   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   copies of the Software, and to permit persons to whom the Software is
   furnished to do so, subject to the following conditions:

   The above copyright notice and this permission notice shall be included in all
   copies or substantial portions of the Software.

   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
   SOFTWARE.
   ```

3. **lovisdotio/cloud-lab** (MIT License)
   - Key-side warm-scatter rim lighting gradient and density-eroded vapor concept adapted for lightweight instanced steam particles (`createBiryaniSteamSystem`) with zero mobile raymarching.

4. **pbakaus/impeccable** (Apache-2.0 License)
   - Editorial 2D UI critique, layout hierarchy, and accessibility audit checklist applied during T10/T11.

5. **mrdoob/three.js** (MIT License)
   - Built-in `MeshPhysicalMaterial` (transmission, IOR, thickness, attenuationColor, clearcoat, sheen, anisotropy) and `PMREMGenerator`.
