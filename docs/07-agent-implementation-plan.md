# 07 — Detailed AI Agent Implementation Plan

This document defines the **step-by-step execution plan** for the 6-agent team, detailing phases, parallelizable workstreams, required reference docs per phase, exact deliverables, and exit verification gates.

---

## 1. Execution Dependency Graph

```text
Phase 0 (coordinator)
  Monorepo + Tooling + Workspace Scaffold
          │
          ▼
Phase 1 (engine-agent)
  packages/shared: Types, 40 Spaces, 32 Cards, Deterministic FSM + Unit Tests
          │
          ├───────────────────────────┬───────────────────────────┐
          ▼                           ▼                           ▼
Phase 2 (backend-agent)     Phase 3 (frontend-agent)    Phase 4 (bot-agent)
  apps/server: REST,          apps/web: Home, Lobby,      Server Bot AI &
  Socket.IO, Timers,          11x11 Board, Modals,        Heuristic Strategy
  SQLite, Reconnect           Zustand + Socket Client     + Stress Simulation
          │                           │                           │
          └───────────────────────────┴───────────────────────────┘
                                      │
                                      ▼
                        Phase 5 (backend + frontend)
                    Full Integration, Bots-in-Room, Audio, Polish
                                      │
                                      ▼
                           Phase 6 (qa-agent)
               Multi-Client Socket Tests & Playwright Room-Link E2E
```

---

## 2. Phase-by-Phase Execution Plan

### Phase 0 — Workspace & CI Scaffold
- **Assigned Agent:** `coordinator`
- **Must Read:** `AGENTS.md`, `docs/03-architecture-and-tech-stack.md`
- **Tasks:**
  1. Initialize root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, ESLint + Prettier config.
  2. Create skeleton packages: `packages/shared`, `apps/server`, `apps/web`, and `e2e`.
  3. Add root scripts: `dev`, `build`, `typecheck`, `lint`, `test`.
- **Exit Gate:** `pnpm install && pnpm typecheck` succeeds cleanly across all empty workspaces.

---

### Phase 1 — Shared Deterministic Game Engine (`packages/shared`)
- **Assigned Agent:** `engine-agent`
- **Must Read:** `docs/01-monopoly-domain-and-rules.md`, `docs/03-architecture-and-tech-stack.md`, `docs/04-data-models-and-board-spec.md`
- **Tasks:**
  1. Implement all types/interfaces in `packages/shared/src/types/` matching `docs/04-data-models-and-board-spec.md`.
  2. Encode `BOARD_SPACES` (`0..39`), `CHANCE_CARDS` (`16`), and `COMMUNITY_CHEST_CARDS` (`16`) in `packages/shared/src/data/`.
  3. Implement `Zod` validation schemas in `packages/shared/src/schemas/` for `RoomSettings` and all client intents (`docs/05`).
  4. Implement pure FSM modules in `packages/shared/src/engine/`:
     - `createInitialGameState(players, settings, rng)`
     - `applyGameAction(state, playerId, action, rng, settings)` returning `{ state, events }`
     - `rent.ts` (monopoly 2× base rent, houses/hotels, RR count, Utility 4×/10×, Chance 2× RR / 10× Utility)
     - `buildings.ts` (even-build, even-sell, 32 houses / 12 hotels pool enforcement, hotel downgrade check)
     - `mortgage.ts` (50% mortgage, +10% ceil unmortgage, no mortgage if group has buildings)
     - `auction.ts` (bid validation, pass tracking, winner resolution)
     - `trade.ts` (asset validation, unimproved group check, anti-dumping check during debt)
     - `bankruptcy.ts` (player-creditor deed transfer + 10% mortgaged deed fee vs Bank liquidation auction)
  5. Write comprehensive Vitest unit tests covering every rule and edge case (3 consecutive doubles → jail, 3rd failed jail roll forced pay, housing shortage preventing hotel downgrade, Chance Go Back 3 Spaces onto Income Tax, bankruptcy to player vs Bank).
- **Exit Gate:** `pnpm --filter @monopoly/shared test` passes with **100% of rule scenarios green** and `>= 90%` branch coverage in `engine/`.

---

### Phase 2 — Multiplayer Server & Room Sync (`apps/server`)
- **Assigned Agent:** `backend-agent`
- **Must Read:** `docs/02-online-benchmark-and-ux.md`, `docs/03-architecture-and-tech-stack.md`, `docs/04-data-models-and-board-spec.md`, `docs/05-realtime-protocol-and-room-sync.md`
- **Depends On:** Phase 1 (`@monopoly/shared`)
- **Tasks:**
  1. Set up Fastify + Socket.IO server (`apps/server/src/index.ts`) with CORS and `/health`.
  2. Implement `RoomManager` with unambiguous 6-char room code generator (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) and per-room serial action queue + `actionId` idempotency cache.
  3. Implement REST endpoints: `POST /api/rooms` (returns `code`, `shareUrl`, `playerId`, `playerToken`) and `GET /api/rooms/:code`.
  4. Implement Socket.IO handlers for `room:join`, `room:rejoin`, `room:spectate`, all `lobby:*` intents, and all gameplay intents via `@monopoly/shared` + `crypto.randomInt` RNG.
  5. Implement `sanitizeRoomForClient()` ensuring `playerSecrets`, `chanceDeck`, and `communityChestDeck` are never leaked.
  6. Implement **Turn Timer + Time Bank + "+60s Gift"** scheduler and **Auction countdown** scheduler.
  7. Implement SQLite snapshot persistence (`apps/server/src/persistence/`) and startup room recovery.
  8. Write Supertest + `socket.io-client` integration tests verifying room creation, link join, turn progression, reconnect token recovery, and timer auto-actions.
- **Exit Gate:** `pnpm --filter @monopoly/server test` passes all HTTP + multi-socket integration tests.

---

### Phase 3 — Frontend App & Interactive Board (`apps/web`)
- **Assigned Agent:** `frontend-agent`
- **Must Read:** `docs/02-online-benchmark-and-ux.md`, `docs/04-data-models-and-board-spec.md`, `docs/05-realtime-protocol-and-room-sync.md`, `docs/06-ui-ux-and-board-design.md`
- **Depends On:** Phase 1 (`@monopoly/shared` types & board data); can run **in parallel** with Phase 2!
- **Tasks:**
  1. Set up React + Vite + Tailwind CSS + Zustand + React Router (`/` and `/room/:code`).
  2. Implement `socketClient` and `roomStore` with `localStorage` `playerToken` persistence (`monopoly:seat:{code}`) and automatic `room:rejoin` on reload.
  3. Build Home Page (`CreateRoomCard`, `JoinByCodeForm`, recent room quick-rejoin).
  4. Build Lobby (`ShareLinkBar` with copy link + copy code + QR modal, `SettingsPanel`, `TokenPicker`, `BotControls`, `Ready/Start` bar).
  5. Build `11×11` `MonopolyBoard` (`BoardSpace` for all 40 tiles, owner bars, `1–4` houses / hotel pips, `M` mortgage badge, animated `PlayerToken` hopping, Jail inner/outer positioning).
  6. Build `CenterHub` (dice animation, Roll/Buy/Tax/Jail controls, Chance/Community Chest card reveal).
  7. Build Modals & Drawers: `AuctionModal`, `TradeBuilderModal`, `PropertyDrawer` (build/sell/mortgage), `DebtModal`, `GameOverModal`, `PlayersRail`, and `ActivityChatPanel`.
  8. Add Web Audio SFX (mutable) and attach all `data-testid` attributes specified in `docs/06-ui-ux-and-board-design.md`.
- **Exit Gate:** `pnpm --filter @monopoly/web build && pnpm --filter @monopoly/web typecheck` succeeds cleanly; Storybook/component smoke tests pass.

---

### Phase 4 — AI Bot Engine (`apps/server/src/bots`)
- **Assigned Agent:** `bot-agent`
- **Must Read:** `docs/01-monopoly-domain-and-rules.md`, `docs/04-data-models-and-board-spec.md`, `docs/05-realtime-protocol-and-room-sync.md`
- **Depends On:** Phase 1 (`@monopoly/shared`); integrates with Phase 2 (`RoomManager`)
- **Tasks:**
  1. Implement deterministic bot decision policy (`computeBotAction(gameState, botPlayerId, settings)`):
     - **Buying:** `EASY` buys randomly above cash floor; `BALANCED` buys properties when `cash - price >= reserve` (higher priority for completing color monopolies or Orange/Red/Railroads).
     - **Auctions:** Bids up to `maxValuation` (e.g., `1.1×` price normally, `1.5×` if completing a monopoly), respecting cash reserve.
     - **Jail:** Pays `$50` early-game when properties remain unowned; rolls for doubles late-game when opponent monopolies are dangerous.
     - **Building:** Even-builds highest-ROI monopolies (`Orange`, `Red`, `Light Blue`) up to 3 houses while keeping cash buffer.
     - **Debt Liquidation:** Mortgages non-monopoly singletons first, then utilities/railroads, then sells houses evenly before declaring bankruptcy.
     - **Trades:** Evaluates incoming trades by net asset + monopoly-completion heuristic; rejects lopsided offers.
  2. Wire bot turn loop into `RoomManager` with realistic human-readable pacing (`600ms–1100ms` delay between actions) and `botTakeoverOnDisconnect` support.
  3. Run a **100-game bot-vs-bot headless simulation test** verifying zero infinite loops, zero unhandled exceptions, and clean `GAME_OVER` termination.
- **Exit Gate:** 100-game headless fuzz simulation completes cleanly in `< 10s` with 100% valid state transitions.

---

### Phase 5 — Full-Stack Integration & Polish
- **Assigned Agents:** `coordinator`, `backend-agent`, `frontend-agent`
- **Must Read:** `docs/02-online-benchmark-and-ux.md`, `docs/05-realtime-protocol-and-room-sync.md`, `docs/06-ui-ux-and-board-design.md`
- **Depends On:** Phases 2, 3, 4
- **Tasks:**
  1. Connect `apps/web` to live `apps/server` (Vite proxy `/api` and `/socket.io`).
  2. Verify end-to-end room-link creation, multi-browser join, bots filling empty seats, timers + "+60s Gift", auctions, trades, reconnect after hard refresh, and spectator mode.
  3. Polish mobile responsive viewport (`< 1024px`) and production single-server static serving (`Fastify` serving `apps/web/dist`).
- **Exit Gate:** Manual/scripted smoke run of full game from room creation to victory succeeds without console or server errors.

---

### Phase 6 — End-to-End QA & Verification (`e2e/`)
- **Assigned Agent:** `qa-agent`
- **Must Read:** `docs/01-monopoly-domain-and-rules.md`, `docs/05-realtime-protocol-and-room-sync.md`, `docs/06-ui-ux-and-board-design.md`
- **Depends On:** Phase 5
- **Tasks:**
  1. Write Playwright multi-context E2E tests (`e2e/specs/`):
     - **Room Link Flow:** Browser A creates room → copies `/room/:code` link → Browser B & C open link → pick tokens → Host starts game.
     - **Gameplay & Auction:** Player A declines property → Auction opens on all 3 browsers → B & C bid → timer/pass resolves ownership.
     - **Trade & Building:** Two players trade to complete a Brown/Light Blue set → owner builds houses evenly → opponent lands and pays updated rent.
     - **Reconnect Resilience:** Player B closes tab / reloads `/room/:code` mid-turn → seamlessly restores seat, cash, and active action prompt.
     - **Spectator Mode:** Browser D opens `/room/:code` after game start → views live board without action buttons.
  2. Verify full workspace suite: `pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e`.
- **Exit Gate:** All unit, integration, simulation, and Playwright multi-tab E2E tests pass 100%.

---

## 3. Agent Handoff Checklist (Summary)

Before any agent declares their phase complete, verify:
1. **No schema drift:** Types come solely from `@monopoly/shared`.
2. **All tests pass:** Zero skipped tests, zero relaxed assertions.
3. **Rule fidelity:** Verified against `docs/01-monopoly-domain-and-rules.md`.
4. **Room-link reliability:** Tested with real `/room/:code` URLs and hard page refreshes.
