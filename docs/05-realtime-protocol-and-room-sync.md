# 05 — Realtime Protocol, REST API & Room-Link Synchronization

This document specifies all HTTP endpoints, shareable room-link routing, WebSocket (Socket.IO) events, error codes, and reconnection semantics between `apps/web` and `apps/server`.

---

## 1. Room-Link & HTTP REST API

### 1.1 Shareable URL Convention
- **Home Page:** `/`
- **Room Link:** `/room/:code` (e.g., `https://monopoly.example.com/room/K7M9P2`)
- Room codes are normalized (`code.trim().toUpperCase()`).

### 1.2 REST Endpoints

| Method & Path | Purpose | Request Body | Response (`200` / `201`) |
| :--- | :--- | :--- | :--- |
| `GET /health` | Liveness & DB check | — | `{ ok: true, activeRooms: number }` |
| `POST /api/rooms` | Create a new room & assign creator as Host | `{ hostName: string, token: TokenId, settings?: Partial<RoomSettings> }` | `{ code: string, shareUrl: string, playerId: string, playerToken: string, room: PublicRoomView }` |
| `GET /api/rooms/:code` | Pre-flight room check when opening `/room/:code` | — | `{ exists: true, status: RoomStatus, playerCount: number, maxPlayers: number, availableTokens: TokenId[], settings: RoomSettings }` (or `404 { exists: false }`) |

> **Why `POST /api/rooms` returns `playerId` + `playerToken`:** The host immediately saves `{ playerId, playerToken }` in `localStorage.setItem('monopoly:seat:' + code, ...)` and navigates to `/room/:code`, where the WebSocket automatically authenticates via `room:rejoin`.

---

## 2. WebSocket Connection & Handshake Flow

### 2.1 Transport & Auth
- Connect to Socket.IO at server origin with `transports: ['websocket', 'polling']`.
- A socket is unauthenticated until it emits `room:join`, `room:rejoin`, or `room:spectate` with an acknowledgment callback `(res: AckResponse) => void`.

### 2.2 Join / Rejoin / Spectate Events (Client → Server)

| Event Name | Payload | Behavior & Ack Response |
| :--- | :--- | :--- |
| `room:join` | `{ code: string, name: string, token: TokenId }` | Allowed when `status === 'LOBBY'` and `!isFull` and token not taken. Creates player, emits `room:snapshot` to room, returns `{ ok: true, playerId, playerToken, room }`. |
| `room:rejoin` | `{ code: string, playerId: string, playerToken: string }` | Verifies `playerSecrets[playerId] === playerToken`. Marks `connected = true`, `disconnectedAt = null`, joins socket room, returns `{ ok: true, playerId, room }` and broadcasts `room:player_presence`. |
| `room:spectate` | `{ code: string }` | Joins socket room as read-only spectator (`spectatorId = null`). Receives `room:snapshot` and live updates; all gameplay intents rejected with `FORBIDDEN_SPECTATOR`. |

### 2.3 Reconnection & Disconnect Lifecycle
1. On `socket.disconnect`:
   - If room is in `LOBBY`: wait `15s` grace period; if still disconnected, remove player (and migrate Host if needed).
   - If room is `IN_PROGRESS`: mark `player.connected = false`, `disconnectedAt = Date.now()`, broadcast `room:player_presence`.
   - Turn timers continue running (or if `settings.botTakeoverOnDisconnect === true`, after `45s` disconnected, bot AI temporarily plays their turns until they reconnect!).
2. When the user refreshes the browser or clicks the room link again on the same device:
   - Frontend reads `localStorage['monopoly:seat:' + code]`, sends `room:rejoin`, and immediately recovers the exact seat, cash, properties, and any open Buy/Auction/Debt/Trade prompt.

---

## 3. Complete Client → Server Intent Catalog

Every gameplay intent (except lobby/chat) uses the envelope:
```ts
interface ActionEnvelope<T = Record<string, unknown>> {
  actionId: string; // Client-generated UUID for idempotency
  expectedVersion?: number;
  payload: T;
}
```
And every server acknowledgment returns:
```ts
type AckResponse<T = { stateVersion: number }> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message: string };
```

### 3.1 Lobby Intents
| Event | Payload | Who Can Call |
| :--- | :--- | :--- |
| `lobby:update_settings` | `{ settings: Partial<RoomSettings> }` | Host only (`LOBBY`) |
| `lobby:select_token` | `{ token: TokenId }` | Any lobby player |
| `lobby:toggle_ready` | `{ ready: boolean }` | Any non-host lobby player |
| `lobby:add_bot` | `{ difficulty: 'EASY' \| 'BALANCED', name?: string }` | Host only (`LOBBY`) |
| `lobby:remove_player` | `{ targetPlayerId: string }` | Host only (`LOBBY`) |
| `lobby:start_game` | `{}` | Host only (`LOBBY`, `>= 2` players) |

### 3.2 Gameplay Intents (`IN_PROGRESS`)
| Event | Payload | Valid TurnPhase / Rules |
| :--- | :--- | :--- |
| `game:roll_dice` | `{}` | Active player in `PRE_ROLL` or `AWAITING_UTILITY_ROLL` |
| `game:choose_income_tax` | `{ choice: 'FLAT_200' \| 'TEN_PERCENT' }` | Active player in `AWAITING_INCOME_TAX_CHOICE` |
| `game:buy_property` | `{}` | Active player in `AWAITING_BUY_DECISION` with `cash >= price` |
| `game:decline_property` | `{}` | Active player in `AWAITING_BUY_DECISION` → starts `AUCTION` (or ends if disabled) |
| `auction:bid` | `{ amount: number }` | Any `activeBidderId` in `AUCTION` with `amount > highestBid && amount <= cash` |
| `auction:pass` | `{}` | Any `activeBidderId` in `AUCTION` |
| `build:house` | `{ spaceIndex: number }` | Property owner during `PRE_ROLL`, `TURN_END_READY`, or `DEBT_RESOLUTION`? (No building during debt) |
| `build:sell_house` | `{ spaceIndex: number }` | Property owner during `PRE_ROLL`, `TURN_END_READY`, or `DEBT_RESOLUTION` |
| `property:mortgage` | `{ spaceIndex: number }` | Property owner during `PRE_ROLL`, `TURN_END_READY`, or `DEBT_RESOLUTION` |
| `property:unmortgage` | `{ spaceIndex: number }` | Property owner during `PRE_ROLL` or `TURN_END_READY` |
| `jail:pay_fine` | `{}` | Active player in `PRE_ROLL` with `inJail === true` and `cash >= 50` |
| `jail:use_card` | `{ deck: 'CHANCE' \| 'COMMUNITY_CHEST' }` | Active player in `PRE_ROLL` with `inJail === true` and matching card |
| `trade:propose` | `{ toPlayerId: string, offer: TradeBundle, request: TradeBundle }` | Active (non-bankrupt) player |
| `trade:respond` | `{ tradeId: string, decision: 'ACCEPT' \| 'REJECT' \| 'CANCEL' }` | Recipient (`ACCEPT`/`REJECT`) or Proposer (`CANCEL`) |
| `debt:pay` | `{}` | Debtor in `DEBT_RESOLUTION` once `cash >= amountOwed` |
| `debt:declare_bankruptcy` | `{}` | Debtor in `DEBT_RESOLUTION` |
| `turn:end` | `{}` | Active player in `TURN_END_READY` |
| `timer:gift_time` | `{ targetPlayerId: string }` | Any other connected non-bankrupt player (once per turn) |
| `chat:send` | `{ text: string }` | Any connected player or spectator (max 240 chars) |

---

## 4. Complete Server → Client Event Catalog

| Event Name | Payload | Purpose |
| :--- | :--- | :--- |
| `room:snapshot` | `{ room: PublicRoomView }` | Full authoritative room + game state on join, reconnect, or major phase transition |
| `room:player_presence` | `{ playerId: string, connected: boolean }` | Lightweight online/offline dot update |
| `game:state_sync` | `{ stateVersion: number, game: PublicGameView, players: PublicPlayerView[] }` | Broadcast after every valid engine mutation |
| `game:dice_rolled` | `{ playerId: string, d1: number, d2: number, fromPos: number, toPos: number, passedGo: boolean, reason: string }` | Drives dice + token hop animation on clients |
| `game:card_drawn` | `{ playerId: string, card: CardDefinition }` | Triggers Chance / Community Chest card reveal modal |
| `auction:updated` | `{ auction: AuctionState }` | Low-latency auction timer & highest-bid updates |
| `trade:updated` | `{ trade: TradeOffer }` | Notify participants & show trade toast/badge |
| `chat:message` | `{ id: string, senderId: string \| null, senderName: string, text: string, timestamp: number }` | Live room chat feed |
| `game:over` | `{ winnerId: string, standings: Array<{ playerId: string, netWorth: number, bankrupt: boolean }> }` | Triggers victory celebration & stats screen |
| `game:error` | `{ code: ErrorCode, message: string }` | Out-of-band server notice (e.g., rate limit) |

---

## 5. Standard Error Codes

- `ROOM_NOT_FOUND` — Room code does not exist or expired.
- `ROOM_FULL` — Max players reached.
- `GAME_ALREADY_STARTED` — Attempted `room:join` after game started.
- `TOKEN_TAKEN` — Requested board token already claimed in lobby.
- `INVALID_TOKEN` — `playerToken` mismatch on `room:rejoin`.
- `NOT_YOUR_TURN` — Action restricted to `currentPlayerId`.
- `INVALID_PHASE` — Action disallowed in current `TurnPhase`.
- `INSUFFICIENT_FUNDS` — Not enough cash for buy, bid, unmortgage, or house.
- `RULE_VIOLATION` — Even-build violation, bank housing shortage, mortgaged group, or invalid trade asset.
- `DUPLICATE_ACTION` — Idempotency key already processed.
