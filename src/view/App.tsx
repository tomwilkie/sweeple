import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import styles from './App.module.css';
import { Actions } from './Actions.tsx';
import { Board } from './Board.tsx';
import { Chrome } from './Chrome.tsx';
import { DevMenu } from './DevMenu.tsx';
import { HelpDialog } from './HelpDialog.tsx';
import { HintPanel } from './HintPanel.tsx';
import { GitHubCorner } from './GitHubCorner.tsx';
import { Countdown } from './Countdown.tsx';
import { Finish } from './Finish.tsx';
import { Paused } from './Paused.tsx';
import { shareItemsFor, type ShareItem } from './shareMenu.ts';
import { Status } from './Status.tsx';
import { Waiting } from './Waiting.tsx';
import { ARMED_GIVE_UP, SENT, SHARE_LABELS, TAGLINE } from './messages.ts';
import { formatCode, parseCode } from '../model/code.ts';
import {
  COUNTDOWN_MS,
  canStepBack as canStep,
  clueIsDone,
  countdownLeft,
  crossesAround,
} from '../model/game.ts';
import { hintView } from '../model/hint.ts';
import { progressOf, standing } from '../model/progress.ts';
import { isOpen, isOver, verdictOf } from '../model/verdict.ts';
import type { LevelId } from '../model/types.ts';
import { useBoardInput } from '../controller/useBoardInput.ts';
import { useDevMenu } from '../controller/useDevMenu.ts';
import { useFlash } from '../controller/useFlash.ts';
import { useGame } from '../controller/useGame.ts';
import { useKeys } from '../controller/useKeys.ts';
import { useMenu } from '../controller/useMenu.ts';
import { useTheme } from '../controller/useTheme.ts';
import { useToast } from '../controller/useToast.ts';
import { hasShareSheet, sendLink } from '../controller/share.ts';
import { useMatch, useReducedMotion } from '../controller/useMatch.ts';
import { useRoom } from '../controller/useRoom.ts';
import { OpponentBlooms } from '../controller/opponentBlooms.ts';
import { useWallFifths, useWallSeconds } from '../controller/wallClock.ts';
import type { Event } from '../model/wire.ts';

const REPOSITORY = 'https://github.com/tomwilkie/sweeple';
const SUNFLOWERS = 'https://sunflowersgame.com';

function storeOrNull(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function App() {
  const store = useMemo(() => storeOrNull(), []);
  const game = useGame(store);
  const theme = useTheme();
  const newGameMenu = useMenu();
  const shareMenu = useMenu();
  const toast = useToast();
  const dev = useDevMenu();
  const [helpOpen, setHelpOpen] = useState(false);

  // The clock is read off the wall through an external store, and floored to whole seconds so
  // the snapshot is stable between ticks (UX-12).
  const seconds = useWallSeconds();
  const now = seconds * 1000;

  const loaded = game.loaded;
  const puzzle = loaded?.puzzle ?? null;
  const state = loaded?.history.present ?? null;
  const code = loaded === null ? '' : formatCode(loaded.code);

  const dispatch = game.dispatch;
  const room = useRoom(loaded?.code ?? null, game.newGrid);
  const match = useMatch(code === '' ? null : code, room.room, store);
  const reducedMotion = useReducedMotion();

  // Nothing here is a flag of its own: `waiting` comes out of the relay's roster and the log,
  // and the App derives the rest from it (PLAY-8).
  const inMatch = match !== null;
  const waiting = match?.waiting ?? false;

  // A pause and a concession are the relay's to settle, so the screen applies what it is told
  // rather than what it pressed.
  const pause = match?.pause ?? null;
  const finishedByRelay = (match?.conceded ?? null) !== null;

  // On your own there is no relay to settle a pause, so the reducer holds it and the screen
  // reads it back off the game state rather than keeping a flag beside it (PLAY-17).
  const soloPaused = !inMatch && state !== null && state.pausedBy !== null;

  // The count is read off the wall clock five times a second, so a number turns within a
  // fifth of a second of its beat (PLAY-8).
  const fifths = useWallFifths();
  const counting = state === null ? 0 : countdownLeft(state, fifths * 200);

  // While a game is waiting, paused or counting, the board is not rendered at all: the
  // hiding is real, not a curtain, so there are no clues in the page to read out of devtools
  // (PLAY-8, PLAY-9, PLAY-17).
  const boardHidden = waiting || pause !== null || soloPaused || counting > 0;

  // The other player's flowers land through a clock of their own, read as an external source
  // rather than copied into state (UX-6).
  const blooms = useMemo(() => new OpponentBlooms(), []);
  useEffect(() => () => blooms.stop(), [blooms]);

  const applyEvent = useCallback(
    (event: Event) => {
      const mine = event.seat === (match?.me ?? 0);

      switch (event.kind) {
        case 'mistake':
          dispatch({
            type: 'mistake',
            by: mine ? 'you' : 'them',
            now: Date.now(),
            ...(event.square === undefined ? {} : { square: event.square }),
          });
          return;

        case 'cross':
          // Only theirs: your own crosses went on the board when you made them, and the relay
          // hands your event back like any other (PLAY-5).
          if (mine) return;
          dispatch({ type: 'theirMarks', squares: event.squares, mark: event.on ? 'cross' : null });
          return;

        case 'claim':
          dispatch({
            type: 'claimed',
            index: event.square,
            by: mine ? 'you' : 'them',
            now: Date.now(),
            contested: claimed.current.has(event.square) && !mine,
          });
          return;

        default:
          // An event kind a later relay adds is ignored rather than guessed at (ARCH-5).
          return;
      }
    },
    [dispatch, match?.me],
  );

  // The squares this client has claimed and not yet heard back about, which is the whole of
  // what makes `theirs` a verdict rather than a flower lifted off the screen.
  useEffect(() => {
    if (match === null || match.seat === null) return;
    blooms.offer(match.events, match.seat, match.caughtUpTo, match.relayRoom, {
      land: applyEvent,
      reducedMotion,
    });
  }, [blooms, match, applyEvent, reducedMotion]);

  const bloomState = useSyncExternalStore(blooms.subscribe, blooms.getSnapshot, blooms.getSnapshot);

  const claimed = useRef<Set<number>>(new Set());

  // Held in a ref so that the pointer and keyboard callbacks do not have to be rebuilt on
  // every message the relay sends.
  const matchRef = useRef(match);
  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  // Crosses are the other player's to see as well as yours, so every gesture that lays one
  // down or takes one back says so on the wire (PLAY-5). Only what actually changed is sent:
  // a stroke over squares already crossed is no news.
  const crossed = useCallback((squares: readonly number[], on: boolean) => {
    if (squares.length === 0) return;
    matchRef.current?.send({ type: 'cross', squares: [...squares], on });
  }, []);

  // A faded clue is a button: it crosses every blank square around it (PLAY-13). Both a tap
  // and a plant land on one, so the fill is one callback rather than two that can drift — the
  // squares are read before the dispatch and sent after it, so what lands on the other board
  // is exactly what landed on this one.
  const fillAround = useCallback(
    (index: number) => {
      if (puzzle === null || state === null) return;
      if (!isOpen(puzzle, state) || !clueIsDone(puzzle, state, index)) return;

      const around = crossesAround(puzzle, state.marks, index);
      dispatch({ type: 'fillAround', index });
      crossed(around, true);
    },
    [crossed, dispatch, puzzle, state],
  );

  const tap = useCallback(
    (index: number) => {
      if (puzzle === null || state === null) return;
      if (puzzle.cells[index]?.kind === 'clue') {
        fillAround(index);
        return;
      }
      if (verdictOf(puzzle, state, index) === 'refused') return;

      if (state.marks[index] === 'cross') {
        dispatch({ type: 'clear', index });
        crossed([index], false);
      } else if (state.marks[index] === 'unknown') {
        dispatch({ type: 'cross', index });
        crossed([index], true);
      }
    },
    [crossed, fillAround, dispatch, puzzle, state],
  );

  const plant = useCallback(
    (index: number) => {
      if (puzzle === null || state === null) return;
      if (puzzle.cells[index]?.kind === 'clue') {
        fillAround(index);
        return;
      }

      if (matchRef.current === null) {
        dispatch({ type: 'plant', index, now: Date.now(), relayed: false });
        return;
      }

      // A plant commits nowhere until the relay answers: a square that is a flower is sent
      // rather than drawn, and lands only when an event comes back saying whose it is. That
      // is what makes `theirs` a verdict without ever taking a flower off the screen that had
      // already appeared on it. A mistake is drawn at once, since nobody can contest one.
      const verdict = verdictOf(puzzle, state, index);
      if (verdict === 'planted') {
        claimed.current.add(index);
        matchRef.current.send({ type: 'claim', square: index });
        return;
      }

      dispatch({ type: 'plant', index, now: Date.now(), relayed: true });
      if (verdict === 'wrong') matchRef.current.send({ type: 'mistake', square: index });
    },
    [fillAround, dispatch, puzzle, state],
  );

  const paint = useCallback(
    (run: readonly number[]) => {
      if (puzzle === null || state === null) return;
      // A drag never paints over a flower and never uncrosses: it is for clearing a run of
      // empties in one stroke (UX-2).
      const fresh = run.filter(
        (index) => puzzle.cells[index]?.kind === 'square' && state.marks[index] === 'unknown',
      );
      if (fresh.length === 0) return;

      for (const index of fresh) dispatch({ type: 'cross', index });
      crossed(fresh, true);
    },
    [crossed, dispatch, puzzle, state],
  );

  const handlers = useMemo(() => ({ tap, plant, paint }), [tap, plant, paint]);
  const input = useBoardInput(handlers, puzzle?.size ?? 1);
  const keyHandlers = useMemo(() => ({ cross: tap, plant }), [tap, plant]);
  // The keyboard reaches nothing while the board is out of sight (PLAY-8, PLAY-9).
  const { cursor } = useKeys(
    puzzle?.size ?? 1,
    keyHandlers,
    puzzle !== null && !helpOpen && !boardHidden,
  );

  useEffect(() => {
    if (match === null) return;
    if (pause === null) dispatch({ type: 'resume', now: Date.now() });
    else {
      dispatch({
        type: 'pause',
        by: pause.by === match.me ? 'you' : 'them',
        forMs: pause.forMs,
        now: Date.now(),
      });
    }
  }, [dispatch, pause, match]);

  const conceded = match?.conceded ?? null;
  useEffect(() => {
    if (match === null || conceded === null) return;
    dispatch({
      type: 'giveUp',
      now: Date.now(),
      by: conceded.by === match.me ? 'you' : 'them',
    });
  }, [dispatch, conceded, match]);

  // A rematch settled on the relay moves both screens, the one that pressed nothing included.
  const rematchCode = match?.rematch ?? null;
  const moveTo = room.moveTo;
  useEffect(() => {
    if (rematchCode === null) return;
    const next = parseCode(rematchCode);
    if (next !== null && formatCode(next) !== code) moveTo(next);
  }, [rematchCode, code, moveTo]);

  // The clock is held rather than restarted, and the effect says what it wants every render
  // rather than tracking what it last said — the reducer is idempotent on purpose (PLAY-8).
  // It runs only when the board is on the screen, so the wait, the count and the pause cost
  // neither player: the clock starts at the end of the count on a match opening, and holds
  // where the pause froze it until the count runs out on a resume (PLAY-8, PLAY-9).
  const clockRuns = puzzle !== null && state !== null && !boardHidden && !isOver(puzzle, state);
  useEffect(() => {
    if (puzzle === null) return;
    dispatch({ type: 'clock', running: clockRuns, now: Date.now() });
  }, [dispatch, clockRuns, puzzle]);

  // A count runs the moment the second player joins, and again when a pause lifts. It is
  // local to each screen and deliberately not relayed: each counts on its own clock from the
  // moment it hears the news, which costs exactness and buys a protocol that is a log of
  // flowers and pauses rather than a clock synchroniser.
  //
  // A layout effect, not an effect: the render that learns the match is open has nothing to
  // hide the board behind until this dispatch lands, and an effect runs after that render has
  // been painted. A layout effect runs before, and the re-render it causes is flushed in the
  // same task, so the board is never in the page ahead of its count (PLAY-8).
  const countable = inMatch && !waiting && pause === null && !finishedByRelay;
  useLayoutEffect(() => {
    if (!countable) return;
    dispatch({ type: 'countdown', until: Date.now() + COUNTDOWN_MS });
  }, [dispatch, countable]);

  const flash = useFlash(state?.verdict ?? null);
  const progress = puzzle && state ? progressOf(puzzle, state, now, inMatch ? 2 : 1) : null;
  const result = progress && state ? standing(progress, state) : null;
  const hint = puzzle && state?.hint ? hintView(puzzle, state.hint) : null;

  const finished = progress?.finished ?? false;

  // The first press arms Give up and the label says what the second one does — "Concede the
  // match?" in a match, "Reveal the board?" on your own — and the second does it (PLAY-6,
  // PLAY-15). An armed button never outlives the moment it was pressed in, so a pause, a count
  // and a board that has ended all disarm it.
  const [pressedGiveUp, setPressedGiveUp] = useState(false);
  // Derived rather than cleared in an effect: a pause, a count and a board that has ended all
  // disarm it by being true, and nothing has to remember to say so.
  const armed = pressedGiveUp && pause === null && !soloPaused && counting === 0 && !finished;

  const onGiveUp = useCallback(() => {
    if (!armed) {
      setPressedGiveUp(true);
      return;
    }
    setPressedGiveUp(false);
    dispatch({ type: 'giveUp', now: Date.now(), by: 'you' });
    // A concession is the one client message that does not wait for the relay's answer: a
    // forfeit cannot be refused, and a client that needed leave to stop playing would be the
    // worse thing to ship (ARCH-5).
    match?.send({ type: 'concede' });
  }, [armed, dispatch, match]);

  // The relay's own news is one short line in the panel once a match has started; the waiting
  // screen carries the same states in full while a match is short of a player.
  const relayNote =
    match === null || waiting
      ? null
      : match.connection === 'open'
        ? null
        : match.connection === 'connecting'
          ? 'Connecting…'
          : 'Disconnected. Trying again.';

  const labels = hasShareSheet() ? SHARE_LABELS.sheet : SHARE_LABELS.clipboard;

  // The link is named rather than read off the render, because _Start a match_ mints a room
  // and sends the invite in one gesture: the fragment it wants was written a moment ago and
  // this render is still looking at the one before it (UX-3).
  const share = useCallback(
    (url: string) => {
      void sendLink(url, 'Sweeple').then((sent) => {
        const said = SENT[sent];
        if (said !== null) toast.say(said);
        if (sent === 'failed') setHelpOpen(true);
      });
    },
    [toast],
  );

  const roomLink = room.link;
  const onShare = useCallback(() => share(roomLink), [share, roomLink]);

  // Which items the menu carries is a question about the board's state alone, so it is asked
  // of `shareItemsFor`, and the callbacks are all this render has to supply (UX-17, UX-23).
  const shareItems = useMemo<ShareItem[]>(
    () =>
      shareItemsFor({
        finished,
        inMatch,
        level: loaded?.code.level ?? null,
        labels,
        onRematch: (level) => {
          if (!inMatch) {
            game.newGrid(level);
            return;
          }
          // The code of the next board crosses the wire and the relay settles which one, so
          // the screen that pressed nothing is carried along (PLAY-10). Neither screen moves
          // itself until the relay has answered.
          const next = game.mintCode(level);
          if (next !== null) match?.send({ type: 'rematch', code: next });
        },
        onShare,
        onLeaveMatch: room.leaveMatch,
        onStartMatch: (level) => {
          const started = room.startMatch(level);
          if (started !== null) share(room.linkFor(started));
        },
      }),
    [finished, loaded, inMatch, labels, onShare, share, game, match, room],
  );

  const onNewGrid = useCallback((level: LevelId) => void game.newGrid(level), [game]);
  const onOpenCode = useCallback((text: string) => game.openCode(text), [game]);

  return (
    <>
      <GitHubCorner href={REPOSITORY} />

      {/* While a hint is docked at the foot, the page reserves room under its own content so
          the readout and the actions can be scrolled clear of the panel (UX-15). */}
      <div className={styles.page} data-hint-open={String(hint !== null)}>
        <Chrome
          level={loaded?.code.level ?? null}
          onNewGrid={onNewGrid}
          newGameOpen={newGameMenu.open}
          newGameToggle={newGameMenu.toggle}
          newGameClose={newGameMenu.close}
          newGameTriggerRef={newGameMenu.triggerRef}
          newGameMenuRef={newGameMenu.menuRef}
          shareOpen={shareMenu.open}
          shareToggle={shareMenu.toggle}
          shareClose={shareMenu.close}
          shareTriggerRef={shareMenu.triggerRef}
          shareMenuRef={shareMenu.menuRef}
          shareItems={shareItems}
          onHelp={() => setHelpOpen(true)}
          theme={theme.choice}
          onTheme={theme.cycle}
          onWordmarkPointerDown={dev.onWordmarkPointerDown}
        />

        {progress === null ? null : (
          <Status
            progress={progress}
            note={relayNote}
            finish={
              result === null || progress.how === null ? null : (
                <Finish result={result} how={progress.how} progress={progress} />
              )
            }
          />
        )}

        <div className={styles.play} data-paused={String(pause !== null || soloPaused)}>
          {puzzle === null || state === null ? (
            <p className={styles.dealing} id="dealing">
              {game.dealing ? 'Dealing a board…' : 'No board.'}
            </p>
          ) : waiting ? (
            <Waiting
              connection={match?.connection ?? 'connecting'}
              link={room.link}
              shareLabel={labels.short}
              onShare={onShare}
              onPlayAlone={room.leaveMatch}
            />
          ) : pause !== null && match !== null ? (
            <Paused
              byYou={pause.by === match.me}
              inMatch
              canResume={pause.by === match.me || pause.forMs >= pause.graceMs}
              onResume={() => match.send({ type: 'resume' })}
            />
          ) : soloPaused ? (
            <Paused
              byYou
              inMatch={false}
              canResume
              onResume={() => dispatch({ type: 'resume', now: Date.now() })}
            />
          ) : counting > 0 ? (
            <Countdown left={counting} />
          ) : (
            <Board
              puzzle={puzzle}
              state={state}
              flash={flash}
              hint={hint}
              cursor={cursor}
              cleared={progress?.how === 'cleared'}
              theirMarks={state.theirMarks}
              bloom={bloomState.playing?.kind === 'claim' ? bloomState.playing.square : null}
              handlers={input}
            />
          )}
        </div>

        {puzzle === null || state === null || waiting || counting > 0 ? null : (
          <Actions
            hint={
              inMatch
                ? null
                : {
                    onPress: () => dispatch({ type: 'hint', press: 'hint' }),
                    disabled: finished || soloPaused,
                  }
            }
            pause={
              inMatch
                ? {
                    // In a match the relay settles it, and the screen applies what it is told.
                    onPress: () => match?.send({ type: 'pause' }),
                    disabled: finished || pause !== null,
                  }
                : {
                    // On your own there is nothing to settle, so the reducer takes it directly.
                    onPress: () =>
                      dispatch({ type: 'pause', by: 'you', forMs: 0, now: Date.now() }),
                    disabled: finished || soloPaused,
                  }
            }
            giveUp={{
              label: armed ? ARMED_GIVE_UP[inMatch ? 'match' : 'solo'] : 'Give up',
              onPress: onGiveUp,
              armed,
              disabled: finished || soloPaused,
            }}
            verdict={
              state.verdict !== null && verdictOf(puzzle, state, state.verdict.index) !== null
                ? state.verdict.kind
                : null
            }
          />
        )}

        <footer className={styles.footer}>
          <a href={SUNFLOWERS} target="_blank" rel="noreferrer noopener" id="sunflowers">
            {TAGLINE}
          </a>
        </footer>
      </div>

      {hint === null ? null : (
        <HintPanel
          hint={hint}
          onNext={() => dispatch({ type: 'hint', press: 'hint' })}
          onClose={() => dispatch({ type: 'hint', press: 'got-it' })}
        />
      )}

      <HelpDialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        code={code}
        onOpenCode={onOpenCode}
      />

      {dev.open && loaded !== null ? (
        <DevMenu
          code={code}
          canStepBack={canStep(loaded.history, inMatch)}
          why={
            inMatch
              ? 'A step back is off in a match: the relay log is append-only, and the other player has already been shown the claim.'
              : null
          }
          onStepBack={game.stepBack}
          onClose={dev.close}
        />
      ) : null}

      {toast.message === null ? null : (
        <p className={styles.toast} role="status" id="toast">
          {toast.message}
        </p>
      )}
    </>
  );
}
