import { getSpace } from '../data/index.js';
import type { GameState, Player, PlayerId, SpaceIndex } from '../types/index.js';
import type { SubOpResult } from './buildings.js';
import { appendLog, getPlayer, groupHasBuildings } from './helpers.js';

export function mortgageProperty(
  game: GameState,
  players: readonly Player[],
  playerId: PlayerId,
  spaceIndex: SpaceIndex,
  now: number,
): SubOpResult {
  const isTurnOwner =
    (game.phase === 'PRE_ROLL' || game.phase === 'TURN_END_READY') &&
    game.currentPlayerId === playerId;
  const isDebtor = game.phase === 'DEBT_RESOLUTION' && game.debt?.debtorId === playerId;

  if (!isTurnOwner && !isDebtor) {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot mortgage in current phase' };
  }

  const player = getPlayer(players, playerId);
  if (!player || player.bankrupt) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Player is not active' };
  }

  const space = getSpace(spaceIndex);
  if (space.type !== 'PROPERTY' && space.type !== 'RAILROAD' && space.type !== 'UTILITY') {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Space is not mortgageable' };
  }

  const prop = game.properties[spaceIndex];
  if (!prop || prop.ownerId !== playerId) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'You do not own this property' };
  }

  if (prop.mortgaged) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Property is already mortgaged' };
  }

  if (space.type === 'PROPERTY' && groupHasBuildings(game.properties, space.colorGroup)) {
    return {
      ok: false,
      code: 'RULE_VIOLATION',
      message: 'Must sell all buildings in color group before mortgaging',
    };
  }

  prop.mortgaged = true;
  player.cash += space.mortgageValue;

  appendLog(game, {
    timestamp: now,
    type: 'BUILD',
    actorId: playerId,
    message: `${player.name} mortgaged ${space.name} for $${space.mortgageValue}`,
  });

  return {
    ok: true,
    events: [
      {
        type: 'PROPERTY_MORTGAGED',
        playerId,
        spaceIndex,
        value: space.mortgageValue,
      },
    ],
  };
}

export function unmortgageProperty(
  game: GameState,
  players: readonly Player[],
  playerId: PlayerId,
  spaceIndex: SpaceIndex,
  now: number,
): SubOpResult {
  if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot unmortgage in current phase' };
  }
  if (game.currentPlayerId !== playerId) {
    return { ok: false, code: 'NOT_YOUR_TURN', message: 'Only the active player can unmortgage' };
  }

  const player = getPlayer(players, playerId);
  if (!player || player.bankrupt) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Player is not active' };
  }

  const space = getSpace(spaceIndex);
  if (space.type !== 'PROPERTY' && space.type !== 'RAILROAD' && space.type !== 'UTILITY') {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Space is not a property' };
  }

  const prop = game.properties[spaceIndex];
  if (!prop || prop.ownerId !== playerId) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'You do not own this property' };
  }

  if (!prop.mortgaged) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Property is not mortgaged' };
  }

  const cost = space.mortgageValue + Math.ceil(space.mortgageValue * 0.1);
  if (player.cash < cost) {
    return { ok: false, code: 'INSUFFICIENT_FUNDS', message: `Need $${cost} to unmortgage` };
  }

  player.cash -= cost;
  prop.mortgaged = false;

  appendLog(game, {
    timestamp: now,
    type: 'BUILD',
    actorId: playerId,
    message: `${player.name} unmortgaged ${space.name} for $${cost}`,
  });

  return {
    ok: true,
    events: [
      {
        type: 'PROPERTY_UNMORTGAGED',
        playerId,
        spaceIndex,
        cost,
      },
    ],
  };
}
