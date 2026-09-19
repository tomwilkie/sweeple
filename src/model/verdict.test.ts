import { describe, expect, it } from 'vitest';
import { gameReducer, newGame } from './game.ts';
import { scenario } from './testBoards.ts';
import { costsALife, flashFor, isOpen, isOut, isOver, verdictOf } from './verdict.ts';
import { MAX_LIVES, type Verdict } from './types.ts';

// A flower at 6, a clue at 0 and 5, and empty squares everywhere else.
const { puzzle } = scenario(`
  0 . . .
  . 2 * .
  . * . .
  . . . *
`);

const empty = newGame(puzzle);

describe('verdictOf', () => {
  it('says planted where a flower stands', () => {
    expect(verdictOf(puzzle, empty, 6)).toBe('planted');
  });

  it('says wrong where none does', () => {
    expect(verdictOf(puzzle, empty, 3)).toBe('wrong');
  });

  it('says settled where one already stands', () => {
    const planted = gameReducer(puzzle, empty, { type: 'plant', index: 6, now: 0, relayed: false });

    expect(verdictOf(puzzle, planted, 6)).toBe('settled');
  });

  it('refuses a clue tile', () => {
    expect(verdictOf(puzzle, empty, 5)).toBe('refused');
  });

  it('refuses a square that is not on the board', () => {
    expect(verdictOf(puzzle, empty, 999)).toBe('refused');
  });

  it('refuses a paused board', () => {
    const paused = gameReducer(puzzle, empty, { type: 'pause', by: 'them', forMs: 0, now: 0 });

    expect(verdictOf(puzzle, paused, 6)).toBe('refused');
  });

  it('refuses a finished one', () => {
    const over = gameReducer(puzzle, empty, { type: 'giveUp', now: 0, by: 'you' });

    expect(verdictOf(puzzle, over, 3)).toBe('refused');
  });

  it('never says theirs, which is the relay’s to say', () => {
    const everywhere = puzzle.cells.map((_, index) => verdictOf(puzzle, empty, index));

    expect(everywhere).not.toContain('theirs');
  });
});

describe('the flash a verdict earns (UX-18)', () => {
  // Red is for a wrong flower. A square already settled is not a mistake and costs nothing,
  // and neither is one the other player reached first, so both flash amber.
  const flashes: Record<Verdict, 'wrong' | 'settled' | null> = {
    planted: null,
    wrong: 'wrong',
    settled: 'settled',
    theirs: 'settled',
    refused: null,
  };

  it.each(Object.entries(flashes))('flashes %s as %s', (verdict, flash) => {
    expect(flashFor(verdict as Verdict)).toBe(flash);
  });

  it('costs a life for a wrong flower and nothing else', () => {
    const costly = (Object.keys(flashes) as Verdict[]).filter(costsALife);

    expect(costly).toEqual(['wrong']);
  });
});

describe('what state the board is in', () => {
  it('is open until it is paused or ended', () => {
    expect(isOpen(puzzle, empty)).toBe(true);
  });

  it('is over when a player has spent every life', () => {
    const spent = { ...empty, mistakes: { you: MAX_LIVES, them: 0 } };

    expect(isOut(spent, 'you')).toBe(true);
    expect(isOut(spent, 'them')).toBe(false);
    expect(isOver(puzzle, spent)).toBe(true);
    expect(isOpen(puzzle, spent)).toBe(false);
  });

  it('is over when the other player has spent theirs, since a match that ended has ended', () => {
    expect(isOver(puzzle, { ...empty, mistakes: { you: 0, them: MAX_LIVES } })).toBe(true);
  });
});
