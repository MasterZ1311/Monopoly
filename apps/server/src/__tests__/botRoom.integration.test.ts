import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type { AckResponse, PublicGameView, PublicRoomView, TradeOffer } from '@monopoly/shared';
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

function waitForCondition<T>(
  socket: Socket,
  event: string,
  predicate: (data: T) => boolean,
  timeoutMs = 6000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for condition on "${event}"`));
    }, timeoutMs);
    const handler = (data: T) => {
      if (predicate(data)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(data);
      }
    };
    socket.on(event, handler);
  });
}

describe('Human + Bot room integration & SPA fallback', () => {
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

  async function startTestServer(overrides = {}) {
    const srv = await createServer({
      port: 0,
      sqlitePath: ':memory:',
      botActionDelayMs: 30,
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

  it('automatically executes bot turns and incoming trade responses in a human + bot room', async () => {
    const { srv, baseUrl } = await startTestServer();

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
    await emitAck(hostSocket, 'room:rejoin', {
      code: created.code,
      playerId: created.playerId,
      playerToken: created.playerToken,
    });

    const addBotAck = await emitAck<{ stateVersion: number; botId: string }>(
      hostSocket,
      'lobby:add_bot',
      { difficulty: 'BALANCED', name: 'RoboBob' },
    );
    expect(addBotAck.ok).toBe(true);
    if (!addBotAck.ok) throw new Error('addBot failed');
    const botId = addBotAck.data.botId;

    const startSnapPromise = new Promise<{ room: PublicRoomView }>((resolve) => {
      hostSocket.once('room:snapshot', resolve);
    });
    const startAck = await emitAck(hostSocket, 'lobby:start_game', {});
    expect(startAck.ok).toBe(true);
    const startSnap = await startSnapPromise;
    expect(startSnap.room.status).toBe('IN_PROGRESS');

    // If bot goes first, wait until bot completes its turn and hands PRE_ROLL to human
    if (startSnap.room.game?.currentPlayerId === botId) {
      const sync = await waitForCondition<{ game: PublicGameView }>(
        hostSocket,
        'game:state_sync',
        (d) => d.game.currentPlayerId === created.playerId && d.game.phase === 'PRE_ROLL',
      );
      expect(sync.game.turnNumber).toBeGreaterThanOrEqual(2);
    }

    // Now it's human's turn in PRE_ROLL. Roll dice and play through until bot's turn starts and finishes.
    const playHumanTurnToEnd = async () => {
      for (let step = 0; step < 10; step++) {
        const room = srv.roomManager.getRoom(created.code)!;
        const game = room.game!;
        if (game.currentPlayerId !== created.playerId || game.phase === 'GAME_OVER') break;

        if (game.phase === 'PRE_ROLL') {
          await emitAck(hostSocket, 'game:roll_dice', { actionId: randomUUID(), payload: {} });
        } else if (game.phase === 'AWAITING_INCOME_TAX_CHOICE') {
          await emitAck(hostSocket, 'game:choose_income_tax', {
            actionId: randomUUID(),
            payload: { choice: 'FLAT_200' },
          });
        } else if (game.phase === 'AWAITING_BUY_DECISION') {
          await emitAck(hostSocket, 'game:buy_property', { actionId: randomUUID(), payload: {} });
        } else if (game.phase === 'AWAITING_UTILITY_ROLL') {
          await emitAck(hostSocket, 'game:roll_dice', { actionId: randomUUID(), payload: {} });
        } else if (game.phase === 'TURN_END_READY') {
          await emitAck(hostSocket, 'turn:end', { actionId: randomUUID(), payload: {} });
        } else {
          break;
        }
      }
    };

    const botTurnDonePromise = waitForCondition<{ game: PublicGameView }>(
      hostSocket,
      'game:state_sync',
      (d) =>
        d.game.turnNumber >= 3 &&
        d.game.currentPlayerId === created.playerId &&
        d.game.phase === 'PRE_ROLL',
    );

    await playHumanTurnToEnd();
    const afterBotTurn = await botTurnDonePromise;
    expect(afterBotTurn.game.currentPlayerId).toBe(created.playerId);

    // Propose an empty/lopsided trade to bot and verify bot auto-rejects it
    const tradeRejectedPromise = waitForCondition<{ trade: TradeOffer }>(
      hostSocket,
      'trade:updated',
      (d) => d.trade.toPlayerId === botId && d.trade.status === 'REJECTED',
    );

    const proposeAck = await emitAck(hostSocket, 'trade:propose', {
      actionId: randomUUID(),
      payload: {
        toPlayerId: botId,
        offer: { cash: 0, propertyIndices: [], getOutOfJailChance: false, getOutOfJailChest: false },
        request: { cash: 100, propertyIndices: [], getOutOfJailChance: false, getOutOfJailChest: false },
      },
    });
    expect(proposeAck.ok).toBe(true);

    const rejected = await tradeRejectedPromise;
    expect(rejected.trade.status).toBe('REJECTED');
  });

  it('serves SPA fallback index.html for /room/:code when webDistDir exists', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monopoly-web-dist-'));
    tempDirs.push(dir);
    fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body>SPA</body></html>');

    const { baseUrl } = await startTestServer({ webDistDir: dir });

    const spaRes = await fetch(`${baseUrl}/room/K7M9P2`);
    expect(spaRes.status).toBe(200);
    expect(await spaRes.text()).toContain('SPA');

    const api404 = await fetch(`${baseUrl}/api/rooms/K7M9P2`);
    expect(api404.status).toBe(404);
    expect(await api404.json()).toEqual({ exists: false });
  });
});
