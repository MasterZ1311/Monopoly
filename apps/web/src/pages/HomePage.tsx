import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Dices, Globe, Lock, PlusCircle, RefreshCw, RotateCcw, Sparkles, Users } from 'lucide-react';
import type { GameMode, PublicRoomSummary, RoomSettings, TokenId } from '@monopoly/shared';
import { TokenPicker } from '../components/TokenPicker';
import { InstallAppButton } from '../components/InstallAppButton';
import { GameRulesSection } from '../components/home/GameRulesSection';
import {
  apiUrl,
  getRecentSeats,
  loadLastNickname,
  saveLastNickname,
  saveSeat,
} from '../services/socketClient';
import { extractRoomCode } from '../utils/tokens';

type RulePreset = 'OFFICIAL' | 'FAST';

export function HomePage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'create' | 'join' | 'public'>('create');
  const [nickname, setNickname] = useState(() => loadLastNickname() || 'Player 1');
  const [token, setToken] = useState<TokenId>('TOP_HAT');
  const [gameMode, setGameMode] = useState<GameMode>('CLASSIC');
  const [preset, setPreset] = useState<RulePreset>('OFFICIAL');
  const [roomPassword, setRoomPassword] = useState('');
  const [isPublicRoom, setIsPublicRoom] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPublicRooms = useCallback(async () => {
    setLoadingPublic(true);
    try {
      const resp = await fetch(apiUrl('/api/rooms'));
      if (resp.ok) {
        const data = (await resp.json()) as { rooms: PublicRoomSummary[] };
        setPublicRooms(data.rooms ?? []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'public') {
      void fetchPublicRooms();
    }
  }, [tab, fetchPublicRooms]);

  const recentSeats = getRecentSeats();
  const latestSeat = recentSeats[0];

  const handleCreateRoom = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError('Please enter a nickname.');
      return;
    }
    setLoading(true);
    setError(null);

    const settings: Partial<RoomSettings> =
      gameMode === 'MEGA'
        ? {
            mode: 'MEGA',
            maxPlayers: 12,
            isPrivate: !isPublicRoom,
            startingCash: preset === 'FAST' ? 25000 : 10000,
            freeParkingPot: true,
            doubleGoOnExactLanding: true,
            turnTimerSeconds: preset === 'FAST' ? 45 : 60,
          }
        : preset === 'FAST'
          ? {
              mode: 'CLASSIC',
              isPrivate: !isPublicRoom,
              startingCash: 2000,
              freeParkingPot: true,
              doubleGoOnExactLanding: true,
              turnTimerSeconds: 45,
            }
          : { mode: 'CLASSIC', isPrivate: !isPublicRoom };

    try {
      const resp = await fetch(apiUrl('/api/rooms'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostName: trimmed,
          token,
          ...(roomPassword.trim() ? { password: roomPassword.trim() } : {}),
          settings,
        }),
      });
      if (!resp.ok) {
        const body = (await resp.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message || 'Failed to create room');
      }
      const data = (await resp.json()) as {
        code: string;
        playerId: string;
        playerToken: string;
      };

      saveLastNickname(trimmed);
      saveSeat(data.code, {
        playerId: data.playerId,
        playerToken: data.playerToken,
        name: trimmed,
      });
      navigate(`/room/${data.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create room');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const code = extractRoomCode(joinInput);
    if (code.length !== 6) {
      setError('Enter a valid 6-character room code or invite link.');
      return;
    }
    setError(null);
    navigate(`/room/${code}`);
  };

  return (
    <div className="min-h-dvh bg-[#0F172A] text-slate-100 flex flex-col items-center justify-center px-4 py-8 sm:py-12 relative overflow-x-hidden">
      {/* Decorative tabletop glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="w-full max-w-md space-y-5 relative z-10">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 shadow-lg">
            <Dices className="h-7 w-7" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">
            Monopoly Online
          </h1>
          <p className="text-sm text-slate-400">
            Create a private tabletop room and play with friends via a single link.
          </p>
        </div>

        {/* Recent Room Quick-Rejoin Banner */}
        {latestSeat && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Recent Active Room
              </div>
              <div className="truncate text-sm text-slate-200">
                Room <span className="font-mono font-bold text-white">{latestSeat.code}</span>
                {latestSeat.name ? ` · as ${latestSeat.name}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/room/${latestSeat.code}`)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Rejoin {latestSeat.code}
            </button>
          </div>
        )}

        {/* Main Hero Card */}
        <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl backdrop-blur">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-950/70 p-1 mb-6">
            <button
              type="button"
              onClick={() => {
                setTab('create');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                tab === 'create'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('join');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                tab === 'join'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Join Code
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('public');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                tab === 'public'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Public
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          {tab === 'create' ? (
            <form onSubmit={(e) => void handleCreateRoom(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Your Nickname
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Enter nickname..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Choose Your Token
                </label>
                <TokenPicker selected={token} onSelect={setToken} />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Game Mode
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="mode-classic-btn"
                    onClick={() => setGameMode('CLASSIC')}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                      gameMode === 'CLASSIC'
                        ? 'border-emerald-400 bg-emerald-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-semibold">Classic Monopoly</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">8P · Square · 2 Dice</div>
                  </button>
                  <button
                    type="button"
                    data-testid="mode-mega-btn"
                    onClick={() => setGameMode('MEGA')}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                      gameMode === 'MEGA'
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1 font-semibold text-amber-300">
                      <Sparkles className="h-3 w-3" />
                      Mega Monopoly
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">12P · Heptagon+Pentagon · 3 Dice</div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Rule Preset
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPreset('OFFICIAL')}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                      preset === 'OFFICIAL'
                        ? 'border-emerald-400 bg-emerald-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-semibold">Official Rules</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">$1,500 · Auctions · Strict</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreset('FAST')}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                      preset === 'FAST'
                        ? 'border-emerald-400 bg-emerald-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1 font-semibold">
                      <Sparkles className="h-3 w-3 text-amber-400" />
                      Fast House Rules
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">$2,000 · Free Parking Pot</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Room Password (Optional)
                  </label>
                  <input
                    type="password"
                    maxLength={64}
                    value={roomPassword}
                    onChange={(e) => setRoomPassword(e.target.value)}
                    placeholder="None"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setIsPublicRoom((v) => !v)}
                    className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      isPublicRoom
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-950/70 text-slate-400'
                    }`}
                  >
                    {isPublicRoom ? 'Public Lobby' : 'Private (Link Only)'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                data-testid="create-room-btn"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {loading ? 'Creating Room...' : 'Create & Get Share Link'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Room Code or Invite Link
                </label>
                <input
                  type="text"
                  data-testid="join-code-input"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  placeholder="e.g. K7M9P2 or paste full URL"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-3 font-mono text-sm uppercase tracking-wider text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Paste a full <code className="text-slate-300">/room/XXXXXX</code> link or type the 6-character code.
                </p>
              </div>

              <button
                type="submit"
                data-testid="join-room-btn"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
              >
                Join Room
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {tab === 'public' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">
                  Open Public Lobbies
                </span>
                <button
                  type="button"
                  onClick={() => void fetchPublicRooms()}
                  disabled={loadingPublic}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingPublic ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {publicRooms.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
                  {loadingPublic ? 'Loading public rooms...' : 'No public rooms open right now. Create one!'}
                </div>
              ) : (
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {publicRooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-emerald-400">{r.code}</span>
                          <span className="truncate text-xs font-semibold text-white">
                            {r.hostName}&apos;s Room
                          </span>
                          {r.hasPassword && <Lock className="h-3 w-3 text-amber-400" />}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {r.playerCount}/{r.maxPlayers} players · ${r.settings.startingCash}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={r.locked || r.playerCount >= r.maxPlayers}
                        onClick={() => navigate(`/room/${r.code}`)}
                        className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                      >
                        {r.locked ? 'Locked' : r.playerCount >= r.maxPlayers ? 'Full' : 'Join'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <InstallAppButton />
      </div>

      <div className="w-full max-w-3xl mt-8 relative z-10">
        <GameRulesSection activeMode={gameMode} />
      </div>
    </div>
  );
}
