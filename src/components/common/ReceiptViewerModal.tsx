import React, { useEffect, useState } from 'react';
import { X, Copy, Check, Download, FileText, Sparkles, Tag, Plus, Trash2, Loader2, Maximize2, Minimize2, AlertTriangle, RotateCw } from 'lucide-react';
import type { ReceiptAttachment, ReceiptItemTag } from '../../types';
import { getGeminiApiKey, recognizeProductTypesFromImage } from '../../utils/itemRecognition';
import { OCRModal } from './OCRModal';
import { ThemedSelect } from './ThemedSelect';

const UNIT_OPTIONS = [
  { value: '', label: 'Unit', displayLabel: 'Unit' },
  { value: 'kg', label: 'kg (Kilogram)', displayLabel: 'kg' },
  { value: 'g', label: 'g (Gram)', displayLabel: 'g' },
  { value: 'L', label: 'L (Liter)', displayLabel: 'L' },
  { value: 'mL', label: 'mL (Milliliter)', displayLabel: 'mL' },
  { value: 'pcs', label: 'pcs (Pieces)', displayLabel: 'pcs' },
  { value: 'pkt', label: 'pkt (Packet)', displayLabel: 'pkt' },
  { value: 'box', label: 'box (Box)', displayLabel: 'box' },
  { value: 'doz', label: 'doz (Dozen)', displayLabel: 'doz' },
  { value: 'm', label: 'm (Meter)', displayLabel: 'm' },
  { value: 'cm', label: 'cm (Centimeter)', displayLabel: 'cm' },
  { value: 'in', label: 'in (Inch)', displayLabel: 'in' },
  { value: 'ft', label: 'ft (Foot)', displayLabel: 'ft' },
];

const UnitSelect: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <ThemedSelect
    value={value}
    onChange={onChange}
    options={UNIT_OPTIONS}
    placeholder="Unit"
    className="flex-1 min-w-0"
    buttonClassName="!py-1.5 !px-2 !text-xs !rounded-lg"
  />
);

interface ReceiptViewerModalProps {
  receipt: ReceiptAttachment | null;
  onClose: () => void;
  onUpdateItems?: (items: ReceiptItemTag[]) => void;
  onUpdateDataUrl?: (dataUrl: string) => void;
  onDeleteReceipt?: () => void;
  expectedTotal?: number;
}

export const ReceiptViewerModal: React.FC<ReceiptViewerModalProps> = ({ receipt, onClose, onUpdateItems, onUpdateDataUrl, onDeleteReceipt, expectedTotal }) => {
  const [copied, setCopied] = useState(false);
  const [isOcrOpen, setIsOcrOpen] = useState(false);
  const [imageHeightVh, setImageHeightVh] = useState(35);
  const dragStartYRef = React.useRef<number | null>(null);
  const dragStartHeightVhRef = React.useRef<number>(35);
  const [items, setItems] = useState<ReceiptItemTag[]>(receipt?.detectedItems || []);
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemQty, setNewItemQty] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('');
  const [newItemAmount, setNewItemAmount] = useState('');
  const [suggestedTypes, setSuggestedTypes] = useState<string[]>([]);
  const [recognizing, setRecognizing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [rotation, setRotation] = useState(0);
  const [rotating, setRotating] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [zoom, setZoom] = useState(1);
  const pinchStartDistRef = React.useRef<number | null>(null);
  const pinchStartZoomRef = React.useRef<number>(1);

  useEffect(() => {
    if (!receipt) return;
    setAiError(null);
    setItems(receipt.detectedItems || []);
    setSuggestedTypes([]);
    setZoom(1);
    try {
      const saved = localStorage.getItem(`scorpio_receipt_rotation_${receipt.id}`);
      setRotation(saved ? Number(saved) || 0 : 0);
    } catch {
      setRotation(0);
    }
  }, [receipt?.id, receipt?.dataUrl, receipt?.ocrText]);

  const handleRunGemini = async () => {
    if (!receipt) return;
    setRecognizing(true);
    setAiError(null);
    try {
      const res = await recognizeProductTypesFromImage(receipt.dataUrl, receipt.ocrText);
      setSuggestedTypes(res.types);
      if (res.error) setAiError(res.error);
    } finally {
      setRecognizing(false);
    }
  };

  const handleRotate90 = async () => {
    if (!receipt || rotating) return;
    setRotating(true);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = receipt.dataUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalHeight || img.height;
      canvas.height = img.naturalWidth || img.width;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((90 * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      const rotatedDataUrl = canvas.toDataURL('image/jpeg', 0.9);
      receipt.dataUrl = rotatedDataUrl;
      setRotation(0);
      try {
        localStorage.removeItem(`scorpio_receipt_rotation_${receipt.id}`);
      } catch {
        // ignore storage errors
      }
      if (onUpdateDataUrl) onUpdateDataUrl(rotatedDataUrl);
    } catch {
      // ignore rotation errors
    } finally {
      setRotating(false);
    }
  };

  const updateItemsState = (next: ReceiptItemTag[]) => {
    setItems(next);
    if (receipt) receipt.detectedItems = next;
    if (onUpdateItems) onUpdateItems(next);
  };

  if (!receipt) return null;

  const handleCopy = () => {
    if (receipt.ocrText) {
      navigator.clipboard.writeText(receipt.ocrText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = receipt.dataUrl;
    a.download = receipt.name || 'receipt.jpg';
    a.click();
  };

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center ${isMaximized ? 'p-0' : 'p-4'} bg-slate-900/30 dark:bg-black/80 backdrop-blur-sm animate-fadeIn`}>
      <div className={`relative w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col ${isMaximized ? 'h-screen max-w-none max-h-none rounded-none' : 'max-w-3xl rounded-2xl h-[90vh]'}`}>
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold truncate">{receipt.name}</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Uploaded {new Date(receipt.uploadedAt).toLocaleDateString()}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsMaximized(m => !m)}
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition"
              title={isMaximized ? 'Restore' : 'Maximize'}
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            {onDeleteReceipt && (
              <button
                type="button"
                onClick={onDeleteReceipt}
                className="p-2 rounded-lg text-rose-500 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                title="Delete receipt image"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Image Display */}
        <div
          style={{ height: `${imageHeightVh}vh` }}
          className="shrink-0 overflow-hidden p-3 relative flex flex-col items-center gap-2 bg-slate-100 dark:bg-slate-950"
        >
          <div className="relative w-full flex-1 min-h-0 flex flex-col rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={handleDownload}
                className="absolute top-2 right-2 z-20 p-2 rounded-full bg-black/50 text-white hover:bg-black/70 backdrop-blur-sm transition shadow-md"
                title="Download image"
                aria-label="Download image"
              >
                <Download className="w-4 h-4" />
              </button>
              <div
                className="w-full flex-1 min-h-0 overflow-auto touch-pan-x touch-pan-y block"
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
                const container = e.currentTarget;
                const img = container.querySelector('img');
                let minZoom = 1;
                if (img && img.naturalWidth > 0 && img.naturalHeight > 0 && container.clientWidth > 0 && container.clientHeight > 0) {
                  const fullWidthHeight = container.clientWidth * (img.naturalHeight / img.naturalWidth);
                  if (fullWidthHeight > container.clientHeight) {
                    minZoom = container.clientHeight / fullWidthHeight;
                  }
                }
                const nextZoom = Math.max(minZoom, Math.min(4, pinchStartZoomRef.current * (dist / pinchStartDistRef.current)));
                setZoom(nextZoom);
              }
            }}
            onTouchEnd={() => {
              pinchStartDistRef.current = null;
            }}
          >
            <img
              src={receipt.dataUrl}
              alt={receipt.name}
              style={{
                transform: `rotate(${rotation}deg)`,
                width: `${zoom * 100}%`,
              }}
              className="max-w-none h-auto block mx-auto transition-transform duration-150"
            />
              </div>
            </div>
          <div className="shrink-0 flex flex-wrap items-center justify-center gap-2 relative z-10">
            <button
              type="button"
              onClick={() => setIsOcrOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-600/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-600/50 transition border border-emerald-300 dark:border-emerald-500/30"
            >
              <Sparkles className="w-3.5 h-3.5" />
              OCR
            </button>
            <button
              type="button"
              onClick={handleRotate90}
              disabled={rotating}
              className="flex items-center justify-center p-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition border border-slate-300 dark:border-slate-700 shadow-sm disabled:opacity-50"
              title="Rotate 90° clockwise"
              aria-label="Rotate image"
            >
              {rotating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCw className="w-3.5 h-3.5" />}
            </button>
            {getGeminiApiKey().trim() && (
              <button
                type="button"
                onClick={handleRunGemini}
                disabled={recognizing}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-600/30 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-600/50 transition border border-amber-300 dark:border-amber-500/30 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {recognizing ? 'Identifying...' : 'Gemini'}
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                updateItemsState([]);
                setSuggestedTypes([]);
                setResetting(true);
                try {
                  const { performOCR } = await import('../../utils/ocr');
                  const res = await performOCR(receipt.dataUrl);
                  receipt.ocrText = res.rawText;
                  const parsed = (res.rawText || '')
                    .split(/\r?\n/)
                    .map(l => l.trim())
                    .filter(Boolean)
                    .slice(0, 5)
                    .map((line, i) => ({ id: `${Date.now()}_${i}`, label: line, quantity: '', amount: '' }));
                  if (parsed.length > 0) updateItemsState(parsed);
                } finally {
                  setResetting(false);
                }
              }}
              disabled={resetting}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-600/50 transition border border-indigo-300 dark:border-indigo-500/30 disabled:opacity-50"
              title="Clear detected items and re-scan OCR"
            >
              {resetting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {resetting ? 'Resetting...' : 'Reset'}
            </button>
          </div>
        </div>

        {/* Draggable Resize Handle */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize image area"
          onTouchStart={e => {
            dragStartYRef.current = e.touches[0].clientY;
            dragStartHeightVhRef.current = imageHeightVh;
          }}
          onTouchMove={e => {
            if (dragStartYRef.current === null) return;
            const deltaVh = ((e.touches[0].clientY - dragStartYRef.current) / window.innerHeight) * 100;
            setImageHeightVh(Math.max(0, Math.min(70, dragStartHeightVhRef.current + deltaVh)));
          }}
          onTouchEnd={() => {
            dragStartYRef.current = null;
          }}
          onMouseDown={e => {
            e.preventDefault();
            dragStartYRef.current = e.clientY;
            dragStartHeightVhRef.current = imageHeightVh;
            const onMove = (ev: MouseEvent) => {
              if (dragStartYRef.current === null) return;
              const deltaVh = ((ev.clientY - dragStartYRef.current) / window.innerHeight) * 100;
              setImageHeightVh(Math.max(0, Math.min(70, dragStartHeightVhRef.current + deltaVh)));
            };
            const onUp = () => {
              dragStartYRef.current = null;
              window.removeEventListener('mousemove', onMove);
              window.removeEventListener('mouseup', onUp);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
          }}
          className="shrink-0 h-4 w-full flex items-center justify-center bg-slate-100 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 cursor-row-resize touch-none select-none"
          title="Drag up/down to resize image area"
        >
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Detected Items & Quantity Tagging */}
        <div className="flex-1 min-h-0 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-2 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" /> Identified Items &amp; Quantities
            </span>
          </div>
          {items.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="w-full p-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5"
                >
                  <input
                    type="text"
                    value={item.label}
                    placeholder="Item type (e.g. Tomato)"
                    onChange={e => {
                      const next = [...items];
                      next[idx] = { ...item, label: e.target.value };
                      updateItemsState(next);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={item.quantity || ''}
                      placeholder="Qty"
                      onChange={e => {
                        const next = [...items];
                        next[idx] = { ...item, quantity: e.target.value };
                        updateItemsState(next);
                      }}
                      className="w-16 min-w-0 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <UnitSelect
                      value={(item as { unit?: string }).unit || ''}
                      onChange={v => {
                        const next = [...items];
                        next[idx] = { ...item, unit: v } as ReceiptItemTag;
                        updateItemsState(next);
                      }}
                    />
                    <input
                      type="number"
                      step="any"
                      value={item.amount || ''}
                      placeholder="₹ Amt"
                      onChange={e => {
                        const next = [...items];
                        next[idx] = { ...item, amount: e.target.value };
                        updateItemsState(next);
                      }}
                      className="w-20 min-w-0 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = items.filter((_, i) => i !== idx);
                        updateItemsState(next);
                      }}
                      title="Delete item"
                      className="shrink-0 p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-900 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {recognizing && (
            <p className="text-[11px] text-indigo-400">Identifying product type from image...</p>
          )}
          {aiError && (
            <p className="text-[11px] text-amber-400">{aiError}</p>
          )}
          {!recognizing && suggestedTypes.length === 0 && !getGeminiApiKey() && (
            <p className="text-[11px] text-slate-400">
              Tip: Add a Gemini API key in Settings to auto-identify products from photos.
            </p>
          )}
          {suggestedTypes.length > 0 && (
            <select
              value=""
              onChange={e => {
                if (e.target.value) setNewItemLabel(e.target.value);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
            >
              <option value="">Suggested Item Type from image...</option>
              {suggestedTypes.map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}
          <div className="space-y-1.5">
            <input
              type="text"
              value={newItemLabel}
              onChange={e => setNewItemLabel(e.target.value)}
              placeholder="Item type (e.g. Tomato)"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newItemQty}
                onChange={e => setNewItemQty(e.target.value)}
                placeholder="Qty"
                className="w-16 min-w-0 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <UnitSelect value={newItemUnit} onChange={setNewItemUnit} />
              <input
                type="number"
                step="any"
                value={newItemAmount}
                onChange={e => setNewItemAmount(e.target.value)}
                placeholder="₹ Amt"
                className="w-20 min-w-0 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newItemLabel.trim()) return;
                  const next = [
                    ...items,
                    {
                      id: `item-${Date.now()}`,
                      label: newItemLabel.trim(),
                      quantity: newItemQty.trim() || undefined,
                      unit: newItemUnit || undefined,
                      amount: newItemAmount.trim() || undefined
                    } as ReceiptItemTag
                  ];
                  updateItemsState(next);
                  setNewItemLabel('');
                  setNewItemQty('');
                  setNewItemUnit('');
                  setNewItemAmount('');
                }}
                title="Add item"
                aria-label="Add item"
                className="shrink-0 p-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* OCR Text Drawer if available */}
        {receipt.ocrText && (
          <div className="flex-[0.7] min-h-0 flex flex-col p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-2">
            <div className="flex items-center justify-between shrink-0">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Recognized OCR Content
              </span>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy Text'}
              </button>
            </div>
            <p className="flex-1 min-h-0 text-xs text-slate-700 dark:text-slate-300 font-mono bg-white dark:bg-slate-950 p-2.5 rounded-lg overflow-y-auto leading-relaxed border border-slate-200 dark:border-slate-800">
              {receipt.ocrText}
            </p>
          </div>
        )}
      </div>

      {isOcrOpen && (
        <OCRModal
          isOpen={isOcrOpen}
          onClose={() => setIsOcrOpen(false)}
          imageSource={receipt.dataUrl}
          initialText={receipt.ocrText}
        />
      )}
    </div>
  );
};
