import { Moon, Sun } from 'lucide-react';
import { useThemeStore } from '../utils/theme';

interface ColorModeToggleProps {
  compact?: boolean;
}

export function ColorModeToggle({ compact = false }: ColorModeToggleProps) {
  const { colorMode, toggleColorMode } = useThemeStore();
  const isLight = colorMode === 'light';

  return (
    <button
      type="button"
      data-testid="color-mode-toggle"
      onClick={toggleColorMode}
      title={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
      aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
      className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
    >
      {isLight ? (
        <Moon className="h-3.5 w-3.5 text-[#8F1A1D]" />
      ) : (
        <Sun className="h-3.5 w-3.5 text-[#F5957A]" />
      )}
      {!compact && <span className="hidden sm:inline">{isLight ? 'Dark' : 'Light'}</span>}
    </button>
  );
}
