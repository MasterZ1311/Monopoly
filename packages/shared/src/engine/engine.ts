import {
  CARD_BY_ID,
  CHANCE_CARDS,
  COMMUNITY_CHEST_CARDS,
  PURCHASABLE_SPACE_INDICES,
  RAILROAD_SPACES,
  UTILITY_SPACES,
  getSpace,
} from '../data/index.js';
import type {
  DeckType,
  EngineEvent,
  EngineResult,
  EngineState,
  GameAction,
  GameState,
  Player,
  PlayerId,
  PropertyState,
  RoomSettings,
  SpaceIndex,
  TurnPhase,
} from '../types/index.js';
import { passAuction, placeAuctionBid, startAuction, timeoutAuction } from './auction.js';
import { declareBankruptcy } from './bankruptcy.js';
import { buildHouse, sellHouse } from './buildings.js';
import {
  appendLog,
  cloneEngineState,
  computePlayerNetWorth,
  computePlayerTotalsBuildings,
  getNextActivePlayerId,
  getPlayer,
} from './helpers.js';
import { mortgageProperty, unmortgageProperty } from './mortgage.js';
import { calculateRent } from './rent.js';
import type { RngProvider } from './rng.js';
import { proposeTrade, respondTrade } from './trade.js';

export function createInitialGameState(
  players: readonly Player[],
  settings: RoomSettings,
  rng: RngProvider,
  now = 0,
): EngineState {
  const initializedPlayers: Player[] = players.map((p) => ({
    ...p,
    cash: settings.startingCash,
    position: 0,
    inJail: false,
    jailTurns: 0,
    getOutOfJailChance: false,
    getOutOfJailChest: false,
    bankrupt: false,
    timeBankRemainingMs: settings.timeBankSeconds * 1000,
    consecutiveTimeouts: 0,
  }));

  const orderedIds = [...initializedPlayers]
    .sort((a, b) => a.seatIndex - b.seatIndex)
    .map((p) => p.id);
  const turnOrder = settings.randomizeTurnOrder ? rng.shuffle(orderedIds) : orderedIds;
  const chanceDeck = rng.shuffle(CHANCE_CARDS.map((c) => c.id));
  const communityChestDeck = rng.shuffle(COMMUNITY_CHEST_CARDS.map((c) => c.id));

  const properties: Record<SpaceIndex, PropertyState> = {};
  for (const idx of PURCHASABLE_SPACE_INDICES) {
    properties[idx] = {
      spaceIndex: idx,
      ownerId: null,
      houses: 0,
      mortgaged: false,
    };
  }

  const game: GameState = {
    turnNumber: 1,
    currentPlayerId: turnOrder[0] ?? '',
    turnOrder,
    phase: 'PRE_ROLL',
    consecutiveDoubles: 0,
    lastRoll: null,
    lastDrawnCard: null,
    turnDeadlineAt: settings.turnTimerSeconds > 0 ? now + settings.turnTimerSeconds * 1000 : null,
    giftedTimeThisTurnBy: [],
    properties,
    bankHouses: 32,
    bankHotels: 12,
    freeParkingPot: 0,
    chanceDeck,
    communityChestDeck,
    auction: null,
    activeTrades: [],
    debt: null,
    winnerId: null,
    paused: false,
    pausedAt: null,
    pausedBy: null,
    log: [
      {
        id: `log_0_${now}`,
        timestamp: now,
        type: 'SYSTEM',
        message: 'Game started',
      },
    ],
  };

  return { game, players: initializedPlayers };
}

function sendPlayerToJail(
  game: GameState,
  player: Player,
  reason: 'SPACE' | 'CARD' | 'THREE_DOUBLES',
  now: number,
  events: EngineEvent[],
): void {
  player.position = 10;
  player.inJail = true;
  player.jailTurns = 0;
  game.consecutiveDoubles = 0;
  game.phase = 'TURN_END_READY';

  appendLog(game, {
    timestamp: now,
    type: 'JAIL',
    actorId: player.id,
    message: `${player.name} was sent to Jail`,
  });

  events.push({ type: 'JAIL_ENTERED', playerId: player.id, reason });
}

function chargePlayer(
  game: GameState,
  player: Player,
  creditor: Player | 'BANK',
  amount: number,
  reason: string,
  resumePhase: TurnPhase,
  settings: RoomSettings,
  events: EngineEvent[],
): boolean {
  if (amount <= 0) return true;

  if (player.cash >= amount) {
    player.cash -= amount;
    if (creditor === 'BANK') {
      if (settings.freeParkingPot) {
        game.freeParkingPot += amount;
      }
    } else {
      creditor.cash += amount;
    }
    return true;
  }

  game.debt = {
    debtorId: player.id,
    creditorId: creditor === 'BANK' ? 'BANK' : creditor.id,
    amountOwed: amount,
    reason,
    resumePhase,
  };
  game.phase = 'DEBT_RESOLUTION';
  events.push({
    type: 'DEBT_CREATED',
    debtorId: player.id,
    creditorId: creditor === 'BANK' ? 'BANK' : creditor.id,
    amountOwed: amount,
    reason,
  });
  return false;
}

function awardGoSalary(
  game: GameState,
  player: Player,
  exactGoLanding: boolean,
  settings: RoomSettings,
  now: number,
  events: EngineEvent[],
): void {
  const amount = exactGoLanding && settings.doubleGoOnExactLanding ? 400 : 200;
  player.cash += amount;
  appendLog(game, {
    timestamp: now,
    type: 'SYSTEM',
    actorId: player.id,
    message: `${player.name} collected $${amount} for ${exactGoLanding ? 'landing on' : 'passing'} GO`,
  });
  events.push({ type: 'PASSED_GO', playerId: player.id, amount });
}

function movePlayerForwardTo(
  game: GameState,
  player: Player,
  targetIndex: SpaceIndex,
  collectGoIfPassed: boolean,
  settings: RoomSettings,
  now: number,
  events: EngineEvent[],
): void {
  const prevPos = player.position;
  const passedGo =
    collectGoIfPassed && (targetIndex === 0 || targetIndex <= prevPos);
  player.position = targetIndex;
  if (passedGo) {
    awardGoSalary(game, player, targetIndex === 0, settings, now, events);
  }
}

function resolveSpace(
  game: GameState,
  players: readonly Player[],
  player: Player,
  spaceIndex: SpaceIndex,
  diceTotal: number,
  rng: RngProvider,
  settings: RoomSettings,
  now: number,
  events: EngineEvent[],
  chanceRentMultiplier?: number,
): void {
  const space = getSpace(spaceIndex);

  switch (space.type) {
    case 'CORNER_GO':
    case 'CORNER_JAIL': {
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CORNER_FREE_PARKING': {
      if (settings.freeParkingPot && game.freeParkingPot > 0) {
        const pot = game.freeParkingPot;
        player.cash += pot;
        game.freeParkingPot = 0;
        appendLog(game, {
          timestamp: now,
          type: 'SYSTEM',
          actorId: player.id,
          message: `${player.name} won $${pot} from Free Parking`,
        });
        events.push({ type: 'FREE_PARKING_AWARDED', playerId: player.id, amount: pot });
      }
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CORNER_GO_TO_JAIL': {
      sendPlayerToJail(game, player, 'SPACE', now, events);
      return;
    }
    case 'TAX': {
      if (space.index === 4 && settings.incomeTaxMode === 'choice_10_percent') {
        game.phase = 'AWAITING_INCOME_TAX_CHOICE';
        return;
      }
      const amount = space.index === 38 ? settings.luxuryTaxAmount : space.amount;
      const paid = chargePlayer(
        game,
        player,
        'BANK',
        amount,
        space.name,
        'TURN_END_READY',
        settings,
        events,
      );
      if (paid) {
        appendLog(game, {
          timestamp: now,
          type: 'SYSTEM',
          actorId: player.id,
          message: `${player.name} paid $${amount} for ${space.name}`,
        });
        events.push({ type: 'TAX_PAID', playerId: player.id, spaceIndex, amount });
        game.phase = 'TURN_END_READY';
      }
      return;
    }
    case 'PROPERTY':
    case 'RAILROAD':
    case 'UTILITY': {
      const prop = game.properties[spaceIndex];
      if (!prop || prop.ownerId === null) {
        game.phase = 'AWAITING_BUY_DECISION';
        return;
      }
      if (prop.ownerId === player.id || prop.mortgaged) {
        game.phase = 'TURN_END_READY';
        return;
      }
      const rent = calculateRent(game, players, spaceIndex, diceTotal, settings, {
        chanceMultiplier: chanceRentMultiplier,
      });
      if (rent <= 0) {
        game.phase = 'TURN_END_READY';
        return;
      }
      const owner = getPlayer(players, prop.ownerId);
      if (!owner || owner.bankrupt) {
        game.phase = 'TURN_END_READY';
        return;
      }
      const paid = chargePlayer(
        game,
        player,
        owner,
        rent,
        `Rent on ${space.name} ($${rent})`,
        'TURN_END_READY',
        settings,
        events,
      );
      if (paid) {
        appendLog(game, {
          timestamp: now,
          type: 'RENT',
          actorId: player.id,
          message: `${player.name} paid $${rent} rent to ${owner.name} for ${space.name}`,
        });
        events.push({
          type: 'RENT_PAID',
          fromPlayerId: player.id,
          toPlayerId: owner.id,
          spaceIndex,
          amount: rent,
        });
        game.phase = 'TURN_END_READY';
      }
      return;
    }
    case 'CHANCE':
    case 'COMMUNITY_CHEST': {
      drawAndApplyCard(
        game,
        players,
        player,
        space.type,
        diceTotal,
        rng,
        settings,
        now,
        events,
      );
      return;
    }
  }
}

function drawAndApplyCard(
  game: GameState,
  players: readonly Player[],
  player: Player,
  deckType: DeckType,
  diceTotal: number,
  rng: RngProvider,
  settings: RoomSettings,
  now: number,
  events: EngineEvent[],
): void {
  const deck = deckType === 'CHANCE' ? game.chanceDeck : game.communityChestDeck;
  const cardId = deck.shift();
  if (!cardId) {
    game.phase = 'TURN_END_READY';
    return;
  }
  const card = CARD_BY_ID[cardId];
  if (!card) {
    game.phase = 'TURN_END_READY';
    return;
  }

  if (card.effect.kind !== 'GET_OUT_OF_JAIL_FREE') {
    deck.push(cardId);
  }

  game.lastDrawnCard = card;
  appendLog(game, {
    timestamp: now,
    type: 'CARD',
    actorId: player.id,
    message: `${player.name} drew ${deckType === 'CHANCE' ? 'Chance' : 'Community Chest'}: ${card.text}`,
  });
  events.push({ type: 'CARD_DRAWN', playerId: player.id, card });

  const effect = card.effect;
  switch (effect.kind) {
    case 'GET_OUT_OF_JAIL_FREE': {
      if (deckType === 'CHANCE') {
        player.getOutOfJailChance = true;
      } else {
        player.getOutOfJailChest = true;
      }
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'GO_TO_JAIL': {
      sendPlayerToJail(game, player, 'CARD', now, events);
      return;
    }
    case 'BANK_DELTA': {
      if (effect.amount >= 0) {
        player.cash += effect.amount;
        game.phase = 'TURN_END_READY';
      } else {
        const paid = chargePlayer(
          game,
          player,
          'BANK',
          -effect.amount,
          card.text,
          'TURN_END_READY',
          settings,
          events,
        );
        if (paid) {
          game.phase = 'TURN_END_READY';
        }
      }
      return;
    }
    case 'EACH_PLAYER_DELTA': {
      const others = players.filter((p) => !p.bankrupt && p.id !== player.id);
      if (effect.amountPerPlayer > 0) {
        // Collect from each active player
        for (const other of others) {
          if (other.cash >= effect.amountPerPlayer) {
            other.cash -= effect.amountPerPlayer;
            player.cash += effect.amountPerPlayer;
          } else {
            // Other player enters debt resolution
            chargePlayer(
              game,
              other,
              player,
              effect.amountPerPlayer,
              card.text,
              'TURN_END_READY',
              settings,
              events,
            );
            return;
          }
        }
        game.phase = 'TURN_END_READY';
      } else {
        const perPlayer = -effect.amountPerPlayer;
        const total = perPlayer * others.length;
        if (player.cash >= total) {
          player.cash -= total;
          for (const other of others) {
            other.cash += perPlayer;
          }
          game.phase = 'TURN_END_READY';
        } else {
          chargePlayer(
            game,
            player,
            'BANK',
            total,
            card.text,
            'TURN_END_READY',
            settings,
            events,
          );
        }
      }
      return;
    }
    case 'REPAIRS': {
      const { houses, hotels } = computePlayerTotalsBuildings(game, player.id);
      const total = houses * effect.perHouse + hotels * effect.perHotel;
      if (total === 0) {
        game.phase = 'TURN_END_READY';
        return;
      }
      const paid = chargePlayer(
        game,
        player,
        'BANK',
        total,
        card.text,
        'TURN_END_READY',
        settings,
        events,
      );
      if (paid) {
        game.phase = 'TURN_END_READY';
      }
      return;
    }
    case 'MOVE_TO': {
      movePlayerForwardTo(
        game,
        player,
        effect.targetIndex,
        effect.collectGoIfPassed,
        settings,
        now,
        events,
      );
      resolveSpace(
        game,
        players,
        player,
        player.position,
        diceTotal,
        rng,
        settings,
        now,
        events,
      );
      return;
    }
    case 'MOVE_RELATIVE': {
      const nextPos = (player.position + effect.delta + 40) % 40;
      player.position = nextPos;
      resolveSpace(
        game,
        players,
        player,
        nextPos,
        diceTotal,
        rng,
        settings,
        now,
        events,
      );
      return;
    }
    case 'MOVE_NEAREST': {
      const candidates =
        effect.targetType === 'RAILROAD' ? RAILROAD_SPACES : UTILITY_SPACES;
      const target =
        candidates.find((idx) => idx > player.position) ?? candidates[0]!;
      movePlayerForwardTo(game, player, target, true, settings, now, events);

      const prop = game.properties[target];
      if (!prop || prop.ownerId === null) {
        game.phase = 'AWAITING_BUY_DECISION';
        return;
      }
      if (prop.ownerId === player.id || prop.mortgaged) {
        game.phase = 'TURN_END_READY';
        return;
      }
      if (effect.targetType === 'UTILITY') {
        game.phase = 'AWAITING_UTILITY_ROLL';
        return;
      }
      resolveSpace(
        game,
        players,
        player,
        target,
        diceTotal,
        rng,
        settings,
        now,
        events,
        effect.rentMultiplier ?? 2,
      );
      return;
    }
  }
}

export function applyGameAction(
  state: EngineState,
  playerId: PlayerId,
  action: GameAction,
  rng: RngProvider,
  settings: RoomSettings,
  now = 0,
): EngineResult {
  if (state.game.phase === 'GAME_OVER') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Game is already over' };
  }

  const next = cloneEngineState(state);
  const { game, players } = next;
  const events: EngineEvent[] = [];

  switch (action.type) {
    case 'game:roll_dice': {
      if (game.currentPlayerId !== playerId) {
        return { ok: false, code: 'NOT_YOUR_TURN', message: 'Not your turn' };
      }
      const player = getPlayer(players, playerId);
      if (!player || player.bankrupt) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Player is not active' };
      }

      if (game.phase === 'AWAITING_UTILITY_ROLL') {
        const d1 = rng.rollDie();
        const d2 = rng.rollDie();
        const total = d1 + d2;
        game.lastRoll = {
          d1,
          d2,
          isDoubles: d1 === d2,
          total,
          reason: 'UTILITY_CHANCE',
        };
        events.push({
          type: 'DICE_ROLLED',
          playerId,
          d1,
          d2,
          fromPos: player.position,
          toPos: player.position,
          passedGo: false,
          reason: 'UTILITY_CHANCE',
        });
        resolveSpace(
          game,
          players,
          player,
          player.position,
          total,
          rng,
          settings,
          now,
          events,
          10,
        );
        return { ok: true, game, players, events };
      }

      if (game.phase !== 'PRE_ROLL') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Cannot roll dice in current phase' };
      }

      const d1 = rng.rollDie();
      const d2 = rng.rollDie();
      const total = d1 + d2;
      const isDoubles = d1 === d2;

      if (player.inJail) {
        game.lastRoll = { d1, d2, isDoubles, total, reason: 'JAIL_ESCAPE' };
        if (isDoubles) {
          player.inJail = false;
          player.jailTurns = 0;
          const fromPos = player.position;
          const toPos = (fromPos + total) % 40;
          const passedGo = fromPos + total >= 40;
          player.position = toPos;
          if (passedGo) {
            awardGoSalary(game, player, toPos === 0, settings, now, events);
          }
          events.push({ type: 'JAIL_EXITED', playerId, method: 'DOUBLES' });
          events.push({
            type: 'DICE_ROLLED',
            playerId,
            d1,
            d2,
            fromPos,
            toPos,
            passedGo,
            reason: 'JAIL_ESCAPE',
          });
          resolveSpace(game, players, player, toPos, total, rng, settings, now, events);
          return { ok: true, game, players, events };
        }

        if (player.jailTurns < 2) {
          player.jailTurns += 1;
          game.phase = 'TURN_END_READY';
          events.push({
            type: 'DICE_ROLLED',
            playerId,
            d1,
            d2,
            fromPos: player.position,
            toPos: player.position,
            passedGo: false,
            reason: 'JAIL_ESCAPE',
          });
          return { ok: true, game, players, events };
        }

        // 3rd failed roll: forced pay $50
        player.inJail = false;
        player.jailTurns = 0;
        if (player.cash < 50) {
          events.push({
            type: 'DICE_ROLLED',
            playerId,
            d1,
            d2,
            fromPos: player.position,
            toPos: player.position,
            passedGo: false,
            reason: 'JAIL_ESCAPE',
          });
          chargePlayer(
            game,
            player,
            'BANK',
            50,
            'Forced Jail bail ($50)',
            'TURN_END_READY',
            settings,
            events,
          );
          return { ok: true, game, players, events };
        }

        player.cash -= 50;
        if (settings.freeParkingPot) {
          game.freeParkingPot += 50;
        }
        const fromPos = player.position;
        const toPos = (fromPos + total) % 40;
        const passedGo = fromPos + total >= 40;
        player.position = toPos;
        if (passedGo) {
          awardGoSalary(game, player, toPos === 0, settings, now, events);
        }
        events.push({ type: 'JAIL_EXITED', playerId, method: 'FORCED_PAY' });
        events.push({
          type: 'DICE_ROLLED',
          playerId,
          d1,
          d2,
          fromPos,
          toPos,
          passedGo,
          reason: 'JAIL_ESCAPE',
        });
        resolveSpace(game, players, player, toPos, total, rng, settings, now, events);
        return { ok: true, game, players, events };
      }

      // Normal movement roll
      game.lastRoll = { d1, d2, isDoubles, total, reason: 'MOVEMENT' };

      if (isDoubles && game.consecutiveDoubles === 2) {
        events.push({
          type: 'DICE_ROLLED',
          playerId,
          d1,
          d2,
          fromPos: player.position,
          toPos: 10,
          passedGo: false,
          reason: 'MOVEMENT',
        });
        sendPlayerToJail(game, player, 'THREE_DOUBLES', now, events);
        return { ok: true, game, players, events };
      }

      game.consecutiveDoubles = isDoubles ? game.consecutiveDoubles + 1 : 0;
      const fromPos = player.position;
      const toPos = (fromPos + total) % 40;
      const passedGo = fromPos + total >= 40;
      player.position = toPos;

      appendLog(game, {
        timestamp: now,
        type: 'ROLL',
        actorId: playerId,
        message: `${player.name} rolled ${d1} + ${d2} (${total})${isDoubles ? ' [Doubles]' : ''}`,
      });

      events.push({
        type: 'DICE_ROLLED',
        playerId,
        d1,
        d2,
        fromPos,
        toPos,
        passedGo,
        reason: 'MOVEMENT',
      });

      if (passedGo) {
        awardGoSalary(game, player, toPos === 0, settings, now, events);
      }

      resolveSpace(game, players, player, toPos, total, rng, settings, now, events);
      return { ok: true, game, players, events };
    }

    case 'game:choose_income_tax': {
      if (game.phase !== 'AWAITING_INCOME_TAX_CHOICE') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Not awaiting income tax choice' };
      }
      if (game.currentPlayerId !== playerId) {
        return { ok: false, code: 'NOT_YOUR_TURN', message: 'Not your turn' };
      }
      const player = getPlayer(players, playerId)!;
      const amount =
        action.choice === 'FLAT_200'
          ? 200
          : Math.floor(computePlayerNetWorth(game, player) * 0.1);
      const paid = chargePlayer(
        game,
        player,
        'BANK',
        amount,
        'Income Tax',
        'TURN_END_READY',
        settings,
        events,
      );
      if (paid) {
        events.push({ type: 'TAX_PAID', playerId, spaceIndex: 4, amount });
        game.phase = 'TURN_END_READY';
      }
      return { ok: true, game, players, events };
    }

    case 'game:buy_property': {
      if (game.phase !== 'AWAITING_BUY_DECISION') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Not awaiting buy decision' };
      }
      if (game.currentPlayerId !== playerId) {
        return { ok: false, code: 'NOT_YOUR_TURN', message: 'Not your turn' };
      }
      const player = getPlayer(players, playerId)!;
      const space = getSpace(player.position);
      if (space.type !== 'PROPERTY' && space.type !== 'RAILROAD' && space.type !== 'UTILITY') {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Current space is not purchasable' };
      }
      const prop = game.properties[space.index];
      if (!prop || prop.ownerId !== null) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Property is already owned' };
      }
      if (player.cash < space.price) {
        return { ok: false, code: 'INSUFFICIENT_FUNDS', message: 'Not enough cash to buy property' };
      }
      player.cash -= space.price;
      prop.ownerId = playerId;
      game.phase = 'TURN_END_READY';

      appendLog(game, {
        timestamp: now,
        type: 'BUY',
        actorId: playerId,
        message: `${player.name} bought ${space.name} for $${space.price}`,
      });
      events.push({
        type: 'PROPERTY_BOUGHT',
        playerId,
        spaceIndex: space.index,
        price: space.price,
      });
      return { ok: true, game, players, events };
    }

    case 'game:decline_property': {
      if (game.phase !== 'AWAITING_BUY_DECISION') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Not awaiting buy decision' };
      }
      if (game.currentPlayerId !== playerId) {
        return { ok: false, code: 'NOT_YOUR_TURN', message: 'Not your turn' };
      }
      const player = getPlayer(players, playerId)!;
      if (settings.auctionsEnabled) {
        events.push(...startAuction(game, players, player.position, settings, now));
      } else {
        game.phase = 'TURN_END_READY';
      }
      return { ok: true, game, players, events };
    }

    case 'auction:bid': {
      const res = placeAuctionBid(game, players, playerId, action.amount, settings, now);
      if (!res.ok) return res;
      return { ok: true, game, players, events: res.events };
    }

    case 'auction:pass': {
      const res = passAuction(game, players, playerId, now);
      if (!res.ok) return res;
      return { ok: true, game, players, events: res.events };
    }

    case 'auction:timeout': {
      const res = timeoutAuction(game, players, now);
      if (!res.ok) return res;
      return { ok: true, game, players, events: res.events };
    }

    case 'build:house': {
      const res = buildHouse(game, players, playerId, action.spaceIndex, settings, now);
      if (!res.ok) return res;
      return { ok: true, game, players, events: res.events };
    }

    case 'build:sell_house': {
      const res = sellHouse(game, players, playerId, action.spaceIndex, settings, now);
      if (!res.ok) return res;
      return { ok: true, game, players, events: res.events };
    }

    case 'property:mortgage': {
      const res = mortgageProperty(game, players, playerId, action.spaceIndex, now);
      if (!res.ok) return res;
      return { ok: true, game, players, events: res.events };
    }

    case 'property:unmortgage': {
      const res = unmortgageProperty(game, players, playerId, action.spaceIndex, now);
      if (!res.ok) return res;
      return { ok: true, game, players, events: res.events };
    }

    case 'jail:pay_fine': {
      if (game.phase !== 'PRE_ROLL') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Can only pay jail fine in PRE_ROLL' };
      }
      if (game.currentPlayerId !== playerId) {
        return { ok: false, code: 'NOT_YOUR_TURN', message: 'Not your turn' };
      }
      const player = getPlayer(players, playerId)!;
      if (!player.inJail) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Player is not in Jail' };
      }
      if (player.cash < 50) {
        return { ok: false, code: 'INSUFFICIENT_FUNDS', message: 'Need $50 to pay bail' };
      }
      player.cash -= 50;
      if (settings.freeParkingPot) {
        game.freeParkingPot += 50;
      }
      player.inJail = false;
      player.jailTurns = 0;
      events.push({ type: 'JAIL_EXITED', playerId, method: 'PAY_FINE' });
      return { ok: true, game, players, events };
    }

    case 'jail:use_card': {
      if (game.phase !== 'PRE_ROLL') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Can only use Jail card in PRE_ROLL' };
      }
      if (game.currentPlayerId !== playerId) {
        return { ok: false, code: 'NOT_YOUR_TURN', message: 'Not your turn' };
      }
      const player = getPlayer(players, playerId)!;
      if (!player.inJail) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Player is not in Jail' };
      }
      if (action.deck === 'CHANCE') {
        if (!player.getOutOfJailChance) {
          return { ok: false, code: 'RULE_VIOLATION', message: 'No Chance Get Out of Jail Free card' };
        }
        player.getOutOfJailChance = false;
        game.chanceDeck.push('ch_08');
      } else {
        if (!player.getOutOfJailChest) {
          return { ok: false, code: 'RULE_VIOLATION', message: 'No Community Chest Get Out of Jail Free card' };
        }
        player.getOutOfJailChest = false;
        game.communityChestDeck.push('cc_05');
      }
      player.inJail = false;
      player.jailTurns = 0;
      events.push({ type: 'JAIL_EXITED', playerId, method: 'CARD' });
      return { ok: true, game, players, events };
    }

    case 'trade:propose': {
      const tradeId = action.tradeId ?? `trade_${game.turnNumber}_${game.activeTrades.length}_${now}`;
      const res = proposeTrade(
        game,
        players,
        playerId,
        action.toPlayerId,
        action.offer,
        action.request,
        tradeId,
        now,
      );
      if (!res.ok) return res;
      return { ok: true, game, players, events: res.events };
    }

    case 'trade:respond': {
      const res = respondTrade(
        game,
        players,
        playerId,
        action.tradeId,
        action.decision,
        now,
        action.counterOffer,
      );
      if (!res.ok) return res;
      return { ok: true, game, players, events: res.events };
    }

    case 'debt:pay': {
      if (game.phase !== 'DEBT_RESOLUTION' || !game.debt) {
        return { ok: false, code: 'INVALID_PHASE', message: 'No active debt to pay' };
      }
      if (game.debt.debtorId !== playerId) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Only the debtor can pay this debt' };
      }
      const debtor = getPlayer(players, playerId)!;
      if (debtor.cash < game.debt.amountOwed) {
        return { ok: false, code: 'INSUFFICIENT_FUNDS', message: 'Insufficient cash to settle debt' };
      }
      const debt = game.debt;
      debtor.cash -= debt.amountOwed;
      if (debt.creditorId === 'BANK') {
        if (settings.freeParkingPot) {
          game.freeParkingPot += debt.amountOwed;
        }
      } else {
        const creditor = getPlayer(players, debt.creditorId);
        if (creditor && !creditor.bankrupt) {
          creditor.cash += debt.amountOwed;
        }
      }
      game.debt = null;
      game.phase = debt.resumePhase;
      events.push({
        type: 'DEBT_PAID',
        debtorId: playerId,
        creditorId: debt.creditorId,
        amount: debt.amountOwed,
      });
      return { ok: true, game, players, events };
    }

    case 'debt:declare_bankruptcy': {
      const res = declareBankruptcy(game, players, playerId, settings, now);
      if (!res.ok) return res;
      return { ok: true, game, players, events: res.events };
    }

    case 'turn:end': {
      if (game.phase !== 'TURN_END_READY') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Cannot end turn in current phase' };
      }
      if (game.currentPlayerId !== playerId) {
        return { ok: false, code: 'NOT_YOUR_TURN', message: 'Not your turn' };
      }

      const currentPlayer = getPlayer(players, playerId)!;
      const rolledDoublesToKeepTurn =
        game.lastRoll?.isDoubles === true &&
        game.lastRoll.reason === 'MOVEMENT' &&
        !currentPlayer.inJail &&
        game.consecutiveDoubles > 0;

      if (rolledDoublesToKeepTurn) {
        game.phase = 'PRE_ROLL';
        game.turnDeadlineAt =
          settings.turnTimerSeconds > 0 ? now + settings.turnTimerSeconds * 1000 : null;
        return { ok: true, game, players, events };
      }

      const nextPlayerId = getNextActivePlayerId(players, game.turnOrder, playerId);
      game.currentPlayerId = nextPlayerId;
      game.turnNumber += 1;
      game.consecutiveDoubles = 0;
      game.lastRoll = null;
      game.lastDrawnCard = null;
      game.giftedTimeThisTurnBy = [];
      game.phase = 'PRE_ROLL';
      game.turnDeadlineAt =
        settings.turnTimerSeconds > 0 ? now + settings.turnTimerSeconds * 1000 : null;

      events.push({
        type: 'TURN_ENDED',
        previousPlayerId: playerId,
        nextPlayerId,
        turnNumber: game.turnNumber,
      });
      return { ok: true, game, players, events };
    }
  }
}
