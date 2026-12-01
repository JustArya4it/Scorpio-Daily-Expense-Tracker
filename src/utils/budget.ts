import type { BudgetConfig, ExpenseRecord } from '../types';
import { getTodayDateString } from './formatters';

function getBudgetStorageKey(userEmail: string = 'guest'): string {
  const sanitized = (userEmail || 'guest').toLowerCase().trim().replace(/[^a-z0-9_]/g, '_');
  return `scorpio_budget_${sanitized}`;
}

function sanitizeBudgetMap(input?: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  if (!input || typeof input !== 'object') return out;
  for (const [k, v] of Object.entries(input)) {
    const num = typeof v === 'number' ? v : Number(v);
    if (!isNaN(num) && isFinite(num) && num > 0) {
      out[k] = num;
    }
  }
  return out;
}

export function normalizeBudgetConfig(rawConfig: BudgetConfig | null | undefined): BudgetConfig | null {
  if (!rawConfig || typeof rawConfig !== 'object') return null;

  const monthlyBudgets = sanitizeBudgetMap(rawConfig.monthlyBudgets);
  const yearlyBudgets = sanitizeBudgetMap(rawConfig.yearlyBudgets);

  // Migrate legacy single-period limits onto current month/year if maps didn't already define them
  const today = getTodayDateString();
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);

  if (typeof rawConfig.monthlyLimit === 'number' && rawConfig.monthlyLimit > 0 && !monthlyBudgets[currentMonth]) {
    monthlyBudgets[currentMonth] = rawConfig.monthlyLimit;
  }
  if (typeof rawConfig.yearlyLimit === 'number' && rawConfig.yearlyLimit > 0 && !yearlyBudgets[currentYear]) {
    yearlyBudgets[currentYear] = rawConfig.yearlyLimit;
  }

  const hasMonthly = Object.keys(monthlyBudgets).length > 0;
  const hasYearly = Object.keys(yearlyBudgets).length > 0;
  if (!hasMonthly && !hasYearly) return null;

  return {
    ...(hasMonthly ? { monthlyBudgets } : {}),
    ...(hasYearly ? { yearlyBudgets } : {}),
    updatedAt: rawConfig.updatedAt || new Date().toISOString()
  };
}

export function loadBudgetConfig(userEmail: string = 'guest'): BudgetConfig | null {
  try {
    const raw = localStorage.getItem(getBudgetStorageKey(userEmail));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BudgetConfig;
    return normalizeBudgetConfig(parsed);
  } catch {
    return null;
  }
}

export function saveBudgetConfig(userEmail: string = 'guest', config: BudgetConfig | null): void {
  const key = getBudgetStorageKey(userEmail);
  try {
    const normalized = normalizeBudgetConfig(config);
    if (!normalized) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(key, JSON.stringify(normalized));
  } catch (err) {
    console.warn('Failed to save budget config:', err);
  }
}

export function migrateGuestBudgetToUser(userEmail: string, clearGuestAfter: boolean = true): void {
  if (!userEmail || userEmail === 'guest') return;
  const guestBudget = loadBudgetConfig('guest');
  if (!guestBudget) return;
  const existingUserBudget = loadBudgetConfig(userEmail);
  if (!existingUserBudget) {
    saveBudgetConfig(userEmail, guestBudget);
  }
  if (clearGuestAfter) {
    saveBudgetConfig('guest', null);
  }
}

export function getBudgetForPeriodKey(
  config: BudgetConfig | null,
  scope: 'monthly' | 'yearly',
  key: string
): number | undefined {
  if (!config) return undefined;
  return scope === 'monthly' ? config.monthlyBudgets?.[key] : config.yearlyBudgets?.[key];
}

export function setBudgetForPeriodKey(
  config: BudgetConfig | null,
  scope: 'monthly' | 'yearly',
  key: string,
  limit?: number
): BudgetConfig | null {
  const monthlyBudgets = { ...(config?.monthlyBudgets || {}) };
  const yearlyBudgets = { ...(config?.yearlyBudgets || {}) };

  const validLimit = typeof limit === 'number' && !isNaN(limit) && limit > 0 ? limit : undefined;

  if (scope === 'monthly') {
    if (validLimit) {
      monthlyBudgets[key] = validLimit;
    } else {
      delete monthlyBudgets[key];
    }
  } else {
    if (validLimit) {
      yearlyBudgets[key] = validLimit;
    } else {
      delete yearlyBudgets[key];
    }
  }

  return normalizeBudgetConfig({
    monthlyBudgets,
    yearlyBudgets,
    updatedAt: new Date().toISOString()
  });
}

export function getSpentForPeriodKey(
  expenses: ExpenseRecord[],
  scope: 'monthly' | 'yearly',
  key: string
): number {
  if (!expenses || expenses.length === 0 || !key) return 0;
  return expenses
    .filter(exp => exp.date && exp.date.startsWith(key))
    .reduce((sum, exp) => sum + (exp.amount || 0), 0);
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatBudgetPeriodLabel(scope: 'monthly' | 'yearly', key: string): string {
  if (scope === 'yearly') return `Year ${key}`;
  const [y, m] = key.split('-');
  const monthIdx = parseInt(m, 10) - 1;
  const monthName = SHORT_MONTHS[monthIdx] || m;
  return `${monthName} ${y}`;
}

export interface BudgetEntryItem {
  scope: 'monthly' | 'yearly';
  key: string; // YYYY-MM or YYYY
  label: string;
  limit: number;
}

export function listConfiguredBudgets(config: BudgetConfig | null): BudgetEntryItem[] {
  if (!config) return [];
  const entries: BudgetEntryItem[] = [];

  for (const [key, limit] of Object.entries(config.monthlyBudgets || {})) {
    if (limit > 0) {
      entries.push({
        scope: 'monthly',
        key,
        label: formatBudgetPeriodLabel('monthly', key),
        limit
      });
    }
  }

  for (const [key, limit] of Object.entries(config.yearlyBudgets || {})) {
    if (limit > 0) {
      entries.push({
        scope: 'yearly',
        key,
        label: formatBudgetPeriodLabel('yearly', key),
        limit
      });
    }
  }

  // Sort most recent keys first, yearly after monthly of same year or cleanly descending by key
  return entries.sort((a, b) => b.key.localeCompare(a.key) || a.scope.localeCompare(b.scope));
}

export type BudgetHealthStatus = 'under' | 'warning' | 'over';

export interface BudgetEvaluation {
  spent: number;
  limit: number;
  remaining: number;
  overBy: number;
  percentUsed: number;
  barPercent: number;
  isOverBudget: boolean;
  status: BudgetHealthStatus;
}

export function evaluateBudgetStatus(spent: number, limit: number): BudgetEvaluation {
  const safeSpent = Math.max(0, spent || 0);
  const safeLimit = Math.max(0, limit || 0);
  const rawPercent = safeLimit > 0 ? (safeSpent / safeLimit) * 100 : 0;
  const percentUsed = Math.round(rawPercent);
  const barPercent = Math.min(100, Math.max(0, rawPercent));
  const diff = safeLimit - safeSpent;
  const isOverBudget = safeSpent > safeLimit;

  let status: BudgetHealthStatus = 'under';
  if (isOverBudget) {
    status = 'over';
  } else if (rawPercent >= 80) {
    status = 'warning';
  }

  return {
    spent: safeSpent,
    limit: safeLimit,
    remaining: Math.max(0, diff),
    overBy: isOverBudget ? safeSpent - safeLimit : 0,
    percentUsed,
    barPercent,
    isOverBudget,
    status
  };
}
