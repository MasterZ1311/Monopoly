# Mega 01 — Mega Monopoly Domain & Rules Specification

This document defines the complete game design and authoritative rules for **Mega Monopoly (`GameMode = 'MEGA'`)**, featuring a **Concentric Dual-Polygon Board (Outer 7-sided Heptagon + Inner 5-sided Pentagon)**, **81 total spaces (`43` modern global cities)**, **up to 12 players**, **3 dice rolled at once**, a **scaled `$10,000` economy**, and mechanics synthesized from **Monopoly Mega Edition**, **Stock Exchange / City**, **Monopoly Deal**, **Here & Now**, **Chaos/Market Events**, and **Teams Mode**.

---

## 1. Core Scale & Match Parameters

| Parameter | Classic Mode | Mega Mode |
| :--- | :--- | :--- |
| **Max Players** | 2–8 | **2–12** (Solo or **Teams** up to 4 alliances of 2–3) |
| **Board Shape** | 40-space Square | **81-space Dual-Polygon:** **Outer Heptagon (`56`) + Inner Pentagon (`25`)** |
| **Cities / Districts** | 22 classic streets | **43 modern global cities** across **13 districts** (`8` Outer + `5` Inner VIP) |
| **Dice** | 2 × d6 | **3 Dice:** `2 × d6` + `1 × Mega Action Die` |
| **Starting Cash** | `$1,500` | **`$10,000`** (configurable: `$5,000` / `$10,000` / `$25,000`) |
| **GO / Lap Salary** | `$200` | **`$500` Outer GO** (`$1,000` on exact landing) + **`$1,000` Inner Pentagon Lap** |
| **Building Max Tier** | Hotel (`5`) | **Skyscraper (`6`)** + **Transit Depots** on Mega Transit Hubs |
| **Bank Supply** | 32 Houses / 12 Hotels | **72 Houses / 28 Hotels / 18 Skyscrapers / 5 Depots** |
| **Win Conditions** | Last solvent player | **Last Standing** OR **Wealth Target (`$50k`/`$75k`)** OR **Turn Cap (`40` rounds)** |

---

## 2. Concentric Heptagon + Pentagon Board Topology (81 Spaces)

### 2.1 Outer Heptagon (7-Sided Loop, `indices 0–55`, `56` spaces)
- Arranged around a **7-sided regular heptagon**:
  - **`7` Heptagon Corners (`0, 8, 16, 24, 32, 40, 48`)**:
    - `0`: **MEGA GO** (`+$500` pass / `+$1,000` exact landing)
    - `8`: **GLOBAL STOCK EXCHANGE** (buy 1 bonus share at 20% discount or collect `$200` dividend)
    - `16`: **JAIL / JUST VISITING** (`$250` bail)
    - `24`: **MEGA CHANCE PAVILION** (draw Chance + `$200` travel stipend)
    - `32`: **CENTRAL MEGA VAULT (Free Parking)** (awards accumulated Vault Jackpot, re-seeds `$1,000`)
    - `40`: **WORLD BANK RESERVE** (collect `$300` stimulus)
    - `48`: **GO TO JAIL**
  - **`7` Sides × `7` Edge Spaces = `49` Edge Tiles**, containing **8 Global City Districts (`28` modern cities)**, **`5` Mega Transit Hubs**, **`3` Global Utilities**, Chance, Community Chest, Action Card draws, and Taxes.

### 2.2 Inner Pentagon (5-Sided VIP Loop, `indices 56–80`, `25` spaces)
- An **elevated 5-sided regular pentagon** nested inside the Outer Heptagon:
  - **`5` Pentagon Corners (`56, 61, 66, 71, 76`)** — the **5 VIP Transit Hubs** (`Hub Alpha` + `$1,000` Inner Lap Bonus, `Hub Beta`, `Hub Gamma`, `Hub Delta`, `Hub Epsilon`).
  - **`5` Sides × `4` Edge Spaces = `20` Edge Tiles** — **5 High-Stakes VIP City Districts (`3` luxury cities per side = `15` VIP cities)** plus `2` Quantum/Orbital Utilities and `3` VIP special spaces.
  - Prices and rents on the Inner Pentagon are **2×–3×** Outer Heptagon values, and passing/landing on `56` (`VIP Hub Alpha`) awards **`+$1,000` VIP Lap Bonus**.

### 2.3 The 5 Radial Transit Bridges (Heptagon ↔ Pentagon)
Each of the **5 Pentagon corners** connects outward via a glowing 3D bridge to an aligned **Outer Mega Transit Hub**:
- **Outer `4` (Shinkansen Express) ↔ Inner `56` (VIP Hub Alpha)**
- **Outer `15` (Eurostar Link) ↔ Inner `61` (VIP Hub Beta)**
- **Outer `27` (Hyperloop One) ↔ Inner `66` (VIP Hub Gamma)**
- **Outer `39` (Maglev Pacific) ↔ Inner `71` (VIP Hub Delta)**
- **Outer `51` (Trans-Continental Rail) ↔ Inner `76` (VIP Hub Epsilon)**

A player crosses between the Outer Heptagon and Inner Pentagon when:
1. Landing on or passing any of the **5 Transit Hubs** while spending a **Bus Ticket** (or paying a `$250` Transit Toll if enabled).
2. Rolling **`RING_SWITCH`** on the **Mega Action Die**.
3. Playing an **Express Bridge** Action Card or drawing a Ring-Jump Chance card.

---

## 3. The 3-Dice Roll System (`2d6 + Mega Action Die`)

Every roll throws **3 dice simultaneously** in the center Pentagon arena:
- **`d1` & `d2`:** Standard 6-sided dice (`1–6` each).
- **`megaDie`:** 6-sided **Mega Action Die** with faces:
  1. **`+1`:** Move `d1 + d2 + 1`.
  2. **`+2`:** Move `d1 + d2 + 2`.
  3. **`+3`:** Move `d1 + d2 + 3`.
  4. **`MR_MONOPOLY`:** Move `d1 + d2`, resolve that space, then **bonus-jump** to the next unowned city on your current polygon (or next opponent-owned city if all are owned).
  5. **`BUS_TICKET`:** Move `d1 + d2` AND gain **1 Bus Ticket** (max 3; spend before rolling to move `1–6` spaces or warp to any of the 5 Transit Hubs).
  6. **`RING_SWITCH`:** Move `d1 + d2`, then choose whether to **cross to the aligned Hub on the opposite polygon**!

### 3.1 Doubles & Triples Rules
- **Doubles (`d1 === d2`):** Grants a bonus turn (3rd consecutive doubles → Go To Jail).
- **Triples (`d1 === d2` AND `megaDie` is `+1/+2/+3` matching `d1`):** **MEGA TELEPORT!** Choose **ANY of the 81 spaces** on either the Heptagon or Pentagon to teleport to and resolve!

---

## 4. Blended Variant Systems

1. **Mega Edition (Skyscrapers & Transit Depots):**
   - After owning all cities in a district (solo or with teammates) and reaching Hotel (`5`) on every city in that district, upgrade to a **Skyscraper (`6`)** (`1.5 × houseCost`) for **`2 × Hotel Rent`**.
   - Build a **Transit Depot** (`$500`) on any owned Transit Hub (`4, 15, 27, 39, 51`) to **double (`2×`)** its railroad rent (`$100 / $200 / $400 / $800 / $1,600` across 1–5 hubs!).
2. **District Stock Exchange:**
   - All **13 City Districts** issue **5 District Shares** (`sharePrice = Math.round(avgCityPrice * 0.6)`).
   - Whenever **anyone** builds a House, Hotel, or Skyscraper in District `D`, shareholders collect **`10%` of the build cost per share** from the Bank. Holding `>= 3` shares grants **`25%` rent discount** on District `D`.
3. **Monopoly Deal Action Cards (Hand of up to 3):**
   - `Rent Shield` (halve/block rent), `Double Rent` (2× rent on opponent landing), `Sly Deal` (steal unimproved non-monopoly city), `Forced Auction` (auction opponent's unimproved city unless `$500` paid), `Express Bridge` (instant Heptagon ↔ Pentagon switch), `Tax Dodge` (skip tax).
4. **Central Mega Vault & Global Market Events:**
   - All Taxes and Jail fines (`$250`) feed the **Central Mega Vault (`32`)**.
   - Every 4 rounds, a global Market Event triggers (`Rent Boom +25%`, `Housing Boom -25% build cost`, `Tax Holiday $0 taxes`, `Pentagon Surge $2,000 inner lap`, `Vault Dividend +$300/player`).
5. **Teams / Alliances Mode (up to 4 teams):**
   - Teammates share city monopolies (enabling Hotels & Skyscrapers together), pay **`$0` rent** to allies, share a **Team Chat** tab, and inherit deeds on teammate bankruptcy.
