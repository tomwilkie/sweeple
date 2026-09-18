/**
 * What travels between two players, and **this module imports nothing at all**.
 *
 * That is the rule that keeps the relay small: `worker/index.ts` imports this and nothing
 * else of the game, so the deployed Worker stays a few kilobytes and knows no solution
 * (ARCH-4). A claim is the index of a square; the relay sequences it and holds the log, and
 * the client checks every claim it receives against its own board before believing it.
 *
 * Every `ServerMessage` is a tagged union a client ignores the unknown members of, and every
 * field added to `welcome` is optional to a reader that predates it, so a match in flight
 * across a deploy survives one (ARCH-5).
 */

/** How many players a room seats. A third is turned away. */
export const MAX_PLAYERS = 2;

/**
 * How many mistakes end a match. It is `MAX_LIVES` from `types.ts` said again rather than
 * imported, because this module imports nothing; a test asserts the two agree.
 */
export const LIVES = 3;

/** How long an abandoned pause runs before either player may lift it (PLAY-9). */
export const DEFAULT_PAUSE_GRACE_MS = 120_000;

/** Which seat of the room a player is in. */
export type Seat = 0 | 1;

// --- What a client may say ----------------------------------------------------------------

export type ClientMessage =
  /** A square this client has checked is a flower. The relay never learns that it is one. */
  | { readonly type: 'claim'; readonly square: number }
  /** A wrong flower. Where it was does not travel: that is the guesser's own note. */
  | { readonly type: 'mistake' }
  | { readonly type: 'pause' }
  | { readonly type: 'resume' }
  | { readonly type: 'concede' }
  /** The code of the board to move to. The relay settles which one (PLAY-10). */
  | { readonly type: 'rematch'; readonly code: string };

// --- What the relay says back --------------------------------------------------------------

/** A move, stamped by the relay with a gapless sequence number, the player and its own time. */
export type Event =
  | {
      readonly seq: number;
      readonly seat: Seat;
      readonly at: number;
      readonly kind: 'claim';
      readonly square: number;
    }
  | { readonly seq: number; readonly seat: Seat; readonly at: number; readonly kind: 'mistake' };

/** A pause carries how long it has run, never a moment: three clocks are involved. */
export interface Pause {
  readonly by: Seat;
  readonly forMs: number;
  readonly graceMs: number;
}

export interface Conceded {
  readonly by: Seat;
  readonly forMs: number;
}

export type ServerMessage =
  | {
      readonly type: 'welcome';
      readonly seat: Seat;
      readonly seats: readonly Seat[];
      /** Everything this client has not seen, which on a first join is the whole log. */
      readonly events: readonly Event[];
      /** How far through `events` is catch-up rather than live play (UX-6). */
      readonly caughtUpTo: number;
      readonly pause?: Pause;
      readonly conceded?: Conceded;
      readonly rematch?: string;
    }
  | { readonly type: 'events'; readonly events: readonly Event[] }
  | { readonly type: 'players'; readonly seats: readonly Seat[] }
  | { readonly type: 'pause'; readonly pause: Pause | null }
  | { readonly type: 'conceded'; readonly conceded: Conceded }
  | { readonly type: 'rematch'; readonly code: string };

// --- The guards, which are the only thing between a hostile client and the log --------------

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** A board code by its shape: the one thing a client says that the relay repeats verbatim. */
export function isGridCode(text: unknown): text is string {
  return typeof text === 'string' && /^[a-z]{3,8}-[0-9a-z]{1,8}$/.test(text);
}

/** Whether a square index could be one, on the biggest board the game deals. */
export function isSquare(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 64;
}

/**
 * Whether a parsed message is one the relay knows. It knows every client message the relay
 * answers, so the relay never takes a message and says nothing.
 */
export function isClientMessage(value: unknown): value is ClientMessage {
  if (!isObject(value)) return false;

  switch (value['type']) {
    case 'claim':
      return isSquare(value['square']);
    case 'mistake':
    case 'pause':
    case 'resume':
    case 'concede':
      return true;
    case 'rematch':
      return isGridCode(value['code']);
    default:
      return false;
  }
}

/** Reads a message off the wire, or returns null for anything that is not one. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string') return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  return isClientMessage(parsed) ? parsed : null;
}

/**
 * The name of the Durable Object a match runs in. A player thinks of the room as the other
 * player, and it is a code on the end of the fragment — but a room of the relay's is the board
 * code **and** that code, so the moment the board changes both players are in a different room
 * (PLAY-10).
 */
export function roomPath(code: string, room: string): string {
  return `${code}/${room}`;
}
