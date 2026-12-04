import React, { useEffect, useState } from 'react';
import { CloudDownload, X, ArrowRight, Sparkles, User, BellRing, MessageCircle, Gamepad2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDatabase } from '../../context/DatabaseContext';
import { formatCurrency, formatDate } from '../../utils/formatters';

export const SyncToastNotification: React.FC = () => {
  const { syncNotification, dismissSyncNotification } = useDatabase();
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (!syncNotification) {
      setProgress(100);
      return;
    }

    const duration = 9000; // 9 seconds to comfortably read expense details
    const interval = 50;
    const step = (interval / duration) * 100;

    const timer = setInterval(() => {
      setProgress(prev => {
        if (prev <= 0) {
          clearInterval(timer);
          return 0;
        }
        return prev - step;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [syncNotification]);

  if (!syncNotification) return null;

  const recentExpenses = syncNotification.recentExpenses || [];
  const displayExpenses = recentExpenses.slice(0, 3);
  const remainingCount = Math.max(0, recentExpenses.length - 3);

  const isPermissionRequest = syncNotification.kind === 'permission_request';
  const isLendReminder = syncNotification.kind === 'lend_reminder';
  const isFamilyMessage = syncNotification.kind === 'family_message';
  const isGameInvite = syncNotification.kind === 'game_invite';
  const hasExpenses = syncNotification.stats.newExpenses > 0;
  const hasBills = syncNotification.stats.newBills > 0;
  const hasDeposits = syncNotification.stats.newDeposits > 0;
  const targetLink = syncNotification.actionRoute || (hasExpenses ? '/expenses' : hasBills ? '/bills' : hasDeposits ? '/deposits' : null);

  return (
    <div className="fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 z-50 w-[94%] sm:w-auto min-w-[340px] max-w-lg pointer-events-auto animate-in fade-in slide-in-from-top-4 duration-300">
      <div className="relative overflow-hidden rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-emerald-500/30 dark:border-emerald-500/40 shadow-2xl p-4 text-slate-900 dark:text-white">
        <div className="flex items-start gap-3">
          {/* Animated Icon */}
          <div
            className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
              isLendReminder
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {isLendReminder ? (
              <BellRing className="w-5 h-5 animate-pulse" />
            ) : isFamilyMessage ? (
              <MessageCircle className="w-5 h-5 animate-pulse" />
            ) : isGameInvite ? (
              <Gamepad2 className="w-5 h-5 animate-bounce" />
            ) : (
              <CloudDownload className="w-5 h-5 animate-bounce" />
            )}
          </div>

          {/* Details */}
          <div className="flex-1 min-w-0 pr-1">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                {syncNotification.title}
              </h4>
              {!isPermissionRequest && !isLendReminder && !isFamilyMessage && !isGameInvite && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300">
                  +{syncNotification.stats.totalNew} New
                </span>
              )}
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 font-medium leading-relaxed">
              {syncNotification.message}
            </p>

            {/* List of at least 3 newly synced expenses */}
            {displayExpenses.length > 0 && (
              <div className="mt-2.5 space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  New Expenses Synced ({displayExpenses.length}{remainingCount > 0 ? ` of ${recentExpenses.length}` : ''}):
                </p>

                <div className="space-y-1">
                  {displayExpenses.map((exp, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {exp.category}
                        </span>

                        {exp.notes && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[130px] sm:max-w-[180px]">
                            • {exp.notes}
                          </span>
                        )}

                        {exp.tag && (
                          <span className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 font-bold shrink-0">
                            <User className="w-2.5 h-2.5 text-violet-500" />
                            {exp.tag}
                          </span>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-extrabold text-xs text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(exp.amount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {remainingCount > 0 && (
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium text-right pt-0.5">
                    +{remainingCount} more expense{remainingCount > 1 ? 's' : ''} synced
                  </p>
                )}
              </div>
            )}

            {targetLink && (
              <div className="mt-2.5 pt-1">
                <Link
                  to={targetLink}
                  onClick={dismissSyncNotification}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 hover:underline"
                >
                  <span>
                    {isPermissionRequest
                      ? 'Review & Approve / Deny'
                      : isFamilyMessage
                      ? 'Open Family Chat'
                      : isGameInvite
                      ? 'Play Match Now'
                      : isLendReminder
                      ? 'Open Daily Expenses'
                      : 'View in Expenses'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

          {/* Close button */}
          <button
            onClick={dismissSyncNotification}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progress bar line */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full bg-emerald-500 transition-all duration-75 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};
