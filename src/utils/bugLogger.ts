import { Preferences } from '@capacitor/preferences';

export interface OcrDiagnostic {
  timestamp: string;
  fileName: string;
  isPaymentReceipt: boolean;
  rawText: string;
  detectedAmounts: number[];
  detectedDates: string[];
  extractedDetails?: unknown;
  identifiedItem?: string;
}

export interface BugReportEntry {
  id: string;
  createdAt: string;
  occurredOn?: string;
  screenshotDataUrl?: string;
  status?: 'Open' | 'Resolved';
  sharedToGitHub?: boolean;
  reporterName?: string;
  reporterEmail?: string;
  resolutionNote?: string;
  area: string;
  contextLabel?: string;
  description: string;
  route: string;
  userAgent: string;
  breadcrumbs: string[];
  recentErrors: string[];
  lastOcr?: OcrDiagnostic | null;
}

const STORAGE_KEY = 'scorpio_bug_reports_v1';
const MAX_BREADCRUMBS = 25;
const MAX_ERRORS = 30;

let initialized = false;
const breadcrumbs: string[] = [];
const recentErrors: string[] = [];
let lastOcrDiagnostic: OcrDiagnostic | null = null;

export function initGlobalBugLogger(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('error', event => {
    const msg = `[Error] ${event.message} (${event.filename}:${event.lineno})`;
    recentErrors.unshift(`${new Date().toISOString()} ${msg}`);
    if (recentErrors.length > MAX_ERRORS) recentErrors.pop();
  });

  window.addEventListener('unhandledrejection', event => {
    const reason = event.reason instanceof Error ? event.reason.message : String(event.reason);
    recentErrors.unshift(`${new Date().toISOString()} [UnhandledRejection] ${reason}`);
    if (recentErrors.length > MAX_ERRORS) recentErrors.pop();
  });

  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    try {
      const msg = args.map(a => (a instanceof Error ? a.message : String(a))).join(' ');
      recentErrors.unshift(`${new Date().toISOString()} [console.error] ${msg.slice(0, 300)}`);
      if (recentErrors.length > MAX_ERRORS) recentErrors.pop();
    } catch {
      // ignore
    }
    origConsoleError.apply(console, args);
  };
}

export function recordBreadcrumb(route: string): void {
  const entry = `${new Date().toLocaleTimeString()} -> ${route}`;
  if (breadcrumbs[0]?.endsWith(`-> ${route}`)) return;
  breadcrumbs.unshift(entry);
  if (breadcrumbs.length > MAX_BREADCRUMBS) breadcrumbs.pop();
}

export function recordOcrDiagnostic(diag: Omit<OcrDiagnostic, 'timestamp'>): void {
  lastOcrDiagnostic = {
    ...diag,
    timestamp: new Date().toISOString()
  };
}

export function getDiagnosticsSnapshot() {
  return {
    route: typeof window !== 'undefined' ? window.location.hash || window.location.pathname : '',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    breadcrumbs: [...breadcrumbs],
    recentErrors: [...recentErrors],
    lastOcr: lastOcrDiagnostic
  };
}

export function getBugReports(): BugReportEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as BugReportEntry[]) : [];
    const seen = new Set<string>();
    const unique = list.filter(item => {
      const key = item.id || `${item.createdAt}-${item.description}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return unique.sort(
      (a, b) =>
        new Date(b.occurredOn || b.createdAt).getTime() -
        new Date(a.occurredOn || a.createdAt).getTime()
    );
  } catch {
    return [];
  }
}

export function saveBugReport(params: {
  area: string;
  description: string;
  contextLabel?: string;
  occurredOn?: string;
  screenshotDataUrl?: string;
  reporterName?: string;
  reporterEmail?: string;
}): BugReportEntry {
  const snap = getDiagnosticsSnapshot();
  const entry: BugReportEntry = {
    id: `bug-${Date.now()}`,
    createdAt: new Date().toISOString(),
    occurredOn: params.occurredOn,
    screenshotDataUrl: params.screenshotDataUrl,
    status: 'Open',
    reporterName: params.reporterName,
    reporterEmail: params.reporterEmail,
    area: params.area,
    contextLabel: params.contextLabel,
    description: params.description.trim(),
    route: snap.route,
    userAgent: snap.userAgent,
    breadcrumbs: snap.breadcrumbs,
    recentErrors: snap.recentErrors,
    lastOcr: snap.lastOcr
  };
  const existing = getBugReports();
  const updated = [entry, ...existing].slice(0, 50);
  try {
    persistReports(updated);
  } catch {
    // ignore quota errors
  }
  return entry;
}

export function exportBugReportsJson(): string {
  return JSON.stringify(getBugReports(), null, 2);
}

function persistReports(reports: BugReportEntry[]): void {
  const json = JSON.stringify(reports);
  localStorage.setItem(STORAGE_KEY, json);
  Preferences.set({ key: STORAGE_KEY, value: json }).catch(() => {});
}

export async function hydrateBugReportsFromPreferences(): Promise<boolean> {
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    if (value === null) return false;
    const current = localStorage.getItem(STORAGE_KEY);
    if (current !== value) {
      localStorage.setItem(STORAGE_KEY, value);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function clearBugReports(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    Preferences.remove({ key: STORAGE_KEY }).catch(() => {});
  } catch {
    // ignore
  }
}

export function deleteBugReport(id: string): void {
  try {
    const updated = getBugReports().filter(r => r.id !== id);
    persistReports(updated);
  } catch {
    // ignore
  }
}

export function updateBugStatus(
  id: string,
  status: 'Open' | 'Resolved',
  resolutionNote?: string
): void {
  try {
    const updated = getBugReports().map(r =>
      r.id === id ? { ...r, status, resolutionNote: resolutionNote ?? r.resolutionNote } : r
    );
    persistReports(updated);
  } catch {
    // ignore
  }
}

export function buildBugShareText(entry: BugReportEntry): string {
  const lines = [
    `Scorpio Tracker Bug Report (${entry.area})`,
    `Logged: ${entry.createdAt}`,
    entry.occurredOn ? `Occurred On: ${entry.occurredOn}` : '',
    `Route: ${entry.route || '/'}`,
    entry.contextLabel ? `Context: ${entry.contextLabel}` : '',
    `Description: ${entry.description}`,
    entry.recentErrors.length > 0 ? `Recent Errors:\n${entry.recentErrors.slice(0, 3).join('\n')}` : '',
    entry.lastOcr
      ? `Last OCR (${entry.lastOcr.isPaymentReceipt ? 'Receipt' : 'Non-Receipt'}): ${entry.lastOcr.fileName}\nRaw: ${entry.lastOcr.rawText.slice(0, 300)}`
      : ''
  ].filter(Boolean);
  return lines.join('\n\n');
}

export function buildGitHubIssueUrl(entry: BugReportEntry): string {
  const title = `[Bug][${entry.area}] ${entry.description.slice(0, 60)}`;
  const body = buildBugShareText(entry);
  return `https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker/issues/new?title=${encodeURIComponent(
    title
  )}&body=${encodeURIComponent(body)}`;
}

export function buildAllBugsGitHubIssueUrl(entries: BugReportEntry[]): string {
  const title = `[Bug Batch] ${entries.length} Logged Issues`;
  const body = entries.slice(0, 10).map(buildBugShareText).join('\n\n---\n\n');
  return `https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker/issues/new?title=${encodeURIComponent(
    title
  )}&body=${encodeURIComponent(body)}`;
}

export function buildBugMailtoUrl(entry: BugReportEntry): string {
  const dateStr = entry.occurredOn || entry.createdAt.slice(0, 10);
  const subject = `[Scorpio Daily Expense Tracker][Bug][${entry.area}] ${dateStr} - ${entry.description.slice(0, 45)}`;
  const body = buildBugShareText(entry);
  return `mailto:arya4it@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildAllBugsMailtoUrl(entries: BugReportEntry[]): string {
  const subject = `[Scorpio Daily Expense Tracker][Bug Batch] ${entries.length} Logged Issues`;
  const body = entries.slice(0, 10).map(buildBugShareText).join('\n\n---\n\n');
  return `mailto:arya4it@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function markBugsShared(ids: string[]): void {
  try {
    const idSet = new Set(ids);
    const updated = getBugReports().map(r => (idSet.has(r.id) ? { ...r, sharedToGitHub: true } : r));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
}

export function mergeBugReports(incoming: BugReportEntry[]): void {
  if (!incoming?.length) return;
  try {
    const local = getBugReports();
    const map = new Map<string, BugReportEntry>();
    for (const item of local) map.set(item.id, item);
    for (const item of incoming) {
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, item);
      } else {
        map.set(item.id, {
          ...existing,
          status: existing.status === 'Resolved' || item.status === 'Resolved' ? 'Resolved' : 'Open',
          sharedToGitHub: existing.sharedToGitHub || item.sharedToGitHub
        });
      }
    }
    const merged = Array.from(map.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 50);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
}

export async function syncResolvedBugsFromGitHub(): Promise<boolean> {
  try {
    const res = await fetch(
      'https://api.github.com/repos/JustArya4it/Scorpio-Daily-Expense-Tracker/issues?state=closed&per_page=30'
    );
    if (!res.ok) return false;
    const closedIssues = (await res.json()) as Array<{ title?: string; body?: string }>;
    if (!Array.isArray(closedIssues) || closedIssues.length === 0) return false;

    const current = getBugReports();
    let changed = false;
    const updated = current.map(bug => {
      if (bug.status === 'Resolved') return bug;
      const snippet = bug.description.slice(0, 35).toLowerCase();
      const matched = closedIssues.some(issue => {
        const hay = `${issue.title || ''} ${issue.body || ''}`.toLowerCase();
        return (bug.id && hay.includes(bug.id.toLowerCase())) || (snippet && hay.includes(snippet));
      });
      if (matched) {
        changed = true;
        return { ...bug, status: 'Resolved' as const };
      }
      return bug;
    });
    if (changed) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    }
    return changed;
  } catch {
    return false;
  }
}
