import { describe, expect, it } from 'vitest';
import { scenario } from './testBoards.ts';

// Every solver test is read against the picture it is written as, so the picture had better
// be the board. These check the guard that makes that true.
describe('scenario', () => {
  it('reads clues, flowers, crosses and blanks off a picture', () => {
    const { puzzle, marks } = scenario(`
      1 f .
      x . .
      . . .
    `);

    expect(puzzle.size).toBe(3);
    expect(puzzle.cells[0]).toEqual({ kind: 'clue', value: 1 });
    expect(puzzle.cells[1]).toEqual({ kind: 'square' });
    expect(puzzle.solution[1]).toBe(true);
    expect(marks[1]).toBe('flower');
    expect(marks[3]).toBe('cross');
    expect(marks[2]).toBe('unknown');
  });

  it('throws when a clue does not count the flowers drawn around it', () => {
    expect(() =>
      scenario(`
        3 * .
        . . .
        . . .
      `),
    ).toThrow(/says 3 and 1 flowers stand around it/);
  });

  it('throws on a board that is not square', () => {
    expect(() => scenario('. . .\n. .')).toThrow(/A board is square/);
  });

  it('throws on a cell it does not know', () => {
    expect(() => scenario('. ?\n. .')).toThrow(/"\?" is not a cell/);
  });

  it('gives a clue tile no flower, since clue tiles hold none', () => {
    const { puzzle } = scenario(`
      0 . .
      . . .
      . . .
    `);

    expect(puzzle.solution[0]).toBe(false);
  });
});
