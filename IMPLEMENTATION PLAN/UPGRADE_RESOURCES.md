# Resutoran upgrade: resources and what's better

Scope: your 19 GitHub links, checked on 1 Jan 2027, plus better options I'd add.
"Verified" = I read the repo page or search results today. "Not re-checked" = from my own knowledge; confirm before relying on it.

---

## 1. Your 19 links

| # | Repo | What it is | License | Verdict for Resutoran |
|---|---|---|---|---|
| 14 | gokayfem/glsl-studies | Procedural GLSL surface studies (hammered copper, polish, weave, cracks, glass modules). Sibling repos: **caldera** (24 materials, copper example with six 2K maps + bake script), **shader-skills** (GLSL skill for coding agents) | MIT (verified) | **Best fit.** Fixes copper handi, burlap, glaze, surfaces |
| 2 | pbakaus/impeccable | Design skill: `critique`, `audit`, `polish`, `layout`, `typeset`, plus a slop detector (CLI/CI) | Apache-2.0 (verified) | **Use for the 2D UI** (menu, cart, dining, kitchen board). No 3D help |
| 1 | heydamir/unslop | Skill that audits AI-looking UI and fixes it pass by pass | CC BY 4.0, credit required (verified) | Same job as impeccable. Pick one |
| 19 | lovisdotio/cloud-lab | WebGL2 volumetric cloud renderer | MIT (verified) | Idea source for hero-shot steam only. Too heavy live on mobile |
| 5 | DavidHDev/canvas-ui | WebGL effects over live HTML (liquid, glass, shatter...) | Custom per Trendshift, check terms | Low priority. Extra WebGL layer over your Three.js scene |
| 6 | bilalgursen/liquid-glass | React glass UI controls drawn in WebGL2 | MIT (verified) | Low priority. A second WebGL context is risky on phones |
| 3 | enesozturk/dimensional-drawing | Skill: Apple-style technical drawings of UI components | not checked | Not useful for the app |
| 18 | wheresryan22/anatomy | Appears to be a component-anatomy skill (listed as related to #3). Not verified | not checked | Skip |
| 4, 8, 12, 13, 15, 16 | shadcn-ui/ui, GSAP, css-doodle, spectral.js, maptoposter, three.js | Well-known projects, not fetched. Three.js and GSAP are already in your project | n/a | Nothing new for realism |
| 7 | kevintngo/looseleaf | Repo not found; searches only returned unrelated "looseleaf" projects | n/a | Check the link |
| 9, 10, 11, 17 | tegaki, hairline, ascii, pixelcore | Not verified | n/a | Send me what they do to judge them |

---

## 2. What would be better (add-ons)

All entries below are **not re-checked today**; verify the current version and license before adopting.

| Tool | Why it helps | Cost / risk |
|---|---|---|
| Built-in `MeshPhysicalMaterial` features (transmission, sheen, clearcoat, iridescence, anisotropy, thickness, attenuation) | Glass, ice, rum, glaze, dough, copper. Already in your Three.js, so no new dependency | None; just use more of it |
| Custom PMREM softbox environments (you already have `createBackdropPMREM`) | Biggest single fix for fake-looking copper and glass: crisp strip reflections instead of boxy smears | Small |
| pmndrs/postprocessing + N8AO | Better ambient occlusion, depth of field, bloom and SMAA than hand-rolled passes | +bundle size; load it lazily, desktop only |
| Spector.js and Chrome DevTools Performance panel | Find expensive draw calls, texture uploads, long frames | Dev-time only |
| Playwright screenshot QC | Repeatable before/after screenshots at fixed camera angles and a mobile viewport | Dev-time only |
| three-gpu-pathtracer (gkjohnson) | Render a path-traced reference of each item to compare your real-time look against | Dev-time only; slow |
| Poly Haven / ambientCG (CC0 HDRIs and PBR textures) | Real-world lighting and surface maps | Breaks "procedural only"; adds download weight |
| Blender models exported as GLB (Draco/Meshopt, KTX2 textures, glTF-Transform) | Highest realism ceiling for food; real sculpted pleats and rice | Needs Blender skill; asset size; slower load |
| Photogrammetry or scans of your own real dishes (e.g. Polycam) | Truly photoreal momo, biryani, handi | Capture effort; clean-up; file size |

Recommendation order: (1) crisp softbox environments, (2) glsl-studies/caldera techniques for copper, burlap and surfaces, (3) AO + contact shadows, (4) steam particles, (5) only then consider Blender/scanned GLB for the hero dishes.

---

## 3. Using the verified tools

### glsl-studies and caldera (MIT)
- Browse `sculpt/animated/`: `05_hammered.glsl` (hammered copper), `02_polish.glsl`, `10_weave.glsl` (woven cloth, useful for burlap), `04_mudcrack.glsl`.
- caldera's planished-copper example includes six 2K maps and a `scripts/bake.py` bake script.
- Port the *technique*; bake once at load into height, albedo, roughness and normal maps through a render target (GLSL ES 3.00 works in Three.js WebGL2). 1024x1024 desktop, 512x512 mobile.
- Keep the MIT notices in a `THIRD_PARTY_NOTICES.md`.

### impeccable (Apache-2.0)
```
npx impeccable install            # pick project scope; accept or review the hook
/impeccable init                  # writes PRODUCT.md
/impeccable critique the landing page
/impeccable audit checkout
/impeccable polish the dining screen
npx impeccable detect src/        # CI-friendly slop scan
npx impeccable detect http://localhost:5173
npx impeccable telemetry off      # opt out of anonymous usage reporting
```
Its design hook runs outside the model's approval, so review it before unattended runs.

### unslop (CC BY 4.0)
```
claude plugin install unslop --marketplace heydamir/unslop
/unslop the landing page
```
Credit Damir Sokolovsky and link the repo if you ship anything derived from it.

---

## 4. Open items
- Confirm the `kevintngo/looseleaf` link.
- Send details of tegaki, hairline, ascii and pixelcore if you want them judged.
- Check the canvas-ui license terms before any commercial use.
