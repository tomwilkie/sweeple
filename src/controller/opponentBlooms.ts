/**
 * The clock behind the other player's flowers landing (UX-6): a plain class, so that the
 * queueing and the timing are testable without a browser, read through
 * `useSyncExternalStore` because an animation in flight is an external source rather than
 * model state copied into a component.
 *
 * The queue and the choosing are `model/opponentBloom.ts`; this is the interval that plays
 * them.
 */
import { NO_BLOOMS, blooming, drain, offer, step, type Blooms } from '../model/opponentBloom.ts';
import type { Event, Seat } from '../model/wire.ts';

/** How far apart flowers that land together are played, so they queue rather than overlap. */
export const BLOOM_GAP_MS = 80;

export class OpponentBlooms {
  #blooms: Blooms = NO_BLOOMS;
  /** The room of the relay's that minted the sequence numbers in `#blooms`. */
  #relayRoom: string | null = null;
  #listeners = new Set<() => void>();
  #timer: ReturnType<typeof setInterval> | null = null;

  /** What to do with a flower that has landed, kept so the interval has it too. */
  #land: (event: Event) => void = () => {};

  /** With motion off a flower lands at once, rather than with no acknowledgement at all. */
  #reducedMotion = false;

  /**
   * Offers a batch of events. Whatever does not bloom lands at once.
   *
   * The callback comes in here rather than being assigned from outside, because a field the
   * caller writes is a field React's rules will not let a component write during a render.
   *
   * @param relayRoom the room of the relay's the batch came out of (`roomPath`).
   */
  offer(
    events: readonly Event[],
    mine: Seat,
    caughtUpTo: number,
    relayRoom: string | null,
    how: { land: (event: Event) => void; reducedMotion: boolean },
  ): void {
    // **A sequence number belongs to the room that minted it**, and a rematch is a different
    // room of the relay's whose log starts again at zero (PLAY-10). So a batch from a room
    // this queue has not been offered before starts a queue of its own, high-water mark and
    // all. Carried over, every flower of the new room's first round sits at or below the mark
    // the last room left behind, is taken for one already seen, and is dropped: planted in
    // the relay's log and never drawn on either board.
    if (relayRoom !== this.#relayRoom) {
      this.#relayRoom = relayRoom;
      this.#blooms = NO_BLOOMS;
      this.#stopClock();
    }

    this.#land = how.land;
    this.#reducedMotion = how.reducedMotion;

    const offered = offer(this.#blooms, events, mine, caughtUpTo);
    this.#blooms = offered.blooms;
    for (const event of offered.atOnce) this.#land(event);

    if (this.#reducedMotion) {
      const drained = drain(this.#blooms);
      this.#blooms = drained.blooms;
      for (const event of drained.landing) this.#land(event);
      this.#announce();
      return;
    }

    this.#announce();
    this.#run();
  }

  #run(): void {
    if (this.#timer !== null || !blooming(this.#blooms)) return;

    this.#timer = setInterval(() => {
      const played = step(this.#blooms);
      this.#blooms = played.blooms;
      if (played.landing !== null) this.#land(played.landing);
      if (!blooming(this.#blooms)) this.#stopClock();
      this.#announce();
    }, BLOOM_GAP_MS);
  }

  #stopClock(): void {
    if (this.#timer === null) return;
    clearInterval(this.#timer);
    this.#timer = null;
  }

  #announce(): void {
    for (const listener of this.#listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  getSnapshot = (): Blooms => this.#blooms;

  stop(): void {
    this.#stopClock();
    this.#listeners.clear();
  }
}
