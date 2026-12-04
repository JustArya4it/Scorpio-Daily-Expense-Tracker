import React, { useEffect, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDatabase } from '../../context/DatabaseContext';
import type { RemoteGameSession } from '../../types';
import { normalizeEmail } from '../../utils/familyMessages';
import { playGameMoveSound, playGameScoreSound, playGameWinSound } from '../../utils/soundEffects';

// 4x4 boxes => 5x5 dots
const N = 4;

export interface DotsBoxesState {
  hLines: number[]; // (N+1) * N
  vLines: number[]; // N * (N+1)
  boxes: (0 | 1 | 2)[]; // N * N
  turn: 1 | 2;
  scores: [number, number];
  finished: boolean;
}

export function createInitialDotsState(): DotsBoxesState {
  return {
    hLines: Array((N + 1) * N).fill(0),
    vLines: Array(N * (N + 1)).fill(0),
    boxes: Array(N * N).fill(0),
    turn: 1,
    scores: [0, 0],
    finished: false
  };
}

function applyDotsMove(
  state: DotsBoxesState,
  kind: 'h' | 'v',
  idx: number
): { next: DotsBoxesState; capturedCount: number } | null {
  if (state.finished) return null;
  if (kind === 'h' && state.hLines[idx] !== 0) return null;
  if (kind === 'v' && state.vLines[idx] !== 0) return null;

  const hLines = [...state.hLines];
  const vLines = [...state.vLines];
  const boxes = [...state.boxes] as (0 | 1 | 2)[];
  const player = state.turn;

  if (kind === 'h') hLines[idx] = player;
  else vLines[idx] = player;

  let capturedCount = 0;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const boxIdx = r * N + c;
      if (boxes[boxIdx] !== 0) continue;
      const top = hLines[r * N + c] !== 0;
      const bottom = hLines[(r + 1) * N + c] !== 0;
      const left = vLines[r * (N + 1) + c] !== 0;
      const right = vLines[r * (N + 1) + c + 1] !== 0;
      if (top && bottom && left && right) {
        boxes[boxIdx] = player;
        capturedCount++;
      }
    }
  }

  const nextScores: [number, number] = [
    state.scores[0] + (player === 1 ? capturedCount : 0),
    state.scores[1] + (player === 2 ? capturedCount : 0)
  ];
  const finished = boxes.every((b) => b !== 0);
  const nextTurn: 1 | 2 = capturedCount > 0 ? player : player === 1 ? 2 : 1;

  return {
    capturedCount,
    next: {
      hLines,
      vLines,
      boxes,
      turn: nextTurn,
      scores: nextScores,
      finished
    }
  };
}

function pickBotDotsMove(state: DotsBoxesState): { kind: 'h' | 'v'; idx: number } | null {
  const moves: { kind: 'h' | 'v'; idx: number; score: number }[] = [];
  for (let i = 0; i < state.hLines.length; i++) {
    if (state.hLines[i] === 0) {
      const res = applyDotsMove(state, 'h', i);
      if (res) moves.push({ kind: 'h', idx: i, score: res.capturedCount * 20 + Math.random() });
    }
  }
  for (let i = 0; i < state.vLines.length; i++) {
    if (state.vLines[i] === 0) {
      const res = applyDotsMove(state, 'v', i);
      if (res) moves.push({ kind: 'v', idx: i, score: res.capturedCount * 20 + Math.random() });
    }
  }
  if (moves.length === 0) return null;
  moves.sort((a, b) => b.score - a.score);
  return { kind: moves[0].kind, idx: moves[0].idx };
}

interface DotsAndBoxesGameProps {
  remoteSession?: RemoteGameSession | null;
}

export const DotsAndBoxesGame: React.FC<DotsAndBoxesGameProps> = ({ remoteSession }) => {
  const { user } = useAuth();
  const { submitGameMove, recordGameHighScore } = useDatabase();
  const [mode, setMode] = useState<'bot' | 'pass'>('bot');
  const [localState, setLocalState] = useState<DotsBoxesState>(createInitialDotsState);
  const [isBusy, setIsBusy] = useState(false);

  const isRemote = Boolean(remoteSession);
  const me = normalizeEmail(user.email);
  const isHost = remoteSession ? normalizeEmail(remoteSession.hostEmail) === me : true;
  const myPlayer: 1 | 2 = isRemote ? (isHost ? 1 : 2) : 1;

  const state: DotsBoxesState = (() => {
    if (remoteSession) {
      try {
        return JSON.parse(remoteSession.stateJson) as DotsBoxesState;
      } catch {
        return createInitialDotsState();
      }
    }
    return localState;
  })();

  const isMyTurn = isRemote
    ? normalizeEmail(remoteSession!.turnEmail) === me && !state.finished
    : (mode === 'pass' || state.turn === 1) && !state.finished;

  useEffect(() => {
    if (isRemote || mode !== 'bot' || state.turn !== 2 || state.finished) return;
    const t = window.setTimeout(() => {
      const mv = pickBotDotsMove(state);
      if (!mv) return;
      const res = applyDotsMove(state, mv.kind, mv.idx);
      if (res) {
        if (res.next.finished) playGameWinSound();
        else if (res.capturedCount > 0) playGameScoreSound();
        else playGameMoveSound();
        setLocalState(res.next);
      }
    }, 380);
    return () => window.clearTimeout(t);
  }, [isRemote, mode, state]);

  const handleLine = async (kind: 'h' | 'v', idx: number) => {
    if (!isMyTurn || isBusy) return;
    const res = applyDotsMove(state, kind, idx);
    if (!res) return;

    const next = res.next;
    if (next.finished) {
      playGameWinSound();
      const winnerPlayer = next.scores[0] > next.scores[1] ? 1 : next.scores[1] > next.scores[0] ? 2 : 0;
      if ((isRemote && winnerPlayer === myPlayer) || (!isRemote && mode === 'bot' && winnerPlayer === 1)) {
        recordGameHighScore('dotsboxes', 1, 'increment');
      }
    } else if (res.capturedCount > 0) {
      playGameScoreSound();
    } else {
      playGameMoveSound();
    }

    if (remoteSession) {
      setIsBusy(true);
      try {
        const opp = isHost ? remoteSession.guestEmail : remoteSession.hostEmail;
        const nextTurnEmail =
          next.turn === myPlayer ? me : opp;
        const winnerEmail = next.finished
          ? next.scores[0] > next.scores[1]
            ? remoteSession.hostEmail
            : next.scores[1] > next.scores[0]
            ? remoteSession.guestEmail
            : undefined
          : undefined;
        await submitGameMove(
          remoteSession.sessionId,
          JSON.stringify(next),
          nextTurnEmail,
          next.finished ? 'finished' : 'active',
          winnerEmail
        );
      } finally {
        setIsBusy(false);
      }
    } else {
      setLocalState(next);
    }
  };

  return (
    <div className="space-y-3">
      {!isRemote && (
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('bot');
              setLocalState(createInitialDotsState());
            }}
            className={`py-1.5 rounded-lg text-xs font-bold transition ${
              mode === 'bot' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Solo vs Bot
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('pass');
              setLocalState(createInitialDotsState());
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
        <span className="font-bold text-emerald-400">P1: {state.scores[0]}</span>
        <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-200 text-[11px] font-bold flex items-center gap-1">
          {state.finished ? (
            <>
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              {state.scores[0] === state.scores[1]
                ? 'Tie!'
                : state.scores[0] > state.scores[1]
                ? 'P1 Wins!'
                : 'P2 Wins!'}
            </>
          ) : isRemote ? (
            isMyTurn ? `Your Turn (P${myPlayer})` : 'Waiting Opponent'
          ) : state.turn === 1 ? (
            'P1 Turn'
          ) : mode === 'bot' ? (
            'Bot Turn...'
          ) : (
            'P2 Turn'
          )}
        </span>
        <span className="font-bold text-amber-400">P2: {state.scores[1]}</span>
      </div>

      {/* Interactive Dots & Boxes Grid */}
      <div className="mx-auto w-full max-w-[330px] p-4 rounded-2xl bg-slate-900 border border-slate-800">
        {Array.from({ length: N * 2 + 1 }).map((_, rowUi) => {
          const isDotRow = rowUi % 2 === 0;
          const r = Math.floor(rowUi / 2);

          if (isDotRow) {
            return (
              <div key={rowUi} className="flex items-center justify-between">
                {Array.from({ length: N + 1 }).map((__, c) => (
                  <React.Fragment key={c}>
                    <span className="w-3 h-3 rounded-full bg-slate-200 shrink-0 z-10" />
                    {c < N && (
                      <button
                        type="button"
                        onClick={() => handleLine('h', r * N + c)}
                        disabled={!isMyTurn || isBusy || state.hLines[r * N + c] !== 0}
                        aria-label={`Horizontal line ${r},${c}`}
                        className="flex-1 h-6 flex items-center justify-center group focus:outline-none"
                      >
                        <span
                          className={`w-full h-2 rounded-full transition ${
                            state.hLines[r * N + c] === 1
                              ? 'bg-emerald-400'
                              : state.hLines[r * N + c] === 2
                              ? 'bg-amber-400'
                              : 'bg-slate-800 group-hover:bg-slate-700'
                          }`}
                        />
                      </button>
                    )}
                  </React.Fragment>
                ))}
              </div>
            );
          }

          return (
            <div key={rowUi} className="flex items-stretch justify-between h-12">
              {Array.from({ length: N + 1 }).map((__, c) => (
                <React.Fragment key={c}>
                  <button
                    type="button"
                    onClick={() => handleLine('v', r * (N + 1) + c)}
                    disabled={!isMyTurn || isBusy || state.vLines[r * (N + 1) + c] !== 0}
                    aria-label={`Vertical line ${r},${c}`}
                    className="w-6 -mx-1.5 flex items-center justify-center group focus:outline-none z-10"
                  >
                    <span
                      className={`h-full w-2 rounded-full transition ${
                        state.vLines[r * (N + 1) + c] === 1
                          ? 'bg-emerald-400'
                          : state.vLines[r * (N + 1) + c] === 2
                          ? 'bg-amber-400'
                          : 'bg-slate-800 group-hover:bg-slate-700'
                      }`}
                    />
                  </button>
                  {c < N && (
                    <div className="flex-1 flex items-center justify-center p-1">
                      <div
                        className={`w-full h-full rounded-lg flex items-center justify-center font-black text-xs transition ${
                          state.boxes[r * N + c] === 1
                            ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                            : state.boxes[r * N + c] === 2
                            ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                            : 'bg-transparent'
                        }`}
                      >
                        {state.boxes[r * N + c] === 1 ? 'P1' : state.boxes[r * N + c] === 2 ? 'P2' : ''}
                      </div>
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          );
        })}
      </div>

      {!isRemote && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setLocalState(createInitialDotsState())}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            New Board
          </button>
        </div>
      )}
    </div>
  );
};
