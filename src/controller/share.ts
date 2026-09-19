/**
 * Sending a link to a board (UX-3). Into the device's own share sheet where there is one, and
 * to the clipboard where there is not.
 *
 * `navigator.share` is feature-detected and nothing else, because Safari on macOS and Chrome
 * on Windows have it and Chrome on Linux does not. A dismissed sheet is not an error: closing
 * it rejects with `AbortError`, which means the player has answered.
 */

/** Whether this device has a share sheet, which is what the buttons' labels turn on. */
export function hasShareSheet(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/** What a send came to, which is what the toast reads. */
export type Sent = 'shared' | 'copied' | 'dismissed' | 'failed';

async function toClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return legacyCopy(text);
  }
}

/** Where the clipboard is blocked, as it is in a sandboxed frame, `execCommand` may not be. */
function legacyCopy(text: string): boolean {
  try {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  } catch {
    return false;
  }
}

export async function sendLink(url: string, title: string): Promise<Sent> {
  if (hasShareSheet()) {
    try {
      await navigator.share({ title, url });
      return 'shared';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'dismissed';
      // Any other rejection falls through to the clipboard.
    }
  }

  return (await toClipboard(url)) ? 'copied' : 'failed';
}
