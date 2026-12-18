import { motion } from 'framer-motion';
import type { BoardSpace, Player, PropertyState } from '@monopoly/shared';
import { COLOR_GROUP_STYLE, TOKEN_META } from '../../utils/tokens';
import { TokenGlyph, TokenIconBadge } from '../TokenIconBadge';

export type BoardSide = 'BOTTOM' | 'LEFT' | 'TOP' | 'RIGHT' | 'CORNER';

export function getSpaceGridPosition(index: number): { col: number; row: number; side: BoardSide } {
  if (index === 0) return { col: 11, row: 11, side: 'CORNER' };
  if (index === 10) return { col: 1, row: 11, side: 'CORNER' };
  if (index === 20) return { col: 1, row: 1, side: 'CORNER' };
  if (index === 30) return { col: 11, row: 1, side: 'CORNER' };

  if (index >= 1 && index <= 9) return { col: 11 - index, row: 11, side: 'BOTTOM' };
  if (index >= 11 && index <= 19) return { col: 1, row: 11 - (index - 10), side: 'LEFT' };
  if (index >= 21 && index <= 29) return { col: 1 + (index - 20), row: 1, side: 'TOP' };
  return { col: 11, row: 1 + (index - 30), side: 'RIGHT' };
}

interface BoardSpaceTileProps {
  space: BoardSpace;
  propState?: PropertyState;
  owner?: Player;
  playersHere: Player[];
  currentPlayerId?: string | null;
  freeParkingPot?: number;
  isSelected?: boolean;
  isLight?: boolean;
  onSelect: (spaceIndex: number) => void;
  onHover?: (spaceIndex: number | null) => void;
}

function TokenBadge({
  player,
  compact = false,
  isCurrentTurn = false,
}: {
  player: Player;
  compact?: boolean;
  isCurrentTurn?: boolean;
}) {
  const meta = TOKEN_META[player.token];
  return (
    <motion.div
      layoutId={`classic-2d-token-${player.id}`}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      data-testid={`player-token-${player.id}`}
      className={isCurrentTurn ? 'rounded-full ring-2 ring-amber-400 shadow-[0_0_10px_rgba(250,204,21,0.75)]' : ''}
    >
      <TokenIconBadge
        token={player.token}
        colorHex={player.colorHex}
        size={compact ? 'xs' : 'sm'}
        title={`${player.name} (${meta.label})`}
      />
    </motion.div>
  );
}

export function BoardSpaceTile({
  space,
  propState,
  owner,
  playersHere,
  currentPlayerId = null,
  freeParkingPot = 0,
  isSelected = false,
  isLight = false,
  onSelect,
  onHover,
}: BoardSpaceTileProps) {
  const { col, row, side } = getSpaceGridPosition(space.index);
  const isCorner = side === 'CORNER';
  const isMortgaged = propState?.mortgaged ?? false;
  const houses = propState?.houses ?? 0;

  const colorStyle =
    space.type === 'PROPERTY' ? COLOR_GROUP_STYLE[space.colorGroup] : null;

  const priceLabel =
    space.type === 'PROPERTY' || space.type === 'RAILROAD' || space.type === 'UTILITY'
      ? `$${space.price}`
      : space.type === 'TAX'
        ? `$${space.amount}`
        : null;

  const tileBaseClass = isLight
    ? isMortgaged
      ? 'bg-slate-200/90 border-slate-300 text-slate-500'
      : 'bg-white border-slate-300/90 text-slate-900'
    : isMortgaged
      ? 'bg-[#141726] border-[#2A304A] text-slate-400'
      : 'bg-[#1D2136] border-[#2C3352] text-slate-100';

  const cornerBaseClass = isLight
    ? 'bg-slate-50 border-slate-300/90 text-slate-900'
    : 'bg-[#181B2E] border-[#2C3352] text-slate-100';

  const renderBuildings = () => {
    if (houses === 0) return null;
    if (houses === 5) {
      return (
        <span
          title="Hotel"
          className="inline-flex h-3 w-3.5 items-center justify-center rounded-[3px] bg-rose-600 border border-white/90 text-[7px] font-black text-white shadow-xs"
        >
          H
        </span>
      );
    }
    return (
      <span className="flex items-center gap-0.5">
        {Array.from({ length: houses }).map((_, i) => (
          <span
            key={i}
            title={`${houses} House(s)`}
            className="inline-block h-2 w-2 rounded-[2px] bg-emerald-400 border border-slate-950/70 shadow-xs"
          />
        ))}
      </span>
    );
  };

  // Special Jail Corner (space 10): separate In Jail inner cell vs Just Visiting outer L-rim
  if (space.index === 10) {
    const inJailPlayers = playersHere.filter((p) => p.inJail);
    const visitingPlayers = playersHere.filter((p) => !p.inJail);

    return (
      <button
        type="button"
        data-testid="board-space-10"
        onClick={() => onSelect(10)}
        onMouseEnter={() => onHover?.(10)}
        onMouseLeave={() => onHover?.(null)}
        style={{ gridColumn: col, gridRow: row }}
        className={`relative flex flex-col justify-between border p-1 overflow-hidden text-left transition hover:brightness-110 ${cornerBaseClass} ${
          isSelected ? 'ring-2 ring-inset ring-amber-400 z-10' : ''
        }`}
      >
        <div className="flex w-full justify-end">
          <div className="flex flex-col items-center justify-center rounded-bl-lg border-b border-l border-amber-500/60 bg-amber-500/20 px-1.5 py-1 min-w-[60%] min-h-[58%]">
            <img
              src="/assets/images/icons/jail.svg"
              alt=""
              className="h-4 w-4 sm:h-5 sm:w-5 mb-0.5 object-contain"
            />
            <span
              className={`text-[7.5px] sm:text-[9px] font-extrabold uppercase tracking-tight ${
                isLight ? 'text-amber-900' : 'text-amber-300'
              }`}
            >
              In Jail
            </span>
            <div className="mt-0.5 flex flex-wrap items-center justify-center gap-0.5">
              {inJailPlayers.map((p) => (
                <TokenBadge
                  key={p.id}
                  player={p}
                  compact={inJailPlayers.length > 3}
                  isCurrentTurn={p.id === currentPlayerId}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-end justify-between w-full gap-1">
          <span
            className={`text-[7.5px] font-bold uppercase leading-none ${
              isLight ? 'text-slate-600' : 'text-slate-400'
            }`}
          >
            Visiting
          </span>
          <div className="flex flex-wrap gap-0.5 justify-end">
            {visitingPlayers.map((p) => (
              <TokenBadge
                key={p.id}
                player={p}
                compact={visitingPlayers.length > 3}
                isCurrentTurn={p.id === currentPlayerId}
              />
            ))}
          </div>
        </div>
      </button>
    );
  }

  // Other corners: 0 (GO), 20 (Free Parking), 30 (Go To Jail)
  if (isCorner) {
    const cornerIconSrc =
      space.index === 0
        ? '/assets/images/icons/go.svg'
        : space.index === 20
          ? '/assets/images/icons/free-parking.svg'
          : '/assets/images/icons/go-to-jail.svg';
    const cornerLabel =
      space.index === 0
        ? 'START GO'
        : space.index === 20
          ? 'FREE PARKING'
          : 'GO TO JAIL';

    return (
      <button
        type="button"
        data-testid={`board-space-${space.index}`}
        onClick={() => onSelect(space.index)}
        onMouseEnter={() => onHover?.(space.index)}
        onMouseLeave={() => onHover?.(null)}
        style={{ gridColumn: col, gridRow: row }}
        className={`relative flex flex-col items-center justify-between border p-1.5 overflow-hidden transition hover:brightness-110 ${cornerBaseClass} ${
          isSelected ? 'ring-2 ring-inset ring-amber-400 z-10' : ''
        }`}
      >
        <span
          className={`text-[8px] sm:text-[9.5px] font-black tracking-wide text-center leading-tight ${
            space.index === 0
              ? 'text-emerald-400'
              : space.index === 30
                ? 'text-rose-400'
                : isLight
                  ? 'text-slate-700'
                  : 'text-sky-300'
          }`}
        >
          {cornerLabel}
        </span>
        <img
          src={cornerIconSrc}
          alt=""
          className="h-6 w-6 sm:h-7 sm:w-7 object-contain drop-shadow-xs"
        />
        {space.index === 20 && freeParkingPot > 0 && (
          <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[8px] font-extrabold text-emerald-300">
            ${freeParkingPot}
          </span>
        )}
        {space.index === 0 && (
          <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[7.5px] sm:text-[8px] font-extrabold text-emerald-400">
            +$200
          </span>
        )}
        {space.index === 30 && (
          <span className="text-[7px] font-bold uppercase text-slate-400">Direct</span>
        )}
        {playersHere.length > 0 && (
          <div className="absolute inset-0 z-20 flex flex-wrap items-center justify-center gap-0.5 p-1 pointer-events-none">
            {playersHere.map((p) => (
              <TokenBadge
                key={p.id}
                player={p}
                compact={playersHere.length > 4}
                isCurrentTurn={p.id === currentPlayerId}
              />
            ))}
          </div>
        )}
      </button>
    );
  }

  // Edge tiles: Richup-style inner color strip + clean outer ownership strip
  const barPositionClass =
    side === 'BOTTOM'
      ? 'top-0 left-0 right-0 h-3 sm:h-3.5 border-b border-black/25'
      : side === 'TOP'
        ? 'bottom-0 left-0 right-0 h-3 sm:h-3.5 border-t border-black/25'
        : side === 'LEFT'
          ? 'top-0 bottom-0 right-0 w-3 sm:w-3.5 border-l border-black/25'
          : 'top-0 bottom-0 left-0 w-3 sm:w-3.5 border-r border-black/25';

  const ownerStripPosition =
    side === 'BOTTOM'
      ? 'bottom-0 inset-x-0 px-1 py-0.5 justify-center'
      : side === 'TOP'
        ? 'top-0 inset-x-0 px-1 py-0.5 justify-center'
        : side === 'LEFT'
          ? 'bottom-0 inset-x-0 px-0.5 py-0.5 justify-center'
          : 'bottom-0 inset-x-0 px-0.5 py-0.5 justify-center';

  const contentPaddingClass =
    side === 'BOTTOM'
      ? owner
        ? 'pt-3.5 pb-4 px-0.5'
        : 'pt-3.5 pb-1 px-0.5'
      : side === 'TOP'
        ? owner
          ? 'pb-3.5 pt-4 px-0.5'
          : 'pb-3.5 pt-1 px-0.5'
        : side === 'LEFT'
          ? owner
            ? 'pr-3.5 pl-0.5 pt-1 pb-4'
            : 'pr-3.5 pl-0.5 py-1'
          : owner
            ? 'pl-3.5 pr-0.5 pt-1 pb-4'
            : 'pl-3.5 pr-0.5 py-1';

  const typeIconSrc =
    space.type === 'RAILROAD'
      ? '/assets/images/icons/railroad.svg'
      : space.type === 'UTILITY'
        ? space.index === 12
          ? '/assets/images/icons/electric.svg'
          : '/assets/images/icons/water.svg'
        : space.type === 'TAX'
          ? '/assets/images/icons/tax.svg'
          : null;

  const renderSpecialGraphic = () => {
    if (typeIconSrc) {
      return (
        <img
          src={typeIconSrc}
          alt=""
          className="h-4 w-4 sm:h-5 sm:w-5 object-contain opacity-90 drop-shadow-xs"
        />
      );
    }
    if (space.type === 'CHANCE') {
      return (
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-amber-500/20 border border-amber-400/50 text-amber-400 text-xs font-black">
          ?
        </span>
      );
    }
    if (space.type === 'COMMUNITY_CHEST') {
      return (
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-sky-500/20 border border-sky-400/50 text-sky-300 text-[9px] font-black">
          CC
        </span>
      );
    }
    return null;
  };

  return (
    <button
      type="button"
      data-testid={`board-space-${space.index}`}
      onClick={() => onSelect(space.index)}
      onMouseEnter={() => onHover?.(space.index)}
      onMouseLeave={() => onHover?.(null)}
      style={{
        gridColumn: col,
        gridRow: row,
        ...(owner && !isMortgaged
          ? {
              backgroundColor: isLight ? `${owner.colorHex}18` : `${owner.colorHex}26`,
              boxShadow: `inset 0 0 0 1.5px ${owner.colorHex}`,
            }
          : {}),
      }}
      className={`relative flex flex-col items-center justify-between border overflow-hidden transition hover:brightness-110 hover:z-20 ${tileBaseClass} ${contentPaddingClass} ${
        isSelected ? 'ring-2 ring-inset ring-amber-400 z-20' : ''
      }`}
    >
      {/* Richup-style Property Group Color Bar */}
      {colorStyle && (
        <div
          className={`absolute ${barPositionClass} flex items-center justify-center shadow-xs`}
          style={{ backgroundColor: colorStyle.hex }}
        >
          {renderBuildings()}
        </div>
      )}

      {/* Non-obscuring Outer-Rim Ownership Bar */}
      {owner && (
        <div
          data-testid={`tile-owner-marker-${space.index}`}
          title={`Owned by ${owner.name}${isMortgaged ? ' (Mortgaged)' : ''}`}
          className={`absolute ${ownerStripPosition} z-10 flex items-center gap-0.5 text-[7.5px] sm:text-[8.5px] font-extrabold text-white leading-none pointer-events-none shadow-xs`}
          style={{ backgroundColor: owner.colorHex }}
        >
          <TokenGlyph token={owner.token} className="h-2.5 w-2.5 shrink-0" />
          <span className="truncate max-w-[46px] sm:max-w-[60px]">{owner.name}</span>
        </div>
      )}

      {/* Mortgage Lock Tag */}
      {isMortgaged && (
        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-rose-600/95 border border-white/50 px-1 py-0.5 text-[7.5px] font-black tracking-wider text-white shadow z-10">
          MORT
        </span>
      )}

      <span
        className={`text-[7.5px] sm:text-[8.5px] font-bold leading-[1.08] text-center line-clamp-2 ${
          isLight ? 'text-slate-900' : 'text-slate-100'
        }`}
      >
        {space.name}
      </span>

      {renderSpecialGraphic()}

      {!owner && priceLabel && (
        <span
          className={`rounded px-1 py-0.5 text-[7.5px] sm:text-[8.5px] font-extrabold leading-none ${
            isLight ? 'bg-slate-900/10 text-slate-800' : 'bg-white/10 text-slate-200'
          }`}
        >
          {priceLabel}
        </span>
      )}

      {/* Smooth Framer Motion Gliding Tokens */}
      {playersHere.length > 0 && (
        <div className="absolute inset-0 z-20 flex flex-wrap items-center justify-center gap-0.5 p-0.5 pointer-events-none">
          {playersHere.map((p) => (
            <TokenBadge
              key={p.id}
              player={p}
              compact={playersHere.length > 4}
              isCurrentTurn={p.id === currentPlayerId}
            />
          ))}
        </div>
      )}
    </button>
  );
}
