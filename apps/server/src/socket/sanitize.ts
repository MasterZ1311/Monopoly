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
  UltimateGameState,
  UltimatePlayerState,
} from '@monopoly/shared';

export type PublicMegaGameView = Omit<
  MegaGameState,
  'chanceDeck' | 'communityChestDeck' | 'actionDeck'
> & {
  chanceRemaining: number;
  communityChestRemaining: number;
  actionRemaining: number;
};

export type PublicUltimateGameView = Omit<
  UltimateGameState,
  'chanceDeck' | 'communityChestDeck' | 'actionDeck' | 'rollThreeDeck'
> & {
  chanceRemaining: number;
  communityChestRemaining: number;
  actionRemaining: number;
  rollThreeRemaining: number;
};

export type PublicMegaPlayerView = (MegaPlayerState | UltimatePlayerState) & {
  actionCardCount: number;
};

export function isMegaGame(
  game: GameState | MegaGameState | UltimateGameState | null | undefined,
): game is MegaGameState | UltimateGameState {
  return Boolean(game && (game as Partial<MegaGameState>).mode === 'MEGA');
}

export function isUltimateGame(
  game: GameState | MegaGameState | UltimateGameState | null | undefined,
): game is UltimateGameState {
  return Boolean(
    isMegaGame(game) && (game as Partial<UltimateGameState>).variant === 'ULTIMATE_120',
  );
}

export function isPolygonMegaGame(
  game: GameState | MegaGameState | UltimateGameState | null | undefined,
): game is MegaGameState {
  return Boolean(isMegaGame(game) && !isUltimateGame(game));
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
 * Strips hidden deck order from UltimateGameState, exposing only remaining card counts.
 */
export function sanitizeUltimateGameForClient(game: UltimateGameState): PublicUltimateGameView {
  const { chanceDeck, communityChestDeck, actionDeck, rollThreeDeck, ...rest } = game;
  return {
    ...rest,
    chanceRemaining: chanceDeck.length,
    communityChestRemaining: communityChestDeck.length,
    actionRemaining: actionDeck.length,
    rollThreeRemaining: rollThreeDeck.length,
  };
}

/**
 * Redacts opponents' secret `actionHand` so each viewer only sees their own cards,
 * while exposing `actionCardCount` for every player.
 */
export function sanitizePlayersForClient(
  players: readonly (Player | MegaPlayerState | UltimatePlayerState)[],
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
    ? isUltimateGame(game)
      ? (sanitizeUltimateGameForClient(game) as unknown as PublicGameView)
      : isPolygonMegaGame(game)
        ? (sanitizeMegaGameForClient(game as MegaGameState) as unknown as PublicGameView)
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
