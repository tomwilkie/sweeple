import { beforeEach, describe, expect, it } from 'vitest';
import { foldMatch, livesLeft, matchOpen, matchOver } from './match.ts';
import { scenario } from './testBoards.ts';
import type { Event, Seat } from './wire.ts';

// Flowers at 6, 9 and 15.
const { puzzle } = scenario(`
  0 . . .
  . 2 * .
  . * . .
  . . . *
`);

let next = 0;
function claim(seat: Seat, square: number, seq = next++): Event {
  return { seq, seat, at: 0, kind: 'claim', square };
}
function mistake(seat: Seat, square?: number, seq = next++): Event {
  return { seq, seat, at: 0, kind: 'mistake', ...(square === undefined ? {} : { square }) };
}
function cross(seat: Seat, squares: number[], on = true, seq = next++): Event {
  return { seq, seat, at: 0, kind: 'cross', squares, on };
}

// The sequence numbers are the point of half these tests, so every test starts from zero.
beforeEach(() => {
  next = 0;
});

describe('the match fold (PLAY-4)', () => {
  it('gives a flower to whoever claimed it first', () => {
    const reading = foldMatch(puzzle, [claim(0, 6), claim(1, 6)], 0);

    expect(reading.owners[6]).toBe('you');
  });

  it('reads the same log the other way round from the other seat', () => {
    const events = [claim(0, 6), claim(1, 9)];

    expect(foldMatch(puzzle, events, 0).owners).toEqual({ 6: 'you', 9: 'them' });
    expect(foldMatch(puzzle, events, 1).owners).toEqual({ 6: 'them', 9: 'you' });
  });

  it('changes nothing when a tail is replayed', () => {
    const events = [claim(0, 6), claim(1, 9)];

    expect(foldMatch(puzzle, [...events, ...events.slice(1)], 0)).toMatchObject({
      owners: { 6: 'you', 9: 'them' },
      seq: 2,
      gap: false,
    });
  });

  it('stops on a gap rather than skipping it, so no owner is silently lost', () => {
    // Sequence 1 never arrived. Folding on would file the flower at 15 under the wrong player.
    const reading = foldMatch(puzzle, [claim(0, 6), claim(1, 15, 2)], 0);

    expect(reading.gap).toBe(true);
    expect(reading.seq).toBe(1);
    expect(reading.owners).toEqual({ 6: 'you' });
  });

  it('reports the sequence to ask again from', () => {
    expect(foldMatch(puzzle, [claim(0, 6), claim(1, 9)], 0).seq).toBe(2);
    expect(foldMatch(puzzle, [], 0).seq).toBe(0);
  });

  it('plants nothing for a claim the solution says is empty, and advances all the same', () => {
    // The whole of what a lying client can do: its claim reaches the log, and this screen
    // checks it against the board and draws nothing (ARCH-4).
    const reading = foldMatch(puzzle, [claim(1, 3), claim(0, 6)], 0);

    expect(reading.owners).toEqual({ 6: 'you' });
    expect(reading.seq).toBe(2);
    expect(reading.gap).toBe(false);
  });

  it('plants nothing for a claim on a clue tile', () => {
    expect(foldMatch(puzzle, [claim(1, 5)], 0).owners).toEqual({});
  });

  it('counts both players’ lives from the log', () => {
    const reading = foldMatch(puzzle, [mistake(0), mistake(1), mistake(1)], 0);

    expect(reading.mistakes).toEqual({ you: 1, them: 2 });
    expect(livesLeft(reading, 'you')).toBe(2);
    expect(livesLeft(reading, 'them')).toBe(1);
  });

  it('ends the match on a third mistake, with the other player winning (PLAY-6)', () => {
    const reading = foldMatch(puzzle, [mistake(1), mistake(1), mistake(1)], 0);

    expect(reading.out).toBe('them');
    expect(matchOver(reading)).toBe(true);
    expect(livesLeft(reading, 'them')).toBe(0);
  });

  it('says the board is cleared when every flower has an owner', () => {
    const reading = foldMatch(puzzle, [claim(0, 6), claim(1, 9), claim(0, 15)], 0);

    expect(reading.cleared).toBe(true);
    expect(matchOver(reading)).toBe(true);
  });

  it('is not over while a flower is still to be found', () => {
    expect(matchOver(foldMatch(puzzle, [claim(0, 6)], 0))).toBe(false);
  });

  it('takes the log in whatever order it arrives', () => {
    const events = [claim(0, 6), claim(1, 9), claim(0, 15)];

    expect(foldMatch(puzzle, events.reverse(), 0)).toMatchObject({
      owners: { 6: 'you', 9: 'them', 15: 'you' },
      seq: 3,
      gap: false,
    });
  });
});

describe('the other player’s notes (PLAY-5)', () => {
  it('keeps their crosses, by square', () => {
    const reading = foldMatch(puzzle, [cross(1, [1, 2]), cross(1, [3])], 0);

    expect(reading.theirMarks).toEqual({ 1: 'cross', 2: 'cross', 3: 'cross' });
  });

  it('keeps none of your own, which are already on your board', () => {
    expect(foldMatch(puzzle, [cross(0, [1, 2])], 0).theirMarks).toEqual({});
  });

  it('takes a cross of theirs back when they clear the square', () => {
    const reading = foldMatch(puzzle, [cross(1, [1, 2]), cross(1, [1], false)], 0);

    expect(reading.theirMarks).toEqual({ 2: 'cross' });
  });

  it('marks the square a mistake of theirs was made on', () => {
    const reading = foldMatch(puzzle, [mistake(1, 1)], 0);

    expect(reading.theirMarks).toEqual({ 1: 'mistake' });
    expect(reading.mistakes.them).toBe(1);
  });

  it('keeps a mistake of theirs under a cross laid over it', () => {
    const reading = foldMatch(puzzle, [mistake(1, 1), cross(1, [1])], 0);

    expect(reading.theirMarks).toEqual({ 1: 'mistake' });
  });

  it('marks nothing for a mistake from a relay that predates the square', () => {
    const reading = foldMatch(puzzle, [mistake(1)], 0);

    expect(reading.theirMarks).toEqual({});
    expect(reading.mistakes.them).toBe(1);
  });

  it('marks no clue tile, whatever a client names', () => {
    expect(foldMatch(puzzle, [cross(1, [5]), mistake(1, 1)], 0).theirMarks).toEqual({
      1: 'mistake',
    });
  });

  it('reads their notes the other way round from the other seat', () => {
    const events = [cross(0, [1]), cross(1, [2])];

    expect(foldMatch(puzzle, events, 0).theirMarks).toEqual({ 2: 'cross' });
    expect(foldMatch(puzzle, events, 1).theirMarks).toEqual({ 1: 'cross' });
  });

  it('advances the sequence past an event kind it has never heard of (ARCH-5)', () => {
    // A relay deployed ahead of this client sends something new. Read as a claim it would
    // plant a flower nobody claimed; ignored, the fold carries on to the events after it.
    const later = { seq: next++, seat: 1, at: 0, kind: 'semaphore' } as unknown as Event;
    const reading = foldMatch(puzzle, [later, claim(0, 6)], 0);

    expect(reading.owners).toEqual({ 6: 'you' });
    expect(reading.seq).toBe(2);
    expect(reading.gap).toBe(false);
  });
});

describe('matchOpen (PLAY-8)', () => {
  it('is shut while a room is short of a player', () => {
    expect(matchOpen([0], [])).toBe(false);
    expect(matchOpen([], [])).toBe(false);
  });

  it('opens on two players on the roster', () => {
    expect(matchOpen([0, 1], [])).toBe(true);
  });

  it('opens on an event in the log, for when the roster is not to hand', () => {
    expect(matchOpen([0], [claim(1, 6)])).toBe(true);
  });
});
