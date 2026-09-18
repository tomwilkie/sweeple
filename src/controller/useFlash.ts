/**
 * Which square is flashing, and how (UX-18).
 *
 * The flash is computed from the last verdict rather than kept beside it: the reducer hands
 * back a new verdict object for every plant, and this holds nothing but the one it has already
 * seen out. A timer marks the flash spent; it does not carry the verdict around.
 */
import { useEffect, useState } from 'react';
import { flashFor } from '../model/verdict.ts';
import type { GameState } from '../model/types.ts';

/** How long a tile flashes. The wrong-flower shake is 300ms, and the amber matches it. */
export const FLASH_MS = 300;

export interface Flash {
  readonly index: number;
  readonly kind: 'wrong' | 'settled';
}

export function useFlash(verdict: GameState['verdict']): Flash | null {
  const [spent, setSpent] = useState<GameState['verdict']>(null);

  useEffect(() => {
    if (verdict === null || verdict === spent) return;
    const timer = setTimeout(() => setSpent(verdict), FLASH_MS);
    return () => clearTimeout(timer);
  }, [verdict, spent]);

  if (verdict === null || verdict === spent) return null;

  const kind = flashFor(verdict.kind);
  return kind === null ? null : { index: verdict.index, kind };
}
