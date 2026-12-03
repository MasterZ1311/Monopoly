import {
  COLOR_GROUP_SPACES,
  PURCHASABLE_SPACE_INDICES,
  calculateLiquidationValue,
  computePlayerNetWorth,
  countOwnedRailroads,
  getPlayer,
  getSpace,
  groupHasBuildings,
  groupHasMortgaged,
  hasMonopoly,
} from '@monopoly/shared';
import type {
  ColorGroup,
  EngineState,
  GameAction,
  GameState,
  Player,
  PlayerId,
  RoomSettings,
  SpaceIndex,
  TradeBundle,
  TradeOffer,
} from '@monopoly/shared';

export type BotDifficulty = 'EASY' | 'BALANCED';

export interface BotEngineInput {
  game: GameState;
  players: readonly Player[];
}

const BALANCED_GROUP_PRIORITY: readonly ColorGroup[] = [
  'ORANGE',
  'RED',
  'LIGHT_BLUE',
  'PINK',
  'YELLOW',
  'BROWN',
  'GREEN',
  'DARK_BLUE',
];

function getBotDifficulty(player: Player): BotDifficulty {
  return player.botDifficulty ?? 'BALANCED';
}

function countUnownedProperties(game: GameState): number {
  let count = 0;
  for (const idx of PURCHASABLE_SPACE_INDICES) {
    const prop = game.properties[idx];
    if (!prop || prop.ownerId === null) {
      count += 1;
    }
  }
  return count;
}

function anyOpponentHasDevelopedMonopoly(
  game: GameState,
  players: readonly Player[],
  botPlayerId: PlayerId,
): boolean {
  for (const p of players) {
    if (p.bankrupt || p.id === botPlayerId) continue;
    for (const group of BALANCED_GROUP_PRIORITY) {
      if (!hasMonopoly(game.properties, p.id, group)) continue;
      const indices = COLOR_GROUP_SPACES[group];
      if (indices.some((idx) => (game.properties[idx]?.houses ?? 0) > 0)) {
        return true;
      }
    }
  }
  return false;
}

function wouldCompleteMonopoly(
  game: GameState,
  playerId: PlayerId,
  spaceIndex: SpaceIndex,
): boolean {
  const space = getSpace(spaceIndex);
  if (space.type !== 'PROPERTY') return false;
  const indices = COLOR_GROUP_SPACES[space.colorGroup];
  return indices.every(
    (idx) => idx === spaceIndex || game.properties[idx]?.ownerId === playerId,
  );
}

function wouldBlockOpponentMonopoly(
  game: GameState,
  botPlayerId: PlayerId,
  spaceIndex: SpaceIndex,
): boolean {
  const space = getSpace(spaceIndex);
  if (space.type !== 'PROPERTY') return false;
  const indices = COLOR_GROUP_SPACES[space.colorGroup];
  const others = indices.filter((idx) => idx !== spaceIndex);
  if (others.length === 0) return false;
  const firstOwner = game.properties[others[0]!]?.ownerId;
  if (!firstOwner || firstOwner === botPlayerId) return false;
  return others.every((idx) => game.properties[idx]?.ownerId === firstOwner);
}

function computeAuctionMaxValuation(
  game: GameState,
  player: Player,
  spaceIndex: SpaceIndex,
  difficulty: BotDifficulty,
): number {
  const space = getSpace(spaceIndex);
  if (space.type !== 'PROPERTY' && space.type !== 'RAILROAD' && space.type !== 'UTILITY') {
    return 0;
  }

  if (difficulty === 'EASY') {
    const reserve = 100;
    const cap = Math.max(0, player.cash - reserve);
    return Math.min(cap, Math.floor(space.price * 0.85));
  }

  let multiplier = 1.05;
  if (wouldCompleteMonopoly(game, player.id, spaceIndex)) {
    multiplier = 1.5;
  } else if (wouldBlockOpponentMonopoly(game, player.id, spaceIndex)) {
    multiplier = 1.3;
  } else if (space.type === 'PROPERTY') {
    if (
      space.colorGroup === 'ORANGE' ||
      space.colorGroup === 'RED' ||
      space.colorGroup === 'LIGHT_BLUE'
    ) {
      multiplier = 1.15;
    }
  } else if (space.type === 'RAILROAD') {
    const ownedRrs = countOwnedRailroads(game.properties, player.id);
    multiplier = ownedRrs >= 1 ? 1.25 : 1.05;
  } else if (space.type === 'UTILITY') {
    multiplier = 0.85;
  }

  const reserve = wouldCompleteMonopoly(game, player.id, spaceIndex) ? 50 : 120;
  const maxAffordable = Math.max(0, player.cash - reserve);
  return Math.min(maxAffordable, Math.floor(space.price * multiplier));
}

function decideAuctionAction(
  game: GameState,
  player: Player,
  difficulty: BotDifficulty,
): GameAction | null {
  const auction = game.auction;
  if (!auction || !auction.activeBidderIds.includes(player.id)) {
    return null;
  }

  // Already winning: wait for other bidders to bid or pass
  if (auction.highestBidderId === player.id) {
    return null;
  }

  const space = getSpace(auction.spaceIndex);
  const price =
    space.type === 'PROPERTY' || space.type === 'RAILROAD' || space.type === 'UTILITY'
      ? space.price
      : 0;
  const maxValuation = computeAuctionMaxValuation(game, player, auction.spaceIndex, difficulty);
  const minNextBid = auction.highestBid + 1;

  if (maxValuation < minNextBid || player.cash < minNextBid) {
    return { type: 'auction:pass' };
  }

  let desiredBid: number;
  if (auction.highestBid === 0) {
    const opening = Math.max(10, Math.floor(price * 0.35));
    desiredBid = Math.min(maxValuation, opening);
    if (desiredBid < 1) desiredBid = 1;
  } else {
    const step = price >= 250 ? 20 : 10;
    desiredBid =
      auction.highestBid + step <= maxValuation
        ? auction.highestBid + step
        : minNextBid;
  }

  if (desiredBid > player.cash || desiredBid <= auction.highestBid) {
    return { type: 'auction:pass' };
  }

  return { type: 'auction:bid', amount: desiredBid };
}

function decidePreRollAction(
  game: GameState,
  players: readonly Player[],
  player: Player,
  difficulty: BotDifficulty,
): GameAction {
  if (!player.inJail) {
    return { type: 'game:roll_dice' };
  }

  if (difficulty === 'EASY') {
    if (player.getOutOfJailChance) {
      return { type: 'jail:use_card', deck: 'CHANCE' };
    }
    if (player.getOutOfJailChest) {
      return { type: 'jail:use_card', deck: 'COMMUNITY_CHEST' };
    }
    if (player.cash >= 250 && player.jailTurns === 0) {
      return { type: 'jail:pay_fine' };
    }
    return { type: 'game:roll_dice' };
  }

  // BALANCED Jail logic:
  // Exit early when properties are unowned and no opponent has a developed monopoly.
  // Stay in Jail late-game to avoid paying rent on opponent monopolies.
  const unowned = countUnownedProperties(game);
  const danger = anyOpponentHasDevelopedMonopoly(game, players, player.id);

  if (unowned > 6 && !danger) {
    if (player.getOutOfJailChance) {
      return { type: 'jail:use_card', deck: 'CHANCE' };
    }
    if (player.getOutOfJailChest) {
      return { type: 'jail:use_card', deck: 'COMMUNITY_CHEST' };
    }
    if (player.cash >= 150) {
      return { type: 'jail:pay_fine' };
    }
  }

  return { type: 'game:roll_dice' };
}

function decideBuyAction(
  game: GameState,
  player: Player,
  difficulty: BotDifficulty,
): GameAction {
  const space = getSpace(player.position);
  if (space.type !== 'PROPERTY' && space.type !== 'RAILROAD' && space.type !== 'UTILITY') {
    return { type: 'game:decline_property' };
  }
  if (player.cash < space.price) {
    return { type: 'game:decline_property' };
  }

  if (difficulty === 'EASY') {
    const reserve = space.price <= 120 ? 50 : 150;
    return player.cash - space.price >= reserve
      ? { type: 'game:buy_property' }
      : { type: 'game:decline_property' };
  }

  if (wouldCompleteMonopoly(game, player.id, space.index)) {
    return player.cash - space.price >= 50
      ? { type: 'game:buy_property' }
      : { type: 'game:decline_property' };
  }

  if (wouldBlockOpponentMonopoly(game, player.id, space.index)) {
    return player.cash - space.price >= 80
      ? { type: 'game:buy_property' }
      : { type: 'game:decline_property' };
  }

  const unowned = countUnownedProperties(game);
  const reserve = unowned > 14 ? 80 : 120;
  return player.cash - space.price >= reserve
    ? { type: 'game:buy_property' }
    : { type: 'game:decline_property' };
}

function decideDebtResolutionAction(
  game: GameState,
  player: Player,
  settings: RoomSettings,
): GameAction {
  const debt = game.debt;
  if (!debt || debt.debtorId !== player.id) {
    return { type: 'debt:declare_bankruptcy' };
  }

  if (player.cash >= debt.amountOwed) {
    return { type: 'debt:pay' };
  }

  // If total liquidation value cannot cover the debt, declare bankruptcy immediately
  // to avoid pointless selling/mortgaging loops.
  if (calculateLiquidationValue(game, player) < debt.amountOwed) {
    return { type: 'debt:declare_bankruptcy' };
  }

  // 1. Mortgage unimproved properties (non-monopoly singletons -> utilities -> railroads -> monopoly)
  const mortgageCandidates: Array<{ spaceIndex: SpaceIndex; priority: number }> = [];
  for (const idx of PURCHASABLE_SPACE_INDICES) {
    const prop = game.properties[idx];
    if (!prop || prop.ownerId !== player.id || prop.mortgaged) continue;
    const space = getSpace(idx);

    if (space.type === 'PROPERTY') {
      if (groupHasBuildings(game.properties, space.colorGroup)) continue;
      const isMono = hasMonopoly(game.properties, player.id, space.colorGroup);
      mortgageCandidates.push({ spaceIndex: idx, priority: isMono ? 4 : 1 });
    } else if (space.type === 'UTILITY') {
      mortgageCandidates.push({ spaceIndex: idx, priority: 2 });
    } else if (space.type === 'RAILROAD') {
      mortgageCandidates.push({ spaceIndex: idx, priority: 3 });
    }
  }

  if (mortgageCandidates.length > 0) {
    mortgageCandidates.sort((a, b) => a.priority - b.priority || a.spaceIndex - b.spaceIndex);
    return { type: 'property:mortgage', spaceIndex: mortgageCandidates[0]!.spaceIndex };
  }

  // 2. Sell houses/hotels evenly (respecting bankHouses >= 4 when downgrading hotels)
  const sellCandidates: Array<{ spaceIndex: SpaceIndex; houses: number }> = [];
  for (const idx of PURCHASABLE_SPACE_INDICES) {
    const prop = game.properties[idx];
    if (!prop || prop.ownerId !== player.id || prop.houses <= 0) continue;
    const space = getSpace(idx);
    if (space.type !== 'PROPERTY') continue;

    if (settings.evenBuildRule) {
      const groupIndices = COLOR_GROUP_SPACES[space.colorGroup];
      const maxH = Math.max(...groupIndices.map((gIdx) => game.properties[gIdx]?.houses ?? 0));
      if (prop.houses !== maxH) continue;
    }

    if (prop.houses === 5 && !settings.unlimitedBuildings && game.bankHouses < 4) {
      continue;
    }

    sellCandidates.push({ spaceIndex: idx, houses: prop.houses });
  }

  if (sellCandidates.length > 0) {
    sellCandidates.sort((a, b) => b.houses - a.houses || a.spaceIndex - b.spaceIndex);
    return { type: 'build:sell_house', spaceIndex: sellCandidates[0]!.spaceIndex };
  }

  return { type: 'debt:declare_bankruptcy' };
}

function findUnmortgageAction(
  game: GameState,
  player: Player,
  difficulty: BotDifficulty,
): GameAction | null {
  if (difficulty === 'EASY') return null;

  for (const idx of PURCHASABLE_SPACE_INDICES) {
    const prop = game.properties[idx];
    if (!prop || prop.ownerId !== player.id || !prop.mortgaged) continue;
    const space = getSpace(idx);
    if (space.type !== 'PROPERTY' && space.type !== 'RAILROAD' && space.type !== 'UTILITY') {
      continue;
    }
    const cost = space.mortgageValue + Math.ceil(space.mortgageValue * 0.1);
    const isMonopolyProp =
      space.type === 'PROPERTY' && hasMonopoly(game.properties, player.id, space.colorGroup);
    const reserve = isMonopolyProp ? 200 : 350;
    if (player.cash >= cost + reserve) {
      return { type: 'property:unmortgage', spaceIndex: idx };
    }
  }
  return null;
}

function findBuildAction(
  game: GameState,
  player: Player,
  settings: RoomSettings,
  difficulty: BotDifficulty,
): GameAction | null {
  const maxTargetHouses = difficulty === 'EASY' ? 3 : 5;

  for (const group of BALANCED_GROUP_PRIORITY) {
    if (!hasMonopoly(game.properties, player.id, group)) continue;
    if (groupHasMortgaged(game.properties, group)) continue;

    const groupIndices = COLOR_GROUP_SPACES[group];
    const minHouses = Math.min(...groupIndices.map((idx) => game.properties[idx]?.houses ?? 0));

    for (const idx of groupIndices) {
      const prop = game.properties[idx];
      if (!prop || prop.ownerId !== player.id) continue;
      if (prop.houses >= maxTargetHouses || prop.houses >= 5) continue;
      if (settings.evenBuildRule && prop.houses !== minHouses) continue;

      const space = getSpace(idx);
      if (space.type !== 'PROPERTY') continue;

      const isHotel = prop.houses === 4;
      if (!settings.unlimitedBuildings) {
        if (isHotel && game.bankHotels < 1) continue;
        if (!isHotel && game.bankHouses < 1) continue;
      }

      const reserve = difficulty === 'EASY' ? 300 : prop.houses >= 3 ? 350 : 200;
      if (player.cash >= space.houseCost + reserve) {
        return { type: 'build:house', spaceIndex: idx };
      }
    }
  }

  return null;
}

function scoreBundleForPlayer(
  game: GameState,
  bundle: TradeBundle,
  evaluatorId: PlayerId,
): number {
  let score = bundle.cash;
  if (bundle.getOutOfJailChance) score += 40;
  if (bundle.getOutOfJailChest) score += 40;

  for (const idx of bundle.propertyIndices) {
    const space = getSpace(idx);
    const prop = game.properties[idx];
    if (space.type !== 'PROPERTY' && space.type !== 'RAILROAD' && space.type !== 'UTILITY') {
      continue;
    }
    const base = prop?.mortgaged ? space.mortgageValue : space.price;

    if (space.type === 'PROPERTY') {
      if (wouldCompleteMonopoly(game, evaluatorId, idx)) {
        score += base * 2.0;
      } else if (
        space.colorGroup === 'ORANGE' ||
        space.colorGroup === 'RED' ||
        space.colorGroup === 'LIGHT_BLUE'
      ) {
        score += base * 1.2;
      } else {
        score += base;
      }
    } else if (space.type === 'RAILROAD') {
      score += base * 1.15;
    } else {
      score += base * 0.9;
    }
  }

  return score;
}

/**
 * Evaluates an incoming trade offer from the bot's perspective.
 * Note: `trade.offer` is what the bot receives; `trade.request` is what the bot gives up.
 */
export function evaluateBotTrade(
  state: BotEngineInput | EngineState,
  trade: TradeOffer,
  botPlayerId: PlayerId,
  _settings: RoomSettings,
): 'ACCEPT' | 'REJECT' {
  const { game, players } = state;
  const bot = getPlayer(players, botPlayerId);
  if (!bot || bot.bankrupt) return 'REJECT';

  const difficulty = getBotDifficulty(bot);
  const receiveValue = scoreBundleForPlayer(game, trade.offer, botPlayerId);
  const giveValue = scoreBundleForPlayer(game, trade.request, botPlayerId);

  if (difficulty === 'EASY') {
    return receiveValue >= giveValue * 0.9 ? 'ACCEPT' : 'REJECT';
  }

  const proposerGetsMonopoly = trade.request.propertyIndices.some((idx) =>
    wouldCompleteMonopoly(game, trade.fromPlayerId, idx),
  );
  const botGetsMonopoly = trade.offer.propertyIndices.some((idx) =>
    wouldCompleteMonopoly(game, botPlayerId, idx),
  );

  if (proposerGetsMonopoly && !botGetsMonopoly) {
    return receiveValue >= giveValue * 2.0 ? 'ACCEPT' : 'REJECT';
  }

  return receiveValue >= giveValue * 1.1 ? 'ACCEPT' : 'REJECT';
}

/**
 * Computes the next deterministic GameAction for a bot player, or `null` if
 * the bot has no legal/desired action to take in the current state.
 */
export function computeBotAction(
  state: BotEngineInput | EngineState,
  botPlayerId: PlayerId,
  settings: RoomSettings,
): GameAction | null {
  const { game, players } = state;
  if (game.phase === 'GAME_OVER') {
    return null;
  }

  const bot = getPlayer(players, botPlayerId);
  if (!bot || bot.bankrupt) {
    return null;
  }

  const difficulty = getBotDifficulty(bot);

  // Respond to any pending incoming trade first (valid in all phases except AUCTION & GAME_OVER)
  if (game.phase !== 'AUCTION') {
    const incomingTrade = game.activeTrades.find(
      (t) => t.status === 'PENDING' && t.toPlayerId === botPlayerId,
    );
    if (incomingTrade) {
      return {
        type: 'trade:respond',
        tradeId: incomingTrade.id,
        decision: evaluateBotTrade(state, incomingTrade, botPlayerId, settings),
      };
    }
  }

  if (game.phase === 'AUCTION') {
    return decideAuctionAction(game, bot, difficulty);
  }

  if (game.phase === 'DEBT_RESOLUTION') {
    if (game.debt?.debtorId !== botPlayerId) {
      return null;
    }
    return decideDebtResolutionAction(game, bot, settings);
  }

  // All remaining phases are restricted to the active turn player
  if (game.currentPlayerId !== botPlayerId) {
    return null;
  }

  switch (game.phase) {
    case 'PRE_ROLL':
      return decidePreRollAction(game, players, bot, difficulty);

    case 'AWAITING_INCOME_TAX_CHOICE': {
      if (difficulty === 'EASY') {
        return { type: 'game:choose_income_tax', choice: 'FLAT_200' };
      }
      const tenPercent = Math.floor(computePlayerNetWorth(game, bot) * 0.1);
      return {
        type: 'game:choose_income_tax',
        choice: tenPercent < 200 ? 'TEN_PERCENT' : 'FLAT_200',
      };
    }

    case 'AWAITING_BUY_DECISION':
      return decideBuyAction(game, bot, difficulty);

    case 'AWAITING_UTILITY_ROLL':
      return { type: 'game:roll_dice' };

    case 'TURN_END_READY': {
      const unmortgage = findUnmortgageAction(game, bot, difficulty);
      if (unmortgage) return unmortgage;

      const build = findBuildAction(game, bot, settings, difficulty);
      if (build) return build;

      return { type: 'turn:end' };
    }

    default:
      return null;
  }
}
