import { getSpace } from '../data/index.js';
import type {
  EngineEvent,
  GameState,
  Player,
  PlayerId,
  RoomSettings,
  SpaceIndex,
} from '../types/index.js';
import type { SubOpResult } from './buildings.js';
import { appendLog, getActivePlayers, getPlayer } from './helpers.js';

export function startAuction(
  game: GameState,
  players: readonly Player[],
  spaceIndex: SpaceIndex,
  settings: RoomSettings,
  now: number,
): EngineEvent[] {
  const active = getActivePlayers(players, game.turnOrder);
  const activeIds = active.map((p) => p.id);

  game.auction = {
    spaceIndex,
    highestBid: 0,
    highestBidderId: null,
    activeBidderIds: activeIds,
    passedPlayerIds: [],
    endsAt: now + settings.auctionTimerSeconds * 1000,
  };
  game.phase = 'AUCTION';

  const space = getSpace(spaceIndex);
  appendLog(game, {
    timestamp: now,
    type: 'AUCTION',
    message: `Auction started for ${space.name}`,
  });

  return [{ type: 'AUCTION_STARTED', spaceIndex }];
}

function finalizeAuction(
  game: GameState,
  players: readonly Player[],
  now: number,
): EngineEvent[] {
  const auction = game.auction;
  if (!auction) return [];

  const events: EngineEvent[] = [];
  const space = getSpace(auction.spaceIndex);

  if (auction.highestBidderId && auction.highestBid > 0) {
    const winner = getPlayer(players, auction.highestBidderId);
    const prop = game.properties[auction.spaceIndex];
    if (winner && prop) {
      winner.cash -= auction.highestBid;
      prop.ownerId = winner.id;
      appendLog(game, {
        timestamp: now,
        type: 'AUCTION',
        actorId: winner.id,
        message: `${winner.name} won ${space.name} at auction for $${auction.highestBid}`,
      });
    }
    events.push({
      type: 'AUCTION_ENDED',
      spaceIndex: auction.spaceIndex,
      winnerId: auction.highestBidderId,
      amount: auction.highestBid,
    });
  } else {
    appendLog(game, {
      timestamp: now,
      type: 'AUCTION',
      message: `Auction for ${space.name} ended with no bids`,
    });
    events.push({
      type: 'AUCTION_ENDED',
      spaceIndex: auction.spaceIndex,
      winnerId: null,
      amount: 0,
    });
  }

  game.auction = null;
  game.phase = 'TURN_END_READY';
  return events;
}

export function placeAuctionBid(
  game: GameState,
  players: readonly Player[],
  playerId: PlayerId,
  amount: number,
  settings: RoomSettings,
  now: number,
): SubOpResult {
  if (game.phase !== 'AUCTION' || !game.auction) {
    return { ok: false, code: 'INVALID_PHASE', message: 'No active auction' };
  }

  const auction = game.auction;
  if (!auction.activeBidderIds.includes(playerId)) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'You have already passed or are not in this auction' };
  }

  const player = getPlayer(players, playerId);
  if (!player || player.bankrupt) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'Player is not active' };
  }

  if (!Number.isInteger(amount) || amount <= auction.highestBid) {
    return {
      ok: false,
      code: 'RULE_VIOLATION',
      message: `Bid must be greater than $${auction.highestBid}`,
    };
  }

  if (amount > player.cash) {
    return { ok: false, code: 'INSUFFICIENT_FUNDS', message: 'Bid exceeds your available cash' };
  }

  auction.highestBid = amount;
  auction.highestBidderId = playerId;
  auction.endsAt = now + settings.auctionTimerSeconds * 1000;

  const events: EngineEvent[] = [
    { type: 'AUCTION_BID', playerId, amount, spaceIndex: auction.spaceIndex },
  ];

  // If everyone else already passed, winner is immediately decided
  if (auction.activeBidderIds.length === 1) {
    events.push(...finalizeAuction(game, players, now));
  }

  return { ok: true, events };
}

export function passAuction(
  game: GameState,
  players: readonly Player[],
  playerId: PlayerId,
  now: number,
): SubOpResult {
  if (game.phase !== 'AUCTION' || !game.auction) {
    return { ok: false, code: 'INVALID_PHASE', message: 'No active auction' };
  }

  const auction = game.auction;
  if (!auction.activeBidderIds.includes(playerId)) {
    return { ok: false, code: 'RULE_VIOLATION', message: 'You are not an active bidder' };
  }

  auction.activeBidderIds = auction.activeBidderIds.filter((id) => id !== playerId);
  auction.passedPlayerIds.push(playerId);

  const events: EngineEvent[] = [
    { type: 'AUCTION_PASSED', playerId, spaceIndex: auction.spaceIndex },
  ];

  const onlyHighestBidderLeft =
    auction.activeBidderIds.length === 1 &&
    auction.highestBidderId !== null &&
    auction.activeBidderIds[0] === auction.highestBidderId;

  if (auction.activeBidderIds.length === 0 || onlyHighestBidderLeft) {
    events.push(...finalizeAuction(game, players, now));
  }

  return { ok: true, events };
}

export function timeoutAuction(
  game: GameState,
  players: readonly Player[],
  now: number,
): SubOpResult {
  if (game.phase !== 'AUCTION' || !game.auction) {
    return { ok: false, code: 'INVALID_PHASE', message: 'No active auction' };
  }

  const events = finalizeAuction(game, players, now);
  return { ok: true, events };
}
