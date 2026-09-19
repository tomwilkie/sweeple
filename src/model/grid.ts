/**
 * The geometry of a board: which cells touch which. Computed once per size, because the
 * solver asks for a cell's neighbours in its innermost loop and a board's size never changes
 * while it is being solved.
 */

const cache = new Map<number, readonly (readonly number[])[]>();

/** The row a cell is in. */
export function rowOf(index: number, size: number): number {
  return Math.floor(index / size);
}

/** The column a cell is in. */
export function columnOf(index: number, size: number): number {
  return index % size;
}

/** The index of the cell at a row and a column. */
export function indexOf(row: number, column: number, size: number): number {
  return row * size + column;
}

/** Whether a row and a column land on the board. */
export function onBoard(row: number, column: number, size: number): boolean {
  return row >= 0 && column >= 0 && row < size && column < size;
}

/**
 * The eight cells around every cell of a board of this size, in index order, clipped at the
 * edges. The array is shared, so callers must not write to it.
 */
export function neighbours(size: number): readonly (readonly number[])[] {
  const known = cache.get(size);
  if (known) return known;

  const built: number[][] = [];

  for (let index = 0; index < size * size; index += 1) {
    const row = rowOf(index, size);
    const column = columnOf(index, size);
    const around: number[] = [];

    for (let dRow = -1; dRow <= 1; dRow += 1) {
      for (let dColumn = -1; dColumn <= 1; dColumn += 1) {
        if (dRow === 0 && dColumn === 0) continue;
        if (!onBoard(row + dRow, column + dColumn, size)) continue;
        around.push(indexOf(row + dRow, column + dColumn, size));
      }
    }

    built.push(around);
  }

  cache.set(size, built);
  return built;
}

/**
 * Whether two cells are close enough to share a neighbour. Two clues more than two rows or
 * two columns apart see nothing in common, so the two-clue techniques can stop before they
 * build either neighbourhood.
 */
export function withinReach(a: number, b: number, size: number): boolean {
  return (
    Math.abs(rowOf(a, size) - rowOf(b, size)) <= 2 &&
    Math.abs(columnOf(a, size) - columnOf(b, size)) <= 2
  );
}
