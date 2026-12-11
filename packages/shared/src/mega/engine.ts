import { CARD_BY_ID, CHANCE_CARDS, COMMUNITY_CHEST_CARDS } from '../data/index.js';
import { rollMegaDieFromRng, type MegaDieFace, type RngProvider } from '../engine/rng.js';
import type { DeckType, ErrorCode, PlayerId, SpaceIndex } from '../types/index.js';
import type { Player, RoomSettings } from '../types/game.js';
import {
  MEGA_BOARD_SPACES,
  MEGA_DISTRICTS,
  MEGA_INNER_HUB_INDICES,
  MEGA_PURCHASABLE_INDICES,
  MEGA_TRANSIT_HUB_INDICES,
  MEGA_UTILITY_INDICES,
  getAlignedBridgeTarget,
  getMegaSpace,
  getRingForIndex,
} from './board.js';
import { MEGA_ACTION_CARDS, MEGA_ACTION_CARD_BY_ID, MEGA_MARKET_EVENTS } from './cards.js';
import { MEGA_COLOR_GROUPS } from './schemas.js';
import { proposeMegaTrade, respondMegaTrade, type MegaTradeAdapter } from './tradeHelper.js';
import type {
  MegaAction,
  MegaActionCardId,
  MegaActionCardInstance,
  MegaColorGroup,
  MegaDistrictStockState,
  MegaEngineEvent,
  MegaEngineResult,
  MegaEngineState,
  MegaGameState,
  MegaLastRoll,
  MegaPlayerState,
  MegaPropertyState,
  MegaTurnPhase,
  MegaWinCondition,
} from './types.js';

export interface MegaInitOptions {
  winCondition?: MegaWinCondition;
  teamsEnabled?: boolean;
  playerTeams?: Record<PlayerId, string | null>;
}

const MEGA_JAIL_INDEX = 16;
const MEGA_VAULT_INDEX = 32;
const MEGA_JAIL_BAIL = 250;

function appendMegaLog(
  game: MegaGameState,
  now: number,
  type: MegaGameState['log'][number]['type'],
  message: string,
  actorId?: PlayerId,
): void {
  game.log.push({
    id: `mega_log_${game.log.length}_${now}`,
    timestamp: now,
    type,
    actorId,
    message,
  });
}

function cloneMegaState(state: MegaEngineState): MegaEngineState {
  return {
    game: {
      ...state.game,
      turnOrder: [...state.game.turnOrder],
      properties: Object.fromEntries(
        Object.entries(state.game.properties).map(([k, v]) => [Number(k), { ...v }]),
      ),
      stocks: Object.fromEntries(
        Object.entries(state.game.stocks).map(([k, v]) => [
          k,
          { ...v, sharesOwnedByPlayer: { ...v.sharesOwnedByPlayer } },
        ]),
      ) as Record<MegaColorGroup, MegaDistrictStockState>,
      chanceDeck: [...state.game.chanceDeck],
      communityChestDeck: [...state.game.communityChestDeck],
      actionDeck: [...state.game.actionDeck],
      auction: state.game.auction
        ? {
            ...state.game.auction,
            activeBidderIds: [...state.game.auction.activeBidderIds],
            passedPlayerIds: [...state.game.auction.passedPlayerIds],
          }
        : null,
      activeTrades: state.game.activeTrades.map((t) => ({
        ...t,
        offer: { ...t.offer, propertyIndices: [...t.offer.propertyIndices] },
        request: { ...t.request, propertyIndices: [...t.request.propertyIndices] },
      })),
      debt: state.game.debt ? { ...state.game.debt } : null,
      log: [...state.game.log],
    },
    players: state.players.map((p) => ({
      ...p,
      actionHand: p.actionHand.map((c) => ({ ...c })),
    })),
  };
}

function getMegaPlayer(players: readonly MegaPlayerState[], id: PlayerId): MegaPlayerState | undefined {
  return players.find((p) => p.id === id);
}

function getActiveMegaPlayers(players: readonly MegaPlayerState[], turnOrder: readonly PlayerId[]): MegaPlayerState[] {
  return turnOrder
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is MegaPlayerState => p !== undefined && !p.bankrupt);
}

function areTeammates(game: MegaGameState, a: MegaPlayerState, b: MegaPlayerState): boolean {
  return game.teamsEnabled && a.teamId !== null && a.teamId === b.teamId;
}

function hasDistrictMonopoly(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  player: MegaPlayerState,
  colorGroup: MegaColorGroup,
): boolean {
  const indices = MEGA_DISTRICTS[colorGroup];
  return indices.every((idx) => {
    const ownerId = game.properties[idx]?.ownerId;
    if (!ownerId) return false;
    if (ownerId === player.id) return true;
    const owner = getMegaPlayer(players, ownerId);
    return owner ? areTeammates(game, player, owner) : false;
  });
}

function districtHasMortgaged(game: MegaGameState, colorGroup: MegaColorGroup): boolean {
  return MEGA_DISTRICTS[colorGroup].some((idx) => game.properties[idx]?.mortgaged === true);
}

function districtHasBuildings(game: MegaGameState, colorGroup: MegaColorGroup): boolean {
  return MEGA_DISTRICTS[colorGroup].some((idx) => (game.properties[idx]?.houses ?? 0) > 0);
}

export function computeMegaPlayerNetWorth(game: MegaGameState, player: MegaPlayerState): number {
  if (player.bankrupt) return 0;
  let total = player.cash;
  for (const prop of Object.values(game.properties)) {
    if (prop.ownerId !== player.id) continue;
    const space = getMegaSpace(prop.spaceIndex);
    if (space.type === 'CITY') {
      total += space.price + prop.houses * space.houseCost;
    } else if (space.type === 'TRANSIT_HUB') {
      total += space.price + (prop.hasDepot ? 500 : 0);
    } else if (space.type === 'UTILITY') {
      total += space.price;
    }
  }
  for (const stock of Object.values(game.stocks)) {
    const shares = stock.sharesOwnedByPlayer[player.id] ?? 0;
    total += shares * stock.sharePrice;
  }
  return total;
}

function checkMegaWinConditions(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  events: MegaEngineEvent[],
): boolean {
  const active = getActiveMegaPlayers(players, game.turnOrder);
  if (active.length <= 1) {
    const winner = active[0];
    game.winnerId = winner?.id ?? null;
    game.winningTeamId = winner?.teamId ?? null;
    game.phase = 'GAME_OVER';
    if (winner) {
      events.push({ type: 'GAME_OVER', winnerId: winner.id, winningTeamId: winner.teamId });
    }
    return true;
  }

  // Team win check if teamsEnabled
  if (game.teamsEnabled) {
    const activeTeams = new Set(active.map((p) => p.teamId).filter((t): t is string => t !== null));
    const soloActive = active.filter((p) => p.teamId === null);
    if (activeTeams.size === 1 && soloActive.length === 0) {
      const winTeam = [...activeTeams][0]!;
      const topPlayer = [...active].sort(
        (a, b) => computeMegaPlayerNetWorth(game, b) - computeMegaPlayerNetWorth(game, a),
      )[0]!;
      game.winnerId = topPlayer.id;
      game.winningTeamId = winTeam;
      game.phase = 'GAME_OVER';
      events.push({ type: 'GAME_OVER', winnerId: topPlayer.id, winningTeamId: winTeam });
      return true;
    }
  }

  if (game.winCondition.type === 'WEALTH_TARGET') {
    const target = game.winCondition.targetNetWorth;
    const winner = active.find((p) => computeMegaPlayerNetWorth(game, p) >= target);
    if (winner) {
      game.winnerId = winner.id;
      game.winningTeamId = winner.teamId;
      game.phase = 'GAME_OVER';
      events.push({ type: 'GAME_OVER', winnerId: winner.id, winningTeamId: winner.teamId });
      return true;
    }
  }

  if (game.winCondition.type === 'TURN_CAP' && game.roundNumber > game.winCondition.maxRounds) {
    const ranked = [...active].sort(
      (a, b) => computeMegaPlayerNetWorth(game, b) - computeMegaPlayerNetWorth(game, a),
    );
    const winner = ranked[0]!;
    game.winnerId = winner.id;
    game.winningTeamId = winner.teamId;
    game.phase = 'GAME_OVER';
    events.push({ type: 'GAME_OVER', winnerId: winner.id, winningTeamId: winner.teamId });
    return true;
  }

  return false;
}

export function createInitialMegaGameState(
  players: readonly Player[],
  settings: RoomSettings,
  rng: RngProvider,
  options: MegaInitOptions = {},
  now = 0,
): MegaEngineState {
  const startingCash = settings.startingCash === 1500 ? 10000 : settings.startingCash;
  const teamsEnabled = options.teamsEnabled ?? false;

  const megaPlayers: MegaPlayerState[] = players.map((p) => ({
    ...p,
    cash: startingCash,
    position: 0,
    inJail: false,
    jailTurns: 0,
    getOutOfJailChance: false,
    getOutOfJailChest: false,
    bankrupt: false,
    timeBankRemainingMs: settings.timeBankSeconds * 1000,
    consecutiveTimeouts: 0,
    teamId: teamsEnabled ? (options.playerTeams?.[p.id] ?? null) : null,
    busTickets: 0,
    actionHand: [],
    rentShieldActive: false,
    doubleRentActive: false,
    taxDodgeActive: false,
  }));

  const turnOrder = settings.randomizeTurnOrder
    ? rng.shuffle(megaPlayers.map((p) => p.id))
    : megaPlayers.map((p) => p.id);
  const chanceDeck = rng.shuffle(CHANCE_CARDS.map((c) => c.id));
  const communityChestDeck = rng.shuffle(COMMUNITY_CHEST_CARDS.map((c) => c.id));
  const actionDeckPool: MegaActionCardId[] = [];
  for (let i = 0; i < 4; i++) {
    for (const c of MEGA_ACTION_CARDS) {
      actionDeckPool.push(c.id);
    }
  }
  const actionDeck = rng.shuffle(actionDeckPool);

  const properties: Record<SpaceIndex, MegaPropertyState> = {};
  for (const idx of MEGA_PURCHASABLE_INDICES) {
    properties[idx] = {
      spaceIndex: idx,
      ownerId: null,
      houses: 0,
      mortgaged: false,
      hasDepot: false,
    };
  }

  const stocks = {} as Record<MegaColorGroup, MegaDistrictStockState>;
  for (const group of MEGA_COLOR_GROUPS) {
    const indices = MEGA_DISTRICTS[group];
    const avgPrice =
      indices.reduce((sum, idx) => {
        const s = getMegaSpace(idx);
        return sum + (s.type === 'CITY' ? s.price : 0);
      }, 0) / indices.length;
    stocks[group] = {
      colorGroup: group,
      sharePrice: Math.round(avgPrice * 0.6),
      totalShares: 5,
      sharesOwnedByPlayer: {},
    };
  }

  const game: MegaGameState = {
    mode: 'MEGA',
    turnNumber: 1,
    roundNumber: 1,
    currentPlayerId: turnOrder[0] ?? '',
    turnOrder,
    phase: 'PRE_ROLL',
    consecutiveDoubles: 0,
    lastRoll: null,
    lastDrawnCard: null,
    turnDeadlineAt: settings.turnTimerSeconds > 0 ? now + settings.turnTimerSeconds * 1000 : null,
    giftedTimeThisTurnBy: [],
    paused: false,
    pausedAt: null,
    pausedBy: null,
    activeMarketEvent: null,
    properties,
    stocks,
    bankHouses: 72,
    bankHotels: 28,
    bankSkyscrapers: 18,
    bankDepots: 5,
    megaVaultPot: 1000,
    chanceDeck,
    communityChestDeck,
    actionDeck,
    auction: null,
    activeTrades: [],
    debt: null,
    winCondition: options.winCondition ?? { type: 'LAST_STANDING' },
    teamsEnabled,
    winnerId: null,
    winningTeamId: null,
    log: [
      {
        id: `mega_log_0_${now}`,
        timestamp: now,
        type: 'SYSTEM',
        message: 'Mega Monopoly game started',
      },
    ],
  };

  return { game, players: megaPlayers };
}

function chargeMegaPlayer(
  game: MegaGameState,
  player: MegaPlayerState,
  creditor: MegaPlayerState | 'BANK',
  amount: number,
  reason: string,
  settings: RoomSettings,
  events: MegaEngineEvent[],
): boolean {
  if (amount <= 0) return true;
  if (player.cash >= amount) {
    player.cash -= amount;
    if (creditor === 'BANK') {
      if (settings.freeParkingPot) {
        game.megaVaultPot += amount;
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
    resumePhase: 'TURN_END_READY',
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

export function calculateMegaRent(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  tenant: MegaPlayerState,
  spaceIndex: SpaceIndex,
  diceTotal: number,
  settings: RoomSettings,
): number {
  const prop = game.properties[spaceIndex];
  if (!prop || !prop.ownerId || prop.mortgaged) return 0;
  const owner = getMegaPlayer(players, prop.ownerId);
  if (!owner || owner.bankrupt) return 0;
  if (areTeammates(game, tenant, owner)) return 0;
  if (owner.inJail && !settings.collectRentInJail) return 0;

  const space = getMegaSpace(spaceIndex);
  let rent = 0;

  if (space.type === 'CITY') {
    if (prop.houses === 0) {
      const mono = hasDistrictMonopoly(game, players, owner, space.colorGroup);
      rent = mono && settings.doubleRentOnFullSet ? space.rents[0] * 2 : space.rents[0];
    } else {
      rent = space.rents[Math.min(6, prop.houses)] ?? space.rents[0];
    }
    // District stock majority discount: >= 3 shares -> 25% off
    const tenantShares = game.stocks[space.colorGroup].sharesOwnedByPlayer[tenant.id] ?? 0;
    if (tenantShares >= 3) {
      rent = Math.round(rent * 0.75);
    }
  } else if (space.type === 'TRANSIT_HUB') {
    const ownedHubs = MEGA_TRANSIT_HUB_INDICES.filter(
      (idx) => game.properties[idx]?.ownerId === owner.id,
    ).length;
    const base = space.rents[Math.min(5, Math.max(1, ownedHubs)) - 1] ?? 100;
    rent = prop.hasDepot ? base * 2 : base;
  } else if (space.type === 'UTILITY') {
    const ownedUtils = MEGA_UTILITY_INDICES.filter(
      (idx) => game.properties[idx]?.ownerId === owner.id,
    ).length;
    const mult = space.multipliers[Math.min(space.multipliers.length, Math.max(1, ownedUtils)) - 1] ?? 50;
    rent = mult * diceTotal;
  }

  if (game.activeMarketEvent?.event.id === 'RENT_BOOM') {
    rent = Math.round(rent * 1.25);
  }
  if (owner.doubleRentActive) {
    rent *= 2;
  }
  if (tenant.rentShieldActive) {
    rent = Math.floor(rent / 2);
  }
  return rent;
}

function moveMegaForward(
  game: MegaGameState,
  player: MegaPlayerState,
  steps: number,
  settings: RoomSettings,
  events: MegaEngineEvent[],
): void {
  const ring = getRingForIndex(player.position);
  if (ring === 'OUTER_HEPTAGON') {
    const raw = player.position + steps;
    const nextPos = ((raw % 56) + 56) % 56;
    const passedGo = raw >= 56;
    player.position = nextPos;
    if (passedGo) {
      const amount = nextPos === 0 && settings.doubleGoOnExactLanding ? 1000 : 500;
      player.cash += amount;
      events.push({ type: 'MEGA_LAP_BONUS', playerId: player.id, ring, amount });
    }
  } else {
    const rel = player.position - 56;
    const raw = rel + steps;
    const nextPos = 56 + (((raw % 25) + 25) % 25);
    const passedAlpha = raw >= 25;
    player.position = nextPos;
    if (passedAlpha) {
      const amount = game.activeMarketEvent?.event.id === 'PENTAGON_SURGE' ? 2000 : 1000;
      player.cash += amount;
      events.push({ type: 'MEGA_LAP_BONUS', playerId: player.id, ring, amount });
    }
  }
}

function drawActionCard(
  game: MegaGameState,
  player: MegaPlayerState,
  now: number,
  events: MegaEngineEvent[],
): void {
  if (player.actionHand.length >= 3) {
    game.phase = 'TURN_END_READY';
    return;
  }
  const cardId = game.actionDeck.shift();
  if (!cardId) {
    game.phase = 'TURN_END_READY';
    return;
  }
  game.actionDeck.push(cardId);
  const def = MEGA_ACTION_CARD_BY_ID[cardId];
  if (!def) {
    game.phase = 'TURN_END_READY';
    return;
  }
  const instance: MegaActionCardInstance = {
    instanceId: `ac_${game.turnNumber}_${now}_${player.actionHand.length}`,
    cardId: def.id,
    name: def.name,
    description: def.description,
  };
  player.actionHand.push(instance);
  events.push({ type: 'MEGA_ACTION_CARD_DRAWN', playerId: player.id, card: instance });
  game.phase = 'TURN_END_READY';
}

function resolveMegaSpace(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  player: MegaPlayerState,
  spaceIndex: SpaceIndex,
  diceTotal: number,
  rng: RngProvider,
  settings: RoomSettings,
  now: number,
  events: MegaEngineEvent[],
): void {
  const space = getMegaSpace(spaceIndex);

  switch (space.type) {
    case 'CORNER_GO':
    case 'CORNER_JAIL':
    case 'INNER_HUB': {
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CORNER_EXCHANGE': {
      player.cash += 200;
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CORNER_RESERVE': {
      player.cash += 300;
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CORNER_VAULT': {
      const pot = game.megaVaultPot;
      player.cash += pot;
      game.megaVaultPot = 1000;
      events.push({ type: 'MEGA_VAULT_WON', playerId: player.id, amount: pot });
      appendMegaLog(game, now, 'CARD', `${player.name} won ₹${pot} from the Mega Vault`, player.id);
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CORNER_GO_TO_JAIL': {
      player.position = MEGA_JAIL_INDEX;
      player.inJail = true;
      player.jailTurns = 0;
      game.consecutiveDoubles = 0;
      events.push({ type: 'JAIL_ENTERED', playerId: player.id, reason: 'SPACE' });
      appendMegaLog(game, now, 'JAIL', `${player.name} was sent to Mega Jail`, player.id);
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'TAX': {
      if (player.taxDodgeActive) {
        player.taxDodgeActive = false;
        events.push({ type: 'TAX_PAID', playerId: player.id, spaceIndex, amount: 0 });
        appendMegaLog(game, now, 'SYSTEM', `${player.name} dodged ${space.name}`, player.id);
        game.phase = 'TURN_END_READY';
        return;
      }
      const baseTax =
        space.index === 54
          ? Math.round(space.amount * (settings.luxuryTaxAmount / 100))
          : space.amount;
      const amount = game.activeMarketEvent?.event.id === 'TAX_HOLIDAY' ? 0 : baseTax;
      if (chargeMegaPlayer(game, player, 'BANK', amount, space.name, settings, events)) {
        events.push({ type: 'TAX_PAID', playerId: player.id, spaceIndex, amount });
        appendMegaLog(game, now, 'SYSTEM', `${player.name} paid ₹${amount} for ${space.name}`, player.id);
        game.phase = 'TURN_END_READY';
      }
      return;
    }
    case 'ACTION_CARD': {
      drawActionCard(game, player, now, events);
      return;
    }
    case 'CORNER_CHANCE': {
      player.cash += 200;
      // Fall through to Chance draw
    }
    // falls through
    case 'CHANCE':
    case 'COMMUNITY_CHEST': {
      const isChance = space.type === 'CHANCE' || space.type === 'CORNER_CHANCE';
      const deck = isChance ? game.chanceDeck : game.communityChestDeck;
      const cardId = deck.shift();
      if (!cardId) {
        game.phase = 'TURN_END_READY';
        return;
      }
      const rawCard = CARD_BY_ID[cardId];
      if (!rawCard) {
        game.phase = 'TURN_END_READY';
        return;
      }
      const card = { ...rawCard, text: rawCard.text.replace(/\$/g, '₹') };
      if (card.effect.kind !== 'GET_OUT_OF_JAIL_FREE') {
        deck.push(cardId);
      }
      game.lastDrawnCard = card;
      events.push({ type: 'CARD_DRAWN', playerId: player.id, card });
      appendMegaLog(
        game,
        now,
        'CARD',
        `${player.name} drew ${isChance ? 'Chance' : 'Community Chest'}: ${card.text}`,
        player.id,
      );
      if (card.effect.kind === 'GET_OUT_OF_JAIL_FREE') {
        if (isChance) player.getOutOfJailChance = true;
        else player.getOutOfJailChest = true;
      } else if (card.effect.kind === 'GO_TO_JAIL') {
        player.position = MEGA_JAIL_INDEX;
        player.inJail = true;
        player.jailTurns = 0;
        game.consecutiveDoubles = 0;
        events.push({ type: 'JAIL_ENTERED', playerId: player.id, reason: 'CARD' });
      } else if (card.effect.kind === 'BANK_DELTA') {
        if (card.effect.amount >= 0) {
          player.cash += card.effect.amount * 2;
        } else {
          chargeMegaPlayer(game, player, 'BANK', -card.effect.amount * 2, card.text, settings, events);
          if (game.phase === 'DEBT_RESOLUTION') return;
        }
      } else if (card.effect.kind === 'EACH_PLAYER_DELTA') {
        const others = getActiveMegaPlayers(players, game.turnOrder).filter((p) => p.id !== player.id);
        const perPlayer = Math.abs(card.effect.amountPerPlayer) * 2;
        if (card.effect.amountPerPlayer >= 0) {
          for (const other of others) {
            const paid = Math.min(other.cash, perPlayer);
            other.cash -= paid;
            player.cash += paid;
          }
        } else {
          const totalOwed = perPlayer * others.length;
          if (player.cash >= totalOwed) {
            player.cash -= totalOwed;
            for (const other of others) other.cash += perPlayer;
          } else {
            chargeMegaPlayer(game, player, 'BANK', totalOwed, card.text, settings, events);
            if (game.phase === 'DEBT_RESOLUTION') return;
          }
        }
      } else if (card.effect.kind === 'REPAIRS') {
        let totalRepairs = 0;
        for (const prop of Object.values(game.properties)) {
          if (prop.ownerId !== player.id) continue;
          if (prop.houses >= 5) totalRepairs += card.effect.perHotel * 2;
          else totalRepairs += prop.houses * card.effect.perHouse * 2;
        }
        if (totalRepairs > 0) {
          chargeMegaPlayer(game, player, 'BANK', totalRepairs, card.text, settings, events);
          if (game.phase === 'DEBT_RESOLUTION') return;
        }
      } else if (card.effect.kind === 'MOVE_TO') {
        const mappedTarget =
          card.effect.targetIndex === 0
            ? 0
            : Math.min(55, Math.round((card.effect.targetIndex / 40) * 56));
        if (card.effect.collectGoIfPassed && getRingForIndex(player.position) === 'OUTER_HEPTAGON' && mappedTarget <= player.position) {
          const goBonus = mappedTarget === 0 && settings.doubleGoOnExactLanding ? 1000 : 500;
          player.cash += goBonus;
          events.push({ type: 'MEGA_LAP_BONUS', playerId: player.id, ring: 'OUTER_HEPTAGON', amount: goBonus });
        }
        player.position = mappedTarget;
        resolveMegaSpace(game, players, player, mappedTarget, diceTotal, rng, settings, now, events);
        return;
      } else if (card.effect.kind === 'MOVE_RELATIVE') {
        const ring = getRingForIndex(player.position);
        if (ring === 'OUTER_HEPTAGON') {
          player.position = (((player.position + card.effect.delta) % 56) + 56) % 56;
        } else {
          const rel = player.position - 56;
          player.position = 56 + ((((rel + card.effect.delta) % 25) + 25) % 25);
        }
        resolveMegaSpace(game, players, player, player.position, diceTotal, rng, settings, now, events);
        return;
      } else if (card.effect.kind === 'MOVE_NEAREST') {
        const ring = getRingForIndex(player.position);
        const candidates =
          card.effect.targetType === 'RAILROAD'
            ? [...MEGA_TRANSIT_HUB_INDICES, ...MEGA_INNER_HUB_INDICES]
            : MEGA_UTILITY_INDICES;
        const sameRing = candidates.filter((idx) => getRingForIndex(idx) === ring);
        const pool = sameRing.length > 0 ? sameRing : candidates;
        const nextIdx =
          pool.find((idx) => idx > player.position) ?? pool[0] ?? player.position;
        if (nextIdx <= player.position && ring === 'OUTER_HEPTAGON' && getRingForIndex(nextIdx) === 'OUTER_HEPTAGON') {
          player.cash += 500;
          events.push({ type: 'MEGA_LAP_BONUS', playerId: player.id, ring: 'OUTER_HEPTAGON', amount: 500 });
        }
        player.position = nextIdx;
        resolveMegaSpace(game, players, player, nextIdx, diceTotal, rng, settings, now, events);
        return;
      }
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CITY':
    case 'TRANSIT_HUB':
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
      const owner = getMegaPlayer(players, prop.ownerId);
      if (!owner || owner.bankrupt || areTeammates(game, player, owner)) {
        game.phase = 'TURN_END_READY';
        return;
      }
      const rent = calculateMegaRent(game, players, player, spaceIndex, diceTotal, settings);
      if (owner.doubleRentActive) owner.doubleRentActive = false;
      if (player.rentShieldActive) player.rentShieldActive = false;

      if (rent > 0) {
        if (chargeMegaPlayer(game, player, owner, rent, `Rent on ${space.name}`, settings, events)) {
          events.push({
            type: 'RENT_PAID',
            fromPlayerId: player.id,
            toPlayerId: owner.id,
            spaceIndex,
            amount: rent,
          });
          appendMegaLog(game, now, 'RENT', `${player.name} paid ₹${rent} rent to ${owner.name} on ${space.name}`, player.id);
          game.phase = 'TURN_END_READY';
        }
      } else {
        game.phase = 'TURN_END_READY';
      }
      return;
    }
  }
}

function payBuildDividends(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  colorGroup: MegaColorGroup,
  buildCost: number,
  events: MegaEngineEvent[],
): void {
  const stock = game.stocks[colorGroup];
  const perShare = Math.round(buildCost * 0.1);
  if (perShare <= 0) return;
  for (const [pid, shares] of Object.entries(stock.sharesOwnedByPlayer)) {
    if (shares <= 0) continue;
    const holder = getMegaPlayer(players, pid);
    if (holder && !holder.bankrupt) {
      const payout = perShare * shares;
      holder.cash += payout;
      events.push({ type: 'MEGA_STOCK_DIVIDEND', playerId: pid, colorGroup, amount: payout });
    }
  }
}

function fail(code: ErrorCode, message: string): MegaEngineResult {
  return { ok: false, code, message };
}

export function applyMegaAction(
  state: MegaEngineState,
  playerId: PlayerId,
  action: MegaAction,
  rng: RngProvider,
  settings: RoomSettings,
  now = 0,
): MegaEngineResult {
  if (state.game.phase === 'GAME_OVER') {
    return fail('INVALID_PHASE', 'Game is already over');
  }

  const next = cloneMegaState(state);
  const { game, players } = next;
  const events: MegaEngineEvent[] = [];

  switch (action.type) {
    case 'game:roll_dice': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL') return fail('INVALID_PHASE', 'Cannot roll right now');
      const player = getMegaPlayer(players, playerId);
      if (!player || player.bankrupt) return fail('RULE_VIOLATION', 'Player not active');

      const d1 = rng.rollDie();
      const d2 = rng.rollDie();
      const megaDie = rollMegaDieFromRng(rng);
      const isDoubles = d1 === d2;
      const numericBonus =
        megaDie === '+1' ? 1 : megaDie === '+2' ? 2 : megaDie === '+3' ? 3 : 0;
      const isTriples = isDoubles && numericBonus > 0 && numericBonus === d1;
      const totalSteps = d1 + d2 + numericBonus;

      const roll: MegaLastRoll = {
        d1,
        d2,
        megaDie,
        isDoubles,
        isTriples,
        totalSteps,
      };
      game.lastRoll = roll;

      if (player.inJail) {
        if (isDoubles) {
          player.inJail = false;
          player.jailTurns = 0;
          const fromPos = player.position;
          moveMegaForward(game, player, d1 + d2, settings, events);
          events.push({ type: 'JAIL_EXITED', playerId, method: 'DOUBLES' });
          events.push({
            type: 'MEGA_DICE_ROLLED',
            playerId,
            roll,
            fromPos,
            toPos: player.position,
          });
          resolveMegaSpace(game, players, player, player.position, d1 + d2, rng, settings, now, events);
          checkMegaWinConditions(game, players, events);
          return { ok: true, game, players, events };
        }
        if (player.jailTurns < 2) {
          player.jailTurns += 1;
          game.phase = 'TURN_END_READY';
          events.push({
            type: 'MEGA_DICE_ROLLED',
            playerId,
            roll,
            fromPos: player.position,
            toPos: player.position,
          });
          return { ok: true, game, players, events };
        }
        // 3rd failed roll -> forced pay $250
        player.inJail = false;
        player.jailTurns = 0;
        if (!chargeMegaPlayer(game, player, 'BANK', MEGA_JAIL_BAIL, 'Forced Jail bail (₹250)', settings, events)) {
          events.push({
            type: 'MEGA_DICE_ROLLED',
            playerId,
            roll,
            fromPos: player.position,
            toPos: player.position,
          });
          return { ok: true, game, players, events };
        }
        const fromPos = player.position;
        moveMegaForward(game, player, d1 + d2, settings, events);
        events.push({ type: 'JAIL_EXITED', playerId, method: 'FORCED_PAY' });
        events.push({
          type: 'MEGA_DICE_ROLLED',
          playerId,
          roll,
          fromPos,
          toPos: player.position,
        });
        resolveMegaSpace(game, players, player, player.position, d1 + d2, rng, settings, now, events);
        checkMegaWinConditions(game, players, events);
        return { ok: true, game, players, events };
      }

      if (isDoubles && !isTriples && game.consecutiveDoubles === 2) {
        const fromPos = player.position;
        player.position = MEGA_JAIL_INDEX;
        player.inJail = true;
        player.jailTurns = 0;
        game.consecutiveDoubles = 0;
        game.phase = 'TURN_END_READY';
        events.push({ type: 'MEGA_DICE_ROLLED', playerId, roll, fromPos, toPos: MEGA_JAIL_INDEX });
        events.push({ type: 'JAIL_ENTERED', playerId, reason: 'THREE_DOUBLES' });
        return { ok: true, game, players, events };
      }

      game.consecutiveDoubles = isDoubles ? game.consecutiveDoubles + 1 : 0;

      if (isTriples) {
        game.phase = 'AWAITING_TRIPLES_TELEPORT';
        events.push({
          type: 'MEGA_DICE_ROLLED',
          playerId,
          roll,
          fromPos: player.position,
          toPos: player.position,
        });
        return { ok: true, game, players, events };
      }

      const fromPos = player.position;
      moveMegaForward(game, player, totalSteps, settings, events);

      if (megaDie === 'BUS_TICKET' && player.busTickets < 3) {
        player.busTickets += 1;
      }

      events.push({
        type: 'MEGA_DICE_ROLLED',
        playerId,
        roll,
        fromPos,
        toPos: player.position,
      });

      resolveMegaSpace(game, players, player, player.position, totalSteps, rng, settings, now, events);

      const postResolvePhase = game.phase as MegaTurnPhase;
      if (megaDie === 'RING_SWITCH' && postResolvePhase === 'TURN_END_READY' && !player.inJail) {
        game.phase = 'AWAITING_RING_BRIDGE_CHOICE';
      } else if (megaDie === 'MR_MONOPOLY' && postResolvePhase === 'TURN_END_READY' && !player.inJail) {
        // Bonus jump to next unowned city on current polygon (or next opponent city)
        const ring = getRingForIndex(player.position);
        const ringCities = MEGA_BOARD_SPACES.filter(
          (s) => s.ring === ring && s.type === 'CITY',
        ).map((s) => s.index);
        const ordered = [
          ...ringCities.filter((idx) => idx > player.position),
          ...ringCities.filter((idx) => idx <= player.position),
        ];
        const target =
          ordered.find((idx) => game.properties[idx]?.ownerId === null) ??
          ordered.find(
            (idx) =>
              game.properties[idx]?.ownerId !== null &&
              game.properties[idx]?.ownerId !== player.id,
          );
        if (target !== undefined) {
          player.position = target;
          resolveMegaSpace(game, players, player, target, totalSteps, rng, settings, now, events);
        }
      }

      checkMegaWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'mega:teleport_triples': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_TRIPLES_TELEPORT') {
        return fail('INVALID_PHASE', 'Not awaiting triples teleport');
      }
      if (action.targetSpaceIndex < 0 || action.targetSpaceIndex > 80) {
        return fail('RULE_VIOLATION', 'Invalid target space index');
      }
      const player = getMegaPlayer(players, playerId)!;
      player.position = action.targetSpaceIndex;
      events.push({
        type: 'MEGA_TRIPLES_TELEPORT',
        playerId,
        targetSpaceIndex: action.targetSpaceIndex,
      });
      resolveMegaSpace(
        game,
        players,
        player,
        action.targetSpaceIndex,
        game.lastRoll?.totalSteps ?? 6,
        rng,
        settings,
        now,
        events,
      );
      checkMegaWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'mega:choose_ring_bridge': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_RING_BRIDGE_CHOICE') {
        return fail('INVALID_PHASE', 'Not awaiting ring bridge choice');
      }
      const player = getMegaPlayer(players, playerId)!;
      if (action.cross) {
        const fromIndex = player.position;
        const toIndex = getAlignedBridgeTarget(fromIndex);
        player.position = toIndex;
        events.push({ type: 'MEGA_RING_CROSSED', playerId, fromIndex, toIndex });
        resolveMegaSpace(
          game,
          players,
          player,
          toIndex,
          game.lastRoll?.totalSteps ?? 7,
          rng,
          settings,
          now,
          events,
        );
      } else {
        game.phase = 'TURN_END_READY';
      }
      checkMegaWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'mega:use_bus_ticket': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL') {
        return fail('INVALID_PHASE', 'Bus Tickets can only be used in PRE_ROLL');
      }
      const player = getMegaPlayer(players, playerId)!;
      if (player.inJail) return fail('RULE_VIOLATION', 'Cannot use Bus Ticket while in Jail');
      if (player.busTickets <= 0) return fail('RULE_VIOLATION', 'No Bus Tickets remaining');

      if (action.targetHubIndex !== undefined) {
        const isHub =
          MEGA_TRANSIT_HUB_INDICES.includes(action.targetHubIndex) ||
          MEGA_INNER_HUB_INDICES.includes(action.targetHubIndex);
        if (!isHub) return fail('RULE_VIOLATION', 'Target must be a valid Transit Hub');
        player.busTickets -= 1;
        player.position = action.targetHubIndex;
        events.push({ type: 'MEGA_BUS_TICKET_USED', playerId, toPos: player.position });
        resolveMegaSpace(game, players, player, player.position, 6, rng, settings, now, events);
      } else if (action.targetSteps !== undefined) {
        if (action.targetSteps < 1 || action.targetSteps > 6) {
          return fail('RULE_VIOLATION', 'Bus Ticket steps must be 1..6');
        }
        player.busTickets -= 1;
        moveMegaForward(game, player, action.targetSteps, settings, events);
        events.push({ type: 'MEGA_BUS_TICKET_USED', playerId, toPos: player.position });
        resolveMegaSpace(
          game,
          players,
          player,
          player.position,
          action.targetSteps,
          rng,
          settings,
          now,
          events,
        );
      } else {
        return fail('INVALID_PAYLOAD', 'Must specify targetSteps or targetHubIndex');
      }

      checkMegaWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'game:buy_property': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_BUY_DECISION') {
        return fail('INVALID_PHASE', 'Not awaiting buy decision');
      }
      const player = getMegaPlayer(players, playerId)!;
      const space = getMegaSpace(player.position);
      if (space.type !== 'CITY' && space.type !== 'TRANSIT_HUB' && space.type !== 'UTILITY') {
        return fail('RULE_VIOLATION', 'Space is not purchasable');
      }
      const prop = game.properties[space.index];
      if (!prop || prop.ownerId !== null) return fail('RULE_VIOLATION', 'Already owned');
      if (player.cash < space.price) return fail('INSUFFICIENT_FUNDS', 'Insufficient cash');

      player.cash -= space.price;
      prop.ownerId = playerId;
      game.phase = 'TURN_END_READY';
      events.push({ type: 'PROPERTY_BOUGHT', playerId, spaceIndex: space.index, price: space.price });
      appendMegaLog(game, now, 'BUY', `${player.name} bought ${space.name} for ₹${space.price}`, playerId);
      checkMegaWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'game:decline_property': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_BUY_DECISION') {
        return fail('INVALID_PHASE', 'Not awaiting buy decision');
      }
      const player = getMegaPlayer(players, playerId)!;
      if (!settings.auctionsEnabled) {
        game.phase = 'TURN_END_READY';
        return { ok: true, game, players, events };
      }
      const activeIds = getActiveMegaPlayers(players, game.turnOrder).map((p) => p.id);
      game.auction = {
        spaceIndex: player.position,
        highestBid: 0,
        highestBidderId: null,
        activeBidderIds: activeIds,
        passedPlayerIds: [],
        endsAt: now + settings.auctionTimerSeconds * 1000,
      };
      game.phase = 'AUCTION';
      events.push({ type: 'AUCTION_STARTED', spaceIndex: player.position });
      return { ok: true, game, players, events };
    }

    case 'auction:bid': {
      if (game.phase !== 'AUCTION' || !game.auction) return fail('INVALID_PHASE', 'No active auction');
      if (!game.auction.activeBidderIds.includes(playerId)) {
        return fail('RULE_VIOLATION', 'Not an active bidder');
      }
      const player = getMegaPlayer(players, playerId)!;
      if (action.amount <= game.auction.highestBid) {
        return fail('RULE_VIOLATION', 'Bid must exceed highest bid');
      }
      if (action.amount > player.cash) {
        return fail('INSUFFICIENT_FUNDS', 'Bid exceeds cash');
      }
      game.auction.highestBid = action.amount;
      game.auction.highestBidderId = playerId;
      game.auction.endsAt = now + settings.auctionTimerSeconds * 1000;
      events.push({
        type: 'AUCTION_BID',
        playerId,
        amount: action.amount,
        spaceIndex: game.auction.spaceIndex,
      });
      if (game.auction.activeBidderIds.length === 1) {
        const winner = getMegaPlayer(players, playerId)!;
        winner.cash -= game.auction.highestBid;
        game.properties[game.auction.spaceIndex]!.ownerId = winner.id;
        events.push({
          type: 'AUCTION_ENDED',
          spaceIndex: game.auction.spaceIndex,
          winnerId: winner.id,
          amount: game.auction.highestBid,
        });
        game.auction = null;
        game.phase = 'TURN_END_READY';
      }
      return { ok: true, game, players, events };
    }

    case 'auction:pass': {
      if (game.phase !== 'AUCTION' || !game.auction) return fail('INVALID_PHASE', 'No active auction');
      if (!game.auction.activeBidderIds.includes(playerId)) {
        return fail('RULE_VIOLATION', 'Not an active bidder');
      }
      game.auction.activeBidderIds = game.auction.activeBidderIds.filter((id) => id !== playerId);
      game.auction.passedPlayerIds.push(playerId);
      events.push({ type: 'AUCTION_PASSED', playerId, spaceIndex: game.auction.spaceIndex });

      const onlyHighestLeft =
        game.auction.activeBidderIds.length === 1 &&
        game.auction.highestBidderId !== null &&
        game.auction.activeBidderIds[0] === game.auction.highestBidderId;

      if (game.auction.activeBidderIds.length === 0 || onlyHighestLeft) {
        if (game.auction.highestBidderId && game.auction.highestBid > 0) {
          const winner = getMegaPlayer(players, game.auction.highestBidderId)!;
          winner.cash -= game.auction.highestBid;
          game.properties[game.auction.spaceIndex]!.ownerId = winner.id;
        }
        events.push({
          type: 'AUCTION_ENDED',
          spaceIndex: game.auction.spaceIndex,
          winnerId: game.auction.highestBidderId,
          amount: game.auction.highestBid,
        });
        game.auction = null;
        game.phase = 'TURN_END_READY';
      }
      return { ok: true, game, players, events };
    }

    case 'auction:timeout': {
      if (game.phase !== 'AUCTION' || !game.auction) return fail('INVALID_PHASE', 'No active auction');
      if (game.auction.highestBidderId && game.auction.highestBid > 0) {
        const winner = getMegaPlayer(players, game.auction.highestBidderId)!;
        winner.cash -= game.auction.highestBid;
        game.properties[game.auction.spaceIndex]!.ownerId = winner.id;
      }
      events.push({
        type: 'AUCTION_ENDED',
        spaceIndex: game.auction.spaceIndex,
        winnerId: game.auction.highestBidderId,
        amount: game.auction.highestBid,
      });
      game.auction = null;
      game.phase = 'TURN_END_READY';
      return { ok: true, game, players, events };
    }

    case 'build:house': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
        return fail('INVALID_PHASE', 'Cannot build right now');
      }
      const player = getMegaPlayer(players, playerId)!;
      const space = getMegaSpace(action.spaceIndex);
      if (space.type !== 'CITY') return fail('RULE_VIOLATION', 'Can only build on cities');
      const prop = game.properties[action.spaceIndex];
      if (!prop || prop.ownerId !== playerId) return fail('RULE_VIOLATION', 'Not your property');
      if (!hasDistrictMonopoly(game, players, player, space.colorGroup)) {
        return fail('RULE_VIOLATION', 'Must control entire district to build');
      }
      if (districtHasMortgaged(game, space.colorGroup)) {
        return fail('RULE_VIOLATION', 'Cannot build while a city in the district is mortgaged');
      }
      if (prop.houses >= 5) return fail('RULE_VIOLATION', 'Use build_skyscraper for tier 6');

      if (settings.evenBuildRule) {
        const minH = Math.min(
          ...MEGA_DISTRICTS[space.colorGroup].map((idx) => game.properties[idx]?.houses ?? 0),
        );
        if (prop.houses !== minH) {
          return fail('RULE_VIOLATION', 'Even-build rule violation');
        }
      }

      const cost =
        game.activeMarketEvent?.event.id === 'HOUSING_BOOM'
          ? Math.round(space.houseCost * 0.75)
          : space.houseCost;
      if (player.cash < cost) return fail('INSUFFICIENT_FUNDS', 'Not enough cash');

      if (!settings.unlimitedBuildings) {
        if (prop.houses === 4) {
          if (game.bankHotels < 1) return fail('RULE_VIOLATION', 'No hotels remaining');
          game.bankHotels -= 1;
          game.bankHouses += 4;
        } else {
          if (game.bankHouses < 1) return fail('RULE_VIOLATION', 'No houses remaining');
          game.bankHouses -= 1;
        }
      }

      player.cash -= cost;
      prop.houses += 1;
      events.push({ type: 'HOUSE_BUILT', playerId, spaceIndex: space.index, houses: prop.houses, cost });
      payBuildDividends(game, players, space.colorGroup, cost, events);
      checkMegaWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'mega:build_skyscraper': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
        return fail('INVALID_PHASE', 'Cannot build skyscraper right now');
      }
      const player = getMegaPlayer(players, playerId)!;
      const space = getMegaSpace(action.spaceIndex);
      if (space.type !== 'CITY') return fail('RULE_VIOLATION', 'Skyscrapers only on cities');
      const prop = game.properties[action.spaceIndex];
      if (!prop || prop.ownerId !== playerId) return fail('RULE_VIOLATION', 'Not your property');
      if (!hasDistrictMonopoly(game, players, player, space.colorGroup)) {
        return fail('RULE_VIOLATION', 'Must control entire district');
      }
      if (prop.houses !== 5) return fail('RULE_VIOLATION', 'City must have a Hotel first');

      const allAtLeastHotel = MEGA_DISTRICTS[space.colorGroup].every(
        (idx) => (game.properties[idx]?.houses ?? 0) >= 5,
      );
      if (!allAtLeastHotel) {
        return fail('RULE_VIOLATION', 'All cities in district must have Hotels before building a Skyscraper');
      }

      const rawCost = Math.round(space.houseCost * 1.5);
      const cost =
        game.activeMarketEvent?.event.id === 'HOUSING_BOOM'
          ? Math.round(rawCost * 0.75)
          : rawCost;
      if (player.cash < cost) return fail('INSUFFICIENT_FUNDS', 'Not enough cash');
      if (!settings.unlimitedBuildings && game.bankSkyscrapers < 1) {
        return fail('RULE_VIOLATION', 'No skyscrapers remaining in Bank');
      }

      if (!settings.unlimitedBuildings) {
        game.bankSkyscrapers -= 1;
        game.bankHotels += 1;
      }
      player.cash -= cost;
      prop.houses = 6;
      events.push({ type: 'MEGA_SKYSCRAPER_BUILT', playerId, spaceIndex: space.index, cost });
      payBuildDividends(game, players, space.colorGroup, cost, events);
      checkMegaWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'mega:build_depot': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
        return fail('INVALID_PHASE', 'Cannot build depot right now');
      }
      const player = getMegaPlayer(players, playerId)!;
      const space = getMegaSpace(action.spaceIndex);
      if (space.type !== 'TRANSIT_HUB') return fail('RULE_VIOLATION', 'Depots only on Transit Hubs');
      const prop = game.properties[action.spaceIndex];
      if (!prop || prop.ownerId !== playerId) return fail('RULE_VIOLATION', 'Not your Transit Hub');
      if (prop.hasDepot) return fail('RULE_VIOLATION', 'Transit Hub already has a Depot');
      if (player.cash < 500) return fail('INSUFFICIENT_FUNDS', 'Need ₹500 to build a Depot');
      if (!settings.unlimitedBuildings && game.bankDepots < 1) {
        return fail('RULE_VIOLATION', 'No Transit Depots remaining');
      }

      if (!settings.unlimitedBuildings) game.bankDepots -= 1;
      player.cash -= 500;
      prop.hasDepot = true;
      events.push({ type: 'MEGA_DEPOT_BUILT', playerId, spaceIndex: space.index, cost: 500 });
      return { ok: true, game, players, events };
    }

    case 'mega:buy_stock': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
        return fail('INVALID_PHASE', 'Cannot buy stock right now');
      }
      const player = getMegaPlayer(players, playerId)!;
      const stock = game.stocks[action.colorGroup];
      const totalIssued = Object.values(stock.sharesOwnedByPlayer).reduce((a, b) => a + b, 0);
      if (totalIssued >= stock.totalShares) {
        return fail('RULE_VIOLATION', 'All 5 shares in this district are sold');
      }
      const discount = player.position === 8 ? 0.8 : 1; // 20% discount at Global Stock Exchange
      const price = Math.round(stock.sharePrice * discount);
      if (player.cash < price) return fail('INSUFFICIENT_FUNDS', 'Not enough cash for stock');

      player.cash -= price;
      stock.sharesOwnedByPlayer[playerId] = (stock.sharesOwnedByPlayer[playerId] ?? 0) + 1;
      events.push({ type: 'MEGA_STOCK_BOUGHT', playerId, colorGroup: action.colorGroup, price });
      return { ok: true, game, players, events };
    }

    case 'mega:play_action_card': {
      if (game.phase === 'AUCTION' || game.phase === 'GAME_OVER') {
        return fail('INVALID_PHASE', 'Cannot play action cards right now');
      }
      const player = getMegaPlayer(players, playerId);
      if (!player || player.bankrupt) return fail('RULE_VIOLATION', 'Player not active');
      const cardIdx = player.actionHand.findIndex((c) => c.instanceId === action.instanceId);
      if (cardIdx === -1) return fail('RULE_VIOLATION', 'Action card not in hand');
      const card = player.actionHand[cardIdx]!;

      if (card.cardId === 'RENT_SHIELD') {
        player.rentShieldActive = true;
      } else if (card.cardId === 'DOUBLE_RENT') {
        player.doubleRentActive = true;
      } else if (card.cardId === 'TAX_DODGE') {
        player.taxDodgeActive = true;
      } else if (card.cardId === 'EXPRESS_BRIDGE') {
        const fromIndex = player.position;
        const toIndex = getAlignedBridgeTarget(fromIndex);
        player.position = toIndex;
        events.push({ type: 'MEGA_RING_CROSSED', playerId, fromIndex, toIndex });
      } else if (card.cardId === 'SLY_DEAL') {
        if (action.targetSpaceIndex === undefined) {
          return fail('INVALID_PAYLOAD', 'SLY_DEAL requires targetSpaceIndex');
        }
        const targetSpace = getMegaSpace(action.targetSpaceIndex);
        const targetProp = game.properties[action.targetSpaceIndex];
        if (
          targetSpace.type !== 'CITY' ||
          !targetProp ||
          !targetProp.ownerId ||
          targetProp.ownerId === playerId ||
          targetProp.houses > 0
        ) {
          return fail('RULE_VIOLATION', 'Target must be an opponent unimproved city');
        }
        const targetOwner = getMegaPlayer(players, targetProp.ownerId)!;
        if (hasDistrictMonopoly(game, players, targetOwner, targetSpace.colorGroup)) {
          return fail('RULE_VIOLATION', 'SLY_DEAL cannot break an opponent monopoly');
        }
        targetProp.ownerId = playerId;
      } else if (card.cardId === 'FORCED_AUCTION') {
        if (action.targetSpaceIndex === undefined) {
          return fail('INVALID_PAYLOAD', 'FORCED_AUCTION requires targetSpaceIndex');
        }
        const targetSpace = getMegaSpace(action.targetSpaceIndex);
        const targetProp = game.properties[action.targetSpaceIndex];
        if (
          targetSpace.type !== 'CITY' ||
          !targetProp ||
          !targetProp.ownerId ||
          targetProp.ownerId === playerId ||
          targetProp.houses > 0
        ) {
          return fail('RULE_VIOLATION', 'Target must be an opponent unimproved city');
        }
        targetProp.ownerId = null;
        const activeIds = getActiveMegaPlayers(players, game.turnOrder).map((p) => p.id);
        game.auction = {
          spaceIndex: action.targetSpaceIndex,
          highestBid: 0,
          highestBidderId: null,
          activeBidderIds: activeIds,
          passedPlayerIds: [],
          endsAt: now + settings.auctionTimerSeconds * 1000,
        };
        game.phase = 'AUCTION';
        events.push({ type: 'AUCTION_STARTED', spaceIndex: action.targetSpaceIndex });
      }

      player.actionHand.splice(cardIdx, 1);
      events.push({ type: 'MEGA_ACTION_CARD_PLAYED', playerId, cardId: card.cardId });
      return { ok: true, game, players, events };
    }

    case 'build:sell_house': {
      const isTurnOwner =
        (game.phase === 'PRE_ROLL' || game.phase === 'TURN_END_READY') &&
        game.currentPlayerId === playerId;
      const isDebtor = game.phase === 'DEBT_RESOLUTION' && game.debt?.debtorId === playerId;
      if (!isTurnOwner && !isDebtor) return fail('INVALID_PHASE', 'Cannot sell buildings right now');
      const player = getMegaPlayer(players, playerId)!;
      const space = getMegaSpace(action.spaceIndex);
      if (space.type !== 'CITY') return fail('RULE_VIOLATION', 'Not a city');
      const prop = game.properties[action.spaceIndex];
      if (!prop || prop.ownerId !== playerId || prop.houses <= 0) {
        return fail('RULE_VIOLATION', 'No buildings to sell');
      }
      if (settings.evenBuildRule) {
        const maxH = Math.max(
          ...MEGA_DISTRICTS[space.colorGroup].map((idx) => game.properties[idx]?.houses ?? 0),
        );
        if (prop.houses !== maxH) {
          return fail('RULE_VIOLATION', 'Even-build rule violation: sell from tallest city first');
        }
      }
      if (prop.houses === 6) {
        if (!settings.unlimitedBuildings) {
          if (game.bankHotels < 1) return fail('RULE_VIOLATION', 'No hotels to downgrade skyscraper');
          game.bankHotels -= 1;
          game.bankSkyscrapers += 1;
        }
        const refund = Math.floor(Math.round(space.houseCost * 1.5) / 2);
        prop.houses = 5;
        player.cash += refund;
        events.push({ type: 'HOUSE_SOLD', playerId, spaceIndex: space.index, houses: 5, refund });
        return { ok: true, game, players, events };
      }
      if (!settings.unlimitedBuildings) {
        if (prop.houses === 5) {
          if (game.bankHouses < 4) return fail('RULE_VIOLATION', 'Bank lacks 4 houses for hotel downgrade');
          game.bankHouses -= 4;
          game.bankHotels += 1;
        } else {
          game.bankHouses += 1;
        }
      }
      const refund = Math.floor(space.houseCost / 2);
      prop.houses -= 1;
      player.cash += refund;
      events.push({ type: 'HOUSE_SOLD', playerId, spaceIndex: space.index, houses: prop.houses, refund });
      return { ok: true, game, players, events };
    }

    case 'property:mortgage': {
      const isTurnOwner =
        (game.phase === 'PRE_ROLL' || game.phase === 'TURN_END_READY') &&
        game.currentPlayerId === playerId;
      const isDebtor = game.phase === 'DEBT_RESOLUTION' && game.debt?.debtorId === playerId;
      if (!isTurnOwner && !isDebtor) return fail('INVALID_PHASE', 'Cannot mortgage right now');
      const player = getMegaPlayer(players, playerId)!;
      const space = getMegaSpace(action.spaceIndex);
      if (space.type !== 'CITY' && space.type !== 'TRANSIT_HUB' && space.type !== 'UTILITY') {
        return fail('RULE_VIOLATION', 'Not mortgageable');
      }
      const prop = game.properties[action.spaceIndex];
      if (!prop || prop.ownerId !== playerId || prop.mortgaged) {
        return fail('RULE_VIOLATION', 'Cannot mortgage property');
      }
      if (space.type === 'CITY' && districtHasBuildings(game, space.colorGroup)) {
        return fail('RULE_VIOLATION', 'Must sell all buildings in district first');
      }
      prop.mortgaged = true;
      player.cash += space.mortgageValue;
      events.push({ type: 'PROPERTY_MORTGAGED', playerId, spaceIndex: space.index, value: space.mortgageValue });
      return { ok: true, game, players, events };
    }

    case 'property:unmortgage': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
        return fail('INVALID_PHASE', 'Cannot unmortgage right now');
      }
      const player = getMegaPlayer(players, playerId)!;
      const space = getMegaSpace(action.spaceIndex);
      if (space.type !== 'CITY' && space.type !== 'TRANSIT_HUB' && space.type !== 'UTILITY') {
        return fail('RULE_VIOLATION', 'Not a property');
      }
      const prop = game.properties[action.spaceIndex];
      if (!prop || prop.ownerId !== playerId || !prop.mortgaged) {
        return fail('RULE_VIOLATION', 'Property is not mortgaged');
      }
      const cost = space.mortgageValue + Math.ceil(space.mortgageValue * 0.1);
      if (player.cash < cost) return fail('INSUFFICIENT_FUNDS', 'Insufficient cash');
      player.cash -= cost;
      prop.mortgaged = false;
      events.push({ type: 'PROPERTY_UNMORTGAGED', playerId, spaceIndex: space.index, cost });
      return { ok: true, game, players, events };
    }

    case 'jail:pay_fine': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL') return fail('INVALID_PHASE', 'Only in PRE_ROLL');
      const player = getMegaPlayer(players, playerId)!;
      if (!player.inJail) return fail('RULE_VIOLATION', 'Not in Jail');
      if (player.cash < MEGA_JAIL_BAIL) return fail('INSUFFICIENT_FUNDS', 'Need ₹250 for Mega Jail bail');
      player.cash -= MEGA_JAIL_BAIL;
      if (settings.freeParkingPot) {
        game.megaVaultPot += MEGA_JAIL_BAIL;
      }
      player.inJail = false;
      player.jailTurns = 0;
      events.push({ type: 'JAIL_EXITED', playerId, method: 'PAY_FINE' });
      appendMegaLog(game, now, 'JAIL', `${player.name} paid ₹${MEGA_JAIL_BAIL} Jail bail`, playerId);
      return { ok: true, game, players, events };
    }

    case 'jail:use_card': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL') return fail('INVALID_PHASE', 'Only in PRE_ROLL');
      const player = getMegaPlayer(players, playerId)!;
      if (!player.inJail) return fail('RULE_VIOLATION', 'Not in Jail');
      if (action.deck === 'CHANCE') {
        if (!player.getOutOfJailChance) return fail('RULE_VIOLATION', 'No Chance Jail card');
        player.getOutOfJailChance = false;
        game.chanceDeck.push('ch_08');
      } else {
        if (!player.getOutOfJailChest) return fail('RULE_VIOLATION', 'No Chest Jail card');
        player.getOutOfJailChest = false;
        game.communityChestDeck.push('cc_05');
      }
      player.inJail = false;
      player.jailTurns = 0;
      events.push({ type: 'JAIL_EXITED', playerId, method: 'CARD' });
      return { ok: true, game, players, events };
    }

    case 'debt:pay': {
      if (game.phase !== 'DEBT_RESOLUTION' || !game.debt) return fail('INVALID_PHASE', 'No active debt');
      if (game.debt.debtorId !== playerId) return fail('RULE_VIOLATION', 'Not the debtor');
      const debtor = getMegaPlayer(players, playerId)!;
      if (debtor.cash < game.debt.amountOwed) return fail('INSUFFICIENT_FUNDS', 'Insufficient cash');
      const debt = game.debt;
      debtor.cash -= debt.amountOwed;
      if (debt.creditorId === 'BANK') {
        if (settings.freeParkingPot) {
          game.megaVaultPot += debt.amountOwed;
        }
      } else {
        const cred = getMegaPlayer(players, debt.creditorId);
        if (cred && !cred.bankrupt) cred.cash += debt.amountOwed;
      }
      game.debt = null;
      game.phase = 'TURN_END_READY';
      events.push({ type: 'DEBT_PAID', debtorId: playerId, creditorId: debt.creditorId, amount: debt.amountOwed });
      return { ok: true, game, players, events };
    }

    case 'debt:declare_bankruptcy': {
      if (game.phase !== 'DEBT_RESOLUTION' || !game.debt) return fail('INVALID_PHASE', 'No active debt');
      if (game.debt.debtorId !== playerId) return fail('RULE_VIOLATION', 'Not the debtor');
      const debtor = getMegaPlayer(players, playerId)!;
      const debt = game.debt;

      // Determine recipient: creditor if player, or teammate if Bank debt in Teams mode
      let recipient: MegaPlayerState | undefined;
      if (debt.creditorId !== 'BANK') {
        recipient = getMegaPlayer(players, debt.creditorId);
      } else if (game.teamsEnabled && debtor.teamId) {
        recipient = players.find(
          (p) => !p.bankrupt && p.id !== debtor.id && p.teamId === debtor.teamId,
        );
      }

      for (const prop of Object.values(game.properties)) {
        if (prop.ownerId !== debtor.id) continue;
        if (recipient && !recipient.bankrupt) {
          prop.ownerId = recipient.id;
        } else {
          prop.ownerId = null;
          prop.houses = 0;
          prop.mortgaged = false;
          prop.hasDepot = false;
        }
      }

      if (recipient && !recipient.bankrupt) {
        recipient.cash += Math.max(0, debtor.cash);
      }

      debtor.bankrupt = true;
      debtor.cash = 0;
      game.debt = null;
      events.push({ type: 'PLAYER_BANKRUPT', playerId, creditorId: debt.creditorId });

      if (checkMegaWinConditions(game, players, events)) {
        return { ok: true, game, players, events };
      }

      if (debtor.id === game.currentPlayerId) {
        const active = getActiveMegaPlayers(players, game.turnOrder);
        const nextId = active[0]?.id ?? debtor.id;
        game.currentPlayerId = nextId;
        game.turnNumber += 1;
        game.consecutiveDoubles = 0;
        game.giftedTimeThisTurnBy = [];
        game.turnDeadlineAt =
          settings.turnTimerSeconds > 0 ? now + settings.turnTimerSeconds * 1000 : null;
        game.phase = 'PRE_ROLL';
      } else {
        game.phase = 'TURN_END_READY';
      }
      appendMegaLog(game, now, 'BANKRUPT', `${debtor.name} declared bankruptcy`, playerId);
      return { ok: true, game, players, events };
    }

    case 'trade:propose':
    case 'trade:respond': {
      const megaTradeAdapter: MegaTradeAdapter = {
        normalizeIndex: (idx) => idx,
        getSpaceName: (idx) => getMegaSpace(idx).name,
        getMortgageValue: (idx) => {
          const s = getMegaSpace(idx);
          return s.type === 'CITY' || s.type === 'TRANSIT_HUB' || s.type === 'UTILITY'
            ? s.mortgageValue
            : 0;
        },
        hasGroupBuildings: (idx) => {
          const s = getMegaSpace(idx);
          return s.type === 'CITY' && districtHasBuildings(game, s.colorGroup);
        },
      };
      if (action.type === 'trade:propose') {
        const tradeId = action.tradeId ?? `mtrade_${game.turnNumber}_${game.activeTrades.length}_${now}`;
        const res = proposeMegaTrade(
          game,
          players,
          playerId,
          action.toPlayerId,
          action.offer,
          action.request,
          tradeId,
          now,
          megaTradeAdapter,
        );
        if (!res.ok) return fail(res.code, res.message);
        events.push({
          type: 'TRADE_PROPOSED',
          tradeId: res.tradeId,
          fromPlayerId: playerId,
          toPlayerId: action.toPlayerId,
        });
        return { ok: true, game, players, events };
      } else {
        const res = respondMegaTrade(
          game,
          players,
          playerId,
          action.tradeId,
          action.decision,
          now,
          megaTradeAdapter,
          action.counterOffer,
        );
        if (!res.ok) return fail(res.code, res.message);
        events.push({
          type: 'TRADE_RESPONDED',
          tradeId: res.tradeId,
          decision: res.decision ?? action.decision,
        });
        return { ok: true, game, players, events };
      }
    }

    case 'turn:end': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'TURN_END_READY') return fail('INVALID_PHASE', 'Cannot end turn right now');

      const currentPlayer = getMegaPlayer(players, playerId)!;
      if (game.lastRoll?.isDoubles && !currentPlayer.inJail && game.consecutiveDoubles > 0) {
        game.phase = 'PRE_ROLL';
        game.turnDeadlineAt =
          settings.turnTimerSeconds > 0 ? now + settings.turnTimerSeconds * 1000 : null;
        return { ok: true, game, players, events };
      }

      const idx = game.turnOrder.indexOf(playerId);
      let nextPlayerId = playerId;
      let wrappedRound = false;
      for (let offset = 1; offset <= game.turnOrder.length; offset++) {
        const candidateIdx = (idx + offset) % game.turnOrder.length;
        if (candidateIdx <= idx && offset > 0) wrappedRound = true;
        const candId = game.turnOrder[candidateIdx]!;
        const cand = getMegaPlayer(players, candId);
        if (cand && !cand.bankrupt) {
          nextPlayerId = candId;
          break;
        }
      }

      game.currentPlayerId = nextPlayerId;
      game.turnNumber += 1;
      if (wrappedRound) {
        game.roundNumber += 1;
        // Expire old market event
        if (game.activeMarketEvent && game.roundNumber > game.activeMarketEvent.expiresAtRound) {
          game.activeMarketEvent = null;
        }
        // Trigger Market Event every 4 rounds
        if (game.roundNumber % 4 === 0) {
          const eventIdx = Math.floor(game.roundNumber / 4 - 1) % MEGA_MARKET_EVENTS.length;
          const ev = MEGA_MARKET_EVENTS[eventIdx]!;
          if (ev.id === 'VAULT_DIVIDEND') {
            for (const p of getActiveMegaPlayers(players, game.turnOrder)) {
              p.cash += 300;
            }
          }
          game.activeMarketEvent = {
            event: ev,
            expiresAtRound: game.roundNumber + ev.durationRounds - 1,
          };
          events.push({ type: 'MEGA_MARKET_EVENT', event: ev, roundNumber: game.roundNumber });
          appendMegaLog(game, now, 'SYSTEM', `Market Event: ${ev.name} — ${ev.description}`);
        }
      }

      game.consecutiveDoubles = 0;
      game.lastRoll = null;
      game.giftedTimeThisTurnBy = [];
      game.turnDeadlineAt =
        settings.turnTimerSeconds > 0 ? now + settings.turnTimerSeconds * 1000 : null;
      game.phase = 'PRE_ROLL';

      events.push({
        type: 'TURN_ENDED',
        previousPlayerId: playerId,
        nextPlayerId,
        turnNumber: game.turnNumber,
      });

      checkMegaWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }
  }
}
