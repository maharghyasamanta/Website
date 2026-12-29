/**
 * Optional procedural Web Audio soundscape for "Orchard Storm".
 * Strictly OFF (muted) by default until the user activates Sound via the visible toggle.
 * Synthesizes:
 * - Soft orchard breeze & travelling gust
 * - Crisp organic stem snap (t = 2.16 s)
 * - Ballistic juicy crown splash (t = 6.20 s)
 * - Metallic can pull-tab click & chilled carbonation spritz (t = 7.72 s)
 */

export class OrchardSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private breezeGain: GainNode | null = null;
  private breezeFilter: BiquadFilterNode | null = null;
  private breezeSrc: AudioBufferSourceNode | null = null;
  private muted = true;
  private disposed = false;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (this.disposed) return;

    if (!nextMuted) {
      this.ensureAudioGraph();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        nextMuted ? 0 : 0.72,
        this.ctx.currentTime,
        0.05
      );
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureAudioGraph(): void {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.72;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 2.0-second seamless pink/brown noise buffer for breeze, splash, and fizz
    const length = Math.floor(ctx.sampleRate * 2.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.05) * 0.35;
    }
    this.noiseBuffer = buffer;

    // Continuous gentle orchard breeze
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.value = 0.08;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();

    this.breezeSrc = src;
    this.breezeFilter = filter;
    this.breezeGain = gain;
  }

  /** Modulate background breeze continuously during orchard & gust phases. */
  updateBreeze(windStrength: number, active: boolean): void {
    if (this.muted || !this.ctx || !this.breezeGain || !this.breezeFilter) return;
    const now = this.ctx.currentTime;
    const targetVol = active ? 0.045 + Math.min(1, windStrength) * 0.22 : 0;
    const targetFreq = 260 + Math.min(1, windStrength) * 520;
    this.breezeGain.gain.setTargetAtTime(targetVol, now, 0.08);
    this.breezeFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);
  }

  /** Crisp fibrous citrus stem snap at Shot 2 climax (~2.16 s). */
  playStemSnap(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, now);
    bp.frequency.exponentialRampToValueAtTime(680, now + 0.055);
    bp.Q.value = 2.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.085);
  }

  /** Sweeping left-to-right wind gust (2.5–4.3 s). */
  playWindGust(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240, now);
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.55);
    bp.frequency.exponentialRampToValueAtTime(340, now + 1.45);
    bp.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.55);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.6);
  }

  /** Layered wet juicy crown burst (6.20 s). */
  playSplashBurst(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(1600, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.58);
    lp.Q.value = 0.85;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.55, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.7);

    // Subtle liquid low thump on reveal impact
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.22);

    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.28, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /** Crisp two-stage aluminum pull-tab click + brief fizzy spritz (7.72 s). */
  playTabClick(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // 1. Sharp metallic click #1 (lift) & #2 (seal pop)
    for (const [offset, freq] of [
      [0, 3400],
      [0.068, 4200],
    ]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(1100, now + offset + 0.032);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.042);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.05);
    }

    // 2. Short cold carbonation hiss
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3800;

    const fg = this.ctx.createGain();
    fg.gain.setValueAtTime(0.001, now + 0.07);
    fg.gain.linearRampToValueAtTime(0.22, now + 0.11);
    fg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    src.connect(hp);
    hp.connect(fg);
    fg.connect(this.masterGain);
    src.start(now + 0.06);
    src.stop(now + 0.45);
  }

  dispose(): void {
    this.disposed = true;
    try {
      this.breezeSrc?.stop();
      this.breezeSrc?.disconnect();
    } catch {
      // ignore already stopped
    }
    this.breezeSrc = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.noiseBuffer = null;
  }
}
