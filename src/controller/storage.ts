/**
 * Progress, saved per board code rather than in one slot: opening somebody else's board must
 * not throw your own away. The twelve most recent are kept, which is more boards than anybody
 * has half-finished and few enough to stay inside the quota.
 *
 * A snapshot is only ever written against the board it was built from. `useGame` holds the
 * two together in one reducer value for that reason (PLAY-12).
 */
import { LEVELS } from '../model/difficulties.ts';
import type { GameState, LevelId, Mark, Owner } from '../model/types.ts';

const KEY = 'sweeple:games';
const KEEP = 12;

/** The level last asked for, in a slot of its own beside the saved boards (PLAY-18). */
const LEVEL_KEY = 'sweeple:level';

/** What is kept of a board between visits. The clock travels as elapsed rather than as a moment. */
export interface Snapshot {
  readonly marks: readonly Mark[];
  readonly owners: Readonly<Record<number, Owner>>;
  readonly mistakes: Readonly<Record<Owner, number>>;
  readonly hintsUsed: number;
  readonly gaveUp: boolean;
  /** How long the board had been played when it was saved. */
  readonly elapsedMs: number;
  /**
   * Whether the board was paused when it was saved, so a pause survives a reload the way the
   * clock does (PLAY-17). It is optional because boards saved before it was kept have none.
   */
  readonly paused?: boolean;
}

/** The saved boards, newest first. */
type Saved = Record<string, Snapshot>;

function read(store: Storage): Saved {
  try {
    const raw = store.getItem(KEY);
    const parsed: unknown = raw === null ? {} : JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Saved) : {};
  } catch {
    // A quota error, a private window, a half-written value somebody else left: none of them
    // is a reason not to play.
    return {};
  }
}

function write(store: Storage, saved: Saved): void {
  try {
    store.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Nothing to do about a full or blocked store, and losing the save is not losing the game.
  }
}

/** Turns the state of a board into what is kept of it. */
export function snapshotOf(state: GameState, now: number): Snapshot {
  const to = state.pausedSince ?? now;
  return {
    marks: state.marks,
    owners: state.owners,
    mistakes: state.mistakes,
    hintsUsed: state.hintsUsed,
    gaveUp: state.gaveUp,
    elapsedMs: state.runningSince === null ? 0 : Math.max(0, to - state.runningSince),
    paused: state.pausedBy !== null,
  };
}

/**
 * Puts a snapshot back on a fresh state for the same board. The clock comes back as a start
 * in the past rather than as the moment it was saved, since the two visits are hours apart.
 *
 * A board saved paused comes back paused, and comes back paused by you: the pause is yours to
 * lift, and in a match the relay says who paused before anything is drawn, so nothing rests on
 * the guess (PLAY-9, PLAY-17).
 */
export function restore(state: GameState, snapshot: Snapshot, now: number): GameState {
  const paused = snapshot.paused === true;

  return {
    ...state,
    marks: [...snapshot.marks],
    owners: { ...snapshot.owners },
    mistakes: { ...snapshot.mistakes },
    hintsUsed: snapshot.hintsUsed,
    gaveUp: snapshot.gaveUp,
    runningSince: now - Math.max(0, snapshot.elapsedMs),
    pausedSince: paused ? now : null,
    pausedBy: paused ? 'you' : null,
  };
}

export function loadGame(code: string, store: Storage): Snapshot | null {
  return read(store)[code] ?? null;
}

export function saveGame(code: string, snapshot: Snapshot, store: Storage): void {
  const saved = read(store);
  // Object keys keep insertion order, so re-inserting is what makes a board the newest.
  delete saved[code];
  const kept = Object.entries({ ...saved, [code]: snapshot }).slice(-KEEP);

  write(store, Object.fromEntries(kept));
}

/** How many boards are kept, for the test that holds the pruning to its number. */
export const BOARDS_KEPT = KEEP;

/**
 * The level to deal at when the address bar names no board (PLAY-18), or null when nothing
 * has been asked for yet or what is stored is not a level this game has.
 *
 * Anything unreadable reads as null rather than as a level: a slot somebody else wrote, a
 * level that has since been renamed and a blocked store all mean the same thing here, which
 * is that the player has expressed no preference and Easy is the place to start.
 */
export function readLevel(store: Storage | null): LevelId | null {
  if (store === null) return null;
  try {
    const stored = store.getItem(LEVEL_KEY);
    return LEVELS.includes(stored as LevelId) ? (stored as LevelId) : null;
  } catch {
    return null;
  }
}

/** Remembers a level the player asked for. Only `useGame` calls this, and only on a gesture. */
export function writeLevel(level: LevelId, store: Storage | null): void {
  if (store === null) return;
  try {
    store.setItem(LEVEL_KEY, level);
  } catch {
    // A full or blocked store costs the player the level next visit and nothing else.
  }
}
