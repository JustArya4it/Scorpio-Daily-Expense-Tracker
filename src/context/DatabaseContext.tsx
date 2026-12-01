import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { getDatabaseForUser, ScorpioDatabase } from '../db';
import { useAuth } from './AuthContext';
import {
  fetchIncomingPermissionRequestsFromDrive,
  fetchSharedFamilySummariesFromDrive,
  syncWithGoogleDrive
} from '../services/googleDrive';
import { loadBudgetConfig, saveBudgetConfig } from '../utils/budget';
import {
  decodePermissionRequestToken,
  loadFamilyConfig,
  loadLocalPermissionRequests,
  removeLocalPermissionRequest,
  saveFamilyConfig
} from '../utils/familySharing';
import type {
  BudgetConfig,
  FamilyConfig,
  FamilyPermissionRequest,
  SyncStatus,
  SyncNotification
} from '../types';

interface DatabaseContextType {
  db: ScorpioDatabase;
  syncStatus: SyncStatus;
  syncNotification: SyncNotification | null;
  dismissSyncNotification: () => void;
  triggerSync: (options?: { silent?: boolean }) => Promise<void>;
  scheduleAutoSync: (delayMs?: number) => void;
  isOnline: boolean;
  budgetConfig: BudgetConfig | null;
  updateBudgetConfig: (next: BudgetConfig | null) => void;
  familyConfig: FamilyConfig;
  updateFamilyConfig: (next: FamilyConfig) => void;
  incomingPermissionRequest: FamilyPermissionRequest | null;
  dismissIncomingPermissionRequest: (req: FamilyPermissionRequest) => void;
  checkIncomingPermissionRequests: (overrideToken?: string) => Promise<void>;
}

const DatabaseContext = createContext<DatabaseContextType | undefined>(undefined);

export const DatabaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, accessToken, hasFamilyDriveReadScope } = useAuth();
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

  const [syncNotification, setSyncNotification] = useState<SyncNotification | null>(null);
  const dismissSyncNotification = useCallback(() => {
    setSyncNotification(null);
  }, []);

  const [budgetConfig, setBudgetConfig] = useState<BudgetConfig | null>(() => loadBudgetConfig(user.email));
  const [familyConfig, setFamilyConfig] = useState<FamilyConfig>(() => loadFamilyConfig(user.email));
  const [incomingPermissionRequest, setIncomingPermissionRequest] = useState<FamilyPermissionRequest | null>(null);

  const filterFirstActionableRequest = useCallback(
    (candidates: FamilyPermissionRequest[], cfg: FamilyConfig): FamilyPermissionRequest | null => {
      const agreedEmails = new Set(
        cfg.grantedShares.filter(s => s.agreed).map(s => s.viewerEmail.toLowerCase().trim())
      );
      const dismissed = new Set((cfg.dismissedRequestIds || []).map(x => x.toLowerCase()));

      for (const req of candidates) {
        const reqEmail = req.requesterEmail.toLowerCase().trim();
        if (!user.isGuest && reqEmail === user.email.toLowerCase().trim()) continue;
        if (agreedEmails.has(reqEmail)) continue;
        if (dismissed.has(reqEmail) || dismissed.has(req.id.toLowerCase())) continue;
        return req;
      }
      return null;
    },
    [user.email, user.isGuest]
  );

  const checkIncomingPermissionRequests = useCallback(
    async (overrideToken?: string) => {
      const cfg = loadFamilyConfig(user.email);
      const candidates: FamilyPermissionRequest[] = [];

      // 1. Check URL ?famReq= parameter (works via WhatsApp / Share link)
      try {
        const href = window.location.href;
        if (href.includes('famReq=')) {
          const decoded = decodePermissionRequestToken(href);
          if (decoded) {
            if (user.isGuest || decoded.targetEmail.toLowerCase() === user.email.toLowerCase()) {
              candidates.push({ ...decoded, source: 'link' });
            }
          }
        }
      } catch {}

      // 2. Check local inbox (for multi-account testing on same device)
      if (!user.isGuest) {
        candidates.push(...loadLocalPermissionRequests(user.email));
      }

      // 3. Check Google Drive shared requests if Drive read scope is active
      const tokenToUse = overrideToken || accessToken;
      if (!user.isGuest && tokenToUse && navigator.onLine && (hasFamilyDriveReadScope || overrideToken)) {
        try {
          const driveReqs = await fetchIncomingPermissionRequestsFromDrive(tokenToUse, user.email);
          candidates.push(...driveReqs);
        } catch {}
      }

      const actionable = filterFirstActionableRequest(candidates, cfg);
      setIncomingPermissionRequest(actionable);
    },
    [user.email, user.isGuest, accessToken, hasFamilyDriveReadScope, filterFirstActionableRequest]
  );

  const dismissIncomingPermissionRequest = useCallback(
    (req: FamilyPermissionRequest) => {
      const cfg = loadFamilyConfig(user.email);
      const dismissed = new Set(cfg.dismissedRequestIds || []);
      dismissed.add(req.requesterEmail.toLowerCase().trim());
      dismissed.add(req.id);
      const updated: FamilyConfig = {
        ...cfg,
        dismissedRequestIds: Array.from(dismissed),
        updatedAt: new Date().toISOString()
      };
      saveFamilyConfig(user.email, updated);
      setFamilyConfig(updated);
      removeLocalPermissionRequest(user.email, req.requesterEmail);
      setIncomingPermissionRequest(null);

      // Clean famReq query param from hash/URL if present
      try {
        if (window.location.href.includes('famReq=')) {
          window.history.replaceState(null, '', window.location.pathname + '#/family');
        }
      } catch {}
    },
    [user.email]
  );

  useEffect(() => {
    setBudgetConfig(loadBudgetConfig(user.email));
    setFamilyConfig(loadFamilyConfig(user.email));
    checkIncomingPermissionRequests();

    const onHashChange = () => {
      checkIncomingPermissionRequests();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [user.email, checkIncomingPermissionRequests]);

  // Auto-dismiss sync notification after 7 seconds
  useEffect(() => {
    if (syncNotification) {
      const timer = setTimeout(() => {
        setSyncNotification(null);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [syncNotification]);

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
      const res = await syncWithGoogleDrive(user.email, accessToken, user.name);
      setBudgetConfig(loadBudgetConfig(user.email));
      let refreshedFamily = loadFamilyConfig(user.email);

      // Silently re-verify agreed family summaries on Drive so revoked permissions disappear immediately
      if (hasFamilyDriveReadScope && refreshedFamily.connections.length > 0) {
        try {
          const famSync = await fetchSharedFamilySummariesFromDrive(
            accessToken,
            user.email,
            refreshedFamily.connections
          );
          if (famSync.matchedCount > 0 || famSync.revokedCount > 0) {
            refreshedFamily = {
              ...refreshedFamily,
              connections: famSync.connections,
              updatedAt: new Date().toISOString()
            };
            saveFamilyConfig(user.email, refreshedFamily);
          }
        } catch {}
      }

      setFamilyConfig(refreshedFamily);
      checkIncomingPermissionRequests();
      setSyncStatus({
        state: 'synced',
        lastSyncedAt: res.syncedAt,
        error: undefined
      });

      // Notify if new items were synced from cloud
      if (res.importedStats && res.importedStats.totalNew > 0) {
        const parts: string[] = [];
        if (res.importedStats.newExpenses > 0) {
          parts.push(`${res.importedStats.newExpenses} new expense${res.importedStats.newExpenses > 1 ? 's' : ''}`);
        }
        if (res.importedStats.newBills > 0) {
          parts.push(`${res.importedStats.newBills} new bill${res.importedStats.newBills > 1 ? 's' : ''}`);
        }
        if (res.importedStats.newLoans > 0) {
          parts.push(`${res.importedStats.newLoans} new loan${res.importedStats.newLoans > 1 ? 's' : ''}`);
        }
        if (res.importedStats.newDeposits > 0) {
          parts.push(`${res.importedStats.newDeposits} new deposit${res.importedStats.newDeposits > 1 ? 's' : ''}`);
        }

        const msg = `Synced ${parts.join(', ')} from Google Drive.`;
        setSyncNotification({
          id: Date.now().toString(),
          title: 'Cloud Data Synced',
          message: msg,
          stats: res.importedStats,
          recentExpenses: res.importedStats.recentExpenses || [],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        });

        // Trigger native notification if permission is granted
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            const expenseSummary = (res.importedStats.recentExpenses || [])
              .slice(0, 3)
              .map(e => `• ${e.category}: ₹${e.amount}${e.notes ? ` (${e.notes})` : ''}`)
              .join('\n');
            const notifBody = expenseSummary ? `${msg}\n${expenseSummary}` : msg;

            new Notification('Scorpio Expense Tracker', {
              body: notifBody,
              icon: '/favicon.ico'
            });
          } catch {}
        }
      }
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

  const updateBudgetConfig = useCallback((next: BudgetConfig | null) => {
    saveBudgetConfig(user.email, next);
    setBudgetConfig(loadBudgetConfig(user.email));
    scheduleAutoSync(1500);
  }, [user.email, scheduleAutoSync]);

  const updateFamilyConfig = useCallback((next: FamilyConfig) => {
    const stamped: FamilyConfig = { ...next, updatedAt: new Date().toISOString() };
    saveFamilyConfig(user.email, stamped);
    setFamilyConfig(stamped);
    scheduleAutoSync(1500);
  }, [user.email, scheduleAutoSync]);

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
    <DatabaseContext.Provider
      value={{
        db,
        syncStatus,
        syncNotification,
        dismissSyncNotification,
        triggerSync,
        scheduleAutoSync,
        isOnline,
        budgetConfig,
        updateBudgetConfig,
        familyConfig,
        updateFamilyConfig,
        incomingPermissionRequest,
        dismissIncomingPermissionRequest,
        checkIncomingPermissionRequests
      }}
    >
      {children}
    </DatabaseContext.Provider>
  );
};

export function useDatabase() {
  const ctx = useContext(DatabaseContext);
  if (!ctx) throw new Error('useDatabase must be used within a DatabaseProvider');
  return ctx;
}
