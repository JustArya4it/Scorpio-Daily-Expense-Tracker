import React, { useEffect, useRef, useState } from 'react';
import { Crop, X, Check, RotateCw } from 'lucide-react';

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
  const dragRef = useRef<{
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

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

  const handleRotate90 = () => {
    const img = imgRef.current;
    if (!img) return;
    const out = document.createElement('canvas');
    out.width = img.height;
    out.height = img.width;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    const rotatedUrl = out.toDataURL('image/jpeg', 0.92);
    const nextImg = new Image();
    nextImg.onload = () => {
      imgRef.current = nextImg;
      setXPct(5);
      setYPct(5);
      setWPct(90);
      setHPct(90);
      setLoaded(l => !l);
      setTimeout(() => setLoaded(true), 0);
    };
    nextImg.src = rotatedUrl;
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/30 dark:bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Crop className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
            <h3 className="text-sm font-bold truncate">Crop Image {fileName ? `— ${fileName}` : ''}</h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onCancel}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Cancel and retake"
              aria-label="Cancel crop"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          <div className="flex justify-center bg-slate-950 rounded-xl p-2 border border-slate-800">
            <div
              className="relative inline-block touch-none select-none"
              onPointerMove={e => {
                const drag = dragRef.current;
                const canvas = canvasRef.current;
                if (!drag || !canvas) return;
                const rect = canvas.getBoundingClientRect();
                const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
                const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
                const minSize = 15;
                if (drag.mode === 'move') {
                  setXPct(Math.max(0, Math.min(100 - drag.origW, Math.round(drag.origX + dxPct))));
                  setYPct(Math.max(0, Math.min(100 - drag.origH, Math.round(drag.origY + dyPct))));
                } else if (drag.mode === 'se') {
                  setWPct(Math.max(minSize, Math.min(100 - drag.origX, Math.round(drag.origW + dxPct))));
                  setHPct(Math.max(minSize, Math.min(100 - drag.origY, Math.round(drag.origH + dyPct))));
                } else if (drag.mode === 'nw') {
                  const nx = Math.max(0, Math.min(drag.origX + drag.origW - minSize, Math.round(drag.origX + dxPct)));
                  const ny = Math.max(0, Math.min(drag.origY + drag.origH - minSize, Math.round(drag.origY + dyPct)));
                  setXPct(nx);
                  setYPct(ny);
                  setWPct(drag.origW + (drag.origX - nx));
                  setHPct(drag.origH + (drag.origY - ny));
                } else if (drag.mode === 'ne') {
                  const ny = Math.max(0, Math.min(drag.origY + drag.origH - minSize, Math.round(drag.origY + dyPct)));
                  setYPct(ny);
                  setWPct(Math.max(minSize, Math.min(100 - drag.origX, Math.round(drag.origW + dxPct))));
                  setHPct(drag.origH + (drag.origY - ny));
                } else if (drag.mode === 'sw') {
                  const nx = Math.max(0, Math.min(drag.origX + drag.origW - minSize, Math.round(drag.origX + dxPct)));
                  setXPct(nx);
                  setWPct(drag.origW + (drag.origX - nx));
                  setHPct(Math.max(minSize, Math.min(100 - drag.origY, Math.round(drag.origH + dyPct))));
                }
              }}
              onPointerUp={() => {
                dragRef.current = null;
              }}
              onPointerCancel={() => {
                dragRef.current = null;
              }}
            >
              <canvas ref={canvasRef} className="max-w-full rounded-lg block" />
              {/* Direct interactive crop box */}
              <div
                onPointerDown={e => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = {
                    mode: 'move',
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: xPct,
                    origY: yPct,
                    origW: wPct,
                    origH: hPct
                  };
                }}
                style={{
                  left: `${xPct}%`,
                  top: `${yPct}%`,
                  width: `${wPct}%`,
                  height: `${hPct}%`
                }}
                className="absolute border-2 border-indigo-400 cursor-move"
              >
                {(['nw', 'ne', 'sw', 'se'] as const).map(corner => (
                  <div
                    key={corner}
                    onPointerDown={e => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      dragRef.current = {
                        mode: corner,
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: xPct,
                        origY: yPct,
                        origW: wPct,
                        origH: hPct
                      };
                    }}
                    className={`absolute w-5 h-5 bg-indigo-500 border-2 border-white rounded-full shadow ${
                      corner === 'nw'
                        ? '-top-2.5 -left-2.5 cursor-nwse-resize'
                        : corner === 'ne'
                        ? '-top-2.5 -right-2.5 cursor-nesw-resize'
                        : corner === 'sw'
                        ? '-bottom-2.5 -left-2.5 cursor-nesw-resize'
                        : '-bottom-2.5 -right-2.5 cursor-nwse-resize'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 text-center">
            Drag inside the box to move, or drag the corner handles to resize.
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={handleRotate90}
            className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            title="Rotate 90° clockwise"
            aria-label="Rotate image"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSkip(imageUrl)}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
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
    </div>
  );
};
