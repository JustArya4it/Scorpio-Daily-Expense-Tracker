import React, { useEffect, useRef, useState } from 'react';
import { LogIn, LogOut, Lock, Search, Bug } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppLock } from '../../context/AppLockContext';
import { SyncStatusBadge } from '../common/SyncStatusBadge';
import { UserAvatar } from '../common/UserAvatar';
import { GlobalSearchModal } from '../common/GlobalSearchModal';
import { BugReportModal } from '../common/BugReportModal';

export const Navbar: React.FC = () => {
  const { user, loginWithGoogle, logout, isLoading } = useAuth();
  const { config: appLockConfig, lockApp } = useAppLock();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isBugOpen, setIsBugOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isProfileMenuOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [isProfileMenuOpen]);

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

        {/* Right Section: Search + Sync Icon + Lock + Account */}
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
            onClick={() => setIsBugOpen(true)}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 transition"
            title="Report Bug / Feedback"
            aria-label="Report Bug / Feedback"
          >
            <Bug className="w-4 h-4" />
          </button>

          <SyncStatusBadge compact />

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
            <div ref={profileMenuRef} className="relative flex items-center gap-2.5 pl-2 border-l border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(prev => !prev)}
                className="flex items-center gap-2.5 rounded-xl hover:opacity-90 transition focus:outline-none"
                title="Account options"
                aria-label="Account options"
              >
                <UserAvatar src={user.picture} name={user.name} sizeClass="w-8 h-8" textSizeClass="text-xs" />
                <div className="hidden md:block text-left">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-tight truncate max-w-[120px]">
                    {user.name}
                  </p>
                  <p className="text-[10px] text-slate-400 truncate max-w-[120px]">{user.email}</p>
                </div>
              </button>

              {isProfileMenuOpen && (
                <div className="absolute right-0 top-11 z-50 w-52 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-2 space-y-1">
                  <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{user.name}</p>
                    <p className="text-[10px] text-slate-400 truncate">{user.email}</p>
                  </div>
                  {appLockConfig.enabled && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        lockApp();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Lock App Now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <GlobalSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      <BugReportModal isOpen={isBugOpen} onClose={() => setIsBugOpen(false)} />
    </header>
  );
};
