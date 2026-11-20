import { memo } from 'react';
import styles from './Board.module.css';
import { clueIsDone } from '../model/game.ts';
import type { HintView } from '../model/hint.ts';
import type { GameState, Mark, Owner, Puzzle, TheirMark } from '../model/types.ts';
import type { Flash } from '../controller/useFlash.ts';

/** A flower: a ring of eight petals on a dark centre, drawn rather than typed. */
function Flower() {
  return (
    <svg className={styles.mark} viewBox="0 0 100 100" aria-hidden="true">
      <g className={styles.petals}>
        {Array.from({ length: 8 }, (_, petal) => {
          const angle = (petal * Math.PI) / 4;
          return (
            <ellipse
              key={petal}
              cx={50 + Math.cos(angle) * 26}
              cy={50 + Math.sin(angle) * 26}
              rx={17}
              ry={12}
              transform={`rotate(${(petal * 180) / 4} ${50 + Math.cos(angle) * 26} ${50 + Math.sin(angle) * 26})`}
            />
          );
        })}
      </g>
      <circle className={styles.centre} cx="50" cy="50" r="14" />
    </svg>
  );
}

/** A cross: two strokes, so it scales with the tile and reads the same in both themes. */
function Cross() {
  return (
    <svg className={styles.mark} viewBox="0 0 100 100" aria-hidden="true">
      <g className={styles.cross}>
        <line x1="26" y1="26" x2="74" y2="74" />
        <line x1="74" y1="26" x2="26" y2="74" />
      </g>
    </svg>
  );
}

interface TileProps {
  readonly index: number;
  readonly kind: 'clue' | 'square';
  readonly value: number | null;
  readonly done: boolean;
  readonly mark: Mark;
  readonly owner: Owner | null;
  readonly flash: Flash['kind'] | null;
  readonly hint: 'clue' | 'target' | 'pivot' | null;
  readonly ghost: Mark | null;
  /** Their cross, or the square a mistake of theirs was made on. Null where you have a mark. */
  readonly theirs: TheirMark | null;
  readonly bloom: boolean;
  readonly cursor: boolean;
  readonly diagonal: number;
  readonly label: string;
}

/**
 * Every piece of a tile's state is a `data-` attribute. CSS module class names are hashed, so
 * the browser specs need something stable to hold on to.
 */
const Tile = memo(function Tile(props: TileProps) {
  const shown = props.ghost ?? props.mark;

  return (
    <div
      className={styles.tile}
      id={`square-${props.index}`}
      data-index={props.index}
      data-kind={props.kind}
      {...(props.value === null ? {} : { 'data-value': props.value })}
      {...(props.kind === 'clue' ? { 'data-done': String(props.done) } : {})}
      {...(props.kind === 'square'
        ? { 'data-mark': props.mark === 'unknown' ? 'none' : props.mark }
        : {})}
      {...(props.owner === null ? {} : { 'data-owner': props.owner })}
      {...(props.flash === null ? {} : { 'data-flash': props.flash })}
      {...(props.hint === null ? {} : { 'data-hint': props.hint })}
      {...(props.theirs === null ? {} : { 'data-theirs': props.theirs })}
      {...(props.bloom ? { 'data-bloom': 'true' } : {})}
      {...(props.cursor ? { 'data-cursor': 'true' } : {})}
      style={{ '--diagonal': props.diagonal } as React.CSSProperties}
      role="gridcell"
      aria-label={props.label}
    >
      {props.kind === 'clue' ? <span className={styles.number}>{props.value}</span> : null}
      {shown === 'flower' ? <Flower /> : null}
      {shown === 'cross' || props.theirs !== null ? <Cross /> : null}
    </div>
  );
});

export interface BoardProps {
  readonly puzzle: Puzzle;
  readonly state: GameState;
  readonly flash: Flash | null;
  readonly hint: HintView | null;
  readonly cursor: number | null;
  readonly cleared: boolean;
  /** The other player's crosses and mistakes, by square (PLAY-5). */
  readonly theirMarks: Readonly<Record<number, TheirMark>>;
  /** The square whose flower is blooming, which the tile carries for the duration (UX-6). */
  readonly bloom: number | null;
  readonly handlers: {
    readonly onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
    readonly onPointerMove: (event: React.PointerEvent<HTMLElement>) => void;
    readonly onPointerUp: (event: React.PointerEvent<HTMLElement>) => void;
    readonly onContextMenu: (event: React.MouseEvent<HTMLElement>) => void;
  };
}

function labelFor(
  kind: 'clue' | 'square',
  value: number | null,
  mark: Mark,
  theirs: TheirMark | null,
): string {
  if (kind === 'clue') return `Clue ${value}`;
  if (mark === 'flower') return 'Flower';
  if (mark === 'cross') return 'Crossed';
  if (theirs === 'mistake') return 'Their mistake';
  if (theirs === 'cross') return 'Crossed by them';
  return 'Blank square';
}

export function Board({
  puzzle,
  state,
  flash,
  hint,
  cursor,
  cleared,
  theirMarks,
  bloom,
  handlers,
}: BoardProps) {
  const ghosts = new Map(hint?.targets.map(({ index, mark }) => [index, mark]) ?? []);
  const hintClues = new Set(hint?.clues ?? []);
  const size = puzzle.size;

  const tile = (index: number) => {
    const cell = puzzle.cells[index]!;
    const kind = cell.kind;
    const value = cell.kind === 'clue' ? cell.value : null;
    const mark = state.marks[index] ?? 'unknown';
    const ghost = mark === 'unknown' ? (ghosts.get(index) ?? null) : null;
    // Their working shows through only where the square is still blank on your board:
    // your own mark and a hint's ghost both sit on top of it (PLAY-5).
    const theirs =
      kind === 'square' && mark === 'unknown' && ghost === null
        ? (theirMarks[index] ?? null)
        : null;

    return (
      <Tile
        key={index}
        index={index}
        kind={kind}
        value={value}
        done={cell.kind === 'clue' && clueIsDone(puzzle, state, index)}
        mark={mark}
        owner={state.owners[index] ?? null}
        flash={flash?.index === index ? flash.kind : null}
        hint={
          hintClues.has(index)
            ? 'clue'
            : hint?.pivot === index
              ? 'pivot'
              : ghost !== null
                ? 'target'
                : null
        }
        ghost={ghost}
        theirs={theirs}
        bloom={bloom === index}
        cursor={cursor === index}
        diagonal={Math.floor(index / size) + (index % size)}
        label={labelFor(kind, value, mark, theirs)}
      />
    );
  };

  return (
    <div
      className={styles.board}
      id="board"
      role="grid"
      aria-label="The board"
      // The board takes focus itself and names the tile under the keyboard's cursor, so the
      // cursor the arrows move is the cursor a screen reader follows (UX-16).
      tabIndex={0}
      {...(cursor === null ? {} : { 'aria-activedescendant': `square-${cursor}` })}
      data-size={size}
      data-cleared={String(cleared)}
      // `minmax(0, 1fr)` rather than `1fr`: a bare `1fr` is `minmax(auto, 1fr)`, and that
      // `auto` lets a tile's own content set a floor under its track. Eight tracks that each
      // refuse to go below their content are eight tracks wider than the board holding them.
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      {...handlers}
    >
      {/* Rows for the screen reader, which a grid of cells without them cannot place; they
          are `display: contents`, so the tiles stay items of the board's own grid. */}
      {Array.from({ length: size }, (_, row) => (
        <div key={row} role="row" className={styles.row}>
          {Array.from({ length: size }, (_, column) => tile(row * size + column))}
        </div>
      ))}
    </div>
  );
}
