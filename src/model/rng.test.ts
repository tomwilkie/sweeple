import { describe, expect, it } from 'vitest';
import { below, mulberry32, pick, shuffle } from './rng.ts';

describe('mulberry32', () => {
  it('gives the same sequence for the same seed, which is the whole of a board code', () => {
    const first = Array.from({ length: 8 }, mulberry32(12345));
    const second = Array.from({ length: 8 }, mulberry32(12345));

    expect(first).toEqual(second);
  });

  it('gives different sequences for different seeds', () => {
    expect(Array.from({ length: 8 }, mulberry32(1))).not.toEqual(
      Array.from({ length: 8 }, mulberry32(2)),
    );
  });

  it('stays inside [0, 1)', () => {
    const rng = mulberry32(7);
    for (let draw = 0; draw < 2000; draw += 1) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('treats a seed the same however it is signed, since it is one 32-bit word', () => {
    expect(mulberry32(-1)()).toBe(mulberry32(0xffffffff)());
  });
});

describe('below', () => {
  it('stays inside the bound and reaches both ends of it', () => {
    const rng = mulberry32(3);
    const seen = new Set<number>();

    for (let draw = 0; draw < 500; draw += 1) {
      const value = below(4, rng);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(4);
      seen.add(value);
    }

    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('pick', () => {
  it('returns one of the items', () => {
    const items = ['a', 'b', 'c'];
    expect(items).toContain(pick(items, mulberry32(11)));
  });

  it('throws rather than handing back undefined, which a caller would plant on a board', () => {
    expect(() => pick([], mulberry32(1))).toThrow(/nothing to pick from/);
  });
});

describe('shuffle', () => {
  it('leaves the argument alone', () => {
    const items = [1, 2, 3, 4, 5];
    shuffle(items, mulberry32(5));

    expect(items).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps every item exactly once', () => {
    const items = Array.from({ length: 30 }, (_, index) => index);
    const shuffled = shuffle(items, mulberry32(9));

    expect([...shuffled].sort((a, b) => a - b)).toEqual(items);
  });

  it('shuffles the same way for the same seed', () => {
    const items = Array.from({ length: 30 }, (_, index) => index);

    expect(shuffle(items, mulberry32(4))).toEqual(shuffle(items, mulberry32(4)));
  });

  it('moves something, so that a shuffled board is not the board it started as', () => {
    const items = Array.from({ length: 30 }, (_, index) => index);

    expect(shuffle(items, mulberry32(4))).not.toEqual(items);
  });
});
