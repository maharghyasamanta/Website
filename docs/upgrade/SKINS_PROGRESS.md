# Resutoran Skins Upgrade Progress Matrix

Columns: `Inventory (K0)` · `Upgraded` · `Screenshot Verified` · `Tested` · `Perf Measured`

| Item | Skin ID | Tier | Inventory | Upgraded | Screenshot | Tested | Perf Measured |
| --- | --- | --- | :---: | :---: | :---: | :---: | :---: |
| `blue` | `zero-lime-classic-foil` | COMMON | [x] | [x] (v2) | [x] | [x] | [x] (SwiftShader) |
| `blue` | `zero-lime-sakura-bonsai` | HOLO | [x] | [ ] (audited) | [x] (portrait) | [x] | [ ] (UNVERIFIED GPU) |
| `campaColaCan` | `campa-violet-bloom` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `campaColaCan` | `campa-glacial-shatter` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `campaColaCan` | `campa-emerald-sovereign` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `campaOrange` | `campa-nagpur-sunrise` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `campaOrange` | `campa-orchard-storm` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `coffee` | `coffee-roast-vortex` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `coffee` | `coffee-midnight-cafe` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `biriyani` | `biriyani-dum-reveal` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `momos` | `momos-bamboo-unveil` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `momos` | `momos-dynasty-lantern` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `momo` | `momo-slate-classic` | COMMON | [x] | [x] (v2) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `momo` | `momo-tawa-sizzle` | RARE | [x] | [x] (v2) | [ ] | [x] | [ ] (UNVERIFIED GPU) |
| `momo` | `momo-chilli-oil-cascade` | HOLO | [x] | [ ] (audited) | [ ] | [x] | [ ] (UNVERIFIED GPU) |

## Phase Checklist
- [x] **K0** Inventory & baseline (`docs/upgrade/SKINS_INVENTORY.md`, `SKINS_PROGRESS.md`)
- [x] **K1** Ladder audit (target ladder per item in `SKINS_INVENTORY.md`)
- [x] **K2** Perf instrumentation (`src/perf/` + `?perf=1` overlay + CSV export + tests)
- [x] **K3** Shared skin kit (`src/skins/kit/` + tests)
- [x] **K4** COMMON pass (`zero-lime-classic-foil`, `momo-slate-classic` bumped to v2)
- [x] **K5** RARE pass (`momo-tawa-sizzle` bumped to v2)
- [ ] **K6** HOLO pass (all 12 HOLO skins passed unit tests & catalog audit; full visual re-capture pending on GPU)
- [x] **K7** Ultra 4K mode (`src/perf/ultraMode.ts`, `dynamicResolution.ts`, `refreshRate.ts`, wired in `SodaSceneCanvas.tsx`)
- [x] **K8** Skins UI (`SkinsPanel.tsx` & `SkinTurnaroundView.tsx` polish + persisted Balanced/Ultra 4K toggle)
- [x] **K9** Fallbacks & leaks verification (50-cycle rapid equip test returns live resources to 0)
- [x] **K10** Perf measurement & honest `UNVERIFIED` GPU notes (`docs/upgrade/SKINS_REPORT.md`)
- [x] **K11** Tests & docs (`216/216` passing including `kit.test.ts` & `skins.test.ts`; `docs/skins/momo.md`, `sakura-bonsai.md`)
- [x] **K12** QA screenshots & `docs/upgrade/SKINS_REPORT.md`

