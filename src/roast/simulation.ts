/**
 * Pure SI physics, deterministic full-coverage grid layout, 2D overlay bean
 * sequence state machine (RAIN -> FILL -> VORTEX -> POUR IN -> FINISH),
 * and 3D hero/outro simulation for "Roast Vortex" (coffee-roast-vortex).
 * ZERO Three.js / DOM dependencies so node:test verifies everything directly.
 */

import {
  ROAST_PHYSICS,
  ROAST_TIMING,
  isRoastEnabledForItem,
} from './config';

export function createRoastRng(seed: number = 7503): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Projected On-Screen Can Anchor (updated every frame from 3D camera + can)
// ---------------------------------------------------------------------------
export interface RoastCanAnchor {
  centerX: number;
  centerY: number;
  topX: number;
  topY: number;
  rimRadiusPx: number;
  tiltAngleRad: number;
}

export function createDefaultCanAnchor(width: number, height: number): RoastCanAnchor {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const minDim = Math.min(w, h);
  return {
    centerX: w * 0.5,
    centerY: h * 0.52,
    topX: w * 0.5,
    topY: h * 0.34,
    rimRadiusPx: clamp(minDim * 0.068, 22, 62),
    tiltAngleRad: 0,
  };
}

// ---------------------------------------------------------------------------
// Sequence Phases & Timeline State Machine
// ---------------------------------------------------------------------------
export type RoastPhase =
  | 'idle'      // Not active / cleared
  | 'rain'      // 0.0 - 1.8 s
  | 'fill'      // 1.8 - 3.0 s
  | 'vortex'    // 3.0 - 4.8 s
  | 'pour'      // 4.8 - 5.6 s
  | 'finish'    // 5.6 - 6.5 s
  | 'hero'      // After finish: slow floating beans, steam, amber rim, cold drops
  | 'outro'     // After 20 s idle: dims to deep espresso, beans settle, text fades in
  | 'dusk'      // Holds deep espresso outro until input
  | 'waking';   // Restoring back to hero loop on user input

export interface RoastTimelineState {
  readonly phase: RoastPhase;
  readonly seqTimeSec: number;
  readonly idleSec: number;
  readonly overlayActive: boolean;
  readonly hasPlayedForToken: boolean;
  /** 0..1 expanding golden ring progress during FINISH (5.6 - 6.45 s) */
  readonly finishRingProgress: number;
  /** 0..1 opacity of golden ring & finish burst */
  readonly finishRingAlpha: number;
  /** 0..1 intensity of rising fizz/steam burst during FINISH */
  readonly finishBurstAlpha: number;
  /** 0..1 ambient espresso dim factor (0 in hero, 1 in dusk) */
  readonly espressoDim: number;
  /** 0..1 settling of a few hero beans during outro */
  readonly outroBeanSettle: number;
  /** 0..1 opacity of "Roasted. Chilled. Sparkling." below can */
  readonly duskTextAlpha: number;
  /** Springy can shake angle (rad) & vertical kick (scene units) during FINISH */
  readonly canShakeRad: number;
  readonly canShakeY: number;
}

export class RoastTimeline {
  private phase: RoastPhase = 'idle';
  private seqTimeSec = 0;
  private idleSec = 0;
  private outroTimeSec = 0;
  private wakeTimeSec = 0;
  private reducedMotion: boolean;
  private activeApplyToken: number | null = null;
  private completedApplyToken: number | null = null;

  constructor(options: { reducedMotion?: boolean } = {}) {
    this.reducedMotion = Boolean(options.reducedMotion);
  }

  setReducedMotion(reduce: boolean): void {
    const prev = this.reducedMotion;
    this.reducedMotion = reduce;
    if (reduce && this.phase !== 'idle') {
      // Reduced motion skips intro/outro and locks into calm static hero
      this.phase = 'hero';
      this.seqTimeSec = ROAST_TIMING.finishEndSec;
      this.idleSec = 0;
      this.outroTimeSec = 0;
      this.completedApplyToken = this.activeApplyToken;
    } else if (!reduce && prev && this.phase === 'hero') {
      this.idleSec = 0;
    }
  }

  isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  getPhase(): RoastPhase {
    return this.phase;
  }

  isSequenceOverlayPhase(): boolean {
    return (
      this.phase === 'rain' ||
      this.phase === 'fill' ||
      this.phase === 'vortex' ||
      this.phase === 'pour' ||
      this.phase === 'finish'
    );
  }

  /**
   * Activate Roast Vortex for `coffee`.
   * Only plays the 6.5 s sequence ONCE per applyToken (never on scroll-back!).
   * Returns `true` if a new 6.5 s sequence was started.
   */
  activate(applyToken: number): boolean {
    this.activeApplyToken = applyToken;
    this.idleSec = 0;
    this.outroTimeSec = 0;
    this.wakeTimeSec = 0;

    if (this.reducedMotion) {
      this.phase = 'hero';
      this.seqTimeSec = ROAST_TIMING.finishEndSec;
      this.completedApplyToken = applyToken;
      return false;
    }

    if (this.completedApplyToken === applyToken) {
      // Already played for this skin application (e.g. scrolled away and back) -> go straight to hero
      this.phase = 'hero';
      this.seqTimeSec = ROAST_TIMING.finishEndSec;
      return false;
    }

    this.phase = 'rain';
    this.seqTimeSec = 0;
    return true;
  }

  /** Immediately stop & clear when switching away from coffee or unequipping skin. */
  stopAndClear(resetCompletion: boolean = false): void {
    this.phase = 'idle';
    this.seqTimeSec = 0;
    this.idleSec = 0;
    this.outroTimeSec = 0;
    this.wakeTimeSec = 0;
    if (resetCompletion) {
      this.completedApplyToken = null;
      this.activeApplyToken = null;
    }
  }

  /** Click or key skips the 6.5 s sequence straight to the hero loop. */
  skipSequence(): boolean {
    if (!this.isSequenceOverlayPhase()) return false;
    this.phase = 'hero';
    this.seqTimeSec = ROAST_TIMING.finishEndSec;
    this.idleSec = 0;
    this.completedApplyToken = this.activeApplyToken;
    return true;
  }

  /** Any user input resets idle timer or wakes outro back to hero loop. */
  recordInput(allowSkipIntro: boolean = false): { skipped: boolean; woke: boolean } {
    this.idleSec = 0;
    if (this.phase === 'idle') return { skipped: false, woke: false };
    if (allowSkipIntro && this.isSequenceOverlayPhase()) {
      return { skipped: this.skipSequence(), woke: false };
    }
    if (this.phase === 'outro' || this.phase === 'dusk') {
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
      return;
    }

    if (this.isSequenceOverlayPhase()) {
      this.seqTimeSec += dt;
      if (this.seqTimeSec < ROAST_TIMING.rainEndSec) {
        this.phase = 'rain';
      } else if (this.seqTimeSec < ROAST_TIMING.fillEndSec) {
        this.phase = 'fill';
      } else if (this.seqTimeSec < ROAST_TIMING.vortexEndSec) {
        this.phase = 'vortex';
      } else if (this.seqTimeSec < ROAST_TIMING.pourEndSec) {
        this.phase = 'pour';
      } else if (this.seqTimeSec < ROAST_TIMING.finishEndSec) {
        this.phase = 'finish';
      } else {
        this.phase = 'hero';
        this.idleSec = 0;
        this.completedApplyToken = this.activeApplyToken;
      }
      return;
    }

    if (this.phase === 'hero') {
      this.idleSec += dt;
      if (this.idleSec >= ROAST_TIMING.idleBeforeOutroSec - 1e-6) {
        this.phase = 'outro';
        this.outroTimeSec = 0;
      }
      return;
    }

    if (this.phase === 'outro') {
      this.outroTimeSec += dt;
      if (this.outroTimeSec >= ROAST_TIMING.outroDurationSec - 1e-6) {
        this.phase = 'dusk';
      }
      return;
    }

    if (this.phase === 'waking') {
      this.wakeTimeSec += dt;
      if (this.wakeTimeSec >= ROAST_TIMING.wakeRestoreSec - 1e-6) {
        this.phase = 'hero';
        this.idleSec = 0;
      }
    }
  }

  getState(): RoastTimelineState {
    const overlayActive = this.isSequenceOverlayPhase();

    // Finish ring & springy shake during 5.6 - 6.5 s
    let finishRingProgress = 0;
    let finishRingAlpha = 0;
    let finishBurstAlpha = 0;
    let canShakeRad = 0;
    let canShakeY = 0;
    if (this.phase === 'finish') {
      const ft = clamp(this.seqTimeSec - ROAST_TIMING.pourEndSec, 0, 1);
      const dur = ROAST_TIMING.finishEndSec - ROAST_TIMING.pourEndSec; // 0.9 s
      finishRingProgress = clamp01(ft / 0.8);
      finishRingAlpha = Math.sin(clamp01(ft / 0.82) * Math.PI);
      finishBurstAlpha = smoothstep(0, 0.16, ft) * (1 - smoothstep(0.55, dur, ft));
      // Springy damped shake: single natural impulse decaying cleanly by 0.85 s
      const env = Math.exp(-5.4 * ft);
      canShakeRad = Math.sin(ft * 26.0) * 0.135 * env;
      canShakeY = Math.abs(Math.sin(ft * 15.0)) * 0.095 * env;
    }

    let espressoDim = 0;
    let outroBeanSettle = 0;
    let duskTextAlpha = 0;
    if (this.phase === 'outro') {
      const p = clamp01(this.outroTimeSec / ROAST_TIMING.outroDurationSec);
      espressoDim = smoothstep(0, 0.72, p);
      outroBeanSettle = smoothstep(0.1, 0.85, p);
      duskTextAlpha = smoothstep(0.45, 0.98, p);
    } else if (this.phase === 'dusk') {
      espressoDim = 1;
      outroBeanSettle = 1;
      duskTextAlpha = 1;
    } else if (this.phase === 'waking') {
      const w = smoothstep(0, ROAST_TIMING.wakeRestoreSec, this.wakeTimeSec);
      espressoDim = 1 - w;
      outroBeanSettle = 1 - w;
      duskTextAlpha = 1 - smoothstep(0, 0.45, w);
    }

    return {
      phase: this.phase,
      seqTimeSec: this.seqTimeSec,
      idleSec: this.idleSec,
      overlayActive,
      hasPlayedForToken:
        this.activeApplyToken !== null && this.completedApplyToken === this.activeApplyToken,
      finishRingProgress,
      finishRingAlpha,
      finishBurstAlpha,
      espressoDim,
      outroBeanSettle,
      duskTextAlpha,
      canShakeRad,
      canShakeY,
    };
  }
}

// ---------------------------------------------------------------------------
// Overlapping Full-Screen Grid Slot Generator (guarantees 100% coverage)
// ---------------------------------------------------------------------------
export interface CoverageSlot {
  readonly targetX: number;
  readonly targetY: number;
  readonly rowFrac: number; // 0 = bottom row, 1 = top row
  readonly rx: number;
  readonly ry: number;
}

export interface CoverageGridPlan {
  readonly width: number;
  readonly height: number;
  readonly cols: number;
  readonly rows: number;
  readonly baseRx: number;
  readonly baseRy: number;
  readonly slots: readonly CoverageSlot[];
}

export function buildCoverageGridPlan(
  width: number,
  height: number,
  rng: () => number
): CoverageGridPlan {
  const w = Math.max(120, Math.round(width));
  const h = Math.max(120, Math.round(height));
  const ratio = w / h;

  // Scale bean count proportionally to screen area, capped cleanly; larger beans on small screens
  const rawTarget = Math.round((w * h) / 4800);
  const targetCount = clamp(rawTarget, ROAST_PHYSICS.minOverlayBeans, ROAST_PHYSICS.maxOverlayBeans);

  let rows = Math.max(7, Math.round(Math.sqrt(targetCount / Math.max(0.25, ratio))));
  let cols = Math.max(5, Math.round(rows * ratio));
  while (cols * rows > ROAST_PHYSICS.maxOverlayBeans) {
    if (cols >= rows && cols > 5) cols--;
    else if (rows > 7) rows--;
    else break;
  }

  const dx = w / Math.max(1, cols - 1);
  const dy = h / Math.max(1, rows - 1);

  // Maximum jitter amplitude kept small enough so worst-case nearest-slot distance stays < baseRx
  const jitterX = dx * 0.14;
  const jitterY = dy * 0.11;
  const maxDist = Math.hypot(0.5 * dx + jitterX, 0.5 * dy + jitterY);

  // Every bean's inscribed minor semi-axis exceeds maxDist -> mathematically zero uncovered pixels!
  const baseRx = Math.ceil(Math.max(maxDist * 1.1, Math.min(w, h) * 0.088));
  const baseRy = Math.ceil(baseRx * 1.26);

  const slots: CoverageSlot[] = [];
  for (let r = 0; r < rows; r++) {
    // Bottom-to-top fill order (r = 0 is bottom y = h, r = rows - 1 is top y = 0)
    const rowFrac = rows > 1 ? r / (rows - 1) : 0;
    const baseY = h - rowFrac * h;
    for (let c = 0; c < cols; c++) {
      const colFrac = cols > 1 ? c / (cols - 1) : 0.5;
      const baseX = colFrac * w;
      // Keep outer boundary columns/rows anchored tightly to viewport edges for rock-solid edge seal
      const jx = c === 0 || c === cols - 1 ? 0 : (rng() * 2 - 1) * jitterX;
      const jy = r === 0 || r === rows - 1 ? 0 : (rng() * 2 - 1) * jitterY;
      const sizeVar = 1.0 + rng() * 0.14;
      slots.push({
        targetX: baseX + jx,
        targetY: baseY + jy,
        rowFrac,
        rx: baseRx * sizeVar,
        ry: baseRy * sizeVar,
      });
    }
  }

  return { width: w, height: h, cols, rows, baseRx, baseRy, slots };
}

// ---------------------------------------------------------------------------
// Overlay Bean Simulation (RAIN -> FILL -> VORTEX -> POUR IN -> SWALLOWED)
// ---------------------------------------------------------------------------
export interface OverlayBean {
  readonly id: number;
  readonly variant: number; // 0..3 color variation
  readonly depthLayer: 0 | 1 | 2; // 0 = far, 1 = mid, 2 = near
  readonly slot: CoverageSlot;
  readonly spawnTimeSec: number;
  readonly vortexPhase: number;
  readonly pourStartFrac: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;
  rx: number;
  ry: number;
  scale: number;
  alpha: number;
  opacityLayer: number;
  active: boolean;
  swallowed: boolean;
  clippedBehindRim: boolean;
  bouncedCount: number;
  // Vortex state captured cleanly on transition at t = 3.0 s
  vortexCaptured: boolean;
  vortexR: number;
  vortexTheta: number;
  vortexR0: number;
  // Pour start snapshot captured at t = 4.8 s
  pourCaptured: boolean;
  pourStartX: number;
  pourStartY: number;
  pourStartScale: number;
}

export interface FinishParticle {
  active: boolean;
  kind: 'fizz' | 'steam';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  age: number;
  maxAge: number;
  phase: number;
}

export class RoastOverlaySimulation {
  private readonly rng: () => number;
  private width: number;
  private height: number;
  private plan: CoverageGridPlan;
  beans: OverlayBean[] = [];
  finishParticles: FinishParticle[] = [];
  private finishSpawned = false;
  private accumulator = 0;

  constructor(width: number, height: number, seed: number = 7503) {
    this.rng = createRoastRng(seed);
    this.width = Math.max(120, Math.round(width));
    this.height = Math.max(120, Math.round(height));
    this.plan = buildCoverageGridPlan(this.width, this.height, this.rng);
    this.resetPool();
  }

  getPlan(): CoverageGridPlan {
    return this.plan;
  }

  getActiveBeanCount(): number {
    let n = 0;
    for (let i = 0; i < this.beans.length; i++) {
      if (this.beans[i].active && !this.beans[i].swallowed) n++;
    }
    return n;
  }

  resetPool(): void {
    const r = this.rng;
    this.beans = [];
    this.finishParticles = [];
    this.finishSpawned = false;
    this.accumulator = 0;

    // Shuffle arrival within each row while strictly ensuring bottom rows settle first in FILL
    const rowOrder = this.plan.slots.map((slot, idx) => ({
      slot,
      orderKey: slot.rowFrac * 1.45 + r() * 0.28,
      idx,
    }));
    rowOrder.sort((a, b) => a.orderKey - b.orderKey);

    const total = rowOrder.length;
    for (let i = 0; i < total; i++) {
      const frac = i / Math.max(1, total - 1);
      // Trickle slowly in first 0.55 s, then pour faster from 0.55 - 2.35 s so every slot lands by 2.95 s
      const spawnTimeSec =
        frac < 0.09
          ? (frac / 0.09) * 0.55
          : 0.55 + Math.pow((frac - 0.09) / 0.91, 0.88) * 1.65;
      const slot = rowOrder[i].slot;
      const depthLayer = (i % 3) as 0 | 1 | 2;
      const depthScale = depthLayer === 0 ? 0.96 : depthLayer === 1 ? 1.0 : 1.05;
      const startY = -slot.ry * 1.8 - r() * Math.max(80, this.height * 0.25);

      this.beans.push({
        id: i,
        variant: i % ROAST_PHYSICS.beanVariants,
        depthLayer,
        slot,
        spawnTimeSec,
        vortexPhase: r() * Math.PI * 2,
        pourStartFrac: r() * 0.28, // staggered pour entry within 4.8 - 5.6 s
        x: clamp(slot.targetX + (r() - 0.5) * 45, -slot.rx, this.width + slot.rx),
        y: startY,
        vx: (r() - 0.5) * 70,
        vy: 140 + r() * 220,
        angle: r() * Math.PI * 2,
        angVel: (r() - 0.5) * 7.5,
        rx: slot.rx * depthScale,
        ry: slot.ry * depthScale,
        scale: 1,
        alpha: 1,
        opacityLayer: depthLayer === 0 ? 0.94 : 1.0,
        active: false,
        swallowed: false,
        clippedBehindRim: false,
        bouncedCount: 0,
        vortexCaptured: false,
        vortexR: 0,
        vortexTheta: 0,
        vortexR0: 0,
        pourCaptured: false,
        pourStartX: 0,
        pourStartY: 0,
        pourStartScale: 1,
      });
    }

    // Pre-allocate pooled fizz & steam sprites for FINISH (5.6 - 6.5 s)
    for (let i = 0; i < 42; i++) {
      this.finishParticles.push({
        active: false,
        kind: i < 24 ? 'fizz' : 'steam',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 4,
        alpha: 0,
        age: 0,
        maxAge: 0.8,
        phase: r() * Math.PI * 2,
      });
    }
  }

  resize(width: number, height: number): void {
    const nw = Math.max(120, Math.round(width));
    const nh = Math.max(120, Math.round(height));
    if (nw === this.width && nh === this.height) return;

    const sx = nw / this.width;
    const sy = nh / this.height;
    this.width = nw;
    this.height = nh;
    this.plan = buildCoverageGridPlan(nw, nh, this.rng);

    for (let i = 0; i < this.beans.length; i++) {
      const b = this.beans[i];
      const nextSlot = this.plan.slots[i % this.plan.slots.length];
      b.x *= sx;
      b.y *= sy;
      if (nextSlot) {
        (b as { slot: CoverageSlot }).slot = nextSlot;
        b.rx = nextSlot.rx;
        b.ry = nextSlot.ry;
      }
      if (b.vortexCaptured) {
        b.vortexR *= Math.hypot(sx, sy) / Math.SQRT2;
        b.vortexR0 *= Math.hypot(sx, sy) / Math.SQRT2;
      }
    }
  }

  clearAll(): void {
    for (let i = 0; i < this.beans.length; i++) {
      this.beans[i].active = false;
      this.beans[i].swallowed = true;
    }
    for (let i = 0; i < this.finishParticles.length; i++) {
      this.finishParticles[i].active = false;
    }
  }

  advance(dtSec: number, state: RoastTimelineState, canAnchor: RoastCanAnchor): void {
    if (!state.overlayActive) {
      this.clearAll();
      return;
    }
    const safeDt = clamp(dtSec, 0, 0.05);
    this.accumulator += safeDt;
    const h = ROAST_PHYSICS.fixedDt;
    let steps = 0;
    while (this.accumulator >= h - 1e-12 && steps < ROAST_PHYSICS.maxStepsPerFrame) {
      this.stepFixed(h, state, canAnchor);
      this.accumulator -= h;
      steps++;
    }
    if (steps === ROAST_PHYSICS.maxStepsPerFrame && this.accumulator > h) {
      this.accumulator = h;
    }
  }

  stepFixed(dt: number, state: RoastTimelineState, can: RoastCanAnchor): void {
    const t = state.seqTimeSec;
    const gravityPx = Math.max(1850, this.height * 2.55);
    const maxCornerDist = Math.max(
      Math.hypot(can.centerX, can.centerY),
      Math.hypot(this.width - can.centerX, can.centerY),
      Math.hypot(can.centerX, this.height - can.centerY),
      Math.hypot(this.width - can.centerX, this.height - can.centerY),
      100
    );

    if (t < ROAST_TIMING.fillEndSec) {
      // Phases 1 & 2: RAIN (0 - 1.8 s) and FILL (1.8 - 3.0 s)
      const inFill = t >= ROAST_TIMING.rainEndSec;
      const fillProgress = inFill
        ? clamp01((t - ROAST_TIMING.rainEndSec) / (ROAST_TIMING.fillEndSec - ROAST_TIMING.rainEndSec))
        : 0;

      for (let i = 0; i < this.beans.length; i++) {
        const b = this.beans[i];
        if (b.swallowed) continue;
        if (!b.active) {
          if (t >= b.spawnTimeSec) {
            b.active = true;
          } else {
            continue;
          }
        }

        // Remaining time to ensure every bean cleanly hits & settles inside its slot by t = 3.0 s
        const timeToEndFill = Math.max(0.06, ROAST_TIMING.fillEndSec - t);
        if (b.y < b.slot.targetY - 1 || b.vy < -1) {
          // Horizontal homing + quadratic air drag + gravity
          const spd = Math.hypot(b.vx, b.vy);
          const drag = 0.0014 * spd;
          b.vx += ((b.slot.targetX - b.x) * (inFill ? 24 : 8) - drag * b.vx) * dt;
          b.vy += (gravityPx - drag * b.vy) * dt;

          // Accelerate late arrivals gently during FILL so all beans land before 3.0 s
          if (inFill && b.y < b.slot.targetY - 8) {
            const minDownSpeed = (b.slot.targetY - b.y) / Math.max(0.05, timeToEndFill * 0.7);
            if (b.vy < minDownSpeed) b.vy = minDownSpeed;
          }

          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.angle += b.angVel * dt;

          // Hit grid slot floor -> damped bounce
          if (b.y >= b.slot.targetY) {
            b.y = b.slot.targetY;
            if (b.bouncedCount < 2 && Math.abs(b.vy) > 95 && fillProgress < 0.88) {
              b.vy = -Math.abs(b.vy) * 0.28;
              b.angVel *= 0.45;
              b.bouncedCount++;
            } else {
              b.vy = 0;
              b.vx = 0;
              b.angVel *= 0.2;
              b.x = b.slot.targetX;
              b.y = b.slot.targetY;
            }
          }
        }

        // Smooth lock at the exact end of FILL so 100% screen coverage holds cleanly at t = 3.0 s
        if (fillProgress > 0.86) {
          const lock = smoothstep(0.86, 0.99, fillProgress);
          b.x += (b.slot.targetX - b.x) * lock;
          b.y += (b.slot.targetY - b.y) * lock;
          b.vx *= 1 - lock;
          b.vy *= 1 - lock;
        }
        b.scale = 1;
        b.alpha = 1;
        b.clippedBehindRim = false;
      }
      return;
    }

    if (t < ROAST_TIMING.vortexEndSec) {
      // Phase 3: VORTEX (3.0 - 4.8 s) around can's live on-screen position
      const vp = clamp01(
        (t - ROAST_TIMING.fillEndSec) / (ROAST_TIMING.vortexEndSec - ROAST_TIMING.fillEndSec)
      );
      const speedRamp = 0.35 + 1.85 * vp * vp;

      for (let i = 0; i < this.beans.length; i++) {
        const b = this.beans[i];
        if (!b.active) b.active = true;
        if (!b.vortexCaptured) {
          b.vortexCaptured = true;
          const dx = b.x - can.centerX;
          const dy = b.y - can.centerY;
          b.vortexR0 = Math.hypot(dx, dy);
          b.vortexR = b.vortexR0;
          b.vortexTheta = Math.atan2(dy, dx);
        }

        const rNorm = b.vortexR / maxCornerDist;
        // Differential rotation: inner beans spin noticeably faster than outer beans
        const omega = 2.6 * (0.45 + 2.55 / (rNorm + 0.16)) * speedRamp;
        b.vortexTheta += omega * dt;

        // Spiral tightens inward, revealing edges of the page inward toward the can
        const targetR =
          b.vortexR0 * (1 - smoothstep(0.08, 1.0, vp) * 0.78) +
          Math.sin(t * 2.2 + b.vortexPhase) * 6 * (1 - vp);
        b.vortexR += (targetR - b.vortexR) * Math.min(1, dt * 10);

        b.x = can.centerX + Math.cos(b.vortexTheta) * b.vortexR;
        b.y = can.centerY + Math.sin(b.vortexTheta) * b.vortexR;
        b.angle = b.vortexTheta + Math.PI * 0.5 + b.vortexPhase * 0.25;
        b.scale = clamp(1.0 - vp * (0.28 + (1 - rNorm) * 0.25), 0.32, 1.05);
        b.alpha = 1;
        b.clippedBehindRim = false;
      }
      return;
    }

    if (t < ROAST_TIMING.pourEndSec) {
      // Phase 4: POUR IN (4.8 - 5.6 s) shrinking in perspective & streaming behind the can's top rim
      const ppGlobal = clamp01(
        (t - ROAST_TIMING.vortexEndSec) / (ROAST_TIMING.pourEndSec - ROAST_TIMING.vortexEndSec)
      );

      for (let i = 0; i < this.beans.length; i++) {
        const b = this.beans[i];
        if (b.swallowed) continue;
        if (!b.pourCaptured) {
          b.pourCaptured = true;
          b.pourStartX = b.x;
          b.pourStartY = b.y;
          b.pourStartScale = b.scale;
        }

        // Map staggered pour window so all beans finish pouring before t = 5.6 s
        const localP = clamp01((ppGlobal - b.pourStartFrac * 0.35) / (1 - b.pourStartFrac * 0.35));
        if (localP >= 0.995 || ppGlobal >= 0.99) {
          b.swallowed = true;
          b.active = false;
          continue;
        }

        const eased = localP * localP * (2 - localP);
        // Curve up over the top rim and dive straight down into the aperture behind the lip
        const rimSpread = Math.sin(b.vortexPhase) * can.rimRadiusPx * 0.52 * (1 - localP * 0.5);
        const arcLift = Math.sin(localP * Math.PI) * can.rimRadiusPx * 1.45;
        const spiralAngle = b.vortexTheta + localP * 3.4;
        const swirlOffset = (1 - eased) * (1 - eased) * can.rimRadiusPx * 1.4;

        const targetX = can.topX + rimSpread;
        const targetY = can.topY + localP * can.rimRadiusPx * 0.55; // dips behind rim at end!

        b.x =
          b.pourStartX +
          (targetX - b.pourStartX) * eased +
          Math.cos(spiralAngle) * swirlOffset;
        b.y =
          b.pourStartY +
          (targetY - b.pourStartY) * eased -
          arcLift +
          Math.sin(spiralAngle) * swirlOffset * 0.45;

        // Perspective shrink so bean fits comfortably inside rim opening
        const targetScale = Math.min(0.32, (can.rimRadiusPx * 0.24) / Math.max(12, b.rx));
        b.scale = b.pourStartScale + (targetScale - b.pourStartScale) * eased;
        b.angle += 10.5 * dt;
        // Clip cleanly behind the front rim once entering the can's top opening
        b.clippedBehindRim = localP > 0.62;
        b.alpha = localP > 0.85 ? 1 - smoothstep(0.85, 0.995, localP) : 1;
      }
      return;
    }

    // Phase 5: FINISH (5.6 - 6.5 s): zero beans remain; fizz & steam rise from can top
    for (let i = 0; i < this.beans.length; i++) {
      this.beans[i].active = false;
      this.beans[i].swallowed = true;
    }

    if (!this.finishSpawned) {
      this.finishSpawned = true;
      for (let i = 0; i < this.finishParticles.length; i++) {
        const p = this.finishParticles[i];
        p.active = true;
        p.age = (i % 5) * 0.04;
        p.x = can.topX + (this.rng() - 0.5) * can.rimRadiusPx * 0.9;
        p.y = can.topY;
        if (p.kind === 'fizz') {
          p.vx = (this.rng() - 0.5) * 85;
          p.vy = -(160 + this.rng() * 190);
          p.radius = 2.5 + this.rng() * 3.5;
          p.maxAge = 0.55 + this.rng() * 0.35;
        } else {
          p.vx = (this.rng() - 0.5) * 28;
          p.vy = -(65 + this.rng() * 65);
          p.radius = 18 + this.rng() * 24;
          p.maxAge = 0.85;
        }
      }
    }

    for (let i = 0; i < this.finishParticles.length; i++) {
      const p = this.finishParticles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.alpha = 0;
        continue;
      }
      const k = p.age / p.maxAge;
      if (p.kind === 'steam') {
        p.x += (p.vx + Math.sin(t * 4.5 + p.phase) * 24) * dt;
        p.y += p.vy * dt;
        p.radius += 18 * dt;
        p.alpha = Math.sin(k * Math.PI) * 0.42;
      } else {
        p.vy += 120 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha = (1 - k) * 0.92;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 3D Hero Loop & Outro Physics Simulation (beans, condensation drops, steam, fizz)
// ---------------------------------------------------------------------------
export interface HeroBeanState {
  readonly id: number;
  readonly variant: number;
  orbitAngle: number;
  orbitSpeed: number;
  radiusXM: number;
  radiusZM: number;
  baseYM: number;
  bobPhase: number;
  pos: { x: number; y: number; z: number };
  rot: { x: number; y: number; z: number };
  scale: number;
  crateSeat: { x: number; y: number; z: number; yaw: number };
}

export interface HeroDropletState {
  angle: number;
  yM: number;
  radiusM: number;
  vy: number;
  sliding: boolean;
  growRate: number;
}

export interface HeroSteamPuff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  age: number;
  maxAge: number;
  scale: number;
  alpha: number;
  phase: number;
}

export class RoastHeroSimulation {
  private readonly rng: () => number;
  private activeItemId: string;
  beans: HeroBeanState[] = [];
  droplets: HeroDropletState[] = [];
  steam: HeroSteamPuff[] = [];
  fizz: HeroSteamPuff[] = [];
  private timeSec = 0;

  constructor(itemId: string = '__off__', seed: number = 9001) {
    this.rng = createRoastRng(seed);
    this.activeItemId = itemId;
    this.rebuild();
  }

  setActiveItem(itemId: string): void {
    if (itemId === this.activeItemId) return;
    this.activeItemId = itemId;
    if (!isRoastEnabledForItem(itemId)) {
      this.clearAll();
    } else {
      this.rebuild();
    }
  }

  clearAll(): void {
    this.beans = [];
    this.droplets = [];
    this.steam = [];
    this.fizz = [];
  }

  rebuild(): void {
    this.clearAll();
    if (!isRoastEnabledForItem(this.activeItemId)) return;
    const r = this.rng;

    // 14 slow-floating beans framing the coffee can clear of front CAMPA/Paper Boat label
    for (let i = 0; i < ROAST_PHYSICS.heroBeanCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const bandX = side * (0.048 + r() * 0.056);
      const ang = side > 0 ? (r() - 0.5) * 1.1 : Math.PI + (r() - 0.5) * 1.1;
      const baseYM = 0.014 + r() * 0.11;
      const z = -0.045 + r() * 0.065;
      this.beans.push({
        id: i,
        variant: i % ROAST_PHYSICS.beanVariants,
        orbitAngle: ang,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.09 + r() * 0.07),
        radiusXM: Math.abs(bandX),
        radiusZM: 0.032 + (i % 3) * 0.014,
        baseYM,
        bobPhase: i * 1.18 + r() * 2,
        pos: { x: bandX, y: baseYM, z },
        rot: { x: r() * Math.PI, y: r() * Math.PI, z: r() * Math.PI },
        scale: 0.8 + r() * 0.42,
        crateSeat: {
          x: side * (0.036 + r() * 0.068),
          y: 0.004,
          z: -0.015 + (r() - 0.5) * 0.055,
          yaw: r() * Math.PI * 2,
        },
      });
    }

    // 44 cold condensation drops clinging to the Paper Boat can
    for (let i = 0; i < ROAST_PHYSICS.heroDropletCount; i++) {
      this.droplets.push({
        angle: r() * Math.PI * 2,
        yM: 0.015 + r() * 0.105,
        radiusM: 0.0005 + r() * 0.00075,
        vy: 0,
        sliding: false,
        growRate: 0.00007 + r() * 0.0001,
      });
    }

    // Gentle curling coffee steam puffs rising above the top lid
    for (let i = 0; i < ROAST_PHYSICS.heroSteamCount; i++) {
      const maxAge = 2.6 + r() * 1.4;
      this.steam.push({
        active: true,
        x: (r() - 0.5) * 0.012,
        y: 0.132 + r() * 0.06,
        z: (r() - 0.5) * 0.012,
        vy: 0.016 + r() * 0.014,
        age: r() * maxAge,
        maxAge,
        scale: 0.6 + r() * 0.6,
        alpha: 0.2,
        phase: r() * Math.PI * 2,
      });
    }

    // Crisp sparkling fizz droplets rising from top aperture
    for (let i = 0; i < ROAST_PHYSICS.heroFizzCount; i++) {
      const maxAge = 0.85 + r() * 0.55;
      this.fizz.push({
        active: true,
        x: (r() - 0.5) * 0.014,
        y: 0.13 + r() * 0.035,
        z: 0.004 + (r() - 0.5) * 0.01,
        vy: 0.036 + r() * 0.032,
        age: r() * maxAge,
        maxAge,
        scale: 0.6 + r() * 0.7,
        alpha: 0.7,
        phase: r() * Math.PI * 2,
      });
    }
  }

  step(dtSec: number, state: RoastTimelineState, reducedMotion: boolean): void {
    if (!isRoastEnabledForItem(this.activeItemId)) return;
    const dt = reducedMotion ? 0 : clamp(dtSec, 0, 0.05);
    this.timeSec += dt;
    const t = this.timeSec;
    const settle = state.outroBeanSettle;

    // 1. Slow-floating dark-roast beans (keep front label clear; settle gently during outro)
    for (let i = 0; i < this.beans.length; i++) {
      const b = this.beans[i];
      b.orbitAngle += b.orbitSpeed * dt;
      const hx = Math.cos(b.orbitAngle) * b.radiusXM;
      const hz = Math.sin(b.orbitAngle) * b.radiusZM;
      const hy = b.baseYM + Math.sin(t * 0.75 + b.bobPhase) * 0.007;

      // Smooth front label guard
      const inLabel = hz > 0.01 && Math.abs(hx) < 0.044 && hy > 0.016 && hy < 0.115;
      const safeX = inLabel ? (hx >= 0 ? 0.046 : -0.046) : hx;

      b.pos.x = safeX + (b.crateSeat.x - safeX) * settle;
      b.pos.y = hy + (b.crateSeat.y - hy) * settle;
      b.pos.z = hz + (b.crateSeat.z - hz) * settle;

      if (!reducedMotion) {
        b.rot.x += 0.24 * dt * (1 - settle * 0.85);
        b.rot.y += 0.31 * dt * (1 - settle * 0.85);
        b.rot.z += 0.15 * dt * (1 - settle * 0.85);
      }
    }

    // 2. Cold condensation droplets on can
    for (let i = 0; i < this.droplets.length; i++) {
      const d = this.droplets[i];
      if (reducedMotion) continue;
      if (!d.sliding) {
        d.radiusM += d.growRate * dt;
        if (d.radiusM >= 0.00175) {
          d.sliding = true;
          d.vy = 0.004;
        }
      } else {
        d.vy += (0.24 - 4.2 * d.vy) * dt;
        d.yM -= d.vy * dt;
        if (d.yM < 0.01) {
          d.yM = 0.115 - this.rng() * 0.025;
          d.angle = this.rng() * Math.PI * 2;
          d.radiusM = 0.0005;
          d.sliding = false;
          d.vy = 0;
        }
      }
    }

    // 3. Gentle curling coffee steam (muted in outro dusk & stillness)
    const steamBoost = state.phase === 'finish' ? 1.85 : 1.0 - settle * 0.72;
    for (let i = 0; i < this.steam.length; i++) {
      const s = this.steam[i];
      if (reducedMotion) {
        s.alpha = 0.12;
        continue;
      }
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.age = 0;
        s.x = (this.rng() - 0.5) * 0.01;
        s.y = 0.132;
        s.z = (this.rng() - 0.5) * 0.01;
      }
      const k = s.age / s.maxAge;
      s.y = 0.132 + k * 0.078;
      s.x += Math.sin(t * 1.4 + s.phase) * 0.009 * dt;
      s.z += Math.cos(t * 1.1 + s.phase) * 0.006 * dt;
      s.scale = 0.55 + k * 1.35;
      s.alpha = Math.sin(k * Math.PI) * 0.24 * clamp(steamBoost, 0.15, 2.0);
    }

    // 4. Rising fizz pearls above top aperture
    const fizzBoost = state.phase === 'finish' ? 2.2 : 1.0 - settle * 0.8;
    for (let i = 0; i < this.fizz.length; i++) {
      const f = this.fizz[i];
      if (reducedMotion) {
        f.alpha = 0.35;
        continue;
      }
      f.age += dt;
      if (f.age >= f.maxAge) {
        f.age = 0;
        f.x = (this.rng() - 0.5) * 0.014;
        f.y = 0.13;
        f.z = 0.005 + (this.rng() - 0.5) * 0.01;
      }
      const k = f.age / f.maxAge;
      f.y = 0.13 + k * 0.052;
      f.x += Math.sin(t * 3.8 + f.phase) * 0.005 * dt;
      f.alpha = (1 - k) * 0.72 * clamp(fizzBoost, 0.1, 2.2);
    }
  }
}
