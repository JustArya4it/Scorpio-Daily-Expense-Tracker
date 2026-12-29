import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Sparkles } from 'lucide-react';
import { parseVoiceExpense, type ParsedVoiceEntry } from '../../utils/voiceExpenseParser';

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
  const recognitionRef = useRef<any>(null);

  const stop = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setListening(false);
  };

  const applyText = (input: string) => {
    if (!input.trim()) return;
    const parsed = parseVoiceExpense(input);
    const updated = onApply(parsed, input);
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
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.continuous = true;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;
      setListening(true);
      setHint('Listening… keep speaking, or say "save" or "stop".');
      rec.onresult = (event: any) => {
        const lastIdx = event.results.length - 1;
        const transcript = (event.results?.[lastIdx]?.[0]?.transcript || '').trim();
        if (!transcript) return;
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
      rec.onerror = () => {
        setHint('Could not hear clearly—still listening or tap mic to stop.');
      };
      rec.onend = () => {
        if (recognitionRef.current) {
          try {
            rec.start();
          } catch {
            setListening(false);
            recognitionRef.current = null;
          }
        } else {
          setListening(false);
        }
      };
      rec.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      setHint('Voice unavailable—type above and tap Fill.');
    }
  };

  useEffect(() => {
    if (!active) {
      stop();
      setVoiceText('');
      setHint(null);
      return;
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
            listening
              ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-500'
          }`}
          title="Voice entry"
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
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
            className="w-full px-3 py-2 pr-14 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
          />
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
                setHint('Flagged as wrong — saved for review.');
              }}
              className="absolute right-2 bottom-2 px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100"
            >
              Wrong?
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => applyText(voiceText)}
          className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Fill
        </button>
      </div>
      {hint && (
        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium px-1">
          {hint}
        </p>
      )}
    </div>
  );
};
