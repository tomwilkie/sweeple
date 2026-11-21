# Game play and dynamics

What a player is asked to do, what the game does back, and the rules a board is generated and
scored against. The machinery underneath is in [architecture.md](architecture.md); how any of it
looks and feels is in [interface.md](interface.md).

## Requirements

Only the requirements about play live here, numbered `PLAY-1` upwards — see
[DESIGN.md](../../DESIGN.md) for the other three tables and for how the numbering works.

| #       | Requirement                                                                                                                                                                                         |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PLAY-1  | A logic puzzle in the style of [Sunflowers](https://sunflowersgame.com): number clues say how many flowers stand around them, and every board is solvable by logic alone, with no guess ever needed |
| PLAY-2  | Four difficulties, each named for the hardest kind of reasoning the board forces, and every board dealt at a level really forces it                                                                 |
| PLAY-3  | A wrong flower costs a life, and a board gives three; a cross costs nothing, ever                                                                                                                   |
| PLAY-4  | Two players race one board live, each on their own device, the first to plant a flower taking it                                                                                                    |
| PLAY-5  | In a match each player sees the other's working: their crosses, and the squares their wrong flowers went on, drawn as theirs and never over a mark of your own                                      |
| PLAY-6  | A player who runs out of lives in a match loses it, and giving up in a match concedes it: play ends for both players and the win goes to the other one                                              |
| PLAY-7  | A match scores one point a flower, runs until the last flower is planted, and goes to whoever planted more                                                                                          |
| PLAY-8  | Starting a match deals a new board, hidden from both players until the second one joins, and counts both screens in before the board appears, at the start and after a pause                        |
| PLAY-9  | A match can be paused: it hides the board for both players, and only the player who paused it can start it again, until the pause lapses                                                            |
| PLAY-10 | A finished board can be played again: a fresh board at the same level, and in a match the same two players on it                                                                                    |
| PLAY-11 | On your own, a hint shows the next deduction and explains it, one hint per deduction; there are no hints in a match                                                                                 |
| PLAY-12 | A new board starts clean: the clock back to zero, three lives, and nothing carried over from the board before it                                                                                    |
| PLAY-13 | A clue whose flowers are all planted fades, and tapping it crosses the squares around it that are left                                                                                              |
| PLAY-14 | A wrong flower turns into a cross, since the mistake has already told the player the square is empty                                                                                                |
| PLAY-15 | Giving up on your own ends the board and shows where every flower was                                                                                                                               |
| PLAY-16 | In a match a 0 clue fades on either player's crosses: the other player's working counts towards a clue as well as showing beside it                                                                 |
| PLAY-17 | A board on your own can be paused too: the clock stops and the board comes off the screen until the player who paused it asks for it back                                                           |
| PLAY-18 | A board dealt without one asked for is dealt at the level the player last asked for, and at Easy until they have asked for one                                                                      |

The rows up to PLAY-16 are the opening brief and what it takes to meet it, written down before any
of it was built; the rest came from playing the game, and the prose says which. The match (PLAY-4)
is the point of the project — the puzzle exists, and a good version of it is linked from PLAY-1 —
so the decisions under _Two players, one board_ were settled first and the
solo game is built to fit them. Where a rule was carried over from
[Squiggle GB](https://github.com/tomwilkie/squiggle), the sibling word hunt whose workflow and
structure this project copies, the section says so; the reasons are repeated here in full rather than
cited, because this record has to stand on its own.

## The game

A board is a square grid. Some of its squares are **clues**: a fixed tile showing a number from
0 to 8, which is how many flowers stand in the eight squares around it. The rest are **squares**
to be settled: each holds a flower or nothing. A clue tile never holds a flower and is never
counted by the clues around it — only squares count.

A player makes two marks on a square:

- a **flower**, which is a claim that a flower stands there. It is checked the moment it lands
  (PLAY-3): a flower on an empty square is a mistake, costs a life, and turns into a cross
  (PLAY-14);
- a **cross**, which is a note that the square is empty. Crosses are never checked and never cost
  anything. A wrong cross is a wrong note, and the player finds out when the clues stop adding
  up.

The board is finished when every flower is planted. Crosses are optional: a player who keeps them
in their head can finish a board without one. That is what makes a cross a note and a flower a
move: only a flower is checked, and only a flower can cost anything.

**A wrong flower becomes a cross, which departs from the original.** Sunflowers leaves a wrong
flower on the board drawn red until the player clears it, and its hint system opens with "fix that
first". The only thing to do with a red flower is take it off, and the one thing a mistake has
taught the player is that the square is empty — which is exactly what a cross says. So the tile
flashes red, a life comes off, and what is left on the square is a cross. It costs the board a
state: a square is unknown, crossed or flowered, and nothing else.

**Every board has one solution, and logic reaches it.** A board is dealt only after the solver in
_The solver_ in [architecture.md](architecture.md) has settled every square of it using nothing
but the techniques its level names (ARCH-7). A square the solver can settle is a square a player
can settle, so no board ever asks for a guess (PLAY-1). It also follows that the solution is
unique: if it were not, some square would be undecidable and the solver would have stopped short
of it.

**A satisfied clue fades (PLAY-13).** When the flowers around a clue number what it asks for, the
tile fades, which tells a player at a glance where the work is left. A faded clue is also a
shortcut: tapping it puts a cross on every square around it that is still blank, because they must
all be empty. A 0 waits until every square around it is crossed before it fades, since it would
otherwise fade on an empty board. In a match the fade counts both players' flowers, because both
stand on the board, and a 0 counts both players' crosses (PLAY-16): every square a 0 sees is
empty, so a cross on one is right whoever made it, and a 0 left dark under eight crosses reads as
a clue that has not been settled when it has. The square a wrong flower of theirs went on counts
the same way — the relay has said there is no flower there. Tapping a 0 that their crosses faded
puts crosses of your own on those squares, which is how their working becomes marks you can play
on.

## A new board starts clean (PLAY-12)

_New game_ deals a board with nothing of the last one on it: the clock back to zero, three lives,
no hints used, no _gave up_, and none of the marks from the board you left. Every level in the
_New game_ menu deals a fresh board, the one being played included; a saved board comes back by its
code, through a link or the field in _How to play_ (see _Sharing and persistence_ in
[architecture.md](architecture.md)).

Squiggle GB got the carry-over wrong once, and the lesson is worth writing down before the code
exists rather than after: a board can inherit the last board's progress without anybody asking it
to if the board being played and the game state are two pieces of state kept in step. They are one
value here, and the reason is in _Sharing and persistence_ in [architecture.md](architecture.md).

## Difficulty (PLAY-2)

Difficulty is the hardest kind of reasoning a board forces. The original names five techniques
and a tier for each; this game builds the first four and leaves the fifth to _Not built_.

| Level  | Grid | The hardest reasoning it forces                                                                                                                               | Zero clues | Spare clues kept | Openings |
| ------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------- | -------- |
| Easy   | 6×6  | **basic**: one clue settles its own squares, because it is already satisfied or has exactly as many blanks left as flowers it still needs                     | 1–2        | 65%              | 3        |
| Medium | 8×8  | **subset**: two clues compared, where everything one of them sees the other sees too, so subtracting the smaller settles the squares only the bigger one sees | 1–2        | none             | 2        |
| Hard   | 8×8  | **overlap**: two clues share some squares, and the most and the fewest flowers the shared patch can hold settle the squares only one of them sees             | exactly 1  | none             | 2        |
| Expert | 8×8  | **what-if**: suppose a flower, or a cross, on a square, follow the basic rule from there, and watch a clue break; the square must then be the other thing     | none       | none             | 2        |

The columns are the generator's levers, and they are the original's, kept because they are the
result of its author's tuning against real play rather than a guess made here:

- **Technique** is the level. A board is rated by replaying it from empty with the solver, which
  always takes the simplest deduction available — the way a careful player would — and records
  what it was forced to use. A Medium board must force at least two subset deductions, a Hard
  board at least two overlaps and one subset, an Expert board at least two what-ifs with at least
  one of them needing a chain of two steps, since a one-step what-if plays like an overlap. A
  what-if chain is capped at four steps of the basic rule (`MAX_WHAT_IF_FIRINGS`), so every one a
  player is asked for can be held in the head without pencil marks.
- **Zero clues** are free openings — a 0 settles every square around it at a glance — so the
  easier levels carry one or two and Expert carries none. Expert gets its openings another way:
  the generator plants a full ring of flowers around two corners and clues the corners, which are
  instant basic moves without a 0 on the board. Minimising then takes a corner clue back off
  wherever the board still comes out without it, so a finished Expert board carries nought, one
  or two of them; the openings floor at acceptance is what guarantees the way in, and the corners
  are what make a board with one likely enough to be worth dealing for.
- **Spare clues kept** is how much redundancy survives the generator's minimising pass. Easy
  keeps about two thirds of the clues it could have removed, which is what makes an Easy board
  wide and forgiving; the other levels are stripped to the bone.
- **Openings** is the least number of basic moves visible on the empty board. Without it a
  stripped board can open with no way in and demand its hardest technique as the first move, which
  reads as a blank stare rather than a puzzle.

**The level is remembered, and Easy is only where a player starts (PLAY-18).** Opening the game
with nothing on the end of the address — the bare domain, a bookmark, the app on a phone's home
screen — used to deal Easy every time, so a player who had settled on Hard picked their level out
of the menu on every visit. The level asked for is kept in `sweeple:level`, beside the saved
boards rather than among them, and it is what such a visit is dealt at.

**What counts as asking is the gesture, not the board.** Choosing a level from _New game_ counts,
and so does pressing _Rematch_ or _Start a match_, since both say what level they are for. Opening
somebody else's link does not, and neither does being carried to a rematch by the relay: a board
sent to you is their choice of level, and a player who is sent one Expert board has not taken up
Expert. The rule is worth the extra thought because the other one is worse in the case that
matters — a first-time player following a friend's link would meet Expert on their next visit,
having never asked for it.

**The grid is 6×6 for Easy and 8×8 for the rest, and the technique is the lever, not the size.**
Bigger boards would have been the obvious way to make a level harder, and they are the wrong one
here for the reason the phone decides: at 8×8 a tile is barely wide enough for a double-tap once
the gutters UX-5 asks for have had their 44px either side, and the measured widths are under
_Layout_ in [interface.md](interface.md). The original ships 6×6 and 8×8 only, for what reads as the same reason. About 45% of the
squares dealt hold a flower, before clues are laid over some of them.

**The columns of this table are levers, and they are the original's tuning rather than anything
measured here.** What a level deals with them set that way is measured, and this is what 60 boards
a level came to on 2026-09-18:

| Level  | Flowers to find | Clues | Candidates a seed took | Median deal | Slowest deal | Width |
| ------ | --------------- | ----- | ---------------------- | ----------- | ------------ | ----- |
| Easy   | 10.3            | 14.2  | 2.8                    | 1 ms        | 7 ms         | 2.86  |
| Medium | 17.1            | 21.9  | 2.7                    | 5 ms        | 25 ms        | 1.81  |
| Hard   | 18.6            | 20.8  | 12.9                   | 25 ms       | 168 ms       | 1.44  |
| Expert | 21.1            | 21.4  | 24.3                   | 136 ms      | 982 ms       | 1.39  |

Width is the average width the solver reports: how many basic moves stood available at each step.
It falls from 2.86 to 1.39 across the four levels, which is the spare clues Easy keeps showing up
as the thing they were kept for — an Easy board offers a player about two ways in at every step,
and an Expert board offers one. Every seed of the 60 yielded a board at every level. What a deal
costs, and what follows from it, is _Generation_ in [architecture.md](architecture.md).

## Lives (PLAY-3)

A board gives three lives, and a wrong flower takes one. A third mistake ends the board on your
own; in a match it loses the match (PLAY-6). Crosses never cost a life: a player who marks every
empty square wrong finds out from the clues, not from the counter.

Three is the original's number and it is kept, with the reason the original's author gave when
asked to make planting a single tap: the action that can cost a life is the one that gets the
deliberate gesture (UX-1), and three lives is enough that a slipped finger is survivable and few
enough that guessing is not a strategy. What that means in a match is under _Scoring_.

## Help you ask for

- **Hint** (PLAY-11) — on your own, and only on your own. A press finds the next deduction from
  the board as it stands, simplest technique first, and shows it in two stages: first the clue or
  clues it reasons from, so the player can try to see it; then the squares it settles, and one
  sentence saying why. One press is one hint however many stages are read, and a hint stays on
  the screen until its squares are marked or it is dismissed. What the stages say and show is
  _A hint on the screen_ in [interface.md](interface.md) (UX-15). Hints are unlimited and cost
  nothing but the word **Perfect** on a finished board, which goes to a solve with no hints and
  no mistakes.
- **Give up** (PLAY-15) — ends the board and plants every flower where it was, so a player who
  is stuck sees the board they could not finish. In a match it concedes (PLAY-6). It asks twice
  in both, for the reason under _Out of lives, and giving up_.

**There are no hints in a match**, and the alternative was considered. Squiggle GB lets a player
ask for help in a match and prices it: a word handed over scores nothing. The same rule here —
a flower a hint pointed at scores nothing — is half a rule, because a hint that settles crosses
gives away deductions the player then converts into full-price flowers a move later, and there is
no price for that a player could work out in their head. The other half of the argument is that
in a match the help is already there: every flower the other player plants is a deduction handed
over, and the board gets easier for both of you as it fills. So a match is played on what the two
of you can see, and the hint button is not on the screen.

## Two players, one board (PLAY-4, PLAY-5, PLAY-7)

Two people, two devices, one board. Half of that is free: a board code is level plus seed,
generation is deterministic, and a test asserts the same seed rebuilds the same board — so both
machines build the identical clues and the identical solution out of a dozen characters, with
nothing of the board crossing the wire (see _Sharing and persistence_ in
[architecture.md](architecture.md)). What has to be shared is only who planted what.

### Scoring (PLAY-7)

**One flower, one point.** The board is a race to plant the flowers, every flower is the same
shape, and the winner is whoever planted more of them when the last one lands. An even number of
flowers can end level, and that is a draw.

Two other rules were on the table. **Weighting a flower by the reasoning it took** — a what-if
flower worth more than a basic one — reads well and cannot be computed: how hard a square was
depends on what was already on the board when it was settled, and the two screens see the
flowers land in the relay's order, a round trip apart, so they could disagree about the price of
the same flower. **Deducting for mistakes** instead of taking lives puts the cost of a wrong
flower next to the reward for a right one, and a 50/50 guess at even odds is then worth taking
whenever it also denies the other player a square. Lives make guessing expensive without any
arithmetic: a wrong flower is a third of the match (PLAY-6), and a player with two lives spent
plays the rest of the board with none to spare. The cost accepted is that a player with a big
enough lead can afford to guess at the end, which is the same cost Squiggle GB accepts of an early
lead settling the result.

### The match (PLAY-4)

The decisions in this section were recorded before any of it existed, because they cost more to
re-derive than to write down. All of it is built to them.

- **The first to plant a flower takes it**, and the other player sees the flower land — theirs,
  in their colour, blooming on the square (UX-6). That is not a spoiler: a flower is a fact about
  the board, the clues around it fade for both of you, and a player kept in the dark about it would
  go on deducing a square that was already settled. Both players scoring a contested flower would
  break the pairing.
- **You see the other player's working (PLAY-5), and this reverses the rule the game shipped
  with.** Crosses used to stay on the device that made them: a cross was a note, a flower was a
  move, and only moves were shared. The argument was that sharing crosses turns note-taking into a
  gift — every empty square you mark is a deduction the other player no longer has to make — so
  the player who kept the tidiest board would be handing the match away. What that argument missed
  is what a match is for. Two people on one board want to watch each other work, and a screen where
  the other player is visible only three or four times a round, when a flower happens to land, is a
  screen they are barely on. The information it hands over is real and it is the price: a careful
  player's crosses are worth having, and a match is a little more co-operative than it was. That
  is the trade, made deliberately. Their crosses are drawn as theirs and never over a mark of your
  own, so their working sits beside yours rather than replacing the deduction you were about to
  make.
- **Their working counts as well as shows (PLAY-16).** A cross of theirs was drawn on your board
  and read by nothing else on it, so a 0 clue went on waiting for crosses of your own: a match
  could end with a 0 sitting dark under eight crosses, every one of them theirs, and a fade whose
  whole job is to say where the work is left saying there was work left on a square nobody had to
  touch. Counting their crosses hands over nothing PLAY-5 had not handed over already — their
  notes were on the screen either way — and it can hand over nothing wrong, because every square
  a 0 sees is empty whoever crossed it. A counting clue needs no rule of its own: it reads
  flowers, and a flower is on both boards from the moment the relay confirms it.
- **A flower of theirs can still land on a square you had crossed.** The flower wins, because it
  was checked and your note was not, and the bloom on the square is what tells you the note was
  wrong. The reverse happens too: a cross of theirs can sit on a square you go on to plant, and
  yours covers it.
- **A round runs until the last flower is planted**, which gives it two halves. The scramble for
  the openings and the basic moves is competitive; what is left after that is the hard remainder
  with the cheap squares stripped out, and each flower either of you plants unlocks more for both,
  so the end of a board is effectively co-operative. The cost, accepted: a big early lead settles
  the result while there is still board to clear.
- **Lives are per player, and a mistake travels with the square it was made on (PLAY-5).** Each
  player has three, a wrong flower is an event on the relay's log like a planted one, and both
  screens count both players' lives from the log. Where it was travels too, and that is the second
  half of the reversal this list opens with: the square was kept back on the same reasoning —
  telling the other player which square is empty hands them the deduction the mistake paid for —
  and it is given up for the same reason. A mistake is the most interesting thing that happens to
  the other player in a round, and a life coming off a bar with nothing on the board to point at
  is a statistic rather than a moment. The square is marked in red on your board and stays there
  for the rest of it; a cross of theirs laid over it afterwards does not cover it, since the two
  say different things about the same square.
- **`flowers` is the union of both players' finds, with an `owners` map beside it.** This is
  the choice that keeps the blast radius small, and it is Squiggle GB's. Every selector the board
  is drawn from — which clues have faded, which squares are settled, whether the board is finished
  — asks "what is planted", which is a union question, so all of them stay right unedited.
  Ownership is a parallel map that only scoring and the status bar consult. A board on your own
  is then a match with one player who owns everything, rather than a second code path.
- **Square indices cross the wire, not flowers.** Both sides hold the same board, so a claim is
  the index of a square, a cross is a list of them, and a mistake is one. The relay never learns
  the solution and never needs the solver (ARCH-4); the rules stay in `src/model/`, where they
  are testable in milliseconds. A client only ever claims a square it has checked is a flower,
  and the receiving screen checks every claim against its own solution before believing it, so a
  client that lies moves nothing on the other board.
- **The relay is a Durable Object**, one per room, over a WebSocket. First-planter scoring needs
  an authoritative order for the case where both players plant the same flower inside a round
  trip, and a Durable Object is exactly that: single-threaded, one room, one sequence. It also
  holds the event log, so a phone that locks mid-round rejoins from its last sequence number
  instead of losing the match.
- **A flower is confirmed before it commits**, rather than drawn at once and taken back if the
  other player got there first. On a home connection that costs perhaps 20–40 ms per plant, which
  nobody can feel; a flower lifted off the screen after it has landed is the thing that would be
  felt. A mistake is the exception: it cannot be contested, so the cross and the red flash land
  at once and the life comes off when the relay echoes the event, a round trip later.
- **A match deals its own board, and hides it until both players are there (PLAY-8).** Starting
  a match from the board on screen would give whoever started it a head start of however long
  they had been looking at it, and then let them go on looking while the invite was in the post.
  So _Start a match_ deals a fresh board down the path the _New game_ menu takes, hangs the room
  on that, and shows the waiting screen instead of the board until the room has two players.
- **A match is the one mode that needs a network.** "No network" cannot hold for a mode whose
  whole point is two devices agreeing, so the game on your own opens from disk and plays through
  with no network, and a match is the exception — ARCH-1 says so in its own row (see
  _Requirements_ in [architecture.md](architecture.md)).

### Out of lives, and giving up (PLAY-6)

**A third mistake loses the match**, the way it loses a board on your own, and the match ends for
both players: the winner's screen says so, and both boards show the solution. The other answer
— the player out of lives sits and watches while the other clears the board — leaves the survivor
racing nobody, which by then is a solo board they did not ask for, and leaves the loser watching a
board they cannot touch. A match that has ended for one of you has ended.

**Give up** stands in the actions in a match as it does on your own, and in a match it concedes:
play ends for both players and the match goes to the other one, whatever the count stood at. A
player who had planted more flowers and gives up has still lost it. The three other answers
Squiggle GB turned down are turned down here for the same reasons: ending the match where it stood
makes giving up a way to bank a lead; dropping out leaves the other player racing nobody; and
offering no way out means a match is left by closing the tab.

**Both boards end, and both show the solution**, since the match is over and the flowers are what
either of them wants to see at that point. What tells the two screens apart is the verdict:
**You win** with _They ran out of lives_ or _They gave up_ under it, and the other way round on
the other screen (see _Who won_ in [interface.md](interface.md)).

**The button says what it costs, and asks twice, on your own as in a match.** The first press
arms it and the label says what the second one does — **Concede the match?** in a match,
**Reveal the board?** on your own — and the second press does it. On your own it took one press
at first, on the reasoning that ending a board costs nobody else anything, and that reasoning
was reversed: the button stands 8px from **Pause** in a row a phone is tapped on, a revealed
board cannot be taken back (there is no undo, see _Not built_), and an action that is both
irreversible and a thumb's width from a common one is the one kind the interface guidelines say
to ask about. Two presses are cheap; a board lost to a slip is not. An armed button never
outlives the moment it was pressed in: a pause and a count take the actions off the screen with
the board, and a board that has ended disarms it.

**A match that has ended stays ended.** A player who reloads, or whose phone locked before they
heard, comes back to a finished match rather than a live one: the relay holds the concession and
the log holds the mistakes, and both are handed to whoever joins. How each travels is in
_The match relay_ in [architecture.md](architecture.md).

### Pausing (PLAY-9, PLAY-17)

Somebody has to answer the door. **Pause** is in the actions under the board, in a match and on
your own alike, and it does the same two things in both: it stops the clock and it takes the board
off the screen.

**A pause on your own was left out of the first build, and that was wrong.** The reasoning was
that there is nobody to hide the board from and the clock is yours to lose, so a solo player could
close the tab. Both halves fail. A board is scored on its clock whether one player or two is on
it, and **Perfect** is the only thing a solo board is played for besides the time — so a player
who has to get up wants the clock stopped, not forgiven. And the board is the other half: whoever
else is in the room reads it while it is on the screen, which is the same reason a match hides it.
PLAY-17 came out of that, from playing the game rather than from the brief.

**On your own the pause is the reducer's, not the relay's.** There is nothing to settle between
two screens, so the button dispatches `pause` and **Resume** dispatches `resume`, and the clock
effect follows the board being off the screen exactly as it does in a match — the game has one
rule for a stopped clock rather than two. Two things follow from holding it locally. It is saved
with the rest of the board, so a board put away paused is still paused on the next visit, with the
clock where it stopped (_Sharing and persistence_ in [architecture.md](architecture.md)). And there
is no grace period and no count-in: nobody is waiting on the other side of either, and the player
who paused is the only player there is, so **Resume** hands the board straight back.

**Hiding is real, not a curtain.** The board is not rendered while a pause is on: a panel stands
where the board was, so there are no clues in the page for the player who paused to read out of
devtools while the other one is away from the screen. A pause that only dimmed the board would be
a way to buy thinking time, which is the opposite of what a pause is for.

**An abandoned pause lapses after two minutes.** Somebody has to be able to get the board back
if the player who paused never comes back, or a match is held hostage for ever. The rule is purely
the length of the pause: after `PAUSE_GRACE_MS` either player may lift it, the relay enforces it,
and every pause message carries the grace so both screens light the Resume button at the same
moment. "After the pauser's socket has been gone a while" is truer to the case being guarded
against and was turned down because the other client cannot predict it — it does not know who is
connected — so its button would be a guess the relay refused, and a button that silently does
nothing is worse than a rule that is occasionally impatient.

The relay is what enforces all of that rather than either screen, and what travels between them
is a duration rather than a time — see _The match relay_ in [architecture.md](architecture.md).
Lifting a pause does not hand the board straight back: it counts both screens in first (PLAY-8),
because the player who has been away from theirs needs the same five seconds as the one who has
not.

### The wait, and the count-in (PLAY-8)

Starting a match deals a new board and keeps it out of sight until there are two of you. The board
that is dealt, what is drawn while the wait lasts, and the clock that is not yet running are all
one rule: nobody sees the clues before both players can.

**The hiding is real, and it is worth being plain about what it is not.** While a match is
waiting the board, the status and the actions are not rendered at all, and the keyboard reaches
nothing. What it cannot do is keep the puzzle secret from a determined player at their own screen:
the board code is in their address bar, generation is deterministic, and the generator is in the
bundle they have already downloaded. So this stops a head start, not cheating — somebody who
opens a console and rebuilds the puzzle could always have done that — and no client-side answer
exists while both machines build the board from a dozen characters. Hiding it server-side would
mean the relay knowing the solution, which is the one thing the design is arranged not to do
(ARCH-4).

**Then both screens count five seconds down, and the board appears at zero.** The moment the
second player joins, and the moment a pause lifts, the count runs — long enough to put the phone
down, pick the board up and look at it, which is what a race between two people needs and what
neither the wait nor the pause can give on its own. A board on your own opens at once: there is
nobody to be fair to. The count is local to each client and deliberately not relayed: each screen
counts on its own clock from the moment it hears the news, which costs exactness — one player can
see the board perhaps 40 ms before the other — and buys a protocol that is a log of flowers and
pauses rather than a clock synchroniser. The board is not there to read while the count runs, for
the reason it is not there during a pause, and the five seconds come off nobody's clock: the
clock starts at the end of the count on a match opening, and holds where the pause froze it until
the count runs out on a resume.

The edge cases, and what each does: a reload mid-count lands behind a fresh count of five, which
is what stops a reload being a way to skip it; a pause pressed during a count cancels it and the
resume starts a new one; the other player dropping changes nothing, since the room keeps their
seat; and a board that ends mid-count — the other player planting the last flower on a resume —
has nothing left to count for, so the endcard is what appears.

### A rematch (PLAY-10)

**A rematch is the same game again: the same level, a new board.** The level is kept because what a
player wants after a board is another of the same rather than a different sitting, and the seed is
fresh because the board that finished is finished with. Nothing else travels: the clock, the
count and the lives belong to the board they were spent on, and a rematch starts as clean as any
new board does (PLAY-12).

**In a match it is the same two players as well**, which is the part that takes work. The room
rides on the fragment beside the board code, and the relay keys a room by both halves, so a new
board is a new room and the other player's screen would never hear of it. What crosses instead is
the code of the board to move to, over the room they are already in: one screen offers it, the
relay settles it, and both screens move themselves. Neither player sends a link, and the player
who pressed nothing is carried along — _The match relay_ in [architecture.md](architecture.md)
is how. A rematch is offered once the board is finished, whichever way it finished, and the new
board arrives the way any match board does: hidden until both players are on it, and then
counted in (PLAY-8).

**On your own there is nobody to agree with and no room to keep**, so a rematch is the fresh
board at the level being played that _New game_ already deals, down that same path. Where the
button is, and why it is in the Share menu rather than beside the levels, is _Playing it again_
in [interface.md](interface.md) (UX-17).

## Not built

**The fifth technique.** The original's Insane tier demands what-if chains longer than the
Expert cap and an _either-way_ deduction: try a pivot square both ways, watch neither break
anything, and notice that both chains force the same value onto some other square. It is the one
tier where the original says keeping notes helps, and a game with no pencil marks (following) has
no business dealing it. The solver is written so a fifth level is a longer chain cap and one more
pass, and the difficulty table gains a row when it arrives.

**No pencil marks and no undo.** Pencil mode lets the original's player try a hypothesis on the
board and then accept or discard the marks; undo steps a stroke back. Both are conveniences
around crosses, which are already free to make and free to take off with a tap, and neither is
needed to finish a board at any level dealt here. The developer menu steps the game back for a
bug report (ARCH-6), which is a different job.

**No daily board.** Generation is seeded, so a daily board is a code whose seed is the date and
nothing more — `easy-<day>` dealt to everybody who opens the page that day — and the door is
left open for it. What it would need that this does not have is a place to keep streaks and
compare times, which is the accounts and leaderboards that are not built either.

**No rating on the screen and no estimated time.** The original places every board on a 0–100
scale inside its tier's band and prints a time it expects the solve to take. The rating engine is
here, since it is what the generator accepts a board on, but a match is scored in flowers and a
solo board in time, mistakes and hints, and a second number beside those said nothing a player
could act on.

**No tutorial, no puzzle bank, no archive, no shared statistics.** The original teaches the
rules on a fixed 4×4, deals from a pre-generated bank of numbered boards, and compares a solve
against the global average for that board. The help dialog carries the rules; seeds are the bank;
and there is no server to hold anybody's times.

No accounts, no names (the tiles under the bar say _You_ and _Them_), no more than two players,
and no spectating.
