/**
 * Procedural Web Audio synthesizer for "Bamboo Unveil".
 * Strictly OFF (muted) by default; unlocks cleanly on Sound toggle or Replay click.
 */

export class BambooSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = true;

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) {
      this.ensureContext();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.36, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (!this.muted) {
      this.ensureContext();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.36, this.ctx.currentTime, 0.04);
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
      this.masterGain.gain.value = this.muted ? 0 : 0.36;
      this.masterGain.connect(this.ctx.destination);

      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 2, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Soft hollow bamboo lid tap/settle on table or basket rim. */
  playBambooClack(soft: boolean = false): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(soft ? 245 : 310, now);
    osc.frequency.exponentialRampToValueAtTime(soft ? 130 : 155, now + 0.14);

    const g = ctx.createGain();
    g.gain.setValueAtTime(soft ? 0.16 : 0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = soft ? 520 : 680;
    bp.Q.value = 2.6;

    osc.connect(bp).connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.20);
  }

  /** Gentle filtered steam hiss (narrow whisper on seam vs airy bloom on lift). */
  playSteamHiss(bloom: boolean = false): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(bloom ? 1950 : 3400, now);
    bp.frequency.exponentialRampToValueAtTime(bloom ? 840 : 2400, now + (bloom ? 1.5 : 1.0));
    bp.Q.value = bloom ? 0.95 : 2.8;

    const dur = bloom ? 1.65 : 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(bloom ? 0.22 : 0.09, now + 0.10);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    }
  }
}
