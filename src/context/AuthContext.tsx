import React, { createContext, useContext, useState, useEffect } from 'react';
import type { UserProfile } from '../types';
import {
  cacheAvatarAsDataUrl,
  fetchGoogleUserInfoPicture,
  initializeGoogleAuth,
  refreshGoogleAccessToken,
  requestFamilyDriveReadScope,
  signInWithGoogle,
  signOutGoogle
} from '../services/googleAuth';
import { hasGuestData } from '../db';
import { suppressAppLockFor, clearAppLockSuppression } from '../services/biometricAuth';

interface AuthContextType {
  user: UserProfile;
  accessToken: string | null;
  isLoading: boolean;
  isMigrationModalOpen: boolean;
  setIsMigrationModalOpen: (open: boolean) => void;
  hasFamilyDriveReadScope: boolean;
  authorizeFamilyDriveRead: () => Promise<string>;
  refreshAccessToken: (allowInteractive?: boolean) => Promise<string | null>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  continueAsGuest: () => void;
}

const GUEST_USER: UserProfile = {
  email: 'guest',
  name: 'Guest User',
  isGuest: true
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem('scorpio_user_profile');
      if (!saved) return GUEST_USER;
      const parsed = JSON.parse(saved) as UserProfile;
      return {
        ...parsed,
        picture:
          typeof parsed.picture === 'string' && /^(https?:\/\/|data:image\/)/i.test(parsed.picture)
            ? parsed.picture
            : undefined
      };
    } catch {
      return GUEST_USER;
    }
  });

  const [accessToken, setAccessToken] = useState<string | null>(() => {
    return localStorage.getItem('scorpio_access_token') || null;
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isMigrationModalOpen, setIsMigrationModalOpen] = useState(false);
  const [hasFamilyDriveReadScope, setHasFamilyDriveReadScope] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('scorpio_user_profile');
      const parsed = saved ? (JSON.parse(saved) as UserProfile) : GUEST_USER;
      if (parsed.isGuest) return false;
      return localStorage.getItem(`scorpio_family_read_${parsed.email}`) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    initializeGoogleAuth();
  }, []);

  useEffect(() => {
    if (user.isGuest) {
      setHasFamilyDriveReadScope(false);
    } else {
      setHasFamilyDriveReadScope(localStorage.getItem(`scorpio_family_read_${user.email}`) === '1');
    }
  }, [user.email, user.isGuest]);

  // Self-heal and natively cache Google profile photo for already-signed-in users
  useEffect(() => {
    if (user.isGuest) return;
    if (user.picture && user.picture.startsWith('data:image/')) return;
    let cancelled = false;

    (async () => {
      let resolvedPic: string | undefined;
      if (user.picture && /^https?:\/\//i.test(user.picture)) {
        resolvedPic = await cacheAvatarAsDataUrl(user.picture);
      }
      if (!resolvedPic && accessToken) {
        resolvedPic = await fetchGoogleUserInfoPicture(accessToken);
      }
      if (cancelled || !resolvedPic) return;

      setUser((prev) => {
        if (prev.isGuest || prev.picture === resolvedPic) return prev;
        const updated = { ...prev, picture: resolvedPic };
        try {
          localStorage.setItem('scorpio_user_profile', JSON.stringify(updated));
        } catch {
          // Ignore storage write errors
        }
        return updated;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [user.email, user.isGuest, user.picture, accessToken]);

  const authorizeFamilyDriveRead = async (): Promise<string> => {
    if (user.isGuest) {
      throw new Error('Please sign in with Google first.');
    }
    suppressAppLockFor(30000);
    try {
      const newToken = await requestFamilyDriveReadScope(user.email);
      setAccessToken(newToken);
      localStorage.setItem('scorpio_access_token', newToken);
      localStorage.setItem(`scorpio_family_read_${user.email}`, '1');
      setHasFamilyDriveReadScope(true);
      return newToken;
    } finally {
      setTimeout(clearAppLockSuppression, 800);
    }
  };

  const refreshAccessToken = async (allowInteractive: boolean = false): Promise<string | null> => {
    if (user.isGuest) return null;
    if (allowInteractive) {
      suppressAppLockFor(30000);
    }
    try {
      const newToken = await refreshGoogleAccessToken(user.email, allowInteractive);
      if (newToken) {
        setAccessToken(newToken);
        localStorage.setItem('scorpio_access_token', newToken);
        localStorage.setItem(`scorpio_family_read_${user.email}`, '1');
        setHasFamilyDriveReadScope(true);
        return newToken;
      }
      return null;
    } finally {
      if (allowInteractive) {
        setTimeout(clearAppLockSuppression, 800);
      }
    }
  };

  const loginWithGoogle = async () => {
    setIsLoading(true);
    suppressAppLockFor(45000);
    try {
      const res = await signInWithGoogle();
      setUser(res.user);
      setAccessToken(res.accessToken);
      localStorage.setItem('scorpio_user_profile', JSON.stringify(res.user));
      localStorage.setItem('scorpio_access_token', res.accessToken);
      localStorage.setItem(`scorpio_family_read_${res.user.email}`, '1');
      setHasFamilyDriveReadScope(true);

      // Check if guest DB has data that can be migrated
      const hasGuest = await hasGuestData();
      if (hasGuest) {
        setIsMigrationModalOpen(true);
      }
    } catch (err: any) {
      console.error('Login error:', err);
      alert(err.message || 'Google Login failed. Please verify your Google Client ID configuration.');
    } finally {
      setIsLoading(false);
      setTimeout(clearAppLockSuppression, 800);
    }
  };

  const logout = async () => {
    await signOutGoogle();
    setUser(GUEST_USER);
    setAccessToken(null);
    localStorage.removeItem('scorpio_user_profile');
    localStorage.removeItem('scorpio_access_token');
  };

  const continueAsGuest = () => {
    setUser(GUEST_USER);
    setAccessToken(null);
    localStorage.setItem('scorpio_user_profile', JSON.stringify(GUEST_USER));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        isLoading,
        isMigrationModalOpen,
        setIsMigrationModalOpen,
        hasFamilyDriveReadScope,
        authorizeFamilyDriveRead,
        refreshAccessToken,
        loginWithGoogle,
        logout,
        continueAsGuest
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
