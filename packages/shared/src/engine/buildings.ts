import { COLOR_GROUP_SPACES, getSpace } from '../data/index.js';
import type {
  EngineEvent,
  ErrorCode,
  GameState,
  Player,
  PlayerId,
  RoomSettings,
  SpaceIndex,
} from '../types/index.js';
import {
  appendLog,
  getPlayer,
  groupHasMortgaged,
  hasMonopoly,
} from './helpers.js';

export type SubOpResult =
  | { ok: true; events: EngineEvent[] }
  | { ok: false; code: ErrorCode; message: string };

export function buildHouse(
  game: GameState,
  players: readonly Player[],
  playerId: PlayerId,
  spaceIndex: SpaceIndex,
  settings: RoomSettings,
  now: number,
): SubOpResult {
  if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot build houses in current phase' };
  }
  if (game.currentPlayerId !== playerId) {
    return { ok: false, code: 'NOT_YOUR_TURN', message: 'Only the active player can build' };
  }

  const player = getPlayer(players, playerId);
  if (!player || player.bankrupt) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Player is not active' };
  }

  const space = getSpace(spaceIndex);
  if (space.type !== 'PROPERTY') {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Can only build on color properties' };
  }

  const prop = game.properties[spaceIndex];
  if (!prop || prop.ownerId !== playerId) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'You do not own this property' };
  }

  if (!hasMonopoly(game.properties, playerId, space.colorGroup)) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Must own entire color group to build' };
  }

  if (groupHasMortgaged(game.properties, space.colorGroup)) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Cannot build while a property in the group is mortgaged' };
  }

  if (prop.houses >= 5) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Property already has a hotel' };
  }

  if (settings.evenBuildRule) {
    const groupIndices = COLOR_GROUP_SPACES[space.colorGroup];
    const minHouses = Math.min(...groupIndices.map((idx) => game.properties[idx]?.houses ?? 0));
    if (prop.houses !== minHouses) {
      return { ok: false, code: 'RULE_VIOLATION', message: 'Even-build rule requires building evenly across the color group' };
    }
  }

  if (player.cash < space.houseCost) {
    return { ok: false, code: 'INSUFFICIENT_FUNDS', message: 'Not enough cash to build' };
  }

  const isUpgradingToHotel = prop.houses === 4;
  if (!settings.unlimitedBuildings) {
    if (isUpgradingToHotel) {
      if (game.bankHotels < 1) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Bank has no hotels remaining' };
      }
      game.bankHotels -= 1;
      game.bankHouses += 4;
    } else {
      if (game.bankHouses < 1) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Bank has no houses remaining' };
      }
      game.bankHouses -= 1;
    }
  }

  player.cash -= space.houseCost;
  prop.houses += 1;

  appendLog(game, {
    timestamp: now,
    type: 'BUILD',
    actorId: playerId,
    message: `${player.name} built ${prop.houses === 5 ? 'a hotel' : `house #${prop.houses}`} on ${space.name}`,
  });

  return {
    ok: true,
    events: [
      {
        type: 'HOUSE_BUILT',
        playerId,
        spaceIndex,
        houses: prop.houses,
        cost: space.houseCost,
      },
    ],
  };
}

export function sellHouse(
  game: GameState,
  players: readonly Player[],
  playerId: PlayerId,
  spaceIndex: SpaceIndex,
  settings: RoomSettings,
  now: number,
): SubOpResult {
  const isTurnOwner =
    (game.phase === 'PRE_ROLL' || game.phase === 'TURN_END_READY') &&
    game.currentPlayerId === playerId;
  const isDebtor = game.phase === 'DEBT_RESOLUTION' && game.debt?.debtorId === playerId;

  if (!isTurnOwner && !isDebtor) {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot sell buildings right now' };
  }

  const player = getPlayer(players, playerId);
  if (!player || player.bankrupt) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Player is not active' };
  }

  const space = getSpace(spaceIndex);
  if (space.type !== 'PROPERTY') {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Space has no buildings' };
  }

  const prop = game.properties[spaceIndex];
  if (!prop || prop.ownerId !== playerId) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'You do not own this property' };
  }

  if (prop.houses <= 0) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'No buildings to sell on this property' };
  }

  if (settings.evenBuildRule) {
    const groupIndices = COLOR_GROUP_SPACES[space.colorGroup];
    const maxHouses = Math.max(...groupIndices.map((idx) => game.properties[idx]?.houses ?? 0));
    if (prop.houses !== maxHouses) {
      return { ok: false, code: 'RULE_VIOLATION', message: 'Even-sell rule requires selling evenly across the color group' };
    }
  }

  const isDowngradingHotel = prop.houses === 5;
  if (!settings.unlimitedBuildings) {
    if (isDowngradingHotel) {
      if (game.bankHouses < 4) {
        return {
          ok: false,
          code: 'RULE_VIOLATION',
          message: 'Bank does not have 4 houses to downgrade this hotel',
        };
      }
      game.bankHouses -= 4;
      game.bankHotels += 1;
    } else {
      game.bankHouses += 1;
    }
  }

  const refund = Math.floor(space.houseCost / 2);
  prop.houses -= 1;
  player.cash += refund;

  appendLog(game, {
    timestamp: now,
    type: 'BUILD',
    actorId: playerId,
    message: `${player.name} sold a ${isDowngradingHotel ? 'hotel' : 'house'} on ${space.name} for $${refund}`,
  });

  return {
    ok: true,
    events: [
      {
        type: 'HOUSE_SOLD',
        playerId,
        spaceIndex,
        houses: prop.houses,
        refund,
      },
    ],
  };
}
