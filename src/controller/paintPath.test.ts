import { describe, expect, it } from 'vitest';
import { paintPath } from './paintPath.ts';

describe('paintPath', () => {
  it('names one square when the drag has not left it', () => {
    expect(paintPath(5, 5, 8)).toEqual([5]);
  });

  it('names both squares of a step to a neighbour', () => {
    expect(paintPath(0, 1, 8)).toEqual([0, 1]);
  });

  it('fills in a fast drag along a row, which is the case that drops squares', () => {
    expect(paintPath(0, 5, 8)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('fills in a fast drag down a column', () => {
    expect(paintPath(0, 32, 8)).toEqual([0, 8, 16, 24, 32]);
  });

  it('fills in a diagonal', () => {
    expect(paintPath(0, 27, 8)).toEqual([0, 9, 18, 27]);
  });

  it('walks backwards as readily as forwards', () => {
    expect(paintPath(5, 0, 8)).toEqual([5, 4, 3, 2, 1, 0]);
    expect(paintPath(27, 0, 8)).toEqual([27, 18, 9, 0]);
  });

  it('never skips a square, however shallow the slope', () => {
    // Seven columns across and one row down: every column on the way is named once.
    const crossed = paintPath(0, 15, 8);

    expect(crossed[0]).toBe(0);
    expect(crossed.at(-1)).toBe(15);
    expect(new Set(crossed).size).toBe(crossed.length);
    for (let index = 1; index < crossed.length; index += 1) {
      const step = Math.abs(crossed[index]! - crossed[index - 1]!);
      // One square along, or one row on, or one of each.
      expect([1, 7, 8, 9]).toContain(step);
    }
  });

  it('stays on the board for every pair of squares on one', () => {
    const size = 8;
    for (let from = 0; from < size * size; from += 7) {
      for (let to = 0; to < size * size; to += 5) {
        const crossed = paintPath(from, to, size);

        expect(crossed[0]).toBe(from);
        expect(crossed.at(-1)).toBe(to);
        for (const square of crossed) {
          expect(square).toBeGreaterThanOrEqual(0);
          expect(square).toBeLessThan(size * size);
        }
      }
    }
  });
});
