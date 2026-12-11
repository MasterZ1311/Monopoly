import { BOARD_SPACES } from '../data/spaces.js';
import type { SpaceIndex } from '../types/common.js';
import type {
  TransitStationId,
  UltimateBoardSpace,
  UltimateColorGroup,
  UltimateRailroadSpace,
  UltimateStreetSpace,
  UltimateTrackId,
  UltimateUtilitySpace,
} from './types.js';

export const ULTIMATE_OUTER_START = 0;
export const ULTIMATE_OUTER_LENGTH = 58;
export const ULTIMATE_MIDDLE_START = 58;
export const ULTIMATE_MIDDLE_LENGTH = 40;
export const ULTIMATE_INNER_START = 98;
export const ULTIMATE_INNER_LENGTH = 22;
export const ULTIMATE_TOTAL_SPACES = 120;

export const ULTIMATE_GO_INDEX = 58;
export const ULTIMATE_JAIL_INDEX = 68;
export const ULTIMATE_FREE_PARKING_INDEX = 78;
export const ULTIMATE_GO_TO_JAIL_INDEX = 88;
export const ULTIMATE_STOCK_EXCHANGE_INDEX = 0;
export const ULTIMATE_OUTER_TUNNEL_INDEX = 14;
export const ULTIMATE_INNER_TUNNEL_INDEX = 115;
export const ULTIMATE_PAY_DAY_INDEX = 29;
export const ULTIMATE_SUBWAY_INDEX = 43;
export const ULTIMATE_SQUEEZE_PLAY_INDEX = 98;
export const ULTIMATE_BONUS_INDEX = 104;
export const ULTIMATE_ROLL_THREE_INDEX = 109;
export const ULTIMATE_TAX_REFUND_INDEX = 111;
export const ULTIMATE_REVERSE_DIRECTION_INDEX = 118;

export const TRANSIT_STATION_NODES: Record<
  TransitStationId,
  { outer: SpaceIndex; middle: SpaceIndex; inner: SpaceIndex }
> = {
  READING: { outer: 7, middle: 63, inner: 101 },
  PENNSYLVANIA: { outer: 23, middle: 73, inner: 106 },
  B_AND_O: { outer: 36, middle: 83, inner: 112 },
  SHORT_LINE: { outer: 51, middle: 93, inner: 117 },
};

export const ULTIMATE_RAILROAD_DEED_INDICES: readonly SpaceIndex[] = [63, 73, 83, 93];
export const ULTIMATE_CAB_INDICES: readonly SpaceIndex[] = [6, 22, 35, 52];
export const ULTIMATE_UTILITY_INDICES: readonly SpaceIndex[] = [11, 18, 40, 50, 70, 86, 101, 112];

export const ULTIMATE_COLOR_GROUPS: Record<UltimateColorGroup, SpaceIndex[]> = {
  OUTER_PINK: [1, 3, 4],
  OUTER_LIGHT_GREEN: [8, 9, 12, 13],
  OUTER_LIGHT_YELLOW: [16, 17, 19, 20],
  OUTER_DARK_GREEN: [24, 26, 27, 28],
  OUTER_PLUM: [30, 32, 33, 34],
  OUTER_MUSTARD: [38, 39, 41, 42],
  OUTER_PEACH: [44, 45, 46, 48],
  OUTER_CRIMSON: [54, 55, 57],
  BROWN: [59, 61],
  LIGHT_BLUE: [64, 66, 67],
  PINK: [69, 71, 72],
  ORANGE: [74, 76, 77],
  RED: [79, 81, 82],
  YELLOW: [84, 85, 87],
  GREEN: [89, 90, 92],
  DARK_BLUE: [95, 97],
  INNER_SIENNA: [114, 116, 117],
  INNER_WHITE: [99, 100, 119],
  INNER_BLACK: [103, 105, 106],
  INNER_GRAY: [107, 108, 110],
};

const UTILITY_MULTIPLIERS = [4, 10, 20, 40, 80, 100, 120, 150] as const;

function computeHouseCost(price: number): number {
  if (price <= 120) return 50;
  if (price <= 250) return 100;
  if (price <= 380) return 150;
  if (price <= 450) return 200;
  return 250;
}

function street(
  index: SpaceIndex,
  name: string,
  track: UltimateTrackId,
  colorGroup: UltimateColorGroup,
  price: number,
  transitStationId?: TransitStationId,
): UltimateStreetSpace {
  const mortgageValue = Math.round(price / 2);
  const houseCost = computeHouseCost(price);
  const base = Math.max(2, Math.round((price * 0.08) / 2) * 2);
  const h1 = Math.max(10, Math.round((base * 5) / 5) * 5);
  const h2 = Math.round((h1 * 3) / 10) * 10;
  const h3 = Math.round((h2 * 2.5) / 10) * 10;
  const h4 = Math.round((h3 * 1.4) / 10) * 10;
  const hotel = Math.round((h4 * 1.35) / 25) * 25;
  const skyscraper = hotel * 2;
  return {
    index,
    name,
    track,
    type: 'STREET',
    colorGroup,
    price,
    mortgageValue,
    houseCost,
    rents: [base, h1, h2, h3, h4, hotel, skyscraper],
    ...(transitStationId ? { transitStationId } : {}),
  };
}

function utility(
  index: SpaceIndex,
  name: string,
  track: UltimateTrackId,
  transitStationId?: TransitStationId,
): UltimateUtilitySpace {
  return {
    index,
    name,
    track,
    type: 'UTILITY',
    price: 150,
    mortgageValue: 75,
    multipliers: UTILITY_MULTIPLIERS,
    ...(transitStationId ? { transitStationId } : {}),
  };
}

function railroad(
  index: SpaceIndex,
  name: string,
  track: UltimateTrackId,
  transitStationId: TransitStationId,
  deedIndex: SpaceIndex,
): UltimateRailroadSpace {
  return {
    index,
    name,
    track,
    type: 'RAILROAD',
    transitStationId,
    deedIndex,
    price: 200,
    mortgageValue: 100,
    rents: [25, 50, 100, 200],
  };
}

const INDIAN_MIDDLE_NAMES: Record<number, string> = {
  1: 'Old Railway Road',
  3: 'Sadar Bazaar',
  5: 'Howrah Junction',
  6: 'Law Garden',
  8: 'SG Highway',
  9: 'Ashram Road',
  11: 'Hazratganj',
  12: 'Tata Power Grid',
  13: 'Gomti Nagar',
  14: 'Civil Lines',
  15: 'Mumbai CST',
  16: 'Sector 17 Plaza',
  18: 'Jan Marg',
  19: 'Sukhna Walk',
  21: 'Brigade Road',
  23: 'Indiranagar',
  24: 'MG Road Bengaluru',
  25: 'New Delhi Station',
  26: 'Connaught Place',
  27: 'Khan Market',
  28: 'Delhi Jal Board',
  29: 'Janpath',
  31: 'Colaba Causeway',
  32: 'Worli Sea Face',
  34: 'Pali Hill',
  35: 'Chennai Central',
  37: 'Nariman Point',
  39: 'Malabar Hill',
};

function buildMiddleSpaces(): UltimateBoardSpace[] {
  const stationByClassicIndex: Record<number, TransitStationId> = {
    5: 'READING',
    15: 'PENNSYLVANIA',
    25: 'B_AND_O',
    35: 'SHORT_LINE',
  };

  return BOARD_SPACES.map((space) => {
    const index = ULTIMATE_MIDDLE_START + space.index;
    const indianName = INDIAN_MIDDLE_NAMES[space.index] ?? space.name;
    switch (space.type) {
      case 'CORNER_GO':
        return { index, name: 'GO', track: 'MIDDLE', type: 'CORNER_GO' };
      case 'CORNER_JAIL':
        return { index, name: 'In Jail / Just Visiting', track: 'MIDDLE', type: 'CORNER_JAIL' };
      case 'CORNER_FREE_PARKING':
        return { index, name: 'Free Parking', track: 'MIDDLE', type: 'CORNER_FREE_PARKING' };
      case 'CORNER_GO_TO_JAIL':
        return { index, name: 'Go To Jail', track: 'MIDDLE', type: 'CORNER_GO_TO_JAIL' };
      case 'CHANCE':
        return { index, name: 'Chance', track: 'MIDDLE', type: 'CHANCE' };
      case 'COMMUNITY_CHEST':
        return { index, name: 'Community Chest', track: 'MIDDLE', type: 'COMMUNITY_CHEST' };
      case 'TAX':
        return {
          index,
          name: space.name,
          track: 'MIDDLE',
          type: 'TAX',
          amount: space.index === 38 ? 75 : space.amount,
          ...(space.allowTenPercentChoice ? { allowTenPercentChoice: true } : {}),
        };
      case 'RAILROAD': {
        const stationId = stationByClassicIndex[space.index]!;
        return railroad(index, indianName, 'MIDDLE', stationId, index);
      }
      case 'UTILITY':
        return utility(index, indianName, 'MIDDLE');
      case 'PROPERTY': {
        const [b, h1, h2, h3, h4, hotel] = space.rents;
        return {
          index,
          name: indianName,
          track: 'MIDDLE',
          type: 'STREET',
          colorGroup: space.colorGroup,
          price: space.price,
          mortgageValue: space.mortgageValue,
          houseCost: space.houseCost,
          rents: [b, h1, h2, h3, h4, hotel, hotel * 2],
        };
      }
    }
  });
}

const OUTER_SPACES: UltimateBoardSpace[] = [
  { index: 0, name: 'Dalal Street Exchange', track: 'OUTER', type: 'CORNER_STOCK_EXCHANGE' },
  street(1, 'Chandni Chowk', 'OUTER', 'OUTER_PINK', 30),
  { index: 2, name: 'Community Chest', track: 'OUTER', type: 'COMMUNITY_CHEST' },
  street(3, 'Paharganj', 'OUTER', 'OUTER_PINK', 30),
  street(4, 'Karol Bagh', 'OUTER', 'OUTER_PINK', 60),
  { index: 5, name: 'Bus Ticket', track: 'OUTER', type: 'BUS_TICKET' },
  {
    index: 6,
    name: 'Kaali-Peeli Cab Co.',
    track: 'OUTER',
    type: 'CAB_COMPANY',
    price: 300,
    mortgageValue: 150,
    rents: [30, 60, 120, 240],
  },
  railroad(7, 'Howrah Junction', 'OUTER', 'READING', 63),
  street(8, 'Fort Kochi', 'OUTER', 'OUTER_LIGHT_GREEN', 90),
  street(9, 'Marine Drive Kochi', 'OUTER', 'OUTER_LIGHT_GREEN', 90),
  { index: 10, name: 'Chance', track: 'OUTER', type: 'CHANCE' },
  utility(11, 'BSNL Broadband', 'OUTER'),
  street(12, 'Panjim Jetty', 'OUTER', 'OUTER_LIGHT_GREEN', 120),
  street(13, 'Calangute Road', 'OUTER', 'OUTER_LIGHT_GREEN', 120),
  {
    index: 14,
    name: 'Atal Tunnel',
    track: 'OUTER',
    type: 'HOLLAND_TUNNEL',
    oppositeIndex: ULTIMATE_INNER_TUNNEL_INDEX,
  },
  { index: 15, name: 'Auction', track: 'OUTER', type: 'AUCTION_SPACE' },
  street(16, 'FC Road Pune', 'OUTER', 'OUTER_LIGHT_YELLOW', 150),
  street(17, 'Koregaon Park', 'OUTER', 'OUTER_LIGHT_YELLOW', 150),
  utility(18, 'JioFiber Grid', 'OUTER'),
  street(19, 'JM Road', 'OUTER', 'OUTER_LIGHT_YELLOW', 180),
  street(20, 'MG Road Camp', 'OUTER', 'OUTER_LIGHT_YELLOW', 180),
  { index: 21, name: 'Chance', track: 'OUTER', type: 'CHANCE' },
  {
    index: 22,
    name: 'Namma Taxi Co.',
    track: 'OUTER',
    type: 'CAB_COMPANY',
    price: 300,
    mortgageValue: 150,
    rents: [30, 60, 120, 240],
  },
  railroad(23, 'Mumbai CST', 'OUTER', 'PENNSYLVANIA', 73),
  street(24, 'Mylapore', 'OUTER', 'OUTER_DARK_GREEN', 210),
  { index: 25, name: 'Community Chest', track: 'OUTER', type: 'COMMUNITY_CHEST' },
  street(26, 'T. Nagar', 'OUTER', 'OUTER_DARK_GREEN', 210),
  street(27, 'Anna Salai', 'OUTER', 'OUTER_DARK_GREEN', 240),
  street(28, 'Besant Nagar', 'OUTER', 'OUTER_DARK_GREEN', 240),
  { index: 29, name: 'Pay Day', track: 'OUTER', type: 'CORNER_PAY_DAY' },
  street(30, 'Charminar Bazaar', 'OUTER', 'OUTER_PLUM', 270),
  { index: 31, name: 'Chance', track: 'OUTER', type: 'CHANCE' },
  street(32, 'Begumpet', 'OUTER', 'OUTER_PLUM', 270),
  street(33, 'Banjara Hills', 'OUTER', 'OUTER_PLUM', 300),
  street(34, 'Hitech City', 'OUTER', 'OUTER_PLUM', 300),
  {
    index: 35,
    name: 'Deccan Cab Co.',
    track: 'OUTER',
    type: 'CAB_COMPANY',
    price: 300,
    mortgageValue: 150,
    rents: [30, 60, 120, 240],
  },
  railroad(36, 'New Delhi Station', 'OUTER', 'B_AND_O', 83),
  { index: 37, name: 'Community Chest', track: 'OUTER', type: 'COMMUNITY_CHEST' },
  street(38, 'Johari Bazaar', 'OUTER', 'OUTER_MUSTARD', 330),
  street(39, 'MI Road', 'OUTER', 'OUTER_MUSTARD', 330),
  utility(40, 'BBMP Clean Grid', 'OUTER'),
  street(41, 'C-Scheme Jaipur', 'OUTER', 'OUTER_MUSTARD', 360),
  street(42, 'Amer Road', 'OUTER', 'OUTER_MUSTARD', 360),
  { index: 43, name: 'Delhi Metro', track: 'OUTER', type: 'CORNER_SUBWAY' },
  street(44, 'Park Street', 'OUTER', 'OUTER_PEACH', 390),
  street(45, 'Esplanade Kolkata', 'OUTER', 'OUTER_PEACH', 390),
  street(46, 'Chowringhee', 'OUTER', 'OUTER_PEACH', 420),
  { index: 47, name: 'Community Chest', track: 'OUTER', type: 'COMMUNITY_CHEST' },
  street(48, 'Salt Lake Sector V', 'OUTER', 'OUTER_PEACH', 420),
  { index: 49, name: 'Bus Ticket', track: 'OUTER', type: 'BUS_TICKET' },
  utility(50, 'Narmada Canal Grid', 'OUTER'),
  railroad(51, 'Chennai Central', 'OUTER', 'SHORT_LINE', 93),
  {
    index: 52,
    name: 'Bharath Taxi Co.',
    track: 'OUTER',
    type: 'CAB_COMPANY',
    price: 300,
    mortgageValue: 150,
    rents: [30, 60, 120, 240],
  },
  { index: 53, name: 'Birthday Gift', track: 'OUTER', type: 'BIRTHDAY_GIFT' },
  street(54, 'Cyber City Road', 'OUTER', 'OUTER_CRIMSON', 450),
  street(55, 'Golf Course Road', 'OUTER', 'OUTER_CRIMSON', 480),
  { index: 56, name: 'Chance', track: 'OUTER', type: 'CHANCE' },
  street(57, 'Bandra Seaface', 'OUTER', 'OUTER_CRIMSON', 510),
];

const INNER_SPACES: UltimateBoardSpace[] = [
  { index: 98, name: 'Squeeze Play', track: 'INNER', type: 'CORNER_SQUEEZE_PLAY' },
  street(99, 'Dal Lake Boulevard', 'INNER', 'INNER_WHITE', 210),
  street(100, 'Varanasi Ghats', 'INNER', 'INNER_WHITE', 250),
  utility(101, 'Airtel Tele-Link', 'INNER', 'READING'),
  { index: 102, name: 'Community Chest', track: 'INNER', type: 'COMMUNITY_CHEST' },
  street(103, 'Mysore Palace Way', 'INNER', 'INNER_BLACK', 330),
  { index: 104, name: 'Bonus', track: 'INNER', type: 'CORNER_BONUS' },
  street(105, 'Udaipur Lakefront', 'INNER', 'INNER_BLACK', 330),
  street(106, 'Taj East Gate', 'INNER', 'INNER_BLACK', 380, 'PENNSYLVANIA'),
  street(107, 'BKC Tower', 'INNER', 'INNER_GRAY', 430),
  street(108, 'Golf Links Delhi', 'INNER', 'INNER_GRAY', 430),
  { index: 109, name: 'Roll Three', track: 'INNER', type: 'CORNER_ROLL_THREE' },
  street(110, "Lutyens' Delhi", 'INNER', 'INNER_GRAY', 500),
  { index: 111, name: 'Tax Refund', track: 'INNER', type: 'TAX_REFUND' },
  utility(112, 'Mahanagar Gas', 'INNER', 'B_AND_O'),
  { index: 113, name: 'Chance', track: 'INNER', type: 'CHANCE' },
  street(114, 'Coorg Hills', 'INNER', 'INNER_SIENNA', 130),
  {
    index: 115,
    name: 'Atal Tunnel',
    track: 'INNER',
    type: 'HOLLAND_TUNNEL',
    oppositeIndex: ULTIMATE_OUTER_TUNNEL_INDEX,
  },
  street(116, 'Ooty Botanica', 'INNER', 'INNER_SIENNA', 130),
  street(117, 'Darjeeling Mall', 'INNER', 'INNER_SIENNA', 150, 'SHORT_LINE'),
  { index: 118, name: 'Reverse Direction', track: 'INNER', type: 'REVERSE_DIRECTION' },
  street(119, 'Hawa Mahal Way', 'INNER', 'INNER_WHITE', 210),
];

export const ULTIMATE_BOARD_SPACES: readonly UltimateBoardSpace[] = [
  ...OUTER_SPACES,
  ...buildMiddleSpaces(),
  ...INNER_SPACES,
];

/**
 * Canonical purchasable deed indices (80 total: 64 streets + 4 railroads + 4 cabs + 8 utilities).
 * Outer railroad indices (7, 23, 36, 51) alias to Middle deed indices (63, 73, 83, 93).
 */
export const ULTIMATE_PURCHASABLE_INDICES: readonly SpaceIndex[] = ULTIMATE_BOARD_SPACES.filter(
  (s) =>
    s.type === 'STREET' ||
    s.type === 'CAB_COMPANY' ||
    s.type === 'UTILITY' ||
    (s.type === 'RAILROAD' && s.deedIndex === s.index),
).map((s) => s.index);

export function getUltimateSpace(index: SpaceIndex): UltimateBoardSpace {
  const space = ULTIMATE_BOARD_SPACES[index];
  if (!space) {
    throw new Error(`Invalid Ultimate board space index: ${index}`);
  }
  return space;
}

export function getCanonicalDeedIndex(index: SpaceIndex): SpaceIndex {
  const space = getUltimateSpace(index);
  if (space.type === 'RAILROAD') {
    return space.deedIndex;
  }
  return index;
}

export function getUltimateTrackForIndex(index: SpaceIndex): UltimateTrackId {
  if (index < ULTIMATE_MIDDLE_START) return 'OUTER';
  if (index < ULTIMATE_INNER_START) return 'MIDDLE';
  return 'INNER';
}

export function getTrackBounds(track: UltimateTrackId): { start: number; length: number } {
  switch (track) {
    case 'OUTER':
      return { start: ULTIMATE_OUTER_START, length: ULTIMATE_OUTER_LENGTH };
    case 'MIDDLE':
      return { start: ULTIMATE_MIDDLE_START, length: ULTIMATE_MIDDLE_LENGTH };
    case 'INNER':
      return { start: ULTIMATE_INNER_START, length: ULTIMATE_INNER_LENGTH };
  }
}

export function getAdjacentTransitTracks(track: UltimateTrackId): UltimateTrackId[] {
  switch (track) {
    case 'OUTER':
      return ['MIDDLE'];
    case 'MIDDLE':
      return ['OUTER', 'INNER'];
    case 'INNER':
      return ['MIDDLE'];
  }
}

export function getStationIndexOnTrack(
  stationId: TransitStationId,
  track: UltimateTrackId,
): SpaceIndex {
  const node = TRANSIT_STATION_NODES[stationId];
  switch (track) {
    case 'OUTER':
      return node.outer;
    case 'MIDDLE':
      return node.middle;
    case 'INNER':
      return node.inner;
  }
}
