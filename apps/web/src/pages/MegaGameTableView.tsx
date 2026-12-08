import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import {
  Check,
  Copy,
  Dices,
  Eye,
  Flame,
  Gavel,
  Gift,
  GitBranch,
  Home,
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
} from '../utils/megaTypes';
import { formatMoney, TOKEN_META } from '../utils/tokens';
import { ThemePicker } from '../components/ThemePicker';
import { ColorModeToggle } from '../components/ColorModeToggle';
import {
  MegaBoard3DScene,
  type MegaCameraPreset,
} from '../components/board/mega/MegaBoard3DScene';
import { MegaPlayersRail } from '../components/game/MegaPlayersRail';
import { MegaRightSidebar } from '../components/game/MegaRightSidebar';
import { AuctionModal } from '../components/modals/AuctionModal';
import { TradeBuilderModal } from '../components/modals/TradeBuilderModal';
import { DebtModal } from '../components/modals/DebtModal';
import { CardRevealModal } from '../components/modals/CardRevealModal';
import { GameOverModal } from '../components/modals/GameOverModal';

interface MegaGameTableViewProps {
  room: PublicRoomView;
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
    tradeModalOpen,
    tradeTargetPlayerId,
    toggleMute,
    showToast,
    setSelectedSpace,
    openTradeModal,
    closeTradeModal,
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

  const ultGame = asUltimateGame(room.game);
  const polyGame = asMegaGame(room.game);
  const activeGame = ultGame ?? polyGame;
  const isUltimate = Boolean(ultGame);
  const megaVariant = isUltimate ? 'ULTIMATE_120' : 'POLYGON_81';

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
    activeGame?.auction || activeGame?.debt || drawnCardModal || tradeModalOpen || gameOverSummary,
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

  const potValue = ultGame ? ultGame.freeParkingPot : polyGame!.megaVaultPot;
  const isPaused = Boolean(activeGame.paused);

  return (
    <div
      className="min-h-dvh lg:h-dvh lg:overflow-hidden text-slate-100 flex flex-col transition-colors duration-300"
      style={{ backgroundColor: 'var(--ui-bg)' }}
    >
      {/* Top Status Strip */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/90 px-3 sm:px-4 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => void leaveRoom().then(() => navigate('/'))}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Leave Room"
          >
            <Home className="h-4 w-4" />
          </button>
          <span className="font-mono text-sm font-extrabold tracking-widest text-amber-400">
            {room.code}
          </span>
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
            {isUltimate ? `ULTIMATE · R${activeGame.roundNumber}` : `MEGA · R${activeGame.roundNumber}`}
          </span>
          <button
            type="button"
            data-testid="copy-invite-btn"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Invite'}</span>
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

        {/* Active Market Event or Emoji Reactions + Pause */}
        <div className="flex items-center gap-1.5">
          {polyGame?.activeMarketEvent && (
            <div className="hidden 2xl:inline-flex items-center gap-1.5 rounded-full border border-orange-500/40 bg-orange-500/15 px-3 py-1 text-[11px] font-bold text-orange-200">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              {polyGame.activeMarketEvent.event.name} · R{polyGame.activeMarketEvent.expiresAtRound}
            </div>
          )}

          {!isSpectator && (
            <div className="hidden xl:flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-1.5 py-0.5">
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
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              {isPaused ? <Play className="h-3.5 w-3.5 text-emerald-400" /> : <Pause className="h-3.5 w-3.5 text-amber-400" />}
              <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Camera Presets */}
          <div className="hidden md:flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[10px] font-semibold">
            {(
              [
                ['ISOMETRIC', 'Iso'],
                ['TOP_DOWN', 'Top'],
                ['PENTAGON', isUltimate ? 'Inner' : 'VIP'],
                ['FOLLOW', 'Follow'],
              ] as Array<[MegaCameraPreset, string]>
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCameraPreset(preset)}
                className={`rounded px-2 py-1 ${
                  cameraPreset === preset ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <span className="hidden xl:inline rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[10px] text-slate-300">
            Bank: <strong className="text-emerald-400">{activeGame.bankHouses}H</strong> ·{' '}
            <strong className="text-rose-400">{activeGame.bankHotels}Ht</strong> ·{' '}
            <strong className="text-sky-400">{activeGame.bankSkyscrapers}Sky</strong> ·{' '}
            <strong className="text-amber-300">{activeGame.bankDepots}D</strong>
          </span>

          <span className="hidden sm:inline rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[10px] text-slate-300">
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
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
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
            {muted ? <VolumeX className="h-4 w-4 text-slate-500" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
          </button>
        </div>
      </header>

      {/* Main 3-Column Layout */}
      <main
        className={`flex-1 min-h-0 flex flex-col lg:grid gap-2.5 p-2 ${
          focusBoard ? 'lg:grid-cols-1' : 'lg:grid-cols-[235px_1fr_300px]'
        }`}
      >
        {/* Left: 12P Players Rail */}
        {!focusBoard && (
          <aside className="hidden lg:block overflow-y-auto thin-scrollbar pr-1">
            <MegaPlayersRail
              game={activeGame}
              players={megaPlayers}
              youPlayerId={youPlayerId}
              isHost={isHost}
              onGiftTime={giftTime}
              onOpenTradeWith={(targetId) => openTradeModal(targetId)}
              onKickAfkPlayer={(targetPlayerId, mode) =>
                void sendLobbyIntent('game:kick_player', { targetPlayerId, mode })
              }
            />
          </aside>
        )}

        {/* Center: 3D Board + Bottom-Center HUD */}
        <section className="relative flex-1 min-h-[380px]">
          <MegaBoard3DScene
            game={activeGame}
            players={megaPlayers}
            selectedSpaceIndex={selectedSpaceIndex}
            cameraPreset={cameraPreset}
            onChangeCameraPreset={setCameraPreset}
            isTriplesTeleport={isBoardTargetPick}
            onSelectSpace={(idx) => setSelectedSpace(idx)}
            onTeleportToSpace={handleBoardTargetClick}
          />

          {/* Bottom-Center Contextual Action Hub */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(94%,480px)]">
            <div className="pointer-events-auto rounded-2xl border border-slate-700/80 bg-slate-950/90 p-3 shadow-2xl backdrop-blur space-y-2 text-center">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                <span className="truncate">
                  {currentPlayer ? `${TOKEN_META[currentPlayer.token].emoji} ${currentPlayer.name}` : 'Player'}
                  {isMyTurn ? ' (Your Turn)' : ''}
                  {landedSpace ? ` · ${landedSpace.name}` : ''}
                </span>
                {activeGame.lastRoll && (
                  <span className="shrink-0 font-mono font-bold text-amber-300">
                    🎲 {activeGame.lastRoll.d1}+{activeGame.lastRoll.d2} [{activeGame.lastRoll.megaDie}]
                  </span>
                )}
              </div>

              {activeGame.phase === 'PRE_ROLL' && (
                isMyTurn ? (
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
                      className="btn-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
                    >
                      <Dices className="h-4 w-4" />
                      Roll 3 Dice
                      <span className="hidden sm:inline text-[10px] font-bold opacity-70">[Space]</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">Waiting for {currentPlayer?.name} to roll...</p>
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
                        className="rounded-xl bg-sky-500 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                      >
                        Cross Bridge
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendIntent('mega:choose_ring_bridge', { cross: false })}
                        className="rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                      >
                        Stay on Ring
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-sky-300">{currentPlayer?.name} is deciding whether to cross a Transit Bridge...</p>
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
                          onClick={() => void sendIntent('ultimate:choose_track_switch', { targetTrack })}
                          className="rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                        >
                          Switch to {targetTrack}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => void sendIntent('ultimate:choose_track_switch', { targetTrack: null })}
                        className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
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
                    : `${currentPlayer?.name} rolled Triples and is choosing a teleport destination...`}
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
                        onClick={() => void sendIntent('ultimate:choose_birthday_gift', { choice: 'CASH' })}
                        className="rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                      >
                        Collect +$100
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendIntent('ultimate:choose_birthday_gift', { choice: 'BUS_TICKET' })}
                        className="rounded-xl bg-sky-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
                      >
                        Take +1 Bus Ticket
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-pink-300">{currentPlayer?.name} is opening a Birthday Gift...</p>
                )
              )}

              {isUltimate && activeGame.phase === 'AWAITING_INCOME_TAX_CHOICE' && (
                isMyTurn ? (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-rose-300">Income Tax Choice</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void sendIntent('game:choose_income_tax', { option: 'FLAT_200' })}
                        className="rounded-xl bg-rose-500 py-2 text-xs font-extrabold text-white hover:bg-rose-400"
                      >
                        Pay $200 Flat
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendIntent('game:choose_income_tax', { option: 'PERCENT_10' })}
                        className="rounded-xl border border-rose-500/50 bg-rose-500/20 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                      >
                        Pay 10% Worth
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-rose-300">{currentPlayer?.name} is choosing Income Tax option...</p>
                )
              )}

              {activeGame.phase === 'AWAITING_BUY_DECISION' && landedSpace && (
                isMyTurn ? (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-white">
                      {landedSpace.name} — {'price' in landedSpace ? formatMoney(landedSpace.price) : ''}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="buy-property-btn"
                        disabled={!you || !('price' in landedSpace) || you.cash < landedSpace.price}
                        onClick={() => void sendIntent('game:buy_property')}
                        className="rounded-xl bg-emerald-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                      >
                        Buy
                      </button>
                      <button
                        type="button"
                        data-testid="decline-property-btn"
                        onClick={() => void sendIntent('game:decline_property')}
                        className="rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                      >
                        Auction / Decline
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">{currentPlayer?.name} is deciding on {landedSpace.name}...</p>
                )
              )}

              {activeGame.phase === 'AWAITING_UTILITY_ROLL' && isMyTurn && (
                <button
                  type="button"
                  data-testid="roll-dice-btn"
                  onClick={() => void sendIntent('game:roll_dice')}
                  className="w-full rounded-xl bg-amber-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
                >
                  Roll for Utility Rent
                </button>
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
                    <span className="hidden sm:inline text-[10px] font-bold opacity-70">[Enter]</span>
                  </button>
                ) : (
                  <p className="text-xs text-slate-400">{currentPlayer?.name} is finishing their turn...</p>
                )
              )}
            </div>
          </div>
        </section>

        {/* Right: 4-Tab Mega Sidebar */}
        {!focusBoard && (
          <aside className="min-h-[340px] lg:min-h-0">
            <MegaRightSidebar
              game={activeGame}
              players={megaPlayers}
              youPlayerId={youPlayerId}
              selectedSpaceIndex={selectedSpaceIndex}
              chatMessages={chatMessages}
              chatEnabled={room.settings.chatEnabled}
              onIntent={sendIntent}
              onSendChat={sendChat}
              onOpenTrade={() => openTradeModal(null)}
            />
          </aside>
        )}
      </main>

      {/* Shared Modals */}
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

        {tradeModalOpen && youPlayerId && (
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

        {activeGame.phase === 'DEBT_RESOLUTION' && activeGame.debt && (
          <DebtModal
            key="mega-debt-modal"
            debt={activeGame.debt}
            players={megaPlayers}
            youPlayerId={youPlayerId}
            onPayDebt={() => sendIntent('debt:pay')}
            onDeclareBankruptcy={() => sendIntent('debt:declare_bankruptcy')}
            onOpenProperties={() => {}}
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
