import { getSpace } from '../data/index.js';
import type {
  EngineEvent,
  GameState,
  Player,
  PlayerId,
  RoomSettings,
} from '../types/index.js';
import type { SubOpResult } from './buildings.js';
import {
  appendLog,
  getActivePlayers,
  getNextActivePlayerId,
  getPlayer,
} from './helpers.js';

export function calculateLiquidationValue(game: GameState, player: Player): number {
  let total = player.cash;
  for (const prop of Object.values(game.properties)) {
    if (prop.ownerId !== player.id) continue;
    const space = getSpace(prop.spaceIndex);
    if (space.type === 'PROPERTY') {
      total += prop.houses * Math.floor(space.houseCost / 2);
      if (!prop.mortgaged) {
        total += space.mortgageValue;
      }
    } else if (space.type === 'RAILROAD' || space.type === 'UTILITY') {
      if (!prop.mortgaged) {
        total += space.mortgageValue;
      }
    }
  }
  return total;
}

export function declareBankruptcy(
  game: GameState,
  players: readonly Player[],
  debtorId: PlayerId,
  settings: RoomSettings,
  now: number,
): SubOpResult {
  if (game.phase !== 'DEBT_RESOLUTION' || !game.debt) {
    return { ok: false, code: 'INVALID_PHASE', message: 'Can only declare bankruptcy during debt resolution' };
  }

  if (game.debt.debtorId !== debtorId) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Only the debtor can declare bankruptcy' };
  }

  const debtor = getPlayer(players, debtorId);
  if (!debtor || debtor.bankrupt) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Debtor is not active' };
  }

  const debt = game.debt;
  const events: EngineEvent[] = [];

  if (debt.creditorId === 'BANK') {
    // Return all buildings to Bank and reset all properties to unowned & unmortgaged
    for (const prop of Object.values(game.properties)) {
      if (prop.ownerId !== debtorId) continue;
      if (!settings.unlimitedBuildings && prop.houses > 0) {
        if (prop.houses === 5) {
          game.bankHotels += 1;
        } else {
          game.bankHouses += prop.houses;
        }
      }
      prop.ownerId = null;
      prop.houses = 0;
      prop.mortgaged = false;
    }
  } else {
    const creditor = getPlayer(players, debt.creditorId);
    let buildingCash = 0;

    for (const prop of Object.values(game.properties)) {
      if (prop.ownerId !== debtorId) continue;
      const space = getSpace(prop.spaceIndex);

      if (space.type === 'PROPERTY' && prop.houses > 0) {
        buildingCash += prop.houses * Math.floor(space.houseCost / 2);
        if (!settings.unlimitedBuildings) {
          if (prop.houses === 5) {
            game.bankHotels += 1;
          } else {
            game.bankHouses += prop.houses;
          }
        }
        prop.houses = 0;
      }

      if (creditor && !creditor.bankrupt) {
        prop.ownerId = creditor.id;
        if (
          prop.mortgaged &&
          (space.type === 'PROPERTY' || space.type === 'RAILROAD' || space.type === 'UTILITY')
        ) {
          // Creditor immediately pays 10% of mortgage value on transferred mortgaged deeds
          const fee = Math.ceil(space.mortgageValue * 0.1);
          creditor.cash -= fee;
        }
      } else {
        prop.ownerId = null;
        prop.mortgaged = false;
      }
    }

    if (creditor && !creditor.bankrupt) {
      creditor.cash += Math.max(0, debtor.cash) + buildingCash;
      if (debtor.getOutOfJailChance) creditor.getOutOfJailChance = true;
      if (debtor.getOutOfJailChest) creditor.getOutOfJailChest = true;
    }
  }

  debtor.bankrupt = true;
  debtor.cash = 0;
  debtor.getOutOfJailChance = false;
  debtor.getOutOfJailChest = false;
  game.debt = null;

  // Expire any pending trades involving the bankrupt player
  for (const trade of game.activeTrades) {
    if (
      trade.status === 'PENDING' &&
      (trade.fromPlayerId === debtorId || trade.toPlayerId === debtorId)
    ) {
      trade.status = 'EXPIRED';
    }
  }

  appendLog(game, {
    timestamp: now,
    type: 'BANKRUPT',
    actorId: debtorId,
    message: `${debtor.name} declared bankruptcy${debt.creditorId === 'BANK' ? ' to the Bank' : ''}`,
  });

  events.push({ type: 'PLAYER_BANKRUPT', playerId: debtorId, creditorId: debt.creditorId });

  const remaining = getActivePlayers(players, game.turnOrder);
  if (remaining.length <= 1) {
    const winnerId = remaining[0]?.id ?? debtorId;
    game.winnerId = winnerId;
    game.phase = 'GAME_OVER';
    events.push({ type: 'GAME_OVER', winnerId });
    return { ok: true, events };
  }

  if (debtorId === game.currentPlayerId) {
    const nextId = getNextActivePlayerId(players, game.turnOrder, game.currentPlayerId);
    const prevId = game.currentPlayerId;
    game.currentPlayerId = nextId;
    game.turnNumber += 1;
    game.consecutiveDoubles = 0;
    game.lastRoll = null;
    game.lastDrawnCard = null;
    game.giftedTimeThisTurnBy = [];
    game.phase = 'PRE_ROLL';
    events.push({
      type: 'TURN_ENDED',
      previousPlayerId: prevId,
      nextPlayerId: nextId,
      turnNumber: game.turnNumber,
    });
  } else {
    game.phase = debt.resumePhase;
  }

  return { ok: true, events };
}
