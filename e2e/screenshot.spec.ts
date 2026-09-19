/**
 * The README's screenshot (UX-11), taken by the suite rather than by hand so that the next
 * retake is arithmetic rather than hunting. The recipe is in the test and in _Presentation_ in
 * docs/design/interface.md; run `npm run screenshot` to take it again.
 */
import { test } from '@playwright/test';
import { BoardPage } from './board.ts';

/** A Medium board, so several clues have faded by the time half its flowers are in. */
const CODE = 'medium-ya';

test('takes the README screenshot', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one screenshot, at the desktop width');
  test.skip(process.env['SWEEPLE_SCREENSHOT'] !== '1', 'only when asked for');

  await page.setViewportSize({ width: 760, height: 900 });
  const board = await BoardPage.open(page, CODE);

  // About half the flowers, which is far enough in that several clues have faded and the bar
  // is honestly half full.
  const flowers = board.flowers();
  for (const flower of flowers.slice(0, Math.ceil(flowers.length / 2))) {
    await board.plantWithKeys(flower);
  }

  // A few crosses, so the board reads as one somebody is working rather than one half dealt.
  for (const empty of board.empties().slice(0, 5)) await board.crossWithKeys(empty);

  // One square mid-hint, so the accent highlights are in shot.
  await page.locator('#first-action').click();
  await page.locator('#hint-next').click();
  await page.waitForTimeout(500);

  await page.screenshot({ path: 'docs/screenshot.png' });
});
