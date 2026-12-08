import {
  DEFAULT_ROOM_SETTINGS,
  TOKEN_IDS,
  applyUltimateAction,
  createInitialUltimateGameState,
  createSeededRng,
} from '@monopoly/shared';
import type {
  MegaWinCondition,
  Player,
  RoomSettings,
  UltimateEngineState,
} from '@monopoly/shared';
import { describe, expect, it } from 'vitest';
import { computeUltimateBotAction } from './index.js';

function makeUltimateBotPlayers(count: number): Player[] {
  const colors = [
    '#e11d48',
    '#2563eb',
    '#16a34a',
    '#d97706',
    '#9333ea',
    '#0891b2',
    '#db2777',
    '#4f46e5',
    '#059669',
    '#ea580c',
    '#7c3aed',
    '#0284c7',
  ];
  return Array.from({ length: count }, (_, i) => ({
    id: `ubot_${i + 1}`,
    seatIndex: i,
    name: `UltimateBot ${i + 1}`,
    token: TOKEN_IDS[i]!,
    colorHex: colors[i % colors.length]!,
    isBot: true,
    botDifficulty: i % 3 === 0 ? 'EASY' : 'BALANCED',
    isHost: i === 0,
    connected: true,
    disconnectedAt: null,
    ready: true,
    cash: 2500,
    position: 58,
    inJail: false,
    jailTurns: 0,
    getOutOfJailChance: false,
    getOutOfJailChest: false,
    bankrupt: false,
    timeBankRemainingMs: DEFAULT_ROOM_SETTINGS.timeBankSeconds * 1000,
    consecutiveTimeouts: 0,
  }));
}

function getActingUltimatePlayerId(state: UltimateEngineState): string | null {
  const { game } = state;
  if (game.phase === 'GAME_OVER') return null;
  if (game.phase === 'AUCTION' && game.auction) {
    for (const bidderId of game.auction.activeBidderIds) {
      if (bidderId !== game.auction.highestBidderId) {
        return bidderId;
      }
    }
    return null;
  }
  if (game.phase === 'DEBT_RESOLUTION' && game.debt) {
    return game.debt.debtorId;
  }
  return game.currentPlayerId;
}

describe('Ultimate Monopoly (120-space) Bot AI Simulation', () => {
  it(
    'completes 15 12-bot ULTIMATE_120 games across WEALTH_TARGET, TURN_CAP, and LAST_STANDING with zero deadlocks',
    { timeout: 60_000 },
    () => {
      const MAX_TURNS_SAFETY = 600;
      const MAX_ACTIONS_PER_TURN = 400;

      let gameOverCount = 0;
      let safetyCapCount = 0;
      let totalActions = 0;

      const winConditions: MegaWinCondition[] = [
        { type: 'WEALTH_TARGET', targetNetWorth: 12_000 },
        { type: 'TURN_CAP', maxRounds: 25 },
        { type: 'LAST_STANDING' },
      ];

      for (let seed = 1; seed <= 15; seed++) {
        const rng = createSeededRng(2000 + seed);
        const players = makeUltimateBotPlayers(12);
        const winCondition = winConditions[seed % winConditions.length]!;
        const teamsEnabled = seed % 3 === 0;
        const playerTeams: Record<string, string | null> = {};
        if (teamsEnabled) {
          players.forEach((p, idx) => {
            playerTeams[p.id] = `team_${(idx % 4) + 1}`;
          });
        }

        const settings: RoomSettings = {
          ...DEFAULT_ROOM_SETTINGS,
          mode: 'MEGA',
          megaVariant: 'ULTIMATE_120',
          maxPlayers: 12,
          startingCash: 2500,
          freeParkingPot: true,
        };

        let state = createInitialUltimateGameState(
          players,
          settings,
          rng,
          { winCondition, teamsEnabled, playerTeams },
          1000,
        );

        let lastTurnNumber = state.game.turnNumber;
        let actionsThisTurn = 0;

        while (state.game.phase !== 'GAME_OVER' && state.game.turnNumber <= MAX_TURNS_SAFETY) {
          if (state.game.turnNumber !== lastTurnNumber) {
            lastTurnNumber = state.game.turnNumber;
            actionsThisTurn = 0;
          }
          actionsThisTurn += 1;
          expect(actionsThisTurn).toBeLessThanOrEqual(MAX_ACTIONS_PER_TURN);

          const actorId = getActingUltimatePlayerId(state);
          let action = actorId
            ? computeUltimateBotAction(state.game, state.players, actorId, settings)
            : null;

          if (!action && state.game.phase === 'AUCTION') {
            action = { type: 'auction:timeout' };
          }

          expect(action).not.toBeNull();
          const actor = actorId ?? state.game.currentPlayerId;
          const result = applyUltimateAction(
            state,
            actor,
            action!,
            rng,
            settings,
            1000 + totalActions,
          );
          expect(result.ok).toBe(true);
          if (!result.ok) {
            throw new Error(`Ultimate seed ${seed} failed ${action!.type}: ${result.message}`);
          }

          state = { game: result.game, players: result.players };
          totalActions += 1;
        }

        if (state.game.phase === 'GAME_OVER') {
          gameOverCount += 1;
          expect(state.game.winnerId).not.toBeNull();
        } else {
          safetyCapCount += 1;
          expect(state.game.turnNumber).toBeGreaterThan(MAX_TURNS_SAFETY);
        }
      }

      expect(gameOverCount + safetyCapCount).toBe(15);
      expect(gameOverCount).toBeGreaterThanOrEqual(8);
    },
  );
});
