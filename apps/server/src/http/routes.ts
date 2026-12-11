import type { FastifyInstance } from 'fastify';
import { CreateRoomBodySchema, MEGA_MODE_OPTIONS, RoomCodeSchema } from '@monopoly/shared';
import type { RoomManager } from '../rooms/RoomManager.js';

const CREATE_RATE_WINDOW_MS = 60_000;
const DEFAULT_CREATE_RATE_LIMIT = 30;

export function registerHttpRoutes(
  app: FastifyInstance,
  roomManager: RoomManager,
  createRateLimit = DEFAULT_CREATE_RATE_LIMIT,
): void {
  const createHitsByIp = new Map<string, number[]>();

  app.get('/health', async () => {
    return {
      ok: true,
      activeRooms: roomManager.getActiveRoomCount(),
    };
  });

  app.get('/api/mega/modes', async () => {
    return {
      options: MEGA_MODE_OPTIONS,
    };
  });

  app.get('/api/rooms', async () => {
    return {
      rooms: roomManager.listPublicRooms(),
    };
  });

  app.post('/api/rooms', async (request, reply) => {
    const ip = request.ip || 'unknown';
    const now = Date.now();
    const hits = (createHitsByIp.get(ip) ?? []).filter((ts) => now - ts < CREATE_RATE_WINDOW_MS);
    if (hits.length >= createRateLimit) {
      return reply.status(429).send({
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Too many rooms created. Please wait a moment.',
      });
    }
    hits.push(now);
    createHitsByIp.set(ip, hits);

    const parsed = CreateRoomBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        code: 'INVALID_PAYLOAD',
        message: parsed.error.issues[0]?.message ?? 'Invalid request body',
      });
    }

    const { hostName, token, colorHex, password, settings } = parsed.data;
    const forwardedProto = request.headers['x-forwarded-proto'];
    const proto =
      typeof forwardedProto === 'string'
        ? forwardedProto.split(',')[0]?.trim()
        : request.protocol || 'http';
    const forwardedHost = request.headers['x-forwarded-host'];
    const hostHeader =
      typeof forwardedHost === 'string'
        ? forwardedHost.split(',')[0]?.trim()
        : request.headers.host;
    const requestOrigin = hostHeader ? `${proto}://${hostHeader}` : undefined;

    const created = roomManager.createRoom(
      hostName,
      token,
      settings,
      password,
      requestOrigin,
      colorHex,
    );
    return reply.status(201).send(created);
  });

  app.get<{ Params: { code: string } }>('/api/rooms/:code', async (request, reply) => {
    const parsedCode = RoomCodeSchema.safeParse(request.params.code);
    if (!parsedCode.success) {
      return reply.status(404).send({ exists: false });
    }

    const info = roomManager.getRoomInfo(parsedCode.data);
    if (!info) {
      return reply.status(404).send({ exists: false });
    }

    return reply.status(200).send(info);
  });
}
