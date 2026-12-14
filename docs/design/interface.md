# Look, layout and interaction

What the game looks like, how it is laid out, and how a player works it. The rules behind any of
it are in [gameplay.md](gameplay.md), and the code it is drawn by is in
[architecture.md](architecture.md).

## Requirements

Only the requirements about the interface live here, numbered `UX-1` upwards — see
[DESIGN.md](../../DESIGN.md) for the other three tables and for how the numbering works.

| #     | Requirement                                                                                                                                                  |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| UX-1  | One tap crosses a square and two plant a flower; right-click plants on a desktop, since the move that can cost a life gets the deliberate gesture            |
| UX-2  | Dragging across the board paints a line of crosses, and a fast drag skips no square on the way                                                               |
| UX-3  | **Share** sends a link to that exact board, into the device's own share sheet where it has one and to the clipboard where it does not                        |
| UX-4  | A light / dark toggle that follows the device until told otherwise                                                                                           |
| UX-5  | On a phone the board must not swallow every swipe: a margin either side to scroll from                                                                       |
| UX-6  | A flower the other player plants blooms on your board in their colour, so you see it land rather than find it there                                          |
| UX-7  | One progress bar above the board, split into a segment per player, with a tile each for the flowers planted and the lives left                               |
| UX-8  | When a match finishes, make it clear who won and how                                                                                                         |
| UX-9  | Starting a match is reachable from the board itself, in the same menu as sharing it                                                                          |
| UX-10 | The page carries the usual diagonal GitHub corner, and links to Sunflowers where it mentions it                                                              |
| UX-11 | The README shows a screenshot of a board part-way through                                                                                                    |
| UX-12 | A new board's clock must never show a negative time, even for the first second                                                                               |
| UX-13 | One row of chrome beside the wordmark — new game, share, how to play, theme — and nothing between it and the board                                           |
| UX-14 | The serif is the wordmark's alone; the rest of the interface is one sans-serif face                                                                          |
| UX-15 | A hint shows the clues it reasons from before it points at the squares it settles, and says why in one sentence                                              |
| UX-16 | The board plays from the keyboard: arrows move a cursor, Space crosses, Enter plants                                                                         |
| UX-17 | A rematch is offered in the **Share** menu, and only after the board on screen is over                                                                       |
| UX-18 | Red is for a wrong flower; a square that is already settled flashes amber instead                                                                            |
| UX-19 | Nothing the game opens sits under a phone's own bars: menus hang from the row that opened them, and anything docked to the foot clears the home indicator    |
| UX-20 | The board fits the phone it is drawn on, in every browser: no column of an 8×8 falls off the side of the screen                                              |
| UX-21 | Nothing the game opens zooms a phone into it, and pinch zoom stays available                                                                                 |
| UX-22 | Every control in a row is one height, whatever its label comes to                                                                                            |
| UX-23 | The link to the board on screen is offered only while that board can still be played: a finished board offers a rematch or a new one instead                 |
| UX-24 | Every word on the screen reads at 4.5:1 or better against what it stands on, in both themes, and the bar's segments at 3:1 against the track                 |
| UX-25 | Text follows the browser's own text-size setting: every size on the page is set in `rem`, so a reader who has enlarged their default font gets a larger game |
| UX-26 | Glass is for what floats — menus, hint, toast, dialog — never for the board or the page, and it goes solid when the device asks for more contrast            |
| UX-27 | The GitHub corner sits in the top left, where the edge of the page is the edge of the screen on every browser                                                |

## Input

The board takes every gesture that starts on it — `touch-action: none` — and the four things a
player does to it are one tap, two taps, a drag and a right-click.

**One tap crosses, two plant (UX-1).** A single tap on a blank square puts a cross on it, and on
a crossed square takes the cross off; a tap on a flower does nothing, since a flower is settled
(PLAY-14 is what makes that true: a wrong one has already become a cross). A second tap on the
same square inside `DOUBLE_TAP_MS` (280 ms, the original's window) turns the cross the first tap
made into a flower, and the two taps land as one action on the developer menu's stack (ARCH-6).
The first tap is applied at once rather than held for the window, so a cross feels instant and a
plant costs nothing over a cross; what the window decides is only whether the cross stays. On a
desktop, right-click plants a flower on a blank or crossed square in one gesture, and right-click
on a faded clue does what a tap on one does.

The original's author was asked, on launch, to make planting the single tap, and declined for the
reason this record keeps: planting is the one move that can cost a life, so it is the one that
takes the deliberate gesture. What it costs is a first-time player crossing when they meant to
plant, which the help dialog's first line is written to prevent.

**A drag paints crosses (UX-2).** A pointer that moves more than 8px from where it landed is a
drag rather than a tap, and every blank square it passes over is crossed. The gap between two
pointer events is walked square by square — `paintPath.ts`, a Bresenham line between the last
square and this one, pure and separately tested — so a fast drag collects every square on the way
rather than dropping the ones it jumped. A drag never paints over a flower and never uncrosses:
it is for clearing a run of empties in one stroke, and a stroke that could undo as it went would
be a stroke nobody could aim.

**A faded clue is a button (PLAY-13).** Tapping a clue that has all its flowers crosses every
blank square around it. A clue that is not yet satisfied does nothing when tapped, and neither
kind takes a cross or a flower.

**The keyboard plays the board too (UX-16).** Arrow keys move a cursor from square to square,
Space toggles a cross under it, Enter plants a flower, and `x` and `f` do the same two things for
anybody who prefers a letter. The cursor is drawn only after the keyboard has been used, so a
pointer player never sees it. This is worth having for its own sake, and it is also what lets a
browser spec plant a flower without timing a double-tap.

**To a screen reader the board is a grid of rows of cells, and the cursor is its active
descendant.** The rows are `display: contents`, so the tiles stay items of the board's own grid
and the layout sees nothing of them; without them a grid of bare cells has no positions to
read out. The board takes focus itself, and `aria-activedescendant` names the tile under the
cursor, so the cursor the arrows move is the cursor VoiceOver follows rather than a ring only a
sighted player sees.

**The board's keys are the page's own, and a focused control keeps its keys.** The handler
exempted fields alone at first, so once an arrow key had put the cursor on the board, Enter on
any button planted a flower under the cursor and swallowed the press: a keyboard player who had
used the arrows could not reach **Hint**, **Pause** or **Give up**, and could lose a life trying.
A key that lands on a button, a link, a field, a menu or the help dialog is left to it. The
browser test was written first and failed against that code: it puts the cursor on a flower,
presses Enter on **Hint** and Space on **Pause**, and requires the hint and the pause rather than
a flower.

**The verdicts are distinct, and one classification decides everything downstream.** A plant
comes to one of five things — planted, wrong, settled (a flower already stands there), theirs
(the relay says the other player got there first) or refused (a clue tile, a paused board, a
finished one) — and `verdictOf` in the model names it. The tiles' flash and the readout under the
status bar both read that one verdict, so the two cannot drift.

## Presentation

Fraunces for the wordmark over an Archivo UI, on warm paper (UX-14). The hues each mean one thing:
**gold** is a flower of yours, **grey** is a flower of theirs, **ink** is a cross, **red** is a
wrong flower, **amber** is a square you tried that was already settled, and the **accent** — a
deep leaf green — is for anything you operate and for a hint's highlights, so a hint reads as the
game pointing rather than as a new colour to learn. Both themes are defined token-first in
`src/styles/tokens.css`, covering all three viewer states: explicit light, explicit dark, and the
unstamped system default.

**Every colour that carries a word clears 4.5:1 (UX-24).** Measured from the token values on
2026-11-20, the faint ink stood at 3.1:1 on a tile and 2.6:1 on the sunk paper in light, and the
menus' second lines, the relay's news and _Dealing a board…_ were all drawn in it; the amber
readout stood at 2.6:1 on the paper. The faint ink is `#786d5a` in light and `#938a77` in dark,
which is 5.0:1 and 4.6:1 on a tile, and the menus' second line went from 13px to 14px with it;
a line that is status rather than decoration — the relay's news, the dealing line — takes the
soft ink; and the readout's amber is `--settled-ink`, a deeper cut of the same hue at 5.1:1, so a
wash and a word of one meaning share a hue without sharing a value. The one text that does not
clear it is a disabled button at 45% opacity, which is disabled.

**Every button presses.** Hover was the only feedback a pointer ever got, and a phone has no
hover, so one rule in `global.css` darkens any button by 7% while it is held, whichever colour it
wears. A transform was not used: the reduced-motion rule zeroes transitions, not transforms, and
a button that jumped would have jumped for everybody.

**The surfaces are fills, not outlines (UX-26).** Every tile, panel and control carried a
one-pixel rule until 2026-11-21, and the rules were what dated the screen: a bordered tile on a
bordered board on a page of bordered panels and outlined buttons. They are gone, and the fill does
their work. In light the surfaces run from the lightest down — a tile, the page, a panel, a
control, the board, a clue — each a step apart, so a tile reads from the board by the gap round it
(1.38:1), a clue by being the darkest square on it (1.27:1 against the board and 1.75:1 against an
open tile), and a control from the page by its fill (1.21:1) with its label carrying the rest: the
fill is the cue and the word is the control. Dark runs the other way: the board is the deepest
well on the page, the tiles lift out of it (1.26:1) and the clues lift further (1.60:1). Every
surface still reserves its pixel. The edge is `--rule`, transparent until `prefers-contrast: more`,
when every rule comes back in the strong edge colour, so a viewer who asks for more contrast gets
the outlined game, and the tile measurements under _Layout_ hold either way. One radius does the
cards — the board, the panels, the menus, the dialog — at 14px, and the controls inside them take
10px. Hover no longer turns a control green: it darkens a step, and the accent is kept for the one
thing on a screen that is its primary action — **Next** on a hint, **Resume** on a paused board,
the invite while waiting — drawn as a solid accent behind light words at 6.3:1 (8.5:1 in dark),
which is how a prominent button is told from a plain one rather than by colouring its label.

**What floats is glass (UX-26).** The screen has two layers, and the material is what tells them
apart. The board, the status block and the actions are content, and are opaque. What opens over
them — the two menus, the hint panel, the toast, the help dialog and the developer menu — floats,
and is drawn in a tile's colour at 80% (85% in dark) over a 24px blur of whatever is beneath, its
colours saturated by 1.4, under a hairline of light rather than a rule. That is where Apple's
guidelines put the material — on the controls that float, never on the content, and sparingly —
and it is also what keeps it cheap, since a backdrop blur over a board mid-bloom is the costly
case and these five surfaces are small and open one at a time. Nothing about it moves; a menu
appears as it did. Measured on 2026-11-21 over the darkest large thing each surface can rest on —
the gold of a flower where the hint panel and the menus overhang the board, their grey beside it,
and the page dimmed to 35% under the dialog — every word on glass clears 4.5:1 in both themes: the
ink at 11.9:1 over gold in light and 9.3:1 in dark, the soft ink at 5.0:1 and 4.9:1, the accent at
5.4:1 and 5.3:1, and the red refusal over the dimmed page at 4.9:1 in both. The menus' second
lines and the developer menu's note took the faint ink and take the soft for it, since the faint
stood at 4.3:1 over gold in light and 2.9:1 in dark. The dialog's dimming went from 45% to 35%,
Apple's figure for a dimming layer, because the glass now does part of the job the dimming did.
`prefers-reduced-transparency: reduce` and `prefers-contrast: more` both put the glass back to the
solid tile colour with the strong edge round it and no blur, since the first of those queries is
Chromium's alone and a viewer asking for more contrast is asking for the same thing. A browser
test opens a menu, reads a blur and a translucent fill off it, then asks for more contrast and
reads neither, with the rule round a tile coming back as it does.

**The marks are drawn, not typed.** A flower is an inline `svg` — a ring of eight petals on a
dark centre, 60% of the tile — and a cross is two strokes at 3px, so both scale with the tile and
read the same in both themes. A clue tile is a filled tile in a tint deeper than the board it sits
on, its number in the ink at 44% of the tile's height and 8.0:1, and a faded clue flattens toward
the board: its fill drops to the page's own paper, between a tile and the board, and its number to
the soft ink, at 5.3:1 (7.5:1 in dark).
It was drawn at 55% opacity first, which left the one clue a player can tap (PLAY-13) reading at
1.6:1 and looking like the disabled thing on the screen, while the live clue beside it, which a
tap does nothing to, looked like the button (UX-24). Yours and theirs are told apart
twice over: their flower is grey where yours is gold, and its petals are outlined with a dashed
stroke where yours are solid, for a photograph, a colourblind viewer or the corner of an eye.

**The serif dresses the wordmark and nothing else (UX-14).** Squiggle GB let its serif spread to a
finished board's heading, the countdown and the help dialog, and took it back out of all of them
because the screen carried two voices where it wanted one. Every heading here takes `--font-ui`
from the start, `--font-display` defines one rule, and a browser spec sweeps every style rule in
the document and requires each selector naming the display face to be one the wordmark matches.
The web font request asks for the weights the styles use and no others.

**Red is for a wrong flower; amber is for a square that is already settled (UX-18).** A flower
on an empty square is the player getting it wrong, and it flashes red as the life comes off. A
plant on a square that already holds a flower — yours from earlier, or theirs a moment ago, or
theirs by a round trip in a contested race — is not a mistake and costs nothing, so it flashes
amber, the way a word already found does in Squiggle GB. A unit test pins all five verdicts to
their flash, and the tiles carry it as `data-flash` for the browser specs.

**A flower landing has one motion, and it is short.** Your own flower scales in from 0.6 over
160ms with the petals settling; theirs blooms the same way in grey, after the queue in
_Their flower landing_ has its turn. A wrong flower shakes over 300ms as it turns into a cross,
and the lives tile shakes with it. A faded clue fades over 400ms. A cleared board plays the
original's flourish once: every flower lifts and settles in a diagonal wave, 50ms a diagonal, and
the endcard follows it. All motion is skipped under `prefers-reduced-motion`, and every keyframe
ends on the element as the stylesheet draws it, so a screen with motion off shows the settled
state and nothing that only reads because it moves.

The toggle (UX-4) cycles through three states — follows your device, light, dark — rather than
flipping between two, so "let the machine decide" stays reachable. It stamps `data-theme` on the
root and sets `color-scheme` to match; the choice is remembered, and the device setting is read
through `useSyncExternalStore` like any other external source.

**The toggle is its glyph and nothing else**, as it is in Squiggle GB: a half-filled disc while
it follows the device, a sun for light and a moon for dark. It carried its state as a label first
— _Theme: auto_ and the rest — and that is the widest thing the row had to carry for the least
it had to say, since the state is legible from the screen either way. The words are not dropped,
only moved: they are the button's `aria-label` and its `title`, so a screen reader hears "Theme:
light" and a pointer resting on it reads the same. The tooltip said "click to change" as well,
and does not: a phone has no click, and the state is what the words are for. The glyph is an
inline `svg` in the current colour, as the flower is, rather than the characters ◐, ☀ and ☾ it
was first: a character comes from whichever fallback font has it, in a weight that is not
Archivo's, and ☀ renders as a colour emoji on Android and on Windows. The height still comes
from the shared control token, so the glyph stands level with the labelled controls beside it
(UX-22).

The GitHub corner (UX-10) is the familiar diagonal, after Tim Holman's github-corners, recoloured
from the tokens so it reads in both themes and positioned against the initial containing block
rather than the centred column. The footer's "A logic puzzle in the style of Sunflowers" links to
[Sunflowers](https://sunflowersgame.com) itself, since the one thing the game is openly modelled
on ought to be the one link that is never missing.

**The corner is the top left one (UX-27).** It was the top right, where the pattern usually goes,
until [issue 65](https://github.com/tomwilkie/sweeple/issues/65): on the outer display of a
folding iPhone, Safari 27.1 moves its controls into a strip down the right of the screen and
fills the strip with the page's own background colour. The page's viewport stops at the strip,
so a corner pinned to the right of the viewport stood 84px in from the edge of the screen, with
nothing to tell the page from the strip beside it. WebKit's notes on that release say web content
does not extend behind those controls, and name no way for a page to ask to. The left edge of the
page is the edge of the screen there, so the corner moved to it, and the drawing is mirrored in
CSS rather than redrawn. The wordmark is centred at phone width and starts at the column on a
desktop, so the corner covers neither, and the test that keeps the chrome clear of the corner
holds on both sides.

**The README's screenshot (UX-11)** is a Medium board with about half its flowers planted, far
enough in that several clues have faded, one square mid-hint so the accent highlights are in shot,
and the bar honestly half full. The recipe is a browser spec rather than a note, which is one
better than recording it: `npm run screenshot` takes it again, and the next retake is a command
rather than hunting. What the spec does, as of 2026-09-18: opens `medium-ya` at 760×900, plants
the first half of its flowers and crosses five empty squares through the keyboard, then presses
**Hint** and **Next** so the second stage is on screen with its ring on the clue and its ghost on
the square the clue settles. It is skipped unless `SWEEPLE_SCREENSHOT` is set, so an ordinary run
of the suite does not rewrite a file nobody asked it to.

**The clock never counts backwards** (UX-12), for the reason and by the two clamps under
_Structure_ in [architecture.md](architecture.md).

**The board never spans the full width** (UX-5). It takes every gesture that starts on it, so on a
phone a board that reached both edges would leave nowhere to scroll from. Below the two-column
breakpoint the board keeps 28px of padding either side, which with the page's own 16px is a
thumb's width of ordinary page to swipe on. A test asserts the gutters are there at phone width,
and that an 8×8 tile does not fall below the floor in the process, since the double-tap needs a
target.

**What that floor is was arithmetic, and the arithmetic was wrong.** The figure this record
carried before the board existed was 38px on a 390px screen, reached by taking the 88px of
gutters off the viewport and dividing by eight. It left out the board's own border, its padding
and the seven gaps between the tiles, all of which come out of the same width. Measured on
2026-09-18, with the board's phone padding cut to 4px and its gaps to 3px to give the tiles what
could be spared:

| Viewport | Gutter either side | An 8×8 tile |
| -------- | ------------------ | ----------- |
| 360px    | 44px               | 30px        |
| 390px    | 44px               | 34px        |
| 412px    | 44px               | 37px        |

So **the floor is 33px**, not 36. The gutters are the requirement and they hold exactly; the tile
is what is left over, and on the narrowest phones it is smaller than the estimate promised. What
makes 33px liveable is that precision is only wanted once: the first tap of a double-tap crosses
the square, the second lands on the square the finger is already on, and a tap that misses puts a
cross on a neighbour, which costs nothing and comes off with another tap. A plant that has to be
exact has two other ways in — the keyboard and the right button (UX-1, UX-16).

**None of that holds if a track can set its own floor (UX-20).** On iOS the eight columns of an
8×8 ran off the side of the screen while the board's own box sat exactly where the measurements
above say it should — the board was the right width and its contents were not. Two things in the
board left that open, and both are now shut:

- **`repeat(n, 1fr)` is `repeat(n, minmax(auto, 1fr))`**, and that `auto` is the item's automatic
  minimum size: a track refuses to go below what its tile asks for. Eight tracks that each refuse
  are eight tracks wider than the board holding them. It is `minmax(0, 1fr)` now, and the tile
  carries `min-width: 0` beside it, so the track is the only thing that says how wide a tile is.
- **A clue tile was a `size` container.** Its width comes from its track and is always known; its
  height comes from `aspect-ratio` and is known only once an engine applies size containment to
  an item it is in the middle of sizing. Where that does not happen the tile is sized by its
  contents instead, and `44cqh` has no container to resolve against. The tile is
  `container-type: inline-size` now and the number is `44cqi` — and because the tile is square,
  44% of its inline size is the same 44% of its height the original had. Nothing has to be
  contained for an engine to know it.

**This was diagnosed rather than reproduced.** Chromium lays the board out correctly at 360, 390,
393, 412 and 430px, before the change and after it, and Chromium is the only engine in the
browser suite — WebKit is not in the development environment and `playwright install` is not run
there (WF-2). So the reasoning is the evidence: the board's box was right and its tracks were
not, which is what an `auto` track minimum does and nothing else in the board does. The new test
measures the first and last tile against the board's own box rather than measuring the board
against the page, because the old tests measured the outside of the thing that was correct.

## Layout

One column, the board at its heart: the chrome row, the status block, the board, the actions
under it, the readout, and the footer. There is no second column — Squiggle GB's word list has no
counterpart here, since the clues are on the board — so the page is the board's width, capped at
520px on a desktop and the viewport less the gutters on a phone, and centred. The help dialog and
the hint panel are the only things that appear beside or over it, and the hint panel docks to the
foot of the viewport rather than floating beside a square, because the foot is the one edge clear
of the board at every width.

**The foot of the viewport is not the foot of the screen (UX-19).** `index.html` asks for
`viewport-fit=cover`, which is what lets the board's background run to the edges of a phone, and
the price of it is that the page also runs under the bars the phone draws over the bottom. So
`--safe-bottom` is `env(safe-area-inset-bottom, 0px)`, and everything that docks to the foot adds
it: the hint panel, the toast, the developer menu and the page's own bottom padding. It resolves
to zero on every device with no inset to report, which is why the browser suite cannot assert it
— Chromium in a headless run has no home indicator — and the reasoning above is the only argument
for it.

**A field whose text is under 16px zooms the phone into it (UX-21).** Mobile Safari scales the
viewport to any field it focuses whose text is smaller than that, and it does not scale back when
the field is blurred. The help dialog opens with `showModal`, which focuses the first field in it
— the code field — so a 15px field zoomed the page the moment the dialog opened, and the player
was left on a magnified board with the rules half off the screen. The code field is 1rem, which
is 16px at the default size, and any field added later must be. The other cure is
`maximum-scale=1` on the viewport meta, and we do not take it: it stops the zoom by taking pinch
zoom away from everyone, which is the one gesture a player has for reading a board that is too
small.

**The dialog opens on its heading, not on the field.** A focused field also raises a phone's
keyboard, over the rules the dialog opened to show, so after `showModal` the heading takes the
focus: the first thing a screen reader says is the title, and the field is focused when a player
taps it. The 16px floor stays, because a tap focuses it too.

**Every size on the page is in `rem` (UX-25).** A browser's text-size setting changes the root
font size and nothing else, so a page in pixels ignores it and leaves a reader with zoom, which
magnifies the board as well as the words. Text, the control height and the glyphs that sit beside
text are all in `rem`; the board's own measurements stay in pixels and container units, since a
tile is sized by the width it has rather than by the type. A browser test doubles the root size
and requires the controls to double with it and the page still to fit its width.

## The chrome across the top (UX-13)

**One row: the wordmark, then New game, Share, How to play and the theme.** Nothing stands
between that row and the status block: no line naming the level, no tile carrying the board's
code. The level is named in the New game menu, by the tick against it, and the code is the end of
the address in the browser's own bar and printed beside the field in the help dialog. A code in
two places is two things to keep in step, and the fragment is the one that cannot drift.

**Below 700px the wordmark takes its own line and the controls centre under it**, since four
controls and a wordmark want more width than a phone has. Under that breakpoint the menus span
the controls row rather than hanging from their own triggers, because a menu anchored to the
right of a button in the middle of a 412px screen starts left of the page.

**The row wraps whole controls rather than squeezing them (UX-22).** The page is capped at 520px,
and the four controls and the wordmark used to ask for more than that leaves. Each
control was free to shrink, and a shrunk control wrapped its own label to a second line: measured
in Chromium on 2026-09-20, **New game**, **How to play** and the theme stood 58px tall against the
37px of **Share**, the one label short enough to stay on one line, which is the uneven row issue
16 reported. Every control is now `--control-height` (36px) tall and sets `white-space: nowrap`,
and the row wraps a whole control onto a second line when four do not fit beside the wordmark —
the same thing it has always done under 700px, for the same reason. A browser test reads the
height of every button in the row at both widths and requires one figure among them.

Since the theme toggle became a glyph the row has room to spare: measured in Chromium on
2026-09-20 at 1280px, the four controls ask 325px of the 387px beside the wordmark and sit on one
line, where the labelled toggle asked 401px and took a second. The wrapping stays all the same —
it is what a narrow window and a longer label will want again, and it is the behaviour the test
holds.

**The row is what they hang from, so the row is what is positioned (UX-19).** Making the holder
`position: static` to free the menu from its trigger handed it to the initial containing block
instead, where `top: calc(100% + 6px)` means 100% of the viewport rather than 100% of the row:
both menus opened 702px lower than intended, at the foot of the page, under the navigation bar
an iPhone draws there. A dropdown nobody can read or tap is worse than no dropdown, because it
looks like the game is broken rather than the menu. `position: relative` on the controls row is
the whole fix. The check was written first and measured 702px against the broken code; it now
requires the menu to open within 16px of the foot of the row and to end above the foot of the
viewport, at both widths.

A browser test also opens both menus at both widths and requires them to be on the screen
horizontally, which is the assertion that let this through: it measured the sides and never the
top.

## Starting a board

**New game** is one control. It opens a menu of the four levels, each with its grid and the kind
of reasoning it asks for as its second line, and a tick against the one the board on screen was
dealt at. Choosing any of them deals a fresh board at that level, the ticked one included. The
items are `menuitemradio` with `aria-checked`, since what they offer is a choice among four levels
rather than four unrelated commands. It opens, closes and reads like the Share menu because it is
the same menu behaviour out of the same hook — `useMenu`, which opens on the first item and walks
the items with the arrow keys, Home and End, since that is what `role="menu"` promises a keyboard
and the role was declared before the keys were handled; it closes on Escape and on a pointerdown
anywhere outside, and hands focus back to the trigger. A board mid-way is not lost by
choosing a level: it is saved under its code, and the help dialog's field brings it back.

## Where the board stands (UX-7)

**One bar, above the board, cut into a segment per player.** The segments are flowers planted,
so together they are what the board has settled and the remainder is the empty track. Yours is
drawn first on both screens, so the same glance reads the same way for either player. A player
who has planted nothing gets a segment of no width rather than a sliver that overstates them.

**A tile for each player under the bar, and the clock beside them.** A tile is the flowers that
player has planted against the total — `12/21` — whose it is, and the lives they have left, drawn
as three small flowers with the spent ones crossed out, so a life is a picture of the thing it
was lost on. On your own it is one tile and one segment, and the rest of the screen is the same
screen, which is what keeps a match from being a second design to keep in step. In a match the
tiles say **You** and **Them**; **You** takes the accent, so your tile is the one the eye finds
first, and **Them** keeps the muted grey every other label on the bar is drawn in.

**Yours is gold, theirs is the grey their flowers already wear.** The bar agrees with the board
beneath it rather than asking for a hue of its own, their segment is hatched the way their petals
are dashed, and in a match a swatch on each tile matches the segment it belongs to. On your own
there is one segment and nothing to tell it from, so the tile carries no swatch: a legend with
one entry is a key to nothing. Each segment carries a one-pixel inset stroke of its deeper colour,
the way the petals are outlined, because the gold stood at 1.5:1 against the light track and the
hatch alone could not carry theirs (UX-24); the stroke puts yours at 3.6:1 and theirs at 4.7:1.

**A finished board says so where the figures are.** The heading over the bar becomes _Board
cleared_ or _Out of lives_, and a line under the tiles says what it cost: the time, the mistakes
and the hints, and the word **Perfect** when there were none of either. Giving up says _Board
revealed_ and how far you had got. A match ends on a banner naming the winner rather than a line
(UX-8) — see _Who won_.

**The relay's own news lives here too.** _Connecting_, a room that already has two players and
a dropped socket are one short line in the panel once a match has started; the waiting screen
carries the same states in full while a match is short of a player.

The figures are the model's: `progress.ts` turns the game state and the match log into one
reading, unit-tested on a solo board, a board split between two players, a player on nothing, a
full bar and a life lost moving neither segment. The bar carries `data-found` and `data-total`,
each segment `data-segment` and `data-flowers`, and each tile `data-flowers`, `data-lives` and
`data-you`, for the reason every tile state is an attribute — see _Structure_ in
[architecture.md](architecture.md).

## The actions under the board

One row: **Pause** and **Give up** in a match, with **Hint** ahead of them on your own. A pause is
offered in both games (PLAY-9, PLAY-17) and a hint only outside a match (PLAY-11), so the row is
three buttons on your own and two in a match, and the readout — the one line that says what the
last plant came to — sits under it. Give up arms itself on the first press, on your own and in a
match alike, and says **Reveal the board?** or **Concede the match?** until it is pressed again
or the moment passes (PLAY-6, PLAY-15). The buttons share a width and a
height (UX-22): the row stretches them all to the tallest, so the longer armed label carries the
rest rather than leaving one standing over the others.

The row wraps rather than squeezing: each button asks for 96px and grows to fill the row, so below
about 300px the last of the three takes a line of its own instead of breaking its label. Hint and
Give up are both disabled while a pause is on, because there is nothing to hint at and nothing to
give up on a board that is off the screen; in a match the same is true of Give up, which cannot
arm itself while a pause, a count or a finished board is on the screen (PLAY-6).

## A hint on the screen (UX-15)

A hint is a glass panel (UX-26) docked to the foot of the viewport, over the page's own gutters
and capped at 420px, and highlights on the board. While it is up the page keeps `--hint-room` (10rem) under
its own content, so the actions and the readout can be scrolled clear of the panel: docked over
them with nothing reserved, it hid the one line that says what the last plant came to at the
moment a player plants. A browser test scrolls to the foot and requires the readout to end above
the panel. It comes in two stages, and **Next** takes the second:

1. **The nudge.** The clue or clues the deduction reasons from take an accent ring
   (`data-hint="clue"`), and the panel says what kind of thing to look for: _Look at the
   highlighted 3: it can be settled on its own. Can you see how?_, or _Compare the two highlighted
   clues: one of them sees everything the other sees, and more._ For a what-if the square to test
   takes the ring instead (`data-hint="pivot"`) and the panel says which way to suppose it.
2. **The answer.** The squares it settles take a ghost of the mark they want (`data-hint="target"`,
   drawn at 40% opacity), and the panel says why in one sentence with the numbers in it: _This 3
   already has its three flowers, so the two blank squares around it are empty_; _Suppose a flower
   here: the 2 beside it would then have three, so this square is empty._

The hint stays up until every square it pointed at carries the mark it wanted, or **Got it**
closes it, and either way the highlights go with it. One press is one hint whatever is read
(PLAY-11), and a press while a hint is up advances it rather than spending another. The text for
each technique is built in `hint.ts` from the deduction's own numbers, so a hint never says
something the board does not show, and a unit test asserts one sentence per technique against a
hand-built board.

## Sharing a board (UX-3)

The board's code names the board completely, so a link carrying it rebuilds that exact board, and
that is the whole of sharing a puzzle. **Share**, in the row across the top, is what sends it.
Where the device has a share sheet, the link goes into it: `navigator.share` is feature-detected
and nothing else, because Safari on macOS and Chrome on Windows have it and Chrome on Linux does
not. A dismissed sheet is not an error — closing it rejects with `AbortError`, which means the
player has answered — and any other rejection falls through to the clipboard, and from there to
`execCommand` and then to a selectable field in the help dialog. The buttons say what pressing them
does: **Share this board** where there is a sheet and **Copy link** where there is not, two labels
chosen from one table rather than two sets of copy that can drift apart.

**A code that is not one is refused where it was typed.** The field takes a red edge and a line
under it says so and shows what a code looks like, and typing again takes the line away. It set
`aria-invalid` and nothing else first, which is a refusal nobody sighted could see: **Open** with
a bad code did nothing at all on the screen.

**The link is named by whoever sends it, not read off the render.** _Start a match_ mints a room,
hangs it on a fresh board and shares the invite in one gesture, and the first version read the
link out of the fragment the render was holding — which was still the board before the room
existed. The invite went out pointing at a board on your own, the other player opened it, and no
socket was ever opened at either end. `startMatch` hands back the fragment it wrote, and
`useRoom.linkFor` turns that into the link that is sent; `room.link` is for everything that is
already looking at the right fragment, the waiting screen included.

The menu behind the button carries **Share this board** and **Start a match**, in a match **Share
the invite** and **Leave the match**, and on a finished board **Rematch**, first and in place of
the link (UX-9, UX-17, UX-23).

**A board that has ended stops offering its link (UX-23).** The link names the board on screen, so
after that board is won, lost or conceded there is nothing left to send: whoever opened it would
arrive at a game that is over, and in a match at a room whose two seats are taken. Both the solo
**Share this board** and the match's **Share the invite** go with the finish, and what stands in
their place is the way on — **Rematch** and **Start a match** on your own, **Rematch** and **Leave
the match** in a match. Which items the menu carries is a question about the state of the board and
nothing else, so `view/shareMenu.ts` answers it away from the render and a unit test asks it
directly.

## Playing it again (UX-17)

**Rematch is an item in the Share menu, and it is there only when the board is over.** A board
still being played has nothing to rematch, so the item is not in the page at all until the board
has ended, whichever way it ended. It is the first item while it is there, because after a finish
it is what the menu is being opened for. That menu rather than _New game_, for what it does with
the other player: in a match it takes both players with it, and the Share menu is where everything
to do with the other player lives. The two second lines say which it is: _a new board, both of you
on it_ in a match, and _a new board at this level_ on your own. Nothing marks a rematch on the new
board.

## A match on the screen (UX-6, UX-9)

The rules a match plays by are in _Two players, one board_ in [gameplay.md](gameplay.md), and
what carries them between two devices is in _The match relay_ in
[architecture.md](architecture.md). What follows is what a player sees of it.

### The way in

**The room rides on the fragment** — `hard-c28w2/7k3qz` — so the link that shares a board is the
link that joins the game on it, and no second sharing mechanism was needed. No room means no socket
is opened at all: the ordinary game is the ordinary game, and ARCH-1 holds for it untouched.
**Start a match** is an item in the Share menu (UX-9), which is where somebody looks when they want
to play the board with another person; Squiggle GB buried its equivalent in the help dialog first
and the first thing asked for was a way in that could be found. Starting one sends the invite in
the same gesture, because sending it is the next thing anybody wants. The URL is the controller's
business, so the room lives in `useRoom` rather than in the view, and `useGame` keeps the address
bar on the board being played by comparing the board code alone, never the whole fragment — the
trap Squiggle GB fell into was a hook that rewrote `code/room` back to `code` the moment the board
finished building.

**A plant commits nowhere until the relay answers.** `classify` says what a plant would be
without applying it; a square that is a flower is sent rather than drawn, and lands only when an
event comes back saying whose it is. That is what makes _theirs_ a verdict without ever taking a
flower off the screen that had already appeared on it. A mistake is drawn at once, since nobody
can contest one.

### Their flower landing (UX-6)

A flower of theirs does not appear on your board; it **blooms** there: the petals scale in over
the same 160ms as your own, in their grey, and the tile carries `data-bloom` for the duration.
The reason is the one Squiggle GB gave for animating the other player's word: a mark that is
there when you next look is a notification, while a mark you watch land is the other player. It
costs nothing on the wire, since a claim already crosses as a square index.

The decisions in it, each Squiggle GB's:

- **It never plays your own flowers back at you.** You watched yourself plant those, and the relay
  hands your own event back to you like any other.
- **It never plays the backlog.** A phone that locks mid-round comes back and is handed everything
  it missed in one `welcome`, so the naive version blooms the whole round the moment the screen
  wakes. The socket marks how far through the log is catch-up rather than live play, and the queue
  plays nothing at or below that mark. There is a unit test for it and a browser test that reloads
  mid-match.
- **Flowers that land together queue rather than overlap**, 80ms apart, and the queue is bounded at
  eight: past that the stalest waiting flowers land without a bloom, never the one on screen.
- **It cannot get in the way of your own gesture.** It is separate state and takes no pointer
  events, so a flower of theirs arriving mid-drag changes nothing about what you are painting.
- **`prefers-reduced-motion` gets the flower at once**, rather than no acknowledgement at all.

The queue and the choosing are `model/opponentBloom.ts`, a fold and a two-step state machine,
and the clock that drives it is `controller/opponentBlooms.ts`, a plain class the screen takes
through `useSyncExternalStore`.

### Their working (PLAY-5)

**Their crosses and their mistakes show on your board too**, in marks that are plainly not yours.
A cross of theirs is drawn in their grey, smaller than one of your own and dashed the way their
petals are, so the two are told apart twice over — by colour and by stroke — for a photograph or
a colourblind viewer. The square a wrong flower of theirs went on is drawn the same size but in
red on a red wash, which is the game's one word for a mistake (UX-18), and it stays there for the
rest of the board.

Three rules keep it out of your way:

- **Their mark shows only where you have made none.** Your own cross, your own flower and a
  hint's ghost all sit on top of it. Their working is beside yours, never over it.
- **It is lighter than your own.** A glance at the board reads your notes first and theirs as
  something happening next to them.
- **It never blooms.** A flower of theirs is a move and lands with the animation under _Their
  flower landing_; a cross of theirs is a note, and a note that danced would make the board
  unreadable while they worked.

Why a match shows any of this at all — and what it used to do instead — is under _The match_ in
[gameplay.md](gameplay.md).

### The waiting screen (PLAY-8)

A match keeps its board out of sight until the second player joins, and there is nothing of the
board to draw while it does. What the waiting player gets instead is the invite link, big and
selectable, with the button that sends it beside it — **Share** where there is a sheet and
**Copy** where there is not (UX-3) — since sending the link is the only thing that ends the wait.
Under it is the way out: _Play this board on your own_ drops the room and hands them the board
that was dealt, so a player nobody turns up for is not stuck. The same screen carries the
connecting, room-full and disconnected cases, because all four are "you cannot play yet" and the
difference is one line of copy.

### Counting a match in (PLAY-8)

Where the board goes, for the five seconds a match counts itself in, there is one numeral, set in
the UI face at `clamp(88px, 26vw, 128px)` in the accent, under **Get ready** and over a line
saying that both of you are counting and the board opens at zero. Each second lands on a beat:
the numeral is keyed on the count, so every second is a new element animating from 1.35 scale and
0.25 opacity to rest over 400ms, and the count is read off the wall clock every 200ms so a number
turns within a fifth of a second of its beat. Both keyframes end on the element as the stylesheet
draws it, so with motion off the numeral is full size and full opacity, changing once a second.
The element is `#countdown` and carries `data-count`.

### The paused board (PLAY-9, PLAY-17)

A panel of the board's own height stands where the board was — **Paused**, who paused it, and
**Resume** lit for the pauser and, after the grace, for both — so the page does not jump when the
board goes and comes back. The play area carries `data-paused`, and the panel `data-paused-by` and
`data-can-resume`, since a paused board has no tiles to hold on to.

The same panel stands on a board paused on your own. It says you paused the board rather than the
match, and **Resume** is lit from the first moment: there is nobody to wait for, so neither the
grace nor the count-in applies (PLAY-17).

### Who won (UX-8)

A finished match takes the panel's full width, with the winner as the first thing in it — **You
win**, **They win** or **A draw** — and under it, small, how: the two counts and the time on a
cleared board, _They gave up_ or _They ran out of lives_ on one that ended early (PLAY-6). It is
28px in the heaviest weight the page loads, a step larger than the status head, in green for a win
and red for a loss with a draw in the grey that belongs to neither player, each as a wash of that
colour behind the banner and the heading's colour on it, with the words themselves saying which,
so nothing rests on a hue alone (UX-26). A solo board is untouched: `standing` in
`progress.ts` returns null for one player, which is what the panel switches on. The banner is
`#finish` and carries `data-result` of `won`, `lost` or `drawn` with `data-how` of `cleared`,
`conceded` or `lives`.

## Not built

No turning the board: the clues have an orientation only in the sense that a number reads one way
up, and the original does not turn either. No pencil marks, no undo, and no long-press to plant on
a touchscreen: the double-tap is the deliberate gesture and a second one would be two ways to get
a life wrong. No sound.
