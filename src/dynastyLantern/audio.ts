/**
 * Optional procedural Web Audio ambience for "Dynasty Lantern".
 * Gong-free, strictly OFF (muted) by default until user clicks the visible Sound toggle.
 * Synthesizes:
 * - Soft winter night wind bed
 * - Filtered steam hiss (seam whisper / serpentine burst)
 * - Subtle paper-lantern bamboo creak
 * - Soft pentatonic ceramic wind chime (no gongs)
 */

export class DynastySoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private windSrc: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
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
      this.masterGain.gain.setTargetAtTime(nextMuted ? 0 : 0.42, this.ctx.currentTime, 0.06);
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
    master.gain.value = this.muted ? 0 : 0.42;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 2.0-second seamless pink/brown noise bed for wind and steam
    const length = Math.floor(ctx.sampleRate * 2.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.028;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.046;
      data[i] = (b0 + b1 + b2 + white * 0.04) * 0.34;
    }
    this.noiseBuffer = buffer;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 280;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.value = 0.05;

    src.connect(filter).connect(gain).connect(master);
    src.start();

    this.windSrc = src;
    this.windFilter = filter;
    this.windGain = gain;
  }

  updateWind(strength: number, active: boolean): void {
    if (this.muted || !this.ctx || !this.windGain || !this.windFilter) return;
    const now = this.ctx.currentTime;
    const targetVol = active ? 0.035 + Math.min(1, strength) * 0.14 : 0;
    const targetFreq = 220 + Math.min(1, strength) * 340;
    this.windGain.gain.setTargetAtTime(targetVol, now, 0.12);
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.12);
  }

  /** Delicate high-register glass/ceramic chime (strictly no gong). */
  playSoftChime(pitchIndex: number = 0): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const notesHz = [784, 880, 1046.5, 1174.66, 1318.5]; // gentle pentatonic glass bells
    const freq = notesHz[Math.abs(pitchIndex) % notesHz.length];
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const harmonic = this.ctx.createOscillator();
    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2.004, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 1.45);

    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.018, now);
    hg.gain.exponentialRampToValueAtTime(0.0004, now + 0.55);

    osc.connect(g).connect(this.masterGain);
    harmonic.connect(hg).connect(this.masterGain);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 1.5);
    harmonic.stop(now + 0.6);
  }

  /** Subtle dry paper-and-bamboo lantern creak as lanterns sway/ignite. */
  playLanternCreak(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.14);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(640, now);
    bp.Q.value = 6.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.05, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.18);

    osc.connect(bp).connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /** Filtered steam hiss (quiet rim whisper vs serpentine unveil bloom). */
  playSteamHiss(bloom: boolean = false): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(bloom ? 2100 : 3200, now);
    bp.frequency.exponentialRampToValueAtTime(bloom ? 780 : 2100, now + (bloom ? 1.85 : 1.0));
    bp.Q.value = bloom ? 0.9 : 2.8;

    const dur = bloom ? 1.95 : 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(bloom ? 0.24 : 0.08, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.06);
  }

  /** Soft lacquer-tray-on-wood slide hush. */
  playTraySlide(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 1.1);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);

    src.connect(lp).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.3);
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
    this.windFilter = null;
    this.windGain = null;
  }
}
