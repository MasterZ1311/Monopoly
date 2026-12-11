import { motion } from 'framer-motion';
import { Building2, Check, Minus, Plus, TrainFront, X, Zap } from 'lucide-react';
import {
  getCanonicalDeedIndex,
  getMegaSpace,
  getUltimateSpace,
  type MegaPlayerState,
  type RoomSettings,
  type SpaceIndex,
  type UltimatePlayerState,
} from '@monopoly/shared';
import {
  getAnySpaceInfo,
  getMegaBuildCosts,
  getMegaDepotCost,
  getMegaGroupKeys,
  getMegaGroupStatus,
  type PublicMegaGameView,
  type PublicUltimateGameView,
} from '../../utils/megaTypes';
import {
  MEGA_COLOR_GROUP_STYLE,
  ULTIMATE_COLOR_GROUP_STYLE,
  formatMoney,
} from '../../utils/tokens';

interface MegaPropertyDrawerProps {
  game: PublicMegaGameView | PublicUltimateGameView;
  players: Array<MegaPlayerState | UltimatePlayerState>;
  youPlayerId: string | null;
  settings: RoomSettings;
  selectedSpaceIndex: SpaceIndex | null;
  onClose: () => void;
  onIntent: (event: string, payload?: Record<string, unknown>) => Promise<boolean>;
}

export function MegaPropertyDrawer({
  game,
  players,
  youPlayerId,
  settings,
  selectedSpaceIndex,
  onClose,
  onIntent,
}: MegaPropertyDrawerProps) {
  const isUltimate = 'variant' in game && game.variant === 'ULTIMATE_120';
  const megaVariant = isUltimate ? 'ULTIMATE_120' : 'POLYGON_81';
  const depotCost = getMegaDepotCost(megaVariant);

  const you = players.find((p) => p.id === youPlayerId) ?? null;
  const isTurnOwner =
    Boolean(you) &&
    game.currentPlayerId === you?.id &&
    (game.phase === 'PRE_ROLL' || game.phase === 'TURN_END_READY');
  const isDebtor =
    Boolean(you) && game.phase === 'DEBT_RESOLUTION' && game.debt?.debtorId === you?.id;

  const selectedCanonicalIdx =
    selectedSpaceIndex !== null
      ? isUltimate
        ? getCanonicalDeedIndex(selectedSpaceIndex)
        : selectedSpaceIndex
      : null;
  const selectedSpace =
    selectedSpaceIndex !== null
      ? isUltimate
        ? getUltimateSpace(selectedSpaceIndex)
        : getMegaSpace(selectedSpaceIndex)
      : null;
  const selectedInfo =
    selectedCanonicalIdx !== null ? getAnySpaceInfo('MEGA', megaVariant, selectedCanonicalIdx) : null;
  const selectedPropState =
    selectedCanonicalIdx !== null ? game.properties[selectedCanonicalIdx] : undefined;
  const selectedOwner = selectedPropState?.ownerId
    ? players.find((p) => p.id === selectedPropState.ownerId)
    : null;

  const groupKeys = getMegaGroupKeys(megaVariant);
  const myOwnedEntries = you
    ? Object.values(game.properties).filter((p) => p.ownerId === you.id)
    : [];

  const nonCityIndices = myOwnedEntries
    .map((p) => p.spaceIndex)
    .filter((idx) => {
      const sp = isUltimate ? getUltimateSpace(idx) : getMegaSpace(idx);
      return sp.type !== 'CITY' && sp.type !== 'STREET';
    });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-slate-900 text-slate-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-white leading-tight">
                {isUltimate ? 'Ultimate Title Deeds' : 'Mega Title Deeds'}
              </h2>
              <p className="text-[11px] text-slate-400">
                Build Houses, Hotels, Skyscrapers & Transit Depots
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close property drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-5">
          {/* Inspected Space Title Deed Card */}
          {selectedSpace && selectedInfo && (
            <div className="rounded-2xl border border-slate-700 bg-slate-950/85 overflow-hidden shadow-lg">
              <div
                className="flex items-center justify-between gap-2 px-4 py-2.5"
                style={{
                  backgroundColor: selectedInfo.badgeHex ?? '#1E293B',
                  color: selectedInfo.badgeTextHex ?? '#F8FAFC',
                }}
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-85">
                    Space #{selectedSpace.index} ·{' '}
                    {'track' in selectedSpace
                      ? `${selectedSpace.track} Track`
                      : selectedSpace.ring === 'INNER_PENTAGON'
                        ? 'VIP Inner Pentagon'
                        : 'Outer Heptagon'}
                  </div>
                  <div className="truncate text-base font-black">{selectedSpace.name}</div>
                </div>
                {selectedOwner ? (
                  <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: selectedOwner.colorHex }}
                    />
                    {selectedOwner.name}
                  </span>
                ) : (
                  'price' in selectedSpace && (
                    <span className="shrink-0 rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold">
                      Unowned
                    </span>
                  )
                )}
              </div>

              <div className="p-4 space-y-2.5 text-xs">
                {(selectedSpace.type === 'CITY' || selectedSpace.type === 'STREET') && (
                  <>
                    <div className="grid grid-cols-3 gap-1.5 text-[11px] text-slate-300">
                      <div className="rounded-lg bg-slate-900/90 px-2 py-1">
                        Base: <strong className="text-white">{formatMoney(selectedSpace.rents[0], '₹')}</strong>
                      </div>
                      <div className="rounded-lg bg-slate-900/90 px-2 py-1">
                        1H: <strong className="text-white">{formatMoney(selectedSpace.rents[1], '₹')}</strong>
                      </div>
                      <div className="rounded-lg bg-slate-900/90 px-2 py-1">
                        2H: <strong className="text-white">{formatMoney(selectedSpace.rents[2], '₹')}</strong>
                      </div>
                      <div className="rounded-lg bg-slate-900/90 px-2 py-1">
                        3H: <strong className="text-white">{formatMoney(selectedSpace.rents[3], '₹')}</strong>
                      </div>
                      <div className="rounded-lg bg-slate-900/90 px-2 py-1">
                        4H: <strong className="text-white">{formatMoney(selectedSpace.rents[4], '₹')}</strong>
                      </div>
                      <div className="rounded-lg bg-slate-900/90 px-2 py-1">
                        Hotel: <strong className="text-amber-300">{formatMoney(selectedSpace.rents[5], '₹')}</strong>
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px]">
                      <span className="font-semibold text-sky-200">Skyscraper Rent (Tier 6)</span>
                      <span className="font-mono font-extrabold text-sky-300">
                        {formatMoney(selectedSpace.rents[6] ?? selectedSpace.rents[5] * 2, '₹')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-0.5">
                      <span>Price {formatMoney(selectedSpace.price, '₹')}</span>
                      <span>Build {formatMoney(selectedSpace.houseCost, '₹')}</span>
                      <span>Mortgage {formatMoney(selectedSpace.mortgageValue, '₹')}</span>
                    </div>
                  </>
                )}

                {(selectedSpace.type === 'TRANSIT_HUB' || selectedSpace.type === 'RAILROAD') && (
                  <div className="space-y-1.5 text-[11px] text-slate-300">
                    <div>
                      Rent by Hubs Owned:{' '}
                      <strong className="text-white">
                        {selectedSpace.rents.map((r) => formatMoney(r, '₹')).join(' / ')}
                      </strong>
                    </div>
                    <div className="text-slate-400">
                      Price {formatMoney(selectedSpace.price, '₹')} · Mortgage{' '}
                      {formatMoney(selectedSpace.mortgageValue, '₹')} · Depot +{formatMoney(depotCost, '₹')} (2× Rent)
                    </div>
                  </div>
                )}

                {selectedSpace.type === 'UTILITY' && (
                  <div className="space-y-1 text-[11px] text-slate-300">
                    <div>
                      Rent scales with utilities owned:{' '}
                      <strong className="text-white">
                        {selectedSpace.multipliers.map((m) => `${m}×`).join(' / ')} dice
                      </strong>
                    </div>
                    <div className="text-slate-400">
                      Price {formatMoney(selectedSpace.price, '₹')} · Mortgage{' '}
                      {formatMoney(selectedSpace.mortgageValue, '₹')}
                    </div>
                  </div>
                )}

                {selectedSpace.type === 'CAB_COMPANY' && (
                  <div className="space-y-1 text-[11px] text-slate-300">
                    <div>
                      Rent by Cab Companies Owned:{' '}
                      <strong className="text-white">
                        {selectedSpace.rents.map((r) => formatMoney(r, '₹')).join(' / ')}
                      </strong>
                    </div>
                    <div className="text-slate-400">
                      Price {formatMoney(selectedSpace.price, '₹')} · Mortgage{' '}
                      {formatMoney(selectedSpace.mortgageValue, '₹')}
                    </div>
                  </div>
                )}

                {!('price' in selectedSpace) && (
                  <div className="text-[11px] text-slate-400">
                    Special board space ({selectedSpace.type.replace(/_/g, ' ').toLowerCase()}).
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Your Portfolio Grouped by District */}
          {you && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-semibold uppercase tracking-wider">
                  Your Portfolio ({myOwnedEntries.length})
                </span>
                <span className="font-mono text-[11px]">
                  <strong className="text-emerald-400">{game.bankHouses}H</strong> ·{' '}
                  <strong className="text-rose-400">{game.bankHotels}Ht</strong> ·{' '}
                  <strong className="text-sky-400">{game.bankSkyscrapers}Sky</strong> ·{' '}
                  <strong className="text-amber-300">{game.bankDepots}D</strong>
                </span>
              </div>

              {myOwnedEntries.length === 0 && (
                <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-center text-xs text-slate-500">
                  You do not own any deeds yet. Land on unowned properties or win auctions to build your empire.
                </p>
              )}

              {groupKeys.map((groupKey) => {
                const status = getMegaGroupStatus(game, players, you, megaVariant, groupKey);
                if (status.ownedByYou.length === 0) return null;

                const style = isUltimate
                  ? ULTIMATE_COLOR_GROUP_STYLE[groupKey as keyof typeof ULTIMATE_COLOR_GROUP_STYLE]
                  : MEGA_COLOR_GROUP_STYLE[groupKey as keyof typeof MEGA_COLOR_GROUP_STYLE];

                const allHotelsForSky =
                  status.isFullMonopoly &&
                  !status.anyMortgaged &&
                  status.indices.every((i) => (game.properties[i]?.houses ?? 0) >= 5);

                return (
                  <div
                    key={groupKey}
                    className="rounded-2xl border border-slate-800 bg-slate-950/65 overflow-hidden"
                  >
                    <div
                      className="flex items-center justify-between px-3.5 py-2 text-xs font-bold"
                      style={{ backgroundColor: style?.hex ?? '#334155', color: style?.textHex ?? '#FFFFFF' }}
                    >
                      <span>
                        {style?.label ?? groupKey} ({status.allianceOwnedCount}/{status.indices.length})
                      </span>
                      {status.isFullMonopoly ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px]">
                          <Check className="h-3 w-3" />
                          Full Monopoly
                        </span>
                      ) : status.isBuildableGroup ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px]">
                          Majority · Build Ready
                        </span>
                      ) : null}
                    </div>

                    <div className="divide-y divide-slate-800/80">
                      {status.ownedByYou.map((idx) => {
                        const prop = game.properties[idx];
                        const sp = isUltimate ? getUltimateSpace(idx) : getMegaSpace(idx);
                        if (!prop || (sp.type !== 'CITY' && sp.type !== 'STREET')) return null;

                        const unmortgageCost = sp.mortgageValue + Math.ceil(sp.mortgageValue * 0.1);
                        const { houseCost, skyscraperCost } = getMegaBuildCosts(
                          game,
                          megaVariant,
                          sp.houseCost,
                        );

                        const canBuildHouse =
                          isTurnOwner &&
                          status.isBuildableGroup &&
                          !status.anyMortgaged &&
                          prop.houses < 5 &&
                          you.cash >= houseCost &&
                          (!settings.evenBuildRule || prop.houses === status.minHouses);

                        const canBuildSky =
                          isTurnOwner &&
                          allHotelsForSky &&
                          prop.houses === 5 &&
                          you.cash >= skyscraperCost;

                        const canSell =
                          (isTurnOwner || isDebtor) &&
                          prop.houses > 0 &&
                          (!settings.evenBuildRule || prop.houses === status.maxHouses);

                        const canMortgage =
                          (isTurnOwner || isDebtor) && !prop.mortgaged && !status.anyBuildings;
                        const canUnmortgage =
                          isTurnOwner && prop.mortgaged && you.cash >= unmortgageCost;

                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{sp.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {prop.mortgaged
                                  ? 'Mortgaged'
                                  : prop.houses === 6
                                    ? 'Skyscraper'
                                    : prop.houses === 5
                                      ? 'Hotel'
                                      : prop.houses > 0
                                        ? `${prop.houses} House${prop.houses > 1 ? 's' : ''}`
                                        : 'Unimproved'}
                                {' · '}Rent {formatMoney(sp.rents[Math.min(prop.houses, sp.rents.length - 1)] ?? sp.rents[0], '₹')}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {status.isBuildableGroup && (
                                <>
                                  <button
                                    type="button"
                                    disabled={!canSell}
                                    onClick={() => void onIntent('build:sell_house', { spaceIndex: idx })}
                                    title={`Sell building (+${formatMoney(Math.floor(sp.houseCost / 2), '₹')})`}
                                    className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 disabled:opacity-30"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  {prop.houses === 5 ? (
                                    <button
                                      type="button"
                                      disabled={!canBuildSky}
                                      onClick={() =>
                                        void onIntent('mega:build_skyscraper', { spaceIndex: idx })
                                      }
                                      title={
                                        allHotelsForSky
                                          ? `Build Skyscraper (${formatMoney(skyscraperCost, '₹')})`
                                          : 'All properties in group need Hotels + Full Monopoly first'
                                      }
                                      className="rounded-lg bg-sky-500 px-2 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-sky-400 disabled:opacity-30"
                                    >
                                      +Sky
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!canBuildHouse}
                                      onClick={() => void onIntent('build:house', { spaceIndex: idx })}
                                      title={`Build (${formatMoney(houseCost, '₹')})`}
                                      className="rounded-lg bg-emerald-500 p-1.5 text-slate-950 hover:bg-emerald-400 disabled:opacity-30"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </>
                              )}

                              {!prop.mortgaged ? (
                                <button
                                  type="button"
                                  disabled={!canMortgage}
                                  onClick={() =>
                                    void onIntent('property:mortgage', { spaceIndex: idx })
                                  }
                                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-30"
                                >
                                  Mortgage +{formatMoney(sp.mortgageValue, '₹')}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canUnmortgage}
                                  onClick={() =>
                                    void onIntent('property:unmortgage', { spaceIndex: idx })
                                  }
                                  className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-30"
                                >
                                  Unmortgage {formatMoney(unmortgageCost, '₹')}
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

              {/* Transit Hubs, Railroads, Cab Companies & Utilities */}
              {nonCityIndices.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Transit, Cabs & Utilities
                  </div>
                  {nonCityIndices.map((idx) => {
                    const prop = game.properties[idx];
                    const sp = isUltimate ? getUltimateSpace(idx) : getMegaSpace(idx);
                    if (!prop || !('mortgageValue' in sp)) return null;

                    const isDepotEligible = sp.type === 'TRANSIT_HUB' || sp.type === 'RAILROAD';
                    const unmortgageCost = sp.mortgageValue + Math.ceil(sp.mortgageValue * 0.1);
                    const canMortgage = (isTurnOwner || isDebtor) && !prop.mortgaged;
                    const canUnmortgage =
                      isTurnOwner && prop.mortgaged && you.cash >= unmortgageCost;
                    const canBuildDepot =
                      isDepotEligible &&
                      isTurnOwner &&
                      !prop.mortgaged &&
                      !prop.hasDepot &&
                      you.cash >= depotCost;

                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/65 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-white">
                            {isDepotEligible ? (
                              <TrainFront className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                            ) : (
                              <Zap className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                            )}
                            <span className="truncate">{sp.name}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {sp.type.replace(/_/g, ' ')}
                            {prop.hasDepot ? ' · Depot Active (2×)' : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isDepotEligible && !prop.hasDepot && (
                            <button
                              type="button"
                              disabled={!canBuildDepot}
                              onClick={() => void onIntent('mega:build_depot', { spaceIndex: idx })}
                              className="rounded-lg bg-amber-500/20 border border-amber-500/40 px-2 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-500/30 disabled:opacity-30"
                            >
                              +Depot ({formatMoney(depotCost, '₹')})
                            </button>
                          )}
                          {!prop.mortgaged ? (
                            <button
                              type="button"
                              disabled={!canMortgage}
                              onClick={() =>
                                void onIntent('property:mortgage', { spaceIndex: idx })
                              }
                              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-30"
                            >
                              Mortgage +{formatMoney(sp.mortgageValue, '₹')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canUnmortgage}
                              onClick={() =>
                                void onIntent('property:unmortgage', { spaceIndex: idx })
                              }
                              className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-30"
                            >
                              Unmortgage {formatMoney(unmortgageCost, '₹')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
