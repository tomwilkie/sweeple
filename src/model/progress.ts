/**
 * The one reading the status bar draws (UX-7, UX-8): what each player has planted against the
 * total, the lives each has left, and whether the board is finished and how.
 *
 * A board on your own is a match with one player who owns everything, rather than a second
 * design to keep in step, so the same reading serves both and `players` is what the screen
 * switches on.
 */
import { elapsedSeconds } from './game.ts';
import { isCleared, isOut } from './verdict.ts';
import { flowerCount, MAX_LIVES, type GameState, type Owner, type Puzzle } from './types.ts';

/** How a board ended. */
export type Ending = 'cleared' | 'conceded' | 'lives';

/** What the bar, the tiles and the line under them are drawn from. */
export interface Progress {
  /** How many flowers the board asks for. */
  readonly total: number;
  /** How many are planted, both players' together: the filled part of the bar. */
  readonly found: number;
  readonly flowers: Readonly<Record<Owner, number>>;
  readonly lives: Readonly<Record<Owner, number>>;
  readonly players: 1 | 2;
  readonly finished: boolean;
  readonly how: Ending | null;
  readonly seconds: number;
  readonly mistakes: number;
  readonly hints: number;
  /** A solve with no mistakes and no hints, which is the only thing a hint costs (PLAY-11). */
  readonly perfect: boolean;
}

function plantedBy(state: GameState, who: Owner): number {
  return Object.values(state.owners).filter((owner) => owner === who).length;
}

/**
 * The reading, as of `now`. `players` is 2 in a match and 1 on your own, which is the caller's
 * to say: an empty board in a match has no flowers to tell the two apart by.
 */
export function progressOf(
  puzzle: Puzzle,
  state: GameState,
  now: number,
  players: 1 | 2 = 1,
): Progress {
  const flowers = { you: plantedBy(state, 'you'), them: plantedBy(state, 'them') };
  const lives = {
    you: Math.max(0, MAX_LIVES - state.mistakes.you),
    them: Math.max(0, MAX_LIVES - state.mistakes.them),
  };

  const cleared = isCleared(puzzle, state.owners);
  const spent = isOut(state, 'you') || isOut(state, 'them');
  const how: Ending | null = state.gaveUp
    ? 'conceded'
    : cleared
      ? 'cleared'
      : spent
        ? 'lives'
        : null;

  return {
    total: flowerCount(puzzle),
    found: flowers.you + flowers.them,
    flowers,
    lives,
    players,
    finished: how !== null,
    how,
    seconds: elapsedSeconds(state, now),
    mistakes: state.mistakes.you,
    hints: state.hintsUsed,
    perfect: cleared && state.mistakes.you === 0 && state.hintsUsed === 0,
  };
}

/** Which way a finished match went. Null on a board with one player, which has no opponent. */
export function standing(progress: Progress, state: GameState): 'won' | 'lost' | 'drawn' | null {
  if (progress.players === 1 || !progress.finished) return null;

  // Giving up concedes, and running out of lives loses, whatever the count stood at (PLAY-6).
  if (progress.how === 'conceded') return state.concededBy === 'you' ? 'lost' : 'won';
  if (progress.how === 'lives') return progress.lives.you === 0 ? 'lost' : 'won';

  if (progress.flowers.you === progress.flowers.them) return 'drawn';
  return progress.flowers.you > progress.flowers.them ? 'won' : 'lost';
}
