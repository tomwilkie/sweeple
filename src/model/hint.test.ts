import { describe, expect, it } from 'vitest';
import { hintSettled, hintView } from './hint.ts';
import { deduce, emptyMarks, settle, type Deduction } from './solver.ts';
import { scenario } from './testBoards.ts';
import type { Hint, Mark, Puzzle, Technique } from './types.ts';

/** The next deduction on a board, as a hint would hold it. */
function hintFor(puzzle: Puzzle, marks: readonly Mark[], upTo: Technique): Hint {
  const deduction = deduce(puzzle, marks, upTo);
  if (deduction === null) throw new Error('the board offered no deduction to hint at');
  return { deduction, stage: 1 };
}

const at = (hint: Hint, stage: 1 | 2): Hint => ({ ...hint, stage });

describe('a hint on a basic deduction', () => {
  // The 1 at index 0 has its flower planted at 1, so the two blanks around it are empty.
  const { puzzle, marks } = scenario(`
    1 f .
    . . .
    . . .
  `);
  const hint = hintFor(puzzle, marks, 'basic');

  it('rings the clue and says what to look for, without giving it away', () => {
    const view = hintView(puzzle, hint);

    expect(view.clues).toEqual([0]);
    expect(view.pivot).toBeNull();
    expect(view.targets).toEqual([]);
    expect(view.text).toBe(
      'Look at the highlighted 1: it can be settled on its own. Can you see how?',
    );
  });

  it('ghosts the marks it wants and says why, with the board’s own numbers in it', () => {
    const view = hintView(puzzle, at(hint, 2));

    expect(view.targets).toEqual([
      { index: 3, mark: 'cross' },
      { index: 4, mark: 'cross' },
    ]);
    expect(view.text).toBe(
      'This 1 already has its one flower, so the two blank squares around it are empty.',
    );
  });

  it('says so the other way round when the clue pins its flowers', () => {
    // The 2 at index 0 sees 1, 3 and 4; with 4 crossed, its two flowers can only be 1 and 3.
    const pinned = scenario(`
      2 * .
      * x .
      . . .
    `);
    const view = hintView(pinned.puzzle, at(hintFor(pinned.puzzle, pinned.marks, 'basic'), 2));

    expect(view.text).toBe(
      'This 2 has two blank squares left and two more to find, so every one of them is a flower.',
    );
  });

  it('says a 0 has no flowers around it at all, rather than "its no flowers"', () => {
    const zero = scenario(`
      0 . .
      . . *
      . * .
    `);
    const view = hintView(zero.puzzle, at(hintFor(zero.puzzle, zero.marks, 'basic'), 2));

    expect(view.text).toBe(
      'This 0 has no flowers around it at all, so the three blank squares around it are empty.',
    );
  });
});

describe('a hint on a subset deduction', () => {
  // The 5 sees everything the 2 sees and three squares besides, and needs three more.
  const { puzzle, marks } = scenario(`
    * * * .
    * 5 . .
    . 2 * .
    x x x .
  `);
  const hint = hintFor(puzzle, marks, 'subset');

  it('rings both clues and says to compare them', () => {
    const view = hintView(puzzle, hint);

    expect(view.clues).toEqual([5, 9]);
    expect(view.text).toBe(
      'Compare the two highlighted clues: one of them sees everything the other sees, and more.',
    );
  });

  it('quotes the difference and the squares it settles', () => {
    expect(hintView(puzzle, at(hint, 2)).text).toBe(
      'The 5 needs three more than the 2 does, and it has exactly three squares the 2 cannot see, so all of them are flowers.',
    );
  });

  it('says it the crossing way when the two need the same', () => {
    const same = scenario(`
      . . . .
      * 2 . .
      . 2 * .
      x x x .
    `);
    const view = hintView(same.puzzle, at(hintFor(same.puzzle, same.marks, 'subset'), 2));

    expect(view.text).toBe(
      'The 2 and the 2 both still need two, and everything the 2 sees the 2 sees too, so the three squares only the 2 can see are empty.',
    );
  });
});

describe('a hint on an overlap deduction', () => {
  // The 1 caps the shared patch at one flower, so the 4 needs three from its own squares.
  const { puzzle, marks } = scenario(`
    * . . .
    * 4 1 .
    * * . .
    . . . .
  `);
  const hint = hintFor(puzzle, marks, 'overlap');

  it('rings both clues and says they share some squares', () => {
    const view = hintView(puzzle, hint);

    expect(view.clues).toEqual([5, 6]);
    expect(view.text).toBe(
      'Compare the two highlighted clues: they share some squares, and each sees some the other cannot.',
    );
  });

  it('quotes the cap on the shared patch', () => {
    expect(hintView(puzzle, at(hint, 2)).text).toBe(
      'The 1 caps the four shared squares at one, so the 4 must find its other three in the squares only it can see.',
    );
  });

  it('quotes the floor when the patch already holds what the clue needs', () => {
    const floored = scenario(`
      . * . *
      . 1 4 *
      . . . *
      . . . .
    `);
    const view = hintView(floored.puzzle, at(hintFor(floored.puzzle, floored.marks, 'overlap'), 2));

    expect(view.text).toBe(
      'The 4 forces at least one into the four shared squares — all the 1 still needs — so the three squares only it can see are empty.',
    );
  });
});

describe('a hint on a what-if deduction', () => {
  const { puzzle } = scenario(`
    * . 1 *
    . 1 . 1
    0 . . 1
    . 1 * .
  `);
  const stuck = settle(puzzle, emptyMarks(puzzle), 'overlap').marks;
  const hint = hintFor(puzzle, stuck, 'what-if');

  it('rings the square to test rather than a clue, and says which way to suppose it', () => {
    const view = hintView(puzzle, hint);

    expect(view.clues).toEqual([]);
    expect(view.pivot).toBe((hint.deduction as Deduction & { pivot: number }).pivot);
    expect(view.text).toMatch(
      /^Suppose a (flower|cross) on the highlighted square, and follow the clues on from there\.$/,
    );
  });

  it('says what breaks, how many steps on, and what that leaves', () => {
    const view = hintView(puzzle, at(hint, 2));

    expect(view.text).toMatch(
      /^Suppose a (flower|cross) here and the \d+ (ends up with more flowers than it asks for|runs out of squares to put its flowers in) (at once|\w+ steps? on), so this square (is empty|holds a flower)\.$/,
    );
  });
});

describe('hintSettled', () => {
  const { puzzle, marks } = scenario(`
    1 f .
    . . .
    . . .
  `);
  const hint = hintFor(puzzle, marks, 'basic');

  it('is false while any square it pointed at is still blank', () => {
    expect(hintSettled(hint, marks)).toBe(false);

    const half = [...marks];
    half[3] = 'cross';
    expect(hintSettled(hint, half)).toBe(false);
  });

  it('is true once every one carries the mark it wanted', () => {
    const both = [...marks];
    both[3] = 'cross';
    both[4] = 'cross';

    expect(hintSettled(hint, both)).toBe(true);
  });

  it('is false when a square carries the wrong mark rather than none', () => {
    const wrong = [...marks];
    wrong[3] = 'flower';
    wrong[4] = 'cross';

    expect(hintSettled(hint, wrong)).toBe(false);
  });
});
