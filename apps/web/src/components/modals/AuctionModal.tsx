import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Gavel } from 'lucide-react';
import { type AuctionState, type Player, type RoomSettings } from '@monopoly/shared';
import { formatMoney, TOKEN_META, currencyForMode } from '../../utils/tokens';
import { getAnySpaceInfo } from '../../utils/megaTypes';

interface AuctionModalProps {
  auction: AuctionState;
  players: Player[];
  youPlayerId: string | null;
  settings: RoomSettings;
  onBid: (amount: number) => Promise<boolean>;
  onPass: () => Promise<boolean>;
}

export function AuctionModal({
  auction,
  players,
  youPlayerId,
  settings,
  onBid,
  onPass,
}: AuctionModalProps) {
  const cur = currencyForMode(settings.mode);
  const space = getAnySpaceInfo(
    settings.mode,
    settings.megaVariant ?? 'POLYGON_81',
    auction.spaceIndex,
  );
  const highestBidder = auction.highestBidderId
    ? players.find((p) => p.id === auction.highestBidderId)
    : null;
  const you = players.find((p) => p.id === youPlayerId) ?? null;
  const isActiveBidder = Boolean(you && auction.activeBidderIds.includes(you.id));

  const [now, setNow] = useState(() => Date.now());
  const [customBid, setCustomBid] = useState('');

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(t);
  }, []);

  const remainingMs = Math.max(0, auction.endsAt - now);
  const totalMs = Math.max(1000, settings.auctionTimerSeconds * 1000);
  const pct = Math.min(100, (remainingMs / totalMs) * 100);
  const remainingSec = Math.ceil(remainingMs / 1000);

  const increments = [1, 10, 50, 100];

  const handleCustomBid = () => {
    const val = Number.parseInt(customBid, 10);
    if (Number.isFinite(val) && val > auction.highestBid) {
      void onBid(val);
      setCustomBid('');
    }
  };

  return (
    <div
      data-testid="auction-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
        className="w-full max-w-md rounded-3xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Gavel className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Live Property Auction</h2>
              <p className="text-xs text-slate-400">{remainingSec}s remaining</p>
            </div>
          </div>
          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300">
            {auction.activeBidderIds.length} active
          </span>
        </div>

        {/* Countdown progress bar (GPU-composited scaleX) */}
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full w-full origin-left bg-amber-400 transition-transform duration-200 ease-linear"
            style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }}
          />
        </div>

        {/* Property Deed Summary */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-center">
          {space.badgeHex && space.badgeLabel && (
            <div
              className="mx-auto mb-2 inline-block rounded-md px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider"
              style={{
                backgroundColor: space.badgeHex,
                color: space.badgeTextHex ?? '#FFFFFF',
              }}
            >
              {space.badgeLabel}
            </div>
          )}
          <div className="text-lg font-extrabold text-white">{space.name}</div>
          {space.price !== undefined && (
            <div className="text-xs text-slate-400">Face Value: {formatMoney(space.price, cur)}</div>
          )}
        </div>

        {/* Current Highest Bid */}
        <div className="flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-emerald-300">
              Highest Bid
            </div>
            <div className="text-2xl font-black text-white">
              {formatMoney(auction.highestBid, cur)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-400">Leading Bidder</div>
            {highestBidder ? (
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                <span>{TOKEN_META[highestBidder.token].emoji}</span>
                <span>{highestBidder.name}</span>
              </div>
            ) : (
              <span className="text-xs text-slate-400">No bids yet</span>
            )}
          </div>
        </div>

        {/* Bidding Controls */}
        {isActiveBidder && you ? (
          <div className="space-y-3">
            <div className="grid grid-cols-4 gap-2">
              {increments.map((inc) => {
                const target = auction.highestBid + inc;
                const canAfford = you.cash >= target;
                return (
                  <button
                    key={inc}
                    type="button"
                    data-testid={`auction-bid-btn-${inc}`}
                    disabled={!canAfford}
                    onClick={() => void onBid(target)}
                    className="rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    +{cur}{inc}
                    <div className="text-[10px] font-semibold opacity-80">{cur}{target}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <input
                type="number"
                min={auction.highestBid + 1}
                max={you.cash}
                value={customBid}
                onChange={(e) => setCustomBid(e.target.value)}
                placeholder={`Custom > ${cur}${auction.highestBid}`}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCustomBid}
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
              >
                Bid
              </button>
              <button
                type="button"
                data-testid="auction-pass-btn"
                onClick={() => void onPass()}
                className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
              >
                Pass
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-slate-800/70 py-3 text-center text-xs text-slate-400">
            {you
              ? 'You have passed on this auction.'
              : 'Spectating live auction...'}
          </div>
        )}
      </motion.div>
    </div>
  );
}
