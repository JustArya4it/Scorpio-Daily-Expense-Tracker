import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Target,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Trash2,
  Calendar
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import type { ExpenseRecord } from '../../types';
import {
  evaluateBudgetStatus,
  formatBudgetPeriodLabel,
  getBudgetForPeriodKey,
  getSpentForPeriodKey,
  listConfiguredBudgets,
  setBudgetForPeriodKey
} from '../../utils/budget';
import { formatCurrency, getTodayDateString } from '../../utils/formatters';

export interface BudgetEditTarget {
  scope: 'monthly' | 'yearly';
  key: string; // YYYY-MM or YYYY
}

interface BudgetDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  expenses: ExpenseRecord[];
  initialTarget?: BudgetEditTarget | null;
}

const MONTHS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' }
];

export const BudgetDrawerModal: React.FC<BudgetDrawerModalProps> = ({
  isOpen,
  onClose,
  expenses,
  initialTarget
}) => {
  const { budgetConfig, updateBudgetConfig } = useDatabase();
  const today = getTodayDateString();
  const currentYearNum = parseInt(today.slice(0, 4), 10);
  const currentMonthNum = today.slice(5, 7);

  const [scope, setScope] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedYear, setSelectedYear] = useState<string>(String(currentYearNum));
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthNum);
  const [amountInput, setAmountInput] = useState('');

  const yearOptions = useMemo(() => {
    const set = new Set<number>();
    for (let y = currentYearNum - 5; y <= currentYearNum + 5; y++) {
      set.add(y);
    }
    expenses.forEach(exp => {
      const y = parseInt((exp.date || '').slice(0, 4), 10);
      if (!isNaN(y) && y > 1990 && y < 2100) set.add(y);
    });
    listConfiguredBudgets(budgetConfig).forEach(b => {
      const y = parseInt(b.key.slice(0, 4), 10);
      if (!isNaN(y)) set.add(y);
    });
    return Array.from(set).sort((a, b) => b - a).map(String);
  }, [currentYearNum, expenses, budgetConfig]);

  const activeKey = scope === 'monthly' ? `${selectedYear}-${selectedMonth}` : selectedYear;

  // Sync initialTarget when opening
  useEffect(() => {
    if (!isOpen) return;
    if (initialTarget) {
      setScope(initialTarget.scope);
      if (initialTarget.scope === 'monthly' && initialTarget.key.length >= 7) {
        setSelectedYear(initialTarget.key.slice(0, 4));
        setSelectedMonth(initialTarget.key.slice(5, 7));
      } else {
        setSelectedYear(initialTarget.key.slice(0, 4));
      }
    } else {
      setScope('monthly');
      setSelectedYear(String(currentYearNum));
      setSelectedMonth(currentMonthNum);
    }
  }, [isOpen, initialTarget, currentYearNum, currentMonthNum]);

  // Populate input whenever the chosen scope/month/year changes
  useEffect(() => {
    if (!isOpen) return;
    const existing = getBudgetForPeriodKey(budgetConfig, scope, activeKey);
    setAmountInput(existing ? String(existing) : '');
  }, [isOpen, budgetConfig, scope, activeKey]);

  const configuredBudgets = useMemo(() => listConfiguredBudgets(budgetConfig), [budgetConfig]);

  if (!isOpen) return null;

  const spentInSelected = getSpentForPeriodKey(expenses, scope, activeKey);
  const parsedAmount = parseFloat(amountInput);
  const validAmount = !isNaN(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined;
  const existingLimit = getBudgetForPeriodKey(budgetConfig, scope, activeKey);
  const previewEval = validAmount ? evaluateBudgetStatus(spentInSelected, validAmount) : null;
  const activePeriodLabel = formatBudgetPeriodLabel(scope, activeKey);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nextConfig = setBudgetForPeriodKey(budgetConfig, scope, activeKey, validAmount);
    updateBudgetConfig(nextConfig);
    onClose();
  };

  const handleRemoveSelected = () => {
    const nextConfig = setBudgetForPeriodKey(budgetConfig, scope, activeKey, undefined);
    updateBudgetConfig(nextConfig);
    setAmountInput('');
  };

  const handleDeleteEntry = (entryScope: 'monthly' | 'yearly', entryKey: string) => {
    const nextConfig = setBudgetForPeriodKey(budgetConfig, entryScope, entryKey, undefined);
    updateBudgetConfig(nextConfig);
  };

  const handleSelectEntry = (entryScope: 'monthly' | 'yearly', entryKey: string) => {
    setScope(entryScope);
    if (entryScope === 'monthly' && entryKey.length >= 7) {
      setSelectedYear(entryKey.slice(0, 4));
      setSelectedMonth(entryKey.slice(5, 7));
    } else {
      setSelectedYear(entryKey.slice(0, 4));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]"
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
                Optional — pick any Month or any Year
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
        <form onSubmit={handleSave} className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Scope Selector: Month vs Year */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setScope('monthly')}
              className={`min-h-[44px] rounded-xl text-xs font-bold transition ${
                scope === 'monthly'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Monthly Budget
            </button>
            <button
              type="button"
              onClick={() => setScope('yearly')}
              className={`min-h-[44px] rounded-xl text-xs font-bold transition ${
                scope === 'yearly'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Yearly Budget
            </button>
          </div>

          {/* Month / Year Picker */}
          <div className={`grid gap-3 ${scope === 'monthly' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {scope === 'monthly' && (
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Month
                </label>
                <select
                  value={selectedMonth}
                  onChange={e => setSelectedMonth(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {MONTHS.map(m => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Year
              </label>
              <select
                value={selectedYear}
                onChange={e => setSelectedYear(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {yearOptions.map(y => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Budget Amount Input + Live Preview */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-emerald-500" />
                Budget for {activePeriodLabel}
              </label>
              {existingLimit !== undefined && (
                <button
                  type="button"
                  onClick={handleRemoveSelected}
                  className="text-[11px] font-semibold text-rose-500 hover:underline"
                >
                  Remove
                </button>
              )}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-sm">₹</span>
              <input
                type="number"
                step="any"
                min="0"
                placeholder={scope === 'monthly' ? 'e.g. 25000' : 'e.g. 300000'}
                value={amountInput}
                onChange={e => setAmountInput(e.target.value)}
                className="w-full min-h-[44px] pl-8 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 tabular-nums">
              <span>
                Spent in {activePeriodLabel}:{' '}
                <strong className="text-slate-700 dark:text-slate-200">{formatCurrency(spentInSelected)}</strong>
              </span>
              {previewEval && (
                previewEval.isOverBudget ? (
                  <span className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
                    <AlertOctagon className="w-3.5 h-3.5 text-rose-500" />
                    Over by {formatCurrency(previewEval.overBy)}
                  </span>
                ) : previewEval.status === 'warning' ? (
                  <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                    {formatCurrency(previewEval.remaining)} left ({previewEval.percentUsed}%)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    Under budget • {formatCurrency(previewEval.remaining)} left
                  </span>
                )
              )}
            </div>
          </div>

          {/* Footer Save / Cancel */}
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              Close
            </button>
            <button
              type="submit"
              className="flex-1 sm:flex-none min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition"
            >
              {validAmount ? `Save ${activePeriodLabel}` : `Clear ${activePeriodLabel}`}
            </button>
          </div>

          {/* All Configured Budgets List */}
          {configuredBudgets.length > 0 && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Saved Budgets ({configuredBudgets.length})
              </p>
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {configuredBudgets.map(item => {
                  const spent = getSpentForPeriodKey(expenses, item.scope, item.key);
                  const evalRes = evaluateBudgetStatus(spent, item.limit);
                  const isCurrentSelection = item.scope === scope && item.key === activeKey;

                  return (
                    <div
                      key={`${item.scope}_${item.key}`}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition ${
                        isCurrentSelection
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700'
                          : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectEntry(item.scope, item.key)}
                        className="flex-1 text-left min-h-[40px] flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {formatCurrency(spent)} / {formatCurrency(item.limit)}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                            evalRes.isOverBudget
                              ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                              : evalRes.status === 'warning'
                              ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {evalRes.isOverBudget ? 'Over' : `${evalRes.percentUsed}%`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(item.scope, item.key)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        title={`Delete ${item.label} budget`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
