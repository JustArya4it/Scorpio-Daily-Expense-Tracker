import React, { useState } from 'react';
import { Bug, Share2, ExternalLink, Trash2, Download, ChevronDown, ChevronUp, CheckCircle2 } from 'lucide-react';
import {
  buildBugShareText,
  buildGitHubIssueUrl,
  clearBugReports,
  deleteBugReport,
  exportBugReportsJson,
  getBugReports,
  updateBugStatus,
  type BugReportEntry
} from '../utils/bugLogger';
import { BugReportModal } from '../components/common/BugReportModal';

export const BugLogs: React.FC = () => {
  const [reports, setReports] = useState<BugReportEntry[]>(() => getBugReports());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [shareConsent, setShareConsent] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const refresh = () => setReports(getBugReports());

  const handleShare = async (entry: BugReportEntry) => {
    if (!shareConsent) return;
    const text = buildBugShareText(entry);
    if (navigator.share) {
      try {
        await navigator.share({ title: `Scorpio Bug Report (${entry.area})`, text });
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Bug className="w-6 h-6 text-rose-500" />
            Bug & Diagnostic Logs
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Review, share, or open logged issues as GitHub Issues.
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
          {reports.length > 0 && (
            <>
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
          )}
        </div>
      </div>

      {/* Consent Banner */}
      <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 cursor-pointer">
        <input
          type="checkbox"
          checked={shareConsent}
          onChange={e => setShareConsent(e.target.checked)}
          className="mt-0.5 rounded border-amber-400 text-emerald-600 focus:ring-emerald-500"
        />
        <span>
          <strong>Sharing Consent:</strong> I consent to share diagnostic details (route, error logs, and OCR text) when using <em>Share</em> or <em>Open on GitHub</em>.
        </span>
      </label>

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
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                        {r.area}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {r.occurredOn ? `Occurred: ${r.occurredOn} · ` : ''}
                        {new Date(r.createdAt).toLocaleString()} · {r.route || '/'}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{r.description}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const nextStatus = r.status === 'Resolved' ? 'Open' : 'Resolved';
                        updateBugStatus(r.id, nextStatus);
                        refresh();
                      }}
                      title={r.status === 'Resolved' ? 'Reopen bug' : 'Mark as Resolved'}
                      className={`p-1.5 rounded-lg transition ${
                        r.status === 'Resolved'
                          ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40'
                          : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!shareConsent}
                      onClick={() => handleShare(r)}
                      title={shareConsent ? 'Share bug' : 'Accept sharing consent above first'}
                      className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-35 transition"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <a
                      href={shareConsent ? buildGitHubIssueUrl(r) : undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={e => {
                        if (!shareConsent) e.preventDefault();
                      }}
                      title={shareConsent ? 'Open on GitHub' : 'Accept sharing consent above first'}
                      className={`p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition ${
                        !shareConsent ? 'opacity-35 pointer-events-none' : ''
                      }`}
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        deleteBugReport(r.id);
                        refresh();
                      }}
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
