/**
 * The requirement registry, held to the rules in DESIGN.md.
 *
 * Every requirement lives in exactly one of the four tables, numbered under the prefix of the
 * document it lives in, and numbers are never reused and never renumbered. This test fails
 * when a row sits under another document's prefix, when a document's numbering has a gap, and
 * when anything in the documents or the code cites a tag no table defines (WF-8).
 *
 * It reads the code as well as the documents, because comments are where citations rot
 * unseen: nothing recompiles when a tag in a comment stops meaning anything.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');

/** Each document, and the prefix its own requirements take. */
const DOCUMENTS = {
  ARCH: 'docs/design/architecture.md',
  PLAY: 'docs/design/gameplay.md',
  UX: 'docs/design/interface.md',
  WF: 'docs/design/workflow.md',
} as const;

type Prefix = keyof typeof DOCUMENTS;

const PREFIXES = Object.keys(DOCUMENTS) as Prefix[];

/** A citation anywhere: `PLAY-7`, `ARCH-12`. */
const CITATION = new RegExp(`\\b(${PREFIXES.join('|')})-(\\d+)\\b`, 'g');

/** A row of a requirements table: the tag is the first cell. */
const ROW = new RegExp(`^\\|\\s*(${PREFIXES.join('|')})-(\\d+)\\s*\\|`);

/** Directories with nothing of ours in them. */
const SKIP = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-single',
  'coverage',
  'playwright-report',
  'test-results',
  '.wrangler',
]);

/** This file cites every prefix by construction, so it is not evidence of anything. */
const NOT_EVIDENCE = 'scripts/requirements.test.ts';

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return filesUnder(path);
    return /\.(md|ts|tsx|mjs|js|css|jsonc|yml|html)$/.test(name) ? [path] : [];
  });
}

/** The tags a document's own requirements table defines, in the order they are written. */
function tableOf(prefix: Prefix): { prefix: Prefix; number: number }[] {
  const lines = readFileSync(join(ROOT, DOCUMENTS[prefix]), 'utf8').split('\n');
  const rows: { prefix: Prefix; number: number }[] = [];

  for (const line of lines) {
    const match = ROW.exec(line);
    if (match) rows.push({ prefix: match[1] as Prefix, number: Number(match[2]) });
  }

  return rows;
}

const tables = Object.fromEntries(PREFIXES.map((p) => [p, tableOf(p)])) as Record<
  Prefix,
  { prefix: Prefix; number: number }[]
>;

const defined = new Set(
  PREFIXES.flatMap((p) => tables[p].map(({ prefix, number }) => `${prefix}-${number}`)),
);

describe('the requirement registry', () => {
  it.each(PREFIXES)('%s has requirements of its own', (prefix) => {
    expect(tables[prefix].length).toBeGreaterThan(0);
  });

  it.each(PREFIXES)('every row in %s sits under that document’s own prefix', (prefix) => {
    const strays = tables[prefix].filter((row) => row.prefix !== prefix);
    expect(strays.map((row) => `${row.prefix}-${row.number}`)).toEqual([]);
  });

  it.each(PREFIXES)('%s is numbered from 1 with no gap', (prefix) => {
    const numbers = tables[prefix].map((row) => row.number);
    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
  });

  it.each(PREFIXES)('%s numbers no requirement twice', (prefix) => {
    const numbers = tables[prefix].map((row) => row.number);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it('is cited only by tags some table defines, in the documents and in the code', () => {
    const dangling: string[] = [];

    for (const path of filesUnder(ROOT)) {
      const where = relative(ROOT, path).split(sep).join('/');
      if (where === NOT_EVIDENCE) continue;

      const contents = readFileSync(path, 'utf8');
      for (const [tag] of contents.matchAll(CITATION)) {
        if (!defined.has(tag)) dangling.push(`${where}: ${tag}`);
      }
    }

    expect(dangling).toEqual([]);
  });
});
