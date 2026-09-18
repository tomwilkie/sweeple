/**
 * The table under _Difficulty_ in docs/design/gameplay.md, as data. Every figure here is a
 * lever the generator pulls, and every one of them is the original's, kept because it is the
 * result of its author's tuning against real play rather than a guess made here.
 *
 * Difficulty is the hardest kind of reasoning a board forces, not the size of the grid. The
 * grid is 6×6 for Easy and 8×8 for the rest, and the phone is what decides that: at 8×8 a
 * tile is about 38px wide on a 390px screen with the gutters _Layout_ in
 * docs/design/interface.md asks for, and that is the floor for a double-tap target.
 */
import type { Difficulty, LevelId } from './types.ts';

/** How often a cell of the planted solution holds a flower, before clues cover some of them. */
export const FLOWER_CHANCE = 0.45;

export const DIFFICULTIES: Readonly<Record<LevelId, Difficulty>> = {
  easy: {
    id: 'easy',
    name: 'Easy',
    size: 6,
    technique: 'basic',
    zeroClues: { least: 1, most: 2 },
    // Easy keeps about two thirds of the clues it could have removed, which is what makes an
    // Easy board wide and forgiving. The other levels are stripped to the bone.
    spareClueChance: 0.65,
    openings: 3,
    forces: {},
    deepestWhatIf: 0,
    clueSeed: 0.22,
  },
  medium: {
    id: 'medium',
    name: 'Medium',
    size: 8,
    technique: 'subset',
    zeroClues: { least: 1, most: 2 },
    spareClueChance: 0,
    openings: 2,
    forces: { subset: 2 },
    deepestWhatIf: 0,
    clueSeed: 0.18,
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    size: 8,
    technique: 'overlap',
    zeroClues: { least: 1, most: 1 },
    spareClueChance: 0,
    openings: 2,
    forces: { overlap: 2, subset: 1 },
    deepestWhatIf: 0,
    clueSeed: 0.18,
  },
  expert: {
    id: 'expert',
    name: 'Expert',
    size: 8,
    technique: 'what-if',
    // Expert carries no 0 at all, and gets its openings another way: the generator rings two
    // corners with flowers and clues the corners, which are instant basic moves.
    zeroClues: { least: 0, most: 0 },
    spareClueChance: 0,
    openings: 2,
    forces: { 'what-if': 2 },
    // A one-step what-if plays like an overlap, so an Expert board must force at least one
    // that needs a chain of two.
    deepestWhatIf: 2,
    clueSeed: 0.18,
  },
};

/** The levels in the order the New game menu lists them. */
export const LEVELS: readonly LevelId[] = ['easy', 'medium', 'hard', 'expert'];

/** Whether a string names a level, which is the first half of reading a board code. */
export function isLevelId(text: string): text is LevelId {
  return Object.hasOwn(DIFFICULTIES, text);
}
