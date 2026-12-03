import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROOM_SETTINGS,
  applyGameAction,
  calculateRent,
  createInitialGameState,
  createSeededRng,
  type EngineState,
  type Player,
  type RngProvider,
  type RoomSettings,
} from '../index.js';

function makePlayer(id: string, seatIndex: number, name = `Player ${seatIndex + 1}`): Player {
  return {
    id,
    seatIndex,
    name,
    token: 'TOP_HAT',
    colorHex: '#ef4444',
    isBot: false,
    isHost: seatIndex === 0,
    connected: true,
    disconnectedAt: null,
    ready: true,
    cash: 1500,
    position: 0,
    inJail: false,
    jailTurns: 0,
    getOutOfJailChance: false,
    getOutOfJailChest: false,
    bankrupt: false,
    timeBankRemainingMs: 120000,
    consecutiveTimeouts: 0,
  };
}

function makeFixedRng(diceQueue: Array<1 | 2 | 3 | 4 | 5 | 6>): RngProvider {
  let idx = 0;
  return {
    rollDie() {
      const val = diceQueue[idx % diceQueue.length] ?? 1;
      idx++;
      return val;
    },
    shuffle<T>(items: readonly T[]): T[] {
      return [...items];
    },
  };
}

function setupGame(
  playerCount = 3,
  settingsOverrides: Partial<RoomSettings> = {},
  rng: RngProvider = createSeededRng(42),
): { state: EngineState; settings: RoomSettings } {
  const settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, ...settingsOverrides };
  const players = Array.from({ length: playerCount }, (_, i) => makePlayer(`p${i + 1}`, i));
  const state = createInitialGameState(players, settings, rng, 1000);
  return { state, settings };
}

describe('Monopoly Pure Deterministic Engine', () => {
  it('sends player to Jail on 3rd consecutive doubles without collecting GO', () => {
    const rng = makeFixedRng([2, 2, 3, 3, 4, 4]);
    let { state, settings } = setupGame(2, {}, rng);
    const p1 = state.game.currentPlayerId;

    // 1st doubles -> pos 4 (Income Tax, pay $200)
    let res = applyGameAction(state, p1, { type: 'game:roll_dice' }, rng, settings, 1001);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = { game: res.game, players: res.players };
    expect(state.game.consecutiveDoubles).toBe(1);

    // End turn keeps same player because of doubles
    res = applyGameAction(state, p1, { type: 'turn:end' }, rng, settings, 1002);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = { game: res.game, players: res.players };
    expect(state.game.currentPlayerId).toBe(p1);
    expect(state.game.phase).toBe('PRE_ROLL');

    // 2nd doubles -> pos 10 (Just Visiting)
    res = applyGameAction(state, p1, { type: 'game:roll_dice' }, rng, settings, 1003);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = { game: res.game, players: res.players };
    expect(state.game.consecutiveDoubles).toBe(2);

    res = applyGameAction(state, p1, { type: 'turn:end' }, rng, settings, 1004);
    if (!res.ok) return;
    state = { game: res.game, players: res.players };

    // 3rd doubles -> straight to Jail!
    res = applyGameAction(state, p1, { type: 'game:roll_dice' }, rng, settings, 1005);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const jailed = res.players.find((p) => p.id === p1)!;
    expect(jailed.inJail).toBe(true);
    expect(jailed.position).toBe(10);
    expect(res.game.consecutiveDoubles).toBe(0);
    expect(res.events.some((e) => e.type === 'JAIL_ENTERED' && e.reason === 'THREE_DOUBLES')).toBe(true);
  });

  it('forces $50 pay on 3rd failed Jail roll and moves', () => {
    const rng = makeFixedRng([1, 2, 1, 3, 2, 4]);
    let { state, settings } = setupGame(2, {}, rng);
    const p1 = state.game.currentPlayerId;
    const p2 = state.game.turnOrder[1]!;

    state.players.find((p) => p.id === p1)!.inJail = true;
    state.players.find((p) => p.id === p1)!.position = 10;

    // Attempt 1 (fail)
    let res = applyGameAction(state, p1, { type: 'game:roll_dice' }, rng, settings, 100);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };
    expect(state.players.find((p) => p.id === p1)!.jailTurns).toBe(1);
    res = applyGameAction(state, p1, { type: 'turn:end' }, rng, settings, 101);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };

    // Skip p2 turn
    state.game.currentPlayerId = p1;
    state.game.phase = 'PRE_ROLL';

    // Attempt 2 (fail)
    res = applyGameAction(state, p1, { type: 'game:roll_dice' }, rng, settings, 102);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };
    expect(state.players.find((p) => p.id === p1)!.jailTurns).toBe(2);

    state.game.currentPlayerId = p1;
    state.game.phase = 'PRE_ROLL';

    // Attempt 3 (fail: 2 + 4 = 6) -> forced pay $50, move to 16
    res = applyGameAction(state, p1, { type: 'game:roll_dice' }, rng, settings, 103);
    if (!res.ok) throw new Error(res.message);
    const player = res.players.find((p) => p.id === p1)!;
    expect(player.inJail).toBe(false);
    expect(player.jailTurns).toBe(0);
    expect(player.cash).toBe(1450);
    expect(player.position).toBe(16);
    expect(res.events.some((e) => e.type === 'JAIL_EXITED' && e.method === 'FORCED_PAY')).toBe(true);
    expect(p2).toBeDefined();
  });

  it('enforces even-build, even-sell, 32H/12Ht bank pool, and hotel downgrade restriction', () => {
    const rng = makeFixedRng([1, 2]);
    let { state, settings } = setupGame(2, {}, rng);
    const p1 = state.game.currentPlayerId;
    const player = state.players.find((p) => p.id === p1)!;
    player.cash = 5000;
    // Give p1 Brown monopoly (1, 3)
    state.game.properties[1]!.ownerId = p1;
    state.game.properties[3]!.ownerId = p1;

    // Build 1 on space 1
    let res = applyGameAction(state, p1, { type: 'build:house', spaceIndex: 1 }, rng, settings, 100);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = { game: res.game, players: res.players };

    // Building a 2nd on space 1 before space 3 violates even-build
    res = applyGameAction(state, p1, { type: 'build:house', spaceIndex: 1 }, rng, settings, 101);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('RULE_VIOLATION');

    // Build up both to 4 houses and upgrade space 1 to hotel
    for (let i = 0; i < 4; i++) {
      res = applyGameAction(state, p1, { type: 'build:house', spaceIndex: 3 }, rng, settings, 102);
      if (!res.ok) throw new Error(res.message);
      state = { game: res.game, players: res.players };
      if (i < 3) {
        res = applyGameAction(state, p1, { type: 'build:house', spaceIndex: 1 }, rng, settings, 103);
        if (!res.ok) throw new Error(res.message);
        state = { game: res.game, players: res.players };
      }
    }
    expect(state.game.bankHouses).toBe(24); // 32 - 8

    // Upgrade space 1 to hotel (returns 4 houses, takes 1 hotel)
    res = applyGameAction(state, p1, { type: 'build:house', spaceIndex: 1 }, rng, settings, 104);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };
    expect(state.game.properties[1]!.houses).toBe(5);
    expect(state.game.bankHouses).toBe(28);
    expect(state.game.bankHotels).toBe(11);

    // Simulate housing shortage: bankHouses = 2 (< 4) -> cannot downgrade hotel
    state.game.bankHouses = 2;
    res = applyGameAction(state, p1, { type: 'build:sell_house', spaceIndex: 1 }, rng, settings, 105);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('RULE_VIOLATION');

    // With 4 houses available, hotel downgrade succeeds
    state.game.bankHouses = 4;
    res = applyGameAction(state, p1, { type: 'build:sell_house', spaceIndex: 1 }, rng, settings, 106);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.game.properties[1]!.houses).toBe(4);
    expect(res.game.bankHouses).toBe(0);
    expect(res.game.bankHotels).toBe(12);
  });

  it('charges 10% rounded-up interest on unmortgage and blocks mortgaging with group buildings', () => {
    const rng = makeFixedRng([1, 2]);
    let { state, settings } = setupGame(2, {}, rng);
    const p1 = state.game.currentPlayerId;
    state.game.properties[12]!.ownerId = p1; // Electric Company ($75 mortgage)

    let res = applyGameAction(state, p1, { type: 'property:mortgage', spaceIndex: 12 }, rng, settings, 100);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = { game: res.game, players: res.players };
    expect(state.players.find((p) => p.id === p1)!.cash).toBe(1575);

    // Unmortgage costs 75 + ceil(7.5) = 83
    res = applyGameAction(state, p1, { type: 'property:unmortgage', spaceIndex: 12 }, rng, settings, 101);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.players.find((p) => p.id === p1)!.cash).toBe(1492);
    expect(res.game.properties[12]!.mortgaged).toBe(false);
  });

  it('handles auctions: decline -> bids -> pass -> highest bidder wins', () => {
    const rng = makeFixedRng([1, 2]); // roll 3 -> Baltic Ave (space 3, $60)
    let { state, settings } = setupGame(3, {}, rng);
    const p1 = state.game.currentPlayerId;
    const p2 = state.game.turnOrder[1]!;
    const p3 = state.game.turnOrder[2]!;

    let res = applyGameAction(state, p1, { type: 'game:roll_dice' }, rng, settings, 100);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };
    expect(state.game.phase).toBe('AWAITING_BUY_DECISION');

    res = applyGameAction(state, p1, { type: 'game:decline_property' }, rng, settings, 101);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };
    expect(state.game.phase).toBe('AUCTION');

    res = applyGameAction(state, p2, { type: 'auction:bid', amount: 25 }, rng, settings, 102);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };

    res = applyGameAction(state, p1, { type: 'auction:pass' }, rng, settings, 103);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };

    res = applyGameAction(state, p3, { type: 'auction:pass' }, rng, settings, 104);
    if (!res.ok) throw new Error(res.message);
    expect(res.game.phase).toBe('TURN_END_READY');
    expect(res.game.properties[3]!.ownerId).toBe(p2);
    expect(res.players.find((p) => p.id === p2)!.cash).toBe(1475);
  });

  it('resolves Chance Nearest RR (2x), Nearest Utility (10x), and Go Back 3 Spaces', () => {
    // 1. Nearest RR (2x)
    const rngRR = makeFixedRng([3, 4]); // 0 -> 7 (Chance)
    let { state, settings } = setupGame(2, {}, rngRR);
    const p1 = state.game.currentPlayerId;
    const p2 = state.game.turnOrder[1]!;
    state.game.chanceDeck = ['ch_05']; // Advance to nearest RR (2x)
    state.game.properties[15]!.ownerId = p2;
    state.game.properties[25]!.ownerId = p2; // 2 RRs owned -> normal $50 -> 2x = $100

    let res = applyGameAction(state, p1, { type: 'game:roll_dice' }, rngRR, settings, 100);
    if (!res.ok) throw new Error(res.message);
    expect(res.players.find((p) => p.id === p1)!.position).toBe(15);
    expect(res.players.find((p) => p.id === p1)!.cash).toBe(1400);
    expect(res.players.find((p) => p.id === p2)!.cash).toBe(1600);

    // 2. Nearest Utility (10x)
    const rngUtil = makeFixedRng([3, 4, 5, 6]); // roll 7 -> Chance, then roll 11 for Utility
    ({ state, settings } = setupGame(2, {}, rngUtil));
    const uP1 = state.game.currentPlayerId;
    const uP2 = state.game.turnOrder[1]!;
    state.game.chanceDeck = ['ch_04'];
    state.game.properties[12]!.ownerId = uP2;

    res = applyGameAction(state, uP1, { type: 'game:roll_dice' }, rngUtil, settings, 200);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };
    expect(state.game.phase).toBe('AWAITING_UTILITY_ROLL');

    res = applyGameAction(state, uP1, { type: 'game:roll_dice' }, rngUtil, settings, 201);
    if (!res.ok) throw new Error(res.message);
    expect(res.players.find((p) => p.id === uP1)!.cash).toBe(1500 - 110);
    expect(res.players.find((p) => p.id === uP2)!.cash).toBe(1500 + 110);

    // 3. Go Back 3 Spaces from 7 -> 4 (Income Tax $200)
    const rngBack = makeFixedRng([3, 4]);
    ({ state, settings } = setupGame(2, {}, rngBack));
    const bP1 = state.game.currentPlayerId;
    state.game.chanceDeck = ['ch_09'];
    res = applyGameAction(state, bP1, { type: 'game:roll_dice' }, rngBack, settings, 300);
    if (!res.ok) throw new Error(res.message);
    expect(res.players.find((p) => p.id === bP1)!.position).toBe(4);
    expect(res.players.find((p) => p.id === bP1)!.cash).toBe(1300);
  });

  it('enforces trade rules and anti-dumping safeguard during DEBT_RESOLUTION', () => {
    const rng = makeFixedRng([1, 2]);
    let { state, settings } = setupGame(3, {}, rng);
    const p1 = state.game.currentPlayerId;
    const p2 = state.game.turnOrder[1]!;
    const p3 = state.game.turnOrder[2]!;

    state.game.properties[39]!.ownerId = p1; // Boardwalk ($200 mortgage)
    state.game.phase = 'DEBT_RESOLUTION';
    state.game.debt = {
      debtorId: p1,
      creditorId: p2,
      amountOwed: 500,
      reason: 'Rent',
      resumePhase: 'TURN_END_READY',
    };

    // Spiteful dump: Boardwalk for $1 -> blocked!
    const dumpRes = applyGameAction(
      state,
      p1,
      {
        type: 'trade:propose',
        toPlayerId: p3,
        offer: { cash: 0, propertyIndices: [39], getOutOfJailChance: false, getOutOfJailChest: false },
        request: { cash: 1, propertyIndices: [], getOutOfJailChance: false, getOutOfJailChest: false },
      },
      rng,
      settings,
      100,
    );
    expect(dumpRes.ok).toBe(false);
    if (!dumpRes.ok) expect(dumpRes.code).toBe('RULE_VIOLATION');

    // Fair trade: Boardwalk for $250 (>= $200 mortgage) -> allowed
    const fairRes = applyGameAction(
      state,
      p1,
      {
        type: 'trade:propose',
        toPlayerId: p3,
        offer: { cash: 0, propertyIndices: [39], getOutOfJailChance: false, getOutOfJailChest: false },
        request: { cash: 250, propertyIndices: [], getOutOfJailChance: false, getOutOfJailChest: false },
      },
      rng,
      settings,
      101,
    );
    expect(fairRes.ok).toBe(true);
  });

  it('handles bankruptcy to player (with 10% mortgaged deed fee) vs Bank and GAME_OVER', () => {
    const rng = makeFixedRng([1, 2]);
    let { state, settings } = setupGame(2, {}, rng);
    const p1 = state.game.currentPlayerId;
    const p2 = state.game.turnOrder[1]!;

    // p1 owes p2 $2000, has $100 cash and mortgaged Boardwalk ($200 mortgage -> $20 10% fee)
    state.players.find((p) => p.id === p1)!.cash = 100;
    state.game.properties[39]!.ownerId = p1;
    state.game.properties[39]!.mortgaged = true;
    state.game.phase = 'DEBT_RESOLUTION';
    state.game.debt = {
      debtorId: p1,
      creditorId: p2,
      amountOwed: 2000,
      reason: 'Rent',
      resumePhase: 'TURN_END_READY',
    };

    const res = applyGameAction(state, p1, { type: 'debt:declare_bankruptcy' }, rng, settings, 100);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.game.phase).toBe('GAME_OVER');
    expect(res.game.winnerId).toBe(p2);
    expect(res.game.properties[39]!.ownerId).toBe(p2);
    // p2 had 1500 + 100 (p1 cash) - 20 (10% mortgaged deed fee) = 1580
    expect(res.players.find((p) => p.id === p2)!.cash).toBe(1580);

    // Also verify Bank bankruptcy resets properties
    let { state: bankState, settings: bankSettings } = setupGame(3, {}, rng);
    const bp1 = bankState.game.currentPlayerId;
    bankState.game.properties[1]!.ownerId = bp1;
    bankState.game.properties[1]!.mortgaged = true;
    bankState.game.properties[1]!.houses = 2;
    bankState.game.bankHouses = 30;
    bankState.game.phase = 'DEBT_RESOLUTION';
    bankState.game.debt = {
      debtorId: bp1,
      creditorId: 'BANK',
      amountOwed: 2000,
      reason: 'Tax',
      resumePhase: 'TURN_END_READY',
    };
    const bankRes = applyGameAction(bankState, bp1, { type: 'debt:declare_bankruptcy' }, rng, bankSettings, 200);
    expect(bankRes.ok).toBe(true);
    if (!bankRes.ok) return;
    expect(bankRes.game.properties[1]!.ownerId).toBeNull();
    expect(bankRes.game.properties[1]!.mortgaged).toBe(false);
    expect(bankRes.game.properties[1]!.houses).toBe(0);
    expect(bankRes.game.bankHouses).toBe(32);
    expect(bankRes.game.phase).toBe('PRE_ROLL');
  });

  it('calculates rent accurately for monopoly, houses, hotels, and jail setting', () => {
    const { state, settings } = setupGame(2);
    const p1 = state.game.currentPlayerId;
    state.game.properties[1]!.ownerId = p1;
    state.game.properties[3]!.ownerId = p1; // Brown monopoly

    // Monopoly 2x base rent on Baltic ($4 * 2 = $8)
    expect(calculateRent(state.game, state.players, 3, 7, settings)).toBe(8);

    // With 3 houses on Baltic -> $180
    state.game.properties[3]!.houses = 3;
    expect(calculateRent(state.game, state.players, 3, 7, settings)).toBe(180);

    // Owner in Jail with collectRentInJail = false -> $0
    state.players.find((p) => p.id === p1)!.inJail = true;
    expect(calculateRent(state.game, state.players, 3, 7, { ...settings, collectRentInJail: false })).toBe(0);

    // Monopoly 2x disabled -> $4
    state.players.find((p) => p.id === p1)!.inJail = false;
    state.game.properties[3]!.houses = 0;
    expect(calculateRent(state.game, state.players, 3, 7, { ...settings, doubleRentOnFullSet: false })).toBe(4);
  });

  it('supports trade COUNTER decision atomically', () => {
    const rng = makeFixedRng([1, 2]);
    let { state, settings } = setupGame(2, {}, rng);
    const p1 = state.game.currentPlayerId;
    const p2 = state.game.turnOrder[1]!;
    state.game.properties[1]!.ownerId = p1;
    state.game.properties[3]!.ownerId = p2;

    const proposeRes = applyGameAction(
      state,
      p1,
      {
        type: 'trade:propose',
        toPlayerId: p2,
        offer: { cash: 0, propertyIndices: [1], getOutOfJailChance: false, getOutOfJailChest: false },
        request: { cash: 0, propertyIndices: [3], getOutOfJailChance: false, getOutOfJailChest: false },
        tradeId: 't_orig',
      },
      rng,
      settings,
      100,
    );
    expect(proposeRes.ok).toBe(true);
    if (!proposeRes.ok) return;
    state = { game: proposeRes.game, players: proposeRes.players };

    const counterRes = applyGameAction(
      state,
      p2,
      {
        type: 'trade:respond',
        tradeId: 't_orig',
        decision: 'COUNTER',
        counterOffer: {
          offer: { cash: 50, propertyIndices: [3], getOutOfJailChance: false, getOutOfJailChest: false },
          request: { cash: 0, propertyIndices: [1], getOutOfJailChance: false, getOutOfJailChest: false },
        },
      },
      rng,
      settings,
      101,
    );
    expect(counterRes.ok).toBe(true);
    if (!counterRes.ok) return;
    expect(counterRes.game.activeTrades[0]!.status).toBe('REJECTED');
    expect(counterRes.game.activeTrades[1]!.status).toBe('PENDING');
    expect(counterRes.game.activeTrades[1]!.fromPlayerId).toBe(p2);
    expect(counterRes.game.activeTrades[1]!.toPlayerId).toBe(p1);
  });
});
