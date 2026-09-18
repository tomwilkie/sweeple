import { describe, expect, it } from 'vitest';
import { previewUrlsFrom } from './previewUrls.mjs';

const upload = (extra) =>
  JSON.stringify({
    version: 1,
    type: 'version-upload',
    preview_url: 'https://abcd1234-sweeple.example.workers.dev',
    preview_alias_url: 'https://claude-m1-sweeple.example.workers.dev',
    ...extra,
  });

describe('previewUrlsFrom', () => {
  it('reads both URLs out of an upload entry', () => {
    expect(previewUrlsFrom(upload())).toEqual({
      previewUrl: 'https://abcd1234-sweeple.example.workers.dev',
      previewAliasUrl: 'https://claude-m1-sweeple.example.workers.dev',
    });
  });

  it('ignores entries of other types, which wrangler writes alongside', () => {
    const contents = [
      JSON.stringify({ version: 1, type: 'wrangler-session', wrangler_version: '4.0.0' }),
      upload(),
      JSON.stringify({ version: 1, type: 'deploy', targets: [] }),
    ].join('\n');

    expect(previewUrlsFrom(contents).previewUrl).toBe(
      'https://abcd1234-sweeple.example.workers.dev',
    );
  });

  it('takes the last upload, since wrangler appends to the file', () => {
    const contents = [
      upload(),
      upload({ preview_url: 'https://later-sweeple.example.workers.dev' }),
    ].join('\n');

    expect(previewUrlsFrom(contents).previewUrl).toBe('https://later-sweeple.example.workers.dev');
  });

  it('keeps the URLs on the lines around one that will not parse', () => {
    expect(previewUrlsFrom(`not json at all\n${upload()}\n`).previewUrl).toBe(
      'https://abcd1234-sweeple.example.workers.dev',
    );
  });

  it('reports null for a URL wrangler did not write, so the comment can leave it out', () => {
    expect(previewUrlsFrom(upload({ preview_alias_url: undefined }))).toEqual({
      previewUrl: 'https://abcd1234-sweeple.example.workers.dev',
      previewAliasUrl: null,
    });
    expect(previewUrlsFrom('')).toEqual({ previewUrl: null, previewAliasUrl: null });
  });
});
