/**
 * One menu behaviour, out of one hook, so that New game and Share open, close and read alike.
 * It closes on Escape and on a pointerdown anywhere outside, and hands focus back to the
 * trigger, which is what a menu owes a keyboard.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export interface Menu {
  readonly open: boolean;
  readonly toggle: () => void;
  readonly close: () => void;
  readonly triggerRef: React.RefObject<HTMLButtonElement | null>;
  readonly menuRef: React.RefObject<HTMLDivElement | null>;
}

export function useMenu(): Menu {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => {
    setOpen((wasOpen) => {
      if (wasOpen) triggerRef.current?.focus();
      return false;
    });
  }, []);

  const toggle = useCallback(() => setOpen((wasOpen) => !wasOpen), []);

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };

    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, close]);

  return { open, toggle, close, triggerRef, menuRef };
}
