import { useState, type FormEvent } from 'react';
import {
  Building2,
  Bus,
  Check,
  ExternalLink,
  Handshake,
  MessageSquare,
  Minus,
  Plus,
  Send,
  Sparkles,
  TrainFront,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  MEGA_TRANSIT_HUB_INDICES,
  ULTIMATE_BOARD_SPACES,
  ULTIMATE_COLOR_GROUP_LIST,
  ULTIMATE_RAILROAD_DEED_INDICES,
  getCanonicalDeedIndex,
  getMegaSpace,
  getUltimateSpace,
  type MegaColorGroup,
  type MegaPlayerState,
  type RoomSettings,
  type SpaceIndex,
  type UltimatePlayerState,
} from '@monopoly/shared';
import type { ChatMessage } from '../../store/roomStore';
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

interface MegaRightSidebarProps {
  game: PublicMegaGameView | PublicUltimateGameView;
  players: Array<MegaPlayerState | UltimatePlayerState>;
  youPlayerId: string | null;
  settings: RoomSettings;
  selectedSpaceIndex: SpaceIndex | null;
  chatMessages: ChatMessage[];
  chatEnabled?: boolean;
  onIntent: (event: string, payload?: Record<string, unknown>) => Promise<boolean>;
  onSendChat: (text: string) => Promise<boolean>;
  onOpenTrade: () => void;
  onOpenProperties: () => void;
}

const MEGA_DISTRICT_KEYS = Object.keys(MEGA_COLOR_GROUP_STYLE) as MegaColorGroup[];

export function MegaRightSidebar({
  game,
  players,
  youPlayerId,
  settings,
  selectedSpaceIndex,
  chatMessages,
  chatEnabled = true,
  onIntent,
  onSendChat,
  onOpenTrade,
  onOpenProperties,
}: MegaRightSidebarProps) {
  const isUltimate = 'variant' in game && game.variant === 'ULTIMATE_120';
  const megaVariant = isUltimate ? 'ULTIMATE_120' : 'POLYGON_81';
  const depotCost = getMegaDepotCost(megaVariant);

  const [tab, setTab] = useState<'deeds' | 'stocks' | 'cards' | 'log'>('deeds');
  const [chatFilter, setChatFilter] = useState<'log' | 'all' | 'team'>('log');
  const [chatText, setChatText] = useState('');
  const [busSteps, setBusSteps] = useState(3);
  const [targetCityIdx, setTargetCityIdx] = useState<number>(1);
  const [subwayTargetIdx, setSubwayTargetIdx] = useState<number>(58);

  const you = players.find((p) => p.id === youPlayerId) ?? null;
  const ultYou = isUltimate && you ? (you as UltimatePlayerState) : null;
  const polyGame = !isUltimate ? (game as PublicMegaGameView) : null;
  const isMyTurn = Boolean(you && game.currentPlayerId === you.id);
  const isTurnBuildPhase =
    isMyTurn && (game.phase === 'PRE_ROLL' || game.phase === 'TURN_END_READY');
  const isDebtor =
    Boolean(you) && game.phase === 'DEBT_RESOLUTION' && game.debt?.debtorId === you?.id;

  const selectedCanonicalIdx =
    selectedSpaceIndex !== null
      ? isUltimate
        ? getCanonicalDeedIndex(selectedSpaceIndex)
        : selectedSpaceIndex
      : null;
  const selectedInfo =
    selectedCanonicalIdx !== null ? getAnySpaceInfo('MEGA', megaVariant, selectedCanonicalIdx) : null;
  const selectedRaw =
    selectedSpaceIndex !== null
      ? isUltimate
        ? getUltimateSpace(selectedSpaceIndex)
        : getMegaSpace(selectedSpaceIndex)
      : null;
  const selectedOwner =
    selectedCanonicalIdx !== null && game.properties[selectedCanonicalIdx]?.ownerId
      ? players.find((p) => p.id === game.properties[selectedCanonicalIdx]?.ownerId)
      : null;

  const myProperties = you
    ? Object.values(game.properties).filter((p) => p.ownerId === you.id)
    : [];
  const pendingIncoming = youPlayerId
    ? game.activeTrades.filter((t) => t.status === 'PENDING' && t.toPlayerId === youPlayerId).length
    : 0;

  const opponentUnimprovedCities = you
    ? Object.values(game.properties).filter((p) => {
        if (!p.ownerId || p.ownerId === you.id || p.houses > 0) return false;
        if (isUltimate) return getUltimateSpace(p.spaceIndex).type === 'STREET';
        return getMegaSpace(p.spaceIndex).type === 'CITY';
      })
    : [];

  const effectiveTargetCityIdx =
    opponentUnimprovedCities.some((p) => p.spaceIndex === targetCityIdx)
      ? targetCityIdx
      : opponentUnimprovedCities[0]?.spaceIndex ?? targetCityIdx;

  const stockGroupKeys = isUltimate ? ULTIMATE_COLOR_GROUP_LIST : MEGA_DISTRICT_KEYS;
  const groupKeys = getMegaGroupKeys(megaVariant);
  const hubTargets = isUltimate ? ULTIMATE_RAILROAD_DEED_INDICES : MEGA_TRANSIT_HUB_INDICES;
  const hasStockDiscount = Boolean(
    you && ((isUltimate && you.position === 0) || (!isUltimate && you.position === 8)),
  );

  const nonCityProps = myProperties.filter((p) => {
    const sp = isUltimate ? getUltimateSpace(p.spaceIndex) : getMegaSpace(p.spaceIndex);
    return sp.type !== 'CITY' && sp.type !== 'STREET';
  });

  const hasCardsAlert = Boolean(
    you && (you.actionHand.length > 0 || you.busTickets > 0 || ultYou?.subwayPending),
  );

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    const prefix = chatFilter === 'team' && you?.teamId ? `[${you.teamId}] ` : '';
    const ok = await onSendChat(`${prefix}${chatText.trim()}`);
    if (ok) setChatText('');
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/90 overflow-hidden shadow-xl">
      {/* Persistent Top Action Header (matches Classic ActivityChatPanel) */}
      {you && (
        <div className="grid grid-cols-2 gap-2 border-b border-slate-800 p-2.5">
          <button
            type="button"
            data-testid="trade-open-btn"
            onClick={onOpenTrade}
            className="btn-tactile relative inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
          >
            <Handshake className="h-4 w-4 shrink-0" />
            <span>Propose Trade</span>
            {pendingIncoming > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black text-slate-950">
                {pendingIncoming}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenProperties}
            className="btn-tactile inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            <Building2 className="h-4 w-4 shrink-0" />
            <span>Manage ({myProperties.length})</span>
          </button>
        </div>
      )}

      {/* 4-Tab Bar */}
      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-950/60 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => setTab('deeds')}
          className={`flex items-center justify-center gap-1 py-2.5 transition ${
            tab === 'deeds'
              ? 'border-b-2 border-emerald-400 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          Deeds
        </button>
        <button
          type="button"
          onClick={() => setTab('stocks')}
          className={`flex items-center justify-center gap-1 py-2.5 transition ${
            tab === 'stocks'
              ? 'border-b-2 border-emerald-400 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <TrendingUp className="h-3.5 w-3.5" />
          Stocks
        </button>
        <button
          type="button"
          onClick={() => setTab('cards')}
          className={`relative flex items-center justify-center gap-1 py-2.5 transition ${
            tab === 'cards'
              ? 'border-b-2 border-emerald-400 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Cards
          {hasCardsAlert && (
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('log')}
          className={`flex items-center justify-center gap-1 py-2.5 transition ${
            tab === 'log'
              ? 'border-b-2 border-emerald-400 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Log
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto thin-scrollbar p-3 space-y-2.5 text-xs">
        {/* DEEDS TAB */}
        {tab === 'deeds' && (
          <>
            {selectedInfo && selectedRaw && (
              <div className="rounded-xl border border-slate-700 bg-slate-950/75 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Space #{selectedInfo.index} ·{' '}
                    {'track' in selectedRaw
                      ? `${selectedRaw.track} Track`
                      : selectedRaw.ring === 'INNER_PENTAGON'
                        ? 'VIP Pentagon'
                        : 'Outer Heptagon'}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenProperties}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 hover:underline"
                  >
                    Inspect <ExternalLink className="h-2.5 w-2.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white truncate">{selectedInfo.name}</span>
                  {selectedOwner && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 border border-slate-700 px-2 py-0.5 text-[10px] text-slate-200 shrink-0">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: selectedOwner.colorHex }}
                      />
                      {selectedOwner.name}
                    </span>
                  )}
                </div>
                {selectedInfo.price !== undefined && selectedInfo.mortgageValue !== undefined && (
                  <div className="text-[11px] text-emerald-400">
                    Price: {formatMoney(selectedInfo.price, '₹')} · Mortgage:{' '}
                    {formatMoney(selectedInfo.mortgageValue, '₹')}
                  </div>
                )}
              </div>
            )}

            {myProperties.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-5 text-center space-y-1.5">
                <p className="font-semibold text-slate-300">
                  You own 0 {isUltimate ? 'Ultimate' : 'Mega'} deeds
                </p>
                <p className="text-[11px] text-slate-500">
                  Click any tile on the 3D board to inspect rent ladders, or buy district stocks in the Stocks tab.
                </p>
              </div>
            ) : (
              <>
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
                      className="rounded-xl border border-slate-800 bg-slate-950/65 overflow-hidden"
                    >
                      <div
                        className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: style?.hex ?? '#334155',
                          color: style?.textHex ?? '#FFFFFF',
                        }}
                      >
                        <span className="truncate">
                          {style?.label ?? groupKey} ({status.allianceOwnedCount}/{status.indices.length})
                        </span>
                        {status.isFullMonopoly ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-black/25 px-1.5 py-0.5 text-[9px]">
                            <Check className="h-2.5 w-2.5" /> Monopoly
                          </span>
                        ) : status.isBuildableGroup ? (
                          <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[9px]">
                            Build Ready
                          </span>
                        ) : null}
                      </div>

                      <div className="divide-y divide-slate-800/70">
                        {status.ownedByYou.map((idx) => {
                          const prop = game.properties[idx];
                          const sp = isUltimate ? getUltimateSpace(idx) : getMegaSpace(idx);
                          if (!prop || (sp.type !== 'CITY' && sp.type !== 'STREET')) return null;

                          const { houseCost, skyscraperCost } = getMegaBuildCosts(
                            game,
                            megaVariant,
                            sp.houseCost,
                          );
                          const unmortgageCost =
                            sp.mortgageValue + Math.ceil(sp.mortgageValue * 0.1);

                          const canBuildHouse =
                            isTurnBuildPhase &&
                            status.isBuildableGroup &&
                            !status.anyMortgaged &&
                            prop.houses < 5 &&
                            (you?.cash ?? 0) >= houseCost &&
                            (!settings.evenBuildRule || prop.houses === status.minHouses);
                          const canBuildSky =
                            isTurnBuildPhase &&
                            allHotelsForSky &&
                            prop.houses === 5 &&
                            (you?.cash ?? 0) >= skyscraperCost;
                          const canSell =
                            (isTurnBuildPhase || isDebtor) &&
                            prop.houses > 0 &&
                            (!settings.evenBuildRule || prop.houses === status.maxHouses);
                          const canMortgage =
                            (isTurnBuildPhase || isDebtor) &&
                            !prop.mortgaged &&
                            !status.anyBuildings;
                          const canUnmortgage =
                            isTurnBuildPhase &&
                            prop.mortgaged &&
                            (you?.cash ?? 0) >= unmortgageCost;

                          return (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 px-2.5 py-2"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-white">{sp.name}</div>
                                <div className="text-[10px] text-slate-400">
                                  {prop.mortgaged
                                    ? 'Mortgaged'
                                    : prop.houses === 6
                                      ? 'Skyscraper'
                                      : prop.houses === 5
                                        ? 'Hotel'
                                        : prop.houses > 0
                                          ? `${prop.houses}H`
                                          : 'Unimproved'}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {status.isBuildableGroup && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={!canSell}
                                      onClick={() =>
                                        void onIntent('build:sell_house', { spaceIndex: idx })
                                      }
                                      title="Sell building"
                                      className="rounded-md border border-slate-700 bg-slate-800 p-1 text-slate-200 hover:bg-slate-700 disabled:opacity-30"
                                    >
                                      <Minus className="h-3 w-3" />
                                    </button>
                                    {prop.houses === 5 ? (
                                      <button
                                        type="button"
                                        disabled={!canBuildSky}
                                        onClick={() =>
                                          void onIntent('mega:build_skyscraper', {
                                            spaceIndex: idx,
                                          })
                                        }
                                        title={`Build Skyscraper (${formatMoney(skyscraperCost, '₹')})`}
                                        className="rounded-md bg-sky-500 px-1.5 py-1 text-[10px] font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-30"
                                      >
                                        +Sky
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={!canBuildHouse}
                                        onClick={() =>
                                          void onIntent('build:house', { spaceIndex: idx })
                                        }
                                        title={`Build House/Hotel (${formatMoney(houseCost, '₹')})`}
                                        className="rounded-md bg-emerald-500 p-1 text-slate-950 hover:bg-emerald-400 disabled:opacity-30"
                                      >
                                        <Plus className="h-3 w-3" />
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
                                    className="rounded-md border border-slate-700 bg-slate-800 px-1.5 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-700 disabled:opacity-30"
                                  >
                                    +{formatMoney(sp.mortgageValue, '₹')}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={!canUnmortgage}
                                    onClick={() =>
                                      void onIntent('property:unmortgage', { spaceIndex: idx })
                                    }
                                    className="rounded-md bg-amber-500 px-1.5 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-30"
                                  >
                                    Unmtg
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

                {nonCityProps.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
                      Transit, Cabs & Utilities
                    </div>
                    {nonCityProps.map((prop) => {
                      const sp = isUltimate
                        ? getUltimateSpace(prop.spaceIndex)
                        : getMegaSpace(prop.spaceIndex);
                      if (!('mortgageValue' in sp)) return null;
                      const isDepotEligible =
                        sp.type === 'TRANSIT_HUB' || sp.type === 'RAILROAD';
                      const canDepot =
                        isDepotEligible &&
                        isTurnBuildPhase &&
                        !prop.mortgaged &&
                        !prop.hasDepot &&
                        (you?.cash ?? 0) >= depotCost;
                      const unmortgageCost =
                        sp.mortgageValue + Math.ceil(sp.mortgageValue * 0.1);
                      const canMortgage = (isTurnBuildPhase || isDebtor) && !prop.mortgaged;
                      const canUnmortgage =
                        isTurnBuildPhase && prop.mortgaged && (you?.cash ?? 0) >= unmortgageCost;

                      return (
                        <div
                          key={prop.spaceIndex}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/65 px-2.5 py-2"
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
                            <div className="text-[10px] text-slate-400">
                              {prop.mortgaged
                                ? 'Mortgaged'
                                : prop.hasDepot
                                  ? 'Depot 2× Active'
                                  : sp.type.replace(/_/g, ' ')}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {isDepotEligible && !prop.hasDepot && (
                              <button
                                type="button"
                                disabled={!canDepot}
                                onClick={() =>
                                  void onIntent('mega:build_depot', {
                                    spaceIndex: prop.spaceIndex,
                                  })
                                }
                                className="rounded-md bg-amber-500/20 px-1.5 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-500/30 disabled:opacity-30"
                              >
                                +Depot {formatMoney(depotCost, '₹')}
                              </button>
                            )}
                            {!prop.mortgaged ? (
                              <button
                                type="button"
                                disabled={!canMortgage}
                                onClick={() =>
                                  void onIntent('property:mortgage', {
                                    spaceIndex: prop.spaceIndex,
                                  })
                                }
                                className="rounded-md border border-slate-700 bg-slate-800 px-1.5 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-700 disabled:opacity-30"
                              >
                                +{formatMoney(sp.mortgageValue)}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={!canUnmortgage}
                                onClick={() =>
                                  void onIntent('property:unmortgage', {
                                    spaceIndex: prop.spaceIndex,
                                  })
                                }
                                className="rounded-md bg-amber-500 px-1.5 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-30"
                              >
                                Unmtg
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* STOCKS TAB */}
        {tab === 'stocks' && (
          <div className="space-y-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] text-slate-300 space-y-1">
              <div>
                Earn <strong>10% build dividends</strong> per share. Hold <strong>3+ shares</strong>{' '}
                for a <strong>25% rent discount</strong> in that district.
              </div>
              {hasStockDiscount && (
                <div className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  Stock Exchange Bonus: 20% Off Shares This Turn!
                </div>
              )}
            </div>

            {stockGroupKeys.map((group) => {
              const stock = (
                game.stocks as Record<
                  string,
                  {
                    sharePrice: number;
                    totalShares: number;
                    sharesOwnedByPlayer: Record<string, number>;
                  }
                >
              )[group];
              if (!stock) return null;
              const style = isUltimate
                ? ULTIMATE_COLOR_GROUP_STYLE[group as keyof typeof ULTIMATE_COLOR_GROUP_STYLE]
                : MEGA_COLOR_GROUP_STYLE[group as keyof typeof MEGA_COLOR_GROUP_STYLE];
              const totalBought = Object.values(stock.sharesOwnedByPlayer).reduce(
                (a, b) => a + b,
                0,
              );
              const remaining = Math.max(0, stock.totalShares - totalBought);
              const yourShares = you ? (stock.sharesOwnedByPlayer[you.id] ?? 0) : 0;
              const effectivePrice = hasStockDiscount
                ? Math.round(stock.sharePrice * 0.8)
                : stock.sharePrice;

              return (
                <div
                  key={group}
                  className="rounded-xl border border-slate-800 bg-slate-950/65 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 rounded-xs shrink-0"
                          style={{ backgroundColor: style?.hex ?? '#64748B' }}
                        />
                        <span className="font-bold text-white truncate">
                          {style?.label ?? group}
                        </span>
                        {yourShares >= 3 && (
                          <span className="rounded bg-emerald-500/20 px-1 text-[9px] font-bold text-emerald-300">
                            -25% Rent
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        You: {yourShares}/{stock.totalShares} · Left: {remaining}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={
                        !isTurnBuildPhase || remaining === 0 || (you?.cash ?? 0) < effectivePrice
                      }
                      onClick={() => void onIntent('mega:buy_stock', { colorGroup: group })}
                      className="btn-tactile shrink-0 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-35"
                    >
                      Buy {formatMoney(effectivePrice, '₹')}
                    </button>
                  </div>

                  {/* 5-Share Ownership Bar */}
                  <div className="grid grid-cols-5 gap-1">
                    {Array.from({ length: stock.totalShares }).map((_, idx) => {
                      const isYours = idx < yourShares;
                      const isOthers = !isYours && idx < totalBought;
                      return (
                        <span
                          key={idx}
                          className={`h-1.5 rounded-full ${
                            isYours
                              ? 'bg-emerald-400'
                              : isOthers
                                ? 'bg-slate-500'
                                : 'bg-slate-800'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* CARDS & BUS TICKETS TAB */}
        {tab === 'cards' && (
          <div className="space-y-3">
            {/* Ultimate Subway Warp when pending */}
            {isUltimate && ultYou?.subwayPending && (
              <div className="rounded-xl border border-violet-500/40 bg-violet-500/15 p-3 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-violet-200">
                  <TrainFront className="h-4 w-4" />
                  Subway Warp Ready!
                </div>
                <p className="text-[10px] text-violet-200/80">
                  Click any space directly on the 3D board or pick one below:
                </p>
                <select
                  value={subwayTargetIdx}
                  onChange={(e) => setSubwayTargetIdx(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-white"
                >
                  {ULTIMATE_BOARD_SPACES.map((sp) => (
                    <option key={sp.index} value={sp.index}>
                      #{sp.index} {sp.name} ({sp.track})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!isMyTurn || game.phase !== 'PRE_ROLL'}
                  onClick={() =>
                    void onIntent('ultimate:use_subway', { targetSpaceIndex: subwayTargetIdx })
                  }
                  className="btn-tactile w-full rounded-lg bg-violet-500 py-1.5 text-[11px] font-bold text-white hover:bg-violet-400 disabled:opacity-40"
                >
                  Travel by Subway
                </button>
              </div>
            )}

            {/* Bus Tickets with 1-click step picker */}
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-sky-300">
                  <Bus className="h-4 w-4" />
                  Bus Tickets ({you?.busTickets ?? 0}/3)
                </span>
                <span className="text-[10px] text-sky-200/75">Pre-roll move</span>
              </div>

              <div className="grid grid-cols-6 gap-1">
                {[1, 2, 3, 4, 5, 6].map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setBusSteps(step)}
                    className={`rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                      busSteps === step
                        ? 'bg-sky-400 text-slate-950 shadow-xs'
                        : 'border border-sky-500/30 bg-slate-900 text-sky-200 hover:bg-slate-800'
                    }`}
                  >
                    {step}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!isMyTurn || (you?.busTickets ?? 0) === 0 || game.phase !== 'PRE_ROLL'}
                onClick={() => void onIntent('mega:use_bus_ticket', { targetSteps: busSteps })}
                className="btn-tactile w-full rounded-lg bg-sky-500 px-2.5 py-2 text-[11px] font-extrabold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
              >
                Move {busSteps} Space{busSteps > 1 ? 's' : ''}
              </button>

              <div className="space-y-1">
                <div className="text-[10px] font-semibold text-sky-200/80">
                  Or Express Jump to Next Transit Hub:
                </div>
                <div className="flex flex-wrap gap-1">
                  {hubTargets.map((hubIdx, i) => (
                    <button
                      key={hubIdx}
                      type="button"
                      disabled={
                        !isMyTurn || (you?.busTickets ?? 0) === 0 || game.phase !== 'PRE_ROLL'
                      }
                      onClick={() =>
                        void onIntent('mega:use_bus_ticket', { targetHubIndex: hubIdx })
                      }
                      className="rounded-md border border-sky-500/40 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/20 disabled:opacity-40"
                    >
                      {isUltimate ? getUltimateSpace(hubIdx).name.split(' ')[0] : `Hub ${i + 1}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {ultYou?.rollThreeCard && (
              <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-2.5 text-[11px] text-indigo-200">
                <div className="font-bold">Roll Three Ticket Active</div>
                <div className="mt-1 font-mono text-sm font-black text-white">
                  {ultYou.rollThreeCard.numbers.join('  ·  ')}
                </div>
                <div className="text-[10px] text-indigo-300">
                  Earn +₹50 (1 match), +₹200 (2), or +₹1,000 (3) when any player rolls!
                </div>
              </div>
            )}

            {polyGame?.activeMarketEvent && (
              <div className="overflow-hidden rounded-xl border border-orange-500/40 bg-orange-500/10">
                <img
                  src="/assets/images/card-market-event.webp"
                  alt="Active Market Event Artwork"
                  className="h-20 w-full object-cover"
                />
                <div className="p-2.5">
                  <div className="text-[11px] font-extrabold text-orange-300">
                    {polyGame.activeMarketEvent.event.name} · until R
                    {polyGame.activeMarketEvent.expiresAtRound}
                  </div>
                  <p className="text-[10px] text-slate-300 mt-0.5">
                    {polyGame.activeMarketEvent.event.description}
                  </p>
                </div>
              </div>
            )}

            {/* Secret Action Cards Hand */}
            <div className="space-y-2">
              <div className="overflow-hidden rounded-xl border border-violet-500/30 bg-slate-950/80">
                <img
                  src="/assets/images/card-mega-action.webp"
                  alt="Mega Action Card Artwork"
                  className="h-14 w-full object-cover opacity-90"
                />
              </div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Action Hand ({you?.actionHand.length ?? 0}/3)
              </div>

              {(you?.actionHand.length ?? 0) === 0 ? (
                <p className="rounded-xl border border-slate-800 bg-slate-950/50 text-center text-slate-500 py-4">
                  No Action Cards in hand.
                </p>
              ) : (
                you?.actionHand.map((card) => {
                  const needsCity =
                    card.cardId === 'SLY_DEAL' || card.cardId === 'FORCED_AUCTION';
                  const missingTarget = needsCity && opponentUnimprovedCities.length === 0;
                  const canPlay =
                    Boolean(you) &&
                    !you?.bankrupt &&
                    game.phase !== 'AUCTION' &&
                    game.phase !== 'GAME_OVER' &&
                    !missingTarget;

                  return (
                    <div
                      key={card.instanceId}
                      className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2"
                    >
                      <div className="font-bold text-amber-300">{card.name}</div>
                      <p className="text-[11px] text-slate-300">{card.description}</p>

                      {needsCity && (
                        opponentUnimprovedCities.length > 0 ? (
                          <select
                            value={effectiveTargetCityIdx}
                            onChange={(e) => setTargetCityIdx(Number(e.target.value))}
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-200"
                          >
                            {opponentUnimprovedCities.map((p) => (
                              <option key={p.spaceIndex} value={p.spaceIndex}>
                                Target: {getAnySpaceInfo('MEGA', megaVariant, p.spaceIndex).name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="text-[10px] text-amber-200/70">
                            No unimproved opponent deeds available to target yet.
                          </div>
                        )
                      )}

                      <button
                        type="button"
                        disabled={!canPlay}
                        onClick={() =>
                          void onIntent('mega:play_action_card', {
                            instanceId: card.instanceId,
                            ...(needsCity ? { targetSpaceIndex: effectiveTargetCityIdx } : {}),
                          })
                        }
                        className="btn-tactile w-full rounded-lg bg-amber-400 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-40"
                      >
                        Play Card
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* LOG & CHAT TAB */}
        {tab === 'log' && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-950 p-1 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setChatFilter('log')}
                className={`rounded py-1 ${
                  chatFilter === 'log' ? 'bg-slate-800 text-white' : 'text-slate-400'
                }`}
              >
                Activity
              </button>
              <button
                type="button"
                onClick={() => setChatFilter('all')}
                className={`rounded py-1 ${
                  chatFilter === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400'
                }`}
              >
                Chat ({chatMessages.length})
              </button>
              <button
                type="button"
                onClick={() => setChatFilter('team')}
                className={`rounded py-1 ${
                  chatFilter === 'team' ? 'bg-slate-800 text-white' : 'text-slate-400'
                }`}
              >
                Team
              </button>
            </div>

            {chatFilter === 'log' ? (
              [...game.log].reverse().map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-2.5 py-2 text-[11px] text-slate-300"
                >
                  <span className="mr-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-400">
                    {entry.type}
                  </span>
                  {entry.message}
                </div>
              ))
            ) : !chatEnabled ? (
              <p className="text-center text-slate-500 py-4">Chat is disabled by room host.</p>
            ) : chatMessages.length === 0 ? (
              <p className="text-center text-slate-500 py-6">No chat messages yet. Say hi!</p>
            ) : (
              chatMessages
                .filter((m) =>
                  chatFilter === 'team' && you?.teamId
                    ? m.text.startsWith(`[${you.teamId}]`)
                    : true,
                )
                .map((m) => (
                  <div key={m.id} className="rounded-xl bg-slate-950/60 px-2.5 py-2 text-[11px]">
                    <span className="font-bold text-emerald-400">{m.senderName}: </span>
                    <span className="text-slate-200 break-words">{m.text}</span>
                  </div>
                ))
            )}
          </div>
        )}
      </div>

      {tab === 'log' && chatFilter !== 'log' && chatEnabled && (
        <form
          onSubmit={(e) => void handleChatSubmit(e)}
          className="flex gap-2 border-t border-slate-800 p-2.5"
        >
          <input
            type="text"
            maxLength={240}
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            placeholder={chatFilter === 'team' ? 'Message team...' : 'Message room...'}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
          />
          <button
            type="submit"
            className="btn-tactile rounded-xl bg-emerald-500 p-2 text-slate-950 hover:bg-emerald-400"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      )}
    </div>
  );
}
