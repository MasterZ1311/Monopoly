import { randomInt } from 'node:crypto';
import { MEGA_DIE_FACES, type MegaDieFace, type RngProvider } from '@monopoly/shared';

/**
 * Cryptographically strong RNG provider for authoritative server dice rolls and shuffles.
 */
export const cryptoRng: RngProvider = {
  rollDie(): 1 | 2 | 3 | 4 | 5 | 6 {
    return randomInt(1, 7) as 1 | 2 | 3 | 4 | 5 | 6;
  },

  rollMegaDie(): MegaDieFace {
    return MEGA_DIE_FACES[randomInt(0, MEGA_DIE_FACES.length)]!;
  },

  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = randomInt(0, i + 1);
      const tmp = copy[i]!;
      copy[i] = copy[j]!;
      copy[j] = tmp;
    }
    return copy;
  },
};
