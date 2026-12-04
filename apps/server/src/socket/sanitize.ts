import type {
  GameState,
  MegaGameState,
  MegaPlayerState,
  Player,
  PlayerId,
  PublicGameView,
  PublicPlayerView,
  PublicRoomView,
  RoomState,
} from '@monopoly/shared';

export type PublicMegaGameView = Omit<
  MegaGameState,
  'chanceDeck' | 'communityChestDeck' | 'actionDeck'
> & {
  chanceRemaining: number;
  communityChestRemaining: number;
  actionRemaining: number;
};

export type PublicMegaPlayerView = MegaPlayerState & {
  actionCardCount: number;
};

export function isMegaGame(game: GameState | MegaGameState | null | undefined): game is MegaGameState {
  return Boolean(game && (game as Partial<MegaGameState>).mode === 'MEGA');
}

/**
 * Strips hidden deck order (`chanceDeck`, `communityChestDeck`) from Classic GameState,
 * exposing only remaining card counts.
 */
export function sanitizeGameForClient(game: GameState): PublicGameView {
  const { chanceDeck, communityChestDeck, ...rest } = game;
  return {
    ...rest,
    chanceRemaining: chanceDeck.length,
    communityChestRemaining: communityChestDeck.length,
  };
}

/**
 * Strips hidden deck order (`chanceDeck`, `communityChestDeck`, `actionDeck`) from MegaGameState,
 * exposing only remaining card counts.
 */
export function sanitizeMegaGameForClient(game: MegaGameState): PublicMegaGameView {
  const { chanceDeck, communityChestDeck, actionDeck, ...rest } = game;
  return {
    ...rest,
    chanceRemaining: chanceDeck.length,
    communityChestRemaining: communityChestDeck.length,
    actionRemaining: actionDeck.length,
  };
}

/**
 * Redacts opponents' secret `actionHand` so each viewer only sees their own cards,
 * while exposing `actionCardCount` for every player.
 */
export function sanitizePlayersForClient(
  players: readonly (Player | MegaPlayerState)[],
  viewerPlayerId?: PlayerId | null,
): PublicPlayerView[] {
  return players.map((p) => {
    if ('actionHand' in p && Array.isArray(p.actionHand)) {
      const isSelf = Boolean(viewerPlayerId && p.id === viewerPlayerId);
      const sanitized: PublicMegaPlayerView = {
        ...p,
        actionCardCount: p.actionHand.length,
        actionHand: isSelf ? p.actionHand : [],
      };
      return sanitized;
    }
    return p;
  });
}

/**
 * Strips `playerSecrets`, `passwordHash`, hidden deck orders, and opponents' secret `actionHand`
 * before sending room state to any client.
 */
export function sanitizeRoomForClient(
  room: RoomState,
  spectatorCount = 0,
  viewerPlayerId?: PlayerId | null,
): PublicRoomView {
  const { playerSecrets: _secrets, passwordHash, game, players, ...rest } = room;
  const sanitizedGame = game
    ? isMegaGame(game)
      ? (sanitizeMegaGameForClient(game) as unknown as PublicGameView)
      : sanitizeGameForClient(game)
    : null;

  return {
    ...rest,
    hasPassword: Boolean(passwordHash),
    spectatorCount,
    players: sanitizePlayersForClient(players, viewerPlayerId),
    game: sanitizedGame,
  };
}
