import React, { useEffect, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDatabase } from '../../context/DatabaseContext';
import type { RemoteGameSession } from '../../types';
import { normalizeEmail } from '../../utils/familyMessages';
import { playGameMoveSound, playGameScoreSound, playGameWinSound } from '../../utils/soundEffects';

const SYMBOLS = ['🌟', '💎', '🚀', '🍀', '🎯', '🔥', '🎵', '🦊'];

export interface MemoryState {
  deck: string[];
  matched: boolean[];
  flippedIndices: number[]; // length 0..2
  turn: 1 | 2;
  scores: [number, number];
  moves: number;
  finished: boolean;
}

export function createInitialMemoryState(): MemoryState {
  const pool = [...SYMBOLS, ...SYMBOLS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return {
    deck: pool,
    matched: Array(pool.length).fill(false),
    flippedIndices: [],
    turn: 1,
    scores: [0, 0],
    moves: 0,
    finished: false
  };
}

interface MemoryMatchGameProps {
  remoteSession?: RemoteGameSession | null;
}

export const MemoryMatchGame: React.FC<MemoryMatchGameProps> = ({ remoteSession }) => {
  const { user } = useAuth();
  const { submitGameMove, recordGameHighScore } = useDatabase();
  const [mode, setMode] = useState<'solo' | 'pass'>('solo');
  const [localState, setLocalState] = useState<MemoryState>(createInitialMemoryState);
  const [remotePeekIndices, setRemotePeekIndices] = useState<number[]>([]);
  const [isBusy, setIsBusy] = useState(false);

  const isRemote = Boolean(remoteSession);
  const me = normalizeEmail(user.email);
  const isHost = remoteSession ? normalizeEmail(remoteSession.hostEmail) === me : true;
  const myPlayer: 1 | 2 = isRemote ? (isHost ? 1 : 2) : 1;

  const state: MemoryState = (() => {
    if (remoteSession) {
      try {
        return JSON.parse(remoteSession.stateJson) as MemoryState;
      } catch {
        return createInitialMemoryState();
      }
    }
    return localState;
  })();

  const isMyTurn = isRemote
    ? normalizeEmail(remoteSession!.turnEmail) === me && !state.finished
    : !state.finished;

  // Clear remote local peek whenever synchronized move count or turn changes
  useEffect(() => {
    if (isRemote) {
      setRemotePeekIndices([]);
    }
  }, [isRemote, state.moves, remoteSession?.turnEmail]);

  // Resolve 2 non-matching flipped cards after brief peek (local/pass modes only)
  useEffect(() => {
    if (isRemote || state.flippedIndices.length !== 2) return;
    const [a, b] = state.flippedIndices;
    if (state.deck[a] === state.deck[b]) return;

    const timer = window.setTimeout(() => {
      const nextTurn: 1 | 2 = state.turn === 1 ? 2 : 1;
      setLocalState({
        ...state,
        flippedIndices: [],
        turn: mode === 'solo' ? 1 : nextTurn
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [state, isRemote, mode]);

  const handleCardTap = async (idx: number) => {
    if (!isMyTurn || isBusy || state.finished) return;
    const activeFlipped = isRemote ? remotePeekIndices : state.flippedIndices;
    if (state.matched[idx] || activeFlipped.includes(idx)) return;
    if (activeFlipped.length >= 2) return;

    playGameMoveSound();
    const nextFlipped = [...activeFlipped, idx];

    if (nextFlipped.length === 1) {
      if (isRemote) {
        setRemotePeekIndices(nextFlipped);
      } else {
        setLocalState({ ...state, flippedIndices: nextFlipped });
      }
      return;
    }

    const [a, b] = nextFlipped;
    const isMatch = state.deck[a] === state.deck[b];

    if (isMatch) {
      const nextMatched = [...state.matched];
      nextMatched[a] = true;
      nextMatched[b] = true;
      const pIdx = state.turn === 1 ? 0 : 1;
      const nextScores: [number, number] = [
        state.scores[0] + (pIdx === 0 ? 1 : 0),
        state.scores[1] + (pIdx === 1 ? 1 : 0)
      ];
      const done = nextMatched.every(Boolean);
      const nextState: MemoryState = {
        ...state,
        matched: nextMatched,
        flippedIndices: [],
        scores: nextScores,
        moves: state.moves + 1,
        finished: done
      };
      if (done) {
        playGameWinSound();
        if (!isRemote && mode === 'solo') {
          recordGameHighScore('memory', Math.max(10, 100 - nextState.moves * 3), 'max');
        } else if (isRemote) {
          const winnerP = nextScores[0] > nextScores[1] ? 1 : nextScores[1] > nextScores[0] ? 2 : 0;
          if (winnerP === myPlayer) recordGameHighScore('memory', 1, 'increment');
        }
      } else {
        playGameScoreSound();
      }

      if (remoteSession) {
        setIsBusy(true);
        setRemotePeekIndices([]);
        try {
          const opp = isHost ? remoteSession.guestEmail : remoteSession.hostEmail;
          const winnerEmail = done
            ? nextScores[0] > nextScores[1]
              ? remoteSession.hostEmail
              : nextScores[1] > nextScores[0]
              ? remoteSession.guestEmail
              : undefined
            : undefined;
          await submitGameMove(
            remoteSession.sessionId,
            JSON.stringify(nextState),
            done ? opp : me, // extra turn on match unless game finished
            done ? 'finished' : 'active',
            winnerEmail
          );
        } finally {
          setIsBusy(false);
        }
      } else {
        setLocalState(nextState);
      }
    } else {
      // Show both cards briefly; swap turn
      const peekState: MemoryState = {
        ...state,
        flippedIndices: nextFlipped,
        moves: state.moves + 1
      };
      if (remoteSession) {
        setIsBusy(true);
        const opp = isHost ? remoteSession.guestEmail : remoteSession.hostEmail;
        const afterTurn: MemoryState = {
          ...peekState,
          flippedIndices: [],
          turn: state.turn === 1 ? 2 : 1
        };
        setRemotePeekIndices(nextFlipped);
        window.setTimeout(async () => {
          try {
            await submitGameMove(remoteSession.sessionId, JSON.stringify(afterTurn), opp, 'active');
          } finally {
            setRemotePeekIndices([]);
            setIsBusy(false);
          }
        }, 700);
      } else {
        setLocalState(peekState);
      }
    }
  };

  // Overlay local remote first/pair peek cleanly on top of synchronized session state
  const displayState: MemoryState = isRemote
    ? {
        ...state,
        flippedIndices: remotePeekIndices.length > 0 ? remotePeekIndices : state.flippedIndices
      }
    : state;

  return (
    <div className="space-y-3">
      {!isRemote && (
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('solo');
              setLocalState(createInitialMemoryState());
            }}
            className={`py-1.5 rounded-lg text-xs font-bold transition ${
              mode === 'solo' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Solo Challenge
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('pass');
              setLocalState(createInitialMemoryState());
            }}
            className={`py-1.5 rounded-lg text-xs font-bold transition ${
              mode === 'pass' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            2P Pass &amp; Play
          </button>
        </div>
      )}

      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <span className="font-bold text-emerald-400">
          {mode === 'solo' && !isRemote ? `Pairs: ${state.scores[0]}/8` : `P1: ${state.scores[0]}`}
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-200 text-[11px] font-bold flex items-center gap-1">
          {state.finished ? (
            <>
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              {mode === 'solo' && !isRemote
                ? `Done in ${state.moves} moves!`
                : state.scores[0] === state.scores[1]
                ? 'Tie!'
                : state.scores[0] > state.scores[1]
                ? 'P1 Wins!'
                : 'P2 Wins!'}
            </>
          ) : isRemote ? (
            isMyTurn ? `Your Turn (P${myPlayer})` : 'Waiting Opponent'
          ) : mode === 'solo' ? (
            `Moves: ${state.moves}`
          ) : (
            `P${state.turn} Turn`
          )}
        </span>
        {mode !== 'solo' || isRemote ? (
          <span className="font-bold text-amber-400">P2: {state.scores[1]}</span>
        ) : (
          <span className="text-slate-400 font-semibold">4×4</span>
        )}
      </div>

      {/* 4x4 Grid */}
      <div className="mx-auto w-full max-w-[330px] grid grid-cols-4 gap-2">
        {displayState.deck.map((sym, idx) => {
          const isOpen = displayState.matched[idx] || displayState.flippedIndices.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCardTap(idx)}
              disabled={!isMyTurn || isBusy || isOpen}
              className={`aspect-square rounded-2xl text-2xl font-bold transition-all flex items-center justify-center border ${
                displayState.matched[idx]
                  ? 'bg-emerald-950/70 border-emerald-500/60 scale-95'
                  : isOpen
                  ? 'bg-slate-800 border-emerald-400'
                  : 'bg-slate-900 border-slate-700 hover:border-emerald-500/60'
              }`}
            >
              {isOpen ? sym : <span className="text-emerald-500/40 text-lg font-black">?</span>}
            </button>
          );
        })}
      </div>

      {!isRemote && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setLocalState(createInitialMemoryState())}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Shuffle
          </button>
        </div>
      )}
    </div>
  );
};
