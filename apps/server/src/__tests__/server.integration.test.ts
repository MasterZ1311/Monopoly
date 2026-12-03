import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import { ROOM_CODE_ALPHABET, type AckResponse, type PublicRoomView } from '@monopoly/shared';
import { createServer, type MonopolyServer } from '../index.js';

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

describe('@monopoly/server integration', () => {
  const servers: MonopolyServer[] = [];
  const sockets: Socket[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    for (const s of sockets.splice(0)) {
      s.disconnect();
    }
    for (const srv of servers.splice(0)) {
      await srv.close();
    }
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  async function startTestServer(sqlitePath = ':memory:', overrides = {}) {
    const srv = await createServer({
      port: 0,
      sqlitePath,
      lobbyDisconnectGraceMs: 200,
      ...overrides,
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

  it('supports REST health, room creation, room lookup, and unambiguous codes', async () => {
    const { baseUrl } = await startTestServer();

    const healthRes = await fetch(`${baseUrl}/health`);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ ok: true, activeRooms: 0 });

    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hostName: 'Alice', token: 'TOP_HAT' }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      code: string;
      shareUrl: string;
      playerId: string;
      playerToken: string;
      room: PublicRoomView & Record<string, unknown>;
    };

    expect(created.code).toHaveLength(6);
    for (const ch of created.code) {
      expect(ROOM_CODE_ALPHABET).toContain(ch);
    }
    expect(created.shareUrl).toMatch(new RegExp(`^http://.+/room/${created.code}$`));
    expect(created.playerId).toBeTruthy();
    expect(created.playerToken).toBeTruthy();
    expect(created.room.playerSecrets).toBeUndefined();

    const infoRes = await fetch(`${baseUrl}/api/rooms/${created.code.toLowerCase()}`);
    expect(infoRes.status).toBe(200);
    const info = (await infoRes.json()) as {
      exists: boolean;
      status: string;
      playerCount: number;
      availableTokens: string[];
    };
    expect(info.exists).toBe(true);
    expect(info.status).toBe('LOBBY');
    expect(info.playerCount).toBe(1);
    expect(info.availableTokens).not.toContain('TOP_HAT');

    const missingRes = await fetch(`${baseUrl}/api/rooms/ZZZZZZ`);
    expect(missingRes.status).toBe(404);
    expect(await missingRes.json()).toEqual({ exists: false });
  });

  it('handles lobby flow, sanitized snapshots, dice roll, idempotency, reconnect, and spectators', async () => {
    const { baseUrl } = await startTestServer();

    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        hostName: 'Alice',
        token: 'TOP_HAT',
        settings: { turnTimerSeconds: 60, timeBankSeconds: 120 },
      }),
    });
    const created = (await createRes.json()) as {
      code: string;
      playerId: string;
      playerToken: string;
    };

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

    const p2Socket = await connectSocket(baseUrl);
    const joinP2 = await emitAck<{
      playerId: string;
      playerToken: string;
      room: PublicRoomView;
    }>(p2Socket, 'room:join', {
      code: created.code,
      name: 'Bob',
      token: 'RACECAR',
    });
    expect(joinP2.ok).toBe(true);
    if (!joinP2.ok) throw new Error('joinP2 failed');

    const readyAck = await emitAck(p2Socket, 'lobby:toggle_ready', { ready: true });
    expect(readyAck.ok).toBe(true);

    const snapshotPromise = waitForEvent<{ room: PublicRoomView & { game: Record<string, unknown> } }>(
      p2Socket,
      'room:snapshot',
    );
    const startAck = await emitAck(hostSocket, 'lobby:start_game', {});
    expect(startAck.ok).toBe(true);

    const startedSnap = await snapshotPromise;
    expect(startedSnap.room.status).toBe('IN_PROGRESS');
    expect((startedSnap.room as unknown as Record<string, unknown>).playerSecrets).toBeUndefined();
    expect(startedSnap.room.game.chanceDeck).toBeUndefined();
    expect(startedSnap.room.game.communityChestDeck).toBeUndefined();
    expect(startedSnap.room.game.chanceRemaining).toBe(16);
    expect(startedSnap.room.game.communityChestRemaining).toBe(16);

    const currentPlayerId = startedSnap.room.game.currentPlayerId as string;
    const activeSocket = currentPlayerId === created.playerId ? hostSocket : p2Socket;
    const otherSocket = currentPlayerId === created.playerId ? p2Socket : hostSocket;
    const otherPlayerId =
      currentPlayerId === created.playerId ? joinP2.data.playerId : created.playerId;

    // Gift +60s time
    const giftAck = await emitAck(otherSocket, 'timer:gift_time', {
      actionId: randomUUID(),
      payload: { targetPlayerId: currentPlayerId },
    });
    expect(giftAck.ok).toBe(true);

    // Roll dice with idempotency
    const rollActionId = randomUUID();
    const dicePromise = waitForEvent<{ playerId: string; d1: number; d2: number }>(
      otherSocket,
      'game:dice_rolled',
    );
    const rollAck1 = await emitAck(activeSocket, 'game:roll_dice', {
      actionId: rollActionId,
      payload: {},
    });
    expect(rollAck1.ok).toBe(true);
    const diceEvt = await dicePromise;
    expect(diceEvt.playerId).toBe(currentPlayerId);
    expect(diceEvt.d1).toBeGreaterThanOrEqual(1);
    expect(diceEvt.d1).toBeLessThanOrEqual(6);

    // Duplicate actionId returns same cached ack
    const rollAck2 = await emitAck(activeSocket, 'game:roll_dice', {
      actionId: rollActionId,
      payload: {},
    });
    expect(rollAck2).toEqual(rollAck1);

    // Spectator joins mid-game
    const specSocket = await connectSocket(baseUrl);
    const specAck = await emitAck<{ room: PublicRoomView }>(specSocket, 'room:spectate', {
      code: created.code,
    });
    expect(specAck.ok).toBe(true);
    const specRollAck = await emitAck(specSocket, 'game:roll_dice', {
      actionId: randomUUID(),
      payload: {},
    });
    expect(specRollAck.ok).toBe(false);
    if (!specRollAck.ok) {
      expect(specRollAck.code).toBe('FORBIDDEN_SPECTATOR');
    }

    // Reconnect token recovery
    const presenceOff = waitForEvent<{ playerId: string; connected: boolean }>(
      activeSocket,
      'room:player_presence',
    );
    otherSocket.disconnect();
    expect(await presenceOff).toEqual({ playerId: otherPlayerId, connected: false });

    const p2Token =
      otherPlayerId === created.playerId ? created.playerToken : joinP2.data.playerToken;
    const rejoinedSocket = await connectSocket(baseUrl);
    const badRejoin = await emitAck(rejoinedSocket, 'room:rejoin', {
      code: created.code,
      playerId: otherPlayerId,
      playerToken: 'wrong-token',
    });
    expect(badRejoin.ok).toBe(false);
    if (!badRejoin.ok) {
      expect(badRejoin.code).toBe('INVALID_TOKEN');
    }

    const goodRejoin = await emitAck<{ playerId: string; room: PublicRoomView }>(
      rejoinedSocket,
      'room:rejoin',
      {
        code: created.code,
        playerId: otherPlayerId,
        playerToken: p2Token,
      },
    );
    expect(goodRejoin.ok).toBe(true);
  });

  it('auto-rolls when turn timer and time bank expire', async () => {
    const { baseUrl } = await startTestServer(':memory:');

    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        hostName: 'Alice',
        token: 'TOP_HAT',
        settings: { turnTimerSeconds: 1, timeBankSeconds: 0 },
      }),
    });
    const created = (await createRes.json()) as {
      code: string;
      playerId: string;
      playerToken: string;
    };

    const hostSocket = await connectSocket(baseUrl);
    await emitAck(hostSocket, 'room:rejoin', {
      code: created.code,
      playerId: created.playerId,
      playerToken: created.playerToken,
    });
    await emitAck(hostSocket, 'lobby:add_bot', { difficulty: 'EASY' });

    const autoDicePromise = waitForEvent<{ playerId: string }>(hostSocket, 'game:dice_rolled', 4000);
    const startAck = await emitAck(hostSocket, 'lobby:start_game', {});
    expect(startAck.ok).toBe(true);

    const diceEvt = await autoDicePromise;
    expect(diceEvt.playerId).toBeTruthy();
  });

  it('persists rooms to SQLite and recovers them across server restart', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monopoly-srv-'));
    tempDirs.push(dir);
    const dbPath = path.join(dir, 'test.db');

    const first = await startTestServer(dbPath);
    const createRes = await fetch(`${first.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hostName: 'Alice', token: 'BOOT' }),
    });
    const created = (await createRes.json()) as {
      code: string;
      playerId: string;
      playerToken: string;
    };

    await first.srv.close();
    servers.pop();

    const second = await startTestServer(dbPath);
    const infoRes = await fetch(`${second.baseUrl}/api/rooms/${created.code}`);
    expect(infoRes.status).toBe(200);
    const info = (await infoRes.json()) as { exists: boolean; playerCount: number };
    expect(info.exists).toBe(true);
    expect(info.playerCount).toBe(1);

    const sock = await connectSocket(second.baseUrl);
    const rejoin = await emitAck(sock, 'room:rejoin', {
      code: created.code,
      playerId: created.playerId,
      playerToken: created.playerToken,
    });
    expect(rejoin.ok).toBe(true);
  });

  it('supports password-protected rooms, public room browser, lock, code regen, pause/resume, reactions, and rematch', async () => {
    const { baseUrl, srv } = await startTestServer(':memory:');

    // 1. Create a public room and a password-protected private room
    const pubRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        hostName: 'PublicHost',
        token: 'TOP_HAT',
        settings: { isPrivate: false },
      }),
    });
    expect(pubRes.status).toBe(201);
    const pubRoom = (await pubRes.json()) as { code: string; shareUrl: string };
    expect(pubRoom.shareUrl).toMatch(new RegExp(`^http://.+/room/${pubRoom.code}$`));

    const privRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        hostName: 'Alice',
        token: 'RACECAR',
        password: 'secret',
        settings: { isPrivate: true, turnTimerSeconds: 60 },
      }),
    });
    expect(privRes.status).toBe(201);
    const priv = (await privRes.json()) as {
      code: string;
      playerId: string;
      playerToken: string;
      room: PublicRoomView;
    };
    expect(priv.room.hasPassword).toBe(true);
    expect((priv.room as unknown as Record<string, unknown>).passwordHash).toBeUndefined();

    // Public room browser lists only the non-private room
    const listRes = await fetch(`${baseUrl}/api/rooms`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { rooms: Array<{ code: string }> };
    expect(listBody.rooms.some((r) => r.code === pubRoom.code)).toBe(true);
    expect(listBody.rooms.some((r) => r.code === priv.code)).toBe(false);

    // 2. Host rejoins and tests password join
    const hostSocket = await connectSocket(baseUrl);
    await emitAck(hostSocket, 'room:rejoin', {
      code: priv.code,
      playerId: priv.playerId,
      playerToken: priv.playerToken,
    });

    const bobSocket = await connectSocket(baseUrl);
    const badPass = await emitAck(bobSocket, 'room:join', {
      code: priv.code,
      name: 'Bob',
      token: 'BOOT',
      password: 'wrong',
    });
    expect(badPass.ok).toBe(false);
    if (!badPass.ok) expect(badPass.code).toBe('INVALID_PASSWORD');

    const goodPass = await emitAck<{ playerId: string; room: PublicRoomView }>(bobSocket, 'room:join', {
      code: priv.code,
      name: 'Bob',
      token: 'BOOT',
      password: 'secret',
    });
    expect(goodPass.ok).toBe(true);

    // 3. Lobby lock blocks new joins
    const lockAck = await emitAck(hostSocket, 'lobby:toggle_lock', { locked: true });
    expect(lockAck.ok).toBe(true);
    const charlieSocket = await connectSocket(baseUrl);
    const lockedJoin = await emitAck(charlieSocket, 'room:join', {
      code: priv.code,
      name: 'Charlie',
      token: 'CAT',
      password: 'secret',
    });
    expect(lockedJoin.ok).toBe(false);
    if (!lockedJoin.ok) expect(lockedJoin.code).toBe('ROOM_LOCKED');

    // 4. Regenerate room code migrates room and notifies sockets
    const codeChangedPromise = waitForEvent<{ oldCode: string; newCode: string }>(
      bobSocket,
      'room:code_changed',
    );
    const regenAck = await emitAck<{ newCode: string }>(hostSocket, 'lobby:regenerate_code', {});
    expect(regenAck.ok).toBe(true);
    const codeEvt = await codeChangedPromise;
    expect(codeEvt.oldCode).toBe(priv.code);
    const activeCode = codeEvt.newCode;
    expect(srv.roomManager.getRoom(priv.code)).toBeUndefined();
    expect(srv.roomManager.getRoom(activeCode)).toBeDefined();

    // 5. Start game, test reaction, pause/resume, and AFK/disconnect kick->bot + rematch
    const startAck = await emitAck(hostSocket, 'lobby:start_game', {});
    expect(startAck.ok).toBe(true);

    const reactionPromise = waitForEvent<{ emoji: string; playerName: string }>(
      bobSocket,
      'room:reaction',
    );
    const reactAck = await emitAck(hostSocket, 'room:reaction', { emoji: '🔥' });
    expect(reactAck.ok).toBe(true);
    const reaction = await reactionPromise;
    expect(reaction.emoji).toBe('🔥');

    // Pause blocks game actions until resumed
    const pauseAck = await emitAck(hostSocket, 'game:pause', {});
    expect(pauseAck.ok).toBe(true);
    const pausedRoll = await emitAck(hostSocket, 'game:roll_dice', {
      actionId: randomUUID(),
      payload: {},
    });
    expect(pausedRoll.ok).toBe(false);
    if (!pausedRoll.ok) expect(pausedRoll.code).toBe('INVALID_PHASE');

    const resumeAck = await emitAck(hostSocket, 'game:resume', {});
    expect(resumeAck.ok).toBe(true);

    // Bob leaves -> host kicks Bob as BANKRUPT -> game finishes -> host triggers rematch -> back to LOBBY
    await emitAck(bobSocket, 'room:leave', {});
    const gameOverPromise = waitForEvent<{ winnerId: string }>(hostSocket, 'game:over');
    const kickAck = await emitAck(hostSocket, 'game:kick_player', {
      targetPlayerId: goodPass.ok ? goodPass.data.playerId : '',
      mode: 'BANKRUPT',
    });
    expect(kickAck.ok).toBe(true);
    const over = await gameOverPromise;
    expect(over.winnerId).toBe(priv.playerId);

    const rematchSnap = waitForEvent<{ room: PublicRoomView }>(hostSocket, 'room:snapshot');
    const rematchAck = await emitAck(hostSocket, 'game:rematch', {});
    expect(rematchAck.ok).toBe(true);
    const snap = await rematchSnap;
    expect(snap.room.status).toBe('LOBBY');
    expect(snap.room.code).toBe(activeCode);
    expect(snap.room.game).toBeNull();

    // 6. Live room expiration sweep evicts expired rooms
    const roomObj = srv.roomManager.getRoom(activeCode)!;
    roomObj.updatedAt = Date.now() - 20 * 60 * 1000; // > 15m LOBBY expiry
    const evicted = srv.roomManager.evictExpiredRooms();
    expect(evicted).toBeGreaterThanOrEqual(1);
    expect(srv.roomManager.getRoom(activeCode)).toBeUndefined();
  });
});
