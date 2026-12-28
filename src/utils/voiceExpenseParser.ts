import { getTodayDateString } from './formatters';

export interface ParsedVoiceEntry {
  group?: 'expenses' | 'bills' | 'health';
  amount?: string;
  date: string;
  category?: string;
  paymentMode?: string;
  paidTo?: string;
  notes?: string;
  tag?: string;
}

const CATEGORY_KEYWORDS: Array<{ group: 'expenses' | 'bills' | 'health'; category: string; keywords: string[] }> = [
  // Health
  { group: 'health', category: 'Doctor Consultation', keywords: ['doctor', 'clinic', 'consultation', 'checkup', 'check-up'] },
  { group: 'health', category: 'Medicines', keywords: ['medicine', 'medicines', 'pharmacy', 'tablet', 'tablets', 'apollo', 'medplus', 'drug'] },
  { group: 'health', category: 'Lab Tests', keywords: ['lab', 'blood test', 'scan', 'xray', 'x-ray', 'mri', 'test'] },
  { group: 'health', category: 'Hospitalization', keywords: ['hospital', 'surgery', 'admission'] },
  // Bills
  { group: 'bills', category: 'Electricity', keywords: ['electricity', 'power', 'bescom', 'light bill'] },
  { group: 'bills', category: 'Credit Card', keywords: ['credit card', 'card bill'] },
  { group: 'bills', category: 'Broadband', keywords: ['broadband', 'wifi', 'wi-fi', 'internet', 'fiber', 'jiofiber', 'airtel'] },
  { group: 'bills', category: 'Mobile', keywords: ['recharge', 'mobile bill', 'phone bill', 'postpaid'] },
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

export function parseVoiceExpense(rawInput: string): ParsedVoiceEntry {
  const text = rawInput.trim();
  const lower = text.toLowerCase();

  // Default to today
  let date = getTodayDateString();
  if (/\byesterday\b/.test(lower)) {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    date = d.toISOString().split('T')[0];
  }

  // Extract amount (supports commas like 1,000 or 1,25,000)
  let amount: string | undefined;
  const amountMatch =
    text.match(/(?:₹|rs\.?|inr|rupees?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i) ||
    text.match(/\b([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:rs\.?|inr|rupees?|bucks?)\b/i) ||
    text.match(/\b([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/);
  if (amountMatch?.[1]) {
    amount = amountMatch[1].replace(/,/g, '');
  }

  // Detect group + category
  let group: 'expenses' | 'bills' | 'health' | undefined;
  let category: string | undefined;
  if (/\b(?:health|medical)\b/.test(lower)) {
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

  // Extract paidTo ("at Swiggy", "to Apollo", "paid to Ramesh")
  let paidTo: string | undefined;
  const paidToMatch = text.match(/\b(?:paid\s+to|to|at|from)\s+([A-Za-z][A-Za-z0-9 &'.-]{1,30}?)(?=\s+(?:for|via|by|using|on|in|yesterday|today)\b|$)/i);
  if (paidToMatch?.[1]) {
    paidTo = paidToMatch[1].trim();
  }

  // Extract tag ("for whom": "for Mom", "for Rahul", "for Self")
  let tag: string | undefined;
  const forMatch = text.match(/\bfor\s+([A-Za-z][A-Za-z0-9 ]{1,20}?)(?=\s+(?:at|to|via|by|using|on|in|yesterday|today)\b|$)/i);
  if (forMatch?.[1]) {
    const candidate = forMatch[1].trim();
    const skipWords = ['lunch', 'dinner', 'breakfast', 'food', 'groceries', 'grocery', 'rent', 'electricity', 'bill', 'medicine', 'medicines', 'doctor', 'movie', 'shopping', 'fuel', 'petrol', 'cab', 'auto', 'uber', 'ola', 'recharge'];
    if (!skipWords.includes(candidate.toLowerCase())) {
      tag = candidate;
    }
  }

  return {
    group,
    amount,
    date,
    category,
    paymentMode,
    paidTo,
    tag,
    notes: text || undefined
  };
}
