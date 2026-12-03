import { useEffect } from 'react';
import { getSpace, type PublicRoomView } from '@monopoly/shared';
import { Dices, KeyRound, Landmark, Play, SkipForward } from 'lucide-react';
import { COLOR_GROUP_STYLE, formatMoney, TOKEN_META } from '../../utils/tokens';

interface CenterHubProps {
  room: PublicRoomView;
  youPlayerId: string | null;
  onIntent: (event: string, payload?: Record<string, unknown>) => Promise<boolean>;
}

function DieFace({ value }: { value: number }) {
  return (
    <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl border-2 border-slate-300 bg-white text-lg sm:text-xl font-black text-slate-900 shadow-md">
      {value}
    </div>
  );
}

export function CenterHub({ room, youPlayerId, onIntent }: CenterHubProps) {
  const game = room.game;
  if (!game) return null;

  const currentPlayer = room.players.find((p) => p.id === game.currentPlayerId);
  const you = room.players.find((p) => p.id === youPlayerId) ?? null;
  const isMyTurn = Boolean(you && game.currentPlayerId === you.id);
  const landedSpace = currentPlayer ? getSpace(currentPlayer.position) : null;

  // Space shortcut to roll dice when it's your turn in PRE_ROLL
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (isMyTurn && (game.phase === 'PRE_ROLL' || game.phase === 'AWAITING_UTILITY_ROLL')) {
        e.preventDefault();
        void onIntent('game:roll_dice');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMyTurn, game.phase, onIntent]);

  const tenPercentEstimate = you
    ? Math.floor(
        (you.cash +
          Object.values(game.properties)
            .filter((p) => p.ownerId === you.id)
            .reduce((acc, p) => {
              const sp = getSpace(p.spaceIndex);
              if (sp.type === 'PROPERTY') return acc + sp.price + p.houses * sp.houseCost;
              if (sp.type === 'RAILROAD' || sp.type === 'UTILITY') return acc + sp.price;
              return acc;
            }, 0)) *
          0.1,
      )
    : 0;

  return (
    <div className="flex w-full flex-col items-center justify-center gap-1.5 text-slate-900">
      {/* Top Status Banner */}
      <div className="flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/90 px-3 py-1 text-[11px] font-semibold text-white shadow">
          <span>{currentPlayer ? TOKEN_META[currentPlayer.token].emoji : '🎲'}</span>
          <span>
            {isMyTurn ? "Your Turn" : `${currentPlayer?.name ?? 'Player'}'s Turn`}
          </span>
          <span className="text-slate-400">·</span>
          <span className="text-emerald-300">Turn #{game.turnNumber}</span>
        </div>
        {game.freeParkingPot > 0 && (
          <div className="mt-1 rounded-full bg-emerald-700/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
            Free Parking Pot: {formatMoney(game.freeParkingPot)}
          </div>
        )}
      </div>

      {/* Dice & Contextual Action Card */}
      <div className="flex w-full max-w-sm flex-col items-center gap-2.5 rounded-2xl border border-slate-900/10 bg-white/80 p-3 sm:p-4 shadow-lg backdrop-blur-xs">
        {game.lastRoll && (
          <div className="flex items-center gap-2.5">
            <DieFace value={game.lastRoll.d1} />
            <DieFace value={game.lastRoll.d2} />
            <div className="text-left">
              <div className="text-xs font-bold text-slate-800">
                Rolled {game.lastRoll.total}
                {game.lastRoll.isDoubles && (
                  <span className="ml-1.5 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                    DOUBLES!
                  </span>
                )}
              </div>
              {landedSpace && (
                <div className="text-[11px] text-slate-600 truncate max-w-[160px]">
                  at {landedSpace.name}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PRE_ROLL */}
        {game.phase === 'PRE_ROLL' && (
          isMyTurn ? (
            you?.inJail ? (
              <div className="w-full space-y-2 text-center">
                <p className="text-xs font-semibold text-amber-800">
                  You are in Jail (Attempt {you.jailTurns + 1}/3)
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    data-testid="roll-dice-btn"
                    onClick={() => void onIntent('game:roll_dice')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow hover:bg-emerald-500"
                  >
                    <Dices className="h-4 w-4" />
                    Roll for Doubles
                  </button>
                  <button
                    type="button"
                    disabled={you.cash < 50}
                    onClick={() => void onIntent('jail:pay_fine')}
                    className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                  >
                    <Landmark className="h-3.5 w-3.5" />
                    Pay $50
                  </button>
                  {you.getOutOfJailChance && (
                    <button
                      type="button"
                      onClick={() => void onIntent('jail:use_card', { deck: 'CHANCE' })}
                      className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-500"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Use Chance Card
                    </button>
                  )}
                  {you.getOutOfJailChest && (
                    <button
                      type="button"
                      onClick={() => void onIntent('jail:use_card', { deck: 'COMMUNITY_CHEST' })}
                      className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-500"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Use Chest Card
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                data-testid="roll-dice-btn"
                onClick={() => void onIntent('game:roll_dice')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-lg transition hover:bg-emerald-500 active:scale-[0.98]"
              >
                <Dices className="h-5 w-5" />
                Roll Dice
                <span className="ml-1 rounded bg-emerald-800/60 px-1.5 py-0.5 text-[10px] font-medium">
                  Space
                </span>
              </button>
            )
          ) : (
            <p className="text-xs text-slate-600">
              Waiting for <span className="font-bold">{currentPlayer?.name}</span> to roll...
            </p>
          )
        )}

        {/* AWAITING_UTILITY_ROLL */}
        {game.phase === 'AWAITING_UTILITY_ROLL' && (
          isMyTurn ? (
            <button
              type="button"
              data-testid="roll-dice-btn"
              onClick={() => void onIntent('game:roll_dice')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow hover:bg-amber-400"
            >
              <Dices className="h-5 w-5" />
              Roll for 10× Utility Rent
            </button>
          ) : (
            <p className="text-xs text-slate-600">
              {currentPlayer?.name} is rolling for Utility rent...
            </p>
          )
        )}

        {/* AWAITING_INCOME_TAX_CHOICE */}
        {game.phase === 'AWAITING_INCOME_TAX_CHOICE' && (
          isMyTurn ? (
            <div className="w-full space-y-2 text-center">
              <div className="text-xs font-bold text-slate-800">Income Tax Choice</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void onIntent('game:choose_income_tax', { choice: 'FLAT_200' })}
                  className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Pay $200
                </button>
                <button
                  type="button"
                  onClick={() => void onIntent('game:choose_income_tax', { choice: 'TEN_PERCENT' })}
                  className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  Pay 10% (~{formatMoney(tenPercentEstimate)})
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-600">
              {currentPlayer?.name} is choosing Income Tax...
            </p>
          )
        )}

        {/* AWAITING_BUY_DECISION */}
        {game.phase === 'AWAITING_BUY_DECISION' && landedSpace && (
          <div className="w-full space-y-2.5">
            <div className="rounded-xl border border-slate-300 bg-white p-2.5 text-center shadow-xs">
              {landedSpace.type === 'PROPERTY' && (
                <div
                  className="mb-1.5 rounded py-1 text-[10px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: COLOR_GROUP_STYLE[landedSpace.colorGroup].hex,
                    color: COLOR_GROUP_STYLE[landedSpace.colorGroup].textHex,
                  }}
                >
                  {COLOR_GROUP_STYLE[landedSpace.colorGroup].label}
                </div>
              )}
              <div className="text-sm font-extrabold text-slate-900">{landedSpace.name}</div>
              {'price' in landedSpace && (
                <div className="text-xs font-bold text-emerald-700 mt-0.5">
                  Price: {formatMoney(landedSpace.price)}
                </div>
              )}
              {landedSpace.type === 'PROPERTY' && (
                <div className="mt-1 text-[10px] text-slate-500">
                  Rent ${landedSpace.rents[0]} · 1H ${landedSpace.rents[1]} · Hotel ${landedSpace.rents[5]}
                </div>
              )}
            </div>

            {isMyTurn ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="buy-property-btn"
                  disabled={
                    !you ||
                    !('price' in landedSpace) ||
                    you.cash < landedSpace.price
                  }
                  onClick={() => void onIntent('game:buy_property')}
                  className="rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Buy {'price' in landedSpace ? formatMoney(landedSpace.price) : ''}
                </button>
                <button
                  type="button"
                  data-testid="decline-property-btn"
                  onClick={() => void onIntent('game:decline_property')}
                  className="rounded-xl border border-slate-300 bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-200"
                >
                  {room.settings.auctionsEnabled ? 'Auction' : 'Decline'}
                </button>
              </div>
            ) : (
              <p className="text-center text-xs text-slate-600">
                {currentPlayer?.name} is deciding whether to buy...
              </p>
            )}
          </div>
        )}

        {/* TURN_END_READY */}
        {game.phase === 'TURN_END_READY' && (
          isMyTurn ? (
            <button
              type="button"
              data-testid="end-turn-btn"
              onClick={() => void onIntent('turn:end')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-slate-800"
            >
              <SkipForward className="h-4 w-4" />
              End Turn
            </button>
          ) : (
            <p className="text-xs text-slate-600">
              {currentPlayer?.name} is finishing their turn...
            </p>
          )
        )}

        {game.phase === 'AUCTION' && (
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700">
            <Play className="h-3.5 w-3.5 fill-current" />
            Live Auction in Progress
          </div>
        )}

        {game.phase === 'DEBT_RESOLUTION' && (
          <div className="text-xs font-bold text-rose-700">
            Debt Resolution in Progress
          </div>
        )}
      </div>

      {/* Bottom Latest Log Line */}
      <div className="w-full max-w-sm truncate rounded-lg bg-slate-900/10 px-3 py-1 text-center text-[11px] font-medium text-slate-700">
        {game.log[game.log.length - 1]?.message ?? 'Game started!'}
      </div>
    </div>
  );
}
