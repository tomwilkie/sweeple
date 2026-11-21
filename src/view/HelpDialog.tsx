import { useEffect, useRef, useState } from 'react';
import styles from './HelpDialog.module.css';
import { REFUSED_CODE } from './messages.ts';

export interface HelpDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly code: string;
  readonly onOpenCode: (text: string) => boolean;
}

export function HelpDialog({ open, onClose, code, onOpenCode }: HelpDialogProps) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const head = useRef<HTMLHeadingElement | null>(null);
  const [typed, setTyped] = useState('');
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (open && !element.open) {
      element.showModal();
      // `showModal` focuses the first field it finds, which is the code field, and a focused
      // field raises a phone's keyboard over the rules the dialog opened to show. The heading
      // takes the focus instead: the first thing read is the title (UX-21).
      head.current?.focus();
    }
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog className={styles.dialog} id="help" ref={dialog} onClose={onClose}>
      <div className={styles.body}>
        <h2 className={styles.head} ref={head} tabIndex={-1}>
          How to play
        </h2>

        <ul className={styles.rules}>
          <li>
            <strong>One tap crosses a square, two plant a flower.</strong> Planting is the move that
            can cost a life, so it takes the deliberate gesture. On a desktop, right-click plants in
            one.
          </li>
          <li>A clue says how many flowers stand in the eight squares around it.</li>
          <li>
            A cross is a note and costs nothing, ever. A flower on an empty square costs a life, and
            turns into a cross.
          </li>
          <li>Tap a clue that has all its flowers to cross the squares left around it.</li>
          <li>Drag across the board to paint a line of crosses.</li>
          <li>
            From the keyboard: arrows move a cursor, Space crosses, Enter plants. Every board can be
            solved by reasoning alone — no board ever asks for a guess.
          </li>
        </ul>

        <p className={styles.label}>
          This board is <span className={styles.code}>{code}</span>
        </p>

        <form
          className={styles.field}
          onSubmit={(event) => {
            event.preventDefault();
            const opened = onOpenCode(typed);
            setRefused(!opened);
            if (opened) {
              setTyped('');
              onClose();
            }
          }}
        >
          <input
            className={styles.input}
            id="code-field"
            value={typed}
            placeholder="Open a board by its code"
            aria-label="Open a board by its code"
            aria-invalid={refused}
            {...(refused ? { 'aria-describedby': 'code-refused' } : {})}
            onChange={(event) => {
              setTyped(event.target.value);
              setRefused(false);
            }}
          />
          <button type="submit" className={styles.button}>
            Open
          </button>
        </form>
        {refused ? (
          <p className={styles.refused} id="code-refused" role="alert">
            {REFUSED_CODE}
          </p>
        ) : null}

        <button type="button" className={styles.close} onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
