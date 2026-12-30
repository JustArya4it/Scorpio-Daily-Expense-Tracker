import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Plus, Receipt, CreditCard, HeartPulse, Maximize2, Minimize2, ExternalLink, Mic, AudioLines, Loader2, RefreshCw, Sparkles, Flag, Check, Info, Copy } from 'lucide-react';
import { parseVoiceExpense, evalAddSub } from '../../utils/voiceExpenseParser';
import { useDatabase } from '../../context/DatabaseContext';
import { useAuth } from '../../context/AuthContext';
import { getTodayDateString } from '../../utils/formatters';
import { getCategoriesForGroup, getDefaultCategory } from '../../utils/customCategories';
import { registerBackHandler } from '../../utils/backNavigation';
import { ThemedSelect } from './ThemedSelect';
import type { ExpenseCategory, BillType, HealthSubCategory } from '../../types';

interface QuickAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  autoStartVoice?: boolean;
}

type QuickGroup = 'expenses' | 'bills' | 'health';

export const QuickAddModal: React.FC<QuickAddModalProps> = ({ isOpen, onClose, autoStartVoice = false }) => {
  const { db, scheduleAutoSync } = useDatabase();
  const { user } = useAuth();
  const navigate = useNavigate();
  const userKey = user?.email || 'guest';

  const [group, setGroup] = useState<QuickGroup>('expenses');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [date, setDate] = useState(getTodayDateString());
  const [saving, setSaving] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [voiceText, setVoiceText] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'listening' | 'parsing' | 'waking'>('idle');
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const [wrongSaved, setWrongSaved] = useState(false);
  const [transcriptHistory, setTranscriptHistory] = useState<string[]>([]);
  const [showVoiceInfo, setShowVoiceInfo] = useState(false);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [voiceHighlight, setVoiceHighlight] = useState<string[]>([]);
  const recognitionRef = React.useRef<any>(null);
  const statusTimerRef = React.useRef<any>(null);
  const draftRef = React.useRef({ group, amount, category, paidTo, date, transcriptHistory });
  draftRef.current = { group, amount, category, paidTo, date, transcriptHistory };

  const hlClass = (field: string) =>
    voiceHighlight.includes(field)
      ? 'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 shadow-sm shadow-emerald-500/20 transition-all duration-300'
      : 'transition-all duration-300';

  const stopVoiceCapture = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    recognitionRef.current = null;
    setListening(false);
    setVoiceStatus('idle');
  };

  const applyParsedVoice = (input: string) => {
    if (!input.trim()) return;
    const parsed = parseVoiceExpense(input);
    const updated: string[] = [];
    if (parsed.group) {
      setGroup(parsed.group);
      updated.push('group');
    }
    if (parsed.category) {
      setCategory(parsed.category);
      updated.push('category');
    }
    if (parsed.amount) {
      setAmount(parsed.amount);
      updated.push('amount');
    }
    if (parsed.paidTo) {
      setPaidTo(parsed.paidTo);
      updated.push('payee');
    }
    if (parsed.date && parsed.hasExplicitDate) {
      setDate(parsed.date);
      updated.push('date');
    }
    if (updated.length > 0) setVoiceHighlight(updated);
    setVoiceHint(updated.length > 0 ? `Updated: ${updated.join(', ')}` : 'No matching fields found—try e.g. "250 lunch at Swiggy"');
  };

  const startVoiceCapture = () => {
    if (listening) {
      stopVoiceCapture();
      setVoiceHint('Stopped listening.');
      return;
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceHint('Voice not supported on this device—type above and tap Fill.');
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
      setVoiceStatus('listening');
      setVoiceHint('Listening… keep speaking, or say "save" or "stop".');
      rec.onresult = (event: any) => {
        const lastIdx = event.results.length - 1;
        const transcript = (event.results?.[lastIdx]?.[0]?.transcript || '').trim();
        if (!transcript) return;
        setTranscriptHistory(prev => [...prev, transcript]);
        setVoiceStatus('parsing');
        if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
        statusTimerRef.current = setTimeout(() => {
          if (recognitionRef.current) setVoiceStatus('listening');
        }, 500);
        const lower = transcript.toLowerCase();
        if (/\bcancel\b/.test(lower)) {
          stopVoiceCapture();
          sessionStorage.removeItem('scorpio_quick_add_draft');
          onClose();
          return;
        }
        if (/\bstop\b/.test(lower)) {
          stopVoiceCapture();
          setVoiceHint('Stopped listening.');
          return;
        }
        if (/\b(?:full\s*screen|maximi[sz]e)\b/.test(lower)) {
          setIsMaximized(true);
          setVoiceHint('Switched to full screen.');
          return;
        }
        if (/\b(?:expand(?:\s+form)?|full\s+form)\b/.test(lower)) {
          stopVoiceCapture();
          const current = draftRef.current;
          if (current.transcriptHistory.length > 0) {
            sessionStorage.setItem('scorpio_quick_add_transcript', JSON.stringify(current.transcriptHistory));
          }
          sessionStorage.setItem(
            'scorpio_quick_add_draft',
            JSON.stringify({ ...current, voiceActive: true })
          );
          navigate(`/${current.group}?quickAdd=1`);
          window.dispatchEvent(new CustomEvent('scorpio:quickadd-expand', { detail: { group: current.group } }));
          requestAnimationFrame(() => onClose());
          return;
        }
        if (/\bsave(?:\s+entry)?\b/.test(lower)) {
          stopVoiceCapture();
          setVoiceHint('Saving entry…');
          const form = document.querySelector('form') as HTMLFormElement | null;
          form?.requestSubmit();
          return;
        }
        if ((window as any).__scorpioOpenSelect) {
          const pickDetail: { query: string; handled?: boolean; picked?: string } = { query: lower };
          window.dispatchEvent(new CustomEvent('scorpio:voice-pick-option', { detail: pickDetail }));
          if (pickDetail.handled) {
            setVoiceHint(`Selected: ${pickDetail.picked}`);
            return;
          }
        }
        const openMatch = lower.match(/^(?:open|show|select|choose)\s+(.+)$/);
        const dropdownQuery = openMatch
          ? openMatch[1].trim()
          : /^(category|bill type|health category|payment mode|status)$/.test(lower)
          ? lower
          : '';
        if (dropdownQuery) {
          const openDetail: { query: string; handled?: boolean; label?: string; count?: number } = { query: dropdownQuery };
          window.dispatchEvent(new CustomEvent('scorpio:voice-open-dropdown', { detail: openDetail }));
          if (openDetail.handled) {
            setVoiceHint(`Opened ${openDetail.label} (${openDetail.count} options) — say an option to select.`);
            return;
          }
        }
        setVoiceText(transcript);
        applyParsedVoice(transcript);
      };
      rec.onerror = () => {
        setVoiceHint('Could not hear clearly—still listening or tap mic to stop.');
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
      setVoiceHint('Voice unavailable—type above and tap Fill.');
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopVoiceCapture();
      setAmount('');
      setPaidTo('');
      setCategory('');
      setDate(getTodayDateString());
      setVoiceText('');
      setVoiceHint(null);
      setTranscriptHistory([]);
      setShowVoiceInfo(false);
      setVoiceHighlight([]);
      return;
    }
    if (autoStartVoice) {
      const t = setTimeout(() => startVoiceCapture(), 200);
      return () => clearTimeout(t);
    }
  }, [isOpen, autoStartVoice]);

  useEffect(() => {
    if (!isOpen) return;
    return registerBackHandler('global-quick-add-modal', onClose);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    if (group === 'expenses') {
      setCategory(getDefaultCategory(userKey, 'expenses', 'Food & Dining'));
    } else if (group === 'bills') {
      setCategory(getDefaultCategory(userKey, 'bills', 'Credit Card'));
    } else {
      setCategory(getDefaultCategory(userKey, 'health', 'Doctor Consultation'));
    }
  }, [group, isOpen, userKey]);

  if (!isOpen) return null;

  const defaultList =
    group === 'bills'
      ? ['Credit Card', 'Electricity', 'Internet/Broadband', 'Mobile', 'Rent', 'Insurance', 'Other']
      : group === 'health'
      ? ['Doctor Consultation', 'Pharmacy & Medicines', 'Lab Tests', 'Hospitalization', 'Insurance', 'Other']
      : ['Food & Dining', 'Groceries', 'Transport', 'Shopping', 'Utilities', 'Entertainment', 'Health & Medical', 'Other'];
  const categories = getCategoriesForGroup(userKey, group, defaultList);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!num || num <= 0) return;

    setSaving(true);
    try {
      const now = new Date().toISOString();
      if (group === 'bills') {
        await db.bills.add({
          billerName: paidTo.trim() || category || 'Quick Bill',
          billType: (category || 'Credit Card') as BillType,
          dueDate: date,
          totalDue: num,
          status: 'Pending',
          paidTo: paidTo.trim() || undefined,
          receipts: [],
          createdAt: now,
          updatedAt: now
        });
      } else if (group === 'health') {
        await db.expenses.add({
          amount: num,
          date,
          category: 'Health & Medical',
          isHealth: true,
          healthSubCategory: (category || 'Doctor Consultation') as HealthSubCategory,
          paymentMode: 'UPI',
          paidTo: paidTo.trim() || undefined,
          receipts: [],
          createdAt: now,
          updatedAt: now
        });
      } else {
        await db.expenses.add({
          amount: num,
          date,
          category: (category || 'Food & Dining') as ExpenseCategory,
          isHealth: category === 'Health & Medical',
          paymentMode: 'UPI',
          paidTo: paidTo.trim() || undefined,
          receipts: [],
          createdAt: now,
          updatedAt: now
        });
      }
      scheduleAutoSync();
      setAmount('');
      setPaidTo('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center ${isMaximized ? 'p-0' : 'p-4'} bg-slate-950/80 backdrop-blur-sm animate-fadeIn`}>
      <div className={`w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col ${isMaximized ? 'h-screen max-w-none max-h-none rounded-none' : 'max-w-md rounded-2xl max-h-[90vh]'}`}>
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
          <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-500" />
            Quick Add
          </h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsMaximized(m => !m)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              title={isMaximized ? 'Restore' : 'Maximize'}
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
          {/* Voice / Smart Entry */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={startVoiceCapture}
                className={`p-2.5 rounded-xl border transition shrink-0 ${
                  voiceStatus === 'parsing'
                    ? 'bg-amber-500 text-white border-amber-500 animate-pulse'
                    : voiceStatus === 'waking'
                    ? 'bg-sky-500 text-white border-sky-500 animate-pulse'
                    : listening
                    ? 'bg-emerald-600 text-white border-emerald-600 animate-pulse'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-500'
                }`}
                title="Voice entry (or hold + button)"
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
                      applyParsedVoice(voiceText);
                    }
                  }}
                  placeholder='e.g. "250 lunch at Swiggy"'
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                />
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => applyParsedVoice(voiceText)}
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
                          parsed: { group, amount, category, paidTo, date },
                          createdAt: new Date().toISOString()
                        });
                        localStorage.setItem('scorpio_voice_feedback_v1', JSON.stringify(prev.slice(-100)));
                      } catch {
                        // ignore
                      }
                      setWrongSaved(true);
                      setVoiceText('');
                      setVoiceHint('Flagged as wrong — saved for review.');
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
                {voiceHint || ''}
              </p>
              <button
                type="button"
                onClick={() => setShowVoiceInfo(s => !s)}
                className="p-0.5 rounded-full text-slate-400 hover:text-indigo-500 transition shrink-0"
                title="Show full transcription"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            {showVoiceInfo && (
              <div
                className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
                onClick={() => setShowVoiceInfo(false)}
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
                      onClick={() => setShowVoiceInfo(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      title="Close"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {transcriptHistory.length === 0 ? (
                    <p className="text-xs text-slate-400">No transcriptions yet.</p>
                  ) : (
                    <div className="space-y-1.5 text-xs">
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

          {/* Group Selector */}
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'expenses', label: 'Expenses', icon: Receipt, activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm' },
              { id: 'bills', label: 'Bills', icon: CreditCard, activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-sm' },
              { id: 'health', label: 'Health', icon: HeartPulse, activeClass: 'bg-rose-600 text-white border-rose-600 shadow-sm' }
            ] as const).map(item => {
              const Icon = item.icon;
              const active = group === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGroup(item.id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition ${
                    active
                      ? item.activeClass
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Amount (₹) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                autoFocus={!autoStartVoice}
                value={amount}
                onChange={e => setAmount(e.target.value)}
                onBlur={() => setAmount(v => evalAddSub(v))}
                onKeyDown={e => {
                  if (e.key === 'Enter' && /[+-]/.test(amount)) {
                    e.preventDefault();
                    setAmount(v => evalAddSub(v));
                  }
                }}
                placeholder="0.00"
                className={`w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 ${hlClass('amount')}`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className={`w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 ${hlClass('date')}`}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              {group === 'bills' ? 'Bill Type' : group === 'health' ? 'Health Category' : 'Category'}
            </label>
            <ThemedSelect
              value={category}
              onChange={setCategory}
              options={categories.map((c: string) => ({ value: c, label: c }))}
              placeholder="Select category"
              buttonClassName={`!py-2.5 !text-sm ${hlClass('category')}`}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              {group === 'bills' ? 'Biller / Pay To' : 'Pay To / Recipient'}
            </label>
            <input
              type="text"
              value={paidTo}
              onChange={e => setPaidTo(e.target.value)}
              placeholder={group === 'bills' ? 'e.g. BESCOM, HDFC Card' : 'e.g. Swiggy, Apollo Pharmacy'}
              className={`w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 ${hlClass('payee')}`}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                const wasListening = listening;
                stopVoiceCapture();
                if (transcriptHistory.length > 0) {
                  sessionStorage.setItem('scorpio_quick_add_transcript', JSON.stringify(transcriptHistory));
                }
                sessionStorage.setItem(
                  'scorpio_quick_add_draft',
                  JSON.stringify({ group, amount, category, paidTo, date, voiceActive: wasListening, voiceText })
                );
                navigate(`/${group}?quickAdd=1`);
                window.dispatchEvent(new CustomEvent('scorpio:quickadd-expand', { detail: { group } }));
                requestAnimationFrame(() => onClose());
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Expand
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAmount('');
                  setPaidTo('');
                  setCategory('');
                  setDate(getTodayDateString());
                  setVoiceText('');
                  setVoiceHint(null);
                  stopVoiceCapture();
                  sessionStorage.removeItem('scorpio_quick_add_draft');
                  onClose();
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Entry'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
