import React, { useEffect, useState } from 'react';
import { RefreshCw, Volume2, VolumeX, X } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import type { RemoteGameSession } from '../../types';
import { isGameSoundEnabled, setGameSoundMuted } from '../../utils/soundEffects';
import { registerBackHandler } from '../../utils/backNavigation';

interface GameShellModalProps {
  title: string;
  subtitle?: string;
  remoteSession?: RemoteGameSession | null;
  onClose: () => void;
  children: React.ReactNode;
}

export const GameShellModal: React.FC<GameShellModalProps> = ({
  title,
  subtitle,
  remoteSession,
  onClose,
  children
}) => {
  const { refreshGameSessions } = useDatabase();
  const [muted, setMuted] = useState(!isGameSoundEnabled());
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    return registerBackHandler('game-shell-modal', onClose);
  }, [onClose]);

  // Poll every 2.5 seconds while inside an active or pending remote match
  useEffect(() => {
    if (!remoteSession || remoteSession.status === 'finished' || remoteSession.status === 'declined') {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshGameSessions();
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [remoteSession?.sessionId, remoteSession?.status, refreshGameSessions]);

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    setGameSoundMuted(nextMuted);
  };

  const handleManualRefresh = async () => {
    setIsSyncing(true);
    try {
      await refreshGameSessions();
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[95vh] bg-slate-950 text-slate-100 rounded-t-3xl sm:rounded-3xl border border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-slate-900/90 shrink-0">
          <div className="min-w-0">
            <h2 className="font-black text-sm sm:text-base text-white truncate">{title}</h2>
            {subtitle && (
              <p className="text-[11px] text-emerald-400 font-semibold truncate">{subtitle}</p>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {remoteSession && (
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={isSyncing}
                title="Sync match state"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:text-emerald-400 transition"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-emerald-400' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Unmute game sounds' : 'Mute game sounds'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:text-white transition"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close game"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-800 text-slate-400 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 select-none">
          {children}
        </div>
      </div>
    </div>
  );
};
