import styles from './Match.module.css';
import { clock } from './messages.ts';
import type { Ending, Progress } from '../model/progress.ts';

export interface FinishProps {
  readonly result: 'won' | 'lost' | 'drawn';
  readonly how: Ending;
  readonly progress: Progress;
}

const VERDICTS = { won: 'You win', lost: 'They win', drawn: 'A draw' } as const;

/** A finished match takes the panel's full width, with the winner as the first thing in it. */
export function Finish({ result, how, progress }: FinishProps) {
  const under =
    how === 'cleared'
      ? `${progress.flowers.you} to ${progress.flowers.them} · ${clock(progress.seconds)}`
      : how === 'conceded'
        ? result === 'won'
          ? 'They gave up'
          : 'You gave up'
        : result === 'won'
          ? 'They ran out of lives'
          : 'You ran out of lives';

  return (
    <div className={styles.finish} id="finish" data-result={result} data-how={how}>
      <p className={styles.verdict}>{VERDICTS[result]}</p>
      <p className={styles.how}>{under}</p>
    </div>
  );
}
