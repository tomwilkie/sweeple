# Systems and code structure

How the game is put together: the layers, what generates a board, the solver that proves it, what
is persisted, and the relay two players share. The rules it all serves are in
[gameplay.md](gameplay.md), what it looks like is in [interface.md](interface.md), and how it is
built, tested and shipped is in [workflow.md](workflow.md).

## Requirements

Only the requirements about structure and systems live here, numbered `ARCH-1` upwards — see
[DESIGN.md](../../DESIGN.md) for the other three tables and for how the numbering works.

| #      | Requirement                                                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| ARCH-1 | One self-contained page that opens straight from disk and plays through with no network; a match (PLAY-4) is the one mode that needs one       |
| ARCH-2 | React, TypeScript, model/controller/view separation, compiled and minified, modern single-page-app practice throughout, as Squiggle GB has it  |
| ARCH-3 | The same board code rebuilds the same board on every device: generation is seeded and deterministic, and nothing of the board crosses the wire |
| ARCH-4 | The relay never learns the solution: it sequences claims of squares and holds the log, and a client that lies moves nothing on the other board |
| ARCH-5 | A message added to the wire leaves a client that has never heard of it playable, so a match in flight across a deploy survives one             |
| ARCH-6 | A hidden developer menu that steps the game back an action, so a bug can be screenshotted rather than described, reachable with no keyboard    |
| ARCH-7 | The solver that rates a board is the solver that gives hints, so every board dealt is provably solvable by the techniques its level names      |

**ARCH-1 is written as Squiggle GB rewrote it**, after its match arrived: the game on your own is a
page with no backend, the generator and the solver ship in the bundle, and `npm run build:single`
writes the lot as one file. Two devices agreeing on who planted a flower first cannot be done without
something between them, so a match opens a socket to the relay under _The match relay_, and no room
on the fragment means no socket at all.

## Structure (ARCH-2)

Where everything lives:

```
src/model/               the game itself: plain TypeScript, no React and no DOM
src/controller/          React hooks binding the model to the browser
src/view/                presentational components and their CSS modules
src/styles/              the token file carrying both themes, and the global rules
worker/                  the match relay: a Worker of its own, with its own config
e2e/                     Playwright specs, run against a production build
scripts/                 the single-file bundler, the requirements registry test, and
                         the two helpers the deploy job needs
wrangler.jsonc           the Worker that serves the built site
docs/screenshot.png      the board mid-game, for the README
```

There is no `src/data/`: the game has no dictionary and no generated tables. Everything a board
needs is computed from its code.

**Model.** The board, the solver, the generator, and the game itself as a pure reducer over an
immutable `GameState`, with selectors for everything the screen needs. The modules, and what each
is answerable for:

- `types.ts` — the domain types: `LevelId`, `Technique`, `Difficulty`, `Cell`, `Mark`
  (`unknown`, `cross` or `flower`), `Owner`, `Verdict`, `Puzzle`, `Hint` and `GameState`. Its one
  import is a type and it is erased, since `solver.ts` imports this module for real and a hint
  holds the deduction it is showing.
- `rng.ts` — `mulberry32`, `below`, `shuffle` and `pick`, copied from Squiggle GB: the one
  source of randomness the generator draws on, so a seed is the whole of a board (ARCH-3).
- `grid.ts` — the geometry: the eight neighbours of every cell, computed once per size.
- `solver.ts` — the techniques, in the order a hint and a rating try them (ARCH-7): `deduce`
  finds the single next deduction from a board as it stands; `settle` runs the rules to a fixed
  point at a given level and says whether the board is solved; `rate` replays a board from empty
  and reports the tier and the counts the generator accepts on. See _The solver_.
- `generator.ts` — `generate(difficulty, seed)`: the steps under _Generation_, returning a
  `Puzzle` or null when the seed does not yield a board at that level. `deal` is the same work
  reporting how many candidates it drew, which is what the cost figures are measured with.
- `difficulties.ts` — the table under _Difficulty_ in [gameplay.md](gameplay.md), as data.
- `code.ts` — the board code, `hard-c28w2`, parsed out of a bare code, a fragment or a URL, and
  the room that rides on the end of it (see _Sharing and persistence_).
- `game.ts` — the reducer, and `historyReducer` around it (ARCH-6). Actions carry their own `now`,
  so even the clock is pure. Actions: `cross` and `clear` (a note made or taken back), `plant`
  (checked against the solution, and a mistake if wrong, PLAY-3), `fillAround` (the crosses a faded
  clue hands out, PLAY-13), `claimed` (a flower the relay confirmed, with its owner), `mistake`
  (either player's, from the log), `hint`, `giveUp`, `clock`, `pause`, `resume`,
  `countdown`. A `plant` carries `relayed`: a relay that will echo the mistake back is what makes
  the life wait for it, so in a match the cross and the red flash land at once and the life comes
  off a round trip later, and on your own there is nothing to wait for.
- `verdict.ts` — what a plant came to: `planted`, `wrong`, `settled` (a flower already stands
  there), `theirs` (the relay says the other player got there first) or `refused` (a clue tile, a
  paused or finished board). One classification decides the tile's flash and the readout (UX-18).
  It also holds the readings a verdict is judged against — `isCleared`, `isOut`, `isOver` and
  `isOpen` — because `verdictOf` cannot ask `game.ts` for them without the two importing each
  other. The pause `isOpen` reads is `pausedBy` rather than `pausedSince`: the second belongs to
  the clock, and a pause pressed during a count-in stops a clock that has not started, so a board
  hidden behind one would have gone on taking marks.
- `hint.ts` — turns a deduction into the two stages a hint shows (UX-15): the clues to look at,
  the squares it settles, and the sentence that says why.
- `progress.ts` — the reading the status bar draws: flowers planted by each player against the
  total, lives left, whether the board is finished and how, and `standing`, which calls a win,
  a loss or a draw and returns null on a board with one player (UX-7, UX-8).
- `match.ts` — the fold from the relay's log to owners, lives and whether the match is over. See
  _The match relay_.
- `opponentBloom.ts` — the fold from the same log to the queue of their flowers waiting to bloom
  on this screen, and the step that plays one (UX-6).
- `wire.ts` — what travels, importing nothing at all. See _The match relay_.

Nothing here imports React or touches the DOM, and two ESLint rules enforce that — one over the
imports and one over the globals the DOM arrives as — which is why all of it is unit-testable in
milliseconds without a browser. A third holds `wire.ts` to importing nothing at all.

**Controller.** React hooks for the parts that are about _this_ runtime: `useGame` (which board is
loaded, persistence and the URL), `useBoardInput` (pointer handling: the tap, the
double-tap window, the paint-drag and the right-click, UX-1, UX-2), `useKeys` (the cursor and the
two keys, UX-16), `useFlash`, `useToast`, `useMenu`, `useTheme` (UX-4), `useMatch`, `useHash`,
`useRoom` and `useDevMenu` (ARCH-6); plus plain modules for `storage`, `share` (the platform's share sheet and the clipboard
behind it, UX-3), `wallClock` (the one interval every reader of the clock subscribes to, through
`useSyncExternalStore`), `matchSocket` — a plain class, so reconnecting and asking only for what
was missed are testable without a browser — and `opponentBlooms`, the clock behind UX-6, a plain
class for the same reason and read through `useSyncExternalStore`. The pointer arithmetic that
turns a drag into the run of squares it crossed lives in `paintPath.ts` and is pure and
separately tested.

**Five hooks this record named before the code, and the code did not need.** Each is a case where
the layering the record asked for turned out to be cheaper one layer down than it looked from
outside.

- `useElapsed` was to have wrapped the wall clock and returned the board's elapsed seconds. The
  reducer's `elapsedSeconds` is a pure function of the state and a moment, so the screen reads
  `useWallSeconds` and passes it in; a hook between the two would have held nothing.
- `useHint` was to have owned the hint on the screen. The hint is in `GameState`, because it has
  to survive a board being saved and come off on its own when its squares are marked, so the
  reducer owns it and `hintView` turns it into what is drawn.
- `useCountdown` was to have owned the count-in. `countdownUntil` is in `GameState` for the same
  reason the hint is, and what is left is one `countdown` action and one reading of the wall
  clock. The action is dispatched from a layout effect, not an effect. The render that learns
  the match is open has nothing to hide the board behind until the dispatch lands, and an effect
  runs after that render is painted, so the board was in the page for one frame before every
  count. Playwright 1.56 sampled past that frame; 1.65 caught it in the rejoin spec, whose
  wait for the board was satisfied by the flash and whose next assertion then ran out under the
  count. A layout effect runs before the paint and its re-render is flushed in the same task, so
  nothing in the page or watching it can see the board ahead of the count (PLAY-8).
- `useOpponentBloom` was to have wrapped the bloom queue. `opponentBlooms.ts` already exposes
  `subscribe` and `getSnapshot`, which is exactly what `useSyncExternalStore` takes, so the App
  calls it directly rather than through a hook that would only pass the two along.
- `useRematch` was to have sat beside `useRoom`. A rematch is `mintCode`, one message to the
  relay and `useRoom.moveTo` when the answer comes back; there was no state for a hook to hold.

**View.** Components that take props and render, with CSS modules and a token file carrying both
themes: `App`, `Chrome`, `Board` with `Square` and `Clue` inside it, `Status`, `Actions`,
`HintPanel`, `HelpDialog`, `Waiting`, `Countdown`, `Paused`, `DevMenu`, and `messages.ts`, which
is where every line of copy lives. No game logic: the closest it comes is choosing which copy goes
with an outcome.

Three habits, kept from Squiggle GB because each was learned there the hard way:

- **State is derived, not synchronised.** No hook copies model state into its own state and
  reconciles it in an effect. The flash is computed from the last verdict, the clock from
  `useSyncExternalStore` over the wall clock, whether a match is still waiting for its second
  player from the relay's own roster, and the other player's flower blooming from a plain class
  read through `useSyncExternalStore` rather than from a hook's state: an animation in flight is
  an external source, not model state copied into a component. The react-hooks lint rules are on,
  and they say so.
- **Tiles carry `data-` attributes for their state**: `data-kind` (`clue` or `square`),
  `data-value` on a clue, `data-done` on a faded one, `data-mark` (`none`, `cross` or `flower`),
  `data-owner` (`you` or `them`), `data-flash` (`wrong` or `settled`), `data-hint` (`clue`,
  `target` or `pivot`), `data-theirs` (`cross` or `mistake`) where the other player has marked a
  square you have not (PLAY-5), and `data-bloom` while their flower is landing. CSS module class names are
  hashed, so the browser specs need something stable to hold. The same reasoning puts
  `data-found` and `data-total` on the progress bar, `data-segment` and `data-flowers` on its
  segments, `data-flowers`, `data-lives` and `data-you` on the tiles under it, `data-status`,
  `data-players` and `data-outcome` on the status panel, `data-paused` on the play area, and
  `data-count` on the countdown.
- **The clock never reads backwards** (UX-12). `useElapsed` floors the wall clock to whole
  seconds so `useSyncExternalStore` has a stable snapshot, while `runningSince` keeps millisecond
  precision, so a board started mid-second could see the floored clock a second behind it.
  `elapsedSeconds` clamps its delta at zero in the model and `formatClock` clamps again, since
  `Math.floor` and `%` both keep the sign of a negative dividend. Squiggle GB shipped a `-1:-1`
  before both clamps were in.

## The solver (ARCH-7)

The solver is the game's proof that a board is fair, and it is also its hint system and its
difficulty rating, which is what keeps the three from disagreeing: a board is dealt only when
this code can settle every square of it, a hint is the next deduction this code finds, and the
level is the hardest technique this code needed. It is a port of the original's, whose author
published the design in the game's own _How difficulty works_, and the techniques and their order
are kept exactly, so that a board rated Hard here plays like one there.

A board state, for the solver, is one of four values per cell: a clue, or a square that is
unknown, crossed or flowered. A clue's **remaining** count is its number less the flowers already
around it, and its **unknowns** are the squares around it not yet settled. The techniques, in
the order tried — always the simplest that applies, which is how a careful player works:

1. **Basic.** A clue with nothing remaining crosses all its unknowns; a clue with exactly as many
   unknowns as it has remaining flowers them all.
2. **Subset.** Two clues within two rows and two columns of each other, where every unknown one
   sees the other sees too. The bigger clue's private squares are all flowers if the difference
   in remaining counts is their number, and all crosses if the difference is zero.
3. **Overlap.** Two such clues that share some unknowns and each see some of their own. The shared
   patch can hold at least `max(0, A − |A's own|, B − |B's own|)` flowers and at most
   `min(|shared|, A, B)`; if A's remaining count less the most the patch can hold is the size of
   A's own squares, those are all flowers, and if A's remaining count less the fewest is zero,
   they are all crosses.
4. **What-if.** For a square touching a clue, suppose a flower there, then a cross, and from each
   hypothesis fire the basic rule one clue at a time, at most `MAX_WHAT_IF_FIRINGS` (four)
   times. A hypothesis that leaves a clue with too many flowers, or with no way to reach its
   number, is refuted, and the square must be the other thing. The chain is counted in firings so
   a hint can say how long it is and a rating can say how deep a board goes, and the deduction
   carries which of the two ways the clue broke, so a hint can say that too.

`settle` runs those at a fixed point, each level including the ones under it; `deduce` returns the
first one that applies, with the clues and squares involved and the numbers a hint needs to say
why; and `rate` replays a board from empty with `deduce`, counting the basic, subset, overlap
and what-if steps, how many deductions it took in all, the longest and the total chain, the
openings on the empty board, and the average width — how many basic moves were available at each
step, which is what places an Easy board as more or less forgiving. The tier is the hardest
technique the replay needed. The original's fifth pass, either-way, and its longer chain cap are
not ported (see _Not built_ in [gameplay.md](gameplay.md)); the shape leaves room for both.
`deduce` and `settle` take the cap as an argument defaulting to `MAX_WHAT_IF_FIRINGS`, which is
what that room amounts to, and what lets a test show a board coming out one firing past the cap
and not at it.

Two rules about the port are worth stating. **The solver is deterministic**: nothing in it draws a
random number, and the cells and clues are scanned in index order, so the same board rates the
same on every machine and a hint is the same hint on both players' screens — which is what lets
a mistake be checked on the client and a claim be verified on the other side (ARCH-4). And **a
what-if only ever fires the basic rule**, never the two-clue rules, so a chain a hint asks a
player to follow is four steps of counting at most and needs no pencil marks, which is the
original's reason for the cap and the reason pencil marks are not built.

## Generation (ARCH-3, ARCH-7)

Given a difficulty and a seed, every draw from the seeded `Rng` and nothing else:

1. **Plant the solution.** Each cell holds a flower with probability 0.45. On a level that
   forbids zero clues, ring two random corners with flowers and make the corners clues, so the
   board opens on two instant basic moves without a 0. Step 4 may take a corner clue back off,
   which is why the openings floor is checked at acceptance rather than assumed from here —
   see _Zero clues_ under _Difficulty_ in [gameplay.md](gameplay.md).
2. **Seed the clues.** Make a fraction of the cells clues at random — about 22% on Easy, 18% on the
   rest, avoiding cells that would read 0 where zeros are forbidden. A cell that becomes a clue
   loses any flower it held: clue tiles hold none and count none.
3. **Add clues until it solves.** Compute every clue's number, run `settle` at the level's
   technique, and while any square is left undecided, turn one undecided square into a clue and
   go again. Adding a clue only ever adds information, so this terminates.
4. **Minimise.** Take the clues in a shuffled order and remove each one whose removal leaves the
   board solvable at the level; keep a clue anyway with the level's spare-clue chance (65% on
   Easy, none elsewhere). Zero clues are protected down to the level's minimum and removed first
   above its maximum, and a board still short of its minimum gets a 0 added on a square that
   holds no flower and has no flower around it.
5. **Rate and accept.** Rate the result. Accept it only if it is solvable, its tier is the level
   asked for, its zero count is in the level's range, its openings meet the level's floor, and
   the technique counts meet the level's targets under _Difficulty_ in
   [gameplay.md](gameplay.md). Otherwise draw again from the same `Rng`, up to `ATTEMPTS` times,
   and return null when none is accepted.

**A seed that yields no board yields none, rather than the closest thing.** The original serves
its best candidate after its attempts run out and flags it under the board; a code here promises
its level, so `generate` returns null instead and `useGame.newGrid` mints another seed. That is
Squiggle GB's shape, and it is what lets the difficulty table mean what it says (PLAY-2). A test
asserts that the same seed rebuilds the same board and that a rejected seed is rejected on every
machine.

Invariants a dealt board guarantees, all asserted by the tests: the solver settles every square
using the level's techniques and nothing harder, and the squares it settles agree with the
planted solution on every one (so the solution is unique and the mistake check is against the
same truth a hint reasons from); every clue's number counts the flowers around it; the tier is the
one asked for; the zero count, the openings and the technique counts are inside the level's rule;
no clue tile holds a flower; and the same seed rebuilds the same board.

**Cost was measured rather than assumed, and this is the one place the record expected trouble.**
The original prefers a pre-generated bank when online and generates only as a fallback, which says
its generator is not instant: minimising runs a full solve per clue and Expert's what-if pass is
the expensive one. Measured over 60 boards a level on 2026-09-18, on Node 22, the median Expert
deal is 136 ms and the slowest of the 60 is 982 ms; the figures per level are the table under
_Difficulty_ in [gameplay.md](gameplay.md). **So generation runs on the main thread behind a
_dealing_ state**, which is what the rule written before the measurement asked for: the median
Expert deal is well under the half second that would have sent it to a Web Worker instead. The
worker stays the answer if that median ever crosses it — the model has no dictionary to copy
across, so it costs nothing but the plumbing — and a bank is not, since it would give up
unlimited boards and the seeded code for a table to maintain.

**`ATTEMPTS` is 150, and the number came from the tail rather than the median.** A seed takes
24 candidates on average at Expert and the worst of 60 took 113, so a cap of 60 — the first
number tried — threw away about one Expert seed in 14 that would have come out. At 150 every
seed of 60 yielded a board at every level, and the worst case a player can wait through is a
barren seed and its replacement, which is bounded by roughly a second. `deal` reports the
candidates it drew, which is where that figure comes from.

## Sharing and persistence

This is the machinery under three rules stated elsewhere: sharing a board (UX-3, see _Sharing a
board_ in [interface.md](interface.md)), a new board starting clean (PLAY-12, see _A new board
starts clean_ in [gameplay.md](gameplay.md)), and a clock that never reads backwards (UX-12).

Every board has a code — `hard-c28w2` — that is level plus seed in base 36, and the fragment of
the page's URL carries it. **Share** sends a link to it: into the device's share sheet where
there is one, and otherwise to the clipboard; where the clipboard is blocked, as it is in a
sandboxed frame, it falls back to `execCommand` and then to a selectable field in the help
dialog. That dialog also takes a bare code, because a link cannot always carry a fragment into
an embedded context. A link opened in a tab already running the game arrives as a fragment
change, not a page load, so `hashchange` switches boards.

Progress is saved **per board code**, twelve most recent, rather than in one slot — opening
somebody else's board must not throw your own away. A snapshot holds the marks, whose the flowers
are, the lives, the hints used, the clock, whether the board was given up and whether it was
paused, so a board put away paused is still paused on the next visit (PLAY-17). It comes back
paused by you, since the pause is yours to lift, and in a match the relay says whose the pause is
before anything is drawn, so nothing rests on that. In a match the flowers and the lives are the
relay's to say, so a rejoin replays the log over the snapshot rather than trusting it.

The level last asked for is kept apart from all that, in `sweeple:level`, because it is a
preference rather than a board: one slot, overwritten, and unreadable content reads as no
preference rather than as a level (PLAY-18). Only the gestures that name a level write it —
_New game_, _Rematch_ and _Start a match_ — so a board arrived at by a link leaves it alone.

A saved game is only ever written against the board it was built from, and `useGame` holds the
two together in one reducer value for that reason (PLAY-12). Squiggle GB kept them apart at first
— the board being played in one piece of state, the game in another — and moving to a new board
set the first a render before the second, so the save ran with the new code and the old game and
filed the outgoing clock and marks under the incoming board. The symptom reported there was that
the clock did not restart; the write also carried a finished board's ending onto a fresh one.
Building it as one value from the start is cheaper than finding that again.

## The match relay (PLAY-4, ARCH-4)

The rules a match plays by are in _Two players, one board_ in [gameplay.md](gameplay.md); what
follows is how they are carried between two devices. Most of it is Squiggle GB's relay with a
different payload, and where a decision is repeated here it is because this record has to stand
on its own.

### How it is built

`src/model/wire.ts` is what travels, and it **imports nothing**. That is the rule that keeps the
relay small: it holds the claim, event, pause and concession shapes, the guards that check a
message before it is believed, and the bounds. A client may say `claim`, `mistake`, `cross`,
`pause`, `resume`, `concede` or `rematch`; the relay answers with `welcome`, `events`, `players`,
`pause`, `conceded` or `rematch`. A claim is the index of a square and nothing else; a mistake is
the index of the square it was made on; a cross is a list of indices and whether they go on or
come off, so a stroke across the board and a faded clue's fill are each one message rather than
one a square (PLAY-5). An event is any of the three, stamped by the relay with a gapless sequence
number, the player and the relay's own time. Nothing of the solver goes in, so the deployed Worker
stays a few kilobytes and knows no solution (ARCH-4): every square a client names is a number the
relay repeats, and what any of them means is the receiving screen's to work out against its own
board.

**A cross message names at most as many squares as the biggest board has**, which is the one
bound in `wire.ts` that exists for a hostile client rather than for a correct one: a stroke may
legitimately cover every square there is, and nothing honest needs more.

`worker/index.ts` is the Durable Object, one per room, keyed by board code and room code. It
appends a claim only if that square is unclaimed, and hands a losing claimer **the event that
beat them** — which is what tells their screen the square is gone _and whose it is_, in one
message, rather than a bare refusal. The loser hears that event twice, once in the broadcast and
once as the answer to the claim they lost, because the relay cannot know which reached them
first; both the fold and the bloom queue take events by sequence number, so the second copy
settles nothing new. It appends a mistake unconditionally: nobody contests one. A cross is
appended unconditionally too, for the same reason, and is refused only where a claim is — through
a pause, and once a player has spent their lives.

**A room's blank state is a function, not a constant.** A shared object handed to every new room
is one every new room then mutates, so the second room of a process opens holding the first
one's sequence numbers, seats, pause and concession. The relay suite caught exactly that on its
first run against a real Worker: 15 specs of 27 failed, and the log of a fresh room began at
sequence 2.
Sockets are hibernated, so the in-memory log is rebuilt from storage on every wake rather than
only at first use; events are stored a key each, so the log has no size ceiling to keep an eye
on. A player who drops keeps their seat: rejoining is not joining, which is how a round survives
a locked phone, and a reconnect closes the socket it replaces. A third player is turned away.

`src/model/match.ts` is the fold over that log, and everything the game wants to know comes out
of it: who owns which flower, what the other player has crossed and where their mistakes went
(PLAY-5), how many lives each player has left, whether the board is cleared, and whether a player
is out (PLAY-6). It **switches on the event kind rather than falling through to a claim**, so an
event kind a later relay adds advances the sequence and is otherwise ignored rather than being
read as something it is not (ARCH-5). Three rules in it are worth naming. **A gap stops the fold**
rather than being skipped: a hole would silently lose whoever owned the flowers inside it, so the
caller sees the sequence fall short and asks again from there. **A claim the solution says is not
a flower still advances the sequence and plants nothing**, because refusing to would wedge the
fold on one bad event for ever, and because that is the whole of what a lying client can do
(ARCH-4): its claim reaches the log, and the other screen checks it against the board and draws
nothing. And **the third mistake ends the match in the fold, not in the relay**: a player with
`MAX_LIVES` mistakes in the log has lost, both screens read that from the same log and land on
the same verdict, and a rejoin replays the mistakes and lands there too. The relay does refuse
claims from a room where any player has spent their lives, since it can count and a log that goes
on growing after the match is over is noise, but nothing depends on the refusal.

### The pause, and how it travels (PLAY-9)

**The relay decides, not the screen.** A press sends `pause` and hides nothing until the relay
answers, the same rule as a claim and for the same reason: two players pressing inside a round
trip is the same problem as two claiming one square, and the Durable Object is the one thing that
can settle it. The first press in wins; the second is a no-op on a room already paused, and its
sender is told whose pause it is. **Claims are refused while paused**, by the relay rather than
by the screen — a client that kept sending would otherwise bank flowers behind a pause it called
itself.

**The pause is room state, not an event.** It is stored under its own key rather than appended to
the log: the log is an append-only record of who planted what, replayed to work out the score,
while a pause comes and goes, and putting it in there would mean a rejoining player replayed
every pause of the match to discover whether one is on. It is persisted beside `players` and
rebuilt in the same `blockConcurrencyWhile` on every wake, so a room that dozed off paused wakes
up paused, and a player who drops mid-pause comes back paused from their `welcome` and is still
barred from resuming if it was not theirs.

**What crosses the wire is a duration, never a timestamp.** Three clocks are involved — two
players and the relay — and none of them agree. A `Pause` carries `forMs`, how long it has run at
the moment of sending, which each side turns into a local time by counting back from its own
`Date.now()`. A timestamp would be wrong on arrival by whatever the two clocks differ by, which
on a phone left un-synced is minutes.

**The clock stops where it stood.** `GameState` carries `pausedSince`, and `elapsedSeconds` reads
to that moment rather than to now, so the wait costs neither player. Resuming pushes
`runningSince` forward by exactly the length of the pause rather than banking whole seconds, so
ten pauses do not shave ten seconds off, and never past `now`, which is what a player rejoining
mid-pause needs. The grace an abandoned pause lapses after is the one thing the relay takes from
its environment (`PAUSE_GRACE_MS`), because a test suite cannot wait two minutes out.

### The hidden board, and the held clock (PLAY-8)

**The new board comes off the existing path.** `useGame.newGrid` is what every level in the _New
game_ menu calls; it returns the code it moved to, so `startMatch` hangs the room on that board in
the same gesture. Minting a seed a second way in `useRoom` would be the obvious mistake.

**`matchOpen` is the whole of the reveal rule**, and it lives in the model with the rest of the
match: two players on the roster, or any event in the log. The relay keeps a seat for good, so
its roster only ever grows, which is what makes this survive a locked phone and a reload; the
event log is the second way in, for the case where the roster is not to hand but flowers have
plainly been planted. `useMatch` derives `waiting` from it, and the App derives everything else
from `waiting`: no hook holds a "have they arrived yet" flag of its own. What this costs is a
beat: a reloaded page knows nothing about the roster until the relay's `welcome` lands, so it
shows _Connecting…_ for that round trip before the board comes back.

**The clock is held, not restarted.** The reducer takes a `clock` action — running or not, with
its own `now` — and the App asks for it to run only while the board is on the screen: not while
a match waits, not while it counts in, and not while it is paused. It is idempotent on purpose:
the effect says what it wants every render rather than tracking what it last said.

**Idempotent means the very same object, not an equal one.** `historyReducer` hands back the
history it was given when an action changed nothing, and `useGame`'s reducer hands back the same
`Loaded`; `useMatch` and `useRoom` memoise what they return. Each of those was a copy at first,
and the four together were an infinite render: an effect ran, dispatched a no-op, got a new
object, and ran again. React stopped it with error 185 and a blank page, which is how it was
found. The test that pins it asserts object identity rather than equality. A finished
board's clock is left alone, because that is the time it took. The countdown is `countdownUntil`
in the same state, a moment the clock starts at; `countdownLeft` reads it against `now`, and the
hook is the interval that asks.

### The concession, and how it travels (PLAY-6)

**A concession is room state, not an event**, for the reason a pause is not one either: it is
one fact about the match rather than a move. It is stored under its own key, rebuilt on every
wake, and carried by every `welcome`, which is what brings a player who dropped back to a match
that is over rather than to a board nobody else is playing. It carries `forMs` the way a pause
does, so the clock on a rejoining screen reads the time the match took rather than that plus the
time away.

**The relay answers everything sent after one.** A conceded match is over, so a claim, a pause
and a second concession all come back as the concession itself rather than being appended or
dropped, because a client told nothing cannot tell a message that was refused from one that was
lost.

**A concession is the one client message that does not wait for the relay's answer** (ARCH-5). A
forfeit cannot be refused — it is your own board and your own match to give away — and a client
that needed the relay's leave to stop playing would be the worse thing to ship: a preview build
of this site talks to the _deployed_ relay (see _Deploying_ in [workflow.md](workflow.md)), so a
page that knows a message and a relay that does not is the ordinary case on a pull request.
Pressing **Give up** therefore ends that board at once and sends the concession, and the answer
that comes back is a no-op on the sender's own screen.

**A client that has never heard of a message is not broken by it** (ARCH-5). Every `ServerMessage`
is a tagged union a client ignores the unknown members of, and every field added to `welcome` is
optional to a reader that predates it; the guard in `wire.ts` knows every client message the
relay does, so the relay never takes a message and says nothing. Running out of lives needs no
new message at all — it is mistakes in the log, which the first version of the wire already
carries — which is the shape to prefer when a rule can be expressed as events already there.

### The rematch, and how it travels (PLAY-10)

**The room a rematch keeps is not the room on the relay.** A player thinks of the room as the
other player, and it is a code on the end of the fragment; a Durable Object is named by the board
code _and_ that code (`roomPath` in `wire.ts`), so the moment the board changes both players are
in a different room of the relay's. Keeping the room code is what carries the other player, and
the screen that presses nothing has to be told where the game went over the only channel both
screens are on: the room they are leaving.

**So the code of the next board crosses the wire, and the relay settles which one.** A press
sends `rematch` with a code and moves nothing; the relay stores the first code it is given,
broadcasts it to both sockets, the sender included, and each screen works out the fragment for
itself. Two players pressing inside a round trip would otherwise mint a board each and move to
different ones, which is the one failure that cannot be recovered from. It is room state, stored
under its own key and carried by every `welcome`, so a player who dropped before the rematch is
sent after the others. The relay refuses one while the room is paused, for the reason it refuses
a claim, and takes one from a conceded room, since a conceded match is exactly the finished match
a rematch is for — that guard is read before the concession's. A board code is checked by its
shape on the way in (`isGridCode`) and parsed properly by the client before it reaches the
fragment, because it is the one thing a client says that the relay hands to the other player
verbatim.

**A sequence number belongs to the room that minted it, so everything counted in one is keyed by
`roomPath`.** This was got wrong first, and the shape of it is worth keeping. `useMatch` held one
reducer state for the life of the page and `OpponentBlooms` one queue, so a rematch's `welcome`
was folded into the room that had just ended: the old log's events stayed in `events`, its
highest number stayed as the catch-up mark and as the bloom queue's high-water mark, and the
concession that ended it stayed beside them. The new room's log starts again at zero, so the
board a rematch landed on read its own first round as a backlog it had already seen and drew none
of it. What a player saw was a double-click that planted nothing: the claim went to the relay,
the relay appended it, and the flower appeared on neither screen. Every message the socket
delivers is stamped with the room it came from, and a message from a room the state is not
already holding starts that state from nothing; the bloom queue starts a queue of its own the
same way, dropping whatever was still waiting for the board they left.

## Stepping an action back (ARCH-6)

A hidden developer menu takes the game back one dispatch at a time, so a bug can be caught on the
way past and screenshotted rather than described from memory. **Ctrl+Alt+D opens it**, read off
`event.code` rather than `event.key` because holding Alt rewrites `key` on several layouts, and
**five taps on the wordmark inside two seconds open it too**, for the phone, where the bugs worth
screenshotting happen. The window is measured from the first tap of the five, so drumming slowly
never adds up to the gesture; the handler counts `pointerdown` from the primary button only, never
calls `preventDefault`, and hangs off the `<h1>` itself so the controls beside it are left alone.
With the menu shut there is nothing of it in the page.

**The history is a stack of past `GameState`s, and it lives in the model.** Every state the
reducer returns is immutable, so keeping the one from before each action costs a reference and
undoes anything — a cross, a flower, a mistake, a give-up — with no inverse action to get wrong.
`historyReducer` wraps `gameReducer`, `undo` steps back one, and `HISTORY_LIMIT` bounds the stack
at 20. Only what a player did goes on the stack: the clock, the relay's pause, a flower the relay
confirmed and the other player's mistakes do not, because those are the game keeping itself
straight. The stack is not persisted, a step back is, and a new board starts a new stack.

**A step back is off in a match.** The relay log is append-only and the other player has already
been shown the claim, so nothing local can un-send it. The menu still opens in a match, with the
button dead and a line saying why, and the model refuses a step into a pause for its own reason:
the state behind a pause was running, and restoring it would put the board back on screen while
the other player is away from theirs.

## Not built

The relay accepts a socket from any origin, since a room code is the only thing guarding it,
which is proportionate for a game two people play against each other and would not be for
anything else. No routing library: one screen, and the board code lives in the fragment. No
state-management library either — a reducer in the model and a handful of hooks around it is the
whole of it. No service worker and no manifest: the original installs as an app and works
offline through a cache, while this page opens from disk and needs no cache to do the same.
