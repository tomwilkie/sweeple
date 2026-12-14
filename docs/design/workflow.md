# Development workflow

How the project is built, tested, deployed and kept current. What any of it is in service of is
in [gameplay.md](gameplay.md), [architecture.md](architecture.md) and [interface.md](interface.md).

## Requirements

Only the requirements about the workflow live here, numbered `WF-1` upwards — see
[DESIGN.md](../../DESIGN.md) for the other three tables and for how the numbering works.

| #     | Requirement                                                                                                                                                           |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WF-1  | Every merge to `main` publishes a new version, and every pull request carries a link to a playable preview of it                                                      |
| WF-2  | Dependencies and the actions CI runs on are kept current on their own, as pull requests                                                                               |
| WF-3  | The site answers on a domain of its own, `sweeple.cmp.mov`, and the README sends a reader there                                                                       |
| WF-4  | Tagging `@claude` on an issue can actually finish the job: run the checks and push a branch                                                                           |
| WF-5  | Test coverage is measured, and a check stops it slipping                                                                                                              |
| WF-6  | The prose has a house style of its own, written down where it is read                                                                                                 |
| WF-7  | Several checkouts can run the browser suite at once, and a run never tests a build it did not make                                                                    |
| WF-8  | Requirement numbers carry a prefix per document, so two branches writing about different parts of the game cannot collide over one                                    |
| WF-9  | The design record precedes the code: every milestone is built to these documents, and the figures they hold as targets are replaced by measurements as they are taken |
| WF-10 | Either workflow takes whichever Anthropic credential the repository has, and a repository with none gets a skipped check rather than a red one                        |
| WF-11 | Pull requests from bots skip the Claude review; the required checks gate them                                                                                         |
| WF-12 | On a public repository, only the owner, a member or a collaborator can start a Claude run by writing `@claude`                                                        |

**This project copies Squiggle GB's workflow wholesale**, which is what the brief asked for, and
every requirement here except WF-9 is that project's requirement with the name changed. The
reasons are repeated rather than cited, because a reader of this record may not have the other
one, and because the workflow is the part most worth getting right before the first line of code:
a pull request with checks, a preview and a review comment on it is the environment the rest of
the game is built in.

## Building

`npm run build` typechecks and emits a minified, hashed build into `dist/`. There is no
dictionary chunk to split out, so the build is one application chunk and its CSS, which makes the
cold visit small: the whole game is the model, the hooks and the views, and the model is a solver
and a generator of a few hundred lines. `npm run build:single` produces the same game as one
self-contained HTML file in `dist-single/` through `scripts/inline.mjs`, for contexts that can
only take a single file (ARCH-1). `npm run screenshot` drives the game through the browser suite
to retake the README's picture (UX-11), which is why the recipe is a spec rather than a note. Sourcemaps come with every build,
the ones CI publishes included — see _Deploying_.

`scripts/inline.mjs` uses function-form replacements and asserts no leftover references survive,
because `String.replace` interprets `$&` in a replacement string and the built JavaScript contains
it. Squiggle GB found that one in production.

## Testing

Tests are not optional for a bug fix, and the record claims it: **write the check, run it against
the broken code to confirm it fails, then fix**, and say so in the pull request. Model-level rules
get unit tests rather than only browser tests. Where a check in this section exists for a bug that was fixed,
it has been run against the broken code to confirm it fails, and that claim has to stay true.

The unit suite (Vitest) covers the model, the pure parts of the controller and the deploy
helpers:

- **The solver** (ARCH-7), technique by technique, on hand-built boards small enough to reason
  about in a comment beside the test: that a satisfied clue crosses its blanks and a clue with as
  many blanks as flowers plants them; that a subset settles the bigger clue's private squares both
  ways; that an overlap settles a clue's own squares from the bounds on the shared patch, and
  leaves them alone when the bounds allow either; that a what-if refutes a hypothesis within the
  cap and not one step past it; that `deduce` returns the simplest technique that applies when
  several do; and that `rate` names the tier of a board built to force each technique. The
  either-way and deep-chain passes are not built (see _Not built_ in [gameplay.md](gameplay.md)),
  and a test asserts the solver stops short of a board that needs them rather than guessing.
- **The generator** (ARCH-3): every invariant under _Generation_ in
  [architecture.md](architecture.md), across every level and a run of seeds; that the same seed
  rebuilds the same board and a seed no candidate passes for yields none; and that the difficulty
  table gets harder in the sense it claims — a Medium board forces a subset, a Hard an overlap,
  an Expert a what-if — with the zero-clue rule and the openings floor holding on each.
- **The reducer**: every verdict and transition; that a wrong flower costs a life and becomes a
  cross, that a third ends the board, and that a cross never costs anything (PLAY-3, PLAY-14);
  that a faded clue's fill crosses only blanks (PLAY-13); that a hint is one hint however many
  stages are read (PLAY-11); that a new board starts clean (PLAY-12); snapshot round trips; and
  the history stack — that a player's actions go on it and the game's own do not, that it is
  bounded, and that a step back is refused into a pause and in a match (ARCH-6).
- **The hint text** (UX-15): one sentence per technique against a hand-built board, with the
  numbers in it read off the deduction rather than typed into the test.
- **The clock** (UX-12, PLAY-9, PLAY-8): that it never reads below zero; that a pause stops it
  where it stood however long the pause runs, that several pauses add up and the sub-second
  remainder survives; that a held clock stays at zero however long the wait, starts from zero
  when released, and is idempotent; and that the five seconds of a count come off nobody's clock
  at either end, that a pause cancels a count and a resume starts another, and that a board
  ending mid-count has nothing left to count for.
- **The match fold** (PLAY-4, PLAY-6): that a flower goes to whoever claimed it first, that a
  replayed tail changes nothing, that a gap stops the fold, that a claim on a square the solution
  says is empty plants nothing and advances the sequence, that both players' lives are read from
  the log, and that a third mistake ends the match with the other player winning.
- **The other player's flower** (UX-6): that their flowers are queued and mine are not, that a
  `welcome` backlog is skipped whole and the first live flower after it still blooms, that
  offering the same log twice queues nothing twice, and that a flurry lands the stalest without a
  bloom rather than the one on screen; and over fake timers, that a bloom runs and clears, that a
  second waits, and that `prefers-reduced-motion` lands the lot at once.
- **The status reading** (UX-7, UX-8): a solo bar and a match split two ways, a player who has
  planted nothing, a bar that fills, a lost life moving neither segment, and which way `standing`
  calls a win, a loss and a draw.
- **The wire guards** in `wire.ts`, because they are the only thing between a hostile client and
  the event log; **the board code**, round-tripping every level and seed out of a bare code, a
  fragment or a fragment carrying a room; **the paint path** (UX-2), that a drag between two
  squares names every square between them; and **the deploy helpers**, that a branch name comes
  out as a legal preview alias, that it plus the Worker's name fits a DNS label, and that the
  preview URLs are read back from what wrangler recorded.

The requirement tags get a test of their own, `scripts/requirements.test.ts`, copied from
Squiggle GB: it fails if a row sits under another document's prefix, if a document's numbering has
a gap, or if anything in these documents or the code cites a tag no table defines (WF-8). It
reads the code as well as the four documents, because comments are where citations rot unseen.

The relay suite (`npm run test:worker`) runs against a real Worker under `wrangler dev`, two
WebSocket clients at a time, because the property the whole design rests on — that one of two
simultaneous claims wins and the other is told who beat them — cannot be asserted about a pure
function. It covers joining, a third player turned away, a dropped player taking their own seat
back, a contested square, gapless numbering, a rejoin replaying only the unseen tail, a mistake
appended without contest, claims refused once a player's lives are spent, rubbish from a client
dropped without reaching the log, the pause in every case _The pause, and how it travels_ in
[architecture.md](architecture.md) names, the concession answering everything sent after it, and
the rematch settling on one code. The grace has to be short for the lapse case, which is why the
relay takes it from `PAUSE_GRACE_MS` and this suite is the only thing that sets it. That suite
needs a state directory of its own — `--persist-to` a fresh path per run — because a Durable
Object keeps its storage on disk between runs, and a green relay suite proves nothing if it has
been run twice against the same rooms. It takes a **port the operating system says is free**
rather than a fixed one, for the reason the browser suite derives its pair (WF-7): a fixed port
meets a `wrangler dev` that a previous run left behind, and "Address already in use" reads like
a broken relay rather than a busy machine. The `relay` job in `.github/workflows/ci.yml` runs it
on every pull request, and `deploy` waits on it as it waits on `check` and `e2e`.

End-to-end tests (Playwright) run against a production build, over three projects — a desktop and
a phone viewport, plus a **match** project for the two-player specs — so the phone rules are
checked where they apply rather than asserted about a resized desktop: the tap, the double-tap
and the right-click (UX-1), a drag painting crosses and a fast drag missing none (UX-2), the
keyboard, and a focused button keeping Enter and Space from the board (UX-16), the menus opening on their first item and walked by the arrows, a wrong flower costing a life and becoming a cross with the red flash and the
amber one on a settled square (UX-18), a faded clue filling its blanks, a hint in both stages with
its highlights on the board and gone afterwards and the readout clear of its panel (UX-15), the
theme toggle, sharing, a bad code refused with a line saying so, the help dialog opening on its
heading (UX-21), the page growing with the root font size (UX-25), the glass going solid and the
rules coming back when more contrast is asked for (UX-26), reload,
starting a new board (PLAY-12), finishing one, giving one up on the second press, pausing one on your own and taking it
up where it stopped after a resume and after a reload (PLAY-17), the level a bare visit is dealt
at (PLAY-18), the gutters (UX-5, skipped on
desktop, the one skip in the suite), no horizontal overflow at 390px, the chrome row and the menus
at both widths (UX-13), the font sweep (UX-14), and the two links out of the page (UX-10). The
page object waits for the board code it asked for rather than for any board, so a spec cannot
pass by looking at the previous puzzle, and it rebuilds the puzzle from the code with the model's
own generator, which is how a spec knows where the flowers are.

The match project runs against the real Worker under `wrangler dev`, two browser contexts at
once. **Its rooms are named at random rather than counted**, because each Playwright worker is a
process of its own: a counter starts at zero in both, two tests ask for the same room, and the
relay turns the third and fourth player away with a 409 that reads as a broken match. The relay
it talks to gets a `--persist-to` path of its own per run, outside the checkout, for the reason
the relay suite does — a fixed one means the second run finds every room already full. The specs
are: that a flower one player plants blooms on the other's screen marked as theirs and counted
on both bars, that a reload replays none of it (UX-6), that a pause takes the tiles out of both
pages with only the pauser's Resume live (PLAY-9), that starting a match shows no clue in the DOM
and no typing reaches the game until the second player joins and the count runs out (PLAY-8),
that a third mistake ends the match on both screens with the right banner on each, that a
give-up concedes (PLAY-6), and that a rematch lands both screens on the same new code in the same
room with a flower still crossing between them afterwards (PLAY-10).

**Each checkout serves on ports of its own, and no run reuses a server it did not start (WF-7).**
The two servers Playwright brings up — the site, and the relay beside it — take a pair of ports
derived from the working directory, so worktrees of this repository can run the suite at the same
time without meeting on one; `SWEEPLE_E2E_PORT` pins the pair where that is wanted. Reuse is off
for both. What reuse skips is not a second server but the whole command, and the command is
`npm run build && npm run preview`: a preview left running from earlier means the suite runs
against whatever was built then, and across worktrees against another branch altogether. With
reuse off and `--strictPort`, a port still held fails the run and names itself. The preview binds
`--host 127.0.0.1` explicitly, because without it Vite binds whatever `localhost` resolves to
first, which on an IPv6-first CI image is `::1` alone while Playwright polls `127.0.0.1` — a
silent 180-second timeout with no test ever running.

### Coverage (WF-5)

`npm test` measures coverage as it runs: `@vitest/coverage-v8`, a table in the terminal and
`lcov` plus `json-summary` written to `coverage/`. CI needs no separate step — the `check` job
runs `npm test`, and the thresholds in `vite.config.ts` are what fails it.

The `check` job then uploads `coverage/lcov.info` to Codecov, which draws the coverage badge in
the README and keeps the history. It signs in with the run's OIDC token rather than a stored one,
so `id-token: write` is on that job alone, and `fail_ci_if_error` is off: the thresholds are the
gate, and an upload Codecov refuses — the repository not yet activated there, say — is no reason
to turn a pull request red.

**The thresholds are set from the first real measurement, and only ever go up.** They are the
measured figures rounded down to whole percent — overall, and a floor of their own for
`src/model/**`, because the model is the game and it is plain TypeScript with no excuse for a
gap. They are raised when the real number rises, and never lowered to turn a red build green: a
threshold lowered is the gate taken off. Measured on 2026-09-19, with the other player's working
on the board:

|                | Statements | Branches | Functions | Lines  |
| -------------- | ---------- | -------- | --------- | ------ |
| Measured       | 96.28%     | 93.1%    | 97.42%    | 97.65% |
| Threshold      | 96%        | 93%      | 97%       | 97%    |
| `src/model/**` | 98.25%     | 95.33%   | 100%      | 100%   |
| Its threshold  | 98%        | 95%      | 100%      | 100%   |

**The relay is measured by its own run, with its own thresholds.** `npm run test:worker`
instruments `worker/index.ts` with Istanbul's counters before `wrangler dev` bundles it, and
`worker/relayCoverage.ts` reads the counters back out of workerd through the inspector when the
relay suite finishes. So the figure is what the relay suite really runs against a real Worker,
not what a unit test could reach with a fake. It is Istanbul rather than V8, the one exception to
`@vitest/coverage-v8`, because workerd keeps the inspector's Profiler domain for its own CPU
profiler, and V8's coverage cannot be taken through it; the house rules allow Istanbul for code
that runs where V8's coverage can't be read. The report goes to `coverage/worker/` — a table,
`lcov` and `json-summary` — and the thresholds in `worker/vitest.config.ts` fail the `relay` job. They are separate from the unit thresholds because the Worker's figures are lower,
and adding them to the overall figure would pull it under a floor that the rest of the code
holds. Istanbul does not count a private method as a function, so the Worker's functions figure
is over its public methods and callbacks; the statements and branches inside private methods
are counted all the same.

The `relay` job uploads `coverage/worker/lcov.info` to Codecov under the flag `worker`, and the
unit report goes up under `app`, so that the two reports stay apart. As with the unit report, it
signs in with the run's OIDC token, `id-token: write` is on that job alone, and an upload Codecov
refuses does not fail the run: the thresholds are the gate.

The relay's figures, from the relay suite, measured on 2026-12-13:

|                   | Statements | Branches | Functions | Lines |
| ----------------- | ---------- | -------- | --------- | ----- |
| `worker/index.ts` | 93.83%     | 85.41%   | 90.9%     | 100%  |
| Its threshold     | 93%        | 85%      | 90%       | 100%  |

The gate was checked by raising one threshold above the measured figure and watching the run go
red, because a gate nobody has seen fail is a gate nobody knows is wired. The statements
threshold went from 95% to 96% when the relay landed, which is the ratchet doing its job: the
branches figure fell under its gate first, and the answer was four more tests of the socket
rather than a lower number. Three more went up when the other player's crosses and mistakes
landed (PLAY-5), the model's branches and statements among them.

**What is not measured, and why.** The unit run looks at everything under `src/`, `scripts/`,
`e2e/` and `worker/`, and the JavaScript and TypeScript files at the root, and leaves out only
what `vite.config.ts` names, each with its reason. The type-only module, the test fixtures and
the one line that mounts the app are excluded because there is nothing there to run. The
browser specs and `e2e/board.ts`, the page object they drive the game through, are test code
that only Playwright runs; `e2e/ports.ts` is measured, because it has a Vitest suite of its own.
`worker/index.ts` is left to the relay's own run, described above, and the rest of `worker/` is
that suite, its setup and its config. The root config files (`vite.config.ts`,
`playwright.config.ts` and `eslint.config.js`) are settings that the tools read, not logic of
the game's own. The whole of `src/view/**` is
excluded, and so are the controller modules whose bodies only run against a real DOM, pointer,
socket or clipboard: those are covered by the Playwright suite, which Vitest's instrumentation
cannot see, so measuring them would report 0% for code that is exercised end to end every CI run.
The controller ones are named one at a time rather than swept up by a wildcard, so a new hook is
measured — and drags the number down — until somebody decides otherwise in review, and the
decision is recorded here when it is taken. Excluded as of 2026-09-18: `share.ts`,
`useBoardInput.ts`, `useDevMenu.ts`, `useFlash.ts`, `useGame.ts`, `useHash.ts`, `useKeys.ts`,
`useMatch.ts`, `useMenu.ts`, `useRoom.ts`, `useTheme.ts`, `useToast.ts` and `wallClock.ts`,
along with
`scripts/testWorker.mjs`, which spawns `wrangler dev` and a test process and has nothing in it a
unit test could exercise that running it would not. `paintPath.ts`, `storage.ts` and
`matchSocket.ts` and `opponentBlooms.ts` are deliberately not among them: all four are testable
without a browser — against a store the test supplies, a socket it drives itself, and fake
timers — and all four carry suites of their own. `perFile` is passed over because it would have to be
set at whatever the worst file scores, which is no gate at all.

## Deploying (WF-1)

Merges to `main` publish; pull requests get a preview. Both come out of the `deploy` job in
`.github/workflows/ci.yml`, which needs `check` and `e2e` to pass first — a preview link nobody
can trust, or a production deploy of a build that does not typecheck, is worse than none.

The host is a **Cloudflare Worker serving static assets**, uploaded from CI with `wrangler
deploy` rather than letting Cloudflare build the repo itself, so there is one build to reason
about. The site Worker is `sweeple` and has no `main` — files to serve and nothing else — so
`wrangler.jsonc` is barely more than a name and a directory. `main` publishes; any other branch
runs `wrangler versions upload`, which uploads a version that answers on a preview URL without
becoming what the custom domain serves, and the job rewrites a single comment on the pull
request with the branch's aliased preview URL plus the immutable per-version one, rather than
leaving a stack of dead links. Squiggle GB started on Cloudflare Pages and moved for two reasons
that apply from the first day here: Cloudflare's own guidance sends new projects to Workers, and
a Durable Object class cannot be defined inside Pages Functions.

**There are two Workers, and the reason is preview URLs.** Cloudflare does not generate them for a
Worker that implements a Durable Object. The relay is one, so it lives in `worker/wrangler.jsonc`
as `sweeple-relay`, code and nothing else, and the site keeps its previews. What it costs is that
the page cannot assume the relay is wherever it came from: `VITE_RELAY_URL` tells the build where
the relay answers, CI passes it from a repository variable because the hostname is
account-specific, and unset it falls back to the page's own origin, which is what `wrangler dev`
gives you. A preview therefore plays against the **production** relay, which is harmless — a
room is a board code and a room code, so a preview and production only meet if two people pick
the same pair — and the relay deploys from `main` only, since deploying one per branch would hand
two players a different room each.

**A preview cannot show a message the deployed relay has never heard of.** ARCH-5 asks that a
client which meets an older counterpart stays playable, and it holds both ways round — but
playable is not the same as complete. A pull request that adds a client message is previewed
against the relay on `main`, which drops it: the branch that added the `cross` message could be
played on its preview and the other player's crosses never appeared, because the production relay
refused a message it did not know. Read a preview of such a branch for everything else, and take
the browser suite's match project — which brings up the branch's own relay beside the site — as
the word on the new message. Say so in the pull request, so a reviewer who tries the preview
knows what they are looking at.

**A pull request that introduces a Durable Object cannot upload a version at all.** Migrations
are applied by `wrangler deploy` and refused by `wrangler versions upload` until the migration has
landed in production, which happens on merge. That is once per new Durable Object class, and the
pull request that first adds the relay carries a line in its preview comment saying so rather
than a link. `npm run deploy:check` is `wrangler deploy --dry-run` for both configs, and the
`check` job runs it after the build, so a Worker config that does not load is a red pull request
rather than a red `main`; it does not catch the migration case, because nothing is wrong with the
configuration.

Production answers on **sweeple.cmp.mov** (WF-3), a custom domain attached to the site Worker,
alongside the `sweeple.<subdomain>.workers.dev` hostname it comes with. Nothing in the build knows
about it: `base: './'` and a board code in the fragment mean the same artefact serves from any
origin, so the domain is Cloudflare configuration rather than an environment variable the deploy
job has to be told about, and a preview at `<branch>-sweeple.<subdomain>.workers.dev` behaves
exactly as the production site does, share links included. Branch names need sanitising for that
alias — lowercase letters, numbers and dashes, beginning with a letter, and with the Worker's name
and a joining dash inside a 63-character DNS label — which `scripts/previewAlias.mjs` does and a
unit test holds it to. `scripts/previewUrls.mjs` reads the two preview URLs back out of the file
`WRANGLER_OUTPUT_FILE_PATH` names, because `wrangler versions upload` prints them but offers no
machine-readable output.

Deployed builds carry their sourcemaps. That reverses an earlier decision: while the repository
was private, CI built what it published with `NO_SOURCEMAPS=1`, because the preview URLs were
public and a sourcemap would have published the source. A public repository has no source to
withhold, so the switch was removed on 2026-12-14 and a deployed error reads against the
TypeScript. The sizes of a build and
of a cold visit are recorded here when the first one is measured.

Setting this up on a fresh account is four things, done once: an API token with the Workers
_Edit_ permission, that token and the account ID as the `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` repository secrets, the custom domain attached to the site Worker, and
`RELAY_URL` as a repository **variable** pointing at the relay
(`wss://sweeple-relay.<subdomain>.workers.dev`). Neither Worker needs creating — the first
`wrangler deploy` of each makes it. Pull requests from forks skip the job, because they cannot
see the secrets and may not deploy anyway. So do Renovate's, which can see the secrets: a
dependency bump gets the checks, not a preview.

## Dependencies (WF-2)

Renovate opens the updates as pull requests, on Mondays, Wednesdays and Fridays, per `renovate.json` — npm, the workflow
actions, the Node version in the workflows and the runner images. Every action is pinned to a
commit SHA with its version in a comment, and Renovate moves both. Nothing is proposed until it
has been out for three days. Routine minor and patch bumps are grouped into one pull request each
for runtime and dev dependencies, and for the actions; majors arrive one at a time, since those
are the ones worth reading. Each gets the full check suite and no preview. Renovate replaced
Dependabot in December 2026, because every repository here uses the one bot; Dependabot's
vulnerability alerts stay on.

The versions are Squiggle GB's, taken as they stand on the day this record is written so the two
projects can be kept in step by the same bot: React 19, Vite 8, Vitest 5 with the matching
`@vitest/coverage-v8`, ESLint 10 with `typescript-eslint` 8, Prettier 3, wrangler 4, Playwright
1.56.1 and TypeScript `~6.0.3`; Playwright has since moved, for the reason below. Four of those
are not free to move on their own, and the config says so where somebody changing it looks:

- **The runtime is the LTS, Node 24**, not the newest release. Squiggle GB tried Node 26 and
  `npx playwright install --with-deps chromium` hung twice in the same place, so the runtime
  tracks LTS and `@types/node` tracks the runtime: a new major there is a prompt to move the
  three `node-version` lines in the same pull request, not a bump to take by itself.
- **`@vitest/coverage-v8`** is released with `vitest` and its peer range is that exact major, so
  the two go up together or neither does.
- **TypeScript stays earlier than 6.1** while typescript-eslint's peer range does.
- **`@playwright/test` and the `e2e` job's runner image move together.** `playwright install
--with-deps` refuses an OS its Playwright does not know, and `ubuntu-latest` moved to Ubuntu
  26.04 in November 2026 under a Playwright pinned at 1.56.1: the same commit passed on a pull
  request and failed on `main` five days later. The job now names its image, `ubuntu-26.04`, and
  Playwright is 1.65.1 to match it; a bump to either is checked against the other, which is why
  Renovate leaves Playwright alone. Playwright was first pinned to match the Chromium in the
  dev environment, at `/opt/pw-browsers`; that browser no longer matches, so the browser suite
  there needs one installed for 1.65.1 before it can run.

## Claude in an issue (WF-4)

`.github/workflows/claude.yml` runs `anthropics/claude-code-action` when a comment, issue or review
mentions `@claude`, and `.github/workflows/claude-code-review.yml` runs the same action over every
pull request. Only the first of the two does any work on the repository, and it needs two things
the action's starter template does not give it, both learned on Squiggle GB.

**The job's `permissions:` block is where the runner's token comes from**, and no setting
elsewhere can widen the result. Pushing a branch needs `contents: write`, opening the pull request
needs `pull-requests: write`, and writing back to the issue that asked needs `issues: write`; left
on `contents: read`, `git push` comes back `403: Write access to repository not granted`, and the
message points at the wrong layer.

**The action allows file edits, read-only git and the GitHub tools, and nothing else.** Every
command in _Before committing_ in [CLAUDE.md](../../CLAUDE.md) would come back "requires
approval" in a run with nobody there to approve it, so `claude_args` adds `npm`, `npx`, `node` and
`git` to that base, and the runner is prepared with `actions/setup-node` and `npm ci` before the
action on the same Node as `check` in `ci.yml`. Playwright's browser is deliberately not
pre-installed: `npx playwright install chromium` is one allowed command away on the runs that
change behaviour, and a 174 MB download is not worth paying on the ones that answer a question.

**Both jobs take whichever credential the repository has (WF-10).** The action offers three ways
in, and which one a repository wants is not a decision a workflow file should make for it:

- `CLAUDE_CODE_OAUTH_TOKEN`, a repository secret, which a Claude subscription produces by running
  `claude setup-token` locally. It carries the subscription rather than API credit, and it is what
  this repository uses.
- `ANTHROPIC_API_KEY`, a repository secret, billed as API usage.
- Workload identity federation, which exchanges the run's GitHub OIDC token for a short-lived
  Anthropic one and stores no credential at all. Its values are identifiers rather than secrets, so
  they live in repository variables, and `id-token: write` in the `permissions:` block is what the
  exchange needs.

All of them are passed to the action, because an unset secret arrives as the empty string and the
action reads that as absent; a static credential wins where both are set. Either job also needs the
Claude GitHub app installed on the repository, which is what it posts its comments as.

**Neither job fails for want of one.** Given no credential at all, the action still ran, came back
`Environment variable validation failed`, and turned every open pull request red for a reason that
had nothing to do with the code in it — which is how this was found. Each job now reduces the three
to one flag in its own `env`, because `if:` can see the `env` context and cannot see `secrets`, and
guards every step on it; with nothing configured the job writes two lines into the step summary —
what is missing and which secret turns it on — and passes. A review that did not happen is not a
failing check, and a red check that means nothing teaches a reader to ignore the red ones that mean
something.

**The review skips pull requests from bots (WF-11).** A bot's pull request is a dependency or
release bump, and the required checks already gate it. The job's `if:` skips a pull request that a
bot opened and a push that a bot made, so it never reaches the action, which would otherwise
refuse the run unless the bot were named in `allowed_bots`. Every repository here does the same.

**Only somebody the repository already trusts starts the job (WF-12).** The repository is public,
so anyone can write `@claude` in an issue, a comment or a review. The action refuses an actor
without write access, but only after the runner has checked out the code and installed the
dependencies, and the refusal is a red run. The job's `if:` therefore also requires an
`author_association` of `OWNER`, `MEMBER` or `COLLABORATOR` on the comment, review or issue that
carries the mention, so a stranger's mention starts no job. The action's own check stays as the
second gate.

**The starter template that `/install-github-app` writes undoes both of the paragraphs above**, and
did, in the pull request that installed the app here. It sets every `permissions:` line to `read`,
which is the exact `403` WF-4 exists to record; it drops the Node preparation and the allowed
commands, so nothing in _Before committing_ can run; and it replaces the review prompt with a
generic one, which for this repository is the whole point missed — a review here is a review
against the record. Take the token wiring the installer offers and keep the rest of the file.

**A pull request that changes either workflow gets no review, and that is the app working.** The
GitHub app mints its token only where the workflow file matches the copy on the default branch, so
a run from a branch that edits one gets `Workflow validation failed` back, logs that the check was
skipped, and passes. Without it, editing the workflow would be enough to make the app act on an
instruction nobody on `main` has reviewed. The cost is that a change to these two files is
reviewed by a person or not at all, and that the first pull request to add them reviews nothing —
which is the one to read carefully by hand.

## House style (WF-6)

The documents have a voice, and it is written down in the `docs-style` skill
(`.claude/skills/docs-style/SKILL.md`), where an agent picks it up without being told and a person
can argue with it in review. It is Squiggle GB's skill, copied verbatim: Google's developer
documentation style guide adapted — second person, present tense, active voice with the actor
named, the condition before the instruction, sentence-case headings, no `easy` or `simply`, no
directional language, and link text that says where it goes — with the departures marked as
departures: British spelling, quotation marks punctuated logically, `19 January 2017` in prose but
ISO 8601 for a numeric date, spaced em dashes, the serial comma only where it removes an
ambiguity. It does not repeat CLAUDE.md, which says which document a change belongs in; where the
two disagree, CLAUDE.md wins.

The skill says of itself that it was written from the Vale ruleset that encodes the guide, because
the guide's own site was out of reach of the environment it was written in. That still holds here.
Check it against the guide if you can reach it, and correct what is wrong.

## Order of work (WF-9)

This record was written before the code, and the code was built to it in the order that let each
step be tested on its own before the next depended on it. Each milestone was a pull request, each
carried its tests and its design edit, and each replaced any figure this record held as a target
with the number it measured.

**Seven of the eight are built**, in this order: the repository and CI green on an empty app; the
board and the solver; the generator, the difficulty table and the board code; the game as a pure
reducer; the solo game on the screen; the relay; and the match on the screen. What each one
measured, and what it corrected, is in the pull request that landed it and in the sections of
these documents it edited.

**The eighth is production (WF-3), and it is not code.** It is four things on a Cloudflare
account, done once:

1. An API token with the Workers _Edit_ permission.
2. That token and the account ID as the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
   repository secrets.
3. `sweeple.cmp.mov` attached to the site Worker as a custom domain.
4. `RELAY_URL` as a repository **variable**, pointing at
   `wss://sweeple-relay.<subdomain>.workers.dev`.

Neither Worker needs creating: the first `wrangler deploy` of each makes it. Until the secrets
exist the `deploy` job fails while `check`, `e2e` and `relay` pass, and until the relay has been
deployed from `main` once there is no relay for a preview to talk to — migrations are applied by
`wrangler deploy` and the job runs it on `main` only.

## Not built

**Literal 100% coverage is not built, and is not being aimed at.** What is built is the check,
pinned at the real number and ratcheting up (WF-5, see _Coverage_). The view layer and the
browser-bound hooks are covered by Playwright, which Vitest cannot see, so a 100% figure could
only be bought by excluding them, which hides the gap rather than closing it.

No staging environment beyond the previews; no release tags or changelog beyond the merged pull
requests, which carry the design edits that are the record of what changed.
