import { describe, expect, it } from 'vitest';
import { foldMatch, livesAgree, livesLeft, matchOpen, matchOver } from './match.ts';
import { scenario } from './testBoards.ts';
import { LIVES, type Event, type Seat } from './wire.ts';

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
function mistake(seat: Seat, seq = next++): Event {
  return { seq, seat, at: 0, kind: 'mistake' };
}

function log(...events: Event[]): Event[] {
  next = 0;
  return events;
}

describe('the match fold (PLAY-4)', () => {
  it('gives a flower to whoever claimed it first', () => {
    next = 0;
    const reading = foldMatch(puzzle, [claim(0, 6), claim(1, 6)], 0);

    expect(reading.owners[6]).toBe('you');
  });

  it('reads the same log the other way round from the other seat', () => {
    next = 0;
    const events = [claim(0, 6), claim(1, 9)];

    expect(foldMatch(puzzle, events, 0).owners).toEqual({ 6: 'you', 9: 'them' });
    expect(foldMatch(puzzle, events, 1).owners).toEqual({ 6: 'them', 9: 'you' });
  });

  it('changes nothing when a tail is replayed', () => {
    next = 0;
    const events = [claim(0, 6), claim(1, 9)];
    const once = foldMatch(puzzle, events, 0);

    expect(foldMatch(puzzle, [...events, ...events.slice(1)], 0)).toEqual(once);
  });

  it('stops on a gap rather than skipping it, so no owner is silently lost', () => {
    // Sequence 1 never arrived. Folding on would file the flower at 15 under the wrong player.
    next = 0;
    const reading = foldMatch(puzzle, [claim(0, 6), claim(1, 15, 2)], 0);

    expect(reading.gap).toBe(true);
    expect(reading.seq).toBe(1);
    expect(reading.owners).toEqual({ 6: 'you' });
  });

  it('reports the sequence to ask again from', () => {
    next = 0;
    expect(foldMatch(puzzle, [claim(0, 6), claim(1, 9)], 0).seq).toBe(2);
    expect(foldMatch(puzzle, [], 0).seq).toBe(0);
  });

  it('plants nothing for a claim the solution says is empty, and advances all the same', () => {
    // The whole of what a lying client can do: its claim reaches the log, and this screen
    // checks it against the board and draws nothing (ARCH-4).
    next = 0;
    const reading = foldMatch(puzzle, [claim(1, 3), claim(0, 6)], 0);

    expect(reading.owners).toEqual({ 6: 'you' });
    expect(reading.seq).toBe(2);
    expect(reading.gap).toBe(false);
  });

  it('plants nothing for a claim on a clue tile', () => {
    next = 0;
    expect(foldMatch(puzzle, [claim(1, 5)], 0).owners).toEqual({});
  });

  it('counts both players’ lives from the log', () => {
    next = 0;
    const reading = foldMatch(puzzle, [mistake(0), mistake(1), mistake(1)], 0);

    expect(reading.mistakes).toEqual({ you: 1, them: 2 });
    expect(livesLeft(reading, 'you')).toBe(LIVES - 1);
    expect(livesLeft(reading, 'them')).toBe(LIVES - 2);
  });

  it('ends the match on a third mistake, with the other player winning (PLAY-6)', () => {
    next = 0;
    const reading = foldMatch(puzzle, [mistake(1), mistake(1), mistake(1)], 0);

    expect(reading.out).toBe('them');
    expect(matchOver(reading)).toBe(true);
    expect(livesLeft(reading, 'them')).toBe(0);
  });

  it('says the board is cleared when every flower has an owner', () => {
    next = 0;
    const reading = foldMatch(puzzle, [claim(0, 6), claim(1, 9), claim(0, 15)], 0);

    expect(reading.cleared).toBe(true);
    expect(matchOver(reading)).toBe(true);
  });

  it('is not over while a flower is still to be found', () => {
    next = 0;
    expect(matchOver(foldMatch(puzzle, [claim(0, 6)], 0))).toBe(false);
  });

  it('takes the log in whatever order it arrives', () => {
    next = 0;
    const events = log(claim(0, 6), claim(1, 9), claim(0, 15));

    expect(foldMatch(puzzle, [...events].reverse(), 0)).toEqual(foldMatch(puzzle, events, 0));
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
    next = 0;
    expect(matchOpen([0], [claim(1, 6)])).toBe(true);
  });
});

describe('the two counts of lives', () => {
  it('agree, which is what lets wire.ts import nothing', () => {
    expect(livesAgree()).toBe(true);
  });
});
