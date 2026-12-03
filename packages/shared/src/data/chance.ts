import type { CardDefinition } from '../types/index.js';

export const CHANCE_CARDS: readonly CardDefinition[] = [
  {
    id: 'ch_01',
    deck: 'CHANCE',
    text: 'Advance to Go (Collect $200)',
    effect: { kind: 'MOVE_TO', targetIndex: 0, collectGoIfPassed: true },
  },
  {
    id: 'ch_02',
    deck: 'CHANCE',
    text: 'Advance to Illinois Avenue',
    effect: { kind: 'MOVE_TO', targetIndex: 24, collectGoIfPassed: true },
  },
  {
    id: 'ch_03',
    deck: 'CHANCE',
    text: 'Advance to St. Charles Place',
    effect: { kind: 'MOVE_TO', targetIndex: 11, collectGoIfPassed: true },
  },
  {
    id: 'ch_04',
    deck: 'CHANCE',
    text: 'Advance to the nearest Utility',
    effect: { kind: 'MOVE_NEAREST', targetType: 'UTILITY', rentMultiplier: 10 },
  },
  {
    id: 'ch_05',
    deck: 'CHANCE',
    text: 'Advance to the nearest Railroad',
    effect: { kind: 'MOVE_NEAREST', targetType: 'RAILROAD', rentMultiplier: 2 },
  },
  {
    id: 'ch_06',
    deck: 'CHANCE',
    text: 'Advance to the nearest Railroad',
    effect: { kind: 'MOVE_NEAREST', targetType: 'RAILROAD', rentMultiplier: 2 },
  },
  {
    id: 'ch_07',
    deck: 'CHANCE',
    text: 'Bank pays you dividend of $50',
    effect: { kind: 'BANK_DELTA', amount: 50 },
  },
  {
    id: 'ch_08',
    deck: 'CHANCE',
    text: 'Get Out of Jail Free',
    effect: { kind: 'GET_OUT_OF_JAIL_FREE' },
  },
  {
    id: 'ch_09',
    deck: 'CHANCE',
    text: 'Go Back 3 Spaces',
    effect: { kind: 'MOVE_RELATIVE', delta: -3 },
  },
  {
    id: 'ch_10',
    deck: 'CHANCE',
    text: 'Go to Jail',
    effect: { kind: 'GO_TO_JAIL' },
  },
  {
    id: 'ch_11',
    deck: 'CHANCE',
    text: 'Make general repairs on all your property',
    effect: { kind: 'REPAIRS', perHouse: 25, perHotel: 100 },
  },
  {
    id: 'ch_12',
    deck: 'CHANCE',
    text: 'Speeding fine $15',
    effect: { kind: 'BANK_DELTA', amount: -15 },
  },
  {
    id: 'ch_13',
    deck: 'CHANCE',
    text: 'Take a trip to Reading Railroad',
    effect: { kind: 'MOVE_TO', targetIndex: 5, collectGoIfPassed: true },
  },
  {
    id: 'ch_14',
    deck: 'CHANCE',
    text: 'You have been elected Chairman of the Board — Pay each player $50',
    effect: { kind: 'EACH_PLAYER_DELTA', amountPerPlayer: -50 },
  },
  {
    id: 'ch_15',
    deck: 'CHANCE',
    text: 'Your building loan matures — Collect $150',
    effect: { kind: 'BANK_DELTA', amount: 150 },
  },
  {
    id: 'ch_16',
    deck: 'CHANCE',
    text: 'Advance to Boardwalk',
    effect: { kind: 'MOVE_TO', targetIndex: 39, collectGoIfPassed: true },
  },
] as const;
