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
const MAX_BREADCRUMBS = 12;
const MAX_ERRORS = 10;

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
    return raw ? (JSON.parse(raw) as BugReportEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveBugReport(params: {
  area: string;
  description: string;
  contextLabel?: string;
}): BugReportEntry {
  const snap = getDiagnosticsSnapshot();
  const entry: BugReportEntry = {
    id: `bug-${Date.now()}`,
    createdAt: new Date().toISOString(),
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota errors
  }
  return entry;
}

export function exportBugReportsJson(): string {
  return JSON.stringify(getBugReports(), null, 2);
}
