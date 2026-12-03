import {
  COLOR_GROUP_SPACES,
  RAILROAD_SPACES,
  UTILITY_SPACES,
  getSpace,
} from '../data/index.js';
import type {
  ColorGroup,
  EngineState,
  GameLogEntry,
  GameState,
  Player,
  PlayerId,
  PropertyState,
  SpaceIndex,
} from '../types/index.js';

export function cloneEngineState(state: EngineState): EngineState {
  return {
    game: {
      ...state.game,
      turnOrder: [...state.game.turnOrder],
      giftedTimeThisTurnBy: [...state.game.giftedTimeThisTurnBy],
      properties: Object.fromEntries(
        Object.entries(state.game.properties).map(([k, v]) => [Number(k), { ...v }]),
      ),
      chanceDeck: [...state.game.chanceDeck],
      communityChestDeck: [...state.game.communityChestDeck],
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
      debt: state.game.debt
        ? {
            ...state.game.debt,
            pendingMortgagedTransfers: state.game.debt.pendingMortgagedTransfers
              ? [...state.game.debt.pendingMortgagedTransfers]
              : undefined,
          }
        : null,
      log: [...state.game.log],
    },
    players: state.players.map((p) => ({ ...p })),
  };
}

export function getPlayer(players: readonly Player[], playerId: PlayerId): Player | undefined {
  return players.find((p) => p.id === playerId);
}

export function getActivePlayers(players: readonly Player[], turnOrder: readonly PlayerId[]): Player[] {
  return turnOrder
    .map((id) => players.find((p) => p.id === id))
    .filter((p): p is Player => p !== undefined && !p.bankrupt);
}

export function getNextActivePlayerId(
  players: readonly Player[],
  turnOrder: readonly PlayerId[],
  currentPlayerId: PlayerId,
): PlayerId {
  const idx = turnOrder.indexOf(currentPlayerId);
  const len = turnOrder.length;
  for (let offset = 1; offset <= len; offset++) {
    const candidateId = turnOrder[(idx + offset) % len]!;
    const p = getPlayer(players, candidateId);
    if (p && !p.bankrupt) {
      return candidateId;
    }
  }
  return currentPlayerId;
}

export function hasMonopoly(
  properties: Record<SpaceIndex, PropertyState>,
  playerId: PlayerId,
  colorGroup: ColorGroup,
): boolean {
  const indices = COLOR_GROUP_SPACES[colorGroup];
  return indices.every((idx) => properties[idx]?.ownerId === playerId);
}

export function groupHasBuildings(
  properties: Record<SpaceIndex, PropertyState>,
  colorGroup: ColorGroup,
): boolean {
  const indices = COLOR_GROUP_SPACES[colorGroup];
  return indices.some((idx) => (properties[idx]?.houses ?? 0) > 0);
}

export function groupHasMortgaged(
  properties: Record<SpaceIndex, PropertyState>,
  colorGroup: ColorGroup,
): boolean {
  const indices = COLOR_GROUP_SPACES[colorGroup];
  return indices.some((idx) => properties[idx]?.mortgaged === true);
}

export function countOwnedRailroads(
  properties: Record<SpaceIndex, PropertyState>,
  playerId: PlayerId,
): number {
  return RAILROAD_SPACES.filter((idx) => properties[idx]?.ownerId === playerId).length;
}

export function countOwnedUtilities(
  properties: Record<SpaceIndex, PropertyState>,
  playerId: PlayerId,
): number {
  return UTILITY_SPACES.filter((idx) => properties[idx]?.ownerId === playerId).length;
}

export function computePlayerNetWorth(game: GameState, player: Player): number {
  if (player.bankrupt) return 0;
  let total = player.cash;
  for (const prop of Object.values(game.properties)) {
    if (prop.ownerId !== player.id) continue;
    const space = getSpace(prop.spaceIndex);
    if (space.type === 'PROPERTY') {
      total += space.price;
      total += prop.houses * space.houseCost;
    } else if (space.type === 'RAILROAD' || space.type === 'UTILITY') {
      total += space.price;
    }
  }
  return total;
}

export function computePlayerTotalsBuildings(
  game: GameState,
  playerId: PlayerId,
): { houses: number; hotels: number } {
  let houses = 0;
  let hotels = 0;
  for (const prop of Object.values(game.properties)) {
    if (prop.ownerId !== playerId) continue;
    if (prop.houses === 5) {
      hotels += 1;
    } else if (prop.houses > 0) {
      houses += prop.houses;
    }
  }
  return { houses, hotels };
}

export function appendLog(
  game: GameState,
  entry: Omit<GameLogEntry, 'id'>,
): void {
  const id = `log_${game.turnNumber}_${game.log.length}_${entry.timestamp}`;
  game.log.push({ id, ...entry });
  if (game.log.length > 150) {
    game.log.splice(0, game.log.length - 150);
  }
}
