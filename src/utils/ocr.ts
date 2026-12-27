import { createWorker } from 'tesseract.js';

export interface OCRResult {
  rawText: string;
  detectedAmounts: number[];
  detectedDates: string[];
}

/**
 * Runs OCR on an image (File or Base64 data URL)
 * Uses offline Tesseract.js worker.
 */
export async function performOCR(imageSource: File | string, onProgress?: (progress: number) => void): Promise<OCRResult> {
  const worker = await createWorker('eng', 1, {
    logger: m => {
      if (m.status === 'recognizing text' && onProgress && typeof m.progress === 'number') {
        onProgress(Math.round(m.progress * 100));
      }
    }
  });

  try {
    const ret = await worker.recognize(imageSource);
    const rawText = cleanOcrLines(normalizeOcrCurrencyText(ret.data.text || ''));
    await worker.terminate();

    const detectedAmounts = extractAmountsFromText(rawText);
    const detectedDates = extractDatesFromText(rawText);

    return {
      rawText,
      detectedAmounts,
      detectedDates
    };
  } catch (error) {
    await worker.terminate();
    throw error;
  }
}

/**
 * Normalizes common Tesseract OCR misreads of the Indian Rupee symbol (₹ -> z, Z, ¥, £, €)
 * when standalone immediately before digits (e.g., "z 50" or "z50" -> "₹ 50").
 */
export function normalizeOcrCurrencyText(text: string): string {
  if (!text) return '';
  return text
    .replace(/(^|[\s(:=\-])(?:[zZ¥£€])\s*(?=[0-9])/g, '$1₹ ')
    .replace(/(^|[\s(:=\-])2\s+(?=[0-9])/g, '$1₹ ');
}

/**
 * Filters out gibberish/noise lines from OCR output while preserving meaningful lines and line breaks.
 */
export function cleanOcrLines(text: string): string {
  if (!text) return '';
  return text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => {
      if (!line) return false;
      const alnum = (line.match(/[a-zA-Z0-9]/g) || []).length;
      if (alnum < 3 || alnum / line.length < 0.55) return false;
      const tokens = line.split(/\s+/).filter(Boolean);
      const longTokens = tokens.filter(t => (t.match(/[a-zA-Z0-9]/g) || []).length >= 3);
      // Drop lines composed almost entirely of 1-2 character noise fragments
      return longTokens.length >= 1 && longTokens.length / tokens.length >= 0.35;
    })
    .join('\n');
}

/**
 * Extracts possible currency amounts from OCR text.
 * Prioritizes currency-labeled amounts (₹, Rs, INR, Total, Paid) ahead of bare numbers.
 */
export function extractAmountsFromText(text: string): number[] {
  const normalized = normalizeOcrCurrencyText(text);
  const currencyAmounts: number[] = [];
  const otherAmounts: number[] = [];

  const pushUnique = (list: number[], val: number) => {
    if (!isNaN(val) && val > 0 && val < 10000000 && !currencyAmounts.includes(val) && !otherAmounts.includes(val)) {
      list.push(val);
    }
  };

  // Tier 1: Currency/label prefixed amounts (supports Indian comma grouping 1,25,000.50 & single-digit ₹5)
  const currencyPattern =
    /(?:₹|Rs\.?|INR|Total|Amt|Amount|Paid|Due)\s*[:=]?\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/gi;
  let match;
  while ((match = currencyPattern.exec(normalized)) !== null) {
    const parsed = parseFloat(match[1].replace(/,/g, ''));
    pushUnique(currencyAmounts, parsed);
  }

  // Tier 2: Plain decimals (149.00) and plain integers (10..999999)
  const fallbackPatterns = [
    /\b([0-9]{1,3}(?:,[0-9]{2,3})*\.[0-9]{2})\b/g,
    /\b([0-9]{2,6})\b/g
  ];
  for (const regex of fallbackPatterns) {
    while ((match = regex.exec(normalized)) !== null) {
      const parsed = parseFloat(match[1].replace(/,/g, ''));
      pushUnique(otherAmounts, parsed);
    }
  }

  currencyAmounts.sort((a, b) => b - a);
  otherAmounts.sort((a, b) => b - a);

  return [...currencyAmounts, ...otherAmounts].slice(0, 5);
}

/**
 * Extracts potential dates from OCR text
 * Formats: DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, DD MMM YYYY
 */
export function extractDatesFromText(text: string): string[] {
  const dates: string[] = [];

  // DD/MM/YYYY or DD-MM-YYYY
  const ddmmyyyy = /\b(0?[1-9]|[12][0-9]|3[01])[\/\-.](0?[1-9]|1[012])[\/\-.]((?:19|20)\d\d)\b/g;
  let match;
  while ((match = ddmmyyyy.exec(text)) !== null) {
    const day = match[1].padStart(2, '0');
    const month = match[2].padStart(2, '0');
    const year = match[3];
    const iso = `${year}-${month}-${day}`;
    if (!dates.includes(iso)) dates.push(iso);
  }

  // YYYY-MM-DD
  const yyyymmdd = /\b((?:19|20)\d\d)[\/\-.](0?[1-9]|1[012])[\/\-.](0?[1-9]|[12][0-9]|3[01])\b/g;
  while ((match = yyyymmdd.exec(text)) !== null) {
    const year = match[1];
    const month = match[2].padStart(2, '0');
    const day = match[3].padStart(2, '0');
    const iso = `${year}-${month}-${day}`;
    if (!dates.includes(iso)) dates.push(iso);
  }

  return dates.slice(0, 3);
}
