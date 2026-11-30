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
    const rawText = ret.data.text || '';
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
 * Extracts possible currency amounts from OCR text
 * Handles ₹, Rs, Rs., INR, and plain numeric patterns like 1,250.00 or 499.50
 */
export function extractAmountsFromText(text: string): number[] {
  const amounts: number[] = [];
  
  // Patterns like ₹ 1,250.00, Rs. 450, INR 999.00, Total: 1200
  const patterns = [
    /(?:₹|Rs\.?|INR|Total|Amt|Amount|Due)\s*[:=]?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/gi,
    /\b([0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2})\b/g, // Plain decimal numbers like 149.00
    /\b([0-9]{2,6})\b/g // Plain integers between 10 and 999999
  ];

  for (const regex of patterns) {
    let match;
    while ((match = regex.exec(text)) !== null) {
      const cleanNum = match[1].replace(/,/g, '');
      const parsed = parseFloat(cleanNum);
      if (!isNaN(parsed) && parsed > 0 && parsed < 10000000 && !amounts.includes(parsed)) {
        amounts.push(parsed);
      }
    }
  }

  // Sort descending so highest amount (often total) comes first
  return amounts.sort((a, b) => b - a).slice(0, 5);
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
