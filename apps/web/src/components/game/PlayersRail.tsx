import { useEffect, useRef, useState } from 'react';
import { Bot, Clock, Gift, Handshake, Lock, Skull, WifiOff } from 'lucide-react';
import { getSpace, type Player, type PublicGameView } from '@monopoly/shared';
import { COLOR_GROUP_STYLE, formatMoney, TOKEN_META } from '../../utils/tokens';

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

interface PlayersRailProps {
  game: PublicGameView;
  players: Player[];
  youPlayerId: string | null;
  isHost?: boolean;
  onGiftTime: (targetPlayerId: string) => Promise<boolean>;
  onOpenTradeWith: (targetPlayerId: string) => void;
  onKickAfkPlayer?: (targetPlayerId: string, mode: 'CONVERT_TO_BOT' | 'BANKRUPT') => void;
}

export function PlayersRail({
  game,
  players,
  youPlayerId,
  isHost,
  onGiftTime,
  onOpenTradeWith,
  onKickAfkPlayer,
}: PlayersRailProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  const computeNetWorth = (player: Player) => {
    if (player.bankrupt) return 0;
    let total = player.cash;
    for (const prop of Object.values(game.properties)) {
      if (prop.ownerId !== player.id) continue;
      const sp = getSpace(prop.spaceIndex);
      if (sp.type === 'PROPERTY') {
        total += sp.price + prop.houses * sp.houseCost;
      } else if (sp.type === 'RAILROAD' || sp.type === 'UTILITY') {
        total += sp.price;
      }
    }
    return total;
  };

  return (
    <div className="space-y-2.5">
      {players.map((player) => {
        const isCurrent = game.currentPlayerId === player.id;
        const isYou = player.id === youPlayerId;
        const meta = TOKEN_META[player.token];
        const ownedProps = Object.values(game.properties).filter((p) => p.ownerId === player.id);

        const turnRemainingSec =
          isCurrent && game.turnDeadlineAt
            ? Math.max(0, Math.ceil((game.turnDeadlineAt - now) / 1000))
            : null;
        const canGift =
          isCurrent &&
          !isYou &&
          Boolean(youPlayerId) &&
          !player.bankrupt &&
          !game.giftedTimeThisTurnBy.includes(youPlayerId ?? '');

        return (
          <div
            key={player.id}
            className={`rounded-2xl border p-3 transition ${
              player.bankrupt
                ? 'border-slate-800/60 bg-slate-950/40 opacity-55'
                : isCurrent
                  ? 'border-emerald-400/70 bg-emerald-500/10 shadow-lg shadow-emerald-500/10'
                  : 'border-slate-800 bg-slate-900/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-base"
                  style={{ backgroundColor: `${player.colorHex}25`, borderColor: player.colorHex }}
                >
                  {meta.emoji}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="truncate text-xs font-bold text-white">{player.name}</span>
                    {isYou && (
                      <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-bold text-emerald-300">
                        YOU
                      </span>
                    )}
                    {player.isBot && <Bot className="h-3 w-3 text-sky-400" />}
                    {!player.connected && !player.isBot && (
                      <WifiOff className="h-3 w-3 text-rose-400" />
                    )}
                    {player.inJail && (
                      <Lock className="h-3 w-3 text-amber-400" />
                    )}
                    {player.bankrupt && (
                      <Skull className="h-3 w-3 text-rose-500" />
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Net Worth: {formatMoney(computeNetWorth(player))}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-sm font-extrabold text-emerald-400">
                  <AnimatedMoney value={player.cash} />
                </div>
                {isCurrent && turnRemainingSec !== null && (
                  <div className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-300">
                    <Clock className="h-3 w-3" />
                    {turnRemainingSec}s
                  </div>
                )}
              </div>
            </div>

            {/* Mini-deed color dots */}
            {ownedProps.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {ownedProps.map((prop) => {
                  const sp = getSpace(prop.spaceIndex);
                  const bg =
                    sp.type === 'PROPERTY'
                      ? COLOR_GROUP_STYLE[sp.colorGroup].hex
                      : sp.type === 'RAILROAD'
                        ? '#1E293B'
                        : '#94A3B8';
                  return (
                    <span
                      key={prop.spaceIndex}
                      title={sp.name}
                      className={`h-2.5 w-2.5 rounded-xs border border-white/25 ${
                        prop.mortgaged ? 'opacity-40' : ''
                      }`}
                      style={{ backgroundColor: bg }}
                    />
                  );
                })}
              </div>
            )}

            {/* Quick actions: Gift +60s or Trade */}
            {!player.bankrupt && (canGift || (!isYou && youPlayerId)) && (
              <div className="mt-2 flex items-center gap-1.5">
                {canGift && (
                  <button
                    type="button"
                    onClick={() => void onGiftTime(player.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-500/25"
                  >
                    <Gift className="h-3 w-3" />
                    +60s Gift
                  </button>
                )}
                {!isYou && youPlayerId && (
                  <button
                    type="button"
                    onClick={() => onOpenTradeWith(player.id)}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-700"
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
                <div className="mt-2 flex items-center gap-1.5 border-t border-slate-800/80 pt-2">
                  <button
                    type="button"
                    onClick={() => onKickAfkPlayer(player.id, 'CONVERT_TO_BOT')}
                    className="flex-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[10px] font-bold text-sky-300 hover:bg-sky-500/25"
                  >
                    To Bot
                  </button>
                  <button
                    type="button"
                    onClick={() => onKickAfkPlayer(player.id, 'BANKRUPT')}
                    className="flex-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25"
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
