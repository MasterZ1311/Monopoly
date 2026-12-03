import { motion } from 'framer-motion';
import { Building2, Check, Minus, Plus, X } from 'lucide-react';
import {
  COLOR_GROUP_SPACES,
  getSpace,
  groupHasBuildings,
  groupHasMortgaged,
  hasMonopoly,
  type ColorGroup,
  type Player,
  type PublicGameView,
  type RoomSettings,
  type SpaceIndex,
} from '@monopoly/shared';
import { COLOR_GROUP_STYLE, formatMoney } from '../../utils/tokens';

interface PropertyDrawerProps {
  game: PublicGameView;
  players: Player[];
  youPlayerId: string | null;
  settings: RoomSettings;
  selectedSpaceIndex: SpaceIndex | null;
  onClose: () => void;
  onIntent: (event: string, payload?: Record<string, unknown>) => Promise<boolean>;
}

const GROUP_ORDER: ColorGroup[] = [
  'BROWN',
  'LIGHT_BLUE',
  'PINK',
  'ORANGE',
  'RED',
  'YELLOW',
  'GREEN',
  'DARK_BLUE',
];

export function PropertyDrawer({
  game,
  players,
  youPlayerId,
  settings,
  selectedSpaceIndex,
  onClose,
  onIntent,
}: PropertyDrawerProps) {
  const you = players.find((p) => p.id === youPlayerId) ?? null;
  const isTurnOwner =
    Boolean(you) &&
    game.currentPlayerId === you?.id &&
    (game.phase === 'PRE_ROLL' || game.phase === 'TURN_END_READY');
  const isDebtor = Boolean(you) && game.phase === 'DEBT_RESOLUTION' && game.debt?.debtorId === you?.id;

  const selectedSpace = selectedSpaceIndex !== null ? getSpace(selectedSpaceIndex) : null;
  const selectedPropState = selectedSpaceIndex !== null ? game.properties[selectedSpaceIndex] : undefined;
  const selectedOwner = selectedPropState?.ownerId
    ? players.find((p) => p.id === selectedPropState.ownerId)
    : null;

  const myOwnedIndices = you
    ? Object.values(game.properties)
        .filter((p) => p.ownerId === you.id)
        .map((p) => p.spaceIndex)
    : [];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
    >
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
        className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-slate-900 text-slate-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold text-white">Properties & Title Deeds</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-5">
          {/* Inspected Tile Card */}
          {selectedSpace && (
            <div className="rounded-2xl border border-slate-700 bg-slate-950/80 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Selected Space #{selectedSpace.index}
                </span>
                {selectedOwner && (
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                    style={{ backgroundColor: selectedOwner.colorHex }}
                  >
                    Owner: {selectedOwner.name}
                  </span>
                )}
              </div>
              {selectedSpace.type === 'PROPERTY' && (
                <div
                  className="rounded-lg px-3 py-1 text-xs font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: COLOR_GROUP_STYLE[selectedSpace.colorGroup].hex,
                    color: COLOR_GROUP_STYLE[selectedSpace.colorGroup].textHex,
                  }}
                >
                  {COLOR_GROUP_STYLE[selectedSpace.colorGroup].label}
                </div>
              )}
              <div className="text-base font-extrabold text-white">{selectedSpace.name}</div>
              {selectedSpace.type === 'PROPERTY' && (
                <div className="grid grid-cols-3 gap-1.5 pt-1 text-[11px] text-slate-300">
                  <div>Base: ${selectedSpace.rents[0]}</div>
                  <div>1H: ${selectedSpace.rents[1]}</div>
                  <div>2H: ${selectedSpace.rents[2]}</div>
                  <div>3H: ${selectedSpace.rents[3]}</div>
                  <div>4H: ${selectedSpace.rents[4]}</div>
                  <div className="font-bold text-amber-300">Hotel: ${selectedSpace.rents[5]}</div>
                  <div className="col-span-3 text-slate-400 pt-1">
                    Price ${selectedSpace.price} · House ${selectedSpace.houseCost} · Mortgage ${selectedSpace.mortgageValue}
                  </div>
                </div>
              )}
              {selectedSpace.type === 'RAILROAD' && (
                <div className="text-xs text-slate-300">
                  Rent: $25 / $50 / $100 / $200 · Price $200 · Mortgage $100
                </div>
              )}
              {selectedSpace.type === 'UTILITY' && (
                <div className="text-xs text-slate-300">
                  Rent: 4× dice (1 owned) or 10× dice (2 owned) · Price $150 · Mortgage $75
                </div>
              )}
            </div>
          )}

          {/* Your Owned Properties by Color Group */}
          {you && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-semibold uppercase tracking-wider">Your Portfolio</span>
                <span>
                  Bank: {game.bankHouses}H · {game.bankHotels}Ht
                </span>
              </div>

              {myOwnedIndices.length === 0 && (
                <p className="text-xs text-slate-500">You do not own any properties yet.</p>
              )}

              {GROUP_ORDER.map((group) => {
                const indices = COLOR_GROUP_SPACES[group];
                const ownedInGroup = indices.filter((idx) => game.properties[idx]?.ownerId === you.id);
                if (ownedInGroup.length === 0) return null;

                const isMonopoly = hasMonopoly(game.properties, you.id, group);
                const anyMortgaged = groupHasMortgaged(game.properties, group);
                const anyBuildings = groupHasBuildings(game.properties, group);
                const houseValues = indices.map((idx) => game.properties[idx]?.houses ?? 0);
                const minHouses = Math.min(...houseValues);
                const maxHouses = Math.max(...houseValues);
                const style = COLOR_GROUP_STYLE[group];

                return (
                  <div key={group} className="rounded-2xl border border-slate-800 bg-slate-950/60 overflow-hidden">
                    <div
                      className="flex items-center justify-between px-3.5 py-2 text-xs font-bold"
                      style={{ backgroundColor: style.hex, color: style.textHex }}
                    >
                      <span>{style.label}</span>
                      {isMonopoly && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px]">
                          <Check className="h-3 w-3" />
                          Full Monopoly
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-slate-800/80">
                      {ownedInGroup.map((idx) => {
                        const sp = getSpace(idx);
                        const prop = game.properties[idx];
                        if (!prop || sp.type !== 'PROPERTY') return null;

                        const unmortgageCost = sp.mortgageValue + Math.ceil(sp.mortgageValue * 0.1);
                        const canBuild =
                          isTurnOwner &&
                          isMonopoly &&
                          !anyMortgaged &&
                          prop.houses < 5 &&
                          you.cash >= sp.houseCost &&
                          (!settings.evenBuildRule || prop.houses === minHouses);

                        const canSell =
                          (isTurnOwner || isDebtor) &&
                          prop.houses > 0 &&
                          (!settings.evenBuildRule || prop.houses === maxHouses);

                        const canMortgage =
                          (isTurnOwner || isDebtor) && !prop.mortgaged && !anyBuildings;
                        const canUnmortgage =
                          isTurnOwner && prop.mortgaged && you.cash >= unmortgageCost;

                        return (
                          <div key={idx} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{sp.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {prop.mortgaged
                                  ? 'Mortgaged'
                                  : prop.houses === 5
                                    ? 'Hotel'
                                    : prop.houses > 0
                                      ? `${prop.houses} House${prop.houses > 1 ? 's' : ''}`
                                      : 'Unimproved'}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isMonopoly && (
                                <>
                                  <button
                                    type="button"
                                    disabled={!canSell}
                                    onClick={() => void onIntent('build:sell_house', { spaceIndex: idx })}
                                    title={`Sell building (+$${Math.floor(sp.houseCost / 2)})`}
                                    className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 disabled:opacity-30"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!canBuild}
                                    onClick={() => void onIntent('build:house', { spaceIndex: idx })}
                                    title={`Build ($${sp.houseCost})`}
                                    className="rounded-lg bg-emerald-500 p-1.5 text-slate-950 hover:bg-emerald-400 disabled:opacity-30"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                              {!prop.mortgaged ? (
                                <button
                                  type="button"
                                  disabled={!canMortgage}
                                  onClick={() => void onIntent('property:mortgage', { spaceIndex: idx })}
                                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-30"
                                >
                                  Mortgage +${sp.mortgageValue}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canUnmortgage}
                                  onClick={() => void onIntent('property:unmortgage', { spaceIndex: idx })}
                                  className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-30"
                                >
                                  Unmortgage ${unmortgageCost}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Railroads & Utilities */}
              {myOwnedIndices
                .filter((idx) => {
                  const t = getSpace(idx).type;
                  return t === 'RAILROAD' || t === 'UTILITY';
                })
                .map((idx) => {
                  const sp = getSpace(idx);
                  const prop = game.properties[idx];
                  if (!prop || (sp.type !== 'RAILROAD' && sp.type !== 'UTILITY')) return null;
                  const unmortgageCost = sp.mortgageValue + Math.ceil(sp.mortgageValue * 0.1);
                  const canMortgage = (isTurnOwner || isDebtor) && !prop.mortgaged;
                  const canUnmortgage = isTurnOwner && prop.mortgaged && you.cash >= unmortgageCost;

                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">{sp.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {sp.type === 'RAILROAD' ? 'Railroad' : 'Utility'}
                        </div>
                      </div>
                      {!prop.mortgaged ? (
                        <button
                          type="button"
                          disabled={!canMortgage}
                          onClick={() => void onIntent('property:mortgage', { spaceIndex: idx })}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-30"
                        >
                          Mortgage +${sp.mortgageValue}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canUnmortgage}
                          onClick={() => void onIntent('property:unmortgage', { spaceIndex: idx })}
                          className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-30"
                        >
                          Unmortgage ${unmortgageCost}
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
