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

export type RingId = 'OUTER_HEPTAGON' | 'INNER_PENTAGON';

export type MegaColorGroup =
  // 8 Outer Heptagon Districts (28 modern cities)
  | 'OUTER_LATAM'
  | 'OUTER_AFRICA'
  | 'OUTER_SOUTH_ASIA'
  | 'OUTER_EURASIA'
  | 'OUTER_EAST_ASIA'
  | 'OUTER_EUROPE'
  | 'OUTER_AMERICAS'
  | 'OUTER_PACIFIC'
  // 5 Inner Pentagon VIP Districts (15 luxury/future cities)
  | 'INNER_GULF'
  | 'INNER_ALPINE'
  | 'INNER_TIGER'
  | 'INNER_SILICON'
  | 'INNER_SOVEREIGN';

export type MegaWinCondition =
  | { type: 'LAST_STANDING' }
  | { type: 'WEALTH_TARGET'; targetNetWorth: number }
  | { type: 'TURN_CAP'; maxRounds: number };

export type MegaSpaceType =
  | 'CORNER_GO'
  | 'CORNER_EXCHANGE'
  | 'CORNER_JAIL'
  | 'CORNER_CHANCE'
  | 'CORNER_VAULT'
  | 'CORNER_RESERVE'
  | 'CORNER_GO_TO_JAIL'
  | 'INNER_HUB'
  | 'CITY'
  | 'TRANSIT_HUB'
  | 'UTILITY'
  | 'TAX'
  | 'CHANCE'
  | 'COMMUNITY_CHEST'
  | 'ACTION_CARD';

export interface MegaBaseSpace {
  index: SpaceIndex; // 0..80
  name: string;
  ring: RingId;
  type: MegaSpaceType;
}

export interface MegaCitySpace extends MegaBaseSpace {
  type: 'CITY';
  colorGroup: MegaColorGroup;
  price: number;
  mortgageValue: number;
  houseCost: number;
  /** [base, 1H, 2H, 3H, 4H, Hotel, Skyscraper] */
  rents: [number, number, number, number, number, number, number];
}

export interface MegaTransitHubSpace extends MegaBaseSpace {
  type: 'TRANSIT_HUB';
  price: 1000;
  mortgageValue: 500;
  /** [1 hub, 2 hubs, 3 hubs, 4 hubs, 5 hubs] (doubled if Depot built) */
  rents: [100, 200, 400, 800, 1600];
  bridgeTarget: SpaceIndex;
}

export interface MegaUtilitySpace extends MegaBaseSpace {
  type: 'UTILITY';
  price: number; // 750 outer, 1500 inner
  mortgageValue: number; // 375 outer, 750 inner
  /** Multipliers for 1..5 utilities */
  multipliers: readonly number[];
}

export interface MegaTaxSpace extends MegaBaseSpace {
  type: 'TAX';
  amount: number;
}

export interface MegaInnerHubSpace extends MegaBaseSpace {
  type: 'INNER_HUB';
  bridgeTarget: SpaceIndex;
  lapBonus?: number; // 1000 on VIP Hub Alpha (56)
}

export interface MegaSpecialSpace extends MegaBaseSpace {
  type:
    | 'CORNER_GO'
    | 'CORNER_EXCHANGE'
    | 'CORNER_JAIL'
    | 'CORNER_CHANCE'
    | 'CORNER_VAULT'
    | 'CORNER_RESERVE'
    | 'CORNER_GO_TO_JAIL'
    | 'CHANCE'
    | 'COMMUNITY_CHEST'
    | 'ACTION_CARD';
}

export type MegaBoardSpace =
  | MegaCitySpace
  | MegaTransitHubSpace
  | MegaUtilitySpace
  | MegaTaxSpace
  | MegaInnerHubSpace
  | MegaSpecialSpace;

export type MegaTurnPhase =
  | 'PRE_ROLL'
  | 'AWAITING_BUY_DECISION'
  | 'AUCTION'
  | 'AWAITING_RING_BRIDGE_CHOICE'
  | 'AWAITING_TRIPLES_TELEPORT'
  | 'AWAITING_UTILITY_ROLL'
  | 'DEBT_RESOLUTION'
  | 'TURN_END_READY'
  | 'GAME_OVER';

export type MegaActionCardId =
  | 'RENT_SHIELD'
  | 'DOUBLE_RENT'
  | 'SLY_DEAL'
  | 'FORCED_AUCTION'
  | 'EXPRESS_BRIDGE'
  | 'TAX_DODGE';

export interface MegaActionCardDef {
  id: MegaActionCardId;
  name: string;
  description: string;
}

export interface MegaActionCardInstance {
  instanceId: string;
  cardId: MegaActionCardId;
  name: string;
  description: string;
}

export type MegaMarketEventId =
  | 'RENT_BOOM'
  | 'HOUSING_BOOM'
  | 'TAX_HOLIDAY'
  | 'PENTAGON_SURGE'
  | 'VAULT_DIVIDEND';

export interface MegaMarketEventDef {
  id: MegaMarketEventId;
  name: string;
  description: string;
  durationRounds: number;
}

export interface MegaDistrictStockState {
  colorGroup: MegaColorGroup;
  sharePrice: number;
  totalShares: 5;
  sharesOwnedByPlayer: Record<PlayerId, number>;
}

export interface MegaPropertyState {
  spaceIndex: SpaceIndex;
  ownerId: PlayerId | null;
  /** 0..4 = houses, 5 = hotel, 6 = skyscraper */
  houses: number;
  mortgaged: boolean;
  hasDepot: boolean;
}

export interface MegaPlayerState extends Player {
  teamId: string | null;
  busTickets: number; // 0..3
  actionHand: MegaActionCardInstance[]; // max 3
  rentShieldActive: boolean;
  doubleRentActive: boolean;
  taxDodgeActive: boolean;
}

export interface MegaLastRoll {
  d1: 1 | 2 | 3 | 4 | 5 | 6;
  d2: 1 | 2 | 3 | 4 | 5 | 6;
  megaDie: MegaDieFace;
  isDoubles: boolean;
  isTriples: boolean;
  totalSteps: number;
}

export interface MegaGameState {
  mode: 'MEGA';
  turnNumber: number;
  roundNumber: number;
  currentPlayerId: PlayerId;
  turnOrder: PlayerId[];
  phase: MegaTurnPhase;
  consecutiveDoubles: number;
  lastRoll: MegaLastRoll | null;
  lastDrawnCard: CardDefinition | null;
  turnDeadlineAt: number | null;
  giftedTimeThisTurnBy: PlayerId[];
  paused: boolean;
  pausedAt: number | null;
  pausedBy: PlayerId | null;
  activeMarketEvent: {
    event: MegaMarketEventDef;
    expiresAtRound: number;
  } | null;

  properties: Record<SpaceIndex, MegaPropertyState>;
  stocks: Record<MegaColorGroup, MegaDistrictStockState>;

  bankHouses: number; // starts at 72
  bankHotels: number; // starts at 28
  bankSkyscrapers: number; // starts at 18
  bankDepots: number; // starts at 5
  megaVaultPot: number; // starts at 1000

  chanceDeck: string[];
  communityChestDeck: string[];
  actionDeck: MegaActionCardId[];

  auction: AuctionState | null;
  activeTrades: TradeOffer[];
  debt: DebtContext | null;
  winCondition: MegaWinCondition;
  teamsEnabled: boolean;
  winnerId: PlayerId | null;
  winningTeamId: string | null;
  log: GameLogEntry[];
}

export type MegaAction =
  | { type: 'game:roll_dice' }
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
  | { type: 'mega:choose_ring_bridge'; cross: boolean }
  | { type: 'mega:use_bus_ticket'; targetSteps?: number; targetHubIndex?: number }
  | { type: 'mega:teleport_triples'; targetSpaceIndex: SpaceIndex }
  | { type: 'mega:build_skyscraper'; spaceIndex: SpaceIndex }
  | { type: 'mega:build_depot'; spaceIndex: SpaceIndex }
  | { type: 'mega:buy_stock'; colorGroup: MegaColorGroup }
  | {
      type: 'mega:play_action_card';
      instanceId: string;
      targetPlayerId?: PlayerId;
      targetSpaceIndex?: SpaceIndex;
    };

export type MegaEngineEvent =
  | { type: 'MEGA_DICE_ROLLED'; playerId: PlayerId; roll: MegaLastRoll; fromPos: SpaceIndex; toPos: SpaceIndex }
  | { type: 'MEGA_RING_CROSSED'; playerId: PlayerId; fromIndex: SpaceIndex; toIndex: SpaceIndex }
  | { type: 'MEGA_TRIPLES_TELEPORT'; playerId: PlayerId; targetSpaceIndex: SpaceIndex }
  | { type: 'MEGA_BUS_TICKET_USED'; playerId: PlayerId; toPos: SpaceIndex }
  | { type: 'MEGA_SKYSCRAPER_BUILT'; playerId: PlayerId; spaceIndex: SpaceIndex; cost: number }
  | { type: 'MEGA_DEPOT_BUILT'; playerId: PlayerId; spaceIndex: SpaceIndex; cost: number }
  | { type: 'MEGA_STOCK_BOUGHT'; playerId: PlayerId; colorGroup: MegaColorGroup; price: number }
  | { type: 'MEGA_STOCK_DIVIDEND'; playerId: PlayerId; colorGroup: MegaColorGroup; amount: number }
  | { type: 'MEGA_ACTION_CARD_DRAWN'; playerId: PlayerId; card: MegaActionCardInstance }
  | { type: 'MEGA_ACTION_CARD_PLAYED'; playerId: PlayerId; cardId: MegaActionCardId }
  | { type: 'CARD_DRAWN'; playerId: PlayerId; card: CardDefinition }
  | { type: 'MEGA_MARKET_EVENT'; event: MegaMarketEventDef; roundNumber: number }
  | { type: 'MEGA_VAULT_WON'; playerId: PlayerId; amount: number }
  | { type: 'MEGA_LAP_BONUS'; playerId: PlayerId; ring: RingId; amount: number }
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

export interface MegaEngineState {
  game: MegaGameState;
  players: MegaPlayerState[];
}

export type MegaEngineResult =
  | { ok: true; game: MegaGameState; players: MegaPlayerState[]; events: MegaEngineEvent[] }
  | { ok: false; code: ErrorCode; message: string };
