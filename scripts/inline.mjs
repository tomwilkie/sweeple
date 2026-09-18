/**
 * Writes the built game as one self-contained HTML file, for the contexts that can only take
 * one (ARCH-1). It reads what `vite build` produced rather than bundling anything itself.
 *
 * Every replacement here is function-form, and that is not a style preference:
 * `String.prototype.replace` interprets `$&`, `$1` and friends inside a replacement *string*,
 * and minified JavaScript is full of them. Squiggle GB shipped a build with a chunk of itself
 * silently duplicated before it worked that out, which is why `assertNothingLeftBehind` runs
 * over the result rather than trusting the substitution.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SCRIPT = /<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g;
const STYLESHEET = /<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g;

/** A closing tag inside inlined text would end the element early. */
function escapeForScript(code) {
  return code.replace(/<\/script/gi, '<\\/script');
}

function escapeForStyle(css) {
  return css.replace(/<\/style/gi, '<\\/style');
}

/**
 * Inlines every local script and stylesheet the document references.
 *
 * @param {string} html the built document
 * @param {(href: string) => string} readAsset reads one asset by the href as written
 * @returns {string}
 */
export function inlineHtml(html, readAsset) {
  const inlined = html
    .replace(SCRIPT, (whole, href) =>
      isLocal(href) ? `<script type="module">${escapeForScript(readAsset(href))}</script>` : whole,
    )
    .replace(STYLESHEET, (whole, href) =>
      isLocal(href) ? `<style>${escapeForStyle(readAsset(href))}</style>` : whole,
    );

  assertNothingLeftBehind(inlined);
  return inlined;
}

/** A local asset is one the build emitted, rather than something on a CDN. */
function isLocal(href) {
  return !/^[a-z]+:/i.test(href) && !href.startsWith('//');
}

/**
 * Fails the build when an asset reference survived the substitution, because a single file
 * that still asks the network for half of itself is worse than no single file at all.
 *
 * @param {string} html
 */
export function assertNothingLeftBehind(html) {
  const leftovers = [...html.matchAll(SCRIPT), ...html.matchAll(STYLESHEET)].filter(([, href]) =>
    isLocal(href),
  );

  if (leftovers.length > 0) {
    throw new Error(
      `inline.mjs left ${leftovers.length} asset reference(s) behind: ${leftovers
        .map(([, href]) => href)
        .join(', ')}`,
    );
  }
}

function main() {
  const from = resolve('dist');
  const to = resolve('dist-single');
  const entry = join(from, 'index.html');

  const html = inlineHtml(readFileSync(entry, 'utf8'), (href) =>
    readFileSync(join(from, href.replace(/^\.?\//, '')), 'utf8'),
  );

  const out = join(to, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  process.stdout.write(`${out} — ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
