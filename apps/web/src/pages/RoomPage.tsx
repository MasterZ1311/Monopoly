import { Suspense, lazy, useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, Loader2, Users } from 'lucide-react';
import { PLAYER_COLORS, TOKEN_IDS, type TokenId } from '@monopoly/shared';
import { useRoomStore } from '../store/roomStore';
import { apiUrl, loadLastNickname } from '../services/socketClient';
import { TokenPicker } from '../components/TokenPicker';
import { RoomEdgeCaseView } from '../components/RoomEdgeCaseView';
import { LobbyView } from './LobbyView';
import { isMegaRoom } from '../utils/megaTypes';

const GameTableView = lazy(() =>
  import('./GameTableView').then((mod) => ({ default: mod.GameTableView })),
);
const MegaGameTableView = lazy(() =>
  import('./MegaGameTableView').then((mod) => ({ default: mod.MegaGameTableView })),
);

export function RoomPage() {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const normalizedCode = code.trim().toUpperCase();

  const {
    room,
    youPlayerId,
    joining,
    error,
    roomEdgeState,
    roomClosedReason,
    rejoinOrInspect,
    joinRoom,
    spectateRoom,
    leaveRoom,
    leaveLocalRoom,
    sendLobbyIntent,
    showToast,
  } = useRoomStore();

  const [mode, setMode] = useState<'LOADING' | 'JOIN_FORM' | 'SPECTATE_PROMPT' | 'EDGE' | 'READY'>('LOADING');
  const [nickname, setNickname] = useState(() => loadLastNickname() || '');
  const [selectedToken, setSelectedToken] = useState<TokenId>('RACECAR');
  const [selectedColor, setSelectedColor] = useState<string>(PLAYER_COLORS[1]);
  const [takenTokens, setTakenTokens] = useState<TokenId[]>([]);
  const [takenColors, setTakenColors] = useState<string[]>([]);
  const [hasPassword, setHasPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [spectatorsAllowed, setSpectatorsAllowed] = useState(true);

  const inspect = useCallback(async () => {
    if (!normalizedCode) {
      setMode('EDGE');
      return;
    }
    setMode('LOADING');
    const result = await rejoinOrInspect(normalizedCode);
    if (result === 'REJOINED') {
      setMode('READY');
    } else if (result === 'NEEDS_JOIN') {
      try {
        const resp = await fetch(apiUrl(`/api/rooms/${normalizedCode}`));
        if (resp.ok) {
          const info = (await resp.json()) as {
            availableTokens: TokenId[];
            takenColors?: string[];
            hasPassword?: boolean;
            settings?: { spectatorsAllowed?: boolean };
          };
          const taken = TOKEN_IDS.filter((t) => !info.availableTokens.includes(t));
          const usedColors = info.takenColors ?? [];
          setTakenTokens(taken);
          setTakenColors(usedColors);
          setHasPassword(Boolean(info.hasPassword));
          setSpectatorsAllowed(info.settings?.spectatorsAllowed ?? true);
          if (info.availableTokens[0]) {
            setSelectedToken(info.availableTokens[0]);
          }
          const usedLower = new Set(usedColors.map((c) => c.toLowerCase()));
          const freeColor = PLAYER_COLORS.find((c) => !usedLower.has(c.toLowerCase()));
          if (freeColor) {
            setSelectedColor(freeColor);
          }
        }
      } catch {
        // ignore
      }
      setMode('JOIN_FORM');
    } else if (result === 'SPECTATE_PROMPT') {
      setMode('SPECTATE_PROMPT');
    } else {
      setMode('EDGE');
    }
  }, [normalizedCode, rejoinOrInspect]);

  // Keep React Router URL synced when host regenerates room code
  useEffect(() => {
    if (room && room.code !== normalizedCode) {
      navigate(`/room/${room.code}`, { replace: true });
    }
  }, [room, normalizedCode, navigate]);

  useEffect(() => {
    // If already connected to this exact room (e.g. after code regeneration), don't re-inspect
    if (useRoomStore.getState().room?.code === normalizedCode) {
      setMode('READY');
      return;
    }
    void inspect();
  }, [normalizedCode, inspect]);

  useEffect(() => {
    return () => {
      leaveLocalRoom();
    };
  }, [leaveLocalRoom]);

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nickname.trim()) return;
    const ok = await joinRoom(
      normalizedCode,
      nickname.trim(),
      selectedToken,
      password.trim() || undefined,
      selectedColor,
    );
    if (ok) {
      setMode('READY');
    }
  };

  const handleSpectate = async () => {
    const ok = await spectateRoom(normalizedCode);
    if (ok) {
      setMode('READY');
    }
  };

  if (room) {
    const stageKey = room.status === 'LOBBY' ? 'lobby' : isMegaRoom(room) ? 'mega' : 'classic';
    return (
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={stageKey}
          initial={{ opacity: 0, scale: 0.99 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.99 }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          className="min-h-dvh"
        >
          {room.status === 'LOBBY' ? (
            <LobbyView
              room={room}
              youPlayerId={youPlayerId}
              onCopyToast={(msg) => showToast(msg, 'success')}
              onSelectToken={(token) => void sendLobbyIntent('lobby:select_token', { token })}
              onSelectColor={(colorHex) => void sendLobbyIntent('lobby:select_color', { colorHex })}
              onToggleReady={(ready) => void sendLobbyIntent('lobby:toggle_ready', { ready })}
              onUpdateSettings={(settings) => void sendLobbyIntent('lobby:update_settings', { settings })}
              onAddBot={(difficulty) => void sendLobbyIntent('lobby:add_bot', { difficulty })}
              onRemovePlayer={(targetPlayerId) =>
                void sendLobbyIntent('lobby:remove_player', { targetPlayerId })
              }
              onAssignTeam={(playerId, teamId) =>
                void sendLobbyIntent('lobby:assign_team', { playerId, teamId })
              }
              onToggleLock={(locked) => void sendLobbyIntent('lobby:toggle_lock', { locked })}
              onRandomizeSeats={() => void sendLobbyIntent('lobby:randomize_seats', {})}
              onRegenerateCode={() => void sendLobbyIntent('lobby:regenerate_code', {})}
              onLeaveRoom={() => {
                void leaveRoom().then(() => navigate('/'));
              }}
              onStartGame={() => void sendLobbyIntent('lobby:start_game', {})}
            />
          ) : (
            <Suspense
              fallback={
                <div className="h-dvh w-screen bg-slate-950 text-slate-200 flex flex-col items-center justify-center gap-3">
                  <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
                  <p className="text-xs font-medium text-slate-400">Loading 3D Game Table...</p>
                </div>
              }
            >
              {isMegaRoom(room) ? <MegaGameTableView room={room} /> : <GameTableView room={room} />}
            </Suspense>
          )}
        </motion.div>
      </AnimatePresence>
    );
  }

  if (roomEdgeState !== 'NONE') {
    return (
      <RoomEdgeCaseView
        code={normalizedCode}
        state={roomEdgeState}
        message={roomClosedReason ?? error}
        spectatorsAllowed={spectatorsAllowed}
        onRetry={() => void inspect()}
        onSpectate={() => void handleSpectate()}
      />
    );
  }

  if (mode === 'LOADING' || joining) {
    return (
      <div className="min-h-dvh bg-[#0F172A] text-slate-200 flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
        <p className="text-sm text-slate-400">Connecting to room {normalizedCode}...</p>
      </div>
    );
  }

  if (mode === 'EDGE') {
    return (
      <RoomEdgeCaseView
        code={normalizedCode}
        state="NOT_FOUND"
        message={error}
        onRetry={() => void inspect()}
      />
    );
  }

  if (mode === 'SPECTATE_PROMPT') {
    return (
      <div className="min-h-dvh bg-[#0F172A] text-slate-200 flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-6 text-center space-y-4 shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-400">
            <Eye className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-white">Game in Progress</h1>
          <p className="text-xs text-slate-400">
            Room <span className="font-mono font-bold text-white">{normalizedCode}</span> is already underway or full. You can watch live as a spectator!
          </p>
          <button
            type="button"
            onClick={() => void handleSpectate()}
            className="w-full rounded-xl bg-sky-500 py-3 text-sm font-bold text-slate-950 hover:bg-sky-400"
          >
            Join as Spectator
          </button>
          <Link to="/" className="block text-xs text-slate-400 hover:text-white">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#0F172A] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Join Room {normalizedCode}</h1>
            <p className="text-xs text-slate-400">Pick your nickname and board token to enter the lobby.</p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleJoinSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Nickname
            </label>
            <input
              type="text"
              required
              maxLength={24}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Enter your name..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Choose 3D Piece &amp; Colour
            </label>
            <TokenPicker
              selected={selectedToken}
              takenTokens={takenTokens}
              onSelect={setSelectedToken}
              selectedColor={selectedColor}
              takenColors={takenColors}
              onSelectColor={setSelectedColor}
            />
          </div>

          {hasPassword && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Room Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter room password..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
          >
            Enter Lobby
          </button>
        </form>
      </div>
    </div>
  );
}
