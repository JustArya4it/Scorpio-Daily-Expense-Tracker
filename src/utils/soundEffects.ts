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

export function isGameSoundEnabled(): boolean {
  try {
    return isSoundEnabled() && localStorage.getItem('scorpio_game_muted') !== 'true';
  } catch {
    return true;
  }
}

export function setGameSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem('scorpio_game_muted', String(muted));
  } catch {}
}

/** Gentle stone placement / move tap */
export function playGameMoveSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 440, startOffsetSec: 0, attackSec: 0.01, durationSec: 0.09, peakGain: 0.04 }
  ]);
}

/** Crisp soft bounce / pellet / capture blip */
export function playGameScoreSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 587.33, startOffsetSec: 0, attackSec: 0.012, durationSec: 0.11, peakGain: 0.045 },
    { freq: 880, startOffsetSec: 0.045, attackSec: 0.012, durationSec: 0.14, peakGain: 0.04 }
  ]);
}

/** Soft dice rattle tick */
export function playGameDiceSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 392, startOffsetSec: 0, attackSec: 0.01, durationSec: 0.07, peakGain: 0.035 },
    { freq: 523.25, startOffsetSec: 0.06, attackSec: 0.01, durationSec: 0.07, peakGain: 0.035 },
    { freq: 659.25, startOffsetSec: 0.12, attackSec: 0.01, durationSec: 0.12, peakGain: 0.045 }
  ]);
}

/** Melodic win / level clear arpeggio */
export function playGameWinSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 523.25, startOffsetSec: 0, attackSec: 0.02, durationSec: 0.2, peakGain: 0.055 },
    { freq: 659.25, startOffsetSec: 0.08, attackSec: 0.02, durationSec: 0.22, peakGain: 0.06 },
    { freq: 783.99, startOffsetSec: 0.16, attackSec: 0.02, durationSec: 0.28, peakGain: 0.065 },
    { freq: 1046.5, startOffsetSec: 0.24, attackSec: 0.02, durationSec: 0.42, peakGain: 0.06 }
  ]);
}

/** Gentle downward game-over tone */
export function playGameOverSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 440, startOffsetSec: 0, attackSec: 0.02, durationSec: 0.18, peakGain: 0.05 },
    { freq: 349.23, startOffsetSec: 0.11, attackSec: 0.02, durationSec: 0.24, peakGain: 0.045 },
    { freq: 293.66, startOffsetSec: 0.22, attackSec: 0.025, durationSec: 0.34, peakGain: 0.04 }
  ]);
}

/** Soft invite chime when a Family friend challenges you */
export function playGameInviteSound(): void {
  if (!isSoundEnabled()) return;
  playSmoothNotes([
    { freq: 587.33, startOffsetSec: 0, attackSec: 0.025, durationSec: 0.24, peakGain: 0.06 },
    { freq: 783.99, startOffsetSec: 0.11, attackSec: 0.025, durationSec: 0.35, peakGain: 0.065 }
  ]);
}

/** Crisp tumbling dice rattle for Ludo & Snakes/Ladders */
export function playLudoDiceRollSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 330, startOffsetSec: 0, attackSec: 0.008, durationSec: 0.06, peakGain: 0.04 },
    { freq: 440, startOffsetSec: 0.05, attackSec: 0.008, durationSec: 0.06, peakGain: 0.045 },
    { freq: 370, startOffsetSec: 0.10, attackSec: 0.008, durationSec: 0.06, peakGain: 0.04 },
    { freq: 523.25, startOffsetSec: 0.15, attackSec: 0.008, durationSec: 0.08, peakGain: 0.05 }
  ]);
}

/** Cheerful bright major-triad fanfare when rolling a 6 in Ludo */
export function playLudoSixSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 523.25, startOffsetSec: 0, attackSec: 0.015, durationSec: 0.14, peakGain: 0.065 },
    { freq: 659.25, startOffsetSec: 0.07, attackSec: 0.015, durationSec: 0.16, peakGain: 0.07 },
    { freq: 783.99, startOffsetSec: 0.14, attackSec: 0.015, durationSec: 0.2, peakGain: 0.075 },
    { freq: 1046.5, startOffsetSec: 0.21, attackSec: 0.015, durationSec: 0.32, peakGain: 0.08 }
  ]);
}

/** Soft pitched tile-step sound for Ludo token block-by-block movement */
export function playLudoStepSound(stepIndex = 0): void {
  if (!isGameSoundEnabled()) return;
  const scale = [392, 440, 493.88, 523.25, 587.33, 659.25];
  const freq = scale[stepIndex % scale.length];
  playSmoothNotes([
    { freq, startOffsetSec: 0, attackSec: 0.008, durationSec: 0.075, peakGain: 0.045 }
  ]);
}

/** Joyful celebration chime when a Ludo token reaches home */
export function playLudoHomeCelebrationSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 523.25, startOffsetSec: 0, attackSec: 0.015, durationSec: 0.16, peakGain: 0.06 },
    { freq: 659.25, startOffsetSec: 0.08, attackSec: 0.015, durationSec: 0.18, peakGain: 0.065 },
    { freq: 783.99, startOffsetSec: 0.16, attackSec: 0.015, durationSec: 0.22, peakGain: 0.07 },
    { freq: 1046.5, startOffsetSec: 0.24, attackSec: 0.015, durationSec: 0.35, peakGain: 0.075 },
    { freq: 1318.5, startOffsetSec: 0.34, attackSec: 0.015, durationSec: 0.45, peakGain: 0.065 }
  ]);
}

/** Arcade laser / blaster shoot sound */
export function playArcadeShootSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 880, startOffsetSec: 0, attackSec: 0.005, durationSec: 0.06, peakGain: 0.035 },
    { freq: 440, startOffsetSec: 0.03, attackSec: 0.005, durationSec: 0.07, peakGain: 0.025 }
  ]);
}

/** Arcade paddle / brick hit sound */
export function playArcadeHitSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 660, startOffsetSec: 0, attackSec: 0.006, durationSec: 0.07, peakGain: 0.04 }
  ]);
}

/** Card flip / tile slide sound */
export function playCardFlipSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 493.88, startOffsetSec: 0, attackSec: 0.008, durationSec: 0.08, peakGain: 0.035 }
  ]);
}

/** Tetris line clear / 2048 merge chime */
export function playLineClearSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 587.33, startOffsetSec: 0, attackSec: 0.012, durationSec: 0.14, peakGain: 0.05 },
    { freq: 880, startOffsetSec: 0.06, attackSec: 0.012, durationSec: 0.22, peakGain: 0.055 }
  ]);
}

/** Connect 4 / Go / Dots drop chip sound */
export function playDropChipSound(): void {
  if (!isGameSoundEnabled()) return;
  playSmoothNotes([
    { freq: 349.23, startOffsetSec: 0, attackSec: 0.008, durationSec: 0.08, peakGain: 0.045 },
    { freq: 293.66, startOffsetSec: 0.04, attackSec: 0.008, durationSec: 0.09, peakGain: 0.035 }
  ]);
}
