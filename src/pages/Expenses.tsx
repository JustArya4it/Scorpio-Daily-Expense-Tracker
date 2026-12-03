import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Filter,
  Trash2,
  Receipt,
  HeartPulse,
  Tag,
  CreditCard,
  FileSpreadsheet,
  X,
  Calendar,
  User,
  Smartphone,
  QrCode,
  ClipboardPaste,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  HandCoins,
  Bell,
  Clock,
  Send
} from 'lucide-react';
import { useDatabase } from '../context/DatabaseContext';
import { useAuth } from '../context/AuthContext';
import type { ExpenseRecord, ExpenseCategory, HealthSubCategory, PaymentMode, ReceiptAttachment } from '../types';
import { formatCurrency, formatDate, getTodayDateString } from '../utils/formatters';
import { exportExpensesToExcel, exportExpensesToCSV } from '../utils/exportData';
import { ReceiptUploader } from '../components/common/ReceiptUploader';
import { ReceiptViewerModal } from '../components/common/ReceiptViewerModal';
import { TagInput } from '../components/common/TagInput';
import { PeriodFilter } from '../components/common/PeriodFilter';
import { BudgetSummaryCard } from '../components/common/BudgetSummaryCard';
import { BudgetDrawerModal, type BudgetEditTarget } from '../components/common/BudgetDrawerModal';
import { UpiQrScannerModal } from '../components/common/UpiQrScannerModal';
import { createInitialPeriod, isDateInPeriod, type PeriodFilterState } from '../utils/period';
import {
  getInstalledUpiApps,
  launchUpiPayment,
  type InstalledUpiApp
} from '../services/upiService';
import {
  buildUpiUri,
  parseBankOrUpiText,
  parseUpiUri,
  type ParsedBankOrUpiDetails
} from '../utils/upiParser';
import {
  loadDefaultUpiApp,
  saveDefaultUpiApp,
  type UpiAppPreference
} from '../utils/upiPreferences';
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
  const { db, scheduleAutoSync, pendingSharedExpense, clearPendingSharedExpense } = useDatabase();
  const expenses = useLiveQuery(() => db.expenses.reverse().sortBy('date'), [db]);

  // Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayDateString());
  const [category, setCategory] = useState<ExpenseCategory>('Food & Dining');
  const [tag, setTag] = useState('');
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
  const [showSmsPaste, setShowSmsPaste] = useState(false);
  const [smsText, setSmsText] = useState('');
  const [showUpiPayPanel, setShowUpiPayPanel] = useState(false);
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [installedUpiApps, setInstalledUpiApps] = useState<InstalledUpiApp[]>([]);
  const [selectedUpiPackage, setSelectedUpiPackage] = useState('');
  const [defaultUpiPref, setDefaultUpiPref] = useState<UpiAppPreference | null>(() =>
    loadDefaultUpiApp(user.email)
  );
  const didInitUpiSelectionRef = useRef(false);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [upiLaunching, setUpiLaunching] = useState(false);
  const [awaitingUpiConfirm, setAwaitingUpiConfirm] = useState<{
    amount: number;
    payeeLabel: string;
    txnRef?: string;
  } | null>(null);
  const [modalNotice, setModalNotice] = useState<{ text: string; type: 'info' | 'success' | 'error' } | null>(null);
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

  // Load all installed UPI apps and pre-select the user's saved default (never auto-redirects)
  useEffect(() => {
    const saved = loadDefaultUpiApp(user.email);
    setDefaultUpiPref(saved);

    if (!isModalOpen) {
      didInitUpiSelectionRef.current = false;
      return;
    }

    getInstalledUpiApps().then((apps) => {
      setInstalledUpiApps(apps);
      if (!didInitUpiSelectionRef.current) {
        didInitUpiSelectionRef.current = true;
        if (saved && apps.some(a => a.packageName === saved.packageName)) {
          setSelectedUpiPackage(saved.packageName);
        } else {
          setSelectedUpiPackage('');
        }
      }
    });
  }, [isModalOpen, user.email]);

  // Consume Android Share Sheet payload (e.g. screenshot or link shared from ICICI iMobile)
  useEffect(() => {
    if (!pendingSharedExpense) return;

    setAmount(pendingSharedExpense.amount ? String(pendingSharedExpense.amount) : '');
    setDate(pendingSharedExpense.date || getTodayDateString());
    handleCategoryChange(pendingSharedExpense.category || 'Food & Dining');
    setTag('');
    setPaymentMode(pendingSharedExpense.paymentMode || 'UPI');
    setNotes(pendingSharedExpense.notes || '');
    setReceipts(pendingSharedExpense.receipt ? [pendingSharedExpense.receipt] : []);
    setUpiId(pendingSharedExpense.upiId || '');
    setPayeeName(pendingSharedExpense.payeeName || '');
    setShowUpiPayPanel(Boolean(pendingSharedExpense.upiId));
    setShowSmsPaste(false);
    setSmsText(pendingSharedExpense.rawSharedText || '');
    setAwaitingUpiConfirm(null);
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
    setCategory('Food & Dining');
    setTag('');
    setIsHealth(false);
    setHealthSubCategory('Doctor Consultation');
    setPaymentMode('UPI');
    setNotes('');
    setReceipts([]);
    setLentTo('');
    setSentTo('');
    setReturnDate('');
    setNotifyOnReturn(true);
    setShowSmsPaste(false);
    setSmsText('');
    setShowUpiPayPanel(false);
    setUpiId('');
    setPayeeName('');
    setAwaitingUpiConfirm(null);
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
    setAwaitingUpiConfirm(null);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveExpenseRecord();
  };

  const handleParseSmsText = () => {
    if (!smsText.trim()) return;
    const parsed = parseBankOrUpiText(smsText);
    if (parsed.amount) setAmount(parsed.amount.toString());
    if (parsed.date) setDate(parsed.date);
    if (parsed.paymentMode) setPaymentMode(parsed.paymentMode);
    if (parsed.suggestedCategory) handleCategoryChange(parsed.suggestedCategory);
    if (parsed.payee) setPayeeName(parsed.payee);
    if (parsed.notes) setNotes(parsed.notes);

    const uriCheck = parseUpiUri(smsText);
    if (uriCheck) {
      setUpiId(uriCheck.payeeAddress);
      if (uriCheck.payeeName) setPayeeName(uriCheck.payeeName);
      setShowUpiPayPanel(true);
    }

    setModalNotice({
      text: parsed.amount
        ? `Extracted ₹${parsed.amount}${parsed.payee ? ` • ${parsed.payee}` : ''}${parsed.upiRef ? ` (Ref: ${parsed.upiRef})` : ''}`
        : 'Parsed available details. Please verify the amount.',
      type: parsed.amount ? 'success' : 'info'
    });
    setShowSmsPaste(false);
  };

  const handleUpiIdChange = (rawVal: string) => {
    const parsed = parseUpiUri(rawVal);
    if (parsed) {
      setUpiId(parsed.payeeAddress);
      if (parsed.payeeName) setPayeeName(parsed.payeeName);
      if (parsed.amount && !amount) setAmount(parsed.amount.toString());
      if (parsed.note && !notes) setNotes(parsed.note);
      setModalNotice({
        text: `Loaded UPI details for ${parsed.payeeName || parsed.payeeAddress}`,
        type: 'success'
      });
      return;
    }
    setUpiId(rawVal);
  };

  const handlePayWithUpiApp = async () => {
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setModalNotice({ text: 'Please enter a valid Amount before launching UPI.', type: 'error' });
      return;
    }

    const trimmedUpi = upiId.trim();
    if (!trimmedUpi || !trimmedUpi.includes('@')) {
      setModalNotice({
        text: 'Enter a valid Payee UPI ID (e.g. store@icici) or scan a UPI QR code.',
        type: 'error'
      });
      return;
    }

    setUpiLaunching(true);
    setModalNotice(null);
    setAwaitingUpiConfirm(null);

    const payeeDisplay = payeeName.trim() || trimmedUpi;
    const upiUrl = buildUpiUri({
      payeeAddress: trimmedUpi,
      payeeName: payeeDisplay,
      amount: parsedAmount,
      note: notes.trim() || `Paid to ${payeeDisplay}`
    });

    try {
      const result = await launchUpiPayment({
        upiUrl,
        packageName: selectedUpiPackage || undefined
      });

      if (!result.launched) {
        setModalNotice({
          text: result.message || 'Could not launch a UPI app on this device.',
          type: 'error'
        });
        return;
      }

      if (result.status === 'SUCCESS') {
        const ref = result.txnId || result.approvalRefNo || result.txnRef;
        const baseNote = notes.trim() || `Paid to ${payeeDisplay}`;
        const finalNote = ref ? `${baseNote} • UPI Txn: ${ref}` : `${baseNote} • UPI (${trimmedUpi})`;
        const saved = await saveExpenseRecord(finalNote);
        if (saved) {
          setPageBanner(`Paid ${formatCurrency(parsedAmount)} via UPI & auto-recorded${ref ? ` (Ref: ${ref})` : ''}!`);
          window.setTimeout(() => setPageBanner(null), 6000);
        }
        return;
      }

      if (result.status === 'FAILURE') {
        setModalNotice({
          text: 'UPI payment was cancelled or failed in the bank app. Expense was not recorded.',
          type: 'error'
        });
        return;
      }

      // Bank/P2P UPI apps often omit response extras on return; offer 1-tap confirm & record
      setAwaitingUpiConfirm({
        amount: parsedAmount,
        payeeLabel: payeeDisplay,
        txnRef: result.txnId || result.approvalRefNo || result.txnRef
      });
    } finally {
      setUpiLaunching(false);
    }
  };

  const handleDelete = async (id?: number) => {
    if (!id) return;
    if (confirm('Delete this expense entry?')) {
      const existing = await db.expenses.get(id);
      if (existing) {
        await cancelLendReturnNotification(existing);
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
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">Daily Expenses</h2>
            <p className="text-xs text-slate-500">Record everyday transactions with auto-compressed receipts</p>
          </div>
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

        <select
          value={selectedCategoryFilter}
          onChange={e => setSelectedCategoryFilter(e.target.value)}
          className="min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none"
        >
          <option value="ALL">All Categories</option>
          {CATEGORIES.map(c => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Summary Banner */}
      <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs">
        <span className="font-semibold text-emerald-900 dark:text-emerald-200 tabular-nums">
          Showing {filteredExpenses.length} entries
        </span>
        <span className="font-extrabold text-emerald-800 dark:text-emerald-300 text-sm tabular-nums">
          Total: {formatCurrency(totalFilteredAmount)}
        </span>
      </div>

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
          {filteredExpenses.map(item => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-emerald-300 dark:hover:border-emerald-700 transition space-y-3"
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base text-slate-900 dark:text-white">
                      {formatCurrency(item.amount)}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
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
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 font-bold">
                        <User className="w-3 h-3 text-violet-500" />
                        {item.tag}
                      </span>
                    )}
                    {item.healthSubCategory && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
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

                  <button
                    onClick={() => handleDelete(item.id)}
                    className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition"
                    title="Delete entry"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">Add Daily Expense</h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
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

              {/* Post-UPI Return 1-Tap Confirm */}
              {awaitingUpiConfirm && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 space-y-2.5">
                  <p className="text-xs font-bold text-emerald-900 dark:text-emerald-100">
                    Returned from UPI App — Did your payment of {formatCurrency(awaitingUpiConfirm.amount)} to{' '}
                    {awaitingUpiConfirm.payeeLabel} succeed?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const baseNote = notes.trim() || `Paid to ${awaitingUpiConfirm.payeeLabel}`;
                        const finalNote = awaitingUpiConfirm.txnRef
                          ? `${baseNote} • UPI Ref: ${awaitingUpiConfirm.txnRef}`
                          : `${baseNote} • Paid via UPI (${upiId.trim()})`;
                        const saved = await saveExpenseRecord(finalNote);
                        if (saved) {
                          setPageBanner(`Recorded UPI payment of ${formatCurrency(awaitingUpiConfirm.amount)}!`);
                          window.setTimeout(() => setPageBanner(null), 5000);
                        }
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
                    >
                      Yes, Paid — Save Expense
                    </button>
                    <button
                      type="button"
                      onClick={() => setAwaitingUpiConfirm(null)}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700"
                    >
                      Not Paid / Edit
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Fill from ICICI Bank SMS / UPI Text */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowSmsPaste(prev => !prev)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition"
                >
                  <span className="flex items-center gap-2">
                    <ClipboardPaste className="w-3.5 h-3.5 text-emerald-500" />
                    Paste ICICI Bank SMS / UPI Receipt Text
                  </span>
                  {showSmsPaste ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>
                {showSmsPaste && (
                  <div className="px-3.5 pb-3.5 pt-1 space-y-2 border-t border-slate-200/70 dark:border-slate-700/60">
                    <textarea
                      rows={3}
                      value={smsText}
                      onChange={e => setSmsText(e.target.value)}
                      placeholder="Paste ICICI SMS (e.g. ICICI Bank Acct XX123 debited for Rs 450.00 on 03-Dec-26; STORE credited. UPI:6337...)"
                      className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleParseSmsText}
                        disabled={!smsText.trim()}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-40 transition"
                      >
                        Auto-Fill Expense
                      </button>
                    </div>
                  </div>
                )}
              </div>
              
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Category & Payment Mode */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={e => handleCategoryChange(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:outline-none"
                  >
                    {CATEGORIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={e => setPaymentMode(e.target.value as PaymentMode)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:outline-none"
                  >
                    {PAYMENT_MODES.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Medical Subcategory if Health is chosen */}
              {category === 'Health & Medical' && (
                <div className="space-y-1 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900">
                  <label className="text-xs font-semibold uppercase tracking-wider text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5" /> Medical Sub-Category
                  </label>
                  <select
                    value={healthSubCategory}
                    onChange={e => setHealthSubCategory(e.target.value as HealthSubCategory)}
                    className="w-full mt-1 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-xs font-medium focus:outline-none"
                  >
                    {HEALTH_SUBCATS.map(sc => (
                      <option key={sc} value={sc}>{sc}</option>
                    ))}
                  </select>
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
                      <input
                        type="date"
                        required
                        min={date}
                        value={returnDate}
                        onChange={e => setReturnDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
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
                <input
                  type="text"
                  placeholder="e.g. Dinner with team, Grocery shopping at D-Mart"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:outline-none"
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
              />

              {/* Pay directly via ICICI iMobile / UPI App */}
              {paymentMode === 'UPI' && (
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/25 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowUpiPayPanel(prev => !prev)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/30 transition"
                  >
                    <span className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Pay via ICICI iMobile / UPI App & Auto-Record
                    </span>
                    {showUpiPayPanel ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {showUpiPayPanel && (
                    <div className="px-3.5 pb-3.5 pt-2 space-y-3 border-t border-emerald-200/70 dark:border-emerald-900/60">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={upiId}
                          onChange={e => handleUpiIdChange(e.target.value)}
                          placeholder="Payee UPI ID (e.g. shop@icici) or upi:// link"
                          className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => setIsQrScannerOpen(true)}
                          className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 shrink-0"
                        >
                          <QrCode className="w-4 h-4" />
                          Scan QR
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={payeeName}
                          onChange={e => setPayeeName(e.target.value)}
                          placeholder="Payee Name (optional)"
                          className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />

                        {installedUpiApps.length > 0 ? (
                          <select
                            value={selectedUpiPackage}
                            onChange={e => setSelectedUpiPackage(e.target.value)}
                            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
                          >
                            <option value="">Always Ask (Choose UPI App)</option>
                            {installedUpiApps.map(app => (
                              <option key={app.packageName} value={app.packageName}>
                                {app.label}
                                {defaultUpiPref?.packageName === app.packageName ? ' (Default)' : ''}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="px-3 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 flex items-center">
                            Choose UPI app when paying
                          </div>
                        )}
                      </div>

                      {/* Explicit Set/Clear Default UPI App (pre-selects only, never redirects automatically) */}
                      {installedUpiApps.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
                          <span className="text-slate-500 dark:text-slate-400">
                            {defaultUpiPref
                              ? `Default pre-selected: ${defaultUpiPref.label}`
                              : 'Default: Always ask which UPI app to use'}
                          </span>
                          <div className="flex items-center gap-2">
                            {selectedUpiPackage &&
                              defaultUpiPref?.packageName !== selectedUpiPackage && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const chosen = installedUpiApps.find(
                                      a => a.packageName === selectedUpiPackage
                                    );
                                    if (!chosen) return;
                                    const pref: UpiAppPreference = {
                                      packageName: chosen.packageName,
                                      label: chosen.label
                                    };
                                    saveDefaultUpiApp(user.email, pref);
                                    setDefaultUpiPref(pref);
                                    setModalNotice({
                                      text: `${chosen.label} saved as default UPI app (pre-selected only; will never auto-open).`,
                                      type: 'success'
                                    });
                                  }}
                                  className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                                >
                                  Set as Default
                                </button>
                              )}
                            {defaultUpiPref && (
                              <button
                                type="button"
                                onClick={() => {
                                  saveDefaultUpiApp(user.email, null);
                                  setDefaultUpiPref(null);
                                  setSelectedUpiPackage('');
                                  setModalNotice({
                                    text: 'Default UPI app cleared — Android will ask you to choose each time.',
                                    type: 'info'
                                  });
                                }}
                                className="font-semibold text-slate-500 hover:text-red-500 transition"
                              >
                                Clear Default
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={upiLaunching}
                        onClick={handlePayWithUpiApp}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {upiLaunching
                          ? 'Waiting for UPI App...'
                          : `Pay ${amount && parseFloat(amount) > 0 ? formatCurrency(parseFloat(amount)) : '₹0'} via UPI & Record`}
                      </button>

                      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Tip: If you paid directly inside ICICI iMobile without opening Scorpio first, tap{' '}
                        <strong>Share → Scorpio Finance</strong> on your payment confirmation screenshot to auto-log it in 1 tap.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Submit Buttons */}
              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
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
        />
      )}

      {/* Optional Budget Drawer */}
      <BudgetDrawerModal
        isOpen={isBudgetOpen}
        onClose={() => setIsBudgetOpen(false)}
        expenses={expenses || []}
        initialTarget={budgetTarget}
      />

      {/* Live UPI QR Scanner */}
      <UpiQrScannerModal
        isOpen={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        onDetected={(parsed) => {
          setUpiId(parsed.payeeAddress);
          if (parsed.payeeName) setPayeeName(parsed.payeeName);
          if (parsed.amount) setAmount(parsed.amount.toString());
          if (parsed.note) setNotes(parsed.note);
          setModalNotice({
            text: `Scanned QR for ${parsed.payeeName || parsed.payeeAddress}`,
            type: 'success'
          });
        }}
      />
    </div>
  );
};
