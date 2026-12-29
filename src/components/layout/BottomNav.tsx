import React, { useEffect, useState } from 'react';
import { registerBackHandler } from '../../utils/backNavigation';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ReceiptIndianRupee as Receipt,
  HeartPulse,
  CreditCard,
  MoreHorizontal,
  Landmark,
  PiggyBank,
  FolderArchive,
  Users,
  Gamepad2,
  Settings,
  X,
  Plus,
  Bug
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { QuickAddModal } from '../common/QuickAddModal';

const MAIN_TABS = [
  { to: '/', label: 'Home', icon: LayoutDashboard },
  { to: '/expenses', label: 'Expenses', icon: Receipt },
  { to: '/bills', label: 'Bills', icon: CreditCard },
  { to: '/health', label: 'Health', icon: HeartPulse }
];

const MORE_TABS = [
  { to: '/loans', label: 'Loans & EMIs', icon: Landmark, desc: 'Track EMIs and remaining balances' },
  { to: '/deposits', label: 'FD & RD Tracker', icon: PiggyBank, desc: 'Fixed & recurring deposit maturities' },
  { to: '/vault', label: 'Receipt Vault', icon: FolderArchive, desc: 'Search all receipts with OCR' },
  { to: '/family', label: 'Family & Friends', icon: Users, desc: 'Shared expense summaries with consent' },
  { to: '/games', label: 'Retro Arcade', icon: Gamepad2, desc: '13 classic solo & family games' },
  { to: '/bugs', label: 'Bug Logs', icon: Bug, desc: 'View, share & report app issues' },
  { to: '/settings', label: 'Settings & Cloud', icon: Settings, desc: 'Drive backup & accounts' }
];

export const BottomNav: React.FC = () => {
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddAutoVoice, setQuickAddAutoVoice] = useState(false);
  const holdTimerRef = React.useRef<number | null>(null);
  const heldRef = React.useRef(false);

  useEffect(() => {
    if (!showMoreMenu) return;
    return registerBackHandler('bottom-nav-more-menu', () => setShowMoreMenu(false));
  }, [showMoreMenu]);
  const { incomingRequests, totalUnreadFamilyMessages, pendingGameInvitesCount } = useDatabase();
  const familyBadgeCount = incomingRequests.length + totalUnreadFamilyMessages;
  const moreBadgeCount = familyBadgeCount + pendingGameInvitesCount;

  return (
    <>
      {/* More menu drawer on mobile */}
      {showMoreMenu && (
        <div className="fixed inset-0 z-40 lg:hidden bg-black/60 backdrop-blur-sm animate-fadeIn flex flex-col justify-end">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl border-t border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-slate-900 dark:text-white">More Modules</h3>
              <button
                onClick={() => setShowMoreMenu(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {MORE_TABS.map(item => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setShowMoreMenu(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3.5 p-3 rounded-2xl border transition ${
                        isActive
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                      }`
                    }
                  >
                    <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-sm">{item.label}</p>
                        {item.to === '/family' && familyBadgeCount > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-white text-[10px] font-bold tabular-nums ${
                              totalUnreadFamilyMessages > 0 ? 'bg-emerald-600' : 'bg-amber-500'
                            }`}
                          >
                            {familyBadgeCount}
                          </span>
                        )}
                        {item.to === '/games' && pendingGameInvitesCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold tabular-nums">
                            {pendingGameInvitesCount}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                    </div>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Persistent Bottom Bar with centered floating circle + Quick Add */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800 px-2 py-1.5 safe-area-pb">
        <div className="flex items-center justify-around">
          {MAIN_TABS.slice(0, 2).map(tab => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center py-1 px-2.5 rounded-xl transition ${
                    isActive
                      ? 'text-emerald-600 dark:text-emerald-400 font-bold scale-105'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">{tab.label}</span>
              </NavLink>
            );
          })}

          {/* Centered Floating Circle + Quick Add */}
          <button
            type="button"
            onPointerDown={() => {
            heldRef.current = false;
            holdTimerRef.current = window.setTimeout(() => {
              heldRef.current = true;
              setQuickAddAutoVoice(true);
              setIsQuickAddOpen(true);
            }, 500);
          }}
          onPointerUp={() => {
            if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
          }}
          onPointerLeave={() => {
            if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
          }}
          onClick={() => {
            if (heldRef.current) {
              heldRef.current = false;
              return;
            }
            setQuickAddAutoVoice(false);
            setIsQuickAddOpen(true);
          }}
            aria-label="Quick Add"
            title="Quick Add"
            className="-mt-6 w-12 h-12 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/30 flex items-center justify-center active:scale-95 transition border-2 border-white dark:border-slate-900"
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>

          {MAIN_TABS.slice(2).map(tab => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center py-1 px-2.5 rounded-xl transition ${
                    isActive
                      ? 'text-emerald-600 dark:text-emerald-400 font-bold scale-105'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] mt-0.5">{tab.label}</span>
              </NavLink>
            );
          })}

          {/* More trigger */}
          <button
            onClick={() => setShowMoreMenu(true)}
            className="relative flex flex-col items-center py-1 px-2.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium transition"
          >
            <MoreHorizontal className="w-5 h-5" />
            {moreBadgeCount > 0 && (
              <span
                className={`absolute top-1 right-2 w-2 h-2 rounded-full ${
                  totalUnreadFamilyMessages > 0 || pendingGameInvitesCount > 0 ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            )}
            <span className="text-[10px] mt-0.5">More</span>
          </button>
        </div>
      </nav>
      <QuickAddModal
        isOpen={isQuickAddOpen}
        autoStartVoice={quickAddAutoVoice}
        onClose={() => {
          setIsQuickAddOpen(false);
          setQuickAddAutoVoice(false);
        }}
      />
    </>
  );
};
