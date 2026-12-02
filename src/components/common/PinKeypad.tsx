import React, { useEffect } from 'react';
import { Delete, Fingerprint } from 'lucide-react';

interface PinKeypadProps {
  value: string;
  length: number;
  onChange: (next: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  showBiometric?: boolean;
  biometricLoading?: boolean;
  onBiometricPress?: () => void;
  listenKeyboard?: boolean;
  onSubmit?: () => void;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const PinKeypad: React.FC<PinKeypadProps> = ({
  value,
  length,
  onChange,
  disabled = false,
  hasError = false,
  showBiometric = false,
  biometricLoading = false,
  onBiometricPress,
  listenKeyboard = true,
  onSubmit
}) => {
  const handleDigit = (digit: string) => {
    if (disabled || value.length >= length) return;
    onChange(value + digit);
  };

  const handleBackspace = () => {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  useEffect(() => {
    if (!listenKeyboard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        if (value.length < length) {
          onChange(value + e.key);
        }
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        if (value.length > 0) {
          onChange(value.slice(0, -1));
        }
      } else if (e.key === 'Enter' && onSubmit && value.length === length) {
        e.preventDefault();
        onSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listenKeyboard, disabled, value, length, onChange, onSubmit]);

  return (
    <div className="flex flex-col items-center space-y-6 w-full max-w-[270px] mx-auto select-none">
      {/* PIN Dots */}
      <div className="flex items-center justify-center gap-3.5 py-1">
        {Array.from({ length }).map((_, idx) => {
          const filled = idx < value.length;
          return (
            <div
              key={idx}
              className={`w-4 h-4 rounded-full transition-all duration-150 border-2 ${
                hasError
                  ? 'border-red-500 bg-red-500 scale-105'
                  : filled
                  ? 'border-emerald-500 bg-emerald-500 scale-110 shadow-sm shadow-emerald-500/40'
                  : 'border-slate-300 dark:border-slate-700 bg-transparent'
              }`}
            />
          );
        })}
      </div>

      {/* Numeric 3x4 Grid */}
      <div className="grid grid-cols-3 gap-3.5 w-full">
        {DIGITS.map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => handleDigit(digit)}
            className="h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xl font-bold text-slate-900 dark:text-white shadow-sm hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition disabled:opacity-40"
          >
            {digit}
          </button>
        ))}

        {/* Bottom-left slot: Biometric shortcut or spacer */}
        {showBiometric && onBiometricPress ? (
          <button
            type="button"
            disabled={biometricLoading}
            onClick={onBiometricPress}
            title="Unlock with Fingerprint / Biometric"
            aria-label="Unlock with Fingerprint"
            className="h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center hover:bg-emerald-100 dark:hover:bg-emerald-900/60 active:scale-95 transition disabled:opacity-40"
          >
            <Fingerprint className={`w-6 h-6 ${biometricLoading ? 'animate-pulse' : ''}`} />
          </button>
        ) : (
          <div className="h-14" aria-hidden="true" />
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={() => handleDigit('0')}
          className="h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xl font-bold text-slate-900 dark:text-white shadow-sm hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition disabled:opacity-40"
        >
          0
        </button>

        <button
          type="button"
          disabled={disabled || value.length === 0}
          onClick={handleBackspace}
          title="Delete digit"
          aria-label="Delete digit"
          className="h-14 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition disabled:opacity-40"
        >
          <Delete className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
