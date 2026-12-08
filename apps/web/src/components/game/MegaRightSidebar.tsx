import { useState, type FormEvent } from 'react';
import {
  Building2,
  Bus,
  Handshake,
  MessageSquare,
  Send,
  Sparkles,
  TrainFront,
  TrendingUp,
} from 'lucide-react';
import {
  MEGA_DISTRICTS,
  MEGA_TRANSIT_HUB_INDICES,
  ULTIMATE_BOARD_SPACES,
  ULTIMATE_COLOR_GROUP_LIST,
  ULTIMATE_RAILROAD_DEED_INDICES,
  getMegaSpace,
  getUltimateSpace,
  type MegaColorGroup,
  type MegaPlayerState,
  type SpaceIndex,
  type UltimatePlayerState,
} from '@monopoly/shared';
import type { ChatMessage } from '../../store/roomStore';
import {
  getAnySpaceInfo,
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
  selectedSpaceIndex: SpaceIndex | null;
  chatMessages: ChatMessage[];
  chatEnabled?: boolean;
  onIntent: (event: string, payload?: Record<string, unknown>) => Promise<boolean>;
  onSendChat: (text: string) => Promise<boolean>;
  onOpenTrade: () => void;
}

const MEGA_DISTRICT_KEYS = Object.keys(MEGA_DISTRICTS) as MegaColorGroup[];

export function MegaRightSidebar({
  game,
  players,
  youPlayerId,
  selectedSpaceIndex,
  chatMessages,
  chatEnabled = true,
  onIntent,
  onSendChat,
  onOpenTrade,
}: MegaRightSidebarProps) {
  const isUltimate = 'variant' in game && game.variant === 'ULTIMATE_120';
  const megaVariant = isUltimate ? 'ULTIMATE_120' : 'POLYGON_81';

  const [tab, setTab] = useState<'deeds' | 'stocks' | 'cards' | 'log'>('deeds');
  const [chatFilter, setChatFilter] = useState<'all' | 'log' | 'team'>('all');
  const [chatText, setChatText] = useState('');
  const [busSteps, setBusSteps] = useState(3);
  const [targetCityIdx, setTargetCityIdx] = useState<number>(1);
  const [subwayTargetIdx, setSubwayTargetIdx] = useState<number>(58);

  const you = players.find((p) => p.id === youPlayerId) ?? null;
  const ultYou = isUltimate && you ? (you as UltimatePlayerState) : null;
  const polyGame = !isUltimate ? (game as PublicMegaGameView) : null;
  const isMyTurn = Boolean(you && game.currentPlayerId === you.id);
  const selectedInfo =
    selectedSpaceIndex !== null ? getAnySpaceInfo('MEGA', megaVariant, selectedSpaceIndex) : null;
  const selectedRaw =
    selectedSpaceIndex !== null
      ? isUltimate
        ? getUltimateSpace(selectedSpaceIndex)
        : getMegaSpace(selectedSpaceIndex)
      : null;

  const myProperties = you
    ? Object.values(game.properties).filter((p) => p.ownerId === you.id)
    : [];

  const opponentUnimprovedCities = you
    ? Object.values(game.properties).filter((p) => {
        if (!p.ownerId || p.ownerId === you.id || p.houses > 0) return false;
        if (isUltimate) return getUltimateSpace(p.spaceIndex).type === 'STREET';
        return getMegaSpace(p.spaceIndex).type === 'CITY';
      })
    : [];

  const stockGroupKeys = isUltimate ? ULTIMATE_COLOR_GROUP_LIST : MEGA_DISTRICT_KEYS;
  const hubTargets = isUltimate ? ULTIMATE_RAILROAD_DEED_INDICES : MEGA_TRANSIT_HUB_INDICES;

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    const prefix = chatFilter === 'team' && you?.teamId ? `[${you.teamId}] ` : '';
    const ok = await onSendChat(`${prefix}${chatText.trim()}`);
    if (ok) setChatText('');
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/90 overflow-hidden">
      {/* 4-Tab Bar */}
      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-950/60 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => setTab('deeds')}
          className={`flex items-center justify-center gap-1 py-2.5 ${
            tab === 'deeds' ? 'border-b-2 border-amber-400 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          Deeds
        </button>
        <button
          type="button"
          onClick={() => setTab('stocks')}
          className={`flex items-center justify-center gap-1 py-2.5 ${
            tab === 'stocks' ? 'border-b-2 border-amber-400 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <TrendingUp className="h-3.5 w-3.5" />
          Stocks
        </button>
        <button
          type="button"
          onClick={() => setTab('cards')}
          className={`flex items-center justify-center gap-1 py-2.5 ${
            tab === 'cards' ? 'border-b-2 border-amber-400 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Cards
        </button>
        <button
          type="button"
          onClick={() => setTab('log')}
          className={`flex items-center justify-center gap-1 py-2.5 ${
            tab === 'log' ? 'border-b-2 border-amber-400 text-white' : 'text-slate-400 hover:text-slate-200'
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
            {you && (
              <button
                type="button"
                onClick={onOpenTrade}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
              >
                <Handshake className="h-3.5 w-3.5" />
                Open Trade Center ({game.activeTrades.filter((t) => t.status === 'PENDING').length} pending)
              </button>
            )}

            {selectedInfo && selectedRaw && (
              <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-2.5 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Space #{selectedInfo.index} ·{' '}
                  {'track' in selectedRaw
                    ? `${selectedRaw.track} Track`
                    : selectedRaw.ring === 'INNER_PENTAGON'
                      ? 'VIP Pentagon'
                      : 'Outer Heptagon'}
                </div>
                <div className="text-sm font-bold text-white">{selectedInfo.name}</div>
                {selectedInfo.price !== undefined && selectedInfo.mortgageValue !== undefined && (
                  <div className="text-[11px] text-emerald-400">
                    Price: {formatMoney(selectedInfo.price)} · Mortgage: {formatMoney(selectedInfo.mortgageValue)}
                  </div>
                )}
              </div>
            )}

            {myProperties.length === 0 ? (
              <p className="text-center text-slate-500 py-6">
                You own 0 {isUltimate ? 'Ultimate' : 'Mega'} properties.
              </p>
            ) : (
              myProperties.map((prop) => {
                const spInfo = getAnySpaceInfo('MEGA', megaVariant, prop.spaceIndex);
                const raw = isUltimate ? getUltimateSpace(prop.spaceIndex) : getMegaSpace(prop.spaceIndex);
                const isBuildable = raw.type === 'CITY' || raw.type === 'STREET';
                const isDepotEligible = raw.type === 'TRANSIT_HUB' || raw.type === 'RAILROAD';

                return (
                  <div
                    key={prop.spaceIndex}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {spInfo.badgeHex && (
                          <span
                            className="h-3.5 w-2 rounded-xs shrink-0"
                            style={{ backgroundColor: spInfo.badgeHex }}
                          />
                        )}
                        <span className="font-semibold text-white truncate">{spInfo.name}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {prop.mortgaged
                          ? 'Mortgaged'
                          : isDepotEligible
                            ? prop.hasDepot
                              ? 'Depot 2×'
                              : 'Station'
                            : prop.houses === 6
                              ? 'Skyscraper'
                              : prop.houses === 5
                                ? 'Hotel'
                                : `${prop.houses}H`}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {isBuildable && prop.houses < 5 && (
                        <button
                          type="button"
                          disabled={!isMyTurn}
                          onClick={() => void onIntent('build:house', { spaceIndex: prop.spaceIndex })}
                          className="rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-40"
                        >
                          +Build (${spInfo.houseCost})
                        </button>
                      )}
                      {isBuildable && prop.houses === 5 && (
                        <button
                          type="button"
                          disabled={!isMyTurn}
                          onClick={() => void onIntent('mega:build_skyscraper', { spaceIndex: prop.spaceIndex })}
                          className="rounded-lg bg-sky-500/20 px-2 py-1 text-[10px] font-bold text-sky-300 hover:bg-sky-500/30 disabled:opacity-40"
                        >
                          +Skyscraper
                        </button>
                      )}
                      {isBuildable && prop.houses > 0 && (
                        <button
                          type="button"
                          disabled={!isMyTurn}
                          onClick={() => void onIntent('build:sell_house', { spaceIndex: prop.spaceIndex })}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-700 disabled:opacity-40"
                        >
                          Sell -1
                        </button>
                      )}
                      {isDepotEligible && !prop.hasDepot && (
                        <button
                          type="button"
                          disabled={!isMyTurn}
                          onClick={() => void onIntent('mega:build_depot', { spaceIndex: prop.spaceIndex })}
                          className="rounded-lg bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-500/30 disabled:opacity-40"
                        >
                          +Depot ($500)
                        </button>
                      )}
                      {!prop.mortgaged ? (
                        <button
                          type="button"
                          disabled={!isMyTurn}
                          onClick={() => void onIntent('property:mortgage', { spaceIndex: prop.spaceIndex })}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-700 disabled:opacity-40"
                        >
                          Mortgage
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!isMyTurn}
                          onClick={() => void onIntent('property:unmortgage', { spaceIndex: prop.spaceIndex })}
                          className="rounded-lg bg-amber-500 px-2 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                        >
                          Unmortgage
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {/* STOCKS TAB */}
        {tab === 'stocks' && (
          <div className="space-y-2">
            <div className="rounded-xl bg-slate-950/70 p-2.5 text-[11px] text-slate-400">
              Own shares to earn <strong>10% build dividends</strong>. Hold <strong>3+ shares</strong> for a <strong>25% rent discount</strong> in that district.
            </div>
            {stockGroupKeys.map((group) => {
              const stock = (game.stocks as Record<string, { sharePrice: number; totalShares: number; sharesOwnedByPlayer: Record<string, number> }>)[group];
              if (!stock) return null;
              const style = isUltimate
                ? ULTIMATE_COLOR_GROUP_STYLE[group as keyof typeof ULTIMATE_COLOR_GROUP_STYLE]
                : MEGA_COLOR_GROUP_STYLE[group as keyof typeof MEGA_COLOR_GROUP_STYLE];
              const totalBought = Object.values(stock.sharesOwnedByPlayer).reduce((a, b) => a + b, 0);
              const remaining = Math.max(0, stock.totalShares - totalBought);
              const yourShares = you ? (stock.sharesOwnedByPlayer[you.id] ?? 0) : 0;

              return (
                <div
                  key={group}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-3 w-3 rounded-xs shrink-0"
                        style={{ backgroundColor: style?.hex ?? '#64748B' }}
                      />
                      <span className="font-bold text-white truncate">{style?.label ?? group}</span>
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
                    disabled={!isMyTurn || remaining === 0 || (you?.cash ?? 0) < stock.sharePrice}
                    onClick={() => void onIntent('mega:buy_stock', { colorGroup: group })}
                    className="shrink-0 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-35"
                  >
                    Buy {formatMoney(stock.sharePrice)}
                  </button>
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
                  className="w-full rounded-lg bg-violet-500 py-1.5 text-[11px] font-bold text-white hover:bg-violet-400 disabled:opacity-40"
                >
                  Travel by Subway
                </button>
              </div>
            )}

            {/* Bus Tickets */}
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-sky-300">
                  <Bus className="h-4 w-4" />
                  Bus Tickets ({you?.busTickets ?? 0}/3)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={busSteps}
                  onChange={(e) => setBusSteps(Math.min(6, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-14 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={!isMyTurn || (you?.busTickets ?? 0) === 0 || game.phase !== 'PRE_ROLL'}
                  onClick={() => void onIntent('mega:use_bus_ticket', { targetSteps: busSteps })}
                  className="flex-1 rounded-lg bg-sky-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                >
                  Move {busSteps} Spaces
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {hubTargets.map((hubIdx, i) => (
                  <button
                    key={hubIdx}
                    type="button"
                    disabled={!isMyTurn || (you?.busTickets ?? 0) === 0 || game.phase !== 'PRE_ROLL'}
                    onClick={() => void onIntent('mega:use_bus_ticket', { targetHubIndex: hubIdx })}
                    className="rounded-md border border-sky-500/40 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/20 disabled:opacity-40"
                  >
                    {isUltimate ? getUltimateSpace(hubIdx).name.split(' ')[0] : `Hub ${i + 1}`}
                  </button>
                ))}
              </div>
            </div>

            {ultYou?.rollThreeCard && (
              <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-2.5 text-[11px] text-indigo-200">
                <div className="font-bold">Roll Three Ticket Active</div>
                <div className="mt-1 font-mono text-sm font-black text-white">
                  {ultYou.rollThreeCard.numbers.join('  ·  ')}
                </div>
                <div className="text-[10px] text-indigo-300">
                  Earn +$50 (1 match), +$200 (2), or +$1,000 (3) when any player rolls!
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
                    {polyGame.activeMarketEvent.event.name} · until R{polyGame.activeMarketEvent.expiresAtRound}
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
                  className="h-16 w-full object-cover opacity-90"
                />
              </div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Action Hand ({you?.actionHand.length ?? 0}/3)
              </div>

              {opponentUnimprovedCities.length > 0 && (
                <select
                  value={targetCityIdx}
                  onChange={(e) => setTargetCityIdx(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-200"
                >
                  {opponentUnimprovedCities.map((p) => (
                    <option key={p.spaceIndex} value={p.spaceIndex}>
                      Target: {getAnySpaceInfo('MEGA', megaVariant, p.spaceIndex).name}
                    </option>
                  ))}
                </select>
              )}

              {(you?.actionHand.length ?? 0) === 0 ? (
                <p className="text-center text-slate-500 py-4">No Action Cards in hand.</p>
              ) : (
                you?.actionHand.map((card) => {
                  const needsCity = card.cardId === 'SLY_DEAL' || card.cardId === 'FORCED_AUCTION';
                  return (
                    <div
                      key={card.instanceId}
                      className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2"
                    >
                      <div className="font-bold text-amber-300">{card.name}</div>
                      <p className="text-[11px] text-slate-300">{card.description}</p>
                      <button
                        type="button"
                        onClick={() =>
                          void onIntent('mega:play_action_card', {
                            instanceId: card.instanceId,
                            ...(needsCity ? { targetSpaceIndex: targetCityIdx } : {}),
                          })
                        }
                        className="w-full rounded-lg bg-amber-400 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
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
                onClick={() => setChatFilter('all')}
                className={`rounded py-1 ${chatFilter === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
              >
                Chat
              </button>
              <button
                type="button"
                onClick={() => setChatFilter('team')}
                className={`rounded py-1 ${chatFilter === 'team' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
              >
                Team Chat
              </button>
              <button
                type="button"
                onClick={() => setChatFilter('log')}
                className={`rounded py-1 ${chatFilter === 'log' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
              >
                Events
              </button>
            </div>

            {chatFilter === 'log' ? (
              [...game.log].reverse().map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-300"
                >
                  {entry.message}
                </div>
              ))
            ) : !chatEnabled ? (
              <p className="text-center text-slate-500 py-4">Chat is disabled by room host.</p>
            ) : (
              chatMessages
                .filter((m) =>
                  chatFilter === 'team' && you?.teamId
                    ? m.text.startsWith(`[${you.teamId}]`)
                    : true,
                )
                .map((m) => (
                  <div key={m.id} className="rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-[11px]">
                    <span className="font-bold text-emerald-400">{m.senderName}: </span>
                    <span className="text-slate-200">{m.text}</span>
                  </div>
                ))
            )}
          </div>
        )}
      </div>

      {tab === 'log' && chatFilter !== 'log' && chatEnabled && (
        <form onSubmit={(e) => void handleChatSubmit(e)} className="flex gap-2 border-t border-slate-800 p-2.5">
          <input
            type="text"
            maxLength={240}
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            placeholder={chatFilter === 'team' ? 'Message team...' : 'Message room...'}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-amber-400 p-2 text-slate-950 hover:bg-amber-300"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      )}
    </div>
  );
}
