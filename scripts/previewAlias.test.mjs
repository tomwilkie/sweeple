import { describe, expect, it } from 'vitest';
import { ALIAS_LIMIT, DNS_LABEL_LIMIT, WORKER_NAME, previewAlias } from './previewAlias.mjs';

describe('previewAlias', () => {
  it('lowercases and replaces every run of illegal characters with one dash', () => {
    expect(previewAlias('Feature/Add_The Solver')).toBe('feature-add-the-solver');
  });

  it('drops a leading run that is not a letter, because a label begins with one', () => {
    expect(previewAlias('123-abc')).toBe('abc');
    expect(previewAlias('-/-lead')).toBe('lead');
  });

  it('leaves an already legal branch name alone', () => {
    expect(previewAlias('claude/m1-repository')).toBe('claude-m1-repository');
  });

  it('keeps the alias and the Worker name inside one DNS label', () => {
    const alias = previewAlias('x'.repeat(200));
    expect(alias).not.toBeNull();
    expect(`${alias}-${WORKER_NAME}`.length).toBeLessThanOrEqual(DNS_LABEL_LIMIT);
    expect(alias).toHaveLength(ALIAS_LIMIT);
  });

  it('never ends on a dash, even when the truncation lands on one', () => {
    const alias = previewAlias(`${'a'.repeat(ALIAS_LIMIT - 1)}-${'b'.repeat(10)}`);
    expect(alias).toBe('a'.repeat(ALIAS_LIMIT - 1));
  });

  it('returns null when nothing legal survives, so the caller can skip the alias', () => {
    expect(previewAlias('---')).toBeNull();
    expect(previewAlias('')).toBeNull();
    expect(previewAlias('12345')).toBeNull();
  });
});
