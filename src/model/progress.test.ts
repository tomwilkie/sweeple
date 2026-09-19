import { describe, expect, it } from 'vitest';
import { gameReducer, newGame, type Action } from './game.ts';
import { progressOf, standing } from './progress.ts';
import { scenario } from './testBoards.ts';
import { MAX_LIVES, type GameState } from './types.ts';

// Three flowers, at 6, 9 and 15.
const { puzzle } = scenario(`
  0 . . .
  . 2 * .
  . * . .
  . . . *
`);

function play(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce((current, action) => gameReducer(puzzle, current, action), state);
}

const empty: GameState = newGame(puzzle);
const plant = (index: number, now = 0): Action => ({ type: 'plant', index, now, relayed: false });
const theirs = (index: number): Action => ({
  type: 'claimed',
  index,
  by: 'them',
  now: 0,
  contested: false,
});

const solo = (state: GameState, now = 0) => progressOf(puzzle, state, now, 1);
const match = (state: GameState, now = 0) => progressOf(puzzle, state, now, 2);

describe('a solo bar', () => {
  it('reads an empty board as nothing of the total, with every life left', () => {
    const reading = solo(empty);

    expect(reading).toMatchObject({
      total: 3,
      found: 0,
      flowers: { you: 0, them: 0 },
      lives: { you: MAX_LIVES, them: MAX_LIVES },
      players: 1,
      finished: false,
      how: null,
    });
  });

  it('fills as flowers are planted, and calls the board cleared at the end', () => {
    const half = play(empty, plant(6));
    expect(solo(half)).toMatchObject({ found: 1, flowers: { you: 1, them: 0 }, finished: false });

    const done = play(half, plant(9), plant(15));
    expect(solo(done)).toMatchObject({ found: 3, finished: true, how: 'cleared' });
  });

  it('moves neither the bar nor the count when a life is lost', () => {
    const before = solo(play(empty, plant(6)));
    const after = solo(play(empty, plant(6), plant(1)));

    expect(after.found).toBe(before.found);
    expect(after.flowers).toEqual(before.flowers);
    expect(after.lives.you).toBe(MAX_LIVES - 1);
  });

  it('says out of lives on a third mistake', () => {
    const spent = play(empty, plant(1), plant(2), plant(3));

    expect(solo(spent)).toMatchObject({ finished: true, how: 'lives', lives: { you: 0 } });
  });

  it('says the board was revealed when it was given up on', () => {
    const gone = play(empty, { type: 'giveUp', now: 0, by: 'you' });

    expect(solo(gone)).toMatchObject({ finished: true, how: 'conceded' });
  });

  it('counts a revealed flower for nobody, so the score is what was planted', () => {
    const gone = play(empty, plant(6), { type: 'giveUp', now: 0, by: 'you' });

    expect(solo(gone).found).toBe(1);
  });
});

describe('the word Perfect', () => {
  it('goes to a solve with no mistakes and no hints (PLAY-11)', () => {
    expect(solo(play(empty, plant(6), plant(9), plant(15))).perfect).toBe(true);
  });

  it('is withheld after a mistake', () => {
    expect(solo(play(empty, plant(1), plant(6), plant(9), plant(15))).perfect).toBe(false);
  });

  it('is withheld after a hint', () => {
    const hinted = play(empty, { type: 'hint', press: 'hint' }, plant(6), plant(9), plant(15));

    expect(solo(hinted).perfect).toBe(false);
  });

  it('is withheld on a board that was given up on', () => {
    expect(solo(play(empty, { type: 'giveUp', now: 0, by: 'you' })).perfect).toBe(false);
  });
});

describe('a match split two ways', () => {
  it('counts each player’s flowers into a segment of their own', () => {
    const split = play(empty, plant(6), theirs(9));
    const reading = match(split);

    expect(reading.flowers).toEqual({ you: 1, them: 1 });
    expect(reading.found).toBe(2);
  });

  it('gives a player who has planted nothing a segment of no width', () => {
    expect(match(play(empty, theirs(6))).flowers.you).toBe(0);
  });

  it('counts both players’ lives', () => {
    const bruised = play(empty, plant(1), { type: 'mistake', by: 'them', now: 0 });

    expect(match(bruised).lives).toEqual({ you: MAX_LIVES - 1, them: MAX_LIVES - 1 });
  });

  it('fills the bar whoever planted the flowers', () => {
    const cleared = play(empty, theirs(6), theirs(9), theirs(15));

    expect(match(cleared)).toMatchObject({ found: 3, finished: true, how: 'cleared' });
  });
});

describe('standing (UX-8)', () => {
  it('is null on a board with one player, which has no opponent to beat', () => {
    const done = play(empty, plant(6), plant(9), plant(15));

    expect(standing(solo(done), done)).toBeNull();
  });

  it('is null while a match is still being played', () => {
    const half = play(empty, plant(6));

    expect(standing(match(half), half)).toBeNull();
  });

  it('goes to whoever planted more', () => {
    const won = play(empty, plant(6), plant(9), theirs(15));
    expect(standing(match(won), won)).toBe('won');

    const lost = play(empty, plant(6), theirs(9), theirs(15));
    expect(standing(match(lost), lost)).toBe('lost');
  });

  it('is a draw when an even number ends level', () => {
    // Four flowers, at 1, 3, 9 and 11: two apiece is a level board and a draw.
    const { puzzle: four } = scenario(`
      . * . *
      . 2 4 .
      . * . *
      . . . .
    `);
    const level = [
      { type: 'plant', index: 1, now: 0, relayed: false },
      { type: 'plant', index: 3, now: 0, relayed: false },
      { type: 'claimed', index: 9, by: 'them', now: 0, contested: false },
      { type: 'claimed', index: 11, by: 'them', now: 0, contested: false },
    ].reduce((current, action) => gameReducer(four, current, action as Action), newGame(four));
    const reading = progressOf(four, level, 0, 2);

    expect(reading.finished).toBe(true);
    expect(standing(reading, level)).toBe('drawn');
  });

  it('loses the match for whoever ran out of lives, whatever the count stood at (PLAY-6)', () => {
    const out = play(empty, plant(6), plant(9), plant(1), plant(2), plant(3));

    expect(match(out).how).toBe('lives');
    expect(standing(match(out), out)).toBe('lost');
  });

  it('wins it for the player who did not', () => {
    const survived = play(
      empty,
      { type: 'mistake', by: 'them', now: 0 },
      { type: 'mistake', by: 'them', now: 0 },
      { type: 'mistake', by: 'them', now: 0 },
    );

    expect(standing(match(survived), survived)).toBe('won');
  });

  it('loses it for whoever gave up, even with more flowers planted (PLAY-6)', () => {
    const conceded = play(empty, plant(6), plant(9), { type: 'giveUp', now: 0, by: 'you' });

    expect(match(conceded).flowers).toEqual({ you: 2, them: 0 });
    expect(standing(match(conceded), conceded)).toBe('lost');
  });

  it('wins it for the player who was conceded to', () => {
    const given = play(empty, theirs(6), { type: 'giveUp', now: 0, by: 'them' });

    expect(standing(match(given), given)).toBe('won');
  });
});

describe('the clock on the reading', () => {
  it('is the time the board took', () => {
    const timed = play(empty, { type: 'clock', running: true, now: 1_000 });

    expect(solo(timed, 8_000).seconds).toBe(7);
  });
});
