import type { CardDefinition, DeckType } from '../types/board.js';
import type { ErrorCode, PlayerId, SpaceIndex } from '../types/common.js';
import type {
  AuctionState,
  DebtContext,
  GameLogEntry,
  Player,
  TradeBundle,
  TradeOffer,
} from '../types/game.js';
import type { MegaDieFace } from '../engine/rng.js';
import type { MegaActionCardId, MegaActionCardInstance, MegaWinCondition } from '../mega/types.js';

export type UltimateTrackId = 'OUTER' | 'MIDDLE' | 'INNER';

export type UltimateColorGroup =
  // 8 Outer Track Color Groups (30 streets)
  | 'OUTER_PINK'
  | 'OUTER_LIGHT_GREEN'
  | 'OUTER_LIGHT_YELLOW'
  | 'OUTER_DARK_GREEN'
  | 'OUTER_PLUM'
  | 'OUTER_MUSTARD'
  | 'OUTER_PEACH'
  | 'OUTER_CRIMSON'
  // 8 Middle Track Classic Color Groups (22 streets)
  | 'BROWN'
  | 'LIGHT_BLUE'
  | 'PINK'
  | 'ORANGE'
  | 'RED'
  | 'YELLOW'
  | 'GREEN'
  | 'DARK_BLUE'
  // 4 Inner Track Color Groups (12 streets)
  | 'INNER_SIENNA'
  | 'INNER_WHITE'
  | 'INNER_BLACK'
  | 'INNER_GRAY';

export type UltimateSpaceType =
  | 'CORNER_GO'
  | 'CORNER_JAIL'
  | 'CORNER_FREE_PARKING'
  | 'CORNER_GO_TO_JAIL'
  | 'CORNER_STOCK_EXCHANGE'
  | 'CORNER_PAY_DAY'
  | 'CORNER_SUBWAY'
  | 'CORNER_SQUEEZE_PLAY'
  | 'CORNER_BONUS'
  | 'CORNER_ROLL_THREE'
  | 'HOLLAND_TUNNEL'
  | 'AUCTION_SPACE'
  | 'BUS_TICKET'
  | 'BIRTHDAY_GIFT'
  | 'TAX_REFUND'
  | 'REVERSE_DIRECTION'
  | 'STREET'
  | 'RAILROAD'
  | 'CAB_COMPANY'
  | 'UTILITY'
  | 'TAX'
  | 'CHANCE'
  | 'COMMUNITY_CHEST';

export type TransitStationId = 'READING' | 'PENNSYLVANIA' | 'B_AND_O' | 'SHORT_LINE';

export interface UltimateBaseSpace {
  index: SpaceIndex; // 0..119
  name: string;
  track: UltimateTrackId;
  type: UltimateSpaceType;
  transitStationId?: TransitStationId;
}

export interface UltimateStreetSpace extends UltimateBaseSpace {
  type: 'STREET';
  colorGroup: UltimateColorGroup;
  price: number;
  mortgageValue: number;
  houseCost: number;
  /** [base, 1H, 2H, 3H, 4H, Hotel, Skyscraper] */
  rents: [number, number, number, number, number, number, number];
}

export interface UltimateRailroadSpace extends UltimateBaseSpace {
  type: 'RAILROAD';
  transitStationId: TransitStationId;
  /** Canonical property key (63, 73, 83, 93) shared between Outer & Middle appearances */
  deedIndex: SpaceIndex;
  price: 200;
  mortgageValue: 100;
  rents: [25, 50, 100, 200];
}

export interface UltimateCabSpace extends UltimateBaseSpace {
  type: 'CAB_COMPANY';
  price: 300;
  mortgageValue: 150;
  /** Escalating rent for 1..4 cab companies owned */
  rents: [30, 60, 120, 240];
}

export interface UltimateUtilitySpace extends UltimateBaseSpace {
  type: 'UTILITY';
  price: 150;
  mortgageValue: 75;
  /** Multipliers for 1..8 utilities owned */
  multipliers: readonly [4, 10, 20, 40, 80, 100, 120, 150];
}

export interface UltimateTaxSpace extends UltimateBaseSpace {
  type: 'TAX';
  amount: number;
  allowTenPercentChoice?: boolean;
}

export interface UltimateTunnelSpace extends UltimateBaseSpace {
  type: 'HOLLAND_TUNNEL';
  oppositeIndex: SpaceIndex;
}

export interface UltimateSpecialSpace extends UltimateBaseSpace {
  type: Exclude<
    UltimateSpaceType,
    'STREET' | 'RAILROAD' | 'CAB_COMPANY' | 'UTILITY' | 'TAX' | 'HOLLAND_TUNNEL'
  >;
}

export type UltimateBoardSpace =
  | UltimateStreetSpace
  | UltimateRailroadSpace
  | UltimateCabSpace
  | UltimateUtilitySpace
  | UltimateTaxSpace
  | UltimateTunnelSpace
  | UltimateSpecialSpace;

export type UltimateTurnPhase =
  | 'PRE_ROLL'
  | 'AWAITING_INCOME_TAX_CHOICE'
  | 'AWAITING_BUY_DECISION'
  | 'AUCTION'
  | 'AWAITING_TRACK_SWITCH'
  | 'AWAITING_TRIPLES_TELEPORT'
  | 'AWAITING_AUCTION_PICK'
  | 'AWAITING_BIRTHDAY_GIFT_CHOICE'
  | 'AWAITING_UTILITY_ROLL'
  | 'DEBT_RESOLUTION'
  | 'TURN_END_READY'
  | 'GAME_OVER';

export interface UltimatePropertyState {
  spaceIndex: SpaceIndex;
  ownerId: PlayerId | null;
  /** 0..4 = houses, 5 = hotel, 6 = skyscraper */
  houses: number;
  mortgaged: boolean;
  hasDepot: boolean;
}

export interface UltimateStockState {
  colorGroup: UltimateColorGroup;
  sharePrice: number;
  totalShares: 5;
  sharesOwnedByPlayer: Record<PlayerId, number>;
}

export interface RollThreeCard {
  id: string;
  numbers: [number, number, number];
}

export interface PendingTrackSwitchContext {
  stationId: TransitStationId;
  fromTrack: UltimateTrackId;
  remainingSteps: number;
  availableTargets: UltimateTrackId[];
  totalRollSteps: number;
  moveDirection: 1 | -1;
}

export interface UltimatePlayerState extends Player {
  teamId: string | null;
  busTickets: number; // 0..3
  actionHand: MegaActionCardInstance[];
  subwayPending: boolean;
  moveDirection: 1 | -1;
  rollThreeCard: RollThreeCard | null;
  rentShieldActive: boolean;
  doubleRentActive: boolean;
  taxDodgeActive: boolean;
}

export interface UltimateLastRoll {
  d1: 1 | 2 | 3 | 4 | 5 | 6;
  d2: 1 | 2 | 3 | 4 | 5 | 6;
  megaDie: MegaDieFace;
  isDoubles: boolean;
  isTriples: boolean;
  totalSteps: number;
  isEven: boolean;
}

export interface UltimateGameState {
  mode: 'MEGA';
  variant: 'ULTIMATE_120';
  turnNumber: number;
  roundNumber: number;
  currentPlayerId: PlayerId;
  turnOrder: PlayerId[];
  phase: UltimateTurnPhase;
  consecutiveDoubles: number;
  lastRoll: UltimateLastRoll | null;
  lastDrawnCard: CardDefinition | null;
  turnDeadlineAt: number | null;
  giftedTimeThisTurnBy: PlayerId[];
  paused: boolean;
  pausedAt: number | null;
  pausedBy: PlayerId | null;
  pendingTrackSwitch: PendingTrackSwitchContext | null;
  switchedTrackThisRoll: boolean;

  properties: Record<SpaceIndex, UltimatePropertyState>;
  stocks: Record<UltimateColorGroup, UltimateStockState>;

  bankHouses: number; // 84
  bankHotels: number; // 32
  bankSkyscrapers: number; // 20
  bankDepots: number; // 4
  freeParkingPot: number; // Pool used by Free Parking (100%) and Tax Refund (50%)

  chanceDeck: string[];
  communityChestDeck: string[];
  actionDeck: MegaActionCardId[];
  rollThreeDeck: RollThreeCard[];

  auction: AuctionState | null;
  activeTrades: TradeOffer[];
  debt: DebtContext | null;
  winCondition: MegaWinCondition;
  teamsEnabled: boolean;
  winnerId: PlayerId | null;
  winningTeamId: string | null;
  log: GameLogEntry[];
}

export type UltimateAction =
  | { type: 'game:roll_dice' }
  | { type: 'game:choose_income_tax'; choice: 'FLAT_200' | 'TEN_PERCENT' }
  | { type: 'game:buy_property' }
  | { type: 'game:decline_property' }
  | { type: 'auction:bid'; amount: number }
  | { type: 'auction:pass' }
  | { type: 'auction:timeout' }
  | { type: 'build:house'; spaceIndex: SpaceIndex }
  | { type: 'build:sell_house'; spaceIndex: SpaceIndex }
  | { type: 'property:mortgage'; spaceIndex: SpaceIndex }
  | { type: 'property:unmortgage'; spaceIndex: SpaceIndex }
  | { type: 'jail:pay_fine' }
  | { type: 'jail:use_card'; deck: DeckType }
  | { type: 'trade:propose'; toPlayerId: PlayerId; offer: TradeBundle; request: TradeBundle; tradeId?: string }
  | {
      type: 'trade:respond';
      tradeId: string;
      decision: 'ACCEPT' | 'REJECT' | 'CANCEL' | 'COUNTER';
      counterOffer?: { offer: TradeBundle; request: TradeBundle };
    }
  | { type: 'debt:pay' }
  | { type: 'debt:declare_bankruptcy' }
  | { type: 'turn:end' }
  | { type: 'mega:use_bus_ticket'; targetSteps?: number; targetHubIndex?: number }
  | { type: 'mega:teleport_triples'; targetSpaceIndex: SpaceIndex }
  | { type: 'mega:build_skyscraper'; spaceIndex: SpaceIndex }
  | { type: 'mega:build_depot'; spaceIndex: SpaceIndex }
  | { type: 'mega:buy_stock'; colorGroup: UltimateColorGroup }
  | {
      type: 'mega:play_action_card';
      instanceId: string;
      targetPlayerId?: PlayerId;
      targetSpaceIndex?: SpaceIndex;
    }
  | { type: 'ultimate:choose_track_switch'; targetTrack: UltimateTrackId | null }
  | { type: 'ultimate:use_subway'; targetSpaceIndex: SpaceIndex }
  | { type: 'ultimate:pick_auction_space'; spaceIndex: SpaceIndex }
  | { type: 'ultimate:choose_birthday_gift'; choice: 'CASH' | 'BUS_TICKET' };

export type UltimateEngineEvent =
  | {
      type: 'ULTIMATE_DICE_ROLLED';
      playerId: PlayerId;
      roll: UltimateLastRoll;
      fromPos: SpaceIndex;
      toPos: SpaceIndex;
    }
  | {
      type: 'ULTIMATE_TRACK_SWITCHED';
      playerId: PlayerId;
      fromTrack: UltimateTrackId;
      toTrack: UltimateTrackId;
      stationId: TransitStationId;
    }
  | { type: 'ULTIMATE_TUNNEL_WARP'; playerId: PlayerId; fromIndex: SpaceIndex; toIndex: SpaceIndex }
  | { type: 'ULTIMATE_SUBWAY_USED'; playerId: PlayerId; toPos: SpaceIndex }
  | { type: 'ULTIMATE_SQUEEZE_PLAY'; playerId: PlayerId; rollTotal: number; perOpponent: number }
  | { type: 'ULTIMATE_ROLL_THREE_PAYOUT'; playerId: PlayerId; matches: number; amount: number }
  | { type: 'ULTIMATE_TAX_REFUND'; playerId: PlayerId; amount: number }
  | { type: 'ULTIMATE_DIRECTION_REVERSED'; playerId: PlayerId; newDirection: 1 | -1 }
  | { type: 'ULTIMATE_BIRTHDAY_GIFT'; playerId: PlayerId; choice: 'CASH' | 'BUS_TICKET' }
  | { type: 'MEGA_TRIPLES_TELEPORT'; playerId: PlayerId; targetSpaceIndex: SpaceIndex }
  | { type: 'MEGA_BUS_TICKET_USED'; playerId: PlayerId; toPos: SpaceIndex }
  | { type: 'MEGA_SKYSCRAPER_BUILT'; playerId: PlayerId; spaceIndex: SpaceIndex; cost: number }
  | { type: 'MEGA_DEPOT_BUILT'; playerId: PlayerId; spaceIndex: SpaceIndex; cost: number }
  | { type: 'MEGA_STOCK_BOUGHT'; playerId: PlayerId; colorGroup: UltimateColorGroup; price: number }
  | { type: 'MEGA_STOCK_DIVIDEND'; playerId: PlayerId; colorGroup: UltimateColorGroup; amount: number }
  | { type: 'MEGA_LAP_BONUS'; playerId: PlayerId; track: UltimateTrackId; amount: number }
  | { type: 'CARD_DRAWN'; playerId: PlayerId; card: CardDefinition }
  | { type: 'PROPERTY_BOUGHT'; playerId: PlayerId; spaceIndex: SpaceIndex; price: number }
  | { type: 'RENT_PAID'; fromPlayerId: PlayerId; toPlayerId: PlayerId; spaceIndex: SpaceIndex; amount: number }
  | { type: 'TAX_PAID'; playerId: PlayerId; spaceIndex: SpaceIndex; amount: number }
  | { type: 'HOUSE_BUILT'; playerId: PlayerId; spaceIndex: SpaceIndex; houses: number; cost: number }
  | { type: 'HOUSE_SOLD'; playerId: PlayerId; spaceIndex: SpaceIndex; houses: number; refund: number }
  | { type: 'PROPERTY_MORTGAGED'; playerId: PlayerId; spaceIndex: SpaceIndex; value: number }
  | { type: 'PROPERTY_UNMORTGAGED'; playerId: PlayerId; spaceIndex: SpaceIndex; cost: number }
  | { type: 'AUCTION_STARTED'; spaceIndex: SpaceIndex }
  | { type: 'AUCTION_BID'; playerId: PlayerId; amount: number; spaceIndex: SpaceIndex }
  | { type: 'AUCTION_PASSED'; playerId: PlayerId; spaceIndex: SpaceIndex }
  | { type: 'AUCTION_ENDED'; spaceIndex: SpaceIndex; winnerId: PlayerId | null; amount: number }
  | { type: 'JAIL_ENTERED'; playerId: PlayerId; reason: 'SPACE' | 'CARD' | 'THREE_DOUBLES' }
  | { type: 'JAIL_EXITED'; playerId: PlayerId; method: 'DOUBLES' | 'PAY_FINE' | 'CARD' | 'FORCED_PAY' }
  | { type: 'TRADE_PROPOSED'; tradeId: string; fromPlayerId: PlayerId; toPlayerId: PlayerId }
  | {
      type: 'TRADE_RESPONDED';
      tradeId: string;
      decision: 'ACCEPT' | 'REJECT' | 'CANCEL' | 'COUNTER';
    }
  | { type: 'DEBT_CREATED'; debtorId: PlayerId; creditorId: PlayerId | 'BANK'; amountOwed: number; reason: string }
  | { type: 'DEBT_PAID'; debtorId: PlayerId; creditorId: PlayerId | 'BANK'; amount: number }
  | { type: 'PLAYER_BANKRUPT'; playerId: PlayerId; creditorId: PlayerId | 'BANK' }
  | { type: 'TURN_ENDED'; previousPlayerId: PlayerId; nextPlayerId: PlayerId; turnNumber: number }
  | { type: 'GAME_OVER'; winnerId: PlayerId; winningTeamId: string | null };

export interface UltimateEngineState {
  game: UltimateGameState;
  players: UltimatePlayerState[];
}

export type UltimateEngineResult =
  | { ok: true; game: UltimateGameState; players: UltimatePlayerState[]; events: UltimateEngineEvent[] }
  | { ok: false; code: ErrorCode; message: string };
