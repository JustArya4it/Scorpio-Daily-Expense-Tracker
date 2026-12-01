import React, { useState, useEffect } from 'react';
import { X, Target, CheckCircle2, AlertTriangle, AlertOctagon, Trash2 } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { evaluateBudgetStatus } from '../../utils/budget';
import { formatCurrency, getTodayDateString } from '../../utils/formatters';

interface BudgetDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentMonthSpent: number;
  currentYearSpent: number;
}

export const BudgetDrawerModal: React.FC<BudgetDrawerModalProps> = ({
  isOpen,
  onClose,
  currentMonthSpent,
  currentYearSpent
}) => {
  const { budgetConfig, updateBudgetConfig } = useDatabase();
  const [monthlyInput, setMonthlyInput] = useState('');
  const [yearlyInput, setYearlyInput] = useState('');

  useEffect(() => {
    if (isOpen) {
      setMonthlyInput(budgetConfig?.monthlyLimit ? String(budgetConfig.monthlyLimit) : '');
      setYearlyInput(budgetConfig?.yearlyLimit ? String(budgetConfig.yearlyLimit) : '');
    }
  }, [isOpen, budgetConfig]);

  if (!isOpen) return null;

  const today = getTodayDateString();
  const monthLabel = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const yearLabel = today.slice(0, 4);

  const parsedMonthly = parseFloat(monthlyInput);
  const parsedYearly = parseFloat(yearlyInput);

  const validMonthly = !isNaN(parsedMonthly) && parsedMonthly > 0 ? parsedMonthly : undefined;
  const validYearly = !isNaN(parsedYearly) && parsedYearly > 0 ? parsedYearly : undefined;

  const monthlyPreview = validMonthly ? evaluateBudgetStatus(currentMonthSpent, validMonthly) : null;
  const yearlyPreview = validYearly ? evaluateBudgetStatus(currentYearSpent, validYearly) : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validMonthly && !validYearly) {
      updateBudgetConfig(null);
    } else {
      updateBudgetConfig({
        monthlyLimit: validMonthly,
        yearlyLimit: validYearly,
        updatedAt: new Date().toISOString()
      });
    }
    onClose();
  };

  const handleClearAll = () => {
    updateBudgetConfig(null);
    onClose();
  };

  const renderPreviewBadge = (evalRes: ReturnType<typeof evaluateBudgetStatus>) => {
    if (evalRes.status === 'over') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
          <AlertOctagon className="w-3.5 h-3.5 text-rose-500" />
          Over budget by {formatCurrency(evalRes.overBy)}
        </span>
      );
    }
    if (evalRes.status === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
          {formatCurrency(evalRes.remaining)} left ({evalRes.percentUsed}% used)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
        Under budget • {formatCurrency(evalRes.remaining)} left
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Mobile Slide-Up Handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Set Spending Budget
              </h3>
              <p className="text-[11px] text-slate-500">
                Optional — configure Monthly, Yearly, or both
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            aria-label="Close budget drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Monthly Budget Section */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Monthly Budget ({monthLabel})
              </label>
              {monthlyInput && (
                <button
                  type="button"
                  onClick={() => setMonthlyInput('')}
                  className="text-[11px] font-semibold text-slate-400 hover:text-rose-500 transition"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-sm">₹</span>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="Optional, e.g. 25000"
                value={monthlyInput}
                onChange={e => setMonthlyInput(e.target.value)}
                className="w-full min-h-[44px] pl-8 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 tabular-nums">
              <span>Current month spent: <strong className="text-slate-700 dark:text-slate-300">{formatCurrency(currentMonthSpent)}</strong></span>
              {monthlyPreview && renderPreviewBadge(monthlyPreview)}
            </div>
          </div>

          {/* Yearly Budget Section */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Yearly Budget ({yearLabel})
              </label>
              {yearlyInput && (
                <button
                  type="button"
                  onClick={() => setYearlyInput('')}
                  className="text-[11px] font-semibold text-slate-400 hover:text-rose-500 transition"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-sm">₹</span>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="Optional, e.g. 300000"
                value={yearlyInput}
                onChange={e => setYearlyInput(e.target.value)}
                className="w-full min-h-[44px] pl-8 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 tabular-nums">
              <span>Current year spent: <strong className="text-slate-700 dark:text-slate-300">{formatCurrency(currentYearSpent)}</strong></span>
              {yearlyPreview && renderPreviewBadge(yearlyPreview)}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 border-t border-slate-100 dark:border-slate-800">
            {budgetConfig ? (
              <button
                type="button"
                onClick={handleClearAll}
                className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center gap-1.5 transition"
              >
                <Trash2 className="w-4 h-4" />
                Remove Budget
              </button>
            ) : (
              <span className="text-[11px] text-slate-400 text-center sm:text-left">
                Leave blank anytime to disable tracking.
              </span>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 sm:flex-none min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition"
              >
                Save Budget
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
