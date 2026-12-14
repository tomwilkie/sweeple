# Sweeple

[![CI](https://github.com/tomwilkie/sweeple/actions/workflows/ci.yml/badge.svg)](https://github.com/tomwilkie/sweeple/actions/workflows/ci.yml) [![Coverage](https://codecov.io/gh/tomwilkie/sweeple/graph/badge.svg)](https://codecov.io/gh/tomwilkie/sweeple)

A logic puzzle in the style of [Sunflowers](https://sunflowersgame.com), for two: number clues say
how many flowers stand in the squares around them, every board can be solved by reasoning alone,
and two of you race to plant the flowers on one board, each from your own phone.

**[Play it at sweeple.cmp.mov](https://sweeple.cmp.mov)** — once the domain is attached. See
_Where it stands_ for what is built.

![A Medium board part-way through: about half its flowers planted, several clues faded, a hint
pointing at a clue and ghosting the cross it settles, and the bar above half full.](docs/screenshot.png)

Built as a React + TypeScript single-page app. See [DESIGN.md](DESIGN.md), and the four documents
it indexes in [docs/design/](docs/design/), for the requirements this was built to and the
decisions behind it.

```sh
npm install
npm run dev        # development server
npm run build      # production build into dist/
npm test           # model unit tests
npm run test:e2e   # plays the built app in Chromium
npm run test:worker  # relay tests against a real Worker, with its coverage gate
```

## How it plays

Some squares are clues: a number from 0 to 8, which is how many flowers stand in the eight
squares around it. Clue tiles never hold a flower and never count each other. Every other square
holds a flower or nothing, and your job is to plant every flower.

Tap a square once to cross it out — a note to yourself that it is empty. Tap it twice to plant a
flower, or right-click it on a desktop. Drag across the board to cross out a run of squares in one
stroke. A flower is checked the moment it lands: on an empty square it is a mistake, it costs one
of your three lives, and it turns into a cross, since the mistake has told you the square is
empty. Crosses are never checked and never cost anything; a wrong cross is a wrong note, and the
clues stop adding up until you fix it.

When the flowers around a clue number what it asks for, the clue fades. Tap a faded clue and it
crosses out every blank square around it for you.

**No board ever needs a guess.** Each one is dealt only after the game's own solver has settled
every square of it using nothing but the reasoning its level names, so if you are stuck there is
always a move to find. Four levels, each named for the hardest kind of reasoning it forces:

| Level  | Grid | What it asks of you                                                                                            |
| ------ | ---- | -------------------------------------------------------------------------------------------------------------- |
| Easy   | 6×6  | One clue at a time: it is already satisfied, or it needs exactly as many flowers as it has blanks left         |
| Medium | 8×8  | Two clues compared, where everything one sees the other sees too                                               |
| Hard   | 8×8  | Two clues that share some squares, and what the most and the fewest flowers in the shared patch forces         |
| Expert | 8×8  | Suppose a flower on a square and follow the simple rule until a clue breaks, then you know the square is empty |

The game remembers the level you last chose, so coming back to it deals another board at that
level rather than starting you over at Easy. Opening a board somebody sent you does not change it
— their choice of level is not yours.

Stuck on your own? **Hint** finds the next deduction and shows it in two stages — first the clues
to look at, then the squares they settle and why — so you can try to see it before you are told.
A board finished with no hints and no mistakes says **Perfect**. **Give up** asks twice, then ends
the board and shows you where every flower was.

Somebody at the door? **Pause** stops the clock and takes the board off the screen until you press
**Resume**, which hands it straight back with everything where you left it. A board put away
paused is still paused when you come back to it.

Boards are seeded. Press **Share** to send a link that rebuilds that exact board — through your
device's share sheet if it has one, and to the clipboard if it does not — and paste a bare code
into the box in _How to play_ if you are handed one on its own. A board that is over has no link
worth sending, so **Share** offers a **Rematch** in its place. Progress is kept per board, so
wandering off to another and coming back does not throw a sitting away.

## Two players, one board

Two of you, two devices, one board. Press **Share** and choose **Start a match** — the invite link
comes with it. Send it to the other player: it carries the board and the room together, so joining
is opening it.

A match deals a **new** board, not the one you have been staring at, and keeps it hidden until the
other player joins, so neither of you gets a head start. When they do, both screens count five
seconds down first, and the board opens at zero.

Whoever plants a flower first takes it, and it blooms on the other player's board in their colour,
so you see it land rather than find it there. You see the rest of their working too: their crosses
show on your board in their grey, and a square they planted a wrong flower on stays marked in red.
Their marks sit beside yours and never over them — anywhere you have made a mark of your own, your
mark is what you see. Each of you has three lives. The bar above the board is split
between you, with a tile each for the flowers planted and the lives left, and the round runs until
the last flower is planted. Most flowers wins, and the hard squares at the end belong to whoever
can find them.

**Pause** stops the match for both of you: the board comes off both screens and the clock stops.
Only whoever paused can start it again, unless they leave it two minutes, when the other player
can too. **Give up** in a match concedes it — the button asks twice — and running out of lives
loses it the same way. **Rematch**, in the Share menu once the board is over, deals another at the
same level and takes the other player with it.

A dropped connection is not a lost game: a phone that locks, or a reload, comes back into the
same match with the same flowers. There are no hints in a match — the other player's flowers are
the help you get.

The theme button cycles between following your device, light and dark. The board plays
from the keyboard too: arrows move, Space crosses, Enter plants.

## Where it stands

**The game is built, on your own and for two.** The solver, the generator and the reducer; the
screen they drive; the relay that sequences a match; and the match on the screen — the waiting
screen, the count-in, the pause, the banner and the rematch.

What is left is not code. The site needs a Cloudflare account behind it: two repository secrets,
a repository variable and the custom domain, which are listed under _Deploying_. Until those
exist, `npm run dev` plays the whole game locally, and `npm run test:worker` plays a match
against a real relay.

_Order of work_ in [docs/design/workflow.md](docs/design/workflow.md) is the sequence this was
built in, milestone by milestone, each one correcting the record with what it measured.

## Layout

The tree, one line each:

```
src/model/       the game itself: plain TypeScript, no React and no DOM
src/controller/  React hooks binding the model to the browser
src/view/        presentational components and their CSS modules
worker/          the match relay: a Cloudflare Worker with one Durable Object per room
e2e/             Playwright specs, run against a production build
scripts/         the single-file bundler and the deploy helpers
docs/            the design record, and the screenshot in this file
```

The model is where the puzzle lives: the solver, the generator, and a pure reducer over the game
state, with selectors for everything the screen needs. It has no imports from React or the DOM,
and ESLint enforces that, so all of it is unit-testable without a browser. The controller layer
owns the parts that are about _this_ runtime — pointer and keyboard input, persistence, the URL,
the clipboard, timers, the socket — and the view layer renders what it is given.

## Commands

Everything `package.json` offers:

|                                   |                                                                  |
| --------------------------------- | ---------------------------------------------------------------- |
| `npm run dev`                     | development server with hot reload                               |
| `npm run build`                   | typecheck, then a minified build into `dist/`                    |
| `npm run build:single`            | the same game as one self-contained HTML file in `dist-single/`  |
| `npm run preview`                 | serve the production build                                       |
| `npm test`                        | model and controller unit tests, with the coverage gate (Vitest) |
| `npm run test:e2e`                | end-to-end tests against a production build (Playwright)         |
| `npm run test:worker`             | relay tests against a real Worker, with its own coverage gate    |
| `npm run screenshot`              | retakes the screenshot in this file                              |
| `npm run lint` / `npm run format` | ESLint (type-aware) and Prettier                                 |
| `npm run typecheck`               | `tsc --build`, no emit                                           |

`npm run test:e2e` needs browsers: `npx playwright install chromium`. The pinned Playwright
version matches the Chromium available in the environment this was developed in.

Node 24 is what CI runs — the LTS release, not the newest — and `@types/node` tracks it.

## Deploying

Merging to `main` publishes the site to [sweeple.cmp.mov](https://sweeple.cmp.mov); opening a
pull request gets you a comment with a link to a playable build of that branch, updated on every
push. Both run from the `deploy` job in `.github/workflows/ci.yml`, after the lint, type, unit
and end-to-end checks have passed, and both go to a
[Cloudflare Worker](https://developers.cloudflare.com/workers/static-assets/) that serves the
built files.

A fresh checkout needs the custom domain attached to the Worker and two repository secrets:
`CLOUDFLARE_API_TOKEN` (a token with the Workers _Edit_ permission) and `CLOUDFLARE_ACCOUNT_ID`
— plus `RELAY_URL` as a repository _variable_ pointing at the match relay, which is a second
Worker (`worker/wrangler.jsonc`) with a hostname of its own. Neither Worker needs creating; the
first `wrangler deploy` of each makes it.

## Licence

Sweeple is released under the [Apache License 2.0](LICENSE).
