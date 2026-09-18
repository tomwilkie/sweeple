/**
 * The hidden developer menu (ARCH-6), and the two ways into it.
 *
 * **Ctrl+Alt+D**, read off `event.code` rather than `event.key`, because holding Alt rewrites
 * `key` on several layouts. And **five taps on the wordmark inside two seconds**, for the
 * phone, where the bugs worth screenshotting happen.
 *
 * The window is measured from the first tap of the five, so drumming slowly never adds up to
 * the gesture. The handler counts `pointerdown` from the primary button only and never calls
 * `preventDefault`, so the wordmark is left doing what a wordmark does.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/** How many taps, and how long they have to land in. */
export const TAPS_WANTED = 5;
export const TAP_WINDOW_MS = 2_000;

export function useDevMenu(): {
  open: boolean;
  close: () => void;
  onWordmarkPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
} {
  const [open, setOpen] = useState(false);
  const taps = useRef<{ from: number; count: number } | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.altKey && event.code === 'KeyD') {
        event.preventDefault();
        setOpen((wasOpen) => !wasOpen);
      }
    };

    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const onWordmarkPointerDown = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;

    const now = event.timeStamp;
    const run = taps.current;
    const counting = run !== null && now - run.from < TAP_WINDOW_MS ? run : { from: now, count: 0 };
    counting.count += 1;
    taps.current = counting;

    if (counting.count >= TAPS_WANTED) {
      taps.current = null;
      setOpen(true);
    }
  }, []);

  return { open, close: useCallback(() => setOpen(false), []), onWordmarkPointerDown };
}
