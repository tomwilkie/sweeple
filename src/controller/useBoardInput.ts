/**
 * Every gesture that starts on the board (UX-1, UX-2): one tap to cross, two to plant, a drag
 * to paint a line of crosses, and a right-click to plant in one gesture on a desktop.
 *
 * The first tap is applied at once rather than held for the double-tap window, so a cross
 * feels instant and a plant costs nothing over a cross; what the window decides is only
 * whether the cross stays.
 */
import { useCallback, useRef } from 'react';
import { paintPath } from './paintPath.ts';

/** The original's window. A second tap inside it turns the cross the first made into a flower. */
export const DOUBLE_TAP_MS = 280;

/** How far a pointer moves before it is a drag rather than a tap. */
export const DRAG_SLOP_PX = 8;

export interface BoardInput {
  readonly onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
  readonly onPointerMove: (event: React.PointerEvent<HTMLElement>) => void;
  readonly onPointerUp: (event: React.PointerEvent<HTMLElement>) => void;
  readonly onContextMenu: (event: React.MouseEvent<HTMLElement>) => void;
}

export interface BoardHandlers {
  /** A tap on a square, or on a clue, which the caller tells apart. */
  readonly tap: (index: number) => void;
  /** The second tap of a double-tap, inside the window and on the same square. */
  readonly plant: (index: number) => void;
  /**
   * The run of squares a paint-drag has just covered. It is a run rather than a square
   * because the caller has one thing to say about the whole of it: in a match the crosses a
   * stroke lays down travel as one message (PLAY-5).
   */
  readonly paint: (run: readonly number[]) => void;
}

/** The square a pointer event landed on, read off the tile's own `data-index`. */
function squareUnder(event: { target: EventTarget | null }): number | null {
  const tile = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-index]');
  if (!tile) return null;
  const index = Number(tile.dataset['index']);
  return Number.isInteger(index) ? index : null;
}

function squareAt(x: number, y: number): number | null {
  const under = document.elementFromPoint(x, y);
  return under === null ? null : squareUnder({ target: under });
}

export function useBoardInput(handlers: BoardHandlers, size: number): BoardInput {
  const gesture = useRef<{
    index: number;
    x: number;
    y: number;
    dragging: boolean;
    painted: number | null;
  } | null>(null);
  const lastTap = useRef<{ index: number; at: number } | null>(null);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      // Right-click plants in one gesture; `onContextMenu` is what stops the menu appearing.
      if (event.button === 2) {
        const index = squareUnder(event);
        if (index !== null) handlers.plant(index);
        return;
      }
      if (event.button !== 0) return;

      const index = squareUnder(event);
      if (index === null) return;

      event.currentTarget.setPointerCapture?.(event.pointerId);
      gesture.current = {
        index,
        x: event.clientX,
        y: event.clientY,
        dragging: false,
        painted: null,
      };

      const previous = lastTap.current;
      const isSecond =
        previous !== null &&
        previous.index === index &&
        event.timeStamp - previous.at < DOUBLE_TAP_MS;

      if (isSecond) {
        handlers.plant(index);
        lastTap.current = null;
      } else {
        handlers.tap(index);
        lastTap.current = { index, at: event.timeStamp };
      }
    },
    [handlers],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      const current = gesture.current;
      if (current === null) return;

      if (!current.dragging) {
        const moved = Math.hypot(event.clientX - current.x, event.clientY - current.y);
        if (moved < DRAG_SLOP_PX) return;
        current.dragging = true;
        current.painted = current.index;
        // A drag that began as a tap has already crossed its first square, and a drag is not
        // a double-tap: forget the tap so the next one starts a fresh window.
        lastTap.current = null;
      }

      const index = squareAt(event.clientX, event.clientY);
      if (index === null || index === current.painted) return;

      // The gap between two pointer events is walked square by square, so a fast drag
      // collects every square on the way rather than dropping the ones it jumped.
      const run = current.painted === null ? [index] : paintPath(current.painted, index, size);
      handlers.paint(run);
      current.painted = index;
    },
    [handlers, size],
  );

  const onPointerUp = useCallback((event: React.PointerEvent<HTMLElement>) => {
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    gesture.current = null;
  }, []);

  const onContextMenu = useCallback((event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault();
  }, []);

  return { onPointerDown, onPointerMove, onPointerUp, onContextMenu };
}
