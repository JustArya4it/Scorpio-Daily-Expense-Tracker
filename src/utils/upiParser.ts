import type { BillType, ExpenseCategory, HealthSubCategory, PaymentMode } from '../types';
import { extractAmountsFromText, extractDatesFromText, normalizeOcrCurrencyText } from './ocr';

export type ShareDestination = 'expenses' | 'health' | 'bills';

export interface ShareDestinationGuess {
  destination: ShareDestination;
  healthSubCategory?: HealthSubCategory;
  billType?: BillType;
  reason: string;
}

export interface ParsedUpiUri {
  payeeAddress: string;
  payeeName?: string;
  amount?: number;
  note?: string;
  currency?: string;
  rawUri: string;
}

export interface ParsedBankOrUpiDetails {
  amount?: number;
  date?: string;
  payee?: string;
  upiRef?: string;
  paymentMode: PaymentMode;
  suggestedCategory?: ExpenseCategory;
  notes: string;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12'
};

/**
 * Parses a standard NPCI `upi://pay?...` URI (from a scanned/pasted QR code or link).
 */
export function parseUpiUri(input: string): ParsedUpiUri | null {
  const trimmed = (input || '').trim();
  const upiMatch = trimmed.match(/upi:\/\/pay\?[^\s]+/i);
  const candidate = upiMatch ? upiMatch[0] : trimmed;

  if (!/^upi:\/\/pay\b/i.test(candidate)) {
    return null;
  }

  try {
    const normalized = candidate.replace(/^upi:\/\/pay/i, 'https://upi.local/pay');
    const url = new URL(normalized);
    const pa = (url.searchParams.get('pa') || '').trim();
    if (!pa || !pa.includes('@')) {
      return null;
    }

    const pn = (url.searchParams.get('pn') || '').trim() || undefined;
    const tn = (url.searchParams.get('tn') || '').trim() || undefined;
    const cu = (url.searchParams.get('cu') || 'INR').trim();
    const amStr = (url.searchParams.get('am') || '').trim();
    const parsedAmt = amStr ? parseFloat(amStr) : NaN;

    return {
      payeeAddress: pa,
      payeeName: pn,
      amount: !isNaN(parsedAmt) && parsedAmt > 0 ? parsedAmt : undefined,
      note: tn,
      currency: cu,
      rawUri: candidate
    };
  } catch {
    return null;
  }
}

export function buildUpiUri(params: {
  payeeAddress: string;
  payeeName?: string;
  amount: number;
  note?: string;
  txnRef?: string;
}): string {
  const search = new URLSearchParams();
  search.set('pa', params.payeeAddress.trim());
  if (params.payeeName?.trim()) {
    search.set('pn', params.payeeName.trim());
  }
  search.set('am', params.amount.toFixed(2));
  search.set('cu', 'INR');
  if (params.note?.trim()) {
    search.set('tn', params.note.trim().slice(0, 80));
  }
  const ref = params.txnRef?.trim() || `SCORPIO${Date.now()}`;
  search.set('tr', ref);
  return `upi://pay?${search.toString()}`;
}

export function extractIndianBankDate(text: string): string | undefined {
  // Prioritize DD-MMM-YY or DD-MMM-YYYY (e.g. 03-Dec-26 or 03 Dec 2026 used in ICICI SMS)
  const namedMonthMatch = text.match(
    /\b(0?[1-9]|[12][0-9]|3[01])[-\s/](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-\s/,]+((?:19|20)?\d\d)\b/i
  );
  if (namedMonthMatch) {
    const day = namedMonthMatch[1].padStart(2, '0');
    const month = MONTH_MAP[namedMonthMatch[2].slice(0, 3).toLowerCase()];
    const rawYear = namedMonthMatch[3];
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    if (month) {
      return `${year}-${month}-${day}`;
    }
  }

  // Fallback to shared YYYY-MM-DD / DD-MM-YYYY detector
  const sharedDates = extractDatesFromText(text);
  if (sharedDates.length > 0) return sharedDates[0];

  // Short DD/MM/YY
  const shortSlash = text.match(/\b(0?[1-9]|[12][0-9]|3[01])[\/\-](0?[1-9]|1[012])[\/\-](\d{2})\b/);
  if (shortSlash) {
    return `20${shortSlash[3]}-${shortSlash[2].padStart(2, '0')}-${shortSlash[1].padStart(2, '0')}`;
  }

  return undefined;
}

export function extractPrimaryPaidAmount(text: string): number | undefined {
  // Strip trailing balance clause so "Avl Bal Rs 25,000" never overrides the debited amount
  const normalized = normalizeOcrCurrencyText(text);
  const cleanedForDebit = normalized.replace(
    /(?:Avl\.?\s*Bal(?:ance)?|Available\s*Bal(?:ance)?|Bal(?:ance)?\s*is)[^.;\n]*/gi,
    ''
  );

  const debitPatterns = [
    /(?:debited\s+(?:for|with|by)|paid\s+(?:to|of)?|sent|spent|payment\s+of|txn\s+of)\s*(?:INR|Rs\.?|₹)?\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i,
    /(?:INR|Rs\.?|₹)\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)\s*(?:debited|paid|sent|spent|transferred)/i
  ];

  for (const regex of debitPatterns) {
    const match = cleanedForDebit.match(regex);
    if (match?.[1]) {
      const val = parseFloat(match[1].replace(/,/g, ''));
      if (!isNaN(val) && val > 0 && val < 10000000) {
        return val;
      }
    }
  }

  const fallback = extractAmountsFromText(cleanedForDebit);
  return fallback.length > 0 ? fallback[0] : undefined;
}

export function guessExpenseCategory(text: string): ExpenseCategory | undefined {
  const lower = text.toLowerCase();
  if (/(zomato|swiggy|restaurant|cafe|coffee|tea|bakery|hotel|food|dining|eat|dominos|pizza|kfc|mcdonald)/.test(lower)) {
    return 'Food & Dining';
  }
  if (/(pharmacy|chemist|medplus|apollo|1mg|pharmeasy|hospital|clinic|doctor|lab|diagnostic|medical|health)/.test(lower)) {
    return 'Health & Medical';
  }
  if (/(uber|ola|rapido|metro|irctc|fuel|petrol|diesel|hpcl|bpcl|ioc|indian oil|shell|fastag|toll|parking|airline|indigo)/.test(lower)) {
    return 'Travel & Fuel';
  }
  if (/(blinkit|zepto|instamart|bigbasket|dmart|d-mart|reliance smart|more|supermarket|kirana|grocery|groceries|vegetable|milk|dairy)/.test(lower)) {
    return 'Groceries';
  }
  if (/(bescom|msedcl|tata power|electricity|airtel|jio|vi |vodafone|bsnl|broadband|wifi|gas|indane|bharatgas|water|recharge|bill)/.test(lower)) {
    return 'Utilities';
  }
  if (/(amazon|flipkart|myntra|ajio|nykaa|meesho|mall|decathlon|shopping|store|mart)/.test(lower)) {
    return 'Shopping';
  }
  if (/(bookmyshow|pvr|inox|netflix|spotify|prime|hotstar|movie|cinema|game)/.test(lower)) {
    return 'Entertainment';
  }
  if (/(school|college|tuition|udemy|coursera|books|stationery|exam|fee)/.test(lower)) {
    return 'Education';
  }
  if (/(salon|haircut|spa|parlour|parlor|grooming|gym|fitness)/.test(lower)) {
    return 'Personal Care';
  }
  if (/(lend|lent|udhar|borrow|borrowed|loan\s+to)/.test(lower)) {
    return 'Lend Money';
  }
  if (/(send\s+money|sent\s+money|money\s+transfer|transferred\s+to|remittance)/.test(lower)) {
    return 'Send Money';
  }
  return undefined;
}

/**
 * Parses ICICI Bank SMS alerts, UPI payment screenshots (OCR text), or UPI receipts
 * into structured expense fields.
 */
export function parseBankOrUpiText(rawText: string): ParsedBankOrUpiDetails {
  const text = normalizeOcrCurrencyText((rawText || '').trim());

  // Check if the pasted/shared text itself is a UPI QR URI
  const parsedUri = parseUpiUri(text);
  if (parsedUri) {
    const payeeDisplay = parsedUri.payeeName || parsedUri.payeeAddress;
    return {
      amount: parsedUri.amount,
      payee: payeeDisplay,
      paymentMode: 'UPI',
      suggestedCategory: guessExpenseCategory(`${payeeDisplay} ${parsedUri.note || ''}`),
      notes: parsedUri.note
        ? `Paid to ${payeeDisplay} - ${parsedUri.note}`
        : `Paid via UPI (${payeeDisplay})`
    };
  }

  const amount = extractPrimaryPaidAmount(text);
  const date = extractIndianBankDate(text);

  // Extract UPI Ref / RRN / UTR / Transaction ID
  let upiRef: string | undefined;
  const refPatterns = [
    /(?:UPI\s*[:#-]?\s*Ref(?:\s*No\.?)?|UPI\s*[:#-]|UTR\s*(?:No\.?)?[:#-\s]|RRN\s*[:#-\s]|UPI\s*Transaction\s*ID[:\s#-]*|Ref(?:erence)?\s*(?:No|Id)?[:.\s#-]*)\s*([A-Za-z0-9]{8,24})/i,
    /\bUPI[:/](\d{10,16})\b/i
  ];
  for (const regex of refPatterns) {
    const m = text.match(regex);
    if (m?.[1]) {
      upiRef = m[1].trim();
      break;
    }
  }

  // Extract Payee / Merchant name (ICICI SMS format: "; VERMA STORE credited." or "Paid to ..." / "To ...")
  let payee: string | undefined;
  const payeePatterns = [
    /;\s*([A-Za-z0-9 &._'-]{2,45}?)\s+(?:credited|cr)\b/i,
    /(?:paid\s+to|transferred\s+to|sent\s+to|to\s*:)\s*([A-Za-z0-9 &._'@-]{2,45}?)(?:\s*(?:on|via|upi|ref|utr|from|₹|rs|inr|\n|$))/i,
    /\b([a-zA-Z0-9._-]+@[a-zA-Z0-9]+)\b/
  ];
  for (const regex of payeePatterns) {
    const m = text.match(regex);
    if (m?.[1]) {
      const cleaned = m[1].replace(/\s+/g, ' ').trim();
      if (cleaned && !/^(upi|icici|bank|acct|account|rs|inr)$/i.test(cleaned)) {
        payee = cleaned;
        break;
      }
    }
  }

  // Detect Payment Mode
  let paymentMode: PaymentMode = 'UPI';
  if (/\b(?:credit card|debit card|visa|mastercard|rupay|pos|atm)\b/i.test(text) && !/\bupi\b/i.test(text)) {
    paymentMode = 'Card';
  } else if (/\b(?:neft|rtgs|imps|netbanking|net banking)\b/i.test(text) && !/\bupi\b/i.test(text)) {
    paymentMode = 'NetBanking';
  }

  const suggestedCategory = guessExpenseCategory(`${payee || ''} ${text}`);

  const noteParts: string[] = [];
  if (payee) noteParts.push(`Paid to ${payee}`);
  if (upiRef) noteParts.push(`UPI Ref: ${upiRef}`);
  const notes = noteParts.length > 0 ? noteParts.join(' • ') : 'Paid via ICICI / UPI';

  return {
    amount,
    date,
    payee,
    upiRef,
    paymentMode,
    suggestedCategory,
    notes
  };
}

export function guessShareDestination(text: string): ShareDestinationGuess {
  const lower = (text || '').toLowerCase();

  // Check Health & Medical keywords first
  if (/(pharmacy|chemist|medplus|apollo|1mg|pharmeasy|netmeds|hospital|clinic|doctor|dr\.?\s|lab|diagnostic|pathology|thyrocare|lal\s*path|medical|dental|health)/.test(lower)) {
    let healthSubCategory: HealthSubCategory = 'Other';
    if (/(pharmacy|chemist|medplus|apollo|1mg|pharmeasy|netmeds|medicine|tablet)/.test(lower)) {
      healthSubCategory = 'Pharmacy & Medicines';
    } else if (/(lab|diagnostic|pathology|thyrocare|lal\s*path|blood\s*test|x-ray|scan|mri)/.test(lower)) {
      healthSubCategory = 'Lab Tests';
    } else if (/(hospital|admission|ward|surgery|icu)/.test(lower)) {
      healthSubCategory = 'Hospitalization';
    } else if (/(doctor|dr\.?\s|clinic|consult|opd|dental)/.test(lower)) {
      healthSubCategory = 'Doctor Consultation';
    }
    return {
      destination: 'health',
      healthSubCategory,
      reason: 'Matched medical / pharmacy keywords'
    };
  }

  // Check Bills & Credit Cards / Utilities keywords
  if (/(credit\s*card|card\s*bill|hdfc\s*card|icici\s*card|sbi\s*card|axis\s*card|amex|electricity|bescom|msedcl|tata\s*power|adani\s*power|power\s*bill|water\s*bill|mahanagar\s*gas|indane|bharatgas|hp\s*gas|piped\s*gas|broadband|act\s*fibernet|airtel|jio|vi\s|vodafone|bsnl|wifi|dth|tata\s*play|fastag|insurance|lic|policy|house\s*rent|rent\b|maintenance|billdesk|bbps|bharat\s*bill)/.test(lower)) {
    let billType: BillType = 'Other';
    if (/(credit\s*card|card\s*bill|amex|hdfc\s*card|icici\s*card|sbi\s*card|axis\s*card)/.test(lower)) {
      billType = 'Credit Card';
    } else if (/(electricity|bescom|msedcl|tata\s*power|adani\s*power|power\s*bill)/.test(lower)) {
      billType = 'Electricity';
    } else if (/(water\s*bill|jal\s*board)/.test(lower)) {
      billType = 'Water';
    } else if (/(gas|indane|bharatgas|mahanagar)/.test(lower)) {
      billType = 'Gas';
    } else if (/(broadband|fibernet|wifi|internet)/.test(lower)) {
      billType = 'Internet/Broadband';
    } else if (/(airtel|jio|vodafone|bsnl|mobile|recharge)/.test(lower)) {
      billType = 'Mobile';
    } else if (/(insurance|lic|policy)/.test(lower)) {
      billType = 'Insurance';
    } else if (/\brent\b/.test(lower)) {
      billType = 'Rent';
    }
    return {
      destination: 'bills',
      billType,
      reason: `Matched ${billType} / bill payment keywords`
    };
  }

  return {
    destination: 'expenses',
    reason: 'General UPI / retail payment'
  };
}

export function isQrDetectorSupported(): boolean {
  return typeof window !== 'undefined' && 'BarcodeDetector' in window;
}

/**
 * Decodes a UPI QR code from an image File or HTMLVideoElement using Chromium's built-in BarcodeDetector.
 */
export async function detectQrCodeText(
  source: ImageBitmapSource
): Promise<string | null> {
  if (!isQrDetectorSupported()) return null;
  try {
    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
    const codes = await detector.detect(source);
    if (Array.isArray(codes) && codes.length > 0 && codes[0]?.rawValue) {
      return String(codes[0].rawValue).trim();
    }
    return null;
  } catch {
    return null;
  }
}

const PAYMENT_RECEIPT_KEYWORDS =
  /\b(icici|hdfc|sbi|axis|kotak|yes\s*bank|idfc|indusind|upi|utr|rrn|txn|transaction|paid\s*to|payment\s*(successful|done|completed|received)|debited|credited|gpay|google\s*pay|phonepe|paytm|bhim|amazon\s*pay|neft|imps|rtgs|invoice|receipt|bill\s*(no|number|date|amount)|tax\s*invoice|subtotal|sub\s*total|cgst|sgst|igst|gstin|grand\s*total|total\s*amount|amount\s*paid|order\s*(id|no|total)|ref\s*no|reference\s*id)\b/i;

export function isPaymentReceiptText(rawText: string): boolean {
  const normalized = (rawText || '').trim();
  if (!normalized) return false;
  return PAYMENT_RECEIPT_KEYWORDS.test(normalized);
}
