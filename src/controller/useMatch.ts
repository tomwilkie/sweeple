/**
 * A match, as far as the relay is concerned: which seat this device has, what the log holds,
 * whether a pause or a concession is on, and where a rematch went.
 *
 * Nothing here decides anything about the game. The App folds the log with `match.ts` and
 * derives everything else from it — no hook holds a "have they arrived yet" flag of its own.
 */
import { useCallback, useEffect, useMemo, useReducer, useSyncExternalStore } from 'react';
import { matchOpen } from '../model/match.ts';
import { roomPath } from '../model/wire.ts';
import type { ClientMessage, Conceded, Event, Pause, Seat, ServerMessage } from '../model/wire.ts';
import { MatchSocket, playerId, relayUrl, type Connection } from './matchSocket.ts';

export interface MatchState {
  /**
   * The room of the relay's this state was folded out of — the board code and the room code
   * together (`roomPath`), not the room code a player shares. It is here because **a log's
   * sequence numbers belong to the room that minted them**, and everything below is counted
   * in them.
   */
  readonly relayRoom: string | null;
  readonly seat: Seat | null;
  readonly seats: readonly Seat[];
  readonly events: readonly Event[];
  /** How far through the log is catch-up rather than live play (UX-6). */
  readonly caughtUpTo: number;
  readonly pause: Pause | null;
  readonly conceded: Conceded | null;
  readonly rematch: string | null;
  readonly connection: Connection;
}

export const NOTHING: MatchState = {
  relayRoom: null,
  seat: null,
  seats: [],
  events: [],
  caughtUpTo: -1,
  pause: null,
  conceded: null,
  rematch: null,
  connection: 'connecting',
};

type Arrival = { relayRoom: string } & (
  { kind: 'message'; message: ServerMessage } | { kind: 'connection'; state: Connection }
);

function merge(state: MatchState, events: readonly Event[]): readonly Event[] {
  const byNumber = new Map(state.events.map((event) => [event.seq, event]));
  for (const event of events) byNumber.set(event.seq, event);
  return [...byNumber.values()].sort((a, b) => a.seq - b.seq);
}

export function matchReducer(held: MatchState, arrival: Arrival): MatchState {
  // **A rematch is a different room of the relay's** (PLAY-10), and its log starts again at
  // sequence zero. So anything arriving from a room this state is not already holding starts
  // from nothing rather than being folded into the last room's log: merged in, the old log's
  // events stay in `events` and its highest sequence number stays in `caughtUpTo`, and the new
  // room's first round is read as a backlog already seen. The concession that ended the last
  // board would carry over the same way, and end the new one before it was played.
  const state =
    held.relayRoom === arrival.relayRoom ? held : { ...NOTHING, relayRoom: arrival.relayRoom };

  if (arrival.kind === 'connection') return { ...state, connection: arrival.state };

  const message = arrival.message;
  switch (message.type) {
    case 'welcome':
      return {
        ...state,
        seat: message.seat,
        seats: message.seats,
        events: merge(state, message.events),
        // A rejoin's backlog is catch-up; the highest mark wins, so a second welcome cannot
        // make the screen bloom a round it has already seen.
        caughtUpTo: Math.max(state.caughtUpTo, message.caughtUpTo),
        pause: message.pause ?? null,
        conceded: message.conceded ?? null,
        rematch: message.rematch ?? null,
      };
    case 'events':
      return { ...state, events: merge(state, message.events) };
    case 'players':
      return { ...state, seats: message.seats };
    case 'pause':
      return { ...state, pause: message.pause };
    case 'conceded':
      return { ...state, conceded: message.conceded };
    case 'rematch':
      return { ...state, rematch: message.code };
    default:
      // A message this client has never heard of leaves it playable (ARCH-5).
      return state;
  }
}

export interface Match extends MatchState {
  /** Whether the board is still out of sight, waiting for the second player (PLAY-8). */
  readonly waiting: boolean;
  readonly send: (message: ClientMessage) => void;
  /** Which player this device is, in the game's own words. */
  readonly me: Seat;
}

/** Null when there is no room on the fragment, which is when no socket is opened at all. */
export function useMatch(
  code: string | null,
  room: string | null,
  store: Storage | null,
): Match | null {
  const [state, arrived] = useReducer(matchReducer, NOTHING);

  const url = useMemo(() => {
    if (code === null || room === null) return null;
    return relayUrl(room, code, playerId(room, store), import.meta.env.VITE_RELAY_URL);
  }, [code, room, store]);

  // Which room of the relay's the socket below is on, stamped on everything it delivers so
  // that the reducer can tell one room's log from the next.
  const relayRoom = code === null || room === null ? null : roomPath(code, room);

  const socket = useMemo(() => {
    if (url === null || relayRoom === null) return null;
    return new MatchSocket({
      url,
      onMessage: (message) => arrived({ kind: 'message', relayRoom, message }),
      onConnection: (connection) => arrived({ kind: 'connection', relayRoom, state: connection }),
    });
    // The address and the room are both the board code and the room code, so they move
    // together: this is one socket a room, not two.
  }, [url, relayRoom]);

  useEffect(() => () => socket?.close(), [socket]);

  const send = useCallback((message: ClientMessage) => socket?.send(message), [socket]);

  // Memoised, because every effect in the App depends on this object: a fresh one each render
  // would re-run all of them every render, and one of them dispatching is then a loop.
  const match = useMemo<Match | null>(() => {
    if (url === null || socket === null) return null;
    return {
      ...state,
      waiting: !matchOpen(state.seats, state.events),
      send,
      me: state.seat ?? 0,
    };
  }, [url, socket, state, send]);

  return match;
}

/** Whether the device would rather not be animated at. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  );
}
