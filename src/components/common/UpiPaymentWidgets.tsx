import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  ExternalLink,
  QrCode,
  Smartphone
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency } from '../../utils/formatters';
import {
  getInstalledUpiApps,
  launchUpiPayment,
  type InstalledUpiApp
} from '../../services/upiService';
import {
  buildUpiUri,
  parseBankOrUpiText,
  parseUpiUri,
  type ParsedBankOrUpiDetails,
  type ParsedUpiUri
} from '../../utils/upiParser';
import {
  loadDefaultUpiApp,
  saveDefaultUpiApp,
  type UpiAppPreference
} from '../../utils/upiPreferences';
import { UpiQrScannerModal } from './UpiQrScannerModal';

export interface UpiNotice {
  text: string;
  type: 'info' | 'success' | 'error';
}

interface UpiSmsQuickFillProps {
  initialText?: string;
  placeholder?: string;
  buttonLabel?: string;
  onAutoFill: (details: ParsedBankOrUpiDetails, parsedUri: ParsedUpiUri | null) => void;
  onNotify?: (notice: UpiNotice) => void;
}

export const UpiSmsQuickFill: React.FC<UpiSmsQuickFillProps> = ({
  initialText = '',
  placeholder = 'Paste ICICI / Bank SMS or UPI receipt text (e.g. Acct XX123 debited for Rs 450.00 on 03-Dec-26; STORE credited. UPI:6337...)',
  buttonLabel = 'Auto-Fill Fields',
  onAutoFill,
  onNotify
}) => {
  const [open, setOpen] = useState(false);
  const [smsText, setSmsText] = useState(initialText);

  useEffect(() => {
    if (initialText) {
      setSmsText(initialText);
    }
  }, [initialText]);

  const handleParse = () => {
    if (!smsText.trim()) return;
    const parsed = parseBankOrUpiText(smsText);
    const parsedUri = parseUpiUri(smsText);
    onAutoFill(parsed, parsedUri);

    if (onNotify) {
      onNotify({
        text: parsed.amount
          ? `Extracted ₹${parsed.amount}${parsed.payee ? ` • ${parsed.payee}` : ''}${parsed.upiRef ? ` (Ref: ${parsed.upiRef})` : ''}`
          : 'Parsed available details. Please verify the amount.',
        type: parsed.amount ? 'success' : 'info'
      });
    }
    setOpen(false);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition"
      >
        <span className="flex items-center gap-2">
          <ClipboardPaste className="w-3.5 h-3.5 text-emerald-500" />
          Paste ICICI Bank SMS / UPI Receipt Text
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-400" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400" />
        )}
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-1 space-y-2 border-t border-slate-200/70 dark:border-slate-700/60">
          <textarea
            rows={3}
            value={smsText}
            onChange={e => setSmsText(e.target.value)}
            placeholder={placeholder}
            className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleParse}
              disabled={!smsText.trim()}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-40 transition"
            >
              {buttonLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface UpiPaySectionProps {
  amount: number;
  defaultNote?: string;
  initialUpiId?: string;
  initialPayeeName?: string;
  defaultExpanded?: boolean;
  accentColor?: 'emerald' | 'rose' | 'amber';
  actionLabel?: string;
  confirmLabel?: string;
  onQrOrUriParsed?: (parsed: ParsedUpiUri) => void;
  onPayeeNameChange?: (name: string) => void;
  onPaymentSuccess: (info: {
    txnRef?: string;
    upiId: string;
    payeeLabel: string;
    amount: number;
  }) => Promise<void> | void;
  onNotify?: (notice: UpiNotice) => void;
}

const THEME_STYLES: Record<
  NonNullable<UpiPaySectionProps['accentColor']>,
  {
    wrapper: string;
    header: string;
    divider: string;
    icon: string;
    qrBtn: string;
    primaryBtn: string;
    defaultLink: string;
  }
> = {
  emerald: {
    wrapper: 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/25',
    header: 'text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/30',
    divider: 'border-emerald-200/70 dark:border-emerald-900/60',
    icon: 'text-emerald-600 dark:text-emerald-400',
    qrBtn: 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60',
    primaryBtn: 'bg-emerald-600 hover:bg-emerald-700',
    defaultLink: 'text-emerald-600 dark:text-emerald-400'
  },
  rose: {
    wrapper: 'border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/25',
    header: 'text-rose-800 dark:text-rose-300 hover:bg-rose-100/50 dark:hover:bg-rose-900/30',
    divider: 'border-rose-200/70 dark:border-rose-900/60',
    icon: 'text-rose-600 dark:text-rose-400',
    qrBtn: 'border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/60',
    primaryBtn: 'bg-rose-600 hover:bg-rose-700',
    defaultLink: 'text-rose-600 dark:text-rose-400'
  },
  amber: {
    wrapper: 'border-amber-200 dark:border-amber-900/70 bg-amber-50/50 dark:bg-amber-950/25',
    header: 'text-amber-800 dark:text-amber-300 hover:bg-amber-100/50 dark:hover:bg-amber-900/30',
    divider: 'border-amber-200/70 dark:border-amber-900/60',
    icon: 'text-amber-600 dark:text-amber-400',
    qrBtn: 'border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/60',
    primaryBtn: 'bg-amber-600 hover:bg-amber-700',
    defaultLink: 'text-amber-600 dark:text-amber-400'
  }
};

export const UpiPaySection: React.FC<UpiPaySectionProps> = ({
  amount,
  defaultNote = '',
  initialUpiId = '',
  initialPayeeName = '',
  defaultExpanded = false,
  accentColor = 'emerald',
  actionLabel,
  confirmLabel = 'Yes, Paid — Save',
  onQrOrUriParsed,
  onPayeeNameChange,
  onPaymentSuccess,
  onNotify
}) => {
  const { user } = useAuth();
  const styles = THEME_STYLES[accentColor];

  const [isOpen, setIsOpen] = useState(defaultExpanded);
  const [upiId, setUpiId] = useState(initialUpiId);
  const [payeeName, setPayeeName] = useState(initialPayeeName);
  const [installedApps, setInstalledApps] = useState<InstalledUpiApp[]>([]);
  const [selectedPkg, setSelectedPkg] = useState('');
  const [defaultPref, setDefaultPref] = useState<UpiAppPreference | null>(() =>
    loadDefaultUpiApp(user.email)
  );
  const didInitRef = useRef(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [awaitingConfirm, setAwaitingConfirm] = useState<{
    amount: number;
    payeeLabel: string;
    txnRef?: string;
    upiId: string;
  } | null>(null);

  useEffect(() => {
    if (initialUpiId) {
      setUpiId(initialUpiId);
      setIsOpen(true);
    }
  }, [initialUpiId]);

  useEffect(() => {
    if (initialPayeeName) {
      setPayeeName(initialPayeeName);
    }
  }, [initialPayeeName]);

  useEffect(() => {
    const saved = loadDefaultUpiApp(user.email);
    setDefaultPref(saved);

    if (!didInitRef.current) {
      getInstalledUpiApps().then((apps) => {
        setInstalledApps(apps);
        didInitRef.current = true;
        if (saved && apps.some(a => a.packageName === saved.packageName)) {
          setSelectedPkg(saved.packageName);
        } else {
          setSelectedPkg('');
        }
      });
    }
  }, [user.email]);

  const applyUri = (parsed: ParsedUpiUri) => {
    setUpiId(parsed.payeeAddress);
    if (parsed.payeeName) {
      setPayeeName(parsed.payeeName);
      onPayeeNameChange?.(parsed.payeeName);
    }
    onQrOrUriParsed?.(parsed);
    onNotify?.({
      text: `Loaded UPI details for ${parsed.payeeName || parsed.payeeAddress}`,
      type: 'success'
    });
  };

  const handleUpiInput = (raw: string) => {
    const parsed = parseUpiUri(raw);
    if (parsed) {
      applyUri(parsed);
      return;
    }
    setUpiId(raw);
  };

  const handleLaunchPay = async () => {
    if (isNaN(amount) || amount <= 0) {
      onNotify?.({ text: 'Please enter a valid Amount before launching UPI.', type: 'error' });
      return;
    }
    const trimmed = upiId.trim();
    if (!trimmed || !trimmed.includes('@')) {
      onNotify?.({
        text: 'Enter a valid Payee UPI ID (e.g. shop@icici) or scan a UPI QR code.',
        type: 'error'
      });
      return;
    }

    setLaunching(true);
    setAwaitingConfirm(null);

    const payeeDisplay = payeeName.trim() || trimmed;
    const upiUrl = buildUpiUri({
      payeeAddress: trimmed,
      payeeName: payeeDisplay,
      amount,
      note: defaultNote.trim() || `Paid to ${payeeDisplay}`
    });

    try {
      const res = await launchUpiPayment({
        upiUrl,
        packageName: selectedPkg || undefined
      });

      if (!res.launched) {
        onNotify?.({
          text: res.message || 'Could not launch a UPI app on this device.',
          type: 'error'
        });
        return;
      }

      if (res.status === 'SUCCESS') {
        const ref = res.txnId || res.approvalRefNo || res.txnRef;
        await onPaymentSuccess({
          txnRef: ref,
          upiId: trimmed,
          payeeLabel: payeeDisplay,
          amount
        });
        return;
      }

      if (res.status === 'FAILURE') {
        onNotify?.({
          text: 'UPI payment was cancelled or failed in the bank app. Record was not saved.',
          type: 'error'
        });
        return;
      }

      setAwaitingConfirm({
        amount,
        payeeLabel: payeeDisplay,
        txnRef: res.txnId || res.approvalRefNo || res.txnRef,
        upiId: trimmed
      });
    } finally {
      setLaunching(false);
    }
  };

  return (
    <>
      {awaitingConfirm && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 space-y-2.5">
          <p className="text-xs font-bold text-emerald-900 dark:text-emerald-100">
            Returned from UPI App — Did your payment of {formatCurrency(awaitingConfirm.amount)} to{' '}
            {awaitingConfirm.payeeLabel} succeed?
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                const payload = awaitingConfirm;
                setAwaitingConfirm(null);
                await onPaymentSuccess(payload);
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
            >
              {confirmLabel}
            </button>
            <button
              type="button"
              onClick={() => setAwaitingConfirm(null)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700"
            >
              Not Paid / Edit
            </button>
          </div>
        </div>
      )}

      <div className={`rounded-2xl border overflow-hidden ${styles.wrapper}`}>
        <button
          type="button"
          onClick={() => setIsOpen(prev => !prev)}
          className={`w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold transition ${styles.header}`}
        >
          <span className="flex items-center gap-2">
            <Smartphone className={`w-4 h-4 ${styles.icon}`} />
            Pay via ICICI iMobile / UPI App & Auto-Record
          </span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {isOpen && (
          <div className={`px-3.5 pb-3.5 pt-2 space-y-3 border-t ${styles.divider}`}>
            <div className="flex gap-2">
              <input
                type="text"
                value={upiId}
                onChange={e => handleUpiInput(e.target.value)}
                placeholder="Payee UPI ID (e.g. shop@icici) or upi:// link"
                className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={() => setIsQrOpen(true)}
                className={`px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border text-xs font-bold flex items-center gap-1.5 shrink-0 ${styles.qrBtn}`}
              >
                <QrCode className="w-4 h-4" />
                Scan QR
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={payeeName}
                onChange={e => {
                  setPayeeName(e.target.value);
                  onPayeeNameChange?.(e.target.value);
                }}
                placeholder="Payee Name (optional)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none"
              />

              {installedApps.length > 0 ? (
                <select
                  value={selectedPkg}
                  onChange={e => setSelectedPkg(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none"
                >
                  <option value="">Always Ask (Choose UPI App)</option>
                  {installedApps.map(app => (
                    <option key={app.packageName} value={app.packageName}>
                      {app.label}
                      {defaultPref?.packageName === app.packageName ? ' (Default)' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 flex items-center">
                  Choose UPI app when paying
                </div>
              )}
            </div>

            {installedApps.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
                <span className="text-slate-500 dark:text-slate-400">
                  {defaultPref
                    ? `Default pre-selected: ${defaultPref.label}`
                    : 'Default: Always ask which UPI app to use'}
                </span>
                <div className="flex items-center gap-2">
                  {selectedPkg && defaultPref?.packageName !== selectedPkg && (
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = installedApps.find(a => a.packageName === selectedPkg);
                        if (!chosen) return;
                        const pref: UpiAppPreference = {
                          packageName: chosen.packageName,
                          label: chosen.label
                        };
                        saveDefaultUpiApp(user.email, pref);
                        setDefaultPref(pref);
                        onNotify?.({
                          text: `${chosen.label} saved as default UPI app (pre-selected only; will never auto-open).`,
                          type: 'success'
                        });
                      }}
                      className={`font-bold hover:underline ${styles.defaultLink}`}
                    >
                      Set as Default
                    </button>
                  )}
                  {defaultPref && (
                    <button
                      type="button"
                      onClick={() => {
                        saveDefaultUpiApp(user.email, null);
                        setDefaultPref(null);
                        setSelectedPkg('');
                        onNotify?.({
                          text: 'Default UPI app cleared — Android will ask you to choose each time.',
                          type: 'info'
                        });
                      }}
                      className="font-semibold text-slate-500 hover:text-red-500 transition"
                    >
                      Clear Default
                    </button>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={launching}
              onClick={handleLaunchPay}
              className={`w-full py-2.5 rounded-xl text-white text-xs font-bold shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50 ${styles.primaryBtn}`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {launching
                ? 'Waiting for UPI App...'
                : actionLabel ||
                  `Pay ${amount > 0 ? formatCurrency(amount) : '₹0'} via UPI & Record`}
            </button>

            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Tip: If you paid directly inside ICICI iMobile or another UPI app, tap{' '}
              <strong>Share → Scorpio Finance</strong> on your confirmation screenshot to auto-log it.
            </p>
          </div>
        )}
      </div>

      <UpiQrScannerModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        onDetected={applyUri}
      />
    </>
  );
};
