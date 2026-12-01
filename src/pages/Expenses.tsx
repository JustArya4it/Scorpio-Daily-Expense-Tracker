import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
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
  User
} from 'lucide-react';
import { useDatabase } from '../context/DatabaseContext';
import type { ExpenseRecord, ExpenseCategory, HealthSubCategory, PaymentMode, ReceiptAttachment } from '../types';
import { formatCurrency, formatDate, getTodayDateString } from '../utils/formatters';
import { exportExpensesToExcel, exportExpensesToCSV } from '../utils/exportData';
import { ReceiptUploader } from '../components/common/ReceiptUploader';
import { ReceiptViewerModal } from '../components/common/ReceiptViewerModal';
import { TagInput } from '../components/common/TagInput';
import { PeriodFilter } from '../components/common/PeriodFilter';
import { BudgetSummaryCard } from '../components/common/BudgetSummaryCard';
import { BudgetDrawerModal } from '../components/common/BudgetDrawerModal';
import { createInitialPeriod, isDateInPeriod, type PeriodFilterState } from '../utils/period';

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
  const { db, scheduleAutoSync } = useDatabase();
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

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilterState>(() => createInitialPeriod('ALL'));
  const [isBudgetOpen, setIsBudgetOpen] = useState(false);

  const todayStr = getTodayDateString();
  const currentMonthSpent = useMemo(() => {
    if (!expenses) return 0;
    const prefix = todayStr.slice(0, 7);
    return expenses.filter(e => e.date?.startsWith(prefix)).reduce((s, e) => s + (e.amount || 0), 0);
  }, [expenses, todayStr]);

  const currentYearSpent = useMemo(() => {
    if (!expenses) return 0;
    const prefix = todayStr.slice(0, 4);
    return expenses.filter(e => e.date?.startsWith(prefix)).reduce((s, e) => s + (e.amount || 0), 0);
  }, [expenses, todayStr]);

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
    setIsModalOpen(true);
  };

  const handleCategoryChange = (cat: ExpenseCategory) => {
    setCategory(cat);
    if (cat === 'Health & Medical') {
      setIsHealth(true);
    } else {
      setIsHealth(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      alert('Please enter a valid amount.');
      return;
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
      notes: notes.trim(),
      receipts,
      createdAt: now,
      updatedAt: now
    };

    await db.expenses.add(record);
    scheduleAutoSync();
    setIsModalOpen(false);
  };

  const handleDelete = async (id?: number) => {
    if (!id) return;
    if (confirm('Delete this expense entry?')) {
      await db.expenses.delete(id);
      scheduleAutoSync();
    }
  };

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
        const matchesReceiptText = exp.receipts?.some(r => (r.ocrText || '').toLowerCase().includes(q));
        return matchesCategory || matchesNotes || matchesSubcat || matchesTag || matchesReceiptText;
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
          <h2 className="text-2xl font-black text-slate-900 dark:text-white">Daily Expenses</h2>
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

      {/* Optional Monthly / Yearly Budget Status */}
      <BudgetSummaryCard
        currentMonthSpent={currentMonthSpent}
        currentYearSpent={currentYearSpent}
        activePeriodType={periodFilter.type}
        onEditBudget={() => setIsBudgetOpen(true)}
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
                        : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    }`}>
                      {item.category}
                    </span>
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
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {formatDate(item.date)}
                    </span>
                    <span>•</span>
                    <span className="font-medium">{item.paymentMode}</span>
                  </div>
                </div>

                <button
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition"
                  title="Delete entry"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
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
              />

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
        currentMonthSpent={currentMonthSpent}
        currentYearSpent={currentYearSpent}
      />
    </div>
  );
};
