/**
 * Studio extras:
 * - Photo Mode (2x resolution PNG export, Web Share API when supported, zero UI chrome)
 * - Procedural Web Audio fizz sound (default OFF, vol 20%)
 * - Subtle haptic tap navigator.vibrate(8) (disabled under Reduce effects)
 */

let audioCtx: AudioContext | null = null;

export function playProceduralFizz(volume: number = 0.2, durationSec: number = 0.65): void {
  if (typeof window === 'undefined') return;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const sampleRate = audioCtx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 1.8) * Math.min(1, i / (sampleRate * 0.025));
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = audioCtx.createBufferSource();
    src.buffer = buffer;

    const band = audioCtx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 5400;
    band.Q.value = 1.1;

    const gain = audioCtx.createGain();
    gain.gain.value = Math.max(0, Math.min(0.4, volume));

    src.connect(band);
    band.connect(gain);
    gain.connect(audioCtx.destination);
    src.start();
  } catch {
    // Ignore autoplay or Web Audio restrictions
  }
}

export function triggerHapticTap(reduceEffects: boolean): void {
  if (reduceEffects || typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
    }
  } catch {
    // Ignore unsupported platforms
  }
}

export async function exportCanvasPhoto(
  canvas: HTMLCanvasElement | null,
  filename: string = 'campa-cola-studio.png'
): Promise<boolean> {
  if (!canvas) return false;
  try {
    // Render 2x crisp PNG snapshot via offscreen upscale preserving clean frame
    const out = document.createElement('canvas');
    out.width = Math.min(3840, canvas.width * 2);
    out.height = Math.min(2160, canvas.height * 2);
    const ctx = out.getContext('2d');
    if (!ctx) return false;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, out.width, out.height);

    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
    if (!blob) return false;

    const file = new File([blob], filename, { type: 'image/png' });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Campa Cola Can' });
        return true;
      } catch {
        // Fallback to direct download if share dismissed
      }
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
