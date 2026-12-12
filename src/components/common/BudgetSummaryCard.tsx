import React from 'react';
import { Target, CheckCircle2, AlertTriangle, AlertOctagon, Plus } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import type { ExpenseRecord } from '../../types';
import {
  evaluateBudgetStatus,
  getSpentForPeriodKey,
  listConfiguredBudgets
} from '../../utils/budget';
import { formatCurrency, getTodayDateString } from '../../utils/formatters';
import type { PeriodFilterState } from '../../utils/period';
import type { BudgetEditTarget } from './BudgetDrawerModal';

interface BudgetSummaryCardProps {
  expenses: ExpenseRecord[];
  activePeriodFilter?: PeriodFilterState;
  onEditBudget: (target?: BudgetEditTarget) => void;
}

export const BudgetSummaryCard: React.FC<BudgetSummaryCardProps> = ({
  expenses,
  activePeriodFilter,
  onEditBudget
}) => {
  const { budgetConfig } = useDatabase();
  const configured = listConfiguredBudgets(budgetConfig);

  const now = new Date();
  const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const thisMonthTotal = expenses
    .filter(e => e.date?.startsWith(thisMonthKey))
    .reduce((sum, e) => sum + e.amount, 0);
  const lastMonthTotal = expenses
    .filter(e => e.date?.startsWith(lastMonthKey))
    .reduce((sum, e) => sum + e.amount, 0);
  const momDeltaPct =
    lastMonthTotal > 0 ? Math.round(((thisMonthTotal - lastMonthTotal) / lastMonthTotal) * 100) : null;

  if (configured.length === 0) {
    return (
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {/* Custom inline SVG empty state */}
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9" className="stroke-emerald-500/30" strokeWidth="2.5" />
              <path d="M12 3a9 9 0 0 1 9 9" className="stroke-emerald-500" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="12" cy="12" r="3" className="fill-emerald-500" />
            </svg>
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
              <span>
                Budget Target <span className="text-[11px] font-medium text-slate-400">(Optional)</span>
              </span>
              {momDeltaPct !== null && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                    momDeltaPct > 0
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                      : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  vs Last Month: {momDeltaPct > 0 ? `+${momDeltaPct}%` : `${momDeltaPct}%`}
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Set a budget for any Month or Year to track if expenses are under or over budget.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onEditBudget()}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition shrink-0"
        >
          <Target className="w-4 h-4" />
          Set Budget
        </button>
      </div>
    );
  }

  const today = getTodayDateString();
  const currentMonthKey = today.slice(0, 7);
  const currentYearKey = today.slice(0, 4);

  // Determine which key best matches the currently viewed period filter
  let preferredKey = currentMonthKey;
  if (activePeriodFilter?.type === 'CURRENT_YEAR') {
    preferredKey = currentYearKey;
  } else if (activePeriodFilter?.type === 'CUSTOM' && activePeriodFilter.startDate) {
    const startMonth = activePeriodFilter.startDate.slice(0, 7);
    const startYear = activePeriodFilter.startDate.slice(0, 4);
    if (configured.some(c => c.scope === 'monthly' && c.key === startMonth)) {
      preferredKey = startMonth;
    } else if (configured.some(c => c.scope === 'yearly' && c.key === startYear)) {
      preferredKey = startYear;
    }
  }

  const sorted = [...configured].sort((a, b) => {
    const aMatch = a.key === preferredKey ? 0 : 1;
    const bMatch = b.key === preferredKey ? 0 : 1;
    return aMatch - bMatch;
  });

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-emerald-500" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Budget Status
          </h3>
        </div>

        <button
          type="button"
          onClick={() => onEditBudget()}
          className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
        >
          <Plus className="w-3.5 h-3.5 text-emerald-500" />
          Add / Edit
        </button>
      </div>

      <div className={`grid gap-3.5 ${sorted.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
        {sorted.map(item => {
          const spent = getSpentForPeriodKey(expenses, item.scope, item.key);
          const evalResult = evaluateBudgetStatus(spent, item.limit);
          const isHighlighted = item.key === preferredKey;

          const badgeColors =
            evalResult.status === 'over'
              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
              : evalResult.status === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';

          const barColor =
            evalResult.status === 'over'
              ? 'bg-rose-500'
              : evalResult.status === 'warning'
              ? 'bg-amber-500'
              : 'bg-emerald-500';

          const StatusIcon =
            evalResult.status === 'over'
              ? AlertOctagon
              : evalResult.status === 'warning'
              ? AlertTriangle
              : CheckCircle2;

          return (
            <button
              key={`${item.scope}_${item.key}`}
              type="button"
              onClick={() => onEditBudget({ scope: item.scope, key: item.key })}
              className={`w-full text-left p-3.5 rounded-2xl border space-y-2.5 transition hover:border-emerald-400 dark:hover:border-emerald-600 ${
                isHighlighted
                  ? 'bg-slate-50/90 dark:bg-slate-800/70 border-emerald-300 dark:border-emerald-700'
                  : 'bg-slate-50/50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {item.label}{' '}
                    <span className="text-[10px] font-semibold uppercase text-slate-400">
                      • {item.scope === 'monthly' ? 'Month' : 'Year'}
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                    <strong className="text-sm font-black text-slate-900 dark:text-white">
                      {formatCurrency(evalResult.spent)}
                    </strong>{' '}
                    of {formatCurrency(evalResult.limit)}
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border tabular-nums shrink-0 ${badgeColors}`}
                >
                  <StatusIcon className="w-3.5 h-3.5" />
                  {evalResult.isOverBudget ? 'Over Budget' : evalResult.status === 'warning' ? 'Near Limit' : 'Under Budget'}
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                  style={{ width: `${evalResult.barPercent}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums">
                <span
                  className={
                    evalResult.isOverBudget
                      ? 'text-rose-600 dark:text-rose-400'
                      : evalResult.status === 'warning'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }
                >
                  {evalResult.isOverBudget
                    ? `Over by ${formatCurrency(evalResult.overBy)}`
                    : `${formatCurrency(evalResult.remaining)} remaining`}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {evalResult.percentUsed}% used
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
