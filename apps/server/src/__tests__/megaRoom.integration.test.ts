import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  MEGA_DIE_FACES,
  MEGA_PURCHASABLE_INDICES,
  TOKEN_IDS,
  type AckResponse,
  type MegaLastRoll,
  type MegaPlayerState,
  type PublicRoomView,
} from '@monopoly/shared';
import { createServer, type MonopolyServer } from '../index.js';
import type { PublicMegaGameView, PublicMegaPlayerView } from '../socket/sanitize.js';

function emitAck<T = { stateVersion: number }>(
  socket: Socket,
  event: string,
  payload: unknown,
): Promise<AckResponse<T>> {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res: AckResponse<T>) => resolve(res));
  });
}

function waitForEvent<T = unknown>(socket: Socket, event: string, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for event "${event}"`));
    }, timeoutMs);
    const handler = (data: T) => {
      clearTimeout(timer);
      resolve(data);
    };
    socket.once(event, handler);
  });
}

describe('@monopoly/server Mega Mode integration', () => {
  const servers: MonopolyServer[] = [];
  const sockets: Socket[] = [];

  afterEach(async () => {
    for (const s of sockets.splice(0)) {
      s.disconnect();
    }
    for (const srv of servers.splice(0)) {
      await srv.close();
    }
  });

  async function startTestServer() {
    const srv = await createServer({
      port: 0,
      sqlitePath: ':memory:',
      botActionDelayMs: 5000,
    });
    const address = await srv.app.listen({ port: 0, host: '127.0.0.1' });
    servers.push(srv);
    return { srv, baseUrl: address };
  }

  function connectSocket(baseUrl: string): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const sock = createClient(baseUrl, {
        transports: ['websocket'],
        forceNew: true,
      });
      sockets.push(sock);
      sock.once('connect', () => resolve(sock));
      sock.once('connect_error', reject);
    });
  }

  it('supports 12-seat Mega rooms, team assignment, 3-dice rolls, stock buying, and actionHand sanitization', async () => {
    const { srv, baseUrl } = await startTestServer();

    // 1. Create Mega room with maxPlayers: 12
    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        hostName: 'HostOne',
        token: TOKEN_IDS[0],
        settings: { mode: 'MEGA', maxPlayers: 12, turnTimerSeconds: 60 },
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      code: string;
      playerId: string;
      playerToken: string;
      room: PublicRoomView;
    };
    expect(created.room.settings.mode).toBe('MEGA');
    expect(created.room.settings.maxPlayers).toBe(12);
    expect(created.room.settings.startingCash).toBe(10000);

    const hostSocket = await connectSocket(baseUrl);
    const rejoinHost = await emitAck<{ playerId: string; room: PublicRoomView }>(
      hostSocket,
      'room:rejoin',
      {
        code: created.code,
        playerId: created.playerId,
        playerToken: created.playerToken,
      },
    );
    expect(rejoinHost.ok).toBe(true);

    // 2. Join a second human player
    const p2Socket = await connectSocket(baseUrl);
    const joinP2 = await emitAck<{ playerId: string; playerToken: string; room: PublicRoomView }>(
      p2Socket,
      'room:join',
      {
        code: created.code,
        name: 'PlayerTwo',
        token: TOKEN_IDS[1],
      },
    );
    expect(joinP2.ok).toBe(true);
    if (!joinP2.ok) throw new Error('joinP2 failed');
    const p2Id = joinP2.data.playerId;

    // 3. Fill remaining 10 seats with bots (total = 12 players!)
    for (let i = 0; i < 10; i++) {
      const addBotRes = await emitAck(hostSocket, 'lobby:add_bot', {
        difficulty: i % 2 === 0 ? 'BALANCED' : 'EASY',
      });
      expect(addBotRes.ok).toBe(true);
    }

    const infoRes = await fetch(`${baseUrl}/api/rooms/${created.code}`);
    const info = (await infoRes.json()) as { playerCount: number; maxPlayers: number; availableTokens: string[] };
    expect(info.playerCount).toBe(12);
    expect(info.maxPlayers).toBe(12);
    expect(info.availableTokens).toHaveLength(4);

    // 4. Assign teams in lobby
    const teamA = await emitAck(hostSocket, 'lobby:assign_team', {
      playerId: created.playerId,
      teamId: 'ALPHA',
    });
    expect(teamA.ok).toBe(true);

    const teamB = await emitAck(p2Socket, 'lobby:assign_team', {
      playerId: p2Id,
      teamId: 'BRAVO',
    });
    expect(teamB.ok).toBe(true);

    // 5. Start Mega game
    const startSnapPromise = waitForEvent<{ room: PublicRoomView }>(p2Socket, 'room:snapshot');
    const startAck = await emitAck(hostSocket, 'lobby:start_game', {});
    expect(startAck.ok).toBe(true);

    const startSnap = await startSnapPromise;
    expect(startSnap.room.status).toBe('IN_PROGRESS');
    expect(startSnap.room.players).toHaveLength(12);

    const megaGameView = startSnap.room.game as unknown as PublicMegaGameView & Record<string, unknown>;
    expect(megaGameView.mode).toBe('MEGA');
    expect(megaGameView.teamsEnabled).toBe(true);
    expect(megaGameView.megaVaultPot).toBe(1000);
    expect(Object.keys(megaGameView.properties)).toHaveLength(MEGA_PURCHASABLE_INDICES.length); // 53 purchasable spaces across 0..80
    expect(Object.keys(megaGameView.stocks)).toHaveLength(13);
    expect(megaGameView.actionDeck).toBeUndefined();
    expect(megaGameView.chanceDeck).toBeUndefined();
    expect(megaGameView.communityChestDeck).toBeUndefined();
    expect(typeof megaGameView.actionRemaining).toBe('number');

    // 6. Verify actionHand sanitization: give Host a secret action card in server state
    const serverRoom = srv.roomManager.getRoom(created.code)!;
    const hostMega = serverRoom.players.find((p) => p.id === created.playerId) as MegaPlayerState;
    hostMega.actionHand.push({
      instanceId: 'secret_card_1',
      cardId: 'RENT_SHIELD',
      name: 'Rent Shield',
      description: 'Block next rent',
    });

    // Rejoin as Host -> sees own actionHand
    const hostRejoin = await emitAck<{ playerId: string; room: PublicRoomView }>(
      hostSocket,
      'room:rejoin',
      {
        code: created.code,
        playerId: created.playerId,
        playerToken: created.playerToken,
      },
    );
    expect(hostRejoin.ok).toBe(true);
    if (hostRejoin.ok) {
      const selfView = hostRejoin.data.room.players.find(
        (p) => p.id === created.playerId,
      ) as PublicMegaPlayerView;
      expect(selfView.actionHand).toHaveLength(1);
      expect(selfView.actionHand[0]?.instanceId).toBe('secret_card_1');
      expect(selfView.actionCardCount).toBe(1);
    }

    // Rejoin as Player 2 -> Host's actionHand is redacted, but actionCardCount is 1
    const p2Rejoin = await emitAck<{ playerId: string; room: PublicRoomView }>(
      p2Socket,
      'room:rejoin',
      {
        code: created.code,
        playerId: p2Id,
        playerToken: joinP2.data.playerToken,
      },
    );
    expect(p2Rejoin.ok).toBe(true);
    if (p2Rejoin.ok) {
      const hostFromP2 = p2Rejoin.data.room.players.find(
        (p) => p.id === created.playerId,
      ) as PublicMegaPlayerView;
      expect(hostFromP2.actionHand).toEqual([]);
      expect(hostFromP2.actionCardCount).toBe(1);
    }

    // 7. Force currentPlayerId to Host and roll 3 dice + buy stock
    (serverRoom.game as unknown as { currentPlayerId: string }).currentPlayerId = created.playerId;

    const buyStockSync = waitForEvent<{ game: PublicMegaGameView }>(p2Socket, 'game:state_sync');
    const stockAck = await emitAck(hostSocket, 'mega:buy_stock', {
      actionId: randomUUID(),
      payload: { colorGroup: 'OUTER_LATAM' },
    });
    expect(stockAck.ok).toBe(true);
    const afterStock = await buyStockSync;
    expect(afterStock.game.stocks.OUTER_LATAM.sharesOwnedByPlayer[created.playerId]).toBe(1);

    const megaDicePromise = waitForEvent<{
      playerId: string;
      roll: MegaLastRoll;
      fromPos: number;
      toPos: number;
    }>(p2Socket, 'mega:dice_rolled');
    const rollAck = await emitAck(hostSocket, 'game:roll_dice', {
      actionId: randomUUID(),
      payload: {},
    });
    expect(rollAck.ok).toBe(true);

    const diceEvt = await megaDicePromise;
    expect(diceEvt.playerId).toBe(created.playerId);
    expect(diceEvt.roll.d1).toBeGreaterThanOrEqual(1);
    expect(diceEvt.roll.d1).toBeLessThanOrEqual(6);
    expect(diceEvt.roll.d2).toBeGreaterThanOrEqual(1);
    expect(diceEvt.roll.d2).toBeLessThanOrEqual(6);
    expect(MEGA_DIE_FACES).toContain(diceEvt.roll.megaDie);
  });

  it('exposes both Mega Mode options via /api/mega/modes and supports ULTIMATE_120 3-track rooms end-to-end', async () => {
    const { srv, baseUrl } = await startTestServer();

    // 1. Discover Mega options via REST
    const modesRes = await fetch(`${baseUrl}/api/mega/modes`);
    expect(modesRes.status).toBe(200);
    const modesBody = (await modesRes.json()) as {
      options: Array<{ id: string; spaceCount: number; trackCount: number }>;
    };
    expect(modesBody.options.map((o) => o.id)).toEqual(['POLYGON_81', 'ULTIMATE_120']);
    expect(modesBody.options[1]?.spaceCount).toBe(120);
    expect(modesBody.options[1]?.trackCount).toBe(3);

    // 2. Create room in POLYGON_81, then switch to ULTIMATE_120 in lobby
    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        hostName: 'UltHost',
        token: TOKEN_IDS[0],
        settings: { mode: 'MEGA', megaVariant: 'POLYGON_81', maxPlayers: 12 },
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      code: string;
      playerId: string;
      playerToken: string;
      room: PublicRoomView;
    };
    expect(created.room.settings.megaVariant).toBe('POLYGON_81');
    expect(created.room.settings.startingCash).toBe(10000);

    const hostSocket = await connectSocket(baseUrl);
    await emitAck(hostSocket, 'room:rejoin', {
      code: created.code,
      playerId: created.playerId,
      playerToken: created.playerToken,
    });

    const p2Socket = await connectSocket(baseUrl);
    const joinP2 = await emitAck<{ playerId: string; playerToken: string; room: PublicRoomView }>(
      p2Socket,
      'room:join',
      { code: created.code, name: 'UltGuest', token: TOKEN_IDS[1] },
    );
    expect(joinP2.ok).toBe(true);

    // Switch Mega variant in Lobby to ULTIMATE_120 -> defaults cash to 2500 and freeParkingPot to true
    const settingsSnapPromise = waitForEvent<{ room: PublicRoomView }>(p2Socket, 'room:snapshot');
    const updateAck = await emitAck(hostSocket, 'lobby:update_settings', {
      settings: { megaVariant: 'ULTIMATE_120' },
    });
    expect(updateAck.ok).toBe(true);
    await settingsSnapPromise;

    const updatedRoom = srv.roomManager.getRoom(created.code)!;
    expect(updatedRoom.settings.megaVariant).toBe('ULTIMATE_120');
    expect(updatedRoom.settings.startingCash).toBe(2500);
    expect(updatedRoom.settings.freeParkingPot).toBe(true);

    // Start game -> initializes 120-space Ultimate Monopoly state
    const snapshotPromise = waitForEvent<{ room: PublicRoomView }>(p2Socket, 'room:snapshot');
    const startAck = await emitAck(hostSocket, 'lobby:start_game', {});
    expect(startAck.ok).toBe(true);
    const started = await snapshotPromise;
    const ultView = started.room.game as unknown as Record<string, unknown>;
    expect(ultView.mode).toBe('MEGA');
    expect(ultView.variant).toBe('ULTIMATE_120');
    expect(ultView.rollThreeDeck).toBeUndefined();
    expect(typeof ultView.rollThreeRemaining).toBe('number');
    expect(Object.keys(ultView.properties as Record<string, unknown>)).toHaveLength(80);

    // Force Host turn, roll dice & receive ultimate:dice_rolled
    (updatedRoom.game as unknown as { currentPlayerId: string }).currentPlayerId = created.playerId;
    const rollEvtPromise = waitForEvent<{ playerId: string; roll: MegaLastRoll }>(
      p2Socket,
      'ultimate:dice_rolled',
    );
    const rollAck = await emitAck(hostSocket, 'game:roll_dice', {
      actionId: randomUUID(),
      payload: {},
    });
    expect(rollAck.ok).toBe(true);
    const rollEvt = await rollEvtPromise;
    expect(rollEvt.playerId).toBe(created.playerId);
  });

  it('supports up to 16 Mega players, up to 12 Classic players, and custom player colour selection', async () => {
    const { baseUrl } = await startTestServer();

    // 1. Create 16-player Mega room with custom host colour
    const megaRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        hostName: 'MegaHost',
        token: TOKEN_IDS[0],
        colorHex: '#123456',
        settings: { mode: 'MEGA', maxPlayers: 16 },
      }),
    });
    expect(megaRes.status).toBe(201);
    const megaCreated = (await megaRes.json()) as {
      code: string;
      playerId: string;
      playerToken: string;
      room: PublicRoomView;
    };
    expect(megaCreated.room.settings.maxPlayers).toBe(16);
    expect(megaCreated.room.players[0]!.colorHex).toBe('#123456');

    const hostSocket = await connectSocket(baseUrl);
    const rejoin = await emitAck<{ playerId: string; room: PublicRoomView }>(hostSocket, 'room:rejoin', {
      code: megaCreated.code,
      playerId: megaCreated.playerId,
      playerToken: megaCreated.playerToken,
    });
    expect(rejoin.ok).toBe(true);

    // Fill remaining 15 seats with bots (total = 16 players!)
    for (let i = 0; i < 15; i++) {
      const botRes = await emitAck(hostSocket, 'lobby:add_bot', { difficulty: 'EASY' });
      expect(botRes.ok).toBe(true);
    }

    // Custom colour update in lobby
    const colorAck = await emitAck(hostSocket, 'lobby:select_color', { colorHex: '#654321' });
    expect(colorAck.ok).toBe(true);

    const startAck = await emitAck(hostSocket, 'lobby:start_game', {});
    expect(startAck.ok).toBe(true);

    // 2. Create 12-player Classic room
    const classicRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        hostName: 'ClassicHost',
        token: TOKEN_IDS[0],
        settings: { mode: 'CLASSIC', maxPlayers: 12 },
      }),
    });
    expect(classicRes.status).toBe(201);
    const classicCreated = (await classicRes.json()) as { room: PublicRoomView };
    expect(classicCreated.room.settings.mode).toBe('CLASSIC');
    expect(classicCreated.room.settings.maxPlayers).toBe(12);
  });
});
