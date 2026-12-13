import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadGame,
  readLevel,
  restore,
  saveGame,
  snapshotOf,
  writeLevel,
  type Snapshot,
} from './storage.ts';
import { elapsedSeconds, gameReducer, newGame } from '../model/game.ts';
import { scenario } from '../model/testBoards.ts';

/** A store that behaves like `localStorage` and lives in the test. */
function memoryStore(): Storage {
  const held = new Map<string, string>();
  return {
    get length() {
      return held.size;
    },
    clear: () => held.clear(),
    getItem: (key) => held.get(key) ?? null,
    key: (index) => [...held.keys()][index] ?? null,
    removeItem: (key) => void held.delete(key),
    setItem: (key, value) => void held.set(key, value),
  };
}

/** A store that refuses everything, as a private window or a full quota does. */
const refuses: Storage = {
  length: 0,
  clear: () => {},
  getItem: () => {
    throw new Error('blocked');
  },
  key: () => null,
  removeItem: () => {},
  setItem: () => {
    throw new Error('quota');
  },
};

const { puzzle } = scenario(`
  0 . . .
  . 2 * .
  . * . .
  . . . *
`);

let store: Storage;
beforeEach(() => {
  store = memoryStore();
});

/** Saves a fresh board under each code, oldest first. */
function saveFresh(...codes: string[]): void {
  codes.forEach((code) => saveGame(code, snapshotOf(newGame(puzzle), 0), store));
}

describe('a saved board', () => {
  it('comes back with its marks, its lives and its clock', () => {
    const played = [
      { type: 'clock', running: true, now: 1_000 } as const,
      { type: 'plant', index: 6, now: 2_000, relayed: false } as const,
      { type: 'plant', index: 1, now: 3_000, relayed: false } as const,
      { type: 'cross', index: 2 } as const,
    ].reduce((state, action) => gameReducer(puzzle, state, action), newGame(puzzle));

    saveGame('easy-1', snapshotOf(played, 9_000), store);
    const back = restore(newGame(puzzle), loadGame('easy-1', store)!, 100_000);

    expect(back.marks[6]).toBe('flower');
    expect(back.owners[6]).toBe('you');
    expect(back.marks[2]).toBe('cross');
    expect(back.mistakes.you).toBe(1);
    // Eight seconds of play, however long ago the tab was closed.
    expect(back.runningSince).toBe(92_000);
  });

  it('is filed under its own code, so opening another board keeps it', () => {
    saveGame('easy-1', snapshotOf(newGame(puzzle), 0), store);
    saveGame('hard-c28w2', snapshotOf(newGame(puzzle), 0), store);

    expect(loadGame('easy-1', store)).not.toBeNull();
    expect(loadGame('hard-c28w2', store)).not.toBeNull();
  });

  it('is not there for a board that has never been played', () => {
    expect(loadGame('expert-99', store)).toBeNull();
  });

  it('keeps the twelve most recent boards and drops the stalest', () => {
    saveFresh(
      'easy-0',
      'easy-1',
      'easy-2',
      'easy-3',
      'easy-4',
      'easy-5',
      'easy-6',
      'easy-7',
      'easy-8',
      'easy-9',
      'easy-10',
      'easy-11',
      'easy-12',
    );

    expect(loadGame('easy-0', store)).toBeNull();
    expect(loadGame('easy-1', store)).not.toBeNull();
    expect(loadGame('easy-12', store)).not.toBeNull();
  });

  it('counts a board saved again as the newest, rather than leaving it to fall off', () => {
    saveFresh(
      'easy-keep',
      'easy-0',
      'easy-1',
      'easy-2',
      'easy-3',
      'easy-4',
      'easy-5',
      'easy-6',
      'easy-7',
      'easy-8',
      'easy-9',
      'easy-10',
      'easy-keep',
      'easy-one-more',
    );

    expect(loadGame('easy-keep', store)).not.toBeNull();
    expect(loadGame('easy-0', store)).toBeNull();
  });

  it('holds a clock that has not started at zero', () => {
    expect(snapshotOf(newGame(puzzle), 50_000).elapsedMs).toBe(0);
  });

  it('holds a paused clock where the pause froze it', () => {
    const paused = [
      { type: 'clock', running: true, now: 0 } as const,
      { type: 'clock', running: false, now: 4_000 } as const,
    ].reduce((state, action) => gameReducer(puzzle, state, action), newGame(puzzle));

    expect(snapshotOf(paused, 900_000).elapsedMs).toBe(4_000);
  });

  it('comes back paused, with its clock still where the pause froze it (PLAY-17)', () => {
    const paused = [
      { type: 'clock', running: true, now: 0 } as const,
      { type: 'pause', by: 'you', forMs: 0, now: 6_000 } as const,
      { type: 'clock', running: false, now: 6_000 } as const,
    ].reduce((state, action) => gameReducer(puzzle, state, action), newGame(puzzle));

    saveGame('easy-1', snapshotOf(paused, 900_000), store);
    const back = restore(newGame(puzzle), loadGame('easy-1', store)!, 100_000);

    expect(back.pausedBy).toBe('you');
    expect(elapsedSeconds(back, 500_000)).toBe(6);
  });

  it('reads a board saved before pauses were kept as one still being played', () => {
    const old: Snapshot = {
      marks: newGame(puzzle).marks,
      owners: {},
      mistakes: { you: 0, them: 0 },
      hintsUsed: 0,
      gaveUp: false,
      elapsedMs: 3_000,
    };

    expect(restore(newGame(puzzle), old, 100_000).pausedBy).toBeNull();
  });
});

describe('a store that refuses', () => {
  it('reads as nothing saved rather than throwing, which would stop the page', () => {
    expect(loadGame('easy-1', refuses)).toBeNull();
  });

  it('swallows a write it cannot make, since losing the save is not losing the game', () => {
    expect(() => saveGame('easy-1', snapshotOf(newGame(puzzle), 0), refuses)).not.toThrow();
  });

  it('reads a value somebody else left in the key as nothing saved', () => {
    store.setItem('sweeple:games', 'not json');

    expect(loadGame('easy-1', store)).toBeNull();
  });
});

describe('the level to come back to (PLAY-18)', () => {
  it('reads back the level last asked for', () => {
    writeLevel('hard', store);

    expect(readLevel(store)).toBe('hard');
  });

  it('reads as no preference until one has been asked for, so the caller starts at Easy', () => {
    expect(readLevel(store)).toBeNull();
  });

  it('keeps the last of several, not the first', () => {
    writeLevel('expert', store);
    writeLevel('medium', store);

    expect(readLevel(store)).toBe('medium');
  });

  it('reads a level this game does not have as no preference', () => {
    store.setItem('sweeple:level', 'fiendish');

    expect(readLevel(store)).toBeNull();
  });

  it('reads no store at all as no preference, for a page with none to offer', () => {
    expect(readLevel(null)).toBeNull();
    expect(() => writeLevel('hard', null)).not.toThrow();
  });

  it('survives a store that refuses, which costs the level and nothing else', () => {
    expect(readLevel(refuses)).toBeNull();
    expect(() => writeLevel('hard', refuses)).not.toThrow();
  });

  it('is kept apart from the saved boards, so neither clears the other', () => {
    writeLevel('expert', store);
    saveGame('easy-1', snapshotOf(newGame(puzzle), 0), store);

    expect(readLevel(store)).toBe('expert');
    expect(loadGame('easy-1', store)).not.toBeNull();
  });
});
