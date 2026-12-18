import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { getSpace, type PublicRoomView } from '@monopoly/shared';
import { Dices, KeyRound, Landmark, Play, SkipForward } from 'lucide-react';
import { COLOR_GROUP_STYLE, formatMoney } from '../../utils/tokens';
import { TokenIconBadge } from '../TokenIconBadge';

interface CenterHubProps {
  room: PublicRoomView;
  youPlayerId: string | null;
  onIntent: (event: string, payload?: Record<string, unknown>) => Promise<boolean>;
  variant?: 'center-2d' | 'floating-3d';
  isLight?: boolean;
}

const PIP_COORDS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

function DieFace({ value }: { value: number }) {
  const pips = PIP_COORDS[value] ?? PIP_COORDS[1]!;
  return (
    <div className="relative h-10 w-10 sm:h-12 sm:w-12 rounded-xl border border-slate-300/90 bg-gradient-to-br from-white via-slate-50 to-slate-200 shadow-[0_6px_14px_rgba(2,6,23,0.45),inset_0_1px_1px_rgba(255,255,255,0.9)]">
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-label={`Die ${value}`}>
        {pips.map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={value === 1 ? 13 : 10}
            fill={value === 1 ? '#E11D48' : '#0F172A'}
          />
        ))}
      </svg>
    </div>
  );
}

export function CenterHub({
  room,
  youPlayerId,
  onIntent,
  variant = 'floating-3d',
  isLight = false,
}: CenterHubProps) {
  const game = room.game;
  if (!game) return null;

  const currentPlayer = room.players.find((p) => p.id === game.currentPlayerId);
  const you = room.players.find((p) => p.id === youPlayerId) ?? null;
  const isMyTurn = Boolean(you && game.currentPlayerId === you.id);
  const landedSpace = currentPlayer ? getSpace(currentPlayer.position) : null;
  const useDarkRichupCard = variant === 'center-2d' && !isLight;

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
    <div
      className={`relative z-10 flex w-full flex-col items-center justify-center gap-2 ${
        useDarkRichupCard ? 'text-slate-100' : 'text-slate-900'
      }`}
    >
      {/* Top Status Banner */}
      <div className="flex flex-col items-center text-center">
        <div
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold shadow-md border ${
            useDarkRichupCard
              ? 'border-white/15 bg-[#121424]/95 text-white'
              : 'border-slate-800/20 bg-slate-900/95 text-white'
          }`}
        >
          {currentPlayer ? (
            <TokenIconBadge
              token={currentPlayer.token}
              colorHex={currentPlayer.colorHex}
              size="xs"
            />
          ) : (
            <Dices className="h-3.5 w-3.5 text-emerald-400" />
          )}
          <span>
            {isMyTurn ? 'Your Turn' : `${currentPlayer?.name ?? 'Player'}'s Turn`}
          </span>
          <span className="text-slate-400">·</span>
          <span className="text-emerald-300">Turn #{game.turnNumber}</span>
        </div>
        {game.freeParkingPot > 0 && (
          <div
            className={`mt-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
              useDarkRichupCard
                ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                : 'border-emerald-700/25 bg-emerald-700/15 text-emerald-900'
            }`}
          >
            Free Parking Pot: {formatMoney(game.freeParkingPot)}
          </div>
        )}
      </div>

      {/* Richup-style Dice & Contextual Action Card */}
      <div
        className={`flex w-full max-w-sm flex-col items-center gap-2.5 rounded-2xl border p-3 sm:p-4 shadow-xl backdrop-blur-md ${
          useDarkRichupCard
            ? 'border-indigo-300/15 bg-[#141729]/90 text-slate-100'
            : 'border-slate-900/10 bg-white/88 text-slate-900'
        }`}
      >
        {game.lastRoll && (
          <motion.div
            key={`${game.turnNumber}-${game.lastRoll.d1}-${game.lastRoll.d2}`}
            initial={{ scale: 0.85, rotate: -6, opacity: 0.7 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 20 }}
            className="flex items-center gap-3"
          >
            <DieFace value={game.lastRoll.d1} />
            <DieFace value={game.lastRoll.d2} />
            <div className="text-left">
              <div
                className={`text-xs font-extrabold ${
                  useDarkRichupCard ? 'text-white' : 'text-slate-800'
                }`}
              >
                Rolled {game.lastRoll.total}
                {game.lastRoll.isDoubles && (
                  <span className="ml-1.5 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                    DOUBLES!
                  </span>
                )}
              </div>
              {landedSpace && (
                <div
                  className={`text-[11px] truncate max-w-[160px] ${
                    useDarkRichupCard ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  at {landedSpace.name}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* PRE_ROLL */}
        {game.phase === 'PRE_ROLL' && (
          isMyTurn ? (
            you?.inJail ? (
              <div className="w-full space-y-2 text-center">
                <p
                  className={`text-xs font-semibold ${
                    useDarkRichupCard ? 'text-amber-300' : 'text-amber-800'
                  }`}
                >
                  You are in Jail (Attempt {you.jailTurns + 1}/3)
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    data-testid="roll-dice-btn"
                    onClick={() => void onIntent('game:roll_dice')}
                    className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow hover:bg-emerald-400"
                  >
                    <Dices className="h-4 w-4" />
                    Roll for Doubles
                  </button>
                  <button
                    type="button"
                    disabled={you.cash < 50}
                    onClick={() => void onIntent('jail:pay_fine')}
                    className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                  >
                    <Landmark className="h-3.5 w-3.5" />
                    Pay $50
                  </button>
                  {you.getOutOfJailChance && (
                    <button
                      type="button"
                      onClick={() => void onIntent('jail:use_card', { deck: 'CHANCE' })}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Use Chance Card
                    </button>
                  )}
                  {you.getOutOfJailChest && (
                    <button
                      type="button"
                      onClick={() => void onIntent('jail:use_card', { deck: 'COMMUNITY_CHEST' })}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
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
                className="btn-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.98]"
              >
                <Dices className="h-5 w-5" />
                Roll Dice
                <span className="ml-1 rounded bg-slate-950/20 px-1.5 py-0.5 text-[10px] font-bold">
                  Space
                </span>
              </button>
            )
          ) : (
            <p className={`text-xs ${useDarkRichupCard ? 'text-slate-300' : 'text-slate-600'}`}>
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
              className="btn-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow hover:bg-amber-400"
            >
              <Dices className="h-5 w-5" />
              Roll for 10× Utility Rent
            </button>
          ) : (
            <p className={`text-xs ${useDarkRichupCard ? 'text-slate-300' : 'text-slate-600'}`}>
              {currentPlayer?.name} is rolling for Utility rent...
            </p>
          )
        )}

        {/* AWAITING_INCOME_TAX_CHOICE */}
        {game.phase === 'AWAITING_INCOME_TAX_CHOICE' && (
          isMyTurn ? (
            <div className="w-full space-y-2 text-center">
              <div
                className={`text-xs font-bold ${
                  useDarkRichupCard ? 'text-white' : 'text-slate-800'
                }`}
              >
                Income Tax Choice
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void onIntent('game:choose_income_tax', { choice: 'FLAT_200' })}
                  className="btn-tactile rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
                >
                  Pay $200
                </button>
                <button
                  type="button"
                  onClick={() => void onIntent('game:choose_income_tax', { choice: 'TEN_PERCENT' })}
                  className="btn-tactile rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  Pay 10% (~{formatMoney(tenPercentEstimate)})
                </button>
              </div>
            </div>
          ) : (
            <p className={`text-xs ${useDarkRichupCard ? 'text-slate-300' : 'text-slate-600'}`}>
              {currentPlayer?.name} is choosing Income Tax...
            </p>
          )
        )}

        {/* AWAITING_BUY_DECISION */}
        {game.phase === 'AWAITING_BUY_DECISION' && landedSpace && (
          <div className="w-full space-y-2.5">
            <div
              className={`rounded-xl border p-2.5 text-center shadow-xs ${
                useDarkRichupCard
                  ? 'border-white/10 bg-[#1D2136] text-white'
                  : 'border-slate-300 bg-white text-slate-900'
              }`}
            >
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
              <div className="text-sm font-extrabold">{landedSpace.name}</div>
              {'price' in landedSpace && (
                <div className="text-xs font-bold text-emerald-400 mt-0.5">
                  Price: {formatMoney(landedSpace.price)}
                </div>
              )}
              {landedSpace.type === 'PROPERTY' && (
                <div
                  className={`mt-1 text-[10px] ${
                    useDarkRichupCard ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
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
                  className="btn-tactile rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 shadow hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Buy {'price' in landedSpace ? formatMoney(landedSpace.price) : ''}
                </button>
                <button
                  type="button"
                  data-testid="decline-property-btn"
                  onClick={() => void onIntent('game:decline_property')}
                  className={`btn-tactile rounded-xl border px-3 py-2 text-xs font-bold ${
                    useDarkRichupCard
                      ? 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                      : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  {room.settings.auctionsEnabled ? 'Auction' : 'Decline'}
                </button>
              </div>
            ) : (
              <p
                className={`text-center text-xs ${
                  useDarkRichupCard ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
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
              className={`btn-tactile w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold shadow-lg transition ${
                useDarkRichupCard
                  ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <SkipForward className="h-4 w-4" />
              End Turn
            </button>
          ) : (
            <p className={`text-xs ${useDarkRichupCard ? 'text-slate-300' : 'text-slate-600'}`}>
              {currentPlayer?.name} is finishing their turn...
            </p>
          )
        )}

        {game.phase === 'AUCTION' && (
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400">
            <Play className="h-3.5 w-3.5 fill-current" />
            Live Auction in Progress
          </div>
        )}

        {game.phase === 'DEBT_RESOLUTION' && (
          <div className="text-xs font-bold text-rose-400">
            Debt Resolution in Progress
          </div>
        )}
      </div>

      {/* Bottom Latest Log Line */}
      <div
        className={`w-full max-w-sm truncate rounded-lg px-3 py-1 text-center text-[11px] font-medium ${
          useDarkRichupCard
            ? 'bg-white/5 text-slate-300 border border-white/10'
            : 'bg-slate-900/10 text-slate-700'
        }`}
      >
        {game.log[game.log.length - 1]?.message ?? 'Game started!'}
      </div>
    </div>
  );
}
