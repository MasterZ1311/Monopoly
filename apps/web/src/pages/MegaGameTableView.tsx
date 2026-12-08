import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import {
  Check,
  Copy,
  Dices,
  Eye,
  Flame,
  GitBranch,
  Home,
  Maximize2,
  Minimize2,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getMegaSpace, type PublicRoomView } from '@monopoly/shared';
import { useRoomStore } from '../store/roomStore';
import { asMegaGame, asMegaPlayer } from '../utils/megaTypes';
import { formatMoney, TOKEN_META } from '../utils/tokens';
import { ThemePicker } from '../components/ThemePicker';
import {
  MegaBoard3DScene,
  type MegaCameraPreset,
} from '../components/board/mega/MegaBoard3DScene';
import { MegaPlayersRail } from '../components/game/MegaPlayersRail';
import { MegaRightSidebar } from '../components/game/MegaRightSidebar';
import { AuctionModal } from '../components/modals/AuctionModal';
import { DebtModal } from '../components/modals/DebtModal';
import { CardRevealModal } from '../components/modals/CardRevealModal';
import { GameOverModal } from '../components/modals/GameOverModal';

interface MegaGameTableViewProps {
  room: PublicRoomView;
}

export function MegaGameTableView({ room }: MegaGameTableViewProps) {
  const {
    youPlayerId,
    isSpectator,
    chatMessages,
    drawnCardModal,
    gameOverSummary,
    muted,
    selectedSpaceIndex,
    toggleMute,
    showToast,
    setSelectedSpace,
    dismissCardModal,
    sendIntent,
    sendChat,
  } = useRoomStore();

  const [copied, setCopied] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<MegaCameraPreset>('ISOMETRIC');
  const [focusBoard, setFocusBoard] = useState(false);

  const megaGame = asMegaGame(room.game);
  const megaPlayers = room.players.map(asMegaPlayer);
  const currentPlayer = megaGame
    ? megaPlayers.find((p) => p.id === megaGame.currentPlayerId)
    : undefined;
  const you = megaPlayers.find((p) => p.id === youPlayerId) ?? null;
  const isMyTurn = Boolean(megaGame && you && megaGame.currentPlayerId === you.id);
  const hasBlockingModal = Boolean(
    megaGame?.auction || megaGame?.debt || drawnCardModal || gameOverSummary,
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

      if (target?.tagName === 'BUTTON' || hasBlockingModal || !megaGame || !isMyTurn) return;

      if (
        e.key === ' ' &&
        (megaGame.phase === 'PRE_ROLL' || megaGame.phase === 'AWAITING_UTILITY_ROLL')
      ) {
        e.preventDefault();
        void sendIntent('game:roll_dice');
      } else if (e.key === 'Enter' && megaGame.phase === 'TURN_END_READY') {
        e.preventDefault();
        void sendIntent('turn:end');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusBoard, hasBlockingModal, isMyTurn, megaGame, sendIntent]);

  if (!megaGame) return null;

  const landedSpace = currentPlayer ? getMegaSpace(currentPlayer.position) : null;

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

  return (
    <div
      className="min-h-dvh lg:h-dvh lg:overflow-hidden text-slate-100 flex flex-col transition-colors duration-300"
      style={{ backgroundColor: 'var(--ui-bg)' }}
    >
      {/* Top Status Strip */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/90 px-3 sm:px-4 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            to="/"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Home"
          >
            <Home className="h-4 w-4" />
          </Link>
          <span className="font-mono text-sm font-extrabold tracking-widest text-amber-400">
            {room.code}
          </span>
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
            MEGA · R{megaGame.roundNumber}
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
        </div>

        {/* Active Market Event Banner */}
        {megaGame.activeMarketEvent && (
          <div className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-orange-500/40 bg-orange-500/15 px-3 py-1 text-[11px] font-bold text-orange-200">
            <Flame className="h-3.5 w-3.5 text-orange-400" />
            {megaGame.activeMarketEvent.event.name} · until R{megaGame.activeMarketEvent.expiresAtRound}
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* Camera Presets */}
          <div className="hidden md:flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[10px] font-semibold">
            {(
              [
                ['ISOMETRIC', 'Iso'],
                ['TOP_DOWN', 'Top'],
                ['PENTAGON', 'VIP'],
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

          <span className="hidden sm:inline rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[10px] text-slate-300">
            Vault: <strong className="text-amber-300">{formatMoney(megaGame.megaVaultPot)}</strong>
          </span>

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
          focusBoard ? 'lg:grid-cols-1' : 'lg:grid-cols-[220px_1fr_290px]'
        }`}
      >
        {/* Left: Compact 12P Players Rail */}
        {!focusBoard && (
          <aside className="hidden lg:block overflow-y-auto thin-scrollbar pr-1">
            <MegaPlayersRail
              game={megaGame}
              players={megaPlayers}
              youPlayerId={youPlayerId}
            />
          </aside>
        )}

        {/* Center: 3D Heptagon + Pentagon Board + Bottom-Center HUD */}
        <section className="relative flex-1 min-h-[380px]">
          <MegaBoard3DScene
            game={megaGame}
            players={megaPlayers}
            selectedSpaceIndex={selectedSpaceIndex}
            cameraPreset={cameraPreset}
            onChangeCameraPreset={setCameraPreset}
            isTriplesTeleport={isMyTurn && megaGame.phase === 'AWAITING_TRIPLES_TELEPORT'}
            onSelectSpace={(idx) => setSelectedSpace(idx)}
            onTeleportToSpace={(idx) => {
              void sendIntent('mega:teleport_triples', { targetSpaceIndex: idx });
            }}
          />

          {/* Bottom-Center Contextual Action Hub */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(94%,460px)]">
            <div className="pointer-events-auto rounded-2xl border border-slate-700/80 bg-slate-950/90 p-3 shadow-2xl backdrop-blur space-y-2 text-center">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                <span className="truncate">
                  {currentPlayer ? `${TOKEN_META[currentPlayer.token].emoji} ${currentPlayer.name}` : 'Player'}
                  {isMyTurn ? ' (Your Turn)' : ''}
                  {landedSpace ? ` · ${landedSpace.name}` : ''}
                </span>
                {megaGame.lastRoll && (
                  <span className="shrink-0 font-mono font-bold text-amber-300">
                    🎲 {megaGame.lastRoll.d1}+{megaGame.lastRoll.d2} [{megaGame.lastRoll.megaDie}]
                  </span>
                )}
              </div>

              {megaGame.phase === 'PRE_ROLL' && (
                isMyTurn ? (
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
                ) : (
                  <p className="text-xs text-slate-400">Waiting for {currentPlayer?.name} to roll...</p>
                )
              )}

              {megaGame.phase === 'AWAITING_RING_BRIDGE_CHOICE' && (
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

              {megaGame.phase === 'AWAITING_TRIPLES_TELEPORT' && (
                <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/50 px-3 py-2 text-xs font-bold text-emerald-300">
                  <Sparkles className="inline h-3.5 w-3.5 mr-1" />
                  {isMyTurn
                    ? 'TRIPLES! Click ANY of the 81 spaces on the 3D board to teleport!'
                    : `${currentPlayer?.name} rolled Triples and is choosing a teleport destination...`}
                </div>
              )}

              {megaGame.phase === 'AWAITING_BUY_DECISION' && landedSpace && (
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

              {megaGame.phase === 'AWAITING_UTILITY_ROLL' && isMyTurn && (
                <button
                  type="button"
                  data-testid="roll-dice-btn"
                  onClick={() => void sendIntent('game:roll_dice')}
                  className="w-full rounded-xl bg-amber-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
                >
                  Roll for Utility Rent
                </button>
              )}

              {megaGame.phase === 'TURN_END_READY' && (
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
              game={megaGame}
              players={megaPlayers}
              youPlayerId={youPlayerId}
              selectedSpaceIndex={selectedSpaceIndex}
              chatMessages={chatMessages}
              onIntent={sendIntent}
              onSendChat={sendChat}
            />
          </aside>
        )}
      </main>

      {/* Shared Modals */}
      <AnimatePresence>
        {megaGame.phase === 'AUCTION' && megaGame.auction && (
          <AuctionModal
            key="mega-auction-modal"
            auction={megaGame.auction}
            players={megaPlayers}
            youPlayerId={youPlayerId}
            settings={room.settings}
            onBid={(amount) => sendIntent('auction:bid', { amount })}
            onPass={() => sendIntent('auction:pass')}
          />
        )}

        {megaGame.phase === 'DEBT_RESOLUTION' && megaGame.debt && (
          <DebtModal
            key="mega-debt-modal"
            debt={megaGame.debt}
            players={megaPlayers}
            youPlayerId={youPlayerId}
            onPayDebt={() => sendIntent('debt:pay')}
            onDeclareBankruptcy={() => sendIntent('debt:declare_bankruptcy')}
            onOpenProperties={() => {}}
            onOpenTrade={() => {}}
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

        {(gameOverSummary || (megaGame.phase === 'GAME_OVER' && megaGame.winnerId)) && (
          <GameOverModal
            key="mega-gameover-modal"
            summary={
              gameOverSummary ?? {
                winnerId: megaGame.winnerId ?? '',
                standings: megaPlayers.map((p) => ({
                  playerId: p.id,
                  netWorth: p.cash,
                  bankrupt: p.bankrupt,
                })),
              }
            }
            players={megaPlayers}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
