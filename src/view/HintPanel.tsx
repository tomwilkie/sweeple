import styles from './HintPanel.module.css';
import type { HintView } from '../model/hint.ts';

export interface HintPanelProps {
  readonly hint: HintView;
  readonly onNext: () => void;
  readonly onClose: () => void;
}

/** A hint in two stages: the nudge, then the answer. **Next** takes the second (UX-15). */
export function HintPanel({ hint, onNext, onClose }: HintPanelProps) {
  return (
    <aside className={styles.panel} id="hint" data-stage={hint.stage} aria-live="polite">
      <p className={styles.text}>{hint.text}</p>
      <div className={styles.row}>
        <button type="button" className={styles.button} id="hint-close" onClick={onClose}>
          Got it
        </button>
        {hint.stage === 1 ? (
          <button
            type="button"
            className={styles.button}
            id="hint-next"
            data-primary="true"
            onClick={onNext}
          >
            Next
          </button>
        ) : null}
      </div>
    </aside>
  );
}
