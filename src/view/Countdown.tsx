import styles from './Match.module.css';

/**
 * Five seconds, counting down where the board goes (PLAY-8). The numeral is keyed on the
 * count, so every second is a new element animating to rest; the count is read off the wall
 * clock five times a second, so a number turns within a fifth of a second of its beat.
 */
export function Countdown({ left }: { readonly left: number }) {
  return (
    <section className={styles.panel} id="countdown" data-count={left}>
      <h2 className={styles.head}>Get ready</h2>
      <span className={styles.count}>
        <span className={styles.beat} key={left}>
          {left}
        </span>
      </span>
      <p className={styles.line}>Both of you are counting. The board opens at zero.</p>
    </section>
  );
}
