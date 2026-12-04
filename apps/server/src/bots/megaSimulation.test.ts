import {
  DEFAULT_ROOM_SETTINGS,
  TOKEN_IDS,
  applyMegaAction,
  createInitialMegaGameState,
  createSeededRng,
} from '@monopoly/shared';
import type {
  MegaEngineState,
  MegaWinCondition,
  Player,
  RoomSettings,
} from '@monopoly/shared';
import { describe, expect, it } from 'vitest';
import { computeMegaBotAction } from './index.js';

function makeMegaBotPlayers(count: number): Player[] {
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
    id: `mbot_${i + 1}`,
    seatIndex: i,
    name: `MegaBot ${i + 1}`,
    token: TOKEN_IDS[i]!,
    colorHex: colors[i % colors.length]!,
    isBot: true,
    botDifficulty: i % 3 === 0 ? 'EASY' : 'BALANCED',
    isHost: i === 0,
    connected: true,
    disconnectedAt: null,
    ready: true,
    cash: 10000,
    position: 0,
    inJail: false,
    jailTurns: 0,
    getOutOfJailChance: false,
    getOutOfJailChest: false,
    bankrupt: false,
    timeBankRemainingMs: DEFAULT_ROOM_SETTINGS.timeBankSeconds * 1000,
    consecutiveTimeouts: 0,
  }));
}

function getActingMegaPlayerId(state: MegaEngineState): string | null {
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

describe('Mega Bot AI 50-Game 12-Bot Simulation', () => {
  it('completes 50 12-bot Mega games across LAST_STANDING, WEALTH_TARGET, and TURN_CAP with zero infinite loops', { timeout: 30_000 }, () => {
    const MAX_TURNS_SAFETY = 1200;
    const MAX_ACTIONS_PER_TURN = 400;

    let gameOverCount = 0;
    let stalemateCapCount = 0;
    let totalActions = 0;

    const winConditions: MegaWinCondition[] = [
      { type: 'WEALTH_TARGET', targetNetWorth: 50_000 },
      { type: 'TURN_CAP', maxRounds: 40 },
      { type: 'LAST_STANDING' },
    ];

    for (let seed = 1; seed <= 50; seed++) {
      const rng = createSeededRng(1000 + seed);
      const players = makeMegaBotPlayers(12);
      const winCondition = winConditions[seed % winConditions.length]!;
      const teamsEnabled = seed % 4 === 0;
      const playerTeams: Record<string, string | null> = {};
      if (teamsEnabled) {
        players.forEach((p, idx) => {
          playerTeams[p.id] = `team_${(idx % 4) + 1}`;
        });
      }

      const settings: RoomSettings = {
        ...DEFAULT_ROOM_SETTINGS,
        maxPlayers: 12,
        startingCash: 10000,
      };

      let state = createInitialMegaGameState(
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

        const actorId = getActingMegaPlayerId(state);
        let action = actorId
          ? computeMegaBotAction(state.game, state.players, actorId, settings)
          : null;

        if (!action && state.game.phase === 'AUCTION') {
          action = { type: 'auction:timeout' };
        }

        expect(action).not.toBeNull();
        const actor = actorId ?? state.game.currentPlayerId;
        const result = applyMegaAction(state, actor, action!, rng, settings, 1000 + totalActions);
        expect(result.ok).toBe(true);
        if (!result.ok) {
          throw new Error(`Mega seed ${seed} failed ${action!.type}: ${result.message}`);
        }

        state = { game: result.game, players: result.players };
        totalActions += 1;
      }

      if (state.game.phase === 'GAME_OVER') {
        gameOverCount += 1;
        expect(state.game.winnerId).not.toBeNull();
      } else {
        stalemateCapCount += 1;
        expect(state.game.turnNumber).toBeGreaterThan(MAX_TURNS_SAFETY);
      }
    }

    // eslint-disable-next-line no-console
    console.info(
      `[Mega Bot Simulation] 50 games (12 bots): ${gameOverCount} GAME_OVER, ${stalemateCapCount} safety-capped (>${MAX_TURNS_SAFETY} turns), ${totalActions} total actions`,
    );
    expect(gameOverCount + stalemateCapCount).toBe(50);
    expect(gameOverCount).toBeGreaterThan(30);
  });
});
