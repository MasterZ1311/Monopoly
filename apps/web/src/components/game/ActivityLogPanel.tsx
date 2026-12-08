import { ScrollText } from 'lucide-react';
import type { GameLogEntry } from '@monopoly/shared';

interface ActivityLogPanelProps {
  log: ReadonlyArray<GameLogEntry>;
  compact?: boolean;
}

const TYPE_STYLE: Record<string, string> = {
  ROLL: 'bg-sky-500/20 text-sky-300',
  BUY: 'bg-emerald-500/20 text-emerald-300',
  RENT: 'bg-rose-500/20 text-rose-300',
  AUCTION: 'bg-amber-500/20 text-amber-300',
  TRADE: 'bg-violet-500/20 text-violet-300',
  STOCK: 'bg-teal-500/20 text-teal-300',
  CARD: 'bg-indigo-500/20 text-indigo-300',
  JAIL: 'bg-orange-500/20 text-orange-300',
  BUILD: 'bg-emerald-500/20 text-emerald-300',
  MARKET: 'bg-orange-500/20 text-orange-300',
};

export function ActivityLogPanel({ log, compact = false }: ActivityLogPanelProps) {
  const recent = [...log].reverse();

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/85 overflow-hidden">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/60 px-3 py-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-200">
          <ScrollText className="h-3.5 w-3.5 text-emerald-400" />
          <span>Activity Log</span>
        </div>
        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-400">
          {log.length}
        </span>
      </div>

      <div
        className={`flex-1 overflow-y-auto thin-scrollbar p-2 space-y-1.5 ${
          compact ? 'max-h-48' : ''
        }`}
      >
        {recent.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-slate-500">No events recorded yet.</p>
        ) : (
          recent.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-slate-800/80 bg-slate-950/55 px-2.5 py-1.5 text-[11px] leading-snug text-slate-300"
            >
              <span
                className={`mr-1.5 inline-block rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                  TYPE_STYLE[entry.type] ?? 'bg-slate-800 text-slate-400'
                }`}
              >
                {entry.type}
              </span>
              <span>{entry.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
