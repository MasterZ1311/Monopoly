import type { ColorGroup, SpaceIndex, SpaceType } from './common.js';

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
  amount: number;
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

export type DeckType = 'CHANCE' | 'COMMUNITY_CHEST';

export type CardEffect =
  | { kind: 'MOVE_TO'; targetIndex: SpaceIndex; collectGoIfPassed: boolean }
  | { kind: 'MOVE_RELATIVE'; delta: number }
  | { kind: 'MOVE_NEAREST'; targetType: 'RAILROAD' | 'UTILITY'; rentMultiplier?: number }
  | { kind: 'GO_TO_JAIL' }
  | { kind: 'BANK_DELTA'; amount: number }
  | { kind: 'EACH_PLAYER_DELTA'; amountPerPlayer: number }
  | { kind: 'REPAIRS'; perHouse: number; perHotel: number }
  | { kind: 'GET_OUT_OF_JAIL_FREE' };

export interface CardDefinition {
  id: string;
  deck: DeckType;
  text: string;
  effect: CardEffect;
}
