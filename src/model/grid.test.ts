import { describe, expect, it } from 'vitest';
import { columnOf, indexOf, neighbours, onBoard, rowOf, withinReach } from './grid.ts';

describe('the grid', () => {
  it('turns an index into a row and a column and back', () => {
    expect(rowOf(13, 4)).toBe(3);
    expect(columnOf(13, 4)).toBe(1);
    expect(indexOf(3, 1, 4)).toBe(13);
  });

  it.each([
    [0, 0, true],
    [3, 3, true],
    [-1, 0, false],
    [0, 4, false],
  ])('knows whether row %i, column %i is on a 4×4: %s', (row, column, on) => {
    expect(onBoard(row, column, 4)).toBe(on);
  });
});

describe('neighbours', () => {
  it('gives a cell in the middle all eight, in index order', () => {
    // On a 4×4, cell 5 sits at row 1, column 1.
    expect(neighbours(4)[5]).toEqual([0, 1, 2, 4, 6, 8, 9, 10]);
  });

  it('clips at a corner', () => {
    expect(neighbours(4)[0]).toEqual([1, 4, 5]);
    expect(neighbours(4)[15]).toEqual([10, 11, 14]);
  });

  it('clips at an edge', () => {
    expect(neighbours(4)[1]).toEqual([0, 2, 4, 5, 6]);
  });

  it('is symmetric: if a sees b then b sees a', () => {
    const all = neighbours(6);
    const oneWay = all.flatMap((around, index) =>
      around.filter((other) => !all[other]!.includes(index)).map((other) => [index, other]),
    );

    expect(oneWay).toEqual([]);
  });

  it('hands back the same array for a size it has already worked out', () => {
    expect(neighbours(8)).toBe(neighbours(8));
  });
});

describe('withinReach', () => {
  it('holds for two cells that can share a neighbour', () => {
    // Two columns apart on a 6×6: cell 0 and cell 2 both see cell 1.
    expect(withinReach(0, 2, 6)).toBe(true);
  });

  it('fails for two cells that cannot, which is what lets a two-clue rule stop early', () => {
    expect(withinReach(0, 3, 6)).toBe(false);
    expect(withinReach(0, 18, 6)).toBe(false);
  });
});
