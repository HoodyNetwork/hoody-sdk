// A Skill Hub listing's body downloads as `<skill id>-body.md`: the listing names the id, never the file's type.
import { describe, expect, it } from 'vitest';
import { bodyFileName } from './logic';

describe('bodyFileName', () => {
  it('a short id: <id>-body.md', () => {
    expect(bodyFileName('changelog')).toBe('changelog-body.md');
  });
  it('a long id is cut before the suffix, so the name always ends in -body.md', () => {
    const name = bodyFileName('a'.repeat(115) + '.html');
    expect(name.endsWith('-body.md')).toBe(true);
    expect(name).not.toContain('.html');
    expect(name.length).toBeLessThanOrEqual(120);
  });
  it('path and reserved characters, a leading dot and trailing dots are gone; nothing left: skill-body.md', () => {
    expect(bodyFileName('../../etc/passwd')).toBe('etc passwd-body.md');
    expect(bodyFileName('name.')).toBe('name-body.md');
    expect(bodyFileName('...')).toBe('skill-body.md');
    expect(bodyFileName('a\u0000b<c>|d')).toBe('a b c d-body.md');
  });
});
