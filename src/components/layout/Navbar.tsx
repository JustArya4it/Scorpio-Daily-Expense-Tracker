import React, { useState } from 'react';
import { LogIn, LogOut, Lock, Search, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppLock } from '../../context/AppLockContext';
import { SyncStatusBadge } from '../common/SyncStatusBadge';
import { UserAvatar } from '../common/UserAvatar';
import { QuickAddModal } from '../common/QuickAddModal';
import { GlobalSearchModal } from '../common/GlobalSearchModal';

export const Navbar: React.FC = () => {
  const { user, loginWithGoogle, logout, isLoading } = useAuth();
  const { config: appLockConfig, lockApp } = useAppLock();
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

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

        {/* Right Section: Search + Quick Add + Sync Badge + Lock + Account */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title="Global Search"
            aria-label="Global Search"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsQuickAddOpen(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
            title="Quick Add"
            aria-label="Quick Add"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Quick Add</span>
          </button>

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
              <UserAvatar src={user.picture} name={user.name} sizeClass="w-8 h-8" textSizeClass="text-xs" />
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
      <QuickAddModal isOpen={isQuickAddOpen} onClose={() => setIsQuickAddOpen(false)} />
      <GlobalSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </header>
  );
};
