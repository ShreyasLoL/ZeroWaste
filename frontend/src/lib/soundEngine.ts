/**
 * Lightweight synthesized Web Audio API feedback engine.
 * Requires zero external audio assets, silently no-ops in headless/SSR environments,
 * and respects the user's persisted sound preference.
 */

export type SoundCue =
  | 'tap'
  | 'step'
  | 'success'
  | 'alert'
  | 'themeLight'
  | 'themeDark'
  | 'soundOn';

let sharedAudioCtx: AudioContext | null = null;
let soundEnabledCache = true;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function setSoundEngineEnabled(enabled: boolean): void {
  soundEnabledCache = enabled;
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  delaySec: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
): void {
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export function playSoundCue(cue: SoundCue, force: boolean = false): void {
  if (!soundEnabledCache && !force) return;
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    cue === 'tap'
  ) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (cue) {
      case 'tap':
        playTone(ctx, 520, 440, 0.035, 0, 0.025, 'triangle');
        break;
      case 'step':
        playTone(ctx, 587.33, 659.25, 0.065, 0, 0.038, 'sine');
        break;
      case 'success':
        // Warm fifth interval (C5 -> G5)
        playTone(ctx, 523.25, 523.25, 0.14, 0, 0.048, 'sine');
        playTone(ctx, 783.99, 783.99, 0.18, 0.07, 0.045, 'triangle');
        break;
      case 'alert':
        // Gentle muted two-note warning
        playTone(ctx, 349.23, 329.63, 0.11, 0, 0.045, 'triangle');
        playTone(ctx, 293.66, 277.18, 0.14, 0.09, 0.04, 'triangle');
        break;
      case 'themeDark':
        // Descending twilight chime
        playTone(ctx, 659.25, 493.88, 0.14, 0, 0.04, 'sine');
        playTone(ctx, 392.0, 329.63, 0.18, 0.06, 0.035, 'triangle');
        break;
      case 'themeLight':
        // Ascending morning chime
        playTone(ctx, 440.0, 587.33, 0.13, 0, 0.038, 'sine');
        playTone(ctx, 659.25, 783.99, 0.17, 0.06, 0.04, 'triangle');
        break;
      case 'soundOn':
        playTone(ctx, 587.33, 880.0, 0.11, 0, 0.04, 'sine');
        break;
    }
  } catch {
    // Ignore audio context timing errors
  }
}
