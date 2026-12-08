import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { Server as SocketIOServer } from 'socket.io';
import {
  MONOPOLY_SHARED_VERSION,
  type MegaGameState,
  type MegaPlayerState,
  type UltimateGameState,
  type UltimatePlayerState,
} from '@monopoly/shared';
import { computeBotAction, computeMegaBotAction, computeUltimateBotAction } from './bots/index.js';
import { loadConfig, type ServerConfig } from './config.js';
import { registerHttpRoutes } from './http/routes.js';
import { SqliteRoomStore } from './persistence/sqliteStore.js';
import { cryptoRng } from './rng.js';
import { RoomManager } from './rooms/RoomManager.js';
import { createSocketBroadcastCallbacks, registerSocketHandlers } from './socket/handlers.js';

export const SERVER_NAME = `@monopoly/server (shared ${MONOPOLY_SHARED_VERSION})`;

export interface MonopolyServer {
  app: FastifyInstance;
  io: SocketIOServer;
  roomManager: RoomManager;
  config: ServerConfig;
  close(): Promise<void>;
}

export async function createServer(overrides: Partial<ServerConfig> = {}): Promise<MonopolyServer> {
  const config: ServerConfig = { ...loadConfig(), ...overrides };

  const app = Fastify({ logger: false });
  await app.register(cors, {
    origin: config.corsOrigin,
    credentials: true,
  });

  const io = new SocketIOServer(app.server, {
    cors: {
      origin: config.corsOrigin,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  const store = new SqliteRoomStore(config.sqlitePath);
  const callbacks = createSocketBroadcastCallbacks(io);
  const roomManager = new RoomManager(store, cryptoRng, config, callbacks);

  roomManager.setBotHandler((room, botPlayerId) => {
    if (!room.game || room.status !== 'IN_PROGRESS') return;
    if (room.settings.mode === 'MEGA') {
      const action =
        room.settings.megaVariant === 'ULTIMATE_120'
          ? computeUltimateBotAction(
              room.game as unknown as UltimateGameState,
              room.players as UltimatePlayerState[],
              botPlayerId,
              room.settings,
            )
          : computeMegaBotAction(
              room.game as unknown as MegaGameState,
              room.players as MegaPlayerState[],
              botPlayerId,
              room.settings,
            );
      if (!action) return;
      void roomManager.executeAction(
        room.code,
        botPlayerId,
        { actionId: `bot_${randomUUID()}`, payload: {} },
        action,
      );
      return;
    }
    const action = computeBotAction(
      { game: room.game, players: room.players },
      botPlayerId,
      room.settings,
    );
    if (!action) return;
    void roomManager.executeAction(
      room.code,
      botPlayerId,
      { actionId: `bot_${randomUUID()}`, payload: {} },
      action,
    );
  });

  registerHttpRoutes(app, roomManager);
  registerSocketHandlers(io, roomManager);

  const webDistDir =
    config.webDistDir ??
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
  if (fs.existsSync(webDistDir) && fs.existsSync(path.join(webDistDir, 'index.html'))) {
    await app.register(fastifyStatic, {
      root: webDistDir,
    });
    app.setNotFoundHandler((request, reply) => {
      if (
        request.method === 'GET' &&
        !request.url.startsWith('/api/') &&
        !request.url.startsWith('/socket.io') &&
        !request.url.startsWith('/assets/') &&
        request.url !== '/health'
      ) {
        return reply.sendFile('index.html');
      }
      return reply.status(404).send({ ok: false, message: 'Not found' });
    });
  }

  const close = async () => {
    roomManager.shutdown();
    await io.close();
    await app.close();
  };

  return { app, io, roomManager, config, close };
}

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const server = await createServer();
  const address = await server.app.listen({
    port: server.config.port,
    host: server.config.host,
  });
  console.log(`${SERVER_NAME} listening on ${address}`);
}
