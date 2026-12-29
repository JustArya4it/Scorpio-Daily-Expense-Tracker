import React, { useEffect, useRef, useState } from 'react';
import { Mic, AudioLines, Loader2, RefreshCw, Sparkles, Info, X, Flag, Check, Copy } from 'lucide-react';
import { parseVoiceExpense, type ParsedVoiceEntry } from '../../utils/voiceExpenseParser';

interface VoiceCartItem {
  name: string;
  qty: number;
  unit?: string;
  unitPrice: number;
  total: number;
}

interface VoiceEntryBarProps {
  onApply: (parsed: ParsedVoiceEntry, rawText: string) => string[];
  onCommand?: (cmd: 'stop' | 'cancel' | 'save' | 'expand' | 'fullscreen') => void;
  autoStart?: boolean;
  active?: boolean;
  snapshot?: Record<string, any>;
}

export const VoiceEntryBar: React.FC<VoiceEntryBarProps> = ({
  onApply,
  onCommand,
  autoStart = false,
  active = true,
  snapshot
}) => {
  const [voiceText, setVoiceText] = useState('');
  const [listening, setListening] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [wrongSaved, setWrongSaved] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'listening' | 'parsing' | 'waking'>('idle');
  const [cartItems, setCartItems] = useState<VoiceCartItem[]>([]);
  const [transcriptHistory, setTranscriptHistory] = useState<string[]>([]);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [showCartInfo, setShowCartInfo] = useState(false);
  const recognitionRef = useRef<any>(null);
  const restartTimerRef = useRef<any>(null);
  const statusTimerRef = useRef<any>(null);
  const manuallyStoppedRef = useRef<boolean>(false);
  const cartRef = useRef<VoiceCartItem[]>([]);
  cartRef.current = cartItems;

  const stop = () => {
    manuallyStoppedRef.current = true;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setListening(false);
    setVoiceStatus('idle');
  };

  const applyText = (input: string) => {
    if (!input.trim()) return;
    setTranscriptHistory(prev => [...prev, input.trim()]);
    const parsed = parseVoiceExpense(input);
    const lower = input.toLowerCase();
    let effectiveParsed = parsed;
    if (parsed.itemName && parsed.qty && parsed.unitPrice) {
      const next = [...cartRef.current];
      const existingIdx = next.findIndex(
        i => i.name.toLowerCase() === parsed.itemName!.toLowerCase()
      );
      const entry: VoiceCartItem = {
        name: parsed.itemName,
        qty: parsed.qty,
        unit: parsed.unit,
        unitPrice: parsed.unitPrice,
        total: Math.round(parsed.qty * parsed.unitPrice * 100) / 100
      };
      if (existingIdx >= 0) next[existingIdx] = entry;
      else next.push(entry);
      cartRef.current = next;
      setCartItems(next);
      const sum = Math.round(next.reduce((s, i) => s + i.total, 0) * 100) / 100;
      effectiveParsed = { ...parsed, amount: String(sum) };
    } else if (cartRef.current.length > 0 && parsed.amount) {
      const numVal = parseFloat(parsed.amount);
      const matchIdx = cartRef.current.findIndex(i => lower.includes(i.name.toLowerCase()));
      if (matchIdx >= 0 && numVal > 0) {
        const next = [...cartRef.current];
        const prev = next[matchIdx];
        const isQtyCorrection = /\b(?:qty|quantity|bottles?|kgs?|packs?|pieces?)\b/.test(lower) && !/\b(?:price|cost|rate|rupees?|rs|inr|each|per)\b/.test(lower);
        const updatedItem: VoiceCartItem = isQtyCorrection
          ? { ...prev, qty: numVal, total: Math.round(numVal * prev.unitPrice * 100) / 100 }
          : { ...prev, unitPrice: numVal, total: Math.round(prev.qty * numVal * 100) / 100 };
        next[matchIdx] = updatedItem;
        cartRef.current = next;
        setCartItems(next);
        const sum = Math.round(next.reduce((s, i) => s + i.total, 0) * 100) / 100;
        effectiveParsed = { ...parsed, amount: String(sum) };
      } else if (numVal > 0) {
        // Keep existing cart total instead of overwriting when a follow-up mentions a new amount
        const sum = Math.round(cartRef.current.reduce((s, i) => s + i.total, 0) * 100) / 100;
        effectiveParsed = { ...parsed, amount: String(sum) };
      }
    }
    const updated = onApply(effectiveParsed, input);
    setHint(
      updated.length > 0
        ? `Updated: ${updated.join(', ')}`
        : 'No matching fields found—try e.g. "250 lunch at Swiggy"'
    );
  };

  const startOrToggle = () => {
    if (listening) {
      stop();
      setHint('Stopped listening.');
      return;
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setHint('Voice not supported on this device—type above and tap Fill.');
      return;
    }
    const activeEl = document.activeElement as HTMLElement | null;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
      activeEl.blur();
    }
    manuallyStoppedRef.current = false;
    const launch = () => {
      if (manuallyStoppedRef.current) return;
      try {
        const rec = new SpeechRec();
        rec.lang = 'en-IN';
        rec.continuous = true;
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        recognitionRef.current = rec;
        setListening(true);
        setVoiceStatus('listening');
        setHint('Listening… keep speaking, or say "save" or "stop".');
        rec.onresult = (event: any) => {
          const lastIdx = event.results.length - 1;
          const transcript = (event.results?.[lastIdx]?.[0]?.transcript || '').trim();
          if (!transcript) return;
          setTranscriptHistory(prev => [...prev, transcript]);
          setVoiceStatus('parsing');
          if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
          statusTimerRef.current = setTimeout(() => {
            if (!manuallyStoppedRef.current) setVoiceStatus('listening');
          }, 500);
          const lower = transcript.toLowerCase();
          if (/\bcancel\b/.test(lower)) {
            stop();
            setHint('Closing form…');
            onCommand?.('cancel');
            return;
          }
          if (/\bstop\b/.test(lower)) {
            stop();
            setHint('Stopped listening.');
            onCommand?.('stop');
            return;
          }
          if (/\b(?:full\s*screen|maximi[sz]e)\b/.test(lower)) {
            setHint('Switching to full screen…');
            onCommand?.('fullscreen');
            return;
          }
          if (/\b(?:expand(?:\s+form)?|full\s+form)\b/.test(lower)) {
            stop();
            onCommand?.('expand');
            return;
          }
          if (/\b(?:open\s+)?camera\b/.test(lower)) {
            setHint('Opening camera…');
            window.dispatchEvent(new CustomEvent('scorpio:voice-camera'));
            return;
          }
          if (/\b(?:open\s+)?gallery\b/.test(lower)) {
            setHint('Opening gallery…');
            window.dispatchEvent(new CustomEvent('scorpio:voice-gallery'));
            return;
          }
          if (/\bsave(?:\s+entry)?\b/.test(lower)) {
            stop();
            setHint('Saving entry…');
            onCommand?.('save');
            return;
          }
          // If a dropdown is currently open, try picking an option from it first
          if ((window as any).__scorpioOpenSelect) {
            const pickDetail: { query: string; handled?: boolean; picked?: string } = { query: lower };
            window.dispatchEvent(new CustomEvent('scorpio:voice-pick-option', { detail: pickDetail }));
            if (pickDetail.handled) {
              setHint(`Selected: ${pickDetail.picked}`);
              return;
            }
          }
          // Try opening a dropdown when user says "open <field>" or a known dropdown field name
          const openMatch = lower.match(/^(?:open|show|select|choose)\s+(.+)$/);
          const dropdownQuery = openMatch
            ? openMatch[1].trim()
            : /^(category|bill type|health category|payment mode|status|deposit type|loan type|frequency|bank)$/.test(lower)
            ? lower
            : '';
          if (dropdownQuery) {
            const openDetail: { query: string; handled?: boolean; label?: string; count?: number } = { query: dropdownQuery };
            window.dispatchEvent(new CustomEvent('scorpio:voice-open-dropdown', { detail: openDetail }));
            if (openDetail.handled) {
              setHint(`Opened ${openDetail.label} (${openDetail.count} options) — say an option to select.`);
              return;
            }
          }
          setVoiceText(transcript);
          applyText(transcript);
        };
        rec.onerror = (ev: any) => {
          const err = ev?.error;
          if (err === 'not-allowed' || err === 'service-not-allowed') {
            stop();
            setHint('Mic permission denied—allow microphone access and try again.');
            return;
          }
          setVoiceStatus('waking');
          setHint('Listening… (restarting mic)');
        };
        rec.onend = () => {
          if (!manuallyStoppedRef.current) {
            setVoiceStatus('waking');
            if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
            restartTimerRef.current = setTimeout(() => launch(), 300);
          } else {
            setListening(false);
            setVoiceStatus('idle');
            recognitionRef.current = null;
          }
        };
        rec.start();
      } catch {
        setListening(false);
        recognitionRef.current = null;
        if (!manuallyStoppedRef.current) {
          restartTimerRef.current = setTimeout(() => launch(), 600);
        } else {
          setHint('Voice unavailable—type above and tap Fill.');
        }
      }
    };
    launch();
  };

  useEffect(() => {
    if (!active) {
      stop();
      setVoiceText('');
      setHint(null);
      setCartItems([]);
      setTranscriptHistory([]);
      setShowCartInfo(false);
      return;
    }
    try {
      const carried = sessionStorage.getItem('scorpio_quick_add_transcript');
      if (carried) {
        sessionStorage.removeItem('scorpio_quick_add_transcript');
        const list = JSON.parse(carried);
        if (Array.isArray(list) && list.length > 0) setTranscriptHistory(list);
      }
    } catch {
      // ignore
    }
    if (autoStart) {
      const t = setTimeout(() => startOrToggle(), 250);
      return () => clearTimeout(t);
    }
  }, [active, autoStart]);

  useEffect(() => {
    return () => stop();
  }, []);

  return (
    <div className="space-y-1.5">
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={startOrToggle}
          className={`p-2.5 rounded-xl border transition shrink-0 ${
            voiceStatus === 'parsing'
              ? 'bg-amber-500 text-white border-amber-500 animate-pulse'
              : voiceStatus === 'waking'
              ? 'bg-sky-500 text-white border-sky-500 animate-pulse'
              : listening
              ? 'bg-emerald-600 text-white border-emerald-600 animate-pulse'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-500'
          }`}
          title={voiceStatus === 'parsing' ? 'Parsing…' : voiceStatus === 'waking' ? 'Restarting mic…' : listening ? 'Listening (tap to stop)' : 'Voice entry'}
        >
          {voiceStatus === 'parsing' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : voiceStatus === 'waking' ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : listening ? (
            <AudioLines className="w-4 h-4" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
        </button>
        <div className="relative flex-1 min-w-0">
          <textarea
            rows={2}
            value={voiceText}
            onChange={e => setVoiceText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                applyText(voiceText);
              }
            }}
            placeholder='e.g. "250 lunch at Swiggy"'
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
          />
        </div>
        <div className="flex flex-col gap-1 shrink-0">
          <button
            type="button"
            onClick={() => applyText(voiceText)}
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Fill
          </button>
          {voiceText.trim() && (
            <button
              type="button"
              onClick={() => {
                try {
                  const prev = JSON.parse(localStorage.getItem('scorpio_voice_feedback_v1') || '[]');
                  prev.push({
                    transcript: voiceText,
                    parsed: snapshot || {},
                    createdAt: new Date().toISOString()
                  });
                  localStorage.setItem('scorpio_voice_feedback_v1', JSON.stringify(prev.slice(-100)));
                } catch {
                  // ignore
                }
                setWrongSaved(true);
                setVoiceText('');
                setHint('Flagged as wrong — saved for review.');
                setTimeout(() => setWrongSaved(false), 2000);
              }}
              className={`p-2 rounded-xl border flex items-center justify-center transition ${
                wrongSaved
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/70 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-100'
              }`}
              title={wrongSaved ? 'Saved for review' : 'Flag as wrong'}
            >
              {wrongSaved ? <Check className="w-3.5 h-3.5" /> : <Flag className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-1.5 px-1">
        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium truncate">
          {hint || ''}
        </p>
        <button
          type="button"
          onClick={() => setShowCartInfo(s => !s)}
          className="p-0.5 rounded-full text-slate-400 hover:text-indigo-500 transition shrink-0"
          title="Show breakdown & full transcription"
        >
          <Info className="w-3.5 h-3.5" />
        </button>
      </div>
      {showCartInfo && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setShowCartInfo(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-4 space-y-3 max-h-[80vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Voice Details
              </h4>
              <button
                type="button"
                onClick={() => setShowCartInfo(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {cartItems.length === 0 && transcriptHistory.length === 0 && (
              <p className="text-xs text-slate-400">No transcriptions yet.</p>
            )}
            {cartItems.length > 0 && (
              <div className="space-y-1.5 text-xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Item Breakdown</div>
                {cartItems.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                    <span className="capitalize truncate">{item.name} ({item.qty}{item.unit ? ` ${item.unit}` : ''} × ₹{item.unitPrice})</span>
                    <span className="font-semibold shrink-0 ml-2">₹{item.total}</span>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between font-bold text-slate-900 dark:text-white">
                  <span>Total</span>
                  <span>₹{Math.round(cartItems.reduce((s, i) => s + i.total, 0) * 100) / 100}</span>
                </div>
              </div>
            )}
            {transcriptHistory.length > 0 && (
              <div className={`space-y-1.5 text-xs ${cartItems.length > 0 ? 'pt-2 border-t border-slate-200 dark:border-slate-700' : ''}`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Full Transcription</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(transcriptHistory.join('\n'));
                      setCopiedTranscript(true);
                      setTimeout(() => setCopiedTranscript(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    {copiedTranscript ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedTranscript ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <ol className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-decimal list-inside">
                  {transcriptHistory.map((t, idx) => (
                    <li key={idx} className="break-words">{t}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
