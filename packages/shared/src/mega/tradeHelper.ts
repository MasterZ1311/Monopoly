import type { ErrorCode, PlayerId, SpaceIndex } from '../types/common.js';
import type {
  GameLogEntry,
  Player,
  TradeBundle,
  TradeOffer,
} from '../types/game.js';

export interface MegaTradePropertyState {
  spaceIndex: SpaceIndex;
  ownerId: PlayerId | null;
  houses: number;
  mortgaged: boolean;
}

export interface MegaTradeGameView {
  phase: string;
  turnNumber: number;
  activeTrades: TradeOffer[];
  debt: { debtorId: PlayerId } | null;
  properties: Record<SpaceIndex, MegaTradePropertyState>;
  log: GameLogEntry[];
}

export interface MegaTradeAdapter {
  normalizeIndex(spaceIndex: SpaceIndex): SpaceIndex;
  getSpaceName(spaceIndex: SpaceIndex): string;
  getMortgageValue(spaceIndex: SpaceIndex): number;
  hasGroupBuildings(spaceIndex: SpaceIndex): boolean;
}

export type MegaTradeOpResult =
  | { ok: true; tradeId: string; decision?: 'ACCEPT' | 'REJECT' | 'CANCEL' | 'COUNTER' }
  | { ok: false; code: ErrorCode; message: string };

function validateBundleOwnership(
  game: MegaTradeGameView,
  owner: Player,
  bundle: TradeBundle,
  adapter: MegaTradeAdapter,
): string | null {
  if (bundle.cash < 0 || !Number.isInteger(bundle.cash)) {
    return 'Trade cash must be a non-negative integer';
  }
  if (owner.cash < bundle.cash) {
    return `${owner.name} does not have $${bundle.cash}`;
  }
  const seen = new Set<number>();
  for (const rawIdx of bundle.propertyIndices) {
    const idx = adapter.normalizeIndex(rawIdx);
    if (seen.has(idx)) {
      return 'Duplicate property in trade bundle';
    }
    seen.add(idx);
    const prop = game.properties[idx];
    if (!prop || prop.ownerId !== owner.id) {
      return `${owner.name} does not own ${adapter.getSpaceName(idx)}`;
    }
    if (prop.houses > 0) {
      return 'Cannot trade properties with buildings';
    }
    if (adapter.hasGroupBuildings(idx)) {
      return `Cannot trade ${adapter.getSpaceName(idx)} while its group has buildings`;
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

function bundleMortgageSum(bundle: TradeBundle, adapter: MegaTradeAdapter): number {
  let sum = 0;
  for (const rawIdx of bundle.propertyIndices) {
    sum += adapter.getMortgageValue(adapter.normalizeIndex(rawIdx));
  }
  return sum;
}

function checkAntiDumping(
  game: MegaTradeGameView,
  fromPlayerId: PlayerId,
  toPlayerId: PlayerId,
  offer: TradeBundle,
  request: TradeBundle,
  adapter: MegaTradeAdapter,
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
  const gaveMortgageVal = bundleMortgageSum(debtorGave, adapter);
  const gotMortgageVal = bundleMortgageSum(debtorGot, adapter);

  if (netCashToDebtor <= 0 || netCashToDebtor + gotMortgageVal < gaveMortgageVal) {
    return 'Anti-dumping rule: debtor in debt resolution cannot trade away assets below mortgage value';
  }
  return null;
}

export function proposeMegaTrade(
  game: MegaTradeGameView,
  players: readonly Player[],
  fromPlayerId: PlayerId,
  toPlayerId: PlayerId,
  offer: TradeBundle,
  request: TradeBundle,
  tradeId: string,
  now: number,
  adapter: MegaTradeAdapter,
): MegaTradeOpResult {
  if (game.phase === 'AUCTION' || game.phase === 'GAME_OVER') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot propose trades in current phase' };
  }
  if (fromPlayerId === toPlayerId) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Cannot trade with yourself' };
  }

  const fromPlayer = players.find((p) => p.id === fromPlayerId);
  const toPlayer = players.find((p) => p.id === toPlayerId);
  if (!fromPlayer || fromPlayer.bankrupt || !toPlayer || toPlayer.bankrupt) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Both trade participants must be active' };
  }

  const offerErr = validateBundleOwnership(game, fromPlayer, offer, adapter);
  if (offerErr) return { ok: false, code: 'RULE_VIOLATION', message: offerErr };

  const reqErr = validateBundleOwnership(game, toPlayer, request, adapter);
  if (reqErr) return { ok: false, code: 'RULE_VIOLATION', message: reqErr };

  const dumpErr = checkAntiDumping(game, fromPlayerId, toPlayerId, offer, request, adapter);
  if (dumpErr) return { ok: false, code: 'RULE_VIOLATION', message: dumpErr };

  const trade: TradeOffer = {
    id: tradeId,
    fromPlayerId,
    toPlayerId,
    offer: {
      ...offer,
      propertyIndices: offer.propertyIndices.map((idx) => adapter.normalizeIndex(idx)),
    },
    request: {
      ...request,
      propertyIndices: request.propertyIndices.map((idx) => adapter.normalizeIndex(idx)),
    },
    status: 'PENDING',
    createdAt: now,
  };
  game.activeTrades.push(trade);
  game.log.push({
    id: `mlog_${game.log.length}_${now}`,
    timestamp: now,
    type: 'TRADE',
    actorId: fromPlayerId,
    message: `${fromPlayer.name} proposed a trade to ${toPlayer.name}`,
  });

  return { ok: true, tradeId };
}

export function respondMegaTrade(
  game: MegaTradeGameView,
  players: readonly Player[],
  playerId: PlayerId,
  tradeId: string,
  decision: 'ACCEPT' | 'REJECT' | 'CANCEL' | 'COUNTER',
  now: number,
  adapter: MegaTradeAdapter,
  counterOffer?: { offer: TradeBundle; request: TradeBundle },
): MegaTradeOpResult {
  if (game.phase === 'AUCTION' || game.phase === 'GAME_OVER') {
    return { ok: false, code: 'INVALID_PHASE', message: 'Cannot respond to trades in current phase' };
  }

  const trade = game.activeTrades.find((t) => t.id === tradeId && t.status === 'PENDING');
  if (!trade) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Pending trade not found' };
  }

  if (decision === 'CANCEL') {
    if (trade.fromPlayerId !== playerId) {
      return { ok: false, code: 'RULE_VIOLATION', message: 'Only proposer can cancel' };
    }
    trade.status = 'CANCELLED';
    return { ok: true, tradeId, decision };
  }

  if (trade.toPlayerId !== playerId) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Only recipient can respond' };
  }

  if (decision === 'REJECT') {
    trade.status = 'REJECTED';
    return { ok: true, tradeId, decision };
  }

  if (decision === 'COUNTER') {
    if (!counterOffer) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'Counter-offer payload is required' };
    }
    const counterId = `mtrade_${game.turnNumber}_${game.activeTrades.length}_${now}`;
    const counterRes = proposeMegaTrade(
      game,
      players,
      playerId,
      trade.fromPlayerId,
      counterOffer.offer,
      counterOffer.request,
      counterId,
      now,
      adapter,
    );
    if (!counterRes.ok) return counterRes;
    trade.status = 'REJECTED';
    return { ok: true, tradeId: counterId, decision: 'COUNTER' };
  }

  const fromPlayer = players.find((p) => p.id === trade.fromPlayerId);
  const toPlayer = players.find((p) => p.id === trade.toPlayerId);
  if (!fromPlayer || fromPlayer.bankrupt || !toPlayer || toPlayer.bankrupt) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Both trade participants must be active' };
  }

  const offerErr = validateBundleOwnership(game, fromPlayer, trade.offer, adapter);
  if (offerErr) return { ok: false, code: 'RULE_VIOLATION', message: offerErr };
  const reqErr = validateBundleOwnership(game, toPlayer, trade.request, adapter);
  if (reqErr) return { ok: false, code: 'RULE_VIOLATION', message: reqErr };
  const dumpErr = checkAntiDumping(
    game,
    trade.fromPlayerId,
    trade.toPlayerId,
    trade.offer,
    trade.request,
    adapter,
  );
  if (dumpErr) return { ok: false, code: 'RULE_VIOLATION', message: dumpErr };

  fromPlayer.cash = fromPlayer.cash - trade.offer.cash + trade.request.cash;
  toPlayer.cash = toPlayer.cash - trade.request.cash + trade.offer.cash;

  for (const rawIdx of trade.offer.propertyIndices) {
    const idx = adapter.normalizeIndex(rawIdx);
    const prop = game.properties[idx];
    if (prop) prop.ownerId = toPlayer.id;
  }
  for (const rawIdx of trade.request.propertyIndices) {
    const idx = adapter.normalizeIndex(rawIdx);
    const prop = game.properties[idx];
    if (prop) prop.ownerId = fromPlayer.id;
  }

  if (trade.offer.getOutOfJailChance) {
    fromPlayer.getOutOfJailChance = false;
    toPlayer.getOutOfJailChance = true;
  }
  if (trade.request.getOutOfJailChance) {
    toPlayer.getOutOfJailChance = false;
    fromPlayer.getOutOfJailChance = true;
  }
  if (trade.offer.getOutOfJailChest) {
    fromPlayer.getOutOfJailChest = false;
    toPlayer.getOutOfJailChest = true;
  }
  if (trade.request.getOutOfJailChest) {
    toPlayer.getOutOfJailChest = false;
    fromPlayer.getOutOfJailChest = true;
  }

  trade.status = 'ACCEPTED';
  game.log.push({
    id: `mlog_${game.log.length}_${now}`,
    timestamp: now,
    type: 'TRADE',
    actorId: playerId,
    message: `${toPlayer.name} accepted trade with ${fromPlayer.name}`,
  });

  return { ok: true, tradeId: trade.id, decision: 'ACCEPT' };
}
