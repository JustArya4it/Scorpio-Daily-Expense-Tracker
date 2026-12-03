// Synthesizes ultra-smooth, soft notification & call chimes using Web Audio API.
// Uses soft sine envelopes with rounded attacks so there are never clicks or harsh beeps.

let sharedAudioCtx: AudioContext | null = null;
let listenersAttached = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export function isSoundEnabled(): boolean {
  try {
    return localStorage.getItem('scorpio_sounds_enabled') !== 'false';
  } catch {
    return true;
  }
}

export function primeSoundAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {}
}

export function installAudioUnlockListeners(): () => void {
  if (typeof window === 'undefined' || listenersAttached) return () => {};
  listenersAttached = true;
  const unlock = () => {
    primeSoundAudio();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  return () => {
    listenersAttached = false;
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
}

interface SmoothNoteOptions {
  freq: number;
  startOffsetSec?: number;
  attackSec?: number;
  durationSec?: number;
  peakGain?: number;
}

function playSmoothNotes(notes: SmoothNoteOptions[]): void {
  if (!isSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const trigger = () => {
      const now = ctx.currentTime + 0.01;
      for (const note of notes) {
        const start = now + (note.startOffsetSec ?? 0);
        const attack = note.attackSec ?? 0.035;
        const duration = note.durationSec ?? 0.35;
        const peak = note.peakGain ?? 0.06;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(note.freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(peak, start + attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        osc.stop(start + duration + 0.03);
      }
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  } catch {}
}

/** Subtle warm two-note chime when a message is sent */
export function playMessageSentSound(): void {
  playSmoothNotes([
    { freq: 523.25, startOffsetSec: 0, attackSec: 0.02, durationSec: 0.16, peakGain: 0.045 },
    { freq: 659.25, startOffsetSec: 0.065, attackSec: 0.02, durationSec: 0.22, peakGain: 0.05 }
  ]);
}

/** Smooth bell chime when a new message arrives */
export function playMessageReceivedSound(): void {
  playSmoothNotes([
    { freq: 659.25, startOffsetSec: 0, attackSec: 0.025, durationSec: 0.28, peakGain: 0.065 },
    { freq: 783.99, startOffsetSec: 0.09, attackSec: 0.025, durationSec: 0.42, peakGain: 0.07 }
  ]);
}

/** Soft, calm ringback pulse while waiting for peer to pick up */
export function playOutgoingRingSound(): void {
  playSmoothNotes([
    { freq: 523.25, startOffsetSec: 0, attackSec: 0.12, durationSec: 0.72, peakGain: 0.035 },
    { freq: 659.25, startOffsetSec: 0.04, attackSec: 0.12, durationSec: 0.76, peakGain: 0.032 }
  ]);
}

/** Gentle, melodic 3-note chime while an incoming video call is ringing */
export function playIncomingRingSound(): void {
  playSmoothNotes([
    { freq: 523.25, startOffsetSec: 0, attackSec: 0.04, durationSec: 0.45, peakGain: 0.065 },
    { freq: 659.25, startOffsetSec: 0.13, attackSec: 0.04, durationSec: 0.48, peakGain: 0.07 },
    { freq: 783.99, startOffsetSec: 0.26, attackSec: 0.04, durationSec: 0.65, peakGain: 0.075 }
  ]);
}

/** Soft upward chime when call connects */
export function playCallConnectedSound(): void {
  playSmoothNotes([
    { freq: 659.25, startOffsetSec: 0, attackSec: 0.025, durationSec: 0.2, peakGain: 0.055 },
    { freq: 987.77, startOffsetSec: 0.09, attackSec: 0.025, durationSec: 0.34, peakGain: 0.06 }
  ]);
}

/** Soft gentle fade-down chime when call ends */
export function playCallEndedSound(): void {
  playSmoothNotes([
    { freq: 587.33, startOffsetSec: 0, attackSec: 0.025, durationSec: 0.2, peakGain: 0.05 },
    { freq: 440.0, startOffsetSec: 0.1, attackSec: 0.03, durationSec: 0.32, peakGain: 0.045 }
  ]);
}
