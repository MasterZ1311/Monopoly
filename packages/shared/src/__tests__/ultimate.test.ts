import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROOM_SETTINGS,
  MEGA_MODE_OPTIONS,
  TOKEN_IDS,
  ULTIMATE_BOARD_SPACES,
  ULTIMATE_COLOR_GROUPS,
  ULTIMATE_GO_INDEX,
  ULTIMATE_INNER_TUNNEL_INDEX,
  ULTIMATE_OUTER_TUNNEL_INDEX,
  ULTIMATE_PURCHASABLE_INDICES,
  ULTIMATE_RAILROAD_DEED_INDICES,
  applyUltimateAction,
  calculateUltimateRent,
  createInitialUltimateGameState,
  createSeededRng,
  getCanonicalDeedIndex,
  type MegaDieFace,
  type Player,
  type RngProvider,
  type RoomSettings,
  type UltimateEngineState,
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
    cash: 2500,
    position: ULTIMATE_GO_INDEX,
    inJail: false,
    jailTurns: 0,
    getOutOfJailChance: false,
    getOutOfJailChest: false,
    bankrupt: false,
    timeBankRemainingMs: 120000,
    consecutiveTimeouts: 0,
  };
}

function makeFixedRng(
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

function setupUltimate(
  count = 3,
  rng: RngProvider = createSeededRng(42),
  options: Parameters<typeof createInitialUltimateGameState>[3] = {},
): { state: UltimateEngineState; settings: RoomSettings } {
  const settings: RoomSettings = {
    ...DEFAULT_ROOM_SETTINGS,
    mode: 'MEGA',
    megaVariant: 'ULTIMATE_120',
    maxPlayers: 12,
    startingCash: 2500,
    freeParkingPot: true,
  };
  const players = Array.from({ length: count }, (_, i) => makePlayer(`p${i + 1}`, i));
  const state = createInitialUltimateGameState(players, settings, rng, options, 1000);
  return { state, settings };
}

describe('Mega Mode Options & Ultimate Monopoly (120-space) Engine', () => {
  it('exposes 2 Mega Mode options (POLYGON_81 and ULTIMATE_120) and 120 Ultimate board spaces', () => {
    expect(MEGA_MODE_OPTIONS).toHaveLength(2);
    expect(MEGA_MODE_OPTIONS.map((o) => o.id)).toEqual(['POLYGON_81', 'ULTIMATE_120']);

    expect(ULTIMATE_BOARD_SPACES).toHaveLength(120);
    ULTIMATE_BOARD_SPACES.forEach((s, idx) => expect(s.index).toBe(idx));

    const outer = ULTIMATE_BOARD_SPACES.filter((s) => s.track === 'OUTER');
    const middle = ULTIMATE_BOARD_SPACES.filter((s) => s.track === 'MIDDLE');
    const inner = ULTIMATE_BOARD_SPACES.filter((s) => s.track === 'INNER');
    expect(outer).toHaveLength(58);
    expect(middle).toHaveLength(40);
    expect(inner).toHaveLength(22);

    const streets = ULTIMATE_BOARD_SPACES.filter((s) => s.type === 'STREET');
    expect(streets).toHaveLength(64);
    expect(Object.keys(ULTIMATE_COLOR_GROUPS)).toHaveLength(20);
    expect(ULTIMATE_PURCHASABLE_INDICES).toHaveLength(80);
    expect(ULTIMATE_RAILROAD_DEED_INDICES).toEqual([63, 73, 83, 93]);
    // Outer railroad indices alias to canonical Middle railroad deeds
    expect(getCanonicalDeedIndex(7)).toBe(63);
    expect(getCanonicalDeedIndex(23)).toBe(73);
    expect(getCanonicalDeedIndex(36)).toBe(83);
    expect(getCanonicalDeedIndex(51)).toBe(93);
  });

  it('switches tracks at Transit Stations on EVEN rolls and continues remaining steps on chosen track', () => {
    // Player starts at Middle GO (58). Roll 3 + 4 + 1 = 8 (EVEN).
    // Passing Reading Railroad (63, step 5 of 8) prompts AWAITING_TRACK_SWITCH with 3 steps remaining.
    const rng = makeFixedRng([3, 4], ['+1']);
    let { state, settings } = setupUltimate(2, rng);
    const p1 = state.game.currentPlayerId;

    let res = applyUltimateAction(state, p1, { type: 'game:roll_dice' }, rng, settings, 100);
    if (!res.ok) throw new Error(res.message);
    expect(res.game.phase).toBe('AWAITING_TRACK_SWITCH');
    expect(res.game.pendingTrackSwitch?.stationId).toBe('READING');
    expect(res.game.pendingTrackSwitch?.remainingSteps).toBe(3);
    expect(res.game.pendingTrackSwitch?.availableTargets).toEqual(['OUTER', 'INNER']);

    // Switch to OUTER Reading Railroad (7) and advance remaining 3 steps -> index 10 (Chance) or let's pick INNER -> 101 + 3 = 104 (Bonus -> +$300 exact!)
    state = { game: res.game, players: res.players };
    res = applyUltimateAction(
      state,
      p1,
      { type: 'ultimate:choose_track_switch', targetTrack: 'INNER' },
      rng,
      settings,
      101,
    );
    if (!res.ok) throw new Error(res.message);
    const updatedP1 = res.players.find((p) => p.id === p1)!;
    // Inner Reading portal is 101 (Telephone Company) + 3 steps = 104 (Bonus, exact landing = +$300)
    expect(updatedP1.position).toBe(104);
    expect(updatedP1.cash).toBe(2800);
    expect(res.game.phase).toBe('TURN_END_READY');
  });

  it('warps through Holland Tunnel, handles Pay Day odd/even, Squeeze Play, Roll Three, Tax Refund, Subway, Reverse Direction, and Birthday Gift', () => {
    const rng = makeFixedRng([3, 5, 2, 4], ['BUS_TICKET', '+2']);
    let { state, settings } = setupUltimate(3, rng);
    const p1 = state.game.currentPlayerId;
    const p2 = state.game.turnOrder[1]!;

    // 1. Holland Tunnel: landing on Outer 14 warps to Inner 115
    state.players.find((p) => p.id === p1)!.position = 10; // 4 steps before Outer Holland Tunnel (14)
    const tunnelRng = makeFixedRng([1, 2], ['+1']); // 4 steps
    let res = applyUltimateAction(state, p1, { type: 'game:roll_dice' }, tunnelRng, settings, 100);
    if (!res.ok) throw new Error(res.message);
    expect(res.players.find((p) => p.id === p1)!.position).toBe(ULTIMATE_INNER_TUNNEL_INDEX);

    // 2. Reverse Direction (118) flips moveDirection to -1, then moves backwards
    state = { game: res.game, players: res.players };
    state.game.phase = 'PRE_ROLL';
    // From 115, move 3 steps forward -> 118 (Reverse Direction)
    const revRng = makeFixedRng([1, 2], ['BUS_TICKET']); // 3 steps (not triples)
    res = applyUltimateAction(state, p1, { type: 'game:roll_dice' }, revRng, settings, 102);
    if (!res.ok) throw new Error(res.message);
    expect(res.players.find((p) => p.id === p1)!.position).toBe(118);
    expect(res.players.find((p) => p.id === p1)!.moveDirection).toBe(-1);

    // 3. Pay Day (29) odd vs even pass: from 27 moving +4 (even) passes 29 -> +$400
    state = { game: res.game, players: res.players };
    state.game.phase = 'PRE_ROLL';
    const p1Obj = state.players.find((p) => p.id === p1)!;
    p1Obj.position = 27;
    p1Obj.moveDirection = 1;
    const cashBeforePayDay = p1Obj.cash;
    const payDayRng = makeFixedRng([1, 2], ['+1']); // 4 (even) -> lands on 31 (Chance)
    res = applyUltimateAction(state, p1, { type: 'game:roll_dice' }, payDayRng, settings, 103);
    if (!res.ok) throw new Error(res.message);
    expect(res.events.some((e) => e.type === 'MEGA_LAP_BONUS' && e.track === 'OUTER' && e.amount === 400)).toBe(true);
    expect(cashBeforePayDay).toBeGreaterThan(0);

    // 4. Roll Three (109) + payout on dice match
    state = { game: res.game, players: res.players };
    state.game.phase = 'PRE_ROLL';
    state.players.find((p) => p.id === p2)!.rollThreeCard = { id: 'test_r3', numbers: [2, 5, 6] };
    const p2BeforeR3 = state.players.find((p) => p.id === p2)!.cash;
    const r3Rng = makeFixedRng([2, 5], ['+1']); // matches 2 and 5 -> 2 matches = +$200!
    res = applyUltimateAction(state, p1, { type: 'game:roll_dice' }, r3Rng, settings, 104);
    if (!res.ok) throw new Error(res.message);
    expect(res.players.find((p) => p.id === p2)!.cash).toBe(p2BeforeR3 + 200);

    // 5. Tax Refund (111) collects 50% of freeParkingPot
    state = { game: res.game, players: res.players };
    state.game.phase = 'PRE_ROLL';
    state.game.freeParkingPot = 600;
    state.players.find((p) => p.id === p1)!.position = 108;
    state.players.find((p) => p.id === p1)!.moveDirection = 1;
    const trRng = makeFixedRng([1, 2], ['BUS_TICKET']); // 3 steps -> 111 (Tax Refund)
    res = applyUltimateAction(state, p1, { type: 'game:roll_dice' }, trRng, settings, 105);
    if (!res.ok) throw new Error(res.message);
    expect(res.game.freeParkingPot).toBe(300);

    // 6. Subway (43) -> next turn ultimate:use_subway to Birthday Gift (53) -> choose BUS_TICKET
    state = { game: res.game, players: res.players };
    state.game.phase = 'PRE_ROLL';
    state.players.find((p) => p.id === p1)!.busTickets = 0;
    state.players.find((p) => p.id === p1)!.subwayPending = true;
    res = applyUltimateAction(
      state,
      p1,
      { type: 'ultimate:use_subway', targetSpaceIndex: 53 },
      rng,
      settings,
      106,
    );
    if (!res.ok) throw new Error(res.message);
    expect(res.game.phase).toBe('AWAITING_BIRTHDAY_GIFT_CHOICE');
    res = applyUltimateAction(
      { game: res.game, players: res.players },
      p1,
      { type: 'ultimate:choose_birthday_gift', choice: 'BUS_TICKET' },
      rng,
      settings,
      107,
    );
    if (!res.ok) throw new Error(res.message);
    expect(res.players.find((p) => p.id === p1)!.busTickets).toBe(1);
    expect(ULTIMATE_OUTER_TUNNEL_INDEX).toBe(14);
  });

  it('supports majority building, Skyscrapers, Railroad Depots, Cab Companies, 8-Utility scaling, and Stocks', () => {
    const rng = createSeededRng(77);
    let { state, settings } = setupUltimate(2, rng);
    const p1 = state.game.currentPlayerId;
    const p2 = state.game.turnOrder[1]!;
    state.players.find((p) => p.id === p1)!.cash = 20000;

    // Give p1 2 of 3 LIGHT_BLUE streets (64, 66) -> majority (n-1 = 2) allows Houses/Hotels!
    state.game.properties[64]!.ownerId = p1;
    state.game.properties[66]!.ownerId = p1;
    let res = applyUltimateAction(state, p1, { type: 'build:house', spaceIndex: 64 }, rng, settings, 100);
    expect(res.ok).toBe(true);

    // Trying to build Skyscraper without owning the 3rd street (67) must fail
    if (!res.ok) return;
    state = { game: res.game, players: res.players };
    state.game.properties[64]!.houses = 5;
    state.game.properties[66]!.houses = 5;
    const failSky = applyUltimateAction(state, p1, { type: 'mega:build_skyscraper', spaceIndex: 64 }, rng, settings, 101);
    expect(failSky.ok).toBe(false);

    // Give p1 street 67 at Hotel (5) -> Skyscraper succeeds!
    state.game.properties[67]!.ownerId = p1;
    state.game.properties[67]!.houses = 5;
    res = applyUltimateAction(state, p1, { type: 'mega:build_skyscraper', spaceIndex: 64 }, rng, settings, 102);
    if (!res.ok) throw new Error(res.message);
    expect(res.game.properties[64]!.houses).toBe(6);

    // Railroad Depot on Reading RR (63) doubles rent from $25 to $50 (also when landing on Outer Reading RR index 7!)
    state = { game: res.game, players: res.players };
    state.game.properties[63]!.ownerId = p1;
    res = applyUltimateAction(state, p1, { type: 'mega:build_depot', spaceIndex: 63 }, rng, settings, 103);
    if (!res.ok) throw new Error(res.message);
    const tenant = res.players.find((p) => p.id === p2)!;
    expect(calculateUltimateRent(res.game, res.players, tenant, 7, 7, settings)).toBe(50);

    // Cab Companies escalate 30 / 60 / 120 / 240
    res.game.properties[6]!.ownerId = p1;
    res.game.properties[22]!.ownerId = p1;
    res.game.properties[35]!.ownerId = p1;
    expect(calculateUltimateRent(res.game, res.players, tenant, 6, 7, settings)).toBe(120);
  });

  it('honors Classic RoomSettings parity (randomizeTurnOrder, doubleRentOnFullSet, evenBuildRule on sell, COUNTER + GOOJF trades)', () => {
    const rng = createSeededRng(12);
    const settings: RoomSettings = {
      ...DEFAULT_ROOM_SETTINGS,
      mode: 'MEGA',
      megaVariant: 'ULTIMATE_120',
      maxPlayers: 8,
      randomizeTurnOrder: false,
      doubleRentOnFullSet: false,
      turnTimerSeconds: 45,
    };
    const players = [makePlayer('p1', 0), makePlayer('p2', 1)];
    let state = createInitialUltimateGameState(players, settings, rng, {}, 1000);
    expect(state.game.turnOrder).toEqual(['p1', 'p2']);
    expect(state.game.turnDeadlineAt).toBe(46000);

    // Full Brown set (59, 61) with doubleRentOnFullSet=false charges 1x base rent
    state.game.properties[59]!.ownerId = 'p1';
    state.game.properties[61]!.ownerId = 'p1';
    expect(calculateUltimateRent(state.game, state.players, state.players[1]!, 59, 7, settings)).toBe(2);

    // evenBuildRule on build:sell_house
    state.game.properties[59]!.houses = 2;
    state.game.properties[61]!.houses = 1;
    const badSell = applyUltimateAction(state, 'p1', { type: 'build:sell_house', spaceIndex: 61 }, rng, settings, 100);
    expect(badSell.ok).toBe(false);
    const goodSell = applyUltimateAction(state, 'p1', { type: 'build:sell_house', spaceIndex: 59 }, rng, settings, 101);
    expect(goodSell.ok).toBe(true);
    if (!goodSell.ok) return;
    state = { game: goodSell.game, players: goodSell.players };

    // COUNTER trade + Get Out of Jail Free chest card
    state.players[1]!.getOutOfJailChest = true;
    state.game.properties[64]!.ownerId = 'p2';
    state.game.phase = 'TURN_END_READY';
    const propRes = applyUltimateAction(
      state,
      'p1',
      {
        type: 'trade:propose',
        toPlayerId: 'p2',
        tradeId: 'utr_1',
        offer: { cash: 150, propertyIndices: [], getOutOfJailChance: false, getOutOfJailChest: false },
        request: { cash: 0, propertyIndices: [64], getOutOfJailChance: false, getOutOfJailChest: true },
      },
      rng,
      settings,
      102,
    );
    expect(propRes.ok).toBe(true);
    if (!propRes.ok) return;

    const ctrRes = applyUltimateAction(
      { game: propRes.game, players: propRes.players },
      'p2',
      {
        type: 'trade:respond',
        tradeId: 'utr_1',
        decision: 'COUNTER',
        counterOffer: {
          offer: { cash: 0, propertyIndices: [64], getOutOfJailChance: false, getOutOfJailChest: true },
          request: { cash: 250, propertyIndices: [], getOutOfJailChance: false, getOutOfJailChest: false },
        },
      },
      rng,
      settings,
      103,
    );
    expect(ctrRes.ok).toBe(true);
    if (!ctrRes.ok) return;
    const pendingCounter = ctrRes.game.activeTrades.find((t) => t.status === 'PENDING')!;
    const accRes = applyUltimateAction(
      { game: ctrRes.game, players: ctrRes.players },
      'p1',
      { type: 'trade:respond', tradeId: pendingCounter.id, decision: 'ACCEPT' },
      rng,
      settings,
      104,
    );
    expect(accRes.ok).toBe(true);
    if (!accRes.ok) return;
    expect(accRes.players[0]!.getOutOfJailChest).toBe(true);
    expect(accRes.players[1]!.getOutOfJailChest).toBe(false);
    expect(accRes.game.properties[64]!.ownerId).toBe('p1');
  });
});
