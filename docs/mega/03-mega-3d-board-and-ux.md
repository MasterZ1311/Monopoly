# Mega 03 — Concentric Heptagon + Pentagon 3D Board & 12-Player UX Spec

This document specifies the 3D dual-polygon geometry, 3-dice visuals, Skyscraper/Depot meshes, and compact 12-player HUD for **Mega Monopoly** in `apps/web`.

---

## 1. Concentric Heptagon + Pentagon 3D Geometry (`megaBoardGeometry.ts`)

Instead of a square grid, Mega Mode renders a **multi-tier concentric polygon tabletop** centered at `(0, 0, 0)`:

### 1.1 Outer Heptagon (`indices 0–55`, `N = 7`, `R_outer = 11.2`)
- **7 Vertices (`k = 0..6`):**
  ```ts
  angle_k = -Math.PI / 2 + (2 * Math.PI * k) / 7
  vertex_k = [R_outer * Math.cos(angle_k), R_outer * Math.sin(angle_k)]
  ```
- Each corner (`0, 8, 16, 24, 32, 40, 48`) sits on `vertex_k`.
- Between `vertex_k` and `vertex_{(k+1)%7}`, the `7` edge spaces (`k*8 + 1` through `k*8 + 7`) sit evenly spaced along the straight heptagon edge, rotated perpendicular to the edge normal so every city title faces inward toward the center!

### 1.2 Inner Pentagon (`indices 56–80`, `N = 5`, `R_inner = 5.6`, Elevated `y = BOARD_TOP_Y + 0.16`)
- **5 Vertices (`m = 0..4`):**
  ```ts
  angle_m = -Math.PI / 2 + (2 * Math.PI * m) / 5
  vertex_m = [R_inner * Math.cos(angle_m), R_inner * Math.sin(angle_m)]
  ```
- The 5 VIP Hub corners (`56, 61, 66, 71, 76`) sit on `vertex_m`.
- Between `vertex_m` and `vertex_{(m+1)%5}`, the `4` edge spaces sit evenly spaced along each Pentagon edge, rimmed in metallic gold.

### 1.3 Five Glowing Radial Transit Bridges
- Five 3D arched walkways connect the Outer Mega Transit Hubs to the Inner Pentagon VIP Hubs (`4↔56`, `15↔61`, `27↔66`, `39↔71`, `51↔76`).
- Bridges illuminate when a player rolls `RING_SWITCH`, holds a Bus Ticket, or enters `AWAITING_RING_CHOICE`.

### 1.4 Central Pentagon Dice & Mega Vault Arena
- Inside the Inner Pentagon (`r < 3.6`), a sunken circular **3-Dice & Mega Vault Arena** displays the live **Mega Vault Jackpot (`$X,XXX`)** and animates all **3 dice (`2d6` + `MegaActionDie3D`)** on every roll.

---

## 2. 3D Pieces, Skyscrapers & 3-Dice Visuals

- **3rd Die (`MegaActionDie3D`):** Gold/obsidian beveled cube with custom canvas face symbols (`+1`, `+2`, `+3`, `Mr. Monopoly`, `Bus Ticket`, `Bridge Arrows`) tumbling beside the two `d6` dice.
- **Skyscrapers (`houses === 6`):** Sleek glass-and-gold 3D tower meshes (`height: 0.56`) rising above Hotels with spring build animation and subtle spire glow.
- **Transit Depots:** Industrial arched 3D depot shed on Transit Hubs when `hasDepot === true`.
- **12 Distinct Token Shapes & Colors:** Extend `TOKEN_IDS` from 8 to **12 tokens** (adding `ROCKET`, `DIAMOND`, `CROWN`, `TRAIN_ENGINE`) with 12 high-contrast colors.

---

## 3. 12-Player & Multi-System HUD Layout

1. **Compact Left Players Rail (`PlayersRail`):**
   - Automatically switches to a **compact 2-column / condensed 12-row layout** when `players.length > 6`, showing Token, Name, Team badge (`T1–T4`), Animated Cash, and Turn Timer.
2. **Right Sidebar Tabs (`4` tabs):**
   - `Deeds` (outer/inner cities + Build House / Hotel / Skyscraper / Depot)
   - `Stocks` (13 District Share cards + 1-click Buy Share + live Dividend summary)
   - `Cards` (secret Action Card hand `0–3` + Bus Tickets + Play buttons)
   - `Log & Chat` (All Chat, Team Chat filter, and live Game Event log)
3. **Top Status Strip:**
   - **Active Market Event Banner** (`🔥 Rent Boom +25% · 3 rounds`), **Mega Vault Pot**, **ThemePicker**, and **Camera Presets (`Isometric`, `Top-Down`, `Pentagon Zoom`, `Follow`)**.
4. **Bottom-Center `CenterHub`:**
   - Prompts for `Roll 3 Dice`, `Spend Bus Ticket`, `Cross Transit Bridge?`, `Triples Teleport (click any tile on the 3D Heptagon or Pentagon!)`, `Buy / Auction`, and `Pay Rent / Play Rent Shield`.
