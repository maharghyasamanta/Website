/**
 * Optional procedural Web Audio soundscape for "Glacial Shatter".
 * Strictly OFF (muted) by default until the user activates Sound via the visible toggle.
 * Follows the exact architecture of `src/orchardStorm/audio.ts`.
 *
 * Synthesizes:
 * - Quiet arctic freezer hush & cold fog drift
 * - Crystalline ice crack precursor (~3.88 s)
 * - Layered glass/ice shatter burst (~4.20 s)
 * - Delicate high settle chime & frost crackle (~6.25 s)
 */

export class GlacialSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windSrc: AudioBufferSourceNode | null = null;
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
        nextMuted ? 0 : 0.68,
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
    master.gain.value = this.muted ? 0 : 0.68;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 2.0-second seamless bright-cold noise buffer for freezer air, ice crack & dust
    const length = Math.floor(ctx.sampleRate * 2.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.992 * b0 + white * 0.045;
      b1 = 0.965 * b1 + white * 0.06;
      b2 = 0.89 * b2 + white * 0.08;
      data[i] = (b0 + b1 + b2 + white * 0.12) * 0.32;
    }
    this.noiseBuffer = buffer;

    // Continuous hushed cold mist ambience
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.value = 0.03;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();

    this.windSrc = src;
    this.windFilter = filter;
    this.windGain = gain;
  }

  /** Modulate ambient arctic hush (drops near silent during held-breath whiteout). */
  updateAmbient(frostLevel: number, active: boolean): void {
    if (this.muted || !this.ctx || !this.windGain || !this.windFilter) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, frostLevel));
    const targetVol = active ? 0.025 + clamped * 0.095 : 0;
    const targetFreq = 420 + clamped * 760;
    this.windGain.gain.setTargetAtTime(targetVol, now, 0.09);
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.09);
  }

  /** Tight crystalline ice fracture crack (~3.88 s precursor right before burst). */
  playIceCrack(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    for (const [offset, freq, q] of [
      [0, 3200, 4.5],
      [0.085, 4800, 5.2],
      [0.19, 2600, 3.8],
    ]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq, now + offset);
      bp.frequency.exponentialRampToValueAtTime(freq * 0.42, now + offset + 0.06);
      bp.Q.value = q;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(0.28, now + offset + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.085);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now + offset);
      src.stop(now + offset + 0.095);
    }
  }

  /** Layered glacial ice-shell shatter burst (4.20 s). */
  playShatterBurst(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // 1. Sub-bass pressure release thump
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.34);

    const subG = this.ctx.createGain();
    subG.gain.setValueAtTime(0.38, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.4);

    // 2. Crisp high-frequency ice burst transient
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200, now);
    hp.frequency.exponentialRampToValueAtTime(750, now + 0.55);

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.54, now + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.68);

    src.connect(hp);
    hp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.72);

    // 3. Staggered crystalline shard tinkles
    const freqs = [2940, 3720, 4480, 5260, 6120, 3360];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const offset = 0.02 + idx * 0.045;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + offset);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + offset + 0.24);

      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.001, now + offset);
      og.gain.linearRampToValueAtTime(0.11, now + offset + 0.006);
      og.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.28);

      osc.connect(og);
      og.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.3);
    });
  }

  /** Delicate cold settle chime as condensation beads clear onto the can (~6.25 s). */
  playSettleChime(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [1567.98, 2093.0, 2637.02]; // G6, C7, E7 crystalline triad
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.085, start + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 1.15);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 1.2);
    });
  }

  dispose(): void {
    this.disposed = true;
    try {
      this.windSrc?.stop();
      this.windSrc?.disconnect();
    } catch {
      // ignore already stopped
    }
    this.windSrc = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.noiseBuffer = null;
  }
}
