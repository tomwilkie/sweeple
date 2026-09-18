import styles from './DevMenu.module.css';

export interface DevMenuProps {
  readonly code: string;
  readonly canStepBack: boolean;
  /** Why the button is dead, when it is. A match is the reason that has a reason. */
  readonly why: string | null;
  readonly onStepBack: () => void;
  readonly onClose: () => void;
}

/** With the menu shut there is nothing of it in the page; the App renders it or does not. */
export function DevMenu({ code, canStepBack, why, onStepBack, onClose }: DevMenuProps) {
  return (
    <aside className={styles.panel} id="dev-menu" aria-label="Developer menu">
      <p className={styles.head}>Developer</p>
      <p className={styles.why}>Board {code}</p>
      {why === null ? null : <p className={styles.why}>{why}</p>}
      <div className={styles.row}>
        <button
          type="button"
          className={styles.button}
          id="dev-step-back"
          disabled={!canStepBack}
          onClick={onStepBack}
        >
          Step back
        </button>
        <button type="button" className={styles.button} id="dev-close" onClick={onClose}>
          Close
        </button>
      </div>
    </aside>
  );
}
