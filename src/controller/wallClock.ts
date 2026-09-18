/**
 * The wall clock as an external store, because that is what it is: a source outside React that
 * changes on its own. Reading it through `useSyncExternalStore` is what keeps the clock from
 * being model state copied into a hook and reconciled in an effect.
 *
 * One interval serves every reader. It runs at a fifth of a second so that a count-in turns
 * its numeral within 200ms of the beat (UX-8 in the count-in sense); a reader that only wants
 * whole seconds floors the snapshot, and React bails out of the renders in between.
 */
import { useSyncExternalStore } from 'react';

const TICK_MS = 200;

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === null) {
    timer = setInterval(() => {
      for (const waiting of listeners) waiting();
    }, TICK_MS);
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** The wall clock in whole seconds. Stable between ticks, which a snapshot has to be. */
export function useWallSeconds(): number {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 1000),
    () => 0,
  );
}

/** The wall clock in fifths of a second, for a count-in that has to land on its beat. */
export function useWallFifths(): number {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / TICK_MS),
    () => 0,
  );
}
