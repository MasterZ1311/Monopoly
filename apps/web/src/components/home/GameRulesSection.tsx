import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Building2,
  Coins,
  Dices,
  Flame,
  Gavel,
  GitBranch,
  KeyRound,
  Layers,
  Shield,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import type { GameMode } from '@monopoly/shared';
import { SpotlightCard } from '../ux/SpotlightCard';

interface GameRulesSectionProps {
  activeMode?: GameMode;
}

export function GameRulesSection({ activeMode = 'CLASSIC' }: GameRulesSectionProps) {
  const [rulesTab, setRulesTab] = useState<'CLASSIC' | 'MEGA'>(activeMode);

  return (
    <section
      aria-label="Game Rules"
      className="w-full max-w-3xl mx-auto rounded-3xl border border-slate-800 bg-slate-900/85 p-5 sm:p-7 shadow-2xl backdrop-blur"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              Official &amp; Mega Rules Guide
            </h2>
            <p className="text-xs text-slate-400">
              Everything you need to know before rolling the dice
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-950/80 p-1 border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setRulesTab('CLASSIC')}
            className={`btn-tactile rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              rulesTab === 'CLASSIC'
                ? 'bg-emerald-500 text-slate-950 shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Classic (40)
          </button>
          <button
            type="button"
            onClick={() => setRulesTab('MEGA')}
            className={`btn-tactile rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              rulesTab === 'MEGA'
                ? 'bg-amber-400 text-slate-950 shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Mega (81 · 3 Dice)
          </button>
        </div>
      </div>

      {rulesTab === 'CLASSIC' ? (
        <motion.div
          key="classic-rules"
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
          className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs text-slate-300"
        >
          <SpotlightCard accent="emerald" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-emerald-500/40">
            <div className="flex items-center gap-2 font-bold text-white">
              <Coins className="h-4 w-4 text-emerald-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
              Setup &amp; Turn Flow
            </div>
            <p className="leading-relaxed text-slate-400">
              2–12 players start on <strong>GO</strong> with <strong>$1,500</strong> (configurable in lobby).
              Roll 2d6 to move clockwise; passing or landing on GO pays <strong>$200</strong> (or $400 with Double GO).
            </p>
          </SpotlightCard>

          <SpotlightCard accent="sky" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-sky-500/40">
            <div className="flex items-center gap-2 font-bold text-white">
              <Dices className="h-4 w-4 text-sky-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
              Doubles &amp; Jail
            </div>
            <p className="leading-relaxed text-slate-400">
              Rolling doubles grants a bonus turn—but <strong>3 consecutive doubles</strong> sends you straight to Jail.
              Escape by paying <strong>$50</strong>, using a <em>Get Out of Jail Free</em> card, or rolling doubles within 3 turns.
            </p>
          </SpotlightCard>

          <SpotlightCard accent="amber" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-amber-500/40">
            <div className="flex items-center gap-2 font-bold text-white">
              <Gavel className="h-4 w-4 text-amber-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
              Buying &amp; Live Auctions
            </div>
            <p className="leading-relaxed text-slate-400">
              Land on an unowned property to buy it at face value. If you decline, an <strong>instant live auction</strong> opens
              for all active players (starting at $1 with an anti-snipe countdown).
            </p>
          </SpotlightCard>

          <SpotlightCard accent="emerald" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-emerald-500/40">
            <div className="flex items-center gap-2 font-bold text-white">
              <Building2 className="h-4 w-4 text-emerald-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
              Monopolies &amp; Even Building
            </div>
            <p className="leading-relaxed text-slate-400">
              Own all deeds in a color set for <strong>2× base rent</strong> and unlock building. Houses must be built &amp; sold
              <strong> evenly</strong> (4 houses → 1 Hotel). Bank pool is strictly capped at <strong>32 Houses &amp; 12 Hotels</strong>.
            </p>
          </SpotlightCard>

          <SpotlightCard accent="rose" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-rose-500/40">
            <div className="flex items-center gap-2 font-bold text-white">
              <KeyRound className="h-4 w-4 text-rose-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
              Mortgages &amp; Trading
            </div>
            <p className="leading-relaxed text-slate-400">
              Mortgage unimproved deeds for <strong>50% value</strong> (mortgaged deeds collect $0 rent); unmortgage for{' '}
              <strong>+10% interest</strong>. Trade cash, unimproved properties, and Jail cards anytime.
            </p>
          </SpotlightCard>

          <SpotlightCard accent="amber" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-amber-500/40">
            <div className="flex items-center gap-2 font-bold text-white">
              <Trophy className="h-4 w-4 text-amber-300 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
              Debt &amp; Bankruptcy
            </div>
            <p className="leading-relaxed text-slate-400">
              If cash falls short of rent or taxes, raise funds by selling houses (50%), mortgaging, or trading.
              Declaring bankruptcy transfers assets to your creditor (or auctions them if owed to the Bank). Last player standing wins!
            </p>
          </SpotlightCard>
        </motion.div>
      ) : (
        <motion.div
          key="mega-rules"
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
          className="mt-5 space-y-3.5 text-xs text-slate-300"
        >
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-100 leading-relaxed">
            <strong>Mega Monopoly</strong> expands the game to <strong>up to 16 players</strong> across{' '}
            <strong>81-space Dual-Polygon</strong> &amp; <strong>120-space 3-Track Ultimate</strong> Indian boards featuring{' '}
            <strong>Indian cities &amp; landmarks</strong>, Rupees (<strong>₹</strong>), and <strong>3 dice</strong> rolled every turn.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <SpotlightCard accent="amber" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-amber-500/40">
              <div className="flex items-center gap-2 font-bold text-white">
                <Layers className="h-4 w-4 text-amber-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
                Heptagon + Pentagon &amp; 5 Bridges
              </div>
              <p className="leading-relaxed text-slate-400">
                <strong>Outer Heptagon (0–55):</strong> 7 sides, 28 global cities, 5 Transit Hubs, &amp; Central Mega Vault.{' '}
                <strong>Inner Pentagon (56–80):</strong> Elevated VIP ring with 15 luxury cities (2–3× rents, +$1,000 lap bonus).
                Cross via <strong>5 Radial Bridges</strong> (`4↔56, 15↔61, 27↔66, 39↔71, 51↔76`).
              </p>
            </SpotlightCard>

            <SpotlightCard accent="sky" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-sky-500/40">
              <div className="flex items-center gap-2 font-bold text-white">
                <Dices className="h-4 w-4 text-sky-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
                3 Dice &amp; Triples Teleport
              </div>
              <p className="leading-relaxed text-slate-400">
                Roll <strong>2d6 + 1 Mega Action Die</strong> (`+1`, `+2`, `+3`, <em>Mr. Monopoly</em> next-unowned jump,{' '}
                <em>Bus Ticket</em>, or <em>Ring-Switch</em>). Rolling <strong>Triples</strong> (e.g. `2-2-+2`) lets you{' '}
                <strong>teleport to ANY of the 81 spaces</strong>!
              </p>
            </SpotlightCard>

            <SpotlightCard accent="emerald" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-emerald-500/40">
              <div className="flex items-center gap-2 font-bold text-white">
                <Building2 className="h-4 w-4 text-emerald-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
                Skyscrapers &amp; Transit Depots
              </div>
              <p className="leading-relaxed text-slate-400">
                Once every city in a district has a Hotel, build <strong>Skyscrapers</strong> for <strong>2× Hotel Rent</strong>.
                Build <strong>Transit Depots</strong> ($500) on owned Transit Hubs to <strong>double</strong> their rent.
              </p>
            </SpotlightCard>

            <SpotlightCard accent="emerald" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-emerald-500/40">
              <div className="flex items-center gap-2 font-bold text-white">
                <TrendingUp className="h-4 w-4 text-emerald-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
                District Stock Exchange
              </div>
              <p className="leading-relaxed text-slate-400">
                Each of the 13 city districts has <strong>5 Shares</strong>. Shareholders earn <strong>10% build dividends</strong>{' '}
                whenever anyone builds in that district, and holding <strong>3+ shares</strong> gives a <strong>25% rent discount</strong>.
              </p>
            </SpotlightCard>

            <SpotlightCard accent="violet" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-violet-500/40">
              <div className="flex items-center gap-2 font-bold text-white">
                <Shield className="h-4 w-4 text-violet-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
                Action Cards &amp; Bus Tickets
              </div>
              <p className="leading-relaxed text-slate-400">
                Hold up to <strong>3 secret Action Cards</strong> (<em>Rent Shield</em>, <em>Double Rent</em>, <em>Sly Deal</em>,{' '}
                <em>Forced Auction</em>, <em>Express Bridge</em>, <em>Tax Dodge</em>) plus <strong>Bus Tickets</strong> to move 1–6 or warp to a Hub.
              </p>
            </SpotlightCard>

            <SpotlightCard accent="rose" className="group rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5 hover:border-rose-500/40">
              <div className="flex items-center gap-2 font-bold text-white">
                <Flame className="h-4 w-4 text-rose-400 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
                Market Events, Vault &amp; Teams
              </div>
              <p className="leading-relaxed text-slate-400">
                Every 4 rounds, a global <strong>Market Event</strong> shifts rents, taxes, or build costs. Taxes feed the{' '}
                <strong>Central Mega Vault</strong>. Enable <strong>Teams Mode</strong> (up to 4 alliances) to share monopolies and pay $0 rent to allies!
              </p>
            </SpotlightCard>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5 text-emerald-400" />
              <strong>Win Conditions:</strong> Last Standing, Wealth Target ($50k/$75k), or 40-Round Cap
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-sky-400" />
              Up to 12 Humans &amp; Bots via one `/room/:code` link
            </span>
          </div>
        </motion.div>
      )}
    </section>
  );
}
