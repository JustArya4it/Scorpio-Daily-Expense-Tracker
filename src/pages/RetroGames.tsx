import React, { useEffect, useMemo, useState } from 'react';
import { registerBackHandler } from '../utils/backNavigation';
import {
  Gamepad2,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
  Wifi,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDatabase } from '../context/DatabaseContext';
import type { RemoteGameSession, RetroGameId } from '../types';
import { RETRO_GAMES_CATALOG, type RetroGameMeta } from '../utils/retroGames';
import {
  clearHeldGame,
  clearScorecard,
  getHeldGamesMap,
  getScorecardEntries,
  saveHeldGame
} from '../utils/gameStorage';
import { normalizeEmail } from '../utils/familyMessages';
import { GameShellModal } from '../components/games/GameShellModal';
import { GoGame, createInitialGoState } from '../components/games/GoGame';
import { Connect4Game, createInitialConnect4State } from '../components/games/Connect4Game';
import { DotsAndBoxesGame, createInitialDotsState } from '../components/games/DotsAndBoxesGame';
import { MemoryMatchGame, createInitialMemoryState } from '../components/games/MemoryMatchGame';
import { SnakesLaddersGame, createInitialSnakesState } from '../components/games/SnakesLaddersGame';
import { LudoGame, createInitialLudoState } from '../components/games/LudoGame';
import { PongGame } from '../components/games/PongGame';
import { SnakeGame } from '../components/games/SnakeGame';
import { BreakoutGame } from '../components/games/BreakoutGame';
import { Game2048 } from '../components/games/Game2048';
import { TetrisGame } from '../components/games/TetrisGame';
import { MazeMuncherGame } from '../components/games/MazeMuncherGame';
import { SpaceBlasterGame } from '../components/games/SpaceBlasterGame';

function buildInitialStateJson(gameId: RetroGameId): string {
  switch (gameId) {
    case 'go':
      return JSON.stringify(createInitialGoState());
    case 'connect4':
      return JSON.stringify(createInitialConnect4State());
    case 'dotsboxes':
      return JSON.stringify(createInitialDotsState());
    case 'memory':
      return JSON.stringify(createInitialMemoryState());
    case 'snakesladders':
      return JSON.stringify(createInitialSnakesState(2));
    case 'ludo':
      return JSON.stringify(createInitialLudoState([0, 2]));
    default:
      return '{}';
  }
}

const RetroArt: React.FC<{ gameId: RetroGameId }> = ({ gameId }) => {
  switch (gameId) {
    case 'go':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <rect width="80" height="56" rx="8" fill="#064e3b" opacity="0.45" />
          {[16, 28, 40].map((y) => (
            <line key={y} x1="16" y1={y} x2="64" y2={y} stroke="#a7f3d0" strokeWidth="1" opacity="0.5" />
          ))}
          {[24, 40, 56].map((x) => (
            <line key={x} x1={x} y1="12" x2={x} y2="44" stroke="#a7f3d0" strokeWidth="1" opacity="0.5" />
          ))}
          <circle cx="24" cy="16" r="5" fill="#0f172a" stroke="#64748b" strokeWidth="1" />
          <circle cx="40" cy="28" r="5" fill="#0f172a" stroke="#64748b" strokeWidth="1" />
          <circle cx="40" cy="16" r="5" fill="#f8fafc" />
          <circle cx="56" cy="28" r="5" fill="#f8fafc" />
          <circle cx="24" cy="40" r="5" fill="#f8fafc" />
        </svg>
      );
    case 'connect4':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <rect x="14" y="6" width="52" height="44" rx="6" fill="#1d4ed8" />
          {[0, 1, 2, 3].map((c) =>
            [0, 1, 2].map((r) => {
              const color =
                (r === 2 && c < 3) || (r === 1 && c === 3)
                  ? '#f43f5e'
                  : (r === 1 && c < 2) || (r === 2 && c === 3)
                  ? '#facc15'
                  : '#0f172a';
              return <circle key={`${r}-${c}`} cx={23 + c * 11.5} cy={14 + r * 13} r="4.5" fill={color} />;
            })
          )}
        </svg>
      );
    case 'dotsboxes':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <rect x="24" y="14" width="16" height="14" fill="#8b5cf6" opacity="0.45" />
          <rect x="40" y="28" width="16" height="14" fill="#ec4899" opacity="0.45" />
          <path d="M24 14 H40 V28 H24 Z M40 28 H56 V42 H40" fill="none" stroke="#e9d5ff" strokeWidth="2" />
          {[24, 40, 56].map((x) =>
            [14, 28, 42].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" fill="#fff" />)
          )}
        </svg>
      );
    case 'memory':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <rect x="14" y="8" width="22" height="28" rx="4" fill="#1e293b" stroke="#fbbf24" strokeWidth="1.5" />
          <text x="25" y="27" textAnchor="middle" fill="#fbbf24" fontSize="14" fontWeight="bold">★</text>
          <rect x="44" y="18" width="22" height="28" rx="4" fill="#1e293b" stroke="#fbbf24" strokeWidth="1.5" />
          <text x="55" y="37" textAnchor="middle" fill="#fbbf24" fontSize="14" fontWeight="bold">★</text>
        </svg>
      );
    case 'snakesladders':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <rect x="12" y="6" width="56" height="44" rx="5" fill="#14532d" opacity="0.55" />
          <line x1="24" y1="42" x2="36" y2="14" stroke="#f59e0b" strokeWidth="2.5" />
          <line x1="32" y1="44" x2="44" y2="16" stroke="#f59e0b" strokeWidth="2.5" />
          <line x1="27" y1="35" x2="35" y2="37" stroke="#fde68a" strokeWidth="2" />
          <line x1="31" y1="25" x2="39" y2="27" stroke="#fde68a" strokeWidth="2" />
          <path d="M58 14 Q46 24 58 34 Q66 40 52 46" fill="none" stroke="#fb7185" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'ludo':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <rect x="18" y="6" width="20" height="20" rx="3" fill="#ef4444" />
          <rect x="42" y="6" width="20" height="20" rx="3" fill="#22c55e" />
          <rect x="18" y="30" width="20" height="20" rx="3" fill="#3b82f6" />
          <rect x="42" y="30" width="20" height="20" rx="3" fill="#eab308" />
          <polygon points="40,22 46,28 40,34 34,28" fill="#ffffff" />
        </svg>
      );
    case 'pong':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <line x1="40" y1="6" x2="40" y2="50" stroke="#94a3b8" strokeDasharray="4 4" strokeWidth="1.5" />
          <rect x="12" y="14" width="4" height="18" rx="2" fill="#22d3ee" />
          <rect x="64" y="24" width="4" height="18" rx="2" fill="#34d399" />
          <circle cx="44" cy="24" r="3.5" fill="#fde047" />
        </svg>
      );
    case 'snake':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <path d="M16 36 H36 V20 H52" fill="none" stroke="#34d399" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="62" cy="20" r="4" fill="#f43f5e" />
        </svg>
      );
    case 'breakout':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <rect x="12" y="10" width="16" height="5" rx="1" fill="#f43f5e" />
          <rect x="32" y="10" width="16" height="5" rx="1" fill="#fbbf24" />
          <rect x="52" y="10" width="16" height="5" rx="1" fill="#10b981" />
          <rect x="20" y="18" width="16" height="5" rx="1" fill="#38bdf8" />
          <rect x="44" y="18" width="16" height="5" rx="1" fill="#ec4899" />
          <rect x="28" y="44" width="24" height="4" rx="2" fill="#38bdf8" />
          <circle cx="42" cy="34" r="3" fill="#fef08a" />
        </svg>
      );
    case '2048':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <rect x="18" y="8" width="20" height="18" rx="3" fill="#fb923c" />
          <text x="28" y="21" textAnchor="middle" fill="#fff" fontSize="9" fontWeight="bold">8</text>
          <rect x="42" y="8" width="20" height="18" rx="3" fill="#facc15" />
          <text x="52" y="21" textAnchor="middle" fill="#0f172a" fontSize="8" fontWeight="bold">128</text>
          <rect x="18" y="30" width="44" height="18" rx="3" fill="#8b5cf6" />
          <text x="40" y="43" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="bold">2048</text>
        </svg>
      );
    case 'tetris':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <rect x="30" y="10" width="8" height="8" fill="#a855f7" />
          <rect x="22" y="18" width="8" height="8" fill="#a855f7" />
          <rect x="30" y="18" width="8" height="8" fill="#a855f7" />
          <rect x="38" y="18" width="8" height="8" fill="#a855f7" />
          <rect x="18" y="38" width="16" height="8" fill="#06b6d4" />
          <rect x="36" y="38" width="16" height="8" fill="#facc15" />
          <rect x="52" y="38" width="8" height="8" fill="#f43f5e" />
        </svg>
      );
    case 'mazemuncher':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <path d="M26 28 L35 21 A11 11 0 1 0 35 35 Z" fill="#facc15" />
          <circle cx="44" cy="28" r="2.2" fill="#fde68a" />
          <circle cx="53" cy="28" r="2.2" fill="#fde68a" />
          <path d="M60 28 A6 6 0 0 1 72 28 V36 H60 Z" fill="#f43f5e" />
        </svg>
      );
    case 'spaceblaster':
      return (
        <svg viewBox="0 0 80 56" className="w-full h-full">
          <rect x="20" y="10" width="10" height="7" rx="1" fill="#f43f5e" />
          <rect x="35" y="10" width="10" height="7" rx="1" fill="#a855f7" />
          <rect x="50" y="10" width="10" height="7" rx="1" fill="#06b6d4" />
          <rect x="39" y="24" width="2" height="8" fill="#fde047" />
          <polygon points="40,36 30,48 50,48" fill="#38bdf8" />
        </svg>
      );
  }
};

export const RetroGames: React.FC = () => {
  const { user } = useAuth();
  const {
    familyConfig,
    familyAvatars,
    gameHighScores,
    gameSessions,
    pendingGameInvitesCount,
    sendGameInvite,
    declineGameInvite,
    refreshGameSessions
  } = useDatabase();

  const [tab, setTab] = useState<'all' | 'together' | 'solo'>('all');
  const [activeGameId, setActiveGameId] = useState<RetroGameId | null>(null);
  const [showScorecard, setShowScorecard] = useState(false);
  const [heldMap, setHeldMap] = useState(() => getHeldGamesMap());
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [fallbackSession, setFallbackSession] = useState<RemoteGameSession | null>(null);
  const [inviteTargetGame, setInviteTargetGame] = useState<RetroGameMeta | null>(null);

  useEffect(() => {
    if (!inviteTargetGame) return;
    return registerBackHandler('retro-games-invite-modal', () => setInviteTargetGame(null));
  }, [inviteTargetGame]);
  const [customEmail, setCustomEmail] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSendingInvite, setIsSendingInvite] = useState(false);

  const me = normalizeEmail(user.email);

  // Deduplicated family opponents from connections & shared permissions
  const familyOpponents = useMemo(() => {
    const map = new Map<string, { email: string; name: string }>();
    for (const c of familyConfig.connections || []) {
      const email = normalizeEmail(c.email);
      if (email && email !== me && c.status === 'active') {
        map.set(email, { email, name: c.name || email.split('@')[0] });
      }
    }
    for (const g of familyConfig.grantedShares || []) {
      const email = normalizeEmail(g.viewerEmail);
      if (email && email !== me && g.agreed && !map.has(email)) {
        map.set(email, { email, name: g.viewerName || email.split('@')[0] });
      }
    }
    return Array.from(map.values());
  }, [familyConfig.connections, familyConfig.grantedShares, me]);

  // Visible active/pending matches sorted by urgency (invites & my turns first)
  const visibleSessions = useMemo(() => {
    const activeList = gameSessions.filter((s) => s.status !== 'declined');
    return activeList.sort((a, b) => {
      const scoreRank = (s: RemoteGameSession) => {
        if (s.status === 'pending' && normalizeEmail(s.guestEmail) === me) return 4;
        if (s.status === 'active' && normalizeEmail(s.turnEmail) === me) return 3;
        if (s.status === 'active' || s.status === 'pending') return 2;
        return 1;
      };
      const diff = scoreRank(b) - scoreRank(a);
      if (diff !== 0) return diff;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [gameSessions, me]);

  const liveActiveSession = useMemo(() => {
    if (!activeSessionId) return null;
    return gameSessions.find((s) => s.sessionId === activeSessionId) ?? fallbackSession;
  }, [activeSessionId, gameSessions, fallbackSession]);

  const filteredGames = useMemo(() => {
    if (tab === 'all') return RETRO_GAMES_CATALOG;
    return RETRO_GAMES_CATALOG.filter((g) => g.group === tab);
  }, [tab]);

  const handleOpenLocalGame = (id: RetroGameId) => {
    setActiveSessionId(null);
    setFallbackSession(null);
    setActiveGameId(id);
  };

  const handleOpenRemoteSession = (session: RemoteGameSession) => {
    setFallbackSession(session);
    setActiveSessionId(session.sessionId);
    setActiveGameId(session.gameId);
  };

  const handleChallengeFamily = async (email: string, name: string) => {
    if (!inviteTargetGame) return;
    const clean = normalizeEmail(email);
    if (!clean || !clean.includes('@') || clean === me) return;

    setIsSendingInvite(true);
    try {
      const initialJson = buildInitialStateJson(inviteTargetGame.id);
      const created = await sendGameInvite(
        inviteTargetGame.id,
        clean,
        name || clean.split('@')[0],
        initialJson,
        me
      );
      setInviteTargetGame(null);
      setCustomEmail('');
      if (created) {
        handleOpenRemoteSession(created);
      }
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshGameSessions();
    } finally {
      setIsRefreshing(false);
    }
  };

  const activeMeta = RETRO_GAMES_CATALOG.find((g) => g.id === activeGameId) ?? null;

  const renderGameBody = () => {
    if (!activeGameId) return null;
    switch (activeGameId) {
      case 'go':
        return <GoGame remoteSession={liveActiveSession} />;
      case 'connect4':
        return <Connect4Game remoteSession={liveActiveSession} />;
      case 'dotsboxes':
        return <DotsAndBoxesGame remoteSession={liveActiveSession} />;
      case 'memory':
        return <MemoryMatchGame remoteSession={liveActiveSession} />;
      case 'snakesladders':
        return <SnakesLaddersGame remoteSession={liveActiveSession} />;
      case 'ludo':
        return <LudoGame remoteSession={liveActiveSession} />;
      case 'pong':
        return <PongGame />;
      case 'snake':
        return <SnakeGame />;
      case 'breakout':
        return <BreakoutGame />;
      case '2048':
        return <Game2048 />;
      case 'tetris':
        return <TetrisGame />;
      case 'mazemuncher':
        return <MazeMuncherGame />;
      case 'spaceblaster':
        return <SpaceBlasterGame />;
    }
  };

  const modalSubtitle = liveActiveSession
    ? `${liveActiveSession.hostName || liveActiveSession.hostEmail} vs ${
        liveActiveSession.guestName || liveActiveSession.guestEmail
      }`
    : activeMeta?.badgeLabel;

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 p-5 sm:p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center shadow-lg">
              <Gamepad2 className="w-6 h-6 text-slate-950" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">Retro Arcade</h1>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
                  13 Classics
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                Play Solo, Pass &amp; Play on one phone, or challenge Family via Google Drive
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold flex items-center gap-2 transition"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            Sync Matches
            {pendingGameInvitesCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                {pendingGameInvitesCount}
              </span>
            )}
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-5 flex flex-wrap gap-2">
          {[
            { id: 'all' as const, label: 'All Games (13)' },
            { id: 'together' as const, label: 'Play Together (7)' },
            { id: 'solo' as const, label: 'Solo Classics (6)' }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                tab === item.id
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'bg-white/10 text-slate-200 hover:bg-white/15'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active & Incoming Family Matches */}
      {visibleSessions.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Wifi className="w-4 h-4 text-emerald-500" />
              Family Matches &amp; Invites ({visibleSessions.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleSessions.slice(0, 8).map((sess) => {
              const meta = RETRO_GAMES_CATALOG.find((g) => g.id === sess.gameId);
              const isHost = normalizeEmail(sess.hostEmail) === me;
              const oppEmail = normalizeEmail(isHost ? sess.guestEmail : sess.hostEmail);
              const oppName = (isHost ? sess.guestName : sess.hostName) || oppEmail.split('@')[0];
              const isMyTurn = normalizeEmail(sess.turnEmail) === me;
              const isPendingInviteForMe = sess.status === 'pending' && !isHost;
              const avatar = familyAvatars[oppEmail];

              return (
                <div
                  key={sess.sessionId}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {avatar ? (
                      <img src={avatar} alt={oppName} className="w-10 h-10 rounded-full object-cover shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-indigo-500/20 text-indigo-500 font-black flex items-center justify-center shrink-0">
                        {oppName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {meta?.title || sess.gameId}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        vs {oppName} • Moves: {sess.moveCount}
                      </p>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          sess.status === 'finished'
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                            : isPendingInviteForMe
                            ? 'bg-rose-500/15 text-rose-500'
                            : isMyTurn
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {sess.status === 'finished'
                          ? sess.winnerEmail
                            ? normalizeEmail(sess.winnerEmail) === me
                              ? 'You Won'
                              : `${oppName} Won`
                            : 'Finished (Draw)'
                          : isPendingInviteForMe
                          ? 'New Invite!'
                          : isMyTurn
                          ? 'Your Turn'
                          : 'Waiting Opponent'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenRemoteSession(sess)}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                    >
                      {sess.status === 'finished' ? 'View' : isPendingInviteForMe ? 'Join' : 'Play'}
                    </button>
                    {sess.status !== 'finished' && (
                      <button
                        type="button"
                        onClick={() => declineGameInvite(sess.sessionId)}
                        title="Dismiss match"
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/15 text-slate-500 hover:text-rose-500 transition"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Games Catalog Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredGames.map((meta) => {
          const best = gameHighScores[meta.id] ?? 0;
          return (
            <div
              key={meta.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
            >
              {/* Cartridge Art Header */}
              <div className={`relative h-28 bg-gradient-to-br ${meta.accentGradient} p-3 flex items-center justify-between`}>
                <div className="w-24 h-16 rounded-xl bg-slate-950/75 border border-white/20 p-1 shadow-inner">
                  <RetroArt gameId={meta.id} />
                </div>
                <div className="flex flex-col items-end justify-between h-full">
                  <span className="px-2 py-0.5 rounded-full bg-slate-950/60 text-white text-[10px] font-bold">
                    {meta.badgeLabel}
                  </span>
                  {best > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black flex items-center gap-1">
                      <Trophy className="w-3 h-3" /> {meta.scoreLabel}: {best}
                    </span>
                  )}
                </div>
              </div>

              {/* Card Body */}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{meta.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {meta.subtitle}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {meta.supportsSoloOrBot && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                        {meta.group === 'solo' ? 'Solo Arcade' : 'Solo / Bot'}
                      </span>
                    )}
                    {meta.supportsPassPlay && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                        Pass &amp; Play
                      </span>
                    )}
                    {meta.supportsRemote && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold flex items-center gap-1">
                        <Users className="w-3 h-3" /> Remote Play
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenLocalGame(meta.id)}
                    className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                  >
                    <Play className="w-3.5 h-3.5" /> Play Now
                  </button>
                  {meta.supportsRemote && (
                    <button
                      type="button"
                      onClick={() => setInviteTargetGame(meta)}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                      title="Invite a connected family member"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Family
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Family Opponent Picker Modal */}
      {inviteTargetGame && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          onClick={() => setInviteTargetGame(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Invite to {inviteTargetGame.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Turns sync automatically via Google Drive
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInviteTargetGame(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {familyOpponents.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {familyOpponents.map((opp) => {
                  const avatar = familyAvatars[opp.email];
                  return (
                    <button
                      key={opp.email}
                      type="button"
                      disabled={isSendingInvite}
                      onClick={() => handleChallengeFamily(opp.email, opp.name)}
                      className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-left transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {avatar ? (
                          <img src={avatar} alt={opp.name} className="w-9 h-9 rounded-full object-cover" />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-indigo-500/20 text-indigo-500 font-black flex items-center justify-center">
                            {opp.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{opp.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{opp.email}</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold shrink-0">
                        Invite
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                No connected family members yet. Add someone below or connect in Family &amp; Friends first.
              </div>
            )}

            {/* Direct email fallback */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customEmail.trim()) {
                  handleChallengeFamily(customEmail, customEmail.split('@')[0]);
                }
              }}
              className="flex items-center gap-2 pt-1"
            >
              <input
                type="email"
                value={customEmail}
                onChange={(e) => setCustomEmail(e.target.value)}
                placeholder="Or enter family Gmail address..."
                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                disabled={isSendingInvite || !customEmail.includes('@')}
                className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" /> Send
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Active Game Shell Modal */}
      {activeGameId && activeMeta && (
        <GameShellModal
          title={activeMeta.title}
          subtitle={modalSubtitle}
          gameId={activeMeta.id}
          remoteSession={liveActiveSession}
          canHold={!liveActiveSession}
          onHoldAndExit={() => {
            saveHeldGame(activeMeta.id, JSON.stringify({ pausedAt: Date.now(), mode: 'local' }), activeMeta.title);
            setHeldMap(getHeldGamesMap());
            setActiveGameId(null);
            setActiveSessionId(null);
            setFallbackSession(null);
          }}
          onClose={() => {
            clearHeldGame(activeMeta.id);
            setHeldMap(getHeldGamesMap());
            setActiveGameId(null);
            setActiveSessionId(null);
            setFallbackSession(null);
          }}
        >
          {renderGameBody()}
        </GameShellModal>
      )}

      {/* Floating Scorecard Button */}
      <button
        type="button"
        onClick={() => setShowScorecard(true)}
        className="fixed bottom-20 right-4 z-30 flex items-center gap-2 px-4 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-xl border-b-4 border-amber-700 active:border-b-0 active:translate-y-1 transition-all"
      >
        <Trophy className="w-4 h-4" />
        Scorecard
        {Object.keys(heldMap).length > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-slate-950 text-amber-400 text-[10px]">
            {Object.keys(heldMap).length} Held
          </span>
        )}
      </button>

      {/* Player Scorecard Modal */}
      {showScorecard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/85 backdrop-blur-sm"
          onClick={() => setShowScorecard(false)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] rounded-3xl bg-slate-900 border border-slate-700 text-slate-100 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                <h3 className="font-black text-base text-white">Player Scorecard</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    clearScorecard();
                    setShowScorecard(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-600/80 text-[11px] font-bold text-slate-300 hover:text-white transition"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowScorecard(false)}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {getScorecardEntries().length === 0 ? (
                <div className="text-center py-10 text-slate-400 text-xs">
                  No matches recorded yet. Finish a solo or multiplayer game to see your scorecard!
                </div>
              ) : (
                getScorecardEntries().map((entry) => {
                  const meta = RETRO_GAMES_CATALOG.find((g) => g.id === entry.gameId);
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-800/70 border border-slate-700/60"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-white truncate">{meta?.title ?? entry.gameId}</p>
                        <p className="text-[11px] text-slate-400">
                          {entry.mode === 'solo' ? 'Solo' : entry.mode === 'passplay' ? 'Pass & Play' : 'Online'}
                          {entry.opponent ? ` vs ${entry.opponent}` : ''}
                          {' • '}
                          {new Date(entry.timestamp).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {typeof entry.score === 'number' && (
                          <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-amber-300 font-black text-xs">
                            {entry.score}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                            entry.result === 'win'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : entry.result === 'loss'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-slate-600/30 text-slate-300'
                          }`}
                        >
                          {entry.result}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
