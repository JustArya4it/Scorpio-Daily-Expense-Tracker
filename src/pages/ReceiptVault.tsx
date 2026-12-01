import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  FolderArchive,
  Search,
  Sparkles,
  Download,
  Copy,
  Check,
  Tag,
  Calendar,
  FileText,
  Filter
} from 'lucide-react';
import { useDatabase } from '../context/DatabaseContext';
import type { ReceiptAttachment } from '../types';
import { formatDate } from '../utils/formatters';
import { ReceiptViewerModal } from '../components/common/ReceiptViewerModal';
import { OCRModal } from '../components/common/OCRModal';
import { PeriodFilter } from '../components/common/PeriodFilter';
import { createInitialPeriod, isDateInPeriod, type PeriodFilterState } from '../utils/period';

interface AggregatedReceipt {
  receipt: ReceiptAttachment;
  sourceType: 'Expense' | 'Bill' | 'Loan' | 'Deposit';
  parentTitle: string;
  parentDate: string;
}

export const ReceiptVault: React.FC = () => {
  const { db } = useDatabase();

  const expenses = useLiveQuery(() => db.expenses.toArray(), [db]);
  const bills = useLiveQuery(() => db.bills.toArray(), [db]);
  const loans = useLiveQuery(() => db.loans.toArray(), [db]);
  const deposits = useLiveQuery(() => db.deposits.toArray(), [db]);

  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'Expense' | 'Bill' | 'Loan' | 'Deposit'>('ALL');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilterState>(() => createInitialPeriod('ALL'));
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptAttachment | null>(null);
  const [ocrModalReceipt, setOcrModalReceipt] = useState<ReceiptAttachment | null>(null);

  // Aggregate all receipts into one collection
  const allVaultReceipts = useMemo<AggregatedReceipt[]>(() => {
    const list: AggregatedReceipt[] = [];

    // Expenses
    if (expenses) {
      for (const exp of expenses) {
        if (exp.receipts && exp.receipts.length > 0) {
          for (const r of exp.receipts) {
            list.push({
              receipt: r,
              sourceType: 'Expense',
              parentTitle: `${exp.category} (${exp.notes || 'Expense'})`,
              parentDate: exp.date
            });
          }
        }
      }
    }

    // Bills
    if (bills) {
      for (const bill of bills) {
        if (bill.receipts && bill.receipts.length > 0) {
          for (const r of bill.receipts) {
            list.push({
              receipt: r,
              sourceType: 'Bill',
              parentTitle: `${bill.billerName} (${bill.billType})`,
              parentDate: bill.dueDate
            });
          }
        }
      }
    }

    // Loans
    if (loans) {
      for (const loan of loans) {
        if (loan.emiLogs) {
          for (const log of loan.emiLogs) {
            if (log.proofReceipts) {
              for (const r of log.proofReceipts) {
                list.push({
                  receipt: r,
                  sourceType: 'Loan',
                  parentTitle: `${loan.loanName} EMI`,
                  parentDate: log.date
                });
              }
            }
          }
        }
      }
    }

    // Deposits
    if (deposits) {
      for (const dep of deposits) {
        if (dep.certificates && dep.certificates.length > 0) {
          for (const r of dep.certificates) {
            list.push({
              receipt: r,
              sourceType: 'Deposit',
              parentTitle: `${dep.bankName} ${dep.type} Certificate`,
              parentDate: dep.startDate
            });
          }
        }
      }
    }

    return list.sort((a, b) => b.receipt.uploadedAt.localeCompare(a.receipt.uploadedAt));
  }, [expenses, bills, loans, deposits]);

  // Filtered by period, search & source
  const filteredReceipts = useMemo(() => {
    return allVaultReceipts.filter(item => {
      if (!isDateInPeriod(item.parentDate, periodFilter)) {
        return false;
      }
      if (sourceFilter !== 'ALL' && item.sourceType !== sourceFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = item.receipt.name.toLowerCase().includes(q);
        const matchesTitle = item.parentTitle.toLowerCase().includes(q);
        const matchesOcr = (item.receipt.ocrText || '').toLowerCase().includes(q);
        return matchesName || matchesTitle || matchesOcr;
      }
      return true;
    });
  }, [allVaultReceipts, periodFilter, sourceFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <FolderArchive className="w-6 h-6 text-emerald-500" />
          <h2 className="text-2xl font-black text-slate-900 dark:text-white">Receipt Vault & OCR Search</h2>
        </div>
        <p className="text-xs text-slate-500">
          Search across all attached receipts, bills, EMI proofs and deposit certificates using printed OCR words
        </p>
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
            placeholder="Search by printed words (e.g. Apollo Pharmacy, Uber, GSTIN, Total)..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <select
          value={sourceFilter}
          onChange={e => setSourceFilter(e.target.value as any)}
          className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none"
        >
          <option value="ALL">All Sources ({allVaultReceipts.length})</option>
          <option value="Expense">Expenses</option>
          <option value="Bill">Bills & Cards</option>
          <option value="Loan">Loans & EMIs</option>
          <option value="Deposit">Deposit Certificates</option>
        </select>
      </div>

      {/* Grid of Receipts */}
      {filteredReceipts.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <FolderArchive className="w-12 h-12 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Receipts Found</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Attach receipts to any expense, bill, loan payment, or deposit certificate to index them here with offline OCR.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredReceipts.map((item, idx) => {
            const { receipt, sourceType, parentTitle, parentDate } = item;
            return (
              <div
                key={receipt.id || idx}
                className="group relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm hover:border-emerald-300 dark:hover:border-emerald-700 transition flex flex-col justify-between"
              >
                <div
                  onClick={() => setSelectedReceipt(receipt)}
                  className="relative aspect-square overflow-hidden bg-slate-100 dark:bg-slate-950 cursor-pointer flex items-center justify-center"
                >
                  <img
                    src={receipt.dataUrl}
                    alt={receipt.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-white text-[10px] font-semibold">
                    {sourceType}
                  </span>

                  {receipt.ocrText && (
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-emerald-600/80 backdrop-blur-md text-white text-[10px] font-semibold flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> OCR Indexed
                    </span>
                  )}
                </div>

                <div className="p-3 space-y-1.5">
                  <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                    {parentTitle}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {formatDate(parentDate)}
                  </p>

                  {receipt.ocrText ? (
                    <p className="text-[11px] text-slate-500 font-mono line-clamp-2 bg-slate-50 dark:bg-slate-800/50 p-1.5 rounded-md">
                      {receipt.ocrText}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setOcrModalReceipt(receipt)}
                      className="w-full py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold hover:bg-emerald-100 transition flex items-center justify-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" /> Extract OCR Text
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Viewer Modal */}
      {selectedReceipt && (
        <ReceiptViewerModal
          receipt={selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
        />
      )}

      {/* OCR Modal */}
      {ocrModalReceipt && (
        <OCRModal
          isOpen={!!ocrModalReceipt}
          onClose={() => setOcrModalReceipt(null)}
          imageSource={ocrModalReceipt.dataUrl}
          initialText={ocrModalReceipt.ocrText}
        />
      )}
    </div>
  );
};
