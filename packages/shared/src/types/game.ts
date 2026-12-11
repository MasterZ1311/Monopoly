import type { CardDefinition } from './board.js';
import type { GameMode, MegaVariant, PlayerId, RoomCode, RoomStatus, SpaceIndex, TokenId, TurnPhase } from './common.js';

export interface RoomSettings {
  mode: GameMode; // 'CLASSIC' | 'MEGA', default 'CLASSIC'
  megaVariant: MegaVariant; // 'POLYGON_81' | 'ULTIMATE_120', default 'POLYGON_81'
  maxPlayers: number; // 2..12 (Classic) or 2..16 (Mega), default 6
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
  doubleRentOnFullSet: boolean; // default true
  randomizeTurnOrder: boolean; // default false
  spectatorsAllowed: boolean; // default true
  chatEnabled: boolean; // default true
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  mode: 'CLASSIC',
  megaVariant: 'POLYGON_81',
  maxPlayers: 6,
  isPrivate: true,
  startingCash: 1500,
  auctionsEnabled: true,
  freeParkingPot: false,
  doubleGoOnExactLanding: false,
  collectRentInJail: true,
  evenBuildRule: true,
  unlimitedBuildings: false,
  incomeTaxMode: 'flat_200',
  luxuryTaxAmount: 100,
  turnTimerSeconds: 60,
  timeBankSeconds: 120,
  auctionTimerSeconds: 10,
  botTakeoverOnDisconnect: false,
  doubleRentOnFullSet: true,
  randomizeTurnOrder: false,
  spectatorsAllowed: true,
  chatEnabled: true,
};

export interface Player {
  id: PlayerId;
  seatIndex: number; // 0..15
  name: string;
  token: TokenId;
  colorHex: string;
  isBot: boolean;
  botDifficulty?: 'EASY' | 'BALANCED';
  isHost: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  ready: boolean;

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

export type PublicPlayerView = Player;

export interface PropertyState {
  spaceIndex: SpaceIndex;
  ownerId: PlayerId | null;
  houses: number; // 0..4 = houses, 5 = hotel
  mortgaged: boolean;
}

export interface AuctionState {
  spaceIndex: SpaceIndex;
  highestBid: number; // 0 until first bid
  highestBidderId: PlayerId | null;
  activeBidderIds: PlayerId[];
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
  reason: string;
  pendingMortgagedTransfers?: SpaceIndex[];
  resumePhase: TurnPhase;
}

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
  type:
    | 'SYSTEM'
    | 'ROLL'
    | 'BUY'
    | 'RENT'
    | 'CARD'
    | 'BUILD'
    | 'AUCTION'
    | 'TRADE'
    | 'JAIL'
    | 'BANKRUPT';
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
  turnDeadlineAt: number | null;
  giftedTimeThisTurnBy: PlayerId[];

  properties: Record<SpaceIndex, PropertyState>;
  bankHouses: number; // starts at 32
  bankHotels: number; // starts at 12
  freeParkingPot: number; // starts at 0

  chanceDeck: string[];
  communityChestDeck: string[];

  auction: AuctionState | null;
  activeTrades: TradeOffer[];
  debt: DebtContext | null;
  winnerId: PlayerId | null;
  paused: boolean;
  pausedAt: number | null;
  pausedBy: PlayerId | null;
  log: GameLogEntry[];
}

export type PublicGameView = Omit<GameState, 'chanceDeck' | 'communityChestDeck'> & {
  chanceRemaining: number;
  communityChestRemaining: number;
};

export interface RoomState {
  code: RoomCode;
  status: RoomStatus;
  createdAt: number;
  updatedAt: number;
  stateVersion: number;
  locked: boolean;
  passwordHash?: string;
  settings: RoomSettings;
  players: Player[];
  playerSecrets: Record<PlayerId, string>;
  game: GameState | null;
}

export interface PublicRoomView {
  code: RoomCode;
  status: RoomStatus;
  createdAt: number;
  updatedAt: number;
  stateVersion: number;
  locked: boolean;
  hasPassword: boolean;
  spectatorCount: number;
  settings: RoomSettings;
  players: PublicPlayerView[];
  game: PublicGameView | null;
}

export interface PublicRoomSummary {
  code: RoomCode;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  hasPassword: boolean;
  locked: boolean;
  settings: RoomSettings;
  createdAt: number;
}
