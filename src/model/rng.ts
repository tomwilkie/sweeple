/**
 * The one source of randomness the generator draws on, so that a seed is the whole of a
 * board (ARCH-3). Copied from Squiggle GB, which took mulberry32 for the same reason: it is
 * four lines, it has no state beyond one 32-bit word, and every machine agrees about it.
 *
 * `Math.random` would do none of that. A board code promises the same board on both players'
 * devices, and a generator that reached for the platform's own randomness could not keep it.
 */

/** A seeded source of numbers in [0, 1). */
export type Rng = () => number;

/** Builds a generator from a seed. The same seed gives the same sequence on every machine. */
export function mulberry32(seed: number): Rng {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [0, bound). */
export function below(bound: number, rng: Rng): number {
  return Math.floor(rng() * bound);
}

/** One of the items. Throws on an empty list rather than returning undefined. */
export function pick<T>(items: readonly T[], rng: Rng): T {
  if (items.length === 0) throw new Error('pick was given nothing to pick from');
  return items[below(items.length, rng)]!;
}

/** A shuffled copy, Fisher-Yates, leaving the argument alone. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const copy = [...items];

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = below(index + 1, rng);
    [copy[index], copy[swap]] = [copy[swap]!, copy[index]!];
  }

  return copy;
}
