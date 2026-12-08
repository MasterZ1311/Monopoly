import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeftRight, Check, X } from 'lucide-react';
import {
  type GameMode,
  type MegaVariant,
  type Player,
  type PlayerId,
  type PublicGameView,
  type SpaceIndex,
  type TradeBundle,
} from '@monopoly/shared';
import { formatMoney, TOKEN_META } from '../../utils/tokens';
import {
  getAnySpaceInfo,
  hasAnyGroupBuildings,
  type PublicMegaGameView,
  type PublicUltimateGameView,
} from '../../utils/megaTypes';

interface TradeBuilderModalProps {
  game: PublicGameView | PublicMegaGameView | PublicUltimateGameView;
  players: Player[];
  youPlayerId: string;
  mode?: GameMode;
  megaVariant?: MegaVariant;
  initialTargetPlayerId?: PlayerId | null;
  onClose: () => void;
  onPropose: (toPlayerId: string, offer: TradeBundle, request: TradeBundle) => Promise<boolean>;
  onRespond: (tradeId: string, decision: 'ACCEPT' | 'REJECT' | 'CANCEL') => Promise<boolean>;
}

export function TradeBuilderModal({
  game,
  players,
  youPlayerId,
  mode = 'CLASSIC',
  megaVariant = 'POLYGON_81',
  initialTargetPlayerId,
  onClose,
  onPropose,
  onRespond,
}: TradeBuilderModalProps) {
  const you = players.find((p) => p.id === youPlayerId);
  const partners = players.filter((p) => p.id !== youPlayerId && !p.bankrupt);

  const [targetId, setTargetId] = useState<string>(
    initialTargetPlayerId && partners.some((p) => p.id === initialTargetPlayerId)
      ? initialTargetPlayerId
      : (partners[0]?.id ?? ''),
  );

  const [offerCash, setOfferCash] = useState(0);
  const [offerProps, setOfferProps] = useState<SpaceIndex[]>([]);
  const [offerChance, setOfferChance] = useState(false);
  const [offerChest, setOfferChest] = useState(false);

  const [reqCash, setReqCash] = useState(0);
  const [reqProps, setReqProps] = useState<SpaceIndex[]>([]);
  const [reqChance, setReqChance] = useState(false);
  const [reqChest, setReqChest] = useState(false);

  if (!you) return null;

  const target = partners.find((p) => p.id === targetId);

  const myProperties = Object.values(game.properties).filter((p) => p.ownerId === you.id);
  const targetProperties = target
    ? Object.values(game.properties).filter((p) => p.ownerId === target.id)
    : [];

  const pendingTrades = game.activeTrades.filter(
    (t) => t.status === 'PENDING' && (t.toPlayerId === you.id || t.fromPlayerId === you.id),
  );

  const toggleProp = (list: SpaceIndex[], setList: (v: SpaceIndex[]) => void, idx: SpaceIndex) => {
    setList(list.includes(idx) ? list.filter((i) => i !== idx) : [...list, idx]);
  };

  const isTradeBlockedByHouses = (spaceIndex: SpaceIndex) =>
    hasAnyGroupBuildings(mode, megaVariant, game.properties, spaceIndex);

  const handleSubmit = async () => {
    if (!target) return;
    const ok = await onPropose(
      target.id,
      {
        cash: Math.max(0, Math.floor(offerCash)),
        propertyIndices: offerProps,
        getOutOfJailChance: offerChance,
        getOutOfJailChest: offerChest,
      },
      {
        cash: Math.max(0, Math.floor(reqCash)),
        propertyIndices: reqProps,
        getOutOfJailChance: reqChance,
        getOutOfJailChest: reqChest,
      },
    );
    if (ok) onClose();
  };

  const describeBundle = (b: TradeBundle) => {
    const parts: string[] = [];
    if (b.cash > 0) parts.push(formatMoney(b.cash));
    if (b.propertyIndices.length > 0) {
      parts.push(
        b.propertyIndices
          .map((idx) => getAnySpaceInfo(mode, megaVariant, idx).name)
          .join(', '),
      );
    }
    if (b.getOutOfJailChance) parts.push('Chance Jail Card');
    if (b.getOutOfJailChest) parts.push('Chest Jail Card');
    return parts.length > 0 ? parts.join(' + ') : 'Nothing';
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 6 }}
        transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-3xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold text-white">Trade Center</h2>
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
          {/* Active Pending Trades */}
          {pendingTrades.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Pending Offers
              </h3>
              {pendingTrades.map((t) => {
                const from = players.find((p) => p.id === t.fromPlayerId);
                const to = players.find((p) => p.id === t.toPlayerId);
                const isIncoming = t.toPlayerId === you.id;
                return (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between font-bold text-white">
                      <span>
                        {from?.name} → {to?.name}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg bg-slate-950/60 p-2">
                        <div className="text-slate-400">Offers:</div>
                        <div className="font-semibold text-emerald-300">{describeBundle(t.offer)}</div>
                      </div>
                      <div className="rounded-lg bg-slate-950/60 p-2">
                        <div className="text-slate-400">Requests:</div>
                        <div className="font-semibold text-sky-300">{describeBundle(t.request)}</div>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      {isIncoming ? (
                        <>
                          <button
                            type="button"
                            data-testid="trade-reject-btn"
                            onClick={() => void onRespond(t.id, 'REJECT')}
                            className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-bold text-rose-300 hover:bg-rose-500/25"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            data-testid="trade-accept-btn"
                            onClick={() => void onRespond(t.id, 'ACCEPT')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-emerald-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Accept
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onRespond(t.id, 'CANCEL')}
                          className="rounded-lg bg-slate-800 px-3 py-1.5 font-semibold text-slate-300 hover:bg-slate-700"
                        >
                          Cancel Offer
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* New Trade Proposal */}
          {partners.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-6">
              No active opponents available to trade with.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-slate-300">Trade With:</label>
                <select
                  value={targetId}
                  onChange={(e) => {
                    setTargetId(e.target.value);
                    setReqProps([]);
                    setReqCash(0);
                    setReqChance(false);
                    setReqChest(false);
                  }}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white"
                >
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {TOKEN_META[p.token].emoji} {p.name} ({formatMoney(p.cash)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* You Offer */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    You Offer ({you.name})
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Cash (Max {formatMoney(you.cash)})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={you.cash}
                      value={offerCash}
                      onChange={(e) => setOfferCash(Math.min(you.cash, Math.max(0, Number(e.target.value) || 0)))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1 max-h-40 overflow-y-auto thin-scrollbar">
                    {myProperties.length === 0 && (
                      <div className="text-[11px] text-slate-500">No properties owned</div>
                    )}
                    {myProperties.map((prop) => {
                      const sp = getAnySpaceInfo(mode, megaVariant, prop.spaceIndex);
                      const blocked = isTradeBlockedByHouses(prop.spaceIndex);
                      const selected = offerProps.includes(prop.spaceIndex);
                      return (
                        <button
                          key={prop.spaceIndex}
                          type="button"
                          disabled={blocked}
                          title={blocked ? 'Sell houses first' : sp.name}
                          onClick={() => toggleProp(offerProps, setOfferProps, prop.spaceIndex)}
                          className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] transition ${
                            selected
                              ? 'border-emerald-400 bg-emerald-500/20 text-white'
                              : blocked
                                ? 'cursor-not-allowed border-slate-800 bg-slate-900/40 text-slate-500 opacity-50'
                                : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {sp.badgeHex && (
                            <span
                              className="h-3 w-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: sp.badgeHex }}
                            />
                          )}
                          <span className="truncate flex-1">{sp.name}</span>
                          {prop.mortgaged && <span className="text-rose-400 font-bold">M</span>}
                        </button>
                      );
                    })}
                  </div>
                  {(you.getOutOfJailChance || you.getOutOfJailChest) && (
                    <div className="space-y-1 pt-1 text-[11px]">
                      {you.getOutOfJailChance && (
                        <label className="flex items-center gap-2 text-slate-300">
                          <input
                            type="checkbox"
                            checked={offerChance}
                            onChange={(e) => setOfferChance(e.target.checked)}
                          />
                          Get Out of Jail (Chance)
                        </label>
                      )}
                      {you.getOutOfJailChest && (
                        <label className="flex items-center gap-2 text-slate-300">
                          <input
                            type="checkbox"
                            checked={offerChest}
                            onChange={(e) => setOfferChest(e.target.checked)}
                          />
                          Get Out of Jail (Chest)
                        </label>
                      )}
                    </div>
                  )}
                </div>

                {/* You Request */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-sky-400">
                    You Request ({target?.name ?? '—'})
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Cash (Max {formatMoney(target?.cash ?? 0)})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={target?.cash ?? 0}
                      value={reqCash}
                      onChange={(e) =>
                        setReqCash(Math.min(target?.cash ?? 0, Math.max(0, Number(e.target.value) || 0)))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1 max-h-40 overflow-y-auto thin-scrollbar">
                    {targetProperties.length === 0 && (
                      <div className="text-[11px] text-slate-500">No properties owned</div>
                    )}
                    {targetProperties.map((prop) => {
                      const sp = getAnySpaceInfo(mode, megaVariant, prop.spaceIndex);
                      const blocked = isTradeBlockedByHouses(prop.spaceIndex);
                      const selected = reqProps.includes(prop.spaceIndex);
                      return (
                        <button
                          key={prop.spaceIndex}
                          type="button"
                          disabled={blocked}
                          title={blocked ? 'Sell houses first' : sp.name}
                          onClick={() => toggleProp(reqProps, setReqProps, prop.spaceIndex)}
                          className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] transition ${
                            selected
                              ? 'border-sky-400 bg-sky-500/20 text-white'
                              : blocked
                                ? 'cursor-not-allowed border-slate-800 bg-slate-900/40 text-slate-500 opacity-50'
                                : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {sp.badgeHex && (
                            <span
                              className="h-3 w-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: sp.badgeHex }}
                            />
                          )}
                          <span className="truncate flex-1">{sp.name}</span>
                          {prop.mortgaged && <span className="text-rose-400 font-bold">M</span>}
                        </button>
                      );
                    })}
                  </div>
                  {(target?.getOutOfJailChance || target?.getOutOfJailChest) && (
                    <div className="space-y-1 pt-1 text-[11px]">
                      {target.getOutOfJailChance && (
                        <label className="flex items-center gap-2 text-slate-300">
                          <input
                            type="checkbox"
                            checked={reqChance}
                            onChange={(e) => setReqChance(e.target.checked)}
                          />
                          Get Out of Jail (Chance)
                        </label>
                      )}
                      {target.getOutOfJailChest && (
                        <label className="flex items-center gap-2 text-slate-300">
                          <input
                            type="checkbox"
                            checked={reqChest}
                            onChange={(e) => setReqChest(e.target.checked)}
                          />
                          Get Out of Jail (Chest)
                        </label>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
          >
            Close
          </button>
          {partners.length > 0 && (
            <button
              type="button"
              data-testid="trade-submit-btn"
              onClick={() => void handleSubmit()}
              className="btn-tactile rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              Send Trade Offer
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
