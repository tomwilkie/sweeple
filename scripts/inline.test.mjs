import { describe, expect, it } from 'vitest';
import { assertNothingLeftBehind, inlineHtml } from './inline.mjs';

const doc = (body) =>
  `<!doctype html><html><head>${body}</head><body><div id="root"></div></body></html>`;

describe('inlineHtml', () => {
  it('replaces a module script with its contents', () => {
    const html = inlineHtml(
      doc('<script type="module" crossorigin src="./assets/index-a1b2.js"></script>'),
      () => 'console.log(1)',
    );

    expect(html).toContain('<script type="module">console.log(1)</script>');
    expect(html).not.toContain('assets/index-a1b2.js');
  });

  it('replaces a stylesheet link with a style element', () => {
    const html = inlineHtml(
      doc('<link rel="stylesheet" crossorigin href="./assets/index-c3d4.css">'),
      () => 'body{margin:0}',
    );

    expect(html).toContain('<style>body{margin:0}</style>');
  });

  // The bug this whole file is arranged around: `String.replace` reads `$&` in a replacement
  // string as "the matched text", so a string-form replacement would paste the script tag
  // into the middle of the game. Minified output contains `$&` in the wild.
  it('writes code containing $& and $1 through unchanged', () => {
    const code = 'const re = s.replace(/x/g, "$&$1$$");';
    const html = inlineHtml(doc('<script type="module" src="./assets/i.js"></script>'), () => code);

    expect(html).toContain(code);
  });

  it('escapes a closing script tag inside the code, which would end the element early', () => {
    const html = inlineHtml(
      doc('<script type="module" src="./assets/i.js"></script>'),
      () => 'const s = "</script>";',
    );

    expect(html).toContain('<\\/script>');
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });

  it('leaves a reference to another origin alone, since it cannot be read off disk', () => {
    const tag = '<script type="module" src="https://example.test/x.js"></script>';
    expect(inlineHtml(doc(tag), () => 'never')).toContain(tag);
  });

  it('inlines every asset the document references, not only the first', () => {
    const html = inlineHtml(
      doc(
        '<script type="module" src="./assets/a.js"></script>' +
          '<link rel="stylesheet" href="./assets/a.css">' +
          '<script type="module" src="./assets/b.js"></script>',
      ),
      (href) => `/* ${href} */`,
    );

    expect(html).toContain('/* ./assets/a.js */');
    expect(html).toContain('/* ./assets/a.css */');
    expect(html).toContain('/* ./assets/b.js */');
  });
});

describe('assertNothingLeftBehind', () => {
  it('names the asset a substitution missed, rather than shipping half a game', () => {
    expect(() =>
      assertNothingLeftBehind(doc('<script type="module" src="./assets/missed.js"></script>')),
    ).toThrow(/missed\.js/);
  });

  it('passes a document with nothing local left in it', () => {
    expect(() => assertNothingLeftBehind(doc('<script type="module">1</script>'))).not.toThrow();
  });
});
