import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DIFFICULTIES, LEVELS } from './difficulties.ts';
import { deal, generate, newSeed } from './generator.ts';
import { neighbours } from './grid.ts';
import { mulberry32 } from './rng.ts';
import { agreesWithSolution, isSolved, rate, settle } from './solver.ts';
import { assertCluesCount } from './testBoards.ts';
import { flowerCount, type LevelId, type Puzzle, type Technique } from './types.ts';

/**
 * A run of seeds wide enough that an invariant holding is not an accident. The invariants are
 * properties of every board a level deals, so each is checked across the whole run: a check
 * names the seeds whose boards fail it, and the expected answer is that there are none.
 */
const SEEDS = [4000, 4037, 4074, 4111, 4148, 4185, 4222, 4259, 4296, 4333, 4370, 4407];

/** Every board a level deals over that run, dealt once and shared by the tests that read it. */
const dealt = new Map<LevelId, { seed: number; puzzle: Puzzle | null }[]>(
  LEVELS.map((level) => [level, SEEDS.map((seed) => ({ seed, puzzle: generate(level, seed) }))]),
);

function boards(level: LevelId): Puzzle[] {
  return dealt
    .get(level)!
    .map(({ puzzle }) => puzzle)
    .filter((puzzle): puzzle is Puzzle => puzzle !== null);
}

/** The seeds of a level's run whose board does not hold to a check. */
function failing(level: LevelId, holds: (puzzle: Puzzle) => boolean): number[] {
  return dealt
    .get(level)!
    .filter(({ puzzle }) => puzzle === null || !holds(puzzle))
    .map(({ seed }) => seed);
}

function zeroClues(puzzle: Puzzle): number {
  return puzzle.cells.filter((cell) => cell.kind === 'clue' && cell.value === 0).length;
}

describe.each(LEVELS)('a %s board', (level) => {
  const difficulty = DIFFICULTIES[level];

  it('is dealt for every seed in the run', () => {
    expect(failing(level, () => true)).toEqual([]);
  });

  it('is the size the level asks for', () => {
    expect(
      failing(
        level,
        (puzzle) =>
          puzzle.size === difficulty.size &&
          puzzle.cells.length === difficulty.size * difficulty.size,
      ),
    ).toEqual([]);
  });

  it('has every clue counting the flowers around it', () => {
    // `assertCluesCount` throws naming the board and the clue that lies.
    expect(() => boards(level).forEach(assertCluesCount)).not.toThrow();
  });

  it('has no clue tile holding a flower', () => {
    expect(
      failing(level, (puzzle) =>
        puzzle.cells.every((cell, index) => cell.kind !== 'clue' || !puzzle.solution[index]),
      ),
    ).toEqual([]);
  });

  it('comes out under the techniques its level names, and nothing harder', () => {
    expect(
      failing(level, (puzzle) => {
        const done = settle(puzzle, undefined, difficulty.technique);
        return done.solved && isSolved(puzzle, done.marks);
      }),
    ).toEqual([]);
  });

  it('is settled the way it was planted, so its solution is the only one', () => {
    // Settled and in agreement everywhere means the marks are the solution: no other filling
    // of the board satisfies the clues, or some square would be undecidable.
    expect(
      failing(level, (puzzle) => {
        const done = settle(puzzle, undefined, difficulty.technique);
        return (
          agreesWithSolution(puzzle, done.marks) &&
          puzzle.cells.every(
            (cell, index) =>
              cell.kind !== 'square' || (done.marks[index] === 'flower') === puzzle.solution[index],
          )
        );
      }),
    ).toEqual([]);
  });

  it('is rated at the level it was asked for', () => {
    expect(failing(level, (puzzle) => rate(puzzle).tier === difficulty.technique)).toEqual([]);
  });

  it('carries the number of zero clues the level allows', () => {
    expect(
      failing(
        level,
        (puzzle) =>
          zeroClues(puzzle) >= difficulty.zeroClues.least &&
          zeroClues(puzzle) <= difficulty.zeroClues.most,
      ),
    ).toEqual([]);
  });

  it('opens on at least the basic moves the level floors it at', () => {
    expect(failing(level, (puzzle) => rate(puzzle).openings >= difficulty.openings)).toEqual([]);
  });

  it('forces as many of each technique as the level asks for', () => {
    expect(
      failing(level, (puzzle) => {
        const rating = rate(puzzle);
        return (
          Object.entries(difficulty.forces).every(
            ([technique, least]) => rating.counts[technique as Technique] >= least,
          ) && rating.longestChain >= difficulty.deepestWhatIf
        );
      }),
    ).toEqual([]);
  });

  it('has flowers to find', () => {
    expect(failing(level, (puzzle) => flowerCount(puzzle) > 0)).toEqual([]);
  });

  // An Expert deal takes a fifth of a second and sometimes a whole one, so this compares a
  // fresh deal against the board already dealt at the top of the file rather than dealing
  // each seed twice over.
  it('rebuilds the same board from the same seed', { timeout: 30_000 }, () => {
    expect([4000, 4037, 4074, 4111].map((seed) => generate(level, seed))).toEqual(
      boards(level).slice(0, 4),
    );
  });
});

describe('the levels get harder in the sense the table claims', () => {
  it('deals a Medium board that forces a subset and no overlap', () => {
    expect(
      failing('medium', (puzzle) => {
        const { counts } = rate(puzzle);
        return counts.subset >= 2 && counts.overlap === 0 && counts['what-if'] === 0;
      }),
    ).toEqual([]);
  });

  it('deals a Hard board that forces an overlap and no what-if', () => {
    expect(
      failing('hard', (puzzle) => {
        const { counts } = rate(puzzle);
        return counts.overlap >= 2 && counts.subset >= 1 && counts['what-if'] === 0;
      }),
    ).toEqual([]);
  });

  it('deals an Expert board that forces a what-if with a chain of two', () => {
    expect(
      failing('expert', (puzzle) => {
        const rating = rate(puzzle);
        return rating.counts['what-if'] >= 2 && rating.longestChain >= 2;
      }),
    ).toEqual([]);
  });

  it('deals an Easy board that needs nothing but the basic rule', () => {
    expect(
      failing('easy', (puzzle) => {
        const { counts } = rate(puzzle);
        return counts.subset === 0 && counts.overlap === 0 && counts['what-if'] === 0;
      }),
    ).toEqual([]);
  });

  it('leaves an Easy board wider than an Expert one, which is what spare clues buy', () => {
    const width = (level: LevelId) =>
      boards(level).reduce((total, puzzle) => total + rate(puzzle).averageWidth, 0) /
      boards(level).length;

    expect(width('easy')).toBeGreaterThan(width('medium'));
    expect(width('medium')).toBeGreaterThan(width('expert'));
  });
});

describe('Expert without a zero', () => {
  it('carries none', () => {
    expect(failing('expert', (puzzle) => zeroClues(puzzle) === 0)).toEqual([]);
  });

  it('leaves a ringed corner standing on some boards, which is a way in', () => {
    // Planting rings two corners with flowers and clues them, which is an instant basic move
    // apiece. Minimising then takes a corner clue back off wherever the board still comes out
    // without it, so a finished Expert board carries nought, one or two of them — measured at
    // 10, 16 and 14 boards of 40 on 2026-09-18. The openings floor at acceptance is what
    // actually guarantees the way in; the corners are what make it likely enough to find.
    const ringed = boards('expert').filter((puzzle) =>
      [0, puzzle.size - 1, puzzle.size * (puzzle.size - 1), puzzle.cells.length - 1].some(
        (corner) =>
          puzzle.cells[corner]!.kind === 'clue' &&
          neighbours(puzzle.size)[corner]!.every((cell) => puzzle.solution[cell]),
      ),
    );

    expect(ringed.length).toBeGreaterThan(0);
  });
});

describe('a seed that yields no board', () => {
  // A level whose rules no board meets, so every candidate is rejected. No level of the real
  // table is like that, so the test puts one in its place and puts the real one back after.
  const easy = Object.getOwnPropertyDescriptor(DIFFICULTIES, 'easy')!;

  beforeEach(() => {
    Object.defineProperty(DIFFICULTIES, 'easy', {
      value: { ...DIFFICULTIES.easy, openings: 999 },
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(DIFFICULTIES, 'easy', easy);
  });

  it('yields none rather than the closest thing, after every candidate it is given', () => {
    // The answer is null so that the caller mints another seed rather than dealing something
    // easier.
    expect(deal('easy', 1)).toEqual({ puzzle: null, candidates: 150 });
  });
});

describe('newSeed', () => {
  it('stays inside the 32 bits a board code carries', () => {
    const rng = mulberry32(3);
    const seeds = Array.from({ length: 200 }, () => newSeed(rng));

    expect(
      seeds.filter((seed) => !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff),
    ).toEqual([]);
  });
});
