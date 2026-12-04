import { io, type Socket } from 'socket.io-client';
import type { AckResponse, ActionEnvelope } from '@monopoly/shared';

const SEAT_PREFIX = 'monopoly:seat:';
const NICKNAME_KEY = 'monopoly:nickname';

export const SERVER_URL = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SERVER_URL ?? '').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  return `${SERVER_URL}${path}`;
}

export interface StoredSeat {
  code: string;
  playerId: string;
  playerToken: string;
  name?: string;
  updatedAt: number;
}

export function saveSeat(code: string, seat: Omit<StoredSeat, 'code' | 'updatedAt'>): void {
  const normalized = code.trim().toUpperCase();
  const payload: StoredSeat = {
    code: normalized,
    playerId: seat.playerId,
    playerToken: seat.playerToken,
    name: seat.name,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(`${SEAT_PREFIX}${normalized}`, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function loadSeat(code: string): StoredSeat | null {
  const normalized = code.trim().toUpperCase();
  try {
    const raw = localStorage.getItem(`${SEAT_PREFIX}${normalized}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSeat;
    if (!parsed.playerId || !parsed.playerToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSeat(code: string): void {
  const normalized = code.trim().toUpperCase();
  try {
    localStorage.removeItem(`${SEAT_PREFIX}${normalized}`);
  } catch {
    // ignore
  }
}

export function getRecentSeats(): StoredSeat[] {
  const results: StoredSeat[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(SEAT_PREFIX)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as StoredSeat;
      if (parsed.code && parsed.playerId && parsed.playerToken) {
        results.push(parsed);
      }
    }
  } catch {
    // ignore
  }
  return results.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export function saveLastNickname(name: string): void {
  try {
    localStorage.setItem(NICKNAME_KEY, name.trim());
  } catch {
    // ignore
  }
}

export function loadLastNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_KEY) ?? '';
  } catch {
    return '';
  }
}

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(SERVER_URL || undefined, {
      transports: ['websocket', 'polling'],
      autoConnect: false,
    });
  }
  return socketInstance;
}

export function ensureConnected(): Promise<Socket> {
  const sock = getSocket();
  if (sock.connected) return Promise.resolve(sock);
  return new Promise((resolve, reject) => {
    const onConnect = () => {
      sock.off('connect_error', onError);
      resolve(sock);
    };
    const onError = (err: Error) => {
      sock.off('connect', onConnect);
      reject(err);
    };
    sock.once('connect', onConnect);
    sock.once('connect_error', onError);
    sock.connect();
  });
}

export function emitWithAck<T = { stateVersion: number }>(
  event: string,
  payload: unknown,
): Promise<AckResponse<T>> {
  const sock = getSocket();
  return new Promise((resolve) => {
    sock.emit(event, payload, (res: AckResponse<T>) => {
      resolve(res);
    });
  });
}

export function emitAction<T = { stateVersion: number }>(
  event: string,
  payload: Record<string, unknown>,
  expectedVersion?: number,
): Promise<AckResponse<T>> {
  const envelope: ActionEnvelope<Record<string, unknown>> = {
    actionId: crypto.randomUUID(),
    expectedVersion,
    payload,
  };
  return emitWithAck<T>(event, envelope);
}
