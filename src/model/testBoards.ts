/**
 * Hand-built boards for the tests, written as a picture so that a test can be read against
 * the board it reasons about rather than against a list of indices.
 *
 * One token a cell, whitespace between them:
 *
 * | Token   | The cell                                         |
 * | ------- | ------------------------------------------------ |
 * | `0`–`8` | a clue showing that number                       |
 * | `.`     | an empty square, unmarked                        |
 * | `*`     | a square holding a flower, unmarked              |
 * | `x`     | an empty square the player has crossed           |
 * | `f`     | a square holding a flower the player has planted |
 * | `X`     | a square holding a flower the player has crossed |
 *
 * Every clue's number must count the flowers drawn around it, and `scenario` throws naming
 * the clue when it does not. A board that lies about its own clues would make a test pass or
 * fail for a reason nobody could see in it.
 */
import { neighbours } from './grid.ts';
import type { Cell, LevelId, Mark, Puzzle } from './types.ts';

export interface Scenario {
  readonly puzzle: Puzzle;
  readonly marks: Mark[];
}

const SQUARES: Record<string, { flower: boolean; mark: Mark }> = {
  '.': { flower: false, mark: 'unknown' },
  '*': { flower: true, mark: 'unknown' },
  x: { flower: false, mark: 'cross' },
  f: { flower: true, mark: 'flower' },
  X: { flower: true, mark: 'cross' },
};

/** Reads a picture of a board into a puzzle and the marks on it. */
export function scenario(picture: string, level: LevelId = 'expert', seed = 0): Scenario {
  const rows = picture
    .split('\n')
    .map((row) => row.trim())
    .filter((row) => row !== '')
    .map((row) => row.split(/\s+/));

  const size = rows.length;
  if (rows.some((row) => row.length !== size)) {
    throw new Error(`A board is square; this one is ${size} rows of ${rows.map((r) => r.length)}`);
  }

  const cells: Cell[] = [];
  const solution: boolean[] = [];
  const marks: Mark[] = [];

  for (const row of rows) {
    for (const token of row) {
      if (/^[0-8]$/.test(token)) {
        cells.push({ kind: 'clue', value: Number(token) });
        solution.push(false);
        marks.push('unknown');
        continue;
      }

      const square = SQUARES[token];
      if (!square) throw new Error(`"${token}" is not a cell`);

      cells.push({ kind: 'square' });
      solution.push(square.flower);
      marks.push(square.mark);
    }
  }

  const puzzle: Puzzle = { level, seed, size, cells, solution };
  assertCluesCount(puzzle);
  return { puzzle, marks };
}

/** Throws when a clue's number does not count the flowers around it. */
export function assertCluesCount(puzzle: Puzzle): void {
  const all = neighbours(puzzle.size);

  puzzle.cells.forEach((cell, index) => {
    if (cell.kind !== 'clue') return;

    const flowers = all[index]!.filter((cell) => puzzle.solution[cell]).length;
    if (flowers !== cell.value) {
      throw new Error(
        `The clue at ${index} says ${cell.value} and ${flowers} flowers stand around it`,
      );
    }
  });
}

/** The index of a cell, from its row and column, for a test that names one. */
export function at(row: number, column: number, size: number): number {
  return row * size + column;
}
