import React, { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Settings as SettingsIcon,
  Cloud,
  Download,
  Upload,
  Trash2,
  LogIn,
  LogOut,
  Smartphone,
  ShieldCheck,
  RefreshCw,
  Database,
  ExternalLink,
  CheckCircle2,
  Info,
  Bell,
  Sun,
  Moon,
  Monitor
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDatabase } from '../context/DatabaseContext';
import { useTheme } from '../context/ThemeContext';
import { exportUserPayload, importUserPayload } from '../db';
import { formatDateTime, getTodayDateString } from '../utils/formatters';
import { BudgetSummaryCard } from '../components/common/BudgetSummaryCard';
import { BudgetDrawerModal } from '../components/common/BudgetDrawerModal';

export const Settings: React.FC = () => {
  const { user, loginWithGoogle, logout, continueAsGuest, isLoading } = useAuth();
  const { syncStatus, triggerSync, db, isOnline } = useDatabase();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const expenses = useLiveQuery(() => db.expenses.toArray(), [db]);
  const [isBudgetOpen, setIsBudgetOpen] = useState(false);

  const todayStr = getTodayDateString();
  const currentMonthSpent = useMemo(() => {
    if (!expenses) return 0;
    const prefix = todayStr.slice(0, 7);
    return expenses.filter(e => e.date?.startsWith(prefix)).reduce((s, e) => s + (e.amount || 0), 0);
  }, [expenses, todayStr]);

  const currentYearSpent = useMemo(() => {
    if (!expenses) return 0;
    const prefix = todayStr.slice(0, 4);
    return expenses.filter(e => e.date?.startsWith(prefix)).reduce((s, e) => s + (e.amount || 0), 0);
  }, [expenses, todayStr]);

  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';
  });

  const handleRequestNotifPermission = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const perm = await Notification.requestPermission();
        setNotifPermission(perm);
        if (perm === 'granted') {
          new Notification('Scorpio Expense Tracker', {
            body: 'Sync notifications enabled! You will be notified when new data syncs.',
            icon: '/favicon.ico'
          });
          setMsg({ text: 'System notifications enabled!', type: 'success' });
        }
      } catch (e: any) {
        console.warn('Could not request notification permission:', e);
      }
    }
  };

  const handleExportBackup = async () => {
    try {
      const payload = await exportUserPayload(user.email);
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Scorpio_Backup_${user.email}_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMsg({ text: 'Backup downloaded successfully!', type: 'success' });
    } catch (err: any) {
      setMsg({ text: 'Backup failed: ' + err.message, type: 'error' });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setMsg(null);
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      if (!payload.expenses && !payload.bills) {
        throw new Error('Invalid Scorpio backup file format.');
      }
      const stats = await importUserPayload(user.email, payload);
      setMsg({ text: `Backup merged successfully! (+${stats.totalNew} new records imported)`, type: 'success' });
      setTimeout(() => window.location.reload(), 1200);
    } catch (err: any) {
      setMsg({ text: 'Import failed: ' + err.message, type: 'error' });
    } finally {
      setImporting(false);
    }
  };

  const handleClearAllData = async () => {
    if (confirm('WARNING: Are you sure you want to erase all local data for this account on this device?')) {
      await db.transaction('rw', db.expenses, db.bills, db.loans, db.deposits, async () => {
        await db.expenses.clear();
        await db.bills.clear();
        await db.loans.clear();
        await db.deposits.clear();
      });
      alert('Local database wiped.');
      window.location.reload();
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-black text-slate-900 dark:text-white">Settings & Vault Sync</h2>
        <p className="text-xs text-slate-500">
          Manage your Gmail account, personal Google Drive backup, offline databases, and Android APK
        </p>
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
            msg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border border-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          {msg.text}
        </div>
      )}

      {/* Theme Appearance Section */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <Monitor className="w-4 h-4 text-emerald-500" /> Theme & Typography (Plus Jakarta Sans)
        </h3>

        <div className="space-y-3">
          <p className="text-xs text-slate-500">
            Choose your interface theme. System Default automatically matches your phone or browser settings.
          </p>

          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setTheme('system')}
              className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between gap-2 ${
                theme === 'system'
                  ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 ring-2 ring-emerald-500/20'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <Monitor className={`w-5 h-5 ${theme === 'system' ? 'text-emerald-500' : 'text-slate-400'}`} />
                {theme === 'system' && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                )}
              </div>
              <div>
                <p className="font-bold text-xs">System Default</p>
                <p className="text-[10px] text-slate-400 mt-0.5">Auto ({resolvedTheme})</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between gap-2 ${
                theme === 'light'
                  ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 ring-2 ring-amber-500/20'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <Sun className={`w-5 h-5 ${theme === 'light' ? 'text-amber-500' : 'text-slate-400'}`} />
                {theme === 'light' && (
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                )}
              </div>
              <div>
                <p className="font-bold text-xs">Light Mode</p>
                <p className="text-[10px] text-slate-400 mt-0.5">Clean & bright</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between gap-2 ${
                theme === 'dark'
                  ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-100 ring-2 ring-indigo-500/20'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <Moon className={`w-5 h-5 ${theme === 'dark' ? 'text-indigo-400' : 'text-slate-400'}`} />
                {theme === 'dark' && (
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                )}
              </div>
              <div>
                <p className="font-bold text-xs">Dark Mode</p>
                <p className="text-[10px] text-slate-400 mt-0.5">OLED friendly</p>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Optional Monthly / Yearly Budget Section */}
      <BudgetSummaryCard
        currentMonthSpent={currentMonthSpent}
        currentYearSpent={currentYearSpent}
        onEditBudget={() => setIsBudgetOpen(true)}
      />

      <BudgetDrawerModal
        isOpen={isBudgetOpen}
        onClose={() => setIsBudgetOpen(false)}
        currentMonthSpent={currentMonthSpent}
        currentYearSpent={currentYearSpent}
      />

      {/* Account Section */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" /> Account & Multi-User Partition
        </h3>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            {user.picture ? (
              <img src={user.picture} alt={user.name} className="w-12 h-12 rounded-full border border-slate-300" />
            ) : (
              <div className="w-12 h-12 rounded-full bg-emerald-600 text-white font-extrabold flex items-center justify-center text-lg">
                {user.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <p className="font-bold text-slate-900 dark:text-white text-base">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
              <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                Database: ScorpioFinanceDB_{user.email.replace(/[^a-z0-9_]/gi, '_')}
              </p>
            </div>
          </div>

          <div>
            {user.isGuest ? (
              <button
                onClick={() => loginWithGoogle()}
                disabled={isLoading}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-md shadow-emerald-600/20"
              >
                <LogIn className="w-4 h-4" />
                Sign in with Gmail
              </button>
            ) : (
              <button
                onClick={() => logout()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-red-50 hover:text-red-600 transition"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Google Drive Two-Way Sync */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <Cloud className="w-4 h-4 text-blue-500" /> Personal Google Drive Backup
        </h3>

        <p className="text-xs text-slate-600 dark:text-slate-400">
          Syncs directly to your own Google Drive folder (<code className="text-emerald-600 font-mono">ScorpioExpenseTracker_Data/finance_data.json</code>).
          No third-party cloud servers ever see your financial data.
        </p>

        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <p className="font-bold text-slate-800 dark:text-slate-200">
              Status: <span className="uppercase text-emerald-600 font-bold">{syncStatus.state}</span>
            </p>
            <p className="text-slate-400">
              Last Synced: {formatDateTime(syncStatus.lastSyncedAt)}
            </p>
            {syncStatus.error && (
              <p className="text-red-500 text-[11px] font-medium">{syncStatus.error}</p>
            )}
          </div>

          <button
            onClick={() => triggerSync()}
            disabled={syncStatus.state === 'syncing' || !isOnline}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition shadow-md shadow-blue-600/20"
          >
            <RefreshCw className={`w-4 h-4 ${syncStatus.state === 'syncing' ? 'animate-spin' : ''}`} />
            {syncStatus.state === 'syncing' ? 'Syncing to Drive...' : 'Sync Now'}
          </button>
        </div>
      </div>

      {/* Sync Notifications Card */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <Bell className="w-4 h-4 text-emerald-500" /> Sync Notifications
        </h3>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
          <div className="space-y-1">
            <p className="font-bold text-slate-800 dark:text-slate-200 text-xs">
              In-App & OS Sync Alerts
            </p>
            <p className="text-xs text-slate-500 max-w-md">
              Scorpio displays an animated banner whenever new expenses, bills, or deposits are downloaded from Google Drive.
            </p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
              Status: {notifPermission === 'granted' ? 'In-App + OS Notifications Enabled' : 'In-App Notifications Active'}
            </p>
          </div>

          {notifPermission === 'default' && (
            <button
              onClick={handleRequestNotifPermission}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm shrink-0"
            >
              <Bell className="w-3.5 h-3.5" />
              Enable System Alerts
            </button>
          )}
        </div>
      </div>

      {/* Manual Local JSON Backup & Restore */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <Database className="w-4 h-4 text-purple-500" /> Offline JSON Export & Import
        </h3>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleExportBackup}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold transition border border-slate-200 dark:border-slate-700"
          >
            <Download className="w-4 h-4" />
            Download Full JSON Backup
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold transition border border-slate-200 dark:border-slate-700"
          >
            <Upload className="w-4 h-4" />
            {importing ? 'Merging...' : 'Restore from JSON File'}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleImportFile}
          />
        </div>
      </div>

      {/* Android & Cloud Build Info */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3 text-xs">
        <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-emerald-500" /> Android App & Cloud Builds
        </h3>
        <p className="text-slate-600 dark:text-slate-400">
          Package ID: <code className="font-mono text-emerald-600 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">com.justarya4it.scorpiodailyexpensetracker</code>
        </p>
        <p className="text-slate-600 dark:text-slate-400">
          GitHub Actions automatically builds the ready-to-install Android APK on every push. You can download the artifact <strong>Scorpio-Daily-Expense-Tracker.apk</strong> directly from your GitHub Actions workflow page.
        </p>
      </div>

      {/* Danger Zone */}
      <div className="p-5 rounded-3xl border border-red-200 dark:border-red-950/60 bg-red-50/20 dark:bg-red-950/20 space-y-3">
        <h3 className="font-bold text-sm text-red-600 uppercase tracking-wider flex items-center gap-2">
          <Trash2 className="w-4 h-4" /> Reset Local Database
        </h3>
        <p className="text-xs text-slate-500">
          Wipes all expenses, bills, loans, and deposits for the currently active user on this browser/device.
        </p>
        <button
          onClick={handleClearAllData}
          className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition shadow-sm"
        >
          Erase Local Data
        </button>
      </div>
    </div>
  );
};
