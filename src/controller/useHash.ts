/**
 * The fragment of the page's URL, which is where the board code lives.
 *
 * A link opened in a tab already running the game arrives as a fragment change rather than a
 * page load, so `hashchange` is what switches boards.
 */
import { useCallback, useSyncExternalStore } from 'react';

function subscribe(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

export function useHash(): { hash: string; setHash: (to: string) => void } {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash.replace(/^#/, ''),
    () => '',
  );

  const setHash = useCallback((to: string) => {
    if (window.location.hash.replace(/^#/, '') === to) return;
    // `replaceState` rather than assigning to `location.hash`: moving to a new board is not a
    // place in the history somebody wants the back button to walk through.
    window.history.replaceState(null, '', `#${to}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }, []);

  return { hash, setHash };
}
