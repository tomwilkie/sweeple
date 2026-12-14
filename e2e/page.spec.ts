import { expect, test } from '@playwright/test';
import { BoardPage } from './board.ts';

const EASY = 'easy-1';

test.describe('the chrome across the top (UX-13)', () => {
  test('is one row, and nothing stands between it and the status block', async ({ page }) => {
    await BoardPage.open(page, EASY);

    for (const label of ['New game', 'Share', 'How to play']) {
      await expect(page.getByRole('button', { name: label })).toBeVisible();
    }
    await expect(page.locator('#theme')).toBeVisible();

    // The level is named in the New game menu, and the code is in the address bar. Neither
    // gets a line of its own between the chrome and the board.
    const chrome = await page.locator('header').boundingBox();
    const status = await page.locator('#status').boundingBox();
    expect(status!.y).toBeGreaterThan(chrome!.y);
    expect(status!.y - (chrome!.y + chrome!.height)).toBeLessThan(40);
  });

  test('opens both menus on the screen, whatever the width', async ({ page }) => {
    await BoardPage.open(page, EASY);
    const viewport = page.viewportSize()!;

    for (const trigger of ['New game', 'Share']) {
      await page.getByRole('button', { name: trigger }).click();
      const menu = await page.locator('[role="menu"]').boundingBox();

      expect(menu).not.toBeNull();
      expect(menu!.x).toBeGreaterThanOrEqual(0);
      expect(menu!.x + menu!.width).toBeLessThanOrEqual(viewport.width + 1);

      await page.keyboard.press('Escape');
    }
  });

  test('hangs a menu under the controls rather than at the foot of the page', async ({ page }) => {
    await BoardPage.open(page, EASY);
    const viewport = page.viewportSize()!;
    const controls = (await page.locator('nav').boundingBox())!;
    const foot = controls.y + controls.height;

    for (const trigger of ['New game', 'Share']) {
      await page.getByRole('button', { name: trigger }).click();
      const menu = (await page.locator('[role="menu"]').boundingBox())!;

      // A menu that hangs from the bottom of the page lands under a phone's own navigation
      // bar, where it cannot be read or tapped (UX-19).
      expect(menu.y).toBeGreaterThanOrEqual(controls.y);
      expect(menu.y - foot).toBeLessThan(16);
      expect(menu.y + menu.height).toBeLessThanOrEqual(viewport.height);

      await page.keyboard.press('Escape');
    }
  });

  test('keeps the wordmark and the controls clear of the GitHub corner', async ({ page }) => {
    await BoardPage.open(page, EASY);

    const corner = (await page.locator('#github-corner').boundingBox())!;
    for (const part of ['h1', 'nav']) {
      const box = (await page.locator(part).boundingBox())!;
      const overlaps =
        box.x < corner.x + corner.width &&
        box.x + box.width > corner.x &&
        box.y < corner.y + corner.height &&
        box.y + box.height > corner.y;
      expect(overlaps, `${part} overlaps the GitHub corner`).toBe(false);
    }
  });

  test('draws every control in the row at one height (UX-22)', async ({ page }) => {
    await BoardPage.open(page, EASY);

    const heights = await page
      .locator('nav button')
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));

    expect(heights).toHaveLength(4);
    // A squeezed row used to wrap the longer labels to a second line and leave Share a head
    // shorter than the rest, which is what UX-22 is about.
    expect(new Set(heights).size, `the controls measured ${heights.join(', ')}`).toBe(1);
  });

  test('ticks the level the board on screen was dealt at', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await page.getByRole('button', { name: 'New game' }).click();
    await expect(page.getByRole('menuitemradio', { name: /Easy/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByRole('menuitemradio', { name: /Expert/ })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  test('opens a menu on its first item and walks it with the arrows', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await page.getByRole('button', { name: 'New game' }).click();
    await expect(page.getByRole('menuitemradio', { name: /Easy/ })).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitemradio', { name: /Medium/ })).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitemradio', { name: /Expert/ })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitemradio', { name: /Easy/ })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('menuitemradio', { name: /Expert/ })).toBeFocused();

    // Enter chooses the focused level, and plants nothing on the board behind the menu.
    await page.keyboard.press('Enter');
    await expect(page.locator('#new-game-menu')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.location.hash)).toMatch(/^#expert-/);
  });

  test('closes a menu on Escape and hands focus back to its trigger', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await page.getByRole('button', { name: 'Share' }).click();
    await expect(page.locator('#share-menu')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.locator('#share-menu')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Share' })).toBeFocused();
  });
});

test.describe('the layout', () => {
  test('leaves a gutter either side of the board to scroll from (UX-5)', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop', 'the gutters are a phone rule');

    await BoardPage.open(page, EASY);

    const board = (await page.locator('#board').boundingBox())!;
    const viewport = page.viewportSize()!;

    expect(board.x).toBeGreaterThanOrEqual(28);
    expect(viewport.width - (board.x + board.width)).toBeGreaterThanOrEqual(28);
  });

  test('keeps an 8×8 tile above the floor a double-tap needs (UX-5)', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop', 'the floor is a phone rule');

    // 33px, measured rather than estimated: see _Layout_ in docs/design/interface.md for why
    // the 38px this record first carried was arithmetic that left the board's own padding,
    // border and gaps out.
    const board = await BoardPage.open(page, 'medium-ya');
    const tile = (await board.tile(0).boundingBox())!;

    expect(tile.width).toBeGreaterThanOrEqual(33);
  });

  test('holds the floor at the narrowest phone the suite draws on', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop', 'the floor is a phone rule');

    await page.setViewportSize({ width: 390, height: 844 });
    const board = await BoardPage.open(page, 'medium-ya');
    const tile = (await board.tile(0).boundingBox())!;
    const box = (await page.locator('#board').boundingBox())!;

    expect(tile.width).toBeGreaterThanOrEqual(33);
    // The gutters are the requirement, and they hold whatever the tile comes to.
    expect(box.x).toBeGreaterThanOrEqual(44);
    expect(390 - (box.x + box.width)).toBeGreaterThanOrEqual(44);
  });

  test('fits all eight columns inside the board, at every phone width (UX-20)', async ({
    page,
  }, info) => {
    test.skip(info.project.name === 'desktop', 'the widths are phone widths');

    for (const width of [360, 390, 393, 412, 430]) {
      await page.setViewportSize({ width, height: 844 });
      const board = await BoardPage.open(page, 'medium-ya');
      const box = (await page.locator('#board').boundingBox())!;

      // The board's own box can sit exactly where it should while its tracks overflow it,
      // which is what an `auto` track minimum does and what the outer measurements miss.
      const first = (await board.tile(0).boundingBox())!;
      const last = (await board.tile(7).boundingBox())!;

      expect(first.x).toBeGreaterThanOrEqual(box.x);
      expect(last.x + last.width).toBeLessThanOrEqual(box.x + box.width);
      expect(last.x + last.width).toBeLessThanOrEqual(width);
    }
  });

  test('draws the actions under the board at one height (UX-22)', async ({ page }) => {
    await BoardPage.open(page, EASY);

    // Three buttons on your own since PLAY-17, so the check reads all of them rather than
    // the pair it was written for.
    const heights = await Promise.all(
      ['#hint-action', '#pause', '#give-up'].map(async (id) => {
        const box = (await page.locator(id).boundingBox())!;
        return box.height;
      }),
    );

    expect(new Set(heights).size, `the actions measured ${heights.join(', ')}`).toBe(1);
  });

  test('never scrolls sideways at phone width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await BoardPage.open(page, 'medium-ya');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('the theme (UX-4)', () => {
  test('cycles through following the device, light and dark', async ({ page }) => {
    await BoardPage.open(page, EASY);
    const root = page.locator('html');
    const toggle = page.locator('#theme');

    await expect(toggle).toHaveAttribute('data-theme-choice', 'system');
    await expect(root).not.toHaveAttribute('data-theme', /.*/);

    await toggle.click();
    await expect(root).toHaveAttribute('data-theme', 'light');

    await toggle.click();
    await expect(root).toHaveAttribute('data-theme', 'dark');

    await toggle.click();
    await expect(toggle).toHaveAttribute('data-theme-choice', 'system');
  });

  test('says which state it is in by its glyph and its name, not by a label', async ({ page }) => {
    await BoardPage.open(page, EASY);
    const toggle = page.locator('#theme');

    // The words are the accessible name and the tooltip; the button itself is one drawn
    // glyph, so the control costs the row no more width in one state than in another.
    for (const [choice, says] of [
      ['system', 'Theme: follows your device'],
      ['light', 'Theme: light'],
      ['dark', 'Theme: dark'],
    ] as const) {
      await expect(toggle).toHaveAttribute('data-theme-choice', choice);
      await expect(toggle.locator('svg')).toHaveAttribute('data-icon', choice);
      await expect(toggle).toHaveText('');
      await expect(toggle).toHaveAttribute('aria-label', says);
      await expect(toggle).toHaveAttribute('title', says);
      await toggle.click();
    }
  });

  test('is remembered across a reload', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await page.locator('#theme').click();
    await page.locator('#theme').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});

test.describe('text follows the browser’s text size (UX-25)', () => {
  test('grows with the root font size and still fits the width', async ({ page }) => {
    await BoardPage.open(page, EASY);
    const before = (await page.locator('#hint-action').boundingBox())!;

    // What a reader's "larger text" setting does, which Playwright cannot set directly: every
    // size on the page is in rem, so the root is the one knob.
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });

    // The label doubles and the padding does not, so the button grows by less than two.
    const after = (await page.locator('#hint-action').boundingBox())!;
    expect(after.height).toBeGreaterThan(before.height * 1.3);

    const controls = await page
      .locator('nav button')
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
    // 2.25rem of a 32px root.
    expect(Math.min(...controls)).toBeGreaterThanOrEqual(70);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('the serif is the wordmark’s alone (UX-14)', () => {
  test('no rule naming the display face matches anything but the wordmark', async ({ page }) => {
    await BoardPage.open(page, EASY);

    const strays = await page.evaluate(() => {
      const wordmark = document.querySelector('h1')!;
      const found: string[] = [];

      for (const sheet of [...document.styleSheets]) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }

        for (const rule of [...rules]) {
          if (!(rule instanceof CSSStyleRule)) continue;
          const family = rule.style.getPropertyValue('font-family');
          if (!family.includes('--font-display') && !family.includes('Fraunces')) continue;
          if (!wordmark.matches(rule.selectorText)) found.push(rule.selectorText);
        }
      }

      return found;
    });

    expect(strays).toEqual([]);
  });
});

test.describe('the two links out of the page (UX-10)', () => {
  test('the GitHub corner and the Sunflowers credit both go somewhere', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await expect(page.locator('#github-corner')).toHaveAttribute(
      'href',
      'https://github.com/tomwilkie/sweeple',
    );
    await expect(page.locator('#sunflowers')).toHaveAttribute('href', 'https://sunflowersgame.com');
  });

  test('the GitHub corner sits in the top left of the page (UX-27)', async ({ page }) => {
    await BoardPage.open(page, EASY);

    // The left edge of the page is the left edge of the screen. The right edge is not, where a
    // browser keeps its own controls in a strip down that side.
    const corner = (await page.locator('#github-corner').boundingBox())!;
    expect(corner.x).toBe(0);
    expect(corner.y).toBe(0);
  });
});

test.describe('sharing and opening a board (UX-3)', () => {
  test('the help dialog carries the code and takes one', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await page.getByRole('button', { name: 'How to play' }).click();
    await expect(page.locator('#help')).toBeVisible();
    await expect(page.locator('#help')).toContainText(EASY);

    await page.locator('#code-field').fill('medium-ya');
    await page.locator('#help').getByRole('button', { name: 'Open' }).click();

    await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('medium-ya');
    await expect(page.locator('#board')).toHaveAttribute('data-size', '8');
  });

  test('refuses a code that is not one, rather than dealing something else', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await page.getByRole('button', { name: 'How to play' }).click();
    await page.locator('#code-field').fill('not-a-board');
    await page.locator('#help').getByRole('button', { name: 'Open' }).click();

    await expect(page.locator('#code-field')).toHaveAttribute('aria-invalid', 'true');
    // And says so where it was typed, since `aria-invalid` alone is a refusal nobody sighted
    // can see.
    await expect(page.locator('#code-refused')).toContainText('not a board code');
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(`#${EASY}`);

    // Typing again takes the refusal back.
    await page.locator('#code-field').fill('medium-ya');
    await expect(page.locator('#code-refused')).toHaveCount(0);
  });
});

test.describe('a new board starts clean (PLAY-12)', () => {
  test('carries nothing of the board before it', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);

    await board.plantWithKeys(board.empties()[0]!);
    await board.plantWithKeys(board.flowers()[0]!);
    await expect(page.locator('#status [data-you="true"]')).toHaveAttribute('data-lives', '2');

    // A whole-code comparison, not a substring: a fresh `easy-14gc1xl` contains `easy-1`.
    await board.newGame('Easy');
    await expect.poll(() => page.evaluate(() => window.location.hash)).not.toBe(`#${EASY}`);

    await expect(page.locator('#status [data-you="true"]')).toHaveAttribute('data-lives', '3');
    await expect(page.locator('#status [data-you="true"]')).toHaveAttribute('data-flowers', '0');
    await expect(page.locator('#board [data-mark="cross"]')).toHaveCount(0);
    await expect(page.locator('#status')).toContainText('0:00');
  });

  test('deals a fresh board even at the level being played', async ({ page }) => {
    await BoardPage.open(page, EASY);
    const before = await page.evaluate(() => window.location.hash);

    await page.getByRole('button', { name: 'New game' }).click();
    await page.getByRole('menuitemradio', { name: /Easy/ }).click();

    await expect.poll(() => page.evaluate(() => window.location.hash)).not.toBe(before);
  });
});

test.describe('a board comes back where it was left', () => {
  test('a reload keeps the marks and the lives', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);

    await board.plantWithKeys(board.flowers()[0]!);
    await board.crossWithKeys(board.empties()[0]!);
    await board.plantWithKeys(board.empties()[1]!);

    await page.reload();
    await board.settled();

    await expect(board.tile(board.flowers()[0]!)).toHaveAttribute('data-mark', 'flower');
    await expect(board.tile(board.empties()[0]!)).toHaveAttribute('data-mark', 'cross');
    await expect(page.locator('#status [data-you="true"]')).toHaveAttribute('data-lives', '2');
  });
});

test.describe('the developer menu (ARCH-6)', () => {
  test('opens on Ctrl+Alt+D and steps an action back', async ({ page }) => {
    const board = await BoardPage.open(page, EASY);
    const square = board.empties()[0]!;

    await board.crossWithKeys(square);
    await expect(board.tile(square)).toHaveAttribute('data-mark', 'cross');

    await expect(page.locator('#dev-menu')).toHaveCount(0);
    await page.keyboard.press('Control+Alt+KeyD');
    await expect(page.locator('#dev-menu')).toBeVisible();

    await page.locator('#dev-step-back').click();
    await expect(board.tile(square)).toHaveAttribute('data-mark', 'none');
  });

  test('opens on five taps of the wordmark, for the phone where the bugs are', async ({ page }) => {
    await BoardPage.open(page, EASY);

    for (let tap = 0; tap < 5; tap += 1) await page.locator('h1').click({ delay: 10 });

    await expect(page.locator('#dev-menu')).toBeVisible();
  });

  test('does not open on five taps spread past the window', async ({ page }) => {
    await BoardPage.open(page, EASY);

    for (let tap = 0; tap < 4; tap += 1) {
      await page.locator('h1').click();
      await page.waitForTimeout(700);
    }

    await expect(page.locator('#dev-menu')).toHaveCount(0);
  });
});

test.describe('the clock (UX-12)', () => {
  test('starts at zero, never reads backwards, and runs', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await expect(page.locator('#status')).toContainText('0:00');

    // Whatever it reads at, it is never a negative time, which is the bug this guards.
    for (let look = 0; look < 6; look += 1) {
      const shown = await page.locator('#status').innerText();
      expect(shown).not.toMatch(/-\d/);
      await page.waitForTimeout(250);
    }

    await expect.poll(async () => page.locator('#status').innerText()).toContain('0:01');
  });

  test('stops where it stood on a finished board, because that is the time it took', async ({
    page,
  }) => {
    const board = await BoardPage.open(page, EASY);

    await page.waitForTimeout(1_100);
    for (const flower of board.flowers()) await board.plantWithKeys(flower);
    await expect(page.locator('#status')).toHaveAttribute('data-outcome', 'cleared');

    const stopped = await page.locator('#status').innerText();
    await page.waitForTimeout(1_600);

    expect(await page.locator('#status').innerText()).toBe(stopped);
  });
});

test.describe('the help dialog on a phone (UX-21)', () => {
  test('carries no field small enough for a phone to zoom to', async ({ page }) => {
    await BoardPage.open(page, EASY);

    await page.getByRole('button', { name: 'How to play' }).click();
    await expect(page.locator('#help')).toBeVisible();

    // Mobile Safari zooms the viewport to a field it focuses whose text is under 16px, and a
    // modal dialog focuses its first field as it opens. Chromium does not zoom, so the check
    // is on the size that provokes it rather than on the scale that would follow.
    const fields = page.locator('#help input, #help select, #help textarea');
    expect(await fields.count()).toBeGreaterThan(0);

    for (const field of await fields.all()) {
      const size = await field.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).fontSize),
      );
      expect(size).toBeGreaterThanOrEqual(16);
    }
  });

  test('opens on its heading rather than its field, so no keyboard rises over the rules', async ({
    page,
  }) => {
    await BoardPage.open(page, EASY);

    await page.getByRole('button', { name: 'How to play' }).click();

    await expect(page.locator('#help h2')).toBeFocused();
    await expect(page.locator('#code-field')).not.toBeFocused();
  });

  test('fits the width of the viewport it opens over', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await BoardPage.open(page, EASY);

    await page.getByRole('button', { name: 'How to play' }).click();
    const box = (await page.locator('#help').boundingBox())!;

    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  });
});

test.describe('what floats is glass (UX-26)', () => {
  test('a menu is blurred and translucent, and goes solid when more contrast is asked for', async ({
    page,
  }) => {
    await BoardPage.open(page, EASY);
    await page.getByRole('button', { name: 'New game' }).click();
    const menu = page.getByRole('menu');
    const tile = page.locator('#square-0');

    const glass = () =>
      menu.evaluate((element) => {
        const style = getComputedStyle(element);
        return { blur: style.backdropFilter, fill: style.backgroundColor };
      });
    const rule = () => tile.evaluate((element) => getComputedStyle(element).borderTopColor);

    const floating = await glass();
    expect(floating.blur).toContain('blur(');
    // `rgba(…)` is how a translucent colour comes back; an opaque one is `rgb(…)`.
    expect(floating.fill).toMatch(/^rgba\(/);
    // A tile's rule is there and transparent, so the measured tile sizes hold either way.
    expect(await rule()).toBe('rgba(0, 0, 0, 0)');

    await page.emulateMedia({ contrast: 'more' });

    const solid = await glass();
    expect(solid.blur).toBe('none');
    expect(solid.fill).toMatch(/^rgb\(/);
    expect(await rule()).not.toBe('rgba(0, 0, 0, 0)');
  });
});
