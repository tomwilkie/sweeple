import { describe, expect, it } from 'vitest';
import {
  COUNTDOWN_MS,
  HISTORY_LIMIT,
  canStepBack,
  clueIsDone,
  counting,
  countdownLeft,
  crossesAround,
  elapsedSeconds,
  gameReducer,
  historyReducer,
  newGame,
  newHistory,
  stepBack,
  type Action,
  type History,
} from './game.ts';
import { isCleared, isOver } from './verdict.ts';
import { scenario } from './testBoards.ts';
import { MAX_LIVES, type GameState, type Puzzle } from './types.ts';

/**
 * The board every test below is read against. Three flowers stand, at 6, 9 and 15. The 0 at
 * index 0 sees squares 1 and 4 only, since index 5 beside it is a clue and clue tiles take no
 * mark. The 2 at index 5 is satisfied by the flowers at 6 and 9, which leaves the board still
 * live: the flower at 15 is nowhere near it.
 *
 * ```
 *  0  1  2  3       0 . . .
 *  4  5  6  7       . 2 * .
 *  8  9 10 11       . * . .
 * 12 13 14 15       . . . *
 * ```
 */
const BOARD = `
  0 . . .
  . 2 * .
  . * . .
  . . . *
`;

function start(picture = BOARD): { puzzle: Puzzle; state: GameState } {
  const { puzzle } = scenario(picture, 'easy');
  return { puzzle, state: newGame(puzzle) };
}

/** Runs a run of actions through the reducer, which is how a test writes a few moves. */
function play(puzzle: Puzzle, state: GameState, ...actions: Action[]): GameState {
  return actions.reduce((current, action) => gameReducer(puzzle, current, action), state);
}

const plant = (index: number, now = 0): Action => ({ type: 'plant', index, now, relayed: false });
const cross = (index: number): Action => ({ type: 'cross', index });
/** A cross of the other player's, which is how one arrives from the relay (PLAY-5). */
const theirCross = (...squares: number[]): Action => ({
  type: 'theirMarks',
  squares,
  mark: 'cross',
});

describe('a new board', () => {
  it('starts clean: the clock at zero, three lives, and nothing on it (PLAY-12)', () => {
    const { puzzle, state } = start();

    expect(state.marks.every((mark) => mark === 'unknown')).toBe(true);
    expect(state.owners).toEqual({});
    expect(state.mistakes).toEqual({ you: 0, them: 0 });
    expect(state.hintsUsed).toBe(0);
    expect(state.gaveUp).toBe(false);
    expect(elapsedSeconds(state, 10_000)).toBe(0);
    expect(isCleared(puzzle, state.owners)).toBe(false);
  });
});

describe('a cross', () => {
  it('goes on a blank square and comes off again, and costs nothing ever (PLAY-3)', () => {
    const { puzzle, state } = start();

    const crossed = play(puzzle, state, cross(3));
    expect(crossed.marks[3]).toBe('cross');
    expect(crossed.mistakes.you).toBe(0);

    const cleared = play(puzzle, crossed, { type: 'clear', index: 3 });
    expect(cleared.marks[3]).toBe('unknown');
  });

  it('is refused on a clue tile, which takes no mark', () => {
    const { puzzle, state } = start();

    expect(play(puzzle, state, cross(0)).marks[0]).toBe('unknown');
  });

  it('does nothing to a square that already holds a flower', () => {
    const { puzzle, state } = start();
    const planted = play(puzzle, state, plant(6));

    expect(play(puzzle, planted, cross(6)).marks[6]).toBe('flower');
  });
});

describe('a flower', () => {
  it('plants where one stands, and is yours', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, plant(6));

    expect(after.marks[6]).toBe('flower');
    expect(after.owners[6]).toBe('you');
    expect(after.verdict).toEqual({ kind: 'planted', index: 6 });
    expect(after.mistakes.you).toBe(0);
  });

  it('costs a life and becomes a cross where none does (PLAY-3, PLAY-14)', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, plant(3));

    expect(after.marks[3]).toBe('cross');
    expect(after.owners[3]).toBeUndefined();
    expect(after.verdict).toEqual({ kind: 'wrong', index: 3 });
    expect(after.mistakes.you).toBe(1);
  });

  it('leaves the life to the relay in a match, since the echo is a round trip away', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, { type: 'plant', index: 3, now: 0, relayed: true });

    // The cross and the red flash land at once; the life comes off when the log says so.
    expect(after.marks[3]).toBe('cross');
    expect(after.verdict).toEqual({ kind: 'wrong', index: 3 });
    expect(after.mistakes.you).toBe(0);

    expect(play(puzzle, after, { type: 'mistake', by: 'you', now: 0 }).mistakes.you).toBe(1);
  });

  it('flashes amber rather than costing anything on a square already settled', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, plant(6), plant(6));

    expect(after.verdict).toEqual({ kind: 'settled', index: 6 });
    expect(after.mistakes.you).toBe(0);
  });

  it('ends the board on a third mistake', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, plant(1), plant(2), plant(3));

    expect(after.mistakes.you).toBe(MAX_LIVES);
    expect(isOver(puzzle, after)).toBe(true);
  });

  it('is refused once the board has ended, so a life cannot come off a finished one', () => {
    const { puzzle, state } = start();
    const over = play(puzzle, state, plant(1), plant(2), plant(3));

    const after = play(puzzle, over, plant(7));
    expect(after.verdict).toEqual({ kind: 'refused', index: 7 });
    expect(after.mistakes.you).toBe(MAX_LIVES);
  });
});

describe('a faded clue', () => {
  it('fades when its flowers are all planted, counting both players (PLAY-13)', () => {
    const { puzzle, state } = start();

    expect(clueIsDone(puzzle, state, 5)).toBe(false);
    const after = play(puzzle, state, plant(6), plant(9));
    expect(clueIsDone(puzzle, after, 5)).toBe(true);
  });

  it('crosses the blanks around it when tapped, and nothing else', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, plant(6), plant(9), { type: 'fillAround', index: 5 });

    // The 2 at index 5 sees squares 1, 2, 4, 6, 8, 9 and 10. The two flowers are left alone.
    for (const blank of [1, 2, 4, 8, 10]) expect(after.marks[blank]).toBe('cross');
    expect(after.marks[6]).toBe('flower');
    expect(after.marks[9]).toBe('flower');
    // Nothing it cannot see is touched.
    expect(after.marks[3]).toBe('unknown');
  });

  it('does nothing when the clue is not yet satisfied', () => {
    const { puzzle, state } = start();

    expect(play(puzzle, state, { type: 'fillAround', index: 5 })).toBe(state);
  });

  it('makes a 0 wait until every square around it is crossed, not an empty board', () => {
    const { puzzle, state } = start();

    expect(clueIsDone(puzzle, state, 0)).toBe(false);
    const crossed = play(puzzle, state, cross(1), cross(4));
    expect(clueIsDone(puzzle, crossed, 0)).toBe(true);
  });

  it('fades a 0 on their crosses as readily as on your own (PLAY-16)', () => {
    const { puzzle, state } = start();

    // The 0 at index 0 sees squares 1 and 4. One of each settles it.
    const yours = play(puzzle, state, cross(1));
    expect(clueIsDone(puzzle, yours, 0)).toBe(false);

    const both = play(puzzle, yours, theirCross(4));
    expect(clueIsDone(puzzle, both, 0)).toBe(true);
  });

  it('counts the square a wrong flower of theirs went on, which is empty too (PLAY-16)', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, theirCross(1), {
      type: 'mistake',
      by: 'them',
      now: 0,
      square: 4,
    });

    expect(after.theirMarks[4]).toBe('mistake');
    expect(clueIsDone(puzzle, after, 0)).toBe(true);
  });

  it('leaves a counting clue to flowers: their crosses do not satisfy the 2 (PLAY-16)', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, theirCross(1, 2, 4, 8, 10));

    expect(clueIsDone(puzzle, after, 5)).toBe(false);
  });

  it('crosses the squares their notes covered when a 0 they faded is tapped (PLAY-16)', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, theirCross(1, 4), { type: 'fillAround', index: 0 });

    // Their notes become marks of your own, which is the whole of what the tap is for.
    expect(after.marks[1]).toBe('cross');
    expect(after.marks[4]).toBe('cross');
  });
});

describe('giving up', () => {
  it('ends the board and shows every flower (PLAY-15)', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, { type: 'giveUp', now: 0, by: 'you' });

    expect(after.gaveUp).toBe(true);
    for (const flower of [6, 9, 15]) expect(after.marks[flower]).toBe('flower');
    expect(isOver(puzzle, after)).toBe(true);
  });

  it('gives nobody the flowers it revealed, so the score is what was planted', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, plant(6), { type: 'giveUp', now: 0, by: 'you' });

    expect(after.owners).toEqual({ 6: 'you' });
  });

  it('refuses every mark afterwards, since the board has ended', () => {
    const { puzzle, state } = start();
    const over = play(puzzle, state, { type: 'giveUp', now: 0, by: 'you' });

    expect(play(puzzle, over, cross(3)).marks[3]).toBe(over.marks[3]);
  });
});

describe('a claim the relay confirmed', () => {
  it('plants the flower and names its owner', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, {
      type: 'claimed',
      index: 6,
      by: 'them',
      now: 0,
      contested: false,
    });

    expect(after.marks[6]).toBe('flower');
    expect(after.owners[6]).toBe('them');
  });

  it('reads as theirs when you tried the square and they got there first', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, {
      type: 'claimed',
      index: 6,
      by: 'them',
      now: 0,
      contested: true,
    });

    expect(after.verdict).toEqual({ kind: 'theirs', index: 6 });
  });

  it('plants nothing for a claim the solution says is empty, which is all a liar can do', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, {
      type: 'claimed',
      index: 3,
      by: 'them',
      now: 0,
      contested: false,
    });

    expect(after.marks[3]).toBe('unknown');
    expect(after.owners[3]).toBeUndefined();
  });
});

describe('the other player’s notes (PLAY-5)', () => {
  const theirs = (squares: number[], mark: 'cross' | 'mistake' | null = 'cross'): Action => ({
    type: 'theirMarks',
    squares,
    mark,
  });

  it('keeps their crosses beside your own marks rather than on top of them', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, cross(1), theirs([1, 2]));

    expect(after.marks[1]).toBe('cross');
    expect(after.marks[2]).toBe('unknown');
    expect(after.theirMarks).toEqual({ 1: 'cross', 2: 'cross' });
  });

  it('takes one back when they clear the square', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, theirs([1, 2]), theirs([1], null));

    expect(after.theirMarks).toEqual({ 2: 'cross' });
  });

  it('marks no clue tile, whatever a client names', () => {
    const { puzzle, state } = start();

    expect(play(puzzle, state, theirs([0, 5])).theirMarks).toEqual({});
  });

  it('hands back the very same state when nothing changed, so it is not a render', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, theirs([1]));

    expect(gameReducer(puzzle, after, theirs([1]))).toBe(after);
    expect(gameReducer(puzzle, state, theirs([1], null))).toBe(state);
  });

  it('marks the square a mistake of theirs was made on, and keeps it under a later cross', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, { type: 'mistake', by: 'them', now: 0, square: 1 });

    expect(after.theirMarks).toEqual({ 1: 'mistake' });
    expect(after.mistakes.them).toBe(1);
    expect(gameReducer(puzzle, after, theirs([1])).theirMarks).toEqual({ 1: 'mistake' });
  });

  it('marks nothing for a mistake of yours: your own cross is already on the square', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, { type: 'mistake', by: 'you', now: 0, square: 1 });

    expect(after.theirMarks).toEqual({});
  });

  it('marks nothing for a mistake from a relay that predates the square (ARCH-5)', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, { type: 'mistake', by: 'them', now: 0 });

    expect(after.theirMarks).toEqual({});
    expect(after.mistakes.them).toBe(1);
  });
});

describe('the squares a faded clue would cross', () => {
  it('names exactly what the fill applies, so both boards get the same crosses', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, plant(6), plant(9));

    expect([...crossesAround(puzzle, after.marks, 5)].sort((a, b) => a - b)).toEqual([
      1, 2, 4, 8, 10,
    ]);
    const filled = play(puzzle, after, { type: 'fillAround', index: 5 });
    const crossedNow = filled.marks
      .map((mark, index) => (mark === 'cross' ? index : -1))
      .filter((index) => index >= 0);

    expect(crossedNow).toEqual([1, 2, 4, 8, 10]);
  });

  it('names none that already carry a mark', () => {
    const { puzzle, state } = start();
    const after = play(puzzle, state, plant(6), plant(9), cross(1));

    expect([...crossesAround(puzzle, after.marks, 5)].sort((a, b) => a - b)).toEqual([2, 4, 8, 10]);
  });
});

describe('the clock', () => {
  const running = (now: number): Action => ({ type: 'clock', running: true, now });
  const held = (now: number): Action => ({ type: 'clock', running: false, now });

  it('never reads below zero, even for the first second (UX-12)', () => {
    const { puzzle, state } = start();
    const started = play(puzzle, state, running(10_000));

    expect(elapsedSeconds(started, 9_999)).toBe(0);
    expect(elapsedSeconds(started, 10_000)).toBe(0);
    expect(elapsedSeconds(started, 10_999)).toBe(0);
    expect(elapsedSeconds(started, 11_000)).toBe(1);
  });

  it('stays at zero however long a board waits, and starts from zero when released', () => {
    const { puzzle, state } = start();
    const waiting = play(puzzle, state, held(0), held(30_000), held(60_000));

    expect(elapsedSeconds(waiting, 90_000)).toBe(0);

    const released = play(puzzle, waiting, running(90_000));
    expect(elapsedSeconds(released, 92_000)).toBe(2);
  });

  it('is idempotent, because the effect says what it wants every render', () => {
    const { puzzle, state } = start();
    const once = play(puzzle, state, running(1_000));

    expect(play(puzzle, once, running(5_000))).toBe(once);
  });

  it('stops where it stood, however long the pause runs (PLAY-9)', () => {
    const { puzzle, state } = start();
    const paused = play(puzzle, state, running(0), held(5_000));

    expect(elapsedSeconds(paused, 5_000)).toBe(5);
    expect(elapsedSeconds(paused, 500_000)).toBe(5);
  });

  it('adds several pauses up without shaving a second off each time', () => {
    const { puzzle, state } = start();
    // Ten pauses of 900ms each. Banking whole seconds would lose all nine-tenths of them.
    let current = play(puzzle, state, running(0));
    for (let index = 0; index < 10; index += 1) {
      const at = 1_000 + index * 10_000;
      current = play(puzzle, current, held(at), running(at + 900));
    }

    // A hundred seconds of wall clock, less nine seconds of pause.
    expect(elapsedSeconds(current, 100_000)).toBe(91);
  });

  it('never pushes the start past now, which is what a rejoin mid-pause needs', () => {
    const { puzzle, state } = start();
    const paused = play(puzzle, state, running(0), held(1_000));
    // The resume arrives with a `now` before the pause began, as two clocks disagreeing can.
    const resumed = play(puzzle, paused, running(500));

    expect(elapsedSeconds(resumed, 500)).toBe(0);
    expect(resumed.runningSince).toBeLessThanOrEqual(500);
  });

  it('leaves a finished board’s clock alone, because that is the time it took', () => {
    const { puzzle, state } = start();
    const done = play(
      puzzle,
      state,
      running(0),
      plant(6, 1_000),
      plant(9, 3_000),
      plant(15, 7_000),
    );

    expect(isCleared(puzzle, done.owners)).toBe(true);
    expect(elapsedSeconds(done, 900_000)).toBe(7);
  });
});

describe('the count-in (PLAY-8)', () => {
  const at = (until: number | null): Action => ({ type: 'countdown', until });

  it('counts five seconds down and reaches zero', () => {
    const { puzzle, state } = start();
    const started = play(puzzle, state, at(COUNTDOWN_MS));

    expect(countdownLeft(started, 0)).toBe(5);
    expect(countdownLeft(started, 4_100)).toBe(1);
    expect(countdownLeft(started, COUNTDOWN_MS)).toBe(0);
    expect(countdownLeft(started, 9_000)).toBe(0);

    expect(counting(started, 4_100)).toBe(true);
    expect(counting(started, COUNTDOWN_MS)).toBe(false);
    // A board with no count in flight is not counting, which is what the screen switches on.
    expect(counting(state, 0)).toBe(false);
  });

  it('comes off nobody’s clock at either end', () => {
    const { puzzle, state } = start();
    // The count runs, the clock is held through it, and starts at zero when it ends.
    const counted = play(
      puzzle,
      state,
      at(COUNTDOWN_MS),
      { type: 'clock', running: false, now: 0 },
      { type: 'clock', running: true, now: COUNTDOWN_MS },
    );

    expect(elapsedSeconds(counted, COUNTDOWN_MS)).toBe(0);
    expect(elapsedSeconds(counted, COUNTDOWN_MS + 3_000)).toBe(3);
  });

  it('is cancelled by a pause, and a resume starts another', () => {
    const { puzzle, state } = start();
    const paused = play(puzzle, state, at(COUNTDOWN_MS), {
      type: 'pause',
      by: 'them',
      forMs: 0,
      now: 1_000,
    });

    expect(paused.countdownUntil).toBeNull();

    const resumed = play(puzzle, paused, { type: 'resume', now: 2_000 }, at(2_000 + COUNTDOWN_MS));
    expect(countdownLeft(resumed, 2_000)).toBe(5);
  });

  it('has nothing left to count for on a board that ended mid-count', () => {
    const { puzzle, state } = start();
    const ended = play(
      puzzle,
      state,
      at(COUNTDOWN_MS),
      { type: 'claimed', index: 6, by: 'them', now: 0, contested: false },
      { type: 'claimed', index: 9, by: 'them', now: 0, contested: false },
      { type: 'claimed', index: 15, by: 'them', now: 0, contested: false },
    );

    expect(isOver(puzzle, ended)).toBe(true);
  });
});

describe('a pause (PLAY-9)', () => {
  it('names who paused it, and only the first press in counts', () => {
    const { puzzle, state } = start();
    const paused = play(
      puzzle,
      state,
      { type: 'clock', running: true, now: 0 },
      { type: 'pause', by: 'them', forMs: 0, now: 1_000 },
      { type: 'pause', by: 'you', forMs: 0, now: 1_100 },
    );

    expect(paused.pausedBy).toBe('them');
  });

  it('turns the duration it travelled as into a moment on this screen', () => {
    const { puzzle, state } = start();
    // The pause began 400ms before this message reached us.
    const paused = play(
      puzzle,
      state,
      { type: 'clock', running: true, now: 0 },
      { type: 'pause', by: 'them', forMs: 400, now: 1_000 },
    );

    expect(elapsedSeconds(paused, 60_000)).toBe(0);
    expect(paused.pausedSince).toBe(600);
  });

  it('takes the hint off the screen with the board', () => {
    const { puzzle, state } = start();
    const withHint = play(puzzle, state, { type: 'hint', press: 'hint' });
    expect(withHint.hint).not.toBeNull();

    expect(play(puzzle, withHint, { type: 'pause', by: 'you', forMs: 0, now: 0 }).hint).toBeNull();
  });

  it('refuses a mark while it is on, even before the clock has started', () => {
    const { puzzle, state } = start();
    const paused = play(puzzle, state, { type: 'pause', by: 'you', forMs: 0, now: 0 });

    expect(play(puzzle, paused, cross(3)).marks[3]).toBe('unknown');
    expect(play(puzzle, paused, plant(6)).marks[6]).toBe('unknown');
  });

  it('takes marks again once it is lifted', () => {
    const { puzzle, state } = start();
    const lifted = play(
      puzzle,
      state,
      { type: 'pause', by: 'you', forMs: 0, now: 0 },
      { type: 'resume', now: 1_000 },
    );

    expect(play(puzzle, lifted, cross(3)).marks[3]).toBe('cross');
  });

  it('stops the clock on your own where it stood, and gives it back on a resume (PLAY-17)', () => {
    const { puzzle, state } = start();
    // On your own the press and the pause are the same moment, so no duration travels: the
    // pause is the reducer's, and the clock effect follows it rather than the relay.
    const paused = play(
      puzzle,
      state,
      { type: 'clock', running: true, now: 0 },
      { type: 'pause', by: 'you', forMs: 0, now: 4_000 },
      { type: 'clock', running: false, now: 4_000 },
    );

    expect(paused.pausedBy).toBe('you');
    expect(elapsedSeconds(paused, 300_000)).toBe(4);

    const lifted = play(
      puzzle,
      paused,
      { type: 'resume', now: 300_000 },
      { type: 'clock', running: true, now: 300_000 },
    );

    expect(lifted.pausedBy).toBeNull();
    // Four seconds played before the pause, one after it, and none of the five minutes away.
    expect(elapsedSeconds(lifted, 301_000)).toBe(5);
  });
});

describe('a hint (PLAY-11)', () => {
  it('is one hint however many stages are read', () => {
    const { puzzle, state } = start();
    const first = play(puzzle, state, { type: 'hint', press: 'hint' });

    expect(first.hintsUsed).toBe(1);
    expect(first.hint?.stage).toBe(1);

    const second = play(puzzle, first, { type: 'hint', press: 'hint' });
    expect(second.hintsUsed).toBe(1);
    expect(second.hint?.stage).toBe(2);
  });

  it('comes off when its squares carry the marks it wanted', () => {
    const { puzzle, state } = start();
    const hinted = play(puzzle, state, { type: 'hint', press: 'hint' });
    const wanted = hinted.hint!.deduction.settles;

    expect(wanted.length).toBeGreaterThan(0);

    const marked = wanted.reduce(
      (current, { index, mark }) =>
        gameReducer(
          puzzle,
          current,
          mark === 'cross' ? cross(index) : { type: 'plant', index, now: 0, relayed: false },
        ),
      hinted,
    );

    expect(marked.hint).toBeNull();
  });

  it('comes off when it is dismissed', () => {
    const { puzzle, state } = start();
    const hinted = play(puzzle, state, { type: 'hint', press: 'hint' });

    expect(play(puzzle, hinted, { type: 'hint', press: 'got-it' }).hint).toBeNull();
  });

  it('spends nothing on a board that has ended', () => {
    const { puzzle, state } = start();
    const done = play(puzzle, state, { type: 'giveUp', now: 0, by: 'you' });

    expect(play(puzzle, done, { type: 'hint', press: 'hint' }).hintsUsed).toBe(0);
  });
});

describe('stepping an action back (ARCH-6)', () => {
  const steps = (puzzle: Puzzle, ...actions: Action[]): History =>
    actions.reduce(
      (history, action) => historyReducer(puzzle, history, action),
      newHistory(puzzle),
    );

  it('undoes a cross, a flower and a mistake alike', () => {
    const { puzzle } = start();
    const history = steps(puzzle, cross(8), plant(6), plant(1));

    expect(history.present.mistakes.you).toBe(1);

    const back = stepBack(history, false);
    expect(back.present.mistakes.you).toBe(0);
    expect(back.present.marks[6]).toBe('flower');

    const further = stepBack(back, false);
    expect(further.present.marks[6]).toBe('unknown');
    expect(further.present.marks[8]).toBe('cross');
  });

  it('undoes a give-up', () => {
    const { puzzle } = start();
    const history = steps(puzzle, { type: 'giveUp', now: 0, by: 'you' });

    expect(stepBack(history, false).present.gaveUp).toBe(false);
  });

  it('keeps the game’s own actions off the stack', () => {
    const { puzzle } = start();
    const history = steps(
      puzzle,
      { type: 'clock', running: true, now: 0 },
      { type: 'claimed', index: 6, by: 'them', now: 0, contested: false },
      { type: 'mistake', by: 'them', now: 0 },
      { type: 'countdown', until: 5_000 },
    );

    expect(history.past).toHaveLength(0);
    expect(canStepBack(history, false)).toBe(false);
  });

  it('lands a double-tap as one step rather than two', () => {
    const { puzzle } = start();
    // A tap crosses the square, and the tap after it inside the window plants on it.
    const history = steps(puzzle, cross(6), plant(6));

    expect(history.present.marks[6]).toBe('flower');
    expect(history.past).toHaveLength(1);
    expect(stepBack(history, false).present.marks[6]).toBe('unknown');
  });

  it('is bounded, so a long board does not keep every state it ever had', () => {
    const { puzzle } = start();
    const many: Action[] = Array.from({ length: HISTORY_LIMIT + 10 }, (_, index) =>
      index % 2 === 0 ? cross(3) : { type: 'clear', index: 3 },
    );

    expect(steps(puzzle, ...many).past.length).toBeLessThanOrEqual(HISTORY_LIMIT);
  });

  it('is refused in a match, since nothing local can un-send a claim', () => {
    const { puzzle } = start();
    const history = steps(puzzle, cross(3));

    expect(canStepBack(history, true)).toBe(false);
    expect(stepBack(history, true)).toBe(history);
  });

  it('is refused into a pause, which would put the board back on the other player', () => {
    const { puzzle } = start();
    const history = historyReducer(puzzle, steps(puzzle, cross(3)), {
      type: 'pause',
      by: 'them',
      forMs: 0,
      now: 0,
    });

    expect(canStepBack(history, false)).toBe(false);
  });

  it('keeps a refused action off the stack, but remembers it for the gesture', () => {
    const { puzzle } = start();
    // A tap on a clue tile is refused, so nothing goes on the stack — but it is still the
    // player's own action, and a plant right after it is a double-tap on that square.
    const history = steps(puzzle, cross(0));

    expect(history.past).toHaveLength(0);
    expect(history.last).toEqual(cross(0));
    expect(canStepBack(history, false)).toBe(false);
  });

  it('hands back the very same history when the game\u2019s own action changed nothing', () => {
    const { puzzle } = start();
    const history = steps(puzzle, { type: 'clock', running: false, now: 0 });

    // Not a copy: an idempotent action that returns a new object every time is a new render
    // every time, which is an effect every time, which is a loop.
    expect(historyReducer(puzzle, history, { type: 'clock', running: false, now: 1 })).toBe(
      history,
    );
  });

  it('starts a new stack on a new board', () => {
    const { puzzle } = start();

    expect(newHistory(puzzle).past).toHaveLength(0);
  });
});
