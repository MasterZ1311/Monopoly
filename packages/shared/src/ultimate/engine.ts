import { CARD_BY_ID, CHANCE_CARDS, COMMUNITY_CHEST_CARDS } from '../data/index.js';
import { rollMegaDieFromRng, type MegaDieFace, type RngProvider } from '../engine/rng.js';
import { MEGA_ACTION_CARDS, MEGA_ACTION_CARD_BY_ID } from '../mega/cards.js';
import { proposeMegaTrade, respondMegaTrade, type MegaTradeAdapter } from '../mega/tradeHelper.js';
import type { MegaActionCardId, MegaWinCondition } from '../mega/types.js';
import type { DeckType, ErrorCode, PlayerId, SpaceIndex } from '../types/index.js';
import type { Player, RoomSettings } from '../types/game.js';
import {
  ULTIMATE_BOARD_SPACES,
  ULTIMATE_BONUS_INDEX,
  ULTIMATE_CAB_INDICES,
  ULTIMATE_COLOR_GROUPS,
  ULTIMATE_FREE_PARKING_INDEX,
  ULTIMATE_GO_INDEX,
  ULTIMATE_INNER_START,
  ULTIMATE_INNER_TUNNEL_INDEX,
  ULTIMATE_JAIL_INDEX,
  ULTIMATE_MIDDLE_START,
  ULTIMATE_OUTER_TUNNEL_INDEX,
  ULTIMATE_PAY_DAY_INDEX,
  ULTIMATE_PURCHASABLE_INDICES,
  ULTIMATE_RAILROAD_DEED_INDICES,
  ULTIMATE_STOCK_EXCHANGE_INDEX,
  ULTIMATE_UTILITY_INDICES,
  getAdjacentTransitTracks,
  getCanonicalDeedIndex,
  getStationIndexOnTrack,
  getTrackBounds,
  getUltimateSpace,
  getUltimateTrackForIndex,
} from './board.js';
import { buildRollThreeDeck, getRollThreePayout, getSqueezePlayPayout } from './cards.js';
import { ULTIMATE_COLOR_GROUP_LIST } from './schemas.js';
import type {
  UltimateAction,
  UltimateColorGroup,
  UltimateEngineEvent,
  UltimateEngineResult,
  UltimateEngineState,
  UltimateGameState,
  UltimateLastRoll,
  UltimatePlayerState,
  UltimatePropertyState,
  UltimateStockState,
  UltimateTrackId,
} from './types.js';

export interface UltimateInitOptions {
  winCondition?: MegaWinCondition;
  teamsEnabled?: boolean;
  playerTeams?: Record<PlayerId, string | null>;
}

const ULTIMATE_JAIL_BAIL = 50;
const ULTIMATE_DEPOT_COST = 100;

function cloneUltimateState(state: UltimateEngineState): UltimateEngineState {
  return {
    game: {
      ...state.game,
      turnOrder: [...state.game.turnOrder],
      pendingTrackSwitch: state.game.pendingTrackSwitch
        ? {
            ...state.game.pendingTrackSwitch,
            availableTargets: [...state.game.pendingTrackSwitch.availableTargets],
          }
        : null,
      properties: Object.fromEntries(
        Object.entries(state.game.properties).map(([k, v]) => [Number(k), { ...v }]),
      ),
      stocks: Object.fromEntries(
        Object.entries(state.game.stocks).map(([k, v]) => [
          k,
          { ...v, sharesOwnedByPlayer: { ...v.sharesOwnedByPlayer } },
        ]),
      ) as Record<UltimateColorGroup, UltimateStockState>,
      chanceDeck: [...state.game.chanceDeck],
      communityChestDeck: [...state.game.communityChestDeck],
      actionDeck: [...state.game.actionDeck],
      rollThreeDeck: state.game.rollThreeDeck.map((c) => ({
        ...c,
        numbers: [...c.numbers] as [number, number, number],
      })),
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
      rollThreeCard: p.rollThreeCard
        ? { ...p.rollThreeCard, numbers: [...p.rollThreeCard.numbers] as [number, number, number] }
        : null,
    })),
  };
}

function getUltimatePlayer(
  players: readonly UltimatePlayerState[],
  id: PlayerId,
): UltimatePlayerState | undefined {
  return players.find((p) => p.id === id);
}

function getActiveUltimatePlayers(
  players: readonly UltimatePlayerState[],
  turnOrder: readonly PlayerId[],
): UltimatePlayerState[] {
  return turnOrder
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is UltimatePlayerState => p !== undefined && !p.bankrupt);
}

function areTeammates(
  game: UltimateGameState,
  a: UltimatePlayerState,
  b: UltimatePlayerState,
): boolean {
  return game.teamsEnabled && a.teamId !== null && a.teamId === b.teamId;
}

function countGroupOwnedByAlliance(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  player: UltimatePlayerState,
  colorGroup: UltimateColorGroup,
): number {
  const indices = ULTIMATE_COLOR_GROUPS[colorGroup];
  let count = 0;
  for (const idx of indices) {
    const ownerId = game.properties[idx]?.ownerId;
    if (!ownerId) continue;
    if (ownerId === player.id) {
      count += 1;
    } else {
      const owner = getUltimatePlayer(players, ownerId);
      if (owner && areTeammates(game, player, owner)) count += 1;
    }
  }
  return count;
}

export function hasFullUltimateMonopoly(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  player: UltimatePlayerState,
  colorGroup: UltimateColorGroup,
): boolean {
  const indices = ULTIMATE_COLOR_GROUPS[colorGroup];
  return countGroupOwnedByAlliance(game, players, player, colorGroup) === indices.length;
}

/**
 * Ultimate Monopoly allows building Houses/Hotels once you own the majority (all-but-one for
 * 3- or 4-property groups, or all 2 for 2-property groups). Full ownership is required for Skyscrapers.
 */
export function canBuildInUltimateGroup(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  player: UltimatePlayerState,
  colorGroup: UltimateColorGroup,
): boolean {
  const indices = ULTIMATE_COLOR_GROUPS[colorGroup];
  const owned = countGroupOwnedByAlliance(game, players, player, colorGroup);
  const threshold = indices.length <= 2 ? indices.length : indices.length - 1;
  return owned >= threshold;
}

function groupHasMortgaged(game: UltimateGameState, colorGroup: UltimateColorGroup): boolean {
  return ULTIMATE_COLOR_GROUPS[colorGroup].some((idx) => game.properties[idx]?.mortgaged === true);
}

function groupHasBuildings(game: UltimateGameState, colorGroup: UltimateColorGroup): boolean {
  return ULTIMATE_COLOR_GROUPS[colorGroup].some((idx) => (game.properties[idx]?.houses ?? 0) > 0);
}

export function computeUltimatePlayerNetWorth(
  game: UltimateGameState,
  player: UltimatePlayerState,
): number {
  if (player.bankrupt) return 0;
  let total = player.cash;
  for (const prop of Object.values(game.properties)) {
    if (prop.ownerId !== player.id) continue;
    const space = getUltimateSpace(prop.spaceIndex);
    if (space.type === 'STREET') {
      total += space.price + prop.houses * space.houseCost;
    } else if (space.type === 'RAILROAD') {
      total += space.price + (prop.hasDepot ? ULTIMATE_DEPOT_COST : 0);
    } else if (space.type === 'CAB_COMPANY' || space.type === 'UTILITY') {
      total += space.price;
    }
  }
  for (const stock of Object.values(game.stocks)) {
    const shares = stock.sharesOwnedByPlayer[player.id] ?? 0;
    total += shares * stock.sharePrice;
  }
  return total;
}

function checkUltimateWinConditions(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  events: UltimateEngineEvent[],
): boolean {
  const active = getActiveUltimatePlayers(players, game.turnOrder);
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

  if (game.teamsEnabled) {
    const activeTeams = new Set(active.map((p) => p.teamId).filter((t): t is string => t !== null));
    const soloActive = active.filter((p) => p.teamId === null);
    if (activeTeams.size === 1 && soloActive.length === 0) {
      const winTeam = [...activeTeams][0]!;
      const topPlayer = [...active].sort(
        (a, b) => computeUltimatePlayerNetWorth(game, b) - computeUltimatePlayerNetWorth(game, a),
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
    const winner = active.find((p) => computeUltimatePlayerNetWorth(game, p) >= target);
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
      (a, b) => computeUltimatePlayerNetWorth(game, b) - computeUltimatePlayerNetWorth(game, a),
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

export function createInitialUltimateGameState(
  players: readonly Player[],
  settings: RoomSettings,
  rng: RngProvider,
  options: UltimateInitOptions = {},
  now = 0,
): UltimateEngineState {
  const startingCash =
    settings.startingCash === 1500 || settings.startingCash === 10000
      ? 2500
      : settings.startingCash;
  const teamsEnabled = options.teamsEnabled ?? false;

  const ultimatePlayers: UltimatePlayerState[] = players.map((p) => ({
    ...p,
    cash: startingCash,
    position: ULTIMATE_GO_INDEX,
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
    subwayPending: false,
    moveDirection: 1,
    rollThreeCard: null,
    rentShieldActive: false,
    doubleRentActive: false,
    taxDodgeActive: false,
  }));

  const orderedIds = [...ultimatePlayers]
    .sort((a, b) => a.seatIndex - b.seatIndex)
    .map((p) => p.id);
  const turnOrder = settings.randomizeTurnOrder ? rng.shuffle(orderedIds) : orderedIds;
  const chanceDeck = rng.shuffle(CHANCE_CARDS.map((c) => c.id));
  const communityChestDeck = rng.shuffle(COMMUNITY_CHEST_CARDS.map((c) => c.id));
  const actionDeckPool: MegaActionCardId[] = [];
  for (let i = 0; i < 4; i++) {
    for (const c of MEGA_ACTION_CARDS) {
      actionDeckPool.push(c.id);
    }
  }
  const actionDeck = rng.shuffle(actionDeckPool);
  const rollThreeDeck = rng.shuffle(buildRollThreeDeck());

  const properties: Record<SpaceIndex, UltimatePropertyState> = {};
  for (const idx of ULTIMATE_PURCHASABLE_INDICES) {
    properties[idx] = {
      spaceIndex: idx,
      ownerId: null,
      houses: 0,
      mortgaged: false,
      hasDepot: false,
    };
  }

  const stocks = {} as Record<UltimateColorGroup, UltimateStockState>;
  for (const group of ULTIMATE_COLOR_GROUP_LIST) {
    const indices = ULTIMATE_COLOR_GROUPS[group];
    const avgPrice =
      indices.reduce((sum, idx) => {
        const s = getUltimateSpace(idx);
        return sum + (s.type === 'STREET' ? s.price : 0);
      }, 0) / indices.length;
    stocks[group] = {
      colorGroup: group,
      sharePrice: Math.max(25, Math.round(avgPrice * 0.5)),
      totalShares: 5,
      sharesOwnedByPlayer: {},
    };
  }

  const game: UltimateGameState = {
    mode: 'MEGA',
    variant: 'ULTIMATE_120',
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
    pendingTrackSwitch: null,
    switchedTrackThisRoll: false,
    properties,
    stocks,
    bankHouses: 84,
    bankHotels: 32,
    bankSkyscrapers: 20,
    bankDepots: 4,
    freeParkingPot: 0,
    chanceDeck,
    communityChestDeck,
    actionDeck,
    rollThreeDeck,
    auction: null,
    activeTrades: [],
    debt: null,
    winCondition: options.winCondition ?? { type: 'LAST_STANDING' },
    teamsEnabled,
    winnerId: null,
    winningTeamId: null,
    log: [
      {
        id: `ult_log_0_${now}`,
        timestamp: now,
        type: 'SYSTEM',
        message: 'Ultimate Monopoly (120-space 3-track) game started',
      },
    ],
  };

  return { game, players: ultimatePlayers };
}

function appendUltimateLog(
  game: UltimateGameState,
  now: number,
  type: UltimateGameState['log'][number]['type'],
  message: string,
  actorId?: PlayerId,
): void {
  game.log.push({
    id: `ulog_${game.log.length}_${now}`,
    timestamp: now,
    type,
    ...(actorId ? { actorId } : {}),
    message,
  });
  if (game.log.length > 200) {
    game.log = game.log.slice(-200);
  }
}

function chargeUltimatePlayer(
  game: UltimateGameState,
  player: UltimatePlayerState,
  creditor: UltimatePlayerState | 'BANK',
  amount: number,
  reason: string,
  settings: RoomSettings,
  events: UltimateEngineEvent[],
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

export function calculateUltimateRent(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  tenant: UltimatePlayerState,
  spaceIndex: SpaceIndex,
  diceTotal: number,
  settings: RoomSettings,
): number {
  const deedIndex = getCanonicalDeedIndex(spaceIndex);
  const prop = game.properties[deedIndex];
  if (!prop || !prop.ownerId || prop.mortgaged) return 0;
  const owner = getUltimatePlayer(players, prop.ownerId);
  if (!owner || owner.bankrupt) return 0;
  if (areTeammates(game, tenant, owner)) return 0;
  if (owner.inJail && !settings.collectRentInJail) return 0;

  const space = getUltimateSpace(spaceIndex);
  let rent = 0;

  if (space.type === 'STREET') {
    if (prop.houses === 0) {
      const fullMono = hasFullUltimateMonopoly(game, players, owner, space.colorGroup);
      rent = fullMono && settings.doubleRentOnFullSet ? space.rents[0] * 2 : space.rents[0];
    } else {
      rent = space.rents[Math.min(6, prop.houses)] ?? space.rents[0];
    }
    const tenantShares = game.stocks[space.colorGroup].sharesOwnedByPlayer[tenant.id] ?? 0;
    if (tenantShares >= 3) {
      rent = Math.round(rent * 0.75);
    }
  } else if (space.type === 'RAILROAD') {
    const ownedRrs = ULTIMATE_RAILROAD_DEED_INDICES.filter(
      (idx) => game.properties[idx]?.ownerId === owner.id,
    ).length;
    const base = space.rents[Math.min(4, Math.max(1, ownedRrs)) - 1] ?? 25;
    rent = prop.hasDepot ? base * 2 : base;
  } else if (space.type === 'CAB_COMPANY') {
    const ownedCabs = ULTIMATE_CAB_INDICES.filter(
      (idx) => game.properties[idx]?.ownerId === owner.id,
    ).length;
    rent = space.rents[Math.min(4, Math.max(1, ownedCabs)) - 1] ?? 30;
  } else if (space.type === 'UTILITY') {
    const ownedUtils = ULTIMATE_UTILITY_INDICES.filter(
      (idx) => game.properties[idx]?.ownerId === owner.id,
    ).length;
    const mult = space.multipliers[Math.min(8, Math.max(1, ownedUtils)) - 1] ?? 4;
    rent = mult * diceTotal;
  }

  if (owner.doubleRentActive) {
    rent *= 2;
  }
  if (tenant.rentShieldActive) {
    rent = Math.floor(rent / 2);
  }
  return rent;
}

function advanceAlongTrack(
  game: UltimateGameState,
  player: UltimatePlayerState,
  steps: number,
  totalRollSteps: number,
  direction: 1 | -1,
  settings: RoomSettings,
  events: UltimateEngineEvent[],
): { stoppedForSwitch: boolean } {
  let track = getUltimateTrackForIndex(player.position);
  let { start, length } = getTrackBounds(track);

  for (let step = 1; step <= steps; step++) {
    const rel = player.position - start;
    const nextRel = (rel + direction + length) % length;
    player.position = start + nextRel;

    const remainingAfter = steps - step;

    if (direction === 1) {
      if (player.position === ULTIMATE_GO_INDEX) {
        const amt = remainingAfter === 0 && settings.doubleGoOnExactLanding ? 400 : 200;
        player.cash += amt;
        events.push({ type: 'MEGA_LAP_BONUS', playerId: player.id, track: 'MIDDLE', amount: amt });
      } else if (player.position === ULTIMATE_PAY_DAY_INDEX) {
        const amt = totalRollSteps % 2 === 1 ? 300 : 400;
        player.cash += amt;
        events.push({ type: 'MEGA_LAP_BONUS', playerId: player.id, track: 'OUTER', amount: amt });
      } else if (player.position === ULTIMATE_BONUS_INDEX) {
        const amt = remainingAfter === 0 ? 300 : 250;
        player.cash += amt;
        events.push({ type: 'MEGA_LAP_BONUS', playerId: player.id, track: 'INNER', amount: amt });
      }
    }

    // Passing a Transit Station mid-move on an EVEN roll unlocks track switching
    const space = getUltimateSpace(player.position);
    if (
      remainingAfter > 0 &&
      totalRollSteps % 2 === 0 &&
      !game.switchedTrackThisRoll &&
      space.transitStationId
    ) {
      track = getUltimateTrackForIndex(player.position);
      ({ start, length } = getTrackBounds(track));
      game.pendingTrackSwitch = {
        stationId: space.transitStationId,
        fromTrack: track,
        remainingSteps: remainingAfter,
        availableTargets: getAdjacentTransitTracks(track),
        totalRollSteps,
        moveDirection: direction,
      };
      game.phase = 'AWAITING_TRACK_SWITCH';
      return { stoppedForSwitch: true };
    }
  }

  return { stoppedForSwitch: false };
}

function sendUltimateToJail(
  game: UltimateGameState,
  player: UltimatePlayerState,
  reason: 'SPACE' | 'CARD' | 'THREE_DOUBLES',
  events: UltimateEngineEvent[],
): void {
  player.position = ULTIMATE_JAIL_INDEX;
  player.inJail = true;
  player.jailTurns = 0;
  player.moveDirection = 1;
  game.consecutiveDoubles = 0;
  game.pendingTrackSwitch = null;
  game.phase = 'TURN_END_READY';
  events.push({ type: 'JAIL_ENTERED', playerId: player.id, reason });
}

function resolveUltimateSpace(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  player: UltimatePlayerState,
  spaceIndex: SpaceIndex,
  diceTotal: number,
  rng: RngProvider,
  settings: RoomSettings,
  now: number,
  events: UltimateEngineEvent[],
): void {
  const space = getUltimateSpace(spaceIndex);

  switch (space.type) {
    case 'CORNER_GO':
    case 'CORNER_JAIL':
    case 'CORNER_PAY_DAY':
    case 'CORNER_BONUS': {
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CORNER_FREE_PARKING': {
      if (settings.freeParkingPot && game.freeParkingPot > 0) {
        player.cash += game.freeParkingPot;
        game.freeParkingPot = 0;
      }
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'TAX_REFUND': {
      const refund = Math.floor(game.freeParkingPot / 2);
      if (refund > 0) {
        game.freeParkingPot -= refund;
        player.cash += refund;
        events.push({ type: 'ULTIMATE_TAX_REFUND', playerId: player.id, amount: refund });
      }
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CORNER_STOCK_EXCHANGE': {
      // Collect $50 stock exchange dividend
      player.cash += 50;
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CORNER_SUBWAY': {
      player.subwayPending = true;
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'REVERSE_DIRECTION': {
      player.moveDirection = player.moveDirection === 1 ? -1 : 1;
      events.push({
        type: 'ULTIMATE_DIRECTION_REVERSED',
        playerId: player.id,
        newDirection: player.moveDirection,
      });
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'BUS_TICKET': {
      if (player.busTickets < 3) {
        player.busTickets += 1;
      }
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'BIRTHDAY_GIFT': {
      game.phase = 'AWAITING_BIRTHDAY_GIFT_CHOICE';
      return;
    }
    case 'CORNER_ROLL_THREE': {
      if (player.rollThreeCard) {
        game.rollThreeDeck.push(player.rollThreeCard);
      }
      const nextCard = game.rollThreeDeck.shift() ?? null;
      player.rollThreeCard = nextCard;
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'CORNER_SQUEEZE_PLAY': {
      const s1 = rng.rollDie();
      const s2 = rng.rollDie();
      const rollTotal = s1 + s2;
      const perOpponent = getSqueezePlayPayout(rollTotal);
      if (perOpponent > 0) {
        for (const opp of getActiveUltimatePlayers(players, game.turnOrder)) {
          if (opp.id === player.id || areTeammates(game, player, opp)) continue;
          const paid = Math.min(opp.cash, perOpponent);
          opp.cash -= paid;
          player.cash += paid;
        }
      }
      events.push({
        type: 'ULTIMATE_SQUEEZE_PLAY',
        playerId: player.id,
        rollTotal,
        perOpponent,
      });
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'HOLLAND_TUNNEL': {
      const fromIndex = player.position;
      player.position = space.oppositeIndex;
      events.push({
        type: 'ULTIMATE_TUNNEL_WARP',
        playerId: player.id,
        fromIndex,
        toIndex: space.oppositeIndex,
      });
      game.phase = 'TURN_END_READY';
      return;
    }
    case 'AUCTION_SPACE': {
      const hasUnowned = ULTIMATE_PURCHASABLE_INDICES.some(
        (idx) => game.properties[idx]?.ownerId === null,
      );
      if (hasUnowned) {
        game.phase = 'AWAITING_AUCTION_PICK';
        return;
      }
      // All owned: move to highest-rent opponent property
      let bestTarget: SpaceIndex | null = null;
      let highestRent = -1;
      for (const idx of ULTIMATE_PURCHASABLE_INDICES) {
        const prop = game.properties[idx];
        if (!prop?.ownerId || prop.ownerId === player.id) continue;
        const r = calculateUltimateRent(game, players, player, idx, diceTotal, settings);
        if (r > highestRent) {
          highestRent = r;
          bestTarget = idx;
        }
      }
      if (bestTarget !== null) {
        player.position = bestTarget;
        resolveUltimateSpace(game, players, player, bestTarget, diceTotal, rng, settings, now, events);
      } else {
        game.phase = 'TURN_END_READY';
      }
      return;
    }
    case 'CORNER_GO_TO_JAIL': {
      sendUltimateToJail(game, player, 'SPACE', events);
      return;
    }
    case 'TAX': {
      if (player.taxDodgeActive) {
        player.taxDodgeActive = false;
        events.push({ type: 'TAX_PAID', playerId: player.id, spaceIndex, amount: 0 });
        game.phase = 'TURN_END_READY';
        return;
      }
      if (space.allowTenPercentChoice && settings.incomeTaxMode === 'choice_10_percent') {
        game.phase = 'AWAITING_INCOME_TAX_CHOICE';
        return;
      }
      const taxAmount =
        spaceIndex === ULTIMATE_MIDDLE_START + 38 ? settings.luxuryTaxAmount : space.amount;
      if (chargeUltimatePlayer(game, player, 'BANK', taxAmount, space.name, settings, events)) {
        events.push({ type: 'TAX_PAID', playerId: player.id, spaceIndex, amount: taxAmount });
        appendUltimateLog(game, now, 'SYSTEM', `${player.name} paid ₹${taxAmount} for ${space.name}`, player.id);
        game.phase = 'TURN_END_READY';
      }
      return;
    }
    case 'CHANCE':
    case 'COMMUNITY_CHEST': {
      const isChance = space.type === 'CHANCE';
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

      if (card.effect.kind === 'GET_OUT_OF_JAIL_FREE') {
        if (isChance) player.getOutOfJailChance = true;
        else player.getOutOfJailChest = true;
        game.phase = 'TURN_END_READY';
      } else if (card.effect.kind === 'GO_TO_JAIL') {
        sendUltimateToJail(game, player, 'CARD', events);
      } else if (card.effect.kind === 'BANK_DELTA') {
        if (card.effect.amount >= 0) {
          player.cash += card.effect.amount;
          game.phase = 'TURN_END_READY';
        } else {
          if (chargeUltimatePlayer(game, player, 'BANK', -card.effect.amount, card.text, settings, events)) {
            game.phase = 'TURN_END_READY';
          }
        }
      } else if (card.effect.kind === 'EACH_PLAYER_DELTA') {
        const active = getActiveUltimatePlayers(players, game.turnOrder);
        if (card.effect.amountPerPlayer > 0) {
          for (const other of active) {
            if (other.id === player.id) continue;
            const paid = Math.min(other.cash, card.effect.amountPerPlayer);
            other.cash -= paid;
            player.cash += paid;
          }
        } else {
          const perPlayer = -card.effect.amountPerPlayer;
          for (const other of active) {
            if (other.id === player.id) continue;
            const paid = Math.min(player.cash, perPlayer);
            player.cash -= paid;
            other.cash += paid;
          }
        }
        game.phase = 'TURN_END_READY';
      } else if (card.effect.kind === 'REPAIRS') {
        let totalCost = 0;
        for (const prop of Object.values(game.properties)) {
          if (prop.ownerId !== player.id || prop.houses <= 0) continue;
          if (prop.houses === 6) {
            totalCost += Math.round(card.effect.perHotel * 1.5);
          } else if (prop.houses === 5) {
            totalCost += card.effect.perHotel;
          } else {
            totalCost += prop.houses * card.effect.perHouse;
          }
        }
        if (chargeUltimatePlayer(game, player, 'BANK', totalCost, card.text, settings, events)) {
          game.phase = 'TURN_END_READY';
        }
      } else if (card.effect.kind === 'MOVE_TO') {
        const targetIndex = ULTIMATE_MIDDLE_START + card.effect.targetIndex;
        const currTrack = getUltimateTrackForIndex(player.position);
        if (currTrack === 'MIDDLE' && targetIndex <= player.position && targetIndex !== ULTIMATE_JAIL_INDEX) {
          player.cash += 200;
          events.push({ type: 'MEGA_LAP_BONUS', playerId: player.id, track: 'MIDDLE', amount: 200 });
        }
        player.position = targetIndex;
        resolveUltimateSpace(game, players, player, targetIndex, diceTotal, rng, settings, now, events);
      } else if (card.effect.kind === 'MOVE_RELATIVE') {
        const { start, length } = getTrackBounds(getUltimateTrackForIndex(player.position));
        const rel = player.position - start;
        player.position = start + ((rel + card.effect.delta + length) % length);
        resolveUltimateSpace(game, players, player, player.position, diceTotal, rng, settings, now, events);
      } else if (card.effect.kind === 'MOVE_NEAREST') {
        const list =
          card.effect.targetType === 'RAILROAD'
            ? ULTIMATE_RAILROAD_DEED_INDICES
            : [ULTIMATE_MIDDLE_START + 12, ULTIMATE_MIDDLE_START + 28];
        const nextTarget =
          list.find((idx) => idx > player.position) ?? list[0]!;
        if (getUltimateTrackForIndex(player.position) === 'MIDDLE' && nextTarget <= player.position) {
          player.cash += 200;
          events.push({ type: 'MEGA_LAP_BONUS', playerId: player.id, track: 'MIDDLE', amount: 200 });
        }
        player.position = nextTarget;
        resolveUltimateSpace(game, players, player, nextTarget, diceTotal, rng, settings, now, events);
      }
      return;
    }
    case 'STREET':
    case 'RAILROAD':
    case 'CAB_COMPANY':
    case 'UTILITY': {
      const deedIndex = getCanonicalDeedIndex(spaceIndex);
      const prop = game.properties[deedIndex];
      if (!prop || prop.ownerId === null) {
        game.phase = 'AWAITING_BUY_DECISION';
        return;
      }
      if (prop.ownerId === player.id || prop.mortgaged) {
        game.phase = 'TURN_END_READY';
        return;
      }
      const owner = getUltimatePlayer(players, prop.ownerId);
      if (!owner || owner.bankrupt || areTeammates(game, player, owner)) {
        game.phase = 'TURN_END_READY';
        return;
      }
      const rent = calculateUltimateRent(game, players, player, spaceIndex, diceTotal, settings);
      if (owner.doubleRentActive) owner.doubleRentActive = false;
      if (player.rentShieldActive) player.rentShieldActive = false;

      if (rent > 0) {
        if (chargeUltimatePlayer(game, player, owner, rent, `Rent on ${space.name}`, settings, events)) {
          events.push({
            type: 'RENT_PAID',
            fromPlayerId: player.id,
            toPlayerId: owner.id,
            spaceIndex: deedIndex,
            amount: rent,
          });
          appendUltimateLog(game, now, 'RENT', `${player.name} paid ₹${rent} rent to ${owner.name} on ${space.name}`, player.id);
          game.phase = 'TURN_END_READY';
        }
      } else {
        game.phase = 'TURN_END_READY';
      }
      return;
    }
  }
}

function evaluateRollThreeCards(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  d1: number,
  d2: number,
  megaDie: MegaDieFace,
  events: UltimateEngineEvent[],
): void {
  const rolledSet = new Set<number>([d1, d2]);
  if (megaDie === '+1') rolledSet.add(1);
  else if (megaDie === '+2') rolledSet.add(2);
  else if (megaDie === '+3') rolledSet.add(3);

  for (const p of getActiveUltimatePlayers(players, game.turnOrder)) {
    if (!p.rollThreeCard) continue;
    const matches = p.rollThreeCard.numbers.filter((n) => rolledSet.has(n)).length;
    const payout = getRollThreePayout(matches);
    if (payout > 0) {
      p.cash += payout;
      events.push({
        type: 'ULTIMATE_ROLL_THREE_PAYOUT',
        playerId: p.id,
        matches,
        amount: payout,
      });
    }
    if (matches >= 3) {
      game.rollThreeDeck.push(p.rollThreeCard);
      p.rollThreeCard = null;
    }
  }
}

function payUltimateBuildDividends(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  colorGroup: UltimateColorGroup,
  buildCost: number,
  events: UltimateEngineEvent[],
): void {
  const stock = game.stocks[colorGroup];
  const perShare = Math.round(buildCost * 0.1);
  if (perShare <= 0) return;
  for (const [pid, shares] of Object.entries(stock.sharesOwnedByPlayer)) {
    if (shares <= 0) continue;
    const holder = getUltimatePlayer(players, pid);
    if (holder && !holder.bankrupt) {
      const payout = perShare * shares;
      holder.cash += payout;
      events.push({ type: 'MEGA_STOCK_DIVIDEND', playerId: pid, colorGroup, amount: payout });
    }
  }
}

function finishPostMoveEffects(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  player: UltimatePlayerState,
  megaDie: MegaDieFace,
  totalSteps: number,
  rng: RngProvider,
  settings: RoomSettings,
  now: number,
  events: UltimateEngineEvent[],
): void {
  if (game.phase !== 'TURN_END_READY' || player.inJail) return;

  if (megaDie === 'MR_MONOPOLY') {
    const track = getUltimateTrackForIndex(player.position);
    const trackPurchasables = ULTIMATE_BOARD_SPACES.filter(
      (s) =>
        s.track === track &&
        (s.type === 'STREET' || s.type === 'RAILROAD' || s.type === 'CAB_COMPANY' || s.type === 'UTILITY'),
    ).map((s) => s.index);

    const ordered = [
      ...trackPurchasables.filter((idx) => idx > player.position),
      ...trackPurchasables.filter((idx) => idx <= player.position),
    ];
    const target =
      ordered.find((idx) => game.properties[getCanonicalDeedIndex(idx)]?.ownerId === null) ??
      ordered.find((idx) => {
        const ownerId = game.properties[getCanonicalDeedIndex(idx)]?.ownerId;
        return ownerId !== null && ownerId !== undefined && ownerId !== player.id;
      });
    if (target !== undefined) {
      player.position = target;
      resolveUltimateSpace(game, players, player, target, totalSteps, rng, settings, now, events);
      return;
    }
  }

  const landedSpace = getUltimateSpace(player.position);
  const canSwitchOnTransit =
    !game.switchedTrackThisRoll &&
    ((megaDie === 'RING_SWITCH') || (totalSteps % 2 === 0 && Boolean(landedSpace.transitStationId)));
  if (canSwitchOnTransit) {
    const currentTrack = getUltimateTrackForIndex(player.position);
    const stationId = landedSpace.transitStationId ?? 'READING';
    game.pendingTrackSwitch = {
      stationId,
      fromTrack: currentTrack,
      remainingSteps: 0,
      availableTargets: getAdjacentTransitTracks(currentTrack),
      totalRollSteps: totalSteps,
      moveDirection: player.moveDirection,
    };
    game.phase = 'AWAITING_TRACK_SWITCH';
  }
}

function fail(code: ErrorCode, message: string): UltimateEngineResult {
  return { ok: false, code, message };
}

export function applyUltimateAction(
  state: UltimateEngineState,
  playerId: PlayerId,
  action: UltimateAction,
  rng: RngProvider,
  settings: RoomSettings,
  now = 0,
): UltimateEngineResult {
  if (state.game.phase === 'GAME_OVER') {
    return fail('INVALID_PHASE', 'Game is already over');
  }

  const next = cloneUltimateState(state);
  const { game, players } = next;
  const events: UltimateEngineEvent[] = [];

  switch (action.type) {
    case 'game:roll_dice': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL') return fail('INVALID_PHASE', 'Cannot roll right now');
      const player = getUltimatePlayer(players, playerId);
      if (!player || player.bankrupt) return fail('RULE_VIOLATION', 'Player not active');

      const d1 = rng.rollDie();
      const d2 = rng.rollDie();
      const megaDie = rollMegaDieFromRng(rng);
      const isDoubles = d1 === d2;
      const numericBonus =
        megaDie === '+1' ? 1 : megaDie === '+2' ? 2 : megaDie === '+3' ? 3 : 0;
      const isTriples = isDoubles && numericBonus > 0 && numericBonus === d1;
      const totalSteps = d1 + d2 + numericBonus;
      const isEven = totalSteps % 2 === 0;

      const roll: UltimateLastRoll = {
        d1,
        d2,
        megaDie,
        isDoubles,
        isTriples,
        totalSteps,
        isEven,
      };
      game.lastRoll = roll;
      game.switchedTrackThisRoll = false;
      game.pendingTrackSwitch = null;

      evaluateRollThreeCards(game, players, d1, d2, megaDie, events);

      if (player.inJail) {
        if (isDoubles) {
          player.inJail = false;
          player.jailTurns = 0;
          player.moveDirection = 1;
          const fromPos = player.position;
          const { stoppedForSwitch } = advanceAlongTrack(
            game,
            player,
            d1 + d2,
            d1 + d2,
            1,
            settings,
            events,
          );
          events.push({ type: 'JAIL_EXITED', playerId, method: 'DOUBLES' });
          events.push({
            type: 'ULTIMATE_DICE_ROLLED',
            playerId,
            roll,
            fromPos,
            toPos: player.position,
          });
          if (!stoppedForSwitch) {
            resolveUltimateSpace(game, players, player, player.position, d1 + d2, rng, settings, now, events);
          }
          checkUltimateWinConditions(game, players, events);
          return { ok: true, game, players, events };
        }
        if (player.jailTurns < 2) {
          player.jailTurns += 1;
          game.phase = 'TURN_END_READY';
          events.push({
            type: 'ULTIMATE_DICE_ROLLED',
            playerId,
            roll,
            fromPos: player.position,
            toPos: player.position,
          });
          return { ok: true, game, players, events };
        }
        player.inJail = false;
        player.jailTurns = 0;
        player.moveDirection = 1;
        if (!chargeUltimatePlayer(game, player, 'BANK', ULTIMATE_JAIL_BAIL, 'Forced Jail bail (₹50)', settings, events)) {
          events.push({
            type: 'ULTIMATE_DICE_ROLLED',
            playerId,
            roll,
            fromPos: player.position,
            toPos: player.position,
          });
          return { ok: true, game, players, events };
        }
        const fromPos = player.position;
        const { stoppedForSwitch } = advanceAlongTrack(
          game,
          player,
          d1 + d2,
          d1 + d2,
          1,
          settings,
          events,
        );
        events.push({ type: 'JAIL_EXITED', playerId, method: 'FORCED_PAY' });
        events.push({
          type: 'ULTIMATE_DICE_ROLLED',
          playerId,
          roll,
          fromPos,
          toPos: player.position,
        });
        if (!stoppedForSwitch) {
          resolveUltimateSpace(game, players, player, player.position, d1 + d2, rng, settings, now, events);
        }
        checkUltimateWinConditions(game, players, events);
        return { ok: true, game, players, events };
      }

      if (isDoubles && !isTriples && game.consecutiveDoubles === 2) {
        const fromPos = player.position;
        sendUltimateToJail(game, player, 'THREE_DOUBLES', events);
        events.push({ type: 'ULTIMATE_DICE_ROLLED', playerId, roll, fromPos, toPos: ULTIMATE_JAIL_INDEX });
        return { ok: true, game, players, events };
      }

      game.consecutiveDoubles = isDoubles ? game.consecutiveDoubles + 1 : 0;

      if (isTriples) {
        game.phase = 'AWAITING_TRIPLES_TELEPORT';
        events.push({
          type: 'ULTIMATE_DICE_ROLLED',
          playerId,
          roll,
          fromPos: player.position,
          toPos: player.position,
        });
        return { ok: true, game, players, events };
      }

      if (megaDie === 'BUS_TICKET' && player.busTickets < 3) {
        player.busTickets += 1;
      }

      const fromPos = player.position;
      const { stoppedForSwitch } = advanceAlongTrack(
        game,
        player,
        totalSteps,
        totalSteps,
        player.moveDirection,
        settings,
        events,
      );
      events.push({
        type: 'ULTIMATE_DICE_ROLLED',
        playerId,
        roll,
        fromPos,
        toPos: player.position,
      });

      if (!stoppedForSwitch) {
        resolveUltimateSpace(game, players, player, player.position, totalSteps, rng, settings, now, events);
        finishPostMoveEffects(game, players, player, megaDie, totalSteps, rng, settings, now, events);
      }

      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'ultimate:choose_track_switch': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_TRACK_SWITCH' || !game.pendingTrackSwitch) {
        return fail('INVALID_PHASE', 'Not awaiting track switch');
      }
      const player = getUltimatePlayer(players, playerId)!;
      const pending = game.pendingTrackSwitch;

      if (action.targetTrack !== null) {
        if (!pending.availableTargets.includes(action.targetTrack)) {
          return fail('RULE_VIOLATION', 'Invalid target track for this Transit Station');
        }
        player.position = getStationIndexOnTrack(pending.stationId, action.targetTrack);
        game.switchedTrackThisRoll = true;
        events.push({
          type: 'ULTIMATE_TRACK_SWITCHED',
          playerId,
          fromTrack: pending.fromTrack,
          toTrack: action.targetTrack,
          stationId: pending.stationId,
        });
      }

      game.pendingTrackSwitch = null;

      if (pending.remainingSteps > 0) {
        const { stoppedForSwitch } = advanceAlongTrack(
          game,
          player,
          pending.remainingSteps,
          pending.totalRollSteps,
          pending.moveDirection,
          settings,
          events,
        );
        if (!stoppedForSwitch) {
          resolveUltimateSpace(
            game,
            players,
            player,
            player.position,
            pending.totalRollSteps,
            rng,
            settings,
            now,
            events,
          );
          if (game.lastRoll) {
            finishPostMoveEffects(
              game,
              players,
              player,
              game.lastRoll.megaDie,
              pending.totalRollSteps,
              rng,
              settings,
              now,
              events,
            );
          }
        }
      } else {
        game.phase = 'TURN_END_READY';
      }

      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'ultimate:use_subway': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL') return fail('INVALID_PHASE', 'Subway only usable in PRE_ROLL');
      const player = getUltimatePlayer(players, playerId)!;
      if (!player.subwayPending) return fail('RULE_VIOLATION', 'No Subway trip pending');
      if (player.inJail) return fail('RULE_VIOLATION', 'Cannot use Subway in Jail');
      if (action.targetSpaceIndex < 0 || action.targetSpaceIndex >= ULTIMATE_BOARD_SPACES.length) {
        return fail('RULE_VIOLATION', 'Invalid target space index');
      }

      player.subwayPending = false;
      player.position = action.targetSpaceIndex;
      events.push({ type: 'ULTIMATE_SUBWAY_USED', playerId, toPos: action.targetSpaceIndex });
      resolveUltimateSpace(game, players, player, action.targetSpaceIndex, 7, rng, settings, now, events);
      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'ultimate:pick_auction_space': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_AUCTION_PICK') {
        return fail('INVALID_PHASE', 'Not awaiting auction space pick');
      }
      if (action.spaceIndex < 0 || action.spaceIndex >= ULTIMATE_BOARD_SPACES.length) {
        return fail('RULE_VIOLATION', 'Invalid space index');
      }
      const deedIndex = getCanonicalDeedIndex(action.spaceIndex);
      const prop = game.properties[deedIndex];
      if (!prop || prop.ownerId !== null) {
        return fail('RULE_VIOLATION', 'Must pick an unowned purchasable property');
      }
      const activeIds = getActiveUltimatePlayers(players, game.turnOrder).map((p) => p.id);
      game.auction = {
        spaceIndex: deedIndex,
        highestBid: 0,
        highestBidderId: null,
        activeBidderIds: activeIds,
        passedPlayerIds: [],
        endsAt: now + settings.auctionTimerSeconds * 1000,
      };
      game.phase = 'AUCTION';
      events.push({ type: 'AUCTION_STARTED', spaceIndex: deedIndex });
      return { ok: true, game, players, events };
    }

    case 'ultimate:choose_birthday_gift': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_BIRTHDAY_GIFT_CHOICE') {
        return fail('INVALID_PHASE', 'Not awaiting birthday gift choice');
      }
      const player = getUltimatePlayer(players, playerId)!;
      if (action.choice === 'CASH') {
        player.cash += 100;
      } else {
        if (player.busTickets < 3) {
          player.busTickets += 1;
        } else {
          player.cash += 100;
        }
      }
      events.push({ type: 'ULTIMATE_BIRTHDAY_GIFT', playerId, choice: action.choice });
      game.phase = 'TURN_END_READY';
      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'game:choose_income_tax': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_INCOME_TAX_CHOICE') {
        return fail('INVALID_PHASE', 'Not awaiting income tax choice');
      }
      const player = getUltimatePlayer(players, playerId)!;
      const amount =
        action.choice === 'FLAT_200'
          ? 200
          : Math.round(computeUltimatePlayerNetWorth(game, player) * 0.1);
      if (chargeUltimatePlayer(game, player, 'BANK', amount, 'Income Tax', settings, events)) {
        events.push({ type: 'TAX_PAID', playerId, spaceIndex: player.position, amount });
        game.phase = 'TURN_END_READY';
      }
      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'mega:teleport_triples': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_TRIPLES_TELEPORT') {
        return fail('INVALID_PHASE', 'Not awaiting triples teleport');
      }
      if (action.targetSpaceIndex < 0 || action.targetSpaceIndex >= ULTIMATE_BOARD_SPACES.length) {
        return fail('RULE_VIOLATION', 'Invalid target space index');
      }
      const player = getUltimatePlayer(players, playerId)!;
      player.position = action.targetSpaceIndex;
      events.push({
        type: 'MEGA_TRIPLES_TELEPORT',
        playerId,
        targetSpaceIndex: action.targetSpaceIndex,
      });
      resolveUltimateSpace(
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
      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'mega:use_bus_ticket': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL') return fail('INVALID_PHASE', 'Bus Tickets only usable in PRE_ROLL');
      const player = getUltimatePlayer(players, playerId)!;
      if (player.inJail) return fail('RULE_VIOLATION', 'Cannot use Bus Ticket in Jail');
      if (player.busTickets <= 0) return fail('RULE_VIOLATION', 'No Bus Tickets remaining');

      if (action.targetHubIndex !== undefined) {
        if (action.targetHubIndex < 0 || action.targetHubIndex >= ULTIMATE_BOARD_SPACES.length) {
          return fail('RULE_VIOLATION', 'Invalid target hub');
        }
        const s = getUltimateSpace(action.targetHubIndex);
        if (!s.transitStationId) {
          return fail('RULE_VIOLATION', 'Target must be a Transit Station');
        }
        player.busTickets -= 1;
        player.position = action.targetHubIndex;
        events.push({ type: 'MEGA_BUS_TICKET_USED', playerId, toPos: player.position });
        resolveUltimateSpace(game, players, player, player.position, 6, rng, settings, now, events);
      } else if (action.targetSteps !== undefined) {
        if (action.targetSteps < 1 || action.targetSteps > 6) {
          return fail('RULE_VIOLATION', 'Bus Ticket steps must be 1..6');
        }
        player.busTickets -= 1;
        advanceAlongTrack(
          game,
          player,
          action.targetSteps,
          action.targetSteps,
          player.moveDirection,
          settings,
          events,
        );
        game.phase = 'TURN_END_READY';
        events.push({ type: 'MEGA_BUS_TICKET_USED', playerId, toPos: player.position });
        resolveUltimateSpace(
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

      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'game:buy_property': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_BUY_DECISION') {
        return fail('INVALID_PHASE', 'Not awaiting buy decision');
      }
      const player = getUltimatePlayer(players, playerId)!;
      const space = getUltimateSpace(player.position);
      if (
        space.type !== 'STREET' &&
        space.type !== 'RAILROAD' &&
        space.type !== 'CAB_COMPANY' &&
        space.type !== 'UTILITY'
      ) {
        return fail('RULE_VIOLATION', 'Space is not purchasable');
      }
      const deedIndex = getCanonicalDeedIndex(space.index);
      const prop = game.properties[deedIndex];
      if (!prop || prop.ownerId !== null) return fail('RULE_VIOLATION', 'Already owned');
      if (player.cash < space.price) return fail('INSUFFICIENT_FUNDS', 'Insufficient cash');

      player.cash -= space.price;
      prop.ownerId = playerId;
      game.phase = 'TURN_END_READY';
      events.push({ type: 'PROPERTY_BOUGHT', playerId, spaceIndex: deedIndex, price: space.price });
      appendUltimateLog(game, now, 'BUY', `${player.name} bought ${space.name} for ₹${space.price}`, playerId);
      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'game:decline_property': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'AWAITING_BUY_DECISION') {
        return fail('INVALID_PHASE', 'Not awaiting buy decision');
      }
      const player = getUltimatePlayer(players, playerId)!;
      const deedIndex = getCanonicalDeedIndex(player.position);
      if (!settings.auctionsEnabled) {
        game.phase = 'TURN_END_READY';
        return { ok: true, game, players, events };
      }
      const activeIds = getActiveUltimatePlayers(players, game.turnOrder).map((p) => p.id);
      game.auction = {
        spaceIndex: deedIndex,
        highestBid: 0,
        highestBidderId: null,
        activeBidderIds: activeIds,
        passedPlayerIds: [],
        endsAt: now + settings.auctionTimerSeconds * 1000,
      };
      game.phase = 'AUCTION';
      events.push({ type: 'AUCTION_STARTED', spaceIndex: deedIndex });
      return { ok: true, game, players, events };
    }

    case 'auction:bid': {
      if (game.phase !== 'AUCTION' || !game.auction) return fail('INVALID_PHASE', 'No active auction');
      if (!game.auction.activeBidderIds.includes(playerId)) {
        return fail('RULE_VIOLATION', 'Not an active bidder');
      }
      const player = getUltimatePlayer(players, playerId)!;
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
        const winner = getUltimatePlayer(players, playerId)!;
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
          const winner = getUltimatePlayer(players, game.auction.highestBidderId)!;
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
        const winner = getUltimatePlayer(players, game.auction.highestBidderId)!;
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
      const player = getUltimatePlayer(players, playerId)!;
      const space = getUltimateSpace(action.spaceIndex);
      if (space.type !== 'STREET') return fail('RULE_VIOLATION', 'Can only build on streets');
      const prop = game.properties[action.spaceIndex];
      if (!prop || prop.ownerId !== playerId) return fail('RULE_VIOLATION', 'Not your property');
      if (!canBuildInUltimateGroup(game, players, player, space.colorGroup)) {
        return fail('RULE_VIOLATION', 'Need majority of color group to build');
      }
      if (groupHasMortgaged(game, space.colorGroup)) {
        return fail('RULE_VIOLATION', 'Cannot build while a property in group is mortgaged');
      }
      if (prop.houses >= 5) return fail('RULE_VIOLATION', 'Use build_skyscraper for tier 6');

      if (settings.evenBuildRule) {
        const ownedInGroup = ULTIMATE_COLOR_GROUPS[space.colorGroup].filter(
          (idx) => game.properties[idx]?.ownerId === playerId,
        );
        const minH = Math.min(...ownedInGroup.map((idx) => game.properties[idx]?.houses ?? 0));
        if (prop.houses !== minH) {
          return fail('RULE_VIOLATION', 'Even-build rule violation');
        }
      }

      if (player.cash < space.houseCost) return fail('INSUFFICIENT_FUNDS', 'Not enough cash');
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

      player.cash -= space.houseCost;
      prop.houses += 1;
      events.push({
        type: 'HOUSE_BUILT',
        playerId,
        spaceIndex: space.index,
        houses: prop.houses,
        cost: space.houseCost,
      });
      payUltimateBuildDividends(game, players, space.colorGroup, space.houseCost, events);
      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'mega:build_skyscraper': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
        return fail('INVALID_PHASE', 'Cannot build skyscraper right now');
      }
      const player = getUltimatePlayer(players, playerId)!;
      const space = getUltimateSpace(action.spaceIndex);
      if (space.type !== 'STREET') return fail('RULE_VIOLATION', 'Skyscrapers only on streets');
      const prop = game.properties[action.spaceIndex];
      if (!prop || prop.ownerId !== playerId) return fail('RULE_VIOLATION', 'Not your property');
      if (!hasFullUltimateMonopoly(game, players, player, space.colorGroup)) {
        return fail('RULE_VIOLATION', 'Must own entire color group for Skyscrapers');
      }
      if (prop.houses !== 5) return fail('RULE_VIOLATION', 'Property must have a Hotel first');
      const allHotels = ULTIMATE_COLOR_GROUPS[space.colorGroup].every(
        (idx) => (game.properties[idx]?.houses ?? 0) >= 5,
      );
      if (!allHotels) {
        return fail('RULE_VIOLATION', 'All streets in group must have Hotels before building Skyscraper');
      }
      if (player.cash < space.houseCost) return fail('INSUFFICIENT_FUNDS', 'Not enough cash');
      if (!settings.unlimitedBuildings && game.bankSkyscrapers < 1) {
        return fail('RULE_VIOLATION', 'No skyscrapers remaining in Bank');
      }
      if (!settings.unlimitedBuildings) {
        game.bankSkyscrapers -= 1;
        game.bankHotels += 1;
      }
      player.cash -= space.houseCost;
      prop.houses = 6;
      events.push({
        type: 'MEGA_SKYSCRAPER_BUILT',
        playerId,
        spaceIndex: space.index,
        cost: space.houseCost,
      });
      payUltimateBuildDividends(game, players, space.colorGroup, space.houseCost, events);
      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }

    case 'mega:build_depot': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
        return fail('INVALID_PHASE', 'Cannot build depot right now');
      }
      const player = getUltimatePlayer(players, playerId)!;
      const deedIndex = getCanonicalDeedIndex(action.spaceIndex);
      const space = getUltimateSpace(deedIndex);
      if (space.type !== 'RAILROAD') return fail('RULE_VIOLATION', 'Depots only on Railroads');
      const prop = game.properties[deedIndex];
      if (!prop || prop.ownerId !== playerId) return fail('RULE_VIOLATION', 'Not your Railroad');
      if (prop.hasDepot) return fail('RULE_VIOLATION', 'Railroad already has a Depot');
      if (player.cash < ULTIMATE_DEPOT_COST) {
        return fail('INSUFFICIENT_FUNDS', `Need ₹${ULTIMATE_DEPOT_COST} to build a Depot`);
      }
      if (!settings.unlimitedBuildings && game.bankDepots < 1) {
        return fail('RULE_VIOLATION', 'No Transit Depots remaining');
      }
      if (!settings.unlimitedBuildings) game.bankDepots -= 1;
      player.cash -= ULTIMATE_DEPOT_COST;
      prop.hasDepot = true;
      events.push({
        type: 'MEGA_DEPOT_BUILT',
        playerId,
        spaceIndex: deedIndex,
        cost: ULTIMATE_DEPOT_COST,
      });
      return { ok: true, game, players, events };
    }

    case 'mega:buy_stock': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
        return fail('INVALID_PHASE', 'Cannot buy stock right now');
      }
      const player = getUltimatePlayer(players, playerId)!;
      const stock = game.stocks[action.colorGroup];
      if (!stock) return fail('INVALID_PAYLOAD', 'Unknown stock group');
      const totalIssued = Object.values(stock.sharesOwnedByPlayer).reduce((a, b) => a + b, 0);
      if (totalIssued >= stock.totalShares) {
        return fail('RULE_VIOLATION', 'All 5 shares in this group are sold');
      }
      const discount = player.position === ULTIMATE_STOCK_EXCHANGE_INDEX ? 0.8 : 1;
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
      const player = getUltimatePlayer(players, playerId);
      if (!player || player.bankrupt) return fail('RULE_VIOLATION', 'Player not active');
      const cardIdx = player.actionHand.findIndex((c) => c.instanceId === action.instanceId);
      if (cardIdx === -1) return fail('RULE_VIOLATION', 'Action card not in hand');
      const card = player.actionHand[cardIdx]!;

      if (card.cardId === 'RENT_SHIELD') player.rentShieldActive = true;
      else if (card.cardId === 'DOUBLE_RENT') player.doubleRentActive = true;
      else if (card.cardId === 'TAX_DODGE') player.taxDodgeActive = true;
      else if (card.cardId === 'EXPRESS_BRIDGE') {
        const track = getUltimateTrackForIndex(player.position);
        const targetTrack: UltimateTrackId = track === 'MIDDLE' ? 'INNER' : 'MIDDLE';
        player.position = getStationIndexOnTrack('READING', targetTrack);
      } else if (card.cardId === 'SLY_DEAL' || card.cardId === 'FORCED_AUCTION') {
        if (action.targetSpaceIndex === undefined) {
          return fail('INVALID_PAYLOAD', `${card.cardId} requires targetSpaceIndex`);
        }
        const deedIndex = getCanonicalDeedIndex(action.targetSpaceIndex);
        const targetSpace = getUltimateSpace(deedIndex);
        const targetProp = game.properties[deedIndex];
        if (
          targetSpace.type !== 'STREET' ||
          !targetProp ||
          !targetProp.ownerId ||
          targetProp.ownerId === playerId ||
          targetProp.houses > 0
        ) {
          return fail('RULE_VIOLATION', 'Target must be an opponent unimproved street');
        }
        if (card.cardId === 'SLY_DEAL') {
          const targetOwner = getUltimatePlayer(players, targetProp.ownerId)!;
          if (hasFullUltimateMonopoly(game, players, targetOwner, targetSpace.colorGroup)) {
            return fail('RULE_VIOLATION', 'SLY_DEAL cannot break an opponent monopoly');
          }
          targetProp.ownerId = playerId;
        } else {
          targetProp.ownerId = null;
          const activeIds = getActiveUltimatePlayers(players, game.turnOrder).map((p) => p.id);
          game.auction = {
            spaceIndex: deedIndex,
            highestBid: 0,
            highestBidderId: null,
            activeBidderIds: activeIds,
            passedPlayerIds: [],
            endsAt: now + settings.auctionTimerSeconds * 1000,
          };
          game.phase = 'AUCTION';
          events.push({ type: 'AUCTION_STARTED', spaceIndex: deedIndex });
        }
      }
      player.actionHand.splice(cardIdx, 1);
      return { ok: true, game, players, events };
    }

    case 'build:sell_house': {
      const isTurnOwner =
        (game.phase === 'PRE_ROLL' || game.phase === 'TURN_END_READY') &&
        game.currentPlayerId === playerId;
      const isDebtor = game.phase === 'DEBT_RESOLUTION' && game.debt?.debtorId === playerId;
      if (!isTurnOwner && !isDebtor) return fail('INVALID_PHASE', 'Cannot sell buildings right now');
      const player = getUltimatePlayer(players, playerId)!;
      const space = getUltimateSpace(action.spaceIndex);
      if (space.type !== 'STREET') return fail('RULE_VIOLATION', 'Not a street');
      const prop = game.properties[action.spaceIndex];
      if (!prop || prop.ownerId !== playerId || prop.houses <= 0) {
        return fail('RULE_VIOLATION', 'No buildings to sell');
      }
      if (settings.evenBuildRule) {
        const ownedInGroup = ULTIMATE_COLOR_GROUPS[space.colorGroup].filter(
          (idx) => game.properties[idx]?.ownerId === playerId,
        );
        const maxH = Math.max(...ownedInGroup.map((idx) => game.properties[idx]?.houses ?? 0));
        if (prop.houses !== maxH) {
          return fail('RULE_VIOLATION', 'Even-sell rule violation');
        }
      }
      if (prop.houses === 6) {
        if (!settings.unlimitedBuildings) {
          if (game.bankHotels < 1) return fail('RULE_VIOLATION', 'No hotels to downgrade skyscraper');
          game.bankHotels -= 1;
          game.bankSkyscrapers += 1;
        }
        const refund = Math.floor(space.houseCost / 2);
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
      events.push({
        type: 'HOUSE_SOLD',
        playerId,
        spaceIndex: space.index,
        houses: prop.houses,
        refund,
      });
      return { ok: true, game, players, events };
    }

    case 'property:mortgage': {
      const isTurnOwner =
        (game.phase === 'PRE_ROLL' || game.phase === 'TURN_END_READY') &&
        game.currentPlayerId === playerId;
      const isDebtor = game.phase === 'DEBT_RESOLUTION' && game.debt?.debtorId === playerId;
      if (!isTurnOwner && !isDebtor) return fail('INVALID_PHASE', 'Cannot mortgage right now');
      const player = getUltimatePlayer(players, playerId)!;
      const deedIndex = getCanonicalDeedIndex(action.spaceIndex);
      const space = getUltimateSpace(deedIndex);
      if (
        space.type !== 'STREET' &&
        space.type !== 'RAILROAD' &&
        space.type !== 'CAB_COMPANY' &&
        space.type !== 'UTILITY'
      ) {
        return fail('RULE_VIOLATION', 'Not mortgageable');
      }
      const prop = game.properties[deedIndex];
      if (!prop || prop.ownerId !== playerId || prop.mortgaged) {
        return fail('RULE_VIOLATION', 'Cannot mortgage property');
      }
      if (space.type === 'STREET' && groupHasBuildings(game, space.colorGroup)) {
        return fail('RULE_VIOLATION', 'Must sell all buildings in group first');
      }
      prop.mortgaged = true;
      player.cash += space.mortgageValue;
      events.push({
        type: 'PROPERTY_MORTGAGED',
        playerId,
        spaceIndex: deedIndex,
        value: space.mortgageValue,
      });
      return { ok: true, game, players, events };
    }

    case 'property:unmortgage': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL' && game.phase !== 'TURN_END_READY') {
        return fail('INVALID_PHASE', 'Cannot unmortgage right now');
      }
      const player = getUltimatePlayer(players, playerId)!;
      const deedIndex = getCanonicalDeedIndex(action.spaceIndex);
      const space = getUltimateSpace(deedIndex);
      if (
        space.type !== 'STREET' &&
        space.type !== 'RAILROAD' &&
        space.type !== 'CAB_COMPANY' &&
        space.type !== 'UTILITY'
      ) {
        return fail('RULE_VIOLATION', 'Not a property');
      }
      const prop = game.properties[deedIndex];
      if (!prop || prop.ownerId !== playerId || !prop.mortgaged) {
        return fail('RULE_VIOLATION', 'Property is not mortgaged');
      }
      const cost = space.mortgageValue + Math.ceil(space.mortgageValue * 0.1);
      if (player.cash < cost) return fail('INSUFFICIENT_FUNDS', 'Insufficient cash');
      player.cash -= cost;
      prop.mortgaged = false;
      events.push({ type: 'PROPERTY_UNMORTGAGED', playerId, spaceIndex: deedIndex, cost });
      return { ok: true, game, players, events };
    }

    case 'jail:pay_fine': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL') return fail('INVALID_PHASE', 'Only in PRE_ROLL');
      const player = getUltimatePlayer(players, playerId)!;
      if (!player.inJail) return fail('RULE_VIOLATION', 'Not in Jail');
      if (player.cash < ULTIMATE_JAIL_BAIL) {
        return fail('INSUFFICIENT_FUNDS', 'Need ₹50 for Jail bail');
      }
      player.cash -= ULTIMATE_JAIL_BAIL;
      if (settings.freeParkingPot) {
        game.freeParkingPot += ULTIMATE_JAIL_BAIL;
      }
      player.inJail = false;
      player.jailTurns = 0;
      player.moveDirection = 1;
      events.push({ type: 'JAIL_EXITED', playerId, method: 'PAY_FINE' });
      return { ok: true, game, players, events };
    }

    case 'jail:use_card': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'PRE_ROLL') return fail('INVALID_PHASE', 'Only in PRE_ROLL');
      const player = getUltimatePlayer(players, playerId)!;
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
      player.moveDirection = 1;
      events.push({ type: 'JAIL_EXITED', playerId, method: 'CARD' });
      return { ok: true, game, players, events };
    }

    case 'debt:pay': {
      if (game.phase !== 'DEBT_RESOLUTION' || !game.debt) return fail('INVALID_PHASE', 'No active debt');
      if (game.debt.debtorId !== playerId) return fail('RULE_VIOLATION', 'Not the debtor');
      const debtor = getUltimatePlayer(players, playerId)!;
      if (debtor.cash < game.debt.amountOwed) return fail('INSUFFICIENT_FUNDS', 'Insufficient cash');
      const debt = game.debt;
      debtor.cash -= debt.amountOwed;
      if (debt.creditorId === 'BANK') {
        game.freeParkingPot += debt.amountOwed;
      } else {
        const cred = getUltimatePlayer(players, debt.creditorId);
        if (cred && !cred.bankrupt) cred.cash += debt.amountOwed;
      }
      game.debt = null;
      game.phase = 'TURN_END_READY';
      events.push({
        type: 'DEBT_PAID',
        debtorId: playerId,
        creditorId: debt.creditorId,
        amount: debt.amountOwed,
      });
      return { ok: true, game, players, events };
    }

    case 'debt:declare_bankruptcy': {
      if (game.phase !== 'DEBT_RESOLUTION' || !game.debt) return fail('INVALID_PHASE', 'No active debt');
      if (game.debt.debtorId !== playerId) return fail('RULE_VIOLATION', 'Not the debtor');
      const debtor = getUltimatePlayer(players, playerId)!;
      const debt = game.debt;

      let recipient: UltimatePlayerState | undefined;
      if (debt.creditorId !== 'BANK') {
        recipient = getUltimatePlayer(players, debt.creditorId);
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

      if (checkUltimateWinConditions(game, players, events)) {
        return { ok: true, game, players, events };
      }

      if (debtor.id === game.currentPlayerId) {
        const active = getActiveUltimatePlayers(players, game.turnOrder);
        game.currentPlayerId = active[0]?.id ?? debtor.id;
        game.turnNumber += 1;
        game.consecutiveDoubles = 0;
        game.giftedTimeThisTurnBy = [];
        game.turnDeadlineAt =
          settings.turnTimerSeconds > 0 ? now + settings.turnTimerSeconds * 1000 : null;
        game.phase = 'PRE_ROLL';
      } else {
        game.phase = 'TURN_END_READY';
      }
      return { ok: true, game, players, events };
    }

    case 'trade:propose':
    case 'trade:respond': {
      const adapter: MegaTradeAdapter = {
        normalizeIndex: (i) => getCanonicalDeedIndex(i),
        getSpaceName: (i) => getUltimateSpace(i).name,
        getMortgageValue: (i) => {
          const sp = getUltimateSpace(i);
          return sp.type === 'STREET' ||
            sp.type === 'RAILROAD' ||
            sp.type === 'CAB_COMPANY' ||
            sp.type === 'UTILITY'
            ? sp.mortgageValue
            : 0;
        },
        hasGroupBuildings: (i) => {
          const sp = getUltimateSpace(i);
          return sp.type === 'STREET' ? groupHasBuildings(game, sp.colorGroup) : false;
        },
      };
      if (action.type === 'trade:propose') {
        const tradeId = action.tradeId ?? `utrade_${game.turnNumber}_${game.activeTrades.length}_${now}`;
        const res = proposeMegaTrade(
          game,
          players,
          playerId,
          action.toPlayerId,
          action.offer,
          action.request,
          tradeId,
          now,
          adapter,
        );
        if (!res.ok) return fail(res.code, res.message);
        events.push({
          type: 'TRADE_PROPOSED',
          tradeId,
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
          adapter,
          action.counterOffer,
        );
        if (!res.ok) return fail(res.code, res.message);
        events.push({ type: 'TRADE_RESPONDED', tradeId: res.tradeId, decision: res.decision! });
        return { ok: true, game, players, events };
      }
    }

    case 'turn:end': {
      if (game.currentPlayerId !== playerId) return fail('NOT_YOUR_TURN', 'Not your turn');
      if (game.phase !== 'TURN_END_READY') return fail('INVALID_PHASE', 'Cannot end turn right now');

      const currentPlayer = getUltimatePlayer(players, playerId)!;
      if (game.lastRoll?.isDoubles && !currentPlayer.inJail && game.consecutiveDoubles > 0) {
        game.phase = 'PRE_ROLL';
        return { ok: true, game, players, events };
      }

      const idx = game.turnOrder.indexOf(playerId);
      let nextPlayerId = playerId;
      let wrappedRound = false;
      for (let offset = 1; offset <= game.turnOrder.length; offset++) {
        const candidateIdx = (idx + offset) % game.turnOrder.length;
        if (candidateIdx <= idx && offset > 0) wrappedRound = true;
        const candId = game.turnOrder[candidateIdx]!;
        const cand = getUltimatePlayer(players, candId);
        if (cand && !cand.bankrupt) {
          nextPlayerId = candId;
          break;
        }
      }

      game.currentPlayerId = nextPlayerId;
      game.turnNumber += 1;
      if (wrappedRound) {
        game.roundNumber += 1;
      }

      game.consecutiveDoubles = 0;
      game.lastRoll = null;
      game.pendingTrackSwitch = null;
      game.switchedTrackThisRoll = false;
      game.phase = 'PRE_ROLL';
      game.giftedTimeThisTurnBy = [];
      game.turnDeadlineAt =
        settings.turnTimerSeconds > 0 ? now + settings.turnTimerSeconds * 1000 : null;

      events.push({
        type: 'TURN_ENDED',
        previousPlayerId: playerId,
        nextPlayerId,
        turnNumber: game.turnNumber,
      });

      checkUltimateWinConditions(game, players, events);
      return { ok: true, game, players, events };
    }
  }
}

export { MEGA_ACTION_CARD_BY_ID };
