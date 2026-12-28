import Dexie, { type Table } from 'dexie';
import type { ExpenseRecord, BillRecord, LoanRecord, DepositRecord, ExportDataPayload, ImportStats } from '../types';
import { loadBudgetConfig, saveBudgetConfig, migrateGuestBudgetToUser } from '../utils/budget';
import { getBugReports, mergeBugReports, type BugReportEntry } from '../utils/bugLogger';
import { loadFamilyConfig, saveFamilyConfig, migrateGuestFamilyToUser } from '../utils/familySharing';

export class ScorpioDatabase extends Dexie {
  expenses!: Table<ExpenseRecord, number>;
  bills!: Table<BillRecord, number>;
  loans!: Table<LoanRecord, number>;
  deposits!: Table<DepositRecord, number>;

  constructor(userEmail: string = 'guest') {
    // Sanitize email for safe DB name
    const sanitizedEmail = (userEmail || 'guest').toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const dbName = `ScorpioFinanceDB_${sanitizedEmail}`;
    super(dbName);

    this.version(1).stores({
      expenses: '++id, amount, date, category, isHealth, paymentMode, createdAt, updatedAt',
      bills: '++id, billerName, billType, dueDate, status, createdAt, updatedAt',
      loans: '++id, loanName, lender, status, dueDayOfMonth, createdAt, updatedAt',
      deposits: '++id, type, bankName, maturityDate, status, createdAt, updatedAt',
    });

    this.version(2).stores({
      expenses: '++id, amount, date, category, isHealth, paymentMode, tag, createdAt, updatedAt',
      bills: '++id, billerName, billType, dueDate, status, tag, createdAt, updatedAt',
      loans: '++id, loanName, lender, status, dueDayOfMonth, tag, createdAt, updatedAt',
      deposits: '++id, type, bankName, maturityDate, status, tag, createdAt, updatedAt',
    });
  }
}

// Registry of database instances so we don't open duplicate connections
const dbInstances = new Map<string, ScorpioDatabase>();

export function getDatabaseForUser(userEmail: string = 'guest'): ScorpioDatabase {
  const key = (userEmail || 'guest').toLowerCase().trim();
  let db = dbInstances.get(key);
  if (!db) {
    db = new ScorpioDatabase(key);
    dbInstances.set(key, db);
  }
  return db;
}

/**
 * Checks if the guest database has any existing financial data
 */
export async function hasGuestData(): Promise<boolean> {
  try {
    const guestDb = getDatabaseForUser('guest');
    const [expensesCount, billsCount, loansCount, depositsCount] = await Promise.all([
      guestDb.expenses.count(),
      guestDb.bills.count(),
      guestDb.loans.count(),
      guestDb.deposits.count()
    ]);
    return (expensesCount + billsCount + loansCount + depositsCount) > 0;
  } catch (err) {
    console.error('Error checking guest data:', err);
    return false;
  }
}

/**
 * Migrates data from guest database to the logged-in user's database.
 * If clearGuestAfter is true, guest DB is cleared.
 */
export async function migrateGuestDataToUser(userEmail: string, clearGuestAfter: boolean = true): Promise<{
  expenses: number;
  bills: number;
  loans: number;
  deposits: number;
}> {
  if (!userEmail || userEmail === 'guest') {
    return { expenses: 0, bills: 0, loans: 0, deposits: 0 };
  }

  const guestDb = getDatabaseForUser('guest');
  const targetDb = getDatabaseForUser(userEmail);

  const [guestExpenses, guestBills, guestLoans, guestDeposits] = await Promise.all([
    guestDb.expenses.toArray(),
    guestDb.bills.toArray(),
    guestDb.loans.toArray(),
    guestDb.deposits.toArray()
  ]);

  // Strip old auto IDs so target DB assigns fresh IDs
  const cleanExpenses = guestExpenses.map(item => { const { id, ...rest } = item; return rest as ExpenseRecord; });
  const cleanBills = guestBills.map(item => { const { id, ...rest } = item; return rest as BillRecord; });
  const cleanLoans = guestLoans.map(item => { const { id, ...rest } = item; return rest as LoanRecord; });
  const cleanDeposits = guestDeposits.map(item => { const { id, ...rest } = item; return rest as DepositRecord; });

  await targetDb.transaction('rw', targetDb.expenses, targetDb.bills, targetDb.loans, targetDb.deposits, async () => {
    if (cleanExpenses.length > 0) await targetDb.expenses.bulkAdd(cleanExpenses);
    if (cleanBills.length > 0) await targetDb.bills.bulkAdd(cleanBills);
    if (cleanLoans.length > 0) await targetDb.loans.bulkAdd(cleanLoans);
    if (cleanDeposits.length > 0) await targetDb.deposits.bulkAdd(cleanDeposits);
  });

  if (clearGuestAfter) {
    await guestDb.transaction('rw', guestDb.expenses, guestDb.bills, guestDb.loans, guestDb.deposits, async () => {
      await guestDb.expenses.clear();
      await guestDb.bills.clear();
      await guestDb.loans.clear();
      await guestDb.deposits.clear();
    });
  }

  migrateGuestBudgetToUser(userEmail, clearGuestAfter);
  migrateGuestFamilyToUser(userEmail, clearGuestAfter);

  return {
    expenses: cleanExpenses.length,
    bills: cleanBills.length,
    loans: cleanLoans.length,
    deposits: cleanDeposits.length
  };
}

/**
 * Export all data from a user's database into a JSON payload
 */
export async function exportUserPayload(userEmail: string): Promise<ExportDataPayload> {
  const db = getDatabaseForUser(userEmail);
  const [expenses, bills, loans, deposits] = await Promise.all([
    db.expenses.toArray(),
    db.bills.toArray(),
    db.loans.toArray(),
    db.deposits.toArray()
  ]);

  const budget = loadBudgetConfig(userEmail) || undefined;
  const familyCfg = loadFamilyConfig(userEmail);
  const hasFamilyCfg = familyCfg.connections.length > 0 || familyCfg.grantedShares.length > 0;

  const bugReports = getBugReports();
  let ocrRules: any[] = [];
  let trainedReceipts: any[] = [];
  let voiceFeedback: any[] = [];
  let customTags: string[] = [];
  try {
    ocrRules = JSON.parse(localStorage.getItem('scorpio_custom_ocr_rules') || '[]');
    trainedReceipts = JSON.parse(localStorage.getItem('scorpio_trained_receipts_v1') || '[]');
    voiceFeedback = JSON.parse(localStorage.getItem('scorpio_voice_feedback_v1') || '[]');
    customTags = JSON.parse(localStorage.getItem('scorpio_custom_tags_v1') || '[]');
  } catch {
    // ignore
  }

  return {
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    userEmail: userEmail || 'guest',
    expenses,
    bills,
    loans,
    deposits,
    ...(budget ? { budget } : {}),
    ...(hasFamilyCfg ? { familyConfig: familyCfg } : {}),
    ...(bugReports.length > 0 ? { bugReports } : {}),
    ...(ocrRules.length > 0 ? { ocrRules } : {}),
    ...(trainedReceipts.length > 0 ? { trainedReceipts } : {}),
    ...(voiceFeedback.length > 0 ? { voiceFeedback } : {}),
    ...(customTags.length > 0 ? { customTags } : {})
  } as ExportDataPayload;
}

/**
 * Import/Merge data payload into a user's database
 */
const DELETED_KEYS_STORAGE = 'scorpio_deleted_keys_v1';

export function getDeletedKeys(table: 'expenses' | 'bills'): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_KEYS_STORAGE);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    return new Set(parsed[table] || []);
  } catch {
    return new Set();
  }
}

export function recordDeletedKey(table: 'expenses' | 'bills', createdAt?: string): void {
  if (!createdAt) return;
  try {
    const raw = localStorage.getItem(DELETED_KEYS_STORAGE);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    const list = new Set(parsed[table] || []);
    list.add(createdAt);
    parsed[table] = Array.from(list).slice(-500);
    localStorage.setItem(DELETED_KEYS_STORAGE, JSON.stringify(parsed));
  } catch {
    // ignore
  }
}

export async function importUserPayload(userEmail: string, payload: ExportDataPayload): Promise<ImportStats> {
  const incomingBugs = (payload as ExportDataPayload & { bugReports?: BugReportEntry[] }).bugReports;
  if (incomingBugs?.length) {
    mergeBugReports(incomingBugs);
  }
  const incomingTrained = (payload as any).trainedReceipts as Array<{ id: string; imageDataUrl: string; createdAt: string; rules: any[] }> | undefined;
  if (incomingTrained?.length) {
    try {
      const localTrained = JSON.parse(localStorage.getItem('scorpio_trained_receipts_v1') || '[]') as Array<{ id: string }>;
      const byId = new Map<string, any>();
      for (const t of localTrained) byId.set(t.id, t);
      for (const t of incomingTrained) byId.set(t.id, t);
      localStorage.setItem('scorpio_trained_receipts_v1', JSON.stringify(Array.from(byId.values())));
    } catch {
      // ignore
    }
  }
  const incomingOcrRules = (payload as any).ocrRules as any[] | undefined;
  if (incomingOcrRules?.length) {
    try {
      const localRules = JSON.parse(localStorage.getItem('scorpio_custom_ocr_rules') || '[]') as any[];
      const seen = new Set(localRules.map(r => `${r.field}:${r.keyword}`));
      const merged = [...localRules];
      for (const r of incomingOcrRules) {
        const key = `${r.field}:${r.keyword}`;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(r);
        }
      }
      localStorage.setItem('scorpio_custom_ocr_rules', JSON.stringify(merged));
    } catch {
      // ignore
    }
  }
  const incomingVoiceFeedback = (payload as any).voiceFeedback as Array<{ transcript: string; createdAt: string }> | undefined;
  if (incomingVoiceFeedback?.length) {
    try {
      const localFb = JSON.parse(localStorage.getItem('scorpio_voice_feedback_v1') || '[]') as Array<{ transcript: string; createdAt: string }>;
      const seen = new Set(localFb.map(f => `${f.createdAt}:${f.transcript}`));
      const merged = [...localFb];
      for (const f of incomingVoiceFeedback) {
        const key = `${f.createdAt}:${f.transcript}`;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(f);
        }
      }
      localStorage.setItem('scorpio_voice_feedback_v1', JSON.stringify(merged.slice(-100)));
    } catch {
      // ignore
    }
  }
  const incomingTags = (payload as any).customTags as string[] | undefined;
  if (incomingTags?.length) {
    try {
      const localTags = JSON.parse(localStorage.getItem('scorpio_custom_tags_v1') || '[]') as string[];
      const merged = Array.from(new Set([...localTags, ...incomingTags]));
      localStorage.setItem('scorpio_custom_tags_v1', JSON.stringify(merged));
    } catch {
      // ignore
    }
  }

  const db = getDatabaseForUser(userEmail);
  const stats: ImportStats = {
    newExpenses: 0,
    newBills: 0,
    newLoans: 0,
    newDeposits: 0,
    totalNew: 0,
    recentExpenses: []
  };

  await db.transaction('rw', db.expenses, db.bills, db.loans, db.deposits, async () => {
    const deletedExpenseKeys = getDeletedKeys('expenses');
    const deletedBillKeys = getDeletedKeys('bills');

    // Merge expenses
    if (payload.expenses && payload.expenses.length > 0) {
      for (const item of payload.expenses) {
        const { id, ...rest } = item;
        if (rest.createdAt && deletedExpenseKeys.has(rest.createdAt)) continue;
        const existing = rest.createdAt
          ? await db.expenses.where('createdAt').equals(rest.createdAt).first()
          : null;
        if (existing && existing.id) {
          const cloudUpdated = rest.updatedAt ? new Date(rest.updatedAt).getTime() : 0;
          const localUpdated = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
          if (cloudUpdated > localUpdated) {
            await db.expenses.update(existing.id, rest);
          }
        } else {
          await db.expenses.add(rest as ExpenseRecord);
          stats.newExpenses++;
          stats.recentExpenses!.push(rest as ExpenseRecord);
        }
      }
    }

    // Merge bills
    if (payload.bills && payload.bills.length > 0) {
      for (const item of payload.bills) {
        const { id, ...rest } = item;
        if (rest.createdAt && deletedBillKeys.has(rest.createdAt)) continue;
        const existing = rest.createdAt
          ? await db.bills.where('createdAt').equals(rest.createdAt).first()
          : null;
        if (existing && existing.id) {
          const cloudUpdated = rest.updatedAt ? new Date(rest.updatedAt).getTime() : 0;
          const localUpdated = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
          if (cloudUpdated > localUpdated) {
            await db.bills.update(existing.id, rest);
          }
        } else {
          await db.bills.add(rest as BillRecord);
          stats.newBills++;
        }
      }
    }

    // Merge loans
    if (payload.loans && payload.loans.length > 0) {
      for (const item of payload.loans) {
        const { id, ...rest } = item;
        const existing = rest.createdAt
          ? await db.loans.where('createdAt').equals(rest.createdAt).first()
          : null;
        if (existing && existing.id) {
          await db.loans.update(existing.id, rest);
        } else {
          await db.loans.add(rest as LoanRecord);
          stats.newLoans++;
        }
      }
    }

    // Merge deposits
    if (payload.deposits && payload.deposits.length > 0) {
      for (const item of payload.deposits) {
        const { id, ...rest } = item;
        const existing = rest.createdAt
          ? await db.deposits.where('createdAt').equals(rest.createdAt).first()
          : null;
        if (existing && existing.id) {
          await db.deposits.update(existing.id, rest);
        } else {
          await db.deposits.add(rest as DepositRecord);
          stats.newDeposits++;
        }
      }
    }
  });

  // Merge optional budget configuration if cloud copy is newer
  if (payload.budget) {
    const localBudget = loadBudgetConfig(userEmail);
    const cloudUpdated = payload.budget.updatedAt || '';
    const localUpdated = localBudget?.updatedAt || '';
    if (!localBudget || (cloudUpdated && cloudUpdated > localUpdated)) {
      saveBudgetConfig(userEmail, payload.budget);
    }
  }

  // Merge optional family sharing configuration if cloud copy is newer
  if (payload.familyConfig) {
    const localFamily = loadFamilyConfig(userEmail);
    const cloudUpdated = payload.familyConfig.updatedAt || '';
    const localUpdated = localFamily.updatedAt || '';
    if ((!localFamily.updatedAt && (payload.familyConfig.connections.length > 0 || payload.familyConfig.grantedShares.length > 0)) ||
        (cloudUpdated && cloudUpdated > localUpdated)) {
      saveFamilyConfig(userEmail, payload.familyConfig);
    }
  }

  stats.totalNew = stats.newExpenses + stats.newBills + stats.newLoans + stats.newDeposits;
  return stats;
}
