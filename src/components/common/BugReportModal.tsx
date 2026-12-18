import React, { useEffect, useState } from 'react';
import { Bug, X, Copy, Download, CheckCircle2 } from 'lucide-react';
import {
  exportBugReportsJson,
  getDiagnosticsSnapshot,
  saveBugReport
} from '../../utils/bugLogger';
import { registerBackHandler } from '../../utils/backNavigation';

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

export const BugReportModal: React.FC<BugReportModalProps> = ({
  isOpen,
  onClose,
  defaultArea = 'Other',
  contextLabel
}) => {
  const [area, setArea] = useState(defaultArea);
  const [description, setDescription] = useState('');
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setArea(defaultArea);
    setSaved(false);
    setCopied(false);
    return registerBackHandler('bug-report-modal', onClose);
  }, [isOpen, defaultArea, onClose]);

  if (!isOpen) return null;

  const snap = getDiagnosticsSnapshot();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    saveBugReport({ area, description, contextLabel });
    setSaved(true);
    setDescription('');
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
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

          {saved && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Bug logged! You can export or copy the JSON below to share it.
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
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm"
            >
              Log Bug
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
