import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Search, X, Receipt, CreditCard, HeartPulse } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDatabase } from '../../context/DatabaseContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { registerBackHandler } from '../../utils/backNavigation';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose }) => {
  const { db } = useDatabase();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const expenses = useLiveQuery(() => db.expenses.reverse().sortBy('date'), [db]);
  const bills = useLiveQuery(() => db.bills.reverse().sortBy('dueDate'), [db]);

  useEffect(() => {
    if (!isOpen) return;
    return registerBackHandler('global-search-modal', onClose);
  }, [isOpen, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { expenses: [], bills: [], health: [] };

    const allExp = expenses || [];
    const matchedExpenses = allExp
      .filter(e => !e.isHealth && e.category !== 'Health & Medical')
      .filter(e =>
        [e.category, e.paidTo, e.notes, e.tag, e.paymentMode, String(e.amount), ...(e.receipts || []).map(r => r.ocrText)]
          .filter(Boolean)
          .some(v => String(v).toLowerCase().includes(q))
      )
      .slice(0, 6);

    const matchedHealth = allExp
      .filter(e => e.isHealth || e.category === 'Health & Medical')
      .filter(e =>
        [e.healthSubCategory, e.paidTo, e.notes, e.tag, String(e.amount), ...(e.receipts || []).map(r => r.ocrText)]
          .filter(Boolean)
          .some(v => String(v).toLowerCase().includes(q))
      )
      .slice(0, 6);

    const matchedBills = (bills || [])
      .filter(b =>
        [b.billerName, b.billType, b.paidTo, b.notes, b.status, String(b.totalDue), ...(b.receipts || []).map(r => r.ocrText)]
          .filter(Boolean)
          .some(v => String(v).toLowerCase().includes(q))
      )
      .slice(0, 6);

    return { expenses: matchedExpenses, bills: matchedBills, health: matchedHealth };
  }, [query, expenses, bills]);

  if (!isOpen) return null;

  const totalMatches = results.expenses.length + results.bills.length + results.health.length;

  const goTo = (path: string) => {
    onClose();
    navigate(path);
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2.5 shrink-0">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search Expenses, Bills, Health, or Receipt OCR..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 min-h-0 space-y-4">
          {!query.trim() ? (
            <p className="text-xs text-slate-400 text-center py-6">
              Type a merchant, category, amount, or receipt keyword to search across all groups.
            </p>
          ) : totalMatches === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No matching records found.</p>
          ) : (
            <>
              {results.expenses.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1">
                    <Receipt className="w-3 h-3" /> Expenses ({results.expenses.length})
                  </p>
                  {results.expenses.map(e => (
                    <button
                      key={`exp-${e.id}`}
                      type="button"
                      onClick={() => goTo('/expenses')}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-left text-xs transition"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {e.paidTo || e.category}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {e.category} · {formatDate(e.date)}
                        </p>
                      </div>
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0 ml-2">
                        {formatCurrency(e.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.bills.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1">
                    <CreditCard className="w-3 h-3" /> Bills ({results.bills.length})
                  </p>
                  {results.bills.map(b => (
                    <button
                      key={`bill-${b.id}`}
                      type="button"
                      onClick={() => goTo('/bills')}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-left text-xs transition"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">{b.billerName}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {b.billType} · {b.status}
                        </p>
                      </div>
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0 ml-2">
                        {formatCurrency(b.totalDue)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.health.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600 flex items-center gap-1">
                    <HeartPulse className="w-3 h-3" /> Health ({results.health.length})
                  </p>
                  {results.health.map(h => (
                    <button
                      key={`health-${h.id}`}
                      type="button"
                      onClick={() => goTo('/health')}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-left text-xs transition"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {h.paidTo || h.healthSubCategory || 'Health'}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {h.healthSubCategory} · {formatDate(h.date)}
                        </p>
                      </div>
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0 ml-2">
                        {formatCurrency(h.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
