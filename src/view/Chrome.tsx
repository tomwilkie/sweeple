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
const THEME_LABELS: Record<ThemeChoice, string> = {
  system: 'Theme: follows your device',
  light: 'Theme: light',
  dark: 'Theme: dark',
};

/**
 * The glyph, drawn rather than typed: a half-filled disc while the theme follows the device, a
 * sun for light and a moon for dark. A character would come from whichever fallback font has
 * it, in a weight that is not Archivo's, and ☀ renders as an emoji on some platforms.
 */
function ThemeGlyph({ choice }: { readonly choice: ThemeChoice }) {
  return (
    <svg
      className={styles.glyph}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      data-icon={choice}
      aria-hidden="true"
    >
      {choice === 'system' ? (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" stroke="none" />
        </>
      ) : choice === 'light' ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      ) : (
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" fill="currentColor" stroke="none" />
      )}
    </svg>
  );
}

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
  const themeSays = THEME_LABELS[props.theme];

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
          title={themeSays}
          aria-label={themeSays}
          onClick={props.onTheme}
        >
          <ThemeGlyph choice={props.theme} />
        </button>
      </nav>
    </header>
  );
}
