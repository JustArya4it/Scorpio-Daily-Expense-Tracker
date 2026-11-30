import React, { createContext, useContext, useState, useEffect } from 'react';
import type { UserProfile } from '../types';
import { initializeGoogleAuth, signInWithGoogle, signOutGoogle } from '../services/googleAuth';
import { hasGuestData } from '../db';

interface AuthContextType {
  user: UserProfile;
  accessToken: string | null;
  isLoading: boolean;
  isMigrationModalOpen: boolean;
  setIsMigrationModalOpen: (open: boolean) => void;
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
      return saved ? JSON.parse(saved) : GUEST_USER;
    } catch {
      return GUEST_USER;
    }
  });

  const [accessToken, setAccessToken] = useState<string | null>(() => {
    return localStorage.getItem('scorpio_access_token') || null;
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isMigrationModalOpen, setIsMigrationModalOpen] = useState(false);

  useEffect(() => {
    initializeGoogleAuth();
  }, []);

  const loginWithGoogle = async () => {
    setIsLoading(true);
    try {
      const res = await signInWithGoogle();
      setUser(res.user);
      setAccessToken(res.accessToken);
      localStorage.setItem('scorpio_user_profile', JSON.stringify(res.user));
      localStorage.setItem('scorpio_access_token', res.accessToken);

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
