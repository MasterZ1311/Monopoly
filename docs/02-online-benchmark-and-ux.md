# 02 — Online Playable Sites Benchmark & Room-Link UX

This document synthesizes UX, multiplayer, and room-sharing patterns from leading browser board game platforms—most notably **Richup.io** (browser Monopoly), **Colonist.io** (browser Catan), and **Board Game Arena (BGA)**—and translates them into concrete product requirements for our multiplayer Monopoly app.

---

## 1. Competitive Benchmark Summary

| Capability | Richup.io | Colonist.io | Our Target Implementation |
| :--- | :--- | :--- | :--- |
| **Sign-up Friction** | Zero sign-up; enter nickname & play | Optional login; guest join via link | **Zero-friction guest play:** nickname + token color/avatar; optional room password |
| **Joining Friends** | "Create Room" → copy shareable URL / code | Custom lobby URL shared with friends | **6-char Room Code (`K7M9P2`) + `/room/K7M9P2` URL** + 1-click Copy Invite + QR code |
| **House Rules** | Extensive lobby toggles (starting cash, auction, Free Parking, rent in jail, timers) | Map/rule presets in host panel | **Host-configurable `RoomSettings`** locked when game starts, visible to all in lobby |
| **Turn Speed & AFK** | Base turn timer + personal Time Reserve + "+1 min" gift button from opponents | Turn timer with auto-roll/end | **Turn Timer + Refilling Time Bank + "+60s Gift" + Auto-Action/Kick on multi-timeout** |
| **Auction UX** | Automatic live bidding bar when property is declined | N/A | **Live multi-player Auction Modal** with quick-bid chips (`+$1`, `+$10`, `+$50`), Pass, and anti-snipe reset |
| **Trading UX** | Interactive two-sided asset selector + anti-dumping protection | Resource trade matrix + counter-offers | **Two-sided Trade Builder** (cash, deeds, Jail cards) + counter-offer + anti-kingmaking debt guard |
| **Bots** | Add AI bots in lobby or fill empty slots | Bot fill-in & disconnect replacement | **Server-side Bots** (add in lobby; optional bot takeover if human disconnects past grace window) |
| **Reconnection** | Refresh/drop reconnects into active seat | Reconnect to active game by session | **`playerToken` in `localStorage`** keyed per room code; instant full-state hydration |

---

## 2. Room Code & Shareable Weblink User Journey

The core promise of the app is: **"Send one link (or 6-character code) to friends and start playing in under 15 seconds."**

### 2.1 Creating & Sharing a Room
1. User lands on `/` → clicks **"Create Private Room"** (or **"Quick Play vs Bots"**).
2. Server generates a unique, unambiguous 6-character alphanumeric code using the alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (omits `0/O`, `1/I/L` to prevent human misreading).
3. Host enters their nickname, picks a board token, and is redirected to `/room/K7M9P2`.
4. The Lobby prominently displays:
   - **Shareable Link:** `https://<host>/room/K7M9P2` with a **Copy Link** button (copies URL + shows toast `"Invite link copied!"`).
   - **Room Code Badge:** `K7M9P2` with click-to-copy for voice-chat callouts.
   - **Optional QR Code** popover for friends joining from mobile phones in the same physical room.

### 2.2 Joining via Link or Code
- **Via Direct Link (`/room/K7M9P2`):**
  - Frontend immediately calls `GET /api/rooms/K7M9P2` to check room status (`LOBBY`, `IN_PROGRESS`, `FINISHED`, or `404`).
  - **If browser already holds a valid `playerToken` for `K7M9P2`:** Automatically reconnects the player into their seat (`room:rejoin`) without prompting!
  - **If `LOBBY` and seats `< maxPlayers`:** Prompts only for **Nickname + Token choice** (pre-filled from last used nickname in `localStorage`), then joins the lobby live.
  - **If `IN_PROGRESS` and no matching `playerToken`:** Offers **"Join as Spectator"** (read-only live board + chat) unless an unclaimed/disconnected human slot is explicitly opened by the host.
- **Via Home Page Code Input:**
  - User types `k7m9p2` (case-insensitive, auto-uppercased, whitespace stripped) → navigates to `/room/K7M9P2`.

---

## 3. Online Gameplay Polish (Lessons from Richup.io & BGA)

### 3.1 Preventing Stalled Games (Turn Clock + Time Bank)
Online Monopoly games frequently stall when one player goes AFK or takes too long negotiating:
- **Turn Timer (`turnTimerSeconds`, e.g., 60s):** Active during `PRE_ROLL`, `AWAITING_BUY_DECISION`, and `DEBT_RESOLUTION`.
- **Personal Time Bank (`timeBankSeconds`, e.g., 120s):** Once the base turn timer hits `0`, the player automatically draws from their reserve Time Bank. Completing a turn before the base timer expires restores `+10s` to the Time Bank (capped at `timeBankSeconds`).
- **"+1 min" Gift Button:** Any other active player can click **"Gift +60s"** once per turn when an opponent is legitimately working out a complex trade.
- **Timeout Resolution (Deterministic Fallback):**
  - Timeout during `PRE_ROLL`: Server auto-rolls dice for the player (if in Jail with 3rd turn, auto-pays `$50` or rolls).
  - Timeout during `AWAITING_BUY_DECISION`: Server auto-declines purchase → triggers Auction (or ends turn if auctions disabled).
  - Timeout during `TURN_END_READY`: Server auto-ends turn.
  - Timeout during `DEBT_RESOLUTION`: Server auto-liquidates? **No**—to avoid ruining a player's strategy unexpectedly, after base + bank expire, trigger a `15s` grace countdown; if still unresolved, declare bankruptcy (or convert to Bot if `botTakeoverOnDisconnect` is enabled).
  - **Consecutive AFK Counter:** 2 consecutive fully timed-out turns mark the player AFK and allow host vote-kick or bot takeover.

### 3.2 Fast Pacing & Clarity on the Board
- **Dice & Hop Animation Budget:** Keep dice roll (`~600ms`) + step-by-step token hop (`~120ms` per space) snappy so moving 10 spaces takes `< 1.8s` total. Never block server state with long animations; render animations smoothly from `game:dice_rolled` events while keeping UI responsive.
- **Instant Visual Ownership:** Every owned property displays a crisp owner-colored bar/dot and mortgage badge (`M`) directly on its board edge, plus `1–4` green house pips or `1` red hotel icon.
- **Unified Activity Feed + Chat:** Right-hand/drawer feed separates **Game Events** (dice rolls, rents paid, cards drawn, trades accepted) from **Player Chat** (with optional filter toggle) so players never miss *"Alice paid $450 rent to Bob on Illinois Ave"*.
- **Sound Cues (Mutable):** Subtle Web Audio / sound effects for dice clatter, cash chime, auction bid tick, jail bars slam, and "Your Turn!" chime (with global mute toggle in top bar).

### 3.3 Host & Room Moderation
- **Host Privileges in Lobby:** Edit `RoomSettings`, add/remove Bots (`Easy` / `Balanced`), kick a lobby player, reorder or randomize seats, click **Start Game** (requires `>= 2` players).
- **Host Migration:** If the host leaves during Lobby or active play, the server automatically promotes the next connected human player in seat order to Host and emits `room:updated`.
- **Room Expiration / Cleanup:**
  - Empty lobbies expire after `15 minutes`.
  - Finished games stay viewable for `30 minutes` before archiving/eviction.
  - Active games with all humans disconnected expire after `2 hours` (configurable).
