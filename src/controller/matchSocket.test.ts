// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MatchSocket, playerId, relayUrl, type Connection } from './matchSocket.ts';
import type { ServerMessage } from '../model/wire.ts';

/**
 * A socket the test drives: no browser, no relay, just the events a real one fires. It
 * implements the part of `WebSocket` the class calls by name, so a renamed method fails here.
 */
class FakeSocket implements Pick<WebSocket, 'readyState' | 'send' | 'close'> {
  static last: FakeSocket | null = null;
  static opened: string[] = [];

  readyState: WebSocket['readyState'] = 0;
  sent: string[] = [];
  #listeners = new Map<string, ((event: unknown) => void)[]>();

  constructor(url: string) {
    FakeSocket.last = this;
    FakeSocket.opened.push(url);
  }

  addEventListener(kind: string, listener: (event: unknown) => void): void {
    this.#listeners.set(kind, [...(this.#listeners.get(kind) ?? []), listener]);
  }

  send(text: string): void {
    if (this.readyState !== 1) throw new Error('not open');
    this.sent.push(text);
  }

  close(): void {
    this.readyState = 3;
  }

  fire(kind: string, event: unknown = {}): void {
    if (kind === 'open') this.readyState = 1;
    if (kind === 'close') this.readyState = 3;
    for (const listener of this.#listeners.get(kind) ?? []) listener(event);
  }
}

function build() {
  FakeSocket.last = null;
  FakeSocket.opened = [];
  const seen: ServerMessage[] = [];
  const states: Connection[] = [];

  const socket = new MatchSocket({
    url: 'ws://relay.test/easy-1/room?player=me',
    onMessage: (message) => seen.push(message),
    onConnection: (state) => states.push(state),
    open: (url) => new FakeSocket(url) as unknown as WebSocket,
  });

  return { socket, seen, states, fake: () => FakeSocket.last! };
}

// The reconnecting specs run on fake timers; every spec gets the real ones back.
afterEach(() => {
  vi.useRealTimers();
});

describe('the match socket', () => {
  it('opens on the url it is given and says it is connecting', () => {
    const { states } = build();

    expect(FakeSocket.opened).toEqual(['ws://relay.test/easy-1/room?player=me']);
    expect(states).toEqual(['connecting']);
  });

  it('hands every message through, parsed', () => {
    const { seen, fake } = build();
    fake().fire('open');
    fake().fire('message', { data: '{"type":"players","seats":[0,1]}' });

    expect(seen).toEqual([{ type: 'players', seats: [0, 1] }]);
  });

  it('ignores a frame that will not parse, rather than throwing into the socket', () => {
    const { seen, fake } = build();
    fake().fire('open');
    fake().fire('message', { data: 'not json' });
    fake().fire('message', { data: new ArrayBuffer(2) });

    expect(seen).toEqual([]);
  });

  it('holds a message sent before the socket opened, and sends it in order after', () => {
    const { socket, fake } = build();

    socket.send({ type: 'claim', square: 6 });
    socket.send({ type: 'claim', square: 9 });
    expect(fake().sent).toEqual([]);

    fake().fire('open');

    expect(fake().sent).toEqual(['{"type":"claim","square":6}', '{"type":"claim","square":9}']);
  });

  it('reconnects after a drop, with a backoff', () => {
    vi.useFakeTimers();
    const { states, fake } = build();
    fake().fire('open');
    fake().fire('close');

    expect(states).toEqual(['connecting', 'open', 'closed']);
    expect(FakeSocket.opened).toHaveLength(1);

    vi.advanceTimersByTime(500);
    expect(FakeSocket.opened).toHaveLength(2);

    // The second wait is longer than the first, so a relay that is down is not hammered.
    FakeSocket.last!.fire('close');
    vi.advanceTimersByTime(500);
    expect(FakeSocket.opened).toHaveLength(2);
    vi.advanceTimersByTime(500);
    expect(FakeSocket.opened).toHaveLength(3);
  });

  it('starts the backoff again after a connection that worked', () => {
    vi.useFakeTimers();
    const { fake } = build();
    fake().fire('open');
    fake().fire('close');
    vi.advanceTimersByTime(500);

    FakeSocket.last!.fire('open');
    FakeSocket.last!.fire('close');
    vi.advanceTimersByTime(500);

    expect(FakeSocket.opened).toHaveLength(3);
  });

  it('holds a message the socket refused, and sends it on the next connection', () => {
    vi.useFakeTimers();
    const { socket, fake } = build();
    fake().fire('open');

    // Open as far as the socket says, but throwing: a connection that has gone without the
    // close event having landed yet. Nothing is lost to it.
    fake().send = () => {
      throw new Error('gone');
    };
    socket.send({ type: 'claim', square: 6 });

    fake().fire('close');
    vi.advanceTimersByTime(500);
    fake().fire('open');

    expect(fake().sent).toEqual(['{"type":"claim","square":6}']);
  });

  it('shrugs off an error event, since the close after it is where the retry lives', () => {
    const { states, fake } = build();
    fake().fire('open');

    expect(() => fake().fire('error')).not.toThrow();
    expect(states).toEqual(['connecting', 'open']);
  });

  it('closes without complaint when the socket has already gone', () => {
    const { socket, fake } = build();
    fake().close = () => {
      throw new Error('already gone');
    };

    expect(() => socket.close()).not.toThrow();
  });

  it('stops reconnecting once it is closed for good', () => {
    vi.useFakeTimers();
    const { socket, fake } = build();
    fake().fire('open');
    socket.close();
    fake().fire('close');

    vi.advanceTimersByTime(60_000);

    expect(FakeSocket.opened).toHaveLength(1);
  });
});

describe('the player id', () => {
  function store(): Storage {
    const held = new Map<string, string>();
    return {
      get length() {
        return held.size;
      },
      clear: () => held.clear(),
      getItem: (key) => held.get(key) ?? null,
      key: (index) => [...held.keys()][index] ?? null,
      removeItem: (key) => void held.delete(key),
      setItem: (key, value) => void held.set(key, value),
    };
  }

  it('is the same for one room twice, which is what wins a dropped seat back', () => {
    const kept = store();

    expect(playerId('room1', kept)).toBe(playerId('room1', kept));
  });

  it('is different per room, so two tabs on two boards are two players', () => {
    const kept = store();

    expect(playerId('room1', kept)).not.toBe(playerId('room2', kept));
  });

  it('still mints one where the store is blocked, at the cost of the seat', () => {
    expect(playerId('room1', null)).toMatch(/^[0-9a-z]+$/);
  });
});

describe('relayUrl', () => {
  it('names the room by the board and the room together', () => {
    expect(relayUrl('7k3qz', 'hard-c28w2', 'me', 'wss://relay.example')).toBe(
      'wss://relay.example/hard-c28w2/7k3qz?player=me',
    );
  });

  it('survives a trailing slash on the relay it was told about', () => {
    expect(relayUrl('r', 'easy-1', 'me', 'wss://relay.example/')).toBe(
      'wss://relay.example/easy-1/r?player=me',
    );
  });

  it('escapes a player id, since it goes in a query', () => {
    expect(relayUrl('r', 'easy-1', 'a b&c', 'wss://x')).toBe('wss://x/easy-1/r?player=a%20b%26c');
  });

  it.each([
    ['nothing', undefined],
    ['an empty string', ''],
  ])('falls back to the page’s own origin when the build was told %s', (_, base) => {
    // Which is what `wrangler dev` gives you, and what a page served beside the relay wants.
    expect(relayUrl('r', 'easy-1', 'me', base)).toBe('ws://localhost:3000/easy-1/r?player=me');
  });
});
