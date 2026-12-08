import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import {
  ArrowLeftRight,
  Building2,
  Check,
  Copy,
  Dices,
  Eye,
  Flame,
  Gavel,
  Gift,
  GitBranch,
  Handshake,
  Home,
  KeyRound,
  Landmark,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipForward,
  Sparkles,
  TrainFront,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  REACTION_EMOJIS,
  getMegaSpace,
  getUltimateSpace,
  type MegaDieFace,
  type PublicRoomView,
  type TradeBundle,
} from '@monopoly/shared';
import { useRoomStore } from '../store/roomStore';
import {
  asMegaGame,
  asMegaPlayer,
  asUltimateGame,
  asUltimatePlayer,
  computeAnyNetWorth,
  getMegaJailBail,
} from '../utils/megaTypes';
import {
  MEGA_COLOR_GROUP_STYLE,
  ULTIMATE_COLOR_GROUP_STYLE,
  formatMoney,
  TOKEN_META,
} from '../utils/tokens';
import { ThemePicker } from '../components/ThemePicker';
import { ColorModeToggle } from '../components/ColorModeToggle';
import {
  MegaBoard3DScene,
  type MegaCameraPreset,
} from '../components/board/mega/MegaBoard3DScene';
import { MegaPlayersRail } from '../components/game/MegaPlayersRail';
import { ActivityLogPanel } from '../components/game/ActivityLogPanel';
import { MegaRightSidebar } from '../components/game/MegaRightSidebar';
import { MegaPropertyDrawer } from '../components/modals/MegaPropertyDrawer';
import { AuctionModal } from '../components/modals/AuctionModal';
import { TradeBuilderModal } from '../components/modals/TradeBuilderModal';
import { LiveTradeBanner } from '../components/modals/LiveTradeBanner';
import { DebtModal } from '../components/modals/DebtModal';
import { CardRevealModal } from '../components/modals/CardRevealModal';
import { GameOverModal } from '../components/modals/GameOverModal';

interface MegaGameTableViewProps {
  room: PublicRoomView;
}

function MiniDieFace({ value }: { value: number }) {
  return (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-500/70 bg-white text-xs font-black text-slate-950 shadow-xs">
      {value}
    </span>
  );
}

const MEGA_DIE_LABELS: Record<MegaDieFace, string> = {
  '+1': '+1',
  '+2': '+2',
  '+3': '+3',
  MR_MONOPOLY: 'SPEED',
  BUS_TICKET: 'BUS',
  RING_SWITCH: 'BRIDGE',
};

function formatMegaDieBadge(face: MegaDieFace): string {
  return MEGA_DIE_LABELS[face] ?? String(face);
}

export function MegaGameTableView({ room }: MegaGameTableViewProps) {
  const navigate = useNavigate();
  const {
    youPlayerId,
    isSpectator,
    chatMessages,
    lastReaction,
    drawnCardModal,
    gameOverSummary,
    muted,
    selectedSpaceIndex,
    propertyDrawerOpen,
    tradeModalOpen,
    tradeTargetPlayerId,
    liveTradeAlert,
    toggleMute,
    showToast,
    setSelectedSpace,
    setPropertyDrawerOpen,
    openTradeModal,
    closeTradeModal,
    dismissTradeAlert,
    dismissCardModal,
    sendLobbyIntent,
    sendIntent,
    sendChat,
    sendReaction,
    leaveRoom,
    giftTime,
  } = useRoomStore();

  const [copied, setCopied] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<MegaCameraPreset>('ISOMETRIC');
  const [focusBoard, setFocusBoard] = useState(false);
  const [mobileTab, setMobileTab] = useState<'players' | 'sidebar'>('sidebar');

  const ultGame = asUltimateGame(room.game);
  const polyGame = asMegaGame(room.game);
  const activeGame = ultGame ?? polyGame;
  const isUltimate = Boolean(ultGame);
  const megaVariant = isUltimate ? 'ULTIMATE_120' : 'POLYGON_81';
  const jailBail = getMegaJailBail(megaVariant);

  const megaPlayers = isUltimate
    ? room.players.map(asUltimatePlayer)
    : room.players.map(asMegaPlayer);
  const currentPlayer = activeGame
    ? megaPlayers.find((p) => p.id === activeGame.currentPlayerId)
    : undefined;
  const you = megaPlayers.find((p) => p.id === youPlayerId) ?? null;
  const isHost = you?.isHost ?? false;
  const isMyTurn = Boolean(activeGame && you && activeGame.currentPlayerId === you.id);
  const hasBlockingModal = Boolean(
    activeGame?.auction ||
      activeGame?.debt ||
      drawnCardModal ||
      tradeModalOpen ||
      propertyDrawerOpen ||
      gameOverSummary,
  );

  // Keyboard flow shortcuts: 1-4 camera views, F focus board, Space roll, Enter end turn
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isFormEl = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );
      if (isFormEl) return;

      if (e.key === '1') {
        setCameraPreset('ISOMETRIC');
        return;
      }
      if (e.key === '2') {
        setCameraPreset('TOP_DOWN');
        return;
      }
      if (e.key === '3') {
        setCameraPreset('PENTAGON');
        return;
      }
      if (e.key === '4') {
        setCameraPreset('FOLLOW');
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        if (!hasBlockingModal) setFocusBoard((v) => !v);
        return;
      }
      if (e.key === 'Escape' && focusBoard && !hasBlockingModal) {
        setFocusBoard(false);
        return;
      }

      if (target?.tagName === 'BUTTON' || hasBlockingModal || !activeGame || !isMyTurn) return;

      if (
        e.key === ' ' &&
        (activeGame.phase === 'PRE_ROLL' || activeGame.phase === 'AWAITING_UTILITY_ROLL')
      ) {
        e.preventDefault();
        void sendIntent('game:roll_dice');
      } else if (e.key === 'Enter' && activeGame.phase === 'TURN_END_READY') {
        e.preventDefault();
        void sendIntent('turn:end');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusBoard, hasBlockingModal, isMyTurn, activeGame, sendIntent]);

  if (!activeGame) return null;

  const landedSpace = currentPlayer
    ? isUltimate
      ? getUltimateSpace(currentPlayer.position)
      : getMegaSpace(currentPlayer.position)
    : null;

  const isBoardTargetPick =
    isMyTurn &&
    (activeGame.phase === 'AWAITING_TRIPLES_TELEPORT' ||
      (isUltimate && activeGame.phase === 'AWAITING_AUCTION_PICK') ||
      (isUltimate &&
        activeGame.phase === 'PRE_ROLL' &&
        Boolean((you as { subwayPending?: boolean } | null)?.subwayPending)));

  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/room/${room.code}` : `/room/${room.code}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // ignore
    }
    setCopied(true);
    showToast('Invite link copied!', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleBoardTargetClick = (idx: number) => {
    if (activeGame.phase === 'AWAITING_TRIPLES_TELEPORT') {
      void sendIntent('mega:teleport_triples', { targetSpaceIndex: idx });
    } else if (isUltimate && activeGame.phase === 'AWAITING_AUCTION_PICK') {
      void sendIntent('ultimate:pick_auction_space', { spaceIndex: idx });
    } else if (
      isUltimate &&
      activeGame.phase === 'PRE_ROLL' &&
      (you as { subwayPending?: boolean } | null)?.subwayPending
    ) {
      void sendIntent('ultimate:use_subway', { targetSpaceIndex: idx });
    }
  };

  const handleInspectSpace = (idx: number) => {
    setSelectedSpace(idx);
    setPropertyDrawerOpen(true);
  };

  const potValue = ultGame ? ultGame.freeParkingPot : polyGame!.megaVaultPot;
  const isPaused = Boolean(activeGame.paused);
  const pendingTradesCount = activeGame.activeTrades.filter((t) => t.status === 'PENDING').length;
  const tenPercentEstimate = you
    ? Math.round(computeAnyNetWorth(activeGame, you, 'MEGA', megaVariant) * 0.1)
    : 0;
  const latestLog = activeGame.log[activeGame.log.length - 1]?.message ?? 'Game started!';

  let landedGroupColor: { hex: string; textHex: string; label: string } | null = null;
  if (landedSpace?.type === 'CITY') {
    landedGroupColor = MEGA_COLOR_GROUP_STYLE[landedSpace.colorGroup];
  } else if (landedSpace?.type === 'STREET') {
    landedGroupColor = ULTIMATE_COLOR_GROUP_STYLE[landedSpace.colorGroup];
  }

  return (
    <div
      className="min-h-dvh lg:h-dvh lg:overflow-hidden text-slate-100 flex flex-col transition-colors duration-300"
      style={{ backgroundColor: 'var(--ui-bg)' }}
    >
      {/* Clean Unified Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/85 px-3 sm:px-5 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => void leaveRoom().then(() => navigate('/'))}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Leave Room"
          >
            <Home className="h-4 w-4" />
          </button>
          <span className="font-mono text-sm font-extrabold tracking-widest text-emerald-400">
            {room.code}
          </span>
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 shrink-0">
            {isUltimate ? `ULTIMATE · R${activeGame.roundNumber}` : `MEGA · R${activeGame.roundNumber}`}
          </span>
          <button
            type="button"
            data-testid="copy-invite-btn"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy Link'}</span>
          </button>
          {isSpectator && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
              <Eye className="h-3 w-3" />
              Spectator
            </span>
          )}
          {isPaused && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              <Pause className="h-3 w-3" />
              Paused
            </span>
          )}
        </div>

        {/* Center: Active Market Event + Emoji Reactions + Host Pause */}
        <div className="flex items-center gap-1.5">
          {polyGame?.activeMarketEvent && (
            <div className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-orange-500/40 bg-orange-500/15 px-3 py-1 text-[11px] font-bold text-orange-200">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              {polyGame.activeMarketEvent.event.name} · R{polyGame.activeMarketEvent.expiresAtRound}
            </div>
          )}

          {!isSpectator && (
            <div className="hidden md:flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-1.5 py-0.5">
              {REACTION_EMOJIS.slice(0, 6).map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => void sendReaction(emoji)}
                  className="rounded px-1 py-0.5 text-sm hover:bg-slate-800 transition"
                  title={`React ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {isHost && room.status === 'IN_PROGRESS' && (
            <button
              type="button"
              onClick={() => void sendLobbyIntent(isPaused ? 'game:resume' : 'game:pause', {})}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              {isPaused ? (
                <Play className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Pause className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          {pendingTradesCount > 0 && (
            <button
              type="button"
              data-testid="active-trades-pill"
              onClick={() => openTradeModal(null)}
              className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
              title="View all active table trades"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Trades ({pendingTradesCount})</span>
            </button>
          )}
          <span className="hidden 2xl:inline rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300">
            Bank: <strong className="text-emerald-400">{activeGame.bankHouses}H</strong> ·{' '}
            <strong className="text-rose-400">{activeGame.bankHotels}Ht</strong> ·{' '}
            <strong className="text-sky-400">{activeGame.bankSkyscrapers}Sky</strong> ·{' '}
            <strong className="text-amber-300">{activeGame.bankDepots}D</strong>
          </span>

          <span className="hidden sm:inline rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300">
            {isUltimate ? 'Pot:' : 'Vault:'}{' '}
            <strong className="text-amber-300">{formatMoney(potValue)}</strong>
          </span>

          <ColorModeToggle />
          <ThemePicker />

          <button
            type="button"
            onClick={() => setFocusBoard((v) => !v)}
            aria-pressed={focusBoard}
            title={focusBoard ? 'Show Sidebars (F)' : 'Focus Board (F)'}
            className={`btn-tactile hidden lg:inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors duration-150 ${
              focusBoard
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {focusBoard ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span>{focusBoard ? 'Exit Focus' : 'Focus'}</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Unmute Sound' : 'Mute Sound'}
            className="btn-tactile rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-400" />
            )}
          </button>
        </div>
      </header>

      {/* Main 3-Column Tabletop */}
      <main
        className={`flex-1 min-h-0 flex flex-col lg:grid gap-3 p-2.5 sm:p-3 ${
          focusBoard ? 'lg:grid-cols-1' : 'lg:grid-cols-[255px_1fr_320px]'
        }`}
      >
        {/* Left: Players Rail (Top) + Live Activity Log (Lower-Left) */}
        {!focusBoard && (
          <aside className="hidden lg:flex lg:flex-col gap-2.5 min-h-0 overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto thin-scrollbar pr-1">
              <MegaPlayersRail
                game={activeGame}
                players={megaPlayers}
                youPlayerId={youPlayerId}
                isHost={isHost}
                onGiftTime={giftTime}
                onOpenTradeWith={(targetId) => openTradeModal(targetId)}
                onInspectSpace={handleInspectSpace}
                onKickAfkPlayer={(targetPlayerId, mode) =>
                  void sendLobbyIntent('game:kick_player', { targetPlayerId, mode })
                }
              />
            </div>
            <div className="h-48 xl:h-56 shrink-0 min-h-0">
              <ActivityLogPanel log={activeGame.log} />
            </div>
          </aside>
        )}

        {/* Center: 3D Board + Floating Action HUD */}
        <section className="relative flex-1 min-h-[420px] lg:min-h-0">
          <MegaBoard3DScene
            game={activeGame}
            players={megaPlayers}
            selectedSpaceIndex={selectedSpaceIndex}
            cameraPreset={cameraPreset}
            onChangeCameraPreset={setCameraPreset}
            isTriplesTeleport={isBoardTargetPick}
            onSelectSpace={handleInspectSpace}
            onTeleportToSpace={handleBoardTargetClick}
          />

          {/* Floating Bottom-Center Contextual Action Hub (parity with Classic CenterHub) */}
          <div className="pointer-events-none absolute bottom-2.5 inset-x-2 z-20 flex justify-center">
            <div className="pointer-events-auto w-full max-w-md flex flex-col items-center gap-1.5">
              {/* Top Turn Status Pill */}
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/90 px-3 py-1 text-[11px] font-semibold text-white shadow-lg backdrop-blur">
                  <span>{currentPlayer ? TOKEN_META[currentPlayer.token].emoji : '🎲'}</span>
                  <span>
                    {currentPlayer?.name ?? 'Player'}
                    {isMyTurn ? ' (Your Turn)' : ''}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-emerald-400">Turn #{activeGame.turnNumber}</span>
                </div>

                {focusBoard && you && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openTradeModal(null)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-950/90 px-2.5 py-1 text-[10px] font-bold text-emerald-300 hover:bg-slate-800 backdrop-blur"
                    >
                      <Handshake className="h-3 w-3" />
                      Trade
                    </button>
                    <button
                      type="button"
                      onClick={() => setPropertyDrawerOpen(true)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-950/90 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-800 backdrop-blur"
                    >
                      <Building2 className="h-3 w-3" />
                      Deeds
                    </button>
                  </div>
                )}
              </div>

              {/* Action Card */}
              <div className="w-full rounded-2xl border border-slate-700/80 bg-slate-950/90 p-3 shadow-2xl backdrop-blur space-y-2 text-center">
                {/* 3-Dice Roll Readout Strip */}
                {activeGame.lastRoll && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-900/70 px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <MiniDieFace value={activeGame.lastRoll.d1} />
                      <MiniDieFace value={activeGame.lastRoll.d2} />
                      <span className="rounded-md bg-amber-400 px-1.5 py-1 text-[10px] font-black text-slate-950">
                        {formatMegaDieBadge(activeGame.lastRoll.megaDie)}
                      </span>
                    </div>
                    <div className="min-w-0 text-right">
                      <div className="font-mono text-[11px] font-bold text-amber-300 truncate">
                        🎲 {activeGame.lastRoll.d1}+{activeGame.lastRoll.d2} [{activeGame.lastRoll.megaDie}]
                      </div>
                      {landedSpace && (
                        <div className="text-[10px] text-slate-400 truncate max-w-[180px]">
                          at {landedSpace.name}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* PRE_ROLL (Jail or Roll 3 Dice) */}
                {activeGame.phase === 'PRE_ROLL' && (
                  isMyTurn ? (
                    you?.inJail ? (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-amber-300">
                          You are in Jail (Attempt {you.jailTurns + 1}/3)
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <button
                            type="button"
                            data-testid="roll-dice-btn"
                            onClick={() => void sendIntent('game:roll_dice')}
                            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                          >
                            <Dices className="h-4 w-4" />
                            Roll for Doubles
                          </button>
                          <button
                            type="button"
                            disabled={you.cash < jailBail}
                            onClick={() => void sendIntent('jail:pay_fine')}
                            className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-40"
                          >
                            <Landmark className="h-3.5 w-3.5" />
                            Pay {formatMoney(jailBail)}
                          </button>
                          {you.getOutOfJailChance && (
                            <button
                              type="button"
                              onClick={() => void sendIntent('jail:use_card', { deck: 'CHANCE' })}
                              className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-sky-500 px-2.5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Use Chance
                            </button>
                          )}
                          {you.getOutOfJailChest && (
                            <button
                              type="button"
                              onClick={() =>
                                void sendIntent('jail:use_card', { deck: 'COMMUNITY_CHEST' })
                              }
                              className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-sky-500 px-2.5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Use Chest
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {isUltimate && (you as { subwayPending?: boolean } | null)?.subwayPending && (
                          <div className="rounded-lg bg-violet-500/20 border border-violet-400/40 px-2.5 py-1 text-[11px] font-bold text-violet-200">
                            <TrainFront className="inline h-3.5 w-3.5 mr-1" />
                            Subway Ready! Click ANY space on the 3D board to warp, or roll dice below.
                          </div>
                        )}
                        <button
                          type="button"
                          data-testid="roll-dice-btn"
                          onClick={() => void sendIntent('game:roll_dice')}
                          className="btn-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400"
                        >
                          <Dices className="h-4 w-4" />
                          Roll 3 Dice
                          <span className="hidden sm:inline rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-bold">
                            Space
                          </span>
                        </button>
                      </div>
                    )
                  ) : (
                    <p className="text-xs text-slate-400 py-1">
                      Waiting for <strong className="text-slate-200">{currentPlayer?.name}</strong> to roll...
                    </p>
                  )
                )}

                {activeGame.phase === 'AWAITING_RING_BRIDGE_CHOICE' && (
                  isMyTurn ? (
                    <div className="space-y-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300">
                        <GitBranch className="h-4 w-4" />
                        Cross Radial Transit Bridge?
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void sendIntent('mega:choose_ring_bridge', { cross: true })}
                          className="btn-tactile rounded-xl bg-sky-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
                        >
                          Cross Bridge
                        </button>
                        <button
                          type="button"
                          onClick={() => void sendIntent('mega:choose_ring_bridge', { cross: false })}
                          className="btn-tactile rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                        >
                          Stay on Ring
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-sky-300">
                      {currentPlayer?.name} is deciding whether to cross a Transit Bridge...
                    </p>
                  )
                )}

                {ultGame && ultGame.phase === 'AWAITING_TRACK_SWITCH' && ultGame.pendingTrackSwitch && (
                  isMyTurn ? (
                    <div className="space-y-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300">
                        <GitBranch className="h-4 w-4" />
                        Even Roll at Transit Station! ({ultGame.pendingTrackSwitch.remainingSteps} steps left)
                      </div>
                      <div className="flex flex-wrap justify-center gap-2">
                        {ultGame.pendingTrackSwitch.availableTargets.map((targetTrack) => (
                          <button
                            key={targetTrack}
                            type="button"
                            onClick={() =>
                              void sendIntent('ultimate:choose_track_switch', { targetTrack })
                            }
                            className="btn-tactile rounded-xl bg-sky-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
                          >
                            Switch to {targetTrack}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            void sendIntent('ultimate:choose_track_switch', { targetTrack: null })
                          }
                          className="btn-tactile rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                        >
                          Stay on {ultGame.pendingTrackSwitch.fromTrack}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-sky-300">
                      {currentPlayer?.name} rolled Even at a Transit Station and is picking a track...
                    </p>
                  )
                )}

                {activeGame.phase === 'AWAITING_TRIPLES_TELEPORT' && (
                  <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/50 px-3 py-2 text-xs font-bold text-emerald-300">
                    <Sparkles className="inline h-3.5 w-3.5 mr-1" />
                    {isMyTurn
                      ? `TRIPLES! Click ANY of the ${isUltimate ? 120 : 81} spaces on the 3D board to teleport!`
                      : `${currentPlayer?.name} rolled Triples and is choosing a destination...`}
                  </div>
                )}

                {isUltimate && activeGame.phase === 'AWAITING_AUCTION_PICK' && (
                  <div className="rounded-xl bg-amber-500/20 border border-amber-400/50 px-3 py-2 text-xs font-bold text-amber-200">
                    <Gavel className="inline h-3.5 w-3.5 mr-1" />
                    {isMyTurn
                      ? 'AUCTION SPACE! Click ANY unowned deed on the 3D board to put it up for auction!'
                      : `${currentPlayer?.name} is choosing an unowned property to auction...`}
                  </div>
                )}

                {isUltimate && activeGame.phase === 'AWAITING_BIRTHDAY_GIFT_CHOICE' && (
                  isMyTurn ? (
                    <div className="space-y-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-pink-300">
                        <Gift className="h-4 w-4" />
                        Happy Birthday! Pick your gift:
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void sendIntent('ultimate:choose_birthday_gift', { choice: 'CASH' })
                          }
                          className="btn-tactile rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                        >
                          Collect +$100
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void sendIntent('ultimate:choose_birthday_gift', { choice: 'BUS_TICKET' })
                          }
                          className="btn-tactile rounded-xl bg-sky-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
                        >
                          Take +1 Bus Ticket
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-pink-300">
                      {currentPlayer?.name} is opening a Birthday Gift...
                    </p>
                  )
                )}

                {isUltimate && activeGame.phase === 'AWAITING_INCOME_TAX_CHOICE' && (
                  isMyTurn ? (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-rose-300">Income Tax Choice</div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void sendIntent('game:choose_income_tax', { choice: 'FLAT_200' })
                          }
                          className="btn-tactile rounded-xl bg-rose-500 py-2 text-xs font-extrabold text-white hover:bg-rose-400"
                        >
                          Pay $200 Flat
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void sendIntent('game:choose_income_tax', { choice: 'TEN_PERCENT' })
                          }
                          className="btn-tactile rounded-xl border border-rose-500/50 bg-rose-500/20 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                        >
                          Pay 10% (~{formatMoney(tenPercentEstimate)})
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-rose-300">
                      {currentPlayer?.name} is choosing Income Tax option...
                    </p>
                  )
                )}

                {/* Rich Property Deed Preview Card on AWAITING_BUY_DECISION */}
                {activeGame.phase === 'AWAITING_BUY_DECISION' && landedSpace && (
                  <div className="space-y-2">
                    <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 overflow-hidden text-center shadow-xs">
                      {landedGroupColor && (
                        <div
                          className="py-1 text-[10px] font-extrabold uppercase tracking-wider"
                          style={{
                            backgroundColor: landedGroupColor.hex,
                            color: landedGroupColor.textHex,
                          }}
                        >
                          {landedGroupColor.label}
                        </div>
                      )}
                      <div className="px-3 py-2">
                        <div className="text-sm font-extrabold text-white">{landedSpace.name}</div>
                        {'price' in landedSpace && (
                          <div className="text-xs font-bold text-emerald-400 mt-0.5">
                            Price: {formatMoney(landedSpace.price)}
                          </div>
                        )}
                        {(landedSpace.type === 'CITY' || landedSpace.type === 'STREET') && (
                          <div className="mt-1 text-[10px] text-slate-400">
                            Rent {formatMoney(landedSpace.rents[0])} · 1H{' '}
                            {formatMoney(landedSpace.rents[1])} · Hotel{' '}
                            {formatMoney(landedSpace.rents[5])}
                          </div>
                        )}
                      </div>
                    </div>

                    {isMyTurn ? (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-testid="buy-property-btn"
                          disabled={!you || !('price' in landedSpace) || you.cash < landedSpace.price}
                          onClick={() => void sendIntent('game:buy_property')}
                          className="btn-tactile rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                        >
                          Buy {'price' in landedSpace ? formatMoney(landedSpace.price) : ''}
                        </button>
                        <button
                          type="button"
                          data-testid="decline-property-btn"
                          onClick={() => void sendIntent('game:decline_property')}
                          className="btn-tactile rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                        >
                          {room.settings.auctionsEnabled ? 'Auction' : 'Decline'}
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        {currentPlayer?.name} is deciding on {landedSpace.name}...
                      </p>
                    )}
                  </div>
                )}

                {activeGame.phase === 'AWAITING_UTILITY_ROLL' && (
                  isMyTurn ? (
                    <button
                      type="button"
                      data-testid="roll-dice-btn"
                      onClick={() => void sendIntent('game:roll_dice')}
                      className="btn-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                    >
                      <Dices className="h-4 w-4" />
                      Roll for Utility Rent
                    </button>
                  ) : (
                    <p className="text-xs text-slate-400">
                      {currentPlayer?.name} is rolling for Utility rent...
                    </p>
                  )
                )}

                {activeGame.phase === 'TURN_END_READY' && (
                  isMyTurn ? (
                    <button
                      type="button"
                      data-testid="end-turn-btn"
                      onClick={() => void sendIntent('turn:end')}
                      className="btn-tactile w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                    >
                      <SkipForward className="h-4 w-4" />
                      End Turn
                      <span className="hidden sm:inline rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-bold">
                        Enter
                      </span>
                    </button>
                  ) : (
                    <p className="text-xs text-slate-400">
                      {currentPlayer?.name} is finishing their turn...
                    </p>
                  )
                )}

                {activeGame.phase === 'AUCTION' && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 py-1">
                    <Gavel className="h-3.5 w-3.5" />
                    Live Auction in Progress
                  </div>
                )}

                {activeGame.phase === 'DEBT_RESOLUTION' && (
                  <div className="text-xs font-bold text-rose-400 py-1">
                    Debt Resolution in Progress
                  </div>
                )}

                {/* Latest Live Activity Line */}
                <div className="truncate rounded-lg bg-slate-900/90 px-2.5 py-1 text-[10px] font-medium text-slate-400">
                  {latestLog}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right: 4-Tab Mega Sidebar (Desktop) */}
        {!focusBoard && (
          <aside className="hidden lg:block min-h-0">
            <MegaRightSidebar
              game={activeGame}
              players={megaPlayers}
              youPlayerId={youPlayerId}
              settings={room.settings}
              selectedSpaceIndex={selectedSpaceIndex}
              chatMessages={chatMessages}
              chatEnabled={room.settings.chatEnabled}
              onIntent={sendIntent}
              onSendChat={sendChat}
              onOpenTrade={() => openTradeModal(null)}
              onOpenProperties={() => setPropertyDrawerOpen(true)}
            />
          </aside>
        )}

        {/* Mobile/Tablet Segmented Tabs (< 1024px) */}
        <section className="lg:hidden space-y-2 pb-4">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-900 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => setMobileTab('players')}
              className={`rounded-lg py-2 text-xs font-bold ${
                mobileTab === 'players' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Players ({megaPlayers.length})
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('sidebar')}
              className={`rounded-lg py-2 text-xs font-bold ${
                mobileTab === 'sidebar' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Deeds, Stocks & Chat
            </button>
          </div>

          {mobileTab === 'players' ? (
            <div className="space-y-2.5">
              <MegaPlayersRail
                game={activeGame}
                players={megaPlayers}
                youPlayerId={youPlayerId}
                isHost={isHost}
                onGiftTime={giftTime}
                onOpenTradeWith={(targetId) => openTradeModal(targetId)}
                onInspectSpace={handleInspectSpace}
                onKickAfkPlayer={(targetPlayerId, mode) =>
                  void sendLobbyIntent('game:kick_player', { targetPlayerId, mode })
                }
              />
              <ActivityLogPanel log={activeGame.log} compact />
            </div>
          ) : (
            <div className="h-[460px]">
              <MegaRightSidebar
                game={activeGame}
                players={megaPlayers}
                youPlayerId={youPlayerId}
                settings={room.settings}
                selectedSpaceIndex={selectedSpaceIndex}
                chatMessages={chatMessages}
                chatEnabled={room.settings.chatEnabled}
                onIntent={sendIntent}
                onSendChat={sendChat}
                onOpenTrade={() => openTradeModal(null)}
                onOpenProperties={() => setPropertyDrawerOpen(true)}
              />
            </div>
          )}
        </section>
      </main>

      {/* Modals & Drawers */}
      <AnimatePresence>
        {activeGame.phase === 'AUCTION' && activeGame.auction && (
          <AuctionModal
            key="mega-auction-modal"
            auction={activeGame.auction}
            players={megaPlayers}
            youPlayerId={youPlayerId}
            settings={room.settings}
            onBid={(amount) => sendIntent('auction:bid', { amount })}
            onPass={() => sendIntent('auction:pass')}
          />
        )}

        {tradeModalOpen && (
          <TradeBuilderModal
            key="mega-trade-modal"
            game={activeGame}
            players={megaPlayers}
            youPlayerId={youPlayerId}
            mode="MEGA"
            megaVariant={megaVariant}
            initialTargetPlayerId={tradeTargetPlayerId}
            onClose={closeTradeModal}
            onPropose={(toPlayerId: string, offer: TradeBundle, request: TradeBundle) =>
              sendIntent('trade:propose', { toPlayerId, offer, request })
            }
            onRespond={(tradeId: string, decision: 'ACCEPT' | 'REJECT' | 'CANCEL') =>
              sendIntent('trade:respond', { tradeId, decision })
            }
          />
        )}

        {liveTradeAlert && !tradeModalOpen && (
          <LiveTradeBanner
            key={`mega-live-trade-${liveTradeAlert.id}`}
            trade={liveTradeAlert}
            players={megaPlayers}
            mode="MEGA"
            megaVariant={megaVariant}
            onInspect={() => openTradeModal(null)}
            onDismiss={dismissTradeAlert}
          />
        )}

        {propertyDrawerOpen && (
          <MegaPropertyDrawer
            key="mega-property-drawer"
            game={activeGame}
            players={megaPlayers}
            youPlayerId={youPlayerId}
            settings={room.settings}
            selectedSpaceIndex={selectedSpaceIndex}
            onClose={() => setPropertyDrawerOpen(false)}
            onIntent={sendIntent}
          />
        )}

        {activeGame.phase === 'DEBT_RESOLUTION' && activeGame.debt && (
          <DebtModal
            key="mega-debt-modal"
            debt={activeGame.debt}
            players={megaPlayers}
            youPlayerId={youPlayerId}
            onPayDebt={() => sendIntent('debt:pay')}
            onDeclareBankruptcy={() => sendIntent('debt:declare_bankruptcy')}
            onOpenProperties={() => setPropertyDrawerOpen(true)}
            onOpenTrade={() => openTradeModal(null)}
          />
        )}

        {drawnCardModal && (
          <CardRevealModal
            key="mega-card-modal"
            card={drawnCardModal.card}
            player={megaPlayers.find((p) => p.id === drawnCardModal.playerId)}
            onClose={dismissCardModal}
          />
        )}

        {(gameOverSummary || (activeGame.phase === 'GAME_OVER' && activeGame.winnerId)) && (
          <GameOverModal
            key="mega-gameover-modal"
            summary={
              gameOverSummary ?? {
                winnerId: activeGame.winnerId ?? '',
                standings: megaPlayers.map((p) => ({
                  playerId: p.id,
                  netWorth: computeAnyNetWorth(activeGame, p, 'MEGA', megaVariant),
                  bankrupt: p.bankrupt,
                })),
              }
            }
            players={megaPlayers}
            isHost={isHost}
            onRematch={() => void sendLobbyIntent('game:rematch', {})}
          />
        )}
      </AnimatePresence>

      {lastReaction && (
        <div className="animate-float-pop pointer-events-none fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full border border-slate-700 bg-slate-900/95 px-4 py-2 text-sm font-semibold text-white shadow-xl">
          <span className="mr-1.5 text-lg">{lastReaction.emoji}</span>
          <span>{lastReaction.playerName}</span>
        </div>
      )}
    </div>
  );
}
