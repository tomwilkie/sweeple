import { describe, expect, it } from 'vitest';
import { formatCode, formatLocation, isRoom, newRoom, parseCode, parseLocation } from './code.ts';
import { LEVELS } from './difficulties.ts';
import { mulberry32 } from './rng.ts';

describe('a board code', () => {
  it('reads as a level and a seed in base 36', () => {
    // The code the design record uses throughout, and the seed it stands for.
    expect(formatCode({ level: 'hard', seed: 20_260_226 })).toBe('hard-c28w2');
    expect(formatCode({ level: 'easy', seed: 0 })).toBe('easy-0');
  });

  it.each(LEVELS)('round-trips every level', (level) => {
    for (const seed of [0, 1, 42, 1234567, 0xffffffff]) {
      expect(parseCode(formatCode({ level, seed }))).toEqual({ level, seed });
    }
  });

  it('reads a bare code, a fragment and a whole URL alike', () => {
    const wanted = { level: 'medium' as const, seed: 1234 };

    expect(parseCode('medium-ya')).toEqual(wanted);
    expect(parseCode('#medium-ya')).toEqual(wanted);
    expect(parseCode('https://sweeple.cmp.mov/#medium-ya')).toEqual(wanted);
    expect(parseCode('  medium-ya  ')).toEqual(wanted);
  });

  it('takes a code however it is cased, since a player may retype one', () => {
    expect(parseCode('HARD-C28W2')).toEqual(parseCode('hard-c28w2'));
  });

  it('refuses anything that is not a code, rather than dealing something else', () => {
    for (const rubbish of ['', 'hard', 'hard-', '-c28w2', 'wicked-c28w2', 'hard c28w2', '#']) {
      expect(parseCode(rubbish)).toBeNull();
    }
  });

  it('refuses a seed too big for the 32 bits the generator seeds from', () => {
    expect(parseCode('hard-zzzzzzzzzz')).toBeNull();
  });
});

describe('the room on the end of a code', () => {
  it('round-trips beside the board', () => {
    const location = { code: { level: 'expert' as const, seed: 99 }, room: '7k3qz' };

    expect(formatLocation(location)).toBe('expert-2r/7k3qz');
    expect(parseLocation('expert-2r/7k3qz')).toEqual(location);
  });

  it('leaves the room out when there is not one, so no room means no socket', () => {
    expect(formatLocation({ code: { level: 'easy', seed: 1 }, room: null })).toBe('easy-1');
    expect(parseLocation('easy-1')?.room).toBeNull();
  });

  it('reads the board and ignores a room that is not shaped like one', () => {
    expect(parseLocation('easy-1/nope-this-is-not')).toEqual({
      code: { level: 'easy', seed: 1 },
      room: null,
    });
  });

  it('survives a trailing slash', () => {
    expect(parseLocation('easy-1/')).toEqual({ code: { level: 'easy', seed: 1 }, room: null });
  });

  it('knows a room code by its shape', () => {
    expect(isRoom('7k3qz')).toBe(true);
    expect(isRoom('7k3q')).toBe(false);
    expect(isRoom('7k3qzz')).toBe(false);
    expect(isRoom(undefined)).toBe(false);
  });
});

describe('newRoom', () => {
  it('makes a code of the shape the parser takes back', () => {
    const room = newRoom(mulberry32(7));

    expect(isRoom(room)).toBe(true);
    expect(parseLocation(`easy-1/${room}`)?.room).toBe(room);
  });

  it('makes different rooms from different draws', () => {
    const rng = mulberry32(7);

    expect(newRoom(rng)).not.toBe(newRoom(rng));
  });
});
