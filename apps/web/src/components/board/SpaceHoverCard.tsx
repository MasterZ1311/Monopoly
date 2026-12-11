import {
  getSpace,
  MEGA_BOARD_SPACES,
  ULTIMATE_BOARD_SPACES,
  type MegaVariant,
  type Player,
  type PropertyState,
  type SpaceIndex,
} from '@monopoly/shared';
import {
  COLOR_GROUP_STYLE,
  MEGA_COLOR_GROUP_STYLE,
  ULTIMATE_COLOR_GROUP_STYLE,
  formatMoney,
} from '../../utils/tokens';

interface SpaceHoverCardProps {
  mode: 'CLASSIC' | 'MEGA';
  megaVariant?: MegaVariant;
  spaceIndex: SpaceIndex | null;
  propState?: PropertyState & { hasDepot?: boolean };
  owner?: Pick<Player, 'id' | 'name' | 'colorHex'>;
  freeParkingPot?: number;
  megaVaultPot?: number;
}

function getSpaceIconSrc(space: { type: string; index: number; name?: string }): string | null {
  switch (space.type) {
    case 'CORNER_GO':
      return '/assets/images/icons/go.svg';
    case 'CORNER_JAIL':
      return '/assets/images/icons/jail.svg';
    case 'CORNER_FREE_PARKING':
      return '/assets/images/icons/free-parking.svg';
    case 'CORNER_GO_TO_JAIL':
      return '/assets/images/icons/go-to-jail.svg';
    case 'TAX':
      return '/assets/images/icons/tax.svg';
    case 'RAILROAD':
      return '/assets/images/icons/railroad.svg';
    case 'TRANSIT_HUB':
    case 'INNER_HUB':
    case 'CORNER_SUBWAY':
      return '/assets/images/icons/transit-hub.svg';
    case 'CORNER_VAULT':
    case 'MEGA_VAULT':
      return '/assets/images/icons/mega-vault.svg';
    case 'UTILITY':
      return space.index === 12 ||
        space.name?.toLowerCase().includes('grid') ||
        space.name?.toLowerCase().includes('electric')
        ? '/assets/images/icons/electric.svg'
        : '/assets/images/icons/water.svg';
    default:
      return null;
  }
}

export function SpaceHoverCard({
  mode,
  megaVariant = 'POLYGON_81',
  spaceIndex,
  propState,
  owner,
  freeParkingPot = 0,
  megaVaultPot = 0,
}: SpaceHoverCardProps) {
  if (spaceIndex === null) return null;

  const isMega = mode === 'MEGA';
  const cur = isMega ? '₹' : '$';
  const isUltimate = isMega && megaVariant === 'ULTIMATE_120';
  const space = isUltimate
    ? ULTIMATE_BOARD_SPACES[spaceIndex]
    : isMega
      ? MEGA_BOARD_SPACES[spaceIndex]
      : getSpace(spaceIndex);
  if (!space) return null;

  const houses = propState?.houses ?? 0;
  const mortgaged = propState?.mortgaged ?? false;
  const hasDepot = propState?.hasDepot ?? false;
  const iconSrc = getSpaceIconSrc(space);

  let headerBg = '#1E293B';
  let headerText = '#F8FAFC';
  let subtitle = space.type.replace(/_/g, ' ');

  if (!isMega && space.type === 'PROPERTY') {
    const st = COLOR_GROUP_STYLE[space.colorGroup];
    headerBg = st.hex;
    headerText = st.textHex;
    subtitle = `${st.label} District`;
  } else if (isUltimate && space.type === 'STREET') {
    const st = ULTIMATE_COLOR_GROUP_STYLE[space.colorGroup];
    headerBg = st.hex;
    headerText = st.textHex;
    subtitle = `${st.label} · ${space.track} Track`;
  } else if (isUltimate && 'track' in space) {
    subtitle = `${space.track} Track · ${space.type.replace(/_/g, ' ')}`;
  } else if (isMega && space.type === 'CITY') {
    const st = MEGA_COLOR_GROUP_STYLE[space.colorGroup];
    headerBg = st.hex;
    headerText = st.textHex;
    subtitle = `${st.label} · ${space.ring === 'INNER_PENTAGON' ? 'Inner Pentagon' : 'Outer Heptagon'}`;
  } else if (isMega && 'ring' in space) {
    subtitle = `${space.ring === 'INNER_PENTAGON' ? 'Inner Pentagon' : 'Outer Heptagon'} · ${space.type.replace(/_/g, ' ')}`;
  }

  return (
    <div
      data-testid="space-hover-card"
      className="pointer-events-none w-64 rounded-2xl border border-slate-700/90 bg-slate-950/95 text-slate-100 shadow-2xl backdrop-blur-md overflow-hidden animate-float-pop"
    >
      {/* Header Band */}
      <div
        className="flex items-center justify-between gap-2 px-3.5 py-2.5"
        style={{ backgroundColor: headerBg, color: headerText }}
      >
        <div className="min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-85">
            #{space.index} · {subtitle}
          </div>
          <div className="truncate text-sm font-black leading-tight">{space.name}</div>
        </div>
        {iconSrc && (
          <img
            src={iconSrc}
            alt=""
            className="h-8 w-8 shrink-0 rounded-lg bg-white/85 p-1 shadow-xs object-contain"
          />
        )}
      </div>

      <div className="p-3 space-y-2 text-[11px]">
        {/* Ownership & Status Row */}
        {'price' in space && (
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <span className="font-bold text-emerald-400">
              Price: {formatMoney(space.price, cur)}
            </span>
            {owner ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white border border-slate-700">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: owner.colorHex }}
                />
                {owner.name}
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-slate-400">Unowned</span>
            )}
          </div>
        )}

        {(mortgaged || houses > 0 || hasDepot) && (
          <div className="flex flex-wrap gap-1.5">
            {mortgaged && (
              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                MORTGAGED ({cur}0 Rent)
              </span>
            )}
            {houses > 0 && houses <= 4 && (
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                {houses} House{houses > 1 ? 's' : ''}
              </span>
            )}
            {houses === 5 && (
              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                1 Hotel
              </span>
            )}
            {houses === 6 && (
              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                Skyscraper
              </span>
            )}
            {hasDepot && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                Transit Depot (2×)
              </span>
            )}
          </div>
        )}

        {/* Classic Property Rents */}
        {!isMega && space.type === 'PROPERTY' && (
          <div className="space-y-1">
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-slate-300">
              <span>Base Rent</span>
              <span className="text-right font-mono font-bold">{formatMoney(space.rents[0])}</span>
              <span>Monopoly (2×)</span>
              <span className="text-right font-mono font-bold">{formatMoney(space.rents[0] * 2)}</span>
              <span>1 House</span>
              <span className="text-right font-mono font-bold">{formatMoney(space.rents[1])}</span>
              <span>2 Houses</span>
              <span className="text-right font-mono font-bold">{formatMoney(space.rents[2])}</span>
              <span>3 Houses</span>
              <span className="text-right font-mono font-bold">{formatMoney(space.rents[3])}</span>
              <span>4 Houses</span>
              <span className="text-right font-mono font-bold">{formatMoney(space.rents[4])}</span>
              <span className="text-rose-300 font-semibold">Hotel</span>
              <span className="text-right font-mono font-bold text-rose-300">{formatMoney(space.rents[5])}</span>
            </div>
            <div className="flex justify-between border-t border-slate-800 pt-1.5 text-[10px] text-slate-400">
              <span>House: {formatMoney(space.houseCost)}</span>
              <span>Mortgage: {formatMoney(space.mortgageValue)}</span>
            </div>
          </div>
        )}

        {/* Mega City / Ultimate Street Rents */}
        {isMega && (space.type === 'CITY' || space.type === 'STREET') && (
          <div className="space-y-1">
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-slate-300">
              <span>Base / Monopoly</span>
              <span className="text-right font-mono font-bold">
                {formatMoney(space.rents[0], cur)} / {formatMoney(space.rents[0] * 2, cur)}
              </span>
              <span>1H / 2H</span>
              <span className="text-right font-mono font-bold">
                {formatMoney(space.rents[1], cur)} / {formatMoney(space.rents[2], cur)}
              </span>
              <span>3H / 4H</span>
              <span className="text-right font-mono font-bold">
                {formatMoney(space.rents[3], cur)} / {formatMoney(space.rents[4], cur)}
              </span>
              <span className="text-rose-300 font-semibold">Hotel</span>
              <span className="text-right font-mono font-bold text-rose-300">{formatMoney(space.rents[5], cur)}</span>
              <span className="text-sky-300 font-semibold">Skyscraper</span>
              <span className="text-right font-mono font-bold text-sky-300">{formatMoney(space.rents[6], cur)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-800 pt-1.5 text-[10px] text-slate-400">
              <span>Build: {formatMoney(space.houseCost, cur)}</span>
              <span>Mortgage: {formatMoney(space.mortgageValue, cur)}</span>
            </div>
          </div>
        )}

        {/* Railroad / Transit Hub / Cab Company */}
        {(space.type === 'RAILROAD' || space.type === 'TRANSIT_HUB' || space.type === 'CAB_COMPANY') && (
          <div className="space-y-1 text-slate-300">
            <div className="flex justify-between">
              <span>Rent (by # owned)</span>
            </div>
            <div className="font-mono font-bold text-white">
              {space.rents.map((r) => formatMoney(r, cur)).join(' · ')}
            </div>
            {space.type === 'TRANSIT_HUB' && (
              <div className="text-[10px] text-sky-300">
                Radial Bridge to Inner Pentagon · Depot ({cur}500) = 2× Rent
              </div>
            )}
            {space.type === 'RAILROAD' && isUltimate && (
              <div className="text-[10px] text-sky-300">
                Cross-Track Railway Station (switch on Even rolls!) · Depot = 2× Rent
              </div>
            )}
            {space.type === 'CAB_COMPANY' && (
              <div className="text-[10px] text-amber-300">
                Indian Cab Co. · +{cur}30 ride bonuses & escalating monopoly rent
              </div>
            )}
          </div>
        )}

        {/* Utility */}
        {space.type === 'UTILITY' && (
          <p className="text-slate-300 leading-relaxed">
            {isUltimate
              ? 'Rent scales from 4× up to 120× dice roll across all 8 Utilities!'
              : isMega
                ? 'Rent is 50× dice (1 owned), 120× (2 owned), or 250× (3+ owned).'
                : 'Rent is 4× dice total if 1 utility owned, or 10× dice total if both owned.'}
          </p>
        )}

        {/* Tax */}
        {space.type === 'TAX' && (
          <p className="text-rose-300 font-semibold">
            Pay {formatMoney(space.amount, cur)}{' '}
            {isUltimate
              ? 'into Free Parking Pot.'
              : isMega
                ? 'into Central Mega Vault.'
                : 'to the Bank.'}
          </p>
        )}

        {/* Special / Corner descriptions */}
        {space.type === 'CORNER_GO' && (
          <p className="text-emerald-300">
            Collect {isUltimate ? '₹200 (₹400 exact landing)' : isMega ? '₹500 (₹1,000 exact landing)' : '$200'} salary when passing or landing.
          </p>
        )}
        {space.type === 'CORNER_PAY_DAY' && (
          <p className="text-emerald-300">
            Outer Track Pay Day: Pass on Odd = +₹300, Even = +₹400, Land exact = +₹400!
          </p>
        )}
        {space.type === 'CORNER_BONUS' && (
          <p className="text-emerald-300">
            Inner Track Bonus: Pass = +₹250, Land exact = +₹300!
          </p>
        )}
        {space.type === 'CORNER_SUBWAY' && (
          <p className="text-sky-300">
            Metro Hub: On your next turn, warp to ANY space on the 120-space board!
          </p>
        )}
        {space.type === 'CORNER_STOCK_EXCHANGE' && (
          <p className="text-amber-300">
            Dalal Street Exchange: Collect ₹200 dividend payout!
          </p>
        )}
        {space.type === 'CORNER_SQUEEZE_PLAY' && (
          <p className="text-rose-300">
            Squeeze Play: Roll 2 dice — collect ₹50 (5-9), ₹100 (3,4,10,11), or ₹200 (2,12) from EVERY player!
          </p>
        )}
        {space.type === 'CORNER_ROLL_THREE' && (
          <p className="text-indigo-300">
            Roll Three: Draw a 3-number ticket and earn +₹50 / +₹200 / +₹1,000 when dice match!
          </p>
        )}
        {space.type === 'HOLLAND_TUNNEL' && (
          <p className="text-cyan-300">
            Atal Tunnel: Instant warp directly between Outer Track (#14) and Inner Track (#115)!
          </p>
        )}
        {space.type === 'REVERSE_DIRECTION' && (
          <p className="text-amber-300">
            Reverse Direction: Reverses your movement direction along the track!
          </p>
        )}
        {space.type === 'BUS_TICKET' && (
          <p className="text-sky-300">
            Draw a Bus Ticket (spend before rolling to travel 1-6 steps or jump to any Railway Station).
          </p>
        )}
        {space.type === 'BIRTHDAY_GIFT' && (
          <p className="text-pink-300">
            Happy Birthday! Choose between +₹100 Cash or +1 Bus Ticket.
          </p>
        )}
        {space.type === 'AUCTION_SPACE' && (
          <p className="text-amber-300">
            Auction Corner: Choose ANY unowned deed on the board to put straight up for auction!
          </p>
        )}
        {space.type === 'TAX_REFUND' && (
          <p className="text-emerald-300">
            Tax Refund: Collect 50% of the Free Parking Pot ({formatMoney(Math.floor(freeParkingPot / 2), cur)})!
          </p>
        )}
        {space.type === 'CORNER_JAIL' && (
          <p className="text-amber-300">
            Just Visiting is safe. In Jail: pay {isUltimate ? '₹50' : isMega ? '₹250' : '$50'} or roll doubles.
          </p>
        )}
        {space.type === 'CORNER_FREE_PARKING' && (
          <p className="text-slate-300">
            {freeParkingPot > 0
              ? `Free Parking Pot: ${formatMoney(freeParkingPot, cur)}`
              : 'Safe resting space.'}
          </p>
        )}
        {space.type === 'CORNER_VAULT' && (
          <p className="text-amber-300 font-semibold">
            Collect the Central Mega Vault Jackpot ({formatMoney(megaVaultPot, cur)})!
          </p>
        )}
        {space.type === 'CORNER_GO_TO_JAIL' && (
          <p className="text-rose-300">Move directly to Jail. Do not pass GO.</p>
        )}
        {space.type === 'CHANCE' && <p className="text-orange-300">Draw a Chance card.</p>}
        {space.type === 'COMMUNITY_CHEST' && <p className="text-sky-300">Draw a Community Chest card.</p>}
        {space.type === 'ACTION_CARD' && <p className="text-violet-300">Draw a secret Action Card (max 3 in hand).</p>}
        {space.type === 'INNER_HUB' && (
          <p className="text-amber-300">
            VIP Pentagon Transit Hub. {space.index === 56 ? 'Passing awards +₹1,000 VIP Lap Bonus!' : 'Bridge back to Outer Heptagon.'}
          </p>
        )}
        {space.type === 'CORNER_EXCHANGE' && (
          <p className="text-emerald-300">Dalal Street Exchange: +₹200 dividend bonus.</p>
        )}
        {space.type === 'CORNER_RESERVE' && (
          <p className="text-emerald-300">Reserve Bank Vault: Collect +₹300 stimulus.</p>
        )}
        {space.type === 'CORNER_CHANCE' && (
          <p className="text-orange-300">Mega Chance Pavilion: +₹200 travel stipend + Chance card.</p>
        )}
      </div>
    </div>
  );
}
