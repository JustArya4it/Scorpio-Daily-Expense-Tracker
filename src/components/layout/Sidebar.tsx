import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  ReceiptIndianRupee as Receipt,
  HeartPulse,
  CreditCard,
  Landmark,
  PiggyBank,
  FolderArchive,
  Users,
  Gamepad2,
  Settings
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/expenses', label: 'Daily Expenses', icon: Receipt },
  { to: '/health', label: 'Health Tracker', icon: HeartPulse },
  { to: '/bills', label: 'Bills & Cards', icon: CreditCard },
  { to: '/loans', label: 'Loans & EMIs', icon: Landmark },
  { to: '/deposits', label: 'FD & RD Tracker', icon: PiggyBank },
  { to: '/vault', label: 'Receipt Vault', icon: FolderArchive },
  { to: '/family', label: 'Family & Friends', icon: Users },
  { to: '/games', label: 'Retro Arcade', icon: Gamepad2 },
  { to: '/settings', label: 'Settings & Cloud', icon: Settings }
];

export const Sidebar: React.FC = () => {
  const { incomingRequests, totalUnreadFamilyMessages, pendingGameInvitesCount } = useDatabase();
  const familyBadgeCount = incomingRequests.length + totalUnreadFamilyMessages;

  return (
    <aside className="hidden lg:flex flex-col w-64 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[calc(100vh-4rem)] p-4 space-y-1">
      <div className="px-3 py-2 mb-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Financial Modules
        </p>
      </div>

      {NAV_ITEMS.map(item => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                isActive
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shadow-sm border border-emerald-200 dark:border-emerald-800/80'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span className="flex-1">{item.label}</span>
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
          </NavLink>
        );
      })}

      <div className="pt-6 mt-auto px-3 py-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 space-y-1">
        <p className="font-semibold text-slate-600 dark:text-slate-300">
          Scorpio Tracker v{__APP_VERSION__} (Build {__APP_BUILD_NUMBER__})
        </p>
        <p>100% Offline-First IndexedDB</p>
      </div>
    </aside>
  );
};
