import type { CardDefinition } from '../types/index.js';

export const COMMUNITY_CHEST_CARDS: readonly CardDefinition[] = [
  {
    id: 'cc_01',
    deck: 'COMMUNITY_CHEST',
    text: 'Advance to Go (Collect $200)',
    effect: { kind: 'MOVE_TO', targetIndex: 0, collectGoIfPassed: true },
  },
  {
    id: 'cc_02',
    deck: 'COMMUNITY_CHEST',
    text: 'Bank error in your favor — Collect $200',
    effect: { kind: 'BANK_DELTA', amount: 200 },
  },
  {
    id: 'cc_03',
    deck: 'COMMUNITY_CHEST',
    text: "Doctor's fee — Pay $50",
    effect: { kind: 'BANK_DELTA', amount: -50 },
  },
  {
    id: 'cc_04',
    deck: 'COMMUNITY_CHEST',
    text: 'From sale of stock you get $50',
    effect: { kind: 'BANK_DELTA', amount: 50 },
  },
  {
    id: 'cc_05',
    deck: 'COMMUNITY_CHEST',
    text: 'Get Out of Jail Free',
    effect: { kind: 'GET_OUT_OF_JAIL_FREE' },
  },
  {
    id: 'cc_06',
    deck: 'COMMUNITY_CHEST',
    text: 'Go to Jail',
    effect: { kind: 'GO_TO_JAIL' },
  },
  {
    id: 'cc_07',
    deck: 'COMMUNITY_CHEST',
    text: 'Holiday fund matures — Receive $100',
    effect: { kind: 'BANK_DELTA', amount: 100 },
  },
  {
    id: 'cc_08',
    deck: 'COMMUNITY_CHEST',
    text: 'Income tax refund — Collect $20',
    effect: { kind: 'BANK_DELTA', amount: 20 },
  },
  {
    id: 'cc_09',
    deck: 'COMMUNITY_CHEST',
    text: 'It is your birthday — Collect $10 from every player',
    effect: { kind: 'EACH_PLAYER_DELTA', amountPerPlayer: 10 },
  },
  {
    id: 'cc_10',
    deck: 'COMMUNITY_CHEST',
    text: 'Life insurance matures — Collect $100',
    effect: { kind: 'BANK_DELTA', amount: 100 },
  },
  {
    id: 'cc_11',
    deck: 'COMMUNITY_CHEST',
    text: 'Pay hospital fees of $100',
    effect: { kind: 'BANK_DELTA', amount: -100 },
  },
  {
    id: 'cc_12',
    deck: 'COMMUNITY_CHEST',
    text: 'Pay school fees of $50',
    effect: { kind: 'BANK_DELTA', amount: -50 },
  },
  {
    id: 'cc_13',
    deck: 'COMMUNITY_CHEST',
    text: 'Receive $25 consultancy fee',
    effect: { kind: 'BANK_DELTA', amount: 25 },
  },
  {
    id: 'cc_14',
    deck: 'COMMUNITY_CHEST',
    text: 'You are assessed for street repairs',
    effect: { kind: 'REPAIRS', perHouse: 40, perHotel: 115 },
  },
  {
    id: 'cc_15',
    deck: 'COMMUNITY_CHEST',
    text: 'You have won second prize in a beauty contest — Collect $10',
    effect: { kind: 'BANK_DELTA', amount: 10 },
  },
  {
    id: 'cc_16',
    deck: 'COMMUNITY_CHEST',
    text: 'You inherit $100',
    effect: { kind: 'BANK_DELTA', amount: 100 },
  },
] as const;
