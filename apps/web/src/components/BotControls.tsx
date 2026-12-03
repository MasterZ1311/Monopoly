import { useState } from 'react';
import { Bot, Plus } from 'lucide-react';

interface BotControlsProps {
  disabled: boolean;
  onAddBot: (difficulty: 'EASY' | 'BALANCED') => void;
}

export function BotControls({ disabled, onAddBot }: BotControlsProps) {
  const [difficulty, setDifficulty] = useState<'EASY' | 'BALANCED'>('BALANCED');

  return (
    <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-2.5">
      <Bot className="h-4 w-4 text-sky-400 shrink-0 ml-1" />
      <select
        value={difficulty}
        disabled={disabled}
        onChange={(e) => setDifficulty(e.target.value as 'EASY' | 'BALANCED')}
        className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 disabled:opacity-50"
      >
        <option value="BALANCED">Bot: Balanced</option>
        <option value="EASY">Bot: Easy</option>
      </select>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onAddBot(difficulty)}
        className="ml-auto inline-flex items-center gap-1 rounded-lg bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" />
        Add Bot
      </button>
    </div>
  );
}
