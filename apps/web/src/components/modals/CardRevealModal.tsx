import { motion } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import type { CardDefinition, Player } from '@monopoly/shared';

interface CardRevealModalProps {
  card: CardDefinition;
  player?: Player;
  onClose: () => void;
}

export function CardRevealModal({ card, player, onClose }: CardRevealModalProps) {
  const isChance = card.deck === 'CHANCE';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
        className={`w-full max-w-sm rounded-3xl border-4 p-6 shadow-2xl ${
          isChance
            ? 'border-orange-400 bg-gradient-to-br from-orange-50 to-amber-100 text-slate-900'
            : 'border-sky-400 bg-gradient-to-br from-sky-50 to-blue-100 text-slate-900'
        }`}
      >
        <div className="mb-3.5 overflow-hidden rounded-2xl border border-black/10 bg-white/60 shadow-inner">
          <img
            src={isChance ? '/assets/images/card-chance.webp' : '/assets/images/card-community-chest.webp'}
            alt={isChance ? 'Chance Card Artwork' : 'Community Chest Card Artwork'}
            className="h-32 w-full object-cover"
          />
        </div>

        <div className="flex items-center justify-between mb-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${
              isChance ? 'bg-orange-500 text-white' : 'bg-sky-600 text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isChance ? 'Chance' : 'Community Chest'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-600 hover:bg-black/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {player && (
          <p className="text-xs font-semibold text-slate-600 mb-2">
            Drawn by {player.name}
          </p>
        )}

        <p className="text-base font-bold leading-snug text-slate-900 py-3">
          {card.text}
        </p>

        <button
          type="button"
          onClick={onClose}
          className="btn-tactile mt-3 w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
        >
          Continue
        </button>
      </motion.div>
    </div>
  );
}
