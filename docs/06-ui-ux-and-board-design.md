# 06 — UI/UX & Interactive Board Design Specification

This document guides `frontend-agent` (and `qa-agent` for E2E selectors) on layout, visual hierarchy, board geometry, responsive breakpoints, and interactive modals.

---

## 1. Visual Identity & Ergonomics

- **Theme:** Tactile Modern Tabletop — classic pale-mint/parchment board surface (`#DCEAD7` or warm ivory `#F4F1EA`) framed inside a dark slate table backdrop (`#0F172A`), giving high contrast for color groups, player badges, and crisp typography.
- **No Scrolling During Active Desktop Play:** The entire game table (`Top Bar` + `Players Rail` + `Square Board` + `Action/Chat Sidebar`) fits cleanly inside `100dvh` on desktop (`>= 1024px`).
- **Colorblind-Safe Indicators:** Every property group pairs its color band with a short group tag or icon in tooltips/drawers, and ownership bars include the player's initial/avatar badge.

---

## 2. Screen Flow & Routes

### 2.1 Home Page (`/`)
- **Hero Card (Centered, clean):**
  - **"Create Room" Tab:** Nickname input, Token selector (8 classic tokens), quick preset (`Official Rules` vs `Fast House Rules`), CTA button **"Create & Get Share Link"**.
  - **"Join Room" Tab:** 6-character code input (auto-uppercase, paste-friendly; accepts full URLs and extracts the code automatically!) + **"Join Room"** button.
- **Recent Active Room Banner:** If `localStorage` has a recent `monopoly:seat:*` entry, offer a 1-click **"Rejoin Room K7M9P2"** banner.

### 2.2 Lobby Screen (`/room/:code` when `status === 'LOBBY'`)
- **Invite Banner (Top):**
  - Full shareable link (`.../room/K7M9P2`) + **"Copy Invite Link"** + **"Copy Code"** + **"Show QR"** button.
- **Left Column — Seat Roster (2–8 slots):**
  - Player cards showing Token icon, Color swatch, Name, `Host` badge, `Bot (Balanced)` badge, `Ready` check, and Kick/Remove button (Host only).
  - Host controls: **"+ Add Bot"** button (with Easy/Balanced selector).
- **Right Column — House Rules & Timers:**
  - Interactive toggles (Host editable, read-only for guests) mapped 1:1 to `RoomSettings` (`Starting Cash`, `Auctions`, `Free Parking Pot`, `Double GO`, `Rent in Jail`, `Turn Timer`, `Time Bank`).
- **Bottom Action Bar:**
  - Non-host: **"Ready / Not Ready"** toggle.
  - Host: **"Start Game"** (enabled when `players.length >= 2`).

---

## 3. Active Game Table Layout (`status === 'IN_PROGRESS'`)

### 3.1 Desktop 3-Column Layout (`>= 1200px`)
```text
┌────────────────────────────────────────────────────────────────────────────┐
│ TOP BAR: Room K7M9P2 | Copy Link | Sound Toggle | Bank: 32H 12Ht | Rules   │
├───────────────┬────────────────────────────────────────┬───────────────────┤
│ PLAYERS RAIL  │          11 × 11 MONOPOLY BOARD        │ RIGHT SIDEBAR     │
│ (260px)       │          aspect-square, h-[calc(100vh  │ (320px)           │
│               │          -72px)] max-w-full            │                   │
│ - Active turn │  ┌────┬──┬──┬──┬──┬──┬──┬──┬──┬──┬────┐│ [Tabs]            │
│   highlight   │  │ FP │  │  │  │  │  │  │  │  │  │GTJ ││ - My Properties   │
│ - Cash & Net  │  ├────┼──┴──┴──┴──┴──┴──┴──┴──┴──┼────┤│ - Activity Log    │
│   Worth       │  │    │                          │    ││ - Room Chat       │
│ - Turn Timer  │  │    │      CENTER HUB          │    ││                   │
│   + TimeBank  │  │    │  - 3D/2D Animated Dice   │    ││ [Quick Actions]   │
│ - "+60s Gift" │  │    │  - Contextual Prompt     │    ││ - Propose Trade   │
│ - Mini-deed   │  │    │    (Buy / Roll / Pay)    │    ││ - Manage Houses   │
│   color dots  │  │    │  - Last Card / Event     │    ││                   │
│ - Jail / Bank-│  ├────┼──┬──┬──┬──┬──┬──┬──┬──┬──┼────┤│                   │
│   rupt badge  │  │JAIL│  │  │  │  │  │  │  │  │  │ GO ││                   │
│               │  └────┴──┴──┴──┴──┴──┴──┴──┴──┴──┴────┘│                   │
└───────────────┴────────────────────────────────────────┴───────────────────┘
```

### 3.2 Mobile / Tablet Layout (`< 1024px`)
- Compact sticky header with active player + cash + turn timer.
- Full-width square board (`w-full aspect-square`) with floating primary CTA pill (`Roll Dice`, `Buy $200`, `Pay Debt`) anchored cleanly below or centered.
- Bottom segmented sheet tabs: **`Players`** | **`Properties`** | **`Trades`** | **`Log & Chat`**.

---

## 4. 11×11 Board Grid Coordinate Mapping

Use CSS Grid with `grid-template-columns: 1.5fr repeat(9, 1fr) 1.5fr;` and `grid-template-rows: 1.5fr repeat(9, 1fr) 1.5fr;`:
- **Corners (`1.5fr × 1.5fr`):**
  - `0 (GO)`: col `11`, row `11`
  - `10 (Jail)`: col `1`, row `11`
  - `20 (Free Parking)`: col `1`, row `1`
  - `30 (Go To Jail)`: col `11`, row `1`
- **Bottom (`1..9`):** row `11`, col `11 - i` (`10..2`)
- **Left (`11..19`):** col `1`, row `11 - (i - 10)` (`10..2`)
- **Top (`21..29`):** row `1`, col `1 + (i - 20)` (`2..10`)
- **Right (`31..39`):** col `11`, row `1 + (i - 30)` (`2..10`)

### 4.1 Token Placement & Collision Offsetting
- When multiple tokens occupy the same space (e.g., 4 players on GO or Jail), render them in a `2×2` or `2×4` micro-grid inside the tile (for Jail space `10`, visually separate **"In Jail" inner orange box** vs **"Just Visiting" outer L-rim**!).
- Animate movement step-by-step across intermediate space indices (`120ms/hop`) using Framer Motion `layoutId` or absolute board percentage coordinates so tokens visibly travel around corners.

---

## 5. Key Interactive Modals & Overlays

1. **Center Action Hub (Always clear & contextual):**
   - `PRE_ROLL` (your turn): Big **"Roll Dice"** button (`Space` shortcut); if in Jail, shows **"Pay $50"**, **"Use Card"**, and **"Roll for Doubles"**.
   - `AWAITING_BUY_DECISION`: Shows Title Deed card preview (all rent tiers) + **"Buy ($200)"** vs **"Auction / Decline"**.
   - `AWAITING_INCOME_TAX_CHOICE`: **"Pay $200"** vs **"Pay 10% ($X)"** (precomputed by server/previewed).
2. **Live Auction Modal:**
   - Displays property deed, current highest bid & bidder badge, live countdown progress bar (`10s` reset on bid), quick-bid buttons (`+$1`, `+$10`, `+$50`, `+$100`), custom bid input, and **"Pass"** button.
3. **Trade Builder Modal:**
   - Two columns (`You Offer` ↔ `You Request`): select recipient player, cash slider/input, clickable property chips (auto-disables properties in color groups that currently have houses, with tooltip *"Sell houses first"*), and Get Out of Jail Free toggles.
   - Incoming Trade Banner/Modal shows exact net property value delta and **Accept / Reject / Counter** buttons.
4. **Property Management Drawer / Modal:**
   - Groups your owned properties by color set. Shows **"Full Monopoly ✓"** badge, `+ Build` / `- Sell` buttons (automatically enabled/disabled per even-build & bank pool rules), and `Mortgage` / `Unmortgage ($X)` buttons.
5. **Debt Resolution Overlay:**
   - Non-dismissible banner/drawer showing `Owed: $X to Player/Bank`, `Current Cash: $Y`, `Shortfall: $Z`, quick access to Sell Houses / Mortgage / Trade, **"Pay Debt"** (enabled once `cash >= owed`), and **"Declare Bankruptcy"** (with confirmation prompt).

---

## 6. Testability (`data-testid` Contract for `qa-agent`)

`frontend-agent` must attach stable `data-testid` attributes to critical interactive elements:
- `create-room-btn`, `join-code-input`, `join-room-btn`, `copy-invite-btn`, `start-game-btn`
- `board-space-{0..39}`, `player-token-{playerId}`
- `roll-dice-btn`, `buy-property-btn`, `decline-property-btn`, `end-turn-btn`
- `auction-modal`, `auction-bid-btn-{amount}`, `auction-pass-btn`
- `trade-open-btn`, `trade-submit-btn`, `trade-accept-btn`, `trade-reject-btn`
- `debt-pay-btn`, `bankrupt-btn`
