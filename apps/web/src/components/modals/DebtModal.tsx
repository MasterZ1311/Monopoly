import { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Building2, Handshake, Skull } from 'lucide-react';
import type { DebtContext, Player } from '@monopoly/shared';
import { formatMoney } from '../../utils/tokens';

interface DebtModalProps {
  debt: DebtContext;
  players: Player[];
  youPlayerId: string | null;
  currencySymbol?: string;
  onPayDebt: () => Promise<boolean>;
  onDeclareBankruptcy: () => Promise<boolean>;
  onOpenProperties: () => void;
  onOpenTrade: () => void;
}

export function DebtModal({
  debt,
  players,
  youPlayerId,
  currencySymbol = '$',
  onPayDebt,
  onDeclareBankruptcy,
  onOpenProperties,
  onOpenTrade,
}: DebtModalProps) {
  const [confirmBankrupt, setConfirmBankrupt] = useState(false);
  const debtor = players.find((p) => p.id === debt.debtorId);
  if (!debtor || debtor.id !== youPlayerId) return null;

  const creditorName =
    debt.creditorId === 'BANK'
      ? 'The Bank'
      : players.find((p) => p.id === debt.creditorId)?.name ?? 'Opponent';

  const shortfall = Math.max(0, debt.amountOwed - debtor.cash);
  const canPay = debtor.cash >= debt.amountOwed;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.96 }}
      transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
      className="fixed bottom-4 left-1/2 z-40 w-[min(94vw,520px)] -translate-x-1/2 rounded-2xl border-2 border-rose-500/70 bg-slate-950/95 p-4 text-slate-100 shadow-2xl backdrop-blur"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-rose-300">Debt Resolution Required</h3>
            <span className="text-xs font-bold text-slate-300">
              To: {creditorName}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">{debt.reason}</p>

          <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-900 p-2.5 text-center text-xs">
            <div>
              <div className="text-[10px] text-slate-400">Owed</div>
              <div className="font-bold text-rose-400">{formatMoney(debt.amountOwed, currencySymbol)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Your Cash</div>
              <div className="font-bold text-emerald-400">{formatMoney(debtor.cash, currencySymbol)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Shortfall</div>
              <div className="font-bold text-amber-300">{formatMoney(shortfall, currencySymbol)}</div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenProperties}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Building2 className="h-3.5 w-3.5" />
              Sell / Mortgage
            </button>
            <button
              type="button"
              onClick={onOpenTrade}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Handshake className="h-3.5 w-3.5" />
              Trade
            </button>

            <button
              type="button"
              data-testid="debt-pay-btn"
              disabled={!canPay}
              onClick={() => void onPayDebt()}
              className="ml-auto rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Pay Debt
            </button>

            {!confirmBankrupt ? (
              <button
                type="button"
                data-testid="bankrupt-btn"
                onClick={() => setConfirmBankrupt(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
              >
                <Skull className="h-3.5 w-3.5" />
                Bankrupt
              </button>
            ) : (
              <button
                type="button"
                data-testid="bankrupt-btn"
                onClick={() => void onDeclareBankruptcy()}
                className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-rose-500"
              >
                Confirm Bankruptcy
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
