/**
 * Which board is loaded, what has been done to it, where it is saved and what the address bar
 * says. All of that in one hook, and — the part that matters — **the board and its game are
 * one reducer value** (PLAY-12).
 *
 * Squiggle GB kept them apart at first, the board being played in one piece of state and the
 * game in another, and moving to a new board set the first a render before the second: the
 * save ran with the new code and the old game, and filed the outgoing clock and marks under
 * the incoming board. The symptom reported was that the clock did not restart; the write also
 * carried a finished board's ending onto a fresh one. Holding the two together from the start
 * is cheaper than finding that again.
 */
import { useCallback, useEffect, useMemo, useReducer } from 'react';
import { formatCode, parseLocation, type BoardCode } from '../model/code.ts';
import { generate, newSeed } from '../model/generator.ts';
import {
  historyReducer,
  newHistory,
  stepBack as stepHistoryBack,
  type Action,
  type History,
} from '../model/game.ts';
import { mulberry32, type Rng } from '../model/rng.ts';
import type { LevelId, Puzzle } from '../model/types.ts';
import { useHash } from './useHash.ts';
import { loadGame, readLevel, restore, saveGame, snapshotOf, writeLevel } from './storage.ts';

/** How many fresh seeds to try before giving up on a level, which no level has yet needed. */
const SEEDS_TRIED = 40;

/**
 * Where a fresh board's seed comes from. It lives outside the hook and is made on first use,
 * because seeding it from the wall clock during a render is exactly the impurity the
 * react-hooks rules are on to catch: two renders of the same component would mint two boards.
 */
let seeds: Rng | null = null;

function mintSeed(): number {
  seeds ??= mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);
  return newSeed(seeds);
}

/** The board being played and everything done to it, held together as one value. */
export interface Loaded {
  readonly code: BoardCode;
  readonly puzzle: Puzzle;
  readonly history: History;
}

type Event =
  | { kind: 'board'; code: BoardCode; puzzle: Puzzle; now: number; store: Storage | null }
  | { kind: 'play'; action: Action }
  | { kind: 'back' };

function loadedReducer(loaded: Loaded | null, event: Event): Loaded | null {
  switch (event.kind) {
    case 'board': {
      const fresh = newHistory(event.puzzle);
      const code = formatCode(event.code);
      const snapshot = event.store === null ? null : loadGame(code, event.store);

      return {
        code: event.code,
        puzzle: event.puzzle,
        history:
          snapshot === null
            ? fresh
            : { ...fresh, present: restore(fresh.present, snapshot, event.now) },
      };
    }

    case 'play': {
      if (loaded === null) return null;
      const history = historyReducer(loaded.puzzle, loaded.history, event.action);
      // The same history means the same board, and the same object: see `historyReducer`.
      return history === loaded.history ? loaded : { ...loaded, history };
    }

    case 'back': {
      if (loaded === null) return null;
      const history = stepHistoryBack(loaded.history, false);
      return history === loaded.history ? loaded : { ...loaded, history };
    }
  }
}

/** Deals a board for a code, minting fresh seeds while the ones it has yield none. */
function dealBoard(level: LevelId, seed: number): { code: BoardCode; puzzle: Puzzle } | null {
  const first = generate(level, seed);
  if (first !== null) return { code: { level, seed }, puzzle: first };

  // A seed that yields no board yields none, rather than the closest thing, so the answer is
  // another seed rather than an easier board (see _Generation_ in architecture.md).
  const rng = mulberry32(seed ^ 0x5f3759df);
  for (let tried = 0; tried < SEEDS_TRIED; tried += 1) {
    const next = newSeed(rng);
    const puzzle = generate(level, next);
    if (puzzle !== null) return { code: { level, seed: next }, puzzle };
  }

  return null;
}

export interface Game {
  readonly loaded: Loaded | null;
  /** True while a board is being dealt, which is what the screen says instead of drawing one. */
  readonly dealing: boolean;
  readonly dispatch: (action: Action) => void;
  /** Deals a fresh board at a level, and returns the code it moved to. */
  readonly newGrid: (level: LevelId) => string | null;
  /**
   * Deals a board at a level and hands back its code **without moving to it**. A rematch
   * needs that: the code crosses the wire, the relay settles which one, and both screens move
   * when it answers (PLAY-10).
   */
  readonly mintCode: (level: LevelId) => string | null;
  /** Opens a board by its code, from the help dialog's field. */
  readonly openCode: (text: string) => boolean;
  readonly stepBack: () => void;
  /** The room on the end of the fragment, which a match rides on. */
  readonly room: string | null;
}

export function useGame(store: Storage | null): Game {
  const { hash, setHash } = useHash();
  const [loaded, send] = useReducer(loadedReducer, null);

  const wanted = useMemo(() => parseLocation(hash), [hash]);
  const room = wanted?.room ?? null;

  // The address bar is kept on the board being played by comparing the board code alone,
  // never the whole fragment: the room rides on the end of it, and a hook that rewrote
  // `code/room` back to `code` the moment the board finished building is the trap Squiggle GB
  // fell into.
  const loadedCode = loaded === null ? null : formatCode(loaded.code);

  const deal = useCallback(
    (level: LevelId, seed: number, store_: Storage | null): string | null => {
      const dealt = dealBoard(level, seed);
      if (dealt === null) return null;

      send({
        kind: 'board',
        code: dealt.code,
        puzzle: dealt.puzzle,
        now: Date.now(),
        store: store_,
      });
      return formatCode(dealt.code);
    },
    [],
  );

  /**
   * Whether a board is being dealt. It is derived from the two codes rather than kept in
   * state: a fragment that names a board this hook is not playing _is_ the dealing state, and
   * a flag beside it would be model state copied into a hook and reconciled in an effect.
   */
  const dealing =
    loadedCode === null || (wanted !== null && formatCode(wanted.code) !== loadedCode);

  // One effect owns loading, so a link, a reload, the back button and an empty fragment all
  // take the same path.
  useEffect(() => {
    if (!dealing) return;

    // No board in the address bar means a fresh one at the level last asked for, and Easy
    // until one has been (PLAY-18).
    const asked = wanted?.code ?? { level: readLevel(store) ?? 'easy', seed: mintSeed() };
    // A macrotask, so the browser paints the dealing state before a deal that can take the
    // best part of a second at Expert (see _Generation_ in architecture.md).
    const timer = setTimeout(() => {
      const code = deal(asked.level, asked.seed, store);
      if (code !== null) setHash(room === null ? code : `${code}/${room}`);
    }, 0);

    return () => clearTimeout(timer);
  }, [dealing, wanted, deal, setHash, store, room]);

  // Every level in the New game menu comes down this path, and so does a rematch, so there is
  // one place a board is minted.
  const newGrid = useCallback(
    (level: LevelId): string | null => {
      const code = deal(level, mintSeed(), store);
      if (code === null) return null;

      // Asking for a board at a level is the gesture that sets the level to come back to
      // (PLAY-18). A board arrived at by a link is not: it is somebody else's choice, and it
      // leaves the player's own alone.
      writeLevel(level, store);
      setHash(room === null ? code : `${code}/${room}`);
      return code;
    },
    [deal, setHash, store, room],
  );

  const mintCode = useCallback(
    (level: LevelId): string | null => {
      for (let tried = 0; tried < SEEDS_TRIED; tried += 1) {
        const seed = mintSeed();
        if (generate(level, seed) !== null) {
          // A rematch is asked for by the player who presses it, so it counts as a choice
          // (PLAY-18). The screen carried along by the relay never comes down this path.
          writeLevel(level, store);
          return formatCode({ level, seed });
        }
      }
      return null;
    },
    [store],
  );

  const openCode = useCallback(
    (text: string): boolean => {
      const asked = parseLocation(text);
      if (asked === null) return false;
      setHash(
        asked.room === null ? formatCode(asked.code) : `${formatCode(asked.code)}/${asked.room}`,
      );
      return true;
    },
    [setHash],
  );

  const dispatch = useCallback((action: Action) => send({ kind: 'play', action }), []);
  const stepBack = useCallback(() => send({ kind: 'back' }), []);

  // A saved game is only ever written against the board it was built from, which is what
  // holding the two in one value buys.
  const state = loaded?.history.present;
  useEffect(() => {
    if (loaded === null || store === null || state === undefined) return;
    // A pause counts as having touched the board: it is the one thing worth keeping about a
    // board nobody has marked yet, and losing it on a reload would hand back a board the
    // player had put away (PLAY-17).
    const touched =
      state.marks.some((mark) => mark !== 'unknown') ||
      state.gaveUp ||
      state.hintsUsed > 0 ||
      state.pausedBy !== null;
    if (!touched) return;

    saveGame(formatCode(loaded.code), snapshotOf(state, Date.now()), store);
  }, [loaded, state, store]);

  return { loaded, dealing, dispatch, newGrid, mintCode, openCode, stepBack, room };
}
