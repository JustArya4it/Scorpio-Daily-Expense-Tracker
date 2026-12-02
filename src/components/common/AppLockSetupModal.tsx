import React, { useEffect, useState } from 'react';
import { Fingerprint, KeyRound, ShieldCheck, ShieldOff, X } from 'lucide-react';
import { useAppLock } from '../../context/AppLockContext';
import { PinKeypad } from './PinKeypad';

export type AppLockModalMode = 'setup' | 'change' | 'disable';

interface AppLockSetupModalProps {
  isOpen: boolean;
  mode: AppLockModalMode;
  onClose: () => void;
  onCompleted: (message: string, type?: 'success' | 'error') => void;
}

type Step = 'verify_current' | 'enter_new' | 'confirm_new';

export const AppLockSetupModal: React.FC<AppLockSetupModalProps> = ({
  isOpen,
  mode,
  onClose,
  onCompleted
}) => {
  const {
    config,
    biometricAvailability,
    verifyCurrentPin,
    enablePinLock,
    changePin,
    disableAppLock
  } = useAppLock();

  const [step, setStep] = useState<Step>('enter_new');
  const [pinLength, setPinLength] = useState<4 | 6>(4);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [enableBiometric, setEnableBiometric] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setBusy(false);
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    const configuredLen = config.pinLength === 6 ? 6 : 4;
    setPinLength(mode === 'setup' ? 4 : configuredLen);
    setEnableBiometric(biometricAvailability.available);
    setStep(mode === 'setup' ? 'enter_new' : 'verify_current');
  }, [isOpen, mode, config.pinLength, biometricAvailability.available]);

  if (!isOpen) return null;

  const activePinValue =
    step === 'verify_current' ? currentPin : step === 'enter_new' ? newPin : confirmPin;
  const activeLength = step === 'verify_current' ? (config.pinLength === 6 ? 6 : 4) : pinLength;

  const handleVerifyCurrent = async (candidate: string) => {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'disable') {
        const res = await disableAppLock({ pin: candidate });
        if (!res.ok) {
          setError(res.error || 'Incorrect PIN');
          setCurrentPin('');
          return;
        }
        onCompleted('App Lock disabled.', 'success');
        onClose();
        return;
      }

      const valid = await verifyCurrentPin(candidate);
      if (!valid) {
        setError('Incorrect current PIN');
        setCurrentPin('');
        return;
      }
      setCurrentPin(candidate);
      setStep('enter_new');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmNew = async (candidate: string) => {
    if (candidate !== newPin) {
      setError('PINs do not match. Try again.');
      setConfirmPin('');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (mode === 'setup') {
        const res = await enablePinLock(candidate, enableBiometric);
        if (!res.ok) {
          setError(res.error || 'Could not enable App Lock');
          setConfirmPin('');
          return;
        }
        onCompleted(
          res.warning ||
            `App Lock enabled with ${candidate.length}-digit PIN${
              enableBiometric && biometricAvailability.available ? ' & Fingerprint!' : '!'
            }`,
          'success'
        );
        onClose();
      } else if (mode === 'change') {
        const res = await changePin(currentPin, candidate);
        if (!res.ok) {
          setError(res.error || 'Could not change PIN');
          setConfirmPin('');
          return;
        }
        onCompleted(`Security PIN updated (${candidate.length} digits).`, 'success');
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleBiometricDisable = async () => {
    if (mode !== 'disable' || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await disableAppLock({ viaBiometric: true });
      if (!res.ok) {
        setError(res.error || 'Biometric verification failed');
        return;
      }
      onCompleted('App Lock disabled.', 'success');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handlePinInput = (next: string) => {
    if (busy) return;
    if (error) setError(null);

    if (step === 'verify_current') {
      setCurrentPin(next);
      if (next.length === activeLength) {
        handleVerifyCurrent(next);
      }
    } else if (step === 'enter_new') {
      setNewPin(next);
      if (next.length === pinLength) {
        setStep('confirm_new');
      }
    } else {
      setConfirmPin(next);
      if (next.length === pinLength) {
        handleConfirmNew(next);
      }
    }
  };

  const title =
    mode === 'setup'
      ? 'Set Up App Security PIN'
      : mode === 'change'
      ? 'Change Security PIN'
      : 'Disable App Lock';

  const subtitle =
    step === 'verify_current'
      ? mode === 'disable'
        ? `Enter your current ${activeLength}-digit PIN${
            config.biometricEnabled && biometricAvailability.available ? ' or Fingerprint' : ''
          } to turn off App Lock`
        : `Enter your current ${activeLength}-digit PIN to continue`
      : step === 'enter_new'
      ? `Choose a new ${pinLength}-digit PIN`
      : `Re-enter your ${pinLength}-digit PIN to confirm`;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center space-y-2 pt-1">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
              mode === 'disable'
                ? 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400'
                : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {mode === 'disable' ? (
              <ShieldOff className="w-6 h-6" />
            ) : mode === 'change' ? (
              <KeyRound className="w-6 h-6" />
            ) : (
              <ShieldCheck className="w-6 h-6" />
            )}
          </div>
          <h3 className="text-lg font-black text-slate-900 dark:text-white">{title}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[260px]">{subtitle}</p>
        </div>

        {/* 4-digit vs 6-digit toggle when creating a new PIN */}
        {step === 'enter_new' && newPin.length === 0 && (
          <div className="flex items-center justify-center gap-2">
            {([4, 6] as const).map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => {
                  setPinLength(len);
                  setNewPin('');
                  setConfirmPin('');
                }}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold transition border ${
                  pinLength === len
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {len}-Digit PIN
              </button>
            ))}
          </div>
        )}

        {/* Optional Fingerprint Toggle during initial setup */}
        {mode === 'setup' && biometricAvailability.available && (
          <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 cursor-pointer">
            <div className="flex items-center gap-2.5 text-left">
              <Fingerprint className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Enable Fingerprint Unlock
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Unlock faster using device biometrics
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={enableBiometric}
              onChange={(e) => setEnableBiometric(e.target.checked)}
              className="w-4 h-4 accent-emerald-600 rounded"
            />
          </label>
        )}

        {/* Error feedback */}
        {error && (
          <p className="text-center text-xs font-semibold text-red-600 dark:text-red-400">{error}</p>
        )}

        {/* Shared PIN Keypad */}
        <PinKeypad
          value={activePinValue}
          length={activeLength}
          onChange={handlePinInput}
          disabled={busy}
          hasError={Boolean(error)}
          showBiometric={
            mode === 'disable' &&
            step === 'verify_current' &&
            config.biometricEnabled &&
            biometricAvailability.available
          }
          biometricLoading={busy}
          onBiometricPress={handleBiometricDisable}
          listenKeyboard={isOpen}
        />

        {step === 'confirm_new' && (
          <div className="text-center">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setNewPin('');
                setConfirmPin('');
                setError(null);
                setStep('enter_new');
              }}
              className="text-xs font-semibold text-slate-500 hover:text-emerald-600 transition"
            >
              Start over
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
