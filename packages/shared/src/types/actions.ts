import type { CardDefinition, DeckType } from './board.js';
import type { ErrorCode, PlayerId, SpaceIndex } from './common.js';
import type { GameState, Player, TradeBundle } from './game.js';

export interface ActionEnvelope<T = Record<string, unknown>> {
  actionId: string;
  expectedVersion?: number;
  payload: T;
}

export type AckResponse<T = { stateVersion: number }> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message: string };

export type GameAction =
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
  | { type: 'turn:end' };

export type EngineEvent =
  | {
      type: 'DICE_ROLLED';
      playerId: PlayerId;
      d1: number;
      d2: number;
      fromPos: SpaceIndex;
      toPos: SpaceIndex;
      passedGo: boolean;
      reason: 'MOVEMENT' | 'JAIL_ESCAPE' | 'UTILITY_CHANCE';
    }
  | { type: 'PASSED_GO'; playerId: PlayerId; amount: number }
  | { type: 'CARD_DRAWN'; playerId: PlayerId; card: CardDefinition }
  | { type: 'PROPERTY_BOUGHT'; playerId: PlayerId; spaceIndex: SpaceIndex; price: number }
  | { type: 'RENT_PAID'; fromPlayerId: PlayerId; toPlayerId: PlayerId; spaceIndex: SpaceIndex; amount: number }
  | { type: 'TAX_PAID'; playerId: PlayerId; spaceIndex: SpaceIndex; amount: number }
  | { type: 'FREE_PARKING_AWARDED'; playerId: PlayerId; amount: number }
  | { type: 'AUCTION_STARTED'; spaceIndex: SpaceIndex }
  | { type: 'AUCTION_BID'; playerId: PlayerId; amount: number; spaceIndex: SpaceIndex }
  | { type: 'AUCTION_PASSED'; playerId: PlayerId; spaceIndex: SpaceIndex }
  | { type: 'AUCTION_ENDED'; spaceIndex: SpaceIndex; winnerId: PlayerId | null; amount: number }
  | { type: 'HOUSE_BUILT'; playerId: PlayerId; spaceIndex: SpaceIndex; houses: number; cost: number }
  | { type: 'HOUSE_SOLD'; playerId: PlayerId; spaceIndex: SpaceIndex; houses: number; refund: number }
  | { type: 'PROPERTY_MORTGAGED'; playerId: PlayerId; spaceIndex: SpaceIndex; value: number }
  | { type: 'PROPERTY_UNMORTGAGED'; playerId: PlayerId; spaceIndex: SpaceIndex; cost: number }
  | { type: 'JAIL_ENTERED'; playerId: PlayerId; reason: 'SPACE' | 'CARD' | 'THREE_DOUBLES' }
  | { type: 'JAIL_EXITED'; playerId: PlayerId; method: 'DOUBLES' | 'PAY_FINE' | 'CARD' | 'FORCED_PAY' }
  | { type: 'TRADE_PROPOSED'; tradeId: string; fromPlayerId: PlayerId; toPlayerId: PlayerId }
  | { type: 'TRADE_RESPONDED'; tradeId: string; decision: 'ACCEPT' | 'REJECT' | 'CANCEL' | 'COUNTER'; counterTradeId?: string }
  | { type: 'DEBT_CREATED'; debtorId: PlayerId; creditorId: PlayerId | 'BANK'; amountOwed: number; reason: string }
  | { type: 'DEBT_PAID'; debtorId: PlayerId; creditorId: PlayerId | 'BANK'; amount: number }
  | { type: 'PLAYER_BANKRUPT'; playerId: PlayerId; creditorId: PlayerId | 'BANK' }
  | { type: 'TURN_ENDED'; previousPlayerId: PlayerId; nextPlayerId: PlayerId; turnNumber: number }
  | { type: 'GAME_OVER'; winnerId: PlayerId };

export interface EngineState {
  game: GameState;
  players: Player[];
}

export type EngineResult =
  | { ok: true; game: GameState; players: Player[]; events: EngineEvent[] }
  | { ok: false; code: ErrorCode; message: string };
