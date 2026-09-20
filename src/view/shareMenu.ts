/**
 * What the **Share** menu offers, which is a question about the state of the board rather than
 * about drawing anything: the items are named here and `Chrome` draws them.
 *
 * It is a plain function so that the one rule worth testing — which items a finished board
 * offers — is a unit test rather than a browser one (UX-17, UX-23).
 */
import type { LevelId } from '../model/types.ts';

/** One item of the menu: a name, a second line saying what it offers, and what it does. */
export interface ShareItem {
  readonly id: string;
  readonly name: string;
  readonly second: string;
  readonly onSelect: () => void;
}

/** The two labels the device's share sheet chooses between (UX-3). */
export interface ShareLabels {
  readonly share: string;
  readonly invite: string;
}

export interface ShareMenu {
  /** Whether the board on screen has ended, whichever way it ended. */
  readonly finished: boolean;
  readonly inMatch: boolean;
  /** The level of the board on screen, and null until one has been dealt. */
  readonly level: LevelId | null;
  readonly labels: ShareLabels;
  readonly onRematch: (level: LevelId) => void;
  readonly onShare: () => void;
  readonly onLeaveMatch: () => void;
  readonly onStartMatch: (level: LevelId) => void;
}

export function shareItemsFor(menu: ShareMenu): ShareItem[] {
  const { finished, inMatch, level, labels } = menu;
  const items: ShareItem[] = [];

  // Rematch is the first item while it is there, because after a finish it is what the menu
  // is being opened for. It is not in the page at all until the board has ended (UX-17).
  if (finished && level !== null) {
    items.push({
      id: 'rematch',
      name: 'Rematch',
      second: inMatch ? 'a new board, both of you on it' : 'a new board at this level',
      onSelect: () => menu.onRematch(level),
    });
  }

  // The link points at the board on screen, so a board that has ended has nothing to send:
  // whoever opened it would arrive at a game that is over (UX-23).
  if (!finished) {
    items.push({
      id: 'share',
      name: inMatch ? labels.invite : labels.share,
      second: inMatch ? 'the link that joins you on this board' : 'a link to this exact board',
      onSelect: menu.onShare,
    });
  }

  if (inMatch) {
    items.push({
      id: 'leave',
      name: 'Leave the match',
      second: 'keep the board and play it on your own',
      onSelect: menu.onLeaveMatch,
    });
  } else if (level !== null) {
    // Start a match is in the Share menu, which is where somebody looks when they want to
    // play the board with another person (UX-9). Starting one sends the invite in the same
    // gesture, because sending it is the next thing anybody wants.
    items.push({
      id: 'start-match',
      name: 'Start a match',
      second: 'a new board, hidden until you both have it',
      onSelect: () => menu.onStartMatch(level),
    });
  }

  return items;
}
