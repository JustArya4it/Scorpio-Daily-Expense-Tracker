import React, { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Trash2, Sparkles, Loader2, FileText, CheckCircle2, Maximize2, Eye } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Camera as CapCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import type { ReceiptAttachment } from '../../types';
import { compressImage } from '../../utils/imageCompression';
import { performOCR } from '../../utils/ocr';
import { parseBankOrUpiText, isPaymentReceiptText, type ParsedBankOrUpiDetails } from '../../utils/upiParser';
import { identifyNonReceiptItem } from '../../utils/itemRecognition';
import { recordOcrDiagnostic } from '../../utils/bugLogger';
import { OCRModal } from './OCRModal';
import { WebcamModal } from './WebcamModal';
import { FullScreenImageViewer } from './FullScreenImageViewer';
import { ImageCropModal } from './ImageCropModal';
import { extractItemTagsFromText, formatItemTagsForNotes } from '../../utils/itemRecognition';
import { suppressAppLockFor, clearAppLockSuppression } from '../../services/biometricAuth';

interface ReceiptUploaderProps {
  receipts: ReceiptAttachment[];
  onChange: (receipts: ReceiptAttachment[]) => void;
  onAutoFillAmount?: (amount: number) => void;
  onAutoFillDate?: (dateStr: string) => void;
  onAutoFillDetails?: (details: ParsedBankOrUpiDetails) => void;
  onAutoFillItemDescription?: (description: string) => void;
}

export const ReceiptUploader: React.FC<ReceiptUploaderProps> = ({
  receipts,
  onChange,
  onAutoFillAmount,
  onAutoFillDate,
  onAutoFillDetails,
  onAutoFillItemDescription
}) => {
  const processImageOcr = async (file: File): Promise<string> => {
    const ocr = await performOCR(file);
    const extractedText = ocr.rawText || '';
    const isReceipt = isPaymentReceiptText(extractedText);
    if (isReceipt) {
      const details = extractedText.trim() ? parseBankOrUpiText(extractedText) : undefined;
      recordOcrDiagnostic({
        fileName: file.name,
        isPaymentReceipt: true,
        rawText: extractedText,
        detectedAmounts: ocr.detectedAmounts,
        detectedDates: ocr.detectedDates,
        extractedDetails: details
      });
      if (ocr.detectedAmounts.length > 0 && onAutoFillAmount) {
        onAutoFillAmount(ocr.detectedAmounts[0]);
      }
      if (ocr.detectedDates.length > 0 && onAutoFillDate) {
        onAutoFillDate(ocr.detectedDates[0]);
      }
      if (details && onAutoFillDetails) {
        onAutoFillDetails(details);
      }
    }
    return extractedText;
  };
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [compressing, setCompressing] = useState(false);
  const [activeOcrReceipt, setActiveOcrReceipt] = useState<ReceiptAttachment | null>(null);
  const [viewerReceipt, setViewerReceipt] = useState<ReceiptAttachment | null>(null);
  const [isWebcamOpen, setIsWebcamOpen] = useState(false);
  const [pendingCrop, setPendingCrop] = useState<{ dataUrl: string; name: string } | null>(null);

  const handleFiles = async (files: FileList | File[] | null) => {
    setTimeout(clearAppLockSuppression, 600);
    if (!files || files.length === 0) return;
    setCompressing(true);

    const newAttachments: ReceiptAttachment[] = [];
    const fileArray = Array.from(files);

    // If a single image is selected, offer cropping first
    if (fileArray.length === 1 && fileArray[0].type.startsWith('image/')) {
      const file = fileArray[0];
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPendingCrop({ dataUrl: reader.result, name: file.name });
        }
        setCompressing(false);
      };
      reader.readAsDataURL(file);
      return;
    }

    for (let i = 0; i < fileArray.length; i++) {
      const file = fileArray[i];
      if (!file.type.startsWith('image/')) continue;

      try {
        // Run OCR on the original sharp image first
        let extractedText = '';
        try {
          extractedText = await processImageOcr(file);
        } catch (e) {
          console.warn('Initial OCR notice:', e);
        }

        // Compress image for lightweight storage
        const compressed = await compressImage(file);
        const detectedItems = extractItemTagsFromText(extractedText);
        newAttachments.push({
          id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          name: file.name,
          dataUrl: compressed.dataUrl,
          ocrText: extractedText,
          detectedItems,
          sizeBytes: compressed.sizeBytes,
          uploadedAt: new Date().toISOString()
        });
      } catch (err) {
        console.error('Failed to process image file:', err);
      }
    }

    onChange([...receipts, ...newAttachments]);
    setCompressing(false);
  };

  const handleCameraClick = async () => {
    // If running inside Capacitor native mobile app, launch native camera
    if (Capacitor.isNativePlatform()) {
      suppressAppLockFor(45000);
      try {
        const photo = await CapCamera.getPhoto({
          quality: 90,
          allowEditing: false,
          resultType: CameraResultType.DataUrl,
          source: CameraSource.Camera
        });

        if (photo.dataUrl) {
          const res = await fetch(photo.dataUrl);
          const blob = await res.blob();
          const file = new File([blob], `receipt_${Date.now()}.jpg`, { type: 'image/jpeg' });
          await handleFiles([file]);
          return;
        }
      } catch (err) {
        console.warn('Native camera cancelled or failed, falling back to webcam/input:', err);
      } finally {
        setTimeout(clearAppLockSuppression, 800);
      }
    }

    // If running in browser and webcam API is supported, open live WebcamModal
    if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
      setIsWebcamOpen(true);
    } else {
      suppressAppLockFor(45000);
      cameraInputRef.current?.click();
    }
  };

  useEffect(() => {
    const onVoiceCamera = () => handleCameraClick();
    const onVoiceGallery = async () => {
      if (Capacitor.isNativePlatform()) {
        suppressAppLockFor(45000);
        try {
          const photo = await CapCamera.getPhoto({
            quality: 85,
            allowEditing: false,
            resultType: CameraResultType.DataUrl,
            source: CameraSource.Photos
          });
          if (photo.dataUrl) {
            const res = await fetch(photo.dataUrl);
            const blob = await res.blob();
            const file = new File([blob], `gallery_${Date.now()}.jpg`, { type: 'image/jpeg' });
            await handleFiles([file]);
            return;
          }
        } catch (err) {
          console.warn('Native gallery cancelled or failed:', err);
          return;
        } finally {
          setTimeout(clearAppLockSuppression, 800);
        }
      }
      fileInputRef.current?.click();
    };
    window.addEventListener('scorpio:voice-camera', onVoiceCamera);
    window.addEventListener('scorpio:voice-gallery', onVoiceGallery);
    return () => {
      window.removeEventListener('scorpio:voice-camera', onVoiceCamera);
      window.removeEventListener('scorpio:voice-gallery', onVoiceGallery);
    };
  }, []);

  const removeReceipt = (id: string) => {
    onChange(receipts.filter(r => r.id !== id));
  };

  const handleUpdateOcrText = (receiptId: string, text: string) => {
    onChange(
      receipts.map(r => (r.id === receiptId ? { ...r, ocrText: text } : r))
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          Receipts & Documents ({receipts.length})
        </label>
        <span className="text-[11px] text-slate-500">Auto-compressed + OCR</span>
      </div>

      {/* Upload buttons */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleCameraClick}
          disabled={compressing}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition border border-slate-200 dark:border-slate-700"
        >
          <Camera className="w-4 h-4 text-emerald-500" />
          Camera
        </button>

        <button
          type="button"
          onClick={() => {
            suppressAppLockFor(45000);
            fileInputRef.current?.click();
          }}
          disabled={compressing}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition border border-slate-200 dark:border-slate-700"
        >
          <ImageIcon className="w-4 h-4 text-blue-500" />
          Gallery / Files
        </button>

        {/* Hidden inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={e => handleFiles(e.target.files)}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={e => handleFiles(e.target.files)}
        />

        {compressing && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Processing & extracting text...
          </div>
        )}
      </div>

      {/* Thumbnails list */}
      {receipts.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
          {receipts.map(receipt => (
            <div
              key={receipt.id}
              className="relative group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-sm overflow-hidden flex flex-col justify-between"
            >
              <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-950 flex items-center justify-center group/img">
                <img
                  src={receipt.dataUrl}
                  alt={receipt.name}
                  className="object-cover w-full h-full cursor-pointer hover:scale-105 transition duration-300"
                  onClick={() => setActiveOcrReceipt(receipt)}
                  title="Click to view full screen"
                />
                {receipt.ocrText && (
                  <div className="absolute top-1 left-1 bg-black/60 backdrop-blur-md rounded px-1.5 py-0.5 text-[10px] text-white flex items-center gap-1 pointer-events-none">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    OCR
                  </div>
                )}
                {/* Full-screen hover overlay button */}
                <button
                  type="button"
                  onClick={() => setActiveOcrReceipt(receipt)}
                  className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition flex items-center justify-center gap-1.5 text-white"
                >
                  <Maximize2 className="w-4 h-4 text-emerald-400 drop-shadow" />
                  <span className="text-xs font-semibold drop-shadow">Full Screen</span>
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveOcrReceipt(receipt)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    title="View Original Full Screen"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOcrReceipt(receipt)}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 text-[11px] font-semibold hover:bg-emerald-100 transition"
                    title="Extract & View OCR Text"
                  >
                    <Sparkles className="w-3 h-3" />
                    OCR Text
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => removeReceipt(receipt.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 transition"
                  title="Remove receipt"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Live Webcam Modal */}
      <WebcamModal
        isOpen={isWebcamOpen}
        onClose={() => setIsWebcamOpen(false)}
        onCapture={file => handleFiles([file])}
        onFallbackToFile={() => cameraInputRef.current?.click()}
      />

      {/* OCR Modal */}
      {activeOcrReceipt && (
        <OCRModal
          isOpen={!!activeOcrReceipt}
          onClose={() => setActiveOcrReceipt(null)}
          imageSource={activeOcrReceipt.dataUrl}
          initialText={activeOcrReceipt.ocrText}
          onApplyAmount={amt => {
            if (onAutoFillAmount) onAutoFillAmount(amt);
          }}
          onApplyDate={dStr => {
            if (onAutoFillDate) onAutoFillDate(dStr);
          }}
          onSaveText={text => handleUpdateOcrText(activeOcrReceipt.id, text)}
        />
      )}

      {/* Full-Screen High-Resolution Image Viewer */}
      {viewerReceipt && (
        <FullScreenImageViewer
          isOpen={!!viewerReceipt}
          onClose={() => setViewerReceipt(null)}
          src={viewerReceipt.dataUrl}
          title={viewerReceipt.name || 'Receipt Image'}
        />
      )}

      {/* Image Crop Modal */}
      {pendingCrop && (
        <ImageCropModal
          imageUrl={pendingCrop.dataUrl}
          fileName={pendingCrop.name}
          onCancel={() => setPendingCrop(null)}
          onSkip={async dataUrl => {
            const name = pendingCrop.name;
            setPendingCrop(null);
            setCompressing(true);
            try {
              const blob = await (await fetch(dataUrl)).blob();
              const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
              let extractedText = '';
              try {
                extractedText = await processImageOcr(file);
              } catch {
                // ignore OCR failure
              }
              const compressed = await compressImage(file);
              const detectedItems = extractItemTagsFromText(extractedText);
              if (detectedItems.length > 0 && onAutoFillDetails) {
                onAutoFillDetails({ paymentMode: 'UPI', notes: formatItemTagsForNotes(detectedItems) });
              }
              onChange([
                ...receipts,
                {
                  id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                  name,
                  dataUrl: compressed.dataUrl,
                  ocrText: extractedText,
                  detectedItems,
                  sizeBytes: compressed.sizeBytes,
                  uploadedAt: new Date().toISOString()
                }
              ]);
            } finally {
              setCompressing(false);
            }
          }}
          onCropComplete={async croppedDataUrl => {
            const name = pendingCrop.name;
            setPendingCrop(null);
            setCompressing(true);
            try {
              const blob = await (await fetch(croppedDataUrl)).blob();
              const file = new File([blob], name, { type: 'image/jpeg' });
              let extractedText = '';
              try {
                extractedText = await processImageOcr(file);
              } catch {
                // ignore OCR failure
              }
              const compressed = await compressImage(file);
              const detectedItems = extractItemTagsFromText(extractedText);
              if (detectedItems.length > 0 && onAutoFillDetails) {
                onAutoFillDetails({ paymentMode: 'UPI', notes: formatItemTagsForNotes(detectedItems) });
              }
              onChange([
                ...receipts,
                {
                  id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                  name,
                  dataUrl: compressed.dataUrl,
                  ocrText: extractedText,
                  detectedItems,
                  sizeBytes: compressed.sizeBytes,
                  uploadedAt: new Date().toISOString()
                }
              ]);
            } finally {
              setCompressing(false);
            }
          }}
        />
      )}
    </div>
  );
};
