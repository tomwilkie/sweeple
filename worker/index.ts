/**
 * The match relay: one Durable Object per room, over a WebSocket.
 *
 * First-planter scoring needs an authoritative order for the case where both players plant
 * the same flower inside a round trip, and a Durable Object is exactly that: single-threaded,
 * one room, one sequence. It also holds the event log, so a phone that locks mid-round
 * rejoins from its last sequence number instead of losing the match.
 *
 * **It never learns the solution** (ARCH-4). A claim is a square index; the relay appends it
 * if the square is unclaimed, and the receiving screen checks it against its own board before
 * drawing anything. A cross and a mistake name squares too, and the relay knows no more about
 * those than that they were named. Nothing that needs the solver comes anywhere near this
 * file: the only thing it imports is `wire.ts`, which imports nothing itself.
 */
import {
  DEFAULT_PAUSE_GRACE_MS,
  LIVES,
  MAX_PLAYERS,
  isGridCode,
  parseClientMessage,
  type Conceded,
  type Event,
  type Pause,
  type Seat,
  type ServerMessage,
} from '../src/model/wire.ts';

interface Env {
  ROOM: DurableObjectNamespace;
  /** The one thing the relay takes from its environment: a test suite cannot wait two minutes. */
  PAUSE_GRACE_MS?: string;
}

/** What is stored under its own key, rather than appended to the log. */
interface RoomState {
  /** Player id to seat. A player who drops keeps their seat: rejoining is not joining. */
  seats: Record<string, Seat>;
  /** When the match began, for the durations a pause and a concession travel as. */
  startedAt: number;
  pausedBy: Seat | null;
  pausedAt: number | null;
  concededBy: Seat | null;
  concededAt: number | null;
  rematch: string | null;
  next: number;
}

/**
 * A room nobody has joined yet. It is a **function**, not a constant: a shared object handed
 * to every new room is one every new room then mutates, so the second room of a process would
 * open holding the first one's sequence numbers, seats, pause and concession. The relay suite
 * caught exactly that.
 */
function emptyRoom(): RoomState {
  return {
    seats: {},
    startedAt: 0,
    pausedBy: null,
    pausedAt: null,
    concededBy: null,
    concededAt: null,
    rematch: null,
    next: 0,
  };
}

export class Room implements DurableObject {
  #state: DurableObjectState;
  #env: Env;
  #room: RoomState = emptyRoom();
  /** Rebuilt from storage on every wake, because the sockets are hibernated. */
  #log: Event[] = [];

  constructor(state: DurableObjectState, env: Env) {
    this.#state = state;
    this.#env = env;

    // Everything is read back before a single request is served, so a room that dozed off
    // paused wakes up paused and a rejoining player is handed the match as it stands.
    void state.blockConcurrencyWhile(async () => {
      this.#room = (await state.storage.get<RoomState>('room')) ?? emptyRoom();
      const stored = await state.storage.list<Event>({ prefix: 'e:' });
      this.#log = [...stored.values()].sort((a, b) => a.seq - b.seq);
    });
  }

  get #grace(): number {
    const given = Number(this.#env.PAUSE_GRACE_MS);
    return Number.isFinite(given) && given > 0 ? given : DEFAULT_PAUSE_GRACE_MS;
  }

  async #save(): Promise<void> {
    await this.#state.storage.put('room', this.#room);
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('The Sweeple relay takes WebSocket connections only.', { status: 426 });
    }

    const player = new URL(request.url).searchParams.get('player') ?? '';
    if (player === '') return new Response('No player.', { status: 400 });

    const seat = this.#seatFor(player);
    if (seat === null) return new Response('This room is full.', { status: 409 });

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];

    // Hibernated, so an idle room costs nothing and the log is rebuilt on every wake.
    this.#state.acceptWebSocket(server, [String(seat)]);

    // A reconnect closes the socket it replaces, so one player never holds two.
    for (const open of this.#state.getWebSockets(String(seat))) {
      if (open !== server) open.close(1000, 'replaced');
    }

    if (this.#room.startedAt === 0) this.#room.startedAt = Date.now();
    await this.#save();

    this.#send(server, {
      type: 'welcome',
      seat,
      seats: this.#seats(),
      events: this.#log,
      // Everything in the log at the moment of joining is catch-up, never live play: a phone
      // that locks mid-round must not bloom the whole round when the screen wakes (UX-6).
      caughtUpTo: this.#log.length === 0 ? -1 : this.#log[this.#log.length - 1]!.seq,
      ...this.#pause(),
      ...this.#conceded(),
      ...(this.#room.rematch === null ? {} : { rematch: this.#room.rematch }),
    });

    this.#broadcast({ type: 'players', seats: this.#seats() });

    return new Response(null, { status: 101, webSocket: client });
  }

  #seatFor(player: string): Seat | null {
    const known = this.#room.seats[player];
    if (known !== undefined) return known;

    const taken = new Set(Object.values(this.#room.seats));
    for (let seat = 0; seat < MAX_PLAYERS; seat += 1) {
      if (!taken.has(seat as Seat)) {
        this.#room.seats[player] = seat as Seat;
        return seat as Seat;
      }
    }

    return null;
  }

  #seats(): Seat[] {
    return [...new Set(Object.values(this.#room.seats))].sort();
  }

  #pause(): { pause?: Pause } {
    if (this.#room.pausedBy === null || this.#room.pausedAt === null) return {};
    return {
      pause: {
        by: this.#room.pausedBy,
        forMs: Math.max(0, Date.now() - this.#room.pausedAt),
        graceMs: this.#grace,
      },
    };
  }

  #conceded(): { conceded?: Conceded } {
    if (this.#room.concededBy === null || this.#room.concededAt === null) return {};
    return {
      conceded: {
        by: this.#room.concededBy,
        forMs: Math.max(0, this.#room.concededAt - this.#room.startedAt),
      },
    };
  }

  /** How many mistakes a seat has in the log, which is where a match's lives are counted. */
  #mistakes(seat: Seat): number {
    return this.#log.filter((event) => event.kind === 'mistake' && event.seat === seat).length;
  }

  #anyoneOut(): boolean {
    return ([0, 1] as Seat[]).some((seat) => this.#mistakes(seat) >= LIVES);
  }

  async #append(
    event:
      | { seat: Seat; kind: 'claim'; square: number }
      | { seat: Seat; kind: 'mistake'; square?: number }
      | { seat: Seat; kind: 'cross'; squares: readonly number[]; on: boolean },
  ): Promise<Event> {
    const stamped: Event = { ...event, seq: this.#room.next, at: Date.now() };
    this.#room.next += 1;
    this.#log.push(stamped);

    // One key an event, so the log has no size ceiling to keep an eye on.
    await this.#state.storage.put(`e:${String(stamped.seq).padStart(6, '0')}`, stamped);
    await this.#save();

    return stamped;
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const message = parseClientMessage(typeof raw === 'string' ? raw : '');
    if (message === null) return;

    const seat = this.#seatOf(socket);
    if (seat === null) return;

    // A conceded match is over, so everything sent after one comes back as the concession
    // itself rather than being appended or dropped: a client told nothing cannot tell a
    // message that was refused from one that was lost. The rematch guard is read first,
    // since a conceded match is exactly the finished match a rematch is for.
    if (message.type === 'rematch') {
      await this.#onRematch(socket, message.code);
      return;
    }

    const conceded = this.#conceded();
    if (conceded.conceded !== undefined) {
      this.#send(socket, { type: 'conceded', conceded: conceded.conceded });
      return;
    }

    switch (message.type) {
      case 'claim':
        await this.#onClaim(socket, seat, message.square);
        return;
      case 'mistake':
        // A mistake is appended unconditionally: nobody contests one.
        if (this.#room.pausedBy !== null) return;
        this.#broadcast({
          type: 'events',
          events: [
            await this.#append({
              seat,
              kind: 'mistake',
              // Passed on only where it was given: a client that predates the field names no
              // square, and its mistake is a mistake all the same (ARCH-5).
              ...(message.square === undefined ? {} : { square: message.square }),
            }),
          ],
        });
        return;
      case 'cross':
        // A cross is a note rather than a move, so nobody contests one either; it is refused
        // only where a claim is, and for the same two reasons (PLAY-5).
        if (this.#room.pausedBy !== null) return;
        if (this.#anyoneOut()) return;
        this.#broadcast({
          type: 'events',
          events: [
            await this.#append({ seat, kind: 'cross', squares: message.squares, on: message.on }),
          ],
        });
        return;
      case 'pause':
        await this.#onPause(socket, seat);
        return;
      case 'resume':
        await this.#onResume(seat);
        return;
      case 'concede':
        await this.#onConcede(seat);
        return;
    }
  }

  async #onClaim(socket: WebSocket, seat: Seat, square: number): Promise<void> {
    // Claims are refused while paused, by the relay rather than by the screen: a client that
    // kept sending would otherwise bank flowers behind a pause it called itself.
    if (this.#room.pausedBy !== null) return;
    // The relay can count, and a log that goes on growing after the match is over is noise.
    if (this.#anyoneOut()) return;

    const already = this.#log.find((event) => event.kind === 'claim' && event.square === square);
    if (already !== undefined) {
      // A losing claimer is handed **the event that beat them**, which tells their screen that
      // the square is gone and whose it is, in one message rather than a bare refusal.
      this.#send(socket, { type: 'events', events: [already] });
      return;
    }

    this.#broadcast({
      type: 'events',
      events: [await this.#append({ seat, kind: 'claim', square })],
    });
  }

  async #onPause(socket: WebSocket, seat: Seat): Promise<void> {
    if (this.#room.pausedBy !== null) {
      // A second press is a no-op on a room already paused, and its sender is told whose
      // pause it is.
      this.#send(socket, { type: 'pause', pause: this.#pause().pause ?? null });
      return;
    }

    this.#room.pausedBy = seat;
    this.#room.pausedAt = Date.now();
    await this.#save();

    this.#broadcast({ type: 'pause', pause: this.#pause().pause ?? null });
  }

  async #onResume(seat: Seat): Promise<void> {
    if (this.#room.pausedBy === null || this.#room.pausedAt === null) return;

    // Only the player who paused may lift it, until the pause itself has run the grace. The
    // rule is purely the length of the pause, so both screens light Resume at the same moment.
    const lapsed = Date.now() - this.#room.pausedAt >= this.#grace;
    if (this.#room.pausedBy !== seat && !lapsed) return;

    this.#room.pausedBy = null;
    this.#room.pausedAt = null;
    await this.#save();

    this.#broadcast({ type: 'pause', pause: null });
  }

  async #onConcede(seat: Seat): Promise<void> {
    if (this.#room.concededBy !== null) return;

    this.#room.concededBy = seat;
    this.#room.concededAt = Date.now();
    await this.#save();

    this.#broadcast({ type: 'conceded', conceded: this.#conceded().conceded! });
  }

  async #onRematch(socket: WebSocket, code: string): Promise<void> {
    if (!isGridCode(code)) return;
    // Refused while paused, for the reason a claim is.
    if (this.#room.pausedBy !== null) return;

    // The relay stores the first code it is given and broadcasts it to both sockets, the
    // sender included: two players pressing inside a round trip would otherwise mint a board
    // each and move to different ones, which is the one failure that cannot be recovered from.
    if (this.#room.rematch === null) {
      this.#room.rematch = code;
      await this.#save();
      this.#broadcast({ type: 'rematch', code });
      return;
    }

    this.#send(socket, { type: 'rematch', code: this.#room.rematch });
  }

  #seatOf(socket: WebSocket): Seat | null {
    const tag = this.#state.getTags(socket)[0];
    return tag === '0' ? 0 : tag === '1' ? 1 : null;
  }

  #send(socket: WebSocket, message: ServerMessage): void {
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // A socket that has gone is not an error; the player rejoins and is caught up.
    }
  }

  #broadcast(message: ServerMessage): void {
    for (const socket of this.#state.getWebSockets()) this.#send(socket, message);
  }

  webSocketClose(socket: WebSocket): void {
    // A player who drops keeps their seat, which is how a round survives a locked phone, so
    // there is nothing to clean up but the socket itself.
    try {
      socket.close(1000, 'closed');
    } catch {
      // Already gone.
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname.replace(/^\/+/, '');
    // The root is not a room, and answers 200 so that a health check has something to ask.
    // A room asked for without an upgrade is the case that gets 426.
    if (path === '') {
      return new Response('The Sweeple relay.', {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    // The room is named by the board code and the room code together, which is why a rematch
    // is a different room of the relay's and the new code has to cross the wire.
    return env.ROOM.get(env.ROOM.idFromName(path)).fetch(request);
  },
};
