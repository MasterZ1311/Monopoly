import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { ArrowRight, Dices, Globe, Lock, PlusCircle, RefreshCw, RotateCcw, Sparkles, Users } from 'lucide-react';
import { MEGA_MODE_OPTIONS, PLAYER_COLORS, type GameMode, type MegaVariant, type PublicRoomSummary, type RoomSettings, type TokenId } from '@monopoly/shared';
import { TokenPicker } from '../components/TokenPicker';
import { ColorModeToggle } from '../components/ColorModeToggle';
import { InstallAppButton } from '../components/InstallAppButton';
import { GameRulesSection } from '../components/home/GameRulesSection';
import { SpotlightCard } from '../components/ux/SpotlightCard';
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
  const [colorHex, setColorHex] = useState<string>(PLAYER_COLORS[0]);
  const [gameMode, setGameMode] = useState<GameMode>('CLASSIC');
  const [megaVariant, setMegaVariant] = useState<MegaVariant>('POLYGON_81');
  const [preset, setPreset] = useState<RulePreset>('OFFICIAL');
  const [roomPassword, setRoomPassword] = useState('');
  const [isPublicRoom, setIsPublicRoom] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pageRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 120, damping: 22, mass: 0.4 });
  const smoothY = useSpring(pointerY, { stiffness: 120, damping: 22, mass: 0.4 });

  // Multi-layer opposing scroll + pointer parallax transforms
  const gridScrollY = useTransform(scrollYProgress, [0, 1], [0, 48]);
  const emeraldScrollY = useTransform(scrollYProgress, [0, 1], [0, 110]);
  const amberScrollY = useTransform(scrollYProgress, [0, 1], [0, -85]);
  const chipLeftY = useTransform(scrollYProgress, [0, 1], [0, -60]);
  const chipRightY = useTransform(scrollYProgress, [0, 1], [0, 75]);

  const emeraldPtrX = useTransform(smoothX, [-1, 1], [-18, 18]);
  const emeraldPtrY = useTransform(smoothY, [-1, 1], [-14, 14]);
  const amberPtrX = useTransform(smoothX, [-1, 1], [22, -22]);
  const amberPtrY = useTransform(smoothY, [-1, 1], [16, -16]);
  const gridPtrX = useTransform(smoothX, [-1, 1], [8, -8]);
  const gridPtrY = useTransform(smoothY, [-1, 1], [6, -6]);

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || e.pointerType === 'touch') return;
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    pointerX.set((e.clientX / w) * 2 - 1);
    pointerY.set((e.clientY / h) * 2 - 1);
  };

  const handleHeroPointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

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
            megaVariant,
            maxPlayers: 16,
            isPrivate: !isPublicRoom,
            startingCash:
              megaVariant === 'ULTIMATE_120'
                ? preset === 'FAST'
                  ? 5000
                  : 2500
                : preset === 'FAST'
                  ? 25000
                  : 10000,
            freeParkingPot: true,
            doubleGoOnExactLanding: true,
            doubleRentOnFullSet: true,
            evenBuildRule: true,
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
          colorHex,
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
    <div
      ref={pageRef}
      onPointerMove={handleHeroPointerMove}
      onPointerLeave={handleHeroPointerLeave}
      className="min-h-dvh bg-[#0F172A] text-slate-100 flex flex-col items-center justify-center px-4 py-8 sm:py-12 relative overflow-x-hidden"
    >
      {/* Far Parallax Layer: Tabletop Illustration + Subtle Grid */}
      <motion.div
        aria-hidden="true"
        style={
          prefersReducedMotion
            ? undefined
            : { x: gridPtrX, y: gridScrollY, translateY: gridPtrY }
        }
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <img
          src="/assets/images/hero-tabletop.webp"
          alt=""
          className="h-full w-full object-cover opacity-[0.16] scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0F172A]/60 via-[#0F172A]/70 to-[#0F172A]" />
        <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(rgba(148,163,184,0.22)_1px,transparent_1px)] [background-size:26px_26px]" />
      </motion.div>

      {/* Mid Parallax Layer: Emerald & Amber Tabletop Glows */}
      <motion.div
        aria-hidden="true"
        style={
          prefersReducedMotion
            ? undefined
            : { x: emeraldPtrX, y: emeraldScrollY, translateY: emeraldPtrY }
        }
        className="pointer-events-none fixed -top-40 left-1/2 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-emerald-500/12 blur-3xl"
      />
      <motion.div
        aria-hidden="true"
        style={
          prefersReducedMotion
            ? undefined
            : { x: amberPtrX, y: amberScrollY, translateY: amberPtrY }
        }
        className="pointer-events-none fixed -bottom-36 right-[-4rem] h-[24rem] w-[24rem] rounded-full bg-amber-500/10 blur-3xl"
      />

      {/* Near Parallax Layer: Decorative Floating Token Chips (Desktop Only) */}
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { x: emeraldPtrX, y: chipLeftY }}
        className="pointer-events-none hidden lg:flex fixed left-10 top-1/3 h-16 w-16 items-center justify-center rounded-2xl border border-emerald-400/20 bg-slate-900/50 text-2xl shadow-xl backdrop-blur-sm opacity-60 -rotate-12"
      >
        🎩
      </motion.div>
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { x: amberPtrX, y: chipRightY }}
        className="pointer-events-none hidden lg:flex fixed right-12 top-1/4 h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/20 bg-slate-900/50 text-2xl shadow-xl backdrop-blur-sm opacity-60 rotate-12"
      >
        🎲
      </motion.div>

      <div className="fixed top-4 right-4 z-30">
        <ColorModeToggle />
      </div>

      <div className="w-full max-w-md space-y-5 relative z-10">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 shadow-lg transition-transform duration-200 hover:scale-105 hover:-rotate-6">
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
          <div className="card-hover flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 hover:border-amber-400/50">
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
              className="btn-tactile inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Rejoin {latestSeat.code}
            </button>
          </div>
        )}

        {/* Main Hero Card */}
        <SpotlightCard
          tilt={false}
          accent={gameMode === 'MEGA' ? 'amber' : 'emerald'}
          className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl backdrop-blur hover:border-slate-700/90"
        >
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
                  Choose Your 3D Piece &amp; Colour
                </label>
                <TokenPicker
                  selected={token}
                  onSelect={setToken}
                  selectedColor={colorHex}
                  onSelectColor={setColorHex}
                />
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
                    className={`group card-hover btn-tactile rounded-xl border p-2 text-left text-xs ${
                      gameMode === 'CLASSIC'
                        ? 'border-emerald-400 bg-emerald-500/15 text-white shadow-sm shadow-emerald-500/15'
                        : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <div className="mb-2 aspect-video w-full overflow-hidden rounded-lg border border-white/10 bg-slate-900">
                      <img
                        src="/assets/images/mode-classic-preview.webp"
                        alt="Classic Square Monopoly board preview"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="px-1 font-semibold">Classic Monopoly</div>
                    <div className="px-1 text-[11px] text-slate-400 mt-0.5">Up to 12P · Square · 2 Dice</div>
                  </button>
                  <button
                    type="button"
                    data-testid="mode-mega-btn"
                    onClick={() => setGameMode('MEGA')}
                    className={`group card-hover btn-tactile rounded-xl border p-2 text-left text-xs ${
                      gameMode === 'MEGA'
                        ? 'border-amber-400 bg-amber-500/15 text-white shadow-sm shadow-amber-500/15'
                        : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <div className="mb-2 aspect-video w-full overflow-hidden rounded-lg border border-white/10 bg-slate-900">
                      <img
                        src="/assets/images/mode-mega-preview.webp"
                        alt="Mega Heptagon and Pentagon Monopoly board preview"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="flex items-center gap-1 px-1 font-semibold text-amber-300">
                      <Sparkles className="h-3 w-3" />
                      Mega Monopoly
                    </div>
                    <div className="px-1 text-[11px] text-slate-400 mt-0.5">Up to 16P · Indian Maps (81 / 120) · ₹ · 3 Dice</div>
                  </button>
                </div>
              </div>

              {gameMode === 'MEGA' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Mega Map Edition
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {MEGA_MODE_OPTIONS.map((opt) => {
                      const active = megaVariant === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`mega-variant-${opt.id.toLowerCase()}-btn`}
                          onClick={() => setMegaVariant(opt.id)}
                          className={`rounded-xl border p-2.5 text-left text-xs transition-all ${
                            active
                              ? 'border-amber-400 bg-amber-500/15 text-white shadow-sm shadow-amber-500/20'
                              : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-amber-200">{opt.name}</span>
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                              {opt.spaceCount} Spaces
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">
                            {opt.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Rule Preset
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPreset('OFFICIAL')}
                    className={`card-hover btn-tactile rounded-xl border px-3 py-2.5 text-left text-xs ${
                      preset === 'OFFICIAL'
                        ? 'border-emerald-400 bg-emerald-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <div className="font-semibold">Official Rules</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">$1,500 · Auctions · Strict</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreset('FAST')}
                    className={`card-hover btn-tactile rounded-xl border px-3 py-2.5 text-left text-xs ${
                      preset === 'FAST'
                        ? 'border-emerald-400 bg-emerald-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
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
                className="group btn-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
              >
                {loading ? 'Creating Room...' : 'Create & Get Share Link'}
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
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
                className="group btn-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
              >
                Join Room
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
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
                      className="card-hover flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5 hover:border-slate-700"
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
                        className="btn-tactile shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                      >
                        {r.locked ? 'Locked' : r.playerCount >= r.maxPlayers ? 'Full' : 'Join'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </SpotlightCard>

        <InstallAppButton />
      </div>

      <div className="w-full max-w-3xl mt-8 relative z-10">
        <GameRulesSection activeMode={gameMode} />
      </div>
    </div>
  );
}
