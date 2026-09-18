/**
 * The theme toggle (UX-4). It cycles through three states rather than flipping between two,
 * so "let the machine decide" stays reachable.
 *
 * The device setting is an external source, so it is read through `useSyncExternalStore` like
 * the wall clock, rather than copied into state and reconciled in an effect.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export type ThemeChoice = 'system' | 'light' | 'dark';

const KEY = 'sweeple:theme';
const ORDER: readonly ThemeChoice[] = ['system', 'light', 'dark'];

const QUERY = '(prefers-color-scheme: dark)';

function subscribeToDevice(listener: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

function remembered(): ThemeChoice {
  try {
    const stored = localStorage.getItem(KEY);
    return ORDER.includes(stored as ThemeChoice) ? (stored as ThemeChoice) : 'system';
  } catch {
    return 'system';
  }
}

export function useTheme(): {
  choice: ThemeChoice;
  /** What the choice comes to once the device has had its say. */
  resolved: 'light' | 'dark';
  cycle: () => void;
} {
  const [choice, setChoice] = useState<ThemeChoice>(remembered);

  const deviceIsDark = useSyncExternalStore(
    subscribeToDevice,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );

  const resolved = choice === 'system' ? (deviceIsDark ? 'dark' : 'light') : choice;

  useEffect(() => {
    const root = document.documentElement;
    if (choice === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', choice);

    root.style.colorScheme = resolved;
    try {
      localStorage.setItem(KEY, choice);
    } catch {
      // A blocked store costs the player their choice next visit and nothing else.
    }
  }, [choice, resolved]);

  const cycle = useCallback(() => {
    setChoice((current) => ORDER[(ORDER.indexOf(current) + 1) % ORDER.length]!);
  }, []);

  return { choice, resolved, cycle };
}
