import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ShieldCheck, CheckCircle2, XCircle, X, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDatabase } from '../../context/DatabaseContext';
import type { GrantedFamilyShare } from '../../types';
import {
  buildPrivacySafeFamilySummary,
  pushLocalConsentConfirmation,
  removeLocalPermissionRequest
} from '../../utils/familySharing';
import { publishFamilySummaryToDrive } from '../../services/googleDrive';

export const FamilyPermissionRequestModal: React.FC = () => {
  const { user, accessToken, loginWithGoogle } = useAuth();
  const {
    db,
    budgetConfig,
    familyConfig,
    updateFamilyConfig,
    incomingPermissionRequest,
    dismissIncomingPermissionRequest,
    isOnline
  } = useDatabase();

  const expenses = useLiveQuery(() => db.expenses.toArray(), [db]) || [];
  const [includeBudget, setIncludeBudget] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!incomingPermissionRequest) return null;

  const req = incomingPermissionRequest;

  const handleDeny = () => {
    dismissIncomingPermissionRequest(req);
  };

  const handleAgree = async () => {
    if (user.isGuest) {
      await loginWithGoogle();
      return;
    }

    setIsSubmitting(true);
    try {
      const viewerEmail = req.requesterEmail.toLowerCase().trim();
      const newShare: GrantedFamilyShare = {
        id: `${Date.now()}`,
        viewerEmail,
        viewerName: req.requesterName,
        relationship: req.relationship || 'Family',
        agreed: true,
        agreedAt: new Date().toISOString(),
        includeBudgetStatus: includeBudget
      };

      const nextShares = [
        newShare,
        ...familyConfig.grantedShares.filter(s => s.viewerEmail.toLowerCase() !== viewerEmail)
      ];

      let summaryFileId = familyConfig.summaryFileId;
      let finalShares = nextShares;

      if (accessToken && isOnline) {
        try {
          const res = await publishFamilySummaryToDrive(
            user.email,
            user.name,
            accessToken,
            expenses,
            budgetConfig,
            nextShares
          );
          summaryFileId = res.fileId;
          finalShares = res.updatedShares;
        } catch (err) {
          console.warn('Could not publish Drive summary from modal:', err);
        }
      }

      // Build and push local confirmation if both accounts are tested on same device
      const summary = buildPrivacySafeFamilySummary(
        user.email,
        user.name,
        expenses,
        budgetConfig,
        finalShares
      );
      pushLocalConsentConfirmation(viewerEmail, summary);
      removeLocalPermissionRequest(user.email, viewerEmail);

      updateFamilyConfig({
        ...familyConfig,
        summaryFileId,
        grantedShares: finalShares
      });

      dismissIncomingPermissionRequest(req);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Mobile Slide-Up Handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                Permission Request
              </h3>
              <p className="text-[11px] text-slate-500">Family & Friends Expense Summary</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDeny}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
            <div className="w-11 h-11 rounded-full bg-emerald-600 text-white font-black flex items-center justify-center text-base shrink-0">
              {(req.requesterName || req.requesterEmail).charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                  {req.requesterName}
                </p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300">
                  {req.relationship}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">{req.requesterEmail}</p>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <strong>{req.requesterName}</strong> wants to view your <strong>monthly & yearly expense summary</strong> (total spend, categories, health spend). Receipt photos, personal notes, loans, and deposits stay private.
          </p>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 cursor-pointer min-h-[44px]">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Also share Under/Over Budget status
            </span>
            <input
              type="checkbox"
              checked={includeBudget}
              onChange={e => setIncludeBudget(e.target.checked)}
              className="w-4 h-4 accent-emerald-600"
            />
          </label>

          {/* Two Simple Buttons: Deny or Agree */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={handleDeny}
              disabled={isSubmitting}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              <XCircle className="w-4 h-4 text-rose-500" />
              Deny
            </button>

            <button
              type="button"
              onClick={handleAgree}
              disabled={isSubmitting}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition"
            >
              {user.isGuest ? (
                <>
                  <LogIn className="w-4 h-4" />
                  Sign In & Agree
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  {isSubmitting ? 'Sharing...' : 'Agree & Allow'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
