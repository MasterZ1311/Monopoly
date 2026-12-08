import { Minus, Plus } from 'lucide-react';
import {
  clampFollowDistance,
  roundFollowDistance,
  type FollowDistanceBounds,
} from './three/followCamera';

interface FollowDistanceControlProps {
  distance: number;
  bounds: FollowDistanceBounds;
  onChange: (distance: number) => void;
  className?: string;
}

export function FollowDistanceControl({
  distance,
  bounds,
  onChange,
  className = '',
}: FollowDistanceControlProps) {
  const clamped = clampFollowDistance(distance, bounds);

  const stepBy = (delta: number) => {
    onChange(roundFollowDistance(clampFollowDistance(clamped + delta, bounds)));
  };

  return (
    <div
      className={`pointer-events-auto inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-slate-950/90 px-2 py-1 text-[11px] text-slate-200 shadow-lg backdrop-blur-xs ${className}`}
      title="Follow camera distance (or scroll on board)"
    >
      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Dist</span>
      <button
        type="button"
        onClick={() => stepBy(-bounds.step)}
        disabled={clamped <= bounds.min + 0.01}
        aria-label="Closer follow distance"
        title="Closer"
        className="rounded p-0.5 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40"
      >
        <Minus className="h-3 w-3" />
      </button>
      <input
        type="range"
        min={bounds.min}
        max={bounds.max}
        step={bounds.step}
        value={clamped}
        onChange={(e) => onChange(roundFollowDistance(Number(e.target.value)))}
        aria-label="Follow camera distance"
        data-testid="follow-distance-slider"
        className="h-1.5 w-16 sm:w-20 cursor-pointer accent-amber-400"
      />
      <button
        type="button"
        onClick={() => stepBy(bounds.step)}
        disabled={clamped >= bounds.max - 0.01}
        aria-label="Farther follow distance"
        title="Farther"
        className="rounded p-0.5 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40"
      >
        <Plus className="h-3 w-3" />
      </button>
      <span className="w-7 text-right font-mono text-[10px] font-semibold text-amber-200 tabular-nums">
        {clamped.toFixed(1)}
      </span>
    </div>
  );
}
