/**
 * `wrangler versions upload` prints the preview URLs it made and offers no machine-readable
 * output, so the deploy job asks it for its ND-JSON output file instead and this reads the
 * two URLs back out. The file is one JSON object a line; wrangler appends to it, so the
 * entry that matters is the last upload in it rather than the first.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * @typedef {{ previewUrl: string | null, previewAliasUrl: string | null }} PreviewUrls
 */

/**
 * Reads the preview URLs out of the contents of a wrangler output file.
 *
 * @param {string} contents
 * @returns {PreviewUrls}
 */
export function previewUrlsFrom(contents) {
  const found = { previewUrl: null, previewAliasUrl: null };

  for (const line of String(contents ?? '').split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;

    let entry;
    try {
      entry = JSON.parse(trimmed);
    } catch {
      // wrangler has been known to write a line that is not JSON. One unreadable line is
      // not a reason to lose the URLs on the lines around it.
      continue;
    }

    if (entry?.type !== 'version-upload') continue;
    if (typeof entry.preview_url === 'string') found.previewUrl = entry.preview_url;
    if (typeof entry.preview_alias_url === 'string')
      found.previewAliasUrl = entry.preview_alias_url;
  }

  return found;
}

/**
 * Reads the preview URLs out of the file `WRANGLER_OUTPUT_FILE_PATH` names.
 *
 * @param {string} path
 * @returns {PreviewUrls}
 */
export function readPreviewUrls(path) {
  try {
    return previewUrlsFrom(readFileSync(path, 'utf8'));
  } catch {
    return { previewUrl: null, previewAliasUrl: null };
  }
}

// Called as a script by the deploy job: print the two URLs as GitHub Actions outputs.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { previewUrl, previewAliasUrl } = readPreviewUrls(process.argv[2] ?? '');
  process.stdout.write(`preview_url=${previewUrl ?? ''}\n`);
  process.stdout.write(`preview_alias_url=${previewAliasUrl ?? ''}\n`);
}
