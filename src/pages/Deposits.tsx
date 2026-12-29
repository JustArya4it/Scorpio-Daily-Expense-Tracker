import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  PiggyBank,
  Plus,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Trash2,
  X,
  FileCheck,
  RefreshCw,
  Landmark,
  User,
  Tag,
  Search,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { useDatabase } from '../context/DatabaseContext';
import type { DepositRecord, DepositType, DepositStatus, ReceiptAttachment } from '../types';
import { formatCurrency, formatDate, calculateFDMaturity, getTodayDateString } from '../utils/formatters';
import { ReceiptUploader } from '../components/common/ReceiptUploader';
import { VoiceEntryBar } from '../components/common/VoiceEntryBar';
import { ReceiptViewerModal } from '../components/common/ReceiptViewerModal';
import { ThemedSelect } from '../components/common/ThemedSelect';
import { ThemedDatePicker } from '../components/common/ThemedDatePicker';
import { TagInput } from '../components/common/TagInput';
import { PeriodFilter } from '../components/common/PeriodFilter';
import { createInitialPeriod, isDateInPeriod, type PeriodFilterState } from '../utils/period';
import { scheduleDepositReminder, cancelDepositReminder } from '../utils/notifications';

export const Deposits: React.FC = () => {
  const { db, scheduleAutoSync } = useDatabase();
  const deposits = useLiveQuery(() => db.deposits.reverse().sortBy('maturityDate'), [db]);

  const today = getTodayDateString();

  // Add Deposit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isModalMaximized, setIsModalMaximized] = useState(false);
  const [type, setType] = useState<DepositType>('FD');
  const [bankName, setBankName] = useState('');
  const [tag, setTag] = useState('');
  const [accountOrReceiptNumber, setAccountOrReceiptNumber] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [maturityDate, setMaturityDate] = useState('');
  const [expectedMaturityValue, setExpectedMaturityValue] = useState('');
  const [autoRenewal, setAutoRenewal] = useState(false);
  const [enableMaturityAlert, setEnableMaturityAlert] = useState(true);
  const [notes, setNotes] = useState('');
  const [certificates, setCertificates] = useState<ReceiptAttachment[]>([]);

  // Filter & Search
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'FD' | 'RD'>('ALL');
  const [selectedTagFilter, setSelectedTagFilter] = useState<'ALL' | string>('ALL');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilterState>(() => createInitialPeriod('ALL'));
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingReceipt, setViewingReceipt] = useState<ReceiptAttachment | null>(null);

  // Dynamic tags from existing deposits
  const availableTags = useMemo(() => {
    if (!deposits) return [];
    const set = new Set<string>();
    deposits.forEach(d => {
      if (d.tag?.trim()) set.add(d.tag.trim());
    });
    return Array.from(set);
  }, [deposits]);

  // Auto calculate maturity for FD
  const handleAutoCalcMaturity = () => {
    const p = parseFloat(depositAmount);
    const r = parseFloat(interestRate);
    if (!startDate || !maturityDate || isNaN(p) || isNaN(r)) return;

    const start = new Date(startDate);
    const end = new Date(maturityDate);
    const diffMonths = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 30.4)));

    if (type === 'FD') {
      const mat = calculateFDMaturity(p, r, diffMonths);
      setExpectedMaturityValue(mat.toString());
    } else {
      // Approximate RD calculation
      const n = diffMonths;
      const totalInvested = p * n;
      const interest = totalInvested * (r / 100) * (n / 24);
      setExpectedMaturityValue(Math.round(totalInvested + interest).toString());
    }
  };

  const handleCreateDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseFloat(depositAmount);
    const r = parseFloat(interestRate);
    const matVal = parseFloat(expectedMaturityValue) || p;

    if (isNaN(p) || p <= 0 || isNaN(r) || !maturityDate) {
      alert('Please fill deposit details properly.');
      return;
    }

    const now = new Date().toISOString();
    const isMatured = maturityDate <= today;

    const record: DepositRecord = {
      type,
      bankName: bankName.trim(),
      tag: tag.trim() || undefined,
      accountOrReceiptNumber: accountOrReceiptNumber.trim() || undefined,
      depositAmount: p,
      interestRate: r,
      startDate,
      maturityDate,
      expectedMaturityValue: matVal,
      autoRenewal,
      status: isMatured ? 'Matured' : 'Active',
      notes: notes.trim(),
      certificates,
      createdAt: now,
      updatedAt: now
    };

    const newId = await db.deposits.add(record);
    if (enableMaturityAlert && newId !== undefined) {
      void scheduleDepositReminder({
        id: newId,
        bankName: record.bankName,
        type: record.type,
        principalAmount: record.depositAmount,
        maturityAmount: record.expectedMaturityValue,
        maturityDate: record.maturityDate,
        status: record.status,
      });
    }
    scheduleAutoSync();
    setIsModalOpen(false);
  };

  const handleDelete = async (id?: number) => {
    if (!id) return;
    if (confirm('Delete this deposit record?')) {
      await db.deposits.delete(id);
      void cancelDepositReminder(id);
      scheduleAutoSync();
    }
  };

  // Filtered deposits
  const filtered = useMemo(() => {
    if (!deposits) return [];
    return deposits.filter(d => {
      if (!isDateInPeriod(d.maturityDate, periodFilter)) return false;
      if (typeFilter !== 'ALL' && d.type !== typeFilter) return false;
      if (selectedTagFilter !== 'ALL' && d.tag?.toLowerCase() !== selectedTagFilter.toLowerCase()) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesBank = d.bankName.toLowerCase().includes(q);
        const matchesAcc = d.accountOrReceiptNumber?.toLowerCase().includes(q);
        const matchesNotes = d.notes?.toLowerCase().includes(q);
        const matchesTag = d.tag?.toLowerCase().includes(q);
        if (!matchesBank && !matchesAcc && !matchesNotes && !matchesTag) return false;
      }
      return true;
    });
  }, [deposits, periodFilter, typeFilter, selectedTagFilter, searchQuery]);

  const totalFDValue = useMemo(() => {
    if (!deposits) return 0;
    return deposits.filter(d => d.type === 'FD' && d.status === 'Active').reduce((s, d) => s + d.depositAmount, 0);
  }, [deposits]);

  const totalRDValue = useMemo(() => {
    if (!deposits) return 0;
    return deposits.filter(d => d.type === 'RD' && d.status === 'Active').reduce((s, d) => s + d.depositAmount, 0);
  }, [deposits]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white">Fixed & Recurring Deposits</h2>
          <p className="text-xs text-slate-500">Track FD/RD certificates, interest rates, maturities & auto-renewals</p>
        </div>

        <button
          onClick={() => {
            setType('FD');
            setBankName('');
            setTag('');
            setAccountOrReceiptNumber('');
            setDepositAmount('');
            setInterestRate('');
            setStartDate(today);
            setMaturityDate('');
            setExpectedMaturityValue('');
            setAutoRenewal(false);
            setEnableMaturityAlert(true);
            setNotes('');
            setCertificates([]);
            setIsModalOpen(true);
          }}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition shadow-md shadow-purple-600/20"
        >
          <Plus className="w-4 h-4" />
          Add Deposit
        </button>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div
          onClick={() => setTypeFilter('ALL')}
          className={`p-3.5 rounded-2xl border cursor-pointer transition ${
            typeFilter === 'ALL'
              ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-400 font-bold'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] text-slate-500 uppercase tracking-wider">All Deposits</p>
          <p className="text-lg font-black text-slate-900 dark:text-white mt-1">{deposits?.length || 0}</p>
        </div>

        <div
          onClick={() => setTypeFilter('FD')}
          className={`p-3.5 rounded-2xl border cursor-pointer transition ${
            typeFilter === 'FD'
              ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-400 font-bold'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] text-purple-600 dark:text-purple-400 uppercase tracking-wider">Active FDs</p>
          <p className="text-lg font-black text-purple-600 dark:text-purple-400 mt-1">
            {formatCurrency(totalFDValue)}
          </p>
        </div>

        <div
          onClick={() => setTypeFilter('RD')}
          className={`p-3.5 rounded-2xl border cursor-pointer transition ${
            typeFilter === 'RD'
              ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-400 font-bold'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] text-teal-600 dark:text-teal-400 uppercase tracking-wider">Active RDs</p>
          <p className="text-lg font-black text-teal-600 dark:text-teal-400 mt-1">
            {formatCurrency(totalRDValue)}/mo
          </p>
        </div>
      </div>

      {/* Period Filter */}
      <PeriodFilter
        value={periodFilter}
        onChange={setPeriodFilter}
        includeAll={true}
        accentColor="purple"
        label="Maturity Period"
      />

      {/* Search & Tag Filter Bar */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by bank, account, notes, or person tag..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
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

        {/* Tag Filters (In name of / For whom) */}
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

      {/* Deposits List */}
      {filtered.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <PiggyBank className="w-12 h-12 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Deposits Logged</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Log your bank Fixed Deposits (FD) or Recurring Deposits (RD) with deposit certificates.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map(dep => {
            const isMatured = dep.maturityDate <= today;
            return (
              <div
                key={dep.id}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-base text-slate-900 dark:text-white">
                          {dep.bankName}
                        </h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                          {dep.type}
                        </span>
                        {dep.tag && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 font-bold">
                            <User className="w-3 h-3 text-violet-500" />
                            {dep.tag}
                          </span>
                        )}
                        {dep.autoRenewal && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center gap-1 font-semibold">
                            <RefreshCw className="w-3 h-3" /> Auto-Renew
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        A/C: {dep.accountOrReceiptNumber || 'N/A'} • Started: {formatDate(dep.startDate)}
                      </p>
                    </div>

                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                      isMatured
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                        : 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300'
                    }`}>
                      {isMatured ? 'Matured' : 'Active'}
                    </span>
                  </div>

                  {/* Amounts */}
                  <div className="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400">
                        {dep.type === 'FD' ? 'Principal Deposit' : 'Monthly Installment'}
                      </span>
                      <p className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5">
                        {formatCurrency(dep.depositAmount)}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-400">Expected Maturity Value</span>
                      <p className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {formatCurrency(dep.expectedMaturityValue)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                    <span>Rate: <strong>{dep.interestRate}% p.a.</strong></span>
                    <span>Matures: <strong className={isMatured ? 'text-emerald-600' : 'text-slate-900 dark:text-white'}>{formatDate(dep.maturityDate)}</strong></span>
                  </div>

                  {/* Certificate preview */}
                  {dep.certificates && dep.certificates.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 items-center">
                      <span className="text-[11px] text-slate-400">Certificates:</span>
                      {dep.certificates.map(c => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setViewingReceipt(c)}
                          className="h-9 w-9 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 hover:opacity-80 transition"
                        >
                          <img src={c.dataUrl} alt={c.name} className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                  <button
                    onClick={() => handleDelete(dep.id)}
                    className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Deposit Modal */}
      {isModalOpen && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${isModalMaximized ? 'p-0' : 'p-4'} bg-slate-900/30 dark:bg-black/70 backdrop-blur-sm animate-fadeIn`}>
          <div className={`relative w-full bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col ${isModalMaximized ? 'h-screen max-w-none max-h-none rounded-none' : 'max-w-lg rounded-3xl max-h-[92vh]'}`}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">Add Deposit (FD / RD)</h3>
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
                  onClick={() => { setIsModalOpen(false); setIsModalMaximized(false); }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateDeposit} className="p-6 overflow-y-auto space-y-4">
              <VoiceEntryBar
                active={isModalOpen}
                snapshot={{ type, bankName, depositAmount, tag }}
                onCommand={(cmd) => {
                  if (cmd === 'save') {
                    const form = document.querySelector('form') as HTMLFormElement | null;
                    form?.requestSubmit();
                  } else if (cmd === 'cancel') {
                    setIsModalOpen(false);
                  } else if (cmd === 'fullscreen') {
                    setIsModalMaximized(true);
                  }
                }}
                onApply={(parsed, raw) => {
                  const updated: string[] = [];
                  const lower = raw.toLowerCase();
                  if (/\bfd\b|\bfixed\s+deposit\b/.test(lower)) { setType('FD'); updated.push('type (FD)'); }
                  else if (/\brd\b|\brecurring\s+deposit\b/.test(lower)) { setType('RD'); updated.push('type (RD)'); }
                  if (parsed.amount) { setDepositAmount(parsed.amount); updated.push('amount'); }
                  if (parsed.paidTo) { setBankName(parsed.paidTo); updated.push('bankName'); }
                  if (parsed.tag) { setTag(parsed.tag); updated.push('tag'); }
                  return updated;
                }}
              />
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Deposit Type
                  </label>
                  <ThemedSelect
                    value={type}
                    onChange={v => setType(v as DepositType)}
                    options={[
                      { value: 'FD', label: 'Fixed Deposit (FD)' },
                      { value: 'RD', label: 'Recurring Deposit (RD)' },
                    ]}
                    buttonClassName="!py-2.5 !text-xs !font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Bank / Institution Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SBI, Post Office, HDFC"
                    value={bankName}
                    onChange={e => setBankName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-medium focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    {type === 'FD' ? 'Deposit Amount (₹) *' : 'Monthly RD Amount (₹) *'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="100000"
                    value={depositAmount}
                    onChange={e => setDepositAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-sm text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Interest Rate (% p.a.) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="7.25"
                    value={interestRate}
                    onChange={e => setInterestRate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Start Date *
                  </label>
                  <ThemedDatePicker
                    value={startDate}
                    onChange={setStartDate}
                    buttonClassName="py-2 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Maturity Date *
                  </label>
                  <ThemedDatePicker
                    value={maturityDate}
                    onChange={setMaturityDate}
                    buttonClassName="py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Expected Maturity Value (₹)
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoCalcMaturity}
                    className="text-[11px] text-purple-600 dark:text-purple-400 hover:underline font-semibold"
                  >
                    Auto-Estimate
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  placeholder="Expected payout amount"
                  value={expectedMaturityValue}
                  onChange={e => setExpectedMaturityValue(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-sm text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div className="space-y-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    A/C or Certificate No.
                  </label>
                  <input
                    type="text"
                    placeholder="FD receipt / account number"
                    value={accountOrReceiptNumber}
                    onChange={e => setAccountOrReceiptNumber(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div className="pt-4 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="autoRenewal"
                      checked={autoRenewal}
                      onChange={e => setAutoRenewal(e.target.checked)}
                      className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                    />
                    <label htmlFor="autoRenewal" className="text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer">
                      Auto-Renew on Maturity
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="enableMaturityAlert"
                      checked={enableMaturityAlert}
                      onChange={e => setEnableMaturityAlert(e.target.checked)}
                      className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                    />
                    <label htmlFor="enableMaturityAlert" className="text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer">
                      Enable Maturity Alert
                    </label>
                  </div>
                </div>
              </div>

              <TagInput
                value={tag}
                onChange={setTag}
                label="In Name Of / For Whom / Tag (Optional)"
                placeholder="e.g. Self, Child, Dad, Mom"
                suggestedTags={['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family', ...availableTags.filter(t => !['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family'].includes(t))]}
              />

              <ReceiptUploader
                receipts={certificates}
                onChange={setCertificates}
              />

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md shadow-purple-600/20"
                >
                  Save Deposit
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
        />
      )}
    </div>
  );
};
