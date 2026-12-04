import type { MegaActionCardDef, MegaMarketEventDef } from './types.js';

export const MEGA_ACTION_CARDS: readonly MegaActionCardDef[] = [
  {
    id: 'RENT_SHIELD',
    name: 'Rent Shield',
    description: 'Halve the next rent payment you owe to an opponent.',
  },
  {
    id: 'DOUBLE_RENT',
    name: 'Double Rent',
    description: 'Double the rent collected the next time an opponent lands on your property.',
  },
  {
    id: 'SLY_DEAL',
    name: 'Sly Deal',
    description: 'Steal an unimproved city from an opponent (cannot break a monopoly).',
  },
  {
    id: 'FORCED_AUCTION',
    name: 'Forced Auction',
    description: 'Force an opponent’s unimproved city into an immediate open auction.',
  },
  {
    id: 'EXPRESS_BRIDGE',
    name: 'Express Bridge',
    description: 'Instantly cross between the Outer Heptagon and Inner Pentagon.',
  },
  {
    id: 'TAX_DODGE',
    name: 'Tax Dodge',
    description: 'Skip your next Tax payment completely.',
  },
] as const;

export const MEGA_MARKET_EVENTS: readonly MegaMarketEventDef[] = [
  {
    id: 'RENT_BOOM',
    name: 'Global Rent Boom',
    description: 'All city and transit rents are increased by 25% for 4 rounds.',
    durationRounds: 4,
  },
  {
    id: 'HOUSING_BOOM',
    name: 'Construction Boom',
    description: 'Building houses, hotels, and skyscrapers costs 25% less for 4 rounds.',
    durationRounds: 4,
  },
  {
    id: 'TAX_HOLIDAY',
    name: 'Global Tax Holiday',
    description: 'All Tax spaces are $0 for 4 rounds.',
    durationRounds: 4,
  },
  {
    id: 'PENTAGON_SURGE',
    name: 'Pentagon VIP Surge',
    description: 'Inner Pentagon lap bonus at VIP Hub Alpha increases to $2,000 for 4 rounds.',
    durationRounds: 4,
  },
  {
    id: 'VAULT_DIVIDEND',
    name: 'Mega Vault Dividend',
    description: 'Every active player immediately receives $300 from the World Bank.',
    durationRounds: 1,
  },
] as const;

export const MEGA_ACTION_CARD_BY_ID: Record<string, MegaActionCardDef> = Object.fromEntries(
  MEGA_ACTION_CARDS.map((c) => [c.id, c]),
);
