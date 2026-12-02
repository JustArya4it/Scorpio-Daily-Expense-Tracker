import React from 'react';
import { LogIn, LogOut, User, ShieldCheck, Sun, Moon, Monitor, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useAppLock } from '../../context/AppLockContext';
import { SyncStatusBadge } from '../common/SyncStatusBadge';

export const Navbar: React.FC = () => {
  const { user, loginWithGoogle, logout, isLoading } = useAuth();
  const { theme, resolvedTheme, cycleTheme } = useTheme();
  const { config: appLockConfig, lockApp } = useAppLock();

  return (
    <header className="sticky top-0 z-30 w-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition safe-area-pt">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-white text-xl shadow-md shadow-emerald-600/20">
            🦂
          </div>
          <div>
            <h1 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white leading-tight">
              Scorpio <span className="text-emerald-500 font-medium">Finance</span>
            </h1>
            <p className="text-[10px] text-slate-500 hidden sm:block">Offline-First Personal Vault</p>
          </div>
        </div>

        {/* Right Section: Sync Badge + Theme + Account */}
        <div className="flex items-center gap-2 sm:gap-3">
          <SyncStatusBadge />

          {appLockConfig.enabled && (
            <button
              type="button"
              onClick={lockApp}
              className="p-2 rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition border border-transparent hover:border-emerald-200 dark:hover:border-emerald-800"
              title="Lock App Now"
              aria-label="Lock App Now"
            >
              <Lock className="w-4 h-4" />
            </button>
          )}

          {/* Theme Mode Button (System / Dark / Light) */}
          <button
            onClick={cycleTheme}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
            title={`Current Theme: ${theme === 'system' ? 'System Default (' + resolvedTheme + ')' : theme}. Click to switch.`}
            aria-label="Toggle Theme"
          >
            {theme === 'system' ? (
              <Monitor className="w-4 h-4 text-emerald-500" />
            ) : resolvedTheme === 'dark' ? (
              <Moon className="w-4 h-4 text-indigo-400" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
          </button>

          {user.isGuest ? (
            <button
              onClick={() => loginWithGoogle()}
              disabled={isLoading}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition shadow-emerald-600/20"
            >
              <LogIn className="w-4 h-4" />
              <span className="hidden sm:inline">Sign in with Gmail</span>
              <span className="sm:hidden">Login</span>
            </button>
          ) : (
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200 dark:border-slate-700">
              {user.picture ? (
                <img
                  src={user.picture}
                  alt={user.name}
                  className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 object-cover"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-xs font-bold">
                  {user.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="hidden md:block text-left">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-tight truncate max-w-[120px]">
                  {user.name}
                </p>
                <p className="text-[10px] text-slate-400 truncate max-w-[120px]">{user.email}</p>
              </div>
              <button
                onClick={() => logout()}
                className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
