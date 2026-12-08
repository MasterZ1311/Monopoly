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
    name: 'Global Cities (Dual-Polygon)',
    subtitle: '81 Spaces · Outer Heptagon + Inner Pentagon · 3 Dice',
    description:
      'Concentric 7-sided outer loop and 5-sided VIP pentagon with 43 global cities, 5 radial transit bridges, district stocks, action cards, market events, and teams.',
    spaceCount: 81,
    trackCount: 2,
    maxPlayers: 12,
    defaultStartingCash: 10000,
    diceDescription: '2d6 + Mega Action Die',
    highlights: [
      '43 Global Cities across 13 Districts',
      'Skyscrapers & Transit Depots',
      'District Stock Exchange & Market Events',
      'Team Alliances & Mega Vault Jackpot',
    ],
  },
  {
    id: 'ULTIMATE_120',
    name: 'Ultimate Monopoly (3-Track Classic)',
    subtitle: '120 Spaces · Outer + Middle + Inner Tracks · 3 Dice',
    description:
      'Classic 3-track concentric square board with 64 streets, 4 Transit Station Railroads, 4 Cab Companies, 8 Utilities, Pay Day, Bonus, Roll Three, Squeeze Play, Holland Tunnel, Subway, and Bus Tickets.',
    spaceCount: 120,
    trackCount: 3,
    maxPlayers: 12,
    defaultStartingCash: 2500,
    diceDescription: '2d6 + Mega Speed Die',
    highlights: [
      '3 Concentric Tracks (58 Outer + 40 Middle + 22 Inner)',
      'Transit Stations (Even Roll Track Switch), Holland Tunnel & Subway',
      'Roll Three, Squeeze Play, Pay Day, Bonus & Reverse Direction',
      'Cab Companies, Skyscrapers, Transit Depots & Stock Exchange',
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
] as const;

export type TokenId = (typeof TOKEN_IDS)[number];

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
