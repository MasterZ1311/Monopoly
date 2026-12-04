# Mega 02 — Mega Monopoly Data Models & 81-Space Board Specification

This document defines the TypeScript schemas in `packages/shared` for `GameMode = 'CLASSIC' | 'MEGA'` and the complete **81-space Heptagon + Pentagon** map featuring **43 modern global cities** across **13 districts**.

---

## 1. Mode, Polygon & District Types

```ts
export type GameMode = 'CLASSIC' | 'MEGA';
export type RingId = 'OUTER_HEPTAGON' | 'INNER_PENTAGON';
export type MegaDieFace = '+1' | '+2' | '+3' | 'MR_MONOPOLY' | 'BUS_TICKET' | 'RING_SWITCH';

export type MegaColorGroup =
  // 8 Outer Heptagon Districts (28 modern cities)
  | 'OUTER_LATAM'      // 3 cities: Bogotá, Buenos Aires, São Paulo
  | 'OUTER_AFRICA'     // 3 cities: Nairobi, Cape Town, Cairo
  | 'OUTER_SOUTH_ASIA' // 4 cities: Bengaluru, Jakarta, Bangkok, Mumbai
  | 'OUTER_EURASIA'    // 4 cities: Warsaw, Prague, Istanbul, Berlin
  | 'OUTER_EAST_ASIA'  // 4 cities: Taipei, Osaka, Seoul, Shanghai
  | 'OUTER_EUROPE'     // 4 cities: Amsterdam, Madrid, Paris, London
  | 'OUTER_AMERICAS'   // 3 cities: Austin, Toronto, Chicago
  | 'OUTER_PACIFIC'    // 3 cities: Sydney, San Francisco, New York
  // 5 Inner Pentagon VIP Districts (15 luxury/future cities, 3 per Pentagon side)
  | 'INNER_GULF'       // 3 cities: Doha, Riyadh, Dubai
  | 'INNER_ALPINE'     // 3 cities: Stockholm, Geneva, Zurich
  | 'INNER_TIGER'      // 3 cities: Hong Kong, Singapore, Tokyo
  | 'INNER_SILICON'    // 3 cities: Shenzhen, Seattle, Silicon Valley
  | 'INNER_SOVEREIGN'; // 3 cities: Monaco, Manhattan, Neo-Kyoto

export type MegaWinCondition =
  | { type: 'LAST_STANDING' }
  | { type: 'WEALTH_TARGET'; targetNetWorth: number } // 50_000 | 75_000
  | { type: 'TURN_CAP'; maxRounds: number };          // 40 rounds
```

---

## 2. Complete 81-Space Master Table (`0–80`)

### 2.1 Outer Heptagon (`0–55`, `7` Corners + `7 × 7` Edge Tiles)

| Side | Index | Space Name | Type / District | Price | Skyscraper Rent |
| :-: | :-: | :--- | :--- | :---: | :---: |
| C0 | **0** | **MEGA GO** | `CORNER_GO` (`+$500` / `+$1,000` exact) | — | — |
| S1 | 1 | Bogotá | `OUTER_LATAM` | `$300` | `$1,800` |
| S1 | 2 | Community Chest | `COMMUNITY_CHEST` | — | — |
| S1 | 3 | Buenos Aires | `OUTER_LATAM` | `$320` | `$1,950` |
| S1 | **4** | **Shinkansen Express** *(Bridge → 56)* | `TRANSIT_HUB` | `$1,000` | Depot `2×` |
| S1 | 5 | Carbon Tax | `TAX` (`$600`) | — | — |
| S1 | 6 | São Paulo | `OUTER_LATAM` | `$360` | `$2,200` |
| S1 | 7 | Chance | `CHANCE` | — | — |
| C1 | **8** | **GLOBAL STOCK EXCHANGE** | `CORNER_EXCHANGE` | — | — |
| S2 | 9 | Nairobi | `OUTER_AFRICA` | `$480` | `$2,800` |
| S2 | 10 | Action Card | `ACTION_CARD` | — | — |
| S2 | 11 | Cape Town | `OUTER_AFRICA` | `$520` | `$3,000` |
| S2 | 12 | Solar Desert Array | `UTILITY` | `$750` | `50× / 120× / 250×` |
| S2 | 13 | Cairo | `OUTER_AFRICA` | `$580` | `$3,400` |
| S2 | 14 | Bengaluru | `OUTER_SOUTH_ASIA` | `$680` | `$4,000` |
| S2 | **15** | **Eurostar Link** *(Bridge → 61)* | `TRANSIT_HUB` | `$1,000` | Depot `2×` |
| C2 | **16** | **JAIL / JUST VISITING** | `CORNER_JAIL` (`$250` bail) | — | — |
| S3 | 17 | Jakarta | `OUTER_SOUTH_ASIA` | `$700` | `$4,200` |
| S3 | 18 | Bangkok | `OUTER_SOUTH_ASIA` | `$740` | `$4,500` |
| S3 | 19 | Community Chest | `COMMUNITY_CHEST` | — | — |
| S3 | 20 | Mumbai | `OUTER_SOUTH_ASIA` | `$800` | `$4,800` |
| S3 | 21 | Chance | `CHANCE` | — | — |
| S3 | 22 | Warsaw | `OUTER_EURASIA` | `$900` | `$5,200` |
| S3 | 23 | Prague | `OUTER_EURASIA` | `$920` | `$5,400` |
| C3 | **24** | **MEGA CHANCE PAVILION** | `CORNER_CHANCE` (`+$200` + Card) | — | — |
| S4 | 25 | Istanbul | `OUTER_EURASIA` | `$980` | `$5,700` |
| S4 | 26 | Action Card | `ACTION_CARD` | — | — |
| S4 | **27** | **Hyperloop One** *(Bridge → 66)* | `TRANSIT_HUB` | `$1,000` | Depot `2×` |
| S4 | 28 | Berlin | `OUTER_EURASIA` | `$1,050` | `$6,000` |
| S4 | 29 | Taipei | `OUTER_EAST_ASIA` | `$1,100` | `$6,200` |
| S4 | 30 | Geothermal Grid | `UTILITY` | `$750` | `50× / 120× / 250×` |
| S4 | 31 | Osaka | `OUTER_EAST_ASIA` | `$1,150` | `$6,500` |
| C4 | **32** | **CENTRAL MEGA VAULT** | `CORNER_VAULT` (Jackpot) | — | — |
| S5 | 33 | Seoul | `OUTER_EAST_ASIA` | `$1,200` | `$6,800` |
| S5 | 34 | Community Chest | `COMMUNITY_CHEST` | — | — |
| S5 | 35 | Chance | `CHANCE` | — | — |
| S5 | 36 | Shanghai | `OUTER_EAST_ASIA` | `$1,260` | `$7,200` |
| S5 | 37 | Amsterdam | `OUTER_EUROPE` | `$1,320` | `$7,500` |
| S5 | 38 | Madrid | `OUTER_EUROPE` | `$1,360` | `$7,700` |
| S5 | **39** | **Maglev Pacific** *(Bridge → 71)* | `TRANSIT_HUB` | `$1,000` | Depot `2×` |
| C5 | **40** | **WORLD BANK RESERVE** | `CORNER_RESERVE` (`+$300`) | — | — |
| S6 | 41 | Paris | `OUTER_EUROPE` | `$1,420` | `$8,000` |
| S6 | 42 | Action Card | `ACTION_CARD` | — | — |
| S6 | 43 | London | `OUTER_EUROPE` | `$1,480` | `$8,400` |
| S6 | 44 | Deep-Sea Fiber | `UTILITY` | `$750` | `50× / 120× / 250×` |
| S6 | 45 | Austin | `OUTER_AMERICAS` | `$1,540` | `$8,800` |
| S6 | 46 | Community Chest | `COMMUNITY_CHEST` | — | — |
| S6 | 47 | Toronto | `OUTER_AMERICAS` | `$1,620` | `$9,200` |
| C6 | **48** | **GO TO JAIL** | `CORNER_GO_TO_JAIL` | — | — |
| S7 | 49 | Chance | `CHANCE` | — | — |
| S7 | 50 | Chicago | `OUTER_AMERICAS` | `$1,700` | `$9,600` |
| S7 | **51** | **Trans-Continental Rail** *(Bridge → 76)* | `TRANSIT_HUB` | `$1,000` | Depot `2×` |
| S7 | 52 | Sydney | `OUTER_PACIFIC` | `$1,850` | `$10,500` |
| S7 | 53 | San Francisco | `OUTER_PACIFIC` | `$1,950` | `$11,200` |
| S7 | 54 | Wealth Tax | `TAX` (`$1,200`) | — | — |
| S7 | 55 | New York | `OUTER_PACIFIC` | `$2,100` | `$12,000` |

### 2.2 Inner Pentagon VIP Loop (`56–80`, `5` Corners + `5 × 4` Edge Tiles)

| Side | Index | Space Name | Type / District | Price | Skyscraper Rent |
| :-: | :-: | :--- | :--- | :---: | :---: |
| P0 | **56** | **VIP HUB ALPHA** *(Bridge ↔ 4, `+$1,000` Lap)* | `INNER_HUB` | — | — |
| P1 | 57 | Doha | `INNER_GULF` | `$2,200` | `$13,000` |
| P1 | 58 | VIP Action Card | `ACTION_CARD` | — | — |
| P1 | 59 | Riyadh | `INNER_GULF` | `$2,300` | `$13,500` |
| P1 | 60 | Dubai | `INNER_GULF` | `$2,450` | `$14,200` |
| P1c | **61** | **VIP HUB BETA** *(Bridge ↔ 15)* | `INNER_HUB` | — | — |
| P2 | 62 | Stockholm | `INNER_ALPINE` | `$2,600` | `$15,000` |
| P2 | 63 | Quantum Cloud | `UTILITY` | `$1,500` | `100× / 250×` |
| P2 | 64 | Geneva | `INNER_ALPINE` | `$2,750` | `$15,800` |
| P2 | 65 | Zurich | `INNER_ALPINE` | `$2,900` | `$16,500` |
| P2c | **66** | **VIP HUB GAMMA** *(Bridge ↔ 27)* | `INNER_HUB` | — | — |
| P3 | 67 | Hong Kong | `INNER_TIGER` | `$3,000` | `$17,500` |
| P3 | 68 | VIP Chance | `CHANCE` | — | — |
| P3 | 69 | Singapore | `INNER_TIGER` | `$3,150` | `$18,200` |
| P3 | 70 | Tokyo | `INNER_TIGER` | `$3,300` | `$19,000` |
| P3c | **71** | **VIP HUB DELTA** *(Bridge ↔ 39)* | `INNER_HUB` | — | — |
| P4 | 72 | Shenzhen | `INNER_SILICON` | `$3,450` | `$19,800` |
| P4 | 73 | Orbital Starlink | `UTILITY` | `$1,500` | `100× / 250×` |
| P4 | 74 | Seattle | `INNER_SILICON` | `$3,600` | `$20,500` |
| P4 | 75 | Silicon Valley | `INNER_SILICON` | `$3,800` | `$21,500` |
| P4c | **76** | **VIP HUB EPSILON** *(Bridge ↔ 51)* | `INNER_HUB` | — | — |
| P5 | 77 | Monaco | `INNER_SOVEREIGN` | `$4,000` | `$22,500` |
| P5 | 78 | Sovereign Tax | `TAX` (`$1,500`) | — | — |
| P5 | 79 | Manhattan | `INNER_SOVEREIGN` | `$4,200` | `$24,000` |
| P5 | 80 | Neo-Kyoto | `INNER_SOVEREIGN` | `$4,500` | `$26,000` |

---

## 3. Transit Bridge Lookup & New Socket Intents

```ts
export const TRANSIT_BRIDGE_PAIRS: Array<{ outer: SpaceIndex; inner: SpaceIndex }> = [
  { outer: 4, inner: 56 },
  { outer: 15, inner: 61 },
  { outer: 27, inner: 66 },
  { outer: 39, inner: 71 },
  { outer: 51, inner: 76 },
];
```

Client → Server intents for Mega Mode:
- `mega:choose_ring_bridge` (`{ cross: boolean }`)
- `mega:use_bus_ticket` (`{ targetSteps?: 1..6, targetHubIndex?: number }`)
- `mega:teleport_triples` (`{ targetSpaceIndex: number }`)
- `mega:build_skyscraper` (`{ spaceIndex: number }`)
- `mega:build_depot` (`{ spaceIndex: number }`)
- `mega:buy_stock` (`{ colorGroup: MegaColorGroup }`)
- `mega:play_action_card` (`{ instanceId: string, targetPlayerId?: string, targetSpaceIndex?: number }`)
- `lobby:assign_team` (`{ playerId: string, teamId: string | null }`)
