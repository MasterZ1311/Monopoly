import {
  MEGA_COLOR_GROUPS,
  MEGA_DISTRICTS,
  MEGA_PURCHASABLE_INDICES,
  computeMegaPlayerNetWorth,
  getAlignedBridgeTarget,
  getMegaSpace,
  getRingForIndex,
} from '@monopoly/shared';
import type {
  MegaAction,
  MegaColorGroup,
  MegaGameState,
  MegaPlayerState,
  PlayerId,
  RoomSettings,
  SpaceIndex,
  TradeBundle,
  TradeOffer,
} from '@monopoly/shared';
import type { BotDifficulty } from './botPolicy.js';

const MEGA_JAIL_BAIL = 250;
const MEGA_VAULT_INDEX = 32;

const MEGA_GROUP_PRIORITY: readonly MegaColorGroup[] = [
  'INNER_SOVEREIGN',
  'INNER_SILICON',
  'INNER_TIGER',
  'INNER_ALPINE',
  'INNER_GULF',
  'OUTER_PACIFIC',
  'OUTER_AMERICAS',
  'OUTER_EUROPE',
  'OUTER_EAST_ASIA',
  'OUTER_EURASIA',
  'OUTER_SOUTH_ASIA',
  'OUTER_AFRICA',
  'OUTER_LATAM',
];

function getMegaPlayer(
  players: readonly MegaPlayerState[],
  id: PlayerId,
): MegaPlayerState | undefined {
  return players.find((p) => p.id === id);
}

function areTeammates(
  game: MegaGameState,
  a: MegaPlayerState,
  b: MegaPlayerState,
): boolean {
  return game.teamsEnabled && a.teamId !== null && a.teamId === b.teamId;
}

function hasDistrictMonopoly(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  player: MegaPlayerState,
  colorGroup: MegaColorGroup,
): boolean {
  return MEGA_DISTRICTS[colorGroup].every((idx) => {
    const ownerId = game.properties[idx]?.ownerId;
    if (!ownerId) return false;
    if (ownerId === player.id) return true;
    const owner = getMegaPlayer(players, ownerId);
    return owner ? areTeammates(game, player, owner) : false;
  });
}

function wouldCompleteDistrictMonopoly(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  player: MegaPlayerState,
  spaceIndex: SpaceIndex,
): boolean {
  const space = getMegaSpace(spaceIndex);
  if (space.type !== 'CITY') return false;
  return MEGA_DISTRICTS[space.colorGroup].every((idx) => {
    if (idx === spaceIndex) return true;
    const ownerId = game.properties[idx]?.ownerId;
    if (!ownerId) return false;
    if (ownerId === player.id) return true;
    const owner = getMegaPlayer(players, ownerId);
    return owner ? areTeammates(game, player, owner) : false;
  });
}

function wouldBlockOpponentDistrict(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  bot: MegaPlayerState,
  spaceIndex: SpaceIndex,
): boolean {
  const space = getMegaSpace(spaceIndex);
  if (space.type !== 'CITY') return false;
  const others = MEGA_DISTRICTS[space.colorGroup].filter((idx) => idx !== spaceIndex);
  if (others.length === 0) return false;
  const firstOwnerId = game.properties[others[0]!]?.ownerId;
  if (!firstOwnerId || firstOwnerId === bot.id) return false;
  const firstOwner = getMegaPlayer(players, firstOwnerId);
  if (firstOwner && areTeammates(game, bot, firstOwner)) return false;
  return others.every((idx) => game.properties[idx]?.ownerId === firstOwnerId);
}

function districtHasBuildings(game: MegaGameState, colorGroup: MegaColorGroup): boolean {
  return MEGA_DISTRICTS[colorGroup].some((idx) => (game.properties[idx]?.houses ?? 0) > 0);
}

function districtHasMortgaged(game: MegaGameState, colorGroup: MegaColorGroup): boolean {
  return MEGA_DISTRICTS[colorGroup].some((idx) => game.properties[idx]?.mortgaged === true);
}

function countUnownedMegaProperties(game: MegaGameState): number {
  let count = 0;
  for (const idx of MEGA_PURCHASABLE_INDICES) {
    if (!game.properties[idx]?.ownerId) count += 1;
  }
  return count;
}

function computeMegaLiquidationValue(game: MegaGameState, player: MegaPlayerState): number {
  let total = player.cash;
  for (const prop of Object.values(game.properties)) {
    if (prop.ownerId !== player.id) continue;
    const space = getMegaSpace(prop.spaceIndex);
    if (space.type === 'CITY') {
      if (prop.houses === 6) {
        total += Math.floor(Math.round(space.houseCost * 1.5) / 2);
        total += 5 * Math.floor(space.houseCost / 2);
      } else {
        total += prop.houses * Math.floor(space.houseCost / 2);
      }
      if (!prop.mortgaged) total += space.mortgageValue;
    } else if (space.type === 'TRANSIT_HUB' || space.type === 'UTILITY') {
      if (!prop.mortgaged) total += space.mortgageValue;
    }
  }
  return total;
}

function scoreMegaBundle(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  bundle: TradeBundle,
  evaluator: MegaPlayerState,
): number {
  let score = bundle.cash;
  if (bundle.getOutOfJailChance) score += 150;
  if (bundle.getOutOfJailChest) score += 150;

  for (const idx of bundle.propertyIndices) {
    const space = getMegaSpace(idx);
    const prop = game.properties[idx];
    if (space.type !== 'CITY' && space.type !== 'TRANSIT_HUB' && space.type !== 'UTILITY') {
      continue;
    }
    const base = prop?.mortgaged ? space.mortgageValue : space.price;
    if (space.type === 'CITY') {
      if (wouldCompleteDistrictMonopoly(game, players, evaluator, idx)) {
        score += base * 2.0;
      } else if (space.ring === 'INNER_PENTAGON') {
        score += base * 1.25;
      } else {
        score += base;
      }
    } else if (space.type === 'TRANSIT_HUB') {
      score += base * 1.2;
    } else {
      score += base * 0.9;
    }
  }
  return score;
}

function evaluateMegaTrade(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  trade: TradeOffer,
  bot: MegaPlayerState,
  difficulty: BotDifficulty,
): 'ACCEPT' | 'REJECT' {
  const fromPlayer = getMegaPlayer(players, trade.fromPlayerId);
  if (!fromPlayer || fromPlayer.bankrupt) return 'REJECT';

  const receiveVal = scoreMegaBundle(game, players, trade.offer, bot);
  const giveVal = scoreMegaBundle(game, players, trade.request, bot);

  if (areTeammates(game, bot, fromPlayer)) {
    const teammateGetsMonopoly = trade.request.propertyIndices.some((idx) =>
      wouldCompleteDistrictMonopoly(game, players, fromPlayer, idx),
    );
    if (teammateGetsMonopoly) return 'ACCEPT';
    return receiveVal >= giveVal * 0.7 ? 'ACCEPT' : 'REJECT';
  }

  if (difficulty === 'EASY') {
    return receiveVal >= giveVal * 0.9 ? 'ACCEPT' : 'REJECT';
  }

  const opponentGetsMonopoly = trade.request.propertyIndices.some((idx) =>
    wouldCompleteDistrictMonopoly(game, players, fromPlayer, idx),
  );
  const botGetsMonopoly = trade.offer.propertyIndices.some((idx) =>
    wouldCompleteDistrictMonopoly(game, players, bot, idx),
  );

  if (opponentGetsMonopoly && !botGetsMonopoly) {
    return receiveVal >= giveVal * 2.0 ? 'ACCEPT' : 'REJECT';
  }

  return receiveVal >= giveVal * 1.1 ? 'ACCEPT' : 'REJECT';
}

function decideMegaAuction(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  bot: MegaPlayerState,
  difficulty: BotDifficulty,
): MegaAction | null {
  const auction = game.auction;
  if (!auction || !auction.activeBidderIds.includes(bot.id)) return null;
  if (auction.highestBidderId === bot.id) return null;

  const space = getMegaSpace(auction.spaceIndex);
  if (space.type !== 'CITY' && space.type !== 'TRANSIT_HUB' && space.type !== 'UTILITY') {
    return { type: 'auction:pass' };
  }

  let maxVal: number;
  if (difficulty === 'EASY') {
    maxVal = Math.min(Math.max(0, bot.cash - 300), Math.floor(space.price * 0.85));
  } else {
    let mult = 1.05;
    if (wouldCompleteDistrictMonopoly(game, players, bot, space.index)) {
      mult = 1.5;
    } else if (wouldBlockOpponentDistrict(game, players, bot, space.index)) {
      mult = 1.3;
    } else if (space.ring === 'INNER_PENTAGON') {
      mult = 1.15;
    }
    const reserve = wouldCompleteDistrictMonopoly(game, players, bot, space.index) ? 250 : 500;
    maxVal = Math.min(Math.max(0, bot.cash - reserve), Math.floor(space.price * mult));
  }

  const minNext = auction.highestBid + 1;
  if (maxVal < minNext || bot.cash < minNext) {
    return { type: 'auction:pass' };
  }

  let bid: number;
  if (auction.highestBid === 0) {
    bid = Math.min(maxVal, Math.max(50, Math.floor(space.price * 0.35)));
    if (bid < 1) bid = 1;
  } else {
    const step = space.price >= 1500 ? 100 : 50;
    bid = auction.highestBid + step <= maxVal ? auction.highestBid + step : minNext;
  }

  if (bid > bot.cash || bid <= auction.highestBid) {
    return { type: 'auction:pass' };
  }
  return { type: 'auction:bid', amount: bid };
}

function decideMegaDebt(
  game: MegaGameState,
  bot: MegaPlayerState,
  settings: RoomSettings,
): MegaAction {
  const debt = game.debt;
  if (!debt || debt.debtorId !== bot.id) {
    return { type: 'debt:declare_bankruptcy' };
  }
  if (bot.cash >= debt.amountOwed) {
    return { type: 'debt:pay' };
  }
  if (computeMegaLiquidationValue(game, bot) < debt.amountOwed) {
    return { type: 'debt:declare_bankruptcy' };
  }

  // 1. Mortgage unimproved properties
  const mortgageCandidates: Array<{ spaceIndex: SpaceIndex; priority: number }> = [];
  for (const idx of MEGA_PURCHASABLE_INDICES) {
    const prop = game.properties[idx];
    if (!prop || prop.ownerId !== bot.id || prop.mortgaged) continue;
    const space = getMegaSpace(idx);
    if (space.type === 'CITY') {
      if (districtHasBuildings(game, space.colorGroup)) continue;
      mortgageCandidates.push({ spaceIndex: idx, priority: 1 });
    } else if (space.type === 'UTILITY') {
      mortgageCandidates.push({ spaceIndex: idx, priority: 2 });
    } else if (space.type === 'TRANSIT_HUB') {
      mortgageCandidates.push({ spaceIndex: idx, priority: 3 });
    }
  }
  if (mortgageCandidates.length > 0) {
    mortgageCandidates.sort((a, b) => a.priority - b.priority || a.spaceIndex - b.spaceIndex);
    return { type: 'property:mortgage', spaceIndex: mortgageCandidates[0]!.spaceIndex };
  }

  // 2. Sell buildings (respecting even-sell rule & bank pool constraints on downgrade)
  for (const idx of MEGA_PURCHASABLE_INDICES) {
    const prop = game.properties[idx];
    if (!prop || prop.ownerId !== bot.id || prop.houses <= 0) continue;
    const sp = getMegaSpace(idx);
    if (sp.type !== 'CITY') continue;
    if (settings.evenBuildRule) {
      const maxH = Math.max(...MEGA_DISTRICTS[sp.colorGroup].map((gIdx) => game.properties[gIdx]?.houses ?? 0));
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

function findBestTriplesTarget(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  bot: MegaPlayerState,
): SpaceIndex {
  // 1. Unowned city completing a district monopoly
  for (const idx of MEGA_PURCHASABLE_INDICES) {
    if (game.properties[idx]?.ownerId) continue;
    const space = getMegaSpace(idx);
    if (
      space.type === 'CITY' &&
      bot.cash >= space.price + 200 &&
      wouldCompleteDistrictMonopoly(game, players, bot, idx)
    ) {
      return idx;
    }
  }

  // 2. Central Mega Vault if jackpot is juicy
  if (game.megaVaultPot >= 1500) {
    return MEGA_VAULT_INDEX;
  }

  // 3. Best affordable unowned city or Transit Hub
  let bestIdx: SpaceIndex | null = null;
  let bestPrice = -1;
  for (const idx of MEGA_PURCHASABLE_INDICES) {
    if (game.properties[idx]?.ownerId) continue;
    const space = getMegaSpace(idx);
    if (
      (space.type === 'CITY' || space.type === 'TRANSIT_HUB') &&
      bot.cash >= space.price + 250 &&
      space.price > bestPrice
    ) {
      bestPrice = space.price;
      bestIdx = idx;
    }
  }
  if (bestIdx !== null) return bestIdx;

  // 4. Collect Mega GO ($1,000 exact) or VIP Hub Alpha ($1,000)
  return getRingForIndex(bot.position) === 'INNER_PENTAGON' ? 56 : 0;
}

function findSlyDealTarget(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  bot: MegaPlayerState,
): SpaceIndex | null {
  let fallback: SpaceIndex | null = null;
  let fallbackPrice = -1;

  for (const idx of MEGA_PURCHASABLE_INDICES) {
    const space = getMegaSpace(idx);
    const prop = game.properties[idx];
    if (
      space.type !== 'CITY' ||
      !prop ||
      !prop.ownerId ||
      prop.ownerId === bot.id ||
      prop.houses > 0
    ) {
      continue;
    }
    const owner = getMegaPlayer(players, prop.ownerId);
    if (!owner || areTeammates(game, bot, owner)) continue;
    if (hasDistrictMonopoly(game, players, owner, space.colorGroup)) continue;

    if (wouldCompleteDistrictMonopoly(game, players, bot, idx)) {
      return idx;
    }
    if (space.price > fallbackPrice) {
      fallbackPrice = space.price;
      fallback = idx;
    }
  }
  return fallback;
}

function findBusTicketAction(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  bot: MegaPlayerState,
): MegaAction | null {
  if (bot.inJail || bot.busTickets <= 0) return null;

  const isInner = getRingForIndex(bot.position) === 'INNER_PENTAGON';
  const base = isInner ? 56 : 0;
  const len = isInner ? 25 : 56;
  const offset = bot.position - base;

  for (let steps = 1; steps <= 6; steps++) {
    const target = base + ((offset + steps) % len);
    const prop = game.properties[target];
    if (prop && !prop.ownerId) {
      const space = getMegaSpace(target);
      if (
        space.type === 'CITY' &&
        bot.cash >= space.price + 200 &&
        wouldCompleteDistrictMonopoly(game, players, bot, target)
      ) {
        return { type: 'mega:use_bus_ticket', targetSteps: steps };
      }
    }
    if (target === MEGA_VAULT_INDEX && game.megaVaultPot >= 2000) {
      return { type: 'mega:use_bus_ticket', targetSteps: steps };
    }
  }
  return null;
}

function decidePreRollMega(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  bot: MegaPlayerState,
  difficulty: BotDifficulty,
): MegaAction {
  if (bot.inJail) {
    if (bot.getOutOfJailChance) return { type: 'jail:use_card', deck: 'CHANCE' };
    if (bot.getOutOfJailChest) return { type: 'jail:use_card', deck: 'COMMUNITY_CHEST' };

    const unowned = countUnownedMegaProperties(game);
    const threshold = difficulty === 'EASY' ? 1000 : 800;
    if (bot.cash >= threshold && (difficulty === 'EASY' ? bot.jailTurns === 0 : unowned > 10)) {
      if (bot.cash >= MEGA_JAIL_BAIL) {
        return { type: 'jail:pay_fine' };
      }
    }
    return { type: 'game:roll_dice' };
  }

  // Defensive / opportunistic action cards before rolling
  if (difficulty === 'BALANCED') {
    for (const card of bot.actionHand) {
      if (card.cardId === 'RENT_SHIELD' && !bot.rentShieldActive) {
        return { type: 'mega:play_action_card', instanceId: card.instanceId };
      }
      if (card.cardId === 'TAX_DODGE' && !bot.taxDodgeActive) {
        return { type: 'mega:play_action_card', instanceId: card.instanceId };
      }
      if (card.cardId === 'SLY_DEAL') {
        const target = findSlyDealTarget(game, players, bot);
        if (target !== null) {
          return {
            type: 'mega:play_action_card',
            instanceId: card.instanceId,
            targetSpaceIndex: target,
          };
        }
      }
    }

    const busAction = findBusTicketAction(game, players, bot);
    if (busAction) return busAction;
  }

  return { type: 'game:roll_dice' };
}

function decideTurnEndMega(
  game: MegaGameState,
  players: readonly MegaPlayerState[],
  bot: MegaPlayerState,
  settings: RoomSettings,
  difficulty: BotDifficulty,
): MegaAction {
  // 1. Play DOUBLE_RENT if bot owns any developed city
  if (difficulty === 'BALANCED' && !bot.doubleRentActive) {
    const doubleCard = bot.actionHand.find((c) => c.cardId === 'DOUBLE_RENT');
    if (doubleCard) {
      const ownsDeveloped = Object.values(game.properties).some(
        (p) => p.ownerId === bot.id && p.houses > 0,
      );
      if (ownsDeveloped) {
        return { type: 'mega:play_action_card', instanceId: doubleCard.instanceId };
      }
    }
  }

  // 2. Unmortgage monopoly properties when flush with cash
  if (difficulty === 'BALANCED') {
    for (const idx of MEGA_PURCHASABLE_INDICES) {
      const prop = game.properties[idx];
      if (!prop || prop.ownerId !== bot.id || !prop.mortgaged) continue;
      const space = getMegaSpace(idx);
      if (space.type !== 'CITY' && space.type !== 'TRANSIT_HUB' && space.type !== 'UTILITY') {
        continue;
      }
      const cost = space.mortgageValue + Math.ceil(space.mortgageValue * 0.1);
      if (bot.cash >= cost + 1000) {
        return { type: 'property:unmortgage', spaceIndex: idx };
      }
    }
  }

  // 3. Build Houses / Hotels (0..5)
  const reserve = difficulty === 'EASY' ? 1200 : 800;
  const maxHouseTarget = difficulty === 'EASY' ? 3 : 5;
  for (const group of MEGA_GROUP_PRIORITY) {
    if (!hasDistrictMonopoly(game, players, bot, group)) continue;
    if (districtHasMortgaged(game, group)) continue;

    const indices = MEGA_DISTRICTS[group];
    const minH = Math.min(...indices.map((i) => game.properties[i]?.houses ?? 0));

    for (const idx of indices) {
      const prop = game.properties[idx];
      if (!prop || prop.ownerId !== bot.id) continue;
      if (prop.houses >= maxHouseTarget || prop.houses >= 5) continue;
      if (settings.evenBuildRule && prop.houses !== minH) continue;

      const space = getMegaSpace(idx);
      if (space.type !== 'CITY') continue;

      if (!settings.unlimitedBuildings) {
        if (prop.houses === 4 && game.bankHotels < 1) continue;
        if (prop.houses < 4 && game.bankHouses < 1) continue;
      }

      const cost =
        game.activeMarketEvent?.event.id === 'HOUSING_BOOM'
          ? Math.round(space.houseCost * 0.75)
          : space.houseCost;
      if (bot.cash >= cost + reserve) {
        return { type: 'build:house', spaceIndex: idx };
      }
    }
  }

  // 4. Build Skyscrapers (tier 6)
  if (difficulty === 'BALANCED') {
    for (const group of MEGA_GROUP_PRIORITY) {
      if (!hasDistrictMonopoly(game, players, bot, group)) continue;
      const indices = MEGA_DISTRICTS[group];
      const allHotels = indices.every((i) => (game.properties[i]?.houses ?? 0) >= 5);
      if (!allHotels) continue;

      for (const idx of indices) {
        const prop = game.properties[idx];
        if (!prop || prop.ownerId !== bot.id || prop.houses !== 5) continue;
        const space = getMegaSpace(idx);
        if (space.type !== 'CITY') continue;
        if (!settings.unlimitedBuildings && game.bankSkyscrapers < 1) continue;

        const rawCost = Math.round(space.houseCost * 1.5);
        const cost =
          game.activeMarketEvent?.event.id === 'HOUSING_BOOM'
            ? Math.round(rawCost * 0.75)
            : rawCost;
        if (bot.cash >= cost + 1000) {
          return { type: 'mega:build_skyscraper', spaceIndex: idx };
        }
      }
    }
  }

  // 5. Build Transit Depots on owned Transit Hubs
  if (difficulty === 'BALANCED' && (settings.unlimitedBuildings || game.bankDepots >= 1)) {
    const ownedHubs = MEGA_PURCHASABLE_INDICES.filter((idx) => {
      const s = getMegaSpace(idx);
      return s.type === 'TRANSIT_HUB' && game.properties[idx]?.ownerId === bot.id;
    });
    if (ownedHubs.length >= 2 && bot.cash >= 1300) {
      const hubToUpgrade = ownedHubs.find((idx) => !game.properties[idx]?.hasDepot);
      if (hubToUpgrade !== undefined) {
        return { type: 'mega:build_depot', spaceIndex: hubToUpgrade };
      }
    }
  }

  // 6. Invest in District Stocks
  if (difficulty === 'BALANCED') {
    const stockReserve = bot.position === 8 ? 800 : 1500;
    const discount = bot.position === 8 ? 0.8 : 1;
    for (const group of MEGA_COLOR_GROUPS) {
      const stock = game.stocks[group];
      const issued = Object.values(stock.sharesOwnedByPlayer).reduce((a, b) => a + b, 0);
      if (issued >= stock.totalShares) continue;
      const price = Math.round(stock.sharePrice * discount);
      if (bot.cash < price + stockReserve) continue;

      const botShares = stock.sharesOwnedByPlayer[bot.id] ?? 0;
      const hasAnyInDistrict = MEGA_DISTRICTS[group].some((idx) => {
        const ownerId = game.properties[idx]?.ownerId;
        return ownerId !== null && ownerId !== undefined;
      });
      if (hasAnyInDistrict && botShares < 3) {
        return { type: 'mega:buy_stock', colorGroup: group };
      }
    }
  }

  return { type: 'turn:end' };
}

/**
 * Computes the next deterministic MegaAction for a bot player in Mega Mode,
 * or `null` if the bot has no action to take in the current state.
 */
export function computeMegaBotAction(
  megaState: MegaGameState,
  players: readonly MegaPlayerState[],
  botPlayerId: PlayerId,
  settings: RoomSettings,
): MegaAction | null {
  if (megaState.phase === 'GAME_OVER') return null;

  const bot = getMegaPlayer(players, botPlayerId);
  if (!bot || bot.bankrupt) return null;

  const difficulty: BotDifficulty = bot.botDifficulty ?? 'BALANCED';

  if (megaState.phase !== 'AUCTION') {
    const incomingTrade = megaState.activeTrades.find(
      (t) => t.status === 'PENDING' && t.toPlayerId === botPlayerId,
    );
    if (incomingTrade) {
      return {
        type: 'trade:respond',
        tradeId: incomingTrade.id,
        decision: evaluateMegaTrade(megaState, players, incomingTrade, bot, difficulty),
      };
    }
  }

  if (megaState.phase === 'AUCTION') {
    return decideMegaAuction(megaState, players, bot, difficulty);
  }

  if (megaState.phase === 'DEBT_RESOLUTION') {
    if (megaState.debt?.debtorId !== botPlayerId) return null;
    return decideMegaDebt(megaState, bot, settings);
  }

  if (megaState.currentPlayerId !== botPlayerId) {
    return null;
  }

  switch (megaState.phase) {
    case 'PRE_ROLL':
      return decidePreRollMega(megaState, players, bot, difficulty);

    case 'AWAITING_TRIPLES_TELEPORT':
      return {
        type: 'mega:teleport_triples',
        targetSpaceIndex: findBestTriplesTarget(megaState, players, bot),
      };

    case 'AWAITING_RING_BRIDGE_CHOICE': {
      const target = getAlignedBridgeTarget(bot.position);
      const targetRing = getRingForIndex(target);
      if (difficulty === 'EASY') {
        return { type: 'mega:choose_ring_bridge', cross: targetRing === 'INNER_PENTAGON' && bot.cash >= 3000 };
      }
      const shouldCross =
        targetRing === 'INNER_PENTAGON'
          ? bot.cash >= 2500
          : bot.cash < 1800 || !gamePropertyOwned(megaState, target);
      return { type: 'mega:choose_ring_bridge', cross: shouldCross };
    }

    case 'AWAITING_UTILITY_ROLL':
      return { type: 'game:roll_dice' };

    case 'AWAITING_BUY_DECISION': {
      const space = getMegaSpace(bot.position);
      if (space.type !== 'CITY' && space.type !== 'TRANSIT_HUB' && space.type !== 'UTILITY') {
        return { type: 'game:decline_property' };
      }
      if (bot.cash < space.price) {
        return { type: 'game:decline_property' };
      }
      if (difficulty === 'EASY') {
        return bot.cash - space.price >= 500
          ? { type: 'game:buy_property' }
          : { type: 'game:decline_property' };
      }
      if (wouldCompleteDistrictMonopoly(megaState, players, bot, space.index)) {
        return bot.cash - space.price >= 200
          ? { type: 'game:buy_property' }
          : { type: 'game:decline_property' };
      }
      const reserve = space.ring === 'INNER_PENTAGON' ? 600 : 400;
      return bot.cash - space.price >= reserve
        ? { type: 'game:buy_property' }
        : { type: 'game:decline_property' };
    }

    case 'TURN_END_READY':
      return decideTurnEndMega(megaState, players, bot, settings, difficulty);

    default:
      return null;
  }
}

function gamePropertyOwned(game: MegaGameState, idx: SpaceIndex): boolean {
  return Boolean(game.properties[idx]?.ownerId);
}

export { computeMegaPlayerNetWorth };
