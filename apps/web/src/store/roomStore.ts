import { create } from 'zustand';
import type {
  AuctionState,
  CardDefinition,
  MegaDieFace,
  PlayerId,
  PublicGameView,
  PublicPlayerView,
  PublicRoomView,
  RoomSettings,
  SpaceIndex,
  TokenId,
  TradeOffer,
} from '@monopoly/shared';
import {
  apiUrl,
  clearSeat,
  emitAction,
  emitWithAck,
  ensureConnected,
  getSocket,
  loadSeat,
  saveLastNickname,
  saveSeat,
} from '../services/socketClient';
import { sfx } from '../utils/sfx';

export interface ChatMessage {
  id: string;
  senderId: string | null;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface DiceRollEvent {
  id: string;
  playerId: string;
  d1: number;
  d2: number;
  megaDie?: MegaDieFace;
  isTriples?: boolean;
  fromPos: number;
  toPos: number;
  passedGo: boolean;
  reason: string;
}

export interface GameOverSummary {
  winnerId: string;
  standings: Array<{ playerId: string; netWorth: number; bankrupt: boolean }>;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'info' | 'error' | 'success';
}

export interface RoomReactionEvent {
  id: string;
  playerId: string | null;
  playerName: string;
  emoji: string;
  timestamp: number;
}

export type RoomEdgeState =
  | 'NONE'
  | 'LOCKED'
  | 'FULL'
  | 'SPECTATORS_DISABLED'
  | 'KICKED'
  | 'CLOSED'
  | 'OFFLINE'
  | 'NOT_FOUND';

export type InspectResult =
  | 'REJOINED'
  | 'NEEDS_JOIN'
  | 'SPECTATE_PROMPT'
  | 'LOCKED'
  | 'FULL'
  | 'SPECTATORS_DISABLED'
  | 'OFFLINE'
  | 'NOT_FOUND';

interface RoomStore {
  connected: boolean;
  joining: boolean;
  error: string | null;
  roomEdgeState: RoomEdgeState;
  roomClosedReason: string | null;
  room: PublicRoomView | null;
  youPlayerId: PlayerId | null;
  isSpectator: boolean;
  chatMessages: ChatMessage[];
  lastDiceEvent: DiceRollEvent | null;
  lastReaction: RoomReactionEvent | null;
  drawnCardModal: { playerId: string; card: CardDefinition } | null;
  gameOverSummary: GameOverSummary | null;
  toast: ToastItem | null;
  muted: boolean;

  selectedSpaceIndex: SpaceIndex | null;
  propertyDrawerOpen: boolean;
  tradeModalOpen: boolean;
  tradeTargetPlayerId: PlayerId | null;
  liveTradeAlert: TradeOffer | null;

  initListeners: () => void;
  showToast: (message: string, type?: ToastItem['type']) => void;
  clearToast: () => void;
  toggleMute: () => void;

  setSelectedSpace: (spaceIndex: SpaceIndex | null) => void;
  setPropertyDrawerOpen: (open: boolean) => void;
  openTradeModal: (targetPlayerId?: PlayerId | null) => void;
  closeTradeModal: () => void;
  dismissTradeAlert: () => void;
  dismissCardModal: () => void;

  rejoinOrInspect: (code: string) => Promise<InspectResult>;
  joinRoom: (
    code: string,
    name: string,
    token: TokenId,
    password?: string,
    colorHex?: string,
  ) => Promise<boolean>;
  spectateRoom: (code: string) => Promise<boolean>;
  leaveRoom: () => Promise<void>;
  leaveLocalRoom: () => void;

  sendLobbyIntent: (event: string, payload: Record<string, unknown>) => Promise<boolean>;
  sendIntent: (event: string, payload?: Record<string, unknown>) => Promise<boolean>;
  sendChat: (text: string) => Promise<boolean>;
  sendReaction: (emoji: string) => Promise<boolean>;
  giftTime: (targetPlayerId: string) => Promise<boolean>;
}

let listenersInitialized = false;
const seenPendingTradeIds = new Set<string>();

export const useRoomStore = create<RoomStore>((set, get) => ({
  connected: false,
  joining: false,
  error: null,
  roomEdgeState: 'NONE',
  roomClosedReason: null,
  room: null,
  youPlayerId: null,
  isSpectator: false,
  chatMessages: [],
  lastDiceEvent: null,
  lastReaction: null,
  drawnCardModal: null,
  gameOverSummary: null,
  toast: null,
  muted: sfx.isMuted(),

  selectedSpaceIndex: null,
  propertyDrawerOpen: false,
  tradeModalOpen: false,
  tradeTargetPlayerId: null,
  liveTradeAlert: null,

  showToast: (message, type = 'info') => {
    const id = crypto.randomUUID();
    set({ toast: { id, message, type } });
    setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 3500);
  },

  clearToast: () => set({ toast: null }),

  toggleMute: () => {
    const next = !get().muted;
    sfx.setMuted(next);
    set({ muted: next });
  },

  setSelectedSpace: (spaceIndex) => set({ selectedSpaceIndex: spaceIndex }),
  setPropertyDrawerOpen: (open) => set({ propertyDrawerOpen: open }),
  openTradeModal: (targetPlayerId = null) =>
    set({ tradeModalOpen: true, tradeTargetPlayerId: targetPlayerId ?? null, liveTradeAlert: null }),
  closeTradeModal: () => set({ tradeModalOpen: false, tradeTargetPlayerId: null }),
  dismissTradeAlert: () => set({ liveTradeAlert: null }),
  dismissCardModal: () => set({ drawnCardModal: null }),

  initListeners: () => {
    if (listenersInitialized) return;
    listenersInitialized = true;
    const sock = getSocket();

    sock.on('connect', () => {
      set({ connected: true });
      const currentRoom = get().room;
      if (currentRoom) {
        if (get().isSpectator) {
          void emitWithAck<{ room: PublicRoomView }>('room:spectate', {
            code: currentRoom.code,
          }).then((res) => {
            if (res.ok) {
              set({ room: res.data.room, error: null });
            }
          });
          return;
        }
        const seat = loadSeat(currentRoom.code);
        if (seat) {
          void emitWithAck<{ playerId: string; room: PublicRoomView }>('room:rejoin', {
            code: currentRoom.code,
            playerId: seat.playerId,
            playerToken: seat.playerToken,
          }).then((res) => {
            if (res.ok) {
              set({ room: res.data.room, youPlayerId: res.data.playerId, isSpectator: false });
            } else if (res.code === 'ROOM_NOT_FOUND') {
              clearSeat(currentRoom.code);
              set({
                room: null,
                roomEdgeState: 'CLOSED',
                roomClosedReason: 'This room has expired or closed.',
              });
            }
          });
        }
      }
    });

    sock.on('disconnect', () => {
      set({ connected: false });
    });

    sock.on('room:snapshot', ({ room }: { room: PublicRoomView }) => {
      const prevRoom = get().room;
      const prevTurnPlayer = prevRoom?.game?.currentPlayerId;
      const nextTurnPlayer = room.game?.currentPlayerId;
      const youId = get().youPlayerId;

      // Detect if we were kicked from the lobby
      if (youId && !get().isSpectator && !room.players.some((p) => p.id === youId)) {
        clearSeat(room.code);
        set({
          room: null,
          youPlayerId: null,
          roomEdgeState: 'KICKED',
          roomClosedReason: 'You were removed from the room by the host.',
          drawnCardModal: null,
          gameOverSummary: null,
        });
        return;
      }

      if (youId && nextTurnPlayer === youId && prevTurnPlayer !== youId) {
        sfx.playYourTurn();
      }
      if (prevRoom?.status === 'LOBBY' && room.status === 'IN_PROGRESS') {
        get().showToast('Game started!', 'success');
      } else if (prevRoom?.status === 'FINISHED' && room.status === 'LOBBY') {
        get().showToast('Returned to lobby for rematch!', 'info');
      }

      set({
        room,
        error: null,
        roomEdgeState: 'NONE',
        drawnCardModal: room.status === 'LOBBY' ? null : get().drawnCardModal,
        gameOverSummary: room.status === 'LOBBY' ? null : get().gameOverSummary,
        propertyDrawerOpen: room.status === 'LOBBY' ? false : get().propertyDrawerOpen,
        tradeModalOpen: room.status === 'LOBBY' ? false : get().tradeModalOpen,
      });
    });

    sock.on(
      'room:code_changed',
      ({ oldCode, newCode, room }: { oldCode: string; newCode: string; room: PublicRoomView }) => {
        const seat = loadSeat(oldCode);
        if (seat) {
          saveSeat(newCode, seat);
          clearSeat(oldCode);
        }
        set({ room });
        get().showToast(`Room code updated to ${newCode}`, 'info');
      },
    );

    sock.on('room:closed', ({ reason }: { code: string; reason: string }) => {
      seenPendingTradeIds.clear();
      const current = get().room;
      if (current) clearSeat(current.code);
      set({
        room: null,
        youPlayerId: null,
        isSpectator: false,
        roomEdgeState: 'CLOSED',
        roomClosedReason: reason || 'This room has closed.',
        drawnCardModal: null,
        gameOverSummary: null,
        liveTradeAlert: null,
      });
    });

    sock.on('room:reaction', (reaction: RoomReactionEvent) => {
      set({ lastReaction: reaction });
      setTimeout(() => {
        if (get().lastReaction?.id === reaction.id) {
          set({ lastReaction: null });
        }
      }, 2600);
    });

    sock.on('room:player_presence', ({ playerId, connected }: { playerId: string; connected: boolean }) => {
      const room = get().room;
      if (!room) return;
      set({
        room: {
          ...room,
          players: room.players.map((p) => (p.id === playerId ? { ...p, connected } : p)),
        },
      });
    });

    sock.on(
      'game:state_sync',
      ({
        stateVersion,
        game,
        players,
      }: {
        stateVersion: number;
        game: PublicGameView;
        players: PublicPlayerView[];
      }) => {
        const room = get().room;
        if (!room) return;
        const prevTurnPlayer = room.game?.currentPlayerId;
        const youId = get().youPlayerId;
        if (youId && game.currentPlayerId === youId && prevTurnPlayer !== youId) {
          sfx.playYourTurn();
        }

        const pendingList = (game.activeTrades ?? []).filter((t) => t.status === 'PENDING');
        let nextTradeModalOpen = get().tradeModalOpen;
        let nextLiveAlert = get().liveTradeAlert;
        if (nextLiveAlert && !pendingList.some((t) => t.id === nextLiveAlert!.id)) {
          nextLiveAlert = null;
        }
        for (const trade of pendingList) {
          if (seenPendingTradeIds.has(trade.id)) continue;
          seenPendingTradeIds.add(trade.id);
          const fromName = players.find((p) => p.id === trade.fromPlayerId)?.name ?? 'Player';
          const toName = players.find((p) => p.id === trade.toPlayerId)?.name ?? 'Player';
          if (youId && trade.toPlayerId === youId) {
            nextTradeModalOpen = true;
            nextLiveAlert = null;
            sfx.playCard();
            get().showToast(`Trade offer from ${fromName}!`, 'info');
          } else if (!youId || trade.fromPlayerId !== youId) {
            nextLiveAlert = trade;
            sfx.playCard();
            get().showToast(`${fromName} initiated a trade with ${toName}`, 'info');
          }
        }

        set({
          room: {
            ...room,
            stateVersion,
            status: game.phase === 'GAME_OVER' ? 'FINISHED' : 'IN_PROGRESS',
            game,
            players,
          },
          tradeModalOpen: nextTradeModalOpen,
          liveTradeAlert: nextLiveAlert,
        });
      },
    );

    sock.on(
      'game:dice_rolled',
      (evt: {
        playerId: string;
        d1: number;
        d2: number;
        megaDie?: MegaDieFace;
        isTriples?: boolean;
        fromPos: number;
        toPos: number;
        passedGo: boolean;
        reason: string;
      }) => {
        sfx.playDice();
        set({
          lastDiceEvent: {
            id: crypto.randomUUID(),
            ...evt,
          },
        });
      },
    );

    sock.on(
      'mega:dice_rolled',
      (evt: {
        playerId: string;
        roll: {
          d1: number;
          d2: number;
          megaDie: MegaDieFace;
          isDoubles?: boolean;
          isTriples?: boolean;
          totalSteps?: number;
        };
        fromPos: number;
        toPos: number;
      }) => {
        sfx.playDice();
        set({
          lastDiceEvent: {
            id: crypto.randomUUID(),
            playerId: evt.playerId,
            d1: evt.roll.d1,
            d2: evt.roll.d2,
            megaDie: evt.roll.megaDie,
            isTriples: evt.roll.isTriples,
            fromPos: evt.fromPos,
            toPos: evt.toPos,
            passedGo: evt.toPos < evt.fromPos,
            reason: evt.roll.isTriples
              ? 'TRIPLES'
              : evt.roll.isDoubles
                ? 'DOUBLES'
                : 'NORMAL',
          },
        });
      },
    );

    sock.on('mega:action_card_drawn', ({ card }: { card: { name: string } }) => {
      sfx.playCard();
      get().showToast(`Drew Action Card: ${card.name}`, 'info');
    });

    sock.on(
      'ultimate:squeeze_play',
      ({ payout, rollTotal }: { playerId: string; payout: number; rollTotal: number }) => {
        sfx.playCash();
        get().showToast(`Squeeze Play rolled ${rollTotal}! +₹${payout} from each player`, 'success');
      },
    );

    sock.on(
      'ultimate:roll_three_payout',
      ({ amount, matches }: { playerId: string; amount: number; matches: number }) => {
        sfx.playCash();
        get().showToast(`Roll Three (${matches} match${matches === 1 ? '' : 'es'}) paid +₹${amount}!`, 'success');
      },
    );

    sock.on('game:card_drawn', ({ playerId, card }: { playerId: string; card: CardDefinition }) => {
      sfx.playCard();
      set({ drawnCardModal: { playerId, card } });
    });

    sock.on('auction:updated', ({ auction }: { auction: AuctionState }) => {
      const room = get().room;
      if (!room?.game) return;
      sfx.playBid();
      set({
        room: {
          ...room,
          game: {
            ...room.game,
            auction,
          },
        },
      });
    });

    sock.on('trade:updated', ({ trade }: { trade: TradeOffer }) => {
      const room = get().room;
      if (!room?.game) return;
      const existing = room.game.activeTrades.some((t) => t.id === trade.id);
      const nextTrades = existing
        ? room.game.activeTrades.map((t) => (t.id === trade.id ? trade : t))
        : [...room.game.activeTrades, trade];

      const youId = get().youPlayerId;
      let nextTradeModalOpen = get().tradeModalOpen;
      let nextLiveAlert = get().liveTradeAlert;

      if (trade.status === 'PENDING' && !seenPendingTradeIds.has(trade.id)) {
        seenPendingTradeIds.add(trade.id);
        const fromName = room.players.find((p) => p.id === trade.fromPlayerId)?.name ?? 'Player';
        const toName = room.players.find((p) => p.id === trade.toPlayerId)?.name ?? 'Player';
        if (youId && trade.toPlayerId === youId) {
          nextTradeModalOpen = true;
          nextLiveAlert = null;
          get().showToast(`New trade offer from ${fromName}!`, 'info');
          sfx.playCard();
        } else if (!youId || trade.fromPlayerId !== youId) {
          nextLiveAlert = trade;
          get().showToast(`${fromName} initiated a trade with ${toName}`, 'info');
          sfx.playCard();
        }
      } else if (trade.status !== 'PENDING') {
        if (nextLiveAlert?.id === trade.id) {
          nextLiveAlert = null;
        }
        if (trade.status === 'ACCEPTED') {
          sfx.playCash();
        }
      }

      set({
        room: {
          ...room,
          game: {
            ...room.game,
            activeTrades: nextTrades,
          },
        },
        tradeModalOpen: nextTradeModalOpen,
        liveTradeAlert: nextLiveAlert,
      });
    });

    sock.on('chat:message', (msg: ChatMessage) => {
      set((s) => ({ chatMessages: [...s.chatMessages.slice(-199), msg] }));
    });

    sock.on('game:over', (summary: GameOverSummary) => {
      sfx.playWin();
      set({ gameOverSummary: summary });
    });

    sock.on('game:error', ({ message }: { code: string; message: string }) => {
      get().showToast(message, 'error');
    });
  },

  rejoinOrInspect: async (code) => {
    get().initListeners();
    const normalized = code.trim().toUpperCase();
    set({ joining: true, error: null, roomEdgeState: 'NONE', roomClosedReason: null });

    try {
      const resp = await fetch(apiUrl(`/api/rooms/${normalized}`));
      if (resp.status === 404) {
        set({ joining: false, error: 'Room not found or expired.', roomEdgeState: 'NOT_FOUND' });
        return 'NOT_FOUND';
      }
      if (!resp.ok) {
        set({ joining: false, error: 'Server returned an unexpected error.', roomEdgeState: 'OFFLINE' });
        return 'OFFLINE';
      }
      const info = (await resp.json()) as {
        exists: boolean;
        status: 'LOBBY' | 'IN_PROGRESS' | 'FINISHED';
        playerCount: number;
        maxPlayers: number;
        availableTokens: TokenId[];
        settings: RoomSettings;
        locked?: boolean;
      };

      await ensureConnected();

      const seat = loadSeat(normalized);
      if (seat) {
        const res = await emitWithAck<{ playerId: string; room: PublicRoomView }>('room:rejoin', {
          code: normalized,
          playerId: seat.playerId,
          playerToken: seat.playerToken,
        });
        if (res.ok) {
          set({
            joining: false,
            room: res.data.room,
            youPlayerId: res.data.playerId,
            isSpectator: false,
            roomEdgeState: 'NONE',
          });
          return 'REJOINED';
        }
        clearSeat(normalized);
      }

      set({ joining: false });
      if (info.status === 'LOBBY') {
        if (info.locked) {
          set({ roomEdgeState: 'LOCKED' });
          return 'LOCKED';
        }
        if (info.playerCount >= info.maxPlayers) {
          set({ roomEdgeState: 'FULL' });
          return 'FULL';
        }
        return 'NEEDS_JOIN';
      }

      if (!info.settings.spectatorsAllowed) {
        set({ roomEdgeState: 'SPECTATORS_DISABLED' });
        return 'SPECTATORS_DISABLED';
      }
      return 'SPECTATE_PROMPT';
    } catch {
      set({
        joining: false,
        error: 'Could not connect to game server.',
        roomEdgeState: 'OFFLINE',
      });
      return 'OFFLINE';
    }
  },

  joinRoom: async (code, name, token, password, colorHex) => {
    get().initListeners();
    const normalized = code.trim().toUpperCase();
    set({ joining: true, error: null });
    try {
      await ensureConnected();
      const res = await emitWithAck<{
        playerId: string;
        playerToken: string;
        room: PublicRoomView;
      }>('room:join', {
        code: normalized,
        name: name.trim(),
        token,
        ...(colorHex ? { colorHex } : {}),
        ...(password ? { password } : {}),
      });

      if (!res.ok) {
        set({ joining: false, error: res.message });
        return false;
      }

      saveLastNickname(name);
      saveSeat(normalized, {
        playerId: res.data.playerId,
        playerToken: res.data.playerToken,
        name: name.trim(),
      });
      set({
        joining: false,
        room: res.data.room,
        youPlayerId: res.data.playerId,
        isSpectator: false,
      });
      return true;
    } catch {
      set({ joining: false, error: 'Failed to join room.' });
      return false;
    }
  },

  spectateRoom: async (code) => {
    get().initListeners();
    const normalized = code.trim().toUpperCase();
    set({ joining: true, error: null });
    try {
      await ensureConnected();
      const res = await emitWithAck<{ room: PublicRoomView }>('room:spectate', { code: normalized });
      if (!res.ok) {
        set({ joining: false, error: res.message });
        return false;
      }
      set({
        joining: false,
        room: res.data.room,
        youPlayerId: null,
        isSpectator: true,
      });
      return true;
    } catch {
      set({ joining: false, error: 'Failed to spectate room.' });
      return false;
    }
  },

  leaveRoom: async () => {
    try {
      await emitWithAck('room:leave', {});
    } catch {
      // ignore if disconnected
    }
    get().leaveLocalRoom();
  },

  leaveLocalRoom: () => {
    seenPendingTradeIds.clear();
    set({
      room: null,
      youPlayerId: null,
      isSpectator: false,
      roomEdgeState: 'NONE',
      roomClosedReason: null,
      chatMessages: [],
      lastDiceEvent: null,
      lastReaction: null,
      drawnCardModal: null,
      gameOverSummary: null,
      selectedSpaceIndex: null,
      propertyDrawerOpen: false,
      tradeModalOpen: false,
      tradeTargetPlayerId: null,
      liveTradeAlert: null,
      error: null,
    });
  },

  sendLobbyIntent: async (event, payload) => {
    const res = await emitWithAck(event, payload);
    if (!res.ok) {
      get().showToast(res.message, 'error');
      return false;
    }
    return true;
  },

  sendIntent: async (event, payload = {}) => {
    const version = get().room?.stateVersion;
    const res = await emitAction(event, payload, version);
    if (!res.ok) {
      get().showToast(res.message, 'error');
      return false;
    }
    if (
      event === 'game:buy_property' ||
      event === 'build:house' ||
      event === 'build:sell_house' ||
      event === 'property:mortgage' ||
      event === 'property:unmortgage' ||
      event === 'debt:pay' ||
      event === 'mega:build_skyscraper' ||
      event === 'mega:build_depot' ||
      event === 'mega:buy_stock'
    ) {
      sfx.playCash();
    } else if (event === 'jail:pay_fine') {
      sfx.playJail();
    }
    return true;
  },

  sendChat: async (text) => {
    const trimmed = text.trim();
    if (!trimmed) return false;
    const res = await emitWithAck('chat:send', { text: trimmed });
    if (!res.ok) {
      get().showToast(res.message, 'error');
      return false;
    }
    return true;
  },

  sendReaction: async (emoji) => {
    const res = await emitWithAck('room:reaction', { emoji });
    if (!res.ok) {
      get().showToast(res.message, 'error');
      return false;
    }
    return true;
  },

  giftTime: async (targetPlayerId) => {
    const res = await emitAction('timer:gift_time', { targetPlayerId }, get().room?.stateVersion);
    if (!res.ok) {
      get().showToast(res.message, 'error');
      return false;
    }
    get().showToast('Gifted +60s!', 'success');
    return true;
  },
}));
