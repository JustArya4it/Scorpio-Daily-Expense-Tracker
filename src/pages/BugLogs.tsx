import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  Bug,
  Share2,
  UploadCloud,
  Trash2,
  Download,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  X
} from 'lucide-react';
import {
  buildAllBugsMailtoUrl,
  buildBugMailtoUrl,
  buildBugShareText,
  clearBugReports,
  deleteBugReport,
  exportBugReportsJson,
  getBugReports,
  hydrateBugReportsFromPreferences,
  markBugsShared,
  syncResolvedBugsFromGitHub,
  type BugReportEntry
} from '../utils/bugLogger';
import { BugReportModal } from '../components/common/BugReportModal';

export const BugLogs: React.FC = () => {
  const [reports, setReports] = useState<BugReportEntry[]>(() => getBugReports());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Destination & Privacy Consent Dialog state
  const [pendingGitHubTarget, setPendingGitHubTarget] = useState<BugReportEntry[] | null>(null);
  const [dialogConsent, setDialogConsent] = useState(false);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<BugReportEntry | null>(null);

  const refresh = () => setReports(getBugReports());

  useEffect(() => {
    hydrateBugReportsFromPreferences().then(hydrated => {
      if (hydrated) refresh();
    });
    syncResolvedBugsFromGitHub().then(changed => {
      if (changed) refresh();
    });
  }, []);

  const handleShare = async (entry: BugReportEntry) => {
    const text = buildBugShareText(entry);
    if (Capacitor.isNativePlatform()) {
      try {
        let fileUri: string | undefined;
        if (entry.screenshotDataUrl) {
          const base64Data = entry.screenshotDataUrl.split(',')[1];
          if (base64Data) {
            const saved = await Filesystem.writeFile({
              path: `bug-screenshot-${entry.id}.jpg`,
              data: base64Data,
              directory: Directory.Cache
            });
            fileUri = saved.uri;
          }
        }
        await Share.share({
          title: `Scorpio Bug Report (${entry.area})`,
          text,
          ...(fileUri ? { url: fileUri } : {})
        });
        return;
      } catch {
        // fallback below
      }
    }
    if (navigator.share) {
      try {
        const shareData: ShareData = { title: `Scorpio Bug Report (${entry.area})`, text };
        if (entry.screenshotDataUrl) {
          const res = await fetch(entry.screenshotDataUrl);
          const blob = await res.blob();
          const file = new File([blob], `bug-screenshot-${entry.id}.jpg`, { type: blob.type || 'image/jpeg' });
          if (navigator.canShare?.({ files: [file] })) {
            shareData.files = [file];
          }
        }
        await navigator.share(shareData);
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(text).catch(() => {});
  };

  const handleExport = () => {
    const blob = new Blob([exportBugReportsJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scorpio-bug-reports-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openGitHubConfirm = (entries: BugReportEntry[]) => {
    setDialogConsent(false);
    setPendingGitHubTarget(entries);
  };

  const confirmAndOpenGitHub = () => {
    if (!pendingGitHubTarget || !dialogConsent) return;
    const url =
      pendingGitHubTarget.length === 1
        ? buildBugMailtoUrl(pendingGitHubTarget[0])
        : buildAllBugsMailtoUrl(pendingGitHubTarget);
    markBugsShared(pendingGitHubTarget.map(e => e.id));
    setPendingGitHubTarget(null);
    refresh();
    window.location.href = url;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Bug className="w-6 h-6 text-rose-500" />
            Bug & Diagnostic Logs
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Auto-synced with Google Drive. Review, share, or send to GitHub.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm"
          >
            + Report Bug
          </button>
          {reports.length > 0 && (() => {
            const unsharedReports = reports.filter(r => !r.sharedToGitHub);
            return (
              <>
                {unsharedReports.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openGitHubConfirm(unsharedReports)}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    Send All to GitHub ({unsharedReports.length})
                  </button>
                )}
              <button
                type="button"
                onClick={handleExport}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  clearBugReports();
                  refresh();
                }}
                className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear All
              </button>
              </>
            );
          })()}
        </div>
      </div>

      {reports.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <Bug className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Bugs Logged Yet</p>
          <p className="text-xs text-slate-400">
            Tap the Bug icon in the top bar or "+ Report Bug" above whenever something goes wrong.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map(r => {
            const isExpanded = expandedId === r.id;
            return (
              <div
                key={r.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.status === 'Resolved'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {r.status || 'Open'}
                      </span>
                      {r.sharedToGitHub && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                          Shared
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                        {r.area}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {r.reporterName ? `By: ${r.reporterName} · ` : ''}
                        {r.occurredOn ? `Occurred: ${r.occurredOn} · ` : ''}
                        {new Date(r.createdAt).toLocaleString()} · {r.route || '/'}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{r.description}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleShare(r)}
                      title="Share bug"
                      className={`p-1.5 rounded-lg transition ${
                        r.sharedToGitHub
                          ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openGitHubConfirm([r])}
                      title={r.sharedToGitHub ? 'Already sent to GitHub (send again)' : 'Send to GitHub'}
                      className={`p-1.5 rounded-lg transition ${
                        r.sharedToGitHub
                          ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <UploadCloud className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteEntry(r)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 transition"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : r.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 transition"
                      title="Toggle diagnostics"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5 overflow-x-auto">
                    <div>
                      <strong>Recent Errors ({r.recentErrors.length}):</strong>
                      {r.recentErrors.length > 0 ? (
                        <div className="mt-1 space-y-1">
                          {r.recentErrors.map((err, idx) => (
                            <div
                              key={idx}
                              className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[10px] truncate"
                              title={err}
                            >
                              {err}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span> None</span>
                      )}
                    </div>
                    <p>
                      <strong>Last OCR:</strong>{' '}
                      {r.lastOcr
                        ? `${r.lastOcr.fileName} (${r.lastOcr.isPaymentReceipt ? 'Receipt' : 'Non-receipt'}) — ${r.lastOcr.rawText.slice(0, 200)}`
                        : 'None'}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Destination & Privacy Consent Dialog */}
      {pendingGitHubTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 text-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                Confirm GitHub Sync
              </h3>
              <button
                type="button"
                onClick={() => setPendingGitHubTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                Destination: <span className="text-indigo-600 dark:text-indigo-400 break-all">arya4it@gmail.com</span>
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Your personal expense, bill, and health records are <strong>NOT</strong> shared—only the selected bug report diagnostics ({pendingGitHubTarget.length}{' '}
                {pendingGitHubTarget.length === 1 ? 'issue' : 'issues'}) will be sent to your email.
              </p>
            </div>
            <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={dialogConsent}
                onChange={e => setDialogConsent(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>I consent to send these diagnostic details to arya4it@gmail.com.</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingGitHubTarget(null)}
                className="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!dialogConsent}
                onClick={confirmAndOpenGitHub}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white text-xs font-bold"
              >
                Confirm & Send Email
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {pendingDeleteEntry && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingDeleteEntry(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Delete Bug Report?</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  This will permanently remove &ldquo;{pendingDeleteEntry.area}&rdquo; from your local bug logs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingDeleteEntry(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteEntry(null)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteBugReport(pendingDeleteEntry.id);
                  setPendingDeleteEntry(null);
                  refresh();
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <BugReportModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          refresh();
        }}
      />
    </div>
  );
};
