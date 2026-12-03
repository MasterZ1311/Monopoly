import type {
  GameState,
  PublicGameView,
  PublicRoomView,
  RoomState,
} from '@monopoly/shared';

/**
 * Strips hidden deck order (`chanceDeck`, `communityChestDeck`) from GameState,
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
 * Strips `playerSecrets`, `passwordHash`, and hidden deck orders before sending room state to any client.
 */
export function sanitizeRoomForClient(room: RoomState, spectatorCount = 0): PublicRoomView {
  const { playerSecrets: _secrets, passwordHash, game, ...rest } = room;
  return {
    ...rest,
    hasPassword: Boolean(passwordHash),
    spectatorCount,
    game: game ? sanitizeGameForClient(game) : null,
  };
}
