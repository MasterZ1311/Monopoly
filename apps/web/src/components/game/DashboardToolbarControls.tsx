import { Cpu, Fullscreen, Leaf, Maximize2, Minimize2, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { isEcoGraphics, useThemeStore } from '../../utils/theme';

interface DashboardToolbarControlsProps {
  focusBoard: boolean;
  onToggleFocus: () => void;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  onToggleFullscreen: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

/**
 * Shared full-screen dashboard toolbar controls for both Classic and Mega tables:
 * - Eco / High / Auto Graphics Quality cycler (lightweight laptop optimization)
 * - Focus Board mode toggle (hides sidebars on desktop)
 * - Full-Screen Dashboard toggle (Browser Fullscreen API)
 * - Sound Mute toggle
 */
export function DashboardToolbarControls({
  focusBoard,
  onToggleFocus,
  isFullscreen,
  fullscreenSupported,
  onToggleFullscreen,
  muted,
  onToggleMute,
}: DashboardToolbarControlsProps) {
  const graphicsMode = useThemeStore((s) => s.graphicsMode);
  const cycleGraphicsMode = useThemeStore((s) => s.cycleGraphicsMode);
  const effectiveEco = isEcoGraphics(graphicsMode);

  const qualityLabel =
    graphicsMode === 'auto'
      ? `Auto · ${effectiveEco ? 'Eco' : 'High'}`
      : graphicsMode === 'eco'
        ? 'Eco'
        : 'High';

  const qualityTitle = `Graphics: ${qualityLabel} (click to cycle Auto / Eco / High for laptop performance)`;

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        data-testid="graphics-mode-btn"
        onClick={cycleGraphicsMode}
        title={qualityTitle}
        aria-label={qualityTitle}
        className={`btn-tactile inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors duration-150 ${
          effectiveEco
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
            : 'border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
        }`}
      >
        {graphicsMode === 'auto' ? (
          <Cpu className="h-3.5 w-3.5" />
        ) : effectiveEco ? (
          <Leaf className="h-3.5 w-3.5" />
        ) : (
          <Sparkles className="h-3.5 w-3.5" />
        )}
        <span className="hidden xl:inline">{qualityLabel}</span>
        <span className="xl:hidden">{effectiveEco ? 'Eco' : 'HQ'}</span>
      </button>

      <button
        type="button"
        onClick={onToggleFocus}
        aria-pressed={focusBoard}
        title={focusBoard ? 'Show Sidebars (F)' : 'Focus Board (F)'}
        className={`btn-tactile hidden lg:inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors duration-150 ${
          focusBoard
            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
            : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
        }`}
      >
        {focusBoard ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        <span className="hidden xl:inline">{focusBoard ? 'Exit Focus' : 'Focus'}</span>
      </button>

      {fullscreenSupported && (
        <button
          type="button"
          data-testid="fullscreen-dashboard-btn"
          onClick={onToggleFullscreen}
          aria-pressed={isFullscreen}
          title={isFullscreen ? 'Exit Full-Screen Dashboard (Shift+F)' : 'Full-Screen Dashboard (Shift+F)'}
          className={`btn-tactile inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors duration-150 ${
            isFullscreen
              ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
              : 'border-slate-700/80 bg-slate-900 text-slate-200 hover:bg-slate-800'
          }`}
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Fullscreen className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{isFullscreen ? 'Exit Full' : 'Full Screen'}</span>
        </button>
      )}

      <button
        type="button"
        onClick={onToggleMute}
        title={muted ? 'Unmute Sound' : 'Mute Sound'}
        className="btn-tactile rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800"
      >
        {muted ? (
          <VolumeX className="h-3.5 w-3.5 text-slate-500" />
        ) : (
          <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
        )}
      </button>
    </div>
  );
}
