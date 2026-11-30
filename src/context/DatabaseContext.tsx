import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { getDatabaseForUser, ScorpioDatabase } from '../db';
import { useAuth } from './AuthContext';
import { syncWithGoogleDrive } from '../services/googleDrive';
import type { SyncStatus } from '../types';

interface DatabaseContextType {
  db: ScorpioDatabase;
  syncStatus: SyncStatus;
  triggerSync: (options?: { silent?: boolean }) => Promise<void>;
  scheduleAutoSync: (delayMs?: number) => void;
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

  const isSyncingRef = useRef(false);
  const syncPendingRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);

  // Core sync executor
  const triggerSync = useCallback(async (options?: { silent?: boolean }) => {
    const isSilent = options?.silent ?? false;

    if (!navigator.onLine) {
      if (!isSilent) {
        alert('You are currently offline. Local changes are safely stored and will sync when you reconnect.');
      }
      return;
    }

    if (user.isGuest || !accessToken) {
      if (!isSilent) {
        alert('Please sign in with your Gmail ID to enable Google Drive sync.');
      }
      return;
    }

    if (isSyncingRef.current) {
      syncPendingRef.current = true;
      return;
    }

    isSyncingRef.current = true;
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
      if (!isSilent) {
        alert(`Sync failed: ${err.message || 'Sync failed'}`);
      }
    } finally {
      isSyncingRef.current = false;
      if (syncPendingRef.current) {
        syncPendingRef.current = false;
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
        }
        debounceTimerRef.current = window.setTimeout(() => {
          triggerSync({ silent: true });
        }, 1000);
      }
    }
  }, [user.email, user.isGuest, accessToken]);

  // Debounced auto-sync scheduler for mutations
  const scheduleAutoSync = useCallback((delayMs: number = 2500) => {
    if (user.isGuest || !accessToken || !navigator.onLine) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      triggerSync({ silent: true });
    }, delayMs);
  }, [user.isGuest, accessToken, triggerSync]);

  // 1. Auto-sync on Login / Token available / Email change
  useEffect(() => {
    if (!user.isGuest && accessToken && isOnline) {
      triggerSync({ silent: true });
    }
  }, [user.email, accessToken, isOnline, triggerSync]);

  // 2. Auto-sync on Network Reconnect & App Resume (visibility change / window focus)
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSyncStatus(prev => ({ ...prev, state: prev.lastSyncedAt ? 'synced' : 'idle' }));
      if (!user.isGuest && accessToken) {
        triggerSync({ silent: true });
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus(prev => ({ ...prev, state: 'offline' }));
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !user.isGuest && accessToken && navigator.onLine) {
        triggerSync({ silent: true });
      }
    };

    const handleFocus = () => {
      if (!user.isGuest && accessToken && navigator.onLine) {
        triggerSync({ silent: true });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [user.email, user.isGuest, accessToken, triggerSync]);

  // 3. Dexie Table Hooks: automatically detect additions/edits/deletions and trigger debounced sync
  useEffect(() => {
    if (user.isGuest || !accessToken) return;

    const tables = [db.expenses, db.bills, db.loans, db.deposits];

    const onMutation = () => {
      if (isSyncingRef.current) return;
      scheduleAutoSync(2500);
    };

    tables.forEach(table => {
      try {
        table.hook('creating', onMutation);
        table.hook('updating', onMutation);
        table.hook('deleting', onMutation);
      } catch (err) {
        console.warn('Could not attach table hook:', err);
      }
    });

    return () => {
      tables.forEach(table => {
        try {
          table.hook('creating').unsubscribe(onMutation);
          table.hook('updating').unsubscribe(onMutation);
          table.hook('deleting').unsubscribe(onMutation);
        } catch {
          // ignore cleanup errors
        }
      });
    };
  }, [db, user.isGuest, accessToken, scheduleAutoSync]);

  return (
    <DatabaseContext.Provider value={{ db, syncStatus, triggerSync, scheduleAutoSync, isOnline }}>
      {children}
    </DatabaseContext.Provider>
  );
};

export function useDatabase() {
  const ctx = useContext(DatabaseContext);
  if (!ctx) throw new Error('useDatabase must be used within a DatabaseProvider');
  return ctx;
}
