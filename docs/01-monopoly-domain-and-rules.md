# 01 — Monopoly Domain Analysis & Official Rules Specification

This document is the **authoritative game rules specification** for our Monopoly implementation. All rent tables, board indices, card effects, edge cases, and configurable house rules defined here must be implemented verbatim by `engine-agent` and verified by `qa-agent`.

---

## 1. Game Overview & Core Loop

- **Players:** 2 to 8 players (human players and/or AI bots).
- **Objective:** Remain the last solvent player by buying properties, forming color-group monopolies, building houses and hotels, collecting rent, and trading strategically until all opponents declare bankruptcy.
- **Starting Setup:**
  - Each player starts at **Position `0` (GO)** with **`$1,500`** (configurable via `RoomSettings.startingCash`).
  - All 28 purchasable Title Deeds belong to the **Bank**.
  - **Bank Housing Supply (Finite Pool):** **`32` Houses** and **`12` Hotels**.
  - **Bank Money Supply:** Infinite (electronic banking; the Bank never runs out of cash).
  - **Card Decks:** 16 Chance cards and 16 Community Chest cards, shuffled independently via Fisher–Yates on game start.
  - **Turn Order:** Randomized at game start (or determined by initial dice roll-off if enabled).

---

## 2. Board Topology (40 Spaces, Clockwise `0` to `39`)

The board is a closed 40-space loop indexed `0` through `39` clockwise, arranged along a `11 × 11` grid perimeter:

- **Bottom Row (Right → Left):** `0` (Bottom-Right Corner) to `10` (Bottom-Left Corner)
- **Left Column (Bottom → Top):** `10` to `20` (Top-Left Corner)
- **Top Row (Left → Right):** `20` to `30` (Top-Right Corner)
- **Right Column (Top → Bottom):** `30` to `39`, wrapping back to `0`

Movement from `pos` by `steps` (forward):
```ts
nextPos = (pos + steps) % 40;
passedGo = pos + steps >= 40;
```
> **Important:** Passing GO while moving **backwards** (e.g., Chance `"Go Back 3 Spaces"` from index `2` → `39`) or moving **directly to Jail** does **NOT** trigger GO salary.

---

## 3. Complete 40-Space Master Table

### 3.1 Space Index Map (`0`–`39`)

| Idx | Name | Space Type | Color Group | Price | Mortgage | House/Hotel Cost | Base Rent | 1H | 2H | 3H | 4H | Hotel |
| :-: | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **0** | **GO** | `CORNER_GO` | — | — | — | — | Collect `$200` on pass/land | — | — | — | — | — |
| **1** | Mediterranean Avenue | `PROPERTY` | `BROWN` | `$60` | `$30` | `$50` | `$2` | `$10` | `$30` | `$90` | `$160` | `$250` |
| **2** | Community Chest | `COMMUNITY_CHEST` | — | — | — | — | Draw Card | — | — | — | — | — |
| **3** | Baltic Avenue | `PROPERTY` | `BROWN` | `$60` | `$30` | `$50` | `$4` | `$20` | `$60` | `$180` | `$320` | `$450` |
| **4** | Income Tax | `TAX` | — | — | — | — | Pay `$200` (or `10%` opt.) | — | — | — | — | — |
| **5** | Reading Railroad | `RAILROAD` | `RAILROAD` | `$200` | `$100` | — | `$25 / $50 / $100 / $200` | — | — | — | — | — |
| **6** | Oriental Avenue | `PROPERTY` | `LIGHT_BLUE` | `$100` | `$50` | `$50` | `$6` | `$30` | `$90` | `$270` | `$400` | `$550` |
| **7** | Chance | `CHANCE` | — | — | — | — | Draw Card | — | — | — | — | — |
| **8** | Vermont Avenue | `PROPERTY` | `LIGHT_BLUE` | `$100` | `$50` | `$50` | `$6` | `$30` | `$90` | `$270` | `$400` | `$550` |
| **9** | Connecticut Avenue | `PROPERTY` | `LIGHT_BLUE` | `$120` | `$60` | `$50` | `$8` | `$40` | `$100` | `$300` | `$450` | `$600` |
| **10** | **Jail / Just Visiting** | `CORNER_JAIL` | — | — | — | — | Safe if visiting | — | — | — | — | — |
| **11** | St. Charles Place | `PROPERTY` | `PINK` | `$140` | `$70` | `$100` | `$10` | `$50` | `$150` | `$450` | `$625` | `$750` |
| **12** | Electric Company | `UTILITY` | `UTILITY` | `$150` | `$75` | — | `4×` or `10×` dice | — | — | — | — | — |
| **13** | States Avenue | `PROPERTY` | `PINK` | `$140` | `$70` | `$100` | `$10` | `$50` | `$150` | `$450` | `$625` | `$750` |
| **14** | Virginia Avenue | `PROPERTY` | `PINK` | `$160` | `$80` | `$100` | `$12` | `$60` | `$180` | `$500` | `$700` | `$900` |
| **15** | Pennsylvania Railroad | `RAILROAD` | `RAILROAD` | `$200` | `$100` | — | `$25 / $50 / $100 / $200` | — | — | — | — | — |
| **16** | St. James Place | `PROPERTY` | `ORANGE` | `$180` | `$90` | `$100` | `$14` | `$70` | `$200` | `$550` | `$750` | `$950` |
| **17** | Community Chest | `COMMUNITY_CHEST` | — | — | — | — | Draw Card | — | — | — | — | — |
| **18** | Tennessee Avenue | `PROPERTY` | `ORANGE` | `$180` | `$90` | `$100` | `$14` | `$70` | `$200` | `$550` | `$750` | `$950` |
| **19** | New York Avenue | `PROPERTY` | `ORANGE` | `$200` | `$100` | `$100` | `$16` | `$80` | `$220` | `$600` | `$800` | `$1,000` |
| **20** | **Free Parking** | `CORNER_FREE_PARKING` | — | — | — | — | Neutral (or pot opt.) | — | — | — | — | — |
| **21** | Kentucky Avenue | `PROPERTY` | `RED` | `$220` | `$110` | `$150` | `$18` | `$90` | `$250` | `$700` | `$875` | `$1,050` |
| **22** | Chance | `CHANCE` | — | — | — | — | Draw Card | — | — | — | — | — |
| **23** | Indiana Avenue | `PROPERTY` | `RED` | `$220` | `$110` | `$150` | `$18` | `$90` | `$250` | `$700` | `$875` | `$1,050` |
| **24** | Illinois Avenue | `PROPERTY` | `RED` | `$240` | `$120` | `$150` | `$20` | `$100` | `$300` | `$750` | `$925` | `$1,100` |
| **25** | B. & O. Railroad | `RAILROAD` | `RAILROAD` | `$200` | `$100` | — | `$25 / $50 / $100 / $200` | — | — | — | — | — |
| **26** | Atlantic Avenue | `PROPERTY` | `YELLOW` | `$260` | `$130` | `$150` | `$22` | `$110` | `$330` | `$800` | `$975` | `$1,150` |
| **27** | Ventnor Avenue | `PROPERTY` | `YELLOW` | `$260` | `$130` | `$150` | `$22` | `$110` | `$330` | `$800` | `$975` | `$1,150` |
| **28** | Water Works | `UTILITY` | `UTILITY` | `$150` | `$75` | — | `4×` or `10×` dice | — | — | — | — | — |
| **29** | Marvin Gardens | `PROPERTY` | `YELLOW` | `$280` | `$140` | `$150` | `$24` | `$120` | `$360` | `$850` | `$1,025` | `$1,200` |
| **30** | **Go To Jail** | `CORNER_GO_TO_JAIL` | — | — | — | — | Move directly to `10` | — | — | — | — | — |
| **31** | Pacific Avenue | `PROPERTY` | `GREEN` | `$300` | `$150` | `$200` | `$26` | `$130` | `$390` | `$900` | `$1,000` | `$1,250` |
| **32** | North Carolina Avenue | `PROPERTY` | `GREEN` | `$300` | `$150` | `$200` | `$26` | `$130` | `$390` | `$900` | `$1,000` | `$1,250` |
| **33** | Community Chest | `COMMUNITY_CHEST` | — | — | — | — | Draw Card | — | — | — | — | — |
| **34** | Pennsylvania Avenue | `PROPERTY` | `GREEN` | `$320` | `$160` | `$200` | `$28` | `$150` | `$450` | `$1,000` | `$1,200` | `$1,400` |
| **35** | Short Line | `RAILROAD` | `RAILROAD` | `$200` | `$100` | — | `$25 / $50 / $100 / $200` | — | — | — | — | — |
| **36** | Chance | `CHANCE` | — | — | — | — | Draw Card | — | — | — | — | — |
| **37** | Park Place | `PROPERTY` | `DARK_BLUE` | `$350` | `$175` | `$200` | `$35` | `$175` | `$500` | `$1,100` | `$1,300` | `$1,500` |
| **38** | Luxury Tax | `TAX` | — | — | — | — | Pay `$100` | — | — | — | — | — |
| **39** | Boardwalk | `PROPERTY` | `DARK_BLUE` | `$400` | `$200` | `$200` | `$50` | `$200` | `$600` | `$1,400` | `$1,700` | `$2,000` |

### 3.2 Rent Calculation Rules

1. **Mortgaged Property:** Rent is **`$0`** (`mortgaged === true`).
2. **Owner in Jail:** Under official rules, a player **still collects rent** while in Jail (configurable via `RoomSettings.collectRentInJail`, default `true`).
3. **Color-Group Properties:**
   - **No houses, not full monopoly:** `baseRent`
   - **No houses, full monopoly (all properties in color group owned by same player, regardless of whether other properties in the group are mortgaged):** **`2 × baseRent`**
   - **With `1..4` houses or `1` hotel (`houses = 5`):** Exact value from the rent table above.
4. **Railroads (`5, 15, 25, 35`):**
   - Count **unmortgaged** (or owned — official rule: count *all* railroads owned by the landlord, or only unmortgaged? Official Hasbro rule: count **total railroads owned** by that player, though rent is `$0` if the *landed* railroad itself is mortgaged). Let `k` = number of railroads owned by landlord (`1..4`):
     - `k = 1 → $25`
     - `k = 2 → $50`
     - `k = 3 → $100`
     - `k = 4 → $200`
   - If arrived via Chance *"Advance to nearest Railroad (pay 2×)"*: multiply the resulting rent by **`2`** (`$50 / $100 / $200 / $400`).
5. **Utilities (`12, 28`):**
   - Let `k` = number of utilities owned by landlord (`1` or `2`), and `diceSum` = sum of the two dice used to land on the space:
     - `k = 1 → 4 × diceSum`
     - `k = 2 → 10 × diceSum`
   - If arrived via Chance *"Advance to nearest Utility"*: player rolls dice again (server generates a fresh roll `d1 + d2`) and pays **`10 × (d1 + d2)`** regardless of whether the owner owns 1 or 2 utilities.

---

## 4. Chance & Community Chest Decks (16 Cards Each)

### 4.1 Chance Deck (16 Cards)

| ID | Card Text | Machine Effect |
| :-: | :--- | :--- |
| `ch_01` | Advance to Go (Collect $200) | Move to `0`, collect `$200` |
| `ch_02` | Advance to Illinois Avenue | Move forward to `24`; collect `$200` if passing `0` |
| `ch_03` | Advance to St. Charles Place | Move forward to `11`; collect `$200` if passing `0` |
| `ch_04` | Advance to the nearest Utility | Move forward to `12` or `28`; collect `$200` if passing `0`; if unowned → buy/auction; if owned → roll dice & pay `10×` |
| `ch_05` | Advance to the nearest Railroad (1) | Move forward to `5, 15, 25, 35`; collect `$200` if passing `0`; if unowned → buy/auction; if owned → pay `2×` normal RR rent |
| `ch_06` | Advance to the nearest Railroad (2) | Same as `ch_05` (official deck has 2 identical cards) |
| `ch_07` | Bank pays you dividend of $50 | `+$50` from Bank |
| `ch_08` | Get Out of Jail Free | Held by player (`getOutOfJailChance = true`), removed from active deck until used/traded |
| `ch_09` | Go Back 3 Spaces | `pos = (pos - 3 + 40) % 40`; resolve landed space (`4` Income Tax, `19` NY Ave, or `33` Community Chest) |
| `ch_10` | Go to Jail | Move directly to `10` with `inJail = true`, `jailTurns = 0`; ends turn immediately (even if rolled doubles) |
| `ch_11` | Make general repairs on all your property | Pay `$25 × totalHouses + $100 × totalHotels` |
| `ch_12` | Speeding fine $15 | Pay `$15` to Bank (or Free Parking pot if house rule enabled) |
| `ch_13` | Take a trip to Reading Railroad | Move forward to `5`; collect `$200` if passing `0`; buy/auction/pay normal rent |
| `ch_14` | You have been elected Chairman of the Board | Pay `$50` to **each** other active (non-bankrupt) player |
| `ch_15` | Your building loan matures | `+$150` from Bank |
| `ch_16` | Advance to Boardwalk | Move forward to `39` (cannot pass GO unless somehow beyond `39`, which doesn't occur) |

### 4.2 Community Chest Deck (16 Cards)

| ID | Card Text | Machine Effect |
| :-: | :--- | :--- |
| `cc_01` | Advance to Go (Collect $200) | Move to `0`, collect `$200` |
| `cc_02` | Bank error in your favor — Collect $200 | `+$200` from Bank |
| `cc_03` | Doctor's fee — Pay $50 | Pay `$50` to Bank |
| `cc_04` | From sale of stock you get $50 | `+$50` from Bank |
| `cc_05` | Get Out of Jail Free | Held by player (`getOutOfJailChest = true`), removed from active deck until used/traded |
| `cc_06` | Go to Jail | Move directly to `10` with `inJail = true`; ends turn immediately |
| `cc_07` | Holiday fund matures — Receive $100 | `+$100` from Bank |
| `cc_08` | Income tax refund — Collect $20 | `+$20` from Bank |
| `cc_09` | It is your birthday — Collect $10 from every player | Collect `$10` from **each** other active player |
| `cc_10` | Life insurance matures — Collect $100 | `+$100` from Bank |
| `cc_11` | Pay hospital fees of $100 | Pay `$100` to Bank |
| `cc_12` | Pay school fees of $50 | Pay `$50` to Bank |
| `cc_13` | Receive $25 consultancy fee | `+$25` from Bank |
| `cc_14` | You are assessed for street repairs | Pay `$40 × totalHouses + $115 × totalHotels` |
| `cc_15` | You have won second prize in a beauty contest — Collect $10 | `+$10` from Bank |
| `cc_16` | You inherit $100 | `+$100` from Bank |

> **Deck Recycling Rule:** Drawn cards (except *Get Out of Jail Free*) are placed at the bottom of their deck. When a *Get Out of Jail Free* card is used, it returns to the bottom of its original deck (Chance vs. Community Chest).

---

## 5. Turn State Machine & Detailed Mechanics

### 5.1 Turn Lifecycle Phases

1. **`PRE_ROLL`** (Active player is free OR in Jail):
   - If **not in Jail**: player may build/sell houses, mortgage/unmortgage, initiate/respond to trades, or **Roll Dice**.
   - If **in Jail**: player may build/sell/mortgage/trade, OR choose one of:
     - **Pay `$50` fine** → immediately exits Jail (`inJail = false`), then must Roll Dice normally.
     - **Use Get Out of Jail Free card** → returns card to deck bottom, exits Jail, then Rolls Dice normally.
     - **Roll for Doubles**:
       - If doubles (`d1 === d2`): exits Jail, moves `d1 + d2` spaces, **does NOT get a bonus doubles roll** this turn.
       - If not doubles and `jailTurns < 2`: increments `jailTurns`, turn proceeds to `TURN_END_READY` (no movement).
       - If not doubles and `jailTurns === 2` (3rd failed attempt): forced to pay **`$50`** immediately (enters `DEBT_RESOLUTION` if insufficient cash; if solvent, exits Jail and moves `d1 + d2` spaces).
2. **`ROLL_AND_MOVE`** (Server rolls 2d6):
   - Track `consecutiveDoubles`.
   - If `d1 === d2` and `consecutiveDoubles === 2` (3rd consecutive doubles): **immediately go to Jail** (`inJail = true`, `pos = 10`, `consecutiveDoubles = 0`). Do **not** collect `$200` even if near GO. Turn ends.
   - Otherwise move token clockwise `d1 + d2` spaces; award `$200` if passing/landing on GO (or `doubleGoOnExactLanding` bonus if house rule enabled).
3. **`RESOLVE_SPACE`**:
   - **`PROPERTY` / `RAILROAD` / `UTILITY`:**
     - Unowned → enter **`AWAITING_BUY_DECISION`** (player chooses Buy or Decline → Auction).
     - Owned by current player or mortgaged → enter **`TURN_END_READY`**.
     - Owned by another active player → calculate rent; if `cash >= rent`, deduct and credit owner → `TURN_END_READY`; if `cash < rent`, enter **`DEBT_RESOLUTION`**.
   - **`TAX`:**
     - Income Tax (`4`): `$200` (or if `incomeTaxMode === 'choice_10_percent'`, prompt player to pick `$200` vs `10%` of net worth computed as `cash + propertyPrices + buildingValues`).
     - Luxury Tax (`38`): `$100` (configurable `$75`).
   - **`CHANCE` / `COMMUNITY_CHEST`:**
     - Draw top card, emit `game:card_drawn`, apply effect. Note: if card moves player to another space (e.g., nearest Railroad or `Go Back 3 Spaces`), resolve the destination space recursively!
   - **`CORNER_GO_TO_JAIL` (`30`):**
     - Move directly to `10`, set `inJail = true`, reset `consecutiveDoubles = 0`, end turn immediately.
   - **`CORNER_FREE_PARKING` (`20`):**
     - Official: no effect. If `RoomSettings.freeParkingPot === true`, award accumulated tax/fine pool to player and reset pot to `$0`.
4. **`AWAITING_BUY_DECISION` → `AUCTION`** (Mandatory Official Rule):
   - If player declines to buy (or `RoomSettings.auctionsEnabled` triggers on decline/timeout):
     - Start an **Auction** open to **all active non-bankrupt players** (including the player who declined).
     - Starting bid = **`$1`** (or `$0` initial state, first bid minimum `$1`).
     - Players can bid (`+$1`, `+$10`, `+$50`, `+$100`, or custom amount `<= player.cash`) or **Pass** (withdraw from this auction).
     - **Anti-Snipe Reset Timer:** Each valid new high bid resets the auction countdown to e.g. `10s` (configurable `5s–15s`).
     - Auction ends when all other active bidders have passed OR timer expires with a highest bidder. Highest bidder pays bid and receives property (if everyone passes with `$0` bids, property remains with Bank).
5. **`DEBT_RESOLUTION` & `BANKRUPTCY`**:
   - Triggered whenever `player.cash < amountOwed` (to another player or the Bank).
   - Player cannot end turn or roll until debt is settled or they declare **Bankruptcy**.
   - To raise cash, player can:
     - **Sell houses/hotels** back to Bank at **50%** of purchase price (must sell evenly!).
     - **Mortgage** unimproved properties to Bank for `price / 2` (cannot mortgage a property while any property in its color group still has houses/hotels).
     - **Trade** unimproved properties / Get Out of Jail Free cards with other players for cash.
   - Once `player.cash >= amountOwed`, player clicks **"Pay Debt"** (or auto-settles if configured) and resumes turn flow.
   - **Bankruptcy Execution:**
     - If `totalLiquidationValue + cash < amountOwed`, or player declares bankruptcy (or times out during debt):
     - **Owed to another Player (`creditor`):**
       - All houses/hotels on debtor's properties are first sold/returned to Bank? *(Official rule: debtor's buildings are sold back to Bank at 50% and cash goes to creditor; all remaining unmortgaged and mortgaged Title Deeds + Get Out of Jail Free cards transfer to `creditor`.)*
       - **Mortgaged Deed Transfer Rule:** When `creditor` receives a mortgaged property, `creditor` immediately pays **10% of mortgage value** (`Math.ceil(mortgageValue * 0.1)`) to Bank, and may choose immediately to either pay the full mortgage principal to unmortgage it OR leave it mortgaged (paying the 10% again later when unmortgaging).
     - **Owed to the Bank** (taxes/cards):
       - All buildings return to Bank pool.
       - All properties return to the Bank **unmortgaged** and are **immediately auctioned off one-by-one** to remaining players!
     - Debtor is marked `bankrupt = true`, token removed from board. If only 1 active player remains → **`GAME_OVER`**.
6. **`TURN_END_READY`**:
   - If player rolled **doubles** (and did NOT go to Jail on that turn), player stays active (`PRE_ROLL`) and rolls again.
   - Otherwise, player may still build/sell/mortgage/trade before clicking **End Turn**, which advances `currentPlayerIndex` to the next non-bankrupt player and resets `consecutiveDoubles = 0`.

---

## 6. Building, Housing Shortage & Mortgage Rules

### 6.1 Even-Build & Even-Sell Rule
- To build on property `P` in color group `G`:
  1. Player must own **100%** of properties in group `G`.
  2. **Zero** properties in group `G` may be mortgaged.
  3. Let `minH = min(houses in G)`. Player can only build on `P` if `P.houses === minH` and `P.houses < 5`.
- To sell a building from property `P` in group `G`:
  1. Let `maxH = max(houses in G)`. Player can only sell from `P` if `P.houses === maxH` and `P.houses > 0`.
  2. Refund = `Math.floor(houseCost / 2)`.

### 6.2 Finite Bank Supply (32 Houses / 12 Hotels)
- Building a house (`0→1`, `1→2`, `2→3`, `3→4`) requires `bankHouses >= 1`. Decrements `bankHouses` by `1`.
- Upgrading to a hotel (`4→5`) requires `bankHotels >= 1`, and **returns `4` houses to `bankHouses`** while decrementing `bankHotels` by `1`.
- **Downgrading a hotel (`5→4`)** requires **`bankHouses >= 4`**! If `bankHouses < 4`, the player **cannot** downgrade just one hotel—they must sell multiple buildings across the group down to the available house count (e.g., straight to `0` houses if `bankHouses === 0`), preventing infinite house creation.
- *(Note: `RoomSettings.unlimitedBuildings` can be offered as a lobby toggle, default `false` for official rules.)*

### 6.3 Mortgaging & Unmortgaging
- **Mortgage:** Allowed only if `property.houses === 0` across the **entire color group** (for color properties) and `property.mortgaged === false`. Grants `+mortgageValue` (`price / 2`).
- **Unmortgage:** Costs `mortgageValue + Math.ceil(mortgageValue * 0.10)` (10% interest, rounded up to nearest `$1`, e.g., `$30` mortgage → `$33` unmortgage; `$75` utility mortgage → `$83` unmortgage).

---

## 7. Trading Rules & Anti-Abuse Safeguards

- Any active player may propose a trade to another active player during allowed phases (configurable: `anytime` vs `activeTurnOnly`, default `anytime` except during active auction/debt lockouts).
- **Tradeable Assets:** Cash (`>= 0`), unimproved Properties/Railroads/Utilities (no houses/hotels on **any** property in that property's color group), and Get Out of Jail Free cards.
- **Anti-Dumping / Anti-Kingmaking Safeguard (inspired by Richup.io):**
  - A player in **`DEBT_RESOLUTION`** cannot offer one-sided give-away trades to a third party to spite their creditor (e.g., selling `$400` Boardwalk for `$1` right before going bankrupt to someone else). Specifically, during `DEBT_RESOLUTION`, any incoming cash from a trade must bring the debtor closer to paying the debt, or trades below `mortgageValue` are blocked while in debt.
  - All active trades automatically expire/cancel if either participant enters bankruptcy or disconnects permanently.

---

## 8. Configurable Lobby House Rules (`RoomSettings`)

To match popular online sites like Richup.io while keeping classic Monopoly as the default, the lobby supports:

| Setting Key | Default (Official) | Alternate Options |
| :--- | :--- | :--- |
| `startingCash` | `1500` | `1000`, `1500`, `2000`, `2500` |
| `auctionsEnabled` | `true` | `false` (skip auction on decline) |
| `freeParkingPot` | `false` | `true` (taxes & bank fines go to Free Parking pot) |
| `doubleGoOnExactLanding` | `false` | `true` (`$400` when landing directly on GO) |
| `collectRentInJail` | `true` | `false` |
| `evenBuildRule` | `true` | `false` |
| `unlimitedBuildings` | `false` | `true` |
| `mortgageAuctionOnDecline` | `true` | `true` |
| `turnTimerSeconds` | `60` | `30`, `45`, `60`, `90`, `0` (unlimited) |
| `timeBankSeconds` | `120` | `0`, `60`, `120`, `300` |
| `incomeTaxMode` | `'flat_200'` | `'choice_10_percent'` |
| `luxuryTaxAmount` | `100` | `75`, `100` |
