export interface ServerConfig {
  port: number;
  host: string;
  corsOrigin: string | boolean;
  sqlitePath: string;
  publicBaseUrl: string;
  lobbyDisconnectGraceMs: number;
  botTakeoverDelayMs: number;
  debtGraceMs: number;
  botActionDelayMs?: number;
  webDistDir?: string;
}

export function loadConfig(): ServerConfig {
  const rawCors = process.env.CORS_ORIGIN?.trim();
  const corsOrigin = !rawCors || rawCors === '*' ? true : rawCors;

  return {
    port: Number(process.env.PORT ?? 3001),
    host: process.env.HOST ?? '0.0.0.0',
    corsOrigin,
    sqlitePath: process.env.SQLITE_PATH ?? './data/monopoly.db',
    publicBaseUrl: (process.env.PUBLIC_BASE_URL ?? '').replace(/\/+$/, ''),
    lobbyDisconnectGraceMs: Number(process.env.LOBBY_DISCONNECT_GRACE_MS ?? 15_000),
    botTakeoverDelayMs: Number(process.env.BOT_TAKEOVER_DELAY_MS ?? 45_000),
    debtGraceMs: Number(process.env.DEBT_GRACE_MS ?? 15_000),
    botActionDelayMs: process.env.BOT_ACTION_DELAY_MS
      ? Number(process.env.BOT_ACTION_DELAY_MS)
      : undefined,
    webDistDir: process.env.WEB_DIST_DIR,
  };
}
