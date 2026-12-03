import { getSpace } from '../data/index.js';
import type {
  EngineEvent,
  GameState,
  Player,
  PlayerId,
  TradeBundle,
  TradeOffer,
} from '../types/index.js';
import type { SubOpResult } from './buildings.js';
import { appendLog, getPlayer, groupHasBuildings } from './helpers.js';

function validateBundleOwnership(
  game: GameState,
  owner: Player,
  bundle: TradeBundle,
): string | null {
  if (bundle.cash < 0 || !Number.isInteger(bundle.cash)) {
    return 'Trade cash must be a non-negative integer';
  }
  if (owner.cash < bundle.cash) {
    return `${owner.name} does not have $${bundle.cash}`;
  }
  const seen = new Set<number>();
  for (const idx of bundle.propertyIndices) {
    if (seen.has(idx)) {
      return 'Duplicate property in trade bundle';
    }
    seen.add(idx);
    const prop = game.properties[idx];
    if (!prop || prop.ownerId !== owner.id) {
      return `${owner.name} does not own space ${idx}`;
    }
    if (prop.houses > 0) {
      return 'Cannot trade properties with buildings';
    }
    const space = getSpace(idx);
    if (space.type === 'PROPERTY' && groupHasBuildings(game.properties, space.colorGroup)) {
      return `Cannot trade ${space.name} while its color group has buildings`;
    }
  }
  if (bundle.getOutOfJailChance && !owner.getOutOfJailChance) {
    return `${owner.name} does not hold a Chance Get Out of Jail Free card`;
  }
  if (bundle.getOutOfJailChest && !owner.getOutOfJailChest) {
    return `${owner.name} does not hold a Community Chest Get Out of Jail Free card`;
  }
  return null;
}

function bundleMortgageSum(bundle: TradeBundle): number {
  let sum = 0;
  for (const idx of bundle.propertyIndices) {
    const space = getSpace(idx);
    if (space.type === 'PROPERTY' || space.type === 'RAILROAD' || space.type === 'UTILITY') {
      sum += space.mortgageValue;
    }
  }
  return sum;
}

function checkAntiDumping(
  game: GameState,
  fromPlayerId: PlayerId,
  toPlayerId: PlayerId,
  offer: TradeBundle,
  request: TradeBundle,
): string | null {
  if (game.phase !== 'DEBT_RESOLUTION' || !game.debt) {
    return null;
  }
  const debtorId = game.debt.debtorId;
  if (fromPlayerId !== debtorId && toPlayerId !== debtorId) {
    return null;
  }

  const debtorGave = fromPlayerId === debtorId ? offer : request;
  const debtorGot = fromPlayerId === debtorId ? request : offer;

  const netCashToDebtor = debtorGot.cash - debtorGave.cash;
  const gaveMortgageVal = bundleMortgageSum(debtorGave);
  const gotMortgageVal = bundleMortgageSum(debtorGot);

  if (netCashToDebtor <= 0 || netCashToDebtor + gotMortgageVal < gaveMortgageVal) {
    return 'Anti-dumping rule: debtor in debt resolution cannot trade away assets below mortgage value';
  }
  return null;
}

export function proposeTrade(
  game: GameState,
  players: readonly Player[],
  fromPlayerId: PlayerId,
  toPlayerId: PlayerId,
  offer: TradeBundle,
  request: TradeBundle,
  tradeId: string,
  now: number,
): SubOpResult {
  if (game.phase === 'AUCTION' || game.phase === 'GAME_OVER') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot propose trades in current phase' };
  }
  if (fromPlayerId === toPlayerId) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Cannot trade with yourself' };
  }

  const fromPlayer = getPlayer(players, fromPlayerId);
  const toPlayer = getPlayer(players, toPlayerId);
  if (!fromPlayer || fromPlayer.bankrupt || !toPlayer || toPlayer.bankrupt) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Both trade participants must be active' };
  }

  const offerErr = validateBundleOwnership(game, fromPlayer, offer);
  if (offerErr) {
    return { ok: false, code: 'RULE_VIOLATION', message: offerErr };
  }
  const reqErr = validateBundleOwnership(game, toPlayer, request);
  if (reqErr) {
    return { ok: false, code: 'RULE_VIOLATION', message: reqErr };
  }

  const dumpErr = checkAntiDumping(game, fromPlayerId, toPlayerId, offer, request);
  if (dumpErr) {
    return { ok: false, code: 'RULE_VIOLATION', message: dumpErr };
  }

  const trade: TradeOffer = {
    id: tradeId,
    fromPlayerId,
    toPlayerId,
    offer: { ...offer, propertyIndices: [...offer.propertyIndices] },
    request: { ...request, propertyIndices: [...request.propertyIndices] },
    status: 'PENDING',
    createdAt: now,
  };

  game.activeTrades.push(trade);

  appendLog(game, {
    timestamp: now,
    type: 'TRADE',
    actorId: fromPlayerId,
    message: `${fromPlayer.name} proposed a trade to ${toPlayer.name}`,
  });

  return {
    ok: true,
    events: [{ type: 'TRADE_PROPOSED', tradeId, fromPlayerId, toPlayerId }],
  };
}

export function respondTrade(
  game: GameState,
  players: readonly Player[],
  playerId: PlayerId,
  tradeId: string,
  decision: 'ACCEPT' | 'REJECT' | 'CANCEL' | 'COUNTER',
  now: number,
  counterOffer?: { offer: TradeBundle; request: TradeBundle },
): SubOpResult {
  if (game.phase === 'AUCTION' || game.phase === 'GAME_OVER') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot respond to trades in current phase' };
  }

  const trade = game.activeTrades.find((t) => t.id === tradeId && t.status === 'PENDING');
  if (!trade) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Pending trade not found' };
  }

  if (decision === 'CANCEL') {
    if (trade.fromPlayerId !== playerId) {
      return { ok: false, code: 'RULE_VIOLATION', message: 'Only the proposer can cancel a trade' };
    }
    trade.status = 'CANCELLED';
    return { ok: true, events: [{ type: 'TRADE_RESPONDED', tradeId, decision }] };
  }

  if (trade.toPlayerId !== playerId) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Only the recipient can accept or reject this trade' };
  }

  if (decision === 'REJECT') {
    trade.status = 'REJECTED';
    return { ok: true, events: [{ type: 'TRADE_RESPONDED', tradeId, decision }] };
  }

  if (decision === 'COUNTER') {
    if (!counterOffer) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Counter-offer payload is required' };
    }
    const counterId = `trade_${game.turnNumber}_${game.activeTrades.length}_${now}`;
    const propRes = proposeTrade(
      game,
      players,
      playerId,
      trade.fromPlayerId,
      counterOffer.offer,
      counterOffer.request,
      counterId,
      now,
    );
    if (!propRes.ok) {
      return propRes;
    }
    trade.status = 'REJECTED';
    return {
      ok: true,
      events: [
        { type: 'TRADE_RESPONDED', tradeId, decision: 'COUNTER', counterTradeId: counterId },
        ...propRes.events,
      ],
    };
  }

  const fromPlayer = getPlayer(players, trade.fromPlayerId);
  const toPlayer = getPlayer(players, trade.toPlayerId);
  if (!fromPlayer || fromPlayer.bankrupt || !toPlayer || toPlayer.bankrupt) {
    trade.status = 'EXPIRED';
    return { ok: false, code: 'RULE_VIOLATION', message: 'Trade participant is no longer active' };
  }

  const offerErr = validateBundleOwnership(game, fromPlayer, trade.offer);
  if (offerErr) {
    trade.status = 'EXPIRED';
    return { ok: false, code: 'RULE_VIOLATION', message: offerErr };
  }
  const reqErr = validateBundleOwnership(game, toPlayer, trade.request);
  if (reqErr) {
    trade.status = 'EXPIRED';
    return { ok: false, code: 'RULE_VIOLATION', message: reqErr };
  }

  const dumpErr = checkAntiDumping(game, trade.fromPlayerId, trade.toPlayerId, trade.offer, trade.request);
  if (dumpErr) {
    return { ok: false, code: 'RULE_VIOLATION', message: dumpErr };
  }

  // Execute asset transfers
  fromPlayer.cash = fromPlayer.cash - trade.offer.cash + trade.request.cash;
  toPlayer.cash = toPlayer.cash - trade.request.cash + trade.offer.cash;

  for (const idx of trade.offer.propertyIndices) {
    game.properties[idx]!.ownerId = toPlayer.id;
  }
  for (const idx of trade.request.propertyIndices) {
    game.properties[idx]!.ownerId = fromPlayer.id;
  }

  if (trade.offer.getOutOfJailChance) {
    fromPlayer.getOutOfJailChance = false;
    toPlayer.getOutOfJailChance = true;
  }
  if (trade.offer.getOutOfJailChest) {
    fromPlayer.getOutOfJailChest = false;
    toPlayer.getOutOfJailChest = true;
  }
  if (trade.request.getOutOfJailChance) {
    toPlayer.getOutOfJailChance = false;
    fromPlayer.getOutOfJailChance = true;
  }
  if (trade.request.getOutOfJailChest) {
    toPlayer.getOutOfJailChest = false;
    fromPlayer.getOutOfJailChest = true;
  }

  trade.status = 'ACCEPTED';

  const events: EngineEvent[] = [{ type: 'TRADE_RESPONDED', tradeId, decision: 'ACCEPT' }];

  appendLog(game, {
    timestamp: now,
    type: 'TRADE',
    actorId: toPlayer.id,
    message: `${toPlayer.name} accepted ${fromPlayer.name}'s trade`,
  });

  return { ok: true, events };
}
