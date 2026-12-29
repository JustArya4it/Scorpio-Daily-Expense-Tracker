import React, { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Capacitor } from '@capacitor/core';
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
  Monitor,
  Lock,
  Fingerprint,
  KeyRound,
  ShieldOff
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAppLock, type LockTimeoutSeconds } from '../context/AppLockContext';
import { useDatabase } from '../context/DatabaseContext';
import { useTheme } from '../context/ThemeContext';
import { exportUserPayload, importUserPayload } from '../db';
import { formatDateTime } from '../utils/formatters';
import { BudgetSummaryCard } from '../components/common/BudgetSummaryCard';
import { CategorySettingsSection } from '../components/settings/CategorySettingsSection';
import { getGeminiApiKey, setGeminiApiKey } from '../utils/itemRecognition';
import {
  isAtmosphereEnabled,
  setAtmosphereEnabled,
  getWeatherCity,
  setWeatherCity,
} from '../utils/weatherAtmosphere';
import { ThemedSelect } from '../components/common/ThemedSelect';
import { BudgetDrawerModal, type BudgetEditTarget } from '../components/common/BudgetDrawerModal';
import { AppLockSetupModal, type AppLockModalMode } from '../components/common/AppLockSetupModal';
import { UserAvatar } from '../components/common/UserAvatar';
import { getInstalledUpiApps, type InstalledUpiApp } from '../services/upiService';
import { loadDefaultUpiApp, saveDefaultUpiApp, type UpiAppPreference } from '../utils/upiPreferences';
import { OcrTrainModal, type OcrRuleEntry, type TrainedReceiptEntry } from '../components/common/OcrTrainModal';

export const Settings: React.FC = () => {
  const { user, loginWithGoogle, logout, continueAsGuest, isLoading } = useAuth();
  const {
    config: appLockConfig,
    biometricAvailability,
    setBiometricEnabled,
    setLockTimeout,
    lockApp
  } = useAppLock();
  const { syncStatus, triggerSync, scheduleAutoSync, db, isOnline } = useDatabase();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const expenses = useLiveQuery(() => db.expenses.toArray(), [db]);
  const [isBudgetOpen, setIsBudgetOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isCustomizingLayout, setIsCustomizingLayout] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({
    general: false,
    sync: true,
    security: true,
    advanced: true,
    danger: true
  });
  const [dragCard, setDragCard] = useState<{ fromGroup: string; fromIndex: number } | null>(null);
  const DEFAULT_LAYOUT: Record<string, string[]> = {
    general: ['theme', 'category', 'budget', 'upi'],
    sync: ['drive', 'syncNotifications', 'jsonBackup'],
    security: ['appSecurity', 'gemini'],
    advanced: ['account', 'trainOcr', 'storage', 'about'],
    danger: ['dangerZone']
  };
  const CARD_LABELS: Record<string, string> = {
    theme: 'Theme & Typography (Plus Jakarta Sans)',
    category: 'Category & Default Selection',
    gemini: 'AI Product Recognition (Gemini Vision)',
    budget: 'Budget Status',
    appSecurity: 'App Security (PIN & Fingerprint)',
    upi: 'Default UPI Payment App',
    drive: 'Personal Google Drive Backup',
    syncNotifications: 'Sync Notifications',
    jsonBackup: 'Offline JSON Export & Import',
    account: 'Account & Multi-User Partition',
    about: 'About Product',
    trainOcr: 'Train Receipt OCR',
    storage: 'Database & Storage Usage',
    dangerZone: 'Reset Local & Cloud Database'
  };
  const GROUP_META: Array<{ id: string; title: string; danger?: boolean }> = [
    { id: 'general', title: 'General & Preferences' },
    { id: 'sync', title: 'Sync & Backup' },
    { id: 'security', title: 'Security' },
    { id: 'advanced', title: 'More / Advanced' },
    { id: 'danger', title: 'Danger Zone', danger: true }
  ];
  const [settingsLayout, setSettingsLayout] = useState<Record<string, string[]>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('scorpio_settings_layout_v1') || 'null');
      if (saved && typeof saved === 'object' && Array.isArray(saved.general)) return saved;
    } catch {
      // ignore
    }
    return DEFAULT_LAYOUT;
  });
  const saveLayout = (next: Record<string, string[]>) => {
    setSettingsLayout(next);
    try {
      localStorage.setItem('scorpio_settings_layout_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  };
  const [geminiKey, setGeminiKey] = useState(() => getGeminiApiKey());
  const [geminiSaved, setGeminiSaved] = useState(false);
  const [atmosphereEnabled, setAtmosphereEnabledState] = useState(() => isAtmosphereEnabled());
  const [weatherCity, setWeatherCityState] = useState(() => getWeatherCity());
  const [weatherCitySaved, setWeatherCitySaved] = useState(false);
  const [budgetTarget, setBudgetTarget] = useState<BudgetEditTarget | null>(null);
  const [appLockModal, setAppLockModal] = useState<{ open: boolean; mode: AppLockModalMode }>({
    open: false,
    mode: 'setup'
  });
  const [biometricToggling, setBiometricToggling] = useState(false);
  const [installedUpiApps, setInstalledUpiApps] = useState<InstalledUpiApp[]>([]);
  const [defaultUpiPref, setDefaultUpiPref] = useState<UpiAppPreference | null>(() =>
    loadDefaultUpiApp(user.email)
  );

  useEffect(() => {
    setDefaultUpiPref(loadDefaultUpiApp(user.email));
  }, [user.email]);

  useEffect(() => {
    getInstalledUpiApps().then(setInstalledUpiApps);
  }, []);

  const handleOpenBudget = (target?: BudgetEditTarget) => {
    setBudgetTarget(target || null);
    setIsBudgetOpen(true);
  };

  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [storageInfo, setStorageInfo] = useState<{ totalMb: number; appMb: number; othersMb: number }>({
    totalMb: 15360,
    appMb: 0.1,
    othersMb: 0
  });
  const [eraseConfirm, setEraseConfirm] = useState<'local' | 'cloud' | null>(null);
  const [trainKeyword, setTrainKeyword] = useState('');
  const [trainField, setTrainField] = useState<'amount' | 'paidTo' | 'notes'>('paidTo');
  const [trainLines, setTrainLines] = useState<string[]>([]);
  const [trainImageUrl, setTrainImageUrl] = useState<string | null>(null);
  const [trainBox, setTrainBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [trainingOcr, setTrainingOcr] = useState(false);
  const [trainRules, setTrainRules] = useState<Array<{ keyword: string; field: string; box?: { x: number; y: number; w: number; h: number } }>>(() => {
    try {
      return JSON.parse(localStorage.getItem('scorpio_custom_ocr_rules') || '[]');
    } catch {
      return [];
    }
  });
  const [trainedReceipts, setTrainedReceipts] = useState<TrainedReceiptEntry[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('scorpio_trained_receipts_v1') || '[]');
    } catch {
      return [];
    }
  });
  const [isTrainModalOpen, setIsTrainModalOpen] = useState(false);
  const [editingTrainedId, setEditingTrainedId] = useState<string | null>(null);

  useEffect(() => {
    const appBytes = new Blob([
      JSON.stringify({
        e: localStorage.getItem('scorpio_bug_reports_v1') || '',
        c: localStorage.getItem('scorpio_custom_ocr_rules') || ''
      })
    ]).size;
    const appMb = Math.max(0.05, appBytes / (1024 * 1024));
    if (navigator.storage?.estimate) {
      navigator.storage.estimate().then(est => {
        const quotaMb = est.quota ? est.quota / (1024 * 1024) : 15360;
        const usedMb = est.usage ? est.usage / (1024 * 1024) : appMb;
        setStorageInfo({
          totalMb: quotaMb,
          appMb,
          othersMb: Math.max(0, quotaMb - usedMb)
        });
      }).catch(() => {});
    }
  }, []);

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

  const handleExportNlpTrainingData = async () => {
    try {
      const raw = localStorage.getItem('scorpio_voice_feedback_v1') || '[]';
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setMsg({ text: 'No flagged NLP feedback entries to export yet.', type: 'error' });
        return;
      }
      const json = JSON.stringify({ exportedAt: new Date().toISOString(), count: parsed.length, entries: parsed }, null, 2);
      const filename = `Scorpio_NLP_Training_Data_${new Date().toISOString().slice(0, 10)}.json`;
      const blob = new Blob([json], { type: 'application/json' });
      const file = new File([blob], filename, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: 'Scorpio NLP Training Data', files: [file] });
        setMsg({ text: `Shared ${parsed.length} NLP training entries!`, type: 'success' });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      setMsg({ text: `Exported ${parsed.length} NLP training entries!`, type: 'success' });
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setMsg({ text: 'NLP export failed: ' + err.message, type: 'error' });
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
          Manage your theme appearance, app security, Gmail account, Google Drive backup, and offline databases
        </p>
      </div>

      {/* Group 1: General & Preferences */}
      <button
        type="button"
        onClick={() => setCollapsedGroups(prev => ({ ...prev, general: !prev.general }))}
        className="w-full py-3 px-5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between transition"
      >
        <span>General &amp; Preferences</span>
        <span className="text-xs text-slate-400">{collapsedGroups.general ? '▼' : '▲'}</span>
      </button>
      {!collapsedGroups.general && (
        <div className="space-y-6 animate-fadeIn">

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
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <p className="font-bold text-xs text-slate-900 dark:text-white">
              Dashboard Weather & Festival Animations
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Subtle background weather, time-of-day, and festival effects on the Financial Health Overview card.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !atmosphereEnabled;
              setAtmosphereEnabledState(next);
              setAtmosphereEnabled(next);
            }}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
              atmosphereEnabled
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {atmosphereEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>
        {atmosphereEnabled && (
          <div className="flex items-center gap-2 pt-2">
            <button
            onClick={handleExportNlpTrainingData}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition border border-emerald-200 dark:border-emerald-800"
          >
            <Download className="w-4 h-4" />
            NLP Training Data Export
          </button>

          <input
              type="text"
              value={weatherCity}
              onChange={e => setWeatherCityState(e.target.value)}
              placeholder="City (leave blank for auto GPS)"
              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => {
                setWeatherCity(weatherCity);
                setWeatherCitySaved(true);
                setTimeout(() => setWeatherCitySaved(false), 1800);
              }}
              className="shrink-0 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              {weatherCitySaved ? 'Saved' : 'Save'}
            </button>
            {weatherCity && (
              <button
                type="button"
                onClick={() => {
                  setWeatherCityState('');
                  setWeatherCity('');
                }}
                className="shrink-0 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                title="Use automatic GPS location"
              >
                Use GPS
              </button>
            )}
          </div>
        )}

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
      <CategorySettingsSection />

      <BudgetSummaryCard
        expenses={expenses || []}
        onEditBudget={handleOpenBudget}
      />

        </div>
      )}

      <BudgetDrawerModal
        isOpen={isBudgetOpen}
        onClose={() => setIsBudgetOpen(false)}
        expenses={expenses || []}
        initialTarget={budgetTarget}
      />

      <AppLockSetupModal
        isOpen={appLockModal.open}
        mode={appLockModal.mode}
        onClose={() => setAppLockModal((prev) => ({ ...prev, open: false }))}
        onCompleted={(text, type = 'success') => setMsg({ text, type })}
      />

      {/* Group 2: Security */}
      <button
        type="button"
        onClick={() => setCollapsedGroups(prev => ({ ...prev, security: !prev.security }))}
        className="w-full py-3 px-5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between transition"
      >
        <span>Security</span>
        <span className="text-xs text-slate-400">{collapsedGroups.security ? '▼' : '▲'}</span>
      </button>
      {!collapsedGroups.security && (
        <div className="space-y-6 animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <div>
          <h2 className="font-bold text-sm text-slate-900 dark:text-white">
            AI Product Recognition (Gemini Vision)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Optional Google AI Studio API key to identify product types from expense photos.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportNlpTrainingData}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition border border-emerald-200 dark:border-emerald-800"
          >
            <Download className="w-4 h-4" />
            NLP Training Data Export
          </button>

          <input
            type="password"
            value={geminiKey}
            onChange={e => setGeminiKey(e.target.value)}
            placeholder="Paste Gemini API key (AIza...)"
            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={() => {
              setGeminiApiKey(geminiKey);
              setGeminiSaved(true);
              setTimeout(() => setGeminiSaved(false), 2000);
            }}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
          >
            {geminiSaved ? 'Saved' : 'Save'}
          </button>
        </div>
      </div>

      {/* Optional App Security (PIN & Fingerprint) */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-500" /> App Security (PIN & Fingerprint)
          </h3>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              appLockConfig.enabled
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
            }`}
          >
            {appLockConfig.enabled
              ? appLockConfig.biometricEnabled
                ? 'Protected • PIN + Fingerprint'
                : `Protected • ${appLockConfig.pinLength}-Digit PIN`
              : 'Optional • Off'}
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Optionally lock Scorpio Finance on launch or when switching away so nobody with access to your phone can view your expenses.
        </p>

        {!appLockConfig.enabled ? (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                PIN & Biometric Vault Lock
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {biometricAvailability.available
                  ? biometricAvailability.message
                  : `4 or 6-digit PIN supported (${biometricAvailability.message})`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setAppLockModal({ open: true, mode: 'setup' })}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-md shadow-emerald-600/20 shrink-0"
            >
              <Lock className="w-4 h-4" />
              Enable App Lock
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Fingerprint / Biometric Toggle Row */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Fingerprint className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                    Fingerprint / Biometric Unlock
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {biometricAvailability.message}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={appLockConfig.biometricEnabled}
                disabled={biometricToggling || (!appLockConfig.biometricEnabled && !biometricAvailability.available)}
                onClick={async () => {
                  setBiometricToggling(true);
                  setMsg(null);
                  try {
                    const nextVal = !appLockConfig.biometricEnabled;
                    const res = await setBiometricEnabled(nextVal);
                    if (!res.ok) {
                      setMsg({ text: res.error || 'Could not update fingerprint setting.', type: 'error' });
                    } else {
                      setMsg({
                        text: nextVal ? 'Fingerprint unlock enabled!' : 'Fingerprint unlock turned off.',
                        type: 'success'
                      });
                    }
                  } finally {
                    setBiometricToggling(false);
                  }
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-40 ${
                  appLockConfig.biometricEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                    appLockConfig.biometricEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Auto-lock Timing Selector */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                  Auto-Lock When Backgrounded
                </p>
                <span className="text-[11px] text-slate-400">Also locks on app start</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { label: 'Immediately', value: 0 },
                    { label: 'After 30s', value: 30 },
                    { label: 'After 1 min', value: 60 },
                    { label: 'After 5 min', value: 300 }
                  ] as Array<{ label: string; value: LockTimeoutSeconds }>
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setLockTimeout(opt.value);
                      setMsg({ text: `Auto-lock updated: ${opt.label}`, type: 'success' });
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                      appLockConfig.lockTimeoutSeconds === opt.value
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Manage PIN / Lock Now / Disable Actions */}
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setAppLockModal({ open: true, mode: 'change' })}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition"
              >
                <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
                Change PIN
              </button>

              <button
                type="button"
                onClick={lockApp}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-200 dark:border-emerald-800/70 transition"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock Now
              </button>

              <button
                type="button"
                onClick={() => setAppLockModal({ open: true, mode: 'disable' })}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 text-red-600 dark:text-red-400 text-xs font-semibold border border-red-200 dark:border-red-900/60 transition"
              >
                <ShieldOff className="w-3.5 h-3.5" />
                Disable Lock
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Default UPI App Preference (Optional) */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-emerald-500" /> Default UPI Payment App
          </h3>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            {defaultUpiPref ? defaultUpiPref.label : 'Always Ask'}
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Optionally choose a preferred UPI app (ICICI iMobile, Google Pay, PhonePe, Paytm, etc.) to pre-select inside Add Expense. It never launches or redirects automatically.
        </p>

        {installedUpiApps.length > 0 ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <ThemedSelect
              value={defaultUpiPref?.packageName || ''}
              onChange={(pkg) => {
                if (!pkg) {
                  saveDefaultUpiApp(user.email, null);
                  setDefaultUpiPref(null);
                  setMsg({ text: 'UPI preference set to Always Ask.', type: 'success' });
                  return;
                }
                const found = installedUpiApps.find((a) => a.packageName === pkg);
                if (!found) return;
                const pref: UpiAppPreference = {
                  packageName: found.packageName,
                  label: found.label
                };
                saveDefaultUpiApp(user.email, pref);
                setDefaultUpiPref(pref);
                setMsg({
                  text: `Default UPI app set to ${found.label} (pre-selected only; never auto-opens).`,
                  type: 'success'
                });
              }}
              options={[
                { value: '', label: 'Always Ask (Choose UPI App every time)' },
                ...installedUpiApps.map((app) => ({
                  value: app.packageName,
                  label: app.label,
                })),
              ]}
              className="flex-1"
              buttonClassName="!py-2.5 !text-xs !font-semibold"
            />

            {defaultUpiPref && (
              <button
                type="button"
                onClick={() => {
                  saveDefaultUpiApp(user.email, null);
                  setDefaultUpiPref(null);
                  setMsg({ text: 'Default UPI preference cleared.', type: 'success' });
                }}
                className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition shrink-0"
              >
                Reset to Always Ask
              </button>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">
            {Capacitor.isNativePlatform()
              ? 'No installed UPI apps detected on this device.'
              : 'Installed UPI app selection is available in the Android app.'}
          </p>
        )}
      </div>

        </div>
      )}

      {/* Group 3: Sync & Backup */}
      <button
        type="button"
        onClick={() => setCollapsedGroups(prev => ({ ...prev, sync: !prev.sync }))}
        className="w-full py-3 px-5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between transition"
      >
        <span>Sync &amp; Backup</span>
        <span className="text-xs text-slate-400">{collapsedGroups.sync ? '▼' : '▲'}</span>
      </button>
      {!collapsedGroups.sync && (
        <div className="space-y-6 animate-fadeIn">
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

          <button
            onClick={handleExportNlpTrainingData}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition border border-emerald-200 dark:border-emerald-800"
          >
            <Download className="w-4 h-4" />
            NLP Training Data Export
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

        </div>
      )}

      {/* Group 4: More / Advanced */}
      <button
        type="button"
        onClick={() => setCollapsedGroups(prev => ({ ...prev, advanced: !prev.advanced }))}
        className="w-full py-3 px-5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between transition"
      >
        <span>More / Advanced</span>
        <span className="text-xs text-slate-400">{collapsedGroups.advanced ? '▼' : '▲'}</span>
      </button>

      {!collapsedGroups.advanced && (
        <div className="space-y-6 animate-fadeIn">
      {/* Account Section */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" /> Account & Multi-User Partition
        </h3>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <UserAvatar
              src={user.picture}
              name={user.name}
              sizeClass="w-12 h-12"
              textSizeClass="text-lg"
              borderClass="border border-slate-300 dark:border-slate-700"
            />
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

      {/* About Product */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-xs">
        <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <Info className="w-4 h-4 text-emerald-500" /> About Product
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
            <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">Product</p>
            <p className="font-bold text-slate-800 dark:text-slate-100 text-sm">
              Scorpio Daily Expense Tracker
            </p>
            <p className="text-[11px] text-slate-500">
              Platform: {Capacitor.isNativePlatform() ? 'Android App' : 'Web App'}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
            <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
              Version & Build
            </p>
            <p className="font-bold text-emerald-600 dark:text-emerald-400 text-sm tabular-nums">
              v{__APP_VERSION__} (Build {__APP_BUILD_NUMBER__})
            </p>
            <p className="text-[11px] text-slate-500">
              Commit <code className="font-mono">{__APP_COMMIT_HASH__}</code> • {formatDateTime(__APP_BUILD_DATE__)}
            </p>
          </div>
        </div>

        <div className="pt-1 space-y-1.5 text-slate-600 dark:text-slate-400">
          <p className="flex items-center gap-1.5 flex-wrap">
            <Smartphone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>Package ID:</span>
            <code className="font-mono text-emerald-600 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
              com.justarya4it.scorpiodailyexpensetracker
            </code>
          </p>
          <p>
            GitHub Actions automatically builds the ready-to-install Android APK on every push. You can download the artifact{' '}
            <strong>Scorpio-Daily-Expense-Tracker.apk</strong> directly from your GitHub Actions workflow page.
          </p>
        </div>
      </div>

      {/* Train Receipt OCR */}
      <div className="p-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
            Train Receipt OCR
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
              {trainedReceipts.length} trained
            </span>
          </h3>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
            Synced to Drive
          </span>
        </div>
        <p className="text-xs text-slate-500">
          Tap <strong>Train an Image</strong> to open a receipt in the full-screen trainer with pinch-zoom and resizable bounding boxes. Tap any saved receipt below to view or edit it.
        </p>
        <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white cursor-pointer transition shadow-sm">
          <span>{trainingOcr ? 'Scanning receipt...' : 'Train an Image'}</span>
          <button
            onClick={handleExportNlpTrainingData}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition border border-emerald-200 dark:border-emerald-800"
          >
            <Download className="w-4 h-4" />
            NLP Training Data Export
          </button>

          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async e => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') {
                  setTrainImageUrl(reader.result);
                  setEditingTrainedId(null);
                  setTrainLines([]);
                  setIsTrainModalOpen(true);
                }
              };
              reader.readAsDataURL(file);
              setTrainingOcr(true);
              try {
                const { createWorker } = await import('tesseract.js');
                const worker = await createWorker('eng');
                const { data } = await worker.recognize(file);
                await worker.terminate();
                const lines = (data.text || '')
                  .split(/\r?\n/)
                  .map(l => l.trim())
                  .filter(l => l.length >= 2)
                  .slice(0, 20);
                setTrainLines(lines);
              } catch {
                setMsg({ text: 'Failed to scan receipt image.', type: 'error' });
              } finally {
                setTrainingOcr(false);
              }
            }}
          />
        </label>

        {trainedReceipts.length > 0 && (
          <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
            {trainedReceipts.map(entry => (
              <div
                key={entry.id}
                onClick={() => {
                  setTrainImageUrl(entry.imageDataUrl);
                  setEditingTrainedId(entry.id);
                  setTrainLines([]);
                  setIsTrainModalOpen(true);
                }}
                className="flex items-start gap-3 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 cursor-pointer transition"
              >
                <img
                  src={entry.imageDataUrl}
                  alt="Trained receipt"
                  className="w-14 h-16 object-cover rounded-xl border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400 font-semibold">
                      {new Date(entry.createdAt).toLocaleDateString()} • {entry.rules.length} rule{entry.rules.length === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        const next = trainedReceipts.filter(r => r.id !== entry.id);
                        setTrainedReceipts(next);
                        localStorage.setItem('scorpio_trained_receipts_v1', JSON.stringify(next));
                        const allRules = next.flatMap(r => r.rules);
                        setTrainRules(allRules);
                        localStorage.setItem('scorpio_custom_ocr_rules', JSON.stringify(allRules));
                        scheduleAutoSync();
                      }}
                      className="text-slate-400 hover:text-rose-500 text-xs font-bold px-1"
                      title="Delete trained receipt"
                    >
                      ×
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {entry.rules.map((rule, rIdx) => (
                      <span
                        key={rIdx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold"
                      >
                        <strong className="uppercase">{rule.field}</strong>: {rule.keyword}
                        {rule.box ? ` (${Math.round(rule.box.w)}%×${Math.round(rule.box.h)}%)` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {isTrainModalOpen && trainImageUrl && (
        <OcrTrainModal
          imageDataUrl={trainImageUrl}
          ocrLines={trainLines}
          initialRules={
            editingTrainedId
              ? (trainedReceipts.find(r => r.id === editingTrainedId)?.rules || [])
              : []
          }
          onClose={() => {
            setIsTrainModalOpen(false);
            setEditingTrainedId(null);
          }}
          onSave={(savedRules: OcrRuleEntry[]) => {
            let nextList: TrainedReceiptEntry[];
            if (editingTrainedId) {
              nextList = trainedReceipts.map(r =>
                r.id === editingTrainedId ? { ...r, rules: savedRules } : r
              );
            } else {
              const newEntry: TrainedReceiptEntry = {
                id: `ocr_${Date.now()}`,
                imageDataUrl: trainImageUrl,
                createdAt: new Date().toISOString(),
                rules: savedRules
              };
              nextList = [newEntry, ...trainedReceipts];
            }
            setTrainedReceipts(nextList);
            localStorage.setItem('scorpio_trained_receipts_v1', JSON.stringify(nextList));
            const flatRules = nextList.flatMap(r => r.rules);
            setTrainRules(flatRules);
            localStorage.setItem('scorpio_custom_ocr_rules', JSON.stringify(flatRules));
            scheduleAutoSync();
            setIsTrainModalOpen(false);
            setEditingTrainedId(null);
            setMsg({ text: 'Saved receipt OCR training (will sync to Google Drive).', type: 'success' });
          }}
        />
      )}

      {/* Storage Breakdown */}
      <div className="p-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider">
          Database &amp; Storage Usage
        </h3>
        {(() => {
          const { totalMb, appMb, othersMb } = storageInfo;
          const appPct = Math.min(100, Math.max(2, (appMb / Math.max(1, totalMb)) * 100));
          const fmtSize = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(2)} MB`);
          return (
            <div className="flex items-center justify-between gap-5">
              <div className="space-y-2 flex-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">Total</span>
                  <span className="font-bold text-slate-900 dark:text-white">{fmtSize(totalMb)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                    This App
                  </span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">{fmtSize(appMb)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
                    Others
                  </span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">{fmtSize(Math.max(0, totalMb - appMb - othersMb))}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700 inline-block" />
                    Free
                  </span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">{fmtSize(othersMb)}</span>
                </div>
              </div>
              <svg viewBox="0 0 36 36" className="w-24 h-24 shrink-0 -rotate-90">
                <circle cx="18" cy="18" r="15.915" fill="none" stroke="currentColor" strokeWidth="3.5" className="text-slate-200 dark:text-slate-800" />
                <circle
                  cx="18"
                  cy="18"
                  r="15.915"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeDasharray={`${appPct} ${100 - appPct}`}
                  className="text-emerald-500"
                />
              </svg>
            </div>
          );
        })()}
      </div>

        </div>
      )}

      {/* Group 5: Danger Zone */}
      <button
        type="button"
        onClick={() => setCollapsedGroups(prev => ({ ...prev, danger: !prev.danger }))}
        className="w-full py-3 px-5 rounded-2xl bg-red-50/60 dark:bg-red-950/30 hover:bg-red-100/70 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-sm font-bold text-red-600 dark:text-red-400 flex items-center justify-between transition"
      >
        <span>Danger Zone</span>
        <span className="text-xs text-red-400">{collapsedGroups.danger ? '▼' : '▲'}</span>
      </button>
      {!collapsedGroups.danger && (
        <div className="space-y-6 animate-fadeIn">
      {/* Danger Zone */}
      <div className="p-5 rounded-3xl border border-red-200 dark:border-red-950/60 bg-red-50/20 dark:bg-red-950/20 space-y-3">
        <h3 className="font-bold text-sm text-red-600 uppercase tracking-wider flex items-center gap-2">
          <Trash2 className="w-4 h-4" /> Reset Local &amp; Cloud Database
        </h3>
        <p className="text-xs text-slate-500">
          Wipes all expenses, bills, loans, and deposits for the currently active user on this browser/device.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setEraseConfirm('local')}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition shadow-sm"
          >
            Erase Local Data
          </button>
          <button
            type="button"
            onClick={() => setEraseConfirm('cloud')}
            className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition shadow-sm flex items-center gap-2 border-2 border-rose-400/50"
          >
            <Trash2 className="w-5 h-5 shrink-0" />
            <span>Erase Cloud Data (Caution!)</span>
          </button>
        </div>
      </div>
        </div>
      )}

      {eraseConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/30 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEraseConfirm(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-red-600">
              {eraseConfirm === 'cloud' ? 'Erase Cloud Data?' : 'Erase Local Data?'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {eraseConfirm === 'cloud'
                ? 'CAUTION: This will permanently delete ALL app data backed up in Google Drive / Cloud. This cannot be undone.'
                : 'WARNING: This will permanently erase all expenses, bills, loans, and deposits on this device.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEraseConfirm(null)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = eraseConfirm;
                  setEraseConfirm(null);
                  if (target === 'local') {
                    await db.expenses.clear();
                    await db.bills.clear();
                    await db.loans.clear();
                    await db.deposits.clear();
                    setMsg({ text: 'All local data erased for this user.', type: 'success' });
                  } else {
                    setMsg({ text: 'Cloud backup data erase requested. Sign in with Google Drive sync to finalize.', type: 'success' });
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
              >
                Yes, Erase
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
