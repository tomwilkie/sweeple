# Sweeple — design

A two-player logic puzzle in the style of [Sunflowers](https://sunflowersgame.com): number clues
say how many flowers stand in the squares around them, every board can be solved by reasoning
alone, and two players race to plant the flowers on one board, each from their own device. A
React and TypeScript app, built with Vite. On your own it needs no network and no backend; a match
(PLAY-4) is the one mode that talks to anything, and what it talks to is a relay of a few
kilobytes.

The name is Minesweeper with people in it, which is the whole idea: the original is a
reverse Minesweeper you cannot lose by guessing, and this is that puzzle with somebody else on the
board.

These documents record what was asked for, how it works, and the decisions that are not obvious
from the code. They are the record of _why_, so a change that leaves them stale is not finished.
**They were written before the code**, from the brief and from a study of the original, and the
code is built to them (WF-9): where a document holds a figure as a target rather than a
measurement, it says so, and the build replaces it.

## Where this comes from

[Squiggle GB](https://github.com/tomwilkie/squiggle) is the sibling project: a British English
word hunt with a live two-player match, built by the same person to the same working rules. This
project copies its workflow, its layering, its relay and the shape of its design record on
purpose, so that anybody who can work on one can work on the other, and so that the lessons that
project paid for — a clock that read `-1:-1`, a pause that was only a curtain, forty comments
citing the wrong requirement — are built in here rather than found again. Where a decision is
Squiggle GB's, the document says so and still gives the reason in full, because this record has to
stand on its own.

## The four documents

They live in [`docs/design/`](docs/design/), one per kind of decision, because on Squiggle GB one
file was a conflict on every pull request that touched it and two branches in flight almost always
did. A change lands in the document its decision belongs to, and cites the others rather than
repeating them.

| Document                                                  | What belongs in it                                                                                               |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [Game play and dynamics](docs/design/gameplay.md)         | the rules: clues, flowers and crosses, difficulty and the techniques, lives, hints, what a match does            |
| [Systems and code structure](docs/design/architecture.md) | the layers and the model/controller/view split, the solver, generation, persistence and the URL, the match relay |
| [Look, layout and interaction](docs/design/interface.md)  | tapping, dragging and the keyboard, the palette and the themes, layout and phone rules, what a match looks like  |
| [Development workflow](docs/design/workflow.md)           | building, the test suites and the coverage gate, deploying and previews, dependencies, the order of work         |

Each ends with its own _Not built_ section, for the requirements that were dropped or never built
in that area.

## Requirements

Each requirement is numbered under the prefix of the document it lives in — `ARCH-` for
[architecture.md](docs/design/architecture.md), `PLAY-` for [gameplay.md](docs/design/gameplay.md),
`UX-` for [interface.md](docs/design/interface.md) and `WF-` for
[workflow.md](docs/design/workflow.md) — and **each one lives in exactly one of the four tables**,
the one whose prose explains how it is met. Other documents cite the tag rather than repeating the
row.

**A prefix per document is what keeps two branches out of each other's numbers** (WF-8). Under one
shared sequence every branch in flight reaches for the same next free number whatever it is about,
so a change to the board and a change to the deploy cannot both be written without one of them
landing on a number the other has taken. Four sequences clash only when two branches add a
requirement to the same document — and those two are editing the same table and the same prose in
any case. Squiggle GB started with one sequence, had one number taken by two branches and another
by three, and switched; this project starts with the prefixes.

Numbers are never reused and never renumbered: the prose cites them, and so do commit messages,
pull requests and the issues they came from. A new requirement takes the next free number under its
own document's prefix; if two branches in flight take the same one, the second to land moves to the
next free number and updates its own citations.

**A row says what is wanted, not what was first asked for.** When a later round contradicts a
requirement, the two are compacted into one: the earlier row is rewritten to the requirement as it
holds, and the prose that explained the old reading says what changed and why. Where the later row
then says nothing the compacted one does not, it stays in the table reading _Folded into_ the row
that absorbed it, so its number is still defined for the commits and comments that cite it. A table
that keeps two rows arguing with each other is not a record of what was asked for; it is a record of
the order the asks arrived in, which is what the git history is for.

**A test holds the registry to this.** `scripts/requirements.test.ts` reads the four tables and
fails if a row sits under another document's prefix, if a document's numbering has a gap, or if
anything in the documents or the code cites a tag no table defines. It reads the code as well as
the documents, because comments are where citations rot unseen.

[CLAUDE.md](CLAUDE.md) has the rules for keeping all of this true, and for keeping it out of the
way of concurrent work.
