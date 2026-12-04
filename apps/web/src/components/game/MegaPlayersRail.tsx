import { Bot, Lock, Skull, Ticket, WifiOff } from 'lucide-react';
import type { MegaPlayerState } from '@monopoly/shared';
import { formatMoney, TOKEN_META } from '../../utils/tokens';
import { TEAM_BADGE_COLORS, type PublicMegaGameView } from '../../utils/megaTypes';

interface MegaPlayersRailProps {
  game: PublicMegaGameView;
  players: MegaPlayerState[];
  youPlayerId: string | null;
}

export function MegaPlayersRail({ game, players, youPlayerId }: MegaPlayersRailProps) {
  const isCompact = players.length > 6;

  return (
    <div className={isCompact ? 'grid grid-cols-1 gap-1.5' : 'space-y-2'}>
      {players.map((player) => {
        const isCurrent = game.currentPlayerId === player.id;
        const isYou = player.id === youPlayerId;
        const meta = TOKEN_META[player.token];
        const teamMeta = player.teamId ? TEAM_BADGE_COLORS[player.teamId] : null;

        return (
          <div
            key={player.id}
            className={`rounded-xl border transition ${isCompact ? 'px-2.5 py-1.5' : 'p-2.5'} ${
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
                    isCompact ? 'h-6 w-6 text-xs' : 'h-8 w-8 text-base'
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
                  </div>
                  {!isCompact && (
                    <div className="text-[10px] text-slate-400">
                      Space #{player.position} · {player.busTickets > 0 ? `${player.busTickets} Bus` : 'No Bus'}
                    </div>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-xs font-extrabold text-emerald-400">
                  {formatMoney(player.cash)}
                </div>
                {isCompact && player.busTickets > 0 && (
                  <div className="inline-flex items-center gap-0.5 text-[9px] text-sky-300">
                    <Ticket className="h-2.5 w-2.5" />
                    {player.busTickets}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
