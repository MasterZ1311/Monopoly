import type { BoardSpace, Player, PropertyState } from '@monopoly/shared';
import { COLOR_GROUP_STYLE, TOKEN_META } from '../../utils/tokens';
import { TokenIconBadge, TokenGlyph } from '../TokenIconBadge';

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
  freeParkingPot?: number;
  isSelected?: boolean;
  onSelect: (spaceIndex: number) => void;
}

function TokenBadge({ player, compact = false }: { player: Player; compact?: boolean }) {
  const meta = TOKEN_META[player.token];
  return (
    <div data-testid={`player-token-${player.id}`}>
      <TokenIconBadge
        token={player.token}
        colorHex={player.colorHex}
        size={compact ? 'xs' : 'sm'}
        title={`${player.name} (${meta.label})`}
      />
    </div>
  );
}

export function BoardSpaceTile({
  space,
  propState,
  owner,
  playersHere,
  freeParkingPot = 0,
  isSelected = false,
  onSelect,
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

  const renderBuildings = () => {
    if (houses === 0) return null;
    if (houses === 5) {
      return (
        <span
          title="Hotel"
          className="inline-block h-2.5 w-3.5 rounded-xs bg-rose-600 border border-white/80 shadow-xs"
        />
      );
    }
    return (
      <span className="flex items-center gap-0.5">
        {Array.from({ length: houses }).map((_, i) => (
          <span
            key={i}
            title={`${houses} House(s)`}
            className="inline-block h-2 w-2 rounded-xs bg-emerald-600 border border-white/80 shadow-xs"
          />
        ))}
      </span>
    );
  };

  // Special Jail Corner (space 10): separate In Jail inner box vs Just Visiting outer rim
  if (space.index === 10) {
    const inJailPlayers = playersHere.filter((p) => p.inJail);
    const visitingPlayers = playersHere.filter((p) => !p.inJail);

    return (
      <button
        type="button"
        data-testid="board-space-10"
        onClick={() => onSelect(10)}
        style={{ gridColumn: col, gridRow: row }}
        className={`relative flex flex-col justify-between border border-slate-700/40 bg-[#DCEAD7] text-slate-900 p-1 overflow-hidden text-left transition hover:brightness-95 ${
          isSelected ? 'ring-2 ring-inset ring-amber-500' : ''
        }`}
      >
        <div className="flex w-full justify-end">
          <div className="flex flex-col items-center justify-center border-b-2 border-l-2 border-orange-600/80 bg-orange-400/90 px-1.5 py-1 min-w-[58%] min-h-[58%]">
            <img
              src="/assets/images/icons/jail.svg"
              alt=""
              className="h-4 w-4 sm:h-5 sm:w-5 mb-0.5 object-contain"
            />
            <span className="text-[8px] sm:text-[9px] font-extrabold uppercase tracking-tight text-slate-950">
              In Jail
            </span>
            <div className="mt-0.5 flex flex-wrap items-center justify-center gap-0.5">
              {inJailPlayers.map((p) => (
                <TokenBadge key={p.id} player={p} compact={inJailPlayers.length > 3} />
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-end justify-between w-full gap-1">
          <span className="text-[8px] font-bold uppercase text-slate-700 leading-none">
            Visiting
          </span>
          <div className="flex flex-wrap gap-0.5 justify-end">
            {visitingPlayers.map((p) => (
              <TokenBadge key={p.id} player={p} compact={visitingPlayers.length > 3} />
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
        ? 'GO'
        : space.index === 20
          ? 'FREE PARKING'
          : 'GO TO JAIL';

    return (
      <button
        type="button"
        data-testid={`board-space-${space.index}`}
        onClick={() => onSelect(space.index)}
        style={{ gridColumn: col, gridRow: row }}
        className={`relative flex flex-col items-center justify-between border border-slate-700/40 bg-[#D3E4CD] text-slate-900 p-1 overflow-hidden transition hover:brightness-95 ${
          isSelected ? 'ring-2 ring-inset ring-amber-500' : ''
        }`}
      >
        <span className="text-[8px] sm:text-[10px] font-extrabold tracking-tight text-slate-800 text-center leading-tight">
          {cornerLabel}
        </span>
        <img
          src={cornerIconSrc}
          alt=""
          className="h-6 w-6 sm:h-8 sm:w-8 object-contain drop-shadow-xs"
        />
        {space.index === 20 && freeParkingPot > 0 && (
          <span className="rounded bg-emerald-700 px-1 text-[8px] font-bold text-white">
            ${freeParkingPot}
          </span>
        )}
        {space.index === 0 && (
          <span className="text-[7px] sm:text-[8px] font-semibold text-emerald-800">+$200</span>
        )}
        {playersHere.length > 0 && (
          <div className="absolute inset-0 flex flex-wrap items-center justify-center gap-0.5 p-1 bg-black/5">
            {playersHere.map((p) => (
              <TokenBadge key={p.id} player={p} compact={playersHere.length > 4} />
            ))}
          </div>
        )}
      </button>
    );
  }

  // Edge tiles
  const barPositionClass =
    side === 'BOTTOM'
      ? 'top-0 left-0 right-0 h-2.5 sm:h-3'
      : side === 'TOP'
        ? 'bottom-0 left-0 right-0 h-2.5 sm:h-3'
        : side === 'LEFT'
          ? 'top-0 bottom-0 right-0 w-2.5 sm:w-3'
          : 'top-0 bottom-0 left-0 w-2.5 sm:w-3';

  const contentPaddingClass =
    side === 'BOTTOM'
      ? 'pt-3 pb-1 px-0.5'
      : side === 'TOP'
        ? 'pb-3 pt-1 px-0.5'
        : side === 'LEFT'
          ? 'pr-3 pl-0.5 py-0.5'
          : 'pl-3 pr-0.5 py-0.5';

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
          className="h-4 w-4 sm:h-5 sm:w-5 object-contain drop-shadow-xs"
        />
      );
    }
    if (space.type === 'CHANCE') {
      return (
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-amber-500/20 border border-amber-600/40 text-amber-700 text-[11px] font-black">
          ?
        </span>
      );
    }
    if (space.type === 'COMMUNITY_CHEST') {
      return (
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-sky-500/20 border border-sky-600/40 text-sky-700 text-[10px] font-black">
          CC
        </span>
      );
    }
    return null;
  };

  const ownerMarkerClass =
    side === 'TOP'
      ? 'top-0.5 inset-x-0.5 justify-center'
      : side === 'LEFT'
        ? 'bottom-0.5 left-0.5 max-w-[78%] justify-start'
        : side === 'RIGHT'
          ? 'bottom-0.5 right-0.5 max-w-[78%] justify-end'
          : 'bottom-0.5 inset-x-0.5 justify-center';

  const ownedPaddingAdjustment = owner
    ? side === 'TOP'
      ? 'pt-4'
      : 'pb-4'
    : '';

  return (
    <button
      type="button"
      data-testid={`board-space-${space.index}`}
      onClick={() => onSelect(space.index)}
      style={{
        gridColumn: col,
        gridRow: row,
        ...(owner && !isMortgaged ? { backgroundColor: `${owner.colorHex}18` } : {}),
        ...(owner ? { boxShadow: `inset 0 0 0 2px ${owner.colorHex}` } : {}),
      }}
      className={`relative flex flex-col items-center justify-between border border-slate-700/45 text-slate-900 overflow-hidden transition hover:brightness-95 hover:z-10 ${
        isMortgaged ? 'bg-slate-300/95 opacity-85' : 'bg-[#F8F5EE]'
      } ${contentPaddingClass} ${ownedPaddingAdjustment} ${isSelected ? 'ring-2 ring-inset ring-amber-500 z-10' : ''}`}
    >
      {/* Color Group Band */}
      {colorStyle && (
        <div
          className={`absolute ${barPositionClass} flex items-center justify-center border-b border-slate-900/25 shadow-xs`}
          style={{ backgroundColor: colorStyle.hex }}
        >
          {renderBuildings()}
        </div>
      )}

      {/* High-Visibility 2D Ownership Marker */}
      {owner && (
        <div
          data-testid={`tile-owner-marker-${space.index}`}
          title={`Owned by ${owner.name}${isMortgaged ? ' (Mortgaged)' : ''}`}
          className={`absolute ${ownerMarkerClass} z-10 inline-flex items-center gap-0.5 rounded-full border border-white/90 px-1.5 py-0.5 text-[8px] sm:text-[9px] font-extrabold text-white shadow-sm leading-none pointer-events-none`}
          style={{ backgroundColor: owner.colorHex }}
        >
          <TokenGlyph token={owner.token} className="h-2.5 w-2.5 shrink-0" />
          <span className="truncate max-w-[44px] sm:max-w-[58px]">{owner.name}</span>
        </div>
      )}

      {/* Mortgage Badge */}
      {isMortgaged && (
        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-rose-700/95 border border-white/60 px-1.5 py-0.5 text-[8px] font-black tracking-wider text-white shadow z-10">
          MORT
        </span>
      )}

      <span className="text-[7.5px] sm:text-[9px] font-bold leading-[1.08] text-center line-clamp-2 text-slate-900">
        {space.name}
      </span>

      {renderSpecialGraphic()}

      {priceLabel && (
        <span className="rounded bg-slate-900/10 px-1 py-0.5 text-[7.5px] sm:text-[8.5px] font-extrabold text-slate-800 leading-none">
          {priceLabel}
        </span>
      )}

      {/* Tokens on this space */}
      {playersHere.length > 0 && (
        <div className="absolute inset-0 z-20 flex flex-wrap items-center justify-center gap-0.5 p-0.5 pointer-events-none">
          {playersHere.map((p) => (
            <TokenBadge key={p.id} player={p} compact={playersHere.length > 4} />
          ))}
        </div>
      )}
    </button>
  );
}
