/**
 * The socket a match runs over: a plain class rather than a hook, so that reconnecting and
 * asking only for what was missed are testable without a browser.
 *
 * It knows nothing of the game. It opens, it reconnects with a backoff, it hands every
 * message to its listener, and it remembers the player id that gets this device its own seat
 * back after a drop. What the messages mean is the model's business.
 */
import type { ClientMessage, ServerMessage } from '../model/wire.ts';

/** How the socket stands, which is one line of copy in the status panel. */
export type Connection = 'connecting' | 'open' | 'closed' | 'full';

const FIRST_RETRY_MS = 500;
const LONGEST_RETRY_MS = 8_000;

export interface MatchSocketOptions {
  readonly url: string;
  readonly onMessage: (message: ServerMessage) => void;
  readonly onConnection: (state: Connection) => void;
  /** Injectable so the tests can drive a socket of their own. */
  readonly open?: (url: string) => WebSocket;
}

export class MatchSocket {
  #options: MatchSocketOptions;
  #socket: WebSocket | null = null;
  #retryMs = FIRST_RETRY_MS;
  #retry: ReturnType<typeof setTimeout> | null = null;
  #closed = false;
  /** Messages sent before the socket opened, which go out in order when it does. */
  #waiting: ClientMessage[] = [];

  constructor(options: MatchSocketOptions) {
    this.#options = options;
    this.#connect();
  }

  #connect(): void {
    if (this.#closed) return;

    this.#options.onConnection('connecting');
    const socket = (this.#options.open ?? ((url: string) => new WebSocket(url)))(this.#options.url);
    this.#socket = socket;

    socket.addEventListener('open', () => {
      this.#retryMs = FIRST_RETRY_MS;
      this.#options.onConnection('open');
      for (const message of this.#waiting.splice(0)) this.#write(message);
    });

    socket.addEventListener('message', (event: MessageEvent) => {
      if (typeof event.data !== 'string') return;
      try {
        // A client ignores the members of the union it has never heard of, which is what lets
        // a match in flight survive a deploy (ARCH-5).
        this.#options.onMessage(JSON.parse(event.data) as ServerMessage);
      } catch {
        // A frame that will not parse is one the relay did not send.
      }
    });

    socket.addEventListener('close', () => {
      if (this.#closed) return;
      this.#options.onConnection('closed');
      this.#later();
    });

    socket.addEventListener('error', () => {
      // `close` follows, and that is where the retry lives.
    });
  }

  #later(): void {
    if (this.#retry !== null) clearTimeout(this.#retry);
    this.#retry = setTimeout(() => this.#connect(), this.#retryMs);
    this.#retryMs = Math.min(LONGEST_RETRY_MS, this.#retryMs * 2);
  }

  #write(message: ClientMessage): void {
    try {
      this.#socket?.send(JSON.stringify(message));
    } catch {
      this.#waiting.push(message);
    }
  }

  /** Sends a message, or holds it until the socket is open. */
  send(message: ClientMessage): void {
    if (this.#socket?.readyState === 1) this.#write(message);
    else this.#waiting.push(message);
  }

  /** How many messages are waiting for the socket to open, for the test that holds them. */
  get waiting(): number {
    return this.#waiting.length;
  }

  close(): void {
    this.#closed = true;
    if (this.#retry !== null) clearTimeout(this.#retry);
    try {
      this.#socket?.close();
    } catch {
      // Already gone.
    }
  }
}

/**
 * This device's id for a room. It is what gets a player their own seat back after a drop, so
 * it is kept rather than minted per connection — and it is per room, so two tabs on two
 * boards are two players rather than one fighting itself.
 */
export function playerId(room: string, store: Storage | null): string {
  const key = `sweeple:player:${room}`;

  try {
    const known = store?.getItem(key);
    if (known !== null && known !== undefined && known !== '') return known;
  } catch {
    // A blocked store costs a rejoining player their seat, and nothing else.
  }

  const minted = Math.random().toString(36).slice(2, 12);
  try {
    store?.setItem(key, minted);
  } catch {
    // As above.
  }

  return minted;
}

/** Where the relay answers. Unset, the page falls back to its own origin. */
export function relayUrl(room: string, code: string, player: string, base?: string): string {
  const origin =
    base !== undefined && base !== ''
      ? base
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;

  return `${origin.replace(/\/+$/, '')}/${code}/${room}?player=${encodeURIComponent(player)}`;
}
