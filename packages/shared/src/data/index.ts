import { CHANCE_CARDS } from './chance.js';
import { COMMUNITY_CHEST_CARDS } from './communityChest.js';
import type { CardDefinition } from '../types/index.js';

export * from './spaces.js';
export * from './chance.js';
export * from './communityChest.js';

export const CARD_BY_ID: Record<string, CardDefinition> = Object.fromEntries(
  [...CHANCE_CARDS, ...COMMUNITY_CHEST_CARDS].map((card) => [card.id, card]),
);
