import { motion } from 'framer-motion';
import { ArrowLeftRight, Eye, X } from 'lucide-react';
import type { GameMode, MegaVariant, Player, TradeBundle, TradeOffer } from '@monopoly/shared';
import { currencyForMode, formatMoney, TOKEN_META } from '../../utils/tokens';
import { getAnySpaceInfo } from '../../utils/megaTypes';

interface LiveTradeBannerProps {
  trade: TradeOffer;
  players: Player[];
  mode?: GameMode;
  megaVariant?: MegaVariant;
  onInspect: () => void;
  onDismiss: () => void;
}

function summarizeBundle(
  bundle: TradeBundle,
  mode: GameMode,
  megaVariant: MegaVariant,
): string {
  const parts: string[] = [];
  if (bundle.cash > 0) parts.push(formatMoney(bundle.cash, currencyForMode(mode)));
  if (bundle.propertyIndices.length > 0) {
    parts.push(
      bundle.propertyIndices
        .map((idx) => getAnySpaceInfo(mode, megaVariant, idx).name)
        .join(', '),
    );
  }
  if (bundle.getOutOfJailChance) parts.push('Chance Jail Card');
  if (bundle.getOutOfJailChest) parts.push('Chest Jail Card');
  return parts.length > 0 ? parts.join(' + ') : 'Nothing';
}

export function LiveTradeBanner({
  trade,
  players,
  mode = 'CLASSIC',
  megaVariant = 'POLYGON_81',
  onInspect,
  onDismiss,
}: LiveTradeBannerProps) {
  const from = players.find((p) => p.id === trade.fromPlayerId);
  const to = players.find((p) => p.id === trade.toPlayerId);
  if (!from || !to) return null;

  return (
    <motion.div
      data-testid="live-trade-banner"
      initial={{ opacity: 0, y: -12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, scale: 0.96 }}
      transition={{ duration: 0.2 }}
      className="fixed top-14 left-1/2 z-40 w-[min(94vw,460px)] -translate-x-1/2 rounded-2xl border border-emerald-500/50 bg-slate-950/95 p-3 text-slate-100 shadow-2xl backdrop-blur"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-300">
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
          <span>Live Trade Proposed</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss trade alert"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-white">
        <span>
          {TOKEN_META[from.token].emoji} {from.name}
        </span>
        <span className="text-slate-400">→</span>
        <span>
          {TOKEN_META[to.token].emoji} {to.name}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5">
          <div className="text-[10px] font-semibold text-slate-400">{from.name} offers</div>
          <div className="truncate font-bold text-emerald-300">
            {summarizeBundle(trade.offer, mode, megaVariant)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5">
          <div className="text-[10px] font-semibold text-slate-400">Requests</div>
          <div className="truncate font-bold text-sky-300">
            {summarizeBundle(trade.request, mode, megaVariant)}
          </div>
        </div>
      </div>

      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={onInspect}
          className="btn-tactile inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
        >
          <Eye className="h-3 w-3" />
          View Table Trades
        </button>
      </div>
    </motion.div>
  );
}
