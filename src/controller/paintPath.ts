/**
 * The run of squares a drag crossed (UX-2).
 *
 * Pointer events arrive at whatever rate the browser feels like, so a fast drag reports two
 * squares that are nowhere near each other and the squares between them are never named. This
 * walks the gap square by square — a Bresenham line between the last square and this one — so
 * a stroke collects every square on the way rather than dropping the ones it jumped.
 *
 * It is pure arithmetic over grid coordinates and is tested on its own, because a bug in it
 * shows up as "sometimes a square is missed", which is the hardest kind to catch in a browser.
 */

/** The squares from one to another, inclusive at both ends, in the order the drag crossed them. */
export function paintPath(from: number, to: number, size: number): number[] {
  if (from === to) return [from];

  let row = Math.floor(from / size);
  let column = from % size;
  const lastRow = Math.floor(to / size);
  const lastColumn = to % size;

  const stepRow = Math.sign(lastRow - row);
  const stepColumn = Math.sign(lastColumn - column);
  const spanRow = Math.abs(lastRow - row);
  const spanColumn = Math.abs(lastColumn - column);

  let error = spanColumn - spanRow;
  const crossed = [from];

  // Bounded by the span rather than by `while (true)`: a pointer that reports a square off the
  // board would otherwise spin.
  for (let step = 0; step < spanRow + spanColumn + 1; step += 1) {
    if (row === lastRow && column === lastColumn) break;

    const doubled = error * 2;
    if (doubled > -spanRow) {
      error -= spanRow;
      column += stepColumn;
    }
    if (doubled < spanColumn) {
      error += spanColumn;
      row += stepRow;
    }

    crossed.push(row * size + column);
  }

  return crossed;
}
