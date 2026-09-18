/**
 * A hint, in the two stages it is shown in (UX-15): the nudge, which rings the clues the
 * deduction reasons from and says what kind of thing to look for; and the answer, which
 * ghosts the marks it wants onto the squares and says why in one sentence.
 *
 * Every number in every sentence is read off the deduction or the board, never typed, so a
 * hint cannot say something the board does not show.
 */
import { deductionClues, deductionPivot, type Deduction, type Settle } from './solver.ts';
import type { Hint, Mark, Puzzle } from './types.ts';

/** What the screen draws for a hint: the panel's line, and what to highlight where. */
export interface HintView {
  readonly stage: 1 | 2;
  readonly text: string;
  /** Clues that take the accent ring. Empty for a what-if, which rings its square instead. */
  readonly clues: readonly number[];
  readonly pivot: number | null;
  /** The marks the answer ghosts onto the board. Empty until the second stage. */
  readonly targets: readonly Settle[];
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

/** Zero to nine in words, and the numeral from 10, which is the house rule for prose. */
function count(value: number): string {
  return WORDS[value] ?? String(value);
}

function plural(value: number, one: string, many: string): string {
  return value === 1 ? one : many;
}

/** The number a clue tile shows. */
function clueValue(puzzle: Puzzle, index: number): number {
  const cell = puzzle.cells[index];
  return cell?.kind === 'clue' ? cell.value : 0;
}

/** The nudge: what kind of thing to look for, without giving the answer away. */
function nudge(puzzle: Puzzle, deduction: Deduction): string {
  switch (deduction.technique) {
    case 'basic':
      return `Look at the highlighted ${clueValue(puzzle, deduction.clue)}: it can be settled on its own. Can you see how?`;
    case 'subset':
      return 'Compare the two highlighted clues: one of them sees everything the other sees, and more.';
    case 'overlap':
      return 'Compare the two highlighted clues: they share some squares, and each sees some the other cannot.';
    case 'what-if':
      return `Suppose a ${deduction.supposed === 'flower' ? 'flower' : 'cross'} on the highlighted square, and follow the clues on from there.`;
  }
}

/** The answer: why, in one sentence, with the board's own numbers in it. */
function answer(puzzle: Puzzle, deduction: Deduction): string {
  switch (deduction.technique) {
    case 'basic': {
      const left = deduction.unknowns.length;
      if (deduction.remaining === 0) {
        const has =
          deduction.value === 0
            ? 'This 0 has no flowers around it at all'
            : `This ${deduction.value} already has its ${count(deduction.value)} ${plural(deduction.value, 'flower', 'flowers')}`;
        return `${has}, so the ${count(left)} blank ${plural(left, 'square', 'squares')} around it ${plural(left, 'is', 'are')} empty.`;
      }
      return `This ${deduction.value} has ${count(left)} blank ${plural(left, 'square', 'squares')} left and ${count(deduction.remaining)} more to find, so ${plural(left, 'it is a flower', 'every one of them is a flower')}.`;
    }

    case 'subset': {
      const bigger = clueValue(puzzle, deduction.bigger);
      const smaller = clueValue(puzzle, deduction.smaller);
      const own = deduction.own.length;
      const difference = deduction.biggerRemaining - deduction.smallerRemaining;

      if (difference === 0) {
        return `The ${bigger} and the ${smaller} both still need ${count(deduction.biggerRemaining)}, and everything the ${smaller} sees the ${bigger} sees too, so the ${count(own)} ${plural(own, 'square', 'squares')} only the ${bigger} can see ${plural(own, 'is', 'are')} empty.`;
      }
      return `The ${bigger} needs ${count(difference)} more than the ${smaller} does, and it has exactly ${count(own)} ${plural(own, 'square', 'squares')} the ${smaller} cannot see, so ${plural(own, 'that one is a flower', 'all of them are flowers')}.`;
    }

    case 'overlap': {
      const clue = clueValue(puzzle, deduction.clue);
      const other = clueValue(puzzle, deduction.other);
      const own = deduction.own.length;
      const shared = deduction.shared.length;

      if (deduction.settles[0]?.mark === 'flower') {
        return `The ${other} caps the ${count(shared)} shared ${plural(shared, 'square', 'squares')} at ${count(deduction.most)}, so the ${clue} must find its other ${count(own)} in the ${plural(own, 'square', 'squares')} only it can see.`;
      }
      return `The ${other} forces at least ${count(deduction.least)} into the ${count(shared)} shared ${plural(shared, 'square', 'squares')} — all the ${clue} still needs — so the ${count(own)} ${plural(own, 'square', 'squares')} only it can see ${plural(own, 'is', 'are')} empty.`;
    }

    case 'what-if': {
      const broke = clueValue(puzzle, deduction.broke);
      const supposed = deduction.supposed === 'flower' ? 'flower' : 'cross';
      const settled = deduction.settles[0]?.mark === 'flower' ? 'holds a flower' : 'is empty';
      const broken =
        deduction.brokeBy === 'too-many'
          ? `the ${broke} ends up with more flowers than it asks for`
          : `the ${broke} runs out of squares to put its flowers in`;
      const steps =
        deduction.firings === 0
          ? 'at once'
          : `${count(deduction.firings)} ${plural(deduction.firings, 'step', 'steps')} on`;

      return `Suppose a ${supposed} here and ${broken} ${steps}, so this square ${settled}.`;
    }
  }
}

/** What to draw for a hint as it stands. */
export function hintView(puzzle: Puzzle, hint: Hint): HintView {
  const { deduction, stage } = hint;

  return {
    stage,
    text: stage === 1 ? nudge(puzzle, deduction) : answer(puzzle, deduction),
    clues: deductionPivot(deduction) === null ? deductionClues(deduction) : [],
    pivot: deductionPivot(deduction),
    targets: stage === 2 ? deduction.settles : [],
  };
}

/**
 * Whether every square a hint pointed at carries the mark it wanted, which is when the hint
 * comes off the screen on its own.
 */
export function hintSettled(hint: Hint, marks: readonly Mark[]): boolean {
  return hint.deduction.settles.every(({ index, mark }) => marks[index] === mark);
}
