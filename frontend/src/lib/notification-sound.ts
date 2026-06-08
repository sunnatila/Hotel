/** Lightweight beep generator using the Web Audio API. We don't ship a
 *  static .mp3 because the rest of the app is binary-free and bundling
 *  audio adds nothing for a two-tone notification chirp.
 *
 *  Two-tone (700 Hz then 1000 Hz) sounds like a doorbell — easy to
 *  distinguish from system sounds without being annoying. */

let cachedContext: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  // Some old Safari versions only have webkitAudioContext.
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!cachedContext) cachedContext = new Ctor();
  // Browsers suspend the context until a user gesture. Resume best-effort.
  if (cachedContext.state === "suspended") {
    void cachedContext.resume().catch(() => {});
  }
  return cachedContext;
}

interface BeepOptions {
  /** Frequency in Hz. */
  freq: number;
  /** Duration in ms. */
  duration: number;
  /** Peak volume 0..1. */
  volume?: number;
  /** Delay before starting, in ms. Used to chain tones. */
  delay?: number;
}

function beep({ freq, duration, volume = 0.2, delay = 0 }: BeepOptions): void {
  const ctx = getCtx();
  if (!ctx) return;
  const startTime = ctx.currentTime + delay / 1000;
  const endTime = startTime + duration / 1000;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;

  // Quick attack + decay so it sounds clipped, not buzzy.
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(endTime + 0.05);
}

/** Two-tone "ding-dong" — for new kitchen orders. */
export function playKitchenChime(): void {
  beep({ freq: 880, duration: 140 });
  beep({ freq: 1175, duration: 180, delay: 150 });
}

/** Single sharp tone — for critical alerts. */
export function playAlertTone(): void {
  beep({ freq: 1320, duration: 250, volume: 0.3 });
}
