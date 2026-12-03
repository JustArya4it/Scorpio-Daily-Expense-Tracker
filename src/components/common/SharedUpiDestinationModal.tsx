import React from 'react';
import { Sparkles, Wallet, HeartPulse, Receipt, X, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { useAppLock } from '../../context/AppLockContext';
import type { ShareDestination } from '../../utils/upiParser';
import { formatCurrency } from '../../utils/formatters';

interface DestinationOption {
  id: ShareDestination;
  title: string;
  subtitle: string;
  accentBg: string;
  accentBorder: string;
  iconBg: string;
  iconText: string;
  badgeBg: string;
  icon: React.FC<{ className?: string }>;
}

export const SharedUpiDestinationModal: React.FC = () => {
  const { pendingSharedChoice, chooseSharedDestination, dismissSharedChoice } = useDatabase();
  const { isLocked } = useAppLock();

  if (!pendingSharedChoice || isLocked) return null;

  const suggested = pendingSharedChoice.suggestedDestination || 'expenses';

  const options: DestinationOption[] = [
    {
      id: 'expenses',
      title: 'Daily Expenses',
      subtitle: pendingSharedChoice.category
        ? `Log as Expense (${pendingSharedChoice.category})`
        : 'Log in Daily Expenses',
      accentBg: 'hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30',
      accentBorder:
        suggested === 'expenses'
          ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-950/20'
          : 'border-slate-200 dark:border-slate-800',
      iconBg: 'bg-emerald-100 dark:bg-emerald-900/50',
      iconText: 'text-emerald-600 dark:text-emerald-400',
      badgeBg: 'bg-emerald-600 text-white',
      icon: Wallet
    },
    {
      id: 'health',
      title: 'Health & Medical',
      subtitle: pendingSharedChoice.suggestedHealthSubCategory
        ? `Log in Health (${pendingSharedChoice.suggestedHealthSubCategory})`
        : 'Medical bills, pharmacy, doctor or lab visits',
      accentBg: 'hover:bg-rose-50/70 dark:hover:bg-rose-950/30',
      accentBorder:
        suggested === 'health'
          ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/50 dark:bg-rose-950/20'
          : 'border-slate-200 dark:border-slate-800',
      iconBg: 'bg-rose-100 dark:bg-rose-900/50',
      iconText: 'text-rose-600 dark:text-rose-400',
      badgeBg: 'bg-rose-600 text-white',
      icon: HeartPulse
    },
    {
      id: 'bills',
      title: 'Bills & Credit Cards',
      subtitle: pendingSharedChoice.suggestedBillType
        ? `Record paid ${pendingSharedChoice.suggestedBillType} bill`
        : 'Utility, credit card, rent or recharge payment',
      accentBg: 'hover:bg-amber-50/70 dark:hover:bg-amber-950/30',
      accentBorder:
        suggested === 'bills'
          ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/50 dark:bg-amber-950/20'
          : 'border-slate-200 dark:border-slate-800',
      iconBg: 'bg-amber-100 dark:bg-amber-900/50',
      iconText: 'text-amber-600 dark:text-amber-400',
      badgeBg: 'bg-amber-600 text-white',
      icon: Receipt
    }
  ];

  // Show recommended option first for fastest tap
  const orderedOptions = [
    ...options.filter((opt) => opt.id === suggested),
    ...options.filter((opt) => opt.id !== suggested)
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                Where do you want to save this?
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {pendingSharedChoice.suggestionReason || 'Choose a module for this shared payment'}
              </p>
            </div>
          </div>
          <button
            onClick={dismissSharedChoice}
            aria-label="Cancel shared payment import"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Snapshot preview + extracted summary */}
        <div className="px-5 py-3.5 bg-slate-50/80 dark:bg-slate-950/50 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3.5">
          {pendingSharedChoice.receipt?.dataUrl && (
            <img
              src={pendingSharedChoice.receipt.dataUrl}
              alt="Shared UPI receipt"
              className="w-14 h-16 object-cover rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 shadow-xs"
            />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-base font-extrabold text-slate-900 dark:text-white">
                {pendingSharedChoice.amount
                  ? formatCurrency(pendingSharedChoice.amount)
                  : 'Amount not detected'}
              </span>
              {pendingSharedChoice.date && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {pendingSharedChoice.date}
                </span>
              )}
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                {pendingSharedChoice.paymentMode || 'UPI'}
              </span>
            </div>
            {(pendingSharedChoice.payee || pendingSharedChoice.payeeName || pendingSharedChoice.upiId) && (
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                To: {pendingSharedChoice.payee || pendingSharedChoice.payeeName || pendingSharedChoice.upiId}
              </p>
            )}
            {pendingSharedChoice.notes && (
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                {pendingSharedChoice.notes}
              </p>
            )}
          </div>
        </div>

        {/* Module choices */}
        <div className="p-5 space-y-2.5">
          {orderedOptions.map((opt) => {
            const Icon = opt.icon;
            const isSuggested = opt.id === suggested;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => chooseSharedDestination(opt.id)}
                className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center gap-3.5 ${opt.accentBorder} ${opt.accentBg}`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${opt.iconBg} ${opt.iconText}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {opt.title}
                    </span>
                    {isSuggested && (
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${opt.badgeBg}`}>
                        <CheckCircle2 className="w-3 h-3" />
                        Recommended
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {opt.subtitle}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            );
          })}

          <button
            type="button"
            onClick={dismissSharedChoice}
            className="w-full mt-1 py-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Dismiss / Do not add right now
          </button>
        </div>
      </div>
    </div>
  );
};
