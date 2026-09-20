/**
 * Two players, two browser contexts, one board, against the real Worker beside the site.
 *
 * Every spec here is a property that needs both screens: a flower blooming on the other one,
 * a pause taking the board off both, a mistake ending the match for both.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { BoardPage } from './board.ts';
import { parseCode } from '../src/model/code.ts';
import { generate } from '../src/model/generator.ts';
import { neighbours } from '../src/model/grid.ts';

/** A board both players are put on, by hanging a room on a code the spec chooses. */
async function seat(context: BrowserContext, code: string, room: string): Promise<BoardPage> {
  const page = await context.newPage();
  const parsed = parseCode(code)!;
  const puzzle = generate(parsed.level, parsed.seed)!;

  await page.goto(`/#${code}/${room}`);
  const board = new (
    BoardPage as unknown as new (p: Page, c: string, z: typeof puzzle) => BoardPage
  )(page, code, puzzle);
  return board;
}

/**
 * A room nothing else touches. It is random rather than counted, because each Playwright
 * worker is a process of its own: a counter starts at zero in both of them, two tests then
 * ask for the same room, and the relay turns the third and fourth player away with a 409 —
 * which reads as a broken match rather than a name collision. A retry would collide with its
 * own first attempt for the same reason.
 */
function nextRoom(): string {
  return Math.random().toString(36).slice(2, 7).padEnd(5, '0');
}

/**
 * Waits past the count-in, which runs five seconds on each screen (PLAY-8).
 *
 * It waits for the board rather than for the countdown: each screen counts on its own clock
 * from the moment it hears the news, so by the time the first screen's board is up the
 * second's count has run out too, and a helper that insisted on seeing the numeral would miss
 * it on whichever screen it looked at second.
 */
async function countedIn(board: BoardPage): Promise<void> {
  await expect(board.page.locator('#board')).toBeVisible({ timeout: 20_000 });
}

test.describe('two players on one board', () => {
  test('keeps the board out of sight until the second player joins (PLAY-8)', async ({
    browser,
  }) => {
    const room = nextRoom();
    const first = await browser.newContext();
    const one = await seat(first, 'easy-1', room);

    await expect(one.page.locator('#waiting')).toBeVisible();
    await expect(one.page.locator('#board')).toHaveCount(0);

    // The hiding is real: no clue is in the page at all, so there is nothing to read out of
    // devtools while the other player is away from theirs.
    expect(await one.page.locator('[data-kind="clue"]').count()).toBe(0);
    await expect(one.page.locator('#invite')).toContainText(room);

    // And the keyboard reaches nothing.
    await one.page.keyboard.press('Enter');
    await expect(one.page.locator('#board')).toHaveCount(0);

    const second = await browser.newContext();
    const two = await seat(second, 'easy-1', room);

    // Both screens count in, and the board is still not in the page while they do.
    for (const board of [one, two]) {
      await expect(board.page.locator('#countdown')).toBeVisible({ timeout: 15_000 });
      await expect(board.page.locator('#board')).toHaveCount(0);
      expect(await board.page.locator('[data-kind="clue"]').count()).toBe(0);
    }

    await countedIn(one);
    await countedIn(two);

    // The five seconds came off nobody's clock: it starts at the end of the count.
    await expect(one.page.locator('#status')).toContainText('0:0');
    expect(await one.page.locator('#status').innerText()).toContain('0:00');

    await first.close();
    await second.close();
  });

  test('blooms a flower of theirs on your board, in their colour (UX-6)', async ({ browser }) => {
    const room = nextRoom();
    const first = await browser.newContext();
    const second = await browser.newContext();
    const one = await seat(first, 'easy-1', room);
    const two = await seat(second, 'easy-1', room);

    await countedIn(one);
    await countedIn(two);

    const flower = one.flowers()[0]!;
    await one.plantWithKeys(flower);

    // Yours on your screen, theirs on the other one, and counted on both bars.
    await expect(one.tile(flower)).toHaveAttribute('data-owner', 'you');
    await expect(two.tile(flower)).toHaveAttribute('data-owner', 'them');
    await expect(one.page.locator('#status [data-you="true"]')).toHaveAttribute(
      'data-flowers',
      '1',
    );
    await expect(two.page.locator('#status [data-you="false"]')).toHaveAttribute(
      'data-flowers',
      '1',
    );

    await first.close();
    await second.close();
  });

  test('shows their crosses and their mistakes on your board, in their own marks (PLAY-5)', async ({
    browser,
  }) => {
    const room = nextRoom();
    const first = await browser.newContext();
    const second = await browser.newContext();
    const one = await seat(first, 'easy-1', room);
    const two = await seat(second, 'easy-1', room);

    await countedIn(one);
    await countedIn(two);

    const [note, mine, wrong] = one.empties();

    // A cross of theirs arrives as their mark, not as one of yours: the square is still blank
    // on your board, so it is still yours to settle.
    await one.crossWithKeys(note!);
    await expect(two.tile(note!)).toHaveAttribute('data-theirs', 'cross');
    await expect(two.tile(note!)).toHaveAttribute('data-mark', 'none');
    // And it is not on the screen that made it, where it is an ordinary cross.
    await expect(one.tile(note!)).toHaveAttribute('data-mark', 'cross');
    await expect(one.page.locator('#board [data-theirs]')).toHaveCount(0);

    // Taken back on their board, it goes from yours.
    await one.crossWithKeys(note!);
    await expect(two.page.locator(`#board [data-index="${note!}"][data-theirs]`)).toHaveCount(0);

    // Your own mark sits on top of theirs rather than under it.
    await two.crossWithKeys(mine!);
    await one.crossWithKeys(mine!);
    await expect(two.tile(mine!)).toHaveAttribute('data-mark', 'cross');
    await expect(two.page.locator(`#board [data-index="${mine!}"][data-theirs]`)).toHaveCount(0);

    // A wrong flower of theirs leaves the square marked as the mistake it was.
    await one.plantWithKeys(wrong!);
    await expect(two.tile(wrong!)).toHaveAttribute('data-theirs', 'mistake');
    await expect(two.page.locator('#status [data-you="false"]')).toHaveAttribute('data-lives', '2');

    await first.close();
    await second.close();
  });

  test('fades a 0 on their crosses, and hands them over when it is tapped (PLAY-16)', async ({
    browser,
  }) => {
    const room = nextRoom();
    const first = await browser.newContext();
    const second = await browser.newContext();
    const one = await seat(first, 'easy-1', room);
    const two = await seat(second, 'easy-1', room);

    await countedIn(one);
    await countedIn(two);

    // A 0 and the squares it sees. Every one of them is empty, which is what makes a cross on
    // one right whoever made it.
    const zero = one.clues().find((index) => one.clueValue(index) === 0)!;
    const around = neighbours(one.puzzle.size)[zero]!.filter(
      (square) => one.puzzle.cells[square]!.kind === 'square',
    );

    await expect(two.tile(zero)).toHaveAttribute('data-done', 'false');

    for (const square of around) await one.crossWithKeys(square);

    // Their notes fade it on the screen that made none of them.
    await expect(two.tile(zero)).toHaveAttribute('data-done', 'true');
    for (const square of around) {
      await expect(two.tile(square)).toHaveAttribute('data-theirs', 'cross');
      await expect(two.tile(square)).toHaveAttribute('data-mark', 'none');
    }

    // And the faded clue is still a button: the tap turns their working into marks of your own.
    await two.tap(zero);
    for (const square of around)
      await expect(two.tile(square)).toHaveAttribute('data-mark', 'cross');

    await first.close();
    await second.close();
  });

  test('takes the board off both screens for a pause, with only the pauser’s Resume live (PLAY-9)', async ({
    browser,
  }) => {
    const room = nextRoom();
    const first = await browser.newContext();
    const second = await browser.newContext();
    const one = await seat(first, 'easy-1', room);
    const two = await seat(second, 'easy-1', room);

    await countedIn(one);
    await countedIn(two);

    await one.page.locator('#first-action').click();

    for (const board of [one, two]) {
      await expect(board.page.locator('#paused')).toBeVisible();
      await expect(board.page.locator('#board')).toHaveCount(0);
      expect(await board.page.locator('[data-kind="clue"]').count()).toBe(0);
    }

    await expect(one.page.locator('#paused')).toHaveAttribute('data-can-resume', 'true');
    await expect(two.page.locator('#paused')).toHaveAttribute('data-can-resume', 'false');

    await one.page.locator('#resume').click();
    await countedIn(one);
    await countedIn(two);

    await first.close();
    await second.close();
  });

  test('ends the match on both screens when a player runs out of lives (PLAY-6)', async ({
    browser,
  }) => {
    const room = nextRoom();
    const first = await browser.newContext();
    const second = await browser.newContext();
    const one = await seat(first, 'easy-1', room);
    const two = await seat(second, 'easy-1', room);

    await countedIn(one);
    await countedIn(two);

    for (const empty of one.empties().slice(0, 3)) await one.plantWithKeys(empty);

    await expect(one.page.locator('#finish')).toHaveAttribute('data-result', 'lost');
    await expect(one.page.locator('#finish')).toHaveAttribute('data-how', 'lives');
    await expect(two.page.locator('#finish')).toHaveAttribute('data-result', 'won');
    await expect(two.page.locator('#finish')).toContainText('They ran out of lives');

    await first.close();
    await second.close();
  });

  test('concedes on the second press of Give up, and ends it for both (PLAY-6)', async ({
    browser,
  }) => {
    const room = nextRoom();
    const first = await browser.newContext();
    const second = await browser.newContext();
    const one = await seat(first, 'easy-1', room);
    const two = await seat(second, 'easy-1', room);

    await countedIn(one);
    await countedIn(two);

    // The first press arms it and the label says what the second one costs.
    await one.page.locator('#give-up').click();
    await expect(one.page.locator('#give-up')).toHaveAttribute('data-armed', 'true');
    await expect(one.page.locator('#give-up')).toContainText('Concede the match?');
    await expect(two.page.locator('#finish')).toHaveCount(0);

    // The longer label does not leave the match's row of two heights (UX-22).
    const pause = (await one.page.locator('#first-action').boundingBox())!;
    const giveUp = (await one.page.locator('#give-up').boundingBox())!;
    expect(giveUp.height).toBe(pause.height);

    await one.page.locator('#give-up').click();

    await expect(one.page.locator('#finish')).toHaveAttribute('data-result', 'lost');
    await expect(two.page.locator('#finish')).toHaveAttribute('data-result', 'won');
    await expect(two.page.locator('#finish')).toContainText('They gave up');

    await first.close();
    await second.close();
  });

  test('stops offering the invite once the match is over (UX-23)', async ({ browser }) => {
    const room = nextRoom();
    const first = await browser.newContext();
    const second = await browser.newContext();
    const one = await seat(first, 'easy-1', room);
    const two = await seat(second, 'easy-1', room);

    await countedIn(one);
    await countedIn(two);

    const invite = /Copy the invite|Share the invite/;
    await one.openShareMenu();
    await expect(one.page.getByRole('menuitem', { name: invite })).toBeVisible();
    await one.page.keyboard.press('Escape');

    await one.page.locator('#give-up').click();
    await one.page.locator('#give-up').click();
    await expect(two.page.locator('#finish')).toBeVisible();

    // The link joins the other player on this board, and this board is over — on the screen
    // that conceded and on the screen that was told (UX-23).
    await one.openShareMenu();
    await expect(one.page.getByRole('menuitem', { name: invite })).toHaveCount(0);
    await expect(one.page.getByRole('menuitem', { name: /Rematch/ })).toBeVisible();

    await two.openShareMenu();
    await expect(two.page.getByRole('menuitem', { name: invite })).toHaveCount(0);

    await first.close();
    await second.close();
  });

  test('lands both screens on one new board for a rematch, still paired (PLAY-10)', async ({
    browser,
  }) => {
    const room = nextRoom();
    const first = await browser.newContext();
    const second = await browser.newContext();
    const one = await seat(first, 'easy-1', room);
    const two = await seat(second, 'easy-1', room);

    await countedIn(one);
    await countedIn(two);

    await one.page.locator('#give-up').click();
    await one.page.locator('#give-up').click();
    await expect(two.page.locator('#finish')).toBeVisible();

    await one.openShareMenu();
    await one.page.getByRole('menuitem', { name: /Rematch/ }).click();

    // The screen that pressed nothing is carried along, and both land on the same code.
    await expect
      .poll(() => two.page.evaluate(() => window.location.hash), { timeout: 20_000 })
      .not.toContain('easy-1/');

    const where = async (board: BoardPage) => board.page.evaluate(() => window.location.hash);
    await expect.poll(() => where(one), { timeout: 20_000 }).toBe(await where(two));
    // And the room came with them, so they are still each other's opponent.
    expect(await where(one)).toContain(`/${room}`);

    await first.close();
    await second.close();
  });

  test('plants a flower on the board a rematch moved to (PLAY-10)', async ({ browser }) => {
    // Two boards, and a count-in on each: this one buys its five seconds twice over.
    test.slow();

    const room = nextRoom();
    const first = await browser.newContext();
    const second = await browser.newContext();
    const one = await seat(first, 'easy-1', room);
    const two = await seat(second, 'easy-1', room);

    await countedIn(one);
    await countedIn(two);

    // The first board is played out, so the room's log is not empty when it ends. The
    // sequence numbers in that log are that room's own, and a rematch is a different room
    // whose log starts again at zero.
    for (const empty of one.empties().slice(0, 3)) await one.plantWithKeys(empty);
    await expect(one.page.locator('#finish')).toBeVisible();
    await expect(two.page.locator('#finish')).toBeVisible();

    await one.openShareMenu();
    await one.page.getByRole('menuitem', { name: /Rematch/ }).click();

    const where = async (board: BoardPage) => board.page.evaluate(() => window.location.hash);
    await expect.poll(() => where(one), { timeout: 20_000 }).not.toContain('easy-1/');
    await expect.poll(() => where(two), { timeout: 20_000 }).toBe(await where(one));

    // The board the rematch landed on, rebuilt from its code the way every other spec does.
    const next = (await where(one)).replace(/^#/, '').split('/')[0]!;
    const parsed = parseCode(next)!;
    const puzzle = generate(parsed.level, parsed.seed)!;
    const flower = puzzle.cells.findIndex(
      (cell, index) => cell.kind === 'square' && puzzle.solution[index] === true,
    );

    // A board with nothing marked on it is the new one; the one they left carries the three
    // crosses that ended it.
    const untouched = async (board: BoardPage) =>
      board.page.evaluate(() => {
        const grid = document.querySelector('#board');
        return (
          grid !== null && grid.querySelectorAll('[data-mark]:not([data-mark="none"])').length === 0
        );
      });
    await expect.poll(() => untouched(one), { timeout: 25_000 }).toBe(true);
    await expect.poll(() => untouched(two), { timeout: 25_000 }).toBe(true);

    // And a double-click plants on it — on the board, not only in the numbers beside it.
    await one.page.locator(`#board [data-index="${flower}"]`).dblclick();
    await expect(one.page.locator(`#board [data-index="${flower}"]`)).toHaveAttribute(
      'data-mark',
      'flower',
    );
    await expect(one.page.locator(`#board [data-index="${flower}"]`)).toHaveAttribute(
      'data-owner',
      'you',
    );
    await expect(two.page.locator(`#board [data-index="${flower}"]`)).toHaveAttribute(
      'data-owner',
      'them',
    );

    await first.close();
    await second.close();
  });

  test('comes back into the same match after a reload, replaying nothing (UX-6)', async ({
    browser,
  }) => {
    const room = nextRoom();
    const first = await browser.newContext();
    const second = await browser.newContext();
    const one = await seat(first, 'easy-1', room);
    const two = await seat(second, 'easy-1', room);

    await countedIn(one);
    await countedIn(two);

    const flowers = one.flowers();
    await one.plantWithKeys(flowers[0]!);
    await expect(two.tile(flowers[0]!)).toHaveAttribute('data-owner', 'them');

    await two.page.reload();
    await countedIn(two);

    // The flower is there, and it did not bloom its way back in: a rejoin is handed the log
    // as catch-up, not as live play.
    await expect(two.tile(flowers[0]!)).toHaveAttribute('data-owner', 'them');
    await expect(two.page.locator('#board [data-bloom="true"]')).toHaveCount(0);
    await expect(two.page.locator('#status [data-you="false"]')).toHaveAttribute(
      'data-flowers',
      '1',
    );

    await first.close();
    await second.close();
  });
});
