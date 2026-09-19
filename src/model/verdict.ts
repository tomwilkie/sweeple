/**
 * What a plant comes to, named once so that everything downstream agrees. The tile's flash
 * and the readout under the status bar both read this one classification, so the two cannot
 * drift (UX-18).
 */
import { MAX_LIVES, type GameState, type Owner, type Puzzle, type Verdict } from './types.ts';

// --- What state the board is in ------------------------------------------------------------
//
// These live beside the verdicts because a verdict is judged against them, and `verdictOf`
// cannot ask `game.ts` without the two modules importing each other.

/**
 * Whether every flower on the board has been planted. It takes the owners rather than the
 * whole state, so the match fold — which has owners and nothing else yet — can ask it.
 */
export function isCleared(puzzle: Puzzle, owners: Readonly<Record<number, Owner>>): boolean {
  return puzzle.cells.every(
    (cell, index) => cell.kind === 'clue' || !puzzle.solution[index] || owners[index],
  );
}

/** Whether a player has spent every life they had (PLAY-3). */
export function isOut(state: GameState, who: Owner): boolean {
  return state.mistakes[who] >= MAX_LIVES;
}

/** Whether the board has ended, whichever way it ended. */
export function isOver(puzzle: Puzzle, state: GameState): boolean {
  return (
    state.gaveUp || isOut(state, 'you') || isOut(state, 'them') || isCleared(puzzle, state.owners)
  );
}

/**
 * Whether the board takes marks at all. A pause hides it from both players and the relay
 * refuses claims through one (PLAY-9), and a board that has ended has ended.
 *
 * The pause this reads is `pausedBy` rather than `pausedSince`: the second is the clock's, and
 * a pause pressed during a count-in stops a clock that has not started, so a board hidden
 * behind one would still have taken marks.
 */
export function isOpen(puzzle: Puzzle, state: GameState): boolean {
  return state.pausedBy === null && !isOver(puzzle, state);
}

/**
 * What planting on a square would come to, without applying it. The match path calls this
 * before it claims anything: a square that is a flower is sent rather than drawn, and lands
 * only when an event comes back saying whose it is (see _A match on the screen_ in
 * docs/design/interface.md).
 *
 * It never returns `theirs`. That verdict is the relay's to give: only an event that says the
 * other player got there first can tell you so.
 */
export function verdictOf(puzzle: Puzzle, state: GameState, index: number): Verdict {
  const cell = puzzle.cells[index];
  if (!cell || cell.kind === 'clue') return 'refused';
  if (!isOpen(puzzle, state)) return 'refused';
  if (state.marks[index] === 'flower') return 'settled';

  return puzzle.solution[index] ? 'planted' : 'wrong';
}

/**
 * Which flash a verdict earns. Red is for a wrong flower; a square that was already settled
 * flashes amber, and so does one the other player reached first, since neither is a mistake
 * and neither costs anything (UX-18).
 */
export function flashFor(verdict: Verdict): 'wrong' | 'settled' | null {
  switch (verdict) {
    case 'wrong':
      return 'wrong';
    case 'settled':
    case 'theirs':
      return 'settled';
    case 'planted':
    case 'refused':
      return null;
  }
}

/** Whether a verdict costs a life. Only a wrong flower does, and a cross never does. */
export function costsALife(verdict: Verdict): boolean {
  return verdict === 'wrong';
}
