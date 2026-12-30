import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface ThemedDatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  disabled?: boolean;
  required?: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function toYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYMD(val: string): Date | null {
  if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return null;
  const [y, m, d] = val.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatDisplay(val: string): string {
  const d = parseYMD(val);
  if (!d) return '';
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export const ThemedDatePicker: React.FC<ThemedDatePickerProps> = ({
  value,
  onChange,
  placeholder = 'Select date...',
  className = '',
  buttonClassName = '',
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const initialDate = parseYMD(value) || new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [viewMode, setViewMode] = useState<'days' | 'months' | 'years'>('days');
  const [yearStart, setYearStart] = useState(initialDate.getFullYear() - 4);
  const [animClass, setAnimClass] = useState<'animate-fadeIn' | 'animate-cal-slide-left' | 'animate-cal-slide-right'>('animate-fadeIn');

  const todayYMD = useMemo(() => toYMD(new Date()), []);

  const daysGrid = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const handleOpen = (e: React.MouseEvent<HTMLButtonElement>) => {
    const parsed = parseYMD(value) || new Date();
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth());
    setYearStart(parsed.getFullYear() - 4);
    setViewMode('days');
    setAnimClass('animate-fadeIn');
    setRect(e.currentTarget.getBoundingClientRect());
    setOpen(o => !o);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  const displayText = formatDisplay(value);

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm ${
          displayText ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'
        } hover:border-indigo-500/60 transition disabled:opacity-50 ${buttonClassName}`}
      >
        <span className="truncate">{displayText || placeholder}</span>
        <Calendar className="w-4 h-4 shrink-0 text-slate-400" />
      </button>

      {open && rect && createPortal(
        <>
          <div className="fixed inset-0 z-[9990]" onClick={() => setOpen(false)} />
          <div
            style={{
              position: 'fixed',
              left: Math.max(8, Math.min(rect.left, window.innerWidth - 280 - 8)),
              top:
                window.innerHeight - rect.bottom >= 300
                  ? rect.bottom + 4
                  : undefined,
              bottom:
                window.innerHeight - rect.bottom < 300
                  ? window.innerHeight - rect.top + 4
                  : undefined,
              width: Math.min(280, window.innerWidth - 16),
            }}
            className="z-[9999] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3 text-slate-900 dark:text-white"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-2.5 gap-1">
              <button
                type="button"
                onClick={() => {
                  setAnimClass('animate-cal-slide-right');
                  if (viewMode === 'years') setYearStart(y => y - 12);
                  else if (viewMode === 'months') setViewYear(y => y - 1);
                  else prevMonth();
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shrink-0"
                aria-label="Previous"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1">
                {viewMode !== 'years' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAnimClass('animate-fadeIn');
                        setViewMode(m => (m === 'months' ? 'days' : 'months'));
                      }}
                      className={`px-2 py-1 rounded-lg text-sm font-semibold transition ${
                        viewMode === 'months'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {MONTHS[viewMonth]}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAnimClass('animate-fadeIn');
                        setYearStart(viewYear - 4);
                        setViewMode('years');
                      }}
                      className="px-2 py-1 rounded-lg text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    >
                      {viewYear}
                    </button>
                  </>
                ) : (
                  <span className="text-sm font-semibold">
                    {yearStart} – {yearStart + 11}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setAnimClass('animate-cal-slide-left');
                  if (viewMode === 'years') setYearStart(y => y + 12);
                  else if (viewMode === 'months') setViewYear(y => y + 1);
                  else nextMonth();
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shrink-0"
                aria-label="Next"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {viewMode === 'days' && (
              <div key={`d-${viewYear}-${viewMonth}`} className={animClass}>
                {/* Weekday headers */}
                <div className="grid grid-cols-7 gap-1 mb-1">
                  {DAYS.map(d => (
                    <div key={d} className="text-center text-[10px] font-semibold text-slate-400 py-1">
                      {d}
                    </div>
                  ))}
                </div>

                {/* Days grid */}
                <div className="grid grid-cols-7 gap-1">
                  {daysGrid.map((day, idx) => {
                    if (day === null) return <div key={`e-${idx}`} />;
                    const ymd = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                    const isSelected = ymd === value;
                    const isToday = ymd === todayYMD;
                    return (
                      <button
                        key={ymd}
                        type="button"
                        onClick={() => {
                          onChange(ymd);
                          setOpen(false);
                        }}
                        className={`h-8 w-full rounded-lg text-xs font-medium transition ${
                          isSelected
                            ? 'bg-emerald-600 text-white font-bold shadow-sm'
                            : isToday
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {viewMode === 'months' && (
              <div key={`m-${viewYear}`} className={`grid grid-cols-3 gap-1.5 py-1 ${animClass}`}>
                {MONTHS.map((mName, mIdx) => {
                  const isCurrent = mIdx === viewMonth;
                  return (
                    <button
                      key={mName}
                      type="button"
                        onClick={() => {
                          setAnimClass('animate-fadeIn');
                          setViewMonth(mIdx);
                          setViewMode('days');
                        }}
                      className={`h-10 rounded-xl text-xs font-semibold transition ${
                        isCurrent
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 dark:hover:text-emerald-300'
                      }`}
                    >
                      {mName}
                    </button>
                  );
                })}
              </div>
            )}

            {viewMode === 'years' && (
              <div key={`y-${yearStart}`} className={`grid grid-cols-3 gap-1.5 py-1 ${animClass}`}>
                {Array.from({ length: 12 }, (_, i) => yearStart + i).map(yr => {
                  const isCurrent = yr === viewYear;
                  return (
                    <button
                      key={yr}
                      type="button"
                        onClick={() => {
                          setAnimClass('animate-fadeIn');
                          setViewYear(yr);
                          setViewMode('months');
                        }}
                      className={`h-10 rounded-xl text-xs font-semibold transition ${
                        isCurrent
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 dark:hover:text-emerald-300'
                      }`}
                    >
                      {yr}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onChange(todayYMD);
                  setOpen(false);
                }}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline px-1.5 py-0.5"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white px-1.5 py-0.5"
              >
                Close
              </button>
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  );
};
