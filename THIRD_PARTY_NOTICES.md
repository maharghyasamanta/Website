# Third-Party Notices & Procedural Shader Credits

This project uses zero external runtime shaders or textures copied verbatim from third-party repos; the procedural GLSL surface studies, PBR map baking formulas, and UI audit workflows are inspired by and attributed to the following open-source projects and graphics algorithms:

1. **gokayfem/glsl-studies** (MIT License)
   - Surface study mathematical inspiration: hammered metal (`sculpt/animated/05_hammered.glsl`), woven burlap/cloth (`10_weave.glsl`), directional micro-polish (`02_polish.glsl`), and Voronoi mudcrack (`04_mudcrack.glsl`).

2. **gokayfem/caldera** (MIT License)
   - Multi-channel PBR surface map architecture (height, albedo, roughness, metallic, Sobel-derived tangent-space normal maps) modeled after `scripts/bake.py` & planished copper study.

3. **lovisdotio/cloud-lab** (MIT License)
   - Key-side warm-scatter rim lighting gradient and density-eroded vapor concept adapted for lightweight instanced steam particles (`createBiryaniSteamSystem`) with zero mobile raymarching.

4. **pbakaus/impeccable** (Apache-2.0 License)
   - Editorial 2D UI critique and layout hierarchy checklist applied during Phase 2 polish.

5. **Classic Public-Domain / Standard Graphics Techniques**
   - Three.js (`mrdoob/three.js`, MIT License) `MeshPhysicalMaterial` (transmission, IOR, thickness, attenuationColor, clearcoat, sheen) and `PMREMGenerator`.
   - Narkowicz ACES Filmic tone mapping (`ACESFilmicToneMapping`), Dave Hoskins procedural hash functions, and Inigo Quilez Voronoi / SDF distance formulations.
