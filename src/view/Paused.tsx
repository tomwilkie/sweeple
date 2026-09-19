import styles from './Match.module.css';

export interface PausedProps {
  readonly byYou: boolean;
  readonly canResume: boolean;
  readonly onResume: () => void;
}

/**
 * A panel of the board's own height stands where the board was, so the page does not jump
 * when the board goes and comes back (PLAY-9).
 *
 * The hiding is real: the board is not rendered at all while a pause is on, so there are no
 * clues in the page for the player who paused to read out of devtools while the other one is
 * away from the screen.
 */
export function Paused({ byYou, canResume, onResume }: PausedProps) {
  return (
    <section
      className={styles.panel}
      id="paused"
      data-paused-by={byYou ? 'you' : 'them'}
      data-can-resume={String(canResume)}
    >
      <h2 className={styles.head}>Paused</h2>
      <p className={styles.line}>
        {byYou ? 'You paused the match.' : 'The other player paused the match.'}
      </p>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.button}
          id="resume"
          disabled={!canResume}
          onClick={onResume}
        >
          Resume
        </button>
      </div>
      {canResume ? null : (
        <p className={styles.line}>
          Only the player who paused can start it again, until the pause has run two minutes.
        </p>
      )}
    </section>
  );
}
