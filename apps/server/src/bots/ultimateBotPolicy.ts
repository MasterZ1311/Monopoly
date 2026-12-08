import {
  ULTIMATE_BOARD_SPACES,
  ULTIMATE_BONUS_INDEX,
  ULTIMATE_COLOR_GROUPS,
  ULTIMATE_COLOR_GROUP_LIST,
  ULTIMATE_GO_INDEX,
  ULTIMATE_PAY_DAY_INDEX,
  ULTIMATE_PURCHASABLE_INDICES,
  ULTIMATE_RAILROAD_DEED_INDICES,
  ULTIMATE_STOCK_EXCHANGE_INDEX,
  canBuildInUltimateGroup,
  computeUltimatePlayerNetWorth,
  getCanonicalDeedIndex,
  getTrackBounds,
  getUltimateSpace,
  getUltimateTrackForIndex,
  hasFullUltimateMonopoly,
} from '@monopoly/shared';
import type {
  PlayerId,
  RoomSettings,
  SpaceIndex,
  TradeBundle,
  TradeOffer,
  UltimateAction,
  UltimateColorGroup,
  UltimateGameState,
  UltimatePlayerState,
} from '@monopoly/shared';
import type { BotDifficulty } from './botPolicy.js';

const ULTIMATE_JAIL_BAIL = 50;
const ULTIMATE_DEPOT_COST = 100;

function getUltimatePlayer(
  players: readonly UltimatePlayerState[],
  id: PlayerId,
): UltimatePlayerState | undefined {
  return players.find((p) => p.id === id);
}

function areTeammates(
  game: UltimateGameState,
  a: UltimatePlayerState,
  b: UltimatePlayerState,
): boolean {
  return game.teamsEnabled && a.teamId !== null && a.teamId === b.teamId;
}

function groupHasBuildings(game: UltimateGameState, colorGroup: UltimateColorGroup): boolean {
  return ULTIMATE_COLOR_GROUPS[colorGroup].some((idx) => (game.properties[idx]?.houses ?? 0) > 0);
}

function groupHasMortgaged(game: UltimateGameState, colorGroup: UltimateColorGroup): boolean {
  return ULTIMATE_COLOR_GROUPS[colorGroup].some((idx) => game.properties[idx]?.mortgaged === true);
}

function wouldCompleteUltimateGroup(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  player: UltimatePlayerState,
  spaceIndex: SpaceIndex,
): boolean {
  const space = getUltimateSpace(spaceIndex);
  if (space.type !== 'STREET') return false;
  return ULTIMATE_COLOR_GROUPS[space.colorGroup].every((idx) => {
    if (idx === spaceIndex) return true;
    const ownerId = game.properties[idx]?.ownerId;
    if (!ownerId) return false;
    if (ownerId === player.id) return true;
    const owner = getUltimatePlayer(players, ownerId);
    return owner ? areTeammates(game, player, owner) : false;
  });
}

function wouldBlockOpponentUltimateGroup(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  bot: UltimatePlayerState,
  spaceIndex: SpaceIndex,
): boolean {
  const space = getUltimateSpace(spaceIndex);
  if (space.type !== 'STREET') return false;
  const others = ULTIMATE_COLOR_GROUPS[space.colorGroup].filter((idx) => idx !== spaceIndex);
  if (others.length === 0) return false;
  const firstOwnerId = game.properties[others[0]!]?.ownerId;
  if (!firstOwnerId || firstOwnerId === bot.id) return false;
  const firstOwner = getUltimatePlayer(players, firstOwnerId);
  if (firstOwner && areTeammates(game, bot, firstOwner)) return false;
  return others.every((idx) => game.properties[idx]?.ownerId === firstOwnerId);
}

function countUnownedUltimateProperties(game: UltimateGameState): number {
  let count = 0;
  for (const idx of ULTIMATE_PURCHASABLE_INDICES) {
    if (!game.properties[idx]?.ownerId) count += 1;
  }
  return count;
}

function computeUltimateLiquidationValue(
  game: UltimateGameState,
  player: UltimatePlayerState,
): number {
  let total = player.cash;
  for (const prop of Object.values(game.properties)) {
    if (prop.ownerId !== player.id) continue;
    const space = getUltimateSpace(prop.spaceIndex);
    if (space.type === 'STREET') {
      total += prop.houses * Math.floor(space.houseCost / 2);
      if (!prop.mortgaged) total += space.mortgageValue;
    } else if (
      space.type === 'RAILROAD' ||
      space.type === 'CAB_COMPANY' ||
      space.type === 'UTILITY'
    ) {
      if (!prop.mortgaged) total += space.mortgageValue;
    }
  }
  return total;
}

function scoreUltimateBundle(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  bundle: TradeBundle,
  evaluator: UltimatePlayerState,
): number {
  let score = bundle.cash;
  if (bundle.getOutOfJailChance) score += 50;
  if (bundle.getOutOfJailChest) score += 50;

  for (const rawIdx of bundle.propertyIndices) {
    const idx = getCanonicalDeedIndex(rawIdx);
    const space = getUltimateSpace(idx);
    const prop = game.properties[idx];
    if (
      space.type !== 'STREET' &&
      space.type !== 'RAILROAD' &&
      space.type !== 'CAB_COMPANY' &&
      space.type !== 'UTILITY'
    ) {
      continue;
    }
    const base = prop?.mortgaged ? space.mortgageValue : space.price;
    if (space.type === 'STREET') {
      if (wouldCompleteUltimateGroup(game, players, evaluator, idx)) {
        score += base * 2.0;
      } else {
        score += base;
      }
    } else if (space.type === 'RAILROAD') {
      score += base * 1.25;
    } else {
      score += base;
    }
  }
  return score;
}

function evaluateUltimateTrade(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  trade: TradeOffer,
  bot: UltimatePlayerState,
  difficulty: BotDifficulty,
): 'ACCEPT' | 'REJECT' {
  const fromPlayer = getUltimatePlayer(players, trade.fromPlayerId);
  if (!fromPlayer || fromPlayer.bankrupt) return 'REJECT';
  const receiveVal = scoreUltimateBundle(game, players, trade.offer, bot);
  const giveVal = scoreUltimateBundle(game, players, trade.request, bot);

  if (areTeammates(game, bot, fromPlayer)) {
    const teammateGetsMonopoly = trade.request.propertyIndices.some((idx) =>
      wouldCompleteUltimateGroup(game, players, fromPlayer, getCanonicalDeedIndex(idx)),
    );
    if (teammateGetsMonopoly) return 'ACCEPT';
    return receiveVal >= giveVal * 0.7 ? 'ACCEPT' : 'REJECT';
  }
  if (difficulty === 'EASY') {
    return receiveVal >= giveVal * 0.9 ? 'ACCEPT' : 'REJECT';
  }
  const opponentGetsMonopoly = trade.request.propertyIndices.some((idx) =>
    wouldCompleteUltimateGroup(game, players, fromPlayer, getCanonicalDeedIndex(idx)),
  );
  const botGetsMonopoly = trade.offer.propertyIndices.some((idx) =>
    wouldCompleteUltimateGroup(game, players, bot, getCanonicalDeedIndex(idx)),
  );
  if (opponentGetsMonopoly && !botGetsMonopoly) {
    return receiveVal >= giveVal * 2.0 ? 'ACCEPT' : 'REJECT';
  }
  return receiveVal >= giveVal * 1.1 ? 'ACCEPT' : 'REJECT';
}

function decideUltimateAuction(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  bot: UltimatePlayerState,
  difficulty: BotDifficulty,
): UltimateAction | null {
  const auction = game.auction;
  if (!auction || !auction.activeBidderIds.includes(bot.id)) return null;
  if (auction.highestBidderId === bot.id) return null;

  const space = getUltimateSpace(auction.spaceIndex);
  if (
    space.type !== 'STREET' &&
    space.type !== 'RAILROAD' &&
    space.type !== 'CAB_COMPANY' &&
    space.type !== 'UTILITY'
  ) {
    return { type: 'auction:pass' };
  }

  let maxVal: number;
  if (difficulty === 'EASY') {
    maxVal = Math.min(Math.max(0, bot.cash - 100), Math.floor(space.price * 0.85));
  } else {
    let mult = 1.05;
    if (wouldCompleteUltimateGroup(game, players, bot, space.index)) mult = 1.5;
    else if (wouldBlockOpponentUltimateGroup(game, players, bot, space.index)) mult = 1.3;
    const reserve = wouldCompleteUltimateGroup(game, players, bot, space.index) ? 75 : 150;
    maxVal = Math.min(Math.max(0, bot.cash - reserve), Math.floor(space.price * mult));
  }

  const minNext = auction.highestBid + 1;
  if (maxVal < minNext || bot.cash < minNext) {
    return { type: 'auction:pass' };
  }

  let bid: number;
  if (auction.highestBid === 0) {
    bid = Math.min(maxVal, Math.max(10, Math.floor(space.price * 0.35)));
    if (bid < 1) bid = 1;
  } else {
    const step = space.price >= 250 ? 25 : 10;
    bid = auction.highestBid + step <= maxVal ? auction.highestBid + step : minNext;
  }

  if (bid > bot.cash || bid <= auction.highestBid) {
    return { type: 'auction:pass' };
  }
  return { type: 'auction:bid', amount: bid };
}

function decideUltimateDebt(
  game: UltimateGameState,
  bot: UltimatePlayerState,
  settings: RoomSettings,
): UltimateAction {
  const debt = game.debt;
  if (!debt || debt.debtorId !== bot.id) return { type: 'debt:declare_bankruptcy' };
  if (bot.cash >= debt.amountOwed) return { type: 'debt:pay' };
  if (computeUltimateLiquidationValue(game, bot) < debt.amountOwed) {
    return { type: 'debt:declare_bankruptcy' };
  }

  const mortgageCandidates: Array<{ spaceIndex: SpaceIndex; priority: number }> = [];
  for (const idx of ULTIMATE_PURCHASABLE_INDICES) {
    const prop = game.properties[idx];
    if (!prop || prop.ownerId !== bot.id || prop.mortgaged) continue;
    const space = getUltimateSpace(idx);
    if (space.type === 'STREET') {
      if (groupHasBuildings(game, space.colorGroup)) continue;
      mortgageCandidates.push({ spaceIndex: idx, priority: 1 });
    } else if (space.type === 'UTILITY') {
      mortgageCandidates.push({ spaceIndex: idx, priority: 2 });
    } else {
      mortgageCandidates.push({ spaceIndex: idx, priority: 3 });
    }
  }
  if (mortgageCandidates.length > 0) {
    mortgageCandidates.sort((a, b) => a.priority - b.priority || a.spaceIndex - b.spaceIndex);
    return { type: 'property:mortgage', spaceIndex: mortgageCandidates[0]!.spaceIndex };
  }

  for (const idx of ULTIMATE_PURCHASABLE_INDICES) {
    const prop = game.properties[idx];
    if (!prop || prop.ownerId !== bot.id || prop.houses <= 0) continue;
    const sp = getUltimateSpace(idx);
    if (sp.type !== 'STREET') continue;
    if (settings.evenBuildRule) {
      const ownedGroup = ULTIMATE_COLOR_GROUPS[sp.colorGroup].filter(
        (gIdx) => game.properties[gIdx]?.ownerId === bot.id,
      );
      const maxH = Math.max(...ownedGroup.map((gIdx) => game.properties[gIdx]?.houses ?? 0));
      if (prop.houses !== maxH) continue;
    }
    if (!settings.unlimitedBuildings) {
      if (prop.houses === 6 && game.bankHotels < 1) continue;
      if (prop.houses === 5 && game.bankHouses < 4) continue;
    }
    return { type: 'build:sell_house', spaceIndex: idx };
  }

  return { type: 'debt:declare_bankruptcy' };
}

function findBestUnownedUltimateSpace(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  bot: UltimatePlayerState,
): SpaceIndex {
  for (const idx of ULTIMATE_PURCHASABLE_INDICES) {
    if (game.properties[idx]?.ownerId) continue;
    const space = getUltimateSpace(idx);
    if (
      space.type === 'STREET' &&
      bot.cash >= space.price + 100 &&
      wouldCompleteUltimateGroup(game, players, bot, idx)
    ) {
      return idx;
    }
  }
  let bestIdx: SpaceIndex | null = null;
  let bestPrice = -1;
  for (const idx of ULTIMATE_PURCHASABLE_INDICES) {
    if (game.properties[idx]?.ownerId) continue;
    const space = getUltimateSpace(idx);
    if (
      (space.type === 'STREET' || space.type === 'RAILROAD' || space.type === 'CAB_COMPANY') &&
      bot.cash >= space.price + 100 &&
      space.price > bestPrice
    ) {
      bestPrice = space.price;
      bestIdx = idx;
    }
  }
  if (bestIdx !== null) return bestIdx;
  if (game.freeParkingPot >= 400) return 78;
  const track = getUltimateTrackForIndex(bot.position);
  return track === 'OUTER' ? ULTIMATE_PAY_DAY_INDEX : track === 'INNER' ? ULTIMATE_BONUS_INDEX : ULTIMATE_GO_INDEX;
}

function decidePreRollUltimate(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  bot: UltimatePlayerState,
  difficulty: BotDifficulty,
): UltimateAction {
  if (bot.inJail) {
    if (bot.getOutOfJailChance) return { type: 'jail:use_card', deck: 'CHANCE' };
    if (bot.getOutOfJailChest) return { type: 'jail:use_card', deck: 'COMMUNITY_CHEST' };
    const unowned = countUnownedUltimateProperties(game);
    const threshold = difficulty === 'EASY' ? 300 : 200;
    if (bot.cash >= threshold && (difficulty === 'EASY' ? bot.jailTurns === 0 : unowned > 15)) {
      if (bot.cash >= ULTIMATE_JAIL_BAIL) {
        return { type: 'jail:pay_fine' };
      }
    }
    return { type: 'game:roll_dice' };
  }

  if (bot.subwayPending) {
    return {
      type: 'ultimate:use_subway',
      targetSpaceIndex: findBestUnownedUltimateSpace(game, players, bot),
    };
  }

  if (difficulty === 'BALANCED' && bot.busTickets > 0) {
    const track = getUltimateTrackForIndex(bot.position);
    const { start, length } = getTrackBounds(track);
    const rel = bot.position - start;
    for (let steps = 1; steps <= 6; steps++) {
      const target = start + ((rel + bot.moveDirection * steps + length) % length);
      const deedIdx = getCanonicalDeedIndex(target);
      const prop = game.properties[deedIdx];
      if (prop && !prop.ownerId) {
        const space = getUltimateSpace(target);
        if (
          space.type === 'STREET' &&
          bot.cash >= space.price + 100 &&
          wouldCompleteUltimateGroup(game, players, bot, target)
        ) {
          return { type: 'mega:use_bus_ticket', targetSteps: steps };
        }
      }
    }
  }

  return { type: 'game:roll_dice' };
}

function decideTurnEndUltimate(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  bot: UltimatePlayerState,
  settings: RoomSettings,
  difficulty: BotDifficulty,
): UltimateAction {
  if (difficulty === 'BALANCED') {
    for (const idx of ULTIMATE_PURCHASABLE_INDICES) {
      const prop = game.properties[idx];
      if (!prop || prop.ownerId !== bot.id || !prop.mortgaged) continue;
      const space = getUltimateSpace(idx);
      if (
        space.type !== 'STREET' &&
        space.type !== 'RAILROAD' &&
        space.type !== 'CAB_COMPANY' &&
        space.type !== 'UTILITY'
      ) {
        continue;
      }
      const cost = space.mortgageValue + Math.ceil(space.mortgageValue * 0.1);
      if (bot.cash >= cost + 300) {
        return { type: 'property:unmortgage', spaceIndex: idx };
      }
    }
  }

  // Build Houses / Hotels (0..5)
  const reserve = difficulty === 'EASY' ? 300 : 200;
  const maxHouseTarget = difficulty === 'EASY' ? 3 : 5;
  for (const group of ULTIMATE_COLOR_GROUP_LIST) {
    if (!canBuildInUltimateGroup(game, players, bot, group)) continue;
    if (groupHasMortgaged(game, group)) continue;

    const ownedInGroup = ULTIMATE_COLOR_GROUPS[group].filter(
      (i) => game.properties[i]?.ownerId === bot.id,
    );
    if (ownedInGroup.length === 0) continue;
    const minH = Math.min(...ownedInGroup.map((i) => game.properties[i]?.houses ?? 0));

    for (const idx of ownedInGroup) {
      const prop = game.properties[idx];
      if (!prop || prop.houses >= maxHouseTarget || prop.houses >= 5) continue;
      if (settings.evenBuildRule && prop.houses !== minH) continue;
      const space = getUltimateSpace(idx);
      if (space.type !== 'STREET') continue;

      if (!settings.unlimitedBuildings) {
        if (prop.houses === 4 && game.bankHotels < 1) continue;
        if (prop.houses < 4 && game.bankHouses < 1) continue;
      }
      if (bot.cash >= space.houseCost + reserve) {
        return { type: 'build:house', spaceIndex: idx };
      }
    }
  }

  // Build Skyscrapers (6)
  if (difficulty === 'BALANCED') {
    for (const group of ULTIMATE_COLOR_GROUP_LIST) {
      if (!hasFullUltimateMonopoly(game, players, bot, group)) continue;
      const indices = ULTIMATE_COLOR_GROUPS[group];
      const allHotels = indices.every((i) => (game.properties[i]?.houses ?? 0) >= 5);
      if (!allHotels) continue;
      for (const idx of indices) {
        const prop = game.properties[idx];
        if (!prop || prop.ownerId !== bot.id || prop.houses !== 5) continue;
        const space = getUltimateSpace(idx);
        if (space.type !== 'STREET') continue;
        if (!settings.unlimitedBuildings && game.bankSkyscrapers < 1) continue;
        if (bot.cash >= space.houseCost + 300) {
          return { type: 'mega:build_skyscraper', spaceIndex: idx };
        }
      }
    }
  }

  // Build Transit Depots
  if (difficulty === 'BALANCED' && (settings.unlimitedBuildings || game.bankDepots >= 1)) {
    const ownedRrs = ULTIMATE_RAILROAD_DEED_INDICES.filter(
      (idx) => game.properties[idx]?.ownerId === bot.id,
    );
    if (ownedRrs.length >= 2 && bot.cash >= ULTIMATE_DEPOT_COST + 300) {
      const toUpgrade = ownedRrs.find((idx) => !game.properties[idx]?.hasDepot);
      if (toUpgrade !== undefined) {
        return { type: 'mega:build_depot', spaceIndex: toUpgrade };
      }
    }
  }

  // Buy Stocks when standing on Stock Exchange or flush with cash
  if (difficulty === 'BALANCED') {
    const stockReserve = bot.position === ULTIMATE_STOCK_EXCHANGE_INDEX ? 250 : 600;
    const discount = bot.position === ULTIMATE_STOCK_EXCHANGE_INDEX ? 0.8 : 1;
    for (const group of ULTIMATE_COLOR_GROUP_LIST) {
      const stock = game.stocks[group];
      const issued = Object.values(stock.sharesOwnedByPlayer).reduce((a, b) => a + b, 0);
      if (issued >= stock.totalShares) continue;
      const price = Math.round(stock.sharePrice * discount);
      if (bot.cash < price + stockReserve) continue;
      const botShares = stock.sharesOwnedByPlayer[bot.id] ?? 0;
      const hasAnyInGroup = ULTIMATE_COLOR_GROUPS[group].some(
        (idx) => Boolean(game.properties[idx]?.ownerId),
      );
      if (hasAnyInGroup && botShares < 3) {
        return { type: 'mega:buy_stock', colorGroup: group };
      }
    }
  }

  return { type: 'turn:end' };
}

export function computeUltimateBotAction(
  game: UltimateGameState,
  players: readonly UltimatePlayerState[],
  botPlayerId: PlayerId,
  settings: RoomSettings,
): UltimateAction | null {
  if (game.phase === 'GAME_OVER') return null;

  const bot = getUltimatePlayer(players, botPlayerId);
  if (!bot || bot.bankrupt) return null;

  const difficulty: BotDifficulty = bot.botDifficulty ?? 'BALANCED';

  if (game.phase !== 'AUCTION') {
    const incomingTrade = game.activeTrades.find(
      (t) => t.status === 'PENDING' && t.toPlayerId === botPlayerId,
    );
    if (incomingTrade) {
      return {
        type: 'trade:respond',
        tradeId: incomingTrade.id,
        decision: evaluateUltimateTrade(game, players, incomingTrade, bot, difficulty),
      };
    }
  }

  if (game.phase === 'AUCTION') {
    return decideUltimateAuction(game, players, bot, difficulty);
  }

  if (game.phase === 'DEBT_RESOLUTION') {
    if (game.debt?.debtorId !== botPlayerId) return null;
    return decideUltimateDebt(game, bot, settings);
  }

  if (game.currentPlayerId !== botPlayerId) return null;

  switch (game.phase) {
    case 'PRE_ROLL':
      return decidePreRollUltimate(game, players, bot, difficulty);

    case 'AWAITING_TRIPLES_TELEPORT':
      return {
        type: 'mega:teleport_triples',
        targetSpaceIndex: findBestUnownedUltimateSpace(game, players, bot),
      };

    case 'AWAITING_TRACK_SWITCH': {
      const pending = game.pendingTrackSwitch;
      if (!pending) return { type: 'ultimate:choose_track_switch', targetTrack: null };
      if (difficulty === 'EASY') {
        return { type: 'ultimate:choose_track_switch', targetTrack: null };
      }
      // Prefer switching to MIDDLE/INNER when flush or when remaining unowned properties are there
      const preferred =
        pending.availableTargets.find((t) => {
          const hasUnownedOnTarget = ULTIMATE_BOARD_SPACES.some(
            (s) =>
              s.track === t &&
              (s.type === 'STREET' || s.type === 'CAB_COMPANY') &&
              !game.properties[getCanonicalDeedIndex(s.index)]?.ownerId,
          );
          return hasUnownedOnTarget;
        }) ?? null;
      return { type: 'ultimate:choose_track_switch', targetTrack: preferred };
    }

    case 'AWAITING_AUCTION_PICK': {
      const target = ULTIMATE_PURCHASABLE_INDICES.find((idx) => !game.properties[idx]?.ownerId);
      return {
        type: 'ultimate:pick_auction_space',
        spaceIndex: target ?? 59,
      };
    }

    case 'AWAITING_BIRTHDAY_GIFT_CHOICE':
      return {
        type: 'ultimate:choose_birthday_gift',
        choice: bot.busTickets < 2 && difficulty === 'BALANCED' ? 'BUS_TICKET' : 'CASH',
      };

    case 'AWAITING_INCOME_TAX_CHOICE': {
      const tenPercent = Math.round(computeUltimatePlayerNetWorth(game, bot) * 0.1);
      return {
        type: 'game:choose_income_tax',
        choice: tenPercent < 200 ? 'TEN_PERCENT' : 'FLAT_200',
      };
    }

    case 'AWAITING_BUY_DECISION': {
      const space = getUltimateSpace(bot.position);
      if (
        space.type !== 'STREET' &&
        space.type !== 'RAILROAD' &&
        space.type !== 'CAB_COMPANY' &&
        space.type !== 'UTILITY'
      ) {
        return { type: 'game:decline_property' };
      }
      if (bot.cash < space.price) {
        return { type: 'game:decline_property' };
      }
      if (difficulty === 'EASY') {
        return bot.cash - space.price >= 150
          ? { type: 'game:buy_property' }
          : { type: 'game:decline_property' };
      }
      if (wouldCompleteUltimateGroup(game, players, bot, space.index)) {
        return bot.cash - space.price >= 75
          ? { type: 'game:buy_property' }
          : { type: 'game:decline_property' };
      }
      return bot.cash - space.price >= 120
        ? { type: 'game:buy_property' }
        : { type: 'game:decline_property' };
    }

    case 'TURN_END_READY':
      return decideTurnEndUltimate(game, players, bot, settings, difficulty);

    default:
      return null;
  }
}

export { computeUltimatePlayerNetWorth };
