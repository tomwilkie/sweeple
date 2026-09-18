/**
 * The board code: `hard-c28w2`, which is a level and a seed in base 36 and names a board
 * completely, because generation is seeded and deterministic (ARCH-3). It is what the
 * fragment of the page's URL carries, what a share link carries, and what the help dialog's
 * field takes.
 *
 * A room rides on the end of it — `hard-c28w2/7k3qz` — so the link that shares a board is the
 * link that joins the game on it, and no second sharing mechanism was needed. The relay names
 * a Durable Object by both halves, which is why a rematch's new board is a new room and the
 * code of the next board has to cross the wire (see _The rematch_ in
 * docs/design/architecture.md).
 */
import { isLevelId } from './difficulties.ts';
import { below, type Rng } from './rng.ts';
import type { LevelId } from './types.ts';

/** How many characters a room code takes. */
const ROOM_LENGTH = 5;

/** The board a code names. */
export interface BoardCode {
  readonly level: LevelId;
  readonly seed: number;
}

/** A board, and the room being played on it if there is one. */
export interface Location {
  readonly code: BoardCode;
  readonly room: string | null;
}

/** `hard-c28w2`. */
export function formatCode({ level, seed }: BoardCode): string {
  return `${level}-${(seed >>> 0).toString(36)}`;
}

/** `hard-c28w2`, or `hard-c28w2/7k3qz` when a room is being played on it. */
export function formatLocation({ code, room }: Location): string {
  return room === null ? formatCode(code) : `${formatCode(code)}/${room}`;
}

/**
 * Reads a board and its room out of a bare code, a fragment, or a whole URL. A link cannot
 * always carry a fragment into an embedded context, which is why the help dialog takes a bare
 * code as well.
 */
export function parseLocation(text: string): Location | null {
  const fragment = text.includes('#') ? text.slice(text.indexOf('#') + 1) : text;
  const [board = '', room] = fragment
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .split('/');

  const match = /^([a-z]+)-([0-9a-z]+)$/i.exec(board);
  if (!match) return null;

  const level = match[1]!.toLowerCase();
  if (!isLevelId(level)) return null;

  const seed = Number.parseInt(match[2]!, 36);
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) return null;

  return { code: { level, seed }, room: isRoom(room) ? room.toLowerCase() : null };
}

/** The board a code names, ignoring any room on the end of it. */
export function parseCode(text: string): BoardCode | null {
  return parseLocation(text)?.code ?? null;
}

/** Whether a string is shaped like a room code. */
export function isRoom(text: string | undefined): text is string {
  return typeof text === 'string' && new RegExp(`^[0-9a-z]{${ROOM_LENGTH}}$`, 'i').test(text);
}

/** A room code to invite somebody to. */
export function newRoom(rng: Rng): string {
  let code = '';
  while (code.length < ROOM_LENGTH) code += below(36, rng).toString(36);
  return code;
}
