# 03 — System Architecture & Tech Stack

This document defines the monorepo layout, chosen technologies, server-authoritative game engine boundaries, persistence strategy, and security model.

---

## 1. Architectural Principles

1. **Monorepo with Shared Deterministic Core (`packages/shared`):**
   - Board definitions, Chance/Community Chest cards, Zod validation schemas, TypeScript types, and the **pure Monopoly Rules Engine** live in `packages/shared`.
   - Both `apps/server` and `apps/web` import `@monopoly/shared`. There is **zero** duplication of rent formulas, space names, or protocol types.
2. **Server-Authoritative State Machine:**
   - The server owns the canonical `RoomState` (which contains `GameState`).
   - Clients send lightweight **Player Intents** over WebSocket.
   - Server validates `(playerId, turnPhase, actionPayload)` against the shared engine, applies state transition, increments `stateVersion`, appends to `eventLog`, and broadcasts the updated state/events to the room.
3. **Hidden Information Isolation:**
   - The shuffled order of `chanceDeck` and `communityChestDeck`, as well as `playerToken` secrets, are **never** sent to clients in `room:state_snapshot`. Clients receive a sanitized `PublicRoomView` containing only deck counts and their own private `playerId` identity.

---

## 2. Recommended Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Package Manager / Monorepo** | `pnpm` workspaces (or `npm` workspaces) + `TypeScript 5.x` | Fast workspace linking, strict end-to-end type safety |
| **Shared Engine (`packages/shared`)** | TypeScript + `Zod` + `Vitest` | Pure functional reducer, runtime schema validation for WS payloads, sub-second unit tests |
| **Backend (`apps/server`)** | `Node.js 20+` + `Fastify` (or `Express`) + `Socket.IO` | Built-in rooms (`socket.join(roomCode)`), automatic transport fallback, heartbeats, clean ack callbacks |
| **State Store / Persistence** | In-memory `RoomManager` + **Redis** (optional for multi-instance) or **SQLite (`better-sqlite3`)** snapshot store | Instant sub-millisecond turn execution in memory; SQLite snapshots survive server restarts for active rooms |
| **Frontend (`apps/web`)** | `React 18+` + `Vite` + `TypeScript` + `Tailwind CSS` + `Zustand` | Snappy SPA routing (`/`, `/room/:code`), atomic state store, responsive 11×11 CSS Grid board |
| **Animations & Icons** | `Framer Motion` + `Lucide React` | Smooth token movement, dice physics/shake, modal transitions, clean vector icons |
| **Testing & QA** | `Vitest` (unit + integration) + `Playwright` (multi-browser E2E) | Tests both deterministic game math and real multi-tab WebSocket room play |

---

## 3. Repository Structure

```text
Monopoly/
├── AGENTS.md
├── README.md
├── package.json                  # Workspace scripts (dev, build, test, lint, typecheck)
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── docs/                         # Specification documents (01 through 07)
├── packages/
│   └── shared/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── types/            # RoomState, GameState, Player, Space, Card, Trade, Auction
│           ├── data/             # spaces.ts (40 spaces), chance.ts (16), communityChest.ts (16)
│           ├── schemas/          # Zod schemas for settings & client intents
│           ├── engine/           # Pure FSM: applyAction(), rent.ts, buildings.ts, trade.ts, auction.ts, bankruptcy.ts
│           └── __tests__/        # Exhaustive deterministic rule tests
├── apps/
│   ├── server/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts          # Fastify + Socket.IO bootstrap
│   │       ├── config.ts         # Env vars (PORT, CORS_ORIGIN, SQLITE_PATH)
│   │       ├── http/             # REST routes: POST /api/rooms, GET /api/rooms/:code, GET /health
│   │       ├── rooms/            # RoomManager, turn timer scheduler, AFK & reconnect handler
│   │       ├── socket/           # Socket.IO handlers, Zod payload guard, broadcast sanitizer
│   │       ├── bots/             # Bot decision engine + async pacing delay
│   │       ├── persistence/      # SQLite snapshot save/load on mutation & startup recovery
│   │       └── __tests__/        # Socket integration & timer tests
│   └── web/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── main.tsx
│           ├── App.tsx           # Routes: / and /room/:code
│           ├── stores/           # Zustand roomStore, socket client, localStorage token helper
│           ├── components/
│           │   ├── home/         # CreateRoomCard, JoinByCodeForm
│           │   ├── lobby/        # LobbyView, ShareLinkBar, SettingsPanel, TokenPicker, BotControls
│           │   ├── board/        # MonopolyBoard (11x11), BoardSpace, CenterHub, PlayerToken, HousePips
│           │   ├── panels/       # PlayersRail, PropertyDrawer, ActivityChatPanel
│           │   └── modals/       # PropertyCardModal, AuctionModal, TradeBuilderModal, DebtModal, GameOverModal
│           └── audio/            # Lightweight Web Audio SFX synthesizer / sound manager
└── e2e/
    ├── playwright.config.ts
    └── specs/                    # Multi-tab room-link E2E scenarios
```

---

## 4. Server Runtime Flow & Concurrency Model

### 4.1 Single-Threaded Per-Room Serial Execution
Even though Node.js is single-threaded, async timers (turn timeout, auction countdown, bot delay) and WebSocket messages interleave. Therefore:
- Every room in `RoomManager` processes actions through a **per-room synchronous lock/queue**.
- Each incoming intent carries `expectedStateVersion` (optional advisory) and `actionId` (UUID for idempotency).
- Duplicate `actionId` requests within the room's recent cache (`last 50 actions`) are safely ignored (or acked with the cached result), preventing double-buys or double-rolls on flaky mobile networks.

### 4.2 Authoritative RNG
- Dice rolls (`1..6`, `1..6`) and deck shuffles MUST use Node's `crypto.randomInt(1, 7)` wrapped in a `RngProvider` interface:
  ```ts
  export interface RngProvider {
    rollDie(): 1 | 2 | 3 | 4 | 5 | 6;
    shuffle<T>(items: readonly T[]): T[];
  }
  ```
- In `packages/shared` tests, pass a seeded deterministic `RngProvider` so every card draw, doubles streak, and 100-turn simulation is 100% reproducible.

### 4.3 Security & Anti-Cheat Controls
- **Seat Authorization:** Every WebSocket connection binds to `(roomCode, playerId)` only after presenting the secret `playerToken` generated when joining. One client cannot send `trade:accept` or `game:roll_dice` on behalf of another `playerId`.
- **Input Validation:** Every Socket.IO event payload is parsed with `Zod` before reaching the engine. Invalid payloads return `{ ok: false, code: 'INVALID_PAYLOAD', message }`.
- **Rate Limiting:** Throttle `chat:send` (e.g., max 5 msgs / 5s) and room creation (`POST /api/rooms`, max 10 rooms / min / IP).
- **CORS & Origins:** Configure `CORS_ORIGIN` cleanly for dev (`localhost:5173`) and production domains.

---

## 5. Persistence & Recovery

- **Primary Runtime:** Hot in-memory `Map<RoomCode, RoomRuntime>` for zero-latency gameplay.
- **Snapshot Persistence (SQLite):** On significant state transitions (game start, turn end, trade completion, bankruptcy) or every `5s` when dirty, write serialized JSON snapshot to `rooms` table `(code, status, updated_at, state_json)`.
- **Startup Recovery:** On server restart, reload all non-expired `LOBBY` and `IN_PROGRESS` rooms from SQLite and resume timers smoothly so players refreshing their browser link seamlessly continue their match.
