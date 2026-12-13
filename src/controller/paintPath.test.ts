import { describe, expect, it } from 'vitest';
import { paintPath } from './paintPath.ts';

describe('paintPath', () => {
  // On an 8×8 board, so square 9 is row 1, column 1, and square 63 is the far corner.
  it.each([
    ['one square when the drag has not left it', 5, 5, [5]],
    ['both squares of a step to a neighbour', 0, 1, [0, 1]],
    // The case that drops squares, and the reason this exists.
    ['every square of a fast drag along a row', 0, 5, [0, 1, 2, 3, 4, 5]],
    ['every square of a fast drag down a column', 0, 32, [0, 8, 16, 24, 32]],
    ['every square of a diagonal', 0, 27, [0, 9, 18, 27]],
    ['a row walked backwards', 5, 0, [5, 4, 3, 2, 1, 0]],
    ['a diagonal walked backwards', 27, 0, [27, 18, 9, 0]],
    // Seven columns across and one row down: every column on the way is named once.
    ['a shallow slope, with no square skipped', 0, 15, [0, 1, 2, 3, 12, 13, 14, 15]],
    // Seven rows down and three columns across: every row on the way is named once.
    ['a steep slope, with no square skipped', 2, 61, [2, 10, 19, 27, 36, 44, 53, 61]],
    ['corner to corner', 0, 63, [0, 9, 18, 27, 36, 45, 54, 63]],
    ['corner to corner the other way', 7, 56, [7, 14, 21, 28, 35, 42, 49, 56]],
  ])('names %s', (_, from, to, crossed) => {
    expect(paintPath(from, to, 8)).toEqual(crossed);
  });
});
