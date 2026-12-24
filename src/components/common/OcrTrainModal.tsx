import React, { useRef, useState } from 'react';
import { X, ZoomIn, ZoomOut, Plus, Trash2, Check } from 'lucide-react';
import { createPortal } from 'react-dom';

export interface OcrBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OcrRuleEntry {
  keyword: string;
  field: 'amount' | 'paidTo' | 'notes';
  box?: OcrBox;
}

export interface TrainedReceiptEntry {
  id: string;
  imageDataUrl: string;
  createdAt: string;
  rules: OcrRuleEntry[];
}

interface OcrTrainModalProps {
  imageDataUrl: string;
  ocrLines: string[];
  initialRules?: OcrRuleEntry[];
  onSave: (rules: OcrRuleEntry[]) => void;
  onClose: () => void;
}

type DragMode = 'draw' | 'move' | 'nw' | 'ne' | 'sw' | 'se';

export const OcrTrainModal: React.FC<OcrTrainModalProps> = ({
  imageDataUrl,
  ocrLines,
  initialRules = [],
  onSave,
  onClose
}) => {
  const [zoom, setZoom] = useState(1);
  const [box, setBox] = useState<OcrBox | null>(null);
  const [rules, setRules] = useState<OcrRuleEntry[]>(initialRules);
  const [keyword, setKeyword] = useState('');
  const [field, setField] = useState<'amount' | 'paidTo' | 'notes'>('amount');

  const containerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    origBox: OcrBox;
  } | null>(null);
  const pinchDistRef = useRef<number | null>(null);
  const pinchZoomRef = useRef<number>(1);

  const overlapsExisting = (candidate: OcrBox) =>
    rules.some(r => {
      if (!r.box) return false;
      return (
        candidate.x < r.box.x + r.box.w &&
        candidate.x + candidate.w > r.box.x &&
        candidate.y < r.box.y + r.box.h &&
        candidate.y + candidate.h > r.box.y
      );
    });

  const getPct = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDistRef.current = Math.hypot(dx, dy);
      pinchZoomRef.current = zoom;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const next = Math.max(1, Math.min(4, pinchZoomRef.current * (dist / pinchDistRef.current)));
      setZoom(next);
    }
  };

  const handleTouchEnd = () => {
    pinchDistRef.current = null;
  };

  const startBoxAction = (mode: DragMode, e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pt = getPct(e.clientX, e.clientY);
    if (mode === 'draw') {
      const init = { x: pt.x, y: pt.y, w: 0, h: 0 };
      setBox(init);
      dragStateRef.current = { mode: 'draw', startX: pt.x, startY: pt.y, origBox: init };
    } else if (box) {
      dragStateRef.current = { mode, startX: pt.x, startY: pt.y, origBox: { ...box } };
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const st = dragStateRef.current;
    if (!st) return;
    const pt = getPct(e.clientX, e.clientY);
    const dx = pt.x - st.startX;
    const dy = pt.y - st.startY;
    const o = st.origBox;
    let next: OcrBox | null = null;

    if (st.mode === 'draw') {
      next = {
        x: Math.min(st.startX, pt.x),
        y: Math.min(st.startY, pt.y),
        w: Math.abs(dx),
        h: Math.abs(dy)
      };
    } else if (st.mode === 'move') {
      next = {
        x: Math.max(0, Math.min(100 - o.w, o.x + dx)),
        y: Math.max(0, Math.min(100 - o.h, o.y + dy)),
        w: o.w,
        h: o.h
      };
    } else if (st.mode === 'se') {
      next = {
        ...o,
        w: Math.max(4, Math.min(100 - o.x, o.w + dx)),
        h: Math.max(4, Math.min(100 - o.y, o.h + dy))
      };
    } else if (st.mode === 'sw') {
      const newX = Math.max(0, Math.min(o.x + o.w - 4, o.x + dx));
      next = {
        x: newX,
        y: o.y,
        w: o.w + (o.x - newX),
        h: Math.max(4, Math.min(100 - o.y, o.h + dy))
      };
    } else if (st.mode === 'ne') {
      const newY = Math.max(0, Math.min(o.y + o.h - 4, o.y + dy));
      next = {
        x: o.x,
        y: newY,
        w: Math.max(4, Math.min(100 - o.x, o.w + dx)),
        h: o.h + (o.y - newY)
      };
    } else if (st.mode === 'nw') {
      const newX = Math.max(0, Math.min(o.x + o.w - 4, o.x + dx));
      const newY = Math.max(0, Math.min(o.y + o.h - 4, o.y + dy));
      next = {
        x: newX,
        y: newY,
        w: o.w + (o.x - newX),
        h: o.h + (o.y - newY)
      };
    }

    if (next && !overlapsExisting(next)) {
      setBox(next);
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleAddRule = () => {
    const trimmed = keyword.trim();
    if (!trimmed && (!box || box.w < 2 || box.h < 2)) return;
    setRules(prev => [
      ...prev,
      {
        keyword: trimmed || `${field} area`,
        field,
        box: box && box.w >= 2 && box.h >= 2 ? { ...box } : undefined
      }
    ]);
    setKeyword('');
    setBox(null);
  };

  const content = (
    <div className="fixed inset-0 z-[100] bg-slate-950/90 backdrop-blur-sm flex flex-col">
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800 text-white">
        <h3 className="text-sm font-bold">Train Receipt OCR</h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoom(z => Math.max(1, +(z - 0.5).toFixed(1)))}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-semibold w-10 text-center">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom(z => Math.min(4, +(z + 0.5).toFixed(1)))}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable/Pinch-zoomable Image Area */}
      <div
        className="flex-1 overflow-auto p-3 flex items-start justify-center bg-slate-950 touch-pan-x touch-pan-y"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div
          ref={containerRef}
          style={{ width: `${zoom * 100}%` }}
          className="relative max-w-none select-none cursor-crosshair touch-none"
          onPointerDown={e => startBoxAction('draw', e)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          <img
            src={imageDataUrl}
            alt="Train receipt"
            className="w-full h-auto block rounded-lg pointer-events-none"
            draggable={false}
          />

          {/* Existing saved rule boxes */}
          {rules.map((r, i) =>
            r.box ? (
              <div
                key={i}
                className="absolute border-2 border-emerald-400 bg-emerald-400/15 pointer-events-none rounded"
                style={{
                  left: `${r.box.x}%`,
                  top: `${r.box.y}%`,
                  width: `${r.box.w}%`,
                  height: `${r.box.h}%`
                }}
              >
                <span className="absolute -top-5 left-0 text-[10px] font-bold bg-emerald-600 text-white px-1.5 py-0.5 rounded whitespace-nowrap">
                  {r.field}
                </span>
              </div>
            ) : null
          )}

          {/* Active resizable bounding box with 4 corner handles */}
          {box && box.w >= 1 && box.h >= 1 && (
            <div
              onPointerDown={e => startBoxAction('move', e)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="absolute border-2 border-amber-400 bg-amber-400/20 cursor-move"
              style={{
                left: `${box.x}%`,
                top: `${box.y}%`,
                width: `${box.w}%`,
                height: `${box.h}%`
              }}
            >
              {(['nw', 'ne', 'sw', 'se'] as const).map(corner => {
                const posClass =
                  corner === 'nw'
                    ? '-top-2 -left-2 cursor-nwse-resize'
                    : corner === 'ne'
                    ? '-top-2 -right-2 cursor-nesw-resize'
                    : corner === 'sw'
                    ? '-bottom-2 -left-2 cursor-nesw-resize'
                    : '-bottom-2 -right-2 cursor-nwse-resize';
                return (
                  <div
                    key={corner}
                    onPointerDown={e => startBoxAction(corner, e)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    className={`absolute w-4 h-4 rounded-full bg-amber-400 border-2 border-slate-950 shadow ${posClass}`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Form */}
      <div className="shrink-0 bg-slate-900 border-t border-slate-800 p-4 space-y-3 text-white max-h-[45vh] overflow-y-auto">
        <p className="text-[11px] text-slate-400">
          Pinch or use +/- to zoom. Drag to draw a box, drag its 4 corner dots to resize, then map a field below.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={field}
            onChange={e => setField(e.target.value as 'amount' | 'paidTo' | 'notes')}
            className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white"
          >
            <option value="amount">Amount</option>
            <option value="paidTo">Pay To / Recipient</option>
            <option value="notes">Notes</option>
          </select>
          <input
            type="text"
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
            placeholder="Keyword / label (optional)"
            className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white placeholder-slate-400"
          />
          <button
            type="button"
            onClick={handleAddRule}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Box Rule
          </button>
        </div>

        {ocrLines.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {ocrLines.slice(0, 8).map((line, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setKeyword(line)}
                className="text-[10px] px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 truncate max-w-[180px]"
              >
                {line}
              </button>
            ))}
          </div>
        )}

        {rules.length > 0 && (
          <div className="space-y-1.5">
            {rules.map((r, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-800/70 border border-slate-700 text-xs"
              >
                <span>
                  <strong className="text-emerald-400 uppercase text-[10px] mr-2">{r.field}</strong>
                  {r.keyword}
                  {r.box && (
                    <span className="text-slate-400 text-[10px] ml-2">
                      ({Math.round(r.box.w)}%×{Math.round(r.box.h)}%)
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setRules(prev => prev.filter((_, i) => i !== idx))}
                  className="p-1 text-slate-400 hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(rules)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white"
          >
            <Check className="w-3.5 h-3.5" />
            Save Training
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
};
