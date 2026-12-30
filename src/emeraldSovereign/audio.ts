/**
 * Optional procedural Web Audio soundscape for "Emerald Sovereign".
 * Strictly OFF (muted) by default until the user toggles Sound via the visible button.
 * Follows the exact pattern of `src/orchardStorm/audio.ts`.
 *
 * Synthesizes:
 * - Low throne-room stone/obsidian rumble ambience
 * - Heavy metallic forged-plate slam clangs on impact (0.85 s, 1.24 s, 1.62 s)
 * - Harmonic crystalline emerald rune ignition chime (~2.02–3.12 s)
 */

export class EmeraldSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private rumbleGain: GainNode | null = null;
  private rumbleOsc: OscillatorNode | null = null;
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

    // 1.5 s noise buffer for forge hiss & metallic transients
    const length = Math.floor(ctx.sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99 * b0 + white * 0.05;
      b1 = 0.95 * b1 + white * 0.08;
      data[i] = (b0 + b1 + white * 0.1) * 0.35;
    }
    this.noiseBuffer = buffer;

    // Subtle deep throne-room sub rumble
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 48;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 92;

    const gain = ctx.createGain();
    gain.gain.value = 0.03;

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(master);
    osc.start();

    this.rumbleOsc = osc;
    this.rumbleGain = gain;
  }

  updateAmbient(emeraldGlow: number, active: boolean): void {
    if (this.muted || !this.ctx || !this.rumbleGain) return;
    const target = active ? 0.025 + Math.min(1, Math.max(0, emeraldGlow)) * 0.045 : 0;
    this.rumbleGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  /** Heavy forged iron armor plate slam + brief spark sizzle. */
  playPlateSlam(plateIndex: number): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const baseFreq = 92 - plateIndex * 10;

    // 1. Sub-impact iron body thud
    const sub = this.ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(baseFreq * 1.9, now);
    sub.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.22);

    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.42, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.3);

    // 2. Anvil ring overtone
    const ring = this.ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(640 + plateIndex * 75, now);
    ring.frequency.exponentialRampToValueAtTime(480 + plateIndex * 55, now + 0.35);

    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.14, now);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    ring.connect(rg);
    rg.connect(this.masterGain);
    ring.start(now);
    ring.stop(now + 0.4);

    // 3. Hot spark crackle burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.18, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    src.connect(hp);
    hp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.22);
  }

  /** Eerie crystalline emerald rune ignition chime. */
  playRuneChime(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Minor emerald chord (E4, B4, G5, B5)
    const freqs = [329.63, 493.88, 783.99, 987.77];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.095, start + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 1.25);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 1.3);
    });
  }

  dispose(): void {
    this.disposed = true;
    try {
      this.rumbleOsc?.stop();
      this.rumbleOsc?.disconnect();
    } catch {
      // ignore already stopped
    }
    this.rumbleOsc = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.noiseBuffer = null;
  }
}
