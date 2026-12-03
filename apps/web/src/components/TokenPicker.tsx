import { TOKEN_IDS, type TokenId } from '@monopoly/shared';
import { TOKEN_META } from '../utils/tokens';

interface TokenPickerProps {
  selected: TokenId;
  takenTokens?: TokenId[];
  onSelect: (token: TokenId) => void;
  disabled?: boolean;
}

export function TokenPicker({ selected, takenTokens = [], onSelect, disabled = false }: TokenPickerProps) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {TOKEN_IDS.map((id) => {
        const meta = TOKEN_META[id];
        const isSelected = selected === id;
        const isTaken = !isSelected && takenTokens.includes(id);

        return (
          <button
            key={id}
            type="button"
            disabled={disabled || isTaken}
            onClick={() => onSelect(id)}
            title={isTaken ? `${meta.label} (Taken)` : meta.label}
            className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2 text-xs transition ${
              isSelected
                ? 'border-emerald-400 bg-emerald-500/20 text-white shadow-sm ring-1 ring-emerald-400/50'
                : isTaken
                  ? 'cursor-not-allowed border-slate-800 bg-slate-900/40 text-slate-600 opacity-50'
                  : 'border-slate-700/80 bg-slate-800/60 text-slate-200 hover:border-slate-500 hover:bg-slate-800'
            }`}
          >
            <span className="text-xl leading-none">{meta.emoji}</span>
            <span className="mt-1 truncate text-[11px] font-medium">{meta.label}</span>
          </button>
        );
      })}
    </div>
  );
}
