import React, { useEffect, useState } from 'react';
import { CloudDownload, X, ArrowRight, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDatabase } from '../../context/DatabaseContext';

export const SyncToastNotification: React.FC = () => {
  const { syncNotification, dismissSyncNotification } = useDatabase();
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (!syncNotification) {
      setProgress(100);
      return;
    }

    const duration = 7000;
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

  const hasExpenses = syncNotification.stats.newExpenses > 0;
  const hasBills = syncNotification.stats.newBills > 0;
  const hasDeposits = syncNotification.stats.newDeposits > 0;
  const targetLink = hasExpenses ? '/expenses' : hasBills ? '/bills' : hasDeposits ? '/deposits' : null;

  return (
    <div className="fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] sm:w-auto min-w-[320px] max-w-md pointer-events-auto animate-in fade-in slide-in-from-top-4 duration-300">
      <div className="relative overflow-hidden rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-emerald-500/30 dark:border-emerald-500/40 shadow-2xl p-4 text-slate-900 dark:text-white">
        <div className="flex items-start gap-3">
          {/* Animated Icon */}
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
            <CloudDownload className="w-5 h-5 animate-bounce" />
          </div>

          {/* Details */}
          <div className="flex-1 min-w-0 pr-2">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                {syncNotification.title}
              </h4>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300">
                +{syncNotification.stats.totalNew} New
              </span>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 font-medium leading-relaxed">
              {syncNotification.message}
            </p>

            {targetLink && (
              <div className="mt-2.5">
                <Link
                  to={targetLink}
                  onClick={dismissSyncNotification}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 hover:underline"
                >
                  <span>View imported records</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

          {/* Close button */}
          <button
            onClick={dismissSyncNotification}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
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
