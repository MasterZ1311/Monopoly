import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Clock,
  Gift,
  Handshake,
  Lock,
  RotateCcw,
  Skull,
  Sparkles,
  Ticket,
  TrainFront,
  WifiOff,
} from 'lucide-react';
import type { MegaPlayerState, SpaceIndex, UltimatePlayerState } from '@monopoly/shared';
import { formatMoney, TOKEN_META } from '../../utils/tokens';
import { TokenGlyph } from '../TokenIconBadge';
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

  return <span className="tabular-nums">{formatMoney(display, '₹')}</span>;
}

interface MegaPlayersRailProps {
  game: PublicMegaGameView | PublicUltimateGameView;
  players: Array<MegaPlayerState | UltimatePlayerState>;
  youPlayerId: string | null;
  isHost?: boolean;
  onGiftTime?: (targetPlayerId: string) => Promise<boolean>;
  onOpenTradeWith?: (targetPlayerId: string) => void;
  onInspectSpace?: (spaceIndex: SpaceIndex) => void;
  onKickAfkPlayer?: (targetPlayerId: string, mode: 'CONVERT_TO_BOT' | 'BANKRUPT') => void;
}

export function MegaPlayersRail({
  game,
  players,
  youPlayerId,
  isHost,
  onGiftTime,
  onOpenTradeWith,
  onInspectSpace,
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

  const netWorthByPlayerId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of players) {
      map[p.id] = computeAnyNetWorth(game, p, 'MEGA', megaVariant);
    }
    return map;
  }, [game, players, megaVariant]);

  const teamStandings = useMemo(() => {
    const groups = new Map<string, { teamId: string; netWorth: number; alive: number; hasCurrent: boolean }>();
    for (const p of players) {
      if (!p.teamId) continue;
      const existing = groups.get(p.teamId) ?? {
        teamId: p.teamId,
        netWorth: 0,
        alive: 0,
        hasCurrent: false,
      };
      existing.netWorth += netWorthByPlayerId[p.id] ?? 0;
      if (!p.bankrupt) existing.alive += 1;
      if (game.currentPlayerId === p.id) existing.hasCurrent = true;
      groups.set(p.teamId, existing);
    }
    return [...groups.values()].sort((a, b) => b.netWorth - a.netWorth);
  }, [players, netWorthByPlayerId, game.currentPlayerId]);

  return (
    <div className={isCompact ? 'space-y-1.5' : 'space-y-2.5'}>
      {/* Team Standings Strip when Teams are active */}
      {teamStandings.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-2">
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
            <span>Team Standings</span>
            <span>Net Worth</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {teamStandings.map((t) => {
              const badge = TEAM_BADGE_COLORS[t.teamId];
              return (
                <div
                  key={t.teamId}
                  className={`flex items-center justify-between rounded-xl border px-2 py-1 text-[10px] ${
                    t.hasCurrent
                      ? 'border-emerald-400/60 bg-emerald-500/10'
                      : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <span
                    className="rounded px-1.5 py-0.5 font-extrabold"
                    style={{
                      backgroundColor: badge?.bg ?? '#475569',
                      color: badge?.text ?? '#FFFFFF',
                    }}
                  >
                    {t.teamId}
                  </span>
                  <span className="font-mono font-bold text-slate-200">
                    {formatMoney(t.netWorth, '₹')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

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

        const netWorth = netWorthByPlayerId[player.id] ?? 0;
        const ultPlayer = isUltimate ? (player as UltimatePlayerState) : null;
        const actionCount =
          player.actionHand?.length ??
          (player as { actionCardCount?: number }).actionCardCount ??
          0;
        const spaceInfo = getAnySpaceInfo('MEGA', megaVariant, player.position);

        return (
          <div
            key={player.id}
            className={`card-hover rounded-2xl border transition ${
              isCompact ? 'px-2.5 py-2' : 'p-3'
            } ${
              player.bankrupt
                ? 'border-slate-800/60 bg-slate-950/40 opacity-55'
                : isCurrent
                  ? 'border-emerald-400/75 bg-emerald-500/12 shadow-lg shadow-emerald-500/10'
                  : 'border-slate-800 bg-slate-900/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`relative flex shrink-0 items-center justify-center rounded-xl border text-white shadow-sm ${
                    isCompact ? 'h-8 w-8' : 'h-9 w-9'
                  }`}
                  style={{ backgroundColor: player.colorHex, borderColor: 'rgba(255,255,255,0.75)' }}
                  title={meta.label}
                >
                  <TokenGlyph token={player.token} className={isCompact ? 'h-4 w-4' : 'h-5 w-5'} />
                  {isCurrent && !player.bankrupt && (
                    <span
                      className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950"
                      title="Active Turn"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="truncate text-xs font-bold text-white">{player.name}</span>
                    {isYou && (
                      <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-bold text-emerald-300">
                        YOU
                      </span>
                    )}
                    {teamMeta && (
                      <span
                        className="rounded px-1 py-0.5 text-[9px] font-extrabold"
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
                  <div className="truncate text-[10px] text-slate-400">
                    Worth <span className="text-slate-200 font-semibold">{formatMoney(netWorth, '₹')}</span>
                    {!isCompact && ` · ${spaceInfo.name}`}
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

            {/* Compact Mega Status Chips */}
            {!player.bankrupt &&
              (player.busTickets > 0 ||
                actionCount > 0 ||
                ultPlayer?.subwayPending ||
                ultPlayer?.rollThreeCard) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {player.busTickets > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.5 text-[9px] font-bold text-sky-300">
                      <Ticket className="h-2.5 w-2.5" />
                      {player.busTickets} Bus
                    </span>
                  )}
                  {actionCount > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                      <Sparkles className="h-2.5 w-2.5" />
                      {actionCount} Card{actionCount > 1 ? 's' : ''}
                    </span>
                  )}
                  {ultPlayer?.subwayPending && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-violet-500/20 border border-violet-500/40 px-1.5 py-0.5 text-[9px] font-bold text-violet-200">
                      <TrainFront className="h-2.5 w-2.5" />
                      Subway
                    </span>
                  )}
                  {ultPlayer?.rollThreeCard && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold text-indigo-200">
                      🎲 {ultPlayer.rollThreeCard.numbers.join('-')}
                    </span>
                  )}
                </div>
              )}

            {/* Interactive Mini-Deed Color Dots */}
            {ownedProps.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {ownedProps.map((prop) => {
                  const sp = getAnySpaceInfo('MEGA', megaVariant, prop.spaceIndex);
                  return (
                    <button
                      key={prop.spaceIndex}
                      type="button"
                      onClick={() => onInspectSpace?.(prop.spaceIndex)}
                      title={`${sp.name}${prop.mortgaged ? ' (Mortgaged)' : ''} — Click to inspect`}
                      className={`h-2.5 w-2.5 rounded-xs border border-white/30 transition hover:scale-125 ${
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
              <div className="mt-2 flex items-center gap-1.5">
                {canGift && onGiftTime && (
                  <button
                    type="button"
                    onClick={() => void onGiftTime(player.id)}
                    className="btn-tactile inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-500/25"
                  >
                    <Gift className="h-3 w-3" />
                    +60s Gift
                  </button>
                )}
                {!isYou && youPlayerId && onOpenTradeWith && (
                  <button
                    type="button"
                    onClick={() => onOpenTradeWith(player.id)}
                    className="btn-tactile ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-700"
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
