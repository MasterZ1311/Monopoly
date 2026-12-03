# Multiplayer Monopoly — Specification & Agent Build Blueprint

A complete engineering specification and AI-agent execution plan for building an online multiplayer **Monopoly** web game playable in shared rooms via **room code or shareable URL**.

---

## Documentation Index

1. **[AGENTS.md](./AGENTS.md)** — Team roster, document referral matrix (which agent reads what), architectural invariants, and handoff protocol.
2. **[01 — Monopoly Domain & Rules Analysis](./docs/01-monopoly-domain-and-rules.md)** — Complete 40-space board topology, rent/cost tables, all 16 Chance & 16 Community Chest cards, turn FSM, auctions, building limits, mortgages, trading, jail, and bankruptcy rules.
3. **[02 — Online Playable Sites Benchmark & UX](./docs/02-online-benchmark-and-ux.md)** — Analysis of Richup.io, Colonist.io, and digital tabletop patterns: room links, configurable house rules, turn clocks, time banks, bots, reconnects, and anti-abuse safeguards.
4. **[03 — System Architecture & Tech Stack](./docs/03-architecture-and-tech-stack.md)** — Monorepo layout (`packages/shared`, `apps/server`, `apps/web`), server-authoritative state machine, WebSocket & persistence architecture, security, and RNG.
5. **[04 — Canonical Data Models & Board Spec](./docs/04-data-models-and-board-spec.md)** — TypeScript interfaces, `RoomState` / `GameState` schemas, `TurnPhase` states, and machine-ready JSON definitions for all 40 spaces and 32 cards.
6. **[05 — Realtime Protocol & Room Sync](./docs/05-realtime-protocol-and-room-sync.md)** — REST endpoints, shareable `/room/:code` lifecycle, WebSocket client intents, server events, reconnection handshake, and versioned sync.
7. **[06 — UI/UX & Interactive Board Design](./docs/06-ui-ux-and-board-design.md)** — Responsive desktop & mobile layout, 11×11 board geometry, center action hub, auction bar, trade builder, property drawer, and accessibility.
8. **[07 — AI Agent Implementation Plan](./docs/07-agent-implementation-plan.md)** — Phase 0–6 execution roadmap, per-agent prompts/deliverables, parallel workstreams, dependencies, and verification gates.

---

## Quick Start for Agents

1. Read **`AGENTS.md`** to identify your role and required reading list.
2. Review **`docs/07-agent-implementation-plan.md`** to locate your assigned Phase and dependencies.
3. Build and verify against the contracts in **`docs/04-data-models-and-board-spec.md`** and **`docs/05-realtime-protocol-and-room-sync.md`**.
