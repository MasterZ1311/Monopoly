import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Clock,
  Gift,
  Handshake,
  Lock,
  RotateCcw,
  Skull,
  Ticket,
  WifiOff,
} from 'lucide-react';
import type { MegaPlayerState, UltimatePlayerState } from '@monopoly/shared';
import { formatMoney, TOKEN_META } from '../../utils/tokens';
import {
  TEAM_BADGE_COLORS,
  computeAnyNetWorth,
  getAnySpaceInfo,
  type PublicMegaGameView,
  type PublicUltimateGameView,
} from '../../utils/megaTypes';

function AnimatedMoney({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === value) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const duration = 300;

    const tick = (nowTs: number) => {
      const t = Math.min(1, (nowTs - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + (value - startVal) * eased);
      setDisplay(next);
      fromRef.current = next;
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value]);

  return <span className="tabular-nums">{formatMoney(display)}</span>;
}

interface MegaPlayersRailProps {
  game: PublicMegaGameView | PublicUltimateGameView;
  players: Array<MegaPlayerState | UltimatePlayerState>;
  youPlayerId: string | null;
  isHost?: boolean;
  onGiftTime?: (targetPlayerId: string) => Promise<boolean>;
  onOpenTradeWith?: (targetPlayerId: string) => void;
  onKickAfkPlayer?: (targetPlayerId: string, mode: 'CONVERT_TO_BOT' | 'BANKRUPT') => void;
}

export function MegaPlayersRail({
  game,
  players,
  youPlayerId,
  isHost,
  onGiftTime,
  onOpenTradeWith,
  onKickAfkPlayer,
}: MegaPlayersRailProps) {
  const [now, setNow] = useState(() => Date.now());
  const isUltimate = 'variant' in game && game.variant === 'ULTIMATE_120';
  const megaVariant = isUltimate ? 'ULTIMATE_120' : 'POLYGON_81';
  const isCompact = players.length > 6;

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className={isCompact ? 'grid grid-cols-1 gap-1.5' : 'space-y-2'}>
      {players.map((player) => {
        const isCurrent = game.currentPlayerId === player.id;
        const isYou = player.id === youPlayerId;
        const meta = TOKEN_META[player.token];
        const teamMeta = player.teamId ? TEAM_BADGE_COLORS[player.teamId] : null;
        const ownedProps = Object.values(game.properties).filter((p) => p.ownerId === player.id);

        const turnRemainingSec =
          isCurrent && game.turnDeadlineAt
            ? Math.max(0, Math.ceil((game.turnDeadlineAt - now) / 1000))
            : null;
        const giftedList = game.giftedTimeThisTurnBy ?? [];
        const canGift =
          Boolean(onGiftTime) &&
          isCurrent &&
          !isYou &&
          Boolean(youPlayerId) &&
          !player.bankrupt &&
          !giftedList.includes(youPlayerId ?? '');

        const netWorth = computeAnyNetWorth(game, player, 'MEGA', megaVariant);
        const ultPlayer = isUltimate ? (player as UltimatePlayerState) : null;

        return (
          <div
            key={player.id}
            className={`rounded-xl border transition ${isCompact ? 'px-2.5 py-2' : 'p-2.5'} ${
              player.bankrupt
                ? 'border-slate-800/60 bg-slate-950/40 opacity-50'
                : isCurrent
                  ? 'border-amber-400/80 bg-amber-500/15 shadow-md'
                  : 'border-slate-800 bg-slate-900/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`flex shrink-0 items-center justify-center rounded-lg border ${
                    isCompact ? 'h-7 w-7 text-sm' : 'h-8 w-8 text-base'
                  }`}
                  style={{ backgroundColor: `${player.colorHex}25`, borderColor: player.colorHex }}
                >
                  {meta.emoji}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="truncate text-xs font-bold text-white">{player.name}</span>
                    {isYou && (
                      <span className="rounded bg-emerald-500/20 px-1 text-[9px] font-bold text-emerald-300">
                        YOU
                      </span>
                    )}
                    {teamMeta && (
                      <span
                        className="rounded px-1 text-[9px] font-extrabold"
                        style={{ backgroundColor: teamMeta.bg, color: teamMeta.text }}
                      >
                        {player.teamId}
                      </span>
                    )}
                    {player.isBot && <Bot className="h-3 w-3 text-sky-400" />}
                    {!player.connected && !player.isBot && (
                      <WifiOff className="h-3 w-3 text-rose-400" />
                    )}
                    {player.inJail && <Lock className="h-3 w-3 text-amber-400" />}
                    {player.bankrupt && <Skull className="h-3 w-3 text-rose-500" />}
                    {ultPlayer?.moveDirection === -1 && (
                      <span title="Moving Reverse Direction" className="text-amber-300">
                        <RotateCcw className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Net Worth: {formatMoney(netWorth)}
                    {!isCompact && ` · #${player.position}`}
                    {player.busTickets > 0 && ` · 🎫 ${player.busTickets}`}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-xs font-extrabold text-emerald-400">
                  <AnimatedMoney value={player.cash} />
                </div>
                {isCurrent && turnRemainingSec !== null && (
                  <div className="inline-flex items-center gap-0.5 text-[10px] font-mono text-amber-300">
                    <Clock className="h-2.5 w-2.5" />
                    {turnRemainingSec}s
                  </div>
                )}
                {isCompact && player.busTickets > 0 && turnRemainingSec === null && (
                  <div className="inline-flex items-center gap-0.5 text-[9px] text-sky-300">
                    <Ticket className="h-2.5 w-2.5" />
                    {player.busTickets}
                  </div>
                )}
              </div>
            </div>

            {ultPlayer?.rollThreeCard && (
              <div className="mt-1 inline-flex items-center gap-1 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold text-indigo-200">
                🎲 Roll 3: {ultPlayer.rollThreeCard.numbers.join('-')}
              </div>
            )}

            {/* Mini-deed color dots */}
            {ownedProps.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {ownedProps.map((prop) => {
                  const sp = getAnySpaceInfo('MEGA', megaVariant, prop.spaceIndex);
                  return (
                    <span
                      key={prop.spaceIndex}
                      title={sp.name}
                      className={`h-2 w-2 rounded-xs border border-white/25 ${
                        prop.mortgaged ? 'opacity-40' : ''
                      }`}
                      style={{ backgroundColor: sp.badgeHex ?? '#94A3B8' }}
                    />
                  );
                })}
              </div>
            )}

            {/* Quick actions: Gift +60s or Trade */}
            {!player.bankrupt && (canGift || (!isYou && youPlayerId && onOpenTradeWith)) && (
              <div className="mt-1.5 flex items-center gap-1.5">
                {canGift && onGiftTime && (
                  <button
                    type="button"
                    onClick={() => void onGiftTime(player.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300 hover:bg-amber-500/25"
                  >
                    <Gift className="h-3 w-3" />
                    +60s
                  </button>
                )}
                {!isYou && youPlayerId && onOpenTradeWith && (
                  <button
                    type="button"
                    onClick={() => onOpenTradeWith(player.id)}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300 hover:bg-slate-700"
                  >
                    <Handshake className="h-3 w-3" />
                    Trade
                  </button>
                )}
              </div>
            )}

            {isHost &&
              !isYou &&
              !player.bankrupt &&
              !player.isBot &&
              (!player.connected || player.consecutiveTimeouts >= 2) &&
              onKickAfkPlayer && (
                <div className="mt-1.5 flex items-center gap-1.5 border-t border-slate-800/80 pt-1.5">
                  <button
                    type="button"
                    onClick={() => onKickAfkPlayer(player.id, 'CONVERT_TO_BOT')}
                    className="flex-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300 hover:bg-sky-500/25"
                  >
                    To Bot
                  </button>
                  <button
                    type="button"
                    onClick={() => onKickAfkPlayer(player.id, 'BANKRUPT')}
                    className="flex-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25"
                  >
                    Kick AFK
                  </button>
                </div>
              )}
          </div>
        );
      })}
    </div>
  );
}
