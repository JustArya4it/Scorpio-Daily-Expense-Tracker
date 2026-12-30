import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';

export interface VoiceTickerHandle {
  push: (phrase: string) => void;
  clear: () => void;
}

interface VoiceTickerProps {
  placeholder?: string;
}

interface TickerItem {
  text: string;
  x: number;
  el: HTMLSpanElement;
}

const SPEED_PX_PER_SEC = 65;

export const VoiceTicker = React.forwardRef<VoiceTickerHandle, VoiceTickerProps>(
  ({ placeholder = 'Tap mic & speak…' }, ref) => {
    const boxRef = useRef<HTMLDivElement | null>(null);
    const itemsRef = useRef<TickerItem[]>([]);
    const rafRef = useRef<number | null>(null);
    const lastTsRef = useRef<number>(0);
    const [hasItems, setHasItems] = useState(false);

    const stopLoop = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastTsRef.current = 0;
    };

    const startLoop = () => {
      if (rafRef.current !== null) return;
      lastTsRef.current = 0;
      const step = (ts: number) => {
        if (!lastTsRef.current) lastTsRef.current = ts;
        const dt = (ts - lastTsRef.current) / 1000;
        lastTsRef.current = ts;
        itemsRef.current = itemsRef.current.filter(it => {
          it.x -= SPEED_PX_PER_SEC * dt;
          it.el.style.transform = `translateX(${it.x}px)`;
          if (it.x + it.el.offsetWidth < 0) {
            it.el.remove();
            return false;
          }
          return true;
        });
        if (itemsRef.current.length === 0) {
          stopLoop();
          setHasItems(false);
          return;
        }
        rafRef.current = requestAnimationFrame(step);
      };
      rafRef.current = requestAnimationFrame(step);
    };

    useImperativeHandle(ref, () => ({
      push: (phrase: string) => {
        const clean = phrase.trim();
        const box = boxRef.current;
        if (!clean || !box) return;
        const boxW = box.clientWidth || 260;
        const last = itemsRef.current[itemsRef.current.length - 1];
        const lastEndHidden = last && last.x + last.el.offsetWidth > boxW;

        const makeDot = () => {
          const dot = document.createElement('span');
          dot.className = 'inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 ml-4 mr-2 shrink-0';
          return dot;
        };

        if (lastEndHidden) {
          // TEST 2: end of previous text is still past right edge -> append with visual dot separator
          last.text = `${last.text} ${clean}`;
          last.el.appendChild(makeDot());
          const txt = document.createElement('span');
          txt.textContent = clean;
          last.el.appendChild(txt);
        } else {
          // TEST 1: previous end is already inside bar (or empty) -> spawn new item at far-right edge
          const span = document.createElement('span');
          span.className =
            'absolute top-0 h-full flex items-center whitespace-nowrap text-xs font-medium text-slate-900 dark:text-white pointer-events-none';
          span.appendChild(makeDot());
          const txt = document.createElement('span');
          txt.textContent = clean;
          span.appendChild(txt);
          span.style.left = '0';
          span.style.transform = `translateX(${boxW}px)`;
          box.appendChild(span);
          itemsRef.current.push({ text: clean, x: boxW, el: span });
          setHasItems(true);
        }
        startLoop();
      },
      clear: () => {
        stopLoop();
        itemsRef.current.forEach(it => it.el.remove());
        itemsRef.current = [];
        setHasItems(false);
      }
    }));

    useEffect(() => {
      return () => {
        stopLoop();
        itemsRef.current.forEach(it => it.el.remove());
        itemsRef.current = [];
      };
    }, []);

    return (
      <div
        ref={boxRef}
        className="relative flex-1 min-w-0 h-9 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden"
      >
        {!hasItems && (
          <span className="h-full flex items-center px-3 text-xs text-slate-400/70 truncate">
            {placeholder}
          </span>
        )}
      </div>
    );
  }
);
