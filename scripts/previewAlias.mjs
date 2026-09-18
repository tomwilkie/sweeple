/**
 * A branch name is not a hostname. `wrangler versions upload --preview-alias` takes a label
 * that becomes `<alias>-<worker>.<subdomain>.workers.dev`, so it has to survive as a DNS
 * label: lowercase letters, numbers and dashes, beginning with a letter, and short enough
 * that the Worker's name and a joining dash still fit inside 63 characters.
 */

/** The longest a DNS label may be. */
export const DNS_LABEL_LIMIT = 63;

/** The site Worker's name, which shares the label with the alias. */
export const WORKER_NAME = 'sweeple';

/** What is left for the alias after `-<worker>` takes its share of the label. */
export const ALIAS_LIMIT = DNS_LABEL_LIMIT - WORKER_NAME.length - 1;

/**
 * Turns a branch name into a preview alias, or returns null when nothing legal survives.
 *
 * @param {string} branch
 * @returns {string | null}
 */
export function previewAlias(branch) {
  const lowered = String(branch ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

  // A label must begin with a letter, so drop any leading run of digits and dashes.
  const fromALetter = lowered.replace(/^[^a-z]+/, '');

  const trimmed = fromALetter.slice(0, ALIAS_LIMIT).replace(/-+$/, '');

  return trimmed.length > 0 ? trimmed : null;
}
