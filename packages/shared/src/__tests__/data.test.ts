import { describe, expect, it } from 'vitest';
import {
  BOARD_SPACES,
  CHANCE_CARDS,
  COMMUNITY_CHEST_CARDS,
  PURCHASABLE_SPACE_INDICES,
  RoomCodeSchema,
  RoomSettingsSchema,
  DEFAULT_ROOM_SETTINGS,
} from '../index.js';

describe('Static Board & Card Data', () => {
  it('has exactly 40 contiguous board spaces indexed 0..39', () => {
    expect(BOARD_SPACES).toHaveLength(40);
    BOARD_SPACES.forEach((space, idx) => {
      expect(space.index).toBe(idx);
    });
  });

  it('has 28 purchasable spaces (22 properties, 4 railroads, 2 utilities)', () => {
    expect(PURCHASABLE_SPACE_INDICES).toHaveLength(28);
    const props = BOARD_SPACES.filter((s) => s.type === 'PROPERTY');
    const rrs = BOARD_SPACES.filter((s) => s.type === 'RAILROAD');
    const utils = BOARD_SPACES.filter((s) => s.type === 'UTILITY');
    expect(props).toHaveLength(22);
    expect(rrs).toHaveLength(4);
    expect(utils).toHaveLength(2);
    for (const p of props) {
      if (p.type === 'PROPERTY') {
        expect(p.rents).toHaveLength(6);
        expect(p.mortgageValue).toBe(p.price / 2);
      }
    }
  });

  it('has 16 Chance cards and 16 Community Chest cards with unique IDs', () => {
    expect(CHANCE_CARDS).toHaveLength(16);
    expect(COMMUNITY_CHEST_CARDS).toHaveLength(16);
    const ids = new Set([...CHANCE_CARDS, ...COMMUNITY_CHEST_CARDS].map((c) => c.id));
    expect(ids.size).toBe(32);
  });

  it('validates RoomSettings and RoomCode via Zod schemas', () => {
    expect(RoomSettingsSchema.parse(DEFAULT_ROOM_SETTINGS)).toEqual(DEFAULT_ROOM_SETTINGS);
    expect(RoomCodeSchema.parse(' k7m9p2 ')).toBe('K7M9P2');
    expect(() => RoomCodeSchema.parse('ABC')).toThrow();
    expect(() => RoomCodeSchema.parse('IO01AB')).toThrow(); // I, O, 0, 1 excluded
  });
});
