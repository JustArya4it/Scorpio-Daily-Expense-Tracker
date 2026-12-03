import type { VideoCallSignal } from '../types';
import { normalizeEmail } from './familyMessages';

export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ]
};

export async function createCallMediaStream(
  facingMode: 'user' | 'environment' = 'user'
): Promise<{ stream: MediaStream; videoEnabled: boolean }> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera and microphone are not supported in this browser/WebView.');
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 640 },
        height: { ideal: 480 }
      },
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
    return { stream, videoEnabled: true };
  } catch {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true
      });
      return { stream, videoEnabled: true };
    } catch {
      const audioOnly = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: true
      });
      return { stream: audioOnly, videoEnabled: false };
    }
  }
}

export async function waitForIceGatheringComplete(
  pc: RTCPeerConnection,
  timeoutMs: number = 2500
): Promise<void> {
  if (pc.iceGatheringState === 'complete') return;

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener('icegatheringstatechange', onStateChange);
      window.clearTimeout(timer);
      resolve();
    };

    const onStateChange = () => {
      if (pc.iceGatheringState === 'complete') {
        finish();
      }
    };

    const timer = window.setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', onStateChange);
  });
}

function getLocalCallInboxKey(email: string): string {
  const sanitized = normalizeEmail(email).replace(/[^a-z0-9_]/g, '_') || 'guest';
  return `scorpio_video_signal_inbox_${sanitized}`;
}

export function pushLocalCallSignal(targetEmail: string, signal: VideoCallSignal): void {
  const normalized = normalizeEmail(targetEmail);
  if (!normalized || normalized === 'guest') return;
  try {
    localStorage.setItem(getLocalCallInboxKey(normalized), JSON.stringify(signal));
  } catch {}
}

export function loadLocalCallSignals(myEmail: string): VideoCallSignal[] {
  const normalized = normalizeEmail(myEmail);
  if (!normalized || normalized === 'guest') return [];
  try {
    const raw = localStorage.getItem(getLocalCallInboxKey(normalized));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VideoCallSignal;
    return parsed && parsed.callId ? [parsed] : [];
  } catch {
    return [];
  }
}

export function clearLocalCallSignal(myEmail: string, callId: string): void {
  const normalized = normalizeEmail(myEmail);
  if (!normalized || normalized === 'guest') return;
  try {
    const raw = localStorage.getItem(getLocalCallInboxKey(normalized));
    if (!raw) return;
    const parsed = JSON.parse(raw) as VideoCallSignal;
    if (parsed?.callId === callId) {
      localStorage.removeItem(getLocalCallInboxKey(normalized));
    }
  } catch {}
}
