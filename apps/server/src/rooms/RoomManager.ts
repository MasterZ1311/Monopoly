import { randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import {
  DEFAULT_ROOM_SETTINGS,
  PLAYER_COLORS,
  ROOM_CODE_ALPHABET,
  TOKEN_IDS,
  ULTIMATE_PURCHASABLE_INDICES,
  applyGameAction,
  applyMegaAction,
  applyUltimateAction,
  computeMegaPlayerNetWorth,
  computePlayerNetWorth,
  computeUltimatePlayerNetWorth,
  createInitialGameState,
  createInitialMegaGameState,
  createInitialUltimateGameState,
  type AckResponse,
  type ActionEnvelope,
  type EngineEvent,
  type GameAction,
  type GameState,
  type MegaAction,
  type MegaEngineEvent,
  type MegaGameState,
  type MegaPlayerState,
  type MegaWinCondition,
  type Player,
  type PlayerId,
  type PublicRoomSummary,
  type PublicRoomView,
  type RngProvider,
  type RoomCode,
  type RoomSettings,
  type RoomState,
  type RoomStatus,
  type TokenId,
  type UltimateAction,
  type UltimateEngineEvent,
  type UltimateGameState,
  type UltimatePlayerState,
} from '@monopoly/shared';
import type { ServerConfig } from '../config.js';
import type { SqliteRoomStore } from '../persistence/sqliteStore.js';
import {
  isMegaGame,
  isPolygonMegaGame,
  isUltimateGame,
  sanitizeGameForClient,
  sanitizeRoomForClient,
} from '../socket/sanitize.js';

const MAX_ACTION_CACHE = 50;
const TIME_BANK_REWARD_MS = 10_000;
const GIFT_TIME_MS = 60_000;
const LOBBY_EXPIRY_MS = 15 * 60 * 1000;
const FINISHED_EXPIRY_MS = 30 * 60 * 1000;
const IN_PROGRESS_EXPIRY_MS = 2 * 60 * 60 * 1000;

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string | undefined, storedHash: string | undefined): boolean {
  if (!storedHash) return true;
  if (!password) return false;
  const [salt, hex] = storedHash.split(':');
  if (!salt || !hex) return false;
  const derived = scryptSync(password, salt, 32);
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export interface RoomBroadcastCallbacks {
  onRoomSnapshot(
    code: RoomCode,
    room: PublicRoomView,
    rawRoom?: RoomState,
    spectatorCount?: number,
  ): void;
  onPlayerPresence(code: RoomCode, playerId: PlayerId, connected: boolean): void;
  onStateSync(code: RoomCode, room: RoomState): void;
  onEngineEvents(
    code: RoomCode,
    room: RoomState,
    events: Array<EngineEvent | MegaEngineEvent | UltimateEngineEvent>,
  ): void;
  onGameOver(
    code: RoomCode,
    winnerId: PlayerId,
    standings: Array<{ playerId: PlayerId; netWorth: number; bankrupt: boolean }>,
    winningTeamId?: string | null,
  ): void;
  onRoomCodeChanged?(oldCode: RoomCode, newCode: RoomCode, room: PublicRoomView): void;
  onRoomClosed?(code: RoomCode, reason: string): void;
}

export type BotHandler = (room: RoomState, botPlayerId: PlayerId) => void;

interface RoomRuntime {
  room: RoomState;
  queue: Promise<void>;
  actionCache: Map<string, AckResponse<{ stateVersion: number }>>;
  dirty: boolean;
  turnTimer: NodeJS.Timeout | null;
  auctionTimer: NodeJS.Timeout | null;
  debtGraceTimer: NodeJS.Timeout | null;
  botActionTimer: NodeJS.Timeout | null;
  lobbyDisconnectTimers: Map<PlayerId, NodeJS.Timeout>;
  botTakeoverTimers: Map<PlayerId, NodeJS.Timeout>;
  botTakeoverActive: Set<PlayerId>;
  spectators: Set<string>;
  usingTimeBank: boolean;
  timeBankStartedAt: number | null;
  timedPlayerId: PlayerId | null;
  playerTeams: Record<PlayerId, string | null>;
  teamsEnabled: boolean;
  megaWinCondition: MegaWinCondition;
}

export class RoomManager {
  private readonly runtimes = new Map<RoomCode, RoomRuntime>();
  private readonly persistInterval: NodeJS.Timeout;
  private readonly cleanupInterval: NodeJS.Timeout;
  private botHandler: BotHandler | null = null;
  private closed = false;

  constructor(
    private readonly store: SqliteRoomStore,
    private readonly rng: RngProvider,
    private readonly config: ServerConfig,
    private readonly callbacks: RoomBroadcastCallbacks,
  ) {
    // Recover persisted rooms on startup
    const recovered = this.store.loadActiveRooms();
    for (const room of recovered) {
      const runtime = this.createRuntime(room);
      this.runtimes.set(room.code, runtime);
      if (room.status === 'IN_PROGRESS' && room.game) {
        this.scheduleTimersForCurrentPhase(runtime);
      }
    }

    // Periodic dirty-room snapshot flush every 5s
    this.persistInterval = setInterval(() => {
      for (const runtime of this.runtimes.values()) {
        if (runtime.dirty) {
          this.store.saveRoom(runtime.room);
          runtime.dirty = false;
        }
      }
    }, 5_000);
    this.persistInterval.unref();

    // Periodic expired-room eviction every 60s
    this.cleanupInterval = setInterval(() => {
      this.evictExpiredRooms();
    }, 60_000);
    this.cleanupInterval.unref();
  }

  setBotHandler(handler: BotHandler | null): void {
    this.botHandler = handler;
  }

  getActiveRoomCount(): number {
    return this.runtimes.size;
  }

  getRoom(code: RoomCode): RoomState | undefined {
    return this.runtimes.get(this.normalizeCode(code))?.room;
  }

  private normalizeCode(code: string): RoomCode {
    return code.trim().toUpperCase();
  }

  private generateRoomCode(): RoomCode {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_ALPHABET[randomInt(0, ROOM_CODE_ALPHABET.length)]!;
      }
      if (!this.runtimes.has(code)) {
        return code;
      }
    }
    throw new Error('Failed to generate unique room code');
  }

  private createRuntime(room: RoomState): RoomRuntime {
    const playerTeams: Record<PlayerId, string | null> = {};
    for (const p of room.players) {
      const t = (p as Partial<MegaPlayerState>).teamId;
      if (t !== undefined) {
        playerTeams[p.id] = t;
      }
    }
    const megaGame = isMegaGame(room.game) ? room.game : null;
    return {
      room,
      queue: Promise.resolve(),
      actionCache: new Map(),
      dirty: false,
      turnTimer: null,
      auctionTimer: null,
      debtGraceTimer: null,
      botActionTimer: null,
      lobbyDisconnectTimers: new Map(),
      botTakeoverTimers: new Map(),
      botTakeoverActive: new Set(),
      spectators: new Set(),
      usingTimeBank: false,
      timeBankStartedAt: null,
      timedPlayerId: null,
      playerTeams,
      teamsEnabled: megaGame?.teamsEnabled ?? Object.values(playerTeams).some((t) => t !== null),
      megaWinCondition: megaGame?.winCondition ?? { type: 'LAST_STANDING' },
    };
  }

  private publicView(runtime: RoomRuntime, viewerPlayerId?: PlayerId | null): PublicRoomView {
    return sanitizeRoomForClient(runtime.room, runtime.spectators.size, viewerPlayerId);
  }

  private emitSnapshot(runtime: RoomRuntime): void {
    this.callbacks.onRoomSnapshot(
      runtime.room.code,
      this.publicView(runtime),
      runtime.room,
      runtime.spectators.size,
    );
  }

  evictExpiredRooms(now = Date.now()): number {
    let evicted = 0;
    for (const [code, runtime] of this.runtimes.entries()) {
      const age = now - runtime.room.updatedAt;
      const status = runtime.room.status;
      const isExpired =
        (status === 'LOBBY' && age > LOBBY_EXPIRY_MS) ||
        (status === 'FINISHED' && age > FINISHED_EXPIRY_MS) ||
        (status === 'IN_PROGRESS' && age > IN_PROGRESS_EXPIRY_MS);
      if (!isExpired) continue;

      this.clearAllTimers(runtime);
      this.runtimes.delete(code);
      this.store.deleteRoom(code);
      this.callbacks.onRoomClosed?.(code, 'Room expired due to inactivity');
      evicted += 1;
    }
    return evicted;
  }

  listPublicRooms(): PublicRoomSummary[] {
    const result: PublicRoomSummary[] = [];
    for (const runtime of this.runtimes.values()) {
      const { room } = runtime;
      if (room.settings.isPrivate || room.status !== 'LOBBY') continue;
      const host = room.players.find((p) => p.isHost);
      result.push({
        code: room.code,
        hostName: host?.name ?? 'Host',
        playerCount: room.players.length,
        maxPlayers: room.settings.maxPlayers,
        hasPassword: Boolean(room.passwordHash),
        locked: room.locked,
        settings: room.settings,
        createdAt: room.createdAt,
      });
    }
    return result.sort((a, b) => b.createdAt - a.createdAt).slice(0, 50);
  }

  private enqueue<T>(code: RoomCode, task: (runtime: RoomRuntime) => T | Promise<T>): Promise<T> {
    if (this.closed) {
      return Promise.reject(new Error('SERVER_CLOSED'));
    }
    const normalized = this.normalizeCode(code);
    const runtime = this.runtimes.get(normalized);
    if (!runtime) {
      return Promise.reject(new Error(`ROOM_NOT_FOUND:${normalized}`));
    }

    const resultPromise = runtime.queue.then(() => {
      if (this.closed) {
        throw new Error('SERVER_CLOSED');
      }
      return task(runtime);
    });
    runtime.queue = resultPromise.then(
      () => undefined,
      () => undefined,
    );
    return resultPromise;
  }

  private persistNow(runtime: RoomRuntime): void {
    if (this.closed) return;
    this.store.saveRoom(runtime.room);
    runtime.dirty = false;
  }

  private pickNextSeatIndex(players: readonly Player[]): number {
    const used = new Set(players.map((p) => p.seatIndex));
    for (let i = 0; i < 16; i++) {
      if (!used.has(i)) return i;
    }
    return players.length;
  }

  private pickColorHex(seatIndex: number, players: readonly Player[]): string {
    const used = new Set(players.map((p) => p.colorHex.toLowerCase()));
    const preferred = PLAYER_COLORS[seatIndex % PLAYER_COLORS.length]!;
    if (!used.has(preferred.toLowerCase())) return preferred;
    return PLAYER_COLORS.find((c) => !used.has(c.toLowerCase())) ?? preferred;
  }

  createRoom(
    hostName: string,
    token: TokenId,
    partialSettings?: Partial<RoomSettings>,
    password?: string,
    requestOrigin?: string,
    colorHex?: string,
  ): {
    code: RoomCode;
    shareUrl: string;
    playerId: PlayerId;
    playerToken: string;
    room: PublicRoomView;
  } {
    const now = Date.now();
    const code = this.generateRoomCode();
    const settings: RoomSettings = {
      ...DEFAULT_ROOM_SETTINGS,
      ...partialSettings,
    };
    if (settings.mode === 'MEGA') {
      if (settings.megaVariant === 'ULTIMATE_120') {
        if (partialSettings?.startingCash === undefined) {
          settings.startingCash = 2_500;
        }
        if (partialSettings?.freeParkingPot === undefined) {
          settings.freeParkingPot = true;
        }
      } else if (partialSettings?.startingCash === undefined) {
        settings.startingCash = 10_000;
      }
      settings.maxPlayers = Math.max(2, Math.min(16, settings.maxPlayers));
    } else {
      settings.maxPlayers = Math.max(2, Math.min(12, settings.maxPlayers));
    }

    const playerId = randomUUID();
    const playerToken = randomBytes(24).toString('hex');

    const host: Player = {
      id: playerId,
      seatIndex: 0,
      name: hostName.trim(),
      token,
      colorHex: colorHex ?? PLAYER_COLORS[0],
      isBot: false,
      isHost: true,
      connected: false,
      disconnectedAt: null,
      ready: true,
      cash: settings.startingCash,
      position: 0,
      inJail: false,
      jailTurns: 0,
      getOutOfJailChance: false,
      getOutOfJailChest: false,
      bankrupt: false,
      timeBankRemainingMs: settings.timeBankSeconds * 1000,
      consecutiveTimeouts: 0,
    };

    const room: RoomState = {
      code,
      status: 'LOBBY',
      createdAt: now,
      updatedAt: now,
      stateVersion: 1,
      locked: false,
      ...(password ? { passwordHash: hashPassword(password) } : {}),
      settings,
      players: [host],
      playerSecrets: { [playerId]: playerToken },
      game: null,
    };

    const runtime = this.createRuntime(room);
    this.runtimes.set(code, runtime);
    this.persistNow(runtime);

    const baseUrl = this.config.publicBaseUrl || requestOrigin || '';
    const shareUrl = baseUrl ? `${baseUrl}/room/${code}` : `/room/${code}`;

    return {
      code,
      shareUrl,
      playerId,
      playerToken,
      room: this.publicView(runtime),
    };
  }

  getRoomInfo(code: string): {
    exists: true;
    status: RoomStatus;
    playerCount: number;
    maxPlayers: number;
    availableTokens: TokenId[];
    takenColors: string[];
    settings: RoomSettings;
    hasPassword: boolean;
    locked: boolean;
    spectatorCount: number;
    hostName: string;
    createdAt: number;
  } | null {
    const runtime = this.runtimes.get(this.normalizeCode(code));
    if (!runtime) return null;

    const { room } = runtime;
    const taken = new Set(room.players.map((p) => p.token));
    const availableTokens = TOKEN_IDS.filter((t) => !taken.has(t));
    const takenColors = room.players.map((p) => p.colorHex);
    const host = room.players.find((p) => p.isHost);

    return {
      exists: true,
      status: room.status,
      playerCount: room.players.length,
      maxPlayers: room.settings.maxPlayers,
      availableTokens,
      takenColors,
      settings: room.settings,
      hasPassword: Boolean(room.passwordHash),
      locked: room.locked,
      spectatorCount: runtime.spectators.size,
      hostName: host?.name ?? 'Host',
      createdAt: room.createdAt,
    };
  }

  async joinRoom(
    code: string,
    name: string,
    token: TokenId,
    password?: string,
    colorHex?: string,
  ): Promise<
    AckResponse<{
      playerId: PlayerId;
      playerToken: string;
      room: PublicRoomView;
    }>
  > {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'GAME_ALREADY_STARTED', message: 'Game already started' };
      }
      if (room.locked) {
        return { ok: false, code: 'ROOM_LOCKED', message: 'Room is locked by the host' };
      }
      if (!verifyPassword(password, room.passwordHash)) {
        return { ok: false, code: 'INVALID_PASSWORD', message: 'Incorrect room password' };
      }
      if (room.players.length >= room.settings.maxPlayers) {
        return { ok: false, code: 'ROOM_FULL', message: 'Room is full' };
      }
      if (room.players.some((p) => p.token === token)) {
        return { ok: false, code: 'TOKEN_TAKEN', message: 'Token already taken' };
      }
      if (
        colorHex &&
        room.players.some((p) => p.colorHex.toLowerCase() === colorHex.toLowerCase())
      ) {
        return { ok: false, code: 'COLOR_TAKEN', message: 'Color already chosen by another player' };
      }

      const playerId = randomUUID();
      const playerToken = randomBytes(24).toString('hex');
      const seatIndex = this.pickNextSeatIndex(room.players);

      const player: Player = {
        id: playerId,
        seatIndex,
        name: name.trim(),
        token,
        colorHex: colorHex ?? this.pickColorHex(seatIndex, room.players),
        isBot: false,
        isHost: false,
        connected: true,
        disconnectedAt: null,
        ready: false,
        cash: room.settings.startingCash,
        position: 0,
        inJail: false,
        jailTurns: 0,
        getOutOfJailChance: false,
        getOutOfJailChest: false,
        bankrupt: false,
        timeBankRemainingMs: room.settings.timeBankSeconds * 1000,
        consecutiveTimeouts: 0,
      };

      room.players.push(player);
      room.playerSecrets[playerId] = playerToken;
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);

      const publicRoom = this.publicView(runtime, playerId);
      this.emitSnapshot(runtime);

      return {
        ok: true,
        data: {
          playerId,
          playerToken,
          room: publicRoom,
        },
      };
    });
  }

  async rejoinRoom(
    code: string,
    playerId: PlayerId,
    playerToken: string,
  ): Promise<AckResponse<{ playerId: PlayerId; room: PublicRoomView }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.playerSecrets[playerId] !== playerToken) {
        return { ok: false, code: 'INVALID_TOKEN', message: 'Invalid player token' };
      }

      const player = room.players.find((p) => p.id === playerId);
      if (!player) {
        return { ok: false, code: 'INVALID_TOKEN', message: 'Player no longer in room' };
      }

      const lobbyTimer = runtime.lobbyDisconnectTimers.get(playerId);
      if (lobbyTimer) {
        clearTimeout(lobbyTimer);
        runtime.lobbyDisconnectTimers.delete(playerId);
      }

      const takeoverTimer = runtime.botTakeoverTimers.get(playerId);
      if (takeoverTimer) {
        clearTimeout(takeoverTimer);
        runtime.botTakeoverTimers.delete(playerId);
      }
      runtime.botTakeoverActive.delete(playerId);

      const wasConnected = player.connected;
      player.connected = true;
      player.disconnectedAt = null;
      room.updatedAt = Date.now();
      runtime.dirty = true;

      const publicRoom = this.publicView(runtime, playerId);
      if (!wasConnected) {
        this.callbacks.onPlayerPresence(room.code, playerId, true);
      }

      return {
        ok: true,
        data: {
          playerId,
          room: publicRoom,
        },
      };
    });
  }

  spectateRoom(code: string, socketId?: string): AckResponse<{ room: PublicRoomView }> {
    const runtime = this.runtimes.get(this.normalizeCode(code));
    if (!runtime) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }
    if (!runtime.room.settings.spectatorsAllowed) {
      return {
        ok: false,
        code: 'SPECTATORS_DISABLED',
        message: 'Spectators are disabled in this room',
      };
    }
    if (socketId) {
      runtime.spectators.add(socketId);
    }
    return {
      ok: true,
      data: { room: this.publicView(runtime) },
    };
  }

  removeSpectator(code: string, socketId: string): void {
    const runtime = this.runtimes.get(this.normalizeCode(code));
    if (!runtime) return;
    runtime.spectators.delete(socketId);
  }

  async handleDisconnect(code: string, playerId: PlayerId): Promise<void> {
    if (this.closed) return;
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) return;

    await this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      const player = room.players.find((p) => p.id === playerId);
      if (!player || player.isBot) return;

      player.connected = false;
      player.disconnectedAt = Date.now();
      room.updatedAt = Date.now();
      runtime.dirty = true;

      this.callbacks.onPlayerPresence(room.code, playerId, false);

      if (room.status === 'LOBBY') {
        const existing = runtime.lobbyDisconnectTimers.get(playerId);
        if (existing) clearTimeout(existing);

        const timer = setTimeout(() => {
          runtime.lobbyDisconnectTimers.delete(playerId);
          void this.removeDisconnectedLobbyPlayer(room.code, playerId);
        }, this.config.lobbyDisconnectGraceMs);
        timer.unref();
        runtime.lobbyDisconnectTimers.set(playerId, timer);
      } else if (room.status === 'IN_PROGRESS') {
        if (player.isHost) {
          this.migrateHostIfNeeded(room);
        }

        if (room.settings.botTakeoverOnDisconnect && !player.bankrupt) {
          const existing = runtime.botTakeoverTimers.get(playerId);
          if (existing) clearTimeout(existing);

          const timer = setTimeout(() => {
            runtime.botTakeoverTimers.delete(playerId);
            void this.activateBotTakeover(room.code, playerId);
          }, this.config.botTakeoverDelayMs);
          timer.unref();
          runtime.botTakeoverTimers.set(playerId, timer);
        }
      }
    });
  }

  private async removeDisconnectedLobbyPlayer(code: RoomCode, playerId: PlayerId): Promise<void> {
    if (this.closed || !this.runtimes.has(code)) return;
    await this.enqueue(code, (runtime) => {
      if (this.closed) return;
      const { room } = runtime;
      if (room.status !== 'LOBBY') return;

      const player = room.players.find((p) => p.id === playerId);
      if (!player || player.connected) return;

      room.players = room.players.filter((p) => p.id !== playerId);
      delete room.playerSecrets[playerId];

      if (player.isHost) {
        this.migrateHostIfNeeded(room);
      }

      if (room.players.filter((p) => !p.isBot).length === 0) {
        this.clearAllTimers(runtime);
        this.runtimes.delete(code);
        this.store.deleteRoom(code);
        return;
      }

      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);
      this.callbacks.onRoomSnapshot(room.code, sanitizeRoomForClient(room));
    });
  }

  private async activateBotTakeover(code: RoomCode, playerId: PlayerId): Promise<void> {
    if (!this.runtimes.has(code)) return;
    await this.enqueue(code, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'IN_PROGRESS') return;
      const player = room.players.find((p) => p.id === playerId);
      if (!player || player.connected || player.bankrupt) return;

      runtime.botTakeoverActive.add(playerId);
      this.scheduleBotIfNeeded(runtime);
    });
  }

  private migrateHostIfNeeded(room: RoomState): void {
    const hasConnectedHost = room.players.some((p) => p.isHost && p.connected);
    if (hasConnectedHost) return;

    const candidate =
      room.players
        .filter((p) => !p.isBot && p.connected)
        .sort((a, b) => a.seatIndex - b.seatIndex)[0] ??
      room.players
        .filter((p) => !p.isBot)
        .sort((a, b) => a.seatIndex - b.seatIndex)[0];

    if (!candidate) return;
    for (const p of room.players) {
      p.isHost = p.id === candidate.id;
    }
    candidate.ready = true;
  }

  // ---------------------------------------------------------------------------
  // Lobby Intents
  // ---------------------------------------------------------------------------

  async updateSettings(
    code: string,
    playerId: PlayerId,
    partial: Partial<RoomSettings>,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Cannot edit settings after start' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can update settings' };
      }

      const nextSettings: RoomSettings = { ...room.settings, ...partial };
      if (nextSettings.mode === 'CLASSIC' && nextSettings.maxPlayers > 12) {
        if (partial.mode === 'CLASSIC' && partial.maxPlayers === undefined) {
          nextSettings.maxPlayers = 12;
        } else {
          return {
            ok: false,
            code: 'RULE_VIOLATION',
            message: 'Classic mode supports at most 12 players',
          };
        }
      }
      if (nextSettings.mode === 'MEGA' && nextSettings.maxPlayers > 16) {
        return {
          ok: false,
          code: 'RULE_VIOLATION',
          message: 'Mega mode supports at most 16 players',
        };
      }
      if (nextSettings.mode === 'MEGA') {
        const variantChanged = partial.megaVariant !== undefined && partial.megaVariant !== room.settings.megaVariant;
        const modeChanged = partial.mode === 'MEGA' && room.settings.mode !== 'MEGA';
        if ((modeChanged || variantChanged) && partial.startingCash === undefined) {
          if (
            nextSettings.megaVariant === 'ULTIMATE_120' &&
            (room.settings.startingCash === 1500 || room.settings.startingCash === 10_000)
          ) {
            nextSettings.startingCash = 2_500;
          } else if (
            nextSettings.megaVariant === 'POLYGON_81' &&
            (room.settings.startingCash === 1500 || room.settings.startingCash === 2_500)
          ) {
            nextSettings.startingCash = 10_000;
          }
        }
        if (
          (modeChanged || variantChanged) &&
          nextSettings.megaVariant === 'ULTIMATE_120' &&
          partial.freeParkingPot === undefined
        ) {
          nextSettings.freeParkingPot = true;
        }
      }
      if (
        nextSettings.mode === 'CLASSIC' &&
        partial.mode === 'CLASSIC' &&
        partial.startingCash === undefined &&
        (room.settings.startingCash === 10_000 || room.settings.startingCash === 2_500)
      ) {
        nextSettings.startingCash = 1500;
      }
      if (nextSettings.maxPlayers < room.players.length) {
        return {
          ok: false,
          code: 'RULE_VIOLATION',
          message: `maxPlayers (${nextSettings.maxPlayers}) cannot be less than current players (${room.players.length})`,
        };
      }

      room.settings = nextSettings;
      for (const p of room.players) {
        p.cash = nextSettings.startingCash;
        p.timeBankRemainingMs = nextSettings.timeBankSeconds * 1000;
      }
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);
      this.emitSnapshot(runtime);

      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async assignTeam(
    code: string,
    callerId: PlayerId,
    targetPlayerId: PlayerId,
    teamId: string | null,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Can only assign teams in lobby' };
      }
      if (room.settings.mode !== 'MEGA') {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Teams are only supported in Mega Mode' };
      }

      const actor = room.players.find((p) => p.id === callerId);
      if (!actor) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Player not in room' };
      }
      if (!actor.isHost && callerId !== targetPlayerId) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can assign other players to teams' };
      }

      const target = room.players.find((p) => p.id === targetPlayerId);
      if (!target) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Target player not found' };
      }

      runtime.playerTeams[targetPlayerId] = teamId;
      runtime.teamsEnabled = Object.values(runtime.playerTeams).some((t) => t !== null);
      (target as Partial<MegaPlayerState>).teamId = teamId;

      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);
      this.emitSnapshot(runtime);

      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async selectToken(
    code: string,
    playerId: PlayerId,
    token: TokenId,
    colorHex?: string,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Cannot change token after start' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Player not in room' };
      }
      if (room.players.some((p) => p.id !== playerId && p.token === token)) {
        return { ok: false, code: 'TOKEN_TAKEN', message: 'Token already taken' };
      }
      if (
        colorHex &&
        room.players.some(
          (p) => p.id !== playerId && p.colorHex.toLowerCase() === colorHex.toLowerCase(),
        )
      ) {
        return { ok: false, code: 'COLOR_TAKEN', message: 'Color already chosen by another player' };
      }

      actor.token = token;
      if (colorHex) {
        actor.colorHex = colorHex;
      }
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      runtime.dirty = true;
      this.callbacks.onRoomSnapshot(room.code, sanitizeRoomForClient(room));

      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async selectColor(
    code: string,
    playerId: PlayerId,
    colorHex: string,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Cannot change color after start' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Player not in room' };
      }
      if (
        room.players.some(
          (p) => p.id !== playerId && p.colorHex.toLowerCase() === colorHex.toLowerCase(),
        )
      ) {
        return { ok: false, code: 'COLOR_TAKEN', message: 'Color already chosen by another player' };
      }

      actor.colorHex = colorHex;
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      runtime.dirty = true;
      this.callbacks.onRoomSnapshot(room.code, sanitizeRoomForClient(room));

      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async toggleReady(
    code: string,
    playerId: PlayerId,
    ready: boolean,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Game already started' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Player not in room' };
      }
      if (actor.isHost) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Host is always ready' };
      }

      actor.ready = ready;
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      runtime.dirty = true;
      this.callbacks.onRoomSnapshot(room.code, sanitizeRoomForClient(room));

      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async addBot(
    code: string,
    playerId: PlayerId,
    difficulty: 'EASY' | 'BALANCED',
    name?: string,
  ): Promise<AckResponse<{ stateVersion: number; botId: PlayerId }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Cannot add bots after start' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can add bots' };
      }
      if (room.players.length >= room.settings.maxPlayers) {
        return { ok: false, code: 'ROOM_FULL', message: 'Room is full' };
      }

      const takenTokens = new Set(room.players.map((p) => p.token));
      const freeToken = TOKEN_IDS.find((t) => !takenTokens.has(t));
      if (!freeToken) {
        return { ok: false, code: 'ROOM_FULL', message: 'No available tokens' };
      }

      const botId = randomUUID();
      const seatIndex = this.pickNextSeatIndex(room.players);
      const botNumber = room.players.filter((p) => p.isBot).length + 1;

      const bot: Player = {
        id: botId,
        seatIndex,
        name: name?.trim() || `Bot ${botNumber} (${difficulty === 'EASY' ? 'Easy' : 'Balanced'})`,
        token: freeToken,
        colorHex: this.pickColorHex(seatIndex, room.players),
        isBot: true,
        botDifficulty: difficulty,
        isHost: false,
        connected: true,
        disconnectedAt: null,
        ready: true,
        cash: room.settings.startingCash,
        position: 0,
        inJail: false,
        jailTurns: 0,
        getOutOfJailChance: false,
        getOutOfJailChest: false,
        bankrupt: false,
        timeBankRemainingMs: room.settings.timeBankSeconds * 1000,
        consecutiveTimeouts: 0,
      };

      room.players.push(bot);
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);
      this.callbacks.onRoomSnapshot(room.code, sanitizeRoomForClient(room));

      return { ok: true, data: { stateVersion: room.stateVersion, botId } };
    });
  }

  async removePlayer(
    code: string,
    playerId: PlayerId,
    targetPlayerId: PlayerId,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Cannot remove players after start' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can remove players' };
      }
      if (targetPlayerId === playerId) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Host cannot remove themselves' };
      }

      const exists = room.players.some((p) => p.id === targetPlayerId);
      if (!exists) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Target player not found' };
      }

      const timer = runtime.lobbyDisconnectTimers.get(targetPlayerId);
      if (timer) {
        clearTimeout(timer);
        runtime.lobbyDisconnectTimers.delete(targetPlayerId);
      }

      room.players = room.players.filter((p) => p.id !== targetPlayerId);
      delete room.playerSecrets[targetPlayerId];
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);
      this.callbacks.onRoomSnapshot(room.code, sanitizeRoomForClient(room));

      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  // ---------------------------------------------------------------------------
  // Friend-Play Room Controls (Lock, Seats, Host, Code Regen, Leave, Rematch, Pause, Kick)
  // ---------------------------------------------------------------------------

  async toggleLock(
    code: string,
    playerId: PlayerId,
    locked: boolean,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can lock or unlock the room' };
      }

      room.locked = locked;
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);
      this.callbacks.onRoomSnapshot(room.code, this.publicView(runtime));
      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async randomizeSeats(
    code: string,
    playerId: PlayerId,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Cannot randomize seats after start' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can randomize seats' };
      }

      const shuffled = this.rng.shuffle([...room.players]);
      shuffled.forEach((p, idx) => {
        p.seatIndex = idx;
      });
      room.players = shuffled;
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);
      this.callbacks.onRoomSnapshot(room.code, this.publicView(runtime));
      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async transferHost(
    code: string,
    playerId: PlayerId,
    targetPlayerId: PlayerId,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can transfer host' };
      }
      const target = room.players.find((p) => p.id === targetPlayerId);
      if (!target || target.isBot) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Target must be a human player' };
      }

      for (const p of room.players) {
        p.isHost = p.id === target.id;
      }
      target.ready = true;
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);
      this.callbacks.onRoomSnapshot(room.code, this.publicView(runtime));
      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async regenerateCode(
    code: string,
    playerId: PlayerId,
  ): Promise<AckResponse<{ newCode: RoomCode; stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Can only regenerate code in lobby' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can regenerate room code' };
      }

      const oldCode = room.code;
      const newCode = this.generateRoomCode();
      room.code = newCode;
      room.stateVersion += 1;
      room.updatedAt = Date.now();

      this.runtimes.delete(oldCode);
      this.runtimes.set(newCode, runtime);
      this.store.deleteRoom(oldCode);
      this.persistNow(runtime);

      const view = this.publicView(runtime);
      this.callbacks.onRoomCodeChanged?.(oldCode, newCode, view);
      this.callbacks.onRoomSnapshot(newCode, view);
      return { ok: true, data: { newCode, stateVersion: room.stateVersion } };
    });
  }

  async leaveRoom(code: string, playerId: PlayerId): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      const player = room.players.find((p) => p.id === playerId);
      if (!player) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Player not in room' };
      }

      const lobbyTimer = runtime.lobbyDisconnectTimers.get(playerId);
      if (lobbyTimer) {
        clearTimeout(lobbyTimer);
        runtime.lobbyDisconnectTimers.delete(playerId);
      }

      if (room.status === 'LOBBY') {
        room.players = room.players.filter((p) => p.id !== playerId);
        delete room.playerSecrets[playerId];
        if (player.isHost) {
          this.migrateHostIfNeeded(room);
        }
        if (room.players.filter((p) => !p.isBot).length === 0) {
          this.clearAllTimers(runtime);
          this.runtimes.delete(normalized);
          this.store.deleteRoom(normalized);
          return { ok: true, data: { stateVersion: room.stateVersion } };
        }
        room.stateVersion += 1;
        room.updatedAt = Date.now();
        this.persistNow(runtime);
        this.callbacks.onRoomSnapshot(room.code, this.publicView(runtime));
        return { ok: true, data: { stateVersion: room.stateVersion } };
      }

      // In progress or finished: mark disconnected immediately & migrate host
      player.connected = false;
      player.disconnectedAt = Date.now();
      if (player.isHost) {
        this.migrateHostIfNeeded(room);
      }
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);
      this.callbacks.onPlayerPresence(room.code, playerId, false);
      this.callbacks.onRoomSnapshot(room.code, this.publicView(runtime));
      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async rematchRoom(code: string, playerId: PlayerId): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'FINISHED') {
        return { ok: false, code: 'INVALID_PHASE', message: 'Rematch is only available after game over' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can start a rematch' };
      }

      this.clearAllTimers(runtime);
      runtime.actionCache.clear();
      runtime.botTakeoverActive.clear();
      runtime.usingTimeBank = false;
      runtime.timeBankStartedAt = null;
      runtime.timedPlayerId = null;

      room.status = 'LOBBY';
      room.game = null;
      room.players = room.players.map((p) => {
        const base: Player = {
          id: p.id,
          seatIndex: p.seatIndex,
          name: p.name,
          token: p.token,
          colorHex: p.colorHex,
          isBot: p.isBot,
          ...(p.botDifficulty ? { botDifficulty: p.botDifficulty } : {}),
          isHost: p.isHost,
          connected: p.connected,
          disconnectedAt: p.disconnectedAt,
          ready: p.isHost || p.isBot,
          cash: room.settings.startingCash,
          position: 0,
          inJail: false,
          jailTurns: 0,
          getOutOfJailChance: false,
          getOutOfJailChest: false,
          bankrupt: false,
          timeBankRemainingMs: room.settings.timeBankSeconds * 1000,
          consecutiveTimeouts: 0,
        };
        const teamId = runtime.playerTeams[p.id];
        if (teamId !== undefined) {
          (base as Partial<MegaPlayerState>).teamId = teamId;
        }
        return base;
      });
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      this.persistNow(runtime);
      this.callbacks.onRoomSnapshot(room.code, this.publicView(runtime));
      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async pauseGame(code: string, playerId: PlayerId): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'IN_PROGRESS' || !room.game) {
        return { ok: false, code: 'INVALID_PHASE', message: 'Game is not in progress' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can pause the game' };
      }
      if (room.game.paused) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Game is already paused' };
      }

      const now = Date.now();
      room.game.paused = true;
      room.game.pausedAt = now;
      room.game.pausedBy = playerId;
      this.clearTurnAndAuctionTimers(runtime);

      room.stateVersion += 1;
      room.updatedAt = now;
      this.persistNow(runtime);
      this.callbacks.onStateSync(room.code, room);
      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async resumeGame(code: string, playerId: PlayerId): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'IN_PROGRESS' || !room.game) {
        return { ok: false, code: 'INVALID_PHASE', message: 'Game is not in progress' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can resume the game' };
      }
      if (!room.game.paused) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Game is not paused' };
      }

      const now = Date.now();
      const pausedDuration = room.game.pausedAt ? Math.max(0, now - room.game.pausedAt) : 0;
      if (room.game.turnDeadlineAt !== null) {
        room.game.turnDeadlineAt += pausedDuration;
      }
      if (room.game.auction) {
        room.game.auction.endsAt += pausedDuration;
      }
      if (runtime.usingTimeBank && runtime.timeBankStartedAt !== null) {
        runtime.timeBankStartedAt += pausedDuration;
      }

      room.game.paused = false;
      room.game.pausedAt = null;
      room.game.pausedBy = null;
      room.stateVersion += 1;
      room.updatedAt = now;
      this.persistNow(runtime);
      this.callbacks.onStateSync(room.code, room);
      this.scheduleTimersForCurrentPhase(runtime);
      this.scheduleBotIfNeeded(runtime);
      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  async kickInGamePlayer(
    code: string,
    playerId: PlayerId,
    targetPlayerId: PlayerId,
    mode: 'BANKRUPT' | 'CONVERT_TO_BOT',
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'IN_PROGRESS' || !room.game) {
        return { ok: false, code: 'INVALID_PHASE', message: 'Game is not in progress' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can kick or convert AFK players' };
      }
      if (playerId === targetPlayerId) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Cannot kick yourself' };
      }
      const target = room.players.find((p) => p.id === targetPlayerId);
      if (!target || target.bankrupt) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Target player is not active' };
      }
      if (target.connected && target.consecutiveTimeouts < 2) {
        return {
          ok: false,
          code: 'RULE_VIOLATION',
          message: 'Player must be disconnected or AFK (2+ timeouts) to be kicked',
        };
      }

      if (mode === 'CONVERT_TO_BOT') {
        target.isBot = true;
        target.botDifficulty = target.botDifficulty ?? 'BALANCED';
        target.connected = true;
        target.disconnectedAt = null;
        runtime.botTakeoverActive.delete(targetPlayerId);
        const timer = runtime.botTakeoverTimers.get(targetPlayerId);
        if (timer) {
          clearTimeout(timer);
          runtime.botTakeoverTimers.delete(targetPlayerId);
        }
        room.stateVersion += 1;
        room.updatedAt = Date.now();
        this.persistNow(runtime);
        this.callbacks.onRoomSnapshot(room.code, this.publicView(runtime));
        this.scheduleBotIfNeeded(runtime);
        return { ok: true, data: { stateVersion: room.stateVersion } };
      }

      // Force bankruptcy to BANK via engine
      if (room.game.phase !== 'DEBT_RESOLUTION' || room.game.debt?.debtorId !== targetPlayerId) {
        room.game.debt = {
          debtorId: targetPlayerId,
          creditorId: 'BANK',
          amountOwed: Math.max(1, target.cash + 1),
          reason: 'Removed from game for inactivity',
          resumePhase: room.game.phase,
        };
        room.game.phase = 'DEBT_RESOLUTION';
      }
      return this.applyActionInternal(
        runtime,
        targetPlayerId,
        { type: 'debt:declare_bankruptcy' },
        true,
      );
    });
  }

  async startGame(
    code: string,
    playerId: PlayerId,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'LOBBY') {
        return { ok: false, code: 'GAME_ALREADY_STARTED', message: 'Game already started' };
      }
      const actor = room.players.find((p) => p.id === playerId);
      if (!actor?.isHost) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Only host can start the game' };
      }
      if (room.players.length < 2) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Need at least 2 players to start' };
      }

      for (const t of runtime.lobbyDisconnectTimers.values()) {
        clearTimeout(t);
      }
      runtime.lobbyDisconnectTimers.clear();

      const now = Date.now();
      if (room.settings.mode === 'MEGA') {
        if (room.settings.megaVariant === 'ULTIMATE_120') {
          const { game, players } = createInitialUltimateGameState(
            room.players,
            room.settings,
            this.rng,
            {
              teamsEnabled: runtime.teamsEnabled,
              playerTeams: runtime.playerTeams,
              winCondition: runtime.megaWinCondition,
            },
            now,
          );
          room.status = 'IN_PROGRESS';
          room.game = game as unknown as GameState;
          room.players = players;
        } else {
          const { game, players } = createInitialMegaGameState(
            room.players,
            room.settings,
            this.rng,
            {
              teamsEnabled: runtime.teamsEnabled,
              playerTeams: runtime.playerTeams,
              winCondition: runtime.megaWinCondition,
            },
            now,
          );
          room.status = 'IN_PROGRESS';
          room.game = game as unknown as GameState;
          room.players = players;
        }
      } else {
        const { game, players } = createInitialGameState(room.players, room.settings, this.rng, now);
        room.status = 'IN_PROGRESS';
        room.game = game;
        room.players = players;
      }
      room.stateVersion += 1;
      room.updatedAt = now;
      this.persistNow(runtime);

      this.emitSnapshot(runtime);
      this.scheduleTimersForCurrentPhase(runtime);
      this.scheduleBotIfNeeded(runtime);

      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  // ---------------------------------------------------------------------------
  // Gameplay Intents
  // ---------------------------------------------------------------------------

  async executeAction(
    code: string,
    playerId: PlayerId,
    envelope: ActionEnvelope<unknown>,
    action: GameAction | MegaAction | UltimateAction,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const cached = runtime.actionCache.get(envelope.actionId);
      if (cached) {
        return cached;
      }

      const result = this.applyActionInternal(runtime, playerId, action, false);
      if (result.ok) {
        const actor = runtime.room.players.find((p) => p.id === playerId);
        if (actor) {
          actor.consecutiveTimeouts = 0;
        }
        this.cacheActionResult(runtime, envelope.actionId, result);
      }
      return result;
    });
  }

  async giftTime(
    code: string,
    callerId: PlayerId,
    targetPlayerId: PlayerId,
  ): Promise<AckResponse<{ stateVersion: number }>> {
    const normalized = this.normalizeCode(code);
    if (!this.runtimes.has(normalized)) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' };
    }

    return this.enqueue(normalized, (runtime) => {
      const { room } = runtime;
      if (room.status !== 'IN_PROGRESS' || !room.game) {
        return { ok: false, code: 'INVALID_PHASE', message: 'Game is not in progress' };
      }

      const caller = room.players.find((p) => p.id === callerId);
      if (!caller || caller.bankrupt || !caller.connected) {
        return { ok: false, code: 'UNAUTHORIZED', message: 'Caller cannot gift time' };
      }
      if (callerId === targetPlayerId) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Cannot gift time to yourself' };
      }
      const giftedBy = (room.game.giftedTimeThisTurnBy ??= []);
      if (giftedBy.includes(callerId)) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Already gifted time this turn' };
      }

      const expectedTargetId =
        room.game.phase === 'DEBT_RESOLUTION' && room.game.debt
          ? room.game.debt.debtorId
          : room.game.currentPlayerId;
      if (targetPlayerId !== expectedTargetId) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Target is not the active timed player' };
      }
      if (room.game.turnDeadlineAt == null) {
        return { ok: false, code: 'RULE_VIOLATION', message: 'Turn timer is disabled' };
      }

      room.game.turnDeadlineAt += GIFT_TIME_MS;
      giftedBy.push(callerId);
      room.stateVersion += 1;
      room.updatedAt = Date.now();
      runtime.dirty = true;

      this.scheduleTimersForCurrentPhase(runtime);
      this.callbacks.onStateSync(room.code, room);

      return { ok: true, data: { stateVersion: room.stateVersion } };
    });
  }

  private cacheActionResult(
    runtime: RoomRuntime,
    actionId: string,
    result: AckResponse<{ stateVersion: number }>,
  ): void {
    runtime.actionCache.set(actionId, result);
    if (runtime.actionCache.size > MAX_ACTION_CACHE) {
      const oldestKey = runtime.actionCache.keys().next().value;
      if (oldestKey !== undefined) {
        runtime.actionCache.delete(oldestKey);
      }
    }
  }

  private applyActionInternal(
    runtime: RoomRuntime,
    playerId: PlayerId,
    action: GameAction | MegaAction | UltimateAction,
    isTimeout: boolean,
  ): AckResponse<{ stateVersion: number }> {
    const { room } = runtime;
    if (room.status !== 'IN_PROGRESS' || !room.game) {
      return { ok: false, code: 'INVALID_PHASE', message: 'Game is not in progress' };
    }
    if (room.game.paused) {
      return { ok: false, code: 'INVALID_PHASE', message: 'Game is currently paused' };
    }

    const now = Date.now();
    const prevPlayerId = room.game.currentPlayerId;
    const prevPhase = room.game.phase;

    const isUltimate = room.settings.mode === 'MEGA' && isUltimateGame(room.game);
    const isMega = room.settings.mode === 'MEGA' && isMegaGame(room.game);
    let updatedGame: GameState;
    let updatedPlayers: Player[];
    let events: Array<EngineEvent | MegaEngineEvent | UltimateEngineEvent>;

    if (isUltimate) {
      const ultRes = applyUltimateAction(
        {
          game: room.game as unknown as UltimateGameState,
          players: room.players as UltimatePlayerState[],
        },
        playerId,
        action as UltimateAction,
        this.rng,
        room.settings,
        now,
      );
      if (!ultRes.ok) {
        return { ok: false, code: ultRes.code, message: ultRes.message };
      }
      updatedGame = ultRes.game as unknown as GameState;
      updatedPlayers = ultRes.players;
      events = ultRes.events;
    } else if (isMega) {
      const megaRes = applyMegaAction(
        {
          game: room.game as unknown as MegaGameState,
          players: room.players as MegaPlayerState[],
        },
        playerId,
        action as MegaAction,
        this.rng,
        room.settings,
        now,
      );
      if (!megaRes.ok) {
        return { ok: false, code: megaRes.code, message: megaRes.message };
      }
      updatedGame = megaRes.game as unknown as GameState;
      updatedPlayers = megaRes.players;
      events = megaRes.events;
    } else {
      const engineResult = applyGameAction(
        { game: room.game, players: room.players },
        playerId,
        action as GameAction,
        this.rng,
        room.settings,
        now,
      );
      if (!engineResult.ok) {
        return { ok: false, code: engineResult.code, message: engineResult.message };
      }
      updatedGame = engineResult.game;
      updatedPlayers = engineResult.players;
      events = engineResult.events;
    }

    room.game = updatedGame;
    room.players = updatedPlayers;
    room.stateVersion += 1;
    room.updatedAt = now;

    // Time bank accounting
    if (
      runtime.usingTimeBank &&
      runtime.timeBankStartedAt !== null &&
      runtime.timedPlayerId &&
      (room.game.phase !== prevPhase || room.game.currentPlayerId !== prevPlayerId)
    ) {
      const timedPlayer = room.players.find((p) => p.id === runtime.timedPlayerId);
      if (timedPlayer) {
        const elapsed = Math.max(0, now - runtime.timeBankStartedAt);
        timedPlayer.timeBankRemainingMs = Math.max(0, timedPlayer.timeBankRemainingMs - elapsed);
      }
      runtime.usingTimeBank = false;
      runtime.timeBankStartedAt = null;
      runtime.timedPlayerId = null;
    }

    const turnEnded = events.some((e) => e.type === 'TURN_ENDED');
    if (turnEnded && !isTimeout && !runtime.usingTimeBank) {
      const prevPlayer = room.players.find((p) => p.id === prevPlayerId);
      if (prevPlayer && !prevPlayer.bankrupt) {
        const maxBankMs = room.settings.timeBankSeconds * 1000;
        prevPlayer.timeBankRemainingMs = Math.min(
          maxBankMs,
          prevPlayer.timeBankRemainingMs + TIME_BANK_REWARD_MS,
        );
      }
    }

    const shouldPersistImmediately = events.some(
      (e) =>
        e.type === 'TURN_ENDED' ||
        e.type === 'TRADE_RESPONDED' ||
        e.type === 'PLAYER_BANKRUPT' ||
        e.type === 'AUCTION_ENDED' ||
        e.type === 'PROPERTY_BOUGHT' ||
        e.type === 'GAME_OVER',
    );

    if (room.game.phase === 'GAME_OVER' && room.game.winnerId) {
      room.status = 'FINISHED';
      this.clearAllTimers(runtime);
      this.persistNow(runtime);

      this.callbacks.onEngineEvents(room.code, room, events);
      this.callbacks.onStateSync(room.code, room);

      const standings = room.players.map((p) => ({
        playerId: p.id,
        netWorth: isUltimateGame(room.game)
          ? computeUltimatePlayerNetWorth(room.game, p as UltimatePlayerState)
          : isPolygonMegaGame(room.game)
            ? computeMegaPlayerNetWorth(room.game as MegaGameState, p as MegaPlayerState)
            : computePlayerNetWorth(room.game!, p),
        bankrupt: p.bankrupt,
      }));
      const winningTeamId = isMegaGame(room.game) ? room.game.winningTeamId : null;
      this.callbacks.onGameOver(room.code, room.game.winnerId, standings, winningTeamId);
      return { ok: true, data: { stateVersion: room.stateVersion } };
    }

    if (shouldPersistImmediately) {
      this.persistNow(runtime);
    } else {
      runtime.dirty = true;
    }

    this.callbacks.onEngineEvents(room.code, room, events);
    this.callbacks.onStateSync(room.code, room);

    this.scheduleTimersForCurrentPhase(runtime);
    this.scheduleBotIfNeeded(runtime);

    return { ok: true, data: { stateVersion: room.stateVersion } };
  }

  // ---------------------------------------------------------------------------
  // Timers: Turn Timer, Time Bank, Debt Grace, Auction Countdown
  // ---------------------------------------------------------------------------

  private clearTurnAndAuctionTimers(runtime: RoomRuntime): void {
    if (runtime.turnTimer) {
      clearTimeout(runtime.turnTimer);
      runtime.turnTimer = null;
    }
    if (runtime.auctionTimer) {
      clearTimeout(runtime.auctionTimer);
      runtime.auctionTimer = null;
    }
    if (runtime.debtGraceTimer) {
      clearTimeout(runtime.debtGraceTimer);
      runtime.debtGraceTimer = null;
    }
    if (runtime.botActionTimer) {
      clearTimeout(runtime.botActionTimer);
      runtime.botActionTimer = null;
    }
  }

  private clearAllTimers(runtime: RoomRuntime): void {
    this.clearTurnAndAuctionTimers(runtime);
    for (const t of runtime.lobbyDisconnectTimers.values()) clearTimeout(t);
    runtime.lobbyDisconnectTimers.clear();
    for (const t of runtime.botTakeoverTimers.values()) clearTimeout(t);
    runtime.botTakeoverTimers.clear();
  }

  private scheduleTimersForCurrentPhase(runtime: RoomRuntime): void {
    this.clearTurnAndAuctionTimers(runtime);

    const { room } = runtime;
    const game = room.game;
    if (!game || room.status !== 'IN_PROGRESS' || game.phase === 'GAME_OVER' || game.paused) return;

    const now = Date.now();

    if (game.phase === 'AUCTION' && game.auction) {
      const delayMs = Math.max(0, game.auction.endsAt - now);
      runtime.auctionTimer = setTimeout(() => {
        runtime.auctionTimer = null;
        void this.handleAuctionTimeout(room.code);
      }, delayMs);
      runtime.auctionTimer.unref();
      return;
    }

    if (room.settings.turnTimerSeconds <= 0) {
      game.turnDeadlineAt = null;
      return;
    }

    const timedPlayerId =
      game.phase === 'DEBT_RESOLUTION' && game.debt ? game.debt.debtorId : game.currentPlayerId;

    if (game.turnDeadlineAt == null) {
      game.turnDeadlineAt = now + room.settings.turnTimerSeconds * 1000;
    }

    const delayMs = Math.max(0, game.turnDeadlineAt - now);
    runtime.timedPlayerId = timedPlayerId;

    runtime.turnTimer = setTimeout(() => {
      runtime.turnTimer = null;
      void this.handleTurnDeadlineExpired(room.code, timedPlayerId);
    }, delayMs);
    runtime.turnTimer.unref();
  }

  private async handleAuctionTimeout(code: RoomCode): Promise<void> {
    if (!this.runtimes.has(code)) return;
    await this.enqueue(code, (runtime) => {
      const game = runtime.room.game;
      if (!game || game.phase !== 'AUCTION' || game.paused) return;
      this.applyActionInternal(runtime, game.currentPlayerId, { type: 'auction:timeout' }, true);
    });
  }

  private async handleTurnDeadlineExpired(code: RoomCode, timedPlayerId: PlayerId): Promise<void> {
    if (!this.runtimes.has(code)) return;
    await this.enqueue(code, (runtime) => {
      const { room } = runtime;
      const game = room.game;
      if (!game || room.status !== 'IN_PROGRESS' || game.phase === 'GAME_OVER' || game.paused) return;

      const player = room.players.find((p) => p.id === timedPlayerId);
      if (!player || player.bankrupt) return;

      const now = Date.now();

      // If not yet using time bank and player has time bank remaining, switch into time bank
      if (!runtime.usingTimeBank && player.timeBankRemainingMs > 0) {
        runtime.usingTimeBank = true;
        runtime.timeBankStartedAt = now;
        runtime.timedPlayerId = timedPlayerId;
        game.turnDeadlineAt = now + player.timeBankRemainingMs;
        room.stateVersion += 1;
        room.updatedAt = now;
        this.callbacks.onStateSync(room.code, room);

        runtime.turnTimer = setTimeout(() => {
          runtime.turnTimer = null;
          void this.handleTurnDeadlineExpired(room.code, timedPlayerId);
        }, player.timeBankRemainingMs);
        runtime.turnTimer.unref();
        return;
      }

      // Base timer + Time bank exhausted
      if (runtime.usingTimeBank) {
        player.timeBankRemainingMs = 0;
        runtime.usingTimeBank = false;
        runtime.timeBankStartedAt = null;
      }

      player.consecutiveTimeouts += 1;

      if (game.phase === 'DEBT_RESOLUTION') {
        game.turnDeadlineAt = now + this.config.debtGraceMs;
        room.stateVersion += 1;
        this.callbacks.onStateSync(room.code, room);

        runtime.debtGraceTimer = setTimeout(() => {
          runtime.debtGraceTimer = null;
          void this.handleDebtGraceExpired(room.code, timedPlayerId);
        }, this.config.debtGraceMs);
        runtime.debtGraceTimer.unref();
        return;
      }

      const fallback = this.getTimeoutFallbackAction(game.phase, player.position, game);
      if (fallback) {
        this.applyActionInternal(runtime, timedPlayerId, fallback, true);
      }
    });
  }

  private async handleDebtGraceExpired(code: RoomCode, debtorId: PlayerId): Promise<void> {
    if (!this.runtimes.has(code)) return;
    await this.enqueue(code, (runtime) => {
      const game = runtime.room.game;
      if (!game || game.phase !== 'DEBT_RESOLUTION' || game.debt?.debtorId !== debtorId) return;
      this.applyActionInternal(runtime, debtorId, { type: 'debt:declare_bankruptcy' }, true);
    });
  }

  private getTimeoutFallbackAction(
    phase: string,
    playerPosition = 0,
    game?: GameState | MegaGameState | UltimateGameState,
  ): GameAction | MegaAction | UltimateAction | null {
    switch (phase) {
      case 'PRE_ROLL':
      case 'AWAITING_UTILITY_ROLL':
        return { type: 'game:roll_dice' };
      case 'AWAITING_INCOME_TAX_CHOICE':
        return { type: 'game:choose_income_tax', choice: 'FLAT_200' };
      case 'AWAITING_BUY_DECISION':
        return { type: 'game:decline_property' };
      case 'AWAITING_RING_BRIDGE_CHOICE':
        return { type: 'mega:choose_ring_bridge', cross: false };
      case 'AWAITING_TRACK_SWITCH':
        return { type: 'ultimate:choose_track_switch', targetTrack: null };
      case 'AWAITING_BIRTHDAY_GIFT_CHOICE':
        return { type: 'ultimate:choose_birthday_gift', choice: 'CASH' };
      case 'AWAITING_AUCTION_PICK': {
        const unowned =
          game && isUltimateGame(game)
            ? ULTIMATE_PURCHASABLE_INDICES.find((idx) => !game.properties[idx]?.ownerId)
            : undefined;
        return { type: 'ultimate:pick_auction_space', spaceIndex: unowned ?? 59 };
      }
      case 'AWAITING_TRIPLES_TELEPORT':
        return { type: 'mega:teleport_triples', targetSpaceIndex: playerPosition };
      case 'TURN_END_READY':
        return { type: 'turn:end' };
      default:
        return null;
    }
  }

  // ---------------------------------------------------------------------------
  // Bot Hook Scheduling
  // ---------------------------------------------------------------------------

  private isBotControlled(runtime: RoomRuntime, playerId: PlayerId): boolean {
    const p = runtime.room.players.find((pl) => pl.id === playerId);
    if (!p || p.bankrupt) return false;
    return p.isBot || runtime.botTakeoverActive.has(playerId);
  }

  private scheduleBotIfNeeded(runtime: RoomRuntime): void {
    if (!this.botHandler) return;
    const { room } = runtime;
    const game = room.game;
    if (!game || room.status !== 'IN_PROGRESS' || game.phase === 'GAME_OVER' || game.paused) return;

    let botToAct: PlayerId | null = null;
    if (game.phase !== 'AUCTION') {
      const pendingTrade = game.activeTrades.find(
        (t) => t.status === 'PENDING' && this.isBotControlled(runtime, t.toPlayerId),
      );
      if (pendingTrade) {
        botToAct = pendingTrade.toPlayerId;
      }
    }

    if (!botToAct) {
      if (game.phase === 'AUCTION' && game.auction) {
        botToAct =
          game.auction.activeBidderIds.find(
            (id) => id !== game.auction?.highestBidderId && this.isBotControlled(runtime, id),
          ) ?? null;
      } else if (game.phase === 'DEBT_RESOLUTION' && game.debt) {
        if (this.isBotControlled(runtime, game.debt.debtorId)) {
          botToAct = game.debt.debtorId;
        }
      } else if (this.isBotControlled(runtime, game.currentPlayerId)) {
        botToAct = game.currentPlayerId;
      }
    }

    if (!botToAct) return;

    const targetBotId = botToAct;
    const handler = this.botHandler;
    const delayMs = this.config.botActionDelayMs ?? randomInt(600, 1101);
    runtime.botActionTimer = setTimeout(() => {
      runtime.botActionTimer = null;
      handler(room, targetBotId);
    }, delayMs);
    runtime.botActionTimer.unref();
  }

  // Expose helper for public views in tests/callers
  toPublicRoomView(room: RoomState): PublicRoomView {
    return sanitizeRoomForClient(room);
  }

  toPublicGameView(room: RoomState) {
    return room.game ? sanitizeGameForClient(room.game) : null;
  }

  shutdown(): void {
    this.closed = true;
    clearInterval(this.persistInterval);
    clearInterval(this.cleanupInterval);
    for (const runtime of this.runtimes.values()) {
      this.clearAllTimers(runtime);
      if (runtime.dirty) {
        this.store.saveRoom(runtime.room);
        runtime.dirty = false;
      }
    }
    this.store.close();
  }
}
