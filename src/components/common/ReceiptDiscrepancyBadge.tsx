import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { ReceiptAttachment } from '../../types';

interface ReceiptDiscrepancyBadgeProps {
  receipts?: ReceiptAttachment[];
  expectedTotal?: number;
}

export const ReceiptDiscrepancyBadge: React.FC<ReceiptDiscrepancyBadgeProps> = ({
  receipts,
  expectedTotal,
}) => {
  if (!receipts || receipts.length === 0 || typeof expectedTotal !== 'number' || expectedTotal <= 0) {
    return null;
  }

  const allItems = receipts.flatMap(r => r.detectedItems || []);
  const hasAnyAmt = allItems.some(it => (parseFloat(it.amount || '') || 0) > 0);
  if (!hasAnyAmt) return null;

  const itemsSum = allItems.reduce((acc, it) => acc + (parseFloat(it.amount || '') || 0), 0);
  if (Math.abs(itemsSum - expectedTotal) < 0.01) return null;

  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-[10px] font-semibold text-amber-600 dark:text-amber-300"
      title={`Sum of items across ${receipts.length} receipt(s) is ₹${itemsSum.toFixed(0)}, expected ₹${expectedTotal.toFixed(0)}`}
    >
      <AlertTriangle className="w-3 h-3 shrink-0" />
      Items ₹{itemsSum.toFixed(0)} ≠ ₹{expectedTotal.toFixed(0)}
    </span>
  );
};
