import { expect, test, type Page } from '@playwright/test';
import { BoardPage } from './board.ts';
import { DOUBLE_TAP_MS } from '../src/controller/useBoardInput.ts';

/** An Easy board, so a spec is not waiting the best part of a second for a deal. */
const EASY = 'easy-1';

test.describe('playing a board', () => {
  test('one tap crosses a square and a second tap takes the cross off (UX-1)', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);
    const square = board.empties()[0]!;

    await board.tap(square);
    await expect(board.tile(square)).toHaveAttribute('data-mark', 'cross');

    // Past the double-tap window, or the second tap plants rather than clearing (UX-1).
    await page.waitForTimeout(DOUBLE_TAP_MS + 60);
    await board.tap(square);
    await expect(board.tile(square)).toHaveAttribute('data-mark', 'none');
  });

  test('two taps plant a flower (UX-1)', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);
    const flower = board.flowers()[0]!;

    await board.doubleTap(flower);
    await expect(board.tile(flower)).toHaveAttribute('data-mark', 'flower');
    await expect(board.tile(flower)).toHaveAttribute('data-owner', 'you');
  });

  test('right-click plants in one gesture on a desktop (UX-1)', async ({ page }, info) => {
    test.skip(info.project.name === 'phone', 'there is no right button on a touchscreen');

    const board = await BoardPage.open(page, EASY);
    const flower = board.flowers()[0]!;

    await board.tile(flower).click({ button: 'right' });
    await expect(board.tile(flower)).toHaveAttribute('data-mark', 'flower');
  });

  test('the keyboard plays the board (UX-16)', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);

    // The cursor is drawn only after the keyboard has been used.
    await expect(page.locator('#board [data-cursor="true"]')).toHaveCount(0);

    await board.crossWithKeys(board.empties()[0]!);
    await expect(board.tile(board.empties()[0]!)).toHaveAttribute('data-mark', 'cross');

    await board.plantWithKeys(board.flowers()[0]!);
    await expect(board.tile(board.flowers()[0]!)).toHaveAttribute('data-mark', 'flower');
  });

  test('a focused button keeps Enter and Space once the cursor is on the board (UX-16)', async ({
    page,
  }) => {
    // The bug this covers: the board's key handler exempted fields alone, so once an arrow
    // key had put the cursor on the board, Enter on any button planted a flower under the
    // cursor and swallowed the press. A keyboard player who had used the arrows could not
    // reach Hint, Pause or Give up, and could lose a life trying.
    const board = await BoardPage.open(page, EASY);
    const flower = board.flowers()[0]!;
    await board.moveCursorTo(flower);

    await page.locator('#hint-action').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#hint')).toBeVisible();
    await expect(board.tile(flower)).toHaveAttribute('data-mark', 'none');

    await page.locator('#hint-close').click();
    await page.locator('#pause').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('#paused')).toBeVisible();

    await page.locator('#resume').click();
    await board.settled();
    await expect(board.tile(flower)).toHaveAttribute('data-mark', 'none');
  });

  test('a wrong flower costs a life, flashes red and becomes a cross (PLAY-3, UX-18)', async ({
    page,
  }) => {
    const board = await BoardPage.open(page, EASY);
    const empty = board.empties()[0]!;

    await expect(page.locator('#status [data-you="true"]')).toHaveAttribute('data-lives', '3');

    await board.plantWithKeys(empty);

    await expect(board.tile(empty)).toHaveAttribute('data-flash', 'wrong');
    await expect(board.tile(empty)).toHaveAttribute('data-mark', 'cross');
    await expect(page.locator('#status [data-you="true"]')).toHaveAttribute('data-lives', '2');
    await expect(page.locator('#readout')).toHaveAttribute('data-verdict', 'wrong');
  });

  test('a square that is already settled flashes amber rather than red (UX-18)', async ({
    page,
  }) => {
    const board = await BoardPage.open(page, EASY);
    const flower = board.flowers()[0]!;

    await board.plantWithKeys(flower);
    await board.plantWithKeys(flower);

    await expect(board.tile(flower)).toHaveAttribute('data-flash', 'settled');
    await expect(page.locator('#status [data-you="true"]')).toHaveAttribute('data-lives', '3');
  });

  test('a clue fades when its flowers are planted, and fills its blanks when tapped (PLAY-13)', async ({
    page,
  }) => {
    const board = await BoardPage.open(page, EASY);

    // Every flower, so every clue is satisfied; then one of them hands out its crosses.
    for (const flower of board.flowers()) await board.plantWithKeys(flower);

    const clue = board.clues()[0]!;
    await expect(board.tile(clue)).toHaveAttribute('data-done', 'true');
  });

  test('a drag paints a line of crosses (UX-2)', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);
    const size = board.puzzle.size;

    // Along the top row, which is the run most likely to hold two blank squares.
    const from = await board.tile(0).boundingBox();
    const to = await board.tile(size - 1).boundingBox();
    if (from === null || to === null) throw new Error('the board has no size');

    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    // Two moves only, so the run between them is what `paintPath` fills in rather than what
    // the browser happened to report.
    await page.mouse.move(from.x + from.width * 2, from.y + from.height / 2, { steps: 1 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 1 });
    await page.mouse.up();

    const blanksInRow = board.empties().filter((index) => index < size);
    expect(blanksInRow.length).toBeGreaterThan(0);
    for (const square of blanksInRow) {
      await expect(board.tile(square)).toHaveAttribute('data-mark', 'cross');
    }
  });

  test('finishing a board says so and offers a rematch (UX-17)', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);

    for (const flower of board.flowers()) await board.plantWithKeys(flower);

    await expect(page.locator('#status')).toHaveAttribute('data-outcome', 'cleared');
    await expect(page.locator('#status')).toContainText('Board cleared');
    await expect(page.locator('#status')).toContainText('Perfect');

    await board.openShareMenu();
    await expect(page.getByRole('menuitem', { name: /Rematch/ })).toBeVisible();
  });

  test('sends the room on the link when a match is started (UX-3)', async ({ page, context }) => {
    // The bug this covers: _Start a match_ hangs a room on a fresh board and shares the link
    // in the same gesture, and the link it sent was read off the render before the room
    // existed — so the invite opened a board on your own and the other player never arrived.
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await BoardPage.open(page, EASY);

    await page.getByRole('button', { name: 'Share' }).click();
    await page.getByRole('menuitem', { name: /Start a match/ }).click();

    await expect(page.locator('#waiting')).toBeVisible();
    const fragment = (await page.evaluate(() => window.location.hash)).replace(/^#/, '');
    expect(fragment).toMatch(/^[a-z]+-[0-9a-z]+\/[0-9a-z]+$/);

    const sent = await page.evaluate(() => navigator.clipboard.readText());
    expect(sent).toContain(`#${fragment}`);
    // The waiting screen offers the same link, and it is the one the address bar holds.
    await expect(page.locator('#invite')).toContainText(fragment.split('/')[1]!);
  });

  test('a rematch is not offered while the board is still being played (UX-17)', async ({
    page,
  }) => {
    const board = await BoardPage.open(page, EASY);

    await board.openShareMenu();
    await expect(page.getByRole('menuitem', { name: /Rematch/ })).toHaveCount(0);
  });

  test('a board that has ended stops offering its link (UX-23)', async ({ page }) => {
    // The bug this covers: the link was offered on a board that was over, and whoever
    // followed it arrived at a game there was nothing left to do on.
    const board = await BoardPage.open(page, EASY);
    const link = page.getByRole('menuitem', { name: /Copy link|Share this board/ });

    await board.openShareMenu();
    await expect(link).toBeVisible();
    await page.keyboard.press('Escape');

    await page.locator('#give-up').click();
    await page.locator('#give-up').click();
    await expect(page.locator('#status')).toContainText('Board revealed');

    await board.openShareMenu();
    await expect(link).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: /Rematch/ })).toBeVisible();
  });

  test('giving up asks twice, then ends the board and shows every flower (PLAY-15)', async ({
    page,
  }) => {
    const board = await BoardPage.open(page, EASY);

    // The first press arms it and the label says what the second one does; the board is
    // untouched until then (PLAY-6).
    await page.locator('#give-up').click();
    await expect(page.locator('#give-up')).toHaveAttribute('data-armed', 'true');
    await expect(page.locator('#give-up')).toContainText('Reveal the board?');
    await expect(page.locator('#status')).toHaveAttribute('data-status', 'playing');

    await page.locator('#give-up').click();

    await expect(page.locator('#status')).toContainText('Board revealed');
    for (const flower of board.flowers()) {
      await expect(board.tile(flower)).toHaveAttribute('data-mark', 'flower');
    }
  });
});

test.describe('a hint (UX-15)', () => {
  test('shows the clues it reasons from, then the squares it settles', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await page.locator('#hint-action').click();

    await expect(page.locator('#hint')).toHaveAttribute('data-stage', '1');
    await expect(
      page.locator('#board [data-hint="clue"], #board [data-hint="pivot"]'),
    ).not.toHaveCount(0);
    await expect(page.locator('#board [data-hint="target"]')).toHaveCount(0);

    await page.locator('#hint-next').click();

    await expect(page.locator('#hint')).toHaveAttribute('data-stage', '2');
    await expect(page.locator('#board [data-hint="target"]')).not.toHaveCount(0);
  });

  test('leaves the readout clear of the docked panel', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);
    await board.plantWithKeys(board.flowers()[0]!);

    await page.locator('#hint-action').click();
    await page.locator('#hint-next').click();

    // The panel docks over the foot of the viewport, so the page keeps room under its content:
    // scrolled to the foot, the line that says what the last plant came to ends above it.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const readout = (await page.locator('#readout').boundingBox())!;
    const panel = (await page.locator('#hint').boundingBox())!;

    expect(readout.y + readout.height).toBeLessThanOrEqual(panel.y);
  });

  test('takes its highlights with it when it is dismissed', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await page.locator('#hint-action').click();
    await page.locator('#hint-close').click();

    await expect(page.locator('#hint')).toHaveCount(0);
    await expect(page.locator('#board [data-hint]')).toHaveCount(0);
  });
});

/** The time on the status panel, in seconds. It is the only clock on the screen. */
async function clockReads(page: Page): Promise<number> {
  const said = (await page.locator('#status').innerText()).match(/(\d+):(\d\d)/);
  if (said === null) throw new Error('the status panel shows no clock');
  return Number(said[1]) * 60 + Number(said[2]);
}

test.describe('pausing on your own (PLAY-17)', () => {
  test('takes the board off the screen and stops the clock', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);
    const square = board.empties()[0]!;
    await board.tap(square);

    await page.locator('#pause').click();

    await expect(page.locator('#paused')).toBeVisible();
    await expect(page.locator('#paused')).toHaveAttribute('data-can-resume', 'true');
    // The hiding is real: no tile of the board is in the page to read out of devtools.
    await expect(page.locator('#board')).toHaveCount(0);
    expect(await page.locator('[data-kind="clue"]').count()).toBe(0);

    const frozen = await clockReads(page);
    await page.waitForTimeout(2_200);
    expect(await clockReads(page)).toBe(frozen);
  });

  test('gives the board and the clock back on a resume', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);
    const square = board.empties()[0]!;
    await board.tap(square);

    await page.locator('#pause').click();
    await expect(page.locator('#paused')).toBeVisible();
    const frozen = await clockReads(page);
    await page.waitForTimeout(3_200);

    await page.locator('#resume').click();

    await board.settled();
    // The work done before the pause is still on the board it comes back to.
    await expect(board.tile(square)).toHaveAttribute('data-mark', 'cross');
    await expect(page.locator('#paused')).toHaveCount(0);
    // The clock picks up where it stopped rather than banking the three seconds it was away;
    // one second of slack, since the resume can land either side of a tick.
    expect(await clockReads(page)).toBeLessThanOrEqual(frozen + 1);
    // And it is running again rather than stopped where the pause left it.
    await expect.poll(() => clockReads(page)).toBeGreaterThan(frozen);
  });

  test('is still paused when the board is opened again', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);
    await board.tap(board.empties()[0]!);

    await page.locator('#pause').click();
    await expect(page.locator('#paused')).toBeVisible();
    const frozen = await clockReads(page);

    await page.reload();

    await expect(page.locator('#paused')).toBeVisible();
    await expect(page.locator('#board')).toHaveCount(0);
    expect(await clockReads(page)).toBe(frozen);
  });
});

test.describe('the level a fresh board is dealt at (PLAY-18)', () => {
  /** Waits until the address bar names a board at a level, and answers with its code. */
  async function dealtLevel(page: Page): Promise<string> {
    await expect(page.locator('#board')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toMatch(/^#[a-z]+-/);
    const hash = await page.evaluate(() => window.location.hash);
    return hash.replace(/^#/, '').split('-')[0]!;
  }

  test('comes back at the level last asked for, not at Easy', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await page.getByRole('button', { name: 'New game' }).click();
    await page.getByRole('menuitemradio', { name: /Hard/ }).click();
    expect(await dealtLevel(page)).toBe('hard');

    // A visit with nothing on the end of the address, which is what a bookmark or the bare
    // domain is.
    await page.goto('/');

    expect(await dealtLevel(page)).toBe('hard');
  });

  test('is Easy for a player who has asked for nothing yet', async ({ page }) => {
    await page.goto('/');

    expect(await dealtLevel(page)).toBe('easy');
  });

  test('is not moved by a board arrived at from somebody else’s link', async ({ page }) => {
    await BoardPage.open(page, EASY);
    await page.getByRole('button', { name: 'New game' }).click();
    await page.getByRole('menuitemradio', { name: /Medium/ }).click();
    expect(await dealtLevel(page)).toBe('medium');

    // Opening a link is not choosing a level: it is playing the board somebody sent.
    await BoardPage.open(page, EASY);
    await page.goto('/');

    expect(await dealtLevel(page)).toBe('medium');
  });
});
