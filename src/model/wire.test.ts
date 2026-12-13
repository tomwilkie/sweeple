import { describe, expect, it } from 'vitest';
import { LIVES, isGridCode, isSquare, parseClientMessage, roomPath } from './wire.ts';
import { MAX_LIVES } from './types.ts';

/** A cross naming every square of the biggest board, which is as long as one may be. */
const EVERY_SQUARE = Array.from({ length: 64 }, (_, square) => square);

// These guards are the only thing between a hostile client and the event log, so they get a
// suite of their own rather than being trusted because the types say so. They are read through
// `parseClientMessage`, which is what the relay calls on every frame.
describe('parseClientMessage', () => {
  it.each([
    ['a claim', { type: 'claim', square: 0 }],
    ['a mistake', { type: 'mistake', square: 0 }],
    ['a cross going on', { type: 'cross', squares: [0], on: true }],
    ['a cross coming off', { type: 'cross', squares: [3, 4, 5], on: false }],
    [
      'a cross of every square on the biggest board',
      { type: 'cross', squares: EVERY_SQUARE, on: true },
    ],
    ['a pause', { type: 'pause' }],
    ['a resume', { type: 'resume' }],
    ['a concession', { type: 'concede' }],
    ['a rematch', { type: 'rematch', code: 'hard-c28w2' }],
    // Refusing it would cost a client that predates the square a life it had already spent.
    ['a mistake that names no square (ARCH-5)', { type: 'mistake' }],
  ])('reads %s off the wire', (_, message) => {
    expect(parseClientMessage(JSON.stringify(message))).toEqual(message);
  });

  it.each([
    ['what will not parse', '{oh no'],
    ['an empty frame', ''],
    ['null', 'null'],
    ['a number', '3'],
    ['a string', '"claim"'],
    ['an array', '[1,2,3]'],
    ['a boolean', 'true'],
    ['a message it has never heard of', '{"type":"drop-the-database"}'],
    ['a claim with no square', '{"type":"claim"}'],
    ['a claim whose square is not one', '{"type":"claim","square":64}'],
    ['a mistake whose square is not one', '{"type":"mistake","square":"here"}'],
    ['a cross that names no squares', '{"type":"cross","squares":[],"on":true}'],
    ['a cross whose squares are not a list', '{"type":"cross","squares":7,"on":true}'],
    ['a cross naming a square that is not one', '{"type":"cross","squares":[-1],"on":true}'],
    // A bound, so that a hostile client cannot flood the log with indices.
    [
      'a cross longer than the biggest board has squares',
      JSON.stringify({ type: 'cross', squares: [...EVERY_SQUARE, 0], on: true }),
    ],
    ['a cross that does not say whether it goes on', '{"type":"cross","squares":[0]}'],
    ['a cross whose direction is not a boolean', '{"type":"cross","squares":[0],"on":"yes"}'],
    ['a rematch whose code is not one', '{"type":"rematch","code":"nope"}'],
  ])('returns null for %s, rather than throwing into the socket', (_, raw) => {
    expect(parseClientMessage(raw)).toBeNull();
  });

  it('returns null for a frame that is not text', () => {
    expect(parseClientMessage(new ArrayBuffer(4))).toBeNull();
  });
});

describe('isSquare', () => {
  it.each([0, 63])('takes %s, which is on the biggest board the game deals', (square) => {
    expect(isSquare(square)).toBe(true);
  });

  it.each([-1, 64, 1.5, '3', null, undefined])('refuses %s', (square) => {
    expect(isSquare(square)).toBe(false);
  });
});

describe('isGridCode', () => {
  it.each(['easy-0', 'hard-c28w2', 'expert-1z141z3', 'medium-ya'])(
    'takes %s, a code the game mints',
    (code) => {
      expect(isGridCode(code)).toBe(true);
    },
  );

  it.each([
    ['an empty string', ''],
    ['a word', 'nope'],
    ['a level with no seed', 'hard-'],
    ['a seed with no level', '-c28w2'],
    ['a space for the dash', 'hard c28w2'],
    ['a code with a room on it, which the relay never repeats', 'hard-c28w2/7k3qz'],
    ['a number', 42],
  ])('refuses %s', (_, code) => {
    expect(isGridCode(code)).toBe(false);
  });
});

describe('roomPath', () => {
  it('names a room by the board and the room together', () => {
    expect(roomPath('hard-c28w2', '7k3qz')).toBe('hard-c28w2/7k3qz');
  });
});

describe('the relay’s count of lives', () => {
  it('is the same number as the game’s, said twice because wire.ts imports nothing', () => {
    expect(LIVES).toBe(MAX_LIVES);
  });
});
