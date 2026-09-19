/**
 * The solver: the game's proof that a board is fair, its hint system and its difficulty
 * rating, all out of one piece of code (ARCH-7). A board is dealt only when this can settle
 * every square of it, a hint is the next deduction this finds, and the level is the hardest
 * technique this needed — which is what keeps the three from disagreeing.
 *
 * It is a port of the original's, whose author published the design in the game's own
 * _How difficulty works_, and the techniques and their order are kept exactly.
 *
 * Two rules about the port. **It is deterministic**: nothing here draws a random number, and
 * the cells and clues are scanned in index order, so the same board rates the same on every
 * machine and a hint is the same hint on both players' screens. And **a what-if only ever
 * fires the basic rule**, never the two-clue rules, so a chain a hint asks a player to follow
 * is four steps of counting at most and needs no pencil marks.
 */
import { neighbours, withinReach } from './grid.ts';
import { TECHNIQUES, type Mark, type Puzzle, type Technique } from './types.ts';

/**
 * How many times a what-if may fire the basic rule before it gives up on a refutation. The
 * original's cap, kept for the original's reason: a chain longer than this is one a player
 * cannot hold in their head without pencil marks, and there are no pencil marks here.
 *
 * `deduce` and `settle` take it as an argument defaulting to this, because the fifth tier the
 * original deals is this cap raised and one more pass (see _Not built_ in
 * docs/design/gameplay.md), and because a test can then show a board coming out one step past
 * the cap and not at it.
 */
export const MAX_WHAT_IF_FIRINGS = 4;

/**
 * How a hypothesis broke a clue: it left the clue with more flowers than its number, or with
 * fewer squares left than the flowers it still needs. A hint says which (UX-15).
 */
export type Break = 'too-many' | 'too-few';

/** A settled mark. A deduction never settles a square back to unknown. */
export type Settled = Exclude<Mark, 'unknown'>;

/** One square a deduction settles, and what it settles it to. */
export interface Settle {
  readonly index: number;
  readonly mark: Settled;
}

/**
 * One deduction, carrying the numbers a hint needs to say why (UX-15). It is a union on the
 * technique rather than a bag of optional fields, so `hint.ts` writes one sentence per
 * technique and the compiler holds it to having the numbers that sentence quotes.
 */
export type Deduction =
  | {
      readonly technique: 'basic';
      /** The clue the whole deduction reads from. */
      readonly clue: number;
      readonly value: number;
      /** Flowers this clue still needs. */
      readonly remaining: number;
      /** Squares around it not yet settled. */
      readonly unknowns: readonly number[];
      readonly settles: readonly Settle[];
    }
  | {
      readonly technique: 'subset';
      /** The clue that sees everything the other sees, and more. */
      readonly bigger: number;
      readonly smaller: number;
      readonly biggerRemaining: number;
      readonly smallerRemaining: number;
      /** The squares only the bigger clue sees, which are what it settles. */
      readonly own: readonly number[];
      readonly settles: readonly Settle[];
    }
  | {
      readonly technique: 'overlap';
      /** The clue whose own squares this settles. */
      readonly clue: number;
      readonly other: number;
      readonly remaining: number;
      readonly shared: readonly number[];
      /** The fewest and the most flowers the shared patch can hold. */
      readonly least: number;
      readonly most: number;
      readonly own: readonly number[];
      readonly settles: readonly Settle[];
    }
  | {
      readonly technique: 'what-if';
      /** The square supposed, which is also the square this settles. */
      readonly pivot: number;
      /** What the pivot was supposed to be, and was refuted as. */
      readonly supposed: Settled;
      /** The clue the hypothesis broke, and how it broke it. */
      readonly broke: number;
      readonly brokeBy: Break;
      /** How many times the basic rule fired before the break. */
      readonly firings: number;
      readonly settles: readonly Settle[];
    };

/** What a board looks like before anybody has marked anything. */
export function emptyMarks(puzzle: Puzzle): Mark[] {
  return puzzle.cells.map(() => 'unknown');
}

/** A copy of the marks with a deduction's squares settled. */
export function apply(marks: readonly Mark[], deduction: Deduction): Mark[] {
  const next = [...marks];
  for (const { index, mark } of deduction.settles) next[index] = mark;
  return next;
}

/** Whether every square of the board is settled. Clue tiles take no mark and do not count. */
export function isSolved(puzzle: Puzzle, marks: readonly Mark[]): boolean {
  return puzzle.cells.every((cell, index) => cell.kind === 'clue' || marks[index] !== 'unknown');
}

/**
 * Whether every settled square agrees with the planted solution. A dealt board must satisfy
 * this, and that it does is what makes the solution unique and the mistake check true.
 */
export function agreesWithSolution(puzzle: Puzzle, marks: readonly Mark[]): boolean {
  return puzzle.cells.every((cell, index) => {
    if (cell.kind === 'clue') return true;
    if (marks[index] === 'unknown') return true;
    return (marks[index] === 'flower') === puzzle.solution[index];
  });
}

/** The clues a deduction reasons from, which are what a hint's first stage rings (UX-15). */
export function deductionClues(deduction: Deduction): readonly number[] {
  switch (deduction.technique) {
    case 'basic':
      return [deduction.clue];
    case 'subset':
      return [deduction.bigger, deduction.smaller];
    case 'overlap':
      return [deduction.clue, deduction.other];
    case 'what-if':
      return [deduction.broke];
  }
}

/** The square a what-if supposes, which takes the ring in its place. Null for the rest. */
export function deductionPivot(deduction: Deduction): number | null {
  return deduction.technique === 'what-if' ? deduction.pivot : null;
}

// --- What a board looks like to the solver -----------------------------------------------

/** The clues of a board and the squares each one sees, worked out once per board. */
interface Reading {
  readonly clues: readonly number[];
  /** The square cells around each clue, by clue index. A clue never sees another clue. */
  readonly around: ReadonlyMap<number, readonly number[]>;
}

const readings = new WeakMap<Puzzle, Reading>();

function reading(puzzle: Puzzle): Reading {
  const known = readings.get(puzzle);
  if (known) return known;

  const all = neighbours(puzzle.size);
  const clues: number[] = [];
  const around = new Map<number, readonly number[]>();

  for (let index = 0; index < puzzle.cells.length; index += 1) {
    if (puzzle.cells[index]!.kind !== 'clue') continue;
    clues.push(index);
    around.set(
      index,
      all[index]!.filter((cell) => puzzle.cells[cell]!.kind === 'square'),
    );
  }

  const built = { clues, around };
  readings.set(puzzle, built);
  return built;
}

/** How a clue stands against the marks as they are: what it still needs, and where. */
interface ClueState {
  readonly index: number;
  readonly value: number;
  readonly remaining: number;
  readonly unknowns: readonly number[];
}

function clueStates(puzzle: Puzzle, marks: readonly Mark[]): ClueState[] {
  const { clues, around } = reading(puzzle);

  return clues.map((index) => {
    const cell = puzzle.cells[index]!;
    const value = cell.kind === 'clue' ? cell.value : 0;
    const squares = around.get(index)!;

    let flowers = 0;
    const unknowns: number[] = [];
    for (const square of squares) {
      if (marks[square] === 'flower') flowers += 1;
      else if (marks[square] === 'unknown') unknowns.push(square);
    }

    return { index, value, remaining: value - flowers, unknowns };
  });
}

function settleAll(squares: readonly number[], mark: Settled): Settle[] {
  return squares.map((index) => ({ index, mark }));
}

// --- The techniques, in the order tried ---------------------------------------------------

/**
 * A clue with nothing remaining crosses all its unknowns; a clue with exactly as many
 * unknowns as it has remaining flowers them all.
 */
function basic(states: readonly ClueState[]): Deduction | null {
  for (const state of states) {
    if (state.unknowns.length === 0) continue;

    if (state.remaining === 0) {
      return { technique: 'basic', ...shared(state), settles: settleAll(state.unknowns, 'cross') };
    }

    if (state.remaining === state.unknowns.length) {
      return { technique: 'basic', ...shared(state), settles: settleAll(state.unknowns, 'flower') };
    }
  }

  return null;
}

function shared(state: ClueState) {
  return {
    clue: state.index,
    value: state.value,
    remaining: state.remaining,
    unknowns: state.unknowns,
  } as const;
}

/**
 * Two clues where every unknown the smaller sees the bigger sees too. The bigger clue's
 * private squares are all flowers when the difference in remaining counts is their number,
 * and all crosses when the difference is zero.
 */
function subset(states: readonly ClueState[], size: number): Deduction | null {
  for (const bigger of states) {
    if (bigger.unknowns.length === 0) continue;
    const seen = new Set(bigger.unknowns);

    for (const smaller of states) {
      if (smaller.index === bigger.index) continue;
      if (smaller.unknowns.length === 0) continue;
      if (!withinReach(bigger.index, smaller.index, size)) continue;
      if (!smaller.unknowns.every((square) => seen.has(square))) continue;

      const own = bigger.unknowns.filter((square) => !smaller.unknowns.includes(square));
      if (own.length === 0) continue;

      const difference = bigger.remaining - smaller.remaining;
      const mark: Settled | null =
        difference === own.length ? 'flower' : difference === 0 ? 'cross' : null;
      if (mark === null) continue;

      return {
        technique: 'subset',
        bigger: bigger.index,
        smaller: smaller.index,
        biggerRemaining: bigger.remaining,
        smallerRemaining: smaller.remaining,
        own,
        settles: settleAll(own, mark),
      };
    }
  }

  return null;
}

/**
 * Two clues that share some unknowns and each see some of their own. The shared patch holds
 * at least `max(0, A − |A's own|, B − |B's own|)` flowers and at most `min(|shared|, A, B)`;
 * if A's remaining count less the most the patch can hold is the size of A's own squares,
 * those are all flowers, and if A's remaining count less the fewest is zero, they are all
 * crosses.
 */
function overlap(states: readonly ClueState[], size: number): Deduction | null {
  for (const clue of states) {
    if (clue.unknowns.length === 0) continue;

    for (const other of states) {
      if (other.index === clue.index) continue;
      if (other.unknowns.length === 0) continue;
      if (!withinReach(clue.index, other.index, size)) continue;

      const seen = new Set(other.unknowns);
      const patch = clue.unknowns.filter((square) => seen.has(square));
      if (patch.length === 0) continue;

      const own = clue.unknowns.filter((square) => !seen.has(square));
      if (own.length === 0) continue;
      const theirs = other.unknowns.filter((square) => !clue.unknowns.includes(square));

      const least = Math.max(0, clue.remaining - own.length, other.remaining - theirs.length);
      const most = Math.min(patch.length, clue.remaining, other.remaining);

      const mark: Settled | null =
        clue.remaining - most === own.length
          ? 'flower'
          : clue.remaining - least === 0
            ? 'cross'
            : null;
      if (mark === null) continue;

      return {
        technique: 'overlap',
        clue: clue.index,
        other: other.index,
        remaining: clue.remaining,
        shared: patch,
        least,
        most,
        own,
        settles: settleAll(own, mark),
      };
    }
  }

  return null;
}

/** A clue a set of marks has already broken: too many flowers, or no way to reach its number. */
function contradiction(
  puzzle: Puzzle,
  marks: readonly Mark[],
): { clue: number; how: Break } | null {
  for (const state of clueStates(puzzle, marks)) {
    // More flowers around it than its number allows.
    if (state.remaining < 0) return { clue: state.index, how: 'too-many' };
    // Fewer squares left than the flowers it still needs.
    if (state.remaining > state.unknowns.length) return { clue: state.index, how: 'too-few' };
  }

  return null;
}

/**
 * Supposes a mark on a square and fires the basic rule from there, at most
 * `MAX_WHAT_IF_FIRINGS` times, looking for a clue the hypothesis breaks.
 */
function refute(
  puzzle: Puzzle,
  marks: readonly Mark[],
  square: number,
  supposed: Settled,
  cap: number,
): { broke: number; brokeBy: Break; firings: number } | null {
  let trial = [...marks];
  trial[square] = supposed;

  const atOnce = contradiction(puzzle, trial);
  if (atOnce !== null) return { broke: atOnce.clue, brokeBy: atOnce.how, firings: 0 };

  for (let firings = 1; firings <= cap; firings += 1) {
    const step = basic(clueStates(puzzle, trial));
    if (step === null) return null;

    trial = apply(trial, step);

    const broke = contradiction(puzzle, trial);
    if (broke !== null) return { broke: broke.clue, brokeBy: broke.how, firings };
  }

  return null;
}

/**
 * Supposes a flower, then a cross, on each square that touches a clue. A hypothesis that
 * breaks a clue within the cap is refuted, and the square must be the other thing.
 */
function whatIf(puzzle: Puzzle, marks: readonly Mark[], cap: number): Deduction | null {
  const all = neighbours(puzzle.size);

  for (let square = 0; square < puzzle.cells.length; square += 1) {
    if (puzzle.cells[square]!.kind !== 'square') continue;
    if (marks[square] !== 'unknown') continue;
    if (!all[square]!.some((cell) => puzzle.cells[cell]!.kind === 'clue')) continue;

    for (const supposed of ['flower', 'cross'] as const) {
      const refuted = refute(puzzle, marks, square, supposed, cap);
      if (refuted === null) continue;

      const mark: Settled = supposed === 'flower' ? 'cross' : 'flower';
      return {
        technique: 'what-if',
        pivot: square,
        supposed,
        broke: refuted.broke,
        brokeBy: refuted.brokeBy,
        firings: refuted.firings,
        settles: [{ index: square, mark }],
      };
    }
  }

  return null;
}

// --- What the rest of the game asks for ---------------------------------------------------

/** Whether one technique is no harder than another. */
function noHarderThan(technique: Technique, limit: Technique): boolean {
  return TECHNIQUES.indexOf(technique) <= TECHNIQUES.indexOf(limit);
}

/**
 * The single next deduction from the board as it stands, simplest technique first, using
 * nothing harder than `upTo`. Null when nothing at that level applies.
 */
export function deduce(
  puzzle: Puzzle,
  marks: readonly Mark[],
  upTo: Technique,
  whatIfCap: number = MAX_WHAT_IF_FIRINGS,
): Deduction | null {
  const states = clueStates(puzzle, marks);

  const found = basic(states);
  if (found) return found;
  if (!noHarderThan('subset', upTo)) return null;

  const bySubset = subset(states, puzzle.size);
  if (bySubset) return bySubset;
  if (!noHarderThan('overlap', upTo)) return null;

  const byOverlap = overlap(states, puzzle.size);
  if (byOverlap) return byOverlap;
  if (!noHarderThan('what-if', upTo)) return null;

  return whatIf(puzzle, marks, whatIfCap);
}

/** Runs the rules to a fixed point at a given level, and says whether the board came out. */
export function settle(
  puzzle: Puzzle,
  marks: readonly Mark[] = emptyMarks(puzzle),
  upTo: Technique = 'what-if',
  whatIfCap: number = MAX_WHAT_IF_FIRINGS,
): { marks: Mark[]; solved: boolean } {
  let current = [...marks];

  for (;;) {
    const next = deduce(puzzle, current, upTo, whatIfCap);
    if (next === null) break;
    current = apply(current, next);
  }

  return { marks: current, solved: isSolved(puzzle, current) };
}

/** What a replay of a board came to: the tier it sits in, and the shape of the reasoning. */
export interface Rating {
  readonly solved: boolean;
  /** The hardest technique the replay needed, or null on a board that needed nothing. */
  readonly tier: Technique | null;
  readonly counts: Readonly<Record<Technique, number>>;
  /** The most basic firings any one what-if took. */
  readonly longestChain: number;
  /** Every what-if's firings added up. */
  readonly totalChain: number;
  /** How many basic moves were visible on the empty board. */
  readonly openings: number;
  /** How many basic moves were available at each step, averaged: how forgiving a board is. */
  readonly averageWidth: number;
  /** How many deductions the replay took. */
  readonly steps: number;
}

/** How many clues offer a basic deduction right now, which is the board's width at this step. */
function basicWidth(puzzle: Puzzle, marks: readonly Mark[]): number {
  return clueStates(puzzle, marks).filter(
    (state) =>
      state.unknowns.length > 0 &&
      (state.remaining === 0 || state.remaining === state.unknowns.length),
  ).length;
}

/**
 * Replays a board from empty, always taking the simplest deduction available — the way a
 * careful player would — and reports what it was forced to use. This is what the generator
 * accepts a board on (ARCH-7).
 */
export function rate(puzzle: Puzzle): Rating {
  const counts: Record<Technique, number> = { basic: 0, subset: 0, overlap: 0, 'what-if': 0 };
  let marks = emptyMarks(puzzle);
  const openings = basicWidth(puzzle, marks);

  let longestChain = 0;
  let totalChain = 0;
  let widthSum = 0;
  let steps = 0;

  for (;;) {
    const next = deduce(puzzle, marks, 'what-if');
    if (next === null) break;

    widthSum += basicWidth(puzzle, marks);
    steps += 1;
    counts[next.technique] += 1;

    if (next.technique === 'what-if') {
      longestChain = Math.max(longestChain, next.firings);
      totalChain += next.firings;
    }

    marks = apply(marks, next);
  }

  const tier = [...TECHNIQUES].reverse().find((technique) => counts[technique] > 0) ?? null;

  return {
    solved: isSolved(puzzle, marks),
    tier,
    counts,
    longestChain,
    totalChain,
    openings,
    averageWidth: steps === 0 ? 0 : widthSum / steps,
    steps,
  };
}
