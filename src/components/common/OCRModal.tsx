import React, { useState, useEffect } from 'react';
import { X, Copy, Check, Sparkles, Calendar, IndianRupee, Loader2, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import {
  performOCR,
  extractAmountsFromText,
  extractDatesFromText,
  normalizeOcrCurrencyText,
  OCRResult
} from '../../utils/ocr';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { FullScreenImageViewer } from './FullScreenImageViewer';

interface OCRModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageSource: string; // Data URL
  initialText?: string;
  onApplyAmount?: (amount: number) => void;
  onApplyDate?: (dateStr: string) => void;
  onSaveText?: (text: string) => void;
}

export const OCRModal: React.FC<OCRModalProps> = ({
  isOpen,
  onClose,
  imageSource,
  initialText,
  onApplyAmount,
  onApplyDate,
  onSaveText
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [ocrResult, setOcrResult] = useState<OCRResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isFullViewerOpen, setIsFullViewerOpen] = useState(false);

  useEffect(() => {
    if (isOpen && imageSource) {
      if (initialText) {
        const cleanInitial = normalizeOcrCurrencyText(initialText);
        setOcrResult({
          rawText: cleanInitial,
          detectedAmounts: extractAmountsFromText(cleanInitial),
          detectedDates: extractDatesFromText(cleanInitial)
        });
      } else {
        // Run OCR automatically
        runOcr();
      }
    }
  }, [isOpen, imageSource, initialText]);

  const runOcr = async () => {
    setLoading(true);
    setProgress(0);
    setError(null);
    try {
      const result = await performOCR(imageSource, p => setProgress(p));
      setOcrResult(result);
      if (onSaveText) onSaveText(result.rawText);
    } catch (err: any) {
      console.error('OCR processing error:', err);
      setError(err.message || 'Failed to extract text from receipt.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (ocrResult?.rawText) {
      navigator.clipboard.writeText(ocrResult.rawText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center ${isMaximized ? 'p-0' : 'p-4'} bg-black/70 backdrop-blur-sm animate-fadeIn`}>
      <div className={`relative w-full bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col ${isMaximized ? 'h-screen max-w-none max-h-none rounded-none' : 'max-w-2xl rounded-2xl max-h-[90vh]'}`}>
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Offline OCR Text Extractor</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Instant on-device text & number recognition</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsMaximized(m => !m)}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title={isMaximized ? 'Restore' : 'Maximize'}
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Image & OCR Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="space-y-2">
              <div className="relative rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 max-h-56 flex items-center justify-center shadow-sm">
                <img src={imageSource} alt="Receipt preview" className="object-contain max-h-56 w-full" />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsFullViewerOpen(true)}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-emerald-500" />
                  Full Screen
                </button>
                <button
                  type="button"
                  onClick={runOcr}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Re-scan OCR
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setLoading(true);
                  setError(null);
                  try {
                    const { identifyNonReceiptItem } = await import('../../utils/itemRecognition');
                    const blob = await fetch(imageSource).then(r => r.blob());
                    const file = new File([blob], 'receipt.jpg', { type: blob.type || 'image/jpeg' });
                    const desc = await identifyNonReceiptItem(file, ocrResult?.rawText || '');
                    if (desc) {
                      setOcrResult(prev => prev ? { ...prev, rawText: desc } : { rawText: desc, detectedAmounts: [], detectedDates: [] });
                    } else {
                      setError('Gemini could not identify this image. Check your Gemini API key in Settings.');
                    }
                  } catch {
                    setError('Gemini identification failed.');
                  } finally {
                    setLoading(false);
                  }
                }}
                className="w-full py-1.5 px-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Identify with Gemini
              </button>
            </div>

            <div className="space-y-3">
              {loading ? (
                <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center space-y-3">
                  <Loader2 className="w-8 h-8 text-emerald-500 animate-spin mx-auto" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Extracting text offline... ({progress}%)
                  </p>
                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              ) : error ? (
                <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-300 text-sm">
                  <p className="font-semibold">OCR Notice</p>
                  <p className="text-xs mt-1">{error}</p>
                  <button
                    onClick={runOcr}
                    className="mt-3 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 transition"
                  >
                    Retry OCR
                  </button>
                </div>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Detected Suggestions:
                    </p>
                    <button
                      type="button"
                      onClick={runOcr}
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Re-scan OCR
                    </button>
                  </div>

                  {/* Detected Amounts */}
                  {ocrResult && ocrResult.detectedAmounts.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <IndianRupee className="w-3.5 h-3.5 text-emerald-500" /> Tap to fill Amount:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {ocrResult.detectedAmounts.map((amt, idx) => (
                          <button
                            key={idx}
                            onClick={() => {
                              if (onApplyAmount) onApplyAmount(amt);
                            }}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition"
                          >
                            {formatCurrency(amt)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Detected Dates */}
                  {ocrResult && ocrResult.detectedDates.length > 0 && (
                    <div className="space-y-1 mt-2">
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-blue-500" /> Tap to fill Date:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {ocrResult.detectedDates.map((dStr, idx) => (
                          <button
                            key={idx}
                            onClick={() => {
                              if (onApplyDate) onApplyDate(dStr);
                            }}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:hover:bg-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800 transition"
                          >
                            {formatDate(dStr)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Raw Extracted Text Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Extracted Text
              </label>
              {ocrResult?.rawText && (
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied to clipboard' : 'Copy Text'}
                </button>
              )}
            </div>
            <textarea
              readOnly
              rows={6}
              value={ocrResult?.rawText || (loading ? 'Reading text from image...' : 'No text recognized.')}
              className="w-full text-xs font-mono p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 focus:outline-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
          >
            Done
          </button>
        </div>
      </div>

      {/* Full-Screen High-Resolution Image Viewer */}
      <FullScreenImageViewer
        isOpen={isFullViewerOpen}
        onClose={() => setIsFullViewerOpen(false)}
        src={imageSource}
        title="Original Receipt Image"
      />
    </div>
  );
};
