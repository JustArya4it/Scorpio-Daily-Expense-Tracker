import React from 'react';
import { Calendar, CalendarRange } from 'lucide-react';
import {
  type PeriodFilterState,
  type PeriodType,
  getPeriodRangeSubtitle
} from '../../utils/period';
import { getTodayDateString } from '../../utils/formatters';

interface PeriodFilterProps {
  value: PeriodFilterState;
  onChange: (next: PeriodFilterState) => void;
  includeAll?: boolean;
  accentColor?: 'emerald' | 'rose' | 'violet' | 'purple' | 'amber' | 'blue';
  label?: string;
}

const ACCENT_ACTIVE: Record<NonNullable<PeriodFilterProps['accentColor']>, string> = {
  emerald: 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20',
  rose: 'bg-rose-600 text-white border-rose-600 shadow-sm shadow-rose-600/20',
  violet: 'bg-violet-600 text-white border-violet-600 shadow-sm shadow-violet-600/20',
  purple: 'bg-purple-600 text-white border-purple-600 shadow-sm shadow-purple-600/20',
  amber: 'bg-amber-600 text-white border-amber-600 shadow-sm shadow-amber-600/20',
  blue: 'bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-600/20'
};

const ACCENT_ICON: Record<NonNullable<PeriodFilterProps['accentColor']>, string> = {
  emerald: 'text-emerald-500',
  rose: 'text-rose-500',
  violet: 'text-violet-500',
  purple: 'text-purple-500',
  amber: 'text-amber-500',
  blue: 'text-blue-500'
};

export const PeriodFilter: React.FC<PeriodFilterProps> = ({
  value,
  onChange,
  includeAll = true,
  accentColor = 'emerald',
  label = 'Period'
}) => {
  const options: { id: PeriodType; label: string }[] = [
    ...(includeAll ? [{ id: 'ALL' as PeriodType, label: 'All Time' }] : []),
    { id: 'CURRENT_MONTH', label: 'Current Month' },
    { id: 'CURRENT_YEAR', label: 'Current Year' },
    { id: 'CUSTOM', label: 'Custom Range' }
  ];

  const handleSelectType = (type: PeriodType) => {
    if (type === 'CUSTOM' && (!value.startDate || !value.endDate)) {
      const today = getTodayDateString();
      onChange({
        type,
        startDate: value.startDate || `${today.slice(0, 7)}-01`,
        endDate: value.endDate || today
      });
    } else {
      onChange({ ...value, type });
    }
  };

  return (
    <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <CalendarRange className={`w-4 h-4 ${ACCENT_ICON[accentColor]} shrink-0`} />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {label}
          </span>
          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">
            • {getPeriodRangeSubtitle(value)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
          {options.map(opt => {
            const isActive = value.type === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectType(opt.id)}
                className={`min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition border flex items-center justify-center gap-1.5 ${
                  isActive
                    ? ACCENT_ACTIVE[accentColor]
                    : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt.id === 'CUSTOM' && <Calendar className="w-3.5 h-3.5 shrink-0" />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {value.type === 'CUSTOM' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              From Date
            </label>
            <input
              type="date"
              value={value.startDate}
              max={value.endDate || undefined}
              onChange={e => onChange({ ...value, startDate: e.target.value })}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              To Date
            </label>
            <input
              type="date"
              value={value.endDate}
              min={value.startDate || undefined}
              onChange={e => onChange({ ...value, endDate: e.target.value })}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
      )}
    </div>
  );
};
