/**
 * The relay, against a real Worker with real sockets. `npm run test:worker` brings it up.
 *
 * Everything here is a property a pure function cannot be asked about: that one of two
 * simultaneous claims wins and the other is told who beat them, that a dropped player takes
 * their own seat back, that a room that dozed off paused wakes up paused.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { ClientMessage, Event, ServerMessage } from '../src/model/wire.ts';

const PORT = Number(process.env['SWEEPLE_RELAY_PORT'] ?? 8799);
const GRACE_MS = Number(process.env['SWEEPLE_PAUSE_GRACE_MS'] ?? 1_500);

/** One player's socket, with the messages it has been sent. */
class Player {
  readonly socket: WebSocket;
  readonly seen: ServerMessage[] = [];

  constructor(socket: WebSocket) {
    this.socket = socket;
    socket.on('message', (raw) => this.seen.push(JSON.parse(String(raw)) as ServerMessage));
  }

  send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  /** Waits for a message the predicate takes, which is how a test waits on a round trip. */
  async waitFor<T extends ServerMessage>(
    take: (message: ServerMessage) => message is T,
    within = 5_000,
  ): Promise<T> {
    const until = Date.now() + within;
    for (;;) {
      const found = this.seen.find(take);
      if (found) return found;
      if (Date.now() > until) {
        throw new Error(`nothing matched in ${within}ms; saw ${JSON.stringify(this.seen)}`);
      }
      await new Promise((wake) => setTimeout(wake, 25));
    }
  }

  /** Every event the relay has sent this player, in sequence order. */
  events(): Event[] {
    return this.seen
      .flatMap((message) =>
        message.type === 'welcome' || message.type === 'events' ? [...message.events] : [],
      )
      .sort((a, b) => a.seq - b.seq);
  }

  close(): void {
    this.socket.close();
  }
}

const isWelcome = (m: ServerMessage): m is Extract<ServerMessage, { type: 'welcome' }> =>
  m.type === 'welcome';
const isEvents = (m: ServerMessage): m is Extract<ServerMessage, { type: 'events' }> =>
  m.type === 'events';
const isPause = (m: ServerMessage): m is Extract<ServerMessage, { type: 'pause' }> =>
  m.type === 'pause';
const isConceded = (m: ServerMessage): m is Extract<ServerMessage, { type: 'conceded' }> =>
  m.type === 'conceded';
const isRematch = (m: ServerMessage): m is Extract<ServerMessage, { type: 'rematch' }> =>
  m.type === 'rematch';

let open: Player[] = [];

/** Joins a room as a player, and waits for the welcome that says which seat they have. */
async function join(room: string, player: string): Promise<Player> {
  const socket = new WebSocket(`ws://127.0.0.1:${PORT}/${room}?player=${player}`);
  await new Promise<void>((ready, fail) => {
    socket.once('open', () => ready());
    socket.once('error', fail);
  });

  const joined = new Player(socket);
  open.push(joined);
  await joined.waitFor(isWelcome);
  return joined;
}

/** A room nothing else in the suite touches, so no spec depends on another's leftovers. */
let rooms = 0;
function nextRoom(): string {
  rooms += 1;
  return `easy-${rooms}/room${rooms}`;
}

beforeAll(async () => {
  // The root is not a room, so it answers plainly: it is what a health check asks.
  expect((await fetch(`http://127.0.0.1:${PORT}/`)).status).toBe(200);
  // A room asked for without an upgrade is the case that gets 426.
  expect((await fetch(`http://127.0.0.1:${PORT}/easy-1/room`)).status).toBe(426);
});

afterEach(() => {
  for (const player of open) player.close();
  open = [];
});

describe('joining a room', () => {
  it('seats two players and tells each of them about the other', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    expect((await one.waitFor(isWelcome)).seat).toBe(0);
    expect((await two.waitFor(isWelcome)).seat).toBe(1);
    await expect
      .poll(() => one.seen.some((m) => m.type === 'players' && m.seats.length === 2))
      .toBe(true);
  });

  it('turns a third player away', async () => {
    const room = nextRoom();
    await join(room, 'a');
    await join(room, 'b');

    const third = new WebSocket(`ws://127.0.0.1:${PORT}/${room}?player=c`);
    const why = await new Promise<string>((done) => {
      third.once('error', (error) => done(String(error)));
      third.once('unexpected-response', (_request, response) => done(String(response.statusCode)));
    });

    expect(why).toContain('409');
  });

  it('gives a dropped player their own seat back, rather than a new one', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    await join(room, 'b');

    one.close();
    const back = await join(room, 'a');

    expect((await back.waitFor(isWelcome)).seat).toBe(0);
  });
});

describe('claiming a square', () => {
  it('appends a claim and tells both players', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'claim', square: 6 });

    for (const player of [one, two]) {
      const events = (await player.waitFor(isEvents)).events;
      expect(events[0]).toMatchObject({ seq: 0, seat: 0, kind: 'claim', square: 6 });
    }
  });

  it('hands a losing claimer the event that beat them, and whose it is', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    // Both players plant the same flower inside a round trip. One of them wins, and the
    // other is told which — in one message, rather than a bare refusal.
    one.send({ type: 'claim', square: 6 });
    two.send({ type: 'claim', square: 6 });

    await expect.poll(() => one.events().length >= 1).toBe(true);
    await expect.poll(() => two.events().length >= 1).toBe(true);

    const claimsOn = (player: Player) =>
      player.events().filter((event) => event.kind === 'claim' && event.square === 6);

    // Exactly one claim on the square reached the log, whoever sent two.
    const sequences = new Set([...claimsOn(one), ...claimsOn(two)].map((event) => event.seq));
    expect(sequences.size).toBe(1);

    // Both screens agree about whose it is.
    expect(new Set([...claimsOn(one), ...claimsOn(two)].map((event) => event.seat)).size).toBe(1);

    // The loser hears the winning event twice: once in the broadcast and once as the answer
    // to the claim they lost, because the relay cannot know the broadcast reached them first.
    // The client folds and queues by sequence number, so the second copy settles nothing new.
    expect(claimsOn(two).length).toBeGreaterThanOrEqual(1);
  });

  it('numbers the log without a gap', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    for (const square of [1, 2, 3]) one.send({ type: 'claim', square });
    two.send({ type: 'claim', square: 4 });

    await expect.poll(() => one.events().length).toBe(4);
    expect(one.events().map((event) => event.seq)).toEqual([0, 1, 2, 3]);
  });

  it('appends a mistake without contest, and says whose it is', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'mistake', square: 2 });
    one.send({ type: 'mistake', square: 3 });

    await expect.poll(() => two.events().length).toBe(2);
    expect(two.events().every((event) => event.kind === 'mistake' && event.seat === 0)).toBe(true);
    // Where a mistake was made travels with it, so the other screen can mark the square
    // (PLAY-5).
    expect(two.events().map((event) => (event.kind === 'mistake' ? event.square : null))).toEqual([
      2, 3,
    ]);
  });

  it('appends a stroke of crosses as one event, and takes them back the same way', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'cross', squares: [1, 2, 3], on: true });
    one.send({ type: 'cross', squares: [2], on: false });

    await expect.poll(() => two.events().length).toBe(2);
    expect(two.events()).toMatchObject([
      { kind: 'cross', seat: 0, squares: [1, 2, 3], on: true },
      { kind: 'cross', seat: 0, squares: [2], on: false },
    ]);
  });

  it('appends a mistake from a client that names no square, and passes none on (ARCH-5)', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'mistake' });

    await expect.poll(() => two.events().length).toBe(1);
    expect(two.events()[0]).toMatchObject({ kind: 'mistake', seat: 0 });
    expect(two.events()[0]).not.toHaveProperty('square');
  });

  it('refuses a cross once a player has spent their lives', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    await join(room, 'b');

    for (let life = 0; life < 3; life += 1) one.send({ type: 'mistake', square: life });
    await expect.poll(() => one.events().length).toBe(3);

    one.send({ type: 'cross', squares: [7], on: true });
    await new Promise((wake) => setTimeout(wake, 300));

    expect(one.events().filter((event) => event.kind === 'cross')).toHaveLength(0);
  });

  it('refuses a claim once a player has spent their lives', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    await join(room, 'b');

    for (let life = 0; life < 3; life += 1) one.send({ type: 'mistake', square: life });
    await expect.poll(() => one.events().length).toBe(3);

    one.send({ type: 'claim', square: 6 });
    await new Promise((wake) => setTimeout(wake, 300));

    expect(one.events().filter((event) => event.kind === 'claim')).toHaveLength(0);
  });

  it('drops rubbish from a client without it reaching the log', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    await join(room, 'b');

    one.socket.send('not json at all');
    one.socket.send(JSON.stringify({ type: 'claim', square: 9999 }));
    one.socket.send(JSON.stringify({ type: 'drop-the-database' }));
    one.socket.send(JSON.stringify({ type: 'cross', squares: [], on: true }));
    one.socket.send(JSON.stringify({ type: 'cross', squares: [9999], on: true }));
    one.send({ type: 'claim', square: 6 });

    await expect.poll(() => one.events().length).toBe(1);
    expect(one.events()[0]).toMatchObject({ kind: 'claim', square: 6 });
  });
});

describe('rejoining', () => {
  it('is handed the whole log, marked as catch-up rather than live play', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'claim', square: 6 });
    two.send({ type: 'claim', square: 9 });
    await expect.poll(() => two.events().length).toBe(2);

    two.close();
    const back = await join(room, 'b');
    const welcome = await back.waitFor(isWelcome);

    expect(welcome.events).toHaveLength(2);
    // Everything in the log at the moment of joining is catch-up, so a phone that locks
    // mid-round does not bloom the whole round when the screen wakes (UX-6).
    expect(welcome.caughtUpTo).toBe(1);
  });

  it('blooms what lands after the rejoin', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'claim', square: 6 });
    await expect.poll(() => two.events().length).toBe(1);

    two.close();
    const back = await join(room, 'b');
    const welcome = await back.waitFor(isWelcome);

    one.send({ type: 'claim', square: 9 });
    await expect.poll(() => back.events().length).toBe(2);

    expect(back.events()[1]!.seq).toBeGreaterThan(welcome.caughtUpTo);
  });
});

describe('the pause (PLAY-9)', () => {
  it('is the relay’s to settle: the first press in wins', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'pause' });
    await expect.poll(() => two.seen.some(isPause)).toBe(true);

    const told = await two.waitFor(isPause);
    expect(told.pause?.by).toBe(0);
  });

  it('tells a second presser whose pause it is, rather than taking it', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'pause' });
    await two.waitFor(isPause);
    two.seen.length = 0;

    two.send({ type: 'pause' });
    expect((await two.waitFor(isPause)).pause?.by).toBe(0);
  });

  it('refuses a claim while it is on, so nobody banks flowers behind their own pause', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    await join(room, 'b');

    one.send({ type: 'pause' });
    await one.waitFor(isPause);

    one.send({ type: 'claim', square: 6 });
    await new Promise((wake) => setTimeout(wake, 300));

    expect(one.events()).toHaveLength(0);
  });

  it('carries a duration rather than a timestamp, since three clocks disagree', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    await join(room, 'b');

    one.send({ type: 'pause' });
    const told = await one.waitFor(isPause);

    expect(told.pause?.forMs).toBeGreaterThanOrEqual(0);
    expect(told.pause?.forMs).toBeLessThan(5_000);
    expect(told.pause?.graceMs).toBe(GRACE_MS);
  });

  it('lets only the player who paused lift it, before the grace has run', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'pause' });
    await two.waitFor(isPause);

    two.send({ type: 'resume' });
    await new Promise((wake) => setTimeout(wake, 300));
    expect(two.seen.filter(isPause).at(-1)?.pause).not.toBeNull();

    one.send({ type: 'resume' });
    await expect.poll(() => two.seen.filter(isPause).at(-1)?.pause).toBeNull();
  });

  it('lets either player lift an abandoned one after the grace', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'pause' });
    await two.waitFor(isPause);

    await new Promise((wake) => setTimeout(wake, GRACE_MS + 400));
    two.send({ type: 'resume' });

    await expect.poll(() => two.seen.filter(isPause).at(-1)?.pause).toBeNull();
  });

  it('comes back paused to a player who dropped mid-pause', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'pause' });
    await two.waitFor(isPause);

    two.close();
    const back = await join(room, 'b');
    const welcome = await back.waitFor(isWelcome);

    expect(welcome.pause?.by).toBe(0);
  });
});

describe('the concession (PLAY-6)', () => {
  it('reaches both players and says who gave up', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'concede' });

    expect((await two.waitFor(isConceded)).conceded.by).toBe(0);
    expect((await one.waitFor(isConceded)).conceded.by).toBe(0);
  });

  it('answers everything sent after it with the concession itself', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'concede' });
    await two.waitFor(isConceded);
    two.seen.length = 0;

    // A client told nothing cannot tell a message that was refused from one that was lost.
    for (const message of [
      { type: 'claim', square: 6 },
      { type: 'pause' },
      { type: 'concede' },
    ] as const) {
      two.send(message);
      await expect.poll(() => two.seen.some(isConceded)).toBe(true);
      two.seen.length = 0;
    }
  });

  it('brings a player who dropped back to a match that is over', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'concede' });
    await two.waitFor(isConceded);

    two.close();
    const back = await join(room, 'b');

    expect((await back.waitFor(isWelcome)).conceded?.by).toBe(0);
  });
});

describe('the rematch (PLAY-10)', () => {
  it('settles on one code when both players press inside a round trip', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'rematch', code: 'easy-aaa' });
    two.send({ type: 'rematch', code: 'easy-bbb' });

    await expect.poll(() => one.seen.some(isRematch)).toBe(true);
    await expect.poll(() => two.seen.some(isRematch)).toBe(true);

    // Both screens move to the same board; minting one each is the failure that cannot be
    // recovered from.
    expect(one.seen.filter(isRematch).at(-1)?.code).toBe(two.seen.filter(isRematch).at(-1)?.code);
  });

  it('broadcasts to the sender as well, so the screen that pressed moves itself', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    await join(room, 'b');

    one.send({ type: 'rematch', code: 'easy-aaa' });

    expect((await one.waitFor(isRematch)).code).toBe('easy-aaa');
  });

  it('is carried by a welcome, so a player who dropped is sent after the others', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    two.close();
    one.send({ type: 'rematch', code: 'easy-aaa' });
    await one.waitFor(isRematch);

    const back = await join(room, 'b');
    expect((await back.waitFor(isWelcome)).rematch).toBe('easy-aaa');
  });

  it('is taken from a conceded room, since that is the finished match it is for', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'concede' });
    await two.waitFor(isConceded);

    two.send({ type: 'rematch', code: 'easy-aaa' });
    expect((await one.waitFor(isRematch)).code).toBe('easy-aaa');
  });

  it('is refused while the room is paused, for the reason a claim is', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    const two = await join(room, 'b');

    one.send({ type: 'pause' });
    await two.waitFor(isPause);

    two.send({ type: 'rematch', code: 'easy-aaa' });
    await new Promise((wake) => setTimeout(wake, 300));

    expect(two.seen.some(isRematch)).toBe(false);
  });

  it('refuses a code that is not shaped like one, which it would repeat verbatim', async () => {
    const room = nextRoom();
    const one = await join(room, 'a');
    await join(room, 'b');

    one.socket.send(JSON.stringify({ type: 'rematch', code: '../../etc/passwd' }));
    await new Promise((wake) => setTimeout(wake, 300));

    expect(one.seen.some(isRematch)).toBe(false);
  });
});
