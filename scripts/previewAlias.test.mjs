import { describe, expect, it } from 'vitest';
import { previewAlias } from './previewAlias.mjs';

describe('previewAlias', () => {
  it('lowercases and replaces every run of illegal characters with one dash', () => {
    expect(previewAlias('Feature/Add_The Solver')).toBe('feature-add-the-solver');
  });

  it.each([
    ['123-abc', 'abc'],
    ['-/-lead', 'lead'],
  ])(
    'drops the leading run of %j that is not a letter, because a label begins with one',
    (branch, alias) => {
      expect(previewAlias(branch)).toBe(alias);
    },
  );

  it('leaves an already legal branch name alone', () => {
    expect(previewAlias('claude/m1-repository')).toBe('claude-m1-repository');
  });

  it('keeps the alias and the Worker name inside one DNS label', () => {
    // A label is 63 characters at most, and `-sweeple` takes eight of them.
    expect(previewAlias('x'.repeat(200))).toBe('x'.repeat(55));
  });

  it('never ends on a dash, even when the truncation lands on one', () => {
    expect(previewAlias(`${'a'.repeat(54)}-${'b'.repeat(10)}`)).toBe('a'.repeat(54));
  });

  it.each(['---', '', '12345'])(
    'returns null for %j, where nothing legal survives, so the caller can skip the alias',
    (branch) => {
      expect(previewAlias(branch)).toBeNull();
    },
  );
});
