import styles from './Chrome.module.css';
import { DIFFICULTIES, LEVELS } from '../model/difficulties.ts';
import type { LevelId } from '../model/types.ts';
import { LEVEL_LINES, WORDMARK } from './messages.ts';
import type { ShareItem } from './shareMenu.ts';
import type { ThemeChoice } from '../controller/useTheme.ts';

/**
 * The toggle is its glyph and nothing else, as it is in Squiggle GB: the words go to the
 * tooltip and to the accessible name, where they cost the row no width (UX-4).
 */
const THEME_LABELS: Record<ThemeChoice, { readonly icon: string; readonly says: string }> = {
  system: { icon: '◐', says: 'Theme: follows your device' },
  light: { icon: '☀', says: 'Theme: light' },
  dark: { icon: '☾', says: 'Theme: dark' },
};

/** One item of a menu: a name, and a second line saying what it offers. */
function Item({
  onSelect,
  name,
  second,
  checked,
}: {
  readonly onSelect: () => void;
  readonly name: string;
  readonly second: string;
  readonly checked?: boolean;
}) {
  return (
    <button
      type="button"
      className={styles.item}
      role={checked === undefined ? 'menuitem' : 'menuitemradio'}
      {...(checked === undefined ? {} : { 'aria-checked': checked })}
      onClick={onSelect}
    >
      <span className={styles.name}>{name}</span>
      <span className={styles.second}>{second}</span>
    </button>
  );
}

/**
 * A control that opens a menu under it. The refs come in as props of their own rather than
 * inside a menu object, because a ref is a thing to hand to `ref=` and nothing else.
 */
function MenuControl({
  label,
  id,
  open,
  toggle,
  triggerRef,
  menuRef,
  children,
}: {
  readonly label: string;
  readonly id: string;
  readonly open: boolean;
  readonly toggle: () => void;
  readonly triggerRef: React.Ref<HTMLButtonElement>;
  readonly menuRef: React.Ref<HTMLDivElement>;
  readonly children: React.ReactNode;
}) {
  return (
    <span className={styles.holder}>
      <button
        type="button"
        className={styles.control}
        ref={triggerRef}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
      >
        {label}
      </button>
      {open ? (
        <div className={styles.menu} role="menu" ref={menuRef} id={id}>
          {children}
        </div>
      ) : null}
    </span>
  );
}

export interface ChromeProps {
  readonly level: LevelId | null;
  readonly onNewGrid: (level: LevelId) => void;
  readonly newGameOpen: boolean;
  readonly newGameToggle: () => void;
  readonly newGameClose: () => void;
  readonly newGameTriggerRef: React.Ref<HTMLButtonElement>;
  readonly newGameMenuRef: React.Ref<HTMLDivElement>;
  readonly shareOpen: boolean;
  readonly shareToggle: () => void;
  readonly shareClose: () => void;
  readonly shareTriggerRef: React.Ref<HTMLButtonElement>;
  readonly shareMenuRef: React.Ref<HTMLDivElement>;
  readonly shareItems: readonly ShareItem[];
  readonly onHelp: () => void;
  readonly theme: ThemeChoice;
  readonly onTheme: () => void;
  readonly onWordmarkPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
}

export function Chrome(props: ChromeProps) {
  const { icon: themeIcon, says: themeSays } = THEME_LABELS[props.theme];

  return (
    <header className={styles.chrome}>
      <h1 className={styles.wordmark} onPointerDown={props.onWordmarkPointerDown}>
        {WORDMARK}
      </h1>

      <nav className={styles.controls} aria-label="Game controls">
        <MenuControl
          label="New game"
          id="new-game-menu"
          open={props.newGameOpen}
          toggle={props.newGameToggle}
          triggerRef={props.newGameTriggerRef}
          menuRef={props.newGameMenuRef}
        >
          {LEVELS.map((level) => (
            <Item
              key={level}
              name={DIFFICULTIES[level].name}
              second={LEVEL_LINES[level] ?? ''}
              checked={props.level === level}
              onSelect={() => {
                props.newGameClose();
                props.onNewGrid(level);
              }}
            />
          ))}
        </MenuControl>

        <MenuControl
          label="Share"
          id="share-menu"
          open={props.shareOpen}
          toggle={props.shareToggle}
          triggerRef={props.shareTriggerRef}
          menuRef={props.shareMenuRef}
        >
          {props.shareItems.map((item) => (
            <Item
              key={item.id}
              name={item.name}
              second={item.second}
              onSelect={() => {
                props.shareClose();
                item.onSelect();
              }}
            />
          ))}
        </MenuControl>

        <button type="button" className={styles.control} id="help-button" onClick={props.onHelp}>
          How to play
        </button>

        <button
          type="button"
          className={`${styles.control} ${styles.icon}`}
          id="theme"
          data-theme-choice={props.theme}
          title={`${themeSays} — click to change`}
          aria-label={themeSays}
          onClick={props.onTheme}
        >
          {themeIcon}
        </button>
      </nav>
    </header>
  );
}
