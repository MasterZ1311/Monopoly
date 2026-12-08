import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { ArrowLeftRight, Check, Copy, Eye, Home, Maximize2, Minimize2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { REACTION_EMOJIS, type PublicRoomView, type TradeBundle } from '@monopoly/shared';
import { useRoomStore } from '../store/roomStore';
import { MonopolyBoard } from '../components/board/MonopolyBoard';
import { PlayersRail } from '../components/game/PlayersRail';
import { ActivityLogPanel } from '../components/game/ActivityLogPanel';
import { ActivityChatPanel } from '../components/game/ActivityChatPanel';
import { AuctionModal } from '../components/modals/AuctionModal';
import { TradeBuilderModal } from '../components/modals/TradeBuilderModal';
import { LiveTradeBanner } from '../components/modals/LiveTradeBanner';
import { PropertyDrawer } from '../components/modals/PropertyDrawer';
import { DebtModal } from '../components/modals/DebtModal';
import { CardRevealModal } from '../components/modals/CardRevealModal';
import { GameOverModal } from '../components/modals/GameOverModal';
import { ThemePicker } from '../components/ThemePicker';
import { ColorModeToggle } from '../components/ColorModeToggle';

interface GameTableViewProps {
  room: PublicRoomView;
}

export function GameTableView({ room }: GameTableViewProps) {
  const navigate = useNavigate();
  const {
    youPlayerId,
    isSpectator,
    chatMessages,
    lastDiceEvent,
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
  const [mobileTab, setMobileTab] = useState<'players' | 'activity'>('players');
  const [focusBoard, setFocusBoard] = useState(false);

  const game = room.game;
  const youPlayer = room.players.find((p) => p.id === youPlayerId) ?? null;
  const isHost = youPlayer?.isHost ?? false;
  const isMyTurn = Boolean(game && youPlayer && game.currentPlayerId === youPlayer.id);
  const hasBlockingModal = Boolean(
    game?.auction || game?.debt || drawnCardModal || tradeModalOpen || propertyDrawerOpen || gameOverSummary,
  );

  // Keyboard flow shortcuts: F toggles Focus Board, Space rolls, Enter ends turn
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

      if (e.key === 'f' || e.key === 'F') {
        if (!hasBlockingModal) setFocusBoard((v) => !v);
        return;
      }
      if (e.key === 'Escape' && focusBoard && !hasBlockingModal) {
        setFocusBoard(false);
        return;
      }

      if (target?.tagName === 'BUTTON' || hasBlockingModal || !game || !isMyTurn) return;

      if (
        e.key === ' ' &&
        (game.phase === 'PRE_ROLL' || game.phase === 'AWAITING_UTILITY_ROLL')
      ) {
        e.preventDefault();
        void sendIntent('game:roll_dice');
      } else if (e.key === 'Enter' && game.phase === 'TURN_END_READY') {
        e.preventDefault();
        void sendIntent('turn:end');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusBoard, game, hasBlockingModal, isMyTurn, sendIntent]);

  if (!game) return null;

  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/room/${room.code}` : `/room/${room.code}`;
  const pendingTradesCount = game.activeTrades.filter((t) => t.status === 'PENDING').length;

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
      {/* Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/80 px-3 sm:px-5">
        <div className="flex items-center gap-2.5">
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
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
              <Eye className="h-3 w-3" />
              Spectator
            </span>
          )}
          {game.paused && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
              <Pause className="h-3 w-3" />
              Paused
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {!isSpectator && (
            <div className="hidden md:flex items-center gap-1 mr-2 rounded-lg border border-slate-800 bg-slate-900 px-1.5 py-0.5">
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
              onClick={() => void sendLobbyIntent(game.paused ? 'game:resume' : 'game:pause', {})}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              {game.paused ? <Play className="h-3.5 w-3.5 text-emerald-400" /> : <Pause className="h-3.5 w-3.5 text-amber-400" />}
              <span className="hidden sm:inline">{game.paused ? 'Resume' : 'Pause'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs">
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
          <span className="hidden md:inline rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1 text-[11px] text-slate-300">
            Bank: <strong className="text-emerald-400">{game.bankHouses}H</strong> ·{' '}
            <strong className="text-rose-400">{game.bankHotels}Ht</strong>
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
            {muted ? <VolumeX className="h-4 w-4 text-slate-500" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
          </button>
        </div>
      </header>

      {/* Main 3-Column Tabletop */}
      <main
        className={`flex-1 min-h-0 flex flex-col lg:grid gap-3 p-2.5 sm:p-3 ${
          focusBoard ? 'lg:grid-cols-1' : 'lg:grid-cols-[260px_1fr_320px]'
        }`}
      >
        {/* Left: Players Rail (Top) + Live Activity Log (Lower-Left) */}
        {!focusBoard && (
          <aside className="hidden lg:flex lg:flex-col gap-2.5 min-h-0 overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto thin-scrollbar pr-1">
              <PlayersRail
                game={game}
                players={room.players}
                youPlayerId={youPlayerId}
                isHost={isHost}
                onGiftTime={giftTime}
                onOpenTradeWith={(targetId) => openTradeModal(targetId)}
                onKickAfkPlayer={(targetPlayerId, mode) =>
                  void sendLobbyIntent('game:kick_player', { targetPlayerId, mode })
                }
              />
            </div>
            <div className="h-52 xl:h-60 shrink-0 min-h-0">
              <ActivityLogPanel log={game.log} />
            </div>
          </aside>
        )}

        {/* Center: 11x11 Monopoly Board */}
        <section className="flex items-center justify-center min-h-0">
          <MonopolyBoard
            room={room}
            youPlayerId={youPlayerId}
            lastDiceEvent={lastDiceEvent}
            selectedSpaceIndex={selectedSpaceIndex}
            onSelectSpace={(idx) => {
              setSelectedSpace(idx);
              setPropertyDrawerOpen(true);
            }}
            onIntent={sendIntent}
          />
        </section>

        {/* Right: Activity & Chat Sidebar (Desktop) */}
        {!focusBoard && (
          <aside className="hidden lg:block min-h-0">
            <ActivityChatPanel
              game={game}
              players={room.players}
              youPlayerId={youPlayerId}
              chatMessages={chatMessages}
              onSendChat={sendChat}
              onOpenProperties={() => setPropertyDrawerOpen(true)}
              onOpenTrade={() => openTradeModal(null)}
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
              Players ({room.players.length})
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('activity')}
              className={`rounded-lg py-2 text-xs font-bold ${
                mobileTab === 'activity' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Log, Chat & Trade
            </button>
          </div>

          {mobileTab === 'players' ? (
            <div className="space-y-2.5">
              <PlayersRail
                game={game}
                players={room.players}
                youPlayerId={youPlayerId}
                isHost={isHost}
                onGiftTime={giftTime}
                onOpenTradeWith={(targetId) => openTradeModal(targetId)}
                onKickAfkPlayer={(targetPlayerId, mode) =>
                  void sendLobbyIntent('game:kick_player', { targetPlayerId, mode })
                }
              />
              <ActivityLogPanel log={game.log} compact />
            </div>
          ) : (
            <div className="h-96">
              <ActivityChatPanel
                game={game}
                players={room.players}
                youPlayerId={youPlayerId}
                chatMessages={chatMessages}
                onSendChat={sendChat}
                onOpenProperties={() => setPropertyDrawerOpen(true)}
                onOpenTrade={() => openTradeModal(null)}
              />
            </div>
          )}
        </section>
      </main>

      {/* Modals & Overlays */}
      <AnimatePresence>
        {game.phase === 'AUCTION' && game.auction && (
          <AuctionModal
            key="auction-modal"
            auction={game.auction}
            players={room.players}
            youPlayerId={youPlayerId}
            settings={room.settings}
            onBid={(amount) => sendIntent('auction:bid', { amount })}
            onPass={() => sendIntent('auction:pass')}
          />
        )}

        {tradeModalOpen && (
          <TradeBuilderModal
            key="trade-modal"
            game={game}
            players={room.players}
            youPlayerId={youPlayerId}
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
            key={`live-trade-${liveTradeAlert.id}`}
            trade={liveTradeAlert}
            players={room.players}
            onInspect={() => openTradeModal(null)}
            onDismiss={dismissTradeAlert}
          />
        )}

        {propertyDrawerOpen && (
          <PropertyDrawer
            key="property-drawer"
            game={game}
            players={room.players}
            youPlayerId={youPlayerId}
            settings={room.settings}
            selectedSpaceIndex={selectedSpaceIndex}
            onClose={() => setPropertyDrawerOpen(false)}
            onIntent={sendIntent}
          />
        )}

        {game.phase === 'DEBT_RESOLUTION' && game.debt && (
          <DebtModal
            key="debt-modal"
            debt={game.debt}
            players={room.players}
            youPlayerId={youPlayerId}
            onPayDebt={() => sendIntent('debt:pay')}
            onDeclareBankruptcy={() => sendIntent('debt:declare_bankruptcy')}
            onOpenProperties={() => setPropertyDrawerOpen(true)}
            onOpenTrade={() => openTradeModal(null)}
          />
        )}

        {drawnCardModal && (
          <CardRevealModal
            key="card-modal"
            card={drawnCardModal.card}
            player={room.players.find((p) => p.id === drawnCardModal.playerId)}
            onClose={dismissCardModal}
          />
        )}
      </AnimatePresence>

      {lastReaction && (
        <div className="animate-float-pop pointer-events-none fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full border border-slate-700 bg-slate-900/95 px-4 py-2 text-sm font-semibold text-white shadow-xl">
          <span className="mr-1.5 text-lg">{lastReaction.emoji}</span>
          <span>{lastReaction.playerName}</span>
        </div>
      )}

      {(gameOverSummary || (game.phase === 'GAME_OVER' && game.winnerId)) && (
        <GameOverModal
          summary={
            gameOverSummary ?? {
              winnerId: game.winnerId ?? '',
              standings: room.players.map((p) => ({
                playerId: p.id,
                netWorth: p.cash,
                bankrupt: p.bankrupt,
              })),
            }
          }
          players={room.players}
          isHost={isHost}
          onRematch={() => void sendLobbyIntent('game:rematch', {})}
        />
      )}
    </div>
  );
}
