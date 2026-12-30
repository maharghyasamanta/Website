/**
 * Synthesized 3-layer WebAudio sound engine for "Chilli Oil Cascade".
 * ZERO audio files. Strictly muted by default. Peak clamped <= -6 dBFS (0.50 linear).
 *
 * Layers:
 * 1. Room tone: warm low-passed night street-stall ambience bed.
 * 2. Main action: bamboo lid lift clank, hot tawa sizzle hiss, chilli-oil pour glug.
 * 3. Small detail: subtle irregular oil drip pings after pour settles.
 */
import { MOMO_AUDIO } from './config';

export class MomoCascadeAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private roomGain: GainNode | null = null;
  private sizzleGain: GainNode | null = null;
  private muted: boolean = MOMO_AUDIO.defaultMuted;
  private started = false;
  private noiseBuffer: AudioBuffer | null = null;
  private lastShot = -1;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted) {
      this.ensureStarted();
    }
    if (this.masterGain && this.ctx) {
      const target = muted ? 0.0 : MOMO_AUDIO.maxPeakLinear;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureStarted(): void {
    if (this.started || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Limiter keeps absolute peak <= -6 dBFS
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -8;
      compressor.knee.value = 6;
      compressor.ratio.value = 12;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.12;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : MOMO_AUDIO.maxPeakLinear;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      this.masterGain = master;

      // Generate 2 s deterministic noise buffer
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let seed = 31337;
      for (let i = 0; i < data.length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        data[i] = (seed / 4294967296) * 2 - 1;
      }
      this.noiseBuffer = buf;

      // Layer 1: Night-stall room tone
      const roomSrc = ctx.createBufferSource();
      roomSrc.buffer = buf;
      roomSrc.loop = true;
      const roomFilter = ctx.createBiquadFilter();
      roomFilter.type = 'lowpass';
      roomFilter.frequency.value = 280;
      const roomGain = ctx.createGain();
      roomGain.gain.value = 0.08;
      roomSrc.connect(roomFilter);
      roomFilter.connect(roomGain);
      roomGain.connect(master);
      roomSrc.start();
      this.roomGain = roomGain;

      // Layer 2: Continuous subtle hot sizzle bed modulated per shot
      const sizzSrc = ctx.createBufferSource();
      sizzSrc.buffer = buf;
      sizzSrc.loop = true;
      const sizzFilter = ctx.createBiquadFilter();
      sizzFilter.type = 'bandpass';
      sizzFilter.frequency.value = 4200;
      sizzFilter.Q.value = 0.85;
      const sizzGain = ctx.createGain();
      sizzGain.gain.value = 0.0;
      sizzSrc.connect(sizzFilter);
      sizzFilter.connect(sizzGain);
      sizzGain.connect(master);
      sizzSrc.start();
      this.sizzleGain = sizzGain;

      this.started = true;
    } catch {
      // Gracefully remain silent when autoplay blocks audio context creation
    }
  }

  private playLidClank(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private playPourGlug(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.linearRampToValueAtTime(860, now + 0.6);
    bp.frequency.linearRampToValueAtTime(420, now + 1.4);
    bp.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.18);
    g.gain.linearRampToValueAtTime(0.18, now + 1.1);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.65);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.7);
  }

  /** Layer 3: small detail single oil drip ping */
  playOilDrip(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1420, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  syncShot(shotIndex: number, pourActive: boolean): void {
    if (!this.ctx || !this.sizzleGain || !this.roomGain) return;
    const now = this.ctx.currentTime;
    const targetSizzle = this.muted ? 0 : pourActive ? 0.24 : shotIndex === 1 || shotIndex === 2 ? 0.12 : 0.04;
    this.sizzleGain.gain.setTargetAtTime(targetSizzle, now, 0.12);
    this.roomGain.gain.setTargetAtTime(this.muted ? 0 : 0.07, now, 0.2);

    if (shotIndex !== this.lastShot) {
      this.lastShot = shotIndex;
      if (shotIndex === 1) this.playLidClank();
      if (shotIndex === 3) this.playPourGlug();
    }
  }

  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.roomGain = null;
    this.sizzleGain = null;
    this.noiseBuffer = null;
    this.started = false;
  }
}
