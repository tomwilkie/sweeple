import styles from './Match.module.css';

export interface PausedProps {
  readonly byYou: boolean;
  /** Whether there is another player, which is the whole of what the panel says differently. */
  readonly inMatch: boolean;
  readonly canResume: boolean;
  readonly onResume: () => void;
}

/**
 * A panel of the board's own height stands where the board was, so the page does not jump
 * when the board goes and comes back (PLAY-9, PLAY-17).
 *
 * The hiding is real: the board is not rendered at all while a pause is on, so there are no
 * clues in the page for the player who paused to read out of devtools while the other one is
 * away from the screen. On your own the same panel stands there, since a board left on the
 * screen is a board still being read.
 */
export function Paused({ byYou, inMatch, canResume, onResume }: PausedProps) {
  return (
    <section
      className={styles.panel}
      id="paused"
      data-paused-by={byYou ? 'you' : 'them'}
      data-can-resume={String(canResume)}
    >
      <h2 className={styles.head}>Paused</h2>
      <p className={styles.line}>
        {!inMatch
          ? 'You paused the board.'
          : byYou
            ? 'You paused the match.'
            : 'The other player paused the match.'}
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
