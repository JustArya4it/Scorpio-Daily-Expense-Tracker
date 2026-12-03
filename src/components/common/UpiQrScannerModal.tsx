import React, { useEffect, useRef, useState } from 'react';
import { Camera, QrCode, Upload, X, AlertCircle } from 'lucide-react';
import { detectQrCodeText, isQrDetectorSupported, parseUpiUri, type ParsedUpiUri } from '../../utils/upiParser';

interface UpiQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected: (parsed: ParsedUpiUri) => void;
}

export const UpiQrScannerModal: React.FC<UpiQrScannerModalProps> = ({
  isOpen,
  onClose,
  onDetected
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    setError(null);
    setStarting(true);

    const startScan = async () => {
      if (!isQrDetectorSupported()) {
        setStarting(false);
        setError('Live QR scanning is not supported on this browser. Paste the UPI ID or upload a QR image below.');
        return;
      }
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setStarting(false);
        setError('Camera access is unavailable. Please upload a QR image or type the UPI ID manually.');
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStarting(false);

        timerId = window.setInterval(async () => {
          if (cancelled || !videoRef.current || videoRef.current.readyState < 2) return;
          const raw = await detectQrCodeText(videoRef.current);
          if (!raw) return;
          const parsed = parseUpiUri(raw);
          if (parsed) {
            stopCamera();
            if (timerId !== null) window.clearInterval(timerId);
            onDetected(parsed);
            onClose();
          }
        }, 350);
      } catch (err: any) {
        if (!cancelled) {
          setStarting(false);
          setError(err?.message || 'Unable to start camera for QR scan.');
        }
      }
    };

    startScan();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearInterval(timerId);
      stopCamera();
    };
  }, [isOpen, onDetected, onClose]);

  const handleUploadQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const bitmap = await createImageBitmap(file);
      const raw = await detectQrCodeText(bitmap);
      bitmap.close?.();
      if (!raw) {
        setError('No QR code found in that image. Please try a clearer photo.');
        return;
      }
      const parsed = parseUpiUri(raw);
      if (!parsed) {
        setError('QR code detected, but it is not a valid UPI payment QR.');
        return;
      }
      onDetected(parsed);
      onClose();
    } catch {
      setError('Could not scan QR from the selected image.');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-emerald-500" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Scan Merchant UPI QR</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {starting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-300 bg-slate-900/70">
                <Camera className="w-6 h-6 text-emerald-400 animate-pulse" />
                Starting camera...
              </div>
            )}
            <div className="pointer-events-none absolute inset-8 border-2 border-emerald-400/70 rounded-2xl" />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-500" />
              Scan QR from Gallery
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleUploadQrImage}
            />
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
