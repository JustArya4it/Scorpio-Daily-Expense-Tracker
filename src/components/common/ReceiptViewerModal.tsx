import React, { useState } from 'react';
import { X, Copy, Check, Download, FileText, Sparkles, Tag, Plus } from 'lucide-react';
import type { ReceiptAttachment, ReceiptItemTag } from '../../types';
import { OCRModal } from './OCRModal';

interface ReceiptViewerModalProps {
  receipt: ReceiptAttachment | null;
  onClose: () => void;
}

export const ReceiptViewerModal: React.FC<ReceiptViewerModalProps> = ({ receipt, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [isOcrOpen, setIsOcrOpen] = useState(false);
  const [items, setItems] = useState<ReceiptItemTag[]>(receipt?.detectedItems || []);
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemQty, setNewItemQty] = useState('');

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-3xl bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-800 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-slate-800 bg-slate-950/60">
          <div>
            <h3 className="text-sm font-semibold truncate max-w-xs sm:max-w-md">{receipt.name}</h3>
            <p className="text-[11px] text-slate-400">
              Uploaded {new Date(receipt.uploadedAt).toLocaleDateString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsOcrOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/30 text-emerald-400 text-xs font-semibold hover:bg-emerald-600/50 transition border border-emerald-500/30"
            >
              <Sparkles className="w-3.5 h-3.5" />
              OCR
            </button>
            <button
              onClick={handleDownload}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="Download image"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Image Display */}
        <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-950">
          <img
            src={receipt.dataUrl}
            alt={receipt.name}
            className="max-h-[60vh] max-w-full object-contain rounded-lg"
          />
        </div>

        {/* Detected Items & Quantity Tagging */}
        <div className="px-4 py-3 border-t border-slate-800 bg-slate-900/90 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-indigo-400" /> Identified Items &amp; Quantities
            </span>
          </div>
          {items.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs"
                >
                  <input
                    type="text"
                    value={item.quantity || ''}
                    placeholder="Qty (e.g. 500g)"
                    onChange={e => {
                      const next = [...items];
                      next[idx] = { ...item, quantity: e.target.value };
                      setItems(next);
                      if (receipt) receipt.detectedItems = next;
                    }}
                    className="w-24 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-amber-300 placeholder:text-slate-500"
                  />
                  <span className="font-semibold text-white">{item.label}</span>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newItemQty}
              onChange={e => setNewItemQty(e.target.value)}
              placeholder="Qty (e.g. 500 Grams)"
              className="w-32 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <input
              type="text"
              value={newItemLabel}
              onChange={e => setNewItemLabel(e.target.value)}
              placeholder="Item name (e.g. Tomato)"
              className="flex-1 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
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
                    quantity: newItemQty.trim() || undefined
                  }
                ];
                setItems(next);
                if (receipt) receipt.detectedItems = next;
                setNewItemLabel('');
                setNewItemQty('');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white"
            >
              <Plus className="w-3 h-3" /> Add
            </button>
          </div>
        </div>

        {/* OCR Text Drawer if available */}
        {receipt.ocrText && (
          <div className="p-4 border-t border-slate-800 bg-slate-900 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-emerald-400" /> Recognized OCR Content
              </span>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1 text-xs text-emerald-400 hover:underline"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy Text'}
              </button>
            </div>
            <p className="text-xs text-slate-300 font-mono bg-slate-950 p-2.5 rounded-lg max-h-24 overflow-y-auto leading-relaxed border border-slate-800">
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
