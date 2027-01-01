# Campa Cola Glacial Shatter Rebuild Progress (`FREEZE LOOK` v2)

- [x] **C0** Find & baseline (`docs/upgrade/CAMPA_SKIN_NOTES.md`, Reference A/B look targets inspected)
- [x] **C1** Seamless macro hammered-glass relief + micro crystalline grain + spherical-cap bead maps + true GLSL ES 3.00 half-res mip-LOD frost refraction pass (`textures.ts`, `postShader.ts`)
- [x] **C2** Real 3-variant convex bevelled Voronoi polygon shards (frosted front `0.62`, polished clear bevel `0.05`) + SI rigid-body-lite physics with clean `settleEndSec` non-keeper retirement (`simulation.ts`, `sceneRig.ts`)
- [x] **C3** Dark wet slate tabletop (`0.14–0.65` damp roughness variation), warm upper-left practical glow backdrop, restrained horizon mist wisps (ghost shell, glow puddles, floating condensation sphere rings, and additive dust orbs removed)
- [x] **C4** `Replay` / `Sound: Off` preserved, `prefers-reduced-motion` instant hero skip, LOW / software-GL fallback overlay using `macroReliefMap` only, dynamic `stepDown 0–4` gating, `skipIntro`, half-res RT disposal after intro
- [x] **C5** Unit tests (`glacialShatter.test.ts` updated to `4.3 s` FREEZE LOOK + zero-cracks-before-2.0s invariant), catalog `version: 2`, `THIRD_PARTY_NOTICES.md` credits updated
- [x] **C6** Captured WebGL2 mip-LOD frames + side-by-side comparison PNGs vs Reference B & Reference A, wrote `docs/upgrade/CAMPA_REPORT.md`
