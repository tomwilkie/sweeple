/**
 * One menu behaviour, out of one hook, so that New game and Share open, close and read alike.
 * It opens on its first item and the arrows, Home and End walk the items, which is what
 * `role="menu"` promises a keyboard; it closes on Escape and on a pointerdown anywhere outside,
 * and hands focus back to the trigger.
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

    const items = () => [
      ...(menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []),
    ];
    items()[0]?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
        return;
      }

      const list = items();
      if (list.length === 0) return;
      if (!(event.target instanceof Node) || !menuRef.current?.contains(event.target)) return;

      const at = list.findIndex((item) => item === document.activeElement);
      let next: number;
      switch (event.key) {
        case 'ArrowDown':
          next = at < 0 ? 0 : (at + 1) % list.length;
          break;
        case 'ArrowUp':
          next = at < 0 ? list.length - 1 : (at - 1 + list.length) % list.length;
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = list.length - 1;
          break;
        default:
          return;
      }

      event.preventDefault();
      list[next]?.focus();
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
