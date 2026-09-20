import styles from './Actions.module.css';
import { VERDICTS } from './messages.ts';
import type { Verdict } from '../model/types.ts';

/** A button in the row: what pressing it does, and whether it can be pressed. */
export interface ActionButton {
  readonly onPress: () => void;
  readonly disabled: boolean;
}

export interface ActionsProps {
  /** A hint is on your own and never in a match (PLAY-11), so this is null in one. */
  readonly hint: ActionButton | null;
  /** Pause is in both games, and the row makes room for it (PLAY-9, PLAY-17). */
  readonly pause: ActionButton;
  readonly giveUp: ActionButton & { readonly label: string; readonly armed: boolean };
  /** The one line that says what the last plant came to. */
  readonly verdict: Verdict | null;
}

export function Actions({ hint, pause, giveUp, verdict }: ActionsProps) {
  const said = verdict === null ? null : VERDICTS[verdict];

  return (
    <div className={styles.actions} id="actions">
      <div className={styles.row}>
        {hint === null ? null : (
          <button
            type="button"
            className={styles.action}
            id="hint-action"
            onClick={hint.onPress}
            disabled={hint.disabled}
          >
            Hint
          </button>
        )}
        <button
          type="button"
          className={styles.action}
          id="pause"
          onClick={pause.onPress}
          disabled={pause.disabled}
        >
          Pause
        </button>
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
