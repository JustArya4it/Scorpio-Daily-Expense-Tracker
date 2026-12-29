import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Trash2,
  ReceiptIndianRupee as Receipt,
  HeartPulse,
  FileSpreadsheet,
  X,
  Calendar,
  User,
  CheckCircle2,
  AlertCircle,
  HandCoins,
  Bell,
  Clock,
  Send,
  Pencil,
  CopyPlus,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { useDatabase } from '../context/DatabaseContext';
import { recordDeletedKey } from '../db';
import { useAuth } from '../context/AuthContext';
import { getCategoriesForGroup, getDefaultCategory } from '../utils/customCategories';
import type { ExpenseRecord, ExpenseCategory, HealthSubCategory, PaymentMode, ReceiptAttachment } from '../types';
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
import { BudgetSummaryCard } from '../components/common/BudgetSummaryCard';
import { registerBackHandler } from '../utils/backNavigation';
import { BudgetDrawerModal, type BudgetEditTarget } from '../components/common/BudgetDrawerModal';
import { UpiPaySection, UpiSmsQuickFill, type UpiNotice } from '../components/common/UpiPaymentWidgets';
import { createInitialPeriod, isDateInPeriod, type PeriodFilterState } from '../utils/period';
import { type ParsedBankOrUpiDetails, type ParsedUpiUri } from '../utils/upiParser';
import {
  cancelLendReturnNotification,
  scheduleLendReturnNotification
} from '../services/notifications';

const CATEGORIES: ExpenseCategory[] = [
  'Food & Dining',
  'Travel & Fuel',
  'Groceries',
  'Shopping',
  'Health & Medical',
  'Utilities',
  'Entertainment',
  'Education',
  'Personal Care',
  'Lend Money',
  'Send Money',
  'Other'
];

const HEALTH_SUBCATS: HealthSubCategory[] = [
  'Doctor Consultation',
  'Pharmacy & Medicines',
  'Lab Tests',
  'Hospitalization',
  'Equipment',
  'Other'
];

const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Cash', 'Card', 'NetBanking'];

export const Expenses: React.FC = () => {
  const { user } = useAuth();
  const { db, scheduleAutoSync, updateExpense, pendingSharedExpense, clearPendingSharedExpense } = useDatabase();
  const expenses = useLiveQuery(() => db.expenses.reverse().sortBy('date'), [db]);

  // Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isModalMaximized, setIsModalMaximized] = useState(false);
  const [voiceAutoStart, setVoiceAutoStart] = useState(false);
  const [voiceHighlight, setVoiceHighlight] = useState<string[]>([]);

  const hlClass = (field: string) =>
    voiceHighlight.includes(field)
      ? 'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 shadow-sm shadow-emerald-500/20 transition-all duration-300'
      : 'transition-all duration-300';

  useEffect(() => {
    if (!isModalOpen) {
      setVoiceAutoStart(false);
      setVoiceHighlight([]);
    }
  }, [isModalOpen]);

  useEffect(() => {
    const checkQuickAdd = (e?: Event) => {
      const fromEvent = e?.type === 'scorpio:quickadd-expand';
      if (!fromEvent && !window.location.hash.includes('quickAdd=1')) return;
      const raw = sessionStorage.getItem('scorpio_quick_add_draft');
      if (!raw) return;
      try {
        const draft = JSON.parse(raw);
        if (draft.group === 'expenses') {
          sessionStorage.removeItem('scorpio_quick_add_draft');
          if (draft.amount) setAmount(String(draft.amount));
          if (draft.category) setCategory(draft.category as ExpenseCategory);
          if (draft.paidTo) setPaidTo(draft.paidTo);
          if (draft.date) setDate(draft.date);
          setVoiceAutoStart(Boolean(draft.voiceActive));
          setEditingExpense(null);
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
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayDateString());
  const [category, setCategory] = useState<ExpenseCategory>('Food & Dining');
  const [tag, setTag] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [isHealth, setIsHealth] = useState(false);
  const [healthSubCategory, setHealthSubCategory] = useState<HealthSubCategory>('Doctor Consultation');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [notes, setNotes] = useState('');
  const [receipts, setReceipts] = useState<ReceiptAttachment[]>([]);
  const [lentTo, setLentTo] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [notifyOnReturn, setNotifyOnReturn] = useState(true);

  // Bank SMS / UPI Integration State
  const [sharedSmsText, setSharedSmsText] = useState('');
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [modalNotice, setModalNotice] = useState<UpiNotice | null>(null);
  const [pageBanner, setPageBanner] = useState<string | null>(null);

  // Search & Filters
  const location = useLocation();
  const initialNavPeriod = (location.state as { period?: PeriodFilterState } | null)?.period;
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilterState>(
    () => initialNavPeriod || createInitialPeriod('ALL')
  );

  useEffect(() => {
    const passed = (location.state as { period?: PeriodFilterState } | null)?.period;
    if (passed) {
      setPeriodFilter(passed);
    }
  }, [location.state]);
  const [isBudgetOpen, setIsBudgetOpen] = useState(false);
  const [budgetTarget, setBudgetTarget] = useState<BudgetEditTarget | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [summaryGroupBy, setSummaryGroupBy] = useState<'category' | 'date' | 'paymentMode' | 'tag' | 'paidTo'>('category');
  const [deselectedSummaryKeys, setDeselectedSummaryKeys] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!isModalOpen) return;
    return registerBackHandler('expenses-add-edit-modal', () => {
      setIsModalOpen(false);
      setEditingExpense(null);
    });
  }, [isModalOpen]);

  useEffect(() => {
    if (!isBudgetOpen) return;
    return registerBackHandler('expenses-budget-modal', () => setIsBudgetOpen(false));
  }, [isBudgetOpen]);

  const handleOpenBudget = (target?: BudgetEditTarget) => {
    setBudgetTarget(target || null);
    setIsBudgetOpen(true);
  };

  // Dynamic tags from existing expenses
  const availableTags = useMemo(() => {
    if (!expenses) return [];
    const set = new Set<string>();
    expenses.forEach(e => {
      if (e.tag?.trim()) set.add(e.tag.trim());
    });
    return Array.from(set);
  }, [expenses]);

  // Receipt Viewer
  const [viewingReceipt, setViewingReceipt] = useState<ReceiptAttachment | null>(null);

  useEffect(() => {
    if (!viewingReceipt) return;
    return registerBackHandler('expenses-receipt-modal', () => setViewingReceipt(null));
  }, [viewingReceipt]);

  const applyParsedBankDetails = useCallback((details: ParsedBankOrUpiDetails) => {
    if (details.amount && !amount) {
      setAmount(details.amount.toString());
    }
    if (details.date) {
      setDate(details.date);
    }
    if (details.paymentMode) {
      setPaymentMode(details.paymentMode);
    }
    if (details.suggestedCategory) {
      handleCategoryChange(details.suggestedCategory);
    }
    if (details.payee && !payeeName) {
      setPayeeName(details.payee);
    }
    if (details.notes) {
      setNotes(prev => (prev.trim() ? prev : details.notes));
    }
  }, [amount, payeeName]);

  // Consume Android Share Sheet payload (e.g. screenshot or link shared from ICICI iMobile)
  useEffect(() => {
    if (
      !pendingSharedExpense ||
      (pendingSharedExpense.targetDestination && pendingSharedExpense.targetDestination !== 'expenses')
    ) {
      return;
    }

    setAmount(pendingSharedExpense.amount ? String(pendingSharedExpense.amount) : '');
    setDate(pendingSharedExpense.date || getTodayDateString());
    handleCategoryChange(pendingSharedExpense.category || 'Food & Dining');
    setTag('');
    setPaidTo(pendingSharedExpense.payee || pendingSharedExpense.payeeName || '');
    setPaymentMode(pendingSharedExpense.paymentMode || 'UPI');
    setNotes(pendingSharedExpense.notes || '');
    setReceipts(pendingSharedExpense.receipt ? [pendingSharedExpense.receipt] : []);
    setUpiId(pendingSharedExpense.upiId || '');
    setPayeeName(pendingSharedExpense.payeeName || '');
    setSharedSmsText(pendingSharedExpense.rawSharedText || '');
    setModalNotice({
      text: pendingSharedExpense.receipt
        ? 'Auto-filled from shared ICICI / UPI screenshot! Review and tap Save Expense.'
        : pendingSharedExpense.upiId
        ? 'Loaded shared UPI payment link — tap Pay via UPI App or adjust details.'
        : 'Auto-filled from shared payment text! Review and tap Save Expense.',
      type: 'success'
    });
    setIsModalOpen(true);
    clearPendingSharedExpense();
  }, [pendingSharedExpense, clearPendingSharedExpense]);

  const handleOpenAdd = () => {
    setAmount('');
    setDate(getTodayDateString());
    setEditingExpense(null);
    setCategory(getDefaultCategory(user?.email || 'guest', 'expenses', 'Food & Dining'));
    setTag('');
    setPaidTo('');
    setIsHealth(false);
    setHealthSubCategory('Doctor Consultation');
    setPaymentMode('UPI');
    setNotes('');
    setReceipts([]);
    setLentTo('');
    setSentTo('');
    setReturnDate('');
    setNotifyOnReturn(true);
    setSharedSmsText('');
    setUpiId('');
    setPayeeName('');
    setModalNotice(null);
    setIsModalOpen(true);
  };

  const handleCategoryChange = (cat: ExpenseCategory) => {
    setCategory(cat);
    if (cat === 'Health & Medical') {
      setIsHealth(true);
    } else {
      setIsHealth(false);
    }
    if (cat === 'Lend Money' && !lentTo.trim() && payeeName.trim()) {
      setLentTo(payeeName.trim());
    }
    if (cat === 'Send Money' && !sentTo.trim() && payeeName.trim()) {
      setSentTo(payeeName.trim());
    }
  };

  const saveExpenseRecord = async (overrideNotes?: string) => {
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      alert('Please enter a valid amount.');
      return false;
    }

    if (category === 'Lend Money') {
      if (!lentTo.trim()) {
        setModalNotice({ text: 'Please enter the borrower name for Lend Money.', type: 'error' });
        return false;
      }
      if (!returnDate) {
        setModalNotice({
          text: 'Please choose the Expected Return Date so we can notify you when it is due back.',
          type: 'error'
        });
        return false;
      }
    }

    if (category === 'Send Money' && !sentTo.trim()) {
      setModalNotice({ text: 'Please enter the recipient name for Send Money.', type: 'error' });
      return false;
    }

    const now = new Date().toISOString();
    const record: ExpenseRecord = {
      amount: parsedAmount,
      date,
      category,
      tag: tag.trim() || undefined,
      paidTo: paidTo.trim() || undefined,
      isHealth: category === 'Health & Medical' || isHealth,
      healthSubCategory: (category === 'Health & Medical' || isHealth) ? healthSubCategory : undefined,
      paymentMode,
      notes: (overrideNotes !== undefined ? overrideNotes : notes).trim(),
      ...(category === 'Lend Money'
        ? {
            lentTo: lentTo.trim(),
            returnDate,
            lendStatus: 'Pending' as const,
            notifyOnReturn
          }
        : {}),
      ...(category === 'Send Money'
        ? {
            sentTo: sentTo.trim()
          }
        : {}),
      receipts,
      createdAt: now,
      updatedAt: now
    };

    if (editingExpense?.id) {
      await updateExpense(editingExpense.id, {
        amount: parsedAmount,
        date,
        category,
        tag: tag.trim() || undefined,
      paidTo: paidTo.trim() || undefined,
        isHealth: category === 'Health & Medical' || isHealth,
        healthSubCategory: (category === 'Health & Medical' || isHealth) ? healthSubCategory : undefined,
        paymentMode,
        notes: (overrideNotes !== undefined ? overrideNotes : notes).trim(),
        lentTo: category === 'Lend Money' ? lentTo.trim() : undefined,
        returnDate: category === 'Lend Money' ? returnDate : undefined,
        notifyOnReturn: category === 'Lend Money' ? notifyOnReturn : undefined,
        sentTo: category === 'Send Money' ? sentTo.trim() : undefined,
        receipts
      });
      setEditingExpense(null);
      setIsModalOpen(false);
      return true;
    }

    const addedId = await db.expenses.add(record);
    if (category === 'Lend Money' && notifyOnReturn && returnDate) {
      const notifRes = await scheduleLendReturnNotification({ ...record, id: addedId });
      if (notifRes.scheduled) {
        setPageBanner(
          `Saved Lend Money to ${lentTo.trim()} — reminder notification scheduled for ${formatDate(returnDate)}.`
        );
        window.setTimeout(() => setPageBanner(null), 6000);
      }
    }
    scheduleAutoSync();
    setIsModalOpen(false);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveExpenseRecord();
  };

  const handleAutoFillSms = (parsed: ParsedBankOrUpiDetails, parsedUri: ParsedUpiUri | null) => {
    if (parsed.amount) setAmount(parsed.amount.toString());
    if (parsed.date) setDate(parsed.date);
    if (parsed.paymentMode) setPaymentMode(parsed.paymentMode);
    if (parsed.suggestedCategory) handleCategoryChange(parsed.suggestedCategory);
    if (parsed.payee) setPayeeName(parsed.payee);
    if (parsed.notes) setNotes(parsed.notes);

    if (parsedUri) {
      setUpiId(parsedUri.payeeAddress);
      if (parsedUri.payeeName) setPayeeName(parsedUri.payeeName);
    }
  };

  const openEditModal = (item: ExpenseRecord) => {
    setEditingExpense(item);
    setAmount(item.amount.toString());
    setDate(item.date);
    setCategory(item.category);
    setTag(item.tag || '');
    setPaidTo(item.paidTo || '');
    setIsHealth(Boolean(item.isHealth));
    setHealthSubCategory(item.healthSubCategory || 'Doctor Consultation');
    setPaymentMode(item.paymentMode);
    setNotes(item.notes || '');
    setReceipts(item.receipts || []);
    setLentTo(item.lentTo || '');
    setSentTo(item.sentTo || '');
    setReturnDate(item.returnDate || '');
    setNotifyOnReturn(item.notifyOnReturn ?? true);
    setSharedSmsText('');
    setUpiId('');
    setPayeeName('');
    setModalNotice(null);
    setIsModalOpen(true);
  };

  const handleDelete = async (id?: number) => {
    if (!id) return;
    if (confirm('Delete this expense entry?')) {
      const existing = await db.expenses.get(id);
      if (existing) {
        await cancelLendReturnNotification(existing);
        recordDeletedKey('expenses', existing.createdAt);
      }
      await db.expenses.delete(id);
      scheduleAutoSync();
    }
  };

  const handleToggleLendStatus = async (item: ExpenseRecord) => {
    if (!item.id) return;
    const today = getTodayDateString();
    const markingReturned = item.lendStatus !== 'Returned';

    await db.expenses.update(item.id, {
      lendStatus: markingReturned ? 'Returned' : 'Pending',
      returnedDate: markingReturned ? today : undefined,
      updatedAt: new Date().toISOString()
    });

    if (markingReturned) {
      await cancelLendReturnNotification(item);
      setPageBanner(
        `Marked ${formatCurrency(item.amount)} from ${item.lentTo || 'Borrower'} as Returned!`
      );
      window.setTimeout(() => setPageBanner(null), 5000);
    } else if (item.notifyOnReturn !== false && item.returnDate) {
      await scheduleLendReturnNotification({ ...item, lendStatus: 'Pending' });
    }
    scheduleAutoSync();
  };

  const todayStr = getTodayDateString();

  const pendingLends = useMemo(() => {
    if (!expenses) return [];
    return expenses.filter(
      e => e.category === 'Lend Money' && e.lendStatus !== 'Returned'
    );
  }, [expenses]);

  const overdueLendCount = useMemo(() => {
    return pendingLends.filter(e => e.returnDate && e.returnDate < todayStr).length;
  }, [pendingLends, todayStr]);

  const totalPendingLendAmount = useMemo(() => {
    return pendingLends.reduce((sum, e) => sum + (e.amount || 0), 0);
  }, [pendingLends]);

  // Filtered expenses list
  const filteredExpenses = useMemo(() => {
    if (!expenses) return [];
    return expenses.filter(exp => {
      // Period filter
      if (!isDateInPeriod(exp.date, periodFilter)) {
        return false;
      }
      // Category filter
      if (selectedCategoryFilter !== 'ALL' && exp.category !== selectedCategoryFilter) {
        return false;
      }
      // Query filter (searches category, notes, health subcategory, and OCR text in receipts!)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesCategory = exp.category.toLowerCase().includes(q);
        const matchesNotes = (exp.notes || '').toLowerCase().includes(q);
        const matchesSubcat = (exp.healthSubCategory || '').toLowerCase().includes(q);
        const matchesTag = (exp.tag || '').toLowerCase().includes(q);
        const matchesBorrower = (exp.lentTo || '').toLowerCase().includes(q);
        const matchesRecipient = (exp.sentTo || '').toLowerCase().includes(q);
        const matchesReceiptText = exp.receipts?.some(r => (r.ocrText || '').toLowerCase().includes(q));
        return matchesCategory || matchesNotes || matchesSubcat || matchesTag || matchesBorrower || matchesRecipient || matchesReceiptText;
      }
      return true;
    });
  }, [expenses, periodFilter, selectedCategoryFilter, searchQuery]);

  const totalFilteredAmount = useMemo(() => {
    return filteredExpenses.reduce((sum, item) => sum + (item.amount || 0), 0);
  }, [filteredExpenses]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Receipt className="w-6 h-6 text-emerald-500" />
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">Daily Expenses</h2>
          </div>
          <p className="text-xs text-slate-500">Record everyday transactions with auto-compressed receipts</p>
        </div>

        <div className="flex items-center gap-2">
          {/* Export Dropdown */}
          <button
            onClick={() => exportExpensesToExcel(filteredExpenses)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition border border-slate-200 dark:border-slate-700"
            title="Export to Excel (.xlsx)"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">Export Excel</span>
          </button>

          <button
            onClick={() => exportExpensesToCSV(filteredExpenses)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition border border-slate-200 dark:border-slate-700"
            title="Export to CSV"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">CSV</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-md shadow-emerald-600/20"
          >
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
        </div>
      </div>

      {/* Period Filter */}
      {pageBanner && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            {pageBanner}
          </span>
          <button
            type="button"
            onClick={() => setPageBanner(null)}
            className="text-emerald-600 dark:text-emerald-300 hover:opacity-75"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <PeriodFilter
        value={periodFilter}
        onChange={setPeriodFilter}
        includeAll={true}
        accentColor="emerald"
      />

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search notes, categories, or text inside receipts (OCR)..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full min-h-[44px] pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <ThemedSelect
          value={selectedCategoryFilter}
          onChange={setSelectedCategoryFilter}
          options={[
            { value: 'ALL', label: 'All Categories' },
            ...CATEGORIES.map(c => ({ value: c, label: c })),
          ]}
          buttonClassName="!min-h-[44px] !text-xs !font-semibold !bg-white dark:!bg-slate-900"
        />
      </div>

      {/* Summary Banner */}
      <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs">
        <span className="font-semibold text-emerald-900 dark:text-emerald-200 tabular-nums">
          Showing {filteredExpenses.length} entries
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowSummary(prev => !prev)}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 font-bold hover:bg-emerald-100/60 transition"
          >
            {showSummary ? 'Hide Summary' : 'Summarize'}
          </button>
          <span className="font-extrabold text-emerald-800 dark:text-emerald-300 text-sm tabular-nums">
            Total: {formatCurrency(totalFilteredAmount)}
          </span>
        </div>
      </div>

      {showSummary && filteredExpenses.length > 0 && (() => {
        const summaryEntries = Object.entries(
          filteredExpenses.reduce<Record<string, { count: number; total: number }>>((acc, item) => {
            const key =
              summaryGroupBy === 'category'
                ? item.category
                : summaryGroupBy === 'date'
                ? formatDate(item.date)
                : summaryGroupBy === 'paymentMode'
                ? item.paymentMode
                : summaryGroupBy === 'paidTo'
                ? (item.paidTo || '').trim() || 'Unspecified'
                : (item.tag || '').trim() || 'Untagged';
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
                Expense Summary
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold tabular-nums">
                Selected Total: {formatCurrency(selectedSummaryStats.total)} ({selectedSummaryStats.count})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {(['category', 'date', 'paymentMode', 'tag', 'paidTo'] as const).map(mode => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setSummaryGroupBy(mode);
                    setDeselectedSummaryKeys(new Set());
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                    summaryGroupBy === mode
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {mode === 'category'
                    ? 'By Category'
                    : mode === 'date'
                    ? 'By Day'
                    : mode === 'paymentMode'
                    ? 'By Payment'
                    : mode === 'paidTo'
                    ? 'By Recipient'
                    : 'By Tag'}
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
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200/70 dark:border-slate-800 opacity-55'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0 ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-300 dark:border-slate-600 text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">{label}</p>
                      <p className="text-[10px] text-slate-400">{stats.count} {stats.count === 1 ? 'entry' : 'entries'}</p>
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

      {/* Pending Lend Money Summary Strip */}
      {pendingLends.length > 0 && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <HandCoins className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              <strong>{pendingLends.length}</strong> Lend Money {pendingLends.length === 1 ? 'entry' : 'entries'} pending return ({formatCurrency(totalPendingLendAmount)})
              {overdueLendCount > 0 && (
                <span className="ml-1.5 px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300 font-bold text-[10px]">
                  {overdueLendCount} Overdue
                </span>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              setSelectedCategoryFilter(prev => (prev === 'Lend Money' ? 'ALL' : 'Lend Money'))
            }
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 font-bold hover:bg-amber-100/60 transition"
          >
            {selectedCategoryFilter === 'Lend Money' ? 'Show All Categories' : 'View Lend Money'}
          </button>
        </div>
      )}

      {/* Optional Monthly / Yearly Budget Status */}
      <BudgetSummaryCard
        expenses={expenses || []}
        activePeriodFilter={periodFilter}
        onEditBudget={handleOpenBudget}
      />

      {/* Expenses List */}
      {filteredExpenses.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <Receipt className="w-12 h-12 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Expenses Recorded</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Click "Add Expense" to record spending, attach receipts with OCR, and keep track of your daily budget.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {(showSummary && deselectedSummaryKeys.size > 0
            ? filteredExpenses.filter(item => {
                const key =
                  summaryGroupBy === 'category'
                    ? item.category
                    : summaryGroupBy === 'date'
                    ? formatDate(item.date)
                    : summaryGroupBy === 'paymentMode'
                    ? item.paymentMode
                    : summaryGroupBy === 'paidTo'
                    ? (item.paidTo || '').trim() || 'Unspecified'
                    : (item.tag || '').trim() || 'Untagged';
                return !deselectedSummaryKeys.has(key);
              })
            : filteredExpenses
          ).map(item => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-emerald-300 dark:hover:border-emerald-700 transition space-y-3"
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
                        setEditingExpense(null);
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
                      title="Edit entry"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition"
                      title="Delete entry"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                      item.isHealth
                        ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                        : item.category === 'Lend Money'
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                        : item.category === 'Send Money'
                        ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300'
                        : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    }`}>
                      {item.category}
                    </span>
                    {item.category === 'Send Money' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        Non-Returnable
                      </span>
                    )}
                    {item.category === 'Lend Money' && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          item.lendStatus === 'Returned'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : item.returnDate && item.returnDate < todayStr
                            ? 'bg-red-50 dark:bg-red-950/70 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                            : item.returnDate === todayStr
                            ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                            : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                        }`}
                      >
                        {item.lendStatus === 'Returned'
                          ? `Returned${item.returnedDate ? ` • ${formatDate(item.returnedDate)}` : ''}`
                          : item.returnDate && item.returnDate < todayStr
                          ? 'Overdue Return'
                          : item.returnDate === todayStr
                          ? 'Due Today'
                          : 'Pending Return'}
                      </span>
                    )}
                    {item.tag && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 font-bold">
                        <User className="w-3 h-3 text-violet-500 shrink-0" />
                        {item.tag}
                      </span>
                    )}
                    {item.healthSubCategory && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        {item.healthSubCategory}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {formatDate(item.date)}
                    </span>
                    <span>•</span>
                    <span className="font-medium">{item.paymentMode}</span>
                    {item.category === 'Lend Money' && item.lentTo && (
                      <>
                        <span>•</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Lent to: {item.lentTo}
                        </span>
                      </>
                    )}
                    {item.category === 'Send Money' && item.sentTo && (
                      <>
                        <span>•</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Sent to: {item.sentTo}
                        </span>
                      </>
                    )}
                    {item.category === 'Lend Money' && item.returnDate && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
                          <Clock className="w-3 h-3" />
                          Return by {formatDate(item.returnDate)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {item.category === 'Lend Money' && (
                    <button
                      type="button"
                      onClick={() => handleToggleLendStatus(item)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                        item.lendStatus === 'Returned'
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                          : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      {item.lendStatus === 'Returned' ? 'Mark Pending' : 'Mark Returned'}
                    </button>
                  )}
                </div>
              </div>

              {item.notes && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                  {item.notes}
                </p>
              )}

              {/* Receipt Thumbnails preview */}
              {item.receipts && item.receipts.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-semibold text-slate-400">Receipts:</span>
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

      {/* Add Expense Modal */}
      {isModalOpen && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${isModalMaximized ? 'p-0' : 'p-4'} bg-slate-900/30 dark:bg-black/70 backdrop-blur-sm animate-fadeIn`}>
          <div className={`relative isolate w-full bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col ${isModalMaximized ? 'h-screen max-w-none max-h-none rounded-none' : 'max-w-lg rounded-3xl max-h-[90vh]'}`}>
            
            {/* Modal Header */}
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                {editingExpense ? 'Edit Expense' : 'Add Daily Expense'}
              </h3>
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
                    setEditingExpense(null);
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

            {/* Modal Body */}
            <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
              <VoiceEntryBar
                active={isModalOpen}
                autoStart={voiceAutoStart}
                snapshot={{ group: 'expenses', amount, category, paymentMode, paidTo, date, notes }}
                onCommand={(cmd) => {
                  if (cmd === 'save') {
                    const form = document.querySelector('form') as HTMLFormElement | null;
                    form?.requestSubmit();
                  } else if (cmd === 'cancel') {
                    setVoiceAutoStart(false);
                    setIsModalOpen(false);
                    setEditingExpense(null);
                  } else if (cmd === 'stop') {
                    setVoiceAutoStart(false);
                  } else if (cmd === 'fullscreen') {
                    setIsModalMaximized(true);
                  }
                }}
                onApply={(parsed, raw) => {
                  const updated: string[] = [];
                  if (parsed.amount) { setAmount(parsed.amount); updated.push('amount'); }
                  if (parsed.category) { setCategory(parsed.category as ExpenseCategory); updated.push('category'); }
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
                  if (updated.length > 0) setVoiceHighlight(updated);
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

              {/* Quick Fill from ICICI Bank SMS / UPI Text */}
              <UpiSmsQuickFill
                initialText={sharedSmsText}
                buttonLabel="Auto-Fill Expense"
                onAutoFill={handleAutoFillSms}
                onNotify={setModalNotice}
              />
              
              {/* Amount & Date */}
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
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-base focus:outline-none focus:ring-2 focus:ring-emerald-500 ${hlClass('amount')}`}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Date *
                  </label>
                  <ThemedDatePicker
                    value={date}
                    onChange={setDate}
                    buttonClassName={`py-2.5 text-xs font-medium ${hlClass('date')}`}
                  />
                </div>
              </div>

              {/* Category & Payment Mode */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Category
                  </label>
                  <ThemedSelect
                    value={category}
                    onChange={v => handleCategoryChange(v as ExpenseCategory)}
                    options={getCategoriesForGroup(user?.email || 'guest', 'expenses', CATEGORIES).map(c => ({
                      value: c,
                      label: c,
                    }))}
                    buttonClassName={`!py-2.5 !text-xs !font-medium ${hlClass('category')}`}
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
                    buttonClassName={`!py-2.5 !text-xs !font-medium ${hlClass('paymentMode')}`}
                  />
                </div>
              </div>

              {/* Medical Subcategory if Health is chosen */}
              {category === 'Health & Medical' && (
                <div className="space-y-1 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900">
                  <label className="text-xs font-semibold uppercase tracking-wider text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5" /> Medical Sub-Category
                  </label>
                  <ThemedSelect
                    value={healthSubCategory}
                    onChange={v => setHealthSubCategory(v as HealthSubCategory)}
                    options={HEALTH_SUBCATS.map(sc => ({ value: sc, label: sc }))}
                    className="mt-1"
                    buttonClassName="!py-2 !text-xs !font-medium !bg-white dark:!bg-slate-900 !border-rose-200 dark:!border-rose-800"
                  />
                </div>
              )}

              {/* Lend Money Details & Return Date Notification */}
              {category === 'Lend Money' && (
                <div className="space-y-3 p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    <HandCoins className="w-4 h-4" /> Lend Money & Return Date
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                        Lent To (Borrower) *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Rahul, Friend Name"
                        value={lentTo}
                        onChange={e => setLentTo(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                        Expected Return Date *
                      </label>
                      <ThemedDatePicker
                        value={returnDate}
                        onChange={setReturnDate}
                        buttonClassName="py-2 text-xs bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-800"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200 cursor-pointer pt-0.5">
                    <input
                      type="checkbox"
                      checked={notifyOnReturn}
                      onChange={e => setNotifyOnReturn(e.target.checked)}
                      className="w-4 h-4 accent-amber-600 rounded"
                    />
                    <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Notify me on return date to follow up</span>
                  </label>
                </div>
              )}

              {/* Send Money Details (Non-Returnable) */}
              {category === 'Send Money' && (
                <div className="space-y-2.5 p-3.5 rounded-2xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                      <Send className="w-3.5 h-3.5" /> Send Money
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                      Non-Returnable
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-sky-900 dark:text-sky-200">
                      Sent To (Recipient) *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Mom, Friend, Gift / Support"
                      value={sentTo}
                      onChange={e => setSentTo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <p className="text-[11px] text-sky-700 dark:text-sky-300/90">
                    Recorded as a non-returnable transfer — no return date or reminder notification required.
                  </p>
                </div>
              )}

              {/* Notes */}
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Notes / Description
                </label>
                <AutoTextarea
                  placeholder="e.g. Dinner with team, Grocery shopping at D-Mart"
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
                  placeholder="e.g. Amazon, Swiggy, Local Grocer"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <TagInput
                value={tag}
                onChange={setTag}
                label="For Whom / Tag (Optional)"
                placeholder="e.g. Self, Dad, Mom, Child"
                suggestedTags={['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family', ...availableTags.filter(t => !['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family'].includes(t))]}
              />

              {/* Receipts & OCR */}
              <ReceiptUploader
                receipts={receipts}
                onChange={setReceipts}
                onAutoFillAmount={amt => setAmount(amt.toString())}
                onAutoFillDate={dStr => setDate(dStr)}
                onAutoFillDetails={applyParsedBankDetails}
                onAutoFillItemDescription={desc =>
                  setNotes(prev => (prev ? `${prev}\n${desc}` : desc))
                }
              />

              {/* Pay directly via ICICI iMobile / UPI App */}
              {paymentMode === 'UPI' && (
                <UpiPaySection
                  amount={parseFloat(amount) || 0}
                  defaultNote={notes}
                  initialUpiId={upiId}
                  initialPayeeName={payeeName}
                  defaultExpanded={Boolean(upiId)}
                  accentColor="emerald"
                  confirmLabel="Yes, Paid — Save Expense"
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
                    const saved = await saveExpenseRecord(finalNote);
                    if (saved) {
                      setPageBanner(
                        `Paid ${formatCurrency(paidAmt)} via UPI & auto-recorded${txnRef ? ` (Ref: ${txnRef})` : ''}!`
                      );
                      window.setTimeout(() => setPageBanner(null), 6000);
                    }
                  }}
                  onNotify={setModalNotice}
                />
              )}

              </div>

              {/* Submit Buttons */}
              <div className="shrink-0 px-6 py-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => {
                  setIsModalOpen(false);
                  setEditingExpense(null);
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
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20"
                >
                  Save Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen Receipt Viewer */}
      {viewingReceipt && (
        <ReceiptViewerModal
          receipt={viewingReceipt}
          onClose={() => setViewingReceipt(null)}
          onUpdateItems={async items => {
            if (!viewingReceipt) return;
            const owner = expenses?.find(exp =>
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
            const owner = expenses?.find(exp =>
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
            expenses?.find(exp =>
              (exp.receipts || []).some(r => r.id === viewingReceipt.id)
            )?.amount
          }
          onDeleteReceipt={async () => {
            if (!viewingReceipt) return;
            const owner = expenses?.find(exp =>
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

      {/* Optional Budget Drawer */}
      <BudgetDrawerModal
        isOpen={isBudgetOpen}
        onClose={() => setIsBudgetOpen(false)}
        expenses={expenses || []}
        initialTarget={budgetTarget}
      />
    </div>
  );
};
