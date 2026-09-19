/**
 * Each checkout serves on ports of its own (WF-7).
 *
 * Worktrees of this repository run the browser suite at the same time, and two runs that meet
 * on one port fail in a way that reads like a broken test. The pair is derived from the
 * working directory, so a worktree picks a different pair without being told; `SWEEPLE_E2E_PORT`
 * pins the first of the pair where that is wanted.
 */

/** The range the derived pair falls in, clear of the usual suspects. */
const FIRST = 4300;
const COUNT = 200;

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

/** The port the built site is previewed on, and the one the relay answers on beside it. */
export function e2ePorts(cwd: string = process.cwd(), pinned = process.env.SWEEPLE_E2E_PORT) {
  const site = pinned ? Number(pinned) : FIRST + (hash(cwd) % COUNT) * 2;
  return { site, relay: site + 1 };
}
