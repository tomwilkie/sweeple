import { beforeEach, describe, expect, it } from 'vitest';
import { NO_BLOOMS, blooming, drain, offer, step, type Blooms } from './opponentBloom.ts';
import type { Event, Seat } from './wire.ts';

let next = 0;
function claim(seat: Seat, square: number, seq = next++): Event {
  return { seq, seat, at: 0, kind: 'claim', square };
}
function mistake(seat: Seat, square: number, seq = next++): Event {
  return { seq, seat, at: 0, kind: 'mistake', square };
}
function cross(seat: Seat, squares: number[], seq = next++): Event {
  return { seq, seat, at: 0, kind: 'cross', squares, on: true };
}
// The sequence numbers are the point of half these tests, so the counter is reset before each
// one rather than by a helper that might be called after the events are built.
beforeEach(() => {
  next = 0;
});

const squares = (events: readonly Event[]) =>
  events.map((event) => (event.kind === 'claim' ? event.square : -1));

describe('offering the log (UX-6)', () => {
  it('queues their flowers and lands mine at once', () => {
    const { blooms, atOnce } = offer(NO_BLOOMS, [claim(1, 6), claim(0, 9)], 0, -1);

    expect(squares(blooms.queued)).toEqual([6]);
    expect(squares(atOnce)).toEqual([9]);
  });

  it.each([
    // A mistake lands at once, rather than blooming the square it names.
    ['a mistake', () => mistake(1, 3)],
    // A note that danced would make the board unreadable.
    ['a stroke of crosses', () => cross(1, [1, 2, 3])],
  ])('lands %s of theirs at once', (_, event) => {
    const { blooms, atOnce } = offer(NO_BLOOMS, [event()], 0, -1);

    expect(blooms.queued).toEqual([]);
    expect(atOnce).toHaveLength(1);
  });

  it('skips a welcome backlog whole, rather than blooming the round on a locked phone', () => {
    // Everything up to sequence 2 is catch-up; the flower at sequence 3 is live play.
    const events = [claim(1, 6), claim(1, 9), claim(1, 15), claim(1, 1)];
    const { blooms, atOnce } = offer(NO_BLOOMS, events, 0, 2);

    expect(squares(atOnce)).toEqual([6, 9, 15]);
    expect(squares(blooms.queued)).toEqual([1]);
  });

  it('blooms the first live flower after a backlog', () => {
    const backlog = [claim(1, 6), claim(1, 9)];
    const first = offer(NO_BLOOMS, backlog, 0, 1);
    expect(first.blooms.queued).toEqual([]);

    const second = offer(first.blooms, [claim(1, 15)], 0, 1);
    expect(squares(second.blooms.queued)).toEqual([15]);
  });

  it('queues nothing twice when the same log is offered again', () => {
    const events = [claim(1, 6), claim(1, 9)];
    const once = offer(NO_BLOOMS, events, 0, -1);
    const twice = offer(once.blooms, events, 0, -1);

    expect(twice.blooms.queued).toEqual(once.blooms.queued);
    expect(twice.atOnce).toEqual([]);
  });

  it('lands the stalest without a bloom when a flurry overruns the queue', () => {
    // Eleven flowers at squares 1 to 11, against a queue that holds eight.
    const flurry = Array.from({ length: 11 }, (_, index) => claim(1, index + 1));
    const { blooms, atOnce } = offer(NO_BLOOMS, flurry, 0, -1);

    expect(squares(atOnce)).toEqual([1, 2, 3]);
    // The freshest are the ones that get to bloom.
    expect(squares(blooms.queued)).toEqual([4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('never drops the one on screen to make room', () => {
    const playing = claim(1, 60);
    const full: Blooms = { queued: [], playing, seen: 0 };
    const flurry = Array.from({ length: 10 }, (_, index) => claim(1, index + 1, index + 1));

    expect(offer(full, flurry, 0, -1).blooms.playing).toBe(playing);
  });
});

describe('playing one (UX-6)', () => {
  it('takes the oldest waiting flower and puts it on screen', () => {
    const { blooms } = offer(NO_BLOOMS, [claim(1, 6), claim(1, 9)], 0, -1);
    const first = step(blooms);

    expect(squares([first.landing!])).toEqual([6]);
    expect(first.blooms.playing).toBe(first.landing);

    const second = step(first.blooms);
    expect(squares([second.landing!])).toEqual([9]);
  });

  it('lands nothing and clears the screen when the queue runs out', () => {
    const { blooms } = offer(NO_BLOOMS, [claim(1, 6)], 0, -1);
    const played = step(blooms);
    const after = step(played.blooms);

    expect(after.landing).toBeNull();
    expect(after.blooms.playing).toBeNull();
  });

  it('says whether anything is waiting or on screen, which is what the clock runs on', () => {
    expect(blooming(NO_BLOOMS)).toBe(false);

    const { blooms } = offer(NO_BLOOMS, [claim(1, 6)], 0, -1);
    expect(blooming(blooms)).toBe(true);

    const played = step(blooms);
    expect(blooming(played.blooms)).toBe(true);
    expect(blooming(step(played.blooms).blooms)).toBe(false);
  });
});

describe('landing the lot at once', () => {
  it('hands back everything still waiting, which is the reduced-motion path', () => {
    const { blooms } = offer(NO_BLOOMS, [claim(1, 6), claim(1, 9)], 0, -1);
    const drained = drain(blooms);

    expect(squares(drained.landing)).toEqual([6, 9]);
    expect(blooming(drained.blooms)).toBe(false);
  });

  it('keeps how far it has seen, so a drain does not replay the log', () => {
    const events = [claim(1, 6)];
    const drained = drain(offer(NO_BLOOMS, events, 0, -1).blooms);
    const again = offer(drained.blooms, events, 0, -1);

    expect(again.atOnce).toEqual([]);
    expect(blooming(again.blooms)).toBe(false);
  });
});
