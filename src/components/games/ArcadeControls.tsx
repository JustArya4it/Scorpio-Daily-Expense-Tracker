import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';

export type ArcadeDirection = 'up' | 'down' | 'left' | 'right';

interface ArcadeDPadProps {
  onDirection: (dir: ArcadeDirection) => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
}

export const ArcadeDPad: React.FC<ArcadeDPadProps> = ({
  onDirection,
  size = 'md',
  disabled = false
}) => {
  const btnSize = size === 'sm' ? 'w-11 h-11' : 'w-13 h-13 sm:w-14 sm:h-14';
  const baseBtn =
    `${btnSize} flex items-center justify-center rounded-xl bg-slate-800 border-b-4 border-slate-950 ` +
    'text-slate-100 shadow-lg active:border-b-0 active:translate-y-1 active:bg-slate-700 ' +
    'transition-all select-none touch-manipulation disabled:opacity-40';

  return (
    <div className="inline-grid grid-cols-3 gap-1.5 p-2 rounded-2xl bg-slate-900/90 border border-slate-700/70 shadow-inner">
      <div />
      <button
        type="button"
        disabled={disabled}
        onPointerDown={(e) => {
          e.preventDefault();
          onDirection('up');
        }}
        aria-label="Up"
        className={baseBtn}
      >
        <ArrowUp className="w-5 h-5" />
      </button>
      <div />

      <button
        type="button"
        disabled={disabled}
        onPointerDown={(e) => {
          e.preventDefault();
          onDirection('left');
        }}
        aria-label="Left"
        className={baseBtn}
      >
        <ArrowLeft className="w-5 h-5" />
      </button>
      <div className="flex items-center justify-center">
        <div className="w-4 h-4 rounded-full bg-slate-700/80 border border-slate-600" />
      </div>
      <button
        type="button"
        disabled={disabled}
        onPointerDown={(e) => {
          e.preventDefault();
          onDirection('right');
        }}
        aria-label="Right"
        className={baseBtn}
      >
        <ArrowRight className="w-5 h-5" />
      </button>

      <div />
      <button
        type="button"
        disabled={disabled}
        onPointerDown={(e) => {
          e.preventDefault();
          onDirection('down');
        }}
        aria-label="Down"
        className={baseBtn}
      >
        <ArrowDown className="w-5 h-5" />
      </button>
      <div />
    </div>
  );
};

interface ArcadeActionButtonProps {
  label: string;
  onPress: () => void;
  color?: 'rose' | 'emerald' | 'amber' | 'cyan' | 'violet';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  icon?: React.ReactNode;
}

const COLOR_MAP = {
  rose: 'bg-rose-600 border-rose-900 hover:bg-rose-500 text-white shadow-rose-950/60',
  emerald: 'bg-emerald-600 border-emerald-900 hover:bg-emerald-500 text-white shadow-emerald-950/60',
  amber: 'bg-amber-500 border-amber-800 hover:bg-amber-400 text-slate-950 shadow-amber-950/60',
  cyan: 'bg-cyan-500 border-cyan-800 hover:bg-cyan-400 text-slate-950 shadow-cyan-950/60',
  violet: 'bg-violet-600 border-violet-900 hover:bg-violet-500 text-white shadow-violet-950/60'
};

export const ArcadeActionButton: React.FC<ArcadeActionButtonProps> = ({
  label,
  onPress,
  color = 'rose',
  size = 'md',
  disabled = false,
  icon
}) => {
  const sizeClass =
    size === 'sm'
      ? 'min-w-[52px] h-11 px-3 text-xs'
      : size === 'lg'
      ? 'w-16 h-16 sm:w-18 sm:h-18 text-sm'
      : 'w-14 h-14 text-xs';

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => {
        e.preventDefault();
        onPress();
      }}
      className={`${sizeClass} rounded-full border-b-4 font-black uppercase tracking-wider shadow-lg flex flex-col items-center justify-center gap-0.5 active:border-b-0 active:translate-y-1 transition-all select-none touch-manipulation disabled:opacity-40 ${COLOR_MAP[color]}`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
};
