import { create } from 'zustand';

export type ColorMode = 'dark' | 'light';
export type GraphicsMode = 'auto' | 'eco' | 'high';

let cachedLightweightDevice: boolean | null = null;

/**
 * Heuristic check for lightweight laptops, integrated/low-core CPUs, low RAM,
 * or reduced-motion preferences so 3D scenes default to Eco Mode automatically.
 */
export function detectLightweightDevice(): boolean {
  if (cachedLightweightDevice !== null) return cachedLightweightDevice;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;

  let isLightweight = false;
  try {
    const hwConcurrency = navigator.hardwareConcurrency;
    if (typeof hwConcurrency === 'number' && hwConcurrency > 0 && hwConcurrency <= 4) {
      isLightweight = true;
    }

    const navWithMemory = navigator as Navigator & { deviceMemory?: number };
    if (typeof navWithMemory.deviceMemory === 'number' && navWithMemory.deviceMemory <= 4) {
      isLightweight = true;
    }

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      isLightweight = true;
    }
  } catch {
    // Ignore capability probe errors.
  }

  cachedLightweightDevice = isLightweight;
  return isLightweight;
}

export function isEcoGraphics(mode: GraphicsMode): boolean {
  if (mode === 'eco') return true;
  if (mode === 'high') return false;
  return detectLightweightDevice();
}

export type ThemeId =
  | 'monopoly-classic'
  | 'sunlit-ivory'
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
  'monopoly-classic': {
    id: 'monopoly-classic',
    name: 'Monopoly Red & Mono',
    uiBg: '#000000',
    uiSurface: '#0E0E0E',
    uiAccent: '#EC2027',
    boardFrame: '#8F1A1D',
    boardTile: '#FFFFFF',
    boardFelt: '#FDE8E2',
    sceneBg: '#000000',
  },
  'sunlit-ivory': {
    id: 'sunlit-ivory',
    name: 'Sunlit Oak & Marble',
    uiBg: '#000000',
    uiSurface: '#0E0E0E',
    uiAccent: '#EC2027',
    boardFrame: '#FAF4E8',
    boardTile: '#FBF9F3',
    boardFelt: '#EBF2E8',
    sceneBg: '#1D222D',
  },
  'classic-emerald': {
    id: 'classic-emerald',
    name: 'Classic Emerald',
    uiBg: '#000000',
    uiSurface: '#0E0E0E',
    uiAccent: '#EC2027',
    boardFrame: '#1E293B',
    boardTile: '#DCEAD7',
    boardFelt: '#CFE2CA',
    sceneBg: '#0B1120',
  },
  'midnight-royal': {
    id: 'midnight-royal',
    name: 'Midnight Royal',
    uiBg: '#000000',
    uiSurface: '#0E0E0E',
    uiAccent: '#F5957A',
    boardFrame: '#1E293B',
    boardTile: '#E2E8F0',
    boardFelt: '#CBD5E1',
    sceneBg: '#060A12',
  },
  'warm-mahogany': {
    id: 'warm-mahogany',
    name: 'Warm Mahogany',
    uiBg: '#000000',
    uiSurface: '#0E0E0E',
    uiAccent: '#F5957A',
    boardFrame: '#8F1A1D',
    boardTile: '#F5EFE6',
    boardFelt: '#E7DEC8',
    sceneBg: '#140B07',
  },
  'crimson-velvet': {
    id: 'crimson-velvet',
    name: 'Crimson Velvet',
    uiBg: '#000000',
    uiSurface: '#0E0E0E',
    uiAccent: '#EC2027',
    boardFrame: '#8F1A1D',
    boardTile: '#FFFFFF',
    boardFelt: '#FADCD4',
    sceneBg: '#12070C',
  },
  'obsidian-gold': {
    id: 'obsidian-gold',
    name: 'Obsidian Mono',
    uiBg: '#000000',
    uiSurface: '#0E0E0E',
    uiAccent: '#EC2027',
    boardFrame: '#000000',
    boardTile: '#FFFFFF',
    boardFelt: '#F3F3F3',
    sceneBg: '#000000',
  },
};

const STORAGE_KEY = 'monopoly:ui-theme';

interface SavedTheme {
  themeId: ThemeId;
  customAccent: string | null;
  colorMode: ColorMode;
  graphicsMode: GraphicsMode;
}

function parseGraphicsMode(val: unknown): GraphicsMode {
  return val === 'eco' || val === 'high' || val === 'auto' ? val : 'auto';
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
          colorMode: parsed.colorMode === 'light' ? 'light' : 'dark',
          graphicsMode: parseGraphicsMode(parsed.graphicsMode),
        };
      }
      if (parsed.colorMode === 'light' || parsed.colorMode === 'dark') {
        return {
          themeId: 'monopoly-classic',
          customAccent: null,
          colorMode: parsed.colorMode,
          graphicsMode: parseGraphicsMode(parsed.graphicsMode),
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { themeId: 'monopoly-classic', customAccent: null, colorMode: 'dark', graphicsMode: 'auto' };
}

export function applyThemeCssVars(
  theme: TabletopTheme,
  accentOverride: string | null,
  colorMode: ColorMode,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-color-mode', colorMode);
  root.classList.toggle('dark', colorMode === 'dark');

  const uiBg = colorMode === 'light' ? '#FFFFFF' : '#000000';
  const uiSurface = colorMode === 'light' ? '#F5F5F5' : '#0E0E0E';

  root.style.setProperty('--ui-bg', uiBg);
  root.style.setProperty('--ui-surface', uiSurface);
  root.style.setProperty('--ui-accent', accentOverride ?? theme.uiAccent);
  root.style.setProperty('--board-frame', theme.boardFrame);
  root.style.setProperty('--board-tile', theme.boardTile);
  root.style.setProperty('--board-felt', theme.boardFelt);
}

interface ThemeState {
  themeId: ThemeId;
  customAccent: string | null;
  colorMode: ColorMode;
  graphicsMode: GraphicsMode;
  setTheme: (id: ThemeId) => void;
  setCustomAccent: (hex: string | null) => void;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
  setGraphicsMode: (mode: GraphicsMode) => void;
  cycleGraphicsMode: () => void;
}

const initial =
  typeof window !== 'undefined'
    ? loadSavedTheme()
    : {
        themeId: 'monopoly-classic' as ThemeId,
        customAccent: null,
        colorMode: 'dark' as ColorMode,
        graphicsMode: 'auto' as GraphicsMode,
      };

if (typeof window !== 'undefined') {
  applyThemeCssVars(TABLETOP_THEMES[initial.themeId], initial.customAccent, initial.colorMode);
}

function persistTheme(state: SavedTheme): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  themeId: initial.themeId,
  customAccent: initial.customAccent,
  colorMode: initial.colorMode,
  graphicsMode: initial.graphicsMode,
  setTheme: (themeId) => {
    const { colorMode, graphicsMode } = get();
    const theme = TABLETOP_THEMES[themeId];
    applyThemeCssVars(theme, null, colorMode);
    persistTheme({ themeId, customAccent: null, colorMode, graphicsMode });
    set({ themeId, customAccent: null });
  },
  setCustomAccent: (customAccent) => {
    const { themeId, colorMode, graphicsMode } = get();
    const theme = TABLETOP_THEMES[themeId];
    applyThemeCssVars(theme, customAccent, colorMode);
    persistTheme({ themeId, customAccent, colorMode, graphicsMode });
    set({ customAccent });
  },
  setColorMode: (colorMode) => {
    const { themeId, customAccent, graphicsMode } = get();
    const theme = TABLETOP_THEMES[themeId];
    applyThemeCssVars(theme, customAccent, colorMode);
    persistTheme({ themeId, customAccent, colorMode, graphicsMode });
    set({ colorMode });
  },
  toggleColorMode: () => {
    const next: ColorMode = get().colorMode === 'dark' ? 'light' : 'dark';
    get().setColorMode(next);
  },
  setGraphicsMode: (graphicsMode) => {
    const { themeId, customAccent, colorMode } = get();
    persistTheme({ themeId, customAccent, colorMode, graphicsMode });
    set({ graphicsMode });
  },
  cycleGraphicsMode: () => {
    const cur = get().graphicsMode;
    const next: GraphicsMode = cur === 'auto' ? 'eco' : cur === 'eco' ? 'high' : 'auto';
    get().setGraphicsMode(next);
  },
}));

export function useEcoGraphics(): boolean {
  const graphicsMode = useThemeStore((s) => s.graphicsMode);
  return isEcoGraphics(graphicsMode);
}
