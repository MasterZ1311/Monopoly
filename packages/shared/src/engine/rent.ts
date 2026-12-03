import { getSpace } from '../data/index.js';
import type { GameState, Player, RoomSettings, SpaceIndex } from '../types/index.js';
import {
  countOwnedRailroads,
  countOwnedUtilities,
  getPlayer,
  hasMonopoly,
} from './helpers.js';

export interface RentOptions {
  chanceMultiplier?: number;
}

export function calculateRent(
  game: GameState,
  players: readonly Player[],
  spaceIndex: SpaceIndex,
  diceTotal: number,
  settings: RoomSettings,
  options?: RentOptions,
): number {
  const prop = game.properties[spaceIndex];
  if (!prop || !prop.ownerId || prop.mortgaged) {
    return 0;
  }

  const owner = getPlayer(players, prop.ownerId);
  if (!owner || owner.bankrupt) {
    return 0;
  }

  if (owner.inJail && !settings.collectRentInJail) {
    return 0;
  }

  const space = getSpace(spaceIndex);

  if (space.type === 'PROPERTY') {
    if (prop.houses === 0) {
      const monopoly =
        settings.doubleRentOnFullSet && hasMonopoly(game.properties, owner.id, space.colorGroup);
      return monopoly ? space.rents[0] * 2 : space.rents[0];
    }
    const clampedHouses = Math.min(5, Math.max(1, prop.houses));
    return space.rents[clampedHouses] ?? 0;
  }

  if (space.type === 'RAILROAD') {
    const ownedCount = countOwnedRailroads(game.properties, owner.id);
    if (ownedCount <= 0) return 0;
    const baseRent = space.rents[Math.min(4, ownedCount) - 1] ?? 25;
    return baseRent * (options?.chanceMultiplier ?? 1);
  }

  if (space.type === 'UTILITY') {
    if (options?.chanceMultiplier === 10) {
      return 10 * diceTotal;
    }
    const ownedCount = countOwnedUtilities(game.properties, owner.id);
    return ownedCount >= 2 ? 10 * diceTotal : 4 * diceTotal;
  }

  return 0;
}
