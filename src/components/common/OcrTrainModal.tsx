import React, { useRef, useState } from 'react';
import { X, ZoomIn, ZoomOut, Plus, Trash2, Check, Pencil, ScanText, Loader2 } from 'lucide-react';
import { createPortal } from 'react-dom';
import { ThemedSelect } from './ThemedSelect';

export interface OcrBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OcrRuleEntry {
  keyword: string;
  field: 'amount' | 'paidTo' | 'paidFrom' | 'notes' | 'date' | 'time';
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

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se';

const FIELD_OPTIONS = [
  { value: 'amount', label: 'Amount (₹)' },
  { value: 'paidTo', label: 'Paid To / Store' },
  { value: 'paidFrom', label: 'Payer' },
  { value: 'date', label: 'Date' },
  { value: 'time', label: 'Time' },
  { value: 'notes', label: 'Notes / Description' },
];

function boxesOverlap(a: OcrBox, b: OcrBox): boolean {
  return !(
    a.x + a.w <= b.x ||
    b.x + b.w <= a.x ||
    a.y + a.h <= b.y ||
    b.y + b.h <= a.y
  );
}

function findNonOverlappingBox(existing: OcrBox[]): OcrBox {
  const w = 28;
  const h = 10;
  const candidates: OcrBox[] = [];
  for (let y = 10; y <= 85; y += 12) {
    for (let x = 8; x <= 68; x += 16) {
      candidates.push({ x, y, w, h });
    }
  }
  for (const c of candidates) {
    if (!existing.some(e => boxesOverlap(c, e))) {
      return c;
    }
  }
  return { x: 10, y: 10, w, h };
}

export const OcrTrainModal: React.FC<OcrTrainModalProps> = ({
  imageDataUrl,
  ocrLines,
  initialRules = [],
  onSave,
  onClose,
}) => {
  const [zoom, setZoom] = useState(1);
  const [rules, setRules] = useState<OcrRuleEntry[]>(initialRules);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [isEditingBox, setIsEditingBox] = useState(false);
  const [draftRule, setDraftRule] = useState<OcrRuleEntry | null>(null);
  const [isNewDraft, setIsNewDraft] = useState(false);
  const [isTestingOcr, setIsTestingOcr] = useState(false);
  const [ocrTestResult, setOcrTestResult] = useState<string | null>(null);
  const [ocrTestError, setOcrTestError] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const imgWrapperRef = useRef<HTMLDivElement | null>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    origBox: OcrBox;
  } | null>(null);

  const hasBlankBox = isNewDraft && draftRule !== null && !draftRule.keyword.trim();

  const handleAddBox = () => {
    if (hasBlankBox) return;
    const existingBoxes = rules.map(r => r.box).filter((b): b is OcrBox => Boolean(b));
    let newBox: OcrBox;
    const sc = scrollContainerRef.current;
    const wrapper = imgWrapperRef.current;
    if (sc && wrapper && wrapper.offsetWidth > 0 && wrapper.offsetHeight > 0) {
      const w = 28;
      const h = 10;
      const centerX = ((sc.scrollLeft + sc.clientWidth / 2) / wrapper.offsetWidth) * 100 - w / 2;
      const centerY = ((sc.scrollTop + sc.clientHeight / 2) / wrapper.offsetHeight) * 100 - h / 2;
      const clamped: OcrBox = {
        x: Math.max(2, Math.min(98 - w, centerX)),
        y: Math.max(2, Math.min(98 - h, centerY)),
        w,
        h,
      };
      newBox = !existingBoxes.some(e => boxesOverlap(clamped, e))
        ? clamped
        : findNonOverlappingBox(existingBoxes);
    } else {
      newBox = findNonOverlappingBox(existingBoxes);
    }
    const newRule: OcrRuleEntry = {
      keyword: '',
      field: 'amount',
      box: newBox,
    };
    setSelectedIdx(null);
    setDraftRule(newRule);
    setIsNewDraft(true);
    setIsEditingBox(true);
  };

  const handleSelectExisting = (idx: number) => {
    if (isEditingBox) return;
    setSelectedIdx(idx);
    setDraftRule(null);
    setIsNewDraft(false);
  };

  const handleStartEdit = () => {
    if (selectedIdx === null) return;
    const r = rules[selectedIdx];
    if (!r) return;
    setDraftRule({ ...r, box: r.box ? { ...r.box } : { x: 10, y: 10, w: 28, h: 10 } });
    setIsNewDraft(false);
    setIsEditingBox(true);
  };

  const handleRunBoxOcr = async () => {
    if (!draftRule?.box || isTestingOcr) return;
    setIsTestingOcr(true);
    setOcrTestResult(null);
    setOcrTestError(null);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to load receipt image'));
        el.src = imageDataUrl;
      });
      const sx = Math.max(0, (draftRule.box.x / 100) * img.naturalWidth);
      const sy = Math.max(0, (draftRule.box.y / 100) * img.naturalHeight);
      const sw = Math.max(1, (draftRule.box.w / 100) * img.naturalWidth);
      const sh = Math.max(1, (draftRule.box.h / 100) * img.naturalHeight);

      const scale = sw < 300 || sh < 80 ? 2 : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(sw * scale);
      canvas.height = Math.round(sh * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

      const Tesseract = await import('tesseract.js');
      const result = await Tesseract.recognize(canvas, 'eng');
      const text = (result?.data?.text || '').replace(/\s+/g, ' ').trim();
      setOcrTestResult(text || '');
    } catch (err) {
      setOcrTestError(err instanceof Error ? err.message : 'OCR failed');
    } finally {
      setIsTestingOcr(false);
    }
  };

  const handleCancelEdit = () => {
    setDraftRule(null);
    setIsNewDraft(false);
    setIsEditingBox(false);
    setOcrTestResult(null);
    setOcrTestError(null);
  };

  const handleConfirmEdit = () => {
    if (!draftRule) return;
    const trimmed = draftRule.keyword.trim();
    if (!trimmed) return;
    const finalRule: OcrRuleEntry = { ...draftRule, keyword: trimmed };
    if (isNewDraft) {
      setRules(prev => [...prev, finalRule]);
      setSelectedIdx(rules.length);
    } else if (selectedIdx !== null) {
      setRules(prev => prev.map((r, i) => (i === selectedIdx ? finalRule : r)));
    }
    setDraftRule(null);
    setIsNewDraft(false);
    setIsEditingBox(false);
    setOcrTestResult(null);
    setOcrTestError(null);
  };

  const handleDeleteSelected = () => {
    if (isNewDraft) {
      handleCancelEdit();
      return;
    }
    if (selectedIdx === null) return;
    setRules(prev => prev.filter((_, i) => i !== selectedIdx));
    setSelectedIdx(null);
    setDraftRule(null);
    setIsEditingBox(false);
  };

  const startBoxDrag = (e: React.PointerEvent, mode: DragMode) => {
    if (!isEditingBox || !draftRule?.box) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origBox: { ...draftRule.box },
    };
  };

  const handleBoxPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const wrapper = imgWrapperRef.current;
    if (!drag || !wrapper || !draftRule) return;
    const rect = wrapper.getBoundingClientRect();
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    const minSize = 1.5;
    const { x, y, w, h } = drag.origBox;
    let next: OcrBox = { x, y, w, h };

    if (drag.mode === 'move') {
      next.x = Math.max(0, Math.min(100 - w, x + dxPct));
      next.y = Math.max(0, Math.min(100 - h, y + dyPct));
    } else if (drag.mode === 'se') {
      next.w = Math.max(minSize, Math.min(100 - x, w + dxPct));
      next.h = Math.max(minSize, Math.min(100 - y, h + dyPct));
    } else if (drag.mode === 'nw') {
      const nx = Math.max(0, Math.min(x + w - minSize, x + dxPct));
      const ny = Math.max(0, Math.min(y + h - minSize, y + dyPct));
      next = { x: nx, y: ny, w: w + (x - nx), h: h + (y - ny) };
    } else if (drag.mode === 'ne') {
      const ny = Math.max(0, Math.min(y + h - minSize, y + dyPct));
      next = { x, y: ny, w: Math.max(minSize, Math.min(100 - x, w + dxPct)), h: h + (y - ny) };
    } else if (drag.mode === 'sw') {
      const nx = Math.max(0, Math.min(x + w - minSize, x + dxPct));
      next = { x: nx, y, w: w + (x - nx), h: Math.max(minSize, Math.min(100 - y, h + dyPct)) };
    }

    setDraftRule(prev => (prev ? { ...prev, box: next } : prev));
  };

  const endBoxDrag = () => {
    dragRef.current = null;
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-slate-900/30 dark:bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-2xl h-[92vh] bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold truncate">Train Receipt OCR</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Zoom freely, then tap + Add Box to map a field
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onSave(rules)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
            >
              <Check className="w-3.5 h-3.5" />
              Save
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom(z => Math.max(1, +(z - 0.5).toFixed(2)))}
              disabled={zoom <= 1}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 disabled:opacity-40"
              title="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-semibold w-10 text-center text-slate-600 dark:text-slate-300">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom(z => Math.min(4, +(z + 0.5).toFixed(2)))}
              disabled={zoom >= 4}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 disabled:opacity-40"
              title="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAddBox}
              disabled={hasBlankBox || isEditingBox}
              title={hasBlankBox ? 'Fill or delete the blank box first' : 'Add a new bounding box'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-40 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Box
            </button>

            {selectedIdx !== null && !isEditingBox && (
              <button
                type="button"
                onClick={handleStartEdit}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-600/20 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-xs font-semibold hover:bg-amber-100 transition"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            )}

            {(selectedIdx !== null || isNewDraft) && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 transition"
                title="Delete selected box"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Zoomable Image Area */}
        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-auto p-3 bg-slate-100 dark:bg-slate-950 block"
          onTouchStart={e => {
            if (e.touches.length === 2) {
              const dx = e.touches[0].clientX - e.touches[1].clientX;
              const dy = e.touches[0].clientY - e.touches[1].clientY;
              pinchStartDistRef.current = Math.hypot(dx, dy);
              pinchStartZoomRef.current = zoom;
            }
          }}
          onTouchMove={e => {
            if (e.touches.length === 2 && pinchStartDistRef.current) {
              const dx = e.touches[0].clientX - e.touches[1].clientX;
              const dy = e.touches[0].clientY - e.touches[1].clientY;
              const dist = Math.hypot(dx, dy);
              setZoom(Math.max(1, Math.min(4, pinchStartZoomRef.current * (dist / pinchStartDistRef.current))));
            }
          }}
          onTouchEnd={() => {
            pinchStartDistRef.current = null;
          }}
        >
          <div
            ref={imgWrapperRef}
            style={{ width: `${zoom * 100}%` }}
            className="relative mx-auto select-none"
            onPointerMove={handleBoxPointerMove}
            onPointerUp={endBoxDrag}
            onPointerCancel={endBoxDrag}
          >
            <img
              src={imageDataUrl}
              alt="Receipt to train"
              className="w-full h-auto block rounded-lg pointer-events-none"
              draggable={false}
            />

            {/* Saved / locked bounding boxes */}
            {rules.map((r, idx) => {
              if (!r.box) return null;
              if (isEditingBox && !isNewDraft && selectedIdx === idx) return null;
              const isSelected = selectedIdx === idx && !isEditingBox;
              return (
                <div
                  key={`${r.field}_${idx}`}
                  onClick={e => {
                    e.stopPropagation();
                    handleSelectExisting(idx);
                  }}
                  style={{
                    left: `${r.box.x}%`,
                    top: `${r.box.y}%`,
                    width: `${r.box.w}%`,
                    height: `${r.box.h}%`,
                  }}
                  className={`absolute rounded border-2 transition cursor-pointer ${
                    isSelected
                      ? 'border-amber-500 bg-amber-400/25 shadow-lg z-20'
                      : 'border-emerald-500 bg-emerald-400/15 z-10'
                  }`}
                >
                  <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-slate-900/85 text-white text-[9px] font-bold uppercase whitespace-nowrap">
                    {r.field}: {r.keyword}
                  </span>
                </div>
              );
            })}

            {/* Active editable bounding box */}
            {isEditingBox && draftRule?.box && (
              <div
                onPointerDown={e => startBoxDrag(e, 'move')}
                style={{
                  left: `${draftRule.box.x}%`,
                  top: `${draftRule.box.y}%`,
                  width: `${draftRule.box.w}%`,
                  height: `${draftRule.box.h}%`,
                }}
                className="absolute z-30 border-2 border-indigo-500 bg-indigo-500/20 rounded cursor-move touch-none"
              >
                {(['nw', 'ne', 'sw', 'se'] as const).map(corner => (
                  <div
                    key={corner}
                    onPointerDown={e => startBoxDrag(e, corner)}
                    className={`absolute w-4 h-4 bg-indigo-600 border-2 border-white rounded-full shadow ${
                      corner === 'nw'
                        ? '-top-2 -left-2 cursor-nwse-resize'
                        : corner === 'ne'
                        ? '-top-2 -right-2 cursor-nesw-resize'
                        : corner === 'sw'
                        ? '-bottom-2 -left-2 cursor-nesw-resize'
                        : '-bottom-2 -right-2 cursor-nwse-resize'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Editor Panel */}
        {isEditingBox && draftRule && (
          <div className="shrink-0 p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
            <div className="grid grid-cols-[1fr_auto] gap-2 items-start">
              <textarea
                rows={2}
                value={draftRule.keyword}
                onChange={e => setDraftRule(prev => (prev ? { ...prev, keyword: e.target.value } : prev))}
                placeholder="Text in box..."
                className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white resize-none"
              />
              <ThemedSelect
                value={draftRule.field}
                onChange={v =>
                  setDraftRule(prev => (prev ? { ...prev, field: v as OcrRuleEntry['field'] } : prev))
                }
                options={FIELD_OPTIONS}
                buttonClassName="py-2 text-xs"
              />
            </div>

            {ocrLines.length > 0 && (
              <div className="flex gap-1 overflow-x-auto pb-1">
                {ocrLines.slice(0, 8).map((line, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setDraftRule(prev => (prev ? { ...prev, keyword: line } : prev))}
                    className="shrink-0 px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] text-slate-700 dark:text-slate-200"
                  >
                    {line}
                  </button>
                ))}
              </div>
            )}

            {(ocrTestResult !== null || ocrTestError) && (
              <div
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] border ${
                  ocrTestError
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    : ocrTestResult
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                }`}
              >
                <span className="truncate">
                  {ocrTestError
                    ? ocrTestError
                    : ocrTestResult
                    ? `Read: "${ocrTestResult}"`
                    : 'No text detected in this box.'}
                </span>
                {ocrTestResult && (
                  <button
                    type="button"
                    onClick={() => setDraftRule(prev => (prev ? { ...prev, keyword: ocrTestResult } : prev))}
                    className="shrink-0 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold"
                  >
                    Use
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleRunBoxOcr}
                disabled={isTestingOcr || !draftRule.box}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50"
              >
                {isTestingOcr ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ScanText className="w-3.5 h-3.5" />
                )}
                {isTestingOcr ? 'Reading...' : 'Run OCR'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmEdit}
                  disabled={!draftRule.keyword.trim()}
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-40"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
