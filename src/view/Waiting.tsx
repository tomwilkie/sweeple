import styles from './Match.module.css';
import type { Connection } from '../controller/matchSocket.ts';

export interface WaitingProps {
  readonly connection: Connection;
  readonly link: string;
  readonly shareLabel: string;
  readonly onShare: () => void;
  readonly onPlayAlone: () => void;
}

/**
 * A match keeps its board out of sight until the second player joins, and there is nothing of
 * the board to draw while it does (PLAY-8). What the waiting player gets instead is the
 * invite, big and selectable, with the button that sends it — since sending the link is the
 * only thing that ends the wait.
 *
 * The connecting, room-full and disconnected cases live here too, because all of them are "you
 * cannot play yet" and the difference is one line of copy.
 */
export function Waiting({ connection, link, shareLabel, onShare, onPlayAlone }: WaitingProps) {
  const lines: Record<Connection, { head: string; line: string }> = {
    connecting: { head: 'Connecting…', line: 'Finding the room.' },
    open: {
      head: 'Waiting for the other player',
      line: 'Send them this link. It carries the board and the room together, so joining is opening it.',
    },
    closed: {
      head: 'Disconnected',
      line: 'Trying the relay again. Your flowers are safe: the match comes back where it was.',
    },
    full: { head: 'This room is full', line: 'Two players are already on this board.' },
  };

  const { head, line } = lines[connection];

  return (
    <section className={styles.panel} id="waiting" data-connection={connection}>
      <h2 className={styles.head}>{head}</h2>
      <p className={styles.line}>{line}</p>

      {connection === 'open' ? (
        <>
          <p className={styles.link} id="invite">
            {link}
          </p>
          <div className={styles.row}>
            <button type="button" className={styles.button} id="waiting-share" onClick={onShare}>
              {shareLabel}
            </button>
          </div>
        </>
      ) : null}

      <div className={styles.row}>
        <button
          type="button"
          className={styles.button}
          data-quiet="true"
          id="play-alone"
          onClick={onPlayAlone}
        >
          Play this board on your own
        </button>
      </div>
    </section>
  );
}
