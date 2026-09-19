/**
 * The room a match rides on, which is a code on the end of the fragment — `hard-c28w2/7k3qz`.
 *
 * The URL is the controller's business, so the room lives here rather than in the view, and
 * `useGame` keeps the address bar on the board being played by comparing the board code
 * alone, never the whole fragment.
 */
import { useCallback, useMemo } from 'react';
import { formatCode, newRoom, parseLocation, type BoardCode } from '../model/code.ts';
import { mulberry32 } from '../model/rng.ts';
import type { LevelId } from '../model/types.ts';
import { useHash } from './useHash.ts';

let rooms: ReturnType<typeof mulberry32> | null = null;

function mintRoom(): string {
  rooms ??= mulberry32((Date.now() ^ 0x85ebca6b) >>> 0);
  return newRoom(rooms);
}

export interface Room {
  /** The room on the fragment, or null. No room means no socket is opened at all. */
  readonly room: string | null;
  /** Starts a match: a fresh board, a fresh room, and the invite in the same gesture. */
  readonly startMatch: (level: LevelId) => string | null;
  /** Drops the room and keeps the board, for a player nobody turned up for. */
  readonly leaveMatch: () => void;
  /** Moves to the board a rematch settled on, keeping the room. */
  readonly moveTo: (code: BoardCode) => void;
  /** The link that shares this board, with the room on it when there is one. */
  readonly link: string;
  /**
   * The link to a fragment named outright, for the gesture that mints one and sends it in the
   * same breath. `link` is a render behind such a gesture — the fragment it reads has only
   * just been written — so _Start a match_ shares what `startMatch` handed back (UX-3).
   */
  readonly linkFor: (fragment: string) => string;
}

export function useRoom(code: BoardCode | null, newGrid: (level: LevelId) => string | null): Room {
  const { hash, setHash } = useHash();
  const room = parseLocation(hash)?.room ?? null;

  // The new board comes off the existing path: `newGrid` is what every level in the New game
  // menu calls, and it returns the code it moved to, so this hangs the room on that board in
  // the same gesture. Minting a seed a second way here would be the obvious mistake.
  const startMatch = useCallback(
    (level: LevelId): string | null => {
      const dealt = newGrid(level);
      if (dealt === null) return null;

      const invite = mintRoom();
      setHash(`${dealt}/${invite}`);
      return `${dealt}/${invite}`;
    },
    [newGrid, setHash],
  );

  const leaveMatch = useCallback(() => {
    if (code !== null) setHash(formatCode(code));
  }, [code, setHash]);

  const moveTo = useCallback(
    (next: BoardCode) => {
      setHash(room === null ? formatCode(next) : `${formatCode(next)}/${room}`);
    },
    [room, setHash],
  );

  const linkFor = useCallback(
    (fragment: string) => `${window.location.origin}${window.location.pathname}#${fragment}`,
    [],
  );
  const link = linkFor(hash);

  return useMemo(
    () => ({ room, startMatch, leaveMatch, moveTo, link, linkFor }),
    [room, startMatch, leaveMatch, moveTo, link, linkFor],
  );
}
