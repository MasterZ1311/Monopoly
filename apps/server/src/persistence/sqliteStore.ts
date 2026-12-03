import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { RoomState } from '@monopoly/shared';

const LOBBY_EXPIRY_MS = 15 * 60 * 1000;
const FINISHED_EXPIRY_MS = 30 * 60 * 1000;
const IN_PROGRESS_EXPIRY_MS = 2 * 60 * 60 * 1000;

export class SqliteRoomStore {
  private readonly db: Database.Database;

  constructor(sqlitePath: string) {
    if (sqlitePath !== ':memory:') {
      const dir = path.dirname(path.resolve(sqlitePath));
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new Database(sqlitePath);
    if (sqlitePath !== ':memory:') {
      this.db.pragma('journal_mode = WAL');
    }

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        state_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_rooms_status_updated ON rooms (status, updated_at);
    `);
  }

  saveRoom(room: RoomState): void {
    const stmt = this.db.prepare(`
      INSERT INTO rooms (code, status, updated_at, state_json)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
        status = excluded.status,
        updated_at = excluded.updated_at,
        state_json = excluded.state_json
    `);
    stmt.run(room.code, room.status, room.updatedAt, JSON.stringify(room));
  }

  loadActiveRooms(now = Date.now()): RoomState[] {
    const rows = this.db
      .prepare('SELECT code, status, updated_at, state_json FROM rooms')
      .all() as Array<{ code: string; status: string; updated_at: number; state_json: string }>;

    const result: RoomState[] = [];
    const expiredCodes: string[] = [];

    for (const row of rows) {
      const age = now - row.updated_at;
      const isExpired =
        (row.status === 'LOBBY' && age > LOBBY_EXPIRY_MS) ||
        (row.status === 'FINISHED' && age > FINISHED_EXPIRY_MS) ||
        (row.status === 'IN_PROGRESS' && age > IN_PROGRESS_EXPIRY_MS);

      if (isExpired) {
        expiredCodes.push(row.code);
        continue;
      }

      try {
        const parsed = JSON.parse(row.state_json) as RoomState;
        // Mark all human players as disconnected on fresh server boot until they rejoin
        parsed.players = parsed.players.map((p) =>
          p.isBot ? p : { ...p, connected: false, disconnectedAt: p.disconnectedAt ?? now },
        );
        result.push(parsed);
      } catch {
        expiredCodes.push(row.code);
      }
    }

    if (expiredCodes.length > 0) {
      const del = this.db.prepare('DELETE FROM rooms WHERE code = ?');
      const tx = this.db.transaction((codes: string[]) => {
        for (const c of codes) del.run(c);
      });
      tx(expiredCodes);
    }

    return result;
  }

  deleteRoom(code: string): void {
    this.db.prepare('DELETE FROM rooms WHERE code = ?').run(code);
  }

  close(): void {
    this.db.close();
  }
}
