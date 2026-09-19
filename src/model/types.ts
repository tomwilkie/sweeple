/**
 * The domain types. Everything a board is, before anything is done to it.
 */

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
