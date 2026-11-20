/**
 * Every line of copy the game shows, in one place. The view picks which one goes with an
 * outcome; that is the closest it comes to logic.
 */
import type { Ending, Progress } from '../model/progress.ts';
import type { Verdict } from '../model/types.ts';

export const WORDMARK = 'Sweeple';
export const TAGLINE = 'A logic puzzle in the style of Sunflowers';

/** The one line under the actions that says what the last plant came to (UX-18). */
export const VERDICTS: Record<Verdict, string | null> = {
  planted: 'A flower.',
  wrong: 'Nothing there. That is a life.',
  settled: 'Already settled.',
  theirs: 'They got there first.',
  refused: null,
};

/** The heading over the status bar once a board has ended. */
export const ENDINGS: Record<Ending, string> = {
  cleared: 'Board cleared',
  lives: 'Out of lives',
  conceded: 'Board revealed',
};

/** The two labels for sending a link, chosen from one table rather than two sets of copy. */
export const SHARE_LABELS = {
  sheet: { share: 'Share this board', invite: 'Share the invite', short: 'Share' },
  clipboard: { share: 'Copy link', invite: 'Copy the invite', short: 'Copy' },
} as const;

/** What an armed Give up says the second press does (PLAY-6, PLAY-15). */
export const ARMED_GIVE_UP = {
  solo: 'Reveal the board?',
  match: 'Concede the match?',
} as const;

/** Under the code field, when what was typed is not a board code. */
export const REFUSED_CODE = 'That is not a board code. One looks like hard-c28w2.';

export const SENT = {
  shared: 'Sent.',
  copied: 'Link copied.',
  dismissed: null,
  failed: 'The link is in the help dialog.',
} as const;

/** What a level offers, as the second line of its item in the New game menu. */
export const LEVEL_LINES: Record<string, string> = {
  easy: '6×6 · one clue at a time',
  medium: '8×8 · compare two clues',
  hard: '8×8 · where two clues overlap',
  expert: '8×8 · suppose, and see what breaks',
};

/** The line under the tiles on a finished solo board: what it cost. */
export function costLine(progress: Progress): string {
  if (progress.perfect) return `Perfect — ${clock(progress.seconds)}, no mistakes and no hints.`;

  const parts = [clock(progress.seconds)];
  parts.push(progress.mistakes === 1 ? '1 mistake' : `${progress.mistakes} mistakes`);
  parts.push(progress.hints === 1 ? '1 hint' : `${progress.hints} hints`);

  return `${parts.join(' · ')}.`;
}

/** `m:ss`, clamped so that it can never read backwards (UX-12). */
export function clock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}
