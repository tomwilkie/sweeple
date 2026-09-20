import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BLOOM_GAP_MS, OpponentBlooms } from './opponentBlooms.ts';
import type { Event, Seat } from '../model/wire.ts';

let next = 0;
const claim = (seat: Seat, square: number): Event => ({
  seq: next++,
  seat,
  at: 0,
  kind: 'claim',
  square,
});

beforeEach(() => {
  next = 0;
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** A queue and the squares it has landed, which is all a caller of this class cares about. */
function build(reducedMotion = false) {
  const landed: number[] = [];
  const blooms = new OpponentBlooms();
  const how = {
    land: (event: Event) => {
      if (event.kind === 'claim') landed.push(event.square);
    },
    reducedMotion,
  };

  return {
    blooms,
    landed,
    offer: (events: Event[], mine: Seat = 0, relayRoom = 'easy-1/7k3qz') =>
      blooms.offer(events, mine, -1, relayRoom, how),
  };
}

describe('the clock behind their flowers (UX-6)', () => {
  it('lands mine at once and holds theirs for the queue', () => {
    const { landed, offer } = build();

    offer([claim(0, 6), claim(1, 9)]);

    expect(landed).toEqual([6]);
  });

  it('plays one flower, then waits a beat before the next', () => {
    const { landed, offer } = build();

    offer([claim(1, 6), claim(1, 9)]);
    expect(landed).toEqual([]);

    vi.advanceTimersByTime(BLOOM_GAP_MS);
    expect(landed).toEqual([6]);

    // The second waits rather than overlapping the first.
    vi.advanceTimersByTime(BLOOM_GAP_MS - 1);
    expect(landed).toEqual([6]);

    vi.advanceTimersByTime(1);
    expect(landed).toEqual([6, 9]);
  });

  it('clears the one on screen when the queue runs out, and stops its clock', () => {
    const { blooms, offer } = build();

    offer([claim(1, 6)]);
    vi.advanceTimersByTime(BLOOM_GAP_MS);
    expect(blooms.getSnapshot().playing?.kind === 'claim').toBe(true);

    vi.advanceTimersByTime(BLOOM_GAP_MS);
    expect(blooms.getSnapshot().playing).toBeNull();

    // Nothing left to play, so nothing is still ticking.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('tells its subscribers as the queue moves', () => {
    const { blooms, offer } = build();
    let told = 0;
    const unsubscribe = blooms.subscribe(() => {
      told += 1;
    });

    offer([claim(1, 6)]);
    expect(told).toBeGreaterThan(0);

    const before = told;
    vi.advanceTimersByTime(BLOOM_GAP_MS);
    expect(told).toBeGreaterThan(before);

    unsubscribe();
    const after = told;
    vi.advanceTimersByTime(BLOOM_GAP_MS * 3);
    expect(told).toBe(after);
  });

  it('lands the lot at once under prefers-reduced-motion', () => {
    const { landed, offer } = build(true);

    offer([claim(1, 6), claim(1, 9), claim(1, 15)]);

    // Not no acknowledgement at all: the flowers are there, they just do not animate.
    expect(landed).toEqual([6, 9, 15]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps one clock however many batches arrive', () => {
    const { offer } = build();

    offer([claim(1, 6)]);
    offer([claim(1, 9)]);
    offer([claim(1, 15)]);

    expect(vi.getTimerCount()).toBe(1);
  });

  it('starts a queue of its own for a room it has not seen (PLAY-10)', () => {
    const { landed, offer } = build();

    // A round of the first room, whose sequence numbers are its own.
    offer([claim(1, 6), claim(0, 9)]);
    vi.advanceTimersByTime(BLOOM_GAP_MS * 4);
    expect(landed).toEqual([9, 6]);

    // A rematch is a different room, and its log starts again at zero. Carried over, the mark
    // the last room left behind would read every flower of this one as already seen.
    next = 0;
    offer([claim(0, 3), claim(1, 4)], 0, 'easy-2/7k3qz');
    vi.advanceTimersByTime(BLOOM_GAP_MS * 4);

    expect(landed).toEqual([9, 6, 3, 4]);
  });

  it('drops a flower still waiting for a board that has gone (PLAY-10)', () => {
    const { landed, offer } = build();

    offer([claim(1, 6)]);
    next = 0;
    offer([claim(1, 3)], 0, 'easy-2/7k3qz');
    vi.advanceTimersByTime(BLOOM_GAP_MS * 4);

    // The flower of the room they left never lands on the board they moved to.
    expect(landed).toEqual([3]);
  });

  it('stops for good when it is told to', () => {
    const { blooms, landed, offer } = build();

    offer([claim(1, 6), claim(1, 9)]);
    blooms.stop();

    vi.advanceTimersByTime(BLOOM_GAP_MS * 5);

    expect(landed).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
