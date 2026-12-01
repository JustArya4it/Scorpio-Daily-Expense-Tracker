import { SocialLogin } from '@capgo/capacitor-social-login';
import { Capacitor } from '@capacitor/core';
import type { UserProfile } from '../types';

export interface GoogleAuthResponse {
  user: UserProfile;
  accessToken: string;
}

const GOOGLE_SCOPES = [
  'email',
  'profile',
  'https://www.googleapis.com/auth/drive.file'
];

const FAMILY_READ_SCOPES = [
  ...GOOGLE_SCOPES,
  'https://www.googleapis.com/auth/drive.readonly'
];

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
      return {
        user: {
          email: profile.email || 'user@gmail.com',
          name: profile.name || profile.givenName || 'Google User',
          picture: profile.imageUrl || profile.picture,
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
        }
      });

      webTokenClient.requestAccessToken({ prompt: 'consent' });
    });
  }
}

/**
 * Requests incremental read-only Drive scope so user can fetch shared family summaries
 */
export async function requestFamilyDriveReadScope(loginHintEmail?: string): Promise<string> {
  const clientId = getGoogleClientId();

  if (Capacitor.isNativePlatform()) {
    const res = await SocialLogin.login({
      provider: 'google',
      options: {
        scopes: FAMILY_READ_SCOPES
      }
    });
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

    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: FAMILY_READ_SCOPES.join(' '),
      ...(loginHintEmail ? { hint: loginHintEmail } : {}),
      callback: (tokenResponse: any) => {
        if (tokenResponse.error) {
          return reject(new Error(tokenResponse.error_description || tokenResponse.error));
        }
        resolve(tokenResponse.access_token);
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
