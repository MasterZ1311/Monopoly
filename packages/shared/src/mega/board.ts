import type { SpaceIndex } from '../types/common.js';
import type {
  MegaBoardSpace,
  MegaCitySpace,
  MegaColorGroup,
  RingId,
} from './types.js';

export const TRANSIT_BRIDGE_PAIRS: ReadonlyArray<{ outer: SpaceIndex; inner: SpaceIndex }> = [
  { outer: 4, inner: 56 },
  { outer: 15, inner: 61 },
  { outer: 27, inner: 66 },
  { outer: 39, inner: 71 },
  { outer: 51, inner: 76 },
] as const;

export const MEGA_TRANSIT_HUB_INDICES: readonly SpaceIndex[] = [4, 15, 27, 39, 51];
export const MEGA_INNER_HUB_INDICES: readonly SpaceIndex[] = [56, 61, 66, 71, 76];
export const MEGA_UTILITY_INDICES: readonly SpaceIndex[] = [12, 30, 44, 63, 73];

export const MEGA_DISTRICTS: Record<MegaColorGroup, SpaceIndex[]> = {
  OUTER_LATAM: [1, 3, 6],
  OUTER_AFRICA: [9, 11, 13],
  OUTER_SOUTH_ASIA: [14, 17, 18, 20],
  OUTER_EURASIA: [22, 23, 25, 28],
  OUTER_EAST_ASIA: [29, 31, 33, 36],
  OUTER_EUROPE: [37, 38, 41, 43],
  OUTER_AMERICAS: [45, 47, 50],
  OUTER_PACIFIC: [52, 53, 55],
  INNER_GULF: [57, 59, 60],
  INNER_ALPINE: [62, 64, 65],
  INNER_TIGER: [67, 69, 70],
  INNER_SILICON: [72, 74, 75],
  INNER_SOVEREIGN: [77, 79, 80],
};

function city(
  index: SpaceIndex,
  name: string,
  ring: RingId,
  colorGroup: MegaColorGroup,
  price: number,
  skyscraperRent: number,
): MegaCitySpace {
  const mortgageValue = Math.round(price / 2);
  const houseCost = Math.max(100, Math.round((price * 0.4) / 50) * 50);
  const hotel = Math.round(skyscraperRent / 2);
  const base = Math.max(20, Math.round((price * 0.08) / 5) * 5);
  const h1 = Math.round((base * 4) / 10) * 10;
  const h2 = Math.round((hotel * 0.3) / 10) * 10;
  const h3 = Math.round((hotel * 0.6) / 10) * 10;
  const h4 = Math.round((hotel * 0.8) / 10) * 10;

  return {
    index,
    name,
    ring,
    type: 'CITY',
    colorGroup,
    price,
    mortgageValue,
    houseCost,
    rents: [base, h1, h2, h3, h4, hotel, skyscraperRent],
  };
}

export const MEGA_BOARD_SPACES: readonly MegaBoardSpace[] = [
  // Outer Heptagon (0..55) — Indian Cities, Express Rail Hubs & Utilities
  { index: 0, name: 'MEGA GO', ring: 'OUTER_HEPTAGON', type: 'CORNER_GO' },
  city(1, 'Panaji', 'OUTER_HEPTAGON', 'OUTER_LATAM', 300, 1800),
  { index: 2, name: 'Community Chest', ring: 'OUTER_HEPTAGON', type: 'COMMUNITY_CHEST' },
  city(3, 'Vasco da Gama', 'OUTER_HEPTAGON', 'OUTER_LATAM', 320, 1950),
  {
    index: 4,
    name: 'Vande Bharat Express',
    ring: 'OUTER_HEPTAGON',
    type: 'TRANSIT_HUB',
    price: 1000,
    mortgageValue: 500,
    rents: [100, 200, 400, 800, 1600],
    bridgeTarget: 56,
  },
  { index: 5, name: 'GST Surcharge', ring: 'OUTER_HEPTAGON', type: 'TAX', amount: 600 },
  city(6, 'Mangaluru', 'OUTER_HEPTAGON', 'OUTER_LATAM', 360, 2200),
  { index: 7, name: 'Chance', ring: 'OUTER_HEPTAGON', type: 'CHANCE' },
  { index: 8, name: 'Dalal Street Exchange', ring: 'OUTER_HEPTAGON', type: 'CORNER_EXCHANGE' },
  city(9, 'Thiruvananthapuram', 'OUTER_HEPTAGON', 'OUTER_AFRICA', 480, 2800),
  { index: 10, name: 'Action Card', ring: 'OUTER_HEPTAGON', type: 'ACTION_CARD' },
  city(11, 'Kochi', 'OUTER_HEPTAGON', 'OUTER_AFRICA', 520, 3000),
  {
    index: 12,
    name: 'Tata Solar Array',
    ring: 'OUTER_HEPTAGON',
    type: 'UTILITY',
    price: 750,
    mortgageValue: 375,
    multipliers: [50, 120, 250, 400, 600],
  },
  city(13, 'Kozhikode', 'OUTER_HEPTAGON', 'OUTER_AFRICA', 580, 3400),
  city(14, 'Coimbatore', 'OUTER_HEPTAGON', 'OUTER_SOUTH_ASIA', 680, 4000),
  {
    index: 15,
    name: 'Konkan Railway',
    ring: 'OUTER_HEPTAGON',
    type: 'TRANSIT_HUB',
    price: 1000,
    mortgageValue: 500,
    rents: [100, 200, 400, 800, 1600],
    bridgeTarget: 61,
  },
  { index: 16, name: 'Jail / Just Visiting', ring: 'OUTER_HEPTAGON', type: 'CORNER_JAIL' },
  city(17, 'Madurai', 'OUTER_HEPTAGON', 'OUTER_SOUTH_ASIA', 700, 4200),
  city(18, 'Mysuru', 'OUTER_HEPTAGON', 'OUTER_SOUTH_ASIA', 740, 4500),
  { index: 19, name: 'Community Chest', ring: 'OUTER_HEPTAGON', type: 'COMMUNITY_CHEST' },
  city(20, 'Visakhapatnam', 'OUTER_HEPTAGON', 'OUTER_SOUTH_ASIA', 800, 4800),
  { index: 21, name: 'Chance', ring: 'OUTER_HEPTAGON', type: 'CHANCE' },
  city(22, 'Nagpur', 'OUTER_HEPTAGON', 'OUTER_EURASIA', 900, 5200),
  city(23, 'Nashik', 'OUTER_HEPTAGON', 'OUTER_EURASIA', 920, 5400),
  { index: 24, name: 'Mega Chance Pavilion', ring: 'OUTER_HEPTAGON', type: 'CORNER_CHANCE' },
  city(25, 'Indore', 'OUTER_HEPTAGON', 'OUTER_EURASIA', 980, 5700),
  { index: 26, name: 'Action Card', ring: 'OUTER_HEPTAGON', type: 'ACTION_CARD' },
  {
    index: 27,
    name: 'Rajdhani Express',
    ring: 'OUTER_HEPTAGON',
    type: 'TRANSIT_HUB',
    price: 1000,
    mortgageValue: 500,
    rents: [100, 200, 400, 800, 1600],
    bridgeTarget: 66,
  },
  city(28, 'Bhopal', 'OUTER_HEPTAGON', 'OUTER_EURASIA', 1050, 6000),
  city(29, 'Udaipur', 'OUTER_HEPTAGON', 'OUTER_EAST_ASIA', 1100, 6200),
  {
    index: 30,
    name: 'Bhakra Hydro Grid',
    ring: 'OUTER_HEPTAGON',
    type: 'UTILITY',
    price: 750,
    mortgageValue: 375,
    multipliers: [50, 120, 250, 400, 600],
  },
  city(31, 'Jodhpur', 'OUTER_HEPTAGON', 'OUTER_EAST_ASIA', 1150, 6500),
  { index: 32, name: 'Central Mega Vault', ring: 'OUTER_HEPTAGON', type: 'CORNER_VAULT' },
  city(33, 'Jaipur', 'OUTER_HEPTAGON', 'OUTER_EAST_ASIA', 1200, 6800),
  { index: 34, name: 'Community Chest', ring: 'OUTER_HEPTAGON', type: 'COMMUNITY_CHEST' },
  { index: 35, name: 'Chance', ring: 'OUTER_HEPTAGON', type: 'CHANCE' },
  city(36, 'Surat', 'OUTER_HEPTAGON', 'OUTER_EAST_ASIA', 1260, 7200),
  city(37, 'Vadodara', 'OUTER_HEPTAGON', 'OUTER_EUROPE', 1320, 7500),
  city(38, 'Ahmedabad', 'OUTER_HEPTAGON', 'OUTER_EUROPE', 1360, 7700),
  {
    index: 39,
    name: 'Shatabdi Express',
    ring: 'OUTER_HEPTAGON',
    type: 'TRANSIT_HUB',
    price: 1000,
    mortgageValue: 500,
    rents: [100, 200, 400, 800, 1600],
    bridgeTarget: 71,
  },
  { index: 40, name: 'Reserve Bank Vault', ring: 'OUTER_HEPTAGON', type: 'CORNER_RESERVE' },
  city(41, 'Lucknow', 'OUTER_HEPTAGON', 'OUTER_EUROPE', 1420, 8000),
  { index: 42, name: 'Action Card', ring: 'OUTER_HEPTAGON', type: 'ACTION_CARD' },
  city(43, 'Chandigarh', 'OUTER_HEPTAGON', 'OUTER_EUROPE', 1480, 8400),
  {
    index: 44,
    name: 'Jio Sea Fiber',
    ring: 'OUTER_HEPTAGON',
    type: 'UTILITY',
    price: 750,
    mortgageValue: 375,
    multipliers: [50, 120, 250, 400, 600],
  },
  city(45, 'Pune', 'OUTER_HEPTAGON', 'OUTER_AMERICAS', 1540, 8800),
  { index: 46, name: 'Community Chest', ring: 'OUTER_HEPTAGON', type: 'COMMUNITY_CHEST' },
  city(47, 'Hyderabad', 'OUTER_HEPTAGON', 'OUTER_AMERICAS', 1620, 9200),
  { index: 48, name: 'Go To Jail', ring: 'OUTER_HEPTAGON', type: 'CORNER_GO_TO_JAIL' },
  { index: 49, name: 'Chance', ring: 'OUTER_HEPTAGON', type: 'CHANCE' },
  city(50, 'Bengaluru', 'OUTER_HEPTAGON', 'OUTER_AMERICAS', 1700, 9600),
  {
    index: 51,
    name: 'Gatimaan Express',
    ring: 'OUTER_HEPTAGON',
    type: 'TRANSIT_HUB',
    price: 1000,
    mortgageValue: 500,
    rents: [100, 200, 400, 800, 1600],
    bridgeTarget: 76,
  },
  city(52, 'Chennai', 'OUTER_HEPTAGON', 'OUTER_PACIFIC', 1850, 10500),
  city(53, 'Kolkata', 'OUTER_HEPTAGON', 'OUTER_PACIFIC', 1950, 11200),
  { index: 54, name: 'Wealth Tax', ring: 'OUTER_HEPTAGON', type: 'TAX', amount: 1200 },
  city(55, 'Mumbai', 'OUTER_HEPTAGON', 'OUTER_PACIFIC', 2100, 12000),

  // Inner Pentagon VIP Loop (56..80) — Premier Indian Enclaves & Hubs
  {
    index: 56,
    name: 'VIP Hub Alpha',
    ring: 'INNER_PENTAGON',
    type: 'INNER_HUB',
    bridgeTarget: 4,
    lapBonus: 1000,
  },
  city(57, 'Agra', 'INNER_PENTAGON', 'INNER_GULF', 2200, 13000),
  { index: 58, name: 'VIP Action Card', ring: 'INNER_PENTAGON', type: 'ACTION_CARD' },
  city(59, 'Varanasi', 'INNER_PENTAGON', 'INNER_GULF', 2300, 13500),
  city(60, 'Amritsar', 'INNER_PENTAGON', 'INNER_GULF', 2450, 14200),
  { index: 61, name: 'VIP Hub Beta', ring: 'INNER_PENTAGON', type: 'INNER_HUB', bridgeTarget: 15 },
  city(62, 'Shimla', 'INNER_PENTAGON', 'INNER_ALPINE', 2600, 15000),
  {
    index: 63,
    name: 'MeitY Cloud Grid',
    ring: 'INNER_PENTAGON',
    type: 'UTILITY',
    price: 1500,
    mortgageValue: 750,
    multipliers: [100, 250, 450, 700, 1000],
  },
  city(64, 'Mussoorie', 'INNER_PENTAGON', 'INNER_ALPINE', 2750, 15800),
  city(65, 'Darjeeling', 'INNER_PENTAGON', 'INNER_ALPINE', 2900, 16500),
  { index: 66, name: 'VIP Hub Gamma', ring: 'INNER_PENTAGON', type: 'INNER_HUB', bridgeTarget: 27 },
  city(67, 'GIFT City', 'INNER_PENTAGON', 'INNER_TIGER', 3000, 17500),
  { index: 68, name: 'VIP Chance', ring: 'INNER_PENTAGON', type: 'CHANCE' },
  city(69, 'Cyber Hub Gurugram', 'INNER_PENTAGON', 'INNER_TIGER', 3150, 18200),
  city(70, 'BKC Mumbai', 'INNER_PENTAGON', 'INNER_TIGER', 3300, 19000),
  { index: 71, name: 'VIP Hub Delta', ring: 'INNER_PENTAGON', type: 'INNER_HUB', bridgeTarget: 39 },
  city(72, 'Koramangala', 'INNER_PENTAGON', 'INNER_SILICON', 3450, 19800),
  {
    index: 73,
    name: 'ISRO NavIC Net',
    ring: 'INNER_PENTAGON',
    type: 'UTILITY',
    price: 1500,
    mortgageValue: 750,
    multipliers: [100, 250, 450, 700, 1000],
  },
  city(74, 'Jubilee Hills', 'INNER_PENTAGON', 'INNER_SILICON', 3600, 20500),
  city(75, 'Connaught Place', 'INNER_PENTAGON', 'INNER_SILICON', 3800, 21500),
  { index: 76, name: 'VIP Hub Epsilon', ring: 'INNER_PENTAGON', type: 'INNER_HUB', bridgeTarget: 51 },
  city(77, 'Lutyens Delhi', 'INNER_PENTAGON', 'INNER_SOVEREIGN', 4000, 22500),
  { index: 78, name: 'Super Luxury Tax', ring: 'INNER_PENTAGON', type: 'TAX', amount: 1500 },
  city(79, 'Marine Drive', 'INNER_PENTAGON', 'INNER_SOVEREIGN', 4200, 24000),
  city(80, 'Malabar Hill', 'INNER_PENTAGON', 'INNER_SOVEREIGN', 4500, 26000),
] as const;

export const MEGA_PURCHASABLE_INDICES: readonly SpaceIndex[] = MEGA_BOARD_SPACES.filter(
  (s) => s.type === 'CITY' || s.type === 'TRANSIT_HUB' || s.type === 'UTILITY',
).map((s) => s.index);

export function getMegaSpace(index: SpaceIndex): MegaBoardSpace {
  const space = MEGA_BOARD_SPACES[index];
  if (!space) {
    throw new RangeError(`Invalid Mega board space index: ${index}`);
  }
  return space;
}

export function getRingForIndex(index: SpaceIndex): RingId {
  return index >= 56 ? 'INNER_PENTAGON' : 'OUTER_HEPTAGON';
}

export function getBridgeTarget(index: SpaceIndex): SpaceIndex | null {
  for (const pair of TRANSIT_BRIDGE_PAIRS) {
    if (pair.outer === index) return pair.inner;
    if (pair.inner === index) return pair.outer;
  }
  return null;
}

export function getAlignedBridgeTarget(pos: SpaceIndex): SpaceIndex {
  const direct = getBridgeTarget(pos);
  if (direct !== null) return direct;
  if (pos < 56) {
    // Map outer position 0..55 to nearest of 5 inner hubs
    const sector = Math.min(4, Math.floor((pos / 56) * 5));
    return TRANSIT_BRIDGE_PAIRS[sector]!.inner;
  }
  const innerSector = Math.min(4, Math.floor(((pos - 56) / 25) * 5));
  return TRANSIT_BRIDGE_PAIRS[innerSector]!.outer;
}
