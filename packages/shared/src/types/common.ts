export type RoomCode = string; // 6 uppercase chars from ABCDEFGHJKLMNPQRSTUVWXYZ23456789
export type PlayerId = string; // UUID v4
export type SpaceIndex = number; // Integer 0..39

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type RoomStatus = 'LOBBY' | 'IN_PROGRESS' | 'FINISHED';

export type GameMode = 'CLASSIC' | 'MEGA';

export const MEGA_VARIANTS = ['POLYGON_81', 'ULTIMATE_120'] as const;
export type MegaVariant = (typeof MEGA_VARIANTS)[number];

export interface MegaModeOptionMeta {
  id: MegaVariant;
  name: string;
  subtitle: string;
  description: string;
  spaceCount: number;
  trackCount: number;
  maxPlayers: number;
  defaultStartingCash: number;
  diceDescription: string;
  highlights: readonly string[];
}

export const MEGA_MODE_OPTIONS: readonly MegaModeOptionMeta[] = [
  {
    id: 'POLYGON_81',
    name: 'India Cities (Dual-Polygon)',
    subtitle: '81 Spaces · Outer Heptagon + Inner Pentagon · ₹ · 3 Dice',
    description:
      'Concentric 7-sided outer loop and 5-sided VIP pentagon featuring 43 iconic Indian cities, express railway hubs, district stocks, action cards, market events, and teams quoted in Rupees (₹).',
    spaceCount: 81,
    trackCount: 2,
    maxPlayers: 16,
    defaultStartingCash: 10000,
    diceDescription: '2d6 + Mega Action Die',
    highlights: [
      '43 Iconic Indian Cities across 13 Regions',
      'Skyscrapers & Railway Depots',
      'District Stock Exchange & Market Events',
      'Team Alliances & Central Mega Vault',
    ],
  },
  {
    id: 'ULTIMATE_120',
    name: 'Ultimate India (3-Track Classic)',
    subtitle: '120 Spaces · Outer + Middle + Inner Tracks · ₹ · 3 Dice',
    description:
      'Classic 3-track concentric square board reimagined across India with 64 Indian streets, 4 Indian Railway Stations, 4 Cab Companies, 8 Utilities, Atal Tunnel, Delhi Metro, Pay Day, Bonus, Roll Three, and Squeeze Play in Rupees (₹).',
    spaceCount: 120,
    trackCount: 3,
    maxPlayers: 16,
    defaultStartingCash: 2500,
    diceDescription: '2d6 + Mega Speed Die',
    highlights: [
      '3 Concentric Tracks (58 Outer + 40 Classic-Style Middle + 22 Inner)',
      'Railway Transit Stations, Atal Tunnel & Delhi Metro',
      'Roll Three, Squeeze Play, Pay Day, Bonus & Reverse Direction',
      'Indian Cabs, Skyscrapers, Railway Depots & Stock Exchange',
    ],
  },
] as const;

export type ColorGroup =
  | 'BROWN'
  | 'LIGHT_BLUE'
  | 'PINK'
  | 'ORANGE'
  | 'RED'
  | 'YELLOW'
  | 'GREEN'
  | 'DARK_BLUE';

export type SpaceType =
  | 'CORNER_GO'
  | 'PROPERTY'
  | 'COMMUNITY_CHEST'
  | 'TAX'
  | 'RAILROAD'
  | 'CHANCE'
  | 'CORNER_JAIL'
  | 'UTILITY'
  | 'CORNER_FREE_PARKING'
  | 'CORNER_GO_TO_JAIL';

export const TOKEN_IDS = [
  'TOP_HAT',
  'RACECAR',
  'BATTLESHIP',
  'SCOTTIE_DOG',
  'THIMBLE',
  'BOOT',
  'WHEELBARROW',
  'CAT',
  'ROCKET',
  'DIAMOND',
  'CROWN',
  'TRAIN_ENGINE',
  'ANCHOR',
  'PLANE',
  'TROPHY',
  'KEY',
] as const;

export type TokenId = (typeof TOKEN_IDS)[number];

export const PLAYER_COLORS = [
  '#ef4444', // Red
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#84cc16', // Lime
  '#14b8a6', // Teal
  '#6366f1', // Indigo
  '#e11d48', // Rose
  '#eab308', // Gold
  '#a855f7', // Purple
  '#0ea5e9', // Sky
  '#22c55e', // Kelly Green
] as const;

export type TurnPhase =
  | 'PRE_ROLL'
  | 'AWAITING_INCOME_TAX_CHOICE'
  | 'AWAITING_BUY_DECISION'
  | 'AUCTION'
  | 'AWAITING_UTILITY_ROLL'
  | 'DEBT_RESOLUTION'
  | 'TURN_END_READY'
  | 'GAME_OVER';

export type ErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'ROOM_LOCKED'
  | 'INVALID_PASSWORD'
  | 'GAME_ALREADY_STARTED'
  | 'TOKEN_TAKEN'
  | 'COLOR_TAKEN'
  | 'INVALID_TOKEN'
  | 'NOT_YOUR_TURN'
  | 'INVALID_PHASE'
  | 'INSUFFICIENT_FUNDS'
  | 'RULE_VIOLATION'
  | 'DUPLICATE_ACTION'
  | 'INVALID_PAYLOAD'
  | 'FORBIDDEN_SPECTATOR'
  | 'SPECTATORS_DISABLED'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED';
