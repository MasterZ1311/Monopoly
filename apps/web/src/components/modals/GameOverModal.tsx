import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { RotateCcw, Sparkles, Trophy } from 'lucide-react';
import type { Player } from '@monopoly/shared';
import type { GameOverSummary } from '../../store/roomStore';
import { formatMoney, TOKEN_META } from '../../utils/tokens';

interface GameOverModalProps {
  summary: GameOverSummary;
  players: Player[];
  currencySymbol?: string;
  isHost?: boolean;
  onRematch?: () => void;
}

const CELEBRATION_SPARKS = [
  { x: -90, y: -60, color: '#FACC15', delay: 0.05 },
  { x: 92, y: -55, color: '#34D399', delay: 0.08 },
  { x: -115, y: 10, color: '#38BDF8', delay: 0.12 },
  { x: 112, y: 16, color: '#FB7185', delay: 0.1 },
  { x: -55, y: -90, color: '#A78BFA', delay: 0.14 },
  { x: 58, y: -88, color: '#F59E0B', delay: 0.06 },
];

export function GameOverModal({
  summary,
  players,
  currencySymbol = '$',
  isHost,
  onRematch,
}: GameOverModalProps) {
  const winner = players.find((p) => p.id === summary.winnerId);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }}
        className="relative w-full max-w-md rounded-3xl border border-amber-500/40 bg-slate-900 p-6 text-center text-slate-100 shadow-2xl space-y-5 overflow-hidden"
      >
        <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
          {CELEBRATION_SPARKS.map((spark, i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0.95, x: 0, y: 0, scale: 0.6 }}
              animate={{ opacity: 0, x: spark.x, y: spark.y, scale: 1.2 }}
              transition={{ duration: 0.75, delay: spark.delay, ease: [0.23, 1, 0.32, 1] }}
              className="pointer-events-none absolute h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: spark.color }}
            />
          ))}
          <motion.div
            initial={{ scale: 0.75, rotate: -8 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', duration: 0.55, bounce: 0.3 }}
            className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400"
          >
            <Trophy className="h-9 w-9" />
          </motion.div>
        </div>

        <div>
          <div className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-widest text-amber-400">
            <Sparkles className="h-3.5 w-3.5" />
            Game Over
          </div>
          <h2 className="mt-1 text-2xl font-black text-white">
            {winner ? `${TOKEN_META[winner.token].emoji} ${winner.name} Wins!` : 'Victory!'}
          </h2>
        </div>

        <div className="space-y-2 text-left">
          {summary.standings.map((row, idx) => {
            const p = players.find((pl) => pl.id === row.playerId);
            if (!p) return null;
            return (
              <motion.div
                key={row.playerId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: Math.min(0.2, 0.08 + idx * 0.04),
                  ease: [0.23, 1, 0.32, 1],
                }}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                  idx === 0
                    ? 'border-amber-500/40 bg-amber-500/10'
                    : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-400">#{idx + 1}</span>
                  <span className="text-base">{TOKEN_META[p.token].emoji}</span>
                  <span className="font-semibold text-white">{p.name}</span>
                  {row.bankrupt && (
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-300">
                      Bankrupt
                    </span>
                  )}
                </div>
                <span className="font-bold text-emerald-400">
                  {formatMoney(row.netWorth, currencySymbol)}
                </span>
              </motion.div>
            );
          })}
        </div>

        <div className="space-y-2">
          {isHost && onRematch && (
            <button
              type="button"
              onClick={onRematch}
              className="btn-tactile flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              <RotateCcw className="h-4 w-4" />
              Play Again (Rematch)
            </button>
          )}
          <Link
            to="/"
            className="btn-tactile block w-full rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700"
          >
            Back to Home
          </Link>
        </div>
      </motion.div>
    </motion.div>
  );
}
