import styles from './Actions.module.css';
import { VERDICTS } from './messages.ts';
import type { Verdict } from '../model/types.ts';

export interface ActionsProps {
  /** Hint on your own and Pause in a match, never both (PLAY-9, PLAY-11). */
  readonly first: {
    readonly label: string;
    readonly onPress: () => void;
    readonly disabled: boolean;
  } | null;
  readonly giveUp: {
    readonly label: string;
    readonly onPress: () => void;
    readonly armed: boolean;
    readonly disabled: boolean;
  };
  /** The one line that says what the last plant came to. */
  readonly verdict: Verdict | null;
}

export function Actions({ first, giveUp, verdict }: ActionsProps) {
  const said = verdict === null ? null : VERDICTS[verdict];

  return (
    <div className={styles.actions} id="actions">
      <div className={styles.row}>
        {first === null ? null : (
          <button
            type="button"
            className={styles.action}
            id="first-action"
            onClick={first.onPress}
            disabled={first.disabled}
          >
            {first.label}
          </button>
        )}
        <button
          type="button"
          className={styles.action}
          id="give-up"
          data-armed={String(giveUp.armed)}
          onClick={giveUp.onPress}
          disabled={giveUp.disabled}
        >
          {giveUp.label}
        </button>
      </div>

      <p
        className={styles.readout}
        id="readout"
        {...(verdict === null ? {} : { 'data-verdict': verdict })}
        role="status"
      >
        {said}
      </p>
    </div>
  );
}
