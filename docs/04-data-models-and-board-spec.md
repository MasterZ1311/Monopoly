# 04 — Canonical Data Models & Static Board Specification

This document defines the exact TypeScript interfaces, enums, and static game datasets to be placed in `packages/shared/src/`. Every agent must adhere strictly to these field names and types.

---

## 1. Core Enums & Primitive Types

```ts
export type RoomCode = string; // 6 uppercase chars from ABCDEFGHJKLMNPQRSTUVWXYZ23456789
export type PlayerId = string; // UUID v4
export type SpaceIndex = number; // Integer 0..39

export type RoomStatus = 'LOBBY' | 'IN_PROGRESS' | 'FINISHED';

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

export type TokenId =
  | 'TOP_HAT'
  | 'RACECAR'
  | 'BATTLESHIP'
  | 'SCOTTIE_DOG'
  | 'THIMBLE'
  | 'BOOT'
  | 'WHEELBARROW'
  | 'CAT';

export type TurnPhase =
  | 'PRE_ROLL'
  | 'AWAITING_INCOME_TAX_CHOICE'
  | 'AWAITING_BUY_DECISION'
  | 'AUCTION'
  | 'AWAITING_UTILITY_ROLL' // When Chance card sends player to owned Utility
  | 'DEBT_RESOLUTION'
  | 'TURN_END_READY'
  | 'GAME_OVER';
```

---

## 2. Static Space & Card Definitions

### 2.1 `BoardSpace` Union

```ts
export interface BaseSpace {
  index: SpaceIndex;
  name: string;
  type: SpaceType;
}

export interface PropertySpace extends BaseSpace {
  type: 'PROPERTY';
  colorGroup: ColorGroup;
  price: number;
  mortgageValue: number;
  houseCost: number;
  rents: [number, number, number, number, number, number]; // [base, 1H, 2H, 3H, 4H, Hotel]
}

export interface RailroadSpace extends BaseSpace {
  type: 'RAILROAD';
  price: 200;
  mortgageValue: 100;
  rents: [25, 50, 100, 200];
}

export interface UtilitySpace extends BaseSpace {
  type: 'UTILITY';
  price: 150;
  mortgageValue: 75;
}

export interface TaxSpace extends BaseSpace {
  type: 'TAX';
  amount: number; // 200 for Income Tax, 100 (or 75) for Luxury Tax
  allowTenPercentChoice?: boolean;
}

export interface ActionSpace extends BaseSpace {
  type:
    | 'CORNER_GO'
    | 'COMMUNITY_CHEST'
    | 'CHANCE'
    | 'CORNER_JAIL'
    | 'CORNER_FREE_PARKING'
    | 'CORNER_GO_TO_JAIL';
}

export type BoardSpace =
  | PropertySpace
  | RailroadSpace
  | UtilitySpace
  | TaxSpace
  | ActionSpace;
```

### 2.2 `CardDefinition`

```ts
export type DeckType = 'CHANCE' | 'COMMUNITY_CHEST';

export type CardEffect =
  | { kind: 'MOVE_TO'; targetIndex: SpaceIndex; collectGoIfPassed: boolean }
  | { kind: 'MOVE_RELATIVE'; delta: number }
  | { kind: 'MOVE_NEAREST'; targetType: 'RAILROAD' | 'UTILITY'; rentMultiplier?: number }
  | { kind: 'GO_TO_JAIL' }
  | { kind: 'BANK_DELTA'; amount: number } // positive = receive, negative = pay
  | { kind: 'EACH_PLAYER_DELTA'; amountPerPlayer: number } // +collect from each, -pay to each
  | { kind: 'REPAIRS'; perHouse: number; perHotel: number }
  | { kind: 'GET_OUT_OF_JAIL_FREE' };

export interface CardDefinition {
  id: string;
  deck: DeckType;
  text: string;
  effect: CardEffect;
}
```

---

## 3. Mutable Room & Game State Models

### 3.1 `RoomSettings`

```ts
export interface RoomSettings {
  maxPlayers: number; // 2..8, default 6
  isPrivate: boolean; // default true
  startingCash: number; // default 1500
  auctionsEnabled: boolean; // default true
  freeParkingPot: boolean; // default false
  doubleGoOnExactLanding: boolean; // default false
  collectRentInJail: boolean; // default true
  evenBuildRule: boolean; // default true
  unlimitedBuildings: boolean; // default false
  incomeTaxMode: 'flat_200' | 'choice_10_percent'; // default 'flat_200'
  luxuryTaxAmount: 75 | 100; // default 100
  turnTimerSeconds: number; // 0 = disabled, default 60
  timeBankSeconds: number; // default 120
  auctionTimerSeconds: number; // default 10
  botTakeoverOnDisconnect: boolean; // default false
}
```

### 3.2 `Player`

```ts
export interface Player {
  id: PlayerId;
  seatIndex: number; // 0..7
  name: string;
  token: TokenId;
  colorHex: string;
  isBot: boolean;
  botDifficulty?: 'EASY' | 'BALANCED';
  isHost: boolean;
  connected: boolean;
  disconnectedAt: number | null; // epoch ms
  ready: boolean; // Used in LOBBY

  // In-game state
  cash: number;
  position: SpaceIndex; // 0..39
  inJail: boolean;
  jailTurns: number; // 0, 1, 2
  getOutOfJailChance: boolean;
  getOutOfJailChest: boolean;
  bankrupt: boolean;
  timeBankRemainingMs: number;
  consecutiveTimeouts: number;
}
```

### 3.3 `PropertyOwnershipState`

```ts
export interface PropertyState {
  spaceIndex: SpaceIndex; // Keys are 28 purchasable indices
  ownerId: PlayerId | null;
  houses: number; // 0..4 = houses, 5 = hotel
  mortgaged: boolean;
}
```

### 3.4 `AuctionState`, `TradeOffer`, `DebtContext`

```ts
export interface AuctionState {
  spaceIndex: SpaceIndex;
  highestBid: number; // 0 until first bid
  highestBidderId: PlayerId | null;
  activeBidderIds: PlayerId[]; // Players who have not passed
  passedPlayerIds: PlayerId[];
  endsAt: number; // epoch ms
}

export interface TradeBundle {
  cash: number;
  propertyIndices: SpaceIndex[];
  getOutOfJailChance: boolean;
  getOutOfJailChest: boolean;
}

export interface TradeOffer {
  id: string;
  fromPlayerId: PlayerId;
  toPlayerId: PlayerId;
  offer: TradeBundle;
  request: TradeBundle;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';
  createdAt: number;
}

export interface DebtContext {
  debtorId: PlayerId;
  creditorId: PlayerId | 'BANK';
  amountOwed: number;
  reason: string; // e.g., "Rent on Boardwalk ($2,000)"
  pendingMortgagedTransfers?: SpaceIndex[]; // When creditor takes mortgaged deeds and must resolve 10% fee
  resumePhase: TurnPhase; // Phase to resume once paid
}
```

### 3.5 `GameState` & `RoomState`

```ts
export interface LastRoll {
  d1: 1 | 2 | 3 | 4 | 5 | 6;
  d2: 1 | 2 | 3 | 4 | 5 | 6;
  isDoubles: boolean;
  total: number;
  reason: 'MOVEMENT' | 'JAIL_ESCAPE' | 'UTILITY_CHANCE';
}

export interface GameLogEntry {
  id: string;
  timestamp: number;
  type: 'SYSTEM' | 'ROLL' | 'BUY' | 'RENT' | 'CARD' | 'BUILD' | 'AUCTION' | 'TRADE' | 'JAIL' | 'BANKRUPT';
  actorId?: PlayerId;
  message: string;
}

export interface GameState {
  turnNumber: number;
  currentPlayerId: PlayerId;
  turnOrder: PlayerId[];
  phase: TurnPhase;
  consecutiveDoubles: number;
  lastRoll: LastRoll | null;
  lastDrawnCard: CardDefinition | null;
  turnDeadlineAt: number | null; // epoch ms
  giftedTimeThisTurnBy: PlayerId[];

  properties: Record<SpaceIndex, PropertyState>;
  bankHouses: number; // starts at 32
  bankHotels: number; // starts at 12
  freeParkingPot: number; // starts at 0

  // Server-private deck order (stripped before sending to clients!)
  chanceDeck: string[]; // CardDefinition ids
  communityChestDeck: string[];

  auction: AuctionState | null;
  activeTrades: TradeOffer[];
  debt: DebtContext | null;
  winnerId: PlayerId | null;
  log: GameLogEntry[]; // Capped rolling buffer, e.g., last 150 entries
}

export interface RoomState {
  code: RoomCode;
  status: RoomStatus;
  createdAt: number;
  updatedAt: number;
  stateVersion: number;
  settings: RoomSettings;
  players: Player[];
  // Server-private map: playerId -> secret reconnect token (never broadcast)
  playerSecrets: Record<PlayerId, string>;
  game: GameState | null;
}
```

### 3.6 `PublicRoomView` (Client-Safe Snapshot)

Before broadcasting `RoomState`, `apps/server` strips `playerSecrets`, `chanceDeck`, and `communityChestDeck`, replacing deck arrays with `{ chanceRemaining: number; communityChestRemaining: number }`, and sends `youPlayerId` privately to each socket on join/rejoin.

---

## 4. Color Group Lookup Reference

```ts
export const COLOR_GROUP_SPACES: Record<ColorGroup, SpaceIndex[]> = {
  BROWN: [1, 3],
  LIGHT_BLUE: [6, 8, 9],
  PINK: [11, 13, 14],
  ORANGE: [16, 18, 19],
  RED: [21, 23, 24],
  YELLOW: [26, 27, 29],
  GREEN: [31, 32, 34],
  DARK_BLUE: [37, 39],
};

export const RAILROAD_SPACES: SpaceIndex[] = [5, 15, 25, 35];
export const UTILITY_SPACES: SpaceIndex[] = [12, 28];
```

`engine-agent` must export `BOARD_SPACES` (length `40`, indices `0..39`), `CHANCE_CARDS` (length `16`), and `COMMUNITY_CHEST_CARDS` (length `16`) matching Section 3 and Section 4 of `docs/01-monopoly-domain-and-rules.md`, and validate them with a unit test asserting exact counts, contiguous indices `0..39`, and valid rent arrays.
