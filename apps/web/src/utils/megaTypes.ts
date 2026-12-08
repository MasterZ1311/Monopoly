import {
  getMegaSpace,
  getSpace,
  getUltimateSpace,
  groupHasBuildings,
  MEGA_COLOR_GROUPS,
  MEGA_DISTRICTS,
  ULTIMATE_COLOR_GROUP_LIST,
  ULTIMATE_COLOR_GROUPS,
  type GameMode,
  type MegaActionCardInstance,
  type MegaColorGroup,
  type MegaGameState,
  type MegaPlayerState,
  type MegaVariant,
  type Player,
  type PlayerId,
  type PublicPlayerView,
  type PublicRoomView,
  type RollThreeCard,
  type SpaceIndex,
  type UltimateColorGroup,
  type UltimateGameState,
  type UltimatePlayerState,
} from '@monopoly/shared';
import {
  COLOR_GROUP_STYLE,
  MEGA_COLOR_GROUP_STYLE,
  ULTIMATE_COLOR_GROUP_STYLE,
} from './tokens';

export type PublicMegaGameView = Omit<
  MegaGameState,
  'chanceDeck' | 'communityChestDeck' | 'actionDeck'
> & {
  chanceRemaining?: number;
  communityChestRemaining?: number;
  actionRemaining?: number;
  turnDeadlineAt?: number | null;
  giftedTimeThisTurnBy?: PlayerId[];
  paused?: boolean;
  pausedAt?: number | null;
  pausedBy?: PlayerId | null;
};

export type PublicUltimateGameView = Omit<
  UltimateGameState,
  'chanceDeck' | 'communityChestDeck' | 'actionDeck' | 'rollThreeDeck'
> & {
  chanceRemaining?: number;
  communityChestRemaining?: number;
  actionRemaining?: number;
  rollThreeRemaining?: number;
  turnDeadlineAt?: number | null;
  giftedTimeThisTurnBy?: PlayerId[];
  paused?: boolean;
  pausedAt?: number | null;
  pausedBy?: PlayerId | null;
};

export type PublicMegaPlayerView = PublicPlayerView & {
  teamId?: string | null;
  busTickets?: number;
  actionHand?: MegaActionCardInstance[];
  actionCardCount?: number;
  rentShieldActive?: boolean;
  doubleRentActive?: boolean;
  taxDodgeActive?: boolean;
  subwayPending?: boolean;
  moveDirection?: 1 | -1;
  rollThreeCard?: RollThreeCard | null;
};

export function isMegaRoom(room: PublicRoomView | null): boolean {
  if (!room) return false;
  if (room.settings.mode === 'MEGA') return true;
  const g = room.game as unknown as { mode?: string } | null;
  return g?.mode === 'MEGA';
}

export function isUltimateRoom(room: PublicRoomView | null): boolean {
  if (!room) return false;
  const g = room.game as unknown as { variant?: string } | null;
  if (g?.variant === 'ULTIMATE_120') return true;
  return room.settings.mode === 'MEGA' && room.settings.megaVariant === 'ULTIMATE_120';
}

export function isPolygonMegaRoom(room: PublicRoomView | null): boolean {
  return isMegaRoom(room) && !isUltimateRoom(room);
}

export function asMegaGame(game: unknown): PublicMegaGameView | null {
  if (!game || typeof game !== 'object') return null;
  const g = game as { mode?: string; variant?: string };
  if (g.mode !== 'MEGA' || g.variant === 'ULTIMATE_120') return null;
  return game as PublicMegaGameView;
}

export function asUltimateGame(game: unknown): PublicUltimateGameView | null {
  if (!game || typeof game !== 'object') return null;
  const g = game as { mode?: string; variant?: string };
  if (g.mode !== 'MEGA' || g.variant !== 'ULTIMATE_120') return null;
  return game as PublicUltimateGameView;
}

export function asMegaPlayer(player: PublicPlayerView): MegaPlayerState {
  const p = player as PublicMegaPlayerView;
  return {
    ...p,
    teamId: p.teamId ?? null,
    busTickets: p.busTickets ?? 0,
    actionHand: p.actionHand ?? [],
    rentShieldActive: p.rentShieldActive ?? false,
    doubleRentActive: p.doubleRentActive ?? false,
    taxDodgeActive: p.taxDodgeActive ?? false,
  };
}

export function asUltimatePlayer(player: PublicPlayerView): UltimatePlayerState {
  const p = player as PublicMegaPlayerView;
  return {
    ...p,
    teamId: p.teamId ?? null,
    busTickets: p.busTickets ?? 0,
    actionHand: p.actionHand ?? [],
    subwayPending: p.subwayPending ?? false,
    moveDirection: p.moveDirection ?? 1,
    rollThreeCard: p.rollThreeCard ?? null,
    rentShieldActive: p.rentShieldActive ?? false,
    doubleRentActive: p.doubleRentActive ?? false,
    taxDodgeActive: p.taxDodgeActive ?? false,
  };
}

export const TEAM_BADGE_COLORS: Record<string, { label: string; bg: string; text: string }> = {
  T1: { label: 'Team 1', bg: '#3B82F6', text: '#FFFFFF' },
  T2: { label: 'Team 2', bg: '#EF4444', text: '#FFFFFF' },
  T3: { label: 'Team 3', bg: '#10B981', text: '#0F172A' },
  T4: { label: 'Team 4', bg: '#F59E0B', text: '#0F172A' },
};

export interface AnySpaceSummary {
  index: SpaceIndex;
  name: string;
  price?: number;
  mortgageValue?: number;
  houseCost?: number;
  badgeHex?: string;
  badgeTextHex?: string;
  badgeLabel?: string;
  isGroupProperty: boolean;
  groupKey?: string;
}

export function getAnySpaceInfo(
  mode: GameMode,
  megaVariant: MegaVariant,
  spaceIndex: SpaceIndex,
): AnySpaceSummary {
  if (mode === 'MEGA' && megaVariant === 'ULTIMATE_120') {
    const sp = getUltimateSpace(spaceIndex);
    if (sp.type === 'STREET') {
      const st = ULTIMATE_COLOR_GROUP_STYLE[sp.colorGroup];
      return {
        index: sp.index,
        name: sp.name,
        price: sp.price,
        mortgageValue: sp.mortgageValue,
        houseCost: sp.houseCost,
        badgeHex: st.hex,
        badgeTextHex: st.textHex,
        badgeLabel: st.label,
        isGroupProperty: true,
        groupKey: sp.colorGroup,
      };
    }
    return {
      index: sp.index,
      name: sp.name,
      price: 'price' in sp ? sp.price : undefined,
      mortgageValue: 'mortgageValue' in sp ? sp.mortgageValue : undefined,
      badgeHex: sp.type === 'RAILROAD' ? '#0EA5E9' : sp.type === 'CAB_COMPANY' ? '#FACC15' : undefined,
      badgeTextHex: '#0F172A',
      isGroupProperty: false,
    };
  }

  if (mode === 'MEGA') {
    const sp = getMegaSpace(spaceIndex);
    if (sp.type === 'CITY') {
      const st = MEGA_COLOR_GROUP_STYLE[sp.colorGroup];
      return {
        index: sp.index,
        name: sp.name,
        price: sp.price,
        mortgageValue: sp.mortgageValue,
        houseCost: sp.houseCost,
        badgeHex: st.hex,
        badgeTextHex: st.textHex,
        badgeLabel: st.label,
        isGroupProperty: true,
        groupKey: sp.colorGroup,
      };
    }
    return {
      index: sp.index,
      name: sp.name,
      price: 'price' in sp ? sp.price : undefined,
      mortgageValue: 'mortgageValue' in sp ? sp.mortgageValue : undefined,
      badgeHex: sp.type === 'TRANSIT_HUB' ? '#0EA5E9' : undefined,
      badgeTextHex: '#0F172A',
      isGroupProperty: false,
    };
  }

  const sp = getSpace(spaceIndex);
  if (sp.type === 'PROPERTY') {
    const st = COLOR_GROUP_STYLE[sp.colorGroup];
    return {
      index: sp.index,
      name: sp.name,
      price: sp.price,
      mortgageValue: sp.mortgageValue,
      houseCost: sp.houseCost,
      badgeHex: st.hex,
      badgeTextHex: st.textHex,
      badgeLabel: st.label,
      isGroupProperty: true,
      groupKey: sp.colorGroup,
    };
  }
  return {
    index: sp.index,
    name: sp.name,
    price: 'price' in sp ? sp.price : undefined,
    mortgageValue: 'mortgageValue' in sp ? sp.mortgageValue : undefined,
    isGroupProperty: false,
  };
}

export function hasAnyGroupBuildings(
  mode: GameMode,
  megaVariant: MegaVariant,
  properties: Record<number, { houses?: number }>,
  spaceIndex: SpaceIndex,
): boolean {
  if (mode === 'MEGA' && megaVariant === 'ULTIMATE_120') {
    const sp = getUltimateSpace(spaceIndex);
    if (sp.type !== 'STREET') return false;
    return ULTIMATE_COLOR_GROUPS[sp.colorGroup].some((i) => (properties[i]?.houses ?? 0) > 0);
  }
  if (mode === 'MEGA') {
    const sp = getMegaSpace(spaceIndex);
    if (sp.type !== 'CITY') return false;
    return MEGA_DISTRICTS[sp.colorGroup].some((i) => (properties[i]?.houses ?? 0) > 0);
  }
  const sp = getSpace(spaceIndex);
  if (sp.type !== 'PROPERTY') return false;
  return groupHasBuildings(properties as Parameters<typeof groupHasBuildings>[0], sp.colorGroup);
}

export function computeAnyNetWorth(
  game: {
    properties: Record<number, { spaceIndex: number; ownerId: string | null; houses: number; hasDepot?: boolean }>;
    stocks?: Record<string, { sharePrice: number; sharesOwnedByPlayer: Record<string, number> }>;
  },
  player: Player,
  mode: GameMode,
  megaVariant: MegaVariant,
): number {
  if (player.bankrupt) return 0;
  let total = player.cash;
  for (const prop of Object.values(game.properties)) {
    if (prop.ownerId !== player.id) continue;
    const info = getAnySpaceInfo(mode, megaVariant, prop.spaceIndex);
    if (info.price) total += info.price;
    if (info.houseCost && prop.houses > 0) total += prop.houses * info.houseCost;
    if (prop.hasDepot) total += 500;
  }
  if (game.stocks) {
    for (const stock of Object.values(game.stocks)) {
      total += (stock.sharesOwnedByPlayer[player.id] ?? 0) * stock.sharePrice;
    }
  }
  return total;
}

export function getMegaGroupKeys(megaVariant: MegaVariant): string[] {
  return megaVariant === 'ULTIMATE_120'
    ? [...ULTIMATE_COLOR_GROUP_LIST]
    : [...MEGA_COLOR_GROUPS];
}

export function getMegaGroupIndices(megaVariant: MegaVariant, groupKey: string): SpaceIndex[] {
  if (megaVariant === 'ULTIMATE_120') {
    return ULTIMATE_COLOR_GROUPS[groupKey as UltimateColorGroup] ?? [];
  }
  return MEGA_DISTRICTS[groupKey as MegaColorGroup] ?? [];
}

export function getMegaJailBail(megaVariant: MegaVariant): number {
  return megaVariant === 'ULTIMATE_120' ? 50 : 250;
}

export function getMegaDepotCost(megaVariant: MegaVariant): number {
  return megaVariant === 'ULTIMATE_120' ? 100 : 500;
}

export function getMegaBuildCosts(
  game: PublicMegaGameView | PublicUltimateGameView,
  megaVariant: MegaVariant,
  baseHouseCost: number,
): { houseCost: number; skyscraperCost: number; housingBoomActive: boolean } {
  if (megaVariant === 'ULTIMATE_120') {
    return {
      houseCost: baseHouseCost,
      skyscraperCost: baseHouseCost,
      housingBoomActive: false,
    };
  }
  const poly = game as PublicMegaGameView;
  const housingBoomActive = poly.activeMarketEvent?.event.id === 'HOUSING_BOOM';
  const houseCost = housingBoomActive ? Math.round(baseHouseCost * 0.75) : baseHouseCost;
  const rawSky = Math.round(baseHouseCost * 1.5);
  const skyscraperCost = housingBoomActive ? Math.round(rawSky * 0.75) : rawSky;
  return { houseCost, skyscraperCost, housingBoomActive };
}

export interface GroupOwnershipSummary {
  indices: SpaceIndex[];
  ownedByYou: SpaceIndex[];
  allianceOwnedCount: number;
  isFullMonopoly: boolean;
  isBuildableGroup: boolean;
  anyMortgaged: boolean;
  anyBuildings: boolean;
  minHouses: number;
  maxHouses: number;
}

export function getMegaGroupStatus(
  game: PublicMegaGameView | PublicUltimateGameView,
  players: ReadonlyArray<{ id: string; teamId?: string | null }>,
  you: { id: string; teamId?: string | null } | null,
  megaVariant: MegaVariant,
  groupKey: string,
): GroupOwnershipSummary {
  const indices = getMegaGroupIndices(megaVariant, groupKey);
  const ownedByYou = you
    ? indices.filter((idx) => game.properties[idx]?.ownerId === you.id)
    : [];

  let allianceOwnedCount = 0;
  if (you) {
    const teamMode = Boolean((game as { teamMode?: boolean }).teamMode);
    for (const idx of indices) {
      const ownerId = game.properties[idx]?.ownerId;
      if (!ownerId) continue;
      if (ownerId === you.id) {
        allianceOwnedCount += 1;
      } else if (teamMode && you.teamId) {
        const owner = players.find((p) => p.id === ownerId);
        if (owner?.teamId && owner.teamId === you.teamId) {
          allianceOwnedCount += 1;
        }
      }
    }
  }

  const isFullMonopoly = indices.length > 0 && allianceOwnedCount === indices.length;
  const majorityThreshold = indices.length <= 2 ? indices.length : indices.length - 1;
  const isBuildableGroup =
    megaVariant === 'ULTIMATE_120'
      ? indices.length > 0 && allianceOwnedCount >= majorityThreshold
      : isFullMonopoly;

  const anyMortgaged = indices.some((idx) => game.properties[idx]?.mortgaged === true);
  const anyBuildings = indices.some((idx) => (game.properties[idx]?.houses ?? 0) > 0);
  const houseCounts = indices.map((idx) => game.properties[idx]?.houses ?? 0);
  const minHouses = houseCounts.length > 0 ? Math.min(...houseCounts) : 0;
  const maxHouses = houseCounts.length > 0 ? Math.max(...houseCounts) : 0;

  return {
    indices,
    ownedByYou,
    allianceOwnedCount,
    isFullMonopoly,
    isBuildableGroup,
    anyMortgaged,
    anyBuildings,
    minHouses,
    maxHouses,
  };
}
