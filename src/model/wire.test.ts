import { describe, expect, it } from 'vitest';
import {
  LIVES,
  MAX_CROSS_SQUARES,
  areSquares,
  isClientMessage,
  isGridCode,
  isSquare,
  parseClientMessage,
  roomPath,
} from './wire.ts';
import { MAX_LIVES } from './types.ts';

// These guards are the only thing between a hostile client and the event log, so they get a
// suite of their own rather than being trusted because the types say so.
describe('isClientMessage', () => {
  it('takes every message the relay answers', () => {
    for (const message of [
      { type: 'claim', square: 0 },
      { type: 'mistake', square: 0 },
      { type: 'cross', squares: [0], on: true },
      { type: 'cross', squares: [3, 4, 5], on: false },
      { type: 'pause' },
      { type: 'resume' },
      { type: 'concede' },
      { type: 'rematch', code: 'hard-c28w2' },
    ]) {
      expect(isClientMessage(message), JSON.stringify(message)).toBe(true);
    }
  });

  it('refuses a message it has never heard of', () => {
    expect(isClientMessage({ type: 'drop-the-database' })).toBe(false);
  });

  it('refuses anything that is not an object', () => {
    for (const rubbish of [null, undefined, 3, 'claim', [], true]) {
      expect(isClientMessage(rubbish)).toBe(false);
    }
  });

  it('refuses a claim whose square is not one', () => {
    for (const square of [-1, 64, 1.5, '3', null, undefined, NaN, Infinity]) {
      expect(isClientMessage({ type: 'claim', square })).toBe(false);
    }
  });

  it('takes a mistake from a client that predates the square it was made on (ARCH-5)', () => {
    // Refusing it would cost that client a life it had already spent.
    expect(isClientMessage({ type: 'mistake' })).toBe(true);
  });

  it('refuses a mistake whose square is not one', () => {
    expect(isClientMessage({ type: 'mistake', square: 64 })).toBe(false);
    expect(isClientMessage({ type: 'mistake', square: 'here' })).toBe(false);
  });

  it('refuses a cross that names no squares, or squares that are not ones', () => {
    for (const squares of [[], [64], [-1], [1.5], ['3'], 7, null, undefined]) {
      expect(isClientMessage({ type: 'cross', squares, on: true }), JSON.stringify(squares)).toBe(
        false,
      );
    }
  });

  it('refuses a cross that does not say whether it goes on or comes off', () => {
    expect(isClientMessage({ type: 'cross', squares: [0] })).toBe(false);
    expect(isClientMessage({ type: 'cross', squares: [0], on: 'yes' })).toBe(false);
  });

  it('refuses a rematch whose code is not shaped like one', () => {
    for (const code of ['', 'nope', 'hard-', '-c28w2', 'hard c28w2', 'hard-c28w2/room', 42]) {
      expect(isClientMessage({ type: 'rematch', code })).toBe(false);
    }
  });
});

describe('parseClientMessage', () => {
  it('reads a message off the wire', () => {
    expect(parseClientMessage('{"type":"claim","square":7}')).toEqual({ type: 'claim', square: 7 });
  });

  it('returns null for what will not parse, rather than throwing into the socket', () => {
    expect(parseClientMessage('{oh no')).toBeNull();
    expect(parseClientMessage('')).toBeNull();
  });

  it('returns null for something that parses but is not a message', () => {
    expect(parseClientMessage('[1,2,3]')).toBeNull();
    expect(parseClientMessage('"hello"')).toBeNull();
  });

  it('returns null for a frame that is not text', () => {
    expect(parseClientMessage(new ArrayBuffer(4))).toBeNull();
  });
});

describe('isSquare', () => {
  it('takes every index on the biggest board the game deals', () => {
    expect(isSquare(0)).toBe(true);
    expect(isSquare(63)).toBe(true);
  });

  it('refuses anything off it', () => {
    expect(isSquare(64)).toBe(false);
    expect(isSquare(-1)).toBe(false);
  });
});

describe('areSquares', () => {
  it('takes a stroke that names every square of the biggest board', () => {
    expect(areSquares(Array.from({ length: MAX_CROSS_SQUARES }, (_, square) => square))).toBe(true);
  });

  it('refuses a list longer than a board has squares, so the log cannot be flooded', () => {
    expect(areSquares(Array.from({ length: MAX_CROSS_SQUARES + 1 }, () => 0))).toBe(false);
  });
});

describe('isGridCode', () => {
  it('takes the codes the game mints', () => {
    for (const code of ['easy-0', 'hard-c28w2', 'expert-1z141z3', 'medium-ya']) {
      expect(isGridCode(code), code).toBe(true);
    }
  });

  it('refuses a code with a room on it, which the relay never repeats', () => {
    expect(isGridCode('hard-c28w2/7k3qz')).toBe(false);
  });
});

describe('roomPath', () => {
  it('names a room by the board and the room together', () => {
    expect(roomPath('hard-c28w2', '7k3qz')).toBe('hard-c28w2/7k3qz');
  });

  it('gives a new board a different room, which is why a rematch has to travel', () => {
    expect(roomPath('hard-c28w2', '7k3qz')).not.toBe(roomPath('hard-zzz', '7k3qz'));
  });
});

describe('the relay’s count of lives', () => {
  it('is the same number as the game’s, said twice because wire.ts imports nothing', () => {
    expect(LIVES).toBe(MAX_LIVES);
  });
});
