import React, { useEffect, useRef, useState } from 'react';
import { Fingerprint, Lock, ShieldAlert } from 'lucide-react';
import { useAppLock } from '../../context/AppLockContext';
import { useAuth } from '../../context/AuthContext';
import { PinKeypad } from './PinKeypad';

export const AppLockScreen: React.FC = () => {
  const { user } = useAuth();
  const {
    config,
    isLocked,
    lockEpoch,
    biometricAvailability,
    lockoutUntil,
    unlockWithPin,
    unlockWithBiometric
  } = useAppLock();

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const promptedEpochRef = useRef<number>(0);

  const canUseBiometric = config.biometricEnabled && biometricAvailability.available;
  const pinLength = config.pinLength || 4;

  // Countdown timer when rate-limited after wrong PIN attempts
  useEffect(() => {
    if (!lockoutUntil) {
      setCooldownSeconds(0);
      return;
    }
    const updateRemaining = () => {
      const rem = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
      setCooldownSeconds(rem);
    };
    updateRemaining();
    const id = window.setInterval(updateRemaining, 500);
    return () => window.clearInterval(id);
  }, [lockoutUntil]);

  // Reset PIN input and auto-trigger biometric prompt once per lock event
  useEffect(() => {
    if (!isLocked) {
      setPin('');
      setError(null);
      setIsVerifying(false);
      setBiometricBusy(false);
      return;
    }

    setPin('');
    setError(null);

    if (canUseBiometric && lockEpoch > 0 && promptedEpochRef.current !== lockEpoch) {
      promptedEpochRef.current = lockEpoch;
      const timer = window.setTimeout(() => {
        handleBiometricUnlock();
      }, 220);
      return () => window.clearTimeout(timer);
    }
  }, [isLocked, lockEpoch, canUseBiometric]);

  const handleBiometricUnlock = async () => {
    if (biometricBusy || !canUseBiometric) return;
    setBiometricBusy(true);
    setError(null);
    try {
      const res = await unlockWithBiometric();
      if (!res.ok && res.error) {
        setError(res.error);
      }
    } finally {
      setBiometricBusy(false);
    }
  };

  const submitPin = async (candidate: string) => {
    if (isVerifying || cooldownSeconds > 0) return;
    setIsVerifying(true);
    setError(null);
    try {
      const res = await unlockWithPin(candidate);
      if (!res.ok) {
        setError(res.error || 'Incorrect PIN');
        setPin('');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handlePinChange = (next: string) => {
    if (cooldownSeconds > 0 || isVerifying) return;
    if (error) setError(null);
    setPin(next);
    if (next.length === pinLength) {
      submitPin(next);
    }
  };

  if (!isLocked) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-2xl flex flex-col items-center justify-center p-5 safe-area-pt"
      role="dialog"
      aria-modal="true"
      aria-label="App Lock Screen"
    >
      <div className="w-full max-w-sm flex flex-col items-center text-center space-y-6">
        {/* Header / Brand */}
        <div className="flex flex-col items-center space-y-2.5">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-white shadow-xl shadow-emerald-600/25">
            <Lock className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
              Scorpio Vault Locked
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {user.isGuest ? 'Guest Vault' : user.email}
            </p>
          </div>
        </div>

        {/* Status / Error Banner */}
        <div className="min-h-[28px] flex items-center justify-center">
          {cooldownSeconds > 0 ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 text-xs font-semibold border border-red-200 dark:border-red-800/70">
              <ShieldAlert className="w-3.5 h-3.5" />
              Locked for {cooldownSeconds}s due to wrong PINs
            </div>
          ) : error ? (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">{error}</p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter your {pinLength}-digit PIN{canUseBiometric ? ' or use Fingerprint' : ''}
            </p>
          )}
        </div>

        {/* Keypad */}
        <PinKeypad
          value={pin}
          length={pinLength}
          onChange={handlePinChange}
          disabled={isVerifying || cooldownSeconds > 0}
          hasError={Boolean(error) || cooldownSeconds > 0}
          showBiometric={canUseBiometric}
          biometricLoading={biometricBusy}
          onBiometricPress={handleBiometricUnlock}
        />

        {/* Explicit Fingerprint Button */}
        {canUseBiometric && (
          <button
            type="button"
            disabled={biometricBusy}
            onClick={handleBiometricUnlock}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition border border-emerald-500/25 disabled:opacity-50"
          >
            <Fingerprint className="w-4 h-4" />
            {biometricBusy ? 'Scanning Fingerprint...' : 'Unlock with Fingerprint'}
          </button>
        )}

        <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-xs leading-relaxed">
          PIN & biometric verification stay strictly offline on your device.
        </p>
      </div>
    </div>
  );
};
