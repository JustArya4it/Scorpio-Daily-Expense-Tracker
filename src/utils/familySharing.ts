import type {
  BudgetConfig,
  ExpenseRecord,
  FamilyConfig,
  FamilyPermissionRequest,
  FamilySummaryData,
  GrantedFamilyShare
} from '../types';
import { getBudgetForPeriodKey } from './budget';
import { getTodayDateString } from './formatters';

function getFamilyStorageKey(userEmail: string = 'guest'): string {
  const sanitized = (userEmail || 'guest').toLowerCase().trim().replace(/[^a-z0-9_]/g, '_');
  return `scorpio_family_${sanitized}`;
}

export function loadFamilyConfig(userEmail: string = 'guest'): FamilyConfig {
  try {
    const raw = localStorage.getItem(getFamilyStorageKey(userEmail));
    if (!raw) {
      return { connections: [], grantedShares: [], updatedAt: '' };
    }
    const parsed = JSON.parse(raw) as Partial<FamilyConfig>;
    return {
      connections: Array.isArray(parsed.connections) ? parsed.connections : [],
      grantedShares: Array.isArray(parsed.grantedShares) ? parsed.grantedShares : [],
      dismissedRequestIds: Array.isArray(parsed.dismissedRequestIds) ? parsed.dismissedRequestIds : [],
      summaryFileId: parsed.summaryFileId,
      requestFileId: parsed.requestFileId,
      updatedAt: parsed.updatedAt || ''
    };
  } catch {
    return { connections: [], grantedShares: [], updatedAt: '' };
  }
}

export function saveFamilyConfig(userEmail: string = 'guest', config: FamilyConfig): void {
  try {
    localStorage.setItem(getFamilyStorageKey(userEmail), JSON.stringify(config));
  } catch (err) {
    console.warn('Failed to save family config:', err);
  }
}

export function migrateGuestFamilyToUser(userEmail: string, clearGuestAfter: boolean = true): void {
  if (!userEmail || userEmail === 'guest') return;
  const guestCfg = loadFamilyConfig('guest');
  if (guestCfg.connections.length === 0 && guestCfg.grantedShares.length === 0) return;

  const targetCfg = loadFamilyConfig(userEmail);
  if (targetCfg.connections.length === 0 && targetCfg.grantedShares.length === 0) {
    saveFamilyConfig(userEmail, guestCfg);
  }
  if (clearGuestAfter) {
    saveFamilyConfig('guest', { connections: [], grantedShares: [], updatedAt: '' });
  }
}

export function buildPrivacySafeFamilySummary(
  ownerEmail: string,
  ownerName: string,
  expenses: ExpenseRecord[],
  budgetConfig: BudgetConfig | null,
  grantedShares: GrantedFamilyShare[],
  ownerPicture?: string
): FamilySummaryData {
  const today = getTodayDateString();
  const currentMonthKey = today.slice(0, 7);
  const currentYearKey = today.slice(0, 4);

  const activeShares = grantedShares.filter(s => s.agreed);
  const authorizedEmails = activeShares.map(s => s.viewerEmail.toLowerCase().trim());
  const includeBudgetStatus = activeShares.some(s => s.includeBudgetStatus);
  const earliestAgreed = activeShares
    .map(s => s.agreedAt)
    .sort()[0] || new Date().toISOString();

  let currentMonthTotal = 0;
  let currentMonthHealth = 0;
  let currentMonthCount = 0;
  let currentYearTotal = 0;
  let currentYearHealth = 0;
  let currentYearCount = 0;
  let allTimeTotal = 0;

  const monthlyTotals: Record<string, number> = {};
  const categoryTotalsCurrentMonth: Record<string, number> = {};
  const categoryTotalsCurrentYear: Record<string, number> = {};

  for (const exp of expenses) {
    const amt = exp.amount || 0;
    const date = exp.date || '';
    const monthKey = date.slice(0, 7);
    const cat = exp.category || 'Other';
    const isHealth = Boolean(exp.isHealth || exp.category === 'Health & Medical');

    allTimeTotal += amt;
    if (monthKey) {
      monthlyTotals[monthKey] = (monthlyTotals[monthKey] || 0) + amt;
    }

    if (date.startsWith(currentYearKey)) {
      currentYearTotal += amt;
      currentYearCount++;
      if (isHealth) currentYearHealth += amt;
      categoryTotalsCurrentYear[cat] = (categoryTotalsCurrentYear[cat] || 0) + amt;
    }

    if (date.startsWith(currentMonthKey)) {
      currentMonthTotal += amt;
      currentMonthCount++;
      if (isHealth) currentMonthHealth += amt;
      categoryTotalsCurrentMonth[cat] = (categoryTotalsCurrentMonth[cat] || 0) + amt;
    }
  }

  return {
    version: '1.0',
    ownerEmail: ownerEmail.toLowerCase().trim(),
    ownerName: ownerName || ownerEmail,
    ...(ownerPicture ? { ownerPicture } : {}),
    authorizedEmails,
    agreed: activeShares.length > 0,
    agreedAt: earliestAgreed,
    generatedAt: new Date().toISOString(),
    includeBudgetStatus,
    currentMonthKey,
    currentYearKey,
    currentMonthTotal,
    currentMonthHealth,
    currentMonthCount,
    currentYearTotal,
    currentYearHealth,
    currentYearCount,
    allTimeTotal,
    monthlyTotals,
    categoryTotalsCurrentMonth,
    categoryTotalsCurrentYear,
    currentMonthBudgetLimit: includeBudgetStatus
      ? getBudgetForPeriodKey(budgetConfig, 'monthly', currentMonthKey)
      : undefined,
    currentYearBudgetLimit: includeBudgetStatus
      ? getBudgetForPeriodKey(budgetConfig, 'yearly', currentYearKey)
      : undefined
  };
}

const CODE_PREFIX = 'SCORPIO-FAM1:';

export function encodeFamilyShareCode(summary: FamilySummaryData): string {
  // Keep copied Share Codes lightweight by omitting large base64 data: avatars
  const compactSummary: FamilySummaryData =
    summary.ownerPicture && summary.ownerPicture.startsWith('data:')
      ? { ...summary, ownerPicture: undefined }
      : summary;
  const json = JSON.stringify(compactSummary);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return CODE_PREFIX + btoa(binary);
}

export function decodeFamilyShareCode(rawInput: string): FamilySummaryData | null {
  try {
    const trimmed = rawInput.trim();
    if (!trimmed) return null;

    let parsed: FamilySummaryData;
    if (trimmed.startsWith(CODE_PREFIX)) {
      const b64 = trimmed.slice(CODE_PREFIX.length).trim();
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const json = new TextDecoder().decode(bytes);
      parsed = JSON.parse(json) as FamilySummaryData;
    } else {
      parsed = JSON.parse(trimmed) as FamilySummaryData;
    }

    if (!parsed || !parsed.ownerEmail || parsed.agreed !== true) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const REQ_PREFIX = 'SCORPIO-REQ1:';

export function encodePermissionRequestToken(req: FamilyPermissionRequest): string {
  const json = JSON.stringify(req);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePermissionRequestToken(rawInput: string): FamilyPermissionRequest | null {
  try {
    let trimmed = rawInput.trim();
    if (!trimmed) return null;

    if (trimmed.includes('famReq=')) {
      const m = trimmed.match(/famReq=([A-Za-z0-9_-]+)/);
      if (m) trimmed = m[1];
    } else if (trimmed.startsWith(REQ_PREFIX)) {
      trimmed = trimmed.slice(REQ_PREFIX.length).trim();
    }

    const base64 = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as FamilyPermissionRequest;
    if (!parsed || !parsed.requesterEmail || !parsed.targetEmail) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildPermissionRequestUrl(req: FamilyPermissionRequest): string {
  const token = encodePermissionRequestToken(req);
  return `https://justarya4it.github.io/Scorpio-Daily-Expense-Tracker/#/?famReq=${token}`;
}

function getLocalRequestInboxKey(targetEmail: string): string {
  const sanitized = targetEmail.toLowerCase().trim().replace(/[^a-z0-9_]/g, '_');
  return `scorpio_family_inbox_${sanitized}`;
}

export function pushLocalPermissionRequest(req: FamilyPermissionRequest): void {
  try {
    const key = getLocalRequestInboxKey(req.targetEmail);
    const raw = localStorage.getItem(key);
    const list: FamilyPermissionRequest[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter(item => item.requesterEmail.toLowerCase() !== req.requesterEmail.toLowerCase());
    filtered.unshift({ ...req, source: 'local' });
    localStorage.setItem(key, JSON.stringify(filtered));
  } catch {}
}

export function loadLocalPermissionRequests(targetEmail: string): FamilyPermissionRequest[] {
  if (!targetEmail || targetEmail === 'guest') return [];
  try {
    const key = getLocalRequestInboxKey(targetEmail);
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as FamilyPermissionRequest[]) : [];
  } catch {
    return [];
  }
}

export function removeLocalPermissionRequest(targetEmail: string, requesterEmail: string): void {
  if (!targetEmail || targetEmail === 'guest') return;
  try {
    const key = getLocalRequestInboxKey(targetEmail);
    const list = loadLocalPermissionRequests(targetEmail).filter(
      r => r.requesterEmail.toLowerCase() !== requesterEmail.toLowerCase()
    );
    localStorage.setItem(key, JSON.stringify(list));
  } catch {}
}

export function pushLocalConsentConfirmation(viewerEmail: string, summary: FamilySummaryData): void {
  if (!viewerEmail || viewerEmail === 'guest') return;
  try {
    const cfg = loadFamilyConfig(viewerEmail);
    const nowIso = new Date().toISOString();
    const ownerEmail = summary.ownerEmail.toLowerCase().trim();
    const exists = cfg.connections.some(c => c.email.toLowerCase() === ownerEmail);
    const updatedConnections = exists
      ? cfg.connections.map(c =>
          c.email.toLowerCase() === ownerEmail
            ? { ...c, status: 'active' as const, source: 'local' as const, lastFetchedAt: nowIso, summary }
            : c
        )
      : [
          {
            id: `${Date.now()}`,
            email: ownerEmail,
            name: summary.ownerName || ownerEmail.split('@')[0],
            relationship: 'Family' as const,
            status: 'active' as const,
            source: 'local' as const,
            addedAt: nowIso,
            lastFetchedAt: nowIso,
            summary
          },
          ...cfg.connections
        ];

    saveFamilyConfig(viewerEmail, {
      ...cfg,
      connections: updatedConnections,
      updatedAt: nowIso
    });
  } catch {}
}

export function revokeLocalConsentConfirmation(viewerEmail: string, ownerEmail: string): void {
  if (!viewerEmail || viewerEmail === 'guest' || !ownerEmail) return;
  try {
    const cfg = loadFamilyConfig(viewerEmail);
    const normalizedOwner = ownerEmail.toLowerCase().trim();
    const hasMatch = cfg.connections.some(c => c.email.toLowerCase().trim() === normalizedOwner);
    if (!hasMatch) return;

    const updatedConnections = cfg.connections.map(c => {
      if (c.email.toLowerCase().trim() !== normalizedOwner) return c;
      return {
        ...c,
        status: 'revoked' as const,
        driveFileId: undefined,
        lastFetchedAt: undefined,
        summary: undefined
      };
    });

    saveFamilyConfig(viewerEmail, {
      ...cfg,
      connections: updatedConnections,
      updatedAt: new Date().toISOString()
    });
  } catch {}
}
