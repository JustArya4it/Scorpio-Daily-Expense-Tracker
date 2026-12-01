import type { BudgetConfig } from '../types';

function getBudgetStorageKey(userEmail: string = 'guest'): string {
  const sanitized = (userEmail || 'guest').toLowerCase().trim().replace(/[^a-z0-9_]/g, '_');
  return `scorpio_budget_${sanitized}`;
}

export function loadBudgetConfig(userEmail: string = 'guest'): BudgetConfig | null {
  try {
    const raw = localStorage.getItem(getBudgetStorageKey(userEmail));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BudgetConfig;
    const hasMonthly = typeof parsed.monthlyLimit === 'number' && parsed.monthlyLimit > 0;
    const hasYearly = typeof parsed.yearlyLimit === 'number' && parsed.yearlyLimit > 0;
    if (!hasMonthly && !hasYearly) return null;
    return {
      monthlyLimit: hasMonthly ? parsed.monthlyLimit : undefined,
      yearlyLimit: hasYearly ? parsed.yearlyLimit : undefined,
      updatedAt: parsed.updatedAt || new Date().toISOString()
    };
  } catch {
    return null;
  }
}

export function saveBudgetConfig(userEmail: string = 'guest', config: BudgetConfig | null): void {
  const key = getBudgetStorageKey(userEmail);
  try {
    if (!config || (!config.monthlyLimit && !config.yearlyLimit)) {
      localStorage.removeItem(key);
      return;
    }
    const normalized: BudgetConfig = {
      monthlyLimit: config.monthlyLimit && config.monthlyLimit > 0 ? config.monthlyLimit : undefined,
      yearlyLimit: config.yearlyLimit && config.yearlyLimit > 0 ? config.yearlyLimit : undefined,
      updatedAt: config.updatedAt || new Date().toISOString()
    };
    if (!normalized.monthlyLimit && !normalized.yearlyLimit) {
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

export type BudgetHealthStatus = 'under' | 'warning' | 'over';

export interface BudgetEvaluation {
  spent: number;
  limit: number;
  remaining: number; // positive when under/equal, negative when over
  overBy: number;    // > 0 when over budget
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
