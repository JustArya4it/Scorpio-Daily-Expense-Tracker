import React, { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CreditCard,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Trash2,
  Check,
  Calendar,
  X,
  FileText,
  User,
  Tag,
  Search,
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
import type { BillRecord, BillType, BillStatus, PaymentMode, ReceiptAttachment } from '../types';
import { formatCurrency, formatDate, getTodayDateString } from '../utils/formatters';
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
import { scheduleBillReminder, cancelBillReminder } from '../utils/notifications';
import type { ParsedBankOrUpiDetails, ParsedUpiUri } from '../utils/upiParser';

const BILL_TYPES: BillType[] = [
  'Credit Card',
  'Electricity',
  'Water',
  'Gas',
  'Internet/Broadband',
  'Mobile',
  'Insurance',
  'Rent',
  'Other'
];

export const Bills: React.FC = () => {
  const { user } = useAuth();
  const { db, scheduleAutoSync, updateBill, pendingSharedExpense, clearPendingSharedExpense } = useDatabase();
  const bills = useLiveQuery(() => db.bills.reverse().sortBy('dueDate'), [db]);

  const today = getTodayDateString();

  // Add / Edit Modal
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
        if (draft.group === 'bills') {
          sessionStorage.removeItem('scorpio_quick_add_draft');
          if (draft.amount) setTotalDue(String(draft.amount));
          if (draft.category) setBillType(draft.category as BillType);
          if (draft.paidTo) setBillerName(draft.paidTo);
          if (draft.date) setDueDate(draft.date);
          setVoiceAutoStart(Boolean(draft.voiceActive));
          setEditingBill(null);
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
  const [editingBill, setEditingBill] = useState<BillRecord | null>(null);
  const [billerName, setBillerName] = useState('');
  const [billType, setBillType] = useState<BillType>('Credit Card');
  const [tag, setTag] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [statementDate, setStatementDate] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [totalDue, setTotalDue] = useState('');
  const [minDue, setMinDue] = useState('');
  const [notes, setNotes] = useState('');
  const [receipts, setReceipts] = useState<ReceiptAttachment[]>([]);

  // Mark as Paid Modal
  const [payingBill, setPayingBill] = useState<BillRecord | null>(null);
  const [paymentDate, setPaymentDate] = useState(today);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [paymentReceipts, setPaymentReceipts] = useState<ReceiptAttachment[]>([]);
  const [paymentNotesAppend, setPaymentNotesAppend] = useState('');

  // UPI / Notification UI State
  const [billUpiId, setBillUpiId] = useState('');
  const [billPayeeName, setBillPayeeName] = useState('');
  const [markAsAlreadyPaid, setMarkAsAlreadyPaid] = useState(false);
  const [newBillPaymentMode, setNewBillPaymentMode] = useState<PaymentMode>('UPI');
  const [modalNotice, setModalNotice] = useState<UpiNotice | null>(null);
  const [payModalNotice, setPayModalNotice] = useState<UpiNotice | null>(null);
  const [pageBanner, setPageBanner] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [summaryGroupBy, setSummaryGroupBy] = useState<'category' | 'status' | 'paymentMode'>('category');
  const [deselectedSummaryKeys, setDeselectedSummaryKeys] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!pendingSharedExpense || pendingSharedExpense.targetDestination !== 'bills') return;

    setBillerName(pendingSharedExpense.payee || pendingSharedExpense.payeeName || '');
    setBillType(pendingSharedExpense.suggestedBillType || 'Credit Card');
    setTag('');
    setPaidTo(pendingSharedExpense.payee || pendingSharedExpense.payeeName || '');
    setStatementDate('');
    setDueDate(pendingSharedExpense.date || today);
    setTotalDue(pendingSharedExpense.amount ? String(pendingSharedExpense.amount) : '');
    setMinDue('');
    setNotes(pendingSharedExpense.notes || '');
    setReceipts(pendingSharedExpense.receipt ? [pendingSharedExpense.receipt] : []);
    setBillUpiId(pendingSharedExpense.upiId || '');
    setBillPayeeName(pendingSharedExpense.payeeName || pendingSharedExpense.payee || '');
    // A shared UPI screenshot is usually a completed payment receipt; pre-select Paid when receipt/text isn't a pending UPI pay link
    const isPaymentLinkOnly = Boolean(pendingSharedExpense.upiId && !pendingSharedExpense.receipt);
    setMarkAsAlreadyPaid(!isPaymentLinkOnly);
    setNewBillPaymentMode(pendingSharedExpense.paymentMode || 'UPI');
    setModalNotice({
      text: pendingSharedExpense.receipt
        ? 'Auto-filled Bill from shared UPI receipt! Verify biller details & "Already Paid" status, then save.'
        : pendingSharedExpense.upiId
        ? 'Loaded shared UPI payment link — tap Pay via UPI & Mark Paid or adjust details.'
        : 'Auto-filled Bill from shared payment text! Review details and save.',
      type: 'success'
    });
    setIsModalOpen(true);
    clearPendingSharedExpense();
  }, [pendingSharedExpense, clearPendingSharedExpense, today]);

  // Filter & Search
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'PAID' | 'OVERDUE'>('ALL');
  const [selectedTagFilter, setSelectedTagFilter] = useState<'ALL' | string>('ALL');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilterState>(() => createInitialPeriod('ALL'));
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingReceipt, setViewingReceipt] = useState<ReceiptAttachment | null>(null);

  // Dynamic tags from existing bills
  const availableTags = useMemo(() => {
    if (!bills) return [];
    const set = new Set<string>();
    bills.forEach(b => {
      if (b.tag?.trim()) set.add(b.tag.trim());
    });
    return Array.from(set);
  }, [bills]);

  const handleOpenAdd = () => {
    setEditingBill(null);
    setBillerName('');
    setBillType(getDefaultCategory(user?.email || 'guest', 'bills', 'Credit Card'));
    setTag('');
    setPaidTo('');
    setStatementDate('');
    setDueDate(today);
    setTotalDue('');
    setMinDue('');
    setNotes('');
    setReceipts([]);
    setBillUpiId('');
    setBillPayeeName('');
    setMarkAsAlreadyPaid(false);
    setNewBillPaymentMode('UPI');
    setModalNotice(null);
    setIsModalOpen(true);
  };

  const applyParsedBillDetails = (details: ParsedBankOrUpiDetails, parsedUri: ParsedUpiUri | null = null) => {
    if (details.amount) setTotalDue(details.amount.toString());
    if (details.date) setDueDate(details.date);
    if (details.payee && !billerName.trim()) setBillerName(details.payee);
    if (details.payee) setBillPayeeName(details.payee);
    if (details.notes) setNotes(prev => (prev.trim() ? prev : details.notes));
    if (parsedUri) {
      setBillUpiId(parsedUri.payeeAddress);
      if (parsedUri.payeeName && !billerName.trim()) setBillerName(parsedUri.payeeName);
    }
  };

  const saveNewBill = async (paidViaUpi?: { txnRef?: string; upiId: string; payeeLabel: string }) => {
    const parsedTotal = parseFloat(totalDue);
    if (isNaN(parsedTotal) || parsedTotal <= 0) {
      alert('Please enter a valid total due amount.');
      return false;
    }

    const now = new Date().toISOString();
    const isOverdue = dueDate < today;
    const isPaid = Boolean(paidViaUpi || markAsAlreadyPaid);
    const baseNotes = notes.trim();
    const finalNotes = paidViaUpi
      ? `${baseNotes ? `${baseNotes} • ` : ''}${paidViaUpi.txnRef ? `UPI Txn: ${paidViaUpi.txnRef}` : `Paid via UPI (${paidViaUpi.upiId})`}`
      : baseNotes;

    const record: BillRecord = {
      billerName: billerName.trim() || paidViaUpi?.payeeLabel || 'Bill Payment',
      billType,
      tag: tag.trim() || undefined,
      paidTo: paidTo.trim() || undefined,
      statementDate: statementDate || undefined,
      dueDate,
      totalDue: parsedTotal,
      minDue: minDue ? parseFloat(minDue) : undefined,
      status: isPaid ? 'Paid' : isOverdue ? 'Overdue' : 'Pending',
      ...(isPaid
        ? {
            paymentDate: paidViaUpi ? today : dueDate || today,
            paymentMode: paidViaUpi ? ('UPI' as PaymentMode) : newBillPaymentMode
          }
        : {}),
      notes: finalNotes,
      receipts,
      createdAt: now,
      updatedAt: now
    };

    if (editingBill?.id) {
      const nextStatus = markAsAlreadyPaid ? 'Paid' : editingBill.status === 'Paid' ? 'Pending' : editingBill.status;
      await updateBill(editingBill.id, {
        billerName: billerName.trim(),
        billType,
        tag: tag.trim() || undefined,
      paidTo: paidTo.trim() || undefined,
        statementDate: statementDate || undefined,
        dueDate,
        totalDue: parsedTotal,
        minDue: minDue ? parseFloat(minDue) : undefined,
        status: nextStatus,
        paymentDate: markAsAlreadyPaid ? (editingBill.paymentDate || today) : undefined,
        paymentMode: markAsAlreadyPaid ? newBillPaymentMode : undefined,
        notes: notes.trim() || undefined,
        receipts
      });
      void scheduleBillReminder({
        id: editingBill.id,
        title: billerName.trim(),
        totalDue: parsedTotal,
        dueDate,
        status: nextStatus,
      });
      setEditingBill(null);
      setIsModalOpen(false);
      return;
    }

    const newId = await db.bills.add(record);
    if (newId !== undefined) {
      void scheduleBillReminder({
        id: newId,
        title: record.billerName,
        totalDue: record.totalDue,
        dueDate: record.dueDate,
        status: record.status,
      });
    }
    scheduleAutoSync();
    setIsModalOpen(false);
    return true;
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveNewBill();
  };

  const finalizeBillPayment = async (extraNote?: string) => {
    if (!payingBill?.id) return false;

    const now = new Date().toISOString();
    const updatedReceipts = [...payingBill.receipts, ...paymentReceipts];
    const extra = (extraNote !== undefined ? extraNote : paymentNotesAppend).trim();
    const combinedNotes = [payingBill.notes?.trim(), extra].filter(Boolean).join(' • ');

    await db.bills.update(payingBill.id, {
      status: 'Paid',
      paymentDate,
      paymentMode,
      ...(combinedNotes ? { notes: combinedNotes } : {}),
      receipts: updatedReceipts,
      updatedAt: now
    });
    scheduleAutoSync();

    setPayingBill(null);
    setPaymentReceipts([]);
    setPaymentNotesAppend('');
    setPayModalNotice(null);
    return true;
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    await finalizeBillPayment();
  };

  const openEditModal = (bill: BillRecord) => {
    setEditingBill(bill);
    setBillerName(bill.billerName);
    setBillType(bill.billType);
    setTag(bill.tag || '');
    setPaidTo(bill.paidTo || '');
    setStatementDate(bill.statementDate || '');
    setDueDate(bill.dueDate);
    setTotalDue(bill.totalDue.toString());
    setMinDue(bill.minDue !== undefined ? bill.minDue.toString() : '');
    setNotes(bill.notes || '');
    setReceipts(bill.receipts || []);
    setBillUpiId('');
    setBillPayeeName('');
    setMarkAsAlreadyPaid(bill.status === 'Paid');
    setNewBillPaymentMode(bill.paymentMode || 'UPI');
    setModalNotice(null);
    setIsModalOpen(true);
  };

  const handleDelete = async (id?: number) => {
    if (!id) return;
    if (confirm('Delete this bill record?')) {
      const existing = await db.bills.get(id);
      if (existing) recordDeletedKey('bills', existing.createdAt);
      await db.bills.delete(id);
      void cancelBillReminder(id);
      scheduleAutoSync();
    }
  };

  // Processed bills with live overdue status
  const processedBills = useMemo(() => {
    if (!bills) return [];
    return bills.map(b => {
      if (b.status === 'Pending' && b.dueDate < today) {
        return { ...b, status: 'Overdue' as BillStatus };
      }
      return b;
    });
  }, [bills, today]);

  const periodBills = useMemo(() => {
    return processedBills.filter(b => isDateInPeriod(b.dueDate, periodFilter));
  }, [processedBills, periodFilter]);

  const filteredBills = useMemo(() => {
    return periodBills.filter(b => {
      if (statusFilter === 'PENDING' && b.status !== 'Pending') return false;
      if (statusFilter === 'PAID' && b.status !== 'Paid') return false;
      if (statusFilter === 'OVERDUE' && b.status !== 'Overdue') return false;
      if (selectedTagFilter !== 'ALL' && b.tag?.toLowerCase() !== selectedTagFilter.toLowerCase()) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesBiller = b.billerName.toLowerCase().includes(q);
        const matchesType = b.billType.toLowerCase().includes(q);
        const matchesNotes = b.notes?.toLowerCase().includes(q);
        const matchesTag = b.tag?.toLowerCase().includes(q);
        if (!matchesBiller && !matchesType && !matchesNotes && !matchesTag) return false;
      }
      return true;
    });
  }, [periodBills, statusFilter, selectedTagFilter, searchQuery]);

  // Aggregate Metrics
  const totalPendingDue = useMemo(() => {
    return periodBills
      .filter(b => b.status !== 'Paid')
      .reduce((sum, b) => sum + (b.totalDue || 0), 0);
  }, [periodBills]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-amber-500" />
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">Bills & Credit Cards</h2>
          </div>
          <p className="text-xs text-slate-500">Track payment due dates, statement cycles & proof receipts</p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition shadow-md shadow-amber-600/20"
        >
          <Plus className="w-4 h-4" />
          Add Bill / Card
        </button>
      </div>

      {/* Period Filter */}
      {pageBanner && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0" />
            {pageBanner}
          </span>
          <button
            type="button"
            onClick={() => setPageBanner(null)}
            className="text-amber-600 dark:text-amber-300 hover:opacity-75"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <PeriodFilter
        value={periodFilter}
        onChange={setPeriodFilter}
        includeAll={true}
        accentColor="amber"
        label="Due Period"
      />

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div
          onClick={() => setStatusFilter('ALL')}
          className={`p-3.5 rounded-2xl border cursor-pointer transition ${
            statusFilter === 'ALL'
              ? 'bg-slate-100 dark:bg-slate-800 border-slate-400 font-bold'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] text-slate-500 uppercase tracking-wider">All Bills</p>
          <p className="text-lg font-black text-slate-900 dark:text-white mt-1 tabular-nums">{periodBills.length}</p>
        </div>

        <div
          onClick={() => setStatusFilter('PENDING')}
          className={`p-3.5 rounded-2xl border cursor-pointer transition ${
            statusFilter === 'PENDING'
              ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 font-bold'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] text-amber-600 dark:text-amber-400 uppercase tracking-wider">Pending Dues</p>
          <p className="text-lg font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {periodBills.filter(b => b.status === 'Pending').length}
          </p>
        </div>

        <div
          onClick={() => setStatusFilter('OVERDUE')}
          className={`p-3.5 rounded-2xl border cursor-pointer transition ${
            statusFilter === 'OVERDUE'
              ? 'bg-red-50 dark:bg-red-950/60 border-red-400 font-bold'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] text-red-600 dark:text-red-400 uppercase tracking-wider">Overdue</p>
          <p className="text-lg font-black text-red-600 dark:text-red-400 mt-1 tabular-nums">
            {periodBills.filter(b => b.status === 'Overdue').length}
          </p>
        </div>

        <div
          onClick={() => setStatusFilter('PAID')}
          className={`p-3.5 rounded-2xl border cursor-pointer transition ${
            statusFilter === 'PAID'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 font-bold'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Paid</p>
          <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {periodBills.filter(b => b.status === 'Paid').length}
          </p>
        </div>
      </div>

      {/* Total Due Banner */}
      {totalPendingDue > 0 && (
        <div className="px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 flex items-center justify-between text-xs">
          <span className="semibold flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-500" />
            Total Outstanding Balance Across All Due Bills:
          </span>
          <span className="font-extrabold text-base">{formatCurrency(totalPendingDue)}</span>
        </div>
      )}

      {/* Search & Tag Filter Bar */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by biller, type, notes, or person tag..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-2.5 text-xs text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Tag Filters (Who this bill is about) */}
        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1 mr-1">
              <Tag className="w-3 h-3 text-violet-500" /> For:
            </span>
            <button
              onClick={() => setSelectedTagFilter('ALL')}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition border ${
                selectedTagFilter === 'ALL'
                  ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              All
            </button>
            {availableTags.map(t => {
              const isSelected = selectedTagFilter.toLowerCase() === t.toLowerCase();
              return (
                <button
                  key={t}
                  onClick={() => setSelectedTagFilter(isSelected ? 'ALL' : t)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition border flex items-center gap-1 ${
                    isSelected
                      ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <User className="w-2.5 h-2.5 text-violet-400" />
                  {t}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Summary Banner */}
      <div className="px-4 py-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex items-center justify-between text-xs">
        <span className="font-semibold text-indigo-900 dark:text-indigo-200 tabular-nums">
          Showing {filteredBills.length} bills
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowSummary(prev => !prev)}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-300 font-bold hover:bg-indigo-100/60 transition"
          >
            {showSummary ? 'Hide Summary' : 'Summarize'}
          </button>
          <span className="font-extrabold text-indigo-800 dark:text-indigo-300 text-sm tabular-nums">
            Total: {formatCurrency(filteredBills.reduce((sum, b) => sum + b.totalDue, 0))}
          </span>
        </div>
      </div>

      {showSummary && filteredBills.length > 0 && (() => {
        const summaryEntries = Object.entries(
          filteredBills.reduce<Record<string, { count: number; total: number }>>((acc, bill) => {
            const key =
              summaryGroupBy === 'category'
                ? bill.billType
                : summaryGroupBy === 'status'
                ? bill.status
                : bill.paymentMode || 'Unspecified';
            if (!acc[key]) acc[key] = { count: 0, total: 0 };
            acc[key].count += 1;
            acc[key].total += bill.totalDue;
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
                  Bills Summary
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-800 dark:text-indigo-300 text-[11px] font-bold tabular-nums">
                  Selected Total: {formatCurrency(selectedSummaryStats.total)} ({selectedSummaryStats.count})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {(['category', 'status', 'paymentMode'] as const).map(mode => (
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
                    {mode === 'category' ? 'By Category' : mode === 'status' ? 'By Status' : 'By Payment'}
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
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800'
                        : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200/70 dark:border-slate-800 opacity-55'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0 ${
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'border border-slate-300 dark:border-slate-600 text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">{label}</p>
                        <p className="text-[10px] text-slate-400">{stats.count} {stats.count === 1 ? 'bill' : 'bills'}</p>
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

      {/* Bills Cards List */}
      {filteredBills.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <CreditCard className="w-12 h-12 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Bills Found</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Click "Add Bill / Card" to log your credit cards, utilities, rent, or insurance.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(showSummary && deselectedSummaryKeys.size > 0
            ? filteredBills.filter(bill => {
                const key =
                  summaryGroupBy === 'category'
                    ? bill.billType
                    : summaryGroupBy === 'status'
                    ? bill.status
                    : bill.paymentMode || 'Unspecified';
                return !deselectedSummaryKeys.has(key);
              })
            : filteredBills
          ).map(bill => {
            const isOverdue = bill.status === 'Overdue';
            const isPaid = bill.status === 'Paid';

            return (
              <div
                key={bill.id}
                className={`p-5 rounded-2xl bg-white dark:bg-slate-900 border transition shadow-sm space-y-3 flex flex-col justify-between ${
                  isPaid
                    ? 'border-emerald-200 dark:border-emerald-900/60'
                    : isOverdue
                    ? 'border-red-300 dark:border-red-900/80 bg-red-50/20 dark:bg-red-950/20'
                    : 'border-amber-200/80 dark:border-amber-900/50 hover:border-amber-300 dark:hover:border-amber-700'
                }`}
              >
                <div>
                  {/* Top row */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-base text-slate-900 dark:text-white">
                          {bill.billerName}
                        </h4>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                          {bill.billType}
                        </span>
                        {bill.tag && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 font-bold">
                            <User className="w-3 h-3 text-violet-500" />
                            {bill.tag}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Due Date: <strong className={isOverdue ? 'text-red-500' : ''}>{formatDate(bill.dueDate)}</strong>
                        {bill.statementDate && ` (Stmt: ${formatDate(bill.statementDate)})`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider mr-1 ${
                        isPaid
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                          : isOverdue
                          ? 'bg-red-100 text-red-800 dark:bg-red-950/80 dark:text-red-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                      }`}>
                        {bill.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          openEditModal(bill);
                          setEditingBill(null);
                          setDueDate(today);
                        }}
                        className="p-1.5 text-slate-300 hover:text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-lg transition"
                        title="Log bill again"
                      >
                        <CopyPlus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(bill)}
                        className="p-1.5 text-slate-300 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition"
                        title="Edit bill"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(bill.id)}
                        className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition"
                        title="Delete bill"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Amounts */}
                  <div className="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">Total Due</span>
                      <p className="font-black text-lg text-slate-900 dark:text-white">
                        {formatCurrency(bill.totalDue)}
                      </p>
                    </div>

                    {bill.minDue && bill.minDue > 0 && (
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">Min Due</span>
                        <p className="font-semibold text-sm text-slate-700 dark:text-slate-300">
                          {formatCurrency(bill.minDue)}
                        </p>
                      </div>
                    )}
                  </div>

                  {bill.notes && (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      {bill.notes}
                    </p>
                  )}

                  {/* Receipts */}
                  {bill.receipts && bill.receipts.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 items-center">
                      <span className="text-[11px] text-slate-400">Bills & Receipts:</span>
                      <ReceiptDiscrepancyBadge receipts={bill.receipts} expectedTotal={bill.totalDue} />
                      {bill.receipts.map(r => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setViewingReceipt(r)}
                          className="h-9 w-9 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 hover:opacity-80 transition"
                        >
                          <img src={r.dataUrl} alt={r.name} className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}

                  {isPaid && bill.paymentDate && (
                    <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Paid on {formatDate(bill.paymentDate)} via {bill.paymentMode || 'UPI'}
                    </p>
                  )}
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  {!isPaid ? (
                    <button
                      onClick={() => {
                        setPayingBill(bill);
                        setPaymentDate(today);
                        setPaymentMode('UPI');
                        setPaymentReceipts([]);
                        setPaymentNotesAppend('');
                        setPayModalNotice(null);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark as Paid
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400 font-medium">Payment Recorded</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Bill Modal */}
      {isModalOpen && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${isModalMaximized ? 'p-0' : 'p-4'} bg-slate-900/30 dark:bg-black/70 backdrop-blur-sm animate-fadeIn`}>
          <div className={`relative isolate w-full bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col ${isModalMaximized ? 'h-screen max-w-none max-h-none rounded-none' : 'max-w-lg rounded-3xl max-h-[90vh]'}`}>
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">Add Bill / Credit Card</h3>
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
                    setEditingBill(null);
                    setBillerName('');
                    setTotalDue('');
                    setMinDue('');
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

            <form onSubmit={handleCreateBill} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
              <VoiceEntryBar
                active={isModalOpen}
                autoStart={voiceAutoStart}
                snapshot={{ group: 'bills', totalDue, billType, billerName, dueDate, notes }}
                onCommand={(cmd) => {
                  if (cmd === 'save') {
                    const form = document.querySelector('form') as HTMLFormElement | null;
                    form?.requestSubmit();
                  } else if (cmd === 'cancel') {
                    setVoiceAutoStart(false);
                    setIsModalOpen(false);
                    setEditingBill(null);
                  } else if (cmd === 'stop') {
                    setVoiceAutoStart(false);
                  } else if (cmd === 'fullscreen') {
                    setIsModalMaximized(true);
                  }
                }}
                onApply={(parsed, raw) => {
                  const updated: string[] = [];
                  if (parsed.amount) { setTotalDue(parsed.amount); updated.push('amount'); }
                  if (parsed.category) { setBillType(parsed.category as BillType); updated.push('billType'); }
                  if (parsed.paidTo) { setBillerName(parsed.paidTo); updated.push('biller'); }
                  if (parsed.date && parsed.hasExplicitDate) {
                    setDueDate(parsed.date);
                    updated.push('dueDate');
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
                buttonLabel="Auto-Fill Bill"
                onAutoFill={applyParsedBillDetails}
                onNotify={setModalNotice}
              />

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Biller / Card Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. HDFC Regalia, Bescom Power"
                    value={billerName}
                    onChange={e => setBillerName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Bill Type
                  </label>
                  <ThemedSelect
                    value={billType}
                    onChange={v => setBillType(v as BillType)}
                    options={getCategoriesForGroup(user?.email || 'guest', 'bills', BILL_TYPES).map(bt => ({
                      value: bt,
                      label: bt,
                    }))}
                    buttonClassName="!py-2.5 !text-xs !font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Total Due (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="0.00"
                    value={totalDue}
                    onChange={e => setTotalDue(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Minimum Due (₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="Optional"
                    value={minDue}
                    onChange={e => setMinDue(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Due Date *
                  </label>
                  <ThemedDatePicker
                    value={dueDate}
                    onChange={setDueDate}
                    buttonClassName="py-2.5 text-xs font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Statement Date
                  </label>
                  <ThemedDatePicker
                    value={statementDate}
                    onChange={setStatementDate}
                    buttonClassName="py-2.5 text-xs font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Paid to / Recipient (Optional)
                </label>
                <input
                  type="text"
                  value={paidTo}
                  onChange={e => setPaidTo(e.target.value)}
                  placeholder="e.g. BESCOM, Airtel, HDFC"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <TagInput
                value={tag}
                onChange={setTag}
                label="For Whom / Tag (Optional)"
                placeholder="e.g. Dad, Mom, Self, Family"
                suggestedTags={['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family', ...availableTags.filter(t => !['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family'].includes(t))]}
              />

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Notes
                </label>
                <AutoTextarea
                  placeholder="e.g. Autopay active, Card ending 4821"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:outline-none"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/50 space-y-2.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Already Paid?
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Save directly as Paid (ideal for completed UPI receipts)
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={markAsAlreadyPaid}
                    onChange={e => setMarkAsAlreadyPaid(e.target.checked)}
                    className="w-4 h-4 rounded accent-amber-600 shrink-0"
                  />
                </label>

                {markAsAlreadyPaid && (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                      Paid via:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(['UPI', 'Card', 'NetBanking', 'Cash'] as PaymentMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setNewBillPaymentMode(mode)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                            newBillPaymentMode === mode
                              ? 'bg-amber-600 text-white'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <ReceiptUploader
                receipts={receipts}
                onChange={setReceipts}
                onAutoFillAmount={amt => setTotalDue(amt.toString())}
                onAutoFillDate={dStr => setDueDate(dStr)}
                onAutoFillDetails={details => applyParsedBillDetails(details)}
                onAutoFillItemDescription={desc =>
                  setNotes(prev => (prev ? `${prev}\n${desc}` : desc))
                }
              />

              <UpiPaySection
                amount={parseFloat(totalDue) || 0}
                defaultNote={notes || (billerName ? `Bill payment for ${billerName}` : '')}
                initialUpiId={billUpiId}
                initialPayeeName={billPayeeName || billerName}
                accentColor="amber"
                actionLabel={`Pay ${totalDue && parseFloat(totalDue) > 0 ? formatCurrency(parseFloat(totalDue)) : '₹0'} via UPI & Mark Paid`}
                confirmLabel="Yes, Paid — Save as Paid"
                onPayeeNameChange={(name) => {
                  setBillPayeeName(name);
                  if (!billerName.trim() && name.trim()) setBillerName(name.trim());
                }}
                onQrOrUriParsed={(parsed) => {
                  if (parsed.amount && !totalDue) setTotalDue(parsed.amount.toString());
                  if (parsed.note && !notes) setNotes(parsed.note);
                }}
                onPaymentSuccess={async ({ txnRef, upiId: paidUpi, payeeLabel, amount: paidAmt }) => {
                  const saved = await saveNewBill({ txnRef, upiId: paidUpi, payeeLabel });
                  if (saved) {
                    setPageBanner(
                      `Paid bill ${formatCurrency(paidAmt)} via UPI & saved as Paid${txnRef ? ` (Ref: ${txnRef})` : ''}!`
                    );
                    window.setTimeout(() => setPageBanner(null), 6000);
                  }
                }}
                onNotify={setModalNotice}
              />

              </div>

              <div className="shrink-0 px-6 py-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => {
                  setIsModalOpen(false);
                  setEditingBill(null);
                  setBillerName('');
                  setTotalDue('');
                  setMinDue('');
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
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md shadow-amber-600/20"
                >
                  {markAsAlreadyPaid ? 'Save Paid Bill' : 'Save Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mark As Paid Modal */}
      {payingBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="relative isolate w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Record Payment for {payingBill.billerName}
              </h3>
              <button
                onClick={() => setPayingBill(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
              {payModalNotice && (
                <div
                  className={`p-3 rounded-2xl text-xs font-semibold flex items-start gap-2 border ${
                    payModalNotice.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                      : payModalNotice.type === 'error'
                      ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                      : 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800'
                  }`}
                >
                  {payModalNotice.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span className="flex-1">{payModalNotice.text}</span>
                </div>
              )}

              <UpiSmsQuickFill
                buttonLabel="Auto-Fill Payment"
                onAutoFill={(details) => {
                  if (details.date) setPaymentDate(details.date);
                  if (details.paymentMode) setPaymentMode(details.paymentMode);
                  if (details.notes) setPaymentNotesAppend(details.notes);
                }}
                onNotify={setPayModalNotice}
              />

              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex justify-between items-center text-xs">
                <span className="font-semibold text-emerald-900 dark:text-emerald-200">Amount Being Paid:</span>
                <span className="font-extrabold text-base text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(payingBill.totalDue)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Payment Date</label>
                  <ThemedDatePicker
                    value={paymentDate}
                    onChange={setPaymentDate}
                    buttonClassName="py-2 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Payment Mode</label>
                  <ThemedSelect
                    value={paymentMode}
                    onChange={v => setPaymentMode(v as PaymentMode)}
                    options={[
                      { value: 'UPI', label: 'UPI' },
                      { value: 'NetBanking', label: 'NetBanking' },
                      { value: 'Card', label: 'Debit Card' },
                      { value: 'Cash', label: 'Cash' },
                    ]}
                    buttonClassName="!text-xs"
                  />
                </div>
              </div>

              {/* Payment Receipt / Screenshot */}
              <ReceiptUploader
                receipts={paymentReceipts}
                onChange={setPaymentReceipts}
                onAutoFillDate={dStr => setPaymentDate(dStr)}
                onAutoFillDetails={(details) => {
                  if (details.paymentMode) setPaymentMode(details.paymentMode);
                  if (details.notes) setPaymentNotesAppend(details.notes);
                }}
                onAutoFillItemDescription={desc =>
                  setPaymentNotesAppend(prev => (prev ? `${prev}\n${desc}` : desc))
                }
              />

              {paymentMode === 'UPI' && (
                <UpiPaySection
                  amount={payingBill.totalDue}
                  defaultNote={`Bill payment for ${payingBill.billerName}`}
                  initialPayeeName={payingBill.billerName}
                  accentColor="amber"
                  actionLabel={`Pay ${formatCurrency(payingBill.totalDue)} Bill via UPI & Mark Paid`}
                  confirmLabel="Yes, Paid — Mark Bill Paid"
                  onPaymentSuccess={async ({ txnRef, upiId: paidUpi, amount: paidAmt }) => {
                    const extra = txnRef
                      ? `UPI Txn: ${txnRef}`
                      : `Paid via UPI (${paidUpi})`;
                    const saved = await finalizeBillPayment(extra);
                    if (saved) {
                      setPageBanner(
                        `Paid ${payingBill.billerName} (${formatCurrency(paidAmt)}) via UPI & marked Paid${txnRef ? ` (Ref: ${txnRef})` : ''}!`
                      );
                      window.setTimeout(() => setPageBanner(null), 6000);
                    }
                  }}
                  onNotify={setPayModalNotice}
                />
              )}

              </div>

              <div className="shrink-0 px-6 py-4 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setPayingBill(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20"
                >
                  Confirm Payment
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
            const owner = bills?.find(b =>
              (b.receipts || []).some(r => r.id === viewingReceipt.id)
            );
            if (owner?.id) {
              const updatedReceipts = owner.receipts.map(r =>
                r.id === viewingReceipt.id ? { ...r, detectedItems: items } : r
              );
              await updateBill(owner.id, { receipts: updatedReceipts, updatedAt: new Date().toISOString() });
            }
          }}
          onUpdateDataUrl={async dataUrl => {
            if (!viewingReceipt) return;
            const owner = bills?.find(b =>
              (b.receipts || []).some(r => r.id === viewingReceipt.id)
            );
            if (owner?.id) {
              const updatedReceipts = owner.receipts.map(r =>
                r.id === viewingReceipt.id ? { ...r, dataUrl } : r
              );
              await updateBill(owner.id, { receipts: updatedReceipts, updatedAt: new Date().toISOString() });
            }
          }}
          expectedTotal={
            bills?.find(b =>
              (b.receipts || []).some(r => r.id === viewingReceipt.id)
            )?.totalDue
          }
          onDeleteReceipt={async () => {
            if (!viewingReceipt) return;
            const owner = bills?.find(b =>
              (b.receipts || []).some(r => r.id === viewingReceipt.id)
            );
            if (owner?.id) {
              const updatedReceipts = (owner.receipts || []).filter(r => r.id !== viewingReceipt.id);
              await updateBill(owner.id, { receipts: updatedReceipts, updatedAt: new Date().toISOString() });
            }
            setViewingReceipt(null);
          }}
        />
      )}
    </div>
  );
};
