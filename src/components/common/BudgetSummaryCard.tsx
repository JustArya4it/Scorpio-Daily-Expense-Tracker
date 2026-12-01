import React from 'react';
import { Target, CheckCircle2, AlertTriangle, AlertOctagon, SlidersHorizontal } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { evaluateBudgetStatus } from '../../utils/budget';
import { formatCurrency, getTodayDateString } from '../../utils/formatters';
import type { PeriodType } from '../../utils/period';

interface BudgetSummaryCardProps {
  currentMonthSpent: number;
  currentYearSpent: number;
  activePeriodType?: PeriodType;
  onEditBudget: () => void;
}

export const BudgetSummaryCard: React.FC<BudgetSummaryCardProps> = ({
  currentMonthSpent,
  currentYearSpent,
  activePeriodType,
  onEditBudget
}) => {
  const { budgetConfig } = useDatabase();

  const hasMonthly = Boolean(budgetConfig?.monthlyLimit && budgetConfig.monthlyLimit > 0);
  const hasYearly = Boolean(budgetConfig?.yearlyLimit && budgetConfig.yearlyLimit > 0);
  const hasAnyBudget = hasMonthly || hasYearly;

  const today = getTodayDateString();
  const monthLabel = new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  const yearLabel = today.slice(0, 4);

  if (!hasAnyBudget) {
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
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Budget Target <span className="text-[11px] font-medium text-slate-400">(Optional)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Set a Monthly or Yearly spending limit to see if you are under or over budget.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onEditBudget}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition shrink-0"
        >
          <Target className="w-4 h-4" />
          Set Budget
        </button>
      </div>
    );
  }

  const items: {
    key: 'monthly' | 'yearly';
    title: string;
    subtitle: string;
    evalResult: ReturnType<typeof evaluateBudgetStatus>;
    isHighlighted: boolean;
  }[] = [];

  if (hasMonthly && budgetConfig?.monthlyLimit) {
    items.push({
      key: 'monthly',
      title: 'Monthly Budget',
      subtitle: monthLabel,
      evalResult: evaluateBudgetStatus(currentMonthSpent, budgetConfig.monthlyLimit),
      isHighlighted: activePeriodType === 'CURRENT_MONTH'
    });
  }

  if (hasYearly && budgetConfig?.yearlyLimit) {
    items.push({
      key: 'yearly',
      title: 'Yearly Budget',
      subtitle: yearLabel,
      evalResult: evaluateBudgetStatus(currentYearSpent, budgetConfig.yearlyLimit),
      isHighlighted: activePeriodType === 'CURRENT_YEAR'
    });
  }

  // Put highlighted period first if user selected Current Year
  if (activePeriodType === 'CURRENT_YEAR' && items.length === 2) {
    items.reverse();
  }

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
          onClick={onEditBudget}
          className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Edit Budget
        </button>
      </div>

      <div className={`grid gap-3.5 ${items.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
        {items.map(({ key, title, subtitle, evalResult, isHighlighted }) => {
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
            <div
              key={key}
              className={`p-3.5 rounded-2xl border space-y-2.5 transition ${
                isHighlighted
                  ? 'bg-slate-50/90 dark:bg-slate-800/70 border-emerald-300 dark:border-emerald-700'
                  : 'bg-slate-50/50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {title} <span className="text-[11px] font-medium text-slate-400">({subtitle})</span>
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

              {/* Progress Bar */}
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
            </div>
          );
        })}
      </div>
    </div>
  );
};
