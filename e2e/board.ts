/**
 * The page object every browser spec drives the game through.
 *
 * Two rules it exists to keep. It **waits for the board code it asked for** rather than for
 * any board, so a spec cannot pass by looking at the previous puzzle. And it **rebuilds the
 * puzzle from that code with the model's own generator**, which is how a spec knows where the
 * flowers are without the page telling it.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { parseCode } from '../src/model/code.ts';
import { generate } from '../src/model/generator.ts';
import type { Puzzle } from '../src/model/types.ts';

export class BoardPage {
  readonly page: Page;
  readonly code: string;
  readonly puzzle: Puzzle;

  private constructor(page: Page, code: string, puzzle: Puzzle) {
    this.page = page;
    this.code = code;
    this.puzzle = puzzle;
  }

  /** Opens a board by its code and waits for that board, not for any board. */
  static async open(page: Page, code: string): Promise<BoardPage> {
    const board = BoardPage.of(page, code);
    await page.goto(`/#${code}`);
    await board.settled();
    return board;
  }

  /**
   * Opens a board with a room on the end of it, which is how a spec seats two players on one
   * board. It does not wait for the board: a match keeps it out of sight until the second
   * player joins (PLAY-8), so the caller waits for whichever panel it expects.
   */
  static async openRoom(page: Page, code: string, room: string): Promise<BoardPage> {
    const board = BoardPage.of(page, code);
    await page.goto(`/#${code}/${room}`);
    return board;
  }

  /** The page object for a code, with the puzzle rebuilt from it by the model's generator. */
  private static of(page: Page, code: string): BoardPage {
    const parsed = parseCode(code);
    if (parsed === null) throw new Error(`${code} is not a board code`);

    const puzzle = generate(parsed.level, parsed.seed);
    if (puzzle === null) throw new Error(`${code} yields no board, so no spec can use it`);

    return new BoardPage(page, code, puzzle);
  }

  /** Waits until the board on screen is the one this object was built for. */
  async settled(): Promise<void> {
    await expect(this.page.locator('#board')).toHaveAttribute(
      'data-size',
      String(this.puzzle.size),
    );
    await expect(this.page.locator('#board [data-index]')).toHaveCount(this.puzzle.cells.length);
    await expect.poll(() => this.page.evaluate(() => window.location.hash)).toContain(this.code);
  }

  tile(index: number): Locator {
    return this.page.locator(`#board [data-index="${index}"]`);
  }

  /** The squares that hold a flower, in index order. */
  flowers(): number[] {
    return this.puzzle.cells
      .map((cell, index) => ({ cell, index }))
      .filter(({ cell, index }) => cell.kind === 'square' && this.puzzle.solution[index])
      .map(({ index }) => index);
  }

  /** The squares that hold nothing. */
  empties(): number[] {
    return this.puzzle.cells
      .map((cell, index) => ({ cell, index }))
      .filter(({ cell, index }) => cell.kind === 'square' && !this.puzzle.solution[index])
      .map(({ index }) => index);
  }

  /** What a clue tile asks for, which a spec needs to pick out a 0. */
  clueValue(index: number): number | null {
    const cell = this.puzzle.cells[index];
    return cell?.kind === 'clue' ? cell.value : null;
  }

  clues(): number[] {
    return this.puzzle.cells
      .map((cell, index) => ({ cell, index }))
      .filter(({ cell }) => cell.kind === 'clue')
      .map(({ index }) => index);
  }

  /** A tap, which crosses a blank square. */
  async tap(index: number): Promise<void> {
    await this.tile(index).click();
  }

  /** Two taps inside the double-tap window, which plant a flower. */
  async doubleTap(index: number): Promise<void> {
    await this.tile(index).dblclick();
  }

  /**
   * Plants through the keyboard, which is what most specs use: it is a documented way to play
   * (UX-16) and it does not depend on a double-tap landing inside 280ms on a loaded machine.
   */
  async plantWithKeys(index: number): Promise<void> {
    await this.moveCursorTo(index);
    await this.page.keyboard.press('Enter');
  }

  async crossWithKeys(index: number): Promise<void> {
    await this.moveCursorTo(index);
    await this.page.keyboard.press('Space');
  }

  /** Walks the cursor to a square from wherever it is, starting it at 0 if it is nowhere. */
  private async moveCursorTo(index: number): Promise<void> {
    const size = this.puzzle.size;
    if ((await this.page.locator('#board [data-cursor="true"]').count()) === 0) {
      await this.page.keyboard.press('ArrowLeft');
      await this.page.keyboard.press('ArrowUp');
    }

    for (let guard = 0; guard < size * 2 + 2; guard += 1) {
      const at = await this.cursor();
      if (at === index) return;
      if (at === null) throw new Error('the cursor went missing');

      if (Math.floor(at / size) < Math.floor(index / size))
        await this.page.keyboard.press('ArrowDown');
      else if (Math.floor(at / size) > Math.floor(index / size))
        await this.page.keyboard.press('ArrowUp');
      else if (at % size < index % size) await this.page.keyboard.press('ArrowRight');
      else await this.page.keyboard.press('ArrowLeft');
    }

    throw new Error(`the cursor never reached ${index}`);
  }

  async cursor(): Promise<number | null> {
    const at = this.page.locator('#board [data-cursor="true"]');
    if ((await at.count()) === 0) return null;
    return Number(await at.first().getAttribute('data-index'));
  }

  async markOf(index: number): Promise<string | null> {
    return this.tile(index).getAttribute('data-mark');
  }

  async newGame(level: string): Promise<void> {
    await this.page.getByRole('button', { name: 'New game' }).click();
    await this.page.getByRole('menuitemradio', { name: new RegExp(level, 'i') }).click();
  }

  async openShareMenu(): Promise<void> {
    await this.page.getByRole('button', { name: 'Share' }).click();
  }
}
