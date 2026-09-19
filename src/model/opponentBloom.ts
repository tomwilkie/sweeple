/**
 * A flower of theirs does not appear on your board; it **blooms** there (UX-6). The reason is
 * Squiggle GB's, for animating the other player's word: a mark that is there when you next
 * look is a notification, while a mark you watch land is the other player.
 *
 * This is the fold from the relay's log to the queue of their flowers waiting, and the step
 * that plays one. It is pure, so every rule below is a unit test rather than something to
 * watch for in a browser.
 */
import type { Event, Seat } from './wire.ts';

/** How many flowers may wait. Past that the stalest land without a bloom. */
export const QUEUE_LIMIT = 8;

/** Flowers of theirs waiting, and the one on screen. */
export interface Blooms {
  /** Their claims waiting to land, oldest first. */
  readonly queued: readonly Event[];
  /** The one blooming now, or null. */
  readonly playing: Event | null;
  /** The highest sequence number already taken in, so the same log twice queues nothing twice. */
  readonly seen: number;
}

export const NO_BLOOMS: Blooms = { queued: [], playing: null, seen: -1 };

export interface Offered {
  readonly blooms: Blooms;
  /**
   * Events to apply with no bloom at all: your own flowers, the backlog a rejoin was handed,
   * the mistakes, and any flower of theirs pushed off the end of a full queue.
   */
  readonly atOnce: readonly Event[];
}

/**
 * Takes a batch of events and decides which of them bloom.
 *
 * @param caughtUpTo the last sequence number that is catch-up rather than live play. A phone
 * that locks mid-round is handed everything it missed in one `welcome`, and the naive version
 * blooms the whole round the moment the screen wakes.
 */
export function offer(
  blooms: Blooms,
  events: readonly Event[],
  mine: Seat,
  caughtUpTo: number,
): Offered {
  const atOnce: Event[] = [];
  let queued = [...blooms.queued];
  let seen = blooms.seen;

  for (const event of [...events].sort((a, b) => a.seq - b.seq)) {
    // Offering the same log twice queues nothing twice.
    if (event.seq <= seen) continue;
    seen = event.seq;

    // It never plays your own flowers back at you: you watched yourself plant those, and the
    // relay hands your own event back like any other. A mistake and a cross of theirs land at
    // once too: a flower is a move and is worth watching arrive, and a note that danced would
    // make the board unreadable while they worked (PLAY-5).
    if (event.seat === mine || event.kind !== 'claim' || event.seq <= caughtUpTo) {
      atOnce.push(event);
      continue;
    }

    queued.push(event);
  }

  // Past the bound, the **stalest** waiting flowers land without a bloom — never the one on
  // screen, which would be a mark disappearing mid-animation.
  if (queued.length > QUEUE_LIMIT) {
    atOnce.push(...queued.slice(0, queued.length - QUEUE_LIMIT));
    queued = queued.slice(queued.length - QUEUE_LIMIT);
  }

  return { blooms: { queued, playing: blooms.playing, seen }, atOnce };
}

/**
 * Plays the next flower: the one on screen is done, and the oldest waiting starts. The caller
 * plants whatever comes back, which is what makes the flower appear as it blooms rather than
 * before.
 */
export function step(blooms: Blooms): { blooms: Blooms; landing: Event | null } {
  const [next, ...rest] = blooms.queued;

  return {
    blooms: { queued: rest, playing: next ?? null, seen: blooms.seen },
    landing: next ?? null,
  };
}

/** Whether anything is waiting or on screen, which is what the clock behind this runs on. */
export function blooming(blooms: Blooms): boolean {
  return blooms.queued.length > 0 || blooms.playing !== null;
}

/** Everything still waiting, landed at once. `prefers-reduced-motion` takes this path. */
export function drain(blooms: Blooms): { blooms: Blooms; landing: readonly Event[] } {
  return { blooms: { queued: [], playing: null, seen: blooms.seen }, landing: blooms.queued };
}
