export type RoomCode = string; // 6 uppercase chars from ABCDEFGHJKLMNPQRSTUVWXYZ23456789
export type PlayerId = string; // UUID v4
export type SpaceIndex = number; // Integer 0..39

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type RoomStatus = 'LOBBY' | 'IN_PROGRESS' | 'FINISHED';

export type GameMode = 'CLASSIC' | 'MEGA';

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
