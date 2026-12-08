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

function buildMiddleSpaces(): UltimateBoardSpace[] {
  const stationByClassicIndex: Record<number, TransitStationId> = {
    5: 'READING',
    15: 'PENNSYLVANIA',
    25: 'B_AND_O',
    35: 'SHORT_LINE',
  };

  return BOARD_SPACES.map((space) => {
    const index = ULTIMATE_MIDDLE_START + space.index;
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
        return railroad(index, space.name, 'MIDDLE', stationId, index);
      }
      case 'UTILITY':
        return utility(index, space.name, 'MIDDLE');
      case 'PROPERTY': {
        const [b, h1, h2, h3, h4, hotel] = space.rents;
        return {
          index,
          name: space.name,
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
  { index: 0, name: 'Stock Exchange', track: 'OUTER', type: 'CORNER_STOCK_EXCHANGE' },
  street(1, 'Lake Street', 'OUTER', 'OUTER_PINK', 30),
  { index: 2, name: 'Community Chest', track: 'OUTER', type: 'COMMUNITY_CHEST' },
  street(3, 'Nicollet Avenue', 'OUTER', 'OUTER_PINK', 30),
  street(4, 'Hennepin Avenue', 'OUTER', 'OUTER_PINK', 60),
  { index: 5, name: 'Bus Ticket', track: 'OUTER', type: 'BUS_TICKET' },
  {
    index: 6,
    name: 'Checker Cab Co.',
    track: 'OUTER',
    type: 'CAB_COMPANY',
    price: 300,
    mortgageValue: 150,
    rents: [30, 60, 120, 240],
  },
  railroad(7, 'Reading Railroad', 'OUTER', 'READING', 63),
  street(8, 'Esplanade Avenue', 'OUTER', 'OUTER_LIGHT_GREEN', 90),
  street(9, 'Canal Street', 'OUTER', 'OUTER_LIGHT_GREEN', 90),
  { index: 10, name: 'Chance', track: 'OUTER', type: 'CHANCE' },
  utility(11, 'Cable Company', 'OUTER'),
  street(12, 'Magazine Street', 'OUTER', 'OUTER_LIGHT_GREEN', 120),
  street(13, 'Bourbon Street', 'OUTER', 'OUTER_LIGHT_GREEN', 120),
  {
    index: 14,
    name: 'Holland Tunnel',
    track: 'OUTER',
    type: 'HOLLAND_TUNNEL',
    oppositeIndex: ULTIMATE_INNER_TUNNEL_INDEX,
  },
  { index: 15, name: 'Auction', track: 'OUTER', type: 'AUCTION_SPACE' },
  street(16, 'Katy Freeway', 'OUTER', 'OUTER_LIGHT_YELLOW', 150),
  street(17, 'Westheimer Road', 'OUTER', 'OUTER_LIGHT_YELLOW', 150),
  utility(18, 'Internet Service Provider', 'OUTER'),
  street(19, 'Kirby Drive', 'OUTER', 'OUTER_LIGHT_YELLOW', 180),
  street(20, 'Cullen Boulevard', 'OUTER', 'OUTER_LIGHT_YELLOW', 180),
  { index: 21, name: 'Chance', track: 'OUTER', type: 'CHANCE' },
  {
    index: 22,
    name: 'Black & White Cab Co.',
    track: 'OUTER',
    type: 'CAB_COMPANY',
    price: 300,
    mortgageValue: 150,
    rents: [30, 60, 120, 240],
  },
  railroad(23, 'Pennsylvania Railroad', 'OUTER', 'PENNSYLVANIA', 73),
  street(24, 'DeKalb Avenue', 'OUTER', 'OUTER_DARK_GREEN', 210),
  { index: 25, name: 'Community Chest', track: 'OUTER', type: 'COMMUNITY_CHEST' },
  street(26, 'Andrew Young Intl. Boulevard', 'OUTER', 'OUTER_DARK_GREEN', 210),
  street(27, 'Decatur Street', 'OUTER', 'OUTER_DARK_GREEN', 240),
  street(28, 'Peachtree Street', 'OUTER', 'OUTER_DARK_GREEN', 240),
  { index: 29, name: 'Pay Day', track: 'OUTER', type: 'CORNER_PAY_DAY' },
  street(30, 'Randolph Street', 'OUTER', 'OUTER_PLUM', 270),
  { index: 31, name: 'Chance', track: 'OUTER', type: 'CHANCE' },
  street(32, 'Lake Shore Drive', 'OUTER', 'OUTER_PLUM', 270),
  street(33, 'Wacker Drive', 'OUTER', 'OUTER_PLUM', 300),
  street(34, 'Michigan Avenue', 'OUTER', 'OUTER_PLUM', 300),
  {
    index: 35,
    name: 'Yellow Cab Co.',
    track: 'OUTER',
    type: 'CAB_COMPANY',
    price: 300,
    mortgageValue: 150,
    rents: [30, 60, 120, 240],
  },
  railroad(36, 'B&O Railroad', 'OUTER', 'B_AND_O', 83),
  { index: 37, name: 'Community Chest', track: 'OUTER', type: 'COMMUNITY_CHEST' },
  street(38, 'South Temple', 'OUTER', 'OUTER_MUSTARD', 330),
  street(39, 'West Temple', 'OUTER', 'OUTER_MUSTARD', 330),
  utility(40, 'Trash Collector', 'OUTER'),
  street(41, 'North Temple', 'OUTER', 'OUTER_MUSTARD', 360),
  street(42, 'Temple Square', 'OUTER', 'OUTER_MUSTARD', 360),
  { index: 43, name: 'Subway', track: 'OUTER', type: 'CORNER_SUBWAY' },
  street(44, 'South Street', 'OUTER', 'OUTER_PEACH', 390),
  street(45, 'Broad Street', 'OUTER', 'OUTER_PEACH', 390),
  street(46, 'Walnut Street', 'OUTER', 'OUTER_PEACH', 420),
  { index: 47, name: 'Community Chest', track: 'OUTER', type: 'COMMUNITY_CHEST' },
  street(48, 'Market Street', 'OUTER', 'OUTER_PEACH', 420),
  { index: 49, name: 'Bus Ticket', track: 'OUTER', type: 'BUS_TICKET' },
  utility(50, 'Sewage System', 'OUTER'),
  railroad(51, 'Short Line', 'OUTER', 'SHORT_LINE', 93),
  {
    index: 52,
    name: 'Ute Cab Co.',
    track: 'OUTER',
    type: 'CAB_COMPANY',
    price: 300,
    mortgageValue: 150,
    rents: [30, 60, 120, 240],
  },
  { index: 53, name: 'Birthday Gift', track: 'OUTER', type: 'BIRTHDAY_GIFT' },
  street(54, 'Mulholland Drive', 'OUTER', 'OUTER_CRIMSON', 450),
  street(55, 'Ventura Boulevard', 'OUTER', 'OUTER_CRIMSON', 480),
  { index: 56, name: 'Chance', track: 'OUTER', type: 'CHANCE' },
  street(57, 'Rodeo Drive', 'OUTER', 'OUTER_CRIMSON', 510),
];

const INNER_SPACES: UltimateBoardSpace[] = [
  { index: 98, name: 'Squeeze Play', track: 'INNER', type: 'CORNER_SQUEEZE_PLAY' },
  street(99, 'The Embarcadero', 'INNER', 'INNER_WHITE', 210),
  street(100, "Fisherman's Wharf", 'INNER', 'INNER_WHITE', 250),
  utility(101, 'Telephone Company', 'INNER', 'READING'),
  { index: 102, name: 'Community Chest', track: 'INNER', type: 'COMMUNITY_CHEST' },
  street(103, 'Beacon Street', 'INNER', 'INNER_BLACK', 330),
  { index: 104, name: 'Bonus', track: 'INNER', type: 'CORNER_BONUS' },
  street(105, 'Boylston Street', 'INNER', 'INNER_BLACK', 330),
  street(106, 'Newbury Street', 'INNER', 'INNER_BLACK', 380, 'PENNSYLVANIA'),
  street(107, 'Fifth Avenue', 'INNER', 'INNER_GRAY', 430),
  street(108, 'Madison Avenue', 'INNER', 'INNER_GRAY', 430),
  { index: 109, name: 'Roll Three', track: 'INNER', type: 'CORNER_ROLL_THREE' },
  street(110, 'Wall Street', 'INNER', 'INNER_GRAY', 500),
  { index: 111, name: 'Tax Refund', track: 'INNER', type: 'TAX_REFUND' },
  utility(112, 'Gas Company', 'INNER', 'B_AND_O'),
  { index: 113, name: 'Chance', track: 'INNER', type: 'CHANCE' },
  street(114, 'Florida Avenue', 'INNER', 'INNER_SIENNA', 130),
  {
    index: 115,
    name: 'Holland Tunnel',
    track: 'INNER',
    type: 'HOLLAND_TUNNEL',
    oppositeIndex: ULTIMATE_OUTER_TUNNEL_INDEX,
  },
  street(116, 'Miami Avenue', 'INNER', 'INNER_SIENNA', 130),
  street(117, 'Biscayne Avenue', 'INNER', 'INNER_SIENNA', 150, 'SHORT_LINE'),
  { index: 118, name: 'Reverse Direction', track: 'INNER', type: 'REVERSE_DIRECTION' },
  street(119, 'Lombard Street', 'INNER', 'INNER_WHITE', 210),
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
