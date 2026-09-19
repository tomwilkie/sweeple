/**
 * The fold from the relay's log to everything a match wants to know: who owns which flower,
 * how many lives each player has left, whether the board is cleared and whether a player is
 * out (PLAY-6).
 *
 * Three rules in it are worth naming, and each is the reason it is a fold rather than a
 * running tally kept beside the socket.
 */
import { isCleared } from './verdict.ts';
import { LIVES, type Event, type Seat } from './wire.ts';
import { MAX_LIVES, type Owner, type Puzzle, type TheirMark } from './types.ts';

/** What the log comes to, read against this client's own board. */
export interface MatchReading {
  readonly owners: Readonly<Record<number, Owner>>;
  /** The other player's crosses and the squares their mistakes were made on (PLAY-5). */
  readonly theirMarks: Readonly<Record<number, TheirMark>>;
  readonly mistakes: Readonly<Record<Owner, number>>;
  /** The next sequence number expected. The caller asks again from here after a gap. */
  readonly seq: number;
  /** Whether a hole in the sequence stopped the fold short of the log's end. */
  readonly gap: boolean;
  readonly cleared: boolean;
  /** Whoever has spent every life, which ends the match for both players. */
  readonly out: Owner | null;
}

function ownerOf(seat: Seat, mine: Seat): Owner {
  return seat === mine ? 'you' : 'them';
}

/**
 * Folds the log. Events are taken in sequence order from zero, and **a gap stops the fold**
 * rather than being skipped: a hole would silently lose whoever owned the flowers inside it,
 * so the caller sees the sequence fall short and asks again from there.
 */
export function foldMatch(puzzle: Puzzle, events: readonly Event[], mine: Seat): MatchReading {
  const byNumber = [...events].sort((a, b) => a.seq - b.seq);
  const owners: Record<number, Owner> = {};
  const theirMarks: Record<number, TheirMark> = {};
  const mistakes: Record<Owner, number> = { you: 0, them: 0 };

  const isSquare = (square: number): boolean => puzzle.cells[square]?.kind === 'square';

  let seq = 0;
  let gap = false;

  for (const event of byNumber) {
    if (event.seq < seq) continue;
    if (event.seq > seq) {
      gap = true;
      break;
    }

    seq = event.seq + 1;
    const owner = ownerOf(event.seat, mine);

    // Switched on rather than fallen through, so an event kind a later relay adds advances
    // the sequence and is otherwise ignored, instead of being read as a claim (ARCH-5).
    switch (event.kind) {
      case 'mistake':
        mistakes[owner] += 1;
        // Where a mistake of theirs was made is a mark on your board too (PLAY-5); a relay
        // that predates the field sends none, and then there is nothing to draw.
        if (owner === 'them' && event.square !== undefined && isSquare(event.square)) {
          theirMarks[event.square] = 'mistake';
        }
        continue;

      case 'cross':
        // Their notes, not yours: your own crosses are already on your board, and the relay
        // hands your event back like any other.
        if (owner !== 'them') continue;
        for (const square of event.squares) {
          if (!isSquare(square)) continue;
          // A mistake of theirs outlives a cross laid over it, since the two say different
          // things about the same square and the mistake is the one that cost a life.
          if (event.on) theirMarks[square] ??= 'cross';
          else delete theirMarks[square];
        }
        continue;

      case 'claim':
        // **A claim the solution says is not a flower still advances the sequence and plants
        // nothing**, because refusing to would wedge the fold on one bad event for ever — and
        // because that is the whole of what a lying client can do (ARCH-4): its claim reaches
        // the log, and this screen checks it against the board and draws nothing.
        if (!puzzle.solution[event.square]) continue;
        if (!isSquare(event.square)) continue;
        owners[event.square] ??= owner;
        continue;

      default:
        continue;
    }
  }

  // **The third mistake ends the match in the fold, not in the relay.** Both screens read it
  // from the same log and land on the same verdict, and a rejoin replays the mistakes and
  // lands there too.
  const out: Owner | null = mistakes.you >= LIVES ? 'you' : mistakes.them >= LIVES ? 'them' : null;

  return {
    owners,
    theirMarks,
    mistakes,
    seq,
    gap,
    cleared: isCleared(puzzle, owners),
    out,
  };
}

/** The relay's own count of lives and the game's are the same number, and this says so. */
export function livesAgree(): boolean {
  return LIVES === MAX_LIVES;
}

/** Whether the match has ended, from the fold alone. */
export function matchOver(reading: MatchReading): boolean {
  return reading.cleared || reading.out !== null;
}

/**
 * Whether the board may be shown. **This is the whole of the reveal rule** (PLAY-8): two
 * players on the roster, or any event in the log. The relay keeps a seat for good, so its
 * roster only ever grows, which is what makes this survive a locked phone and a reload; the
 * log is the second way in, for the case where the roster is not to hand but flowers have
 * plainly been planted.
 */
export function matchOpen(seats: readonly Seat[], events: readonly Event[]): boolean {
  return seats.length >= 2 || events.length > 0;
}

/** Whether a player still has lives, for a screen that wants to say so before the fold does. */
export function livesLeft(reading: MatchReading, who: Owner): number {
  return Math.max(0, LIVES - reading.mistakes[who]);
}
