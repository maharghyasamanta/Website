/**
 * Pure zero-Three simulation & physics engine for the "Midnight Café" Holo Skin (Skin 2):
 * - CafeTimeline: 4 s multi-beat intro (0-1s parting bean bed over warm bokeh glass,
 *   1-2.5s slow-mo backlit bean shower + billowing espresso crema smoke + glass rain,
 *   2.5-4s upward bean sweep + radial hand-wipe), one-shot neon flicker-on, live twin
 *   espresso pour intensity, 20 s idle closing outro (neon cup fades LAST, "Stay a little longer."),
 *   and wake on any input.
 * - CafeIntroChoreoSimulation: fixed-step deterministic bean bed radial parting, slow-mo
 *   tumble shower, golden roast dust, billowing crema plumes, and upward clear sweep.
 * - GlassRainSimulation: pooled drops on glass that cling until heavy enough,
 *   slide under real gravity (9.81 m/s^2), leave cleared trails, and merge with
 *   exact volume conservation (r_new = cbrt(r1^3 + r2^3)).
 * - FogWipeGrid: condensation opacity field wiped by the intro circle and passive user drags.
 * - CafeHeroSimulation: twin espresso pour flow phase, periodic stray bean drops with
 *   gravity + counter bounce + can clearance, buoyant curling steam, cold can drops, and fizz.
 */

import { CAFE_PHYSICS, CAFE_TIMING } from './config';

export type CafePhase =
  | 'idle'
  | 'intro_fog'
  | 'intro_rain'
  | 'intro_wipe'
  | 'hero'
  | 'outro'
  | 'closed'
  | 'waking';

export interface CafeTimelineState {
  phase: CafePhase;
  overlayActive: boolean;
  seqTimeSec: number;
  /** 0..1 progress of intro radial hand-wipe & bean bed parting from can outward. */
  wipeProgress: number;
  /** 0..1 residual fog opacity during hero / edge vignette (higher during intro/outro). */
  fogStrength: number;
  /** 0..1 city bokeh visibility behind the fogged glass pane. */
  introBokehAlpha: number;
  /** 0..1 twin golden-crema espresso pour intensity (ramps during reveal, steady in hero, tapers in outro). */
  espressoPourIntensity: number;
  /** 0..1 billowing espresso crema smoke intensity during intro beat 2 -> 3. */
  smokeAlpha: number;
  /** Individual café lights (1 = on, 0 = switched off during outro). */
  windowBokehLight: number;
  warmLampLight: number;
  coolRimLight: number;
  /** Neon coffee cup intensity (flickers on once, stays steady 1.0, fades LAST in outro). */
  neonCupLight: number;
  /** 0..1 fog creeping inward from edges during closing outro. */
  outroEdgeFog: number;
  /** 0..1 opacity of "Stay a little longer." message below the can. */
  stayTextAlpha: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
}

/** Deterministic Mulberry32 PRNG — zero jitter, repeatable physics. */
export function createCafeRng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Exact deterministic neon ballast flicker-on envelope (0 -> ~1.0 once, then steady 1.0). */
export function evaluateNeonFlickerOn(ageSec: number): number {
  if (ageSec <= 0) return 0;
  if (ageSec >= CAFE_TIMING.neonFlickerOnSec) return 1;
  const u = ageSec / CAFE_TIMING.neonFlickerOnSec;
  if (u < 0.14) return smoothstep(0.0, 0.14, u) * 0.85;
  if (u < 0.24) return 0.18;
  if (u < 0.38) return 0.92;
  if (u < 0.46) return 0.32;
  if (u < 0.62) return 0.96;
  if (u < 0.69) return 0.72;
  return 0.72 + smoothstep(0.69, 1.0, u) * 0.28;
}

export class CafeTimeline {
  private phase: CafePhase = 'idle';
  private seqTimeSec = 0;
  private heroAgeSec = 0;
  private idleSec = 0;
  private outroTimeSec = 0;
  private wakeTimeSec = 0;
  private reducedMotion: boolean;
  private activeApplyToken: number | null = null;
  private completedApplyToken: number | null = null;
  private neonHasFlickered = false;

  constructor(opts: { reducedMotion: boolean }) {
    this.reducedMotion = opts.reducedMotion;
  }

  getPhase(): CafePhase {
    return this.phase;
  }

  hasNeonStabilized(): boolean {
    return (
      this.neonHasFlickered ||
      (this.phase === 'hero' && this.heroAgeSec >= CAFE_TIMING.neonFlickerOnSec)
    );
  }

  isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  setReducedMotion(reduce: boolean): void {
    this.reducedMotion = reduce;
    if (reduce && this.isIntroPhase()) {
      this.phase = 'hero';
      this.seqTimeSec = CAFE_TIMING.introEndSec;
      this.neonHasFlickered = true;
      this.completedApplyToken = this.activeApplyToken;
    }
  }

  private isIntroPhase(): boolean {
    return (
      this.phase === 'intro_fog' ||
      this.phase === 'intro_rain' ||
      this.phase === 'intro_wipe'
    );
  }

  activate(applyToken: number): boolean {
    this.activeApplyToken = applyToken;
    this.idleSec = 0;
    this.outroTimeSec = 0;
    this.wakeTimeSec = 0;

    if (this.reducedMotion) {
      this.phase = 'hero';
      this.seqTimeSec = CAFE_TIMING.introEndSec;
      this.heroAgeSec = CAFE_TIMING.neonFlickerOnSec + 1;
      this.neonHasFlickered = true;
      this.completedApplyToken = applyToken;
      return false;
    }

    if (this.completedApplyToken === applyToken) {
      this.phase = 'hero';
      this.seqTimeSec = CAFE_TIMING.introEndSec;
      return false;
    }

    this.phase = 'intro_fog';
    this.seqTimeSec = 0;
    this.heroAgeSec = 0;
    this.neonHasFlickered = false;
    return true;
  }

  stopAndClear(resetCompletion: boolean = false): void {
    this.phase = 'idle';
    this.seqTimeSec = 0;
    this.heroAgeSec = 0;
    this.idleSec = 0;
    this.outroTimeSec = 0;
    this.wakeTimeSec = 0;
    this.neonHasFlickered = false;
    if (resetCompletion) {
      this.completedApplyToken = null;
      this.activeApplyToken = null;
    }
  }

  skipIntro(): boolean {
    if (!this.isIntroPhase()) return false;
    this.phase = 'hero';
    this.seqTimeSec = CAFE_TIMING.introEndSec;
    this.idleSec = 0;
    this.heroAgeSec = 0;
    this.completedApplyToken = this.activeApplyToken;
    return true;
  }

  /** Any user input resets idle timer, optionally skips intro, or wakes closing café. */
  recordInput(allowSkipIntro: boolean = false): { skipped: boolean; woke: boolean } {
    this.idleSec = 0;
    if (this.phase === 'idle') return { skipped: false, woke: false };
    if (allowSkipIntro && this.isIntroPhase()) {
      return { skipped: this.skipIntro(), woke: false };
    }
    if (this.phase === 'outro' || this.phase === 'closed') {
      this.phase = 'waking';
      this.wakeTimeSec = 0;
      return { skipped: false, woke: true };
    }
    return { skipped: false, woke: false };
  }

  step(dtSec: number): void {
    if (this.phase === 'idle') return;
    const dt = clamp(dtSec, 0, 0.1);

    if (this.reducedMotion) {
      this.phase = 'hero';
      this.neonHasFlickered = true;
      return;
    }

    if (this.isIntroPhase()) {
      this.seqTimeSec += dt;
      if (this.seqTimeSec < CAFE_TIMING.introFogEndSec) {
        this.phase = 'intro_fog';
      } else if (this.seqTimeSec < CAFE_TIMING.introRainEndSec) {
        this.phase = 'intro_rain';
      } else if (this.seqTimeSec < CAFE_TIMING.introEndSec) {
        this.phase = 'intro_wipe';
      } else {
        this.phase = 'hero';
        this.idleSec = 0;
        this.heroAgeSec = 0;
        this.completedApplyToken = this.activeApplyToken;
      }
      return;
    }

    if (this.phase === 'hero') {
      this.heroAgeSec += dt;
      if (this.heroAgeSec >= CAFE_TIMING.neonFlickerOnSec) {
        this.neonHasFlickered = true;
      }
      this.idleSec += dt;
      if (this.idleSec >= CAFE_TIMING.idleBeforeOutroSec - 1e-6) {
        this.phase = 'outro';
        this.outroTimeSec = 0;
      }
      return;
    }

    if (this.phase === 'outro') {
      this.outroTimeSec += dt;
      if (this.outroTimeSec >= CAFE_TIMING.outroDurationSec - 1e-6) {
        this.phase = 'closed';
      }
      return;
    }

    if (this.phase === 'waking') {
      this.wakeTimeSec += dt;
      if (this.wakeTimeSec >= CAFE_TIMING.wakeRestoreSec - 1e-6) {
        this.phase = 'hero';
        this.idleSec = 0;
      }
    }
  }

  getState(): CafeTimelineState {
    const overlayActive =
      this.phase === 'intro_fog' ||
      this.phase === 'intro_rain' ||
      this.phase === 'intro_wipe' ||
      this.phase === 'hero' ||
      this.phase === 'outro' ||
      this.phase === 'closed' ||
      this.phase === 'waking';

    let wipeProgress = 1;
    let fogStrength = 0.08;
    let introBokehAlpha = 0;
    let smokeAlpha = 0;
    let espressoPourIntensity = 1;

    if (this.phase === 'intro_fog') {
      wipeProgress = 0;
      fogStrength = 0.86;
      introBokehAlpha = smoothstep(0, 0.55, this.seqTimeSec) * 0.92;
      espressoPourIntensity = 0;
    } else if (this.phase === 'intro_rain') {
      wipeProgress = 0;
      fogStrength = 0.92;
      introBokehAlpha = 0.92;
      const u = clamp01(
        (this.seqTimeSec - CAFE_TIMING.introFogEndSec) /
          (CAFE_TIMING.introRainEndSec - CAFE_TIMING.introFogEndSec)
      );
      smokeAlpha = Math.sin(u * Math.PI) * 0.92;
      espressoPourIntensity = smoothstep(0.65, 1.0, u) * 0.35;
    } else if (this.phase === 'intro_wipe') {
      const p = clamp01(
        (this.seqTimeSec - CAFE_TIMING.introRainEndSec) /
          (CAFE_TIMING.introEndSec - CAFE_TIMING.introRainEndSec)
      );
      wipeProgress = smoothstep(0, 1, p);
      fogStrength = 0.92 - wipeProgress * 0.84;
      introBokehAlpha = 0.9 * (1 - wipeProgress);
      smokeAlpha = (1 - smoothstep(0.0, 0.55, p)) * 0.45;
      espressoPourIntensity = 0.35 + smoothstep(0.15, 0.85, p) * 0.65;
    } else if (this.phase === 'idle') {
      wipeProgress = 1;
      fogStrength = 0;
      introBokehAlpha = 0;
      espressoPourIntensity = 0;
    }

    // Neon cup flickers on ONCE as the café reveals, then stays strictly steady (1.0)
    let neonCup = this.neonHasFlickered
      ? 1
      : this.phase === 'hero'
      ? evaluateNeonFlickerOn(this.heroAgeSec)
      : this.phase === 'intro_wipe'
      ? smoothstep(0.45, 1.0, wipeProgress) * 0.55
      : 0;

    let windowBokehLight = 1;
    let warmLampLight = 1;
    let coolRimLight = 1;
    let outroEdgeFog = 0;
    let stayTextAlpha = 0;

    if (this.phase === 'outro') {
      const p = clamp01(this.outroTimeSec / CAFE_TIMING.outroDurationSec);
      // Café closes sequentially: window bokeh -> warm lamp -> cool rim -> NEON CUP LAST!
      windowBokehLight = 1 - smoothstep(0.05, 0.38, p);
      warmLampLight = 1 - smoothstep(0.24, 0.58, p);
      coolRimLight = 1 - smoothstep(0.42, 0.74, p);
      neonCup = 1 - smoothstep(0.68, 0.96, p);
      espressoPourIntensity = 1 - smoothstep(0.08, 0.46, p);
      outroEdgeFog = smoothstep(0.18, 0.92, p);
      stayTextAlpha = smoothstep(0.55, 0.96, p);
      fogStrength = Math.max(fogStrength, outroEdgeFog * 0.88);
    } else if (this.phase === 'closed') {
      windowBokehLight = 0.08;
      warmLampLight = 0.14;
      coolRimLight = 0.10;
      neonCup = 0.04;
      espressoPourIntensity = 0;
      outroEdgeFog = 0.92;
      stayTextAlpha = 1;
      fogStrength = 0.88;
    } else if (this.phase === 'waking') {
      const w = smoothstep(0, CAFE_TIMING.wakeRestoreSec, this.wakeTimeSec);
      windowBokehLight = 0.08 + 0.92 * w;
      warmLampLight = 0.14 + 0.86 * w;
      coolRimLight = 0.10 + 0.90 * w;
      neonCup = 0.04 + 0.96 * w;
      espressoPourIntensity = smoothstep(0.15, 0.9, w);
      outroEdgeFog = 0.92 * (1 - w);
      stayTextAlpha = 1 - smoothstep(0, 0.45, w);
      fogStrength = 0.08 + outroEdgeFog * 0.8;
    }

    return {
      phase: this.phase,
      overlayActive,
      seqTimeSec: this.seqTimeSec,
      wipeProgress,
      fogStrength,
      introBokehAlpha,
      espressoPourIntensity,
      smokeAlpha,
      windowBokehLight,
      warmLampLight,
      coolRimLight,
      neonCupLight: neonCup,
      outroEdgeFog,
      stayTextAlpha,
    };
  }
}

export interface IntroChoreoBean {
  /** Base burial coordinates (0..1) */
  bedX: number;
  bedY: number;
  /** Current animated screen coordinates (0..1) */
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  angVel: number;
  scale: number;
  variant: number; // 0..7
  layer: number; // 0 far, 1 mid, 2 near
  alpha: number;
  delay: number;
}

export interface IntroSmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radiusNorm: number;
  alpha: number;
  phase: number;
  warmth: number;
}

export interface IntroDustSpeck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radiusPx: number;
  alpha: number;
  phase: number;
}

/**
 * Pure video-referenced 4.0 s multi-beat choreography over the fogged café pane:
 * - 0.0-1.0s: Lush coffee bean bed buries/frames center, then parts radially outward from can!
 * - 1.0-2.5s: Slow-motion backlit falling coffee bean cascade + golden roast dust + billowing crema smoke.
 * - 2.5-4.0s: Crisp upward rush of beans sweeps past camera into clean hero café reveal.
 */
export class CafeIntroChoreoSimulation {
  readonly beans: IntroChoreoBean[];
  readonly smoke: IntroSmokePuff[];
  readonly dust: IntroDustSpeck[];
  private lastPhase: CafePhase = 'idle';

  constructor(
    beanCount: number = CAFE_PHYSICS.desktopIntroBeans,
    smokeCount: number = CAFE_PHYSICS.desktopSmokePuffs,
    seed: number = 2714
  ) {
    const rng = createCafeRng(seed);
    const cols = Math.max(4, Math.ceil(Math.sqrt(beanCount * 1.65)));
    const rows = Math.max(3, Math.ceil(beanCount / cols));

    this.beans = Array.from({ length: beanCount }, (_, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const bx = clamp((col + 0.15 + rng() * 0.7) / cols, 0.02, 0.98);
      const by = clamp((row + 0.15 + rng() * 0.7) / rows, 0.02, 0.98);
      return {
        bedX: bx,
        bedY: by,
        x: bx,
        y: by,
        vx: (rng() - 0.5) * 0.18,
        vy: 0.18 + rng() * 0.24,
        rot: rng() * Math.PI * 2,
        angVel: (rng() - 0.5) * 4.2,
        scale: 0.76 + rng() * 0.56,
        variant: i % 8,
        layer: i % 3,
        alpha: 1,
        delay: rng() * 0.35,
      };
    });

    this.smoke = Array.from({ length: smokeCount }, (_, i) => ({
      x: 0.06 + (i % 4) * 0.12 + rng() * 0.14,
      y: 0.14 + Math.floor(i / 4) * 0.14 + rng() * 0.12,
      vx: 0.06 + rng() * 0.08,
      vy: -0.04 - rng() * 0.06,
      radiusNorm: 0.11 + rng() * 0.13,
      alpha: 0.42 + rng() * 0.36,
      phase: rng() * Math.PI * 2,
      warmth: rng(),
    }));

    this.dust = Array.from({ length: CAFE_PHYSICS.dustSpeckCount }, (_, i) => ({
      x: rng(),
      y: rng(),
      vx: (rng() - 0.5) * 0.05,
      vy: 0.04 + rng() * 0.11,
      radiusPx: 1.0 + (i % 3) * 0.85,
      alpha: 0.35 + rng() * 0.5,
      phase: rng() * Math.PI * 2,
    }));
  }

  evaluate(
    state: CafeTimelineState,
    anchorNx: number,
    anchorNy: number
  ): { beansVisible: boolean; smokeVisible: boolean; dustVisible: boolean } {
    if (
      state.phase !== 'intro_fog' &&
      state.phase !== 'intro_rain' &&
      state.phase !== 'intro_wipe'
    ) {
      this.lastPhase = state.phase;
      return { beansVisible: false, smokeVisible: false, dustVisible: false };
    }

    const t = state.seqTimeSec;

    if (state.phase === 'intro_fog') {
      // Beat 1 (0.0 - 1.0s): Overhead bean burial parted radially outward from can!
      const u = clamp01(t / CAFE_TIMING.introFogEndSec);
      const waveRadius = smoothstep(0.14, 0.98, u) * 0.88;
      for (let i = 0; i < this.beans.length; i++) {
        const b = this.beans[i];
        const dx = b.bedX - anchorNx;
        const dy = b.bedY - anchorNy;
        const dist = Math.max(0.015, Math.hypot(dx, dy));
        const nx = dx / dist;
        const ny = dy / dist;
        const pushT = clamp01((waveRadius - dist * 0.65) / 0.38);
        const easedPush = smoothstep(0, 1, pushT);
        const travel = easedPush * (0.28 + (b.layer + 1) * 0.16);
        b.x = b.bedX + nx * travel;
        b.y = b.bedY + ny * travel;
        b.rot = i * 0.72 + easedPush * b.angVel * 0.7;
        b.alpha = (1 - smoothstep(0.75, 1.0, u) * 0.65) * clamp01(1 - (travel - 0.36) * 1.4);
      }
      this.lastPhase = state.phase;
      return { beansVisible: true, smokeVisible: false, dustVisible: false };
    }

    if (state.phase === 'intro_rain') {
      // Beat 2 (1.0 - 2.5s): Slow-mo backlit bean shower + billowing crema smoke + golden dust
      const u = clamp01(
        (t - CAFE_TIMING.introFogEndSec) /
          (CAFE_TIMING.introRainEndSec - CAFE_TIMING.introFogEndSec)
      );
      const showerFade = smoothstep(0.0, 0.18, u) * (1 - smoothstep(0.85, 1.0, u) * 0.3);
      for (let i = 0; i < this.beans.length; i++) {
        const b = this.beans[i];
        // Use only a curated airborne cascade (about half of pool for clean framing)
        if (i % 2 !== 0) {
          b.alpha = 0;
          continue;
        }
        const localU = Math.max(0, u * 1.18 - b.delay * 0.45);
        const fallSpeed = 0.34 + b.layer * 0.16;
        // Gravity + drag curve
        const fallY = -0.14 + (b.bedY * 0.55 + localU * fallSpeed + localU * localU * 0.18);
        b.x = b.bedX + Math.sin(localU * 4.0 + i) * 0.032 + b.vx * localU * 0.25;
        b.y = ((fallY % 1.35) + 1.35) % 1.35 - 0.16;
        b.rot = i * 0.9 + localU * b.angVel * 1.25;
        b.alpha = showerFade * (0.68 + b.layer * 0.14);
      }
      this.lastPhase = state.phase;
      return {
        beansVisible: true,
        smokeVisible: state.smokeAlpha > 0.02,
        dustVisible: true,
      };
    }

    // Beat 3 (2.5 - 4.0s): Crisp upward rush of beans clears past top edge as fog wipes open
    const u = clamp01(
      (t - CAFE_TIMING.introRainEndSec) /
        (CAFE_TIMING.introEndSec - CAFE_TIMING.introRainEndSec)
    );
    const sweepFade = 1 - smoothstep(0.62, 0.96, u);
    for (let i = 0; i < this.beans.length; i++) {
      const b = this.beans[i];
      if (i % 3 === 2) {
        b.alpha = 0;
        continue;
      }
      const speed = 1.05 + b.layer * 0.42;
      const startY = 0.72 + b.bedY * 0.55;
      b.x = b.bedX + (b.bedX - anchorNx) * u * 0.22;
      b.y = startY - u * speed - u * u * 0.55;
      b.rot = i * 1.1 + u * b.angVel * 2.1;
      b.alpha = b.y > -0.18 && b.y < 1.15 ? sweepFade * (0.72 + b.layer * 0.12) : 0;
    }
    this.lastPhase = state.phase;
    return {
      beansVisible: sweepFade > 0.02,
      smokeVisible: state.smokeAlpha > 0.02,
      dustVisible: sweepFade > 0.05,
    };
  }
}

/** Low-resolution condensation opacity mask wiped by intro circle, rain trails, and user drag. */
export class FogWipeGrid {
  readonly width: number;
  readonly height: number;
  readonly data: Float32Array;
  private readonly regrowPerSec: number;

  constructor(
    width: number = CAFE_PHYSICS.fogGridW,
    height: number = CAFE_PHYSICS.fogGridH,
    regrowPerSec: number = CAFE_PHYSICS.fogRegrowPerSec
  ) {
    this.width = width;
    this.height = height;
    this.regrowPerSec = regrowPerSec;
    this.data = new Float32Array(width * height);
    this.fill(1);
  }

  fill(value: number): void {
    const v = clamp01(value);
    for (let i = 0; i < this.data.length; i++) this.data[i] = v;
  }

  sample(nx: number, ny: number): number {
    const x = clamp(Math.round(nx * (this.width - 1)), 0, this.width - 1);
    const y = clamp(Math.round(ny * (this.height - 1)), 0, this.height - 1);
    return this.data[y * this.width + x];
  }

  /** Wipes a soft circular stroke centered at normalized [0..1] glass coords. */
  wipeCircle(nx: number, ny: number, radiusNorm: number, strength: number = 1): void {
    const rx = Math.max(1, Math.ceil(radiusNorm * this.width));
    const aspect = this.width / Math.max(1, this.height);
    const ry = Math.max(1, Math.ceil(radiusNorm * aspect * this.height));
    const cx = nx * (this.width - 1);
    const cy = ny * (this.height - 1);

    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + ry));
    const r2 = Math.max(1e-5, radiusNorm * radiusNorm);

    for (let y = y0; y <= y1; y++) {
      const dy = (y / (this.height - 1) - ny) / aspect;
      for (let x = x0; x <= x1; x++) {
        const dx = x / (this.width - 1) - nx;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r2) continue;
        const falloff = 1 - smoothstep(0.18, 1.0, Math.sqrt(d2 / r2));
        const idx = y * this.width + x;
        this.data[idx] = Math.max(0, this.data[idx] - falloff * strength);
      }
    }
  }

  /** Step condensation regrowth back toward natural hero edge mist or outro closing fog. */
  stepRegrow(dtSec: number, edgeFog: number, inIntro: boolean): void {
    if (inIntro || dtSec <= 0) return;
    const rate = this.regrowPerSec * dtSec;
    const cx = 0.5;
    const cy = 0.48;
    const wDen = Math.max(1, this.width - 1);
    const hDen = Math.max(1, this.height - 1);
    for (let y = 0; y < this.height; y++) {
      const ny = y / hDen;
      const dy = ny - cy;
      for (let x = 0; x < this.width; x++) {
        const nx = x / wDen;
        const dx = (nx - cx) * 1.15;
        const r = Math.hypot(dx, dy);
        // Hero target: clear center for text/can readability, light mist near outer corners
        const heroTarget = smoothstep(0.46, 0.92, r) * 0.28;
        // Outro target: thick fog closing inward from edges
        const outroTarget = smoothstep(Math.max(0.05, 0.85 - edgeFog * 0.72), 1.0, r) * 0.94 + edgeFog * 0.35;
        const target = clamp01(Math.max(heroTarget, outroTarget * edgeFog));
        const idx = y * this.width + x;
        const cur = this.data[idx];
        if (cur < target) {
          this.data[idx] = Math.min(target, cur + rate);
        } else if (edgeFog < 0.05) {
          // Gently relax any leftover wipe fog back down to subtle corner mist
          this.data[idx] = Math.max(target, cur - rate * 0.35);
        }
      }
    }
  }
}

export interface GlassDrop {
  active: boolean;
  /** Normalized pane coords [0..1], y=0 top, y=1 bottom. */
  x: number;
  y: number;
  /** Spherical-cap radius in meters (drives mass & exact volume-conserving merges). */
  radiusM: number;
  /** Vertical velocity in normalized pane-heights per second. */
  vy: number;
  /** Lateral micro-meander phase from glass surface defects (deterministic). */
  phase: number;
  sliding: boolean;
  lastTrailY: number;
}

export interface DropTrailSegment {
  active: boolean;
  x: number;
  yTop: number;
  yBot: number;
  widthNorm: number;
  alpha: number;
}

export const WATER_DENSITY_KG_M3 = 1000;
export const CAFE_FRESNEL_F0 = 0.02;

/** Exact spherical-cap volume (hemisphere proportional to r^3). */
export function dropVolumeM3(radiusM: number): number {
  return ((2 * Math.PI) / 3) * radiusM * radiusM * radiusM;
}

/** Exact gravitational weight (N) of a hemispherical water drop: proportional to r^3. */
export function computeDropWeightN(radiusM: number): number {
  const r = Math.max(0, radiusM);
  return WATER_DENSITY_KG_M3 * CAFE_PHYSICS.gravityMs2 * dropVolumeM3(r);
}

/**
 * Contact-line capillary holding force (N): proportional to r.
 * Calibrated at dropStickRadiusM so weight == holding force at critical radius.
 */
export function computeDropHoldingForceN(radiusM: number): number {
  const r = Math.max(0, radiusM);
  const rCrit = CAFE_PHYSICS.dropStickRadiusM;
  const kCap = computeDropWeightN(rCrit) / Math.max(1e-9, rCrit);
  return kCap * r;
}

/** Schlick Fresnel reflectance F = F0 + (1 - F0)(1 - cos theta)^5 with glass F0 = 0.02. */
export function computeGlassFresnel(
  cosTheta: number,
  f0: number = CAFE_FRESNEL_F0
): number {
  const c = clamp01(cosTheta);
  const m = 1 - c;
  const m2 = m * m;
  return f0 + (1 - f0) * (m2 * m2 * m);
}

/** Exact volume-conserving merge radius: r_new = cbrt(r1^3 + r2^3). */
export function mergeDropRadii(r1M: number, r2M: number): number {
  return Math.cbrt(r1M * r1M * r1M + r2M * r2M * r2M);
}

/**
 * Pooled height-map buffer storing spherical-cap drop domes + wet trails,
 * with central finite-difference normals for background UV refraction (uv + normal.xy * strength).
 */
export class RainHeightMap {
  readonly width: number;
  readonly height: number;
  readonly heights: Float32Array;
  readonly bytes: Uint8Array;

  constructor(width: number = 128, height: number = 72) {
    this.width = width;
    this.height = height;
    this.heights = new Float32Array(width * height);
    this.bytes = new Uint8Array(width * height);
  }

  clear(): void {
    this.heights.fill(0);
    this.bytes.fill(0);
  }

  stampFromSim(sim: GlassRainSimulation, paneHeightM: number = CAFE_PHYSICS.paneHeightM): void {
    const h = this.heights;
    const w = this.width;
    const hh = this.height;
    h.fill(0);

    const aspect = w / Math.max(1, hh);

    // 1. Write subtle wet trails left behind by sliding drops
    for (let i = 0; i < sim.trails.length; i++) {
      const tr = sim.trails[i];
      if (!tr.active || tr.alpha <= 0.02) continue;
      const cx = tr.x * (w - 1);
      const y0 = Math.max(0, Math.floor(Math.min(tr.yTop, tr.yBot) * (hh - 1)));
      const y1 = Math.min(hh - 1, Math.ceil(Math.max(tr.yTop, tr.yBot) * (hh - 1)));
      const rx = Math.max(0.9, tr.widthNorm * w * 0.42);
      const x0 = Math.max(0, Math.floor(cx - rx));
      const x1 = Math.min(w - 1, Math.ceil(cx + rx));
      const trailPeak = 0.24 * clamp01(tr.alpha);
      for (let py = y0; py <= y1; py++) {
        const rowOff = py * w;
        for (let px = x0; px <= x1; px++) {
          const dx = Math.abs(px - cx) / rx;
          if (dx >= 1) continue;
          const profile = (1 - dx * dx) * trailPeak;
          if (profile > h[rowOff + px]) h[rowOff + px] = profile;
        }
      }
    }

    // 2. Write spherical-cap drop domes (weight scales curvature slightly)
    for (let i = 0; i < sim.drops.length; i++) {
      const d = sim.drops[i];
      if (!d.active) continue;
      const rNormY = clamp(d.radiusM / paneHeightM, 0.004, 0.055);
      const stretchY = d.sliding ? 1.38 : 1.05;
      const ryPx = Math.max(1.3, rNormY * hh * stretchY * 1.35);
      const rxPx = Math.max(1.3, (rNormY / aspect) * w * 1.35);
      const cx = d.x * (w - 1);
      const cy = d.y * (hh - 1);
      const x0 = Math.max(0, Math.floor(cx - rxPx));
      const x1 = Math.min(w - 1, Math.ceil(cx + rxPx));
      const y0 = Math.max(0, Math.floor(cy - ryPx));
      const y1 = Math.min(hh - 1, Math.ceil(cy + ryPx));
      const domePeak = clamp(0.45 + (d.radiusM / 0.005) * 0.55, 0.4, 1.0);

      for (let py = y0; py <= y1; py++) {
        const ny = (py - cy) / ryPx;
        const rowOff = py * w;
        for (let px = x0; px <= x1; px++) {
          const nx = (px - cx) / rxPx;
          const r2 = nx * nx + ny * ny;
          if (r2 >= 1) continue;
          const dome = Math.sqrt(1 - r2) * domePeak;
          if (dome > h[rowOff + px]) h[rowOff + px] = dome;
        }
      }
    }

    const bytes = this.bytes;
    for (let i = 0; i < h.length; i++) {
      bytes[i] = Math.max(0, Math.min(255, Math.round(h[i] * 255)));
    }
  }

  sampleHeight(nx: number, ny: number): number {
    const x = clamp(Math.round(nx * (this.width - 1)), 0, this.width - 1);
    const y = clamp(Math.round(ny * (this.height - 1)), 0, this.height - 1);
    return this.heights[y * this.width + x];
  }

  /** Central finite-difference surface normal for refraction (uv + normal.xy * strength). */
  sampleNormal(
    nx: number,
    ny: number,
    slopeScale: number = 4.0
  ): { nx: number; ny: number; nz: number } {
    const ix = clamp(Math.round(nx * (this.width - 1)), 1, Math.max(1, this.width - 2));
    const iy = clamp(Math.round(ny * (this.height - 1)), 1, Math.max(1, this.height - 2));
    const hL = this.heights[iy * this.width + (ix - 1)];
    const hR = this.heights[iy * this.width + (ix + 1)];
    const hU = this.heights[(iy - 1) * this.width + ix];
    const hD = this.heights[(iy + 1) * this.width + ix];
    const gx = (hL - hR) * slopeScale;
    const gy = (hU - hD) * slopeScale;
    const invLen = 1 / Math.hypot(gx, gy, 1);
    return { nx: gx * invLen, ny: gy * invLen, nz: invLen };
  }
}

/** Pooled raindrop simulation on vertical glass with stick-then-slide & volume-conserving merge. */
export class GlassRainSimulation {
  readonly drops: GlassDrop[];
  readonly trails: DropTrailSegment[];
  private readonly rng: () => number;
  private accumSec = 0;
  private spawnTimer = 0;
  private trailCursor = 0;
  private activeDropCount = 0;
  private activeTrailCount = 0;

  constructor(
    maxDrops: number = CAFE_PHYSICS.desktopMaxDrops,
    maxTrails: number = CAFE_PHYSICS.desktopMaxTrails,
    seed: number = 4409
  ) {
    this.rng = createCafeRng(seed);
    this.drops = Array.from({ length: maxDrops }, () => ({
      active: false,
      x: 0,
      y: 0,
      radiusM: 0,
      vy: 0,
      phase: 0,
      sliding: false,
      lastTrailY: 0,
    }));
    this.trails = Array.from({ length: maxTrails }, () => ({
      active: false,
      x: 0,
      yTop: 0,
      yBot: 0,
      widthNorm: 0,
      alpha: 0,
    }));
  }

  getActiveDropCount(): number {
    return this.activeDropCount;
  }

  clear(): void {
    for (let i = 0; i < this.drops.length; i++) this.drops[i].active = false;
    for (let i = 0; i < this.trails.length; i++) this.trails[i].active = false;
    this.activeDropCount = 0;
    this.activeTrailCount = 0;
    this.accumSec = 0;
    this.spawnTimer = 0;
  }

  spawnDrop(x: number, y: number, radiusM: number): GlassDrop | null {
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      if (!d.active) {
        d.active = true;
        d.x = clamp(x, 0.01, 0.99);
        d.y = clamp(y, 0.0, 0.98);
        d.radiusM = radiusM;
        d.vy = 0;
        d.phase = this.rng() * Math.PI * 2;
        d.sliding = computeDropWeightN(radiusM) > computeDropHoldingForceN(radiusM);
        d.lastTrailY = d.y;
        this.activeDropCount++;
        return d;
      }
    }
    return null;
  }

  private pushTrail(x: number, yTop: number, yBot: number, radiusM: number): void {
    const seg = this.trails[this.trailCursor];
    this.trailCursor = (this.trailCursor + 1) % this.trails.length;
    if (!seg.active) this.activeTrailCount++;
    seg.active = true;
    seg.x = x;
    seg.yTop = yTop;
    seg.yBot = yBot;
    seg.widthNorm = Math.max(0.0025, radiusM * 2.2);
    seg.alpha = 0.92;
  }

  step(dtSec: number, spawnRatePerSec: number, fogGrid?: FogWipeGrid): void {
    this.accumSec += clamp(dtSec, 0, 0.1);
    const fixedDt = CAFE_PHYSICS.fixedDt;
    let steps = 0;
    while (this.accumSec >= fixedDt && steps < CAFE_PHYSICS.maxStepsPerFrame) {
      this.accumSec -= fixedDt;
      this.stepFixed(fixedDt, spawnRatePerSec, fogGrid);
      steps++;
    }
  }

  private stepFixed(dt: number, spawnRatePerSec: number, fogGrid?: FogWipeGrid): void {
    // 1. Deterministic rain impingement spawning
    if (spawnRatePerSec > 0) {
      this.spawnTimer += dt * spawnRatePerSec;
      while (this.spawnTimer >= 1) {
        this.spawnTimer -= 1;
        const r = 0.0014 + Math.pow(this.rng(), 1.55) * 0.0021;
        this.spawnDrop(0.03 + this.rng() * 0.94, 0.02 + this.rng() * 0.78, r);
      }
    }

    // 2. Fade old wet trails slowly
    for (let i = 0; i < this.trails.length; i++) {
      const t = this.trails[i];
      if (!t.active) continue;
      t.alpha -= dt * 0.12;
      if (t.alpha <= 0.01) {
        t.active = false;
        this.activeTrailCount = Math.max(0, this.activeTrailCount - 1);
      }
    }

    // 3. Exact r^3 weight vs r capillary holding force stick-then-slide physics
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      if (!d.active) continue;

      const weightN = computeDropWeightN(d.radiusM);
      const holdN = computeDropHoldingForceN(d.radiusM);

      if (!d.sliding) {
        // Slowly collect micro-mist until weight (~r^3) exceeds capillary holding force (~r)
        d.radiusM += dt * 0.00018;
        if (computeDropWeightN(d.radiusM) > computeDropHoldingForceN(d.radiusM)) {
          d.sliding = true;
          d.lastTrailY = d.y;
        }
      } else {
        const massKg = Math.max(1e-8, WATER_DENSITY_KG_M3 * dropVolumeM3(d.radiusM));
        const netForceN = Math.max(0.02 * weightN, weightN - holdN);
        const accelNorm = (netForceN / massKg) / CAFE_PHYSICS.paneHeightM;
        d.vy += (accelNorm * 0.018 - d.vy * CAFE_PHYSICS.dropViscousDrag) * dt;
        d.vy = Math.max(0.025, Math.min(0.68, d.vy));

        const prevY = d.y;
        d.y += d.vy * dt;
        // Subtle deterministic capillary wobble (no random jitter)
        d.x = clamp(d.x + Math.sin(d.y * 28 + d.phase) * 0.0007, 0.01, 0.99);

        if (d.y - d.lastTrailY > 0.010) {
          this.pushTrail(d.x, d.lastTrailY, d.y, d.radiusM);
          d.lastTrailY = d.y;
        }
        if (fogGrid && d.y > prevY) {
          const wipeR = Math.max(0.022, (d.radiusM / CAFE_PHYSICS.paneHeightM) * 2.4);
          fogGrid.wipeCircle(d.x, d.y, wipeR, 0.78);
        }
        if (d.y > 1.04) {
          d.active = false;
          this.activeDropCount = Math.max(0, this.activeDropCount - 1);
        }
      }
    }

    // 4. Exact volume-conserving pairwise merge when drops collide: r = cbrt(r1^3 + r2^3)
    const n = this.drops.length;
    for (let i = 0; i < n; i++) {
      const a = this.drops[i];
      if (!a.active) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.drops[j];
        if (!b.active) continue;
        const mergeDist = ((a.radiusM + b.radiusM) / CAFE_PHYSICS.paneHeightM) * 2.2;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        if (dx * dx + dy * dy < mergeDist * mergeDist) {
          const vA = dropVolumeM3(a.radiusM);
          const vB = dropVolumeM3(b.radiusM);
          const vTot = vA + vB;
          a.x = (a.x * vA + b.x * vB) / vTot;
          a.y = (a.y * vA + b.y * vB) / vTot;
          a.vy = (a.vy * vA + b.vy * vB) / vTot;
          a.radiusM = Math.min(0.0085, mergeDropRadii(a.radiusM, b.radiusM));
          a.sliding =
            a.sliding ||
            b.sliding ||
            computeDropWeightN(a.radiusM) > computeDropHoldingForceN(a.radiusM);
          a.lastTrailY = Math.min(a.lastTrailY, b.lastTrailY);
          b.active = false;
          this.activeDropCount = Math.max(0, this.activeDropCount - 1);
        }
      }
    }
  }
}

/** Smooth 2D curl noise for rising coffee steam (divergence-free, deterministic). */
function steamPotential(x: number, y: number, t: number): number {
  return (
    Math.sin(x * 11.5 + t * 0.85) * Math.cos(y * 8.2 - t * 0.65) +
    0.5 * Math.sin(x * 21.0 - t * 1.15 + y * 14.0)
  );
}

export function sampleSteamCurl(x: number, y: number, t: number): { vx: number; vy: number } {
  const e = 0.015;
  const dpdx = (steamPotential(x + e, y, t) - steamPotential(x - e, y, t)) / (2 * e);
  const dpdy = (steamPotential(x, y + e, t) - steamPotential(x, y - e, t)) / (2 * e);
  return { vx: dpdy * 0.006, vy: -dpdx * 0.004 };
}

export interface CafeSteamPuff {
  x: number;
  y: number;
  z: number;
  vy: number;
  age: number;
  life: number;
  temp: number; // 1 = hot at cup rim -> 0 = cooled & faded
  seed: number;
}

export interface CafeCanDrop {
  angle: number;
  yM: number;
  radiusM: number;
  vy: number;
  sliding: boolean;
}

export interface CafeFizzPearl {
  x: number;
  y: number;
  z: number;
  vy: number;
  life: number;
  maxLife: number;
  scale: number;
  phase: number;
}

export interface CafeDroppingBean {
  xM: number;
  yM: number;
  zM: number;
  vxM: number;
  vyM: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  angVel: number;
  scale: number;
  settledSec: number;
  cooldownSec: number;
  side: -1 | 1;
}

/** Fixed-step 3D hero physics: buoyant curling steam, cold can drops, rising fizz, espresso pour & dropping beans. */
export class CafeHeroSimulation {
  activeItemId: string;
  steam: CafeSteamPuff[] = [];
  droplets: CafeCanDrop[] = [];
  fizz: CafeFizzPearl[] = [];
  heroBeans: CafeDroppingBean[] = [];
  pourFlowPhase = 0;
  /** Conserved poured liquid state: drains reservoirLevel (1->0) as cupFillLevel fills (0->1). */
  cupFillLevel = 0.25;
  reservoirLevel = 0.75;
  private shotCycleSec = 0;
  private rng: () => number;
  private accumSec = 0;
  private timeSec = 0;

  constructor(initialItemId: string, seed: number = 8821) {
    this.activeItemId = initialItemId;
    this.rng = createCafeRng(seed);
    if (initialItemId === 'coffee') {
      this.initPools();
    }
  }

  private spawnDroppingBean(b: CafeDroppingBean, staggeredCooldown: number): void {
    // Keep away from both can center (|x| < 0.042 m) and espresso cup/saucer (~0.056..0.112 m right)
    const side: -1 | 1 = this.rng() < 0.62 ? -1 : 1;
    b.side = side;
    b.xM =
      side < 0
        ? -(0.044 + this.rng() * 0.044)
        : this.rng() < 0.45
        ? 0.042 + this.rng() * 0.011
        : 0.114 + this.rng() * 0.022;
    b.yM = 0.165 + this.rng() * 0.045;
    b.zM = 0.01 + (this.rng() - 0.5) * 0.032;
    b.vxM = side * (0.010 + this.rng() * 0.014);
    b.vyM = -0.04 - this.rng() * 0.06;
    b.rotX = this.rng() * Math.PI * 2;
    b.rotY = this.rng() * Math.PI * 2;
    b.rotZ = this.rng() * Math.PI * 2;
    b.angVel = (this.rng() - 0.5) * 6.5;
    b.scale = 0.122 + this.rng() * 0.022;
    b.settledSec = 0;
    b.cooldownSec = staggeredCooldown;
  }

  private initPools(): void {
    this.cupFillLevel = 0.25;
    this.reservoirLevel = 0.75;
    this.shotCycleSec = 0;

    this.steam = Array.from({ length: CAFE_PHYSICS.cupSteamCount }, (_, i) => ({
      x: (this.rng() - 0.5) * 0.025,
      y: (i / CAFE_PHYSICS.cupSteamCount) * 0.14,
      z: (this.rng() - 0.5) * 0.02,
      vy: 0.026 + this.rng() * 0.018,
      age: (i / CAFE_PHYSICS.cupSteamCount) * 3.8,
      life: 3.4 + this.rng() * 1.4,
      temp: 1 - i / CAFE_PHYSICS.cupSteamCount,
      seed: this.rng() * 100,
    }));

    this.droplets = Array.from({ length: CAFE_PHYSICS.canDropletCount }, () => ({
      angle: (this.rng() * 2 - 1) * Math.PI,
      yM: 0.015 + this.rng() * 0.105,
      radiusM: 0.001 + this.rng() * 0.0018,
      vy: 0,
      sliding: false,
    }));

    this.fizz = Array.from({ length: CAFE_PHYSICS.canFizzCount }, (_, i) => ({
      x: (this.rng() - 0.5) * 0.028,
      y: 0.132 + (i / CAFE_PHYSICS.canFizzCount) * 0.065,
      z: (this.rng() - 0.5) * 0.028,
      vy: 0.048 + this.rng() * 0.036,
      life: this.rng() * 1.5,
      maxLife: 1.2 + this.rng() * 0.9,
      scale: 0.55 + this.rng() * 0.9,
      phase: this.rng() * Math.PI * 2,
    }));

    this.heroBeans = Array.from({ length: CAFE_PHYSICS.heroDroppingBeanCount }, (_, i) => {
      const b: CafeDroppingBean = {
        xM: 0,
        yM: 0.2,
        zM: 0,
        vxM: 0,
        vyM: 0,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        angVel: 0,
        scale: 0.13,
        settledSec: 0,
        cooldownSec: 0,
        side: -1,
      };
      this.spawnDroppingBean(b, i * 0.85);
      return b;
    });
  }

  setActiveItem(itemId: string): void {
    if (this.activeItemId === itemId) return;
    this.activeItemId = itemId;
    if (itemId === 'coffee') {
      this.initPools();
    } else {
      this.steam = [];
      this.droplets = [];
      this.fizz = [];
      this.heroBeans = [];
    }
  }

  step(dtSec: number, reducedMotion: boolean): void {
    if (this.activeItemId !== 'coffee' || reducedMotion) return;
    this.accumSec += clamp(dtSec, 0, 0.1);
    const fixedDt = CAFE_PHYSICS.fixedDt;
    let steps = 0;
    while (this.accumSec >= fixedDt && steps < CAFE_PHYSICS.maxStepsPerFrame) {
      this.accumSec -= fixedDt;
      this.stepFixed(fixedDt);
      steps++;
    }
  }

  private stepFixed(dt: number): void {
    this.timeSec += dt;
    this.pourFlowPhase += dt * 1.85;

    // Poured liquid volume conservation: 0..6.5 s fills cup while draining portafilter reservoir,
    // 6.5..9.0 s holds full steaming shot, then resets for next fresh extraction cycle
    this.shotCycleSec = (this.shotCycleSec + dt) % 9.0;
    if (this.shotCycleSec < 6.5) {
      const fillFrac = clamp01(this.shotCycleSec / 6.5);
      this.cupFillLevel = 0.20 + fillFrac * 0.80;
    } else if (this.shotCycleSec < 8.4) {
      this.cupFillLevel = 1.0;
    } else {
      const resetBlend = clamp01((this.shotCycleSec - 8.4) / 0.6);
      this.cupFillLevel = 1.0 - resetBlend * 0.80;
    }
    this.reservoirLevel = clamp01(1.0 - this.cupFillLevel);

    // 1. Steam rises with buoyancy & gentle curl noise, cooling and fading
    for (let i = 0; i < this.steam.length; i++) {
      const s = this.steam[i];
      s.age += dt;
      s.temp = clamp01(1 - s.age / s.life);
      const curl = sampleSteamCurl(s.x * 8 + s.seed * 0.02, s.y * 6, this.timeSec);
      const buoyancy = 0.018 * s.temp;
      s.vy += (buoyancy - (s.vy - 0.02) * 1.8) * dt;
      s.x += curl.vx * dt * (1.2 - s.temp * 0.5);
      s.y += (s.vy + curl.vy * 0.3) * dt;
      s.z += Math.sin(this.timeSec * 0.7 + s.seed) * 0.004 * dt;

      if (s.age >= s.life || s.y > 0.16) {
        s.age = 0;
        s.temp = 1;
        s.x = (this.rng() - 0.5) * 0.018;
        s.y = 0;
        s.z = (this.rng() - 0.5) * 0.018;
        s.vy = 0.026 + this.rng() * 0.015;
      }
    }

    // 2. Cold droplets grow on the can, then slide down when heavy
    for (let i = 0; i < this.droplets.length; i++) {
      const d = this.droplets[i];
      if (!d.sliding) {
        d.radiusM += dt * 0.00011;
        if (d.radiusM >= 0.0029) {
          d.sliding = true;
        }
      } else {
        d.vy = Math.min(0.032, d.vy + 0.08 * dt);
        d.yM -= d.vy * dt;
        if (d.yM < 0.012) {
          d.yM = 0.105 + this.rng() * 0.015;
          d.radiusM = 0.0009 + this.rng() * 0.0008;
          d.vy = 0;
          d.sliding = false;
        }
      }
    }

    // 3. Fine sparkling fizz rising from the top of the can
    for (let i = 0; i < this.fizz.length; i++) {
      const f = this.fizz[i];
      f.life += dt;
      f.y += f.vy * dt;
      f.x += Math.sin(this.timeSec * 2.6 + f.phase) * 0.006 * dt;
      if (f.life >= f.maxLife || f.y > 0.188) {
        f.life = 0;
        f.x = (this.rng() - 0.5) * 0.026;
        f.y = 0.132;
        f.z = (this.rng() - 0.5) * 0.026;
      }
    }

    // 4. Roasted beans falling onto counter bed beside the can (true SI 9.81 m/s^2 gravity + quadratic drag + damped bounce)
    const floorYM = 0.005;
    const beanMassKg = 0.00014;
    const dragFactor = 0.5 * 1.225 * 0.85 * 0.000045; // 0.5 * rho * cd * area
    for (let i = 0; i < this.heroBeans.length; i++) {
      const b = this.heroBeans[i];
      if (b.cooldownSec > 0) {
        b.cooldownSec -= dt;
        continue;
      }
      if (b.yM > floorYM || Math.abs(b.vyM) > 0.015) {
        const spd = Math.hypot(b.vxM, b.vyM);
        const qDrag = (dragFactor * spd) / beanMassKg;
        b.vxM += (-qDrag * b.vxM) * dt;
        b.vyM += (-CAFE_PHYSICS.gravityMs2 - qDrag * b.vyM) * dt;
        b.xM += b.vxM * dt;
        b.yM += b.vyM * dt;
        b.rotX += b.angVel * dt;
        b.rotZ += b.angVel * 0.65 * dt;

        // Solid collision clearance around can (|x| >= 0.041 m) AND cup/saucer (~0.056..0.110 m)
        const minCanClearM = 0.041;
        if (Math.abs(b.xM) < minCanClearM) {
          const s = b.xM >= 0 ? 1 : -1;
          b.xM = s * minCanClearM;
          b.vxM = s * Math.max(0.018, Math.abs(b.vxM) * 0.45);
        }
        const cupCenterXM = 0.083;
        const cupRadiusM = 0.028;
        if (b.yM < 0.045 && Math.abs(b.xM - cupCenterXM) < cupRadiusM) {
          const s = b.xM >= cupCenterXM ? 1 : -1;
          b.xM = cupCenterXM + s * cupRadiusM;
          b.vxM = s * Math.max(0.018, Math.abs(b.vxM) * 0.45);
        }

        if (b.yM <= floorYM) {
          b.yM = floorYM;
          if (Math.abs(b.vyM) > 0.04) {
            // Inelastic collision loses energy (e = 0.30 < 1 -> never bounces higher than dropped)
            b.vyM = -b.vyM * 0.30;
            b.vxM *= 0.62;
            b.angVel *= 0.52;
          } else {
            b.vyM = 0;
            b.vxM = 0;
            b.angVel = 0;
            b.rotX = Math.sin(b.rotX) >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
          }
        }
      } else {
        b.settledSec += dt;
        if (b.settledSec > 1.8) {
          this.spawnDroppingBean(b, 0.35 + (i % 3) * 0.45);
        }
      }
    }
  }
}
