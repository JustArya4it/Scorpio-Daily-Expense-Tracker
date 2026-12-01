import React from 'react';
import { Cloud, CloudOff, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../utils/formatters';

export const SyncStatusBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { syncStatus, triggerSync, isOnline } = useDatabase();
  const { user } = useAuth();

  const handleSync = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerSync();
  };

  if (!isOnline) {
    return (
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs font-medium border border-slate-200 dark:border-slate-700">
        <CloudOff className="w-3.5 h-3.5" />
        {!compact && <span>Offline Mode</span>}
      </div>
    );
  }

  if (user.isGuest) {
    return (
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-medium border border-amber-200 dark:border-amber-800/60">
        <span className="w-2 h-2 rounded-full bg-amber-500" />
        {!compact && <span>Guest (Local Only)</span>}
      </div>
    );
  }

  const isSyncing = syncStatus.state === 'syncing';

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={handleSync}
        disabled={isSyncing}
        title={syncStatus.lastSyncedAt ? `Last Synced: ${formatDateTime(syncStatus.lastSyncedAt)}` : 'Sync now with your Google Drive'}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition border ${
          syncStatus.state === 'synced'
            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
            : syncStatus.state === 'error'
            ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800 hover:bg-red-100'
            : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 hover:bg-blue-100'
        }`}
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
        {!compact && (
          <span>
            {isSyncing
              ? 'Syncing...'
              : syncStatus.state === 'synced'
              ? 'Synced to Drive'
              : syncStatus.state === 'error'
              ? (syncStatus.error?.toLowerCase().includes('expired') ? 'Reconnect' : 'Sync Error')
              : 'Sync Now'}
          </span>
        )}
      </button>
    </div>
  );
};
