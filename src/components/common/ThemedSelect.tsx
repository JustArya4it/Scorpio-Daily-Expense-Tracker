import React, { useState, useRef, useLayoutEffect, useEffect } from 'react';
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
  voiceLabel?: string;
}

const getNearbyLabelText = (el: HTMLElement | null): string => {
  if (!el) return '';
  const container = el.closest('div')?.parentElement;
  const label = container?.querySelector('label');
  return (label?.textContent || '').replace(/[*():]/g, '').trim().toLowerCase();
};

export const ThemedSelect: React.FC<ThemedSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  className = '',
  buttonClassName = '',
  disabled = false,
  voiceLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [menuLeft, setMenuLeft] = useState<number>(8);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useLayoutEffect(() => {
    if (!open || !rect || !menuRef.current) return;
    const w = menuRef.current.offsetWidth;
    const clampedLeft = Math.max(8, Math.min(rect.left, window.innerWidth - w - 8));
    setMenuLeft(clampedLeft);
  }, [open, rect]);

  useEffect(() => {
    const win = window as any;
    if (open) {
      win.__scorpioOpenSelect = true;
    } else if (win.__scorpioOpenSelect) {
      win.__scorpioOpenSelect = false;
    }
    return () => {
      if (open) win.__scorpioOpenSelect = false;
    };
  }, [open]);

  useEffect(() => {
    if (disabled) return;
    const handleOpenDropdown = (e: Event) => {
      const detail = (e as CustomEvent).detail as { query?: string; handled?: boolean; label?: string; count?: number };
      if (!detail || detail.handled) return;
      const query = (detail.query || '').trim().toLowerCase();
      if (!query) return;
      const btn = buttonRef.current;
      if (!btn || btn.offsetParent === null) return;
      const labelText = (voiceLabel || getNearbyLabelText(btn)).toLowerCase();
      if (!labelText) return;
      if (labelText === query || labelText.includes(query) || query.includes(labelText)) {
        setRect(btn.getBoundingClientRect());
        setOpen(true);
        detail.handled = true;
        detail.label = voiceLabel || labelText;
        detail.count = options.length;
      }
    };
    window.addEventListener('scorpio:voice-open-dropdown', handleOpenDropdown);
    return () => window.removeEventListener('scorpio:voice-open-dropdown', handleOpenDropdown);
  }, [disabled, options.length, voiceLabel]);

  useEffect(() => {
    if (!open) return;
    const handlePickOption = (e: Event) => {
      const detail = (e as CustomEvent).detail as { query?: string; handled?: boolean; picked?: string };
      if (!detail || detail.handled) return;
      const query = (detail.query || '').trim().toLowerCase();
      if (!query) return;
      const exact = options.find(
        o => o.label.toLowerCase() === query || o.value.toLowerCase() === query
      );
      const partial = exact || options.find(
        o => o.label.toLowerCase().includes(query) || query.includes(o.label.toLowerCase()) ||
             o.value.toLowerCase().includes(query) || query.includes(o.value.toLowerCase())
      );
      if (partial) {
        onChange(partial.value);
        setOpen(false);
        detail.handled = true;
        detail.picked = partial.label;
      }
    };
    window.addEventListener('scorpio:voice-pick-option', handlePickOption);
    return () => window.removeEventListener('scorpio:voice-pick-option', handlePickOption);
  }, [open, options, onChange]);

  const selected = options.find(o => o.value === value);
  const displayText = selected ? selected.displayLabel ?? selected.label : placeholder;

  return (
    <div className={`relative ${className}`}>
      <button
        ref={buttonRef}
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
