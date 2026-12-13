# Working on Sweeple

A two-player logic puzzle in the style of Sunflowers: React + TypeScript, Vite; no network and no
backend on your own, and a relay Worker for the two-player match. [README.md](README.md) is for a
player or a newcomer; **the design record is [DESIGN.md](DESIGN.md) and the four documents it
indexes**, in [`docs/design/`](docs/design/) — the requirements this was built to, and every
decision that is not obvious from the code. Read the one your change belongs to before changing
behaviour, and follow the requirement tags back to what was actually asked for.

**The record was written before the code, and the code is built to it** (WF-9). _Order of work_
in [workflow.md](docs/design/workflow.md) is the map: take the next milestone, build it to the
documents, and where a document holds a figure as a target, replace it with what you measured and
say when. Where the documents and the code you are about to write disagree, stop and change the
document first — in the same pull request — so the record never describes a game that does not
exist.

How the prose itself reads — voice, headings, the word list, and where this repo departs from
Google's style guide — is the `docs-style` skill in
[`.claude/skills/docs-style/`](.claude/skills/docs-style/SKILL.md). This file says what goes where;
that one says how the sentences read.

## Keep the design record up to date

**Any change to behaviour, structure or tuning lands with the matching design edit in the same
commit.** The record is the record of _why_, so a change that leaves it stale is not finished.

Put the edit in the one document the decision belongs to:

| Document                                       | Decisions about                                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------------------- |
| [gameplay.md](docs/design/gameplay.md)         | the rules of play: clues and marks, difficulty, lives, hints, what a match does  |
| [architecture.md](docs/design/architecture.md) | the layers, the solver, generation, persistence, the URL, the match relay        |
| [interface.md](docs/design/interface.md)       | input, layout, palette and motion, what is on the screen                         |
| [workflow.md](docs/design/workflow.md)         | building, testing and coverage, deploying, dependencies, the workflows, the plan |

[DESIGN.md](DESIGN.md) is the index and the rules for the requirement tags; it changes when the map
does, which is rarely. In particular:

- **New requirement or feedback** → add a row to the requirements table _of that one document_,
  with the next free number under that document's own prefix — `ARCH-`, `PLAY-`, `UX-` or `WF-` —
  and cite that tag where the prose explains how it is met. Do not renumber existing rows; they
  are referenced from the prose, from commit messages and from the issues they came from. Cite a
  requirement that lives in another document by its tag rather than copying its row.
- **Changed tuning** — the difficulty table, the technique targets, the what-if cap, timings — →
  update the figures, and re-measure rather than guessing. Numbers in these documents are meant
  to be real, and the ones marked as targets are waiting to become so.
- **New invariant, verdict, technique, hook, selector, script or action** → it goes in the
  relevant list. _Generation_, _The solver_, _Input_, _Structure_, _Building_ and _Testing_ all
  enumerate things and go stale silently.
- **A decision reversed** → say so, and why. Several sections already record a rule that
  Squiggle GB got wrong first; that history is the most useful part of the record.
- **A requirement dropped or not built** → move it to that document's own _Not built_ section
  rather than deleting it.

Tune the README too when what a player sees changes. It describes the same game in the same
voice, one level up.

Audit the whole of the document you are in, not only the paragraph you remember writing,
whenever a run of changes has gone in — per-turn edits drift, and sections go stale that way.

### Write so that two branches do not collide

On Squiggle GB the record was one file, and concurrent pull requests conflicted in it almost every
time. The split is what fixes that; these rules are what keep it fixed.

- **Edit inside the document your change belongs to, and leave the others alone.** A gameplay
  change has no business reflowing a paragraph in _Deploying_.
- **Do not reflow paragraphs you are not changing.** Prettier owns the wrapping, so a rewrapped
  paragraph is a whole-paragraph conflict for whoever else is in that file. Change the sentence,
  not the shape of the text around it.
- **Never write a figure that the next pull request moves.** No counts of tests, specs,
  requirements, hooks, files or lines. Say what is covered and let the code be the count.
- Figures that record a **measurement or a decision** stay, and are worth re-measuring: the
  difficulty table, the technique targets, animation timings, bundle sizes, the coverage numbers
  and the date they were taken. Those move when behaviour moves, which is when somebody reads
  them anyway.
- **Requirement numbers are per document, and the prefix is not decoration.** `PLAY-7` is the
  seventh row of gameplay.md and belongs nowhere else. Two branches adding to the _same_ document
  can still collide: whichever lands second moves to the next free number and updates its own
  citations.
- **Append where appending reads as well as inserting.** Two branches adding to the end of a
  list do not conflict; two rewriting the same paragraph do.

## Architecture rules

The model/controller/view split is enforced, not aspirational:

- `src/model/**` is plain TypeScript. No React, no DOM — ESLint's `no-restricted-imports` fails
  the lint run on an import of React, and `no-restricted-globals` on a reach for `document`,
  `window` or `navigator`, since the DOM arrives as a global rather than as an import. Game logic
  belongs here, which is what makes it testable in milliseconds.
  The solver, the generator, the reducer and the match fold all live here, and so does `wire.ts`,
  which imports nothing at all because the relay Worker imports it.
- `src/controller/**` is hooks and plain modules binding the model to _this_ runtime: input,
  persistence, the URL, the clipboard, timers, the socket.
- `src/view/**` takes props and renders. The closest it comes to logic is picking which copy goes
  with a verdict.

Three habits to keep:

- **Derive state, never synchronise it.** No hook copies model state into its own and reconciles
  it in an effect; external sources (the wall clock, `prefers-color-scheme`, an animation in
  flight) come through `useSyncExternalStore`. The react-hooks lint rules are on, and they say so.
- **Tiles carry `data-` attributes** for state (`data-kind`, `data-mark`, `data-owner`,
  `data-done`, `data-flash`, `data-hint`, `data-theirs`, `data-bloom`). CSS module class names are
  hashed, so
  e2e tests need something stable to hold.
- **The relay knows no solution.** A claim is a square index; the client checks a flower before
  it claims it and checks every claim it receives against its own board. Nothing that needs the
  solver goes anywhere near `worker/`.

## Before committing

Run the checks CI runs, in this order:

```sh
npm run lint && npm run format:check && npm run typecheck && npm test
npm run build
npm run test:worker  # the relay, with the Worker's coverage gate
npm run test:e2e   # when behaviour changed
```

CI runs exactly these. Prettier owns formatting of everything, Markdown included, so run
`npm run format` after editing a doc.

Tests are not optional for a bug fix: **write the check, run it against the broken code to
confirm it fails, then fix.** The documents claim this has been done for every fixed bug, and
that claim must stay true. Model-level rules (the solver's techniques, the generation invariants,
the paint path) get unit tests rather than only browser tests.

## Every change lands through a pull request

**Nothing goes onto `main` directly.** Work on a branch, push it, and open a PR — a one-line fix
and a doc edit as much as a feature. `.github/workflows/ci.yml` runs the checks in _Before
committing_ on every PR, and a diff nobody can read before it merges is the thing this rule
exists to stop.

**Opening it is part of finishing the work, not a separate decision.** Push the branch and open
the PR without being asked, and without stopping to check whether one is wanted — a pushed branch
nobody has been shown is an unfinished change.

- The body says what changed and _why_, and names the checks that were run. Where a bug is being
  fixed, say what the cause turned out to be, not only the symptom reported.
- A behaviour change carries its design edit in the same PR, per _Keep the design record up to
  date_ — the commit rule and the PR rule are the same rule.
- Getting CI green is the author's job, not the reviewer's. A red PR is work outstanding.
- Unrelated changes get their own PR. One branch that fixes a bug and re-tunes the generator is
  two reviews wearing one coat.

## Things that have bitten before

Every one of these bit Squiggle GB, and the same tooling is here.

- **`String.replace` interprets `$&`** in the replacement — `scripts/inline.mjs` uses
  function-form replacements and asserts no leftover references survive.
- **TypeScript is pinned to `~6.0.3`** because typescript-eslint's peer range stops earlier than
  6.1.
- **Playwright and the e2e runner image are pinned together**, at 1.65.1 and `ubuntu-26.04`:
  `playwright install --with-deps` refuses an OS its Playwright does not know, and
  `ubuntu-latest` moved underneath the old pin. Move one and check the other. The dev
  environment's browsers are at `/opt/pw-browsers`, so never run `playwright install` there
  without meaning to.
- **The e2e web server must bind explicitly.** `vite preview` with no `--host` binds whatever
  `localhost` resolves to first, which on an IPv6-first CI image is `::1` alone, while Playwright
  polls `127.0.0.1` — a silent 180-second timeout with no test ever running. The webServer command
  passes `--host 127.0.0.1`, and pipes stdout/stderr so a server that fails to start says why.
- **`reuseExistingServer` skips the build, not only the server.** Playwright skips the whole
  webServer command when something already answers on the port, and that command is
  `npm run build && npm run preview` — so a preview left running means the suite is run against a
  build it did not make. Reuse is off, and each checkout derives its own ports (WF-7).
- **A Durable Object keeps its storage between runs.** The relay suite passes once and then fails
  identically on rooms that are already full, unless each run gets a `--persist-to` path of its
  own.
- **A pull request that introduces a Durable Object cannot upload a preview** until the migration
  has been deployed from `main`; the dry run does not see it. Expect that on the pull request
  that first adds the relay, and say so in it.
- **The game state and the board it belongs to are one value**, held together in `useGame`, and
  must stay so: kept apart, a new board saves the old game under the new code for one render, and
  the clock does not restart.
