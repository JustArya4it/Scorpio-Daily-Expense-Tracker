import React, { useState, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';

export interface ThemedSelectOption {
  value: string;
  label: string;
  displayLabel?: string;
}

interface ThemedSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ThemedSelectOption[];
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  disabled?: boolean;
}

export const ThemedSelect: React.FC<ThemedSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  className = '',
  buttonClassName = '',
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [menuLeft, setMenuLeft] = useState<number>(8);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!open || !rect || !menuRef.current) return;
    const w = menuRef.current.offsetWidth;
    const clampedLeft = Math.max(8, Math.min(rect.left, window.innerWidth - w - 8));
    setMenuLeft(clampedLeft);
  }, [open, rect]);

  const selected = options.find(o => o.value === value);
  const displayText = selected ? selected.displayLabel ?? selected.label : placeholder;

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={e => {
          setRect(e.currentTarget.getBoundingClientRect());
          setOpen(o => !o);
        }}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white hover:border-indigo-500/60 transition disabled:opacity-50 ${buttonClassName}`}
      >
        <span className="truncate">{displayText}</span>
        <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
      </button>
      {open && rect && createPortal(
        <>
          <div className="fixed inset-0 z-[9990]" onClick={() => setOpen(false)} />
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              left: menuLeft,
              top:
                window.innerHeight - rect.bottom >= 180
                  ? rect.bottom + 4
                  : undefined,
              bottom:
                window.innerHeight - rect.bottom < 180
                  ? window.innerHeight - rect.top + 4
                  : undefined,
              minWidth: Math.min(rect.width, window.innerWidth - 16),
              maxWidth: window.innerWidth - 16,
            }}
            className="z-[9999] w-max max-h-52 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl py-1"
          >
            {options.map(opt => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-xs transition ${
                  value === opt.value
                    ? 'bg-indigo-50 dark:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </>,
        document.body
      )}
    </div>
  );
};
