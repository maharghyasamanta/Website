/**
 * Pure configuration & production bible for "Chilli Oil Cascade" (HOLO skin)
 * Target item: Chicken Pan Fried Momo (`momo`)
 * Skin id: `momo-chilli-oil-cascade`
 * ZERO Three.js imports so this module runs directly under `node:test`.
 *
 * ============================================================================
 * DIRECTOR + ASSISTANT DIRECTORS (CONTINUITY)
 * ============================================================================
 * ONE_IDEA (one-sentence feeling): "Every bite is soaked in fire."
 *
 * Continuity locks across every cut:
 * - Key light direction stays fixed from upper-left (-2.6, 4.4, 2.4), warm 3200 K
 *   tungsten stall bulb; fill is cool night air (7200 K) at ~4:1 key:fill ratio.
 * - Bowl always sits at plate left (-X, +Z) and tilts rightward (+X) to pour.
 * - Steam always rises upward (+Y) and drifts subtly right (+X) on night breeze.
 * - Hero momo plate stays centered at origin (0, 0, 0) through the steam match cut.
 * - Judged sound-off first (visual readability of steam -> lift -> pour -> settle),
 *   then sound-only (room tone -> lid clank -> sizzle/pour glug -> quiet drip).
 *
 * 7-Shot Contiguous Timeline (0.0 -> 9.0 s):
 * 1. 0.0–1.6 s  Wide night street stall, 3-tier bamboo steamer, warm bokeh string lights,
 *               slow push-in, steam wisps from bamboo seams.
 *               Purpose: Establish heat, craft, and night-market intimacy.
 * 2. 1.6–2.6 s  Medium-close. Bamboo lid lifts with damped spring anticipation/overshoot
 *               and rotates clear; dense warm steam rolls out; dolly in.
 *               Purpose: Pay off anticipation with sensory unveiling.
 * 3. 2.6–3.4 s  Crane up to 3/4 over momos. Controlled steam burst conceals the
 *               steamer-to-plated slate match cut.
 *               Purpose: Seamless transition from vessel to plated hero.
 * 4. 3.4–5.6 s  Close-up slow-mo. Chilli-crisp bowl tilts, glossy red oil ribbon pours
 *               with ballistic SI droplets (g = 9.81 m/s^2, drag, energy-losing bounce,
 *               splash crowns); oil pool grows conserving poured volume; glaze wetness 0->1.
 *               Purpose: Hero signature spectacle — "soaked in fire."
 * 5. 5.6–6.8 s  Slow-mo garnish rain. Seeded log-normal chilli flakes, toasted sesame,
 *               hollow spring-onion rings, and fluttering coriander tumble and settle.
 *               Purpose: Freshness contrast and layered culinary texture.
 * 6. 6.8–8.2 s  Macro quarter-turn orbit around hero plate, shallow DOF, warm steam wisps,
 *               string-light bokeh glistening in wet pleats.
 *               Purpose: Tactile appetizing hero inspection.
 * 7. 8.2–9.0 s  Settle to interactive camera, UI fades in (momoUiAlpha 0->1), entering
 *               endless calm idle loop (gentle steam, occasional oil drip, <3 Hz flame glow).
 *
 * ============================================================================
 * PRODUCTION DESIGNER, ART DIRECTOR, GAFFER & SOUND
 * ============================================================================
 * - Palette: Two main colors (warm charred slate #202328 & golden dough #d89b52) +
 *   one fiery accent (deep chilli-oil crimson #c2381a / #dc2626).
 * - Wear & scale cues: Weathered bamboo weave seams, scratched dark timber counter,
 *   beveled plate/bowl rims, finger-sized spring-onion rings, dried chilli pods on overhead rail.
 * - Non-emissive albedo bounded strictly inside [0.03, 0.90] (no pure black/white).
 * - Optics: oil & clearcoat IOR 1.47, ceramic bowl glaze IOR 1.50, ACES Filmic tone mapping.
 * - Lens: FOV 34 deg (inside 28–40 deg), single focus plane on plate center, vignette 0.20
 *   (<= 0.25), edge chromatic fringing <= 1.2 px (<= 1.5 px), luminance-weighted grain 0.9%
 *   (0.5–1.5%). Zero grain/blur/fringe over protected label & button zone.
 * - Audio: OFF (muted) by default; visible mute toggle (`momo-mute-btn`); 3 layers
 *   (night-stall room tone, main action lid/sizzle/pour, small detail drip/crackle);
 *   peak strictly clamped <= -6 dBFS (linear <= 0.50).
 */

export const MOMO_CASCADE_TARGET_ITEM_ID = 'momo';
export const MOMO_CASCADE_SKIN_ID = 'momo-chilli-oil-cascade';
export const ONE_IDEA = 'Every bite is soaked in fire.';

export const MOMO_PHYSICS = {
  gravityMps2: 9.81,
  fixedStepSec: 1 / 120,
  maxSubsteps: 4,
  airDrag: 0.42,
  oilRestitution: 0.24,
  flakeRestitution: 0.16,
  verletStrandCount: 6,
  verletNodesPerStrand: 14,
  verletSegmentLenM: 0.038,
  flameFlickerHz: 1.45, // strictly < 3.0 Hz photosensitive cap
  maxSafeFlickerHz: 3.0,
} as const;

export const MOMO_AUDIO = {
  defaultMuted: true,
  maxPeakDbfs: -6.0,
  maxPeakLinear: 0.5, // ~ -6.02 dBFS
  layers: ['room_tone', 'main_action', 'small_detail'] as const,
} as const;

export const MOMO_LENS = {
  fovDeg: 34,
  vignetteStrength: 0.2, // <= 0.25
  chromaticFringePx: 1.15, // <= 1.5 px
  grainStrength: 0.009, // 0.9% (0.5–1.5%)
} as const;

export type MomoShotId =
  | 'stall_wide'
  | 'lid_lift'
  | 'steam_cut'
  | 'oil_pour'
  | 'garnish_scatter'
  | 'macro_orbit'
  | 'settle';

export interface MomoShotSpec {
  readonly id: MomoShotId;
  readonly index: number;
  readonly startSec: number;
  readonly endSec: number;
  readonly shotSize: string;
  readonly move: string;
  readonly purpose: string;
}

export const MOMO_SHOTS: readonly MomoShotSpec[] = [
  {
    id: 'stall_wide',
    index: 0,
    startSec: 0.0,
    endSec: 1.6,
    shotSize: 'Wide',
    move: 'Slow push-in toward 3-tier bamboo steamer',
    purpose: 'Establish night street stall heat and warm bokeh lights',
  },
  {
    id: 'lid_lift',
    index: 1,
    startSec: 1.6,
    endSec: 2.6,
    shotSize: 'Medium-Close',
    move: 'Gentle dolly-in as bamboo lid lifts on spring & rotates clear',
    purpose: 'Anticipation and sensory unveiling of billowing steam',
  },
  {
    id: 'steam_cut',
    index: 2,
    startSec: 2.6,
    endSec: 3.4,
    shotSize: 'Crane 3/4',
    move: 'Arc upward over steamer; steam burst hides match cut to slate plate',
    purpose: 'Seamless vessel-to-plated hero continuity cut',
  },
  {
    id: 'oil_pour',
    index: 3,
    startSec: 3.4,
    endSec: 5.6,
    shotSize: 'Close-Up Slow-Mo',
    move: 'Hold low-angle hero as bowl tilts & chilli oil cascades with droplets',
    purpose: 'Hero spectacle: glossy red oil ribbon, splashes, wet pleats',
  },
  {
    id: 'garnish_scatter',
    index: 4,
    startSec: 5.6,
    endSec: 6.8,
    shotSize: 'Close-Up Slow-Mo',
    move: 'Subtle pullback as flakes, sesame, onion rings & coriander land',
    purpose: 'Fresh color contrast and organic culinary texture',
  },
  {
    id: 'macro_orbit',
    index: 5,
    startSec: 6.8,
    endSec: 8.2,
    shotSize: 'Macro Orbit',
    move: 'Quarter-turn smooth orbit with shallow DOF and light bokeh',
    purpose: 'Appetizing macro detail inspection across wet pleats',
  },
  {
    id: 'settle',
    index: 6,
    startSec: 8.2,
    endSec: 9.0,
    shotSize: 'Hero 3/4',
    move: 'Ease-out settle to interactive angle; UI fades in',
    purpose: 'Seamless handoff to calm endless idle loop',
  },
] as const;

export const MOMO_INTRO_DURATION_SEC = 9.0;

export const MOMO_PARTICLE_CAPS = {
  high: 900,
  low: 350,
} as const;

export type MomoQualityTier = 'high' | 'low';
export type MomoStepDownLevel = 0 | 1 | 2 | 3 | 4;

export interface MomoStepDownSpec {
  readonly level: MomoStepDownLevel;
  readonly label: string;
  readonly particleScale: number;
  readonly animateStrands: boolean;
  readonly enableOilGlint: boolean;
  readonly enablePostShader: boolean;
  readonly steamSprites: number;
}

export const MOMO_STEP_DOWN_LADDER: readonly MomoStepDownSpec[] = [
  {
    level: 0,
    label: 'Full Fidelity',
    particleScale: 1.0,
    animateStrands: true,
    enableOilGlint: true,
    enablePostShader: true,
    steamSprites: 18,
  },
  {
    level: 1,
    label: 'Particles 60%',
    particleScale: 0.6,
    animateStrands: true,
    enableOilGlint: true,
    enablePostShader: true,
    steamSprites: 14,
  },
  {
    level: 2,
    label: 'Static Strands',
    particleScale: 0.6,
    animateStrands: false,
    enableOilGlint: true,
    enablePostShader: true,
    steamSprites: 12,
  },
  {
    level: 3,
    label: 'No Oil Glint',
    particleScale: 0.5,
    animateStrands: false,
    enableOilGlint: false,
    enablePostShader: true,
    steamSprites: 10,
  },
  {
    level: 4,
    label: 'Low LOD',
    particleScale: 0.38,
    animateStrands: false,
    enableOilGlint: false,
    enablePostShader: false,
    steamSprites: 6,
  },
] as const;

export function getActiveParticleCap(
  quality: MomoQualityTier,
  stepDownLevel: MomoStepDownLevel = 0
): number {
  const base = quality === 'high' ? MOMO_PARTICLE_CAPS.high : MOMO_PARTICLE_CAPS.low;
  const spec = MOMO_STEP_DOWN_LADDER[Math.max(0, Math.min(4, stepDownLevel))];
  return Math.round(base * spec.particleScale);
}

export function getShotAtTime(tSec: number): MomoShotSpec {
  const clamped = Math.max(0, Math.min(MOMO_INTRO_DURATION_SEC, tSec));
  for (let i = 0; i < MOMO_SHOTS.length; i++) {
    const s = MOMO_SHOTS[i];
    if (clamped < s.endSec || i === MOMO_SHOTS.length - 1) return s;
  }
  return MOMO_SHOTS[MOMO_SHOTS.length - 1];
}

export function isMomoCascadeEnabledForItem(itemId: string): boolean {
  return itemId === MOMO_CASCADE_TARGET_ITEM_ID;
}
