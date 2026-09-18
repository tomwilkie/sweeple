import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, LEVELS } from './difficulties.ts';
import { ATTEMPTS, deal, generate, newSeed } from './generator.ts';
import { neighbours } from './grid.ts';
import { mulberry32 } from './rng.ts';
import { agreesWithSolution, isSolved, rate, settle } from './solver.ts';
import { assertCluesCount } from './testBoards.ts';
import { flowerCount, type LevelId, type Puzzle, type Technique } from './types.ts';

/** A run of seeds wide enough that an invariant holding is not an accident. */
const SEEDS = Array.from({ length: 12 }, (_, index) => 4000 + index * 37);

/** Every board a level deals over that run, dealt once and shared by the tests that read it. */
const dealt = new Map<LevelId, Puzzle[]>(
  LEVELS.map((level) => [
    level,
    SEEDS.map((seed) => generate(level, seed)).filter(
      (puzzle): puzzle is Puzzle => puzzle !== null,
    ),
  ]),
);

function boards(level: LevelId): Puzzle[] {
  return dealt.get(level)!;
}

function zeroClues(puzzle: Puzzle): number {
  return puzzle.cells.filter((cell) => cell.kind === 'clue' && cell.value === 0).length;
}

describe.each(LEVELS)('a %s board', (level) => {
  const difficulty = DIFFICULTIES[level];

  it('is dealt for every seed in the run', () => {
    expect(boards(level)).toHaveLength(SEEDS.length);
  });

  it('is the size the level asks for', () => {
    for (const puzzle of boards(level)) {
      expect(puzzle.size).toBe(difficulty.size);
      expect(puzzle.cells).toHaveLength(difficulty.size * difficulty.size);
    }
  });

  it('has every clue counting the flowers around it', () => {
    for (const puzzle of boards(level)) expect(() => assertCluesCount(puzzle)).not.toThrow();
  });

  it('has no clue tile holding a flower', () => {
    for (const puzzle of boards(level)) {
      puzzle.cells.forEach((cell, index) => {
        if (cell.kind === 'clue') expect(puzzle.solution[index]).toBe(false);
      });
    }
  });

  it('comes out under the techniques its level names, and nothing harder', () => {
    for (const puzzle of boards(level)) {
      const done = settle(puzzle, undefined, difficulty.technique);

      expect(done.solved).toBe(true);
      expect(isSolved(puzzle, done.marks)).toBe(true);
    }
  });

  it('is settled the way it was planted, so its solution is the only one', () => {
    for (const puzzle of boards(level)) {
      const done = settle(puzzle, undefined, difficulty.technique);

      expect(agreesWithSolution(puzzle, done.marks)).toBe(true);
      // Settled and in agreement everywhere means the marks are the solution: no other
      // filling of the board satisfies the clues, or some square would be undecidable.
      puzzle.cells.forEach((cell, index) => {
        if (cell.kind === 'square') {
          expect(done.marks[index] === 'flower').toBe(puzzle.solution[index]);
        }
      });
    }
  });

  it('is rated at the level it was asked for', () => {
    for (const puzzle of boards(level)) expect(rate(puzzle).tier).toBe(difficulty.technique);
  });

  it('carries the number of zero clues the level allows', () => {
    for (const puzzle of boards(level)) {
      expect(zeroClues(puzzle)).toBeGreaterThanOrEqual(difficulty.zeroClues.least);
      expect(zeroClues(puzzle)).toBeLessThanOrEqual(difficulty.zeroClues.most);
    }
  });

  it('opens on at least the basic moves the level floors it at', () => {
    for (const puzzle of boards(level)) {
      expect(rate(puzzle).openings).toBeGreaterThanOrEqual(difficulty.openings);
    }
  });

  it('forces as many of each technique as the level asks for', () => {
    for (const puzzle of boards(level)) {
      const rating = rate(puzzle);

      for (const [technique, least] of Object.entries(difficulty.forces)) {
        expect(rating.counts[technique as Technique]).toBeGreaterThanOrEqual(least);
      }
      expect(rating.longestChain).toBeGreaterThanOrEqual(difficulty.deepestWhatIf);
    }
  });

  it('has flowers to find', () => {
    for (const puzzle of boards(level)) expect(flowerCount(puzzle)).toBeGreaterThan(0);
  });

  // An Expert deal takes a fifth of a second and sometimes a whole one, so this compares a
  // fresh deal against the board already dealt at the top of the file rather than dealing
  // each seed twice over.
  it('rebuilds the same board from the same seed', { timeout: 30_000 }, () => {
    SEEDS.slice(0, 4).forEach((seed, index) => {
      expect(generate(level, seed)).toEqual(boards(level)[index]);
    });
  });
});

describe('the levels get harder in the sense the table claims', () => {
  it('deals a Medium board that forces a subset and no overlap', () => {
    for (const puzzle of boards('medium')) {
      const rating = rate(puzzle);

      expect(rating.counts.subset).toBeGreaterThanOrEqual(2);
      expect(rating.counts.overlap).toBe(0);
      expect(rating.counts['what-if']).toBe(0);
    }
  });

  it('deals a Hard board that forces an overlap and no what-if', () => {
    for (const puzzle of boards('hard')) {
      const rating = rate(puzzle);

      expect(rating.counts.overlap).toBeGreaterThanOrEqual(2);
      expect(rating.counts.subset).toBeGreaterThanOrEqual(1);
      expect(rating.counts['what-if']).toBe(0);
    }
  });

  it('deals an Expert board that forces a what-if with a chain of two', () => {
    for (const puzzle of boards('expert')) {
      const rating = rate(puzzle);

      expect(rating.counts['what-if']).toBeGreaterThanOrEqual(2);
      expect(rating.longestChain).toBeGreaterThanOrEqual(2);
    }
  });

  it('deals an Easy board that needs nothing but the basic rule', () => {
    for (const puzzle of boards('easy')) {
      const rating = rate(puzzle);

      expect(rating.counts.subset).toBe(0);
      expect(rating.counts.overlap).toBe(0);
      expect(rating.counts['what-if']).toBe(0);
    }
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
  it('carries none, and still opens on the basic moves the level floors it at', () => {
    for (const puzzle of boards('expert')) {
      expect(zeroClues(puzzle)).toBe(0);
      expect(rate(puzzle).openings).toBeGreaterThanOrEqual(DIFFICULTIES.expert.openings);
    }
  });

  it('opens on a ringed corner on the boards where minimising left one standing', () => {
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
    for (const puzzle of ringed) expect(rate(puzzle).openings).toBeGreaterThan(0);
  });
});

describe('a seed that yields no board', () => {
  it('yields none rather than the closest thing', () => {
    // A level whose rules no board meets: every candidate is rejected, and the answer is
    // null so that the caller mints another seed rather than dealing something easier.
    const impossible = { ...DIFFICULTIES.easy, openings: 999 };
    const restore = Object.getOwnPropertyDescriptor(DIFFICULTIES, 'easy');

    Object.defineProperty(DIFFICULTIES, 'easy', { value: impossible, configurable: true });
    try {
      const { puzzle, candidates } = deal('easy', 1);

      expect(puzzle).toBeNull();
      expect(candidates).toBe(ATTEMPTS);
    } finally {
      Object.defineProperty(DIFFICULTIES, 'easy', restore!);
    }
  });

  it('is rejected the same way on every machine', () => {
    const impossible = { ...DIFFICULTIES.easy, openings: 999 };
    const restore = Object.getOwnPropertyDescriptor(DIFFICULTIES, 'easy');

    Object.defineProperty(DIFFICULTIES, 'easy', { value: impossible, configurable: true });
    try {
      expect(generate('easy', 5)).toBeNull();
      expect(generate('easy', 5)).toBeNull();
    } finally {
      Object.defineProperty(DIFFICULTIES, 'easy', restore!);
    }
  });
});

describe('newSeed', () => {
  it('stays inside the 32 bits a board code carries', () => {
    const rng = mulberry32(3);

    for (let draw = 0; draw < 200; draw += 1) {
      const seed = newSeed(rng);

      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThanOrEqual(0xffffffff);
    }
  });
});
