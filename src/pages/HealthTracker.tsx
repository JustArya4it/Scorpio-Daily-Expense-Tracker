import React, { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  HeartPulse,
  Plus,
  Search,
  FileSpreadsheet,
  Download,
  Stethoscope,
  Pill,
  FlaskConical,
  Building2,
  Trash2,
  Calendar,
  X,
  User,
  Tag,
  CheckCircle2,
  AlertCircle,
  Pencil,
  CopyPlus,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getCategoriesForGroup, getDefaultCategory } from '../utils/customCategories';
import { useDatabase } from '../context/DatabaseContext';
import { recordDeletedKey } from '../db';
import type { ExpenseRecord, HealthSubCategory, PaymentMode, ReceiptAttachment } from '../types';
import { formatCurrency, formatDate, getTodayDateString } from '../utils/formatters';
import { exportExpensesToExcel, exportExpensesToCSV } from '../utils/exportData';
import { ReceiptUploader } from '../components/common/ReceiptUploader';
import { VoiceEntryBar } from '../components/common/VoiceEntryBar';
import { ReceiptViewerModal } from '../components/common/ReceiptViewerModal';
import { ReceiptDiscrepancyBadge } from '../components/common/ReceiptDiscrepancyBadge';
import { ThemedSelect } from '../components/common/ThemedSelect';
import { ThemedDatePicker } from '../components/common/ThemedDatePicker';
import { TagInput } from '../components/common/TagInput';
import { AutoTextarea } from '../components/common/AutoTextarea';
import { PeriodFilter } from '../components/common/PeriodFilter';
import { UpiPaySection, UpiSmsQuickFill, type UpiNotice } from '../components/common/UpiPaymentWidgets';
import { createInitialPeriod, isDateInPeriod, type PeriodFilterState } from '../utils/period';
import type { ParsedBankOrUpiDetails, ParsedUpiUri } from '../utils/upiParser';

const HEALTH_SUBCATS: HealthSubCategory[] = [
  'Doctor Consultation',
  'Pharmacy & Medicines',
  'Lab Tests',
  'Hospitalization',
  'Equipment',
  'Other'
];

const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Cash', 'Card', 'NetBanking'];

export const HealthTracker: React.FC = () => {
  const { user } = useAuth();
  const { db, scheduleAutoSync, updateExpense, pendingSharedExpense, clearPendingSharedExpense } = useDatabase();
  const allExpenses = useLiveQuery(() => db.expenses.reverse().sortBy('date'), [db]);

  // Filter only health expenses
  const healthExpenses = useMemo(() => {
    if (!allExpenses) return [];
    return allExpenses.filter(e => e.isHealth || e.category === 'Health & Medical');
  }, [allExpenses]);

  // Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isModalMaximized, setIsModalMaximized] = useState(false);
  const [voiceAutoStart, setVoiceAutoStart] = useState(false);

  useEffect(() => {
    if (!isModalOpen) setVoiceAutoStart(false);
  }, [isModalOpen]);

  useEffect(() => {
    const checkQuickAdd = (e?: Event) => {
      const fromEvent = e?.type === 'scorpio:quickadd-expand';
      if (!fromEvent && !window.location.hash.includes('quickAdd=1')) return;
      const raw = sessionStorage.getItem('scorpio_quick_add_draft');
      if (!raw) return;
      try {
        const draft = JSON.parse(raw);
        if (draft.group === 'health') {
          sessionStorage.removeItem('scorpio_quick_add_draft');
          if (draft.amount) setAmount(String(draft.amount));
          if (draft.category) setHealthSubCategory(draft.category as HealthSubCategory);
          if (draft.paidTo) setPaidTo(draft.paidTo);
          if (draft.date) setDate(draft.date);
          setVoiceAutoStart(Boolean(draft.voiceActive));
          setIsModalOpen(true);
        }
      } catch {
        // ignore
      }
    };
    checkQuickAdd();
    window.addEventListener('hashchange', checkQuickAdd);
    window.addEventListener('scorpio:quickadd-expand', checkQuickAdd);
    return () => {
      window.removeEventListener('hashchange', checkQuickAdd);
      window.removeEventListener('scorpio:quickadd-expand', checkQuickAdd);
    };
  }, []);
  const [editingHealth, setEditingHealth] = useState<ExpenseRecord | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [summaryGroupBy, setSummaryGroupBy] = useState<'subcategory' | 'date' | 'doctorName'>('subcategory');
  const [deselectedSummaryKeys, setDeselectedSummaryKeys] = useState<Set<string>>(() => new Set());
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayDateString());
  const [healthSubCategory, setHealthSubCategory] = useState<HealthSubCategory>('Doctor Consultation');
  const [tag, setTag] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [notes, setNotes] = useState('');
  const [receipts, setReceipts] = useState<ReceiptAttachment[]>([]);
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [modalNotice, setModalNotice] = useState<UpiNotice | null>(null);
  const [pageBanner, setPageBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingSharedExpense || pendingSharedExpense.targetDestination !== 'health') return;

    setAmount(pendingSharedExpense.amount ? String(pendingSharedExpense.amount) : '');
    setDate(pendingSharedExpense.date || getTodayDateString());
    setHealthSubCategory(pendingSharedExpense.suggestedHealthSubCategory || 'Pharmacy & Medicines');
    setTag('');
    setPaidTo(pendingSharedExpense.payee || pendingSharedExpense.payeeName || '');
    setPaymentMode(pendingSharedExpense.paymentMode || 'UPI');
    setNotes(pendingSharedExpense.notes || '');
    setReceipts(pendingSharedExpense.receipt ? [pendingSharedExpense.receipt] : []);
    setUpiId(pendingSharedExpense.upiId || '');
    setPayeeName(pendingSharedExpense.payeeName || pendingSharedExpense.payee || '');
    setModalNotice({
      text: pendingSharedExpense.receipt
        ? 'Auto-filled Health record from shared UPI screenshot! Review and tap Save Medical Expense.'
        : pendingSharedExpense.upiId
        ? 'Loaded shared UPI payment link — tap Pay via UPI App or adjust details.'
        : 'Auto-filled Health record from shared payment text! Review and save.',
      type: 'success'
    });
    setIsModalOpen(true);
    clearPendingSharedExpense();
  }, [pendingSharedExpense, clearPendingSharedExpense]);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubCatFilter, setSelectedSubCatFilter] = useState<string>('ALL');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilterState>(() => createInitialPeriod('ALL'));
  const [viewingReceipt, setViewingReceipt] = useState<ReceiptAttachment | null>(null);

  // Dynamic tags from existing health records
  const availableTags = useMemo(() => {
    if (!healthExpenses) return [];
    const set = new Set<string>();
    healthExpenses.forEach(e => {
      if (e.tag?.trim()) set.add(e.tag.trim());
    });
    return Array.from(set);
  }, [healthExpenses]);

  const handleOpenAdd = () => {
    setEditingHealth(null);
    setAmount('');
    setDate(getTodayDateString());
    setHealthSubCategory(getDefaultCategory(user?.email || 'guest', 'health', 'Doctor Consultation'));
    setTag('');
    setPaidTo('');
    setPaymentMode('UPI');
    setNotes('');
    setReceipts([]);
    setUpiId('');
    setPayeeName('');
    setModalNotice(null);
    setIsModalOpen(true);
  };

  const applyParsedHealthUpi = (details: ParsedBankOrUpiDetails, parsedUri: ParsedUpiUri | null = null) => {
    if (details.amount) setAmount(details.amount.toString());
    if (details.date) setDate(details.date);
    if (details.paymentMode) setPaymentMode(details.paymentMode);
    if (details.payee) setPayeeName(details.payee);
    if (details.notes) setNotes(prev => (prev.trim() ? prev : details.notes));
    if (parsedUri) {
      setUpiId(parsedUri.payeeAddress);
      if (parsedUri.payeeName) setPayeeName(parsedUri.payeeName);
    }
  };

  const saveMedicalRecord = async (overrideNotes?: string) => {
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      alert('Please enter a valid amount.');
      return false;
    }

    const now = new Date().toISOString();
    const record: ExpenseRecord = {
      amount: parsedAmount,
      date,
      category: 'Health & Medical',
      tag: tag.trim() || undefined,
      paidTo: paidTo.trim() || undefined,
      isHealth: true,
      healthSubCategory,
      paymentMode,
      notes: (overrideNotes !== undefined ? overrideNotes : notes).trim(),
      receipts,
      createdAt: now,
      updatedAt: now
    };

    if (editingHealth?.id) {
      await updateExpense(editingHealth.id, {
        amount: parsedAmount,
        date,
        healthSubCategory,
        tag: tag.trim() || undefined,
      paidTo: paidTo.trim() || undefined,
        paymentMode,
        notes: notes.trim(),
        receipts
      });
      setEditingHealth(null);
      setIsModalOpen(false);
      return;
    }

    await db.expenses.add(record);
    scheduleAutoSync();
    setIsModalOpen(false);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveMedicalRecord();
  };

  const openEditModal = (item: ExpenseRecord) => {
    setEditingHealth(item);
    setAmount(item.amount.toString());
    setDate(item.date);
    setHealthSubCategory(item.healthSubCategory || 'Doctor Consultation');
    setTag(item.tag || '');
    setPaidTo(item.paidTo || '');
    setPaymentMode(item.paymentMode);
    setNotes(item.notes || '');
    setReceipts(item.receipts || []);
    setUpiId('');
    setPayeeName('');
    setModalNotice(null);
    setIsModalOpen(true);
  };

  const handleDelete = async (id?: number) => {
    if (!id) return;
    if (confirm('Delete this medical record?')) {
      const existing = await db.expenses.get(id);
      if (existing) recordDeletedKey('expenses', existing.createdAt);
      await db.expenses.delete(id);
      scheduleAutoSync();
    }
  };

  const periodHealthExpenses = useMemo(() => {
    return healthExpenses.filter(item => isDateInPeriod(item.date, periodFilter));
  }, [healthExpenses, periodFilter]);

  const filtered = useMemo(() => {
    return periodHealthExpenses.filter(item => {
      if (selectedSubCatFilter !== 'ALL' && item.healthSubCategory !== selectedSubCatFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesNotes = (item.notes || '').toLowerCase().includes(q);
        const matchesSubcat = (item.healthSubCategory || '').toLowerCase().includes(q);
        const matchesTag = (item.tag || '').toLowerCase().includes(q);
        const matchesReceiptText = item.receipts?.some(r => (r.ocrText || '').toLowerCase().includes(q));
        return matchesNotes || matchesSubcat || matchesTag || matchesReceiptText;
      }
      return true;
    });
  }, [periodHealthExpenses, selectedSubCatFilter, searchQuery]);

  const totalHealthSpend = useMemo(() => {
    return filtered.reduce((s, e) => s + (e.amount || 0), 0);
  }, [filtered]);

  // Subcategory breakdown
  const subcatBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    for (const exp of periodHealthExpenses) {
      const sub = exp.healthSubCategory || 'Other';
      map[sub] = (map[sub] || 0) + exp.amount;
    }
    return map;
  }, [periodHealthExpenses]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <HeartPulse className="w-6 h-6 text-rose-500" />
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">Health & Medical Vault</h2>
          </div>
          <p className="text-xs text-slate-500">
            Track prescriptions, doctor visits, lab tests & export for insurance or tax (80D) claims
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => exportExpensesToExcel(filtered, 'Scorpio_Medical_Expenses.xlsx')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition border border-slate-200 dark:border-slate-700"
            title="Export Medical Claims to Excel"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">Export Excel</span>
          </button>

          <button
            onClick={() => exportExpensesToCSV(filtered, 'Scorpio_Medical_Expenses.csv')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition border border-slate-200 dark:border-slate-700"
            title="Export to CSV"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">CSV</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-md shadow-rose-600/20"
          >
            <Plus className="w-4 h-4" />
            Log Health Expense
          </button>
        </div>
      </div>

      {/* Period Filter */}
      {pageBanner && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-rose-500 shrink-0" />
            {pageBanner}
          </span>
          <button
            type="button"
            onClick={() => setPageBanner(null)}
            className="text-rose-600 dark:text-rose-300 hover:opacity-75"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <PeriodFilter
        value={periodFilter}
        onChange={setPeriodFilter}
        includeAll={true}
        accentColor="rose"
      />

      {/* Subcategory Pills Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {HEALTH_SUBCATS.map(sub => {
          const val = subcatBreakdown[sub] || 0;
          return (
            <div
              key={sub}
              onClick={() => setSelectedSubCatFilter(selectedSubCatFilter === sub ? 'ALL' : sub)}
              className={`p-3 rounded-2xl border cursor-pointer transition text-left space-y-1 ${
                selectedSubCatFilter === sub
                  ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-400 dark:border-rose-600 shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-rose-200'
              }`}
            >
              <p className="text-[11px] font-medium text-slate-500 truncate">{sub}</p>
              <p className="font-extrabold text-sm text-slate-900 dark:text-white">
                {formatCurrency(val)}
              </p>
            </div>
          );
        })}
      </div>

      {/* Search & Subcat Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search prescriptions, doctor names, or receipt OCR..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>

        <ThemedSelect
          value={selectedSubCatFilter}
          onChange={setSelectedSubCatFilter}
          options={[
            { value: 'ALL', label: 'All Medical Types' },
            ...HEALTH_SUBCATS.map(sc => ({ value: sc, label: sc })),
          ]}
          buttonClassName="!py-2 !text-xs !font-semibold !bg-white dark:!bg-slate-900"
        />
      </div>

      {/* Total Banner */}
      <div className="px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex items-center justify-between text-xs">
        <span className="font-semibold text-rose-900 dark:text-rose-200">
          Showing {filtered.length} medical records
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowSummary(prev => !prev)}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 font-bold hover:bg-rose-100/60 transition"
          >
            {showSummary ? 'Hide Summary' : 'Summarize'}
          </button>
          <span className="font-black text-rose-700 dark:text-rose-300 text-base tabular-nums">
            Total: {formatCurrency(totalHealthSpend)}
          </span>
        </div>
      </div>

      {showSummary && filtered.length > 0 && (() => {
        const summaryEntries = Object.entries(
          filtered.reduce<Record<string, { count: number; total: number }>>((acc, item) => {
            const key =
              summaryGroupBy === 'subcategory'
                ? item.healthSubCategory || 'General'
                : summaryGroupBy === 'date'
                ? formatDate(item.date)
                : item.paidTo || 'Unspecified';
            if (!acc[key]) acc[key] = { count: 0, total: 0 };
            acc[key].count += 1;
            acc[key].total += item.amount;
            return acc;
          }, {})
        ).sort((a, b) => b[1].total - a[1].total);

        const selectedSummaryStats = summaryEntries.reduce(
          (acc, [label, stats]) => {
            if (!deselectedSummaryKeys.has(label)) {
              acc.total += stats.total;
              acc.count += stats.count;
              acc.selectedGroups += 1;
            }
            return acc;
          },
          { total: 0, count: 0, selectedGroups: 0 }
        );

        const toggleSummaryKey = (key: string) => {
          setDeselectedSummaryKeys(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
          });
        };

        return (
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Health Summary
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-300 text-[11px] font-bold tabular-nums">
                  Selected Total: {formatCurrency(selectedSummaryStats.total)} ({selectedSummaryStats.count})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {(['subcategory', 'date', 'doctorName'] as const).map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setSummaryGroupBy(mode);
                      setDeselectedSummaryKeys(new Set());
                    }}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                      summaryGroupBy === mode
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {mode === 'subcategory' ? 'By Category' : mode === 'date' ? 'By Day' : 'By Doctor/Clinic'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setDeselectedSummaryKeys(new Set())}
                  disabled={deselectedSummaryKeys.size === 0}
                  className="px-2 py-1 rounded-lg font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 disabled:opacity-40 transition"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setDeselectedSummaryKeys(new Set(summaryEntries.map(([label]) => label)))}
                  disabled={selectedSummaryStats.selectedGroups === 0}
                  className="px-2 py-1 rounded-lg font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 disabled:opacity-40 transition"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto">
              {summaryEntries.map(([label, stats]) => {
                const isSelected = !deselectedSummaryKeys.has(label);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleSummaryKey(label)}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs text-left transition ${
                      isSelected
                        ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                        : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200/70 dark:border-slate-800 opacity-55'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0 ${
                          isSelected
                            ? 'bg-rose-600 text-white'
                            : 'border border-slate-300 dark:border-slate-600 text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">{label}</p>
                        <p className="text-[10px] text-slate-400">{stats.count} {stats.count === 1 ? 'record' : 'records'}</p>
                      </div>
                    </div>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0 ml-2">
                      {formatCurrency(stats.total)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Health List */}
      {filtered.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <HeartPulse className="w-12 h-12 text-rose-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Health Expenses Logged</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Log pharmacy bills, lab reports, doctor consultation fees, and hospital receipts here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {(showSummary && deselectedSummaryKeys.size > 0
            ? filtered.filter(item => {
                const key =
                  summaryGroupBy === 'subcategory'
                    ? item.healthSubCategory || 'General'
                    : summaryGroupBy === 'date'
                    ? formatDate(item.date)
                    : item.paidTo || 'Unspecified';
                return !deselectedSummaryKeys.has(key);
              })
            : filtered
          ).map(item => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-rose-300 dark:hover:border-rose-800 transition space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-base text-slate-900 dark:text-white">
                      {formatCurrency(item.amount)}
                    </span>
                    <ReceiptDiscrepancyBadge receipts={item.receipts} expectedTotal={item.amount} />
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        openEditModal(item);
                        setEditingHealth(null);
                        setDate(getTodayDateString());
                      }}
                      className="p-1.5 text-slate-300 hover:text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-lg transition"
                      title="Log again today"
                    >
                      <CopyPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="p-1.5 text-slate-300 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition"
                      title="Edit health entry"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition"
                      title="Delete health entry"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                      {item.healthSubCategory || 'Medical'}
                    </span>
                    {item.tag && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 font-bold">
                        <User className="w-3 h-3 text-violet-500 shrink-0" />
                        {item.tag}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {formatDate(item.date)}
                    </span>
                    <span>•</span>
                    <span className="font-medium">{item.paymentMode}</span>
                  </div>
                </div>
              </div>

              {item.notes && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                  {item.notes}
                </p>
              )}

              {item.receipts && item.receipts.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-semibold text-slate-400">Prescriptions & Bills:</span>
                  {item.receipts.map(r => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setViewingReceipt(r)}
                      className="relative h-12 w-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 hover:opacity-80 transition group"
                    >
                      <img src={r.dataUrl} alt={r.name} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add Modal */}
      {isModalOpen && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${isModalMaximized ? 'p-0' : 'p-4'} bg-slate-900/30 dark:bg-black/70 backdrop-blur-sm animate-fadeIn`}>
          <div className={`relative isolate w-full bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col ${isModalMaximized ? 'h-screen max-w-none max-h-none rounded-none' : 'max-w-lg rounded-3xl max-h-[90vh]'}`}>
            
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-5 h-5 text-rose-500" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">Log Health & Medical Bill</h3>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalMaximized(m => !m)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  title={isModalMaximized ? 'Restore' : 'Maximize'}
                >
                  {isModalMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => {
                    setIsModalOpen(false);
                    setIsModalMaximized(false);
                    setEditingHealth(null);
                    setAmount('');
                    setNotes('');
                    setPaidTo('');
                    setReceipts([]);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
              <VoiceEntryBar
                active={isModalOpen}
                autoStart={voiceAutoStart}
                snapshot={{ group: 'health', amount, healthSubCategory, paymentMode, paidTo, date, notes }}
                onCommand={(cmd) => {
                  if (cmd === 'save') {
                    const form = document.querySelector('form') as HTMLFormElement | null;
                    form?.requestSubmit();
                  } else if (cmd === 'cancel') {
                    setVoiceAutoStart(false);
                    setIsModalOpen(false);
                  } else if (cmd === 'stop') {
                    setVoiceAutoStart(false);
                  } else if (cmd === 'fullscreen') {
                    setIsModalMaximized(true);
                  }
                }}
                onApply={(parsed, raw) => {
                  const updated: string[] = [];
                  if (parsed.amount) { setAmount(parsed.amount); updated.push('amount'); }
                  if (parsed.category) { setHealthSubCategory(parsed.category as HealthSubCategory); updated.push('category'); }
                  if (parsed.paymentMode) { setPaymentMode(parsed.paymentMode as any); updated.push('paymentMode'); }
                  if (parsed.paidTo) { setPaidTo(parsed.paidTo); updated.push('payee'); }
                  if (parsed.date && parsed.hasExplicitDate) {
                    setDate(parsed.date);
                    updated.push('date');
                  }
                  if (parsed.tag) { setTag(parsed.tag); updated.push('tag'); }
                  if (parsed.notes) {
                    setNotes(prev => {
                      const trimmed = prev.trim();
                      if (!trimmed || /\b(?:notes?|description)\b/i.test(raw)) return parsed.notes!;
                      if (trimmed.includes(parsed.notes!)) return trimmed;
                      return `${trimmed}\n${parsed.notes}`;
                    });
                    updated.push('notes');
                  }
                  return updated;
                }}
              />
              {modalNotice && (
                <div
                  className={`p-3 rounded-2xl text-xs font-semibold flex items-start gap-2 border ${
                    modalNotice.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                      : modalNotice.type === 'error'
                      ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                      : 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800'
                  }`}
                >
                  {modalNotice.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span className="flex-1">{modalNotice.text}</span>
                </div>
              )}

              <UpiSmsQuickFill
                buttonLabel="Auto-Fill Medical Entry"
                onAutoFill={applyParsedHealthUpi}
                onNotify={setModalNotice}
              />

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="0.00"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-base focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Date *
                  </label>
                  <ThemedDatePicker
                    value={date}
                    onChange={setDate}
                    buttonClassName="py-2.5 text-xs font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Medical Subcategory
                  </label>
                  <ThemedSelect
                    value={healthSubCategory}
                    onChange={v => setHealthSubCategory(v as HealthSubCategory)}
                    options={getCategoriesForGroup(user?.email || 'guest', 'health', HEALTH_SUBCATS).map(sc => ({
                      value: sc,
                      label: sc,
                    }))}
                    buttonClassName="!py-2.5 !text-xs !font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Payment Mode
                  </label>
                  <ThemedSelect
                    value={paymentMode}
                    onChange={v => setPaymentMode(v as PaymentMode)}
                    options={PAYMENT_MODES.map(m => ({ value: m, label: m }))}
                    buttonClassName="!py-2.5 !text-xs !font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Doctor / Clinic / Pharmacy Name & Notes
                </label>
                <AutoTextarea
                  placeholder="e.g. Dr. Sharma Clinic - Cardiology consult & blood tests"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Paid to / Recipient (Optional)
                </label>
                <input
                  type="text"
                  value={paidTo}
                  onChange={e => setPaidTo(e.target.value)}
                  placeholder="e.g. Apollo Pharmacy, Dr. Sharma"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <TagInput
                value={tag}
                onChange={setTag}
                label="Patient / For Whom / Tag (Optional)"
                placeholder="e.g. Dad, Mom, Self, Child"
                suggestedTags={['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family', ...availableTags.filter(t => !['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family'].includes(t))]}
              />

              <ReceiptUploader
                receipts={receipts}
                onChange={setReceipts}
                onAutoFillAmount={amt => setAmount(amt.toString())}
                onAutoFillDate={dStr => setDate(dStr)}
                onAutoFillDetails={details => applyParsedHealthUpi(details)}
                onAutoFillItemDescription={desc =>
                  setNotes(prev => (prev ? `${prev}\n${desc}` : desc))
                }
              />

              {paymentMode === 'UPI' && (
                <UpiPaySection
                  amount={parseFloat(amount) || 0}
                  defaultNote={notes}
                  initialUpiId={upiId}
                  initialPayeeName={payeeName}
                  accentColor="rose"
                  confirmLabel="Yes, Paid — Save Medical Entry"
                  onPayeeNameChange={setPayeeName}
                  onQrOrUriParsed={(parsed) => {
                    if (parsed.amount && !amount) setAmount(parsed.amount.toString());
                    if (parsed.note && !notes) setNotes(parsed.note);
                  }}
                  onPaymentSuccess={async ({ txnRef, upiId: paidUpi, payeeLabel, amount: paidAmt }) => {
                    const baseNote = notes.trim() || `Paid to ${payeeLabel}`;
                    const finalNote = txnRef
                      ? `${baseNote} • UPI Txn: ${txnRef}`
                      : `${baseNote} • UPI (${paidUpi})`;
                    const saved = await saveMedicalRecord(finalNote);
                    if (saved) {
                      setPageBanner(
                        `Paid ${formatCurrency(paidAmt)} via UPI & logged medical entry${txnRef ? ` (Ref: ${txnRef})` : ''}!`
                      );
                      window.setTimeout(() => setPageBanner(null), 6000);
                    }
                  }}
                  onNotify={setModalNotice}
                />
              )}

              </div>

              <div className="shrink-0 px-6 py-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => {
                  setIsModalOpen(false);
                  setEditingHealth(null);
                  setAmount('');
                  setNotes('');
                  setPaidTo('');
                  setReceipts([]);
                }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20"
                >
                  Save Medical Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingReceipt && (
        <ReceiptViewerModal
          receipt={viewingReceipt}
          onClose={() => setViewingReceipt(null)}
          onUpdateItems={async items => {
            if (!viewingReceipt) return;
            const owner = healthExpenses.find(exp =>
              (exp.receipts || []).some(r => r.id === viewingReceipt.id)
            );
            if (owner?.id) {
              const updatedReceipts = owner.receipts.map(r =>
                r.id === viewingReceipt.id ? { ...r, detectedItems: items } : r
              );
              await updateExpense(owner.id, { receipts: updatedReceipts, updatedAt: new Date().toISOString() });
            }
          }}
          onUpdateDataUrl={async dataUrl => {
            if (!viewingReceipt) return;
            const owner = healthExpenses.find(exp =>
              (exp.receipts || []).some(r => r.id === viewingReceipt.id)
            );
            if (owner?.id) {
              const updatedReceipts = owner.receipts.map(r =>
                r.id === viewingReceipt.id ? { ...r, dataUrl } : r
              );
              await updateExpense(owner.id, { receipts: updatedReceipts, updatedAt: new Date().toISOString() });
            }
          }}
          expectedTotal={
            healthExpenses.find(exp =>
              (exp.receipts || []).some(r => r.id === viewingReceipt.id)
            )?.amount
          }
          onDeleteReceipt={async () => {
            if (!viewingReceipt) return;
            const owner = healthExpenses.find(exp =>
              (exp.receipts || []).some(r => r.id === viewingReceipt.id)
            );
            if (owner?.id) {
              const updatedReceipts = (owner.receipts || []).filter(r => r.id !== viewingReceipt.id);
              await updateExpense(owner.id, { receipts: updatedReceipts, updatedAt: new Date().toISOString() });
            }
            setViewingReceipt(null);
          }}
        />
      )}
    </div>
  );
};
