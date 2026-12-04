export type MegaDieFace = '+1' | '+2' | '+3' | 'MR_MONOPOLY' | 'BUS_TICKET' | 'RING_SWITCH';

export const MEGA_DIE_FACES: readonly MegaDieFace[] = [
  '+1',
  '+2',
  '+3',
  'MR_MONOPOLY',
  'BUS_TICKET',
  'RING_SWITCH',
] as const;

export interface RngProvider {
  rollDie(): 1 | 2 | 3 | 4 | 5 | 6;
  rollMegaDie?(): MegaDieFace;
  shuffle<T>(items: readonly T[]): T[];
}

export function rollMegaDieFromRng(rng: RngProvider): MegaDieFace {
  if (rng.rollMegaDie) {
    return rng.rollMegaDie();
  }
  const idx = rng.rollDie() - 1;
  return MEGA_DIE_FACES[idx] ?? '+1';
}

/**
 * Deterministic Mulberry32 PRNG for reproducible tests and simulations.
 */
export function createSeededRng(seed: number): RngProvider {
  let state = seed >>> 0;

  const nextFloat = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    rollDie(): 1 | 2 | 3 | 4 | 5 | 6 {
      return (Math.floor(nextFloat() * 6) + 1) as 1 | 2 | 3 | 4 | 5 | 6;
    },
    rollMegaDie(): MegaDieFace {
      const idx = Math.floor(nextFloat() * 6);
      return MEGA_DIE_FACES[idx] ?? '+1';
    },
    shuffle<T>(items: readonly T[]): T[] {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(nextFloat() * (i + 1));
        const tmp = copy[i]!;
        copy[i] = copy[j]!;
        copy[j] = tmp;
      }
      return copy;
    },
  };
}
