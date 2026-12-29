import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Landmark,
  Plus,
  Calendar,
  CheckCircle2,
  Trash2,
  X,
  CreditCard,
  History,
  FileCheck,
  ChevronDown,
  ChevronUp,
  User,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { useDatabase } from '../context/DatabaseContext';
import type { LoanRecord, EMILog, PaymentMode, ReceiptAttachment } from '../types';
import { formatCurrency, formatDate, calculateEMI, getTodayDateString } from '../utils/formatters';
import { ReceiptUploader } from '../components/common/ReceiptUploader';
import { ReceiptViewerModal } from '../components/common/ReceiptViewerModal';
import { ThemedSelect } from '../components/common/ThemedSelect';
import { ThemedDatePicker } from '../components/common/ThemedDatePicker';
import { TagInput } from '../components/common/TagInput';
import { AutoTextarea } from '../components/common/AutoTextarea';

export const Loans: React.FC = () => {
  const { db, scheduleAutoSync } = useDatabase();
  const loans = useLiveQuery(() => db.loans.toArray(), [db]);

  const today = getTodayDateString();

  // Add Loan Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isModalMaximized, setIsModalMaximized] = useState(false);
  const [loanName, setLoanName] = useState('');
  const [lender, setLender] = useState('');
  const [tag, setTag] = useState('');
  const [principal, setPrincipal] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [tenureMonths, setTenureMonths] = useState('');
  const [emiAmount, setEmiAmount] = useState('');
  const [dueDayOfMonth, setDueDayOfMonth] = useState('5');
  const [startDate, setStartDate] = useState(today);
  const [notes, setNotes] = useState('');

  // Log EMI Modal
  const [activeLoanForEmi, setActiveLoanForEmi] = useState<LoanRecord | null>(null);
  const [emiDate, setEmiDate] = useState(today);
  const [emiPaidAmount, setEmiPaidAmount] = useState('');
  const [emiPaymentMode, setEmiPaymentMode] = useState<PaymentMode>('UPI');
  const [emiNotes, setEmiNotes] = useState('');
  const [emiProofReceipts, setEmiProofReceipts] = useState<ReceiptAttachment[]>([]);

  // Expandable EMI logs
  const [expandedLoanId, setExpandedLoanId] = useState<number | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<ReceiptAttachment | null>(null);

  // Dynamic tags from existing loans
  const availableTags = useMemo(() => {
    if (!loans) return [];
    const set = new Set<string>();
    loans.forEach(l => {
      if (l.tag?.trim()) set.add(l.tag.trim());
    });
    return Array.from(set);
  }, [loans]);

  // Auto calculate EMI helper
  const handleAutoCalcEMI = () => {
    const p = parseFloat(principal);
    const r = parseFloat(interestRate);
    const t = parseInt(tenureMonths, 10);
    if (p > 0 && r > 0 && t > 0) {
      const emi = calculateEMI(p, r, t);
      setEmiAmount(emi.toString());
    }
  };

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseFloat(principal);
    const r = parseFloat(interestRate);
    const t = parseInt(tenureMonths, 10);
    const emi = parseFloat(emiAmount);
    const dueDay = parseInt(dueDayOfMonth, 10) || 5;

    if (isNaN(p) || p <= 0 || isNaN(r) || isNaN(t) || isNaN(emi)) {
      alert('Please fill all loan fields properly.');
      return;
    }

    const now = new Date().toISOString();
    const record: LoanRecord = {
      loanName: loanName.trim(),
      lender: lender.trim(),
      tag: tag.trim() || undefined,
      principal: p,
      interestRate: r,
      tenureMonths: t,
      emiAmount: emi,
      dueDayOfMonth: dueDay,
      remainingBalance: p, // initially remaining balance is principal
      startDate,
      status: 'Active',
      notes: notes.trim(),
      emiLogs: [],
      createdAt: now,
      updatedAt: now
    };

    await db.loans.add(record);
    scheduleAutoSync();
    setIsAddModalOpen(false);
  };

  const handleLogEmiPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLoanForEmi?.id) return;

    const paidAmt = parseFloat(emiPaidAmount);
    if (isNaN(paidAmt) || paidAmt <= 0) {
      alert('Please enter a valid EMI amount.');
      return;
    }

    const newLog: EMILog = {
      id: `${Date.now()}`,
      date: emiDate,
      amountPaid: paidAmt,
      paymentMode: emiPaymentMode,
      proofReceipts: emiProofReceipts,
      notes: emiNotes.trim()
    };

    const newBalance = Math.max(0, activeLoanForEmi.remainingBalance - paidAmt);
    const isClosed = newBalance === 0;

    const updatedLogs = [newLog, ...(activeLoanForEmi.emiLogs || [])];

    await db.loans.update(activeLoanForEmi.id, {
      remainingBalance: newBalance,
      status: isClosed ? 'Closed' : 'Active',
      emiLogs: updatedLogs,
      updatedAt: new Date().toISOString()
    });
    scheduleAutoSync();

    setActiveLoanForEmi(null);
    setEmiProofReceipts([]);
  };

  const handleDelete = async (id?: number) => {
    if (!id) return;
    if (confirm('Delete this loan record and all EMI logs?')) {
      await db.loans.delete(id);
      scheduleAutoSync();
    }
  };

  const totalOutstanding = useMemo(() => {
    if (!loans) return 0;
    return loans.filter(l => l.status === 'Active').reduce((s, l) => s + (l.remainingBalance || 0), 0);
  }, [loans]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white">Loans & EMIs</h2>
          <p className="text-xs text-slate-500">Track home, auto, personal loans, EMI due dates & payment proofs</p>
        </div>

        <button
          onClick={() => {
            setLoanName('');
            setLender('');
            setTag('');
            setPrincipal('');
            setInterestRate('');
            setTenureMonths('');
            setEmiAmount('');
            setDueDayOfMonth('5');
            setStartDate(today);
            setNotes('');
            setIsAddModalOpen(true);
          }}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-md shadow-emerald-600/20"
        >
          <Plus className="w-4 h-4" />
          Add New Loan
        </button>
      </div>

      {/* Outstanding Banner */}
      <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 flex items-center justify-between text-xs">
        <span className="font-semibold text-blue-900 dark:text-blue-200 flex items-center gap-2">
          <Landmark className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Total Active Loan Debt:
        </span>
        <span className="font-black text-blue-700 dark:text-blue-300 text-lg">
          {formatCurrency(totalOutstanding)}
        </span>
      </div>

      {/* Loans List */}
      {!loans || loans.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <Landmark className="w-12 h-12 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Loans Tracked</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Add your active home, vehicle, or personal loans to monitor repayment tenure and EMI proofs.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {loans.map(loan => {
            const isClosed = loan.status === 'Closed';
            const isExpanded = expandedLoanId === loan.id;
            const progress = loan.principal > 0
              ? Math.min(100, Math.round(((loan.principal - loan.remainingBalance) / loan.principal) * 100))
              : 0;

            return (
              <div
                key={loan.id}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
              >
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-bold text-base text-slate-900 dark:text-white">
                        {loan.loanName}
                      </h4>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                        {loan.lender}
                      </span>
                      {loan.tag && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 font-bold">
                          <User className="w-3 h-3 text-violet-500" />
                          {loan.tag}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      EMI Due: <strong>{loan.dueDayOfMonth}th of every month</strong> • Started: {formatDate(loan.startDate)}
                    </p>
                  </div>

                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                    isClosed
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                      : 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300'
                  }`}>
                    {loan.status}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Repaid: {progress}%</span>
                    <span>Remaining: {formatCurrency(loan.remainingBalance)}</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                {/* Key Numbers */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs">
                  <div>
                    <span className="text-slate-400">Monthly EMI</span>
                    <p className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5">
                      {formatCurrency(loan.emiAmount)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Principal</span>
                    <p className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                      {formatCurrency(loan.principal)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Interest Rate</span>
                    <p className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                      {loan.interestRate}% p.a.
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Tenure</span>
                    <p className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                      {loan.tenureMonths} Months
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    {!isClosed && (
                      <button
                        onClick={() => {
                          setActiveLoanForEmi(loan);
                          setEmiDate(today);
                          setEmiPaidAmount(loan.emiAmount.toString());
                          setEmiPaymentMode('UPI');
                          setEmiNotes('');
                          setEmiProofReceipts([]);
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        Log EMI Paid
                      </button>
                    )}

                    <button
                      onClick={() => setExpandedLoanId(isExpanded ? null : loan.id!)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>{loan.emiLogs?.length || 0} Payments</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <button
                    onClick={() => handleDelete(loan.id)}
                    className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* EMI Logs Drawer */}
                {isExpanded && loan.emiLogs && loan.emiLogs.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Payment History</p>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {loan.emiLogs.map(log => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs border border-slate-100 dark:border-slate-800"
                        >
                          <div>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {formatCurrency(log.amountPaid)}
                            </span>
                            <span className="text-[11px] text-slate-500 ml-2">
                              via {log.paymentMode} on {formatDate(log.date)}
                            </span>
                            {log.notes && <p className="text-[11px] text-slate-400 mt-0.5">{log.notes}</p>}
                          </div>

                          {log.proofReceipts && log.proofReceipts.length > 0 && (
                            <div className="flex gap-1">
                              {log.proofReceipts.map(pr => (
                                <button
                                  key={pr.id}
                                  type="button"
                                  onClick={() => setViewingReceipt(pr)}
                                  className="h-8 w-8 rounded overflow-hidden border border-slate-300 hover:opacity-80"
                                >
                                  <img src={pr.dataUrl} alt={pr.name} className="h-full w-full object-cover" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Loan Modal */}
      {isAddModalOpen && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${isModalMaximized ? 'p-0' : 'p-4'} bg-slate-900/30 dark:bg-black/70 backdrop-blur-sm animate-fadeIn`}>
          <div className={`relative w-full bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col ${isModalMaximized ? 'h-screen max-w-none max-h-none rounded-none' : 'max-w-lg rounded-3xl max-h-[92vh]'}`}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">Add Loan Account</h3>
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
                  onClick={() => { setIsAddModalOpen(false); setIsModalMaximized(false); }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateLoan} className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Loan Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Home Loan, Car Loan"
                    value={loanName}
                    onChange={e => setLoanName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-medium placeholder:font-normal placeholder:text-slate-400/50 dark:placeholder:text-slate-500/50 focus:placeholder-transparent focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Lender / Bank *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SBI, HDFC, ICICI"
                    value={lender}
                    onChange={e => setLender(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-medium placeholder:font-normal placeholder:text-slate-400/50 dark:placeholder:text-slate-500/50 focus:placeholder-transparent focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                <div className="col-span-2 sm:col-span-1 space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Principal (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="500000"
                    value={principal}
                    onChange={e => setPrincipal(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-bold placeholder:font-normal placeholder:text-slate-400/50 dark:placeholder:text-slate-500/50 focus:placeholder-transparent focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Rate (%) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="8.5"
                    value={interestRate}
                    onChange={e => setInterestRate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:font-normal placeholder:text-slate-400/50 dark:placeholder:text-slate-500/50 focus:placeholder-transparent focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Months *
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="60"
                    value={tenureMonths}
                    onChange={e => setTenureMonths(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:font-normal placeholder:text-slate-400/50 dark:placeholder:text-slate-500/50 focus:placeholder-transparent focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center gap-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      Monthly EMI (₹) *
                    </label>
                    <button
                      type="button"
                      onClick={handleAutoCalcEMI}
                      className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline font-semibold whitespace-nowrap shrink-0"
                    >
                      Auto-Calc
                    </button>
                  </div>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="10250"
                    value={emiAmount}
                    onChange={e => setEmiAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    EMI Due Day (1–31)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={dueDayOfMonth}
                    onChange={e => setDueDayOfMonth(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    Start Date
                  </label>
                  <ThemedDatePicker
                    value={startDate}
                    onChange={setStartDate}
                    buttonClassName="py-2.5 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    Notes
                  </label>
                  <AutoTextarea
                    placeholder="e.g. Account No., branch"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
              </div>

              <TagInput
                value={tag}
                onChange={setTag}
                label="For Whom / Tag (Optional)"
                placeholder="e.g. Self, Family, Son"
                suggestedTags={['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family', ...availableTags.filter(t => !['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family'].includes(t))]}
              />

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20"
                >
                  Save Loan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log EMI Payment Modal */}
      {activeLoanForEmi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 dark:bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Log EMI for {activeLoanForEmi.loanName}
              </h3>
              <button
                onClick={() => setActiveLoanForEmi(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleLogEmiPayment} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Amount Paid (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={emiPaidAmount}
                    onChange={e => setEmiPaidAmount(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Payment Date
                  </label>
                  <ThemedDatePicker
                    value={emiDate}
                    onChange={setEmiDate}
                    buttonClassName="py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Payment Mode</label>
                  <ThemedSelect
                    value={emiPaymentMode}
                    onChange={v => setEmiPaymentMode(v as PaymentMode)}
                    options={[
                      { value: 'UPI', label: 'UPI / Autopay' },
                      { value: 'NetBanking', label: 'NetBanking' },
                      { value: 'Card', label: 'Debit Card' },
                      { value: 'Cash', label: 'Cash' },
                    ]}
                    buttonClassName="!text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Notes</label>
                  <input
                    type="text"
                    placeholder="Txn ID, Month"
                    value={emiNotes}
                    onChange={e => setEmiNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <ReceiptUploader
                receipts={emiProofReceipts}
                onChange={setEmiProofReceipts}
              />

              <div className="pt-3 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveLoanForEmi(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20"
                >
                  Save Payment Log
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
