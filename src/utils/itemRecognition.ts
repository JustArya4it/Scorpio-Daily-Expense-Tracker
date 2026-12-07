import type { ReceiptItemTag } from '../types';

const IGNORE_PATTERNS = [
  /^(total|subtotal|sub total|tax|gst|cgst|sgst|discount|cash|upi|card|change|balance|date|time|invoice|bill|receipt|thank|welcome|qty|rate|amount|mrp)/i,
  /^[\d\s.,:/-]+$/,
  /^₹?\s*\d+(\.\d{1,2})?$/
];

export function extractItemTagsFromText(rawText: string): ReceiptItemTag[] {
  if (!rawText.trim()) return [];
  const lines = rawText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length >= 3 && l.length <= 45);

  const seen = new Set<string>();
  const items: ReceiptItemTag[] = [];

  for (const line of lines) {
    // Strip trailing prices/numbers like "Tomato 40.00" -> "Tomato"
    const cleaned = line
      .replace(/₹?\s*\d+(?:[.,]\d{1,2})?\s*$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (cleaned.length < 3) continue;
    if (IGNORE_PATTERNS.some(rx => rx.test(cleaned))) continue;

    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    items.push({
      id: `item-${Date.now()}-${items.length}`,
      label: cleaned
    });

    if (items.length >= 12) break;
  }

  return items;
}

export function formatItemTagsForNotes(items: ReceiptItemTag[]): string {
  if (!items.length) return '';
  const formatted = items
    .map(i => (i.quantity ? `${i.quantity} ${i.label}` : i.label))
    .join(', ');
  return `[Items: ${formatted}]`;
}
