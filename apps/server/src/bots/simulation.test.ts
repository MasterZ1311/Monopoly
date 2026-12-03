import {
  DEFAULT_ROOM_SETTINGS,
  TOKEN_IDS,
  applyGameAction,
  createInitialGameState,
  createSeededRng,
} from '@monopoly/shared';
import type {
  EngineState,
  Player,
  RoomSettings,
  TradeOffer,
} from '@monopoly/shared';
import { describe, expect, it } from 'vitest';
import { computeBotAction, evaluateBotTrade } from './index.js';

function makeBotPlayers(count: number): Player[] {
  const colors = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2'];
  return Array.from({ length: count }, (_, i) => ({
    id: `bot_${i + 1}`,
    seatIndex: i,
    name: `Bot ${i + 1}`,
    token: TOKEN_IDS[i]!,
    colorHex: colors[i % colors.length]!,
    isBot: true,
    botDifficulty: i % 2 === 0 ? 'BALANCED' : 'EASY',
    isHost: i === 0,
    connected: true,
    disconnectedAt: null,
    ready: true,
    cash: DEFAULT_ROOM_SETTINGS.startingCash,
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

function getActingPlayerId(state: EngineState): string | null {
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

describe('Bot AI Simulation & Policy', () => {
  it('completes 100 bot-vs-bot headless games with zero exceptions and zero infinite loops', { timeout: 15_000 }, () => {
    const MAX_TURNS = 400;
    const MAX_ACTIONS_PER_TURN = 100;

    let gameOverCount = 0;
    let stalemateCapCount = 0;
    let totalActions = 0;

    for (let seed = 1; seed <= 100; seed++) {
      const rng = createSeededRng(seed);
      const playerCount = 2 + (seed % 4); // 2..5 players
      const players = makeBotPlayers(playerCount);
      const settings: RoomSettings = {
        ...DEFAULT_ROOM_SETTINGS,
        incomeTaxMode: seed % 5 === 0 ? 'choice_10_percent' : 'flat_200',
        freeParkingPot: seed % 7 === 0,
      };

      let state: EngineState = createInitialGameState(players, settings, rng, 1000);
      let lastTurnNumber = state.game.turnNumber;
      let actionsThisTurn = 0;

      while (state.game.phase !== 'GAME_OVER' && state.game.turnNumber <= MAX_TURNS) {
        if (state.game.turnNumber !== lastTurnNumber) {
          lastTurnNumber = state.game.turnNumber;
          actionsThisTurn = 0;
        }
        actionsThisTurn += 1;
        expect(actionsThisTurn).toBeLessThanOrEqual(MAX_ACTIONS_PER_TURN);

        const actorId = getActingPlayerId(state);
        let action = actorId ? computeBotAction(state, actorId, settings) : null;

        if (!action && state.game.phase === 'AUCTION') {
          action = { type: 'auction:timeout' };
        }

        expect(action).not.toBeNull();
        const actor = actorId ?? state.game.currentPlayerId;
        const result = applyGameAction(state, actor, action!, rng, settings, 1000 + totalActions);
        expect(result.ok).toBe(true);
        if (!result.ok) {
          throw new Error(`Seed ${seed} failed action ${action!.type}: ${result.message}`);
        }

        state = { game: result.game, players: result.players };
        totalActions += 1;
      }

      if (state.game.phase === 'GAME_OVER') {
        gameOverCount += 1;
        expect(state.game.winnerId).not.toBeNull();
        const active = state.players.filter((p) => !p.bankrupt);
        expect(active).toHaveLength(1);
      } else {
        stalemateCapCount += 1;
        expect(state.game.turnNumber).toBeGreaterThan(MAX_TURNS);
      }
    }

    // eslint-disable-next-line no-console
    console.info(
      `[Bot Simulation] 100 games: ${gameOverCount} GAME_OVER, ${stalemateCapCount} stalemate-capped (>${MAX_TURNS} turns), ${totalActions} total actions`,
    );
    expect(gameOverCount + stalemateCapCount).toBe(100);
    expect(gameOverCount).toBeGreaterThan(0);
  });

  it('handles Jail, Income Tax, Building ROI, Debt Liquidation, and Trade Evaluation', () => {
    const rng = createSeededRng(42);
    const players = makeBotPlayers(2);
    const settings = { ...DEFAULT_ROOM_SETTINGS, incomeTaxMode: 'choice_10_percent' as const };
    const state = createInitialGameState(players, settings, rng, 1000);
    const bot1 = state.players[0]!; // BALANCED
    const bot2 = state.players[1]!; // EASY

    // 1. Income Tax choice: net worth 1500 -> 10% = 150 < 200 -> TEN_PERCENT
    state.game.currentPlayerId = bot1.id;
    state.game.phase = 'AWAITING_INCOME_TAX_CHOICE';
    expect(computeBotAction(state, bot1.id, settings)).toEqual({
      type: 'game:choose_income_tax',
      choice: 'TEN_PERCENT',
    });

    // 2. Jail early game: BALANCED pays fine when cash >= 150
    state.game.phase = 'PRE_ROLL';
    bot1.inJail = true;
    expect(computeBotAction(state, bot1.id, settings)).toEqual({ type: 'jail:pay_fine' });

    // 3. Even-building on Orange monopoly in TURN_END_READY
    bot1.inJail = false;
    state.game.phase = 'TURN_END_READY';
    state.game.properties[16]!.ownerId = bot1.id;
    state.game.properties[18]!.ownerId = bot1.id;
    state.game.properties[19]!.ownerId = bot1.id;
    const buildAction = computeBotAction(state, bot1.id, settings);
    expect(buildAction).toEqual({ type: 'build:house', spaceIndex: 16 });

    // 4. Debt resolution: hotel downgrade blocked when bankHouses < 4 -> declares bankruptcy
    state.game.phase = 'DEBT_RESOLUTION';
    state.game.bankHouses = 2;
    state.game.properties[16]!.houses = 5;
    state.game.properties[18]!.houses = 5;
    state.game.properties[19]!.houses = 5;
    bot1.cash = 10;
    state.game.debt = {
      debtorId: bot1.id,
      creditorId: 'BANK',
      amountOwed: 500,
      reason: 'Test Debt',
      resumePhase: 'TURN_END_READY',
    };
    expect(computeBotAction(state, bot1.id, settings)).toEqual({
      type: 'debt:declare_bankruptcy',
    });

    // 5. Trade evaluation: rejects lopsided offer giving opponent a monopoly
    state.game.properties[16]!.ownerId = bot2.id;
    state.game.properties[18]!.ownerId = bot2.id;
    state.game.properties[19]!.ownerId = bot1.id;
    state.game.properties[19]!.houses = 0;
    const lopsidedTrade: TradeOffer = {
      id: 't1',
      fromPlayerId: bot2.id,
      toPlayerId: bot1.id,
      offer: { cash: 220, propertyIndices: [], getOutOfJailChance: false, getOutOfJailChest: false },
      request: { cash: 0, propertyIndices: [19], getOutOfJailChance: false, getOutOfJailChest: false },
      status: 'PENDING',
      createdAt: 1000,
    };
    expect(evaluateBotTrade(state, lopsidedTrade, bot1.id, settings)).toBe('REJECT');
  });
});
