import React, { useCallback, useEffect, useState } from 'react';
import { PauseCircle, RefreshCw, Volume2, VolumeX, X } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import type { RemoteGameSession, RetroGameId } from '../../types';
import { isGameSoundEnabled, setGameSoundMuted } from '../../utils/soundEffects';
import { registerBackHandler } from '../../utils/backNavigation';
import { getGameTheme } from '../../utils/retroGames';

interface GameShellModalProps {
  title: string;
  subtitle?: string;
  gameId?: RetroGameId;
  remoteSession?: RemoteGameSession | null;
  canHold?: boolean;
  onHoldAndExit?: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

export const GameShellModal: React.FC<GameShellModalProps> = ({
  title,
  subtitle,
  gameId,
  remoteSession,
  canHold = false,
  onHoldAndExit,
  onClose,
  children
}) => {
  const { refreshGameSessions } = useDatabase();
  const [muted, setMuted] = useState(!isGameSoundEnabled());
  const [isSyncing, setIsSyncing] = useState(false);
  const [showExitPrompt, setShowExitPrompt] = useState(false);

  const theme = getGameTheme(gameId ?? 'snake');

  const requestClose = useCallback(() => {
    if (canHold && onHoldAndExit) {
      setShowExitPrompt(true);
    } else {
      onClose();
    }
  }, [canHold, onHoldAndExit, onClose]);

  useEffect(() => {
    return registerBackHandler('game-shell-modal', requestClose);
  }, [requestClose]);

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
      className="fixed inset-0 z-50 flex items-center justify-center p-1 sm:p-3 bg-slate-950/90 backdrop-blur-md animate-fadeIn"
      onClick={requestClose}
    >
      <div
        className={`relative w-full max-w-4xl h-[96dvh] sm:h-[92vh] ${theme.cabinetBg} text-slate-100 rounded-2xl sm:rounded-3xl border ${theme.borderClass} shadow-2xl flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={`flex items-center justify-between gap-2 px-4 py-2.5 sm:py-3 border-b ${theme.borderClass} ${theme.headerBg} shrink-0`}>
          <div className="min-w-0">
            <h2 className="font-black text-sm sm:text-base text-white truncate">{title}</h2>
            {subtitle && (
              <p className={`text-[11px] ${theme.subtitleClass} font-semibold truncate`}>{subtitle}</p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {remoteSession && (
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={isSyncing}
                title="Sync match state"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-800/90 text-slate-300 hover:text-emerald-400 transition"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-emerald-400' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Unmute game sounds' : 'Mute game sounds'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-800/90 text-slate-300 hover:text-white transition"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close game"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-800/90 text-slate-400 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-4 select-none flex flex-col">
          {children}
        </div>

        {/* Exit or Hold / Save Confirmation */}
        {showExitPrompt && (
          <div className="absolute inset-0 z-30 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl space-y-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
                <PauseCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-base text-white">Pause or Exit Game?</h3>
                <p className="text-xs text-slate-400 mt-1">
                  You can hold your current progress and resume from this exact state later, or exit now.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowExitPrompt(false);
                    onHoldAndExit?.();
                  }}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition"
                >
                  Hold &amp; Save for Later
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExitPrompt(false);
                    onClose();
                  }}
                  className="w-full py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-xs uppercase tracking-wider transition"
                >
                  Exit Without Saving
                </button>
                <button
                  type="button"
                  onClick={() => setShowExitPrompt(false)}
                  className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition"
                >
                  Keep Playing
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
