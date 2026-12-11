import { useEffect, useRef, useState } from 'react';
import { Cpu, Leaf, Moon, Palette, RotateCcw, Sparkles, Sun } from 'lucide-react';
import {
  TABLETOP_THEMES,
  type GraphicsMode,
  type ThemeId,
  isEcoGraphics,
  useThemeStore,
} from '../utils/theme';

export function ThemePicker() {
  const {
    themeId,
    customAccent,
    colorMode,
    graphicsMode,
    setTheme,
    setCustomAccent,
    setColorMode,
    setGraphicsMode,
  } = useThemeStore();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeTheme = TABLETOP_THEMES[themeId];
  const activeAccent = customAccent ?? activeTheme.uiAccent;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="theme-picker-btn"
        onClick={() => setOpen((o) => !o)}
        title="Customize UI & Board Theme"
        className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
      >
        <span
          className="h-2.5 w-2.5 rounded-full border border-white/50"
          style={{ backgroundColor: activeAccent }}
        />
        <Palette className="h-3.5 w-3.5 text-slate-300" />
        <span className="hidden sm:inline">Theme</span>
      </button>

      {open && (
        <div
          className="animate-float-pop absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-slate-700/90 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md"
          style={{ transformOrigin: 'top right' }}
        >
          <div className="mb-2.5 grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-900/80 p-1">
            <button
              type="button"
              onClick={() => setColorMode('light')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                colorMode === 'light'
                  ? 'bg-[#EC2027] text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => setColorMode('dark')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                colorMode === 'dark'
                  ? 'bg-[#EC2027] text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>

          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-white">Tabletop & UI Color</span>
            {customAccent && (
              <button
                type="button"
                onClick={() => setCustomAccent(null)}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            {(Object.keys(TABLETOP_THEMES) as ThemeId[]).map((id) => {
              const t = TABLETOP_THEMES[id];
              const isSelected = themeId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTheme(id)}
                  className={`btn-tactile flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                    isSelected
                      ? 'border-white/40 bg-slate-800/90 text-white'
                      : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:bg-slate-800/60'
                  }`}
                >
                  <span className="font-semibold">{t.name}</span>
                  <span className="flex items-center gap-1">
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/25"
                      style={{ backgroundColor: t.boardTile }}
                      title="Board Surface"
                    />
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/25"
                      style={{ backgroundColor: t.uiAccent }}
                      title="Accent"
                    />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mb-2.5">
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span>Graphics Mode</span>
              <span className="text-emerald-400">
                {isEcoGraphics(graphicsMode) ? 'Battery / Eco' : 'High Quality'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-slate-900/80 p-1">
              {(
                [
                  { mode: 'auto' as GraphicsMode, label: 'Auto', Icon: Cpu },
                  { mode: 'eco' as GraphicsMode, label: 'Eco', Icon: Leaf },
                  { mode: 'high' as GraphicsMode, label: 'High', Icon: Sparkles },
                ] as const
              ).map(({ mode, label, Icon }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setGraphicsMode(mode)}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-bold transition ${
                    graphicsMode === mode
                      ? mode === 'eco'
                        ? 'bg-emerald-500 text-slate-950 shadow'
                        : 'bg-sky-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5">
            <label htmlFor="custom-accent-picker" className="text-[11px] font-semibold text-slate-300">
              Custom Accent
            </label>
            <input
              id="custom-accent-picker"
              type="color"
              value={activeAccent}
              onChange={(e) => setCustomAccent(e.target.value)}
              className="h-7 w-12 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
            />
          </div>
        </div>
      )}
    </div>
  );
}
