import { describe, expect, it } from 'vitest';
import {
  MAX_WHAT_IF_FIRINGS,
  agreesWithSolution,
  apply,
  deduce,
  deductionClues,
  deductionPivot,
  emptyMarks,
  isSolved,
  rate,
  settle,
  type Deduction,
} from './solver.ts';
import { scenario } from './testBoards.ts';
import type { Mark } from './types.ts';

/** The squares a deduction settles, as a plain map, so a test reads as a picture does. */
function settles(deduction: Deduction | null): Record<number, Mark> {
  const found: Record<number, Mark> = {};
  for (const { index, mark } of deduction?.settles ?? []) found[index] = mark;
  return found;
}

describe('the basic rule', () => {
  it('crosses every blank around a clue that has all its flowers', () => {
    // The 1 at 0 sees 1, 3 and 4. Its flower is planted at 1, so 3 and 4 are empty.
    const { puzzle, marks } = scenario(`
      1 f .
      . . .
      . . .
    `);

    const found = deduce(puzzle, marks, 'basic');

    expect(found?.technique).toBe('basic');
    expect(settles(found)).toEqual({ 3: 'cross', 4: 'cross' });
  });

  it('plants in every blank around a clue with exactly as many left as it needs', () => {
    // The 2 at 0 sees 1, 3 and 4. With 4 crossed, its two flowers can only be 1 and 3.
    const { puzzle, marks } = scenario(`
      2 * .
      * x .
      . . .
    `);

    const found = deduce(puzzle, marks, 'basic');

    expect(found?.technique).toBe('basic');
    expect(settles(found)).toEqual({ 1: 'flower', 3: 'flower' });
  });

  it('settles nothing from a clue that is neither satisfied nor pinned', () => {
    // The 1 at 0 sees three blanks and needs one of them. Any of the three could be it.
    const { puzzle, marks } = scenario(`
      1 * .
      . . .
      . . .
    `);

    expect(deduce(puzzle, marks, 'basic')).toBeNull();
  });

  it('carries the numbers a hint quotes', () => {
    const { puzzle, marks } = scenario(`
      1 f .
      . . .
      . . .
    `);

    const found = deduce(puzzle, marks, 'basic');

    expect(found).toMatchObject({ technique: 'basic', clue: 0, value: 1, remaining: 0 });
    expect(deductionClues(found!)).toEqual([0]);
    expect(deductionPivot(found!)).toBeNull();
  });
});

describe('the subset rule', () => {
  // The 5 at index 5 sees 0, 1, 2, 4, 6, 8 and 10. The 2 at index 9 sees 4, 6, 8, 10 and the
  // bottom row, which is crossed — so everything the 2 still sees, the 5 sees too. The 5
  // needs three more than the 2 does, and has exactly three squares of its own.
  const bigger = `
    * * * .
    * 5 . .
    . 2 * .
    x x x .
  `;

  it('plants the bigger clue’s own squares when the difference is their number', () => {
    const { puzzle, marks } = scenario(bigger);

    const found = deduce(puzzle, marks, 'subset');

    expect(found?.technique).toBe('subset');
    expect(settles(found)).toEqual({ 0: 'flower', 1: 'flower', 2: 'flower' });
    expect(found).toMatchObject({ bigger: 5, smaller: 9, biggerRemaining: 5, smallerRemaining: 2 });
  });

  it('crosses them when the difference is zero', () => {
    // The same shape with both clues needing two: whatever the 2 takes, the 5 is then full,
    // so the three squares only the 5 sees are empty.
    const { puzzle, marks } = scenario(`
      . . . .
      * 2 . .
      . 2 * .
      x x x .
    `);

    const found = deduce(puzzle, marks, 'subset');

    expect(found?.technique).toBe('subset');
    expect(settles(found)).toEqual({ 0: 'cross', 1: 'cross', 2: 'cross' });
  });

  it('leaves them alone when the difference is neither', () => {
    // A difference of one across three private squares settles nothing: any one of them.
    const { puzzle, marks } = scenario(`
      * . . .
      * 3 . .
      . 2 * .
      x x x .
    `);

    expect(deduce(puzzle, marks, 'subset')).toBeNull();
  });

  it('rings both clues for a hint', () => {
    const { puzzle, marks } = scenario(bigger);

    expect(deductionClues(deduce(puzzle, marks, 'subset')!)).toEqual([5, 9]);
  });
});

describe('the overlap rule', () => {
  it('plants a clue’s own squares when the patch cannot hold enough for it', () => {
    // The 4 at index 5 and the 1 at index 6 share squares 1, 2, 9 and 10. The 1 caps the
    // patch at one flower, so the 4 needs three more — which is exactly the three squares
    // only it sees, at 0, 4 and 8.
    const { puzzle, marks } = scenario(`
      * . . .
      * 4 1 .
      * * . .
      . . . .
    `);

    const found = deduce(puzzle, marks, 'overlap');

    expect(found?.technique).toBe('overlap');
    expect(settles(found)).toEqual({ 0: 'flower', 4: 'flower', 8: 'flower' });
    expect(found).toMatchObject({ clue: 5, other: 6, least: 1, most: 1 });
  });

  it('crosses them when the fewest the patch can hold already satisfies the clue', () => {
    // The 4 at index 6 needs three from the three squares only it sees, so the patch holds
    // at least one — which is all the 1 at index 5 needs. Its own squares are empty.
    const { puzzle, marks } = scenario(`
      . * . *
      . 1 4 *
      . . . *
      . . . .
    `);

    const found = deduce(puzzle, marks, 'overlap');

    expect(found?.technique).toBe('overlap');
    expect(settles(found)).toEqual({ 0: 'cross', 4: 'cross', 8: 'cross' });
  });

  it('leaves them alone when the bounds allow either', () => {
    // Two 2s sharing four squares: the patch can hold nought to two, and neither clue's own
    // squares are settled by that.
    const { puzzle, marks } = scenario(`
      . * * .
      . 2 2 .
      . . . .
      . . . .
    `);

    expect(deduce(puzzle, marks, 'overlap')).toBeNull();
  });

  it('rings both clues for a hint, since the deduction compares the pair', () => {
    const { puzzle, marks } = scenario(`
      * . . .
      * 4 1 .
      * * . .
      . . . .
    `);

    const found = deduce(puzzle, marks, 'overlap')!;

    expect(deductionClues(found)).toEqual([5, 6]);
    expect(deductionPivot(found)).toBeNull();
  });
});

describe('the what-if rule', () => {
  // Basic, subset and overlap run out on this board with squares still blank. Supposing a
  // flower on one of them breaks a clue two firings of the basic rule later.
  const needsWhatIf = `
    * . 1 *
    . 1 . 1
    0 . . 1
    . 1 * .
  `;

  it('settles a square whose hypothesis breaks a clue within the cap', () => {
    const { puzzle } = scenario(needsWhatIf);
    const stuck = settle(puzzle, emptyMarks(puzzle), 'overlap');

    expect(stuck.solved).toBe(false);

    const found = deduce(puzzle, stuck.marks, 'what-if');

    expect(found?.technique).toBe('what-if');
    expect(found).toMatchObject({ firings: expect.any(Number) });
    if (found?.technique !== 'what-if') throw new Error('unreachable');
    expect(found.firings).toBeLessThanOrEqual(MAX_WHAT_IF_FIRINGS);
    // The square it settles is the one it supposed, and it settles it the other way.
    expect(found.settles).toEqual([
      { index: found.pivot, mark: found.supposed === 'flower' ? 'cross' : 'flower' },
    ]);
  });

  it('agrees with the planted solution about the square it settles', () => {
    const { puzzle } = scenario(needsWhatIf);
    const stuck = settle(puzzle, emptyMarks(puzzle), 'overlap');
    const found = deduce(puzzle, stuck.marks, 'what-if')!;

    expect(agreesWithSolution(puzzle, apply(stuck.marks, found))).toBe(true);
  });

  it('rings the square it supposes rather than a clue, which is what a hint shows', () => {
    const { puzzle } = scenario(needsWhatIf);
    const stuck = settle(puzzle, emptyMarks(puzzle), 'overlap');
    const found = deduce(puzzle, stuck.marks, 'what-if')!;

    expect(deductionPivot(found)).not.toBeNull();
    expect(deductionClues(found)).toHaveLength(1);
  });

  // A chain of five firings is one step past the cap, and the cap is what keeps a hint to
  // something a player can hold in their head.
  const pastTheCap = `
    . * 2 1
    2 3 * .
    * . . 2
    . 1 1 *
  `;

  it('refuses a hypothesis one step past the cap', () => {
    const { puzzle } = scenario(pastTheCap);
    const stuck = settle(puzzle, emptyMarks(puzzle), 'overlap');

    expect(deduce(puzzle, stuck.marks, 'what-if', MAX_WHAT_IF_FIRINGS)).toBeNull();
  });

  it('takes the same hypothesis with one more firing allowed', () => {
    const { puzzle } = scenario(pastTheCap);
    const stuck = settle(puzzle, emptyMarks(puzzle), 'overlap');

    const found = deduce(puzzle, stuck.marks, 'what-if', MAX_WHAT_IF_FIRINGS + 1);

    expect(found?.technique).toBe('what-if');
    if (found?.technique !== 'what-if') throw new Error('unreachable');
    expect(found.firings).toBe(MAX_WHAT_IF_FIRINGS + 1);
  });
});

describe('deduce', () => {
  it('takes the simplest technique that applies when several do', () => {
    // Two deductions are on offer here. The 0 at index 3 crosses the three squares it sees,
    // which is basic; and the two 2s make the subset deduction that crosses 0 and 1. A
    // careful player takes the 0 first, and so does the solver.
    const { puzzle, marks } = scenario(`
      . . . 0
      * 2 . .
      . 2 * .
      x x x .
    `);

    const first = deduce(puzzle, marks, 'what-if');

    expect(first?.technique).toBe('basic');
    // The subset was there all along: it is what comes next once the 0 is spent.
    expect(deduce(puzzle, apply(marks, first!), 'what-if')?.technique).toBe('subset');
  });

  it('stops at the level it is asked for rather than reaching for a harder rule', () => {
    const { puzzle, marks } = scenario(`
      * * * .
      * 5 . .
      . 2 * .
      x x x .
    `);

    expect(deduce(puzzle, marks, 'basic')).toBeNull();
    expect(deduce(puzzle, marks, 'subset')?.technique).toBe('subset');
  });

  it('returns null rather than guessing when nothing applies', () => {
    // Two 1s that see each other's squares and nothing else: the flower could be in either
    // of two places, so there is no deduction and the solver says so.
    const { puzzle, marks } = scenario(`
      . . .
      1 * 1
      . . .
    `);

    expect(deduce(puzzle, marks, 'what-if')).toBeNull();
  });
});

describe('settle', () => {
  it('runs to a fixed point and says the board came out', () => {
    const { puzzle } = scenario(`
      0 0 . .
      . 1 . 1
      1 2 * 2
      * 2 2 *
    `);

    const done = settle(puzzle);

    expect(done.solved).toBe(true);
    expect(isSolved(puzzle, done.marks)).toBe(true);
    expect(agreesWithSolution(puzzle, done.marks)).toBe(true);
  });

  it('never settles a square against the solution on a board it cannot finish', () => {
    // A board the built techniques stop short of. What matters is not that it stops but
    // that everything it did settle on the way is right: a solver that guessed would deal
    // boards that cannot be reasoned out (PLAY-1).
    const { puzzle } = scenario(`
      . * 2 1
      2 3 * .
      * . . 2
      . 1 1 *
    `);

    const stopped = settle(puzzle);

    expect(stopped.solved).toBe(false);
    expect(agreesWithSolution(puzzle, stopped.marks)).toBe(true);
  });

  it('is a no-op on a board that is already settled', () => {
    const { puzzle } = scenario(`
      0 0 . .
      . 1 . 1
      1 2 * 2
      * 2 2 *
    `);

    const once = settle(puzzle);

    expect(settle(puzzle, once.marks).marks).toEqual(once.marks);
  });
});

describe('rate', () => {
  const tiers = {
    basic: `
      0 0 . .
      . 1 . 1
      1 2 * 2
      * 2 2 *
    `,
    subset: `
      2 . 2 .
      * * * 1
      4 6 . 2
      * * * .
    `,
    overlap: `
      . 1 3 *
      1 * . *
      . . 3 1
      1 * . .
    `,
    'what-if': `
      * . 1 *
      . 1 . 1
      0 . . 1
      . 1 * .
    `,
  } as const;

  it.each(Object.keys(tiers) as (keyof typeof tiers)[])(
    'names %s as the tier of a board built to force it',
    (tier) => {
      const { puzzle } = scenario(tiers[tier]);
      const rating = rate(puzzle);

      expect(rating.solved).toBe(true);
      expect(rating.tier).toBe(tier);
      expect(rating.counts[tier]).toBeGreaterThan(0);
    },
  );

  it('counts nothing harder than the tier it names', () => {
    const { puzzle } = scenario(tiers.subset);
    const rating = rate(puzzle);

    expect(rating.counts.overlap).toBe(0);
    expect(rating.counts['what-if']).toBe(0);
  });

  it('counts the basic moves visible on the empty board, which is a level’s openings', () => {
    const { puzzle } = scenario(tiers.basic);

    // The two 0s at the top, and the two 2s at the bottom right, are all readable at once.
    expect(rate(puzzle).openings).toBe(4);
  });

  it('reports the longest what-if chain, which is what an Expert board is rated on', () => {
    const { puzzle } = scenario(tiers['what-if']);
    const rating = rate(puzzle);

    expect(rating.longestChain).toBeGreaterThan(0);
    expect(rating.longestChain).toBeLessThanOrEqual(MAX_WHAT_IF_FIRINGS);
    expect(rating.totalChain).toBeGreaterThanOrEqual(rating.longestChain);
  });

  it('rates a board the same way every time, on every machine', () => {
    const { puzzle } = scenario(tiers.overlap);

    expect(rate(puzzle)).toEqual(rate(puzzle));
  });

  it('says a board it cannot finish is not solved, and names no tier it did not use', () => {
    const { puzzle } = scenario(`
      . . .
      1 * 1
      . . .
    `);

    const rating = rate(puzzle);

    expect(rating.solved).toBe(false);
    expect(rating.tier).toBeNull();
    expect(rating.steps).toBe(0);
  });
});
