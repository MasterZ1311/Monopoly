import type { RollThreeCard } from './types.js';

/**
 * Generates the standard deck of 20 distinct Roll Three cards (combinations of 3 unique numbers from 1..6).
 * C(6, 3) = 20 cards.
 */
export function buildRollThreeDeck(): RollThreeCard[] {
  const cards: RollThreeCard[] = [];
  let idx = 1;
  for (let a = 1; a <= 4; a++) {
    for (let b = a + 1; b <= 5; b++) {
      for (let c = b + 1; c <= 6; c++) {
        cards.push({
          id: `r3_${idx++}`,
          numbers: [a, b, c],
        });
      }
    }
  }
  return cards;
}

/**
 * Squeeze Play payout table printed on the Ultimate Monopoly board corner:
 * Roll 5 or 9 -> $50 per player
 * Roll 6 or 8 -> $100 per player
 * Roll 3, 4, 10, or 11 -> $150 per player
 * Roll 2 or 12 -> $200 per player
 * Roll 7 -> $0
 */
export function getSqueezePlayPayout(rollTotal: number): number {
  switch (rollTotal) {
    case 5:
    case 9:
      return 50;
    case 6:
    case 8:
      return 100;
    case 3:
    case 4:
    case 10:
    case 11:
      return 150;
    case 2:
    case 12:
      return 200;
    default:
      return 0;
  }
}

/**
 * Roll Three match payout table:
 * 1 matching number -> $50
 * 2 matching numbers -> $200
 * 3 matching numbers -> $1,000
 */
export function getRollThreePayout(matches: number): number {
  if (matches === 1) return 50;
  if (matches === 2) return 200;
  if (matches >= 3) return 1000;
  return 0;
}
