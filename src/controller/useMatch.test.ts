/**
 * The fold from the relay's messages to what a match holds. The hook around it needs a
 * socket; the reducer needs nothing, and the rule worth pinning here is which room the
 * numbers it counts in belong to.
 */
import { describe, expect, it } from 'vitest';
import { NOTHING, matchReducer } from './useMatch.ts';
import type { Event, ServerMessage } from '../model/wire.ts';

const WAS = 'easy-1/7k3qz';
const NOW = 'easy-c28w2/7k3qz';

const claim = (seq: number, square: number): Event => ({
  seq,
  seat: 1,
  at: 0,
  kind: 'claim',
  square,
});

const welcome = (events: readonly Event[]): ServerMessage => ({
  type: 'welcome',
  seat: 0,
  seats: [0, 1],
  events,
  caughtUpTo: events.length === 0 ? -1 : events[events.length - 1]!.seq,
});

/** A match part-way through, which is what a rematch leaves behind. */
const played = matchReducer(
  matchReducer(NOTHING, { kind: 'message', relayRoom: WAS, message: welcome([claim(0, 6)]) }),
  { kind: 'message', relayRoom: WAS, message: { type: 'events', events: [claim(1, 9)] } },
);

describe('the room a log belongs to (PLAY-10)', () => {
  it('folds a second message of the same room into the first', () => {
    expect(played.events.map((event) => event.seq)).toEqual([0, 1]);
    expect(played.relayRoom).toBe(WAS);
  });

  it('keeps the higher catch-up mark across a rejoin, so a round is not bloomed twice', () => {
    const again = matchReducer(played, {
      kind: 'message',
      relayRoom: WAS,
      message: welcome([claim(0, 6), claim(1, 9)]),
    });

    expect(again.caughtUpTo).toBe(1);
  });

  it('starts from nothing for another room, rather than folding one log into the next', () => {
    const rematch = matchReducer(played, {
      kind: 'message',
      relayRoom: NOW,
      message: welcome([]),
    });

    // A rematch's log starts again at sequence zero. Merged into the last room's, the events
    // it left behind stay in the log and its highest number stays as the catch-up mark, and
    // every flower of the new room's first round is read as a backlog already seen.
    expect(rematch.events).toEqual([]);
    expect(rematch.caughtUpTo).toBe(-1);
    expect(rematch.relayRoom).toBe(NOW);
  });

  it('leaves the concession that ended the last board behind with it', () => {
    const over = matchReducer(played, {
      kind: 'message',
      relayRoom: WAS,
      message: { type: 'conceded', conceded: { by: 1, forMs: 1000 } },
    });
    expect(over.conceded).not.toBeNull();

    // Carried over, it would end the board a rematch moved to before it was played.
    const rematch = matchReducer(over, {
      kind: 'connection',
      relayRoom: NOW,
      state: 'connecting',
    });

    expect(rematch.conceded).toBeNull();
    expect(rematch.seat).toBeNull();
  });

  it('carries a pause and a rematch code no further than the room that settled them', () => {
    const paused = matchReducer(played, {
      kind: 'message',
      relayRoom: WAS,
      message: { type: 'pause', pause: { by: 0, forMs: 0, graceMs: 2000 } },
    });
    const next = matchReducer(paused, {
      kind: 'message',
      relayRoom: WAS,
      message: { type: 'rematch', code: 'easy-c28w2' },
    });

    const moved = matchReducer(next, { kind: 'connection', relayRoom: NOW, state: 'open' });

    expect(moved.pause).toBeNull();
    expect(moved.rematch).toBeNull();
    expect(moved.connection).toBe('open');
  });
});
