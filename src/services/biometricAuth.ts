import { Capacitor, registerPlugin } from '@capacitor/core';

export interface BiometricAvailability {
  available: boolean;
  hasEnrolled: boolean;
  biometryType: 'fingerprint' | 'biometric' | 'none';
  message: string;
  isNative: boolean;
}

export interface BiometricAuthResult {
  authenticated: boolean;
  cancelled?: boolean;
  errorCode?: number;
  errorMessage?: string;
}

interface ScorpioBiometricNativePlugin {
  isAvailable(): Promise<{
    available: boolean;
    hasEnrolled: boolean;
    statusCode?: number;
    biometryType?: 'fingerprint' | 'biometric' | 'none';
    message?: string;
  }>;
  authenticate(options: {
    title?: string;
    subtitle?: string;
    negativeButtonText?: string;
  }): Promise<BiometricAuthResult>;
  addListener(
    eventName: 'appLifecycle',
    listenerFunc: (data: { state: 'background' | 'foreground'; timestamp: number }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const ScorpioBiometric = Capacitor.isNativePlatform()
  ? registerPlugin<ScorpioBiometricNativePlugin>('ScorpioBiometric')
  : null;

// Temporary suppression window so in-app OS pickers / Google OAuth / BiometricPrompt
// do not accidentally trigger background app-lock.
let lockSuppressedUntil = 0;

export function suppressAppLockFor(durationMs: number = 15000): void {
  const nextUntil = Date.now() + Math.max(0, durationMs);
  if (nextUntil > lockSuppressedUntil) {
    lockSuppressedUntil = nextUntil;
  }
}

export function clearAppLockSuppression(): void {
  lockSuppressedUntil = 0;
}

export function isAppLockSuppressed(): boolean {
  return Date.now() < lockSuppressedUntil;
}

export async function checkBiometricAvailability(): Promise<BiometricAvailability> {
  if (ScorpioBiometric) {
    try {
      const res = await ScorpioBiometric.isAvailable();
      return {
        available: Boolean(res.available),
        hasEnrolled: Boolean(res.hasEnrolled),
        biometryType: res.biometryType || (res.available ? 'fingerprint' : 'none'),
        message:
          res.message ||
          (res.available ? 'Fingerprint / Biometric unlock ready' : 'Biometric unlock unavailable'),
        isNative: true
      };
    } catch (err: any) {
      return {
        available: false,
        hasEnrolled: false,
        biometryType: 'none',
        message: err?.message || 'Unable to query native biometric hardware',
        isNative: true
      };
    }
  }

  // Web / Browser fallback check via WebAuthn platform authenticator
  try {
    if (
      typeof window !== 'undefined' &&
      window.isSecureContext &&
      'PublicKeyCredential' in window &&
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
    ) {
      const platformAvailable =
        await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      return {
        available: platformAvailable,
        hasEnrolled: platformAvailable,
        biometryType: platformAvailable ? 'biometric' : 'none',
        message: platformAvailable
          ? 'Device biometric (Touch ID / Windows Hello / Fingerprint) ready'
          : 'Biometric hardware not available in this browser — PIN unlock is active',
        isNative: false
      };
    }
  } catch {
    // Ignore WebAuthn check errors
  }

  return {
    available: false,
    hasEnrolled: false,
    biometryType: 'none',
    message: 'Biometric unlock requires Android app or a supported secure browser',
    isNative: false
  };
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(base64url: string): Uint8Array {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytes;
}

/**
 * Registers a local WebAuthn platform biometric credential for web browsers (non-native).
 */
export async function enrollWebBiometric(userEmail: string): Promise<string | null> {
  if (Capacitor.isNativePlatform()) return null;
  if (
    typeof window === 'undefined' ||
    !window.isSecureContext ||
    !('PublicKeyCredential' in window) ||
    !navigator.credentials
  ) {
    return null;
  }

  suppressAppLockFor(20000);
  try {
    const challenge = randomBytes(32);
    const userId = new TextEncoder().encode(userEmail || 'guest');
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge.buffer as ArrayBuffer,
        rp: { name: 'Scorpio Finance' },
        user: {
          id: userId,
          name: userEmail || 'guest',
          displayName: userEmail || 'Scorpio User'
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 }
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred'
        },
        timeout: 60000
      }
    })) as PublicKeyCredential | null;

    if (!credential) return null;
    return bufferToBase64Url(credential.rawId);
  } finally {
    setTimeout(clearAppLockSuppression, 600);
  }
}

export async function authenticateWithBiometric(options?: {
  title?: string;
  subtitle?: string;
  negativeButtonText?: string;
  webCredentialId?: string;
}): Promise<BiometricAuthResult> {
  suppressAppLockFor(30000);
  try {
    if (ScorpioBiometric) {
      return await ScorpioBiometric.authenticate({
        title: options?.title || 'Unlock Scorpio Finance',
        subtitle: options?.subtitle || 'Verify your fingerprint to continue',
        negativeButtonText: options?.negativeButtonText || 'Use PIN'
      });
    }

    // WebAuthn local platform verification
    if (
      options?.webCredentialId &&
      typeof window !== 'undefined' &&
      window.isSecureContext &&
      'PublicKeyCredential' in window &&
      navigator.credentials
    ) {
      try {
        const challenge = randomBytes(32);
        const credBytes = base64UrlToUint8Array(options.webCredentialId);
        const assertion = await navigator.credentials.get({
          publicKey: {
            challenge: challenge.buffer as ArrayBuffer,
            allowCredentials: [
              {
                type: 'public-key',
                id: credBytes.buffer as ArrayBuffer,
                transports: ['internal']
              }
            ],
            userVerification: 'required',
            timeout: 60000
          }
        });
        return {
          authenticated: Boolean(assertion),
          cancelled: !assertion
        };
      } catch (err: any) {
        const cancelled = err?.name === 'AbortError' || err?.name === 'NotAllowedError';
        return {
          authenticated: false,
          cancelled,
          errorMessage: err?.message || 'Biometric verification failed'
        };
      }
    }

    return {
      authenticated: false,
      cancelled: false,
      errorMessage: 'Biometric unlock is not available on this platform.'
    };
  } finally {
    setTimeout(clearAppLockSuppression, 800);
  }
}

export async function addNativeLifecycleListener(
  callback: (state: 'background' | 'foreground') => void
): Promise<() => void> {
  if (!ScorpioBiometric) {
    return () => {};
  }
  const handle = await ScorpioBiometric.addListener('appLifecycle', (data) => {
    if (data?.state === 'background' || data?.state === 'foreground') {
      callback(data.state);
    }
  });
  return () => {
    handle.remove().catch(() => {});
  };
}

export function generatePinSalt(): string {
  const bytes = randomBytes(16);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Pure-JS SHA-256 fallback used only when crypto.subtle is unavailable (e.g. non-HTTPS preview).
 */
function sha256Fallback(message: string): string {
  const utf8 = unescape(encodeURIComponent(message));
  const bytes = new Uint8Array(utf8.length);
  for (let i = 0; i < utf8.length; i++) bytes[i] = utf8.charCodeAt(i);

  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const W = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, W[i - 15]) ^ rotr(18, W[i - 15]) ^ (W[i - 15] >>> 3);
      const s1 = rotr(17, W[i - 2]) ^ rotr(19, W[i - 2]) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H, (x) => x.toString(16).padStart(8, '0')).join('');
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const input = `scorpio-lock-v1:${salt}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return sha256Fallback(input);
}

export async function verifyPinHash(pin: string, salt: string, expectedHash: string): Promise<boolean> {
  if (!salt || !expectedHash) return false;
  const candidate = await hashPin(pin, salt);
  if (candidate.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}
