/**
 * The game as a pure reducer over an immutable `GameState`. Every action carries its own
 * `now`, so even the clock is pure and the whole of the solo game is testable in
 * milliseconds without a browser.
 *
 * `historyReducer` wraps it and keeps the state from before each action, which is what the
 * developer menu steps back through (ARCH-6). Every state the reducer returns is immutable,
 * so keeping the one from before an action costs a reference and undoes anything — a cross, a
 * flower, a mistake, a give-up — with no inverse action to get wrong.
 */
import { neighbours } from './grid.ts';
import { hintSettled } from './hint.ts';
import { deduce } from './solver.ts';
import { DIFFICULTIES } from './difficulties.ts';
import { costsALife, isOpen, isOver, verdictOf } from './verdict.ts';
import type { GameState, Mark, Owner, Puzzle, TheirMark } from './types.ts';

/** How many states back the developer menu can step. */
export const HISTORY_LIMIT = 20;

/** How long a count-in runs before the board appears (PLAY-8). */
export const COUNTDOWN_MS = 5_000;

export type Action =
  /** A note made: a cross on a blank square. */
  | { type: 'cross'; index: number }
  /** A note taken back. */
  | { type: 'clear'; index: number }
  /**
   * A flower planted, checked against the solution (PLAY-3). `relayed` says a relay will echo
   * the mistake back, so the life waits for it: in a match the cross and the red flash land at
   * once and the life comes off a round trip later, and on your own there is nothing to wait
   * for.
   */
  | { type: 'plant'; index: number; now: number; relayed: boolean }
  /** The crosses a faded clue hands out (PLAY-13). */
  | { type: 'fillAround'; index: number }
  /** A flower the relay confirmed, with its owner. `contested` means you tried it too. */
  | { type: 'claimed'; index: number; by: Owner; now: number; contested: boolean }
  /**
   * A mistake from the relay's log, which is where a match's lives are counted from. `square`
   * is where it was tried, and a relay that predates that field sends none (PLAY-5).
   */
  | { type: 'mistake'; by: Owner; now: number; square?: number }
  /**
   * The other player's crosses, from the relay's log: put down, or taken back where `mark` is
   * null (PLAY-5). Never the player's own — those are already on the board.
   */
  | { type: 'theirMarks'; squares: readonly number[]; mark: TheirMark | null }
  /** The hint button, or the button that closes one. */
  | { type: 'hint'; press: 'hint' | 'got-it' }
  /** Giving up: the board ends and every flower is shown (PLAY-15, PLAY-6). */
  | { type: 'giveUp'; now: number; by: Owner }
  /** What the clock should be doing. Idempotent: the effect says what it wants every render. */
  | { type: 'clock'; running: boolean; now: number }
  /**
   * A pause, with how long it has already run at the moment it is applied: in a match that is
   * what the relay settled and sent, and on your own it is nothing, because the press and the
   * pause are the same moment (PLAY-9, PLAY-17).
   */
  | { type: 'pause'; by: Owner; forMs: number; now: number }
  | { type: 'resume'; now: number }
  /** The count-in: a moment the board appears at, or null to cancel one (PLAY-8). */
  | { type: 'countdown'; until: number | null };

/** A board nobody has touched: the clock at zero, three lives, and nothing carried over. */
export function newGame(puzzle: Puzzle): GameState {
  return {
    marks: puzzle.cells.map(() => 'unknown' as Mark),
    owners: {},
    theirMarks: {},
    mistakes: { you: 0, them: 0 },
    hintsUsed: 0,
    hint: null,
    gaveUp: false,
    concededBy: null,
    verdict: null,
    runningSince: null,
    pausedSince: null,
    pausedBy: null,
    countdownUntil: null,
  };
}

// --- Reading the clock --------------------------------------------------------------------

/**
 * How long the board has been played, in whole seconds. It reads to `pausedSince` rather than
 * to now, so a pause costs neither player, and it clamps at zero: `Math.floor` keeps the sign
 * of a negative dividend, so a board started a millisecond into the future would otherwise
 * read backwards (UX-12).
 */
export function elapsedSeconds(state: GameState, now: number): number {
  if (state.runningSince === null) return 0;
  const to = state.pausedSince ?? now;
  return Math.max(0, Math.floor((to - state.runningSince) / 1000));
}

/** Seconds left of a count-in, rounded up so that the last one is a whole second on screen. */
export function countdownLeft(state: GameState, now: number): number {
  if (state.countdownUntil === null) return 0;
  return Math.max(0, Math.ceil((state.countdownUntil - now) / 1000));
}

/** Whether a count-in is still running. */
export function counting(state: GameState, now: number): boolean {
  return countdownLeft(state, now) > 0;
}

// --- The board ----------------------------------------------------------------------------

/** As much of the board as reading a clue takes: your marks, and their notes beside them. */
type Working = Pick<GameState, 'marks' | 'theirMarks'>;

/**
 * Whether a square is settled as empty on this screen: a cross of your own, or, where you have
 * made no mark, a note of theirs — their cross, or the square a wrong flower of theirs went on
 * (PLAY-5, PLAY-16).
 */
function knownEmpty(state: Working, square: number): boolean {
  if (state.marks[square] === 'cross') return true;
  return state.marks[square] === 'unknown' && state.theirMarks[square] !== undefined;
}

/**
 * Whether a clue has all the flowers it asks for, which is when it fades (PLAY-13). A 0 waits
 * until every square around it is settled as empty, since it would otherwise fade on an empty
 * board, and a note of theirs settles one as a cross of yours does (PLAY-16): every square a 0
 * sees is empty, so a cross on one is right whoever made it.
 *
 * A counting clue reads flowers alone, and flowers are already both players' — a claim the
 * relay confirms lands in `marks` with an owner beside it.
 */
export function clueIsDone(puzzle: Puzzle, state: Working, index: number): boolean {
  const cell = puzzle.cells[index];
  if (cell?.kind !== 'clue') return false;

  const around = neighbours(puzzle.size)[index]!.filter(
    (square) => puzzle.cells[square]!.kind === 'square',
  );
  if (cell.value === 0) return around.every((square) => knownEmpty(state, square));

  return around.filter((square) => state.marks[square] === 'flower').length === cell.value;
}

/**
 * The squares a faded clue's tap would cross: the blank ones around it (PLAY-13). The reducer
 * applies these and the match path sends them, off this one function so that what lands on
 * your board and what lands on theirs cannot come apart.
 *
 * It reads your marks alone. A square carrying a note of theirs is blank on your board and is
 * one of these, which is how the tap turns their working into marks of your own (PLAY-16).
 */
export function crossesAround(
  puzzle: Puzzle,
  marks: readonly Mark[],
  index: number,
): readonly number[] {
  return (neighbours(puzzle.size)[index] ?? []).filter(
    (square) => puzzle.cells[square]!.kind === 'square' && marks[square] === 'unknown',
  );
}

// --- The reducer --------------------------------------------------------------------------

function withMarks(state: GameState, marks: Mark[]): GameState {
  // A hint comes off the screen the moment every square it pointed at carries the mark it
  // wanted. One press is one hint however many stages are read (PLAY-11).
  const hint = state.hint && hintSettled(state.hint, marks) ? null : state.hint;
  return { ...state, marks, hint };
}

/**
 * Their notes, with a run of squares set or cleared. Clue tiles are dropped rather than
 * trusted: the squares come off the wire, and a client that named one would otherwise put a
 * cross on a tile that can hold none.
 *
 * It hands back the very same record when nothing changed, so a cross of theirs on a square
 * they have already crossed is not a render.
 */
function theirs(
  puzzle: Puzzle,
  marks: Readonly<Record<number, TheirMark>>,
  squares: readonly number[],
  mark: TheirMark | null,
): Readonly<Record<number, TheirMark>> {
  const next = { ...marks };
  let changed = false;

  for (const square of squares) {
    if (puzzle.cells[square]?.kind !== 'square') continue;
    if (mark === null) {
      if (!(square in next)) continue;
      delete next[square];
    } else {
      if (next[square] === mark) continue;
      // A mistake of theirs outlives a cross laid over it, since the two say different things
      // about the same square and the mistake is the one that cost a life.
      if (mark === 'cross' && next[square] === 'mistake') continue;
      next[square] = mark;
    }
    changed = true;
  }

  return changed ? next : marks;
}

/** A board that has ended stops its clock where it stood: that is the time it took. */
function stop(state: GameState, now: number): GameState {
  return state.pausedSince === null && state.runningSince !== null
    ? { ...state, pausedSince: now }
    : state;
}

function plant(puzzle: Puzzle, state: GameState, action: Action & { type: 'plant' }): GameState {
  const verdict = verdictOf(puzzle, state, action.index);
  const marked = { ...state, verdict: { kind: verdict, index: action.index } };

  if (verdict === 'planted') {
    const marks = [...state.marks];
    marks[action.index] = 'flower';
    return end(
      puzzle,
      withMarks({ ...marked, owners: { ...state.owners, [action.index]: 'you' } }, marks),
      action.now,
    );
  }

  if (!costsALife(verdict)) return marked;

  // A wrong flower turns into a cross, since the mistake has already told the player the
  // square is empty (PLAY-14).
  const marks = [...state.marks];
  marks[action.index] = 'cross';
  const mistakes = action.relayed
    ? state.mistakes
    : { ...state.mistakes, you: state.mistakes.you + 1 };

  return end(puzzle, withMarks({ ...marked, mistakes }, marks), action.now);
}

/** Stops the clock if this action was the one that ended the board. */
function end(puzzle: Puzzle, state: GameState, now: number): GameState {
  return isOver(puzzle, state) ? stop(state, now) : state;
}

export function gameReducer(puzzle: Puzzle, state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'cross': {
      if (verdictOf(puzzle, state, action.index) === 'refused') return state;
      if (state.marks[action.index] !== 'unknown') return state;

      const marks = [...state.marks];
      marks[action.index] = 'cross';
      return withMarks(state, marks);
    }

    case 'clear': {
      if (!isOpen(puzzle, state)) return state;
      if (state.marks[action.index] !== 'cross') return state;

      const marks = [...state.marks];
      marks[action.index] = 'unknown';
      return withMarks(state, marks);
    }

    case 'plant':
      return plant(puzzle, state, action);

    case 'fillAround': {
      if (!isOpen(puzzle, state)) return state;
      if (!clueIsDone(puzzle, state, action.index)) return state;

      const marks = [...state.marks];
      for (const square of crossesAround(puzzle, state.marks, action.index)) {
        marks[square] = 'cross';
      }
      return withMarks(state, marks);
    }

    case 'claimed': {
      if (state.marks[action.index] === 'flower') return state;

      // A claim the solution says is not a flower plants nothing. That is the whole of what a
      // lying client can do: its claim reaches the log, and this screen draws nothing (ARCH-4).
      if (!puzzle.solution[action.index]) return state;

      const marks = [...state.marks];
      marks[action.index] = 'flower';
      const verdict =
        action.by === 'them' && action.contested
          ? ({ kind: 'theirs', index: action.index } as const)
          : state.verdict;

      return end(
        puzzle,
        withMarks(
          { ...state, owners: { ...state.owners, [action.index]: action.by }, verdict },
          marks,
        ),
        action.now,
      );
    }

    case 'mistake': {
      // Their wrong flower leaves its square marked on your board too (PLAY-5). Yours is
      // already a cross of your own, so only theirs is noted here.
      const theirMarks =
        action.by === 'them' && action.square !== undefined
          ? theirs(puzzle, state.theirMarks, [action.square], 'mistake')
          : state.theirMarks;

      return end(
        puzzle,
        {
          ...state,
          theirMarks,
          mistakes: { ...state.mistakes, [action.by]: state.mistakes[action.by] + 1 },
        },
        action.now,
      );
    }

    case 'theirMarks': {
      const theirMarks = theirs(puzzle, state.theirMarks, action.squares, action.mark);
      return theirMarks === state.theirMarks ? state : { ...state, theirMarks };
    }

    case 'hint': {
      if (action.press === 'got-it') return { ...state, hint: null };
      if (!isOpen(puzzle, state)) return state;

      // A press while a hint is up advances it rather than spending another (PLAY-11).
      if (state.hint) {
        return state.hint.stage === 1 ? { ...state, hint: { ...state.hint, stage: 2 } } : state;
      }

      const deduction = deduce(puzzle, state.marks, DIFFICULTIES[puzzle.level].technique);
      if (deduction === null) return state;

      return { ...state, hint: { deduction, stage: 1 }, hintsUsed: state.hintsUsed + 1 };
    }

    case 'giveUp': {
      if (state.gaveUp) return state;

      // Every flower where it was, so a player who is stuck sees the board they could not
      // finish. Nobody owns a revealed flower: the score is what was planted (PLAY-15).
      const marks = state.marks.map((mark, index) =>
        puzzle.cells[index]!.kind === 'square' && puzzle.solution[index] ? 'flower' : mark,
      );

      return stop({ ...state, marks, hint: null, gaveUp: true, concededBy: action.by }, action.now);
    }

    case 'clock': {
      if (action.running) {
        if (state.runningSince === null) return { ...state, runningSince: action.now };
        if (state.pausedSince === null) return state;

        // Push the start forward by exactly the length of the pause rather than banking whole
        // seconds, so ten pauses do not shave ten seconds off — and never past now, which is
        // what a player rejoining mid-pause needs.
        const forMs = Math.max(0, action.now - state.pausedSince);
        return {
          ...state,
          runningSince: Math.min(action.now, state.runningSince + forMs),
          pausedSince: null,
        };
      }

      if (state.runningSince === null || state.pausedSince !== null) return state;
      return { ...state, pausedSince: action.now };
    }

    case 'pause': {
      if (state.pausedBy !== null) return state;
      const since = action.now - Math.max(0, action.forMs);

      return {
        ...state,
        pausedBy: action.by,
        pausedSince: state.runningSince === null ? null : Math.min(since, action.now),
        // A pause pressed during a count cancels it; the resume starts a new one.
        countdownUntil: null,
        hint: null,
      };
    }

    case 'resume':
      return state.pausedBy === null ? state : { ...state, pausedBy: null };

    case 'countdown':
      return { ...state, countdownUntil: action.until };
  }
}

// --- Stepping an action back (ARCH-6) -----------------------------------------------------

export interface History {
  readonly present: GameState;
  /** The states from before each of the player's own actions, newest last. */
  readonly past: readonly GameState[];
  /** What was dispatched last, so that a double-tap lands as one step rather than two. */
  readonly last: Action | null;
}

export function newHistory(puzzle: Puzzle): History {
  return { present: newGame(puzzle), past: [], last: null };
}

/**
 * Whether an action is the player's own. The clock, the relay's pause, a flower the relay
 * confirmed and the other player's mistakes are the game keeping itself straight, and none of
 * them belongs on the stack.
 */
function isPlayers(action: Action): boolean {
  return (
    action.type === 'cross' ||
    action.type === 'clear' ||
    action.type === 'plant' ||
    action.type === 'fillAround' ||
    action.type === 'giveUp' ||
    action.type === 'hint'
  );
}

/**
 * The second tap of a double-tap: a plant on the square the tap before it crossed. The two
 * land as one action on the stack, because they were one gesture (UX-1).
 */
function continuesGesture(last: Action | null, action: Action): boolean {
  return action.type === 'plant' && last?.type === 'cross' && last.index === action.index;
}

export function historyReducer(puzzle: Puzzle, history: History, action: Action): History {
  const present = gameReducer(puzzle, history.present, action);

  // An action that changed nothing hands back the very same history, not a copy of it. The
  // game keeps itself straight with idempotent actions — the clock says what it wants every
  // render, and a pause the relay repeats is a no-op — and a new object for each of those is
  // a new render, which is a new effect, which is a loop. This cost a blank page once.
  if (present === history.present) {
    return isPlayers(action) ? { ...history, last: action } : history;
  }

  if (!isPlayers(action)) return { present, past: history.past, last: action };

  const past = continuesGesture(history.last, action)
    ? history.past
    : [...history.past, history.present].slice(-HISTORY_LIMIT);

  return { present, past, last: action };
}

/**
 * Whether the developer menu's button is live. A step back is off in a match — the relay log
 * is append-only and the other player has already been shown the claim, so nothing local can
 * un-send it — and the model refuses a step into a pause for its own reason: the state behind
 * a pause was running, and restoring it would put the board back on screen while the other
 * player is away from theirs.
 */
export function canStepBack(history: History, inMatch: boolean): boolean {
  return history.past.length > 0 && !inMatch && history.present.pausedBy === null;
}

export function stepBack(history: History, inMatch: boolean): History {
  if (!canStepBack(history, inMatch)) return history;

  return {
    present: history.past[history.past.length - 1]!,
    past: history.past.slice(0, -1),
    last: null,
  };
}
