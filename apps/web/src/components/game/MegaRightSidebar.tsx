import { useState, type FormEvent } from 'react';
import {
  Building2,
  Bus,
  MessageSquare,
  Send,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  MEGA_DISTRICTS,
  MEGA_TRANSIT_HUB_INDICES,
  getMegaSpace,
  type MegaColorGroup,
  type MegaPlayerState,
  type SpaceIndex,
} from '@monopoly/shared';
import type { ChatMessage } from '../../store/roomStore';
import type { PublicMegaGameView } from '../../utils/megaTypes';
import { MEGA_COLOR_GROUP_STYLE, formatMoney } from '../../utils/tokens';

interface MegaRightSidebarProps {
  game: PublicMegaGameView;
  players: MegaPlayerState[];
  youPlayerId: string | null;
  selectedSpaceIndex: SpaceIndex | null;
  chatMessages: ChatMessage[];
  onIntent: (event: string, payload?: Record<string, unknown>) => Promise<boolean>;
  onSendChat: (text: string) => Promise<boolean>;
}

const DISTRICT_KEYS = Object.keys(MEGA_DISTRICTS) as MegaColorGroup[];

export function MegaRightSidebar({
  game,
  players,
  youPlayerId,
  selectedSpaceIndex,
  chatMessages,
  onIntent,
  onSendChat,
}: MegaRightSidebarProps) {
  const [tab, setTab] = useState<'deeds' | 'stocks' | 'cards' | 'log'>('deeds');
  const [chatFilter, setChatFilter] = useState<'all' | 'log' | 'team'>('all');
  const [chatText, setChatText] = useState('');
  const [busSteps, setBusSteps] = useState(3);
  const [targetCityIdx, setTargetCityIdx] = useState<number>(1);

  const you = players.find((p) => p.id === youPlayerId) ?? null;
  const isMyTurn = Boolean(you && game.currentPlayerId === you.id);
  const selectedSpace = selectedSpaceIndex !== null ? getMegaSpace(selectedSpaceIndex) : null;

  const myProperties = you
    ? Object.values(game.properties).filter((p) => p.ownerId === you.id)
    : [];

  const opponentUnimprovedCities = you
    ? Object.values(game.properties).filter((p) => {
        if (!p.ownerId || p.ownerId === you.id || p.houses > 0) return false;
        const sp = getMegaSpace(p.spaceIndex);
        return sp.type === 'CITY';
      })
    : [];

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
            {selectedSpace && (
              <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-2.5 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Space #{selectedSpace.index} · {selectedSpace.ring === 'INNER_PENTAGON' ? 'VIP Pentagon' : 'Outer Heptagon'}
                </div>
                <div className="text-sm font-bold text-white">{selectedSpace.name}</div>
                {'price' in selectedSpace && (
                  <div className="text-[11px] text-emerald-400">
                    Price: {formatMoney(selectedSpace.price)} · Mortgage: {formatMoney(selectedSpace.mortgageValue)}
                  </div>
                )}
              </div>
            )}

            {myProperties.length === 0 ? (
              <p className="text-center text-slate-500 py-6">You own 0 Mega properties.</p>
            ) : (
              myProperties.map((prop) => {
                const sp = getMegaSpace(prop.spaceIndex);
                const isCity = sp.type === 'CITY';
                const isHub = sp.type === 'TRANSIT_HUB';
                const style = isCity ? MEGA_COLOR_GROUP_STYLE[sp.colorGroup] : null;

                return (
                  <div
                    key={prop.spaceIndex}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {style && (
                          <span
                            className="h-3.5 w-2 rounded-xs shrink-0"
                            style={{ backgroundColor: style.hex }}
                          />
                        )}
                        <span className="font-semibold text-white truncate">{sp.name}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {prop.mortgaged
                          ? 'Mortgaged'
                          : isHub
                            ? prop.hasDepot
                              ? 'Depot 2×'
                              : 'Hub'
                            : prop.houses === 6
                              ? 'Skyscraper'
                              : prop.houses === 5
                                ? 'Hotel'
                                : `${prop.houses}H`}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {isCity && prop.houses < 5 && (
                        <button
                          type="button"
                          disabled={!isMyTurn}
                          onClick={() => void onIntent('build:house', { spaceIndex: prop.spaceIndex })}
                          className="rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-40"
                        >
                          +Build (${sp.houseCost})
                        </button>
                      )}
                      {isCity && prop.houses === 5 && (
                        <button
                          type="button"
                          disabled={!isMyTurn}
                          onClick={() => void onIntent('mega:build_skyscraper', { spaceIndex: prop.spaceIndex })}
                          className="rounded-lg bg-sky-500/20 px-2 py-1 text-[10px] font-bold text-sky-300 hover:bg-sky-500/30 disabled:opacity-40"
                        >
                          +Skyscraper
                        </button>
                      )}
                      {isCity && prop.houses > 0 && (
                        <button
                          type="button"
                          disabled={!isMyTurn}
                          onClick={() => void onIntent('build:sell_house', { spaceIndex: prop.spaceIndex })}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-700 disabled:opacity-40"
                        >
                          Sell -1
                        </button>
                      )}
                      {isHub && !prop.hasDepot && (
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
            {DISTRICT_KEYS.map((group) => {
              const stock = game.stocks[group];
              if (!stock) return null;
              const style = MEGA_COLOR_GROUP_STYLE[group];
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
                        style={{ backgroundColor: style.hex }}
                      />
                      <span className="font-bold text-white truncate">{style.label}</span>
                      {yourShares >= 3 && (
                        <span className="rounded bg-emerald-500/20 px-1 text-[9px] font-bold text-emerald-300">
                          -25% Rent
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      You: {yourShares}/5 · Left: {remaining}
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
                {MEGA_TRANSIT_HUB_INDICES.map((hubIdx, i) => (
                  <button
                    key={hubIdx}
                    type="button"
                    disabled={!isMyTurn || (you?.busTickets ?? 0) === 0 || game.phase !== 'PRE_ROLL'}
                    onClick={() => void onIntent('mega:use_bus_ticket', { targetHubIndex: hubIdx })}
                    className="rounded-md border border-sky-500/40 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/20 disabled:opacity-40"
                  >
                    Hub {i + 1}
                  </button>
                ))}
              </div>
            </div>

            {/* Secret Action Cards Hand */}
            <div className="space-y-2">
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
                      Target City: {getMegaSpace(p.spaceIndex).name}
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

      {tab === 'log' && chatFilter !== 'log' && (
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
