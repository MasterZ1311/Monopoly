import type {
  MegaActionCardInstance,
  MegaGameState,
  MegaPlayerState,
  PlayerId,
  PublicPlayerView,
  PublicRoomView,
} from '@monopoly/shared';

export type PublicMegaGameView = Omit<
  MegaGameState,
  'chanceDeck' | 'communityChestDeck' | 'actionDeck'
> & {
  chanceRemaining?: number;
  communityChestRemaining?: number;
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
};

export function isMegaRoom(room: PublicRoomView | null): boolean {
  if (!room) return false;
  if (room.settings.mode === 'MEGA') return true;
  const g = room.game as unknown as { mode?: string } | null;
  return g?.mode === 'MEGA';
}

export function asMegaGame(game: unknown): PublicMegaGameView | null {
  if (!game || typeof game !== 'object') return null;
  const g = game as { mode?: string };
  if (g.mode !== 'MEGA') return null;
  return game as PublicMegaGameView;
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

export const TEAM_BADGE_COLORS: Record<string, { label: string; bg: string; text: string }> = {
  T1: { label: 'Team 1', bg: '#3B82F6', text: '#FFFFFF' },
  T2: { label: 'Team 2', bg: '#EF4444', text: '#FFFFFF' },
  T3: { label: 'Team 3', bg: '#10B981', text: '#0F172A' },
  T4: { label: 'Team 4', bg: '#F59E0B', text: '#0F172A' },
};
