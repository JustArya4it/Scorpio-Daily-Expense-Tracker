import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import html2canvas from 'html2canvas';
import { Bug, X, Copy, Download, CheckCircle2, Share2, ExternalLink, ImagePlus, Camera } from 'lucide-react';
import {
  buildBugShareText,
  buildGitHubIssueUrl,
  exportBugReportsJson,
  getDiagnosticsSnapshot,
  saveBugReport,
  type BugReportEntry
} from '../../utils/bugLogger';
import { registerBackHandler } from '../../utils/backNavigation';
import { useAuth } from '../../context/AuthContext';

interface BugReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultArea?: string;
  contextLabel?: string;
}

const BUG_AREAS = [
  'OCR / Receipt Scan',
  'Expenses',
  'Bills',
  'Health',
  'Drive Sync',
  'UI / Layout',
  'Other'
];

function detectAreaFromRoute(): string {
  if (typeof window === 'undefined') return 'Other';
  const path = (window.location.hash || window.location.pathname || '').toLowerCase();
  if (path.includes('expense')) return 'Expenses';
  if (path.includes('bill')) return 'Bills';
  if (path.includes('health')) return 'Health';
  if (path.includes('vault')) return 'OCR / Receipt Scan';
  if (path.includes('settings')) return 'Drive Sync';
  return 'Other';
}

export const BugReportModal: React.FC<BugReportModalProps> = ({
  isOpen,
  onClose,
  defaultArea,
  contextLabel
}) => {
  const { user } = useAuth();
  const [area, setArea] = useState(defaultArea || detectAreaFromRoute());
  const [occurredOn, setOccurredOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | undefined>(undefined);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [lastSavedEntry, setLastSavedEntry] = useState<BugReportEntry | null>(null);
  const [shareConsent, setShareConsent] = useState(false);
  const [copied, setCopied] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const captureScreen = async (): Promise<string | undefined> => {
    try {
      const canvas = await html2canvas(document.body, {
        useCORS: true,
        logging: false,
        scale: 1,
        ignoreElements: el => el.getAttribute('data-bug-modal') === 'true'
      });
      return canvas.toDataURL('image/jpeg', 0.72);
    } catch {
      return undefined;
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setArea(defaultArea || detectAreaFromRoute());
    setOccurredOn(new Date().toISOString().slice(0, 10));
    setScreenshotDataUrl(undefined);
    setPreviewOpen(false);
    setLastSavedEntry(null);
    setShareConsent(false);
    setCopied(false);

    // Capture current screen once when modal opens
    let cancelled = false;
    setCapturing(true);
    captureScreen()
      .then(dataUrl => {
        if (!cancelled && dataUrl) {
          setScreenshotDataUrl(dataUrl);
        }
      })
      .finally(() => {
        if (!cancelled) setCapturing(false);
      });

    const unregister = registerBackHandler('bug-report-modal', () => onCloseRef.current());
    return () => {
      cancelled = true;
      unregister();
    };
  }, [isOpen, defaultArea]);

  if (!isOpen) return null;

  const snap = getDiagnosticsSnapshot();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    const entry = saveBugReport({
      area,
      description,
      contextLabel,
      occurredOn,
      screenshotDataUrl,
      reporterName: user?.name || 'Guest',
      reporterEmail: user?.email || undefined
    });
    setLastSavedEntry(entry);
    setDescription('');
    setScreenshotDataUrl(undefined);
  };

  const handleScreenshotChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshotDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleShareBug = async () => {
    if (!lastSavedEntry || !shareConsent) return;
    const text = buildBugShareText(lastSavedEntry);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Scorpio Bug Report (${lastSavedEntry.area})`,
          text
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(exportBugReportsJson());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([exportBugReportsJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scorpio-bug-reports-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return createPortal(
    <div data-bug-modal="true" className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-slate-900 animate-fadeIn safe-area-pt safe-area-pb">
      <div className="w-full h-full flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
          <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bug className="w-4 h-4 text-rose-500" />
            Report Bug / Feedback
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
          {contextLabel && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              Context: {contextLabel}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Area
              </label>
              <select
                value={area}
                onChange={e => setArea(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
              >
                {BUG_AREAS.map(a => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Date of Issue
              </label>
              <input
                type="date"
                value={occurredOn}
                onChange={e => setOccurredOn(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Attach Screenshot (Optional)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer hover:border-rose-400 hover:bg-rose-50/50 dark:hover:bg-slate-800 transition">
                <ImagePlus className="w-4 h-4 text-rose-500 shrink-0" />
                <span>{screenshotDataUrl ? 'Screenshot attached — Change' : 'Upload screenshot'}</span>
                <input type="file" accept="image/*" onChange={handleScreenshotChange} className="hidden" />
              </label>
              <button
                type="button"
                disabled={capturing}
                title="Capture screenshot"
                aria-label="Capture screenshot"
                onClick={async () => {
                  setCapturing(true);
                  try {
                    const dataUrl = await captureScreen();
                    if (dataUrl) setScreenshotDataUrl(dataUrl);
                  } finally {
                    setCapturing(false);
                  }
                }}
                className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 transition shrink-0"
              >
                <Camera className={`w-4 h-4 ${capturing ? 'animate-pulse text-rose-500' : ''}`} />
              </button>
            </div>
            {screenshotDataUrl && (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="mt-2 block text-left"
                title="Tap to view full screenshot"
              >
                <img
                  src={screenshotDataUrl}
                  alt="Bug screenshot preview"
                  className="max-h-28 rounded-lg border border-slate-200 dark:border-slate-700 object-contain hover:opacity-90 transition"
                />
                <span className="text-[10px] text-slate-400">Tap image to preview</span>
              </button>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              What happened? *
            </label>
            <textarea
              rows={3}
              required
              autoFocus
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="e.g. Scanned ICICI receipt but amount or Pay To was not filled..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
            <p className="font-bold text-slate-700 dark:text-slate-300">Auto-captured diagnostics:</p>
            <p>Route: {snap.route || '/'}</p>
            <p>Recent errors: {snap.recentErrors.length}</p>
            <p>
              Last OCR scan:{' '}
              {snap.lastOcr
                ? `${snap.lastOcr.fileName} (${snap.lastOcr.isPaymentReceipt ? 'Receipt' : 'Non-receipt'})`
                : 'None'}
            </p>
          </div>

          {lastSavedEntry && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Bug logged! You can share it or open a GitHub Issue below.
              </div>
              <label className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={shareConsent}
                  onChange={e => setShareConsent(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  I consent to share these diagnostic details (route, error logs, and OCR text).
                </span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!shareConsent}
                  onClick={handleShareBug}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[11px] font-bold flex items-center gap-1 transition"
                >
                  <Share2 className="w-3 h-3" />
                  Share Bug
                </button>
                <a
                  href={shareConsent ? buildGitHubIssueUrl(lastSavedEntry) : undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={e => {
                    if (!shareConsent) e.preventDefault();
                  }}
                  className={`px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold flex items-center gap-1 transition ${
                    !shareConsent ? 'opacity-40 pointer-events-none' : ''
                  }`}
                >
                  <ExternalLink className="w-3 h-3" />
                  Open on GitHub
                </a>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyJson}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 hover:bg-slate-200"
              >
                <Copy className="w-3 h-3" />
                {copied ? 'Copied' : 'Copy JSON'}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold flex items-center gap-1 hover:bg-slate-200"
              >
                <Download className="w-3 h-3" />
                Export
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm"
              >
                Log Bug
              </button>
            </div>
          </div>
        </form>
      </div>
      {previewOpen && screenshotDataUrl && (
        <div
          onClick={() => setPreviewOpen(false)}
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
        >
          <img
            src={screenshotDataUrl}
            alt="Full bug screenshot"
            className="max-w-full max-h-full rounded-xl object-contain"
          />
        </div>
      )}
    </div>,
    document.body
  );
};
