import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROOM_SETTINGS,
  MEGA_ACTION_CARDS,
  MEGA_BOARD_SPACES,
  MEGA_DISTRICTS,
  MEGA_MARKET_EVENTS,
  TOKEN_IDS,
  TRANSIT_BRIDGE_PAIRS,
  applyMegaAction,
  calculateMegaRent,
  createInitialMegaGameState,
  createSeededRng,
  type MegaDieFace,
  type MegaEngineState,
  type Player,
  type RngProvider,
  type RoomSettings,
} from '../index.js';

function makePlayer(id: string, seatIndex: number): Player {
  return {
    id,
    seatIndex,
    name: `Player ${seatIndex + 1}`,
    token: TOKEN_IDS[seatIndex % TOKEN_IDS.length]!,
    colorHex: '#ef4444',
    isBot: false,
    isHost: seatIndex === 0,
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
    timeBankRemainingMs: 120000,
    consecutiveTimeouts: 0,
  };
}

function makeMegaFixedRng(
  diceQueue: Array<1 | 2 | 3 | 4 | 5 | 6>,
  megaQueue: MegaDieFace[],
): RngProvider {
  let dIdx = 0;
  let mIdx = 0;
  return {
    rollDie() {
      const val = diceQueue[dIdx % diceQueue.length] ?? 1;
      dIdx++;
      return val;
    },
    rollMegaDie() {
      const val = megaQueue[mIdx % megaQueue.length] ?? '+1';
      mIdx++;
      return val;
    },
    shuffle<T>(items: readonly T[]): T[] {
      return [...items];
    },
  };
}

function setupMega(
  count = 3,
  rng: RngProvider = createSeededRng(101),
  options: Parameters<typeof createInitialMegaGameState>[3] = {},
): { state: MegaEngineState; settings: RoomSettings } {
  const settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, mode: 'MEGA', maxPlayers: 12 };
  const players = Array.from({ length: count }, (_, i) => makePlayer(`p${i + 1}`, i));
  const state = createInitialMegaGameState(players, settings, rng, options, 1000);
  return { state, settings };
}

describe('Mega Monopoly Data & Rules Engine', () => {
  it('encodes 16 tokens, 81 board spaces (56 Outer + 25 Inner), 13 districts, 5 bridges, action cards, and market events', () => {
    expect(TOKEN_IDS).toHaveLength(16);
    expect(TOKEN_IDS).toContain('ROCKET');
    expect(TOKEN_IDS).toContain('DIAMOND');
    expect(TOKEN_IDS).toContain('CROWN');
    expect(TOKEN_IDS).toContain('TRAIN_ENGINE');
    expect(TOKEN_IDS).toContain('ANCHOR');
    expect(TOKEN_IDS).toContain('PLANE');
    expect(TOKEN_IDS).toContain('TROPHY');
    expect(TOKEN_IDS).toContain('KEY');

    expect(MEGA_BOARD_SPACES).toHaveLength(81);
    MEGA_BOARD_SPACES.forEach((s, i) => expect(s.index).toBe(i));
    const cities = MEGA_BOARD_SPACES.filter((s) => s.type === 'CITY');
    expect(cities).toHaveLength(43);
    expect(Object.keys(MEGA_DISTRICTS)).toHaveLength(13);
    expect(TRANSIT_BRIDGE_PAIRS).toHaveLength(5);
    expect(MEGA_ACTION_CARDS).toHaveLength(6);
    expect(MEGA_MARKET_EVENTS).toHaveLength(5);
  });

  it('handles 3-dice rolls, Triples teleport to any of 81 spaces, and Ring Switch bridge crossing', () => {
    // 1. Triples (2, 2, +2) -> AWAITING_TRIPLES_TELEPORT -> Neo-Kyoto (80)
    const rngTriples = makeMegaFixedRng([2, 2], ['+2']);
    let { state, settings } = setupMega(2, rngTriples);
    const p1 = state.game.currentPlayerId;

    let res = applyMegaAction(state, p1, { type: 'game:roll_dice' }, rngTriples, settings, 100);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };
    expect(state.game.phase).toBe('AWAITING_TRIPLES_TELEPORT');

    res = applyMegaAction(
      state,
      p1,
      { type: 'mega:teleport_triples', targetSpaceIndex: 80 },
      rngTriples,
      settings,
      101,
    );
    if (!res.ok) throw new Error(res.message);
    expect(res.players.find((p) => p.id === p1)!.position).toBe(80);
    expect(res.game.phase).toBe('AWAITING_BUY_DECISION');

    // 2. RING_SWITCH crosses from Outer Heptagon to Inner Pentagon
    const rngBridge = makeMegaFixedRng([3, 5], ['RING_SWITCH']);
    ({ state, settings } = setupMega(2, rngBridge));
    const bp1 = state.game.currentPlayerId;
    res = applyMegaAction(state, bp1, { type: 'game:roll_dice' }, rngBridge, settings, 200);
    if (!res.ok) throw new Error(res.message);
    state = { game: res.game, players: res.players };
    expect(state.game.phase).toBe('AWAITING_RING_BRIDGE_CHOICE');

    res = applyMegaAction(state, bp1, { type: 'mega:choose_ring_bridge', cross: true }, rngBridge, settings, 201);
    if (!res.ok) throw new Error(res.message);
    expect(res.players.find((p) => p.id === bp1)!.position).toBeGreaterThanOrEqual(56);
  });

  it('supports Skyscrapers (houses=6), Transit Depots (2x), and District Stock dividends + 25% discount', () => {
    const rng = createSeededRng(7);
    let { state, settings } = setupMega(2, rng);
    const p1 = state.game.currentPlayerId;
    const p2 = state.game.turnOrder[1]!;
    state.players.find((p) => p.id === p1)!.cash = 50000;

    // Give p1 OUTER_LATAM monopoly (1, 3, 6) at Hotels (5)
    for (const idx of [1, 3, 6]) {
      state.game.properties[idx]!.ownerId = p1;
      state.game.properties[idx]!.houses = 5;
    }

    // p2 buys 3 shares of OUTER_LATAM stock (gets 10% build dividend + 25% rent discount)
    state.game.currentPlayerId = p2;
    for (let i = 0; i < 3; i++) {
      const sRes = applyMegaAction(state, p2, { type: 'mega:buy_stock', colorGroup: 'OUTER_LATAM' }, rng, settings, 100);
      if (!sRes.ok) throw new Error(sRes.message);
      state = { game: sRes.game, players: sRes.players };
    }
    const p2CashBeforeBuild = state.players.find((p) => p.id === p2)!.cash;

    // p1 builds Skyscraper on Panaji (1)
    state.game.currentPlayerId = p1;
    const skyRes = applyMegaAction(state, p1, { type: 'mega:build_skyscraper', spaceIndex: 1 }, rng, settings, 101);
    if (!skyRes.ok) throw new Error(skyRes.message);
    state = { game: skyRes.game, players: skyRes.players };
    expect(state.game.properties[1]!.houses).toBe(6);
    expect(state.game.bankSkyscrapers).toBe(17);
    // p2 received 3 * 10% of skyscraper build cost (150 * 1.5 = 225 -> 10% = 23 -> 69)
    expect(state.players.find((p) => p.id === p2)!.cash).toBeGreaterThan(p2CashBeforeBuild);

    // Skyscraper rent on Panaji is ₹1,800; p2 has >= 3 shares so gets 25% discount -> ₹1,350
    const tenant = state.players.find((p) => p.id === p2)!;
    expect(calculateMegaRent(state.game, state.players, tenant, 1, 7, settings)).toBe(1350);

    // Transit Depot on Vande Bharat Express (4) doubles rent from ₹100 to ₹200
    state.game.properties[4]!.ownerId = p1;
    const depotRes = applyMegaAction(state, p1, { type: 'mega:build_depot', spaceIndex: 4 }, rng, settings, 102);
    if (!depotRes.ok) throw new Error(depotRes.message);
    expect(calculateMegaRent(depotRes.game, depotRes.players, tenant, 4, 7, settings)).toBe(200);
  });

  it('supports Teams shared monopolies / $0 teammate rent, Central Mega Vault, and Wealth Target win condition', () => {
    const rng = createSeededRng(9);
    const { state, settings } = setupMega(3, rng, {
      teamsEnabled: true,
      playerTeams: { p1: 'ALPHA', p2: 'ALPHA', p3: 'BETA' },
      winCondition: { type: 'WEALTH_TARGET', targetNetWorth: 50000 },
    });

    const p1 = state.players.find((p) => p.id === 'p1')!;
    const p2 = state.players.find((p) => p.id === 'p2')!;
    // p1 owns 1 & 3, teammate p2 owns 6 -> shared OUTER_LATAM monopoly!
    state.game.properties[1]!.ownerId = 'p1';
    state.game.properties[3]!.ownerId = 'p1';
    state.game.properties[6]!.ownerId = 'p2';

    // Teammate pays $0 rent
    expect(calculateMegaRent(state.game, state.players, p2, 1, 7, settings)).toBe(0);

    // Teammates can build houses using shared monopoly
    state.game.currentPlayerId = 'p1';
    const bRes = applyMegaAction(state, 'p1', { type: 'build:house', spaceIndex: 1 }, rng, settings, 100);
    expect(bRes.ok).toBe(true);

    // Wealth Target win condition triggers when p1 reaches $50,000 net worth
    if (!bRes.ok) return;
    bRes.players.find((p) => p.id === 'p1')!.cash = 60000;
    bRes.game.phase = 'TURN_END_READY';
    const endRes = applyMegaAction(
      { game: bRes.game, players: bRes.players },
      'p1',
      { type: 'turn:end' },
      rng,
      settings,
      101,
    );
    expect(endRes.ok).toBe(true);
    if (!endRes.ok) return;
    expect(endRes.game.phase).toBe('GAME_OVER');
    expect(endRes.game.winnerId).toBe('p1');
    expect(endRes.game.winningTeamId).toBe('ALPHA');
  });

  it('honors Classic RoomSettings parity (randomizeTurnOrder, doubleRentOnFullSet, luxuryTaxAmount, evenBuildRule on sell) and COUNTER + GOOJF trades', () => {
    const rng = createSeededRng(55);
    const settings: RoomSettings = {
      ...DEFAULT_ROOM_SETTINGS,
      mode: 'MEGA',
      maxPlayers: 12,
      randomizeTurnOrder: false,
      doubleRentOnFullSet: false,
      luxuryTaxAmount: 75,
      turnTimerSeconds: 60,
    };
    const players = [makePlayer('p1', 0), makePlayer('p2', 1), makePlayer('p3', 2)];
    let state = createInitialMegaGameState(players, settings, rng, {}, 1000);
    expect(state.game.turnOrder).toEqual(['p1', 'p2', 'p3']);
    expect(state.game.turnDeadlineAt).toBe(61000);
    expect(state.game.paused).toBe(false);

    // doubleRentOnFullSet=false -> full district monopoly charges 1x base rent
    state.game.properties[1]!.ownerId = 'p1';
    state.game.properties[3]!.ownerId = 'p1';
    state.game.properties[6]!.ownerId = 'p1';
    const bogotaRent = calculateMegaRent(state.game, state.players, state.players[1]!, 1, 7, settings);
    expect(bogotaRent).toBe(25);

    // evenBuildRule on build:sell_house -> cannot sell lower city when another has more houses
    state.game.properties[1]!.houses = 2;
    state.game.properties[3]!.houses = 1;
    state.game.properties[6]!.houses = 1;
    const badSell = applyMegaAction(state, 'p1', { type: 'build:sell_house', spaceIndex: 3 }, rng, settings, 100);
    expect(badSell.ok).toBe(false);
    const goodSell = applyMegaAction(state, 'p1', { type: 'build:sell_house', spaceIndex: 1 }, rng, settings, 101);
    expect(goodSell.ok).toBe(true);
    if (!goodSell.ok) return;
    state = { game: goodSell.game, players: goodSell.players };

    // luxuryTaxAmount=75 scales Wealth Tax (54) from $1200 to $900
    state.players[0]!.position = 52;
    const taxCashBefore = state.players[0]!.cash;
    const taxRng = makeMegaFixedRng([1, 1], ['BUS_TICKET']);
    state.game.phase = 'PRE_ROLL';
    const taxRes = applyMegaAction(state, 'p1', { type: 'game:roll_dice' }, taxRng, settings, 102);
    expect(taxRes.ok).toBe(true);
    if (!taxRes.ok) return;
    expect(taxRes.players[0]!.cash).toBe(taxCashBefore - 900);
    state = { game: taxRes.game, players: taxRes.players };

    // COUNTER trade + Get Out of Jail Free card transfer
    state.game.phase = 'TURN_END_READY';
    state.players[0]!.getOutOfJailChance = true;
    state.game.properties[11]!.ownerId = 'p2';
    const propRes = applyMegaAction(
      state,
      'p1',
      {
        type: 'trade:propose',
        toPlayerId: 'p2',
        tradeId: 'tr_1',
        offer: { cash: 100, propertyIndices: [], getOutOfJailChance: true, getOutOfJailChest: false },
        request: { cash: 0, propertyIndices: [11], getOutOfJailChance: false, getOutOfJailChest: false },
      },
      rng,
      settings,
      103,
    );
    expect(propRes.ok).toBe(true);
    if (!propRes.ok) return;

    const ctrRes = applyMegaAction(
      { game: propRes.game, players: propRes.players },
      'p2',
      {
        type: 'trade:respond',
        tradeId: 'tr_1',
        decision: 'COUNTER',
        counterOffer: {
          offer: { cash: 0, propertyIndices: [11], getOutOfJailChance: false, getOutOfJailChest: false },
          request: { cash: 250, propertyIndices: [], getOutOfJailChance: true, getOutOfJailChest: false },
        },
      },
      rng,
      settings,
      104,
    );
    expect(ctrRes.ok).toBe(true);
    if (!ctrRes.ok) return;
    const counterTrade = ctrRes.game.activeTrades.find((t) => t.status === 'PENDING')!;
    const accRes = applyMegaAction(
      { game: ctrRes.game, players: ctrRes.players },
      'p1',
      { type: 'trade:respond', tradeId: counterTrade.id, decision: 'ACCEPT' },
      rng,
      settings,
      105,
    );
    expect(accRes.ok).toBe(true);
    if (!accRes.ok) return;
    expect(accRes.players[0]!.getOutOfJailChance).toBe(false);
    expect(accRes.players[1]!.getOutOfJailChance).toBe(true);
    expect(accRes.game.properties[11]!.ownerId).toBe('p1');
  });
});
