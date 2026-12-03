import React, { useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, X, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDatabase } from '../../context/DatabaseContext';
import { formatDate } from '../../utils/formatters';
import { UserAvatar } from './UserAvatar';
import { normalizeEmail } from '../../utils/familyMessages';

export const FamilyPermissionRequestModal: React.FC = () => {
  const { user, loginWithGoogle } = useAuth();
  const {
    incomingPermissionRequest,
    familyAvatars,
    hidePermissionPopupForSession,
    denyPermissionRequest,
    approvePermissionRequest
  } = useDatabase();

  const [includeBudget, setIncludeBudget] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!incomingPermissionRequest) return null;

  const req = incomingPermissionRequest;

  const handleDeny = () => {
    denyPermissionRequest(req);
  };

  const handleAgree = async () => {
    if (user.isGuest) {
      await loginWithGoogle();
      return;
    }

    setIsSubmitting(true);
    try {
      await approvePermissionRequest(req, includeBudget);
    } catch (err: any) {
      console.error('Approval error:', err);
      alert(err?.message || 'Could not approve permission request.');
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
              <p className="text-[11px] text-slate-500">Approve or Deny access to your summary</p>
            </div>
          </div>

          <button
            type="button"
            onClick={hidePermissionPopupForSession}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Remind me later"
            title="Remind me later in Family & Friends"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Approval Form Body */}
        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
            <UserAvatar
              src={req.requesterPicture || familyAvatars[normalizeEmail(req.requesterEmail)]}
              name={req.requesterName || req.requesterEmail}
              sizeClass="w-11 h-11"
              textSizeClass="text-base"
            />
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
              <p className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                Requested: {formatDate(req.requestedAt)}
              </p>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <strong>{req.requesterName}</strong> wants to view your <strong>monthly & yearly expense summary</strong> (totals, categories, health spend). Receipt photos, personal notes, loans, and deposits stay private.
          </p>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 cursor-pointer min-h-[44px]">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Include Under/Over Budget status
            </span>
            <input
              type="checkbox"
              checked={includeBudget}
              onChange={e => setIncludeBudget(e.target.checked)}
              className="w-4 h-4 accent-emerald-600"
            />
          </label>

          {/* Approve / Deny Form Buttons */}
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
                  Sign In & Approve
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  {isSubmitting ? 'Approving...' : 'Approve & Allow'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
