import { randomUUID } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import {
  AnyBoardSpaceIndexSchema,
  AuctionBidPayloadSchema,
  ChatSendPayloadSchema,
  ChooseIncomeTaxPayloadSchema,
  EmptyPayloadSchema,
  GameKickPlayerPayloadSchema,
  JailUseCardPayloadSchema,
  LobbyAddBotPayloadSchema,
  LobbyAssignTeamSchema,
  LobbyRemovePlayerPayloadSchema,
  LobbySelectColorPayloadSchema,
  LobbySelectTokenPayloadSchema,
  LobbyToggleLockPayloadSchema,
  LobbyToggleReadyPayloadSchema,
  LobbyTransferHostPayloadSchema,
  LobbyUpdateSettingsPayloadSchema,
  MegaColorGroupSchema,
  MegaChooseRingBridgeSchema,
  MegaPlayActionCardSchema,
  RoomJoinPayloadSchema,
  RoomReactionPayloadSchema,
  RoomRejoinPayloadSchema,
  RoomSpectatePayloadSchema,
  TimerGiftTimePayloadSchema,
  UltimateChooseBirthdayGiftSchema,
  UltimateChooseTrackSwitchSchema,
  UltimateColorGroupSchema,
  UltimatePickAuctionSpaceSchema,
  UltimateUseSubwaySchema,
  createActionEnvelopeSchema,
  type AckResponse,
  type ActionEnvelope,
  type EngineEvent,
  type ErrorCode,
  type GameAction,
  type MegaAction,
  type MegaEngineEvent,
  type PlayerId,
  type PublicRoomView,
  type RoomCode,
  type RoomState,
  type UltimateAction,
  type UltimateEngineEvent,
} from '@monopoly/shared';
import type { RoomBroadcastCallbacks, RoomManager } from '../rooms/RoomManager.js';
import {
  isMegaGame,
  isPolygonMegaGame,
  isUltimateGame,
  sanitizeGameForClient,
  sanitizeMegaGameForClient,
  sanitizePlayersForClient,
  sanitizeRoomForClient,
  sanitizeUltimateGameForClient,
} from './sanitize.js';

interface SocketAuthData {
  roomCode?: RoomCode;
  playerId?: PlayerId | null;
  playerName?: string;
  isSpectator?: boolean;
  chatTimestamps?: number[];
  reactionTimestamps?: number[];
  intentTimestamps?: number[];
}

type TypedSocket = Socket & { data: SocketAuthData };

function replyAck<T>(ack: unknown, res: AckResponse<T>): void {
  if (typeof ack === 'function') {
    (ack as (r: AckResponse<T>) => void)(res);
  }
}

function failAck(ack: unknown, code: ErrorCode, message: string): void {
  replyAck(ack, { ok: false, code, message });
}

export function createSocketBroadcastCallbacks(io: Server): RoomBroadcastCallbacks {
  return {
    onRoomSnapshot(
      code: RoomCode,
      room: PublicRoomView,
      rawRoom?: RoomState,
      spectatorCount?: number,
    ): void {
      if (rawRoom && rawRoom.settings.mode === 'MEGA') {
        const specCount = spectatorCount ?? room.spectatorCount;
        void io
          .in(code)
          .fetchSockets()
          .then((sockets) => {
            for (const s of sockets) {
              const typed = s as unknown as TypedSocket;
              const viewerId = typed.data.isSpectator ? null : (typed.data.playerId ?? null);
              s.emit('room:snapshot', {
                room: sanitizeRoomForClient(rawRoom, specCount, viewerId),
              });
            }
          });
        return;
      }
      io.to(code).emit('room:snapshot', { room });
    },
    onPlayerPresence(code: RoomCode, playerId: PlayerId, connected: boolean): void {
      io.to(code).emit('room:player_presence', { playerId, connected });
    },
    onStateSync(code: RoomCode, room: RoomState): void {
      if (!room.game) return;
      if (isUltimateGame(room.game) || isPolygonMegaGame(room.game)) {
        const sanitizedGame = isUltimateGame(room.game)
          ? sanitizeUltimateGameForClient(room.game)
          : sanitizeMegaGameForClient(room.game);
        void io
          .in(code)
          .fetchSockets()
          .then((sockets) => {
            for (const s of sockets) {
              const typed = s as unknown as TypedSocket;
              const viewerId = typed.data.isSpectator ? null : (typed.data.playerId ?? null);
              s.emit('game:state_sync', {
                stateVersion: room.stateVersion,
                game: sanitizedGame,
                players: sanitizePlayersForClient(room.players, viewerId),
              });
            }
          });
        return;
      }
      io.to(code).emit('game:state_sync', {
        stateVersion: room.stateVersion,
        game: sanitizeGameForClient(room.game),
        players: room.players,
      });
    },
    onEngineEvents(
      code: RoomCode,
      room: RoomState,
      events: Array<EngineEvent | MegaEngineEvent | UltimateEngineEvent>,
    ): void {
      for (const evt of events) {
        switch (evt.type) {
          case 'DICE_ROLLED':
            io.to(code).emit('game:dice_rolled', {
              playerId: evt.playerId,
              d1: evt.d1,
              d2: evt.d2,
              fromPos: evt.fromPos,
              toPos: evt.toPos,
              passedGo: evt.passedGo,
              reason: evt.reason,
            });
            break;
          case 'MEGA_DICE_ROLLED':
            io.to(code).emit('mega:dice_rolled', {
              playerId: evt.playerId,
              roll: evt.roll,
              fromPos: evt.fromPos,
              toPos: evt.toPos,
            });
            break;
          case 'ULTIMATE_DICE_ROLLED':
            io.to(code).emit('mega:dice_rolled', {
              playerId: evt.playerId,
              roll: evt.roll,
              fromPos: evt.fromPos,
              toPos: evt.toPos,
            });
            io.to(code).emit('ultimate:dice_rolled', {
              playerId: evt.playerId,
              roll: evt.roll,
              fromPos: evt.fromPos,
              toPos: evt.toPos,
            });
            break;
          case 'ULTIMATE_TRACK_SWITCHED':
            io.to(code).emit('ultimate:track_switched', evt);
            break;
          case 'ULTIMATE_SQUEEZE_PLAY':
            io.to(code).emit('ultimate:squeeze_play', evt);
            break;
          case 'ULTIMATE_ROLL_THREE_PAYOUT':
            io.to(code).emit('ultimate:roll_three_payout', evt);
            break;
          case 'MEGA_ACTION_CARD_DRAWN':
            void io
              .in(code)
              .fetchSockets()
              .then((sockets) => {
                for (const s of sockets) {
                  const typed = s as unknown as TypedSocket;
                  if (!typed.data.isSpectator && typed.data.playerId === evt.playerId) {
                    s.emit('mega:action_card_drawn', {
                      playerId: evt.playerId,
                      card: evt.card,
                    });
                  }
                }
              });
            break;
          case 'MEGA_MARKET_EVENT':
            io.to(code).emit('mega:market_event', {
              event: evt.event,
              roundNumber: evt.roundNumber,
            });
            break;
          case 'CARD_DRAWN':
            io.to(code).emit('game:card_drawn', {
              playerId: evt.playerId,
              card: evt.card,
            });
            break;
          case 'AUCTION_STARTED':
          case 'AUCTION_BID':
          case 'AUCTION_PASSED':
            if (room.game?.auction) {
              io.to(code).emit('auction:updated', { auction: room.game.auction });
            }
            break;
          case 'TRADE_PROPOSED':
          case 'TRADE_RESPONDED': {
            const trade = room.game?.activeTrades.find((t) => t.id === evt.tradeId);
            if (trade) {
              io.to(code).emit('trade:updated', { trade });
            }
            break;
          }
          default:
            break;
        }
      }
    },
    onGameOver(code, winnerId, standings, winningTeamId): void {
      io.to(code).emit('game:over', {
        winnerId,
        standings,
        winningTeamId: winningTeamId ?? null,
      });
    },
    onRoomCodeChanged(oldCode, newCode, room): void {
      io.to(oldCode).emit('room:code_changed', { oldCode, newCode, room });
      void io.in(oldCode).fetchSockets().then((sockets) => {
        for (const s of sockets) {
          const typed = s as unknown as TypedSocket;
          typed.data.roomCode = newCode;
          void s.leave(oldCode);
          void s.join(newCode);
        }
      });
    },
    onRoomClosed(code, reason): void {
      io.to(code).emit('room:closed', { code, reason });
    },
  };
}

export function registerSocketHandlers(io: Server, roomManager: RoomManager): void {
  io.on('connection', (rawSocket: Socket) => {
    const socket = rawSocket as TypedSocket;

    socket.on('room:join', async (rawPayload: unknown, ack?: unknown) => {
      const parsed = RoomJoinPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid payload');
      }

      const { code, name, token, colorHex, password } = parsed.data;
      const res = await roomManager.joinRoom(code, name, token, password, colorHex);
      if (!res.ok) {
        return replyAck(ack, res);
      }

      socket.data.roomCode = code;
      socket.data.playerId = res.data.playerId;
      socket.data.playerName = name;
      socket.data.isSpectator = false;
      await socket.join(code);

      return replyAck(ack, res);
    });

    socket.on('room:rejoin', async (rawPayload: unknown, ack?: unknown) => {
      const parsed = RoomRejoinPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid payload');
      }

      const { code, playerId, playerToken } = parsed.data;
      const res = await roomManager.rejoinRoom(code, playerId, playerToken);
      if (!res.ok) {
        return replyAck(ack, res);
      }

      const player = res.data.room.players.find((p) => p.id === playerId);
      socket.data.roomCode = code;
      socket.data.playerId = playerId;
      socket.data.playerName = player?.name ?? 'Player';
      socket.data.isSpectator = false;
      await socket.join(code);

      return replyAck(ack, res);
    });

    socket.on('room:spectate', async (rawPayload: unknown, ack?: unknown) => {
      const parsed = RoomSpectatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid payload');
      }

      const { code } = parsed.data;
      const res = roomManager.spectateRoom(code, socket.id);
      if (!res.ok) {
        return replyAck(ack, res);
      }

      socket.data.roomCode = code;
      socket.data.playerId = null;
      socket.data.playerName = 'Spectator';
      socket.data.isSpectator = true;
      await socket.join(code);

      return replyAck(ack, res);
    });

    const requirePlayer = (ack: unknown): { code: RoomCode; playerId: PlayerId } | null => {
      if (!socket.data.roomCode) {
        failAck(ack, 'UNAUTHORIZED', 'Not joined to a room');
        return null;
      }
      if (socket.data.isSpectator || !socket.data.playerId) {
        failAck(ack, 'FORBIDDEN_SPECTATOR', 'Spectators cannot perform actions');
        return null;
      }
      return { code: socket.data.roomCode, playerId: socket.data.playerId };
    };

    // -------------------------------------------------------------------------
    // Lobby Intents
    // -------------------------------------------------------------------------

    socket.on('lobby:update_settings', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = LobbyUpdateSettingsPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid settings');
      }
      replyAck(ack, await roomManager.updateSettings(auth.code, auth.playerId, parsed.data.settings));
    });

    socket.on('lobby:select_token', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = LobbySelectTokenPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid token');
      }
      replyAck(
        ack,
        await roomManager.selectToken(
          auth.code,
          auth.playerId,
          parsed.data.token,
          parsed.data.colorHex,
        ),
      );
    });

    socket.on('lobby:select_color', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = LobbySelectColorPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid color');
      }
      replyAck(
        ack,
        await roomManager.selectColor(auth.code, auth.playerId, parsed.data.colorHex),
      );
    });

    socket.on('lobby:toggle_ready', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = LobbyToggleReadyPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid payload');
      }
      replyAck(ack, await roomManager.toggleReady(auth.code, auth.playerId, parsed.data.ready));
    });

    socket.on('lobby:add_bot', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = LobbyAddBotPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid payload');
      }
      replyAck(
        ack,
        await roomManager.addBot(auth.code, auth.playerId, parsed.data.difficulty, parsed.data.name),
      );
    });

    socket.on('lobby:remove_player', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = LobbyRemovePlayerPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid payload');
      }
      replyAck(
        ack,
        await roomManager.removePlayer(auth.code, auth.playerId, parsed.data.targetPlayerId),
      );
    });

    socket.on('lobby:start_game', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = EmptyPayloadSchema.safeParse(rawPayload ?? {});
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', 'Invalid payload');
      }
      replyAck(ack, await roomManager.startGame(auth.code, auth.playerId));
    });

    socket.on('lobby:toggle_lock', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = LobbyToggleLockPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid payload');
      }
      replyAck(ack, await roomManager.toggleLock(auth.code, auth.playerId, parsed.data.locked));
    });

    socket.on('lobby:randomize_seats', async (_rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      replyAck(ack, await roomManager.randomizeSeats(auth.code, auth.playerId));
    });

    socket.on('lobby:transfer_host', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = LobbyTransferHostPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid payload');
      }
      replyAck(
        ack,
        await roomManager.transferHost(auth.code, auth.playerId, parsed.data.targetPlayerId),
      );
    });

    socket.on('lobby:assign_team', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = LobbyAssignTeamSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid payload');
      }
      replyAck(
        ack,
        await roomManager.assignTeam(
          auth.code,
          auth.playerId,
          parsed.data.playerId,
          parsed.data.teamId,
        ),
      );
    });

    socket.on('lobby:regenerate_code', async (_rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      replyAck(ack, await roomManager.regenerateCode(auth.code, auth.playerId));
    });

    socket.on('room:leave', async (_rawPayload: unknown, ack?: unknown) => {
      if (!socket.data.roomCode) {
        return failAck(ack, 'UNAUTHORIZED', 'Not in a room');
      }
      const code = socket.data.roomCode;
      if (socket.data.isSpectator) {
        roomManager.removeSpectator(code, socket.id);
        await socket.leave(code);
        socket.data.roomCode = undefined;
        socket.data.isSpectator = false;
        return replyAck(ack, { ok: true, data: { stateVersion: 0 } });
      }
      if (!socket.data.playerId) {
        return failAck(ack, 'UNAUTHORIZED', 'Not joined to a room');
      }
      const res = await roomManager.leaveRoom(code, socket.data.playerId);
      await socket.leave(code);
      socket.data.roomCode = undefined;
      socket.data.playerId = undefined;
      return replyAck(ack, res);
    });

    socket.on('game:rematch', async (_rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      replyAck(ack, await roomManager.rematchRoom(auth.code, auth.playerId));
    });

    socket.on('game:pause', async (_rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      replyAck(ack, await roomManager.pauseGame(auth.code, auth.playerId));
    });

    socket.on('game:resume', async (_rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      replyAck(ack, await roomManager.resumeGame(auth.code, auth.playerId));
    });

    socket.on('game:kick_player', async (rawPayload: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = GameKickPlayerPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid payload');
      }
      replyAck(
        ack,
        await roomManager.kickInGamePlayer(
          auth.code,
          auth.playerId,
          parsed.data.targetPlayerId,
          parsed.data.mode,
        ),
      );
    });

    // -------------------------------------------------------------------------
    // Gameplay Intents (ActionEnvelope)
    // -------------------------------------------------------------------------

    const FlexSpaceIndexPayloadSchema = z.object({ spaceIndex: AnyBoardSpaceIndexSchema });
    const FlexTradeBundleSchema = z.object({
      cash: z.number().int().min(0),
      propertyIndices: z.array(AnyBoardSpaceIndexSchema),
      getOutOfJailChance: z.boolean(),
      getOutOfJailChest: z.boolean(),
    });
    const FlexTradeProposePayloadSchema = z.object({
      toPlayerId: z.string().min(1),
      offer: FlexTradeBundleSchema,
      request: FlexTradeBundleSchema,
    });
    const FlexTradeRespondPayloadSchema = z.object({
      tradeId: z.string().min(1),
      decision: z.enum(['ACCEPT', 'REJECT', 'CANCEL', 'COUNTER']),
      counterOffer: z
        .object({
          offer: FlexTradeBundleSchema,
          request: FlexTradeBundleSchema,
        })
        .optional(),
    });

    function bindGameIntent<T extends z.ZodTypeAny>(
      eventName: string,
      payloadSchema: T,
      toAction: (payload: z.infer<T>) => GameAction | MegaAction | UltimateAction,
    ): void {
      const envelopeSchema = createActionEnvelopeSchema(payloadSchema);
      socket.on(eventName, async (rawEnvelope: unknown, ack?: unknown) => {
        const auth = requirePlayer(ack);
        if (!auth) return;

        const now = Date.now();
        const recent = (socket.data.intentTimestamps ?? []).filter((ts: number) => now - ts < 5_000);
        if (recent.length >= 25) {
          return failAck(ack, 'RATE_LIMITED', 'Too many actions. Please slow down.');
        }
        recent.push(now);
        socket.data.intentTimestamps = recent;

        const parsed = envelopeSchema.safeParse(rawEnvelope);
        if (!parsed.success) {
          return failAck(
            ack,
            'INVALID_PAYLOAD',
            parsed.error.issues[0]?.message ?? `Invalid ${eventName} payload`,
          );
        }

        const envelope = parsed.data as ActionEnvelope<z.infer<T>>;
        const action = toAction(envelope.payload);
        const res = await roomManager.executeAction(auth.code, auth.playerId, envelope, action);
        replyAck(ack, res);
      });
    }

    bindGameIntent('game:roll_dice', EmptyPayloadSchema, () => ({ type: 'game:roll_dice' }));
    bindGameIntent('game:choose_income_tax', ChooseIncomeTaxPayloadSchema, (p) => ({
      type: 'game:choose_income_tax',
      choice: p.choice,
    }));
    bindGameIntent('game:buy_property', EmptyPayloadSchema, () => ({ type: 'game:buy_property' }));
    bindGameIntent('game:decline_property', EmptyPayloadSchema, () => ({
      type: 'game:decline_property',
    }));
    bindGameIntent('auction:bid', AuctionBidPayloadSchema, (p) => ({
      type: 'auction:bid',
      amount: p.amount,
    }));
    bindGameIntent('auction:pass', EmptyPayloadSchema, () => ({ type: 'auction:pass' }));
    bindGameIntent('build:house', FlexSpaceIndexPayloadSchema, (p) => ({
      type: 'build:house',
      spaceIndex: p.spaceIndex,
    }));
    bindGameIntent('build:sell_house', FlexSpaceIndexPayloadSchema, (p) => ({
      type: 'build:sell_house',
      spaceIndex: p.spaceIndex,
    }));
    bindGameIntent('property:mortgage', FlexSpaceIndexPayloadSchema, (p) => ({
      type: 'property:mortgage',
      spaceIndex: p.spaceIndex,
    }));
    bindGameIntent('property:unmortgage', FlexSpaceIndexPayloadSchema, (p) => ({
      type: 'property:unmortgage',
      spaceIndex: p.spaceIndex,
    }));
    bindGameIntent('jail:pay_fine', EmptyPayloadSchema, () => ({ type: 'jail:pay_fine' }));
    bindGameIntent('jail:use_card', JailUseCardPayloadSchema, (p) => ({
      type: 'jail:use_card',
      deck: p.deck,
    }));
    bindGameIntent('trade:propose', FlexTradeProposePayloadSchema, (p) => ({
      type: 'trade:propose',
      toPlayerId: p.toPlayerId,
      offer: p.offer,
      request: p.request,
    }));
    bindGameIntent('trade:respond', FlexTradeRespondPayloadSchema, (p) => ({
      type: 'trade:respond',
      tradeId: p.tradeId,
      decision: p.decision,
      counterOffer: p.counterOffer,
    }));
    bindGameIntent('debt:pay', EmptyPayloadSchema, () => ({ type: 'debt:pay' }));
    bindGameIntent('debt:declare_bankruptcy', EmptyPayloadSchema, () => ({
      type: 'debt:declare_bankruptcy',
    }));
    bindGameIntent('turn:end', EmptyPayloadSchema, () => ({ type: 'turn:end' }));

    const FlexUseBusTicketSchema = z
      .object({
        targetSteps: z.number().int().min(1).max(6).optional(),
        targetHubIndex: AnyBoardSpaceIndexSchema.optional(),
      })
      .refine((d) => d.targetSteps !== undefined || d.targetHubIndex !== undefined, {
        message: 'Must specify targetSteps or targetHubIndex',
      });
    const FlexTeleportTriplesSchema = z.object({
      targetSpaceIndex: AnyBoardSpaceIndexSchema,
    });
    const FlexBuildSkyscraperSchema = z.object({
      spaceIndex: AnyBoardSpaceIndexSchema,
    });
    const FlexBuildDepotSchema = z.object({
      spaceIndex: AnyBoardSpaceIndexSchema,
    });
    const FlexBuyStockSchema = z.object({
      colorGroup: z.union([MegaColorGroupSchema, UltimateColorGroupSchema]),
    });
    const FlexPlayActionCardSchema = MegaPlayActionCardSchema.extend({
      targetSpaceIndex: AnyBoardSpaceIndexSchema.optional(),
    });

    // Mega Mode intents (shared by POLYGON_81 and ULTIMATE_120)
    bindGameIntent('mega:choose_ring_bridge', MegaChooseRingBridgeSchema, (p) => ({
      type: 'mega:choose_ring_bridge',
      cross: p.cross,
    }));
    bindGameIntent('mega:use_bus_ticket', FlexUseBusTicketSchema, (p) => ({
      type: 'mega:use_bus_ticket',
      targetSteps: p.targetSteps,
      targetHubIndex: p.targetHubIndex,
    }));
    bindGameIntent('mega:teleport_triples', FlexTeleportTriplesSchema, (p) => ({
      type: 'mega:teleport_triples',
      targetSpaceIndex: p.targetSpaceIndex,
    }));
    bindGameIntent('mega:build_skyscraper', FlexBuildSkyscraperSchema, (p) => ({
      type: 'mega:build_skyscraper',
      spaceIndex: p.spaceIndex,
    }));
    bindGameIntent('mega:build_depot', FlexBuildDepotSchema, (p) => ({
      type: 'mega:build_depot',
      spaceIndex: p.spaceIndex,
    }));
    bindGameIntent('mega:buy_stock', FlexBuyStockSchema, (p) => ({
      type: 'mega:buy_stock',
      colorGroup: p.colorGroup,
    }) as MegaAction | UltimateAction);
    bindGameIntent('mega:play_action_card', FlexPlayActionCardSchema, (p) => ({
      type: 'mega:play_action_card',
      instanceId: p.instanceId,
      targetPlayerId: p.targetPlayerId,
      targetSpaceIndex: p.targetSpaceIndex,
    }));

    // Ultimate 120-space specific intents
    bindGameIntent('ultimate:choose_track_switch', UltimateChooseTrackSwitchSchema, (p) => ({
      type: 'ultimate:choose_track_switch',
      targetTrack: p.targetTrack,
    }));
    bindGameIntent('ultimate:use_subway', UltimateUseSubwaySchema, (p) => ({
      type: 'ultimate:use_subway',
      targetSpaceIndex: p.targetSpaceIndex,
    }));
    bindGameIntent('ultimate:pick_auction_space', UltimatePickAuctionSpaceSchema, (p) => ({
      type: 'ultimate:pick_auction_space',
      spaceIndex: p.spaceIndex,
    }));
    bindGameIntent('ultimate:choose_birthday_gift', UltimateChooseBirthdayGiftSchema, (p) => ({
      type: 'ultimate:choose_birthday_gift',
      choice: p.choice,
    }));

    const giftTimeEnvelopeSchema = createActionEnvelopeSchema(TimerGiftTimePayloadSchema);
    socket.on('timer:gift_time', async (rawEnvelope: unknown, ack?: unknown) => {
      const auth = requirePlayer(ack);
      if (!auth) return;
      const parsed = giftTimeEnvelopeSchema.safeParse(rawEnvelope);
      if (!parsed.success) {
        return failAck(
          ack,
          'INVALID_PAYLOAD',
          parsed.error.issues[0]?.message ?? 'Invalid timer:gift_time payload',
        );
      }
      replyAck(
        ack,
        await roomManager.giftTime(auth.code, auth.playerId, parsed.data.payload.targetPlayerId),
      );
    });

    socket.on('room:reaction', (rawPayload: unknown, ack?: unknown) => {
      if (!socket.data.roomCode) {
        return failAck(ack, 'UNAUTHORIZED', 'Not joined to a room');
      }
      const parsed = RoomReactionPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', 'Invalid reaction emoji');
      }
      const now = Date.now();
      const recent = (socket.data.reactionTimestamps ?? []).filter((ts: number) => now - ts < 1_500);
      if (recent.length >= 1) {
        return failAck(ack, 'RATE_LIMITED', 'Reaction cooldown active');
      }
      recent.push(now);
      socket.data.reactionTimestamps = recent;

      io.to(socket.data.roomCode).emit('room:reaction', {
        id: randomUUID(),
        playerId: socket.data.playerId ?? null,
        playerName: socket.data.playerName ?? 'Spectator',
        emoji: parsed.data.emoji,
        timestamp: now,
      });

      replyAck(ack, { ok: true, data: { stateVersion: 0 } });
    });

    socket.on('chat:send', (rawPayload: unknown, ack?: unknown) => {
      if (!socket.data.roomCode) {
        return failAck(ack, 'UNAUTHORIZED', 'Not joined to a room');
      }
      const room = roomManager.getRoom(socket.data.roomCode);
      if (room && !room.settings.chatEnabled) {
        return failAck(ack, 'RULE_VIOLATION', 'Chat is disabled by the host');
      }
      const parsed = ChatSendPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return failAck(ack, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid chat message');
      }

      const now = Date.now();
      const recent = (socket.data.chatTimestamps ?? []).filter((ts: number) => now - ts < 5_000);
      if (recent.length >= 5) {
        return failAck(ack, 'RULE_VIOLATION', 'Chat rate limit exceeded (max 5 messages per 5s)');
      }
      recent.push(now);
      socket.data.chatTimestamps = recent;

      io.to(socket.data.roomCode).emit('chat:message', {
        id: randomUUID(),
        senderId: socket.data.playerId ?? null,
        senderName: socket.data.playerName ?? 'Spectator',
        text: parsed.data.text,
        timestamp: now,
      });

      replyAck(ack, { ok: true, data: { stateVersion: 0 } });
    });

    socket.on('disconnect', () => {
      if (socket.data.roomCode) {
        if (socket.data.isSpectator) {
          roomManager.removeSpectator(socket.data.roomCode, socket.id);
        } else if (socket.data.playerId) {
          void roomManager.handleDisconnect(socket.data.roomCode, socket.data.playerId);
        }
      }
    });
  });
}
