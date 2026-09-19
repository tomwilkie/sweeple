/**
 * The domain types. Everything a board is, before anything is done to it.
 *
 * The one import is a type, and it is erased: `solver.ts` imports this module for real, so a
 * value import back the other way would be a cycle. A hint holds the deduction it is showing,
 * and there is no honest way to type that without naming the solver's own shape.
 */
import type { Deduction } from './solver.ts';

/** The four levels, each named for the hardest kind of reasoning it forces (PLAY-2). */
export type LevelId = 'easy' | 'medium' | 'hard' | 'expert';

/**
 * The kinds of reasoning, in the order the solver tries them: always the simplest that
 * applies, which is how a careful player works. See _The solver_ in
 * docs/design/architecture.md.
 */
export type Technique = 'basic' | 'subset' | 'overlap' | 'what-if';

/** The techniques in the order tried, which is also the order of difficulty. */
export const TECHNIQUES: readonly Technique[] = ['basic', 'subset', 'overlap', 'what-if'];

/** What a player has said about a square. A clue tile takes no mark. */
export type Mark = 'unknown' | 'cross' | 'flower';

/**
 * What the **other** player has said about a square in a match: a cross of theirs, or the
 * square a wrong flower of theirs was planted on (PLAY-5). Their flowers are not here — those
 * are real marks on the board, held in `marks` with an owner beside them.
 */
export type TheirMark = 'cross' | 'mistake';

/**
 * A cell of a board: a fixed clue tile showing how many flowers stand in the eight cells
 * around it, or a square that holds a flower or nothing.
 *
 * A clue tile never holds a flower and is never counted by the clues around it.
 */
export type Cell = { readonly kind: 'clue'; readonly value: number } | { readonly kind: 'square' };

/**
 * A dealt board. The code it was dealt from is level plus seed, so a `Puzzle` is what a code
 * rebuilds rather than anything that travels (ARCH-3).
 */
export interface Puzzle {
  readonly level: LevelId;
  readonly seed: number;
  /** The grid is square; this is its side. */
  readonly size: number;
  readonly cells: readonly Cell[];
  /** True where a flower stands. False at every clue tile, which hold none. */
  readonly solution: readonly boolean[];
}

/** How many flowers a board asks for. */
export function flowerCount(puzzle: Puzzle): number {
  return puzzle.solution.filter(Boolean).length;
}

/**
 * A level's rules, as data. The table under _Difficulty_ in docs/design/gameplay.md is the
 * record of what each one is and why.
 */
export interface Difficulty {
  readonly id: LevelId;
  /** What the level is called in the New game menu. */
  readonly name: string;
  readonly size: number;
  /** The hardest reasoning a board at this level forces, and its tier. */
  readonly technique: Technique;
  /** How many 0 clues a board carries, inclusive at both ends. */
  readonly zeroClues: { readonly least: number; readonly most: number };
  /** How much redundancy survives the minimising pass, as a chance per spare clue. */
  readonly spareClueChance: number;
  /** The least number of basic moves visible on the empty board. */
  readonly openings: number;
  /** The least number of deductions of each technique a board must force. */
  readonly forces: Readonly<Partial<Record<Technique, number>>>;
  /** The least number of basic firings the deepest what-if must take. */
  readonly deepestWhatIf: number;
  /** The fraction of cells seeded as clues before the solver is first asked. */
  readonly clueSeed: number;
}

/**
 * Which player a flower belongs to. A board on your own is a match with one player who owns
 * everything, rather than a second code path, so `you` is the only owner a solo board sees.
 */
export type Owner = 'you' | 'them';

/** How many lives a board gives, and a wrong flower takes (PLAY-3). */
export const MAX_LIVES = 3;

/**
 * What a plant came to. One classification decides the tile's flash and the readout, so the
 * two cannot drift (UX-18).
 */
export type Verdict =
  /** A flower stands where the player said it would. */
  | 'planted'
  /** An empty square: a life comes off, and a cross is left behind (PLAY-14). */
  | 'wrong'
  /** A flower already stands there. Not a mistake, and it costs nothing. */
  | 'settled'
  /** The relay says the other player got there first. Not a mistake either. */
  | 'theirs'
  /** A clue tile, a paused board or a finished one. */
  | 'refused';

/** The state of the board being played. Every field of it is the reducer's to change. */
export interface GameState {
  /** What the player has said about each square. Clue tiles keep `unknown`. */
  readonly marks: readonly Mark[];
  /** Whose each planted flower is, by square. A revealed board adds nothing here. */
  readonly owners: Readonly<Record<number, Owner>>;
  /**
   * The other player's notes, by square (PLAY-5). A square only ever shows one of these where
   * you have made no mark of your own, so their working never paints over yours. Empty on a
   * board played alone.
   */
  readonly theirMarks: Readonly<Record<number, TheirMark>>;
  /** Mistakes each player has made. Lives are `MAX_LIVES` less these (PLAY-3). */
  readonly mistakes: Readonly<Record<Owner, number>>;
  readonly hintsUsed: number;
  /** A hint on the screen, and which of its two stages is showing (UX-15). */
  readonly hint: Hint | null;
  /** Whether the board was given up on, and by whom in a match (PLAY-6, PLAY-15). */
  readonly gaveUp: boolean;
  readonly concededBy: Owner | null;
  /** The last plant, for the flash and the readout. */
  readonly verdict: { readonly kind: Verdict; readonly index: number } | null;
  /** When the clock started, or null while it is still held (PLAY-8). */
  readonly runningSince: number | null;
  /** When it stopped. The clock reads to here rather than to now (PLAY-9, UX-12). */
  readonly pausedSince: number | null;
  /** Who paused a match, which is who may lift it before the grace lapses. */
  readonly pausedBy: Owner | null;
  /** The moment a count-in reaches zero and the board appears (PLAY-8). */
  readonly countdownUntil: number | null;
}

/** A hint on the screen: the deduction it is showing, and how much of it (UX-15). */
export interface Hint {
  readonly deduction: Deduction;
  /** 1 is the nudge, 2 is the answer. */
  readonly stage: 1 | 2;
}
