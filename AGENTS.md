# AGENTS.md — Multiplayer Monopoly AI Engineering Team Guide

This repository contains the complete specification, domain analysis, architecture, and phased implementation plan for building an **online multiplayer Monopoly web application** where players join and play together in the same room via a **short room code or shareable web link** (inspired by Richup.io and Colonist.io).

> **Rule #1 for every AI Agent:** Do not invent Monopoly rules, rent numbers, socket event names, or state shapes from memory. Always read your assigned documents in `docs/` first and treat `packages/shared` as the single source of truth once Phase 1 is complete.

---

## 1. Agent Team Roster

| Agent ID | Role | Primary Ownership |
| :--- | :--- | :--- |
| **`coordinator`** | Tech Lead / Architect | Monorepo scaffolding, CI/lint/typecheck gates, cross-package contract reviews, merge integration |
| **`engine-agent`** | Game Rules & State Machine Engineer | `packages/shared` — 40-space board data, card decks, pure deterministic reducer/FSM, unit & fuzz tests |
| **`backend-agent`** | Multiplayer Server & Room Sync Engineer | `apps/server` — REST room creation, WebSocket/Socket.IO gateway, room lifecycle, timers, reconnect tokens, persistence |
| **`frontend-agent`** | Board UI & Interaction Engineer | `apps/web` — Landing/Room-Link flow, Lobby, 11×11 Board, Tokens, Modals (Auction, Trade, Jail, Debt), Responsive UX |
| **`bot-agent`** | AI Opponent & Simulation Engineer | `packages/shared` / `apps/server` bot strategy module — automated bots for empty seats or disconnected players |
| **`qa-agent`** | Verification & E2E Test Engineer | Full rule-matrix tests, multi-client WebSocket integration tests, Playwright multi-tab room-link E2E suite |

---

## 2. Document Referral Matrix (What Each Agent Must Read)

Every agent **MUST** read the documents marked **Required** before writing any code, and consult **Reference** documents when integrating across boundaries.

| Document | `coordinator` | `engine-agent` | `backend-agent` | `frontend-agent` | `bot-agent` | `qa-agent` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| [README.md](./README.md) | **Required** | Reference | Reference | Reference | Reference | Reference |
| [docs/01-monopoly-domain-and-rules.md](./docs/01-monopoly-domain-and-rules.md) | Reference | **Required** | Reference | Reference | **Required** | **Required** |
| [docs/02-online-benchmark-and-ux.md](./docs/02-online-benchmark-and-ux.md) | Reference | Reference | **Required** | **Required** | Reference | **Required** |
| [docs/03-architecture-and-tech-stack.md](./docs/03-architecture-and-tech-stack.md) | **Required** | **Required** | **Required** | **Required** | Reference | **Required** |
| [docs/04-data-models-and-board-spec.md](./docs/04-data-models-and-board-spec.md) | Reference | **Required** | **Required** | **Required** | **Required** | **Required** |
| [docs/05-realtime-protocol-and-room-sync.md](./docs/05-realtime-protocol-and-room-sync.md) | Reference | Reference | **Required** | **Required** | Reference | **Required** |
| [docs/06-ui-ux-and-board-design.md](./docs/06-ui-ux-and-board-design.md) | Reference | — | Reference | **Required** | — | **Required** |
| [docs/07-agent-implementation-plan.md](./docs/07-agent-implementation-plan.md) | **Required** | **Required** | **Required** | **Required** | **Required** | **Required** |

---

## 3. Core Architectural Invariants (Non-Negotiable)

1. **Server-Authoritative State:** Clients never compute dice rolls, card shuffles, rent totals, or balance mutations as truth. Clients send *intents* (e.g., `game:buy_property`); the server validates and runs the shared deterministic engine, then broadcasts the updated state.
2. **Pure Deterministic Game Engine:** All game rules live in `packages/shared` as pure functions `(state, action, rng) => { nextState, events }`. Zero network, DOM, or `Date.now()` side effects inside the rule engine.
3. **Room-Link First-Class Flow:** Creating a game yields both a short 6-character code (e.g., `K7M9P2`) and a direct URL (`/room/K7M9P2`). Anyone opening the URL lands directly in the lobby (or mid-game spectator/rejoin screen) without mandatory account registration.
4. **Resilient Reconnection:** Every seat is bound to a server-issued `playerToken` stored in the browser's `localStorage` keyed by `roomCode`. Page refreshes or brief disconnects restore the player to their exact seat and active turn/prompt.
5. **No Silent Rule Shortcuts:** Auctions, even-building limits, 32-house / 12-hotel bank pool limits, 10% unmortgage interest, 3-doubles-to-Jail, and bankruptcy asset liquidation MUST follow `docs/01-monopoly-domain-and-rules.md` unless explicitly overridden by a lobby `RoomSettings` toggle.

---

## 4. Handoff & Verification Protocol

- **Before starting a phase:** Read the phase entry criteria and required docs in `docs/07-agent-implementation-plan.md`.
- **During implementation:** Keep changes scoped to your package/app. Do not duplicate types between `server` and `web`—import them from `@monopoly/shared`.
- **Before marking a task done:** Run typecheck, unit tests, and integration tests for your scope and verify zero regressions.
