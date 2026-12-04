# Mega 04 — Mega Monopoly Agent Implementation Plan & Document Referral Matrix

This document breaks down the implementation of **Mega Monopoly (`GameMode = 'MEGA'`)** across our 6-agent AI team (`coordinator`, `engine-agent`, `backend-agent`, `frontend-agent`, `bot-agent`, `qa-agent`), keeping Classic Monopoly 100% regression-free.

---

## 1. Document Referral Matrix for Mega Monopoly

| Document | `coordinator` | `engine-agent` | `backend-agent` | `frontend-agent` | `bot-agent` | `qa-agent` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| [AGENTS.md](../../AGENTS.md) | **Required** | **Required** | **Required** | **Required** | **Required** | **Required** |
| [docs/01-monopoly-domain-and-rules.md](../01-monopoly-domain-and-rules.md) | Reference | **Required** | Reference | Reference | **Required** | Reference |
| [docs/04-data-models-and-board-spec.md](../04-data-models-and-board-spec.md) | Reference | **Required** | **Required** | **Required** | **Required** | Reference |
| [docs/mega/01-mega-domain-and-rules.md](./01-mega-domain-and-rules.md) | **Required** | **Required** | Reference | Reference | **Required** | **Required** |
| [docs/mega/02-mega-data-models-and-board-spec.md](./02-mega-data-models-and-board-spec.md) | Reference | **Required** | **Required** | **Required** | **Required** | **Required** |
| [docs/mega/03-mega-3d-board-and-ux.md](./03-mega-3d-board-and-ux.md) | Reference | — | Reference | **Required** | — | **Required** |
| [docs/mega/04-mega-agent-implementation-plan.md](./04-mega-agent-implementation-plan.md) | **Required** | **Required** | **Required** | **Required** | **Required** | **Required** |

---

## 2. Dependency Graph & Phased Execution

```text
Phase M1 (engine-agent)
  packages/shared: Dual-mode types, 81 spaces (Heptagon 0-55 + Pentagon 56-80),
  43 modern cities, 12 tokens, 3-dice RNG, Skyscrapers/Depots, Stocks, Cards, Teams
          │
          ├───────────────────────────┬───────────────────────────┐
          ▼                           ▼                           ▼
Phase M2 (backend-agent)    Phase M3 (frontend-agent)   Phase M4 (bot-agent)
  apps/server: 12-seat        apps/web: Mode selector,    12-player Mega Bot
  lobby, teams, action        3D Heptagon + Pentagon      policy (3 dice, bridges,
  hand sanitization,          board + 3-dice + Bridges    stocks, cards, teams)
  new mega:* intents          + Stocks/Cards/Team HUD     + 50-game 12-bot sim
          │                           │                           │
          └───────────────────────────┴───────────────────────────┘
                                      │
                                      ▼
                           Phase M5 (qa-agent)
               Mega unit tests + 12-player simulation + Playwright E2E
```

---

## 3. Detailed Phase Assignments

### Phase M1 — Shared Mega Engine (`engine-agent`)
- **Owns:** `packages/shared/src/mega/**` + `GameMode` union updates in `src/types/` & `src/schemas/`.
- **Deliverables:**
  1. Extend `TOKEN_IDS` to 12 tokens (`TOP_HAT`..`CAT` + `ROCKET`, `DIAMOND`, `CROWN`, `TRAIN_ENGINE`).
  2. Encode `MEGA_BOARD_SPACES` (`0–80`: 56 Outer Heptagon + 25 Inner Pentagon with all 43 modern cities), `MEGA_DISTRICTS` (`13` districts), `TRANSIT_BRIDGE_PAIRS` (`5` pairs), `MEGA_ACTION_CARDS`, and `MEGA_MARKET_EVENTS`.
  3. Implement pure Mega reducer `applyMegaAction()` handling 3-dice rolls (`2d6 + MegaDie`), Triples teleport, 5-bridge Heptagon ↔ Pentagon crossing, Bus Tickets, Skyscrapers (`houses = 6`), Transit Depots, District Stocks + Dividends, Action Cards, Market Events, Teams zero-rent/shared-monopoly logic, Central Mega Vault, and 3 win conditions.
  4. Write Vitest suite verifying all Mega mechanics + zero regressions on existing Classic tests.
- **Exit Gate:** `npm test -w @monopoly/shared && npm run typecheck -w @monopoly/shared` passes 100%.

### Phase M2 — Mega Multiplayer Server (`backend-agent`)
- **Owns:** `apps/server/src/**` (excluding `src/bots/**`).
- **Deliverables:**
  1. Support `mode: 'CLASSIC' | 'MEGA'` in `POST /api/rooms` and `lobby:update_settings` (allowing `maxPlayers` up to `12` in Mega Mode).
  2. Add `lobby:assign_team` and all `mega:*` socket handlers (`mega:choose_ring_bridge`, `mega:use_bus_ticket`, `mega:teleport_triples`, `mega:build_skyscraper`, `mega:build_depot`, `mega:buy_stock`, `mega:play_action_card`).
  3. Update `sanitizeRoomForClient()` so each player receives only their own `actionHand` and only `actionCardCount` for opponents.
  4. Update `cryptoRng` with `rollMegaDie()`.
- **Exit Gate:** `npm test -w @monopoly/server && npm run typecheck -w @monopoly/server` passes 100%.

### Phase M3 — 3D Heptagon + Pentagon Board & Mega HUD (`frontend-agent`)
- **Owns:** `apps/web/src/**`.
- **Deliverables:**
  1. Add `Classic` vs `Mega (12P · Heptagon+Pentagon · 3 Dice)` mode selector on [HomePage.tsx](../../apps/web/src/pages/HomePage.tsx) and team assignment UI in [LobbyView.tsx](../../apps/web/src/pages/LobbyView.tsx).
  2. Build `MegaBoard3DScene.tsx` + `megaBoardGeometry.ts` rendering the 7-sided Outer Heptagon (`0–55`), elevated 5-sided Inner Pentagon (`56–80`), 5 glowing Transit Bridges, Central Mega Vault, 3-Dice (`2d6 + MegaActionDie3D`), Skyscrapers, and Transit Depots.
  3. Add interactive click-to-teleport mode for Triples, Bus Ticket bar, District Stock Market tab, Secret Action Card hand tab, Active Market Event top banner, and compact 12-player `PlayersRail`.
- **Exit Gate:** `npm run build -w @monopoly/web` passes with 0 TS errors and 0 `impeccable detect` findings.

### Phase M4 — Mega AI Bot Engine (`bot-agent`)
- **Owns:** `apps/server/src/bots/**`.
- **Deliverables:**
  1. Implement `computeMegaBotAction()` handling Bridge crossings, Bus Tickets, Triples teleport targeting, Skyscraper & Depot ROI, District Stock investing, Action Card usage (`Rent Shield`, `Double Rent`, `Sly Deal`), and team-aware trading/rent logic.
  2. Run a **50-game 12-bot Mega simulation** verifying clean termination across `LAST_STANDING`, `WEALTH_TARGET`, and `TURN_CAP` with zero infinite loops.
- **Exit Gate:** Simulation + server tests pass 100%.

### Phase M5 — Multi-Browser Mega QA (`qa-agent`)
- **Owns:** `e2e/specs/**`.
- **Deliverables:**
  1. Playwright E2E spec creating a Mega room, adding bots up to 12 seats, rolling 3 dice, crossing a Transit Bridge / buying district stock, and verifying Classic Mode still passes 5/5 existing tests.
- **Exit Gate:** `npm run typecheck && npm test && npx playwright test` passes 100%.
