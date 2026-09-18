import { useCallback, useEffect, useMemo, useState } from 'react';
import styles from './App.module.css';
import { Actions } from './Actions.tsx';
import { Board } from './Board.tsx';
import { Chrome, type ShareItem } from './Chrome.tsx';
import { DevMenu } from './DevMenu.tsx';
import { HelpDialog } from './HelpDialog.tsx';
import { HintPanel } from './HintPanel.tsx';
import { GitHubCorner } from './GitHubCorner.tsx';
import { Status } from './Status.tsx';
import { SENT, SHARE_LABELS, TAGLINE } from './messages.ts';
import { formatCode } from '../model/code.ts';
import { canStepBack as canStep, clueIsDone } from '../model/game.ts';
import { hintView } from '../model/hint.ts';
import { progressOf } from '../model/progress.ts';
import { isOver, verdictOf } from '../model/verdict.ts';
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
import { useWallSeconds } from '../controller/wallClock.ts';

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

  const tap = useCallback(
    (index: number) => {
      if (puzzle === null || state === null) return;
      if (puzzle.cells[index]?.kind === 'clue') {
        // A faded clue is a button: it crosses every blank square around it (PLAY-13).
        if (clueIsDone(puzzle, state.marks, index)) dispatch({ type: 'fillAround', index });
        return;
      }
      if (state.marks[index] === 'cross') dispatch({ type: 'clear', index });
      else dispatch({ type: 'cross', index });
    },
    [dispatch, puzzle, state],
  );

  const plant = useCallback(
    (index: number) => {
      if (puzzle === null || state === null) return;
      if (puzzle.cells[index]?.kind === 'clue') {
        if (clueIsDone(puzzle, state.marks, index)) dispatch({ type: 'fillAround', index });
        return;
      }
      dispatch({ type: 'plant', index, now: Date.now(), relayed: false });
    },
    [dispatch, puzzle, state],
  );

  const paint = useCallback(
    (index: number) => {
      if (puzzle === null || state === null) return;
      // A drag never paints over a flower and never uncrosses: it is for clearing a run of
      // empties in one stroke (UX-2).
      if (puzzle.cells[index]?.kind !== 'square') return;
      if (state.marks[index] !== 'unknown') return;
      dispatch({ type: 'cross', index });
    },
    [dispatch, puzzle, state],
  );

  const handlers = useMemo(() => ({ tap, plant, paint }), [tap, plant, paint]);
  const input = useBoardInput(handlers, puzzle?.size ?? 1);
  const keyHandlers = useMemo(() => ({ cross: tap, plant }), [tap, plant]);
  const { cursor } = useKeys(puzzle?.size ?? 1, keyHandlers, puzzle !== null && !helpOpen);

  // The clock is held rather than restarted, and the effect says what it wants every render
  // rather than tracking what it last said — the reducer is idempotent on purpose (PLAY-8).
  const clockRuns = puzzle !== null && state !== null && !isOver(puzzle, state);
  useEffect(() => {
    if (puzzle === null) return;
    dispatch({ type: 'clock', running: clockRuns, now: Date.now() });
  }, [dispatch, clockRuns, puzzle]);

  const flash = useFlash(state?.verdict ?? null);
  const progress = puzzle && state ? progressOf(puzzle, state, now, 1) : null;
  const hint = puzzle && state?.hint ? hintView(puzzle, state.hint) : null;

  const link = `${window.location.origin}${window.location.pathname}#${code}`;
  const labels = hasShareSheet() ? SHARE_LABELS.sheet : SHARE_LABELS.clipboard;

  const onShare = useCallback(() => {
    void sendLink(link, 'Sweeple').then((sent) => {
      const said = SENT[sent];
      if (said !== null) toast.say(said);
      if (sent === 'failed') setHelpOpen(true);
    });
  }, [link, toast]);

  const shareItems = useMemo<ShareItem[]>(() => {
    const items: ShareItem[] = [];

    // Rematch is the first item while it is there, because after a finish it is what the menu
    // is being opened for. It is not in the page at all until the board has ended (UX-17).
    if (progress?.finished) {
      items.push({
        id: 'rematch',
        name: 'Rematch',
        second: 'a new board at this level',
        onSelect: () => loaded && game.newGrid(loaded.code.level),
      });
    }

    items.push({
      id: 'share',
      name: labels.share,
      second: 'a link to this exact board',
      onSelect: onShare,
    });
    return items;
  }, [progress?.finished, labels.share, onShare, game, loaded]);

  const onNewGrid = useCallback((level: LevelId) => void game.newGrid(level), [game]);
  const onOpenCode = useCallback((text: string) => game.openCode(text), [game]);

  const finished = progress?.finished ?? false;

  return (
    <>
      <GitHubCorner href={REPOSITORY} />

      <div className={styles.page}>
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

        {progress === null ? null : <Status progress={progress} note={null} />}

        <div className={styles.play}>
          {puzzle === null || state === null ? (
            <p className={styles.dealing} id="dealing">
              {game.dealing ? 'Dealing a board…' : 'No board.'}
            </p>
          ) : (
            <Board
              puzzle={puzzle}
              state={state}
              flash={flash}
              hint={hint}
              cursor={cursor}
              cleared={progress?.how === 'cleared'}
              handlers={input}
            />
          )}
        </div>

        {puzzle === null || state === null ? null : (
          <Actions
            first={{
              label: 'Hint',
              onPress: () => dispatch({ type: 'hint', press: 'hint' }),
              disabled: finished,
            }}
            giveUp={{
              label: 'Give up',
              onPress: () => dispatch({ type: 'giveUp', now: Date.now(), by: 'you' }),
              armed: false,
              disabled: finished,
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
          canStepBack={canStep(loaded.history, false)}
          why={null}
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
