// A small seeded random-number generator (mulberry32).
// The deck uses its OWN generator, so the same seed always gives the same deck.
// That makes runs replayable, saves restorable, and a future "Daily Payday" possible.

/** Returns a function giving numbers in [0, 1), fully decided by the seed. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh random seed for a new run (only the browser picks this; the engine never does). */
export const newSeed = () => Math.floor(Math.random() * 2 ** 32);
