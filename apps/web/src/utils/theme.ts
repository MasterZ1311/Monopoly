import { create } from 'zustand';

export type ThemeId =
  | 'classic-emerald'
  | 'midnight-royal'
  | 'warm-mahogany'
  | 'crimson-velvet'
  | 'obsidian-gold';

export interface TabletopTheme {
  id: ThemeId;
  name: string;
  uiBg: string;
  uiSurface: string;
  uiAccent: string;
  boardFrame: string;
  boardTile: string;
  boardFelt: string;
  sceneBg: string;
}

export const TABLETOP_THEMES: Record<ThemeId, TabletopTheme> = {
  'classic-emerald': {
    id: 'classic-emerald',
    name: 'Classic Emerald',
    uiBg: '#0F172A',
    uiSurface: '#020617',
    uiAccent: '#10B981',
    boardFrame: '#1E293B',
    boardTile: '#DCEAD7',
    boardFelt: '#CFE2CA',
    sceneBg: '#0B1120',
  },
  'midnight-royal': {
    id: 'midnight-royal',
    name: 'Midnight Royal',
    uiBg: '#090D16',
    uiSurface: '#0F172A',
    uiAccent: '#38BDF8',
    boardFrame: '#1E293B',
    boardTile: '#E2E8F0',
    boardFelt: '#CBD5E1',
    sceneBg: '#060A12',
  },
  'warm-mahogany': {
    id: 'warm-mahogany',
    name: 'Warm Mahogany',
    uiBg: '#1C100B',
    uiSurface: '#120A07',
    uiAccent: '#F59E0B',
    boardFrame: '#451A03',
    boardTile: '#F5EFE6',
    boardFelt: '#E7DEC8',
    sceneBg: '#140B07',
  },
  'crimson-velvet': {
    id: 'crimson-velvet',
    name: 'Crimson Velvet',
    uiBg: '#190A10',
    uiSurface: '#11060B',
    uiAccent: '#FB7185',
    boardFrame: '#4C0519',
    boardTile: '#F4ECEE',
    boardFelt: '#E7D8DD',
    sceneBg: '#12070C',
  },
  'obsidian-gold': {
    id: 'obsidian-gold',
    name: 'Obsidian Gold',
    uiBg: '#09090B',
    uiSurface: '#18181B',
    uiAccent: '#FACC15',
    boardFrame: '#27272A',
    boardTile: '#E4E4E7',
    boardFelt: '#D4D4D8',
    sceneBg: '#050507',
  },
};

const STORAGE_KEY = 'monopoly:ui-theme';

interface SavedTheme {
  themeId: ThemeId;
  customAccent: string | null;
}

function loadSavedTheme(): SavedTheme {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedTheme>;
      if (parsed.themeId && parsed.themeId in TABLETOP_THEMES) {
        return {
          themeId: parsed.themeId,
          customAccent: typeof parsed.customAccent === 'string' ? parsed.customAccent : null,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { themeId: 'classic-emerald', customAccent: null };
}

export function applyThemeCssVars(theme: TabletopTheme, accentOverride: string | null): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--ui-bg', theme.uiBg);
  root.style.setProperty('--ui-surface', theme.uiSurface);
  root.style.setProperty('--ui-accent', accentOverride ?? theme.uiAccent);
  root.style.setProperty('--board-frame', theme.boardFrame);
  root.style.setProperty('--board-tile', theme.boardTile);
  root.style.setProperty('--board-felt', theme.boardFelt);
}

interface ThemeState {
  themeId: ThemeId;
  customAccent: string | null;
  setTheme: (id: ThemeId) => void;
  setCustomAccent: (hex: string | null) => void;
}

const initial = typeof window !== 'undefined' ? loadSavedTheme() : { themeId: 'classic-emerald' as ThemeId, customAccent: null };
if (typeof window !== 'undefined') {
  applyThemeCssVars(TABLETOP_THEMES[initial.themeId], initial.customAccent);
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  themeId: initial.themeId,
  customAccent: initial.customAccent,
  setTheme: (themeId) => {
    const theme = TABLETOP_THEMES[themeId];
    applyThemeCssVars(theme, null);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ themeId, customAccent: null }));
    } catch {
      // ignore
    }
    set({ themeId, customAccent: null });
  },
  setCustomAccent: (customAccent) => {
    const { themeId } = get();
    const theme = TABLETOP_THEMES[themeId];
    applyThemeCssVars(theme, customAccent);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ themeId, customAccent }));
    } catch {
      // ignore
    }
    set({ customAccent });
  },
}));
