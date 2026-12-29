/**
 * Procedural Web Audio synthesizer for "Dum Reveal".
 * Strictly OFF (muted) by default; unlocks cleanly on Sound toggle or Replay click.
 */

export class DumSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = true;
  private ambientGain: GainNode | null = null;

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) {
      this.ensureContext();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (!this.muted) {
      this.ensureContext();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Shared 2-second white noise buffer
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 2, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // Subtle continuous low coal-hearth warmth bed
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const ambG = this.ctx.createGain();
      ambG.gain.value = 0;
      src.connect(filter).connect(ambG).connect(this.masterGain);
      src.start();
      this.ambientGain = ambG;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  updateAmbient(emberIntensity: number, active: boolean): void {
    if (!this.ctx || !this.ambientGain) return;
    const target = active && !this.muted ? 0.08 * emberIntensity : 0;
    this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
  }

  playCopperThud(heavy: boolean = false): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 115 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 48 : 66, now + (heavy ? 0.34 : 0.24));

    // Metallic copper ring harmonic
    const ring = ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(heavy ? 310 : 420, now);
    ring.frequency.exponentialRampToValueAtTime(heavy ? 240 : 340, now + 0.28);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(heavy ? 0.32 : 0.22, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.38 : 0.26));

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.08, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(g1).connect(this.masterGain);
    ring.connect(g2).connect(this.masterGain);
    osc.start(now);
    ring.start(now);
    osc.stop(now + 0.42);
    ring.stop(now + 0.32);
  }

  playSaffronPour(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.linearRampToValueAtTime(1450, now + 0.45);
    bp.Q.value = 3.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    src.connect(bp).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.68);
  }

  playSteamHiss(bigBloom: boolean = false): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(bigBloom ? 1600 : 3400, now);
    hp.frequency.exponentialRampToValueAtTime(bigBloom ? 680 : 2200, now + (bigBloom ? 1.15 : 0.8));
    hp.Q.value = bigBloom ? 0.9 : 3.6;

    const dur = bigBloom ? 1.25 : 0.95;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(bigBloom ? 0.24 : 0.12, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(hp).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.04);
  }

  playSpiceChime(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99, 987.77];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.07);
      g.gain.linearRampToValueAtTime(0.045, now + idx * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.45);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.48);
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.ambientGain = null;
      this.noiseBuffer = null;
    }
  }
}
