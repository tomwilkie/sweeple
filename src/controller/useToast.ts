/** A line that says what just happened and then goes away, for Share and the developer menu. */
import { useCallback, useEffect, useRef, useState } from 'react';

const SHOWS_FOR_MS = 2_400;

export function useToast(): { message: string | null; say: (message: string) => void } {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((next: string) => {
    setMessage(next);
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), SHOWS_FOR_MS);
  }, []);

  useEffect(() => () => void (timer.current !== null && clearTimeout(timer.current)), []);

  return { message, say };
}
