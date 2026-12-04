import React, { useEffect, useState } from 'react';
import { RotateCcw, SkipForward, Trophy } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDatabase } from '../../context/DatabaseContext';
import type { RemoteGameSession } from '../../types';
import { normalizeEmail } from '../../utils/familyMessages';
import { playGameMoveSound, playGameScoreSound, playGameWinSound } from '../../utils/soundEffects';

const BOARD_SIZE = 9;
const STAR_POINTS = new Set([2 * 9 + 2, 2 * 9 + 6, 4 * 9 + 4, 6 * 9 + 2, 6 * 9 + 6]);

type Stone = 0 | 1 | 2; // 1 = Black, 2 = White

export interface GoState {
  board: Stone[];
  turn: 1 | 2;
  capturesBlack: number;
  capturesWhite: number;
  consecutivePasses: number;
  prevBoardKey: string;
  lastMoveIdx: number | null;
  finished: boolean;
  scoreSummary?: { black: number; white: number; winner: 1 | 2 };
}

export function createInitialGoState(): GoState {
  return {
    board: Array(BOARD_SIZE * BOARD_SIZE).fill(0) as Stone[],
    turn: 1,
    capturesBlack: 0,
    capturesWhite: 0,
    consecutivePasses: 0,
    prevBoardKey: '',
    lastMoveIdx: null,
    finished: false
  };
}

function getNeighbors(idx: number): number[] {
  const r = Math.floor(idx / BOARD_SIZE);
  const c = idx % BOARD_SIZE;
  const res: number[] = [];
  if (r > 0) res.push((r - 1) * BOARD_SIZE + c);
  if (r < BOARD_SIZE - 1) res.push((r + 1) * BOARD_SIZE + c);
  if (c > 0) res.push(r * BOARD_SIZE + (c - 1));
  if (c < BOARD_SIZE - 1) res.push(r * BOARD_SIZE + (c + 1));
  return res;
}

function getGroupAndLiberties(board: Stone[], startIdx: number): { group: number[]; liberties: number } {
  const color = board[startIdx];
  const visited = new Set<number>([startIdx]);
  const libertySet = new Set<number>();
  const stack = [startIdx];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    for (const n of getNeighbors(curr)) {
      if (board[n] === 0) {
        libertySet.add(n);
      } else if (board[n] === color && !visited.has(n)) {
        visited.add(n);
        stack.push(n);
      }
    }
  }
  return { group: Array.from(visited), liberties: libertySet.size };
}

function tryPlayGoMove(state: GoState, idx: number): { next: GoState; captured: number } | null {
  if (state.finished || state.board[idx] !== 0) return null;
  const nextBoard = [...state.board] as Stone[];
  const me = state.turn;
  const opp: Stone = me === 1 ? 2 : 1;
  nextBoard[idx] = me;

  let captured = 0;
  for (const n of getNeighbors(idx)) {
    if (nextBoard[n] === opp) {
      const { group, liberties } = getGroupAndLiberties(nextBoard, n);
      if (liberties === 0) {
        for (const g of group) {
          nextBoard[g] = 0;
          captured++;
        }
      }
    }
  }

  const selfCheck = getGroupAndLiberties(nextBoard, idx);
  if (selfCheck.liberties === 0) return null; // suicide move illegal

  const nextKey = nextBoard.join('');
  if (nextKey === state.prevBoardKey) return null; // Ko rule guard

  return {
    captured,
    next: {
      board: nextBoard,
      turn: opp,
      capturesBlack: state.capturesBlack + (me === 1 ? captured : 0),
      capturesWhite: state.capturesWhite + (me === 2 ? captured : 0),
      consecutivePasses: 0,
      prevBoardKey: state.board.join(''),
      lastMoveIdx: idx,
      finished: false
    }
  };
}

function computeGoAreaScore(board: Stone[]): { black: number; white: number; winner: 1 | 2 } {
  let black = 0;
  let white = 5.5; // Standard komi for White
  const visited = new Set<number>();

  for (let i = 0; i < board.length; i++) {
    if (board[i] === 1) {
      black++;
    } else if (board[i] === 2) {
      white++;
    } else if (!visited.has(i)) {
      const region: number[] = [];
      const stack = [i];
      visited.add(i);
      let touchesBlack = false;
      let touchesWhite = false;
      while (stack.length > 0) {
        const cur = stack.pop()!;
        region.push(cur);
        for (const n of getNeighbors(cur)) {
          if (board[n] === 1) touchesBlack = true;
          else if (board[n] === 2) touchesWhite = true;
          else if (!visited.has(n)) {
            visited.add(n);
            stack.push(n);
          }
        }
      }
      if (touchesBlack && !touchesWhite) black += region.length;
      if (touchesWhite && !touchesBlack) white += region.length;
    }
  }

  return { black, white, winner: black > white ? 1 : 2 };
}

function pickBotGoMove(state: GoState): number | null {
  const candidates: { idx: number; score: number }[] = [];
  for (let i = 0; i < BOARD_SIZE * BOARD_SIZE; i++) {
    const attempt = tryPlayGoMove(state, i);
    if (!attempt) continue;
    const r = Math.floor(i / BOARD_SIZE);
    const c = i % BOARD_SIZE;
    let score = attempt.captured * 30;
    const { liberties } = getGroupAndLiberties(attempt.next.board, i);
    if (liberties === 1) score -= 12; // avoid self-atari unless capturing
    if (STAR_POINTS.has(i)) score += 6;
    if (r >= 2 && r <= 6 && c >= 2 && c <= 6) score += 3;
    for (const n of getNeighbors(i)) {
      if (state.board[n] === 1) score += 4;
      if (state.board[n] === 2) score += 2;
    }
    candidates.push({ idx: i, score: score + Math.random() * 2 });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].score < -5 ? null : candidates[0].idx;
}

interface GoGameProps {
  remoteSession?: RemoteGameSession | null;
}

export const GoGame: React.FC<GoGameProps> = ({ remoteSession }) => {
  const { user } = useAuth();
  const { submitGameMove, recordGameHighScore } = useDatabase();

  const [mode, setMode] = useState<'bot' | 'pass'>('bot');
  const [localState, setLocalState] = useState<GoState>(createInitialGoState);
  const [isBusy, setIsBusy] = useState(false);

  const isRemote = Boolean(remoteSession);
  const me = normalizeEmail(user.email);
  const isHost = remoteSession ? normalizeEmail(remoteSession.hostEmail) === me : true;
  const myStone: 1 | 2 = isRemote ? (isHost ? 1 : 2) : 1;

  const gameState: GoState = (() => {
    if (remoteSession) {
      try {
        return JSON.parse(remoteSession.stateJson) as GoState;
      } catch {
        return createInitialGoState();
      }
    }
    return localState;
  })();

  const isMyTurn = isRemote
    ? normalizeEmail(remoteSession!.turnEmail) === me &&
      remoteSession!.status !== 'finished' &&
      remoteSession!.status !== 'declined'
    : mode === 'pass' || gameState.turn === 1;

  // Bot move in solo mode
  useEffect(() => {
    if (isRemote || mode !== 'bot' || gameState.turn !== 2 || gameState.finished) return;
    const timer = window.setTimeout(() => {
      const botIdx = pickBotGoMove(gameState);
      if (botIdx === null) {
        const nextPasses = gameState.consecutivePasses + 1;
        const done = nextPasses >= 2;
        const summary = done ? computeGoAreaScore(gameState.board) : undefined;
        if (done) {
          playGameWinSound();
          if (summary?.winner === 1) recordGameHighScore('go', 1, 'increment');
        } else {
          playGameMoveSound();
        }
        setLocalState({
          ...gameState,
          turn: 1,
          consecutivePasses: nextPasses,
          finished: done,
          scoreSummary: summary
        });
      } else {
        const res = tryPlayGoMove(gameState, botIdx);
        if (res) {
          if (res.captured > 0) playGameScoreSound();
          else playGameMoveSound();
          setLocalState(res.next);
        }
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [isRemote, mode, gameState, recordGameHighScore]);

  const commitNextState = async (next: GoState, captured: number) => {
    if (next.finished) {
      playGameWinSound();
      if (
        (isRemote && next.scoreSummary?.winner === myStone) ||
        (!isRemote && mode === 'bot' && next.scoreSummary?.winner === 1)
      ) {
        recordGameHighScore('go', 1, 'increment');
      }
    } else if (captured > 0) {
      playGameScoreSound();
    } else {
      playGameMoveSound();
    }

    if (remoteSession) {
      setIsBusy(true);
      try {
        const opp = isHost ? remoteSession.guestEmail : remoteSession.hostEmail;
        const winnerEmail =
          next.finished && next.scoreSummary
            ? next.scoreSummary.winner === 1
              ? remoteSession.hostEmail
              : remoteSession.guestEmail
            : undefined;
        await submitGameMove(
          remoteSession.sessionId,
          JSON.stringify(next),
          opp,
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

  const handlePlace = (idx: number) => {
    if (!isMyTurn || isBusy || gameState.finished) return;
    const res = tryPlayGoMove(gameState, idx);
    if (!res) return;
    commitNextState(res.next, res.captured);
  };

  const handlePass = () => {
    if (!isMyTurn || isBusy || gameState.finished) return;
    const nextPasses = gameState.consecutivePasses + 1;
    const done = nextPasses >= 2;
    const summary = done ? computeGoAreaScore(gameState.board) : undefined;
    commitNextState(
      {
        ...gameState,
        turn: gameState.turn === 1 ? 2 : 1,
        consecutivePasses: nextPasses,
        finished: done,
        scoreSummary: summary
      },
      0
    );
  };

  const handleReset = () => {
    if (isRemote) return;
    setLocalState(createInitialGoState());
  };

  return (
    <div className="space-y-3">
      {!isRemote && (
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('bot');
              setLocalState(createInitialGoState());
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
              setLocalState(createInitialGoState());
            }}
            className={`py-1.5 rounded-lg text-xs font-bold transition ${
              mode === 'pass' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            2P Pass &amp; Play
          </button>
        </div>
      )}

      {/* Score & Turn Pill */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded-full bg-slate-950 border border-slate-400 inline-block" />
          <span className="font-bold">Black: {gameState.capturesBlack} cap</span>
        </div>

        <span
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
            gameState.finished
              ? 'bg-emerald-500/20 text-emerald-300'
              : isMyTurn
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-800 text-slate-300'
          }`}
        >
          {gameState.finished
            ? gameState.scoreSummary?.winner === 1
              ? 'Black Wins'
              : 'White Wins'
            : isRemote
            ? isMyTurn
              ? `Your Turn (${myStone === 1 ? 'Black' : 'White'})`
              : 'Waiting Opponent'
            : gameState.turn === 1
            ? 'Black Turn'
            : mode === 'bot'
            ? 'Bot Thinking...'
            : 'White Turn'}
        </span>

        <div className="flex items-center gap-2">
          <span className="font-bold">White: {gameState.capturesWhite} cap</span>
          <span className="w-3.5 h-3.5 rounded-full bg-white border border-slate-300 inline-block" />
        </div>
      </div>

      {gameState.finished && gameState.scoreSummary && (
        <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700/60 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-bold text-emerald-200">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>
              Final Score: Black {gameState.scoreSummary.black} vs White {gameState.scoreSummary.white} (incl. 5.5 komi)
            </span>
          </div>
        </div>
      )}

      {/* 9x9 Wooden-Tint Go Board */}
      <div className="mx-auto w-full max-w-[340px] aspect-square p-2.5 rounded-2xl bg-[#c99b5b] border-2 border-[#8c6430] shadow-inner">
        <div className="relative w-full h-full grid grid-cols-9 grid-rows-9">
          {gameState.board.map((stone, idx) => {
            const r = Math.floor(idx / BOARD_SIZE);
            const c = idx % BOARD_SIZE;
            const isLast = gameState.lastMoveIdx === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handlePlace(idx)}
                disabled={!isMyTurn || isBusy || gameState.finished || stone !== 0}
                className="relative flex items-center justify-center focus:outline-none"
                aria-label={`Row ${r + 1} Column ${c + 1}`}
              >
                {/* Horizontal grid line */}
                <span
                  className="absolute h-[1px] bg-slate-900/70"
                  style={{
                    left: c === 0 ? '50%' : '0',
                    right: c === BOARD_SIZE - 1 ? '50%' : '0'
                  }}
                />
                {/* Vertical grid line */}
                <span
                  className="absolute w-[1px] bg-slate-900/70"
                  style={{
                    top: r === 0 ? '50%' : '0',
                    bottom: r === BOARD_SIZE - 1 ? '50%' : '0'
                  }}
                />
                {/* Hoshi star point */}
                {STAR_POINTS.has(idx) && stone === 0 && (
                  <span className="relative z-10 w-1.5 h-1.5 rounded-full bg-slate-900/80" />
                )}
                {/* Placed Stone */}
                {stone !== 0 && (
                  <span
                    className={`relative z-10 w-[82%] h-[82%] rounded-full shadow-md flex items-center justify-center ${
                      stone === 1
                        ? 'bg-gradient-to-br from-slate-700 to-slate-950 border border-slate-900'
                        : 'bg-gradient-to-br from-white to-slate-200 border border-slate-400'
                    }`}
                  >
                    {isLast && (
                      <span
                        className={`w-2 h-2 rounded-full border ${
                          stone === 1 ? 'border-emerald-400' : 'border-emerald-600'
                        }`}
                      />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handlePass}
          disabled={!isMyTurn || isBusy || gameState.finished}
          className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 transition"
        >
          <SkipForward className="w-4 h-4 text-emerald-400" />
          Pass Turn ({gameState.consecutivePasses}/2 to Finish)
        </button>

        {!isRemote && (
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-4 h-4" />
            New
          </button>
        )}
      </div>
    </div>
  );
};
