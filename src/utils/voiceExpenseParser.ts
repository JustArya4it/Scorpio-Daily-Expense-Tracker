import { getTodayDateString } from './formatters';

export interface ParsedVoiceEntry {
  group?: 'expenses' | 'bills' | 'health';
  amount?: string;
  date: string;
  hasExplicitDate?: boolean;
  category?: string;
  paymentMode?: string;
  paidTo?: string;
  notes?: string;
  tag?: string;
  itemName?: string;
  qty?: number;
  unit?: string;
  unitPrice?: number;
}

const CATEGORY_KEYWORDS: Array<{ group: 'expenses' | 'bills' | 'health'; category: string; keywords: string[] }> = [
  // Health
  { group: 'health', category: 'Doctor Consultation', keywords: ['doctor', 'clinic', 'consultation', 'checkup', 'check-up'] },
  { group: 'health', category: 'Lab Tests', keywords: ['lab', 'blood test', 'scan', 'xray', 'x-ray', 'mri', 'test'] },
  { group: 'health', category: 'Hospitalization', keywords: ['hospital', 'surgery', 'admission'] },
  { group: 'health', category: 'Medicines', keywords: ['medicine', 'medicines', 'pharmacy', 'tablet', 'tablets', 'apollo', 'medplus', 'drug'] },
  // Bills
  { group: 'bills', category: 'Electricity', keywords: ['electricity', 'power', 'bescom', 'light bill'] },
  { group: 'bills', category: 'Credit Card', keywords: ['credit card bill', 'card bill', 'credit card payment'] },
  { group: 'bills', category: 'Mobile', keywords: ['recharge', 'mobile bill', 'phone bill', 'postpaid'] },
  { group: 'bills', category: 'Broadband', keywords: ['broadband', 'wifi', 'wi-fi', 'internet', 'fiber', 'jiofiber', 'airtel'] },
  { group: 'bills', category: 'Rent', keywords: ['rent', 'house rent'] },
  { group: 'bills', category: 'Gas', keywords: ['gas', 'lpg', 'cylinder'] },
  { group: 'bills', category: 'Water', keywords: ['water bill'] },
  // Expenses
  { group: 'expenses', category: 'Food & Dining', keywords: ['food', 'lunch', 'dinner', 'breakfast', 'coffee', 'tea', 'restaurant', 'cafe', 'swiggy', 'zomato', 'snack', 'snacks'] },
  { group: 'expenses', category: 'Groceries', keywords: ['grocery', 'groceries', 'vegetables', 'fruits', 'milk', 'blinkit', 'zepto', 'instamart', 'dmart', 'supermarket'] },
  { group: 'expenses', category: 'Transport', keywords: ['uber', 'ola', 'auto', 'cab', 'taxi', 'fuel', 'petrol', 'diesel', 'metro', 'bus', 'train', 'flight', 'parking', 'toll'] },
  { group: 'expenses', category: 'Shopping', keywords: ['shopping', 'amazon', 'flipkart', 'myntra', 'clothes', 'shoes', 'shirt'] },
  { group: 'expenses', category: 'Entertainment', keywords: ['movie', 'cinema', 'netflix', 'spotify', 'prime', 'game', 'concert'] },
  { group: 'expenses', category: 'Utilities', keywords: ['utility', 'utilities', 'maintenance'] }
];

const PAYMENT_MODES: Array<{ mode: string; keywords: string[] }> = [
  { mode: 'Credit Card', keywords: ['credit card', 'credit'] },
  { mode: 'Debit Card', keywords: ['debit card', 'debit'] },
  { mode: 'Net Banking', keywords: ['net banking', 'netbanking', 'neft', 'imps', 'rtgs', 'bank transfer'] },
  { mode: 'Cash', keywords: ['cash'] },
  { mode: 'UPI', keywords: ['upi', 'gpay', 'google pay', 'phonepe', 'paytm', 'bhim'] }
];

const MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5,
  jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
};

function toIsoDate(y: number, m: number, d: number): string {
  const dt = new Date(y, m, d);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function evalAddSub(raw: string): string {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!/^\d+(?:\.\d+)?(?:\s*[+-]\s*\d+(?:\.\d+)?)+$/.test(cleaned)) return raw;
  const tokens = cleaned.match(/\d+(?:\.\d+)?|[+-]/g);
  if (!tokens || tokens.length < 3) return raw;
  let total = parseFloat(tokens[0]);
  for (let i = 1; i < tokens.length; i += 2) {
    const val = parseFloat(tokens[i + 1]);
    total = tokens[i] === '+' ? total + val : total - val;
  }
  return Number.isFinite(total) && total >= 0 ? String(Math.round(total * 100) / 100) : raw;
}

export function parseVoiceExpense(rawInput: string): ParsedVoiceEntry {
  const text = rawInput.trim();
  const lower = text.toLowerCase();

  // Detect explicit date first so date digits aren't misread as amount
  let date = getTodayDateString();
  let hasExplicitDate = false;
  let cleanedForAmount = text;

  const now = new Date();
  const WORD_NUMS: Record<string, number> = {
    one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10
  };
  const relBackMatch = lower.match(/\b(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(day|week|month)s?\s+(?:ago|early|earlier|back|before)\b/);
  const relFwdMatch = lower.match(/\b(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(day|week|month)s?\s+(?:later|after|from\s+now)\b/);

  if (/\b(?:the\s+)?day\s+before\s+yesterday\b/.test(lower)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 2);
    date = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
    hasExplicitDate = true;
    cleanedForAmount = cleanedForAmount.replace(/\b(?:the\s+)?day\s+before\s+yesterday\b/i, ' ');
  } else if (/\b(?:the\s+)?day\s+after\s+tomorrow\b/.test(lower)) {
    const d = new Date(now);
    d.setDate(d.getDate() + 2);
    date = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
    hasExplicitDate = true;
    cleanedForAmount = cleanedForAmount.replace(/\b(?:the\s+)?day\s+after\s+tomorrow\b/i, ' ');
  } else if (/\b(?:the\s+)?day\s+before\s+tomorrow\b/.test(lower)) {
    date = getTodayDateString();
    hasExplicitDate = true;
    cleanedForAmount = cleanedForAmount.replace(/\b(?:the\s+)?day\s+before\s+tomorrow\b/i, ' ');
  } else if (relBackMatch) {
    const nRaw = relBackMatch[1];
    const n = nRaw === 'a' || nRaw === 'an' ? 1 : (WORD_NUMS[nRaw] ?? Number(nRaw));
    const unit = relBackMatch[2];
    const d = new Date(now);
    if (unit === 'week') d.setDate(d.getDate() - n * 7);
    else if (unit === 'month') d.setMonth(d.getMonth() - n);
    else d.setDate(d.getDate() - n);
    date = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
    hasExplicitDate = true;
    cleanedForAmount = cleanedForAmount.replace(relBackMatch[0], ' ');
  } else if (relFwdMatch) {
    const nRaw = relFwdMatch[1];
    const n = nRaw === 'a' || nRaw === 'an' ? 1 : (WORD_NUMS[nRaw] ?? Number(nRaw));
    const unit = relFwdMatch[2];
    const d = new Date(now);
    if (unit === 'week') d.setDate(d.getDate() + n * 7);
    else if (unit === 'month') d.setMonth(d.getMonth() + n);
    else d.setDate(d.getDate() + n);
    date = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
    hasExplicitDate = true;
    cleanedForAmount = cleanedForAmount.replace(relFwdMatch[0], ' ');
  } else if (/\byesterday\b/.test(lower)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    date = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
    hasExplicitDate = true;
    cleanedForAmount = cleanedForAmount.replace(/\byesterday\b/i, ' ');
  } else if (/\btomorrow\b/.test(lower)) {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    date = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
    hasExplicitDate = true;
    cleanedForAmount = cleanedForAmount.replace(/\btomorrow\b/i, ' ');
  } else if (/\btoday\b/.test(lower)) {
    date = getTodayDateString();
    hasExplicitDate = true;
    cleanedForAmount = cleanedForAmount.replace(/\btoday\b/i, ' ');
  } else {
    const isoMatch = text.match(/\b(20\d{2})[-/.\s](\d{1,2})[-/.\s](\d{1,2})\b/);
    const dmyMatch = text.match(/\b(\d{1,2})[-/.\s](\d{1,2})[-/.\s](20\d{2})\b/);
    const dayMonthMatch = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:,?\s+(20\d{2}))?\b/i);
    const monthDayMatch = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/i);

    if (isoMatch) {
      date = toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
      hasExplicitDate = true;
      cleanedForAmount = cleanedForAmount.replace(isoMatch[0], ' ');
    } else if (dmyMatch) {
      date = toIsoDate(Number(dmyMatch[3]), Number(dmyMatch[2]) - 1, Number(dmyMatch[1]));
      hasExplicitDate = true;
      cleanedForAmount = cleanedForAmount.replace(dmyMatch[0], ' ');
    } else if (dayMonthMatch) {
      const m = MONTHS[dayMonthMatch[2].toLowerCase()];
      const y = dayMonthMatch[3] ? Number(dayMonthMatch[3]) : now.getFullYear();
      date = toIsoDate(y, m, Number(dayMonthMatch[1]));
      hasExplicitDate = true;
      cleanedForAmount = cleanedForAmount.replace(dayMonthMatch[0], ' ');
    } else if (monthDayMatch) {
      const m = MONTHS[monthDayMatch[1].toLowerCase()];
      const y = monthDayMatch[3] ? Number(monthDayMatch[3]) : now.getFullYear();
      date = toIsoDate(y, m, Number(monthDayMatch[2]));
      hasExplicitDate = true;
      cleanedForAmount = cleanedForAmount.replace(monthDayMatch[0], ' ');
    }
  }

  // Extract amount (supports qty x unit price, and commas like 1,000 or 1,25,000)
  // Avoid grabbing bare numbers from a "date ..." command
  let amount: string | undefined;
  const UNIT_RE = '(?:kilo\\s*grams?|milligrams?|milliliters?|millilitres?|kgs?|kilos?|mgs?|gms?|grams?|mls?|ltrs?|liters?|litres?|meters?|metres?|feet|foot|inches|inch|yards?|yd|ft|cm|mm|in|m|pcs?|pieces?|packs?|packets?|dozens?|crates?|units?|bottles?|kg|g|l)';
  const UNIT_CONV: Record<string, { group: 'weight' | 'volume' | 'length' | 'count'; toBase: number }> = {
    mg: { group: 'weight', toBase: 0.001 }, mgs: { group: 'weight', toBase: 0.001 }, milligram: { group: 'weight', toBase: 0.001 }, milligrams: { group: 'weight', toBase: 0.001 },
    g: { group: 'weight', toBase: 1 }, gm: { group: 'weight', toBase: 1 }, gms: { group: 'weight', toBase: 1 }, gram: { group: 'weight', toBase: 1 }, grams: { group: 'weight', toBase: 1 },
    kg: { group: 'weight', toBase: 1000 }, kgs: { group: 'weight', toBase: 1000 }, kilo: { group: 'weight', toBase: 1000 }, kilos: { group: 'weight', toBase: 1000 }, kilogram: { group: 'weight', toBase: 1000 }, kilograms: { group: 'weight', toBase: 1000 },
    ml: { group: 'volume', toBase: 1 }, mls: { group: 'volume', toBase: 1 }, milliliter: { group: 'volume', toBase: 1 }, milliliters: { group: 'volume', toBase: 1 }, millilitre: { group: 'volume', toBase: 1 }, millilitres: { group: 'volume', toBase: 1 },
    l: { group: 'volume', toBase: 1000 }, ltr: { group: 'volume', toBase: 1000 }, ltrs: { group: 'volume', toBase: 1000 }, liter: { group: 'volume', toBase: 1000 }, liters: { group: 'volume', toBase: 1000 }, litre: { group: 'volume', toBase: 1000 }, litres: { group: 'volume', toBase: 1000 },
    mm: { group: 'length', toBase: 0.001 }, cm: { group: 'length', toBase: 0.01 },
    in: { group: 'length', toBase: 0.0254 }, inch: { group: 'length', toBase: 0.0254 }, inches: { group: 'length', toBase: 0.0254 },
    ft: { group: 'length', toBase: 0.3048 }, foot: { group: 'length', toBase: 0.3048 }, feet: { group: 'length', toBase: 0.3048 },
    yd: { group: 'length', toBase: 0.9144 }, yard: { group: 'length', toBase: 0.9144 }, yards: { group: 'length', toBase: 0.9144 },
    m: { group: 'length', toBase: 1 }, meter: { group: 'length', toBase: 1 }, meters: { group: 'length', toBase: 1 }, metre: { group: 'length', toBase: 1 }, metres: { group: 'length', toBase: 1 },
    pc: { group: 'count', toBase: 1 }, pcs: { group: 'count', toBase: 1 }, piece: { group: 'count', toBase: 1 }, pieces: { group: 'count', toBase: 1 },
    dozen: { group: 'count', toBase: 12 }, dozens: { group: 'count', toBase: 12 }
  };
  const qtyMatch = cleanedForAmount.match(
    new RegExp(`\\b(\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\\s+${UNIT_RE}\\b`, 'i')
  );
  const unitPriceMatch =
    cleanedForAmount.match(
      new RegExp(`(?:p?rice|cost|rate)\\s+(?:of\\s+)?(?:one|1|a|per)\\s+${UNIT_RE}\\s+(?:is|was|=)\\s*(?:₹|rs\\.?|inr|rupees?)?\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)`, 'i')
    ) ||
    cleanedForAmount.match(
      /(?:p?rice|cost|rate)\s+(?:is|was|=)\s*(?:₹|rs\.?|inr|rupees?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i
    ) ||
    cleanedForAmount.match(
      new RegExp(`(?:₹|rs\\.?|inr|rupees?)?\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)\\s*(?:₹|rs\\.?|inr|rupees?)?\\s*(?:per|/|a)\\s+${UNIT_RE}\\b`, 'i')
    ) ||
    cleanedForAmount.match(
      /(?:₹|rs\.?|inr|rupees?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:₹|rs\.?|inr|rupees?)?\s*each\b/i
    ) ||
    cleanedForAmount.match(
      new RegExp(`\\b(?:\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\\s+${UNIT_RE}\\b[\\s\\w]{0,25}?\\b(?:at|@|for)\\s*(?:₹|rs\\.?|inr|rupees?)?\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)\\b`, 'i')
    );
  let itemName: string | undefined;
  let qty: number | undefined;
  let unit: string | undefined;
  let unitPrice: number | undefined;
  if (qtyMatch && unitPriceMatch) {
    const qtyRaw = qtyMatch[1].toLowerCase();
    const q = WORD_NUMS[qtyRaw] ?? parseFloat(qtyRaw);
    const p = parseFloat(unitPriceMatch[1].replace(/,/g, ''));
    if (q > 0 && p > 0) {
      const unitWordMatch = qtyMatch[0].match(new RegExp(UNIT_RE, 'i'));
      unit = unitWordMatch?.[0]?.toLowerCase().replace(/\s+/g, '');
      const priceUnitMatch = cleanedForAmount.match(new RegExp(`\\b(?:per|/|a)\\s+(${UNIT_RE})\\b`, 'i'));
      const priceUnit = priceUnitMatch?.[1]?.toLowerCase().replace(/\s+/g, '');
      const qConv = unit ? UNIT_CONV[unit] : undefined;
      const pConv = priceUnit ? UNIT_CONV[priceUnit] : undefined;
      const effectiveQty = qConv && pConv && qConv.group === pConv.group
        ? q * (qConv.toBase / pConv.toBase)
        : q;
      qty = Math.round(effectiveQty * 10000) / 10000;
      unitPrice = p;
      const total = Math.round(effectiveQty * p * 100) / 100;
      amount = String(total);
      const afterQty = cleanedForAmount.slice((qtyMatch.index ?? 0) + qtyMatch[0].length);
      const ofItem = afterQty.match(/^\s+(?:of\s+)?([a-z][a-z ]{1,24}?)(?=\s+(?:at|@|for|price|cost|rate|was|is|each|per|\d|₹|rs\.?|inr|rupees?|,|$))/i);
      itemName = ofItem?.[1]?.trim() || unit || 'item';
    }
  }
  // Extract inline addition/subtraction expression (e.g., "10 + 5 + 15 + 100 + 63" or "100 minus 20")
  const mathExprRaw = cleanedForAmount
    .replace(/\bplus\b/gi, '+')
    .replace(/\bminus\b/gi, '-');
  const mathMatch = mathExprRaw.match(/(?:\d+(?:\.\d+)?\s*[+-]\s*)+\d+(?:\.\d+)?/);
  if (!amount && mathMatch) {
    try {
      const expr = mathMatch[0].replace(/\s+/g, '');
      const tokens = expr.match(/\d+(?:\.\d+)?|[+-]/g);
      if (tokens && tokens.length >= 3) {
        let total = parseFloat(tokens[0]);
        for (let i = 1; i < tokens.length; i += 2) {
          const op = tokens[i];
          const val = parseFloat(tokens[i + 1]);
          total = op === '+' ? total + val : total - val;
        }
        if (Number.isFinite(total) && total > 0) {
          amount = String(Math.round(total * 100) / 100);
        }
      }
    } catch {
      // ignore invalid math expression
    }
  }
  const amountExplicit =
    cleanedForAmount.match(/(?:amount(?:\s+is)?|₹|rs\.?|inr|rupees?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i) ||
    cleanedForAmount.match(/\b([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:rs\.?|inr|rupees?|bucks?)\b/i);
  if (!amount && amountExplicit?.[1]) {
    amount = amountExplicit[1].replace(/,/g, '');
  } else if (!amount && !/\bdate\b/.test(lower)) {
    const bareMatch = cleanedForAmount.match(/\b([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/);
    if (bareMatch?.[1]) {
      amount = bareMatch[1].replace(/,/g, '');
    }
  }

  // Detect group + category
  let group: 'expenses' | 'bills' | 'health' | undefined;
  let category: string | undefined;
  if (/\b(?:health|medical|hospital|doctor|clinic|pharmacy|medicine|medicines|lab\s+test)\b/.test(lower)) {
    group = 'health';
  } else if (/\b(?:bills?)\b/.test(lower)) {
    group = 'bills';
  } else if (/\b(?:expenses?|spending)\b/.test(lower)) {
    group = 'expenses';
  }
  for (const item of CATEGORY_KEYWORDS) {
    if (item.keywords.some(kw => lower.includes(kw))) {
      group = group || item.group;
      category = item.category;
      break;
    }
  }

  // Detect payment mode
  let paymentMode: string | undefined;
  for (const pm of PAYMENT_MODES) {
    if (pm.keywords.some(kw => lower.includes(kw))) {
      paymentMode = pm.mode;
      break;
    }
  }

  // Extract paidTo ("paid to Ramesh", "pay to Ramesh", "recipient Amazon", "at Swiggy", "to Apollo")
  let paidTo: string | undefined;
  const paidToMatch = text.match(/\b(?:paid\s+to|pay\s+to|recipient(?:\s+is)?|to|at|from)\s+([A-Za-z][A-Za-z &'.-]{1,30}?)(?=\s+(?:\d[\d,.]*|rs\.?|inr|rupees?|for|to\s+whom|tag|notes?|description|via|by|using|on|in|yesterday|today)\b|$)/i);
  if (paidToMatch?.[1]) {
    paidTo = paidToMatch[1].trim();
  }

  // Extract tag ("for whom Mom", "to whom Dad", "tag Family", "for Rahul", "for me", "for myself", or bare tag word)
  let tag: string | undefined;
  const forMatch = text.match(/\b(?:for\s+whom|to\s+whom|tag(?:\s+is)?|for)\s+([A-Za-z][A-Za-z ]{1,20}?)(?=\s+(?:\d[\d,.]*|rs\.?|inr|rupees?|at|to|paid\s+to|recipient|notes?|description|via|by|using|on|in|yesterday|today)\b|$)/i);
  if (forMatch?.[1]) {
    const candidate = forMatch[1].trim();
    const lc = candidate.toLowerCase();
    const skipWords = ['lunch', 'dinner', 'breakfast', 'food', 'groceries', 'grocery', 'rent', 'electricity', 'bill', 'medicine', 'medicines', 'doctor', 'movie', 'shopping', 'fuel', 'petrol', 'cab', 'auto', 'uber', 'ola', 'recharge'];
    if (lc === 'me' || lc === 'myself' || lc === 'self') {
      tag = 'Self';
    } else if (!skipWords.includes(lc)) {
      tag = candidate
        .split(/\s+/)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    }
  } else {
    const bareTag = lower.trim().match(/^(self|me|myself|dad|mom|spouse|child|family)$/);
    if (bareTag) {
      const b = bareTag[1];
      tag = b === 'me' || b === 'myself' ? 'Self' : b.charAt(0).toUpperCase() + b.slice(1);
    }
  }

  // Extract notes / description explicitly when spoken
  let notes: string | undefined;
  const notesMatch = text.match(/\b(?:notes?|description)(?:\s+is)?\s+(.+)$/i);
  if (notesMatch?.[1]) {
    notes = notesMatch[1].trim();
  } else {
    notes = text || undefined;
  }

  return {
    group,
    amount,
    date,
    hasExplicitDate,
    category,
    paymentMode,
    paidTo,
    tag,
    notes,
    itemName,
    qty,
    unit,
    unitPrice
  };
}
