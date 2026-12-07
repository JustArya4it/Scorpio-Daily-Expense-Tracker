import React, { useEffect, useRef, useState } from 'react';
import { Crop, X, Check } from 'lucide-react';

interface ImageCropModalProps {
  imageUrl: string | null;
  fileName?: string;
  onCancel: () => void;
  onSkip: (dataUrl: string) => void;
  onCropComplete: (croppedDataUrl: string) => void;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  imageUrl,
  fileName,
  onCancel,
  onSkip,
  onCropComplete
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Percentage crop bounds (0-100)
  const [xPct, setXPct] = useState(5);
  const [yPct, setYPct] = useState(5);
  const [wPct, setWPct] = useState(90);
  const [hPct, setHPct] = useState(90);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!imageUrl) return;
    setLoaded(false);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setLoaded(true);
    };
    img.src = imageUrl;
  }, [imageUrl]);

  useEffect(() => {
    if (!loaded || !imgRef.current || !canvasRef.current) return;
    const img = imgRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const maxW = 460;
    const scale = Math.min(1, maxW / img.width);
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    // Dim outside crop area
    const rx = (xPct / 100) * canvas.width;
    const ry = (yPct / 100) * canvas.height;
    const rw = (wPct / 100) * canvas.width;
    const rh = (hPct / 100) * canvas.height;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 0, canvas.width, ry);
    ctx.fillRect(0, ry + rh, canvas.width, canvas.height - (ry + rh));
    ctx.fillRect(0, ry, rx, rh);
    ctx.fillRect(rx + rw, ry, canvas.width - (rx + rw), rh);

    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx, ry, rw, rh);
  }, [loaded, xPct, yPct, wPct, hPct]);

  if (!imageUrl) return null;

  const handleApplyCrop = () => {
    if (!imgRef.current) return;
    const img = imgRef.current;
    const sx = Math.round((xPct / 100) * img.width);
    const sy = Math.round((yPct / 100) * img.height);
    const sw = Math.max(20, Math.round((wPct / 100) * img.width));
    const sh = Math.max(20, Math.round((hPct / 100) * img.height));

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    onCropComplete(out.toDataURL('image/jpeg', 0.9));
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Crop className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-bold truncate">Crop Image {fileName ? `— ${fileName}` : ''}</h3>
          </div>
          <button onClick={onCancel} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          <div className="flex justify-center bg-slate-950 rounded-xl p-2 border border-slate-800">
            <canvas ref={canvasRef} className="max-w-full rounded-lg" />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Left ({xPct}%)</span>
              <input
                type="range"
                min={0}
                max={80}
                value={xPct}
                onChange={e => {
                  const v = Number(e.target.value);
                  setXPct(v);
                  if (v + wPct > 100) setWPct(100 - v);
                }}
                className="w-full accent-indigo-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Top ({yPct}%)</span>
              <input
                type="range"
                min={0}
                max={80}
                value={yPct}
                onChange={e => {
                  const v = Number(e.target.value);
                  setYPct(v);
                  if (v + hPct > 100) setHPct(100 - v);
                }}
                className="w-full accent-indigo-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Width ({wPct}%)</span>
              <input
                type="range"
                min={15}
                max={100 - xPct}
                value={wPct}
                onChange={e => setWPct(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Height ({hPct}%)</span>
              <input
                type="range"
                min={15}
                max={100 - yPct}
                value={hPct}
                onChange={e => setHPct(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-800 bg-slate-950/60">
          <button
            type="button"
            onClick={() => onSkip(imageUrl)}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200"
          >
            Use Original
          </button>
          <button
            type="button"
            onClick={handleApplyCrop}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <Check className="w-3.5 h-3.5" />
            Crop &amp; Use
          </button>
        </div>
      </div>
    </div>
  );
};
