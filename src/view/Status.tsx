import styles from './Status.module.css';
import { ENDINGS, clock, costLine } from './messages.ts';
import type { Progress } from '../model/progress.ts';
import type { Owner } from '../model/types.ts';
import { MAX_LIVES } from '../model/types.ts';

/** Three small flowers with the spent ones crossed out: a life is a picture of what it cost. */
function Lives({ left }: { readonly left: number }) {
  return (
    <span className={styles.lives} role="img" aria-label={`${left} of ${MAX_LIVES} lives left`}>
      {Array.from({ length: MAX_LIVES }, (_, index) => (
        <svg
          key={index}
          className={styles.life}
          data-spent={String(index >= left)}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="7" fill="var(--gold)" stroke="var(--gold-deep)" />
          {index >= left ? (
            <g stroke="var(--ink-soft)" strokeWidth="2.5" strokeLinecap="round">
              <line x1="5" y1="5" x2="19" y2="19" />
              <line x1="19" y1="5" x2="5" y2="19" />
            </g>
          ) : null}
        </svg>
      ))}
    </span>
  );
}

function Tile({
  who,
  label,
  progress,
}: {
  readonly who: Owner;
  readonly label: string;
  readonly progress: Progress;
}) {
  return (
    <span
      className={styles.tile}
      data-you={String(who === 'you')}
      data-flowers={progress.flowers[who]}
      data-lives={progress.lives[who]}
    >
      {/* A swatch tells two segments apart. On your own there is one, so the tile carries none. */}
      {progress.players === 2 ? <span className={styles.swatch} aria-hidden="true" /> : null}
      <span className={styles.who}>{label}</span>
      <span className={styles.count}>
        {progress.flowers[who]}/{progress.total}
      </span>
      <Lives left={progress.lives[who]} />
    </span>
  );
}

export interface StatusProps {
  readonly progress: Progress;
  /** The relay's own news, which lives here once a match has started. */
  readonly note: string | null;
  /** The banner a finished match takes the panel's full width for (UX-8). */
  readonly finish?: React.ReactNode;
}

export function Status({ progress, note, finish }: StatusProps) {
  const width = (of: number) => `${progress.total === 0 ? 0 : (of / progress.total) * 100}%`;

  return (
    <section
      className={styles.panel}
      id="status"
      data-status={progress.finished ? 'finished' : 'playing'}
      data-players={progress.players}
      {...(progress.how === null ? {} : { 'data-outcome': progress.how })}
      aria-label="Where the board stands"
    >
      {finish ?? (
        <h2 className={styles.head}>
          {progress.how === null ? 'Plant every flower' : ENDINGS[progress.how]}
        </h2>
      )}

      <div
        className={styles.bar}
        data-found={progress.found}
        data-total={progress.total}
        role="img"
        aria-label={`${progress.found} of ${progress.total} flowers planted`}
      >
        {/* Yours is drawn first on both screens, so the same glance reads the same way for
            either player. A player who has planted nothing gets no width at all. */}
        {progress.flowers.you > 0 ? (
          <span
            className={styles.segment}
            data-segment="you"
            data-flowers={progress.flowers.you}
            style={{ width: width(progress.flowers.you) }}
          />
        ) : null}
        {progress.flowers.them > 0 ? (
          <span
            className={styles.segment}
            data-segment="them"
            data-flowers={progress.flowers.them}
            style={{ width: width(progress.flowers.them) }}
          />
        ) : null}
      </div>

      <div className={styles.tiles}>
        <Tile who="you" label={progress.players === 1 ? 'Flowers' : 'You'} progress={progress} />
        {progress.players === 2 ? <Tile who="them" label="Them" progress={progress} /> : null}
        <span className={styles.clock}>{clock(progress.seconds)}</span>
      </div>

      {progress.finished && progress.players === 1 ? (
        <p className={styles.cost}>{costLine(progress)}</p>
      ) : null}
      {note === null ? null : <p className={styles.note}>{note}</p>}
    </section>
  );
}
