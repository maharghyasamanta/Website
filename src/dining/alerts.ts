/**
 * Optional chime via Web Audio API (no external audio assets).
 * Only called when the user explicitly toggles sound alerts ON.
 */
export function playOrderChime(): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    playTone(587.33, now, 0.24, 0.09); // D5
    playTone(880, now + 0.14, 0.34, 0.08); // A5
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Audio playback unavailable or blocked
  }
}

export function canUseBrowserNotifications(): boolean {
  return typeof window !== 'undefined' && typeof window.Notification === 'function';
}

export async function requestBrowserNotificationPermission(): Promise<boolean> {
  if (!canUseBrowserNotifications()) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    const res = await Notification.requestPermission();
    return res === 'granted';
  } catch {
    return false;
  }
}

export function showBrowserNotification(title: string, body: string): void {
  if (!canUseBrowserNotifications()) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body });
  } catch {
    // Ignore notification restrictions
  }
}
