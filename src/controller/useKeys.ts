/**
 * The board plays from the keyboard (UX-16): arrows move a cursor, Space crosses, Enter
 * plants, and `x` and `f` do the same two things for anybody who prefers a letter.
 *
 * The cursor is drawn only after the keyboard has been used, so a pointer player never sees
 * it. This is worth having for its own sake, and it is also what lets a browser spec plant a
 * flower without timing a double-tap.
 */
import { useCallback, useEffect, useState } from 'react';

export interface Keys {
  /** Where the cursor is, or null until a key has been pressed. */
  readonly cursor: number | null;
}

export function useKeys(
  size: number,
  handlers: { cross: (index: number) => void; plant: (index: number) => void },
  active: boolean,
): Keys {
  const [cursor, setCursor] = useState<number | null>(null);

  const move = useCallback(
    (byRow: number, byColumn: number) => {
      setCursor((at) => {
        if (at === null) return 0;
        const row = Math.min(size - 1, Math.max(0, Math.floor(at / size) + byRow));
        const column = Math.min(size - 1, Math.max(0, (at % size) + byColumn));
        return row * size + column;
      });
    },
    [size],
  );

  useEffect(() => {
    if (!active) return;

    const onKey = (event: KeyboardEvent) => {
      // The board's keys are the page's own, and a focused control keeps its keys: Enter on
      // **Hint** presses Hint and plants nothing. Exempting fields alone, as this did at
      // first, let an arrow key put the cursor on the board and every button's Enter
      // thereafter plant a flower under it.
      const target = event.target as HTMLElement | null;
      if (
        target !== null &&
        target !== document.body &&
        target.closest('button, a, input, textarea, select, [role="menu"], dialog') !== null
      ) {
        return;
      }

      switch (event.key) {
        case 'ArrowUp':
          move(-1, 0);
          break;
        case 'ArrowDown':
          move(1, 0);
          break;
        case 'ArrowLeft':
          move(0, -1);
          break;
        case 'ArrowRight':
          move(0, 1);
          break;
        case ' ':
        case 'x':
        case 'X':
          if (cursor !== null) handlers.cross(cursor);
          break;
        case 'Enter':
        case 'f':
        case 'F':
          if (cursor !== null) handlers.plant(cursor);
          break;
        default:
          return;
      }

      event.preventDefault();
    };

    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [active, cursor, handlers, move]);

  return { cursor };
}
