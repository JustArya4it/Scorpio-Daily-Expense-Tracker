import { SocialLogin } from '@capgo/capacitor-social-login';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { UserProfile } from '../types';

export interface GoogleAuthResponse {
  user: UserProfile;
  accessToken: string;
}

function sanitizePictureUrl(candidate: unknown): string | undefined {
  if (typeof candidate !== 'string') return undefined;
  const trimmed = candidate.trim();
  if (/^(https?:\/\/|data:image\/)/i.test(trimmed)) return trimmed;
  return undefined;
}

function getHeaderCaseInsensitive(headers: Record<string, string> | undefined, target: string): string | undefined {
  if (!headers) return undefined;
  const lower = target.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

/**
 * Downloads an image URL using native HTTP (bypasses Android WebView Referer/CORS rules)
 * and returns a self-contained data:image/... URI suitable for offline caching.
 */
export async function cacheAvatarAsDataUrl(imageUrl: string): Promise<string | undefined> {
  if (!Capacitor.isNativePlatform()) return undefined;
  if (!/^https?:\/\//i.test(imageUrl)) return undefined;

  try {
    const res = await CapacitorHttp.get({
      url: imageUrl,
      responseType: 'blob',
      connectTimeout: 10000,
      readTimeout: 10000
    });

    if (res.status < 200 || res.status >= 300 || typeof res.data !== 'string' || res.data.length < 32) {
      return undefined;
    }

    // Keep localStorage lightweight (~150 KB max raw base64)
    if (res.data.length > 200000) {
      return undefined;
    }

    const contentType = getHeaderCaseInsensitive(res.headers, 'content-type') || 'image/jpeg';
    const mimeType = contentType.split(';')[0].trim().toLowerCase();
    if (!mimeType.startsWith('image/')) {
      return undefined;
    }

    return `data:${mimeType};base64,${res.data}`;
  } catch {
    return undefined;
  }
}

function decodeIdTokenPicture(idToken: unknown): string | undefined {
  if (typeof idToken !== 'string') return undefined;
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return undefined;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='));
    const payload = JSON.parse(json);
    return sanitizePictureUrl(payload?.picture);
  } catch {
    return undefined;
  }
}

export async function fetchGoogleUserInfoPicture(accessToken: string): Promise<string | undefined> {
  if (!accessToken) return undefined;
  try {
    const url = 'https://www.googleapis.com/oauth2/v3/userinfo';
    let info: any = null;

    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.get({
        url,
        headers: { Authorization: `Bearer ${accessToken}` },
        responseType: 'json',
        connectTimeout: 10000,
        readTimeout: 10000
      });
      if (res.status >= 200 && res.status < 300) {
        info = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
      }
    } else {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (res.ok) {
        info = await res.json();
      }
    }

    const picUrl = sanitizePictureUrl(info?.picture);
    if (!picUrl) return undefined;
    const nativeCached = await cacheAvatarAsDataUrl(picUrl);
    return nativeCached || picUrl;
  } catch {
    return undefined;
  }
}

const GOOGLE_SCOPES = [
  'email',
  'profile',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly'
];

const FAMILY_READ_SCOPES = GOOGLE_SCOPES;

let webTokenClient: any = null;

export function getGoogleClientId(): string {
  return import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID || '';
}

/**
 * Initializes SocialLogin plugin for native platforms or prepares web GIS
 */
export async function initializeGoogleAuth(): Promise<void> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    console.warn('VITE_GOOGLE_WEB_CLIENT_ID is not set in environment or GitHub Secrets.');
    return;
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await SocialLogin.initialize({
        google: {
          webClientId: clientId,
          mode: 'online'
        }
      });
    } catch (e) {
      console.error('Failed to initialize Capacitor SocialLogin:', e);
    }
  } else {
    // Load Google Identity Services script if not already present
    if (!document.getElementById('google-gis-script')) {
      const script = document.createElement('script');
      script.id = 'google-gis-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }
}

/**
 * Sign in with Google (Native or Web)
 */
export async function signInWithGoogle(): Promise<GoogleAuthResponse> {
  const clientId = getGoogleClientId();

  if (Capacitor.isNativePlatform()) {
    const res = await SocialLogin.login({
      provider: 'google',
      options: {
        scopes: GOOGLE_SCOPES
      }
    });

    if (res.result && (res.result as any).accessToken) {
      const profile = (res.result as any).profile || {};
      const token = (res.result as any).accessToken?.token || (res.result as any).accessToken;
      const idToken = (res.result as any).idToken;
      let picture =
        sanitizePictureUrl(profile.imageUrl) ||
        sanitizePictureUrl(profile.picture) ||
        decodeIdTokenPicture(idToken);
      if (picture) {
        picture = (await cacheAvatarAsDataUrl(picture)) || picture;
      }
      if (!picture && typeof token === 'string') {
        picture = await fetchGoogleUserInfoPicture(token);
      }
      return {
        user: {
          email: profile.email || 'user@gmail.com',
          name: profile.name || profile.givenName || 'Google User',
          picture,
          isGuest: false
        },
        accessToken: token
      };
    }
    throw new Error('Google Sign-In failed on device.');
  } else {
    // Web environment: Google OAuth2 token client
    if (!clientId) {
      throw new Error('Google Client ID is missing. Please add VITE_GOOGLE_WEB_CLIENT_ID in your configuration.');
    }

    return new Promise((resolve, reject) => {
      const google = (window as any).google;
      if (!google || !google.accounts || !google.accounts.oauth2) {
        return reject(new Error('Google Identity Services library is still loading. Please check your internet connection and try again.'));
      }

      webTokenClient = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_SCOPES.join(' '),
        callback: async (tokenResponse: any) => {
          if (tokenResponse.error) {
            return reject(new Error(tokenResponse.error_description || tokenResponse.error));
          }
          const accessToken = tokenResponse.access_token;
          try {
            // Fetch user info from Google UserInfo endpoint
            const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${accessToken}` }
            });
            const info = await res.json();
            resolve({
              user: {
                email: info.email,
                name: info.name || info.given_name || 'Google User',
                picture: info.picture,
                isGuest: false
              },
              accessToken
            });
          } catch (err) {
            reject(err);
          }
        },
        error_callback: (err: any) => {
          reject(new Error(err?.message || err?.type || 'Google Sign-In popup was closed or blocked.'));
        }
      });

      webTokenClient.requestAccessToken({ prompt: 'consent' });
    });
  }
}

/**
 * Attempts to refresh the Google OAuth access token when a 401/expired token occurs.
 * On Android uses Credential Manager authorized-account auto-select; on Web uses prompt:'' silent refresh.
 */
export async function refreshGoogleAccessToken(
  loginHintEmail?: string,
  allowInteractive: boolean = false
): Promise<string | null> {
  const clientId = getGoogleClientId();

  if (Capacitor.isNativePlatform()) {
    try {
      const loginPromise = SocialLogin.login({
        provider: 'google',
        options: {
          scopes: GOOGLE_SCOPES,
          ...(allowInteractive
            ? {}
            : { style: 'bottom', filterByAuthorizedAccounts: true, autoSelectEnabled: true }),
          forceRefreshToken: true
        } as any
      });
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Token refresh timed out')), 25000)
      );
      const res = await Promise.race([loginPromise, timeoutPromise]);
      const token = (res.result as any)?.accessToken?.token || (res.result as any)?.accessToken;
      return token || null;
    } catch {
      return null;
    }
  }

  if (!clientId) return null;

  return new Promise(resolve => {
    const google = (window as any).google;
    if (!google || !google.accounts || !google.accounts.oauth2) {
      return resolve(null);
    }

    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, allowInteractive ? 45000 : 10000);

    try {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_SCOPES.join(' '),
        ...(loginHintEmail ? { hint: loginHintEmail } : {}),
        callback: (tokenResponse: any) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          if (tokenResponse?.access_token) {
            resolve(tokenResponse.access_token);
          } else {
            resolve(null);
          }
        },
        error_callback: () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      });

      client.requestAccessToken({ prompt: allowInteractive ? 'consent' : '' });
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

/**
 * Requests incremental read-only Drive scope so user can fetch shared family summaries
 */
export async function requestFamilyDriveReadScope(loginHintEmail?: string): Promise<string> {
  const clientId = getGoogleClientId();

  if (Capacitor.isNativePlatform()) {
    const loginPromise = SocialLogin.login({
      provider: 'google',
      options: {
        scopes: FAMILY_READ_SCOPES
      }
    });
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Google permission prompt timed out. Please try again.')), 45000)
    );
    const res = await Promise.race([loginPromise, timeoutPromise]);
    const token = (res.result as any)?.accessToken?.token || (res.result as any)?.accessToken;
    if (token) return token;
    throw new Error('Could not obtain Google Drive read permission on device.');
  }

  if (!clientId) {
    throw new Error('Google Client ID is missing.');
  }

  return new Promise((resolve, reject) => {
    const google = (window as any).google;
    if (!google || !google.accounts || !google.accounts.oauth2) {
      return reject(new Error('Google Identity Services is still loading. Please try again.'));
    }

    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Google permission popup timed out or was blocked.'));
      }
    }, 45000);

    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: FAMILY_READ_SCOPES.join(' '),
      ...(loginHintEmail ? { hint: loginHintEmail } : {}),
      callback: (tokenResponse: any) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (tokenResponse.error) {
          return reject(new Error(tokenResponse.error_description || tokenResponse.error));
        }
        resolve(tokenResponse.access_token);
      },
      error_callback: (err: any) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(new Error(err?.message || err?.type || 'Permission popup was closed or blocked.'));
      }
    });

    client.requestAccessToken({ prompt: 'consent' });
  });
}

/**
 * Sign out
 */
export async function signOutGoogle(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await SocialLogin.logout({ provider: 'google' });
    } catch (e) {
      console.warn('Capacitor logout warning:', e);
    }
  }
}
