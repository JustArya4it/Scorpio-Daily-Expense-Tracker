import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { getDatabaseForUser, ScorpioDatabase } from '../db';
import { useAuth } from './AuthContext';
import { syncWithGoogleDrive } from '../services/googleDrive';
import type { SyncStatus } from '../types';

interface DatabaseContextType {
  db: ScorpioDatabase;
  syncStatus: SyncStatus;
  triggerSync: () => Promise<void>;
  isOnline: boolean;
}

const DatabaseContext = createContext<DatabaseContextType | undefined>(undefined);

export const DatabaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, accessToken } = useAuth();
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const db = useMemo(() => {
    return getDatabaseForUser(user.email);
  }, [user.email]);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => {
    const saved = localStorage.getItem(`scorpio_last_synced_${user.email}`);
    return {
      state: navigator.onLine ? (saved ? 'synced' : 'idle') : 'offline',
      lastSyncedAt: saved || null
    };
  });

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSyncStatus(prev => ({ ...prev, state: prev.lastSyncedAt ? 'synced' : 'idle' }));
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus(prev => ({ ...prev, state: 'offline' }));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const triggerSync = async () => {
    if (!navigator.onLine) {
      alert('You are currently offline. Local changes are safely stored and will sync when you reconnect.');
      return;
    }

    if (user.isGuest || !accessToken) {
      alert('Please sign in with your Gmail ID to enable Google Drive sync.');
      return;
    }

    setSyncStatus(prev => ({ ...prev, state: 'syncing', error: undefined }));
    try {
      const res = await syncWithGoogleDrive(user.email, accessToken);
      setSyncStatus({
        state: 'synced',
        lastSyncedAt: res.syncedAt,
        error: undefined
      });
    } catch (err: any) {
      console.error('Sync failed:', err);
      setSyncStatus(prev => ({
        ...prev,
        state: 'error',
        error: err.message || 'Sync failed'
      }));
    }
  };

  return (
    <DatabaseContext.Provider value={{ db, syncStatus, triggerSync, isOnline }}>
      {children}
    </DatabaseContext.Provider>
  );
};

export function useDatabase() {
  const ctx = useContext(DatabaseContext);
  if (!ctx) throw new Error('useDatabase must be used within a DatabaseProvider');
  return ctx;
}
