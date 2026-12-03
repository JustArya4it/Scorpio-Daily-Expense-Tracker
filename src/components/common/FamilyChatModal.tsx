import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  X,
  RefreshCw,
  MessageCircle,
  CheckCheck,
  Clock,
  Sparkles,
  Video,
  ExternalLink
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDatabase } from '../../context/DatabaseContext';
import type { FamilyRelationship } from '../../types';
import {
  buildFamilyVideoRoom,
  buildVideoCallJoinUrl,
  getThreadMessages,
  normalizeEmail,
  openExternalVideoCall
} from '../../utils/familyMessages';
import { formatDate } from '../../utils/formatters';
import { UserAvatar } from './UserAvatar';

interface FamilyChatModalProps {
  peerEmail: string;
  peerName: string;
  peerPicture?: string;
  relationship?: FamilyRelationship;
  initialShowVideoMenu?: boolean;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  'Hi! Please accept my Family & Friends request.',
  'Shared my monthly expense summary with you.',
  'Can you check this month\'s budget?'
];

export const FamilyChatModal: React.FC<FamilyChatModalProps> = ({
  peerEmail,
  peerName,
  peerPicture,
  relationship,
  initialShowVideoMenu = false,
  onClose
}) => {
  const { user, accessToken } = useAuth();
  const {
    familyMessages,
    familyAvatars,
    sendFamilyMessage,
    refreshFamilyMessages,
    markFamilyThreadRead,
    isOnline
  } = useDatabase();

  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showVideoPanel, setShowVideoPanel] = useState(initialShowVideoMenu);
  const [isStartingCall, setIsStartingCall] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const resolvedPeerPicture = peerPicture || familyAvatars[normalizeEmail(peerEmail)];

  // Keep fixed inset-0 bound strictly to WebView bounds so the composer is never cut off;
  // only add extra bottom padding if an overlay keyboard shrinks visualViewport independently.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const updateInset = () => {
      const layoutH = document.documentElement.clientHeight || window.innerHeight;
      const diff = Math.round(layoutH - vv.height - vv.offsetTop);
      setKeyboardInset(diff > 40 ? diff : 0);
    };

    updateInset();
    vv.addEventListener('resize', updateInset);
    vv.addEventListener('scroll', updateInset);
    return () => {
      vv.removeEventListener('resize', updateInset);
      vv.removeEventListener('scroll', updateInset);
    };
  }, []);

  const threadMessages = useMemo(
    () => getThreadMessages(familyMessages, user.email, peerEmail),
    [familyMessages, user.email, peerEmail]
  );

  // Mark messages read when opened and whenever new messages arrive while open
  useEffect(() => {
    markFamilyThreadRead(peerEmail);
  }, [peerEmail, threadMessages.length, markFamilyThreadRead]);

  // Auto-scroll to latest message
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length]);

  // Poll faster (every 8s) while chat drawer is open
  useEffect(() => {
    if (user.isGuest || !accessToken || !isOnline) return;
    refreshFamilyMessages();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshFamilyMessages();
      }
    }, 8000);
    return () => window.clearInterval(timer);
  }, [user.isGuest, accessToken, isOnline, refreshFamilyMessages]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    setStatusNotice(null);
    try {
      await refreshFamilyMessages();
    } catch (err: any) {
      setStatusNotice(err?.message || 'Could not refresh messages right now.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = draft.trim();
    if (!text || isSending) return;

    setIsSending(true);
    setStatusNotice(null);
    setDraft('');
    try {
      const res = await sendFamilyMessage(peerEmail, peerName, text);
      if (!res.syncedToDrive && res.error) {
        setStatusNotice(res.error);
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleStartPrivateVideoCall = async () => {
    if (isStartingCall) return;
    setIsStartingCall(true);
    setStatusNotice(null);
    try {
      const { roomUrl } = buildFamilyVideoRoom(user.email, peerEmail, user.name || user.email.split('@')[0]);
      const res = await sendFamilyMessage(
        peerEmail,
        peerName,
        `Started a Scorpio Video Call — tap Join Video Call to connect.`,
        { callRoomUrl: roomUrl, callProvider: 'vdo' }
      );
      if (!res.syncedToDrive && res.error) {
        setStatusNotice(res.error);
      }
      setShowVideoPanel(false);
      openExternalVideoCall(roomUrl);
    } finally {
      setIsStartingCall(false);
    }
  };

  const handleOpenGoogleMeet = async () => {
    setShowVideoPanel(false);
    await sendFamilyMessage(
      peerEmail,
      peerName,
      `Opening Google Meet for a video call with you — I'll share the Meet link shortly.`
    );
    openExternalVideoCall('https://meet.google.com/new');
  };

  const normalizedMe = normalizeEmail(user.email);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
      style={keyboardInset > 0 ? { paddingBottom: `${keyboardInset}px` } : undefined}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg h-[min(78vh,560px)] max-h-[94%] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              src={resolvedPeerPicture}
              name={peerName}
              sizeClass="w-10 h-10"
              textSizeClass="text-sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                  {peerName}
                </h3>
                {relationship && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                    {relationship}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate">{peerEmail}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowVideoPanel((prev) => !prev)}
              title="Video Call"
              aria-label="Video Call"
              className={`min-h-[40px] px-2.5 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
                showVideoPanel
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/80'
              }`}
            >
              <Video className="w-4 h-4" />
              <span className="hidden sm:inline">Video</span>
            </button>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              title="Refresh messages"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-emerald-500' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Video Call Launcher Strip */}
        {showVideoPanel && (
          <div className="px-4 py-3 bg-emerald-50/90 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-900/60 space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <Video className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Start a Video Call with {peerName}
              </p>
              <button
                type="button"
                onClick={() => setShowVideoPanel(false)}
                className="text-emerald-700/70 hover:text-emerald-900 dark:text-emerald-300/70"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
              Sends an instant Join Call button to {peerName}&apos;s chat with a live alert.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleStartPrivateVideoCall}
                disabled={isStartingCall}
                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
              >
                <Video className="w-4 h-4" />
                {isStartingCall ? 'Starting...' : 'Instant Video Room'}
              </button>
              <button
                type="button"
                onClick={handleOpenGoogleMeet}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-emerald-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Google Meet
              </button>
            </div>
          </div>
        )}

        {/* Status notice */}
        {statusNotice && (
          <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/50 text-[11px] font-medium text-amber-800 dark:text-amber-300 shrink-0">
            {statusNotice}
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/60 dark:bg-slate-950/40">
          {threadMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <MessageCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Message or Video Call {peerName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                  Messages and video call invites sync through Google Drive with {peerEmail}.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setDraft(q)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-emerald-400 transition"
                  >
                    <Sparkles className="w-3 h-3 text-emerald-500 shrink-0" />
                    <span>{q}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            threadMessages.map((msg, idx) => {
              const isMine = normalizeEmail(msg.senderEmail) === normalizedMe;
              const prevMsg = idx > 0 ? threadMessages[idx - 1] : null;
              const currentDay = msg.sentAt.slice(0, 10);
              const prevDay = prevMsg ? prevMsg.sentAt.slice(0, 10) : '';
              const showDateDivider = currentDay !== prevDay;
              const timeStr = new Date(msg.sentAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
              });
              const msgAvatar = msg.senderPicture || resolvedPeerPicture;

              return (
                <React.Fragment key={msg.id}>
                  {showDateDivider && (
                    <div className="flex justify-center py-1">
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                        {formatDate(currentDay)}
                      </span>
                    </div>
                  )}

                  <div className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
                    {!isMine && (
                      <UserAvatar
                        src={msgAvatar}
                        name={msg.senderName || peerName}
                        sizeClass="w-6 h-6"
                        textSizeClass="text-[10px]"
                      />
                    )}
                    <div
                      className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs shadow-xs space-y-1.5 ${
                        isMine
                          ? 'bg-emerald-600 text-white rounded-br-md'
                          : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-md'
                      }`}
                    >
                      {!isMine && (
                        <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          {msg.senderName || peerName}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words leading-relaxed">
                        {msg.text}
                      </p>

                      {msg.callRoomUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            openExternalVideoCall(
                              buildVideoCallJoinUrl(msg.callRoomUrl!, user.name || user.email.split('@')[0])
                            )
                          }
                          className={`w-full min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                            isMine
                              ? 'bg-white text-emerald-700 hover:bg-emerald-50'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
                          }`}
                        >
                          <Video className="w-4 h-4" />
                          <span>Join Video Call</span>
                          <ExternalLink className="w-3 h-3 opacity-80" />
                        </button>
                      )}

                      <div
                        className={`flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                          isMine ? 'text-emerald-100/85' : 'text-slate-400'
                        }`}
                      >
                        <span>{timeStr}</span>
                        {isMine && (
                          msg.source === 'drive' ? (
                            <CheckCheck className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3 opacity-80" />
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="px-3.5 pt-3 pb-5 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            placeholder={`Write a message to ${peerName}...`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={() => {
              window.setTimeout(() => {
                scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
              }, 180);
            }}
            maxLength={500}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="submit"
            disabled={!draft.trim() || isSending}
            className="min-h-[44px] min-w-[44px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{isSending ? 'Sending...' : 'Send'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
