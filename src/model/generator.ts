/**
 * Deals a board from a difficulty and a seed, drawing from the seeded `Rng` and nothing
 * else — which is what makes a board code the whole of a board, and what lets two devices
 * build the identical clues out of a dozen characters with nothing of the board crossing the
 * wire (ARCH-3).
 *
 * The steps are under _Generation_ in docs/design/architecture.md. A seed that yields no
 * board yields none, rather than the closest thing: the original serves its best candidate
 * after its attempts run out and flags it under the board, and a code here promises its
 * level, so `generate` returns null instead and the caller mints another seed.
 */
import { DIFFICULTIES, FLOWER_CHANCE } from './difficulties.ts';
import { neighbours } from './grid.ts';
import { below, mulberry32, pick, shuffle, type Rng } from './rng.ts';
import { agreesWithSolution, emptyMarks, rate, settle } from './solver.ts';
import type { Cell, Difficulty, LevelId, Puzzle, Technique } from './types.ts';

/** How many candidates a seed is given before it is declared barren. */
export const ATTEMPTS = 150;

/** A board part-way through being made: which cells hold flowers, and which are clues. */
interface Draft {
  readonly size: number;
  readonly flower: boolean[];
  readonly clue: boolean[];
}

function emptyDraft(size: number): Draft {
  return {
    size,
    flower: Array.from({ length: size * size }, () => false),
    clue: Array.from({ length: size * size }, () => false),
  };
}

/** How many flowers stand around a cell. A clue tile holds none and counts none. */
function flowersAround(draft: Draft, index: number): number {
  return neighbours(draft.size)[index]!.filter((cell) => draft.flower[cell]).length;
}

/** Turns a cell into a clue. It loses any flower it held: clue tiles hold none. */
function makeClue(draft: Draft, index: number): void {
  draft.clue[index] = true;
  draft.flower[index] = false;
}

function toPuzzle(draft: Draft, level: LevelId, seed: number): Puzzle {
  const cells: Cell[] = draft.clue.map((isClue, index) =>
    isClue ? { kind: 'clue', value: flowersAround(draft, index) } : { kind: 'square' },
  );

  return { level, seed, size: draft.size, cells, solution: [...draft.flower] };
}

function zeroClues(draft: Draft): number[] {
  const found: number[] = [];
  draft.clue.forEach((isClue, index) => {
    if (isClue && flowersAround(draft, index) === 0) found.push(index);
  });
  return found;
}

/** The four corners, which is where Expert's openings come from. */
function corners(size: number): number[] {
  return [0, size - 1, size * (size - 1), size * size - 1];
}

// --- The steps ----------------------------------------------------------------------------

/**
 * 1. Plant the solution. On a level that forbids zero clues, ring two random corners with
 *    flowers and make the corners clues, so the board opens on two instant basic moves
 *    without a 0.
 */
function plant(draft: Draft, difficulty: Difficulty, rng: Rng): void {
  for (let index = 0; index < draft.flower.length; index += 1) {
    draft.flower[index] = rng() < FLOWER_CHANCE;
  }

  if (difficulty.zeroClues.most > 0) return;

  const chosen = shuffle(corners(draft.size), rng).slice(0, 2);
  for (const corner of chosen) {
    for (const cell of neighbours(draft.size)[corner]!) draft.flower[cell] = true;
    makeClue(draft, corner);
  }
}

/**
 * 2. Seed the clues: make a fraction of the cells clues at random, avoiding cells that would
 *    read 0 where zeros are forbidden.
 */
function seedClues(draft: Draft, difficulty: Difficulty, rng: Rng): void {
  for (let index = 0; index < draft.clue.length; index += 1) {
    if (draft.clue[index]) continue;
    if (rng() >= difficulty.clueSeed) continue;

    // Reading the count with this cell's own flower taken off is what the clue would say.
    const held = draft.flower[index]!;
    draft.flower[index] = false;
    const reads = flowersAround(draft, index);
    draft.flower[index] = held;

    if (reads === 0 && difficulty.zeroClues.most === 0) continue;
    makeClue(draft, index);
  }
}

/**
 * 3. Add clues until it solves. Adding a clue only ever adds information, so this terminates:
 *    every pass turns one undecided square into a clue, and there are finitely many squares.
 */
function addCluesUntilSolvable(draft: Draft, difficulty: Difficulty, seed: number, rng: Rng): void {
  for (;;) {
    const puzzle = toPuzzle(draft, difficulty.id, seed);
    const done = settle(puzzle, emptyMarks(puzzle), difficulty.technique);
    if (done.solved) return;

    const undecided = puzzle.cells
      .map((cell, index) => ({ cell, index }))
      .filter(({ cell, index }) => cell.kind === 'square' && done.marks[index] === 'unknown')
      .map(({ index }) => index);

    if (undecided.length === 0) return;

    // Where zeros are forbidden, prefer a square that will not read 0, so that step 4 is not
    // left holding a clue it has to remove and cannot.
    const preferred =
      difficulty.zeroClues.most === 0
        ? undecided.filter((index) => {
            const held = draft.flower[index]!;
            draft.flower[index] = false;
            const reads = flowersAround(draft, index);
            draft.flower[index] = held;
            return reads > 0;
          })
        : undecided;

    makeClue(draft, pick(preferred.length > 0 ? preferred : undecided, rng));
  }
}

/** Whether the board a draft describes still comes out at a level. */
function stillSolvable(draft: Draft, difficulty: Difficulty, seed: number): boolean {
  const puzzle = toPuzzle(draft, difficulty.id, seed);
  return settle(puzzle, emptyMarks(puzzle), difficulty.technique).solved;
}

/**
 * 4. Minimise: take the clues in a shuffled order and remove each one whose removal leaves
 *    the board solvable at the level, keeping a clue anyway with the level's spare-clue
 *    chance. Zero clues are protected down to the level's minimum and removed first above its
 *    maximum, and a board still short of its minimum gets a 0 added.
 */
function minimise(draft: Draft, difficulty: Difficulty, seed: number, rng: Rng): void {
  const clues = shuffle(
    draft.clue.map((_, index) => index).filter((index) => draft.clue[index]),
    rng,
  );

  // A zero above the level's maximum is the first clue anybody would take off, since it is
  // the one the level says should not be there.
  const excess = new Set(zeroClues(draft).slice(difficulty.zeroClues.most));
  const order = [
    ...clues.filter((index) => excess.has(index)),
    ...clues.filter((index) => !excess.has(index)),
  ];

  for (const index of order) {
    const isZero = flowersAround(draft, index) === 0;
    if (isZero && !excess.has(index) && zeroClues(draft).length <= difficulty.zeroClues.least) {
      continue;
    }
    if (!excess.has(index) && rng() < difficulty.spareClueChance) continue;

    draft.clue[index] = false;
    if (!stillSolvable(draft, difficulty, seed)) draft.clue[index] = true;
  }

  addZerosToMinimum(draft, difficulty);
}

/** A 0 goes on a square that holds no flower and has none around it, so it reads 0 and adds. */
function addZerosToMinimum(draft: Draft, difficulty: Difficulty): void {
  while (zeroClues(draft).length < difficulty.zeroClues.least) {
    const spot = draft.flower.findIndex(
      (holds, index) => !holds && !draft.clue[index] && flowersAround(draft, index) === 0,
    );
    if (spot === -1) return;
    makeClue(draft, spot);
  }
}

/** 5. Rate and accept. Every one of these is a promise the difficulty table makes (PLAY-2). */
function accepts(puzzle: Puzzle, difficulty: Difficulty): boolean {
  const rating = rate(puzzle);

  if (!rating.solved) return false;
  if (rating.tier !== difficulty.technique) return false;
  if (rating.openings < difficulty.openings) return false;
  if (rating.longestChain < difficulty.deepestWhatIf) return false;

  const zeros = puzzle.cells.filter((cell) => cell.kind === 'clue' && cell.value === 0).length;
  if (zeros < difficulty.zeroClues.least || zeros > difficulty.zeroClues.most) return false;

  for (const [technique, least] of Object.entries(difficulty.forces)) {
    if (rating.counts[technique as Technique] < least) return false;
  }

  // The solver settling every square is what makes the solution unique; that it settles them
  // the way they were planted is what makes the mistake check true. Neither is optional, and
  // a board that failed either would be one a player could not reason out (PLAY-1).
  return agreesWithSolution(puzzle, settle(puzzle).marks);
}

/** What a deal came to: the board, and how many candidates the seed took to reach it. */
export interface Deal {
  readonly puzzle: Puzzle | null;
  /** Candidates drawn, accepted or not. The record quotes this per level. */
  readonly candidates: number;
}

/**
 * Deals a board, or reports none when the seed yields none at that level inside `ATTEMPTS`
 * candidates. Every candidate draws on from the same `Rng`, so the whole sequence is the
 * seed's and a rejected seed is rejected on every machine.
 */
export function deal(level: LevelId, seed: number): Deal {
  const difficulty = DIFFICULTIES[level];
  const rng = mulberry32(seed);

  for (let candidates = 1; candidates <= ATTEMPTS; candidates += 1) {
    const draft = emptyDraft(difficulty.size);

    plant(draft, difficulty, rng);
    seedClues(draft, difficulty, rng);
    addCluesUntilSolvable(draft, difficulty, seed, rng);
    minimise(draft, difficulty, seed, rng);

    const puzzle = toPuzzle(draft, level, seed);
    if (accepts(puzzle, difficulty)) return { puzzle, candidates };
  }

  return { puzzle: null, candidates: ATTEMPTS };
}

/**
 * The board a code names, or null when that seed yields none at that level. A seed that
 * yields no board yields none rather than the closest thing: a code promises its level, so
 * the caller mints another seed (`useGame.newGrid`) instead of dealing something easier.
 */
export function generate(level: LevelId, seed: number): Puzzle | null {
  return deal(level, seed).puzzle;
}

/** A seed to try, drawn from wherever the caller's randomness comes from. */
export function newSeed(rng: Rng): number {
  return below(0xffffffff, rng);
}
